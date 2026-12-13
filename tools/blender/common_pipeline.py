"""Shared Blender 5.3 asset rebuild, baking, animation, NPR outline, and GLB/Draco export utilities."""
import json
import math
import os
import subprocess
import sys

import bmesh
import bpy
from bpy_extras import anim_utils
from mathutils import Euler, Quaternion, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
SKILLS_DIR = os.path.join(ROOT, ".agents", "skills")

for rel in (
    "blender-asset-qa/scripts",
    "blender-game-optimization/scripts",
    "blender-character-rigging/scripts",
    "blender-retopology-uv/scripts",
    "blender-texture-baking/scripts",
    "blender-texturing/scripts",
    "blender-stylized-npr/scripts",
    "blender-animation/scripts",
    "blender-clothing/scripts",
):
    p = os.path.join(SKILLS_DIR, rel)
    if p not in sys.path:
        sys.path.insert(0, p)

import _bpyx as bx  # noqa: E402
import bake_maps  # noqa: E402
import loop_check  # noqa: E402
import qa_check  # noqa: E402
import toon_setup  # noqa: E402
import uv_pack  # noqa: E402

try:
    import smart_material  # noqa: E402
except Exception:
    smart_material = None


CANONICAL_6_CLIPS = (
    "idle_hero",
    "run_chase",
    "jump",
    "slide",
    "punch_combo",
    "car_roof_gesture",
)

ADDITIVE_4_CLIPS = (
    "taunt_toss",
    "stumble",
    "clash_block",
    "clash_knockout",
)


def clean_scene():
    """Start from a clean empty scene cleanly without orphan data."""
    bpy.ops.wm.read_factory_settings(use_empty=True)


def set_ground_zero(ob, extra_z_offset=0.0):
    """Shift vertices (or object location if no armature) so min world Z == 0.0 + extra_z_offset."""
    bx.object_mode()
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    eo = ob.evaluated_get(dg)
    me = eo.to_mesh()
    try:
        zs = [(ob.matrix_world @ v.co).z for v in me.vertices]
        if not zs:
            return 0.0
        min_z = min(zs)
    finally:
        eo.to_mesh_clear()

    dz = -min_z + extra_z_offset
    if abs(dz) < 1e-6:
        return 0.0

    # Shift object-space vertices directly so mesh rest feet sit cleanly at z = 0 without child offset
    inv3 = ob.matrix_world.inverted().to_3x3()
    local_dz = inv3 @ Vector((0.0, 0.0, dz))
    for v in ob.data.vertices:
        v.co += local_dz
    ob.data.update()
    bpy.context.view_layer.update()
    return dz


def heal_mesh(ob, weld_dist=0.00012, remove_back_to_back=True):
    """Eliminate non-manifold edges, winding errors, degenerate tris, loose verts, and UV seam cracks."""
    bx.object_mode()
    bx.select_only([ob])
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.verts.ensure_lookup_table()
    bm.edges.ensure_lookup_table()
    bm.faces.ensure_lookup_table()

    # 1. Remove loose geometry and merge duplicate vertices within tight weld_dist
    loose_v = [v for v in bm.verts if not v.link_faces]
    if loose_v:
        bmesh.ops.delete(bm, geom=loose_v, context="VERTS")
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=weld_dist)

    # 2. Collapse zero-area faces (< 1e-8) and degenerate zero-length edges
    bm.edges.ensure_lookup_table()
    tiny_edges = [e for e in bm.edges if e.calc_length() < 1e-6]
    if tiny_edges:
        bmesh.ops.collapse(bm, edges=tiny_edges, uvs=True)

    bm.faces.ensure_lookup_table()
    degen_faces = [f for f in bm.faces if f.calc_area() < 1e-8]
    if degen_faces:
        bmesh.ops.delete(bm, geom=degen_faces, context="FACES_ONLY")

    # 3. Clean interior non-manifold faces if connected to 3+ faces on shared edges
    bm.edges.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    non_manifold_edges = [e for e in bm.edges if len(e.link_faces) > 2]
    interior_faces = set()
    for e in non_manifold_edges:
        sorted_f = sorted(e.link_faces, key=lambda f: f.calc_area())
        # Keep the 2 outer boundary faces; drop smallest interior bridge face
        for f in sorted_f[:-2]:
            interior_faces.add(f)
    if interior_faces:
        bmesh.ops.delete(bm, geom=list(interior_faces), context="FACES")

    # 4. Delete duplicate & exact back-to-back opposing faces sharing the same rounded vertex coords
    if remove_back_to_back:
        seen = {}
        dups = []
        bm.faces.ensure_lookup_table()
        for f in bm.faces:
            key = tuple(sorted((round(v.co.x, 4), round(v.co.y, 4), round(v.co.z, 4)) for v in f.verts))
            if key in seen:
                dups.append(f)
            else:
                seen[key] = f
        if dups:
            bmesh.ops.delete(bm, geom=dups, context="FACES")

    # 5. Triangulate any n-gons/non-planar quads? Keep clean quads for deformation, only split concave n-gons > 4
    bm.faces.ensure_lookup_table()
    ngons = [f for f in bm.faces if len(f.verts) > 4]
    if ngons:
        bmesh.ops.triangulate(bm, faces=ngons)

    # 6. Recalculate outward consistent normals across connected shells
    bm.faces.ensure_lookup_table()
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))

    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()


