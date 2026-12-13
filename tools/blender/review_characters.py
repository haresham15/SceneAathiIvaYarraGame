"""Review the compressed character GLBs. See docs/character-review/mesh-qa.md."""
import json
from pathlib import Path
import sys

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).parent))
sys.path.insert(0, str(ROOT / ".agents/skills/blender-asset-qa/scripts"))
from render_sprites import configure_ortho_scene, set_action_fraction
import qa_check

QA = ROOT / "work/qa"
CAST = ("inbaraj", "maya", "easwaran")
POSES = (
    ("idle_hero", .25), ("run_chase", .18), ("jump", .45),
    ("slide", .52), ("punch_combo", .38), ("stumble", .35),
    ("clash_block", .5), ("clash_knockout", .85),
    ("taunt_toss", .6), ("car_roof_gesture", .45),
)


def wireframe():
    mat = bpy.data.materials.new("Review topology")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    wire = nodes.new("ShaderNodeWireframe")
    wire.use_pixel_size = True
    wire.inputs[0].default_value = .65
    mix = nodes.new("ShaderNodeMixRGB")
    mix.inputs[1].default_value = (.55, .8, .85, 1)
    mix.inputs[2].default_value = (.01, .03, .07, 1)
    mat.node_tree.links.new(wire.outputs[0], mix.inputs[0])
    mat.node_tree.links.new(mix.outputs[0], nodes.get("Material Output").inputs["Surface"])
    bpy.context.view_layer.material_override = mat


def review(name, baseline):
    folder = QA / ("character-baseline" if baseline else "character-final")
    model = (folder if baseline else ROOT / "public/models") / f"{name}.glb"
    folder.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(model), merge_vertices=True)
    rig, = [o for o in bpy.context.scene.objects if o.type == "ARMATURE"]
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH" and o.find_armature() == rig]
    assert len(rig.data.bones) == 36 and len(bpy.data.actions) == 10 and meshes
    rig.data.pose_position = "REST"
    bpy.context.view_layer.update()
    zs = [(m.matrix_world @ v.co).z for m in meshes for v in m.data.vertices]
    height = max(zs) - min(zs)
    center = Vector((0, 0, min(zs) + height / 2))
    # Hair and jewellery need the profile's small-detail threshold (0.2 mm).
    result = qa_check.run(objects=[m.name for m in meshes], profile="game", eps=.0002)
    result["height_m"] = round(height, 4)
    result["joints_from_floor"] = {
        stem: round(((rig.matrix_world @ rig.data.bones[stem + ".L"].head_local).z - min(zs)) / height, 4)
        for stem in ("upper_arm", "thigh", "shin", "foot")
    }
    (folder / f"{name}.json").write_text(json.dumps(result, indent=2), encoding="utf8")
    print(name, result["errors"], result["warnings"], flush=True)
    # COLOR_0 carries outline normals. glTF import multiplies them into albedo by default.
    for mat in bpy.data.materials:
        tree = mat.node_tree
        if tree:
            albedo = next(n for n in tree.nodes if n.type == "TEX_IMAGE" and n.image.colorspace_settings.name == "sRGB")
            bsdf = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
            tree.links.new(albedo.outputs[0], bsdf.inputs["Base Color"])
            bsdf.inputs["Specular IOR Level"].default_value = 0
    scene, cam = configure_ortho_scene(meshes + [rig], (0, -5, center.z), center, height * 1.04, 416, 520)
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 8
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 1
    scene.render.use_persistent_data = True
    scene.world.node_tree.nodes.get("Background").inputs[1].default_value = .42

    def render(label, direction, aim=center):
        cam.location = aim + Vector(direction).normalized() * 5
        cam.rotation_euler = (aim - cam.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = str(folder / f"{name}-{label}.png")
        bpy.ops.render.render(write_still=True)

    views = {
        "front": (0, -1, 0), "side": (1 if name == "inbaraj" else -1, 0, 0),
        "back": (0, 1, 0), "quarter": (.7, -.8, .05),
    }
    for label, direction in views.items():
        render(label, direction)
    if baseline:
        return True
    scene.cycles.samples = 4
    wireframe()
    for label, direction in views.items():
        render("wire-" + label, direction)
    bpy.context.view_layer.material_override = None
    rig.data.pose_position = "POSE"
    rig.animation_data.use_nla = False
    scene.render.resolution_x = scene.render.resolution_y = 440
    for clip, fraction in POSES:
        assert bpy.data.actions.get(clip), clip
        set_action_fraction(rig, clip, fraction)
        corners = [m.matrix_world @ Vector(p) for m in meshes for p in m.bound_box]
        mid = sum(corners, Vector()) / len(corners)
        cam.data.ortho_scale = max(height, max((p - mid).length for p in corners) * 2) * 1.04
        render(clip, (.55, 1 if clip == "run_chase" else -1, .1), mid)
    return result["pass"]


if __name__ == "__main__":
    mode, *names = sys.argv[sys.argv.index("--") + 1:]
    assert mode in ("baseline", "final")
    failed = [name for name in names or CAST if not review(name, mode == "baseline")]
    if failed:
        raise RuntimeError(f"Game mesh QA failed for {failed}. See {QA / 'character-final'}")
