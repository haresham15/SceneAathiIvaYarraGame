"""Build stylized 1970s Madurai 3D props: SM_AmbassadorCar (runtime GLB + roof_dent morph),
SM_AutoRickshaw & SM_Trophy (render sources for 2D sprite sheets).
"""
import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

THIS_DIR = os.path.dirname(os.path.abspath(__file__))
if THIS_DIR not in sys.path:
    sys.path.insert(0, THIS_DIR)

import common_pipeline as cp  # noqa: E402
import mesh_stats  # noqa: E402
import qa_check  # noqa: E402

ROOT = cp.ROOT
TEX_DIR = os.path.join(ROOT, "work", "textures", "props")
WORK_BLEND = os.path.join(ROOT, "work", "blends", "props_madurai.blend")
BUILD_CAR_GLB = os.path.join(ROOT, "build", "models", "ambassador_car_raw.glb")
OUT_CAR_GLB = os.path.join(ROOT, "public", "models", "ambassador_car.glb")


def paint_new_faces(bm, prev_faces, rgba):
    """Paint all faces created since prev_faces snapshot (immune to bevel/subdivide vertex replacement!)."""
    layer = bm.loops.layers.color.get("Col") or bm.loops.layers.color.new("Col")
    for f in bm.faces:
        if f not in prev_faces:
            for loop in f.loops:
                loop[layer] = rgba


def add_painted_box(bm, center, size, rgba, bevel=0.0, segs=2):
    prev = set(bm.faces)
    cx, cy, cz = center
    sx, sy, sz = size
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((cx, cy, cz)) @ Matrix.Diagonal((sx, sy, sz, 1.0)))
    verts = ret["verts"]
    if bevel > 0.0:
        edges = list({e for v in verts for e in v.link_edges})
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=segs, affect="EDGES", clamp_overlap=True)
    paint_new_faces(bm, prev, rgba)


def add_painted_cylinder(bm, center, radius, depth, rgba, segs=16, rot_euler=(0, 0, 0)):
    prev = set(bm.faces)
    rot_m = Euler(rot_euler, "XYZ").to_matrix().to_4x4()
    mat = Matrix.Translation(center) @ rot_m
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=radius,
        radius2=radius,
        depth=depth,
        matrix=mat,
    )
    paint_new_faces(bm, prev, rgba)