def count_zero_uv_faces(ob, uv_layer_name=None, min_area=1e-7):
    """Count mesh faces whose UV area is below min_area."""
    me = ob.data
    uv = me.uv_layers.get(uv_layer_name) if uv_layer_name else (me.uv_layers.active if me.uv_layers else None)
    if uv is None:
        return len(me.polygons)
    zero = 0
    for poly in me.polygons:
        pts = [uv.data[li].uv for li in poly.loop_indices]
        if len(pts) < 3:
            zero += 1
            continue
        p0 = pts[0]
        area = 0.0
        for i in range(1, len(pts) - 1):
            a = pts[i] - p0
            b = pts[i + 1] - p0
            area += abs(a.x * b.y - a.y * b.x) * 0.5
        if area < min_area:
            zero += 1
    return zero


def heal_zero_uvs_in_place(ob, min_area=5e-6):
    """Expand any collapsed or ultra-skinny UV faces slightly in place so zero_uv == 0 even after quantization."""
    me = ob.data
    uv = me.uv_layers.active
    if uv is None:
        return 0
    fixed = 0
    for poly in me.polygons:
        pts = [uv.data[li].uv.copy() for li in poly.loop_indices]
        if len(pts) < 3:
            continue
        p0 = pts[0]
        area = 0.0
        for i in range(1, len(pts) - 1):
            a = pts[i] - p0
            b = pts[i + 1] - p0
            area += abs(a.x * b.y - a.y * b.x) * 0.5
        if area < min_area:
            cx = sum(p.x for p in pts) / len(pts)
            cy = sum(p.y for p in pts) / len(pts)
            r = 0.0035
            n = len(poly.loop_indices)
            for k, li in enumerate(poly.loop_indices):
                ang = (2.0 * math.pi * k) / n
                uv.data[li].uv.x = max(0.001, min(0.999, cx + r * math.cos(ang)))
                uv.data[li].uv.y = max(0.001, min(0.999, cy + r * math.sin(ang)))
            fixed += 1
    me.update()
    return fixed


def build_clean_uv_and_repack(ob, target_uv_name="UVMap", res=512, margin_px=6):
    """Unwrap clean contiguous islands via Smart Project and pack compactly with zero collapsed UV faces."""
    bx.object_mode()
    uvs = ob.data.uv_layers
    uv = uvs.get(target_uv_name) or uvs.new(name=target_uv_name)
    uvs.active = uv

    bx.select_only([ob])
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.mark_seam(clear=True)
    bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=margin_px / res, scale_to_bounds=False)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(
        rotate=True,
        rotate_method="ANY",
        scale=True,
        shape_method="AABB",
        margin_method="FRACTION",
        margin=margin_px / res,
    )
    bpy.ops.object.mode_set(mode="OBJECT")

    fixed = heal_zero_uvs_in_place(ob)
    zero_n = count_zero_uv_faces(ob, target_uv_name)
    return {"res": {"ok": True, "method": "smart_project", "fixed_zero_uv": fixed, "uv_maps": [u.name for u in ob.data.uv_layers]}, "zero_uv_faces": zero_n}


