"""Render clean orthographic cel-shaded sprite animation frames from Blender 5.3 rebuilt blends
for 2D Bazaar/Combat strips: inbaraj, maya, easwaran, bystanders, auto_rickshaw, trophy.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

THIS_DIR = os.path.dirname(os.path.abspath(__file__))
if THIS_DIR not in sys.path:
    sys.path.insert(0, THIS_DIR)

import common_pipeline as cp  # noqa: E402

ROOT = cp.ROOT
RAW_DIR = os.path.join(ROOT, "work", "sprites_raw")


def configure_ortho_scene(target_objs, cam_pos, aim_pt, ortho_scale, res_x=256, res_y=256):
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE"
    sc.eevee.taa_render_samples = 16
    sc.render.resolution_x = res_x
    sc.render.resolution_y = res_y
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    cp.bx.set_enum(sc.view_settings, "view_transform", "Standard")

    if sc.world is None:
        sc.world = bpy.data.worlds.new("_SpriteWorld")
    sc.world.use_nodes = True
    bg = sc.world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.95, 0.92, 1.0, 1.0)
        bg.inputs[1].default_value = 0.72

    for o in list(sc.objects):
        if o.type in ("CAMERA", "LIGHT"):
            bpy.data.objects.remove(o, do_unlink=True)

    cam_d = bpy.data.cameras.new("_SpriteCam")
    cam_d.type = "ORTHO"
    cam_d.ortho_scale = ortho_scale
    cam_o = bpy.data.objects.new("_SpriteCam", cam_d)
    sc.collection.objects.link(cam_o)
    cam_o.location = Vector(cam_pos)
    cam_o.rotation_euler = (Vector(aim_pt) - cam_o.location).to_track_quat("-Z", "Y").to_euler()
    sc.camera = cam_o

    # Hero 2-tone comic key sun + warm Banana Gold rim sun
    key_d = bpy.data.lights.new("_KeySun", type="SUN")
    key_d.energy = 3.2
    key_d.color = (1.0, 0.97, 0.92)
    key_o = bpy.data.objects.new("_KeySun", key_d)
    key_o.rotation_euler = (math.radians(42), 0.0, math.radians(-22))
    sc.collection.objects.link(key_o)

    rim_d = bpy.data.lights.new("_RimSun", type="SUN")
    rim_d.energy = 2.4
    rim_d.color = (1.0, 0.82, 0.35)
    rim_o = bpy.data.objects.new("_RimSun", rim_d)
    rim_o.rotation_euler = (math.radians(-30), 0.0, math.radians(145))
    sc.collection.objects.link(rim_o)

    keep = set(target_objs) | {cam_o, key_o, rim_o}
    for o in sc.objects:
        o.hide_render = o not in keep
    return sc, cam_o


def set_action_fraction(rig, action_name, frac):
    act = bpy.data.actions.get(action_name)
    if act is None:
        return
    rig.animation_data.action = act
    f0, f1 = act.frame_range
    frame = f0 + frac * max(f1 - f0, 1.0)
    bpy.context.scene.frame_set(int(round(frame)), subframe=frame - int(round(frame)))
    bpy.context.view_layer.update()


def render_character_combat(char_id, blend_name, rig_name, mesh_name):
    blend_path = os.path.join(ROOT, "assets", "models", blend_name)
    bpy.ops.wm.open_mainfile(filepath=blend_path)
    rig = bpy.data.objects[rig_name]
    mesh = bpy.data.objects[mesh_name]

    # Clear NLA so single-action frame_set works deterministically
    if rig.animation_data:
        for tr in list(rig.animation_data.nla_tracks):
            rig.animation_data.nla_tracks.remove(tr)

    # Renderer mirrors only the opponent. All source strips must face screen right.
    sc, cam = configure_ortho_scene(
        [mesh, rig],
        cam_pos=(-2.8, -1.85, 0.98),
        aim_pt=(0.0, 0.0, 0.88),
        ortho_scale=2.25,
        res_x=256,
        res_y=256,
    )

    sc.render.engine = "CYCLES"
    sc.cycles.samples = 8
    sc.cycles.max_bounces = 1
    sc.cycles.use_denoising = True
    sc.render.use_persistent_data = True
    sc.world.node_tree.nodes.get("Background").inputs[1].default_value = .48
    out_dir = os.path.join(RAW_DIR, f"{char_id}_combat")
    os.makedirs(out_dir, exist_ok=True)
    frames_spec = [
        ("idle_hero", 0.20),
        ("run_chase", 0.12),
        ("run_chase", 0.45),
        ("run_chase", 0.80),
        ("punch_combo", 0.22),
        ("punch_combo", 0.58),
        ("jump", 0.45),
        ("slide", 0.45),
    ]
    if char_id == "easwaran":
        frames_spec[0] = ("clash_block", .55)
        frames_spec[7] = ("clash_knockout", .6)
    for idx, (clip, frac) in enumerate(frames_spec):
        set_action_fraction(rig, clip, frac)
        sc.render.filepath = os.path.join(out_dir, f"{idx:02d}.png")
        bpy.ops.render.render(write_still=True)

    if char_id == "inbaraj":
        set_action_fraction(rig, "run_chase", .12)
        cam.location = (0, 4, .88)
        cam.rotation_euler = (Vector((0,0,.88)) - cam.location).to_track_quat("-Z","Y").to_euler()
        cam.data.ortho_scale = 1.93
        sc.render.resolution_x, sc.render.resolution_y = 97, 220
        sc.render.filepath = os.path.join(ROOT, "public/assets/sprites/inba_locker_rear.png")
        bpy.ops.render.render(write_still=True)


def render_bystanders():
    blend_path = os.path.join(ROOT, "work", "blends", "inbaraj_rebuilt.blend")
    bpy.ops.wm.open_mainfile(filepath=blend_path)
    rig = bpy.data.objects["Inbaraj_Rig"]
    mesh = bpy.data.objects["Inbaraj_Mesh"]
    if rig.animation_data:
        for tr in list(rig.animation_data.nla_tracks):
            rig.animation_data.nla_tracks.remove(tr)

    sc, _ = configure_ortho_scene(
        [mesh],
        cam_pos=(2.2, -2.2, 0.96),
        aim_pt=(0.0, 0.0, 0.88),
        ortho_scale=2.20,
        res_x=224,
        res_y=256,
    )
    mat = mesh.data.materials[0]
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bc_link = bsdf.inputs["Base Color"].links[0] if bsdf.inputs["Base Color"].is_linked else None
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs[0].default_value = 0.55
    if bc_link:
        nt.links.new(bc_link.from_socket, mix.inputs[6])
        nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])

    tints = [
        (1.00, 0.58, 0.28, 1.0),  # saffron bystander
        (0.28, 0.85, 0.80, 1.0),  # lagoon kurta crowd
        (0.95, 0.82, 0.35, 1.0),  # banana gold spectator
        (0.85, 0.45, 0.78, 1.0),  # neon bazaar shopper
    ]
    poses = [
        ("idle_hero", 0.25),
        ("taunt_toss", 0.35),
        ("car_roof_gesture", 0.45),
        ("idle_hero", 0.70),
    ]
    out_dir = os.path.join(RAW_DIR, "bystanders")
    os.makedirs(out_dir, exist_ok=True)
    for idx, ((clip, frac), tint) in enumerate(zip(poses, tints)):
        mix.inputs[7].default_value = tint
        set_action_fraction(rig, clip, frac)
        sc.render.filepath = os.path.join(out_dir, f"{idx:02d}.png")
        bpy.ops.render.render(write_still=True)


def render_props_sprites():
    blend_path = os.path.join(ROOT, "work", "blends", "props_madurai.blend")
    bpy.ops.wm.open_mainfile(filepath=blend_path)

    # 1. Auto Rickshaw 2-frame side-profile strip facing right
    auto = bpy.data.objects["SM_AutoRickshaw"]
    # Rotate auto front (-Y) toward +X (right) via Z rotation +90 deg
    auto.rotation_euler = (0.0, 0.0, math.pi / 2)
    sc, _ = configure_ortho_scene(
        [auto],
        cam_pos=(0.35, -4.5, 0.92),
        aim_pt=(0.0, 0.0, 0.82),
        ortho_scale=2.35,
        res_x=320,
        res_y=256,
    )
    out_auto = os.path.join(RAW_DIR, "auto_rickshaw")
    os.makedirs(out_auto, exist_ok=True)
    for idx, (dz, rx) in enumerate(((0.0, 0.0), (0.032, math.radians(-2.2)))):
        auto.location = (0.0, 0.0, dz)
        auto.rotation_euler = (0.0, rx, math.pi / 2)
        bpy.context.view_layer.update()
        sc.render.filepath = os.path.join(out_auto, f"{idx:02d}.png")
        bpy.ops.render.render(write_still=True)

    # 2. Trophy single clean hero icon
    trophy = bpy.data.objects["SM_Trophy"]
    sc, _ = configure_ortho_scene(
        [trophy],
        cam_pos=(1.1, -1.8, 0.62),
        aim_pt=(0.0, 0.0, 0.40),
        ortho_scale=1.05,
        res_x=256,
        res_y=256,
    )
    out_tr = os.path.join(RAW_DIR, "trophy")
    os.makedirs(out_tr, exist_ok=True)
    sc.render.filepath = os.path.join(out_tr, "00.png")
    bpy.ops.render.render(write_still=True)


def main():
    render_character_combat("inbaraj", "inbaraj_rebuilt.blend", "Inbaraj_Rig", "Inbaraj_Mesh")
    render_character_combat("maya", "maya_rebuilt.blend", "Maya_Rig", "Maya_Mesh")
    render_character_combat("easwaran", "easwaran_rebuilt.blend", "Easwaran_Rig", "Easwaran_Mesh")
    if "--characters" not in sys.argv:
        render_bystanders()
        render_props_sprites()
    print("@@SPRITES_RAW_DONE@@")


if __name__ == "__main__":
    main()