def create_material_vertex_colored(name, color_attr="Col", roughness=0.52, metallic=0.15, paint_cab_glass=False):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (400, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (120, 0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    attr = nt.nodes.new("ShaderNodeAttribute")
    attr.attribute_name = color_attr
    attr.location = (-220, 120)

    col_sock = attr.outputs["Color"]
    if paint_cab_glass:
        # Paint crisp dark-slate windshield, rear glass, and side quarter windows flush onto bevelled cab!
        geom = nt.nodes.new("ShaderNodeNewGeometry")
        sep = nt.nodes.new("ShaderNodeSeparateXYZ")
        nt.links.new(geom.outputs["Position"], sep.inputs["Vector"])

        def _band(sock, lo, hi):
            m1 = nt.nodes.new("ShaderNodeMapRange")
            m1.clamp = True
            nt.links.new(sock, m1.inputs["Value"])
            m1.inputs["From Min"].default_value = lo - 0.015
            m1.inputs["From Max"].default_value = lo + 0.015
            m2 = nt.nodes.new("ShaderNodeMapRange")
            m2.clamp = True
            nt.links.new(sock, m2.inputs["Value"])
            m2.inputs["From Min"].default_value = hi - 0.015
            m2.inputs["From Max"].default_value = hi + 0.015
            inv = nt.nodes.new("ShaderNodeMath")
            inv.operation = "SUBTRACT"
            inv.inputs[0].default_value = 1.0
            nt.links.new(m2.outputs["Result"], inv.inputs[1])
            mul = nt.nodes.new("ShaderNodeMath")
            mul.operation = "MULTIPLY"
            nt.links.new(m1.outputs["Result"], mul.inputs[0])
            nt.links.new(inv.outputs["Value"], mul.inputs[1])
            return mul.outputs["Value"]

        z_win = _band(sep.outputs["Z"], 0.99, 1.29)
        ax = nt.nodes.new("ShaderNodeMath")
        ax.operation = "ABSOLUTE"
        nt.links.new(sep.outputs["X"], ax.inputs[0])

        # Front/back windshield: |x| < 0.50 AND y outside (-0.52..0.82); Side glass: |x| > 0.50 AND -0.52 < y < 0.82
        in_fb_x = _band(ax.outputs["Value"], -0.1, 0.50)
        in_fb_y = _band(sep.outputs["Y"], -0.52, 0.82)
        not_fb_y = nt.nodes.new("ShaderNodeMath")
        not_fb_y.operation = "SUBTRACT"
        not_fb_y.inputs[0].default_value = 1.0
        nt.links.new(in_fb_y, not_fb_y.inputs[1])
        m_fb = nt.nodes.new("ShaderNodeMath")
        m_fb.operation = "MULTIPLY"
        nt.links.new(in_fb_x, m_fb.inputs[0])
        nt.links.new(not_fb_y.outputs["Value"], m_fb.inputs[1])

        in_side_x = _band(ax.outputs["Value"], 0.52, 1.2)
        # Split side window into front+rear doors around center B-pillar (y in 0.08..0.22)
        m_side = nt.nodes.new("ShaderNodeMath")
        m_side.operation = "MULTIPLY"
        nt.links.new(in_side_x, m_side.inputs[0])
        nt.links.new(in_fb_y, m_side.inputs[1])
        pillar = _band(sep.outputs["Y"], 0.11, 0.21)
        not_pil = nt.nodes.new("ShaderNodeMath")
        not_pil.operation = "SUBTRACT"
        not_pil.inputs[0].default_value = 1.0
        nt.links.new(pillar, not_pil.inputs[1])
        m_side2 = nt.nodes.new("ShaderNodeMath")
        m_side2.operation = "MULTIPLY"
        nt.links.new(m_side.outputs["Value"], m_side2.inputs[0])
        nt.links.new(not_pil.outputs["Value"], m_side2.inputs[1])

        win_xy = nt.nodes.new("ShaderNodeMath")
        win_xy.operation = "MAXIMUM"
        nt.links.new(m_fb.outputs["Value"], win_xy.inputs[0])
        nt.links.new(m_side2.outputs["Value"], win_xy.inputs[1])

        win_mask = nt.nodes.new("ShaderNodeMath")
        win_mask.operation = "MULTIPLY"
        nt.links.new(z_win, win_mask.inputs[0])
        nt.links.new(win_xy.outputs["Value"], win_mask.inputs[1])

        mx = nt.nodes.new("ShaderNodeMix")
        mx.data_type = "RGBA"
        nt.links.new(win_mask.outputs["Value"], mx.inputs[0])
        nt.links.new(col_sock, mx.inputs[6])
        mx.inputs[7].default_value = (0.025, 0.032, 0.068, 1.0)
        col_sock = mx.outputs[2]

    nt.links.new(col_sock, bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def paint_region(bm, verts, rgba):
    """Assign linear sRGB vertex color onto all loops of faces belonging to verts."""
    layer = bm.loops.layers.color.get("Col") or bm.loops.layers.color.new("Col")
    vset = set(verts)
    for f in bm.faces:
        if all(v in vset for v in f.verts):
            for loop in f.loops:
                loop[layer] = rgba


def lin(hex_rgb):
    # bmesh.loops.layers.color stores sRGB 0..1 bytes which ShaderNodeAttribute decodes to linear
    r, g, b = ((hex_rgb >> 16) & 0xFF) / 255.0, ((hex_rgb >> 8) & 0xFF) / 255.0, (hex_rgb & 0xFF) / 255.0
    return (r, g, b, 1.0)


def build_ambassador_car():
    """Construct stylized 1970s Hindustan Ambassador (<=2,500 tris) with roof_dent shape key."""
    bm = bmesh.new()

    TEAL = lin(0x2A9D8F)
    TEAL_DARK = lin(0x1E7268)
    CREAM_GLASS = lin(0x2B3046)
    CHROME = lin(0xD8DCE0)
    RUBBER = lin(0x1A1822)
    WHITEWALL = lin(0xEEEAE2)
    HEADLIGHT = lin(0xFFD166)
    TAILLIGHT = lin(0xE63946)

    # 1. Lower hull body + rounded hood & trunk (Ambassador faces -Y, staggered cleanly so ZERO coplanar overlap!)
    add_painted_box(bm, (0.0, 0.0, 0.56), (1.64, 3.92, 0.62), TEAL, bevel=0.10)
    add_painted_box(bm, (0.0, -1.25, 0.78), (1.16, 1.28, 0.30), TEAL, bevel=0.11)
    add_painted_box(bm, (0.0, 1.38, 0.76), (1.32, 0.90, 0.26), TEAL_DARK, bevel=0.10)

    # Front fenders bulging cleanly proud outside hull sides (±0.85) + headlights/taillights
    for sx in (-0.67, 0.67):
        add_painted_box(bm, (sx, -1.32, 0.70), (0.36, 1.20, 0.36), TEAL, bevel=0.10)
        add_painted_cylinder(bm, (sx, -1.94, 0.68), 0.115, 0.07, HEADLIGHT, segs=12, rot_euler=(math.pi / 2, 0, 0))
        add_painted_box(bm, (sx, 1.94, 0.72), (0.14, 0.07, 0.16), TAILLIGHT, bevel=0.015)

    add_painted_box(bm, (0.0, -1.96, 0.56), (0.64, 0.09, 0.34), CHROME, bevel=0.02)
    add_painted_box(bm, (0.0, -1.96, 0.32), (1.64, 0.16, 0.11), CHROME, bevel=0.025)
    add_painted_box(bm, (0.0, 1.955, 0.32), (1.64, 0.16, 0.11), CHROME, bevel=0.025)

    # Classic sleek fastback Ambassador greenhouse arch (windows painted cleanly in pixel-space shader — zero protruding blocks!)
    prev_cab = set(bm.faces)
    ret_cab = bmesh.ops.create_cube(
        bm,
        size=1.0,
        matrix=Matrix.Translation((0.0, 0.16, 1.135)) @ Matrix.Diagonal((1.38, 1.92, 0.56, 1.0)),
    )
    cab_verts = ret_cab["verts"]
    for v in cab_verts:
        if v.co.z > 1.135:
            v.co.x *= 0.84
            v.co.y *= 0.82
    cab_edges = list({e for v in cab_verts for e in v.link_edges})
    bmesh.ops.bevel(bm, geom=cab_edges, offset=0.12, segments=3, affect="EDGES", clamp_overlap=True)
    top_faces = [f for f in bm.faces if f not in prev_cab and f.normal.z > 0.72]
    if top_faces:
        top_edges = list({e for f in top_faces for e in f.edges})
        bmesh.ops.subdivide_edges(bm, edges=top_edges, cuts=2, use_grid_fill=True)
    paint_new_faces(bm, prev_cab, TEAL)

    # 4 Wheels seated solidly into wheel wells (bottoms at z = 0.0)
    wheel_r = 0.32
    for wy in (-1.24, 1.24):
        for sx in (-0.77, 0.77):
            add_painted_cylinder(bm, (sx, wy, wheel_r), wheel_r, 0.20, RUBBER, segs=16, rot_euler=(0, math.pi / 2, 0))
            add_painted_cylinder(bm, (sx + (0.025 if sx > 0 else -0.025), wy, wheel_r), wheel_r * 0.62, 0.18, WHITEWALL, segs=12, rot_euler=(0, math.pi / 2, 0))
            add_painted_cylinder(bm, (sx + (0.04 if sx > 0 else -0.04), wy, wheel_r), wheel_r * 0.34, 0.17, CHROME, segs=10, rot_euler=(0, math.pi / 2, 0))

    me = bpy.data.meshes.new("SM_AmbassadorCar")
    bm.to_mesh(me)
    bm.free()

    ob = bpy.data.objects.new("SM_AmbassadorCar", me)
    bpy.context.scene.collection.objects.link(ob)

    # Weld vertices & purge any coplanar overlapping tri pairs before baking UVs & adding roof_dent!
    cp.heal_mesh(ob, weld_dist=0.0002, remove_back_to_back=True)
    import build_maya_easwaran as bme  # noqa: E402
    bme.remove_coplanar_zfighting_faces(ob, eps=0.0022)
    cp.set_ground_zero(ob, extra_z_offset=0.0)

    src_mat = create_material_vertex_colored("M_Ambassador_VCol", color_attr="Col", roughness=0.45, metallic=0.18, paint_cab_glass=True)
    ob.data.materials.append(src_mat)

    cp.build_clean_uv_and_repack(ob, target_uv_name="UVMap", res=512, margin_px=6)

    # Bake BaseColor + AO + Curvature -> apply crisp edge wear & grime -> bake final 512px BaseColor
    os.makedirs(TEX_DIR, exist_ok=True)
    res_b = cp.bake_maps.run(
        low=ob.name,
        maps=["basecolor", "normal", "ao", "curvature"],
        res=512,
        samples=8,
        margin_px=8,
        out=TEX_DIR,
        name="AmbassadorCar",
        device="GPU",
    )
    m_b = {k: bpy.path.abspath(v) for k, v in res_b.get("maps", {}).items()}
    bc_path = m_b["basecolor"]
    nm_path = m_b["normal"]
    ao_path = m_b["ao"]
    curv_path = m_b["curvature"]

    cp.ensure_principled_material(ob, "M_AmbassadorCar", base_color_path=bc_path, normal_path=nm_path, roughness=0.46, metallic=0.14)
    if cp.smart_material is not None:
        cp.smart_material.run(
            objects=[ob.name],
            wear=0.14,
            grime=0.12,
            dust=0.06,
            breakup=0.15,
            under_color=(0.48, 0.44, 0.40),
            under_metallic=0.65,
            curvature_map=curv_path,
            ao_map=ao_path,
        )
        res_f = cp.bake_maps.run(
            low=ob.name,
            maps=["basecolor"],
            res=512,
            samples=8,
            margin_px=8,
            out=TEX_DIR,
            name="AmbassadorCar_Final",
            device="GPU",
        )
        cp.smart_material.run(objects=[ob.name], remove=True)
        bc_path = bpy.path.abspath(res_f.get("maps", {}).get("basecolor", bc_path))
        cp.ensure_principled_material(ob, "M_AmbassadorCar", base_color_path=bc_path, normal_path=nm_path, roughness=0.46, metallic=0.14)

    # Add roof_dent morph shape key cleanly AFTER mesh topology is finalized!
    ob.shape_key_add(name="Basis", from_mix=False)
    sk_dent = ob.shape_key_add(name="roof_dent", from_mix=False)
    for idx, v in enumerate(ob.data.vertices):
        # Smooth parabolic stomp crater centered on cab roof (x in -0.58..0.58, y in -0.45..0.65, z > 1.32)
        if v.co.z > 1.32 and abs(v.co.x) < 0.60 and -0.55 < v.co.y < 0.72:
            rx = v.co.x / 0.58
            ry = (v.co.y - 0.10) / 0.62
            falloff = max(0.0, 1.0 - (rx * rx + ry * ry))
            sk_dent.data[idx].co = Vector((v.co.x, v.co.y, v.co.z - 0.16 * (falloff ** 1.4)))

    # Clear vertex color "Col" so glTF doesn't mistake it for tint, and generate NPR_OutlineNormal!
    for ca in list(ob.data.color_attributes):
        ob.data.color_attributes.remove(ca)
    cp.apply_smooth_outline_normals(ob, attr_name="NPR_OutlineNormal")
    return ob


def build_auto_rickshaw():
    """Build stylized Madurai Bajaj RE auto-rickshaw prop for Phase 3 orthographic sprite render."""
    bm = bmesh.new()
    BLACK = lin(0x16141F)
    YELLOW = lin(0xFFD166)
    CANOPY = lin(0x281D2C)
    GLASS = lin(0x90E0EF)
    TEAL_ACCENT = lin(0x2EC4B6)

    # Body tub & lower front fairing
    add_painted_box(bm, (0, 0.25, 0.54), (1.16, 1.42, 0.56), BLACK, bevel=0.06)
    add_painted_box(bm, (0, 0.25, 0.68), (1.20, 1.36, 0.22), YELLOW, bevel=0.04)
    add_painted_box(bm, (0, -0.68, 0.62), (0.64, 0.66, 0.74), YELLOW, bevel=0.08)
    add_painted_box(bm, (0, -0.78, 0.34), (0.30, 0.42, 0.22), TEAL_ACCENT, bevel=0.04)
    add_painted_box(bm, (0, -0.52, 1.18), (0.76, 0.08, 0.38), GLASS, bevel=0.02)
    add_painted_box(bm, (0, 0.16, 1.50), (1.18, 1.72, 0.24), CANOPY, bevel=0.08)
    for sx in (-0.54, 0.54):
        for py in (-0.42, 0.90):
            add_painted_cylinder(bm, (sx, py, 1.12), 0.032, 0.74, YELLOW, segs=8)
    # 3 wheels (1 front -Y, 2 rear +Y)
    for wx, wy in ((0, -0.78), (-0.58, 0.72), (0.58, 0.72)):
        add_painted_cylinder(bm, (wx, wy, 0.22), 0.22, 0.14, BLACK, segs=14, rot_euler=(0, math.pi / 2, 0))
        add_painted_cylinder(bm, (wx, wy, 0.22), 0.11, 0.15, YELLOW, segs=10, rot_euler=(0, math.pi / 2, 0))

    me = bpy.data.meshes.new("SM_AutoRickshaw")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("SM_AutoRickshaw", me)
    bpy.context.scene.collection.objects.link(ob)
    cp.heal_mesh(ob, weld_dist=0.0002)
    cp.set_ground_zero(ob)
    mat = create_material_vertex_colored("M_AutoRickshaw", color_attr="Col", roughness=0.50, metallic=0.15)
    ob.data.materials.append(mat)
    cp.apply_smooth_outline_normals(ob, attr_name="NPR_OutlineNormal")
    return ob


def build_trophy():
    """Build Spider-Verse Banana Gold Madurai street-champ cup trophy for Phase 3 sprite render."""
    bm = bmesh.new()
    GOLD = lin(0xFFD166)
    BASE = lin(0x1A1025)
    FLAME = lin(0xFF6B1A)

    add_painted_box(bm, (0, 0, 0.08), (0.36, 0.36, 0.16), BASE, bevel=0.02)
    add_painted_cylinder(bm, (0, 0, 0.30), 0.06, 0.28, GOLD, segs=14)
    add_painted_cylinder(bm, (0, 0, 0.56), 0.20, 0.28, GOLD, segs=16)
    add_painted_box(bm, (0, 0, 0.72), (0.14, 0.14, 0.12), FLAME, bevel=0.02)
    for sx in (-0.23, 0.23):
        add_painted_box(bm, (sx, 0, 0.56), (0.08, 0.05, 0.20), GOLD, bevel=0.015)

    me = bpy.data.meshes.new("SM_Trophy")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("SM_Trophy", me)
    bpy.context.scene.collection.objects.link(ob)
    cp.heal_mesh(ob, weld_dist=0.0002)
    cp.set_ground_zero(ob)
    mat = create_material_vertex_colored("M_Trophy", color_attr="Col", roughness=0.28, metallic=0.85)
    ob.data.materials.append(mat)
    return ob


def main():
    cp.clean_scene()
    car = build_ambassador_car()
    auto = build_auto_rickshaw()
    trophy = build_trophy()

    os.makedirs(os.path.dirname(WORK_BLEND), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=WORK_BLEND)

    # Export SM_AmbassadorCar alone as runtime compressed GLB with roof_dent morph & NPR_OutlineNormal
    exp = cp.export_and_optimize_glb(
        [car],
        BUILD_CAR_GLB,
        OUT_CAR_GLB,
        tex_size=512,
        has_color_attr=True,
        has_morphs=True,
    )
    qa_car = qa_check.run(objects=[car.name], profile="game")
    ms_car = mesh_stats.run(objects=[car.name], budget="mobile")
    qa_car_img = os.path.join(ROOT, "work", "qa", "ambassador_car.png")
    os.makedirs(os.path.dirname(qa_car_img), exist_ok=True)
    # Full-extent framed 4-angle EEVEE contact sheet for props
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE"
    sc.render.resolution_x, sc.render.resolution_y = 384, 384
    sc.render.film_transparent = False
    if sc.world is None:
        sc.world = bpy.data.worlds.new("_QAWorld")
    sc.world.use_nodes = True
    bg = sc.world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (1.0, 1.0, 1.0, 1.0)
        bg.inputs[1].default_value = 1.6
    cam_data = bpy.data.cameras.new("_CarCam")
    cam_ob = bpy.data.objects.new("_CarCam", cam_data)
    sc.collection.objects.link(cam_ob)
    sc.camera = cam_ob
    sun_d = bpy.data.lights.new("_CarSun", type="SUN")
    sun_d.energy = 3.2
    sun_o = bpy.data.objects.new("_CarSun", sun_d)
    sun_o.rotation_euler = (math.radians(48), 0.0, math.radians(-35))
    sc.collection.objects.link(sun_o)
    for o in bpy.data.objects:
        if o not in (car, cam_ob, sun_o):
            o.hide_render = True
    views = []
    for label, pos in (("front", (0, -6.2, 1.2)), ("side", (6.2, 0, 1.2)), ("back", (0, 6.2, 1.2)), ("tq", (4.6, -4.6, 2.3))):
        cam_ob.location = Vector(pos)
        direction = Vector((0.0, 0.0, 0.72)) - cam_ob.location
        cam_ob.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        vp = os.path.join(ROOT, "work", "qa", f"car_{label}.png")
        sc.render.filepath = vp
        bpy.ops.render.render(write_still=True)
        views.append(vp)
    import numpy as np
    grid = np.ones((768, 768, 4), dtype=np.float32)
    for i, vp in enumerate(views):
        im = bpy.data.images.load(vp)
        arr = np.array(im.pixels[:], dtype=np.float32).reshape(384, 384, 4)
        # Note: bpy.data.images pixels are bottom-to-top in row order
        row = 1 - (i // 2)
        col = i % 2
        grid[row * 384 : (row + 1) * 384, col * 384 : (col + 1) * 384, :] = arr
        bpy.data.images.remove(im)
    out_im = bpy.data.images.new("_CarSheet", width=768, height=768, alpha=False)
    out_im.pixels.foreach_set(grid.ravel())
    out_im.filepath_raw = qa_car_img
    out_im.file_format = "PNG"
    out_im.save()
    print("@@PROPS_REPORT@@" + json.dumps({"car_export": exp, "qa_car": qa_car, "ms_car": ms_car}))


if __name__ == "__main__":
    main()