def ensure_principled_material(
    ob,
    mat_name,
    base_color_path=None,
    normal_path=None,
    orm_path=None,
    roughness=0.68,
    metallic=0.0,
):
    """Build or reset clean single-sided Principled BSDF material for glTF 2.0 export."""
    mat = bpy.data.materials.get(mat_name) or bpy.data.materials.new(mat_name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (400, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (100, 0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.25
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    if base_color_path and os.path.exists(base_color_path):
        img_bc = bpy.data.images.load(base_color_path, check_existing=True)
        img_bc.colorspace_settings.name = "sRGB"
        tex_bc = nt.nodes.new("ShaderNodeTexImage")
        tex_bc.location = (-280, 220)
        tex_bc.image = img_bc
        nt.links.new(tex_bc.outputs["Color"], bsdf.inputs["Base Color"])

    if normal_path and os.path.exists(normal_path):
        img_n = bpy.data.images.load(normal_path, check_existing=True)
        img_n.colorspace_settings.name = "Non-Color"
        tex_n = nt.nodes.new("ShaderNodeTexImage")
        tex_n.location = (-460, -140)
        tex_n.image = img_n
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.location = (-160, -140)
        nt.links.new(tex_n.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    if orm_path and os.path.exists(orm_path):
        img_o = bpy.data.images.load(orm_path, check_existing=True)
        img_o.colorspace_settings.name = "Non-Color"
        tex_o = nt.nodes.new("ShaderNodeTexImage")
        tex_o.location = (-460, 40)
        tex_o.image = img_o
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        sep.location = (-180, 40)
        nt.links.new(tex_o.outputs["Color"], sep.inputs["Color"])
        nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
        nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    ob.data.materials.clear()
    ob.data.materials.append(mat)
    return mat


def bake_from_sources_to_clean_uv(
    target_ob,
    source_obs,
    out_dir,
    stem,
    res=1024,
    samples=32,
    apply_smart_wear=False,
    wear=0.22,
    grime=0.25,
    dust=0.14,
):
    """Bake BaseColor, Normal, AO, Curvature onto target_ob's active UVMap, optionally composite subtle wear."""
    os.makedirs(out_dir, exist_ok=True)
    # Bake BaseColor from source_obs
    maps = ["basecolor", "normal", "ao", "curvature"]
    res_bake = bake_maps.run(
        low=target_ob.name,
        high=[o.name for o in source_obs] if source_obs else None,
        maps=maps,
        res=res,
        samples=samples,
        margin_px=12,
        out=out_dir,
        name=stem,
        device="GPU",
    )

    baked_maps = {k: bpy.path.abspath(v) for k, v in res_bake.get("maps", {}).items()}
    bc_path = baked_maps.get("basecolor")
    nm_path = baked_maps.get("normal")
    ao_path = baked_maps.get("ao")
    curv_path = baked_maps.get("curvature")

    if apply_smart_wear and smart_material is not None and bc_path and curv_path and ao_path:
        ensure_principled_material(target_ob, f"M_{stem}", base_color_path=bc_path, normal_path=nm_path)
        smart_material.run(
            objects=[target_ob.name],
            wear=wear,
            grime=grime,
            dust=dust,
            breakup=0.2,
            curvature_map=curv_path,
            ao_map=ao_path,
        )
        # Re-bake modified BaseColor back to final T_<stem>_C.png
        res2 = bake_maps.run(
            low=target_ob.name,
            maps=["basecolor"],
            res=res,
            samples=max(8, samples // 2),
            margin_px=12,
            out=out_dir,
            name=f"{stem}_final",
            device="GPU",
        )
        smart_material.run(objects=[target_ob.name], remove=True)
        bc_path = bpy.path.abspath(res2.get("maps", {}).get("basecolor", bc_path))

    return {
        "basecolor": bc_path,
        "normal": nm_path,
        "ao": ao_path,
        "curvature": curv_path,
    }


def apply_smooth_outline_normals(ob, attr_name="NPR_OutlineNormal"):
    """Bake welded object-space vertex normals into POINT-domain FLOAT_COLOR attr (zero vertex splitting)."""
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.normal_update()
    accum = {}
    for v in bm.verts:
        k = (round(v.co.x, 4), round(v.co.y, 4), round(v.co.z, 4))
        n = accum.get(k)
        accum[k] = v.normal.copy() if n is None else (n + v.normal)
    for k, n in accum.items():
        accum[k] = n.normalized() if n.length > 1e-8 else Vector((0.0, 0.0, 1.0))

    ca = me.color_attributes.get(attr_name) or me.color_attributes.new(
        name=attr_name, type="FLOAT_COLOR", domain="POINT"
    )
    if ca.domain != "POINT":
        me.color_attributes.remove(ca)
        ca = me.color_attributes.new(name=attr_name, type="FLOAT_COLOR", domain="POINT")

    for v in bm.verts:
        k = (round(v.co.x, 4), round(v.co.y, 4), round(v.co.z, 4))
        n = accum.get(k, v.normal)
        ca.data[v.index].color = (n.x * 0.5 + 0.5, n.y * 0.5 + 0.5, n.z * 0.5 + 0.5, 1.0)
    bm.free()
    me.color_attributes.active_color = ca
    me.update()
    for slot in ob.material_slots:
        if slot.material:
            slot.material.use_backface_culling = True
    return True


def _get_channelbag(rig, action):
    rig.animation_data_create()
    rig.animation_data.action = action
    ad = rig.animation_data
    if ad.action_slot is None:
        ad.action_slot = next(iter(ad.action_suitable_slots), None)
    slot = ad.action_slot
    if slot is None:
        slot = action.slots.new(id_type="OBJECT", name=rig.name)
        ad.action_slot = slot
    return anim_utils.action_get_channelbag_for_slot(action, slot)


def _pose_euler(pb, rx_deg=0.0, ry_deg=0.0, rz_deg=0.0):
    prev_mode = pb.rotation_mode
    eul = Euler((math.radians(rx_deg), math.radians(ry_deg), math.radians(rz_deg)), "XYZ")
    if prev_mode == "QUATERNION":
        pb.rotation_quaternion = eul.to_quaternion()
    else:
        pb.rotation_mode = "XYZ"
        pb.rotation_euler = eul


def _reset_pose(rig):
    for pb in rig.pose.bones:
        pb.location = (0.0, 0.0, 0.0)
        if pb.rotation_mode == "QUATERNION":
            pb.rotation_quaternion = Quaternion((1.0, 0.0, 0.0, 0.0))
        else:
            pb.rotation_euler = (0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)


def _key_all_bones(rig, frame):
    for pb in rig.pose.bones:
        if pb.rotation_mode == "QUATERNION":
            pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)
        else:
            pb.keyframe_insert(data_path="rotation_euler", frame=frame)
        if pb.name in ("root", "spine"):
            pb.keyframe_insert(data_path="location", frame=frame)


def _find_bone(rig, *candidates):
    for c in candidates:
        pb = rig.pose.bones.get(c)
        if pb is not None:
            return pb
    return None


def _apply_pose_map(rig, pose_dict, loc_dict=None):
    _reset_pose(rig)
    for bname, rot in pose_dict.items():
        pb = rig.pose.bones.get(bname)
        if pb is not None:
            _pose_euler(pb, *rot)
    if loc_dict:
        for bname, loc in loc_dict.items():
            pb = rig.pose.bones.get(bname)
            if pb is not None:
                pb.location = Vector(loc)


def create_additive_clips(rig):
    """Create any missing taunt_toss, stumble, clash_block, clash_knockout clips cleanly."""
    rig.animation_data_create()
    created = []

    def make_clip(name, total_frames, keyframes, cyclic=False):
        if bpy.data.actions.get(name):
            act = bpy.data.actions[name]
            bpy.data.actions.remove(act)
        act = bpy.data.actions.new(name=name)
        act.use_fake_user = True
        act.use_cyclic = cyclic
        rig.animation_data.action = act
        for f, (poses, locs) in keyframes.items():
            bpy.context.scene.frame_set(f)
            _apply_pose_map(rig, poses, locs)
            _key_all_bones(rig, f)
        act.frame_range = (1, total_frames)
        if cyclic:
            loop_check.run(object=rig.name, action=name, frames=(1, total_frames), fix=True)
        created.append(name)

    # 1. taunt_toss (Easwaran tossing roadside hardware prop backward toward runner, 28 frames)
    make_clip(
        "taunt_toss",
        28,
        {
            1: ({"spine.001": (4, 0, -10), "spine.004": (0, 0, -16), "upper_arm.R": (-20, 0, -35), "forearm.R": (-60, 0, 0), "thigh.L": (-14, 0, 0), "shin.L": (26, 0, 0), "thigh.R": (12, 0, 0), "shin.R": (18, 0, 0)}, {}),
            8: ({"spine.001": (-8, 6, 36), "spine.004": (10, -4, 34), "spine.005": (4, 0, -28), "upper_arm.R": (-75, 25, 40), "forearm.R": (-90, 0, 0), "upper_arm.L": (25, 0, -22), "forearm.L": (-35, 0, 0), "thigh.L": (10, 0, 0), "shin.L": (18, 0, 0), "thigh.R": (-16, 0, 0), "shin.R": (22, 0, 0)}, {"spine": (0, 0, 0.03)}),
            16: ({"spine.001": (12, -8, -42), "spine.004": (-12, 0, -36), "spine.005": (-6, 0, 42), "upper_arm.R": (-110, -15, -55), "forearm.R": (-12, 0, 0), "hand.R": (25, 0, 0), "upper_arm.L": (-30, 0, 20), "forearm.L": (-48, 0, 0), "thigh.L": (-24, 0, 0), "shin.L": (34, 0, 0)}, {"spine": (0, 0, 0.06)}),
            28: ({"spine.001": (6, 0, 0), "upper_arm.R": (-15, 0, -20), "forearm.R": (-42, 0, 0), "thigh.L": (-12, 0, 0), "shin.L": (24, 0, 0), "thigh.R": (10, 0, 0), "shin.R": (18, 0, 0)}, {}),
        },
        cyclic=False,
    )

    # 2. stumble (runner trip recoil & rapid snap recovery, 24 frames)
    make_clip(
        "stumble",
        24,
        {
            1: ({"spine.001": (12, 0, 0), "upper_arm.L": (-20, 0, -25), "upper_arm.R": (20, 0, 25)}, {}),
            6: ({"spine.001": (32, -8, -14), "spine.003": (18, 0, 10), "spine.005": (-18, 0, 0), "upper_arm.L": (-65, -20, 45), "forearm.L": (-35, 0, 0), "upper_arm.R": (-55, 25, -45), "forearm.R": (-35, 0, 0), "thigh.L": (-48, 0, 0), "shin.L": (78, 0, 0), "thigh.R": (24, 0, 0), "shin.R": (32, 0, 0)}, {"spine": (0, 0, -0.14)}),
            14: ({"spine.001": (-10, 6, 12), "spine.005": (10, 0, 0), "upper_arm.L": (25, 0, -35), "upper_arm.R": (-28, 0, 38), "thigh.L": (-18, 0, 0), "shin.L": (30, 0, 0), "thigh.R": (-28, 0, 0), "shin.R": (46, 0, 0)}, {"spine": (0, 0, -0.04)}),
            24: ({"spine.001": (10, 0, 0), "upper_arm.L": (-15, 0, -18), "upper_arm.R": (15, 0, 18)}, {}),
        },
        cyclic=False,
    )

    # 3. clash_block (crossed forearm power guard, cyclic 24 frames)
    make_clip(
        "clash_block",
        24,
        {
            1: ({"spine.001": (-6, 0, -18), "spine.003": (8, 0, 12), "spine.005": (4, 0, 6), "upper_arm.L": (-68, 35, 22), "forearm.L": (-105, 0, -18), "upper_arm.R": (-74, -35, -26), "forearm.R": (-110, 0, 20), "thigh.L": (-32, 0, 10), "shin.L": (46, 0, 0), "thigh.R": (18, 0, -10), "shin.R": (36, 0, 0)}, {"spine": (0, 0, -0.10)}),
            12: ({"spine.001": (-10, 0, -18), "spine.003": (10, 0, 14), "spine.005": (6, 0, 4), "upper_arm.L": (-74, 38, 25), "forearm.L": (-112, 0, -20), "upper_arm.R": (-80, -38, -28), "forearm.R": (-116, 0, 22), "thigh.L": (-38, 0, 12), "shin.L": (54, 0, 0), "thigh.R": (22, 0, -12), "shin.R": (42, 0, 0)}, {"spine": (0, 0, -0.14)}),
            24: ({"spine.001": (-6, 0, -18), "spine.003": (8, 0, 12), "spine.005": (4, 0, 6), "upper_arm.L": (-68, 35, 22), "forearm.L": (-105, 0, -18), "upper_arm.R": (-74, -35, -26), "forearm.R": (-110, 0, 20), "thigh.L": (-32, 0, 10), "shin.L": (46, 0, 0), "thigh.R": (18, 0, -10), "shin.R": (36, 0, 0)}, {"spine": (0, 0, -0.10)}),
        },
        cyclic=True,
    )

    # 4. clash_knockout (dramatic backward knockback spin + knee buckle, 34 frames)
    make_clip(
        "clash_knockout",
        34,
        {
            1: ({"spine.001": (0, 0, 0)}, {}),
            8: ({"spine.001": (-34, 8, -22), "spine.003": (-20, 0, -15), "spine.005": (-26, 12, -20), "upper_arm.L": (-95, 0, -55), "forearm.L": (-25, 0, 0), "upper_arm.R": (-85, 0, 60), "forearm.R": (-20, 0, 0), "thigh.L": (-35, 0, 0), "shin.L": (20, 0, 0), "thigh.R": (-12, 0, 0), "shin.R": (42, 0, 0)}, {"spine": (0, 0.14, 0.08)}),
            20: ({"spine.001": (-58, 12, -38), "spine.003": (-22, 0, -18), "spine.005": (-18, 0, 18), "upper_arm.L": (-115, 0, -70), "upper_arm.R": (-105, 0, 72), "thigh.L": (-60, 0, 15), "shin.L": (85, 0, 0), "thigh.R": (-42, 0, -15), "shin.R": (72, 0, 0)}, {"spine": (0, 0.30, -0.26)}),
            34: ({"spine.001": (-72, 16, -44), "upper_arm.L": (-120, 0, -75), "upper_arm.R": (-110, 0, 75), "thigh.L": (-68, 0, 18), "shin.L": (95, 0, 0), "thigh.R": (-54, 0, -18), "shin.R": (88, 0, 0)}, {"spine": (0, 0.44, -0.46)}),
        },
        cyclic=False,
    )

    _reset_pose(rig)
    return created


def push_actions_to_nla(rig, clip_names):
    """Bind all requested clips onto clean muted CLIP_<name> NLA tracks for deterministic GLB export."""
    rig.animation_data_create()
    ad = rig.animation_data
    for t in list(ad.nla_tracks):
        ad.nla_tracks.remove(t)
    exported = []
    for cname in clip_names:
        act = bpy.data.actions.get(cname)
        if act is None:
            continue
        act.use_fake_user = True
        tr = ad.nla_tracks.new()
        tr.name = cname
        st = tr.strips.new(cname, int(round(act.frame_range[0])), act)
        st.name = cname
        tr.mute = True
        exported.append(cname)
    if exported:
        ad.action = bpy.data.actions[exported[0]]
    return exported


def transfer_actions_between_rigs(src_rig, dst_rig, clip_names, height_ratio=1.0):
    """Copy keyframed actions cleanly between matching 36-bone game rigs scaling root Z translation."""
    src_rig.animation_data_create()
    dst_rig.animation_data_create()
    copied = []
    for cname in clip_names:
        src_act = bpy.data.actions.get(cname)
        if src_act is None:
            continue
        # Remove old copy if exists under TEMP prefix, rename on dst
        dst_act = src_act.copy()
        dst_act.name = f"TMP_{dst_rig.name}_{cname}"
        dst_act.use_fake_user = True
        # Scale location channels on spine / root to preserve foot plant across heights
        cb = _get_channelbag(dst_rig, dst_act)
        if cb and abs(height_ratio - 1.0) > 1e-4:
            for fc in cb.fcurves:
                if ".location" in fc.data_path:
                    for kp in fc.keyframe_points:
                        kp.co.y *= height_ratio
                        kp.handle_left.y *= height_ratio
                        kp.handle_right.y *= height_ratio
                    fc.update()
        copied.append((cname, dst_act))
    return copied


def export_and_optimize_glb(objects_to_export, raw_glb_path, out_glb_path, tex_size=512, has_color_attr=True, has_morphs=False):
    """Export selection to GLB and run gltf-transform optimize (Draco + WebP) preserving COLOR_0, JOINTS, and clips."""
    os.makedirs(os.path.dirname(raw_glb_path), exist_ok=True)
    os.makedirs(os.path.dirname(out_glb_path), exist_ok=True)

    bx.object_mode()
    bx.select_only(objects_to_export)

    kwargs = dict(
        filepath=raw_glb_path,
        use_selection=True,
        export_format="GLB",
        export_normals=True,
        export_tangents=False,
        export_attributes=True,
        export_all_vertex_colors=has_color_attr,
        export_active_vertex_color_when_no_material=has_color_attr,
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_nla_strips=False,
        export_optimize_animation_size=True,
        export_anim_slide_to_zero=True,
        export_def_bones=False,
        export_morph=has_morphs,
        export_apply=False,
    )
    if has_color_attr:
        kwargs["export_vertex_color"] = "ACTIVE"

    bpy.ops.export_scene.gltf(**kwargs)

    # Multi-stage GLTF optimization preserving COLOR_0, JOINTS, WebP textures & 10 animation clips <= budget
    cli = os.path.join(ROOT, "node_modules", "@gltf-transform", "cli", "bin", "cli.js")
    s1 = raw_glb_path + ".s1.glb"
    s2 = raw_glb_path + ".s2.glb"
    s3 = raw_glb_path + ".s3.glb"

    def run_cli(args):
        proc = subprocess.run(["node", cli, *args], cwd=ROOT, capture_output=True, text=True)
        if proc.returncode != 0:
            raise RuntimeError(f"gltf-transform {' '.join(args)} failed ({proc.returncode}):\n{proc.stdout}\n{proc.stderr}")

    opt_args = [
        "optimize",
        raw_glb_path,
        s1,
        "--compress",
        "false",
        "--simplify",
        "false",
        "--texture-compress",
        "webp",
        "--texture-size",
        str(tex_size),
        "--prune-attributes",
        "false",
    ]

    run_cli(opt_args)
    run_cli(["webp", s1, s2, "--quality", "66"])
    run_cli(["resample", s2, s3, "--tolerance", "0.015"])
    # Preserve narrow finger caps and the small UV islands on skinned characters.
    precision = "14" if any(ob.type == "ARMATURE" for ob in objects_to_export) else "12"
    run_cli([
        "draco",
        s3,
        out_glb_path,
        "--quantize-position", precision,
        "--quantize-normal", "8",
        "--quantize-texcoord", precision,
        "--quantize-color", "7",
        "--quantize-generic", "8",
        "--encode-speed", "2",
    ])
    for tmp in (s1, s2, s3):
        if os.path.exists(tmp):
            os.unlink(tmp)

    size_kb = os.path.getsize(out_glb_path) / 1024.0
    return {"raw_glb": raw_glb_path, "out_glb": out_glb_path, "size_kb": round(size_kb, 1)}


def run_qa_summary(mesh_name, rig_name=None, budget="mobile"):
    qa = qa_check.run(objects=[mesh_name], profile="game")
    if rig_name:
        import rig_check  # noqa: E402
        rc = rig_check.run(armature=rig_name, profile="unity")
    else:
        rc = {"pass": True}
    return {"qa": qa, "rig": rc}
