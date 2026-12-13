"""Dedicated Blender 5.3 character builder for Maya and Easwaran with authentic garments,
clean sculpted hair & accessories, smooth shading, crisp Spider-Verse sRGB albedo/plaid
baking, 36-joint matching rigs, 10 animation clips, NPR_OutlineNormal, and full QA.
"""
import argparse
import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree

THIS_DIR = os.path.dirname(os.path.abspath(__file__))
if THIS_DIR not in sys.path:
    sys.path.insert(0, THIS_DIR)

import build_inbaraj  # noqa: E402
import common_pipeline as cp  # noqa: E402
import mesh_stats  # noqa: E402
import qa_check  # noqa: E402
import rig_check  # noqa: E402

ROOT = cp.ROOT
SRC_BLEND = os.path.join(ROOT, "assets", "models", "inbaraj_animated.blend")


def smoothstep(edge0, edge1, x):
    t = max(0.0, min(1.0, (x - edge0) / max(edge1 - edge0, 1e-6)))
    return t * t * (3.0 - 2.0 * t)


def srgb_rgba(hex_rgb):
    """bmesh.loops.layers.color stores sRGB [0..1] byte values."""
    r = ((hex_rgb >> 16) & 0xFF) / 255.0
    g = ((hex_rgb >> 8) & 0xFF) / 255.0
    b = (hex_rgb & 0xFF) / 255.0
    return (r, g, b, 1.0)


def lin_rgba(hex_rgb):
    """Convert hex sRGB to scene-linear float RGBA for Blender ShaderNode RGB/Mix inputs."""
    def _to_lin(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    r = _to_lin(((hex_rgb >> 16) & 0xFF) / 255.0)
    g = _to_lin(((hex_rgb >> 8) & 0xFF) / 255.0)
    b = _to_lin((hex_rgb & 0xFF) / 255.0)
    return (r, g, b, 1.0)


def add_uv_sphere_clean(bm, center, rx, ry, rz, u_seg=12, v_seg=8):
    mat = Matrix.Translation(center) @ Matrix.Diagonal((rx, ry, rz, 1.0))
    ret = bmesh.ops.create_uvsphere(bm, u_segments=u_seg, v_segments=v_seg, radius=1.0, matrix=mat)
    return ret["verts"]


def add_tube_curve(bm, points, radii, segs=8):
    rings = []
    n_pts = len(points)
    for idx, (pt, rad) in enumerate(zip(points, radii)):
        p = Vector(pt)
        if idx < n_pts - 1:
            tangent = (Vector(points[idx + 1]) - p).normalized()
        else:
            tangent = (p - Vector(points[idx - 1])).normalized()
        up = Vector((0.0, 0.0, 1.0)) if abs(tangent.z) < 0.92 else Vector((1.0, 0.0, 0.0))
        side = tangent.cross(up).normalized()
        up2 = side.cross(tangent).normalized()
        ring = []
        for s in range(segs):
            ang = 2.0 * math.pi * s / segs
            offset = (side * math.cos(ang) + up2 * math.sin(ang)) * rad
            ring.append(bm.verts.new(p + offset))
        rings.append(ring)

    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(segs):
            s2 = (s + 1) % segs
            bm.faces.new((r0[s], r0[s2], r1[s2], r1[s]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    return [v for r in rings for v in r]


def add_torus(bm, center, major_r, minor_r, rot_euler=(0, 0, 0), seg_maj=12, seg_min=6):
    rot_m = Euler(rot_euler, "XYZ").to_matrix()
    c_vec = Vector(center)
    rings = []
    for i in range(seg_maj):
        a = 2.0 * math.pi * i / seg_maj
        dir_r = Vector((math.cos(a), math.sin(a), 0.0))
        ring = []
        for j in range(seg_min):
            b = 2.0 * math.pi * j / seg_min
            local = dir_r * (major_r + minor_r * math.cos(b)) + Vector((0.0, 0.0, minor_r * math.sin(b)))
            ring.append(bm.verts.new(c_vec + (rot_m @ local)))
        rings.append(ring)
    for i in range(seg_maj):
        r0, r1 = rings[i], rings[(i + 1) % seg_maj]
        for j in range(seg_min):
            j2 = (j + 1) % seg_min
            bm.faces.new((r0[j], r1[j], r1[j2], r0[j2]))
    return [v for r in rings for v in r]


def sculpt_clean_mannequin_body(ob, char_id):
    """Reshape silhouette & cleanly tuck Inbaraj's bulky afro locks into a sleek stylized skull."""
    cp.bx.object_mode()
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.verts.ensure_lookup_table()
    bm.edges.ensure_lookup_table()

    zs = [v.co.z for v in bm.verts]
    z0, h = min(zs), max(zs) - min(zs)
    skull_c = Vector((0.0, -0.025, z0 + 0.868 * h))

    def _is_afro_puff(co, zn):
        if zn <= 0.812:
            return False
        if zn > 0.876:
            return True
        if co.y > 0.030:
            return True
        is_ear = abs(co.x) <= 0.114 and -0.045 <= co.y <= 0.034 and zn < 0.870
        return abs(co.x) > 0.092 and not is_ear

    # Pass 1: pull afro puffs inward onto a clean sleek skull ellipsoid & smooth wrist watch / cargo bumps
    rx, ry, rz = (0.090, 0.152, 0.148) if char_id == "maya" else (0.094, 0.156, 0.152)
    for _ in range(4):
        next_pos = {}
        for v in bm.verts:
            zn = (v.co.z - z0) / max(h, 1e-4)
            co = v.co
            is_left_wrist = co.x > 0.36 and 0.44 < zn < 0.58
            is_cargo_flap = 0.25 < zn < 0.46 and abs(co.x) > 0.13
            is_jaw_beard = 0.768 < zn < 0.835 and co.y < -0.085 and abs(co.x) < 0.085
            is_afro = _is_afro_puff(co, zn)
            if (is_left_wrist or is_cargo_flap or is_jaw_beard or is_afro) and v.link_edges:
                avg = sum((e.other_vert(v).co for e in v.link_edges), Vector()) / len(v.link_edges)
                blend = 0.72 if is_left_wrist else (0.55 if is_cargo_flap else 0.50)
                p_new = co.lerp(avg, blend)
                if is_afro:
                    rel = p_new - skull_c
                    d = math.sqrt((rel.x / rx) ** 2 + (rel.y / ry) ** 2 + (rel.z / rz) ** 2)
                    if d > 1.0:
                        target = skull_c + rel / d
                        p_new = p_new.lerp(target, 0.90)
                next_pos[v.index] = p_new
        for idx, np_co in next_pos.items():
            bm.verts[idx].co = np_co

    # Pass 2: clean character proportions aligned to exact measured Inbaraj rig heights
    scale_h = 0.955 if char_id == "maya" else 0.97
    for v in bm.verts:
        co = v.co.copy()
        zn = (co.z - z0) / max(h, 1e-4)
        if char_id == "maya":
            sh_w = smoothstep(0.62, 0.72, zn) * (1.0 - smoothstep(0.75, 0.81, zn))
            waist_w = math.exp(-((zn - 0.515) / 0.068) ** 2)
            hip_w = math.exp(-((zn - 0.415) / 0.065) ** 2)
            jaw_w = smoothstep(0.768, 0.806, zn) * (1.0 - smoothstep(0.840, 0.885, zn))
            co.x *= 1.0 - 0.14 * sh_w - 0.21 * waist_w + 0.05 * hip_w - 0.25 * jaw_w
            if co.y < -0.05:
                co.y *= 1.0 - 0.24 * jaw_w
            if 0.762 < zn < 0.822 and co.y < -0.065:
                chin_lift = math.exp(-((zn - 0.784) / 0.022) ** 2) * math.exp(-(co.x / 0.058) ** 2)
                co.z += 0.028 * chin_lift
                co.y += 0.026 * chin_lift
            co.y *= 1.0 - 0.16 * waist_w + 0.04 * hip_w
            # Athletic chest contour at real ribcage height (zn = 0.585..0.675, peak 0.630)
            if co.y < -0.04 and 0.575 < zn < 0.685 and 0.020 < abs(co.x) < 0.145:
                bust = math.exp(-((zn - 0.630) / 0.032) ** 2) * math.exp(-((abs(co.x) - 0.070) / 0.042) ** 2)
                co.y -= 0.026 * bust
            # Slimmer athletic legs
            if 0.08 < zn < 0.45:
                leg_cx = 0.105 if co.x > 0 else -0.105
                co.x = leg_cx + (co.x - leg_cx) * 0.82
                co.y *= 0.83
            if zn < 0.08:
                leg_cx = 0.105 if co.x > 0 else -0.105
                co.x = leg_cx + (co.x - leg_cx) * 0.88
        else:
            sh_w = smoothstep(0.62, 0.72, zn) * (1.0 - smoothstep(0.75, 0.81, zn))
            waist_w = math.exp(-((zn - 0.510) / 0.075) ** 2)
            jaw_w = smoothstep(0.775, 0.835, zn) * (1.0 - smoothstep(0.875, 0.905, zn))
            co.x *= 1.0 - 0.08 * sh_w - 0.13 * waist_w - 0.08 * jaw_w
            co.y *= 1.0 - 0.10 * waist_w
            if 0.08 < zn < 0.45:
                leg_cx = 0.102 if co.x > 0 else -0.102
                co.x = leg_cx + (co.x - leg_cx) * 0.80
                co.y *= 0.80
        v.co = co * scale_h

    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()


def extract_clean_garment_shell(
    body_ob,
    name,
    z_frac_range,
    offset=0.010,
    extra_filter=None,
    mat_id_tag=1,
    decimate_ratio=0.60,
    clean_hem_bottom=True,
    clean_hem_top=False,
    taper_cuffs=False,
    sleeve_x_limit=None,
):
    """Build smooth outward-offset exterior garment shell with razor-clean bisected hems & cuffs."""
    bm_body = bmesh.new()
    bm_body.from_mesh(body_ob.data)
    bm_body.verts.ensure_lookup_table()
    bm_body.faces.ensure_lookup_table()

    zs = [v.co.z for v in bm_body.verts]
    z0, h = min(zs), max(zs) - min(zs)
    # Extract slightly wider slice so horizontal bisect cuts crisp straight hem rings
    pad_lo = 0.018 if clean_hem_bottom else 0.0
    pad_hi = 0.016 if clean_hem_top else 0.0
    z_lo_target = z0 + z_frac_range[0] * h
    z_hi_target = z0 + z_frac_range[1] * h
    z_lo_sel = z_lo_target - pad_lo * h
    z_hi_sel = z_hi_target + pad_hi * h

    sel_faces = []
    for f in bm_body.faces:
        c = f.calc_center_median()
        if not (z_lo_sel <= c.z <= z_hi_sel):
            continue
        if extra_filter and not extra_filter(c, f.normal, z0, h):
            continue
        sel_faces.append(f)

    if not sel_faces:
        bm_body.free()
        return None

    bm_g = bmesh.new()
    vmap = {}
    for f in sel_faces:
        new_vs = []
        for v in f.verts:
            if v.index not in vmap:
                v_off = offset
                if taper_cuffs:
                    if clean_hem_bottom and (v.co.z - z_lo_target) < 0.028 * h:
                        t = max(0.0, (v.co.z - z_lo_target) / (0.028 * h))
                        v_off = 0.0008 + (offset - 0.0008) * t
                    elif clean_hem_top and (z_hi_target - v.co.z) < 0.022 * h:
                        t = max(0.0, (z_hi_target - v.co.z) / (0.022 * h))
                        v_off = 0.0008 + (offset - 0.0008) * t
                if sleeve_x_limit is not None and abs(v.co.x) > sleeve_x_limit - 0.025:
                    ts = max(0.0, min(1.0, (sleeve_x_limit - abs(v.co.x)) / 0.025))
                    v_off = min(v_off, 0.0008 + (offset - 0.0008) * ts)
                nv = bm_g.verts.new(v.co + v.normal.normalized() * v_off)
                vmap[v.index] = nv
            new_vs.append(vmap[v.index])
        try:
            nf = bm_g.faces.new(new_vs)
            nf.material_index = mat_id_tag
        except ValueError:
            pass
    bm_body.free()

    bm_g.normal_update()
    bm_g.edges.ensure_lookup_table()

    # Keep only main garment pieces >= 45 verts
    visited = set()
    components = []
    for sv in list(bm_g.verts):
        if sv in visited:
            continue
        comp, stack = [], [sv]
        visited.add(sv)
        while stack:
            curr = stack.pop()
            comp.append(curr)
            for e in curr.link_edges:
                ov = e.other_vert(curr)
                if ov not in visited:
                    visited.add(ov)
                    stack.append(ov)
        components.append(comp)
    drop_verts = [v for comp in components if len(comp) < 45 for v in comp]
    if drop_verts:
        bmesh.ops.delete(bm_g, geom=drop_verts, context="VERTS")

    # Slice flat horizontal hems/cuffs cleanly via bisect_plane
    if clean_hem_bottom and bm_g.faces:
        bmesh.ops.bisect_plane(
            bm_g,
            geom=list(bm_g.verts) + list(bm_g.edges) + list(bm_g.faces),
            dist=0.0005,
            plane_co=(0.0, 0.0, z_lo_target),
            plane_no=(0.0, 0.0, 1.0),
            clear_inner=True,
            clear_outer=False,
        )
    if clean_hem_top and bm_g.faces:
        bmesh.ops.bisect_plane(
            bm_g,
            geom=list(bm_g.verts) + list(bm_g.edges) + list(bm_g.faces),
            dist=0.0005,
            plane_co=(0.0, 0.0, z_hi_target),
            plane_no=(0.0, 0.0, 1.0),
            clear_inner=False,
            clear_outer=True,
        )
    if sleeve_x_limit is not None and bm_g.faces:
        for sign, nvec in ((1.0, (1.0, 0.0, 0.0)), (-1.0, (-1.0, 0.0, 0.0))):
            bmesh.ops.bisect_plane(
                bm_g,
                geom=list(bm_g.verts) + list(bm_g.edges) + list(bm_g.faces),
                dist=0.0005,
                plane_co=(sign * sleeve_x_limit, 0.0, 0.0),
                plane_no=nvec,
                clear_inner=False,
                clear_outer=True,
            )
    bmesh.ops.remove_doubles(bm_g, verts=list(bm_g.verts), dist=0.0025)
    bmesh.ops.dissolve_degenerate(bm_g, edges=list(bm_g.edges), dist=0.001)
    # Smooth interior vertices ONLY so bisected horizontal hemlines stay razor-crisp!
    for _ in range(2):
        upd = {}
        for v in bm_g.verts:
            on_hem = (clean_hem_bottom and abs(v.co.z - z_lo_target) < 0.012) or (
                clean_hem_top and abs(v.co.z - z_hi_target) < 0.012
            )
            if not on_hem and not v.is_boundary and v.link_edges:
                upd[v] = v.co.lerp(
                    sum((e.other_vert(v).co for e in v.link_edges), Vector()) / len(v.link_edges),
                    0.45,
                )
        for v, new_co in upd.items():
            v.co = new_co
    bm_g.normal_update()

    me_g = bpy.data.meshes.new(name)
    bm_g.to_mesh(me_g)
    bm_g.free()

    g_ob = bpy.data.objects.new(name, me_g)
    bpy.context.scene.collection.objects.link(g_ob)

    if decimate_ratio < 0.98 and len(g_ob.data.polygons) > 250:
        dc = g_ob.modifiers.new("Decimate", "DECIMATE")
        dc.ratio = decimate_ratio
        cp.bx.select_only([g_ob])
        bpy.ops.object.modifier_apply(modifier=dc.name)

    for f in g_ob.data.polygons:
        f.material_index = mat_id_tag

    for vg in body_ob.vertex_groups:
        g_ob.vertex_groups.new(name=vg.name)
    dt = g_ob.modifiers.new("Weights", "DATA_TRANSFER")
    dt.object = body_ob
    dt.use_object_transform = True
    dt.use_vert_data = True
    dt.data_types_verts = {"VGROUP_WEIGHTS"}
    dt.vert_mapping = "POLYINTERP_NEAREST"
    dt.layers_vgroup_select_src = "ALL"
    dt.layers_vgroup_select_dst = "NAME"
    cp.bx.select_only([g_ob])
    bpy.ops.object.modifier_apply(modifier=dt.name)
    return g_ob


def create_hair_and_accessories(char_id, body_ob):
    """Build sleek organic hair silhouette & accessories aligned to actual face/ear/crown coords."""
    zs = [v.co.z for v in body_ob.data.vertices]
    z0, h = min(zs), max(zs) - min(zs)
    sx = 0.955 if char_id == "maya" else 0.97
    head_z = z0 + 0.875 * h
    cy = -0.025 * sx

    bm = bmesh.new()
    if char_id == "maya":
        # Hair tie bun + sleek tapered high ponytail flowing smoothly down back (clean unobstructed brow!)
        add_uv_sphere_clean(bm, (0.0, 0.095 * sx, head_z + 0.042 * h), 0.042 * sx, 0.044 * sx, 0.040 * h, u_seg=10, v_seg=6)
        add_tube_curve(
            bm,
            points=[
                (0.0, 0.108 * sx, head_z + 0.042 * h),
                (0.0, 0.168 * sx, head_z + 0.018 * h),
                (0.006 * sx, 0.198 * sx, head_z - 0.072 * h),
                (0.012 * sx, 0.192 * sx, head_z - 0.172 * h),
                (0.008 * sx, 0.160 * sx, head_z - 0.245 * h),
            ],
            radii=[0.036 * sx, 0.044 * sx, 0.038 * sx, 0.024 * sx, 0.009 * sx],
            segs=9,
        )
        # Soft tucked sideburn/temple waves behind outer cheek edge (never poking across eyes!)
        for sx_dir in (-1.0, 1.0):
            add_uv_sphere_clean(bm, (sx_dir * 0.088 * sx, -0.042 * sx, head_z - 0.008 * h), 0.016 * sx, 0.028 * sx, 0.044 * h, u_seg=8, v_seg=5)
    else:
        # Easwaran sleek swept-back wavy top crown (smooth oval crown + high subtle front quiff)
        add_uv_sphere_clean(bm, (0.0, cy + 0.008 * sx, head_z + 0.062 * h), 0.084 * sx, 0.125 * sx, 0.056 * h, u_seg=12, v_seg=7)
        add_uv_sphere_clean(bm, (0.012 * sx, -0.098 * sx, head_z + 0.074 * h), 0.056 * sx, 0.064 * sx, 0.034 * h, u_seg=10, v_seg=6)

    me_hair = bpy.data.meshes.new(f"{char_id}_Hair")
    bm.to_mesh(me_hair)
    bm.free()
    hair_ob = bpy.data.objects.new(f"{char_id}_Hair", me_hair)
    bpy.context.scene.collection.objects.link(hair_ob)
    vg = hair_ob.vertex_groups.new(name="spine.006")
    vg.add(list(range(len(hair_ob.data.vertices))), 1.0, "REPLACE")
    objs = [("hair", hair_ob)]

    bm_acc = bmesh.new()
    if char_id == "maya":
        # Coral red beaded bracelet gripping right wrist (overlap forearm cleanly)
        wrist_verts = [v.co for v in body_ob.data.vertices if v.co.x < -0.36 * sx and (0.45 * h + z0) < v.co.z < (0.58 * h + z0)]
        if wrist_verts:
            wc = sum(wrist_verts, Vector()) / len(wrist_verts)
            add_torus(bm_acc, wc, 0.032 * sx, 0.007 * sx, rot_euler=(0.0, math.radians(52), 0.0), seg_maj=12, seg_min=6)
        # Gold hoops overlapping actual earlobes cleanly (|x| ~ 0.095, y ~ -0.008, zn ~ 0.83)
        for sx_dir in (-1.0, 1.0):
            add_torus(bm_acc, (sx_dir * 0.096 * sx, -0.008 * sx, z0 + 0.830 * h), 0.015 * sx, 0.004 * sx, rot_euler=(0, math.pi / 2, 0), seg_maj=10, seg_min=6)
        acc_name = "Maya_Jewelry"
        acc_bone = "forearm.R.001"
    else:
        # Crossbody sling strap hugging left shoulder -> chest -> hip pack + silver dog tag
        add_tube_curve(
            bm_acc,
            points=[
                (-0.095 * sx, 0.015 * sx, z0 + 0.700 * h),
                (-0.045 * sx, -0.115 * sx, z0 + 0.650 * h),
                (0.035 * sx, -0.118 * sx, z0 + 0.595 * h),
                (0.130 * sx, -0.040 * sx, z0 + 0.525 * h),
                (0.120 * sx, 0.095 * sx, z0 + 0.545 * h),
                (0.010 * sx, 0.125 * sx, z0 + 0.635 * h),
                (-0.095 * sx, 0.055 * sx, z0 + 0.700 * h),
            ],
            radii=[0.013 * sx] * 7,
            segs=6,
        )
        # Sleek beveled lumbar satchel cleanly behind plaid shirt on lower back
        bm_pack = bmesh.new()
        bmesh.ops.create_cube(
            bm_pack,
            size=1.0,
            matrix=Matrix.Translation((0.04 * sx, 0.148 * sx, z0 + 0.552 * h))
            @ Euler((0.0, 0.18, 0.0), "XYZ").to_matrix().to_4x4()
            @ Matrix.Diagonal((0.14 * sx, 0.048 * sx, 0.15 * h, 1.0)),
        )
        bmesh.ops.bevel(bm_pack, geom=list(bm_pack.edges), offset=0.012 * sx, segments=2, affect="EDGES")
        me_tmp = bpy.data.meshes.new("_tmp_pack")
        bm_pack.to_mesh(me_tmp)
        bm_pack.free()
        bm_acc.from_mesh(me_tmp)
        bpy.data.meshes.remove(me_tmp)
        bmesh.ops.create_cube(
            bm_acc,
            size=1.0,
            matrix=Matrix.Translation((0.0, -0.115 * sx, z0 + 0.648 * h)) @ Matrix.Diagonal((0.026 * sx, 0.010 * sx, 0.038 * h, 1.0)),
        )
        acc_name = "Easwaran_Sling"
        acc_bone = "spine.002"

    me_acc = bpy.data.meshes.new(acc_name)
    bm_acc.to_mesh(me_acc)
    bm_acc.free()
    acc_ob = bpy.data.objects.new(acc_name, me_acc)
    bpy.context.scene.collection.objects.link(acc_ob)
    if char_id == "maya":
        vg_h = acc_ob.vertex_groups.new(name="spine.006")
        vg_b = acc_ob.vertex_groups.new(name=acc_bone)
        for idx, v in enumerate(acc_ob.data.vertices):
            if v.co.x < -0.22:
                vg_b.add([idx], 1.0, "REPLACE")
            else:
                vg_h.add([idx], 1.0, "REPLACE")
    else:
        vg_s = acc_ob.vertex_groups.new(name=acc_bone)
        vg_s.add(list(range(len(acc_ob.data.vertices))), 1.0, "REPLACE")
    objs.append(("acc", acc_ob))
    return objs


def remove_coplanar_zfighting_faces(mesh_ob, eps=0.0022, use_eval=False):
    """Exact qa_check-matching BVHTree pass removing overlapping coplanar & back-to-back tri pairs."""
    cp.bx.object_mode()
    bm_check = bmesh.new()
    if use_eval:
        bm_check.from_object(mesh_ob, bpy.context.evaluated_depsgraph_get())
        bm_check.transform(mesh_ob.matrix_world)
    else:
        bm_check.from_mesh(mesh_ob.data)
    bm_check.faces.ensure_lookup_table()
    if not use_eval:
        bmesh.ops.triangulate(bm_check, faces=list(bm_check.faces))
        bm_check.faces.ensure_lookup_table()
    bm_check.normal_update()

    bvh = BVHTree.FromBMesh(bm_check, epsilon=0.0)
    faces = bm_check.faces
    vsets = [set(f.verts) for f in faces]
    to_del = set()
    for i, fi in enumerate(faces):
        if i in to_del:
            continue
        n = fi.normal
        if n.length < 0.5:
            continue
        a, b, c = (v.co for v in fi.verts)
        cen = (a + b + c) / 3.0
        for p in (cen, cen.lerp(a, 0.6), cen.lerp(b, 0.6), cen.lerp(c, 0.6)):
            for _, _, j, _ in bvh.find_nearest_range(p, eps):
                if j is None or j == i or j in to_del:
                    continue
                if vsets[i] & vsets[j]:
                    continue
                fj = faces[j]
                if abs(n.dot(fj.normal)) > 0.985:
                    victim = i if faces[i].calc_area() < faces[j].calc_area() else j
                    to_del.add(victim)
                    if victim == i:
                        break
            if i in to_del:
                break

    if to_del:
        if use_eval:
            bm_rest = bmesh.new()
            bm_rest.from_mesh(mesh_ob.data)
            bm_rest.faces.ensure_lookup_table()
            bmesh.ops.delete(bm_rest, geom=[bm_rest.faces[idx] for idx in to_del if idx < len(bm_rest.faces)], context="FACES")
            bm_rest.to_mesh(mesh_ob.data)
            bm_rest.free()
        else:
            bmesh.ops.delete(bm_check, geom=[faces[idx] for idx in to_del], context="FACES")
            bm_check.to_mesh(mesh_ob.data)
        mesh_ob.data.update()
    elif not use_eval:
        bm_check.to_mesh(mesh_ob.data)
        mesh_ob.data.update()
    bm_check.free()
    return len(to_del)


class _SNodeHelper:
    """Minimal node-graph helper for pixel-sharp 512px procedural + face texture compositing."""

    def __init__(self, nt):
        self.nt = nt

    def val(self, x):
        n = self.nt.nodes.new("ShaderNodeValue")
        n.outputs[0].default_value = x
        return n.outputs[0]

    def math(self, op, a, b=None):
        n = self.nt.nodes.new("ShaderNodeMath")
        n.operation = op
        if hasattr(a, "node"):
            self.nt.links.new(a, n.inputs[0])
        else:
            n.inputs[0].default_value = a
        if b is not None:
            if hasattr(b, "node"):
                self.nt.links.new(b, n.inputs[1])
            else:
                n.inputs[1].default_value = b
        return n.outputs[0]

    def smooth(self, edge0, edge1, x):
        m = self.nt.nodes.new("ShaderNodeMapRange")
        m.interpolation_type = "SMOOTHSTEP"
        m.clamp = True
        self.nt.links.new(x, m.inputs["Value"])
        m.inputs["From Min"].default_value = edge0
        m.inputs["From Max"].default_value = edge1
        m.inputs["To Min"].default_value = 0.0
        m.inputs["To Max"].default_value = 1.0
        return m.outputs["Result"]

    def mix_rgba(self, fac, col_a, col_b):
        mx = self.nt.nodes.new("ShaderNodeMix")
        mx.data_type = "RGBA"
        mx.clamp_factor = True
        if hasattr(fac, "node"):
            self.nt.links.new(fac, mx.inputs[0])
        else:
            mx.inputs[0].default_value = fac
        for idx, val in ((6, col_a), (7, col_b)):
            if hasattr(val, "node"):
                self.nt.links.new(val, mx.inputs[idx])
            else:
                mx.inputs[idx].default_value = val
        return mx.outputs[2]


def create_clean_bake_material(char_id, mesh_ob, body_bc_orig):
    """Build 6 clean dedicated bake material slots (matching material_index 0..5 directly, ZERO gamma
    ambiguity!) with pixel-space ShaderNodeNewGeometry math for crisp 512px garments, plaid, and eyes.
    """
    zs = [v.co.z for v in mesh_ob.data.vertices]
    min_z, max_z = min(zs), max(zs)
    h = max(max_z - min_z, 1e-4)
    scale_h = 0.955 if char_id == "maya" else 0.97

    def _new_slot_mat(slot_name, build_fn):
        mat = bpy.data.materials.new(slot_name)
        mat.use_nodes = True
        nt = mat.node_tree
        nt.nodes.clear()
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        bsdf.inputs["Roughness"].default_value = 0.68
        sh = _SNodeHelper(nt)
        geom = nt.nodes.new("ShaderNodeNewGeometry")
        sep = nt.nodes.new("ShaderNodeSeparateXYZ")
        nt.links.new(geom.outputs["Position"], sep.inputs["Vector"])
        xn = sh.math("DIVIDE", sep.outputs["X"], scale_h)
        yn = sh.math("DIVIDE", sep.outputs["Y"], scale_h)
        zn = sh.math("DIVIDE", sh.math("SUBTRACT", sep.outputs["Z"], min_z), h)
        abs_x = sh.math("ABSOLUTE", xn)
        col_out = build_fn(nt, sh, sep, xn, yn, zn, abs_x)
        if hasattr(col_out, "node"):
            nt.links.new(col_out, bsdf.inputs["Base Color"])
        else:
            bsdf.inputs["Base Color"].default_value = col_out
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
        return mat

    hair_col = lin_rgba(0x211519 if char_id == "maya" else 0x1D1720)
    skin_col = lin_rgba(0xCE8960 if char_id == "maya" else 0xCA865E)

    def _build_body(nt, sh, sep, xn, yn, zn, abs_x):
        body_col = skin_col
        if body_bc_orig is not None:
            uv_orig = nt.nodes.new("ShaderNodeUVMap")
            uv_orig.uv_map = "UVOrig"
            tex_orig = nt.nodes.new("ShaderNodeTexImage")
            tex_orig.image = body_bc_orig
            nt.links.new(uv_orig.outputs["UV"], tex_orig.inputs["Vector"])
            # Strictly eyes/brows oval (0.846..0.888, |xn|<0.068, yn<-0.140) -> zero mustache/beard!
            eye_x = sh.math("SUBTRACT", 1.0, sh.smooth(0.056, 0.070, abs_x))
            eye_z = sh.math("MULTIPLY", sh.smooth(0.845, 0.854, zn), sh.math("SUBTRACT", 1.0, sh.smooth(0.884, 0.892, zn)))
            eye_y = sh.math("SUBTRACT", 1.0, sh.smooth(-0.145, -0.115, yn))
            eye_fac = sh.math("MULTIPLY", eye_x, sh.math("MULTIPLY", eye_z, eye_y))
            body_col = sh.mix_rgba(eye_fac, body_col, tex_orig.outputs["Color"])

        if char_id == "maya":
            lip_x = sh.math("SUBTRACT", 1.0, sh.smooth(0.014, 0.022, abs_x))
            lip_z = sh.math("MULTIPLY", sh.smooth(0.798, 0.803, zn), sh.math("SUBTRACT", 1.0, sh.smooth(0.811, 0.816, zn)))
            lip_y = sh.math("SUBTRACT", 1.0, sh.smooth(-0.165, -0.145, yn))
            body_col = sh.mix_rgba(sh.math("MULTIPLY", sh.math("MULTIPLY", lip_x, sh.math("MULTIPLY", lip_z, lip_y)), 0.42), body_col, lin_rgba(0xB4504A))

        m_crown = sh.smooth(0.892, 0.898, zn)
        m_back = sh.math("MULTIPLY", sh.smooth(-0.055, -0.035, yn), sh.smooth(0.822, 0.832, zn))
        m_temple = sh.math("MULTIPLY", sh.smooth(0.084, 0.092, abs_x), sh.smooth(0.855, 0.865, zn))
        body_col = sh.mix_rgba(sh.math("MAXIMUM", m_crown, sh.math("MAXIMUM", m_back, m_temple)), body_col, hair_col)

        if char_id == "maya":
            is_sole = sh.math("MAXIMUM", sh.math("SUBTRACT", 1.0, sh.smooth(0.022, 0.026, zn)), sh.math("MULTIPLY", sh.smooth(0.05, 0.07, yn), sh.math("SUBTRACT", 1.0, sh.smooth(0.048, 0.054, zn))))
            shoe_col = sh.mix_rgba(is_sole, lin_rgba(0xF3EFE8), lin_rgba(0xE63946))
        else:
            is_sole = sh.math("MAXIMUM", sh.math("SUBTRACT", 1.0, sh.smooth(0.024, 0.028, zn)), sh.math("SUBTRACT", 1.0, sh.smooth(-0.070, -0.055, yn)))
            shoe_col = sh.mix_rgba(is_sole, lin_rgba(0x22202B), lin_rgba(0xEFECE4))
        return sh.mix_rgba(sh.math("SUBTRACT", 1.0, sh.smooth(0.078, 0.084, zn)), body_col, shoe_col)

    def _build_shirt(nt, sh, sep, xn, yn, zn, abs_x):
        if char_id == "maya":
            raglan_edge = sh.math("ADD", 0.128, sh.math("MULTIPLY", 0.22, sh.math("SUBTRACT", 0.720, zn)))
            is_raglan = sh.smooth(0.0, 0.008, sh.math("SUBTRACT", abs_x, raglan_edge))
            is_hemband = sh.math("SUBTRACT", 1.0, sh.smooth(0.558, 0.564, zn))
            return sh.mix_rgba(sh.math("MAXIMUM", is_raglan, is_hemband), lin_rgba(0xC22F41), lin_rgba(0x261F30))
        return lin_rgba(0x1D1B24)

    def _build_pants(nt, sh, sep, xn, yn, zn, abs_x):
        if char_id == "maya":
            is_cuff = sh.math("SUBTRACT", 1.0, sh.smooth(0.114, 0.122, zn))
            is_pocket = sh.math("MULTIPLY", sh.math("MULTIPLY", sh.smooth(0.28, 0.29, zn), sh.math("SUBTRACT", 1.0, sh.smooth(0.39, 0.40, zn))), sh.smooth(0.128, 0.138, abs_x))
            pcol = sh.mix_rgba(is_pocket, lin_rgba(0x565F4D), lin_rgba(0x3F4639))
            return sh.mix_rgba(is_cuff, pcol, lin_rgba(0x2B3027))
        is_seam = sh.math("SUBTRACT", 1.0, sh.smooth(0.014, 0.022, sh.math("ABSOLUTE", sh.math("SUBTRACT", abs_x, 0.10))))
        return sh.mix_rgba(is_seam, lin_rgba(0x325E92), lin_rgba(0x477CB5))

    def _build_hair(nt, sh, sep, xn, yn, zn, abs_x):
        return hair_col

    def _build_acc(nt, sh, sep, xn, yn, zn, abs_x):
        if char_id == "maya":
            return sh.mix_rgba(sh.smooth(-0.22, -0.18, xn), lin_rgba(0xE63946), lin_rgba(0xF0C04A))
        return sh.mix_rgba(sh.math("MULTIPLY", sh.smooth(0.62, 0.64, zn), sh.math("SUBTRACT", 1.0, sh.smooth(-0.02, 0.02, yn))), lin_rgba(0x221E2A), lin_rgba(0xE4E8EE))

    def _build_flannel(nt, sh, sep, xn, yn, zn, abs_x):
        p_xy = sh.math("SUBTRACT", xn, sh.math("MULTIPLY", yn, 0.35))
        gx = sh.math("GREATER_THAN", sh.math("PINGPONG", sh.math("MULTIPLY", sh.math("ADD", p_xy, 2.0), 14.0), 1.0), 0.5)
        gz = sh.math("GREATER_THAN", sh.math("PINGPONG", sh.math("MULTIPLY", sh.math("ADD", sh.math("DIVIDE", sep.outputs["Z"], h), 2.0), 14.0), 1.0), 0.5)
        g_sum = sh.math("ADD", gx, gz)
        fcol = lin_rgba(0x1D1722)
        fcol = sh.mix_rgba(sh.smooth(0.5, 1.5, g_sum), fcol, lin_rgba(0x9A1B27))
        return sh.mix_rgba(sh.smooth(1.5, 2.0, g_sum), fcol, lin_rgba(0xE02F3F))

    builders = [
        (f"M_{char_id}_BakeSkin", _build_body),
        (f"M_{char_id}_BakeShirt", _build_shirt),
        (f"M_{char_id}_BakePants", _build_pants),
        (f"M_{char_id}_BakeHair", _build_hair),
        (f"M_{char_id}_BakeAcc", _build_acc),
    ]
    if char_id == "easwaran":
        builders.append((f"M_{char_id}_BakeFlannel", _build_flannel))

    # Map existing slots (or ensure slots match exact 0..4/5 indices without destroying f.material_index!)
    while len(mesh_ob.data.materials) < len(builders):
        mesh_ob.data.materials.append(None)
    for idx, (m_name, fn) in enumerate(builders):
        mesh_ob.data.materials[idx] = _new_slot_mat(m_name, fn)
    return mesh_ob.data.materials[0]


def compute_fast_uv_and_pack(ob, res=512, margin_px=6):
    """Keep UVOrig for baking facial features while packing clean UVMap >= 45-70% with 0 zero-area UVs."""
    cp.bx.object_mode()
    if ob.data.uv_layers:
        ob.data.uv_layers[0].name = "UVOrig"
    uv_pack = ob.data.uv_layers.new(name="UVMap")
    ob.data.uv_layers.active = uv_pack

    cp.bx.select_only([ob])
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.mark_seam(clear=True)
    bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=margin_px / res, scale_to_bounds=False)
    bpy.ops.uv.pack_islands(
        rotate=True,
        rotate_method="ANY",
        scale=True,
        shape_method="AABB",
        margin_method="FRACTION",
        margin=0.004,
    )
    bpy.ops.object.mode_set(mode="OBJECT")
    fixed = cp.heal_zero_uvs_in_place(ob)
    return {"fixed_zero_uv": fixed, "zero_uv_faces": cp.count_zero_uv_faces(ob, "UVMap")}


def build_character(char_id):
    title = "Maya" if char_id == "maya" else "Easwaran"
    rig_name = f"{title}_Rig"
    mesh_name = f"{title}_Mesh"
    tex_dir = os.path.join(ROOT, "work", "textures", char_id)
    build_glb = os.path.join(ROOT, "build", "models", f"{char_id}_raw_export.glb")
    out_glb = os.path.join(ROOT, "public", "models", f"{char_id}.glb")
    out_blend = os.path.join(ROOT, "work", "blends", f"{char_id}_rebuilt.blend")

    bpy.ops.wm.open_mainfile(filepath=SRC_BLEND)
    cp.bx.object_mode()

    body_bc_orig = bpy.data.images.get("T_Inbaraj_BaseColor")

    rig = bpy.data.objects["GAME_RIG_Inbaraj"]
    rig.name = rig_name
    rig.data.name = rig_name

    body = bpy.data.objects["Inbaraj_Low"]
    body.name = f"{title}_Body"
    body.data.name = f"{title}_Body"

    rig.data.pose_position = "REST"
    cp._reset_pose(rig)
    bpy.context.view_layer.update()

    scale_h = 0.955 if char_id == "maya" else 0.97
    cp.bx.select_only([rig])
    rig.scale = (scale_h, scale_h, scale_h)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    for mod in list(body.modifiers):
        if mod.type == "ARMATURE":
            body.modifiers.remove(mod)
    body.parent = None
    body.matrix_world.identity()

    for f in body.data.polygons:
        f.material_index = 0

    sculpt_clean_mannequin_body(body, char_id)
    cp.heal_mesh(body, weld_dist=0.00012, remove_back_to_back=True)

    # Light planar decimate on body keeping mobile tri budget <= 15,000 tris (~13,500 combined)
    dc_b = body.modifiers.new("DecimateBody", "DECIMATE")
    dc_b.ratio = 0.80
    cp.bx.select_only([body])
    bpy.ops.object.modifier_apply(modifier=dc_b.name)

    garments = []
    if char_id == "maya":
        tee = extract_clean_garment_shell(
            body,
            "Maya_CropTee",
            (0.542, 0.742),
            offset=0.009,
            extra_filter=lambda c, n, z0, h: (
                abs(c.x) < 0.285 * scale_h
                and not (abs(c.x) < 0.072 * scale_h and c.z > z0 + 0.708 * h)
                and not (c.y < -0.02 and abs(c.x) < 0.058 * scale_h and c.z > z0 + 0.688 * h)
            ),
            mat_id_tag=1,
            decimate_ratio=0.60,
            clean_hem_bottom=True,
            clean_hem_top=False,
            taper_cuffs=False,
            sleeve_x_limit=0.255 * scale_h,
        )
        cargos = extract_clean_garment_shell(
            body,
            "Maya_Cargos",
            (0.095, 0.502),
            offset=0.009,
            extra_filter=lambda c, n, z0, h: abs(c.x) < 0.24,
            mat_id_tag=2,
            decimate_ratio=0.58,
            clean_hem_bottom=True,
            clean_hem_top=True,
            taper_cuffs=True,
        )
        garments.extend([g for g in (tee, cargos) if g])
    else:
        inner_tee = extract_clean_garment_shell(
            body,
            "Easwaran_InnerTee",
            (0.495, 0.740),
            offset=0.007,
            extra_filter=lambda c, n, z0, h: (
                abs(c.x) < 0.265 * scale_h
                and not (abs(c.x) < 0.072 * scale_h and c.z > z0 + 0.708 * h)
                and not (c.y < -0.02 and abs(c.x) < 0.056 * scale_h and c.z > z0 + 0.690 * h)
            ),
            mat_id_tag=1,
            decimate_ratio=0.54,
            clean_hem_bottom=True,
            clean_hem_top=False,
            taper_cuffs=True,
            sleeve_x_limit=0.235 * scale_h,
        )
        flannel = extract_clean_garment_shell(
            body,
            "Easwaran_Flannel",
            (0.468, 0.744),
            offset=0.013,
            extra_filter=lambda c, n, z0, h: (
                abs(c.x) < 0.285 * scale_h
                and not (abs(c.x) < 0.070 * scale_h and c.z > z0 + 0.712 * h)
                and not (c.y < -0.02 and abs(c.x) < 0.058 * scale_h and c.z < z0 + 0.708 * h)
            ),
            mat_id_tag=5,
            decimate_ratio=0.54,
            clean_hem_bottom=True,
            clean_hem_top=False,
            taper_cuffs=False,
            sleeve_x_limit=0.255 * scale_h,
        )
        jeans = extract_clean_garment_shell(
            body,
            "Easwaran_Jeans",
            (0.095, 0.500),
            offset=0.009,
            extra_filter=lambda c, n, z0, h: abs(c.x) < 0.24,
            mat_id_tag=2,
            decimate_ratio=0.58,
            clean_hem_bottom=True,
            clean_hem_top=True,
            taper_cuffs=True,
        )
        garments.extend([g for g in (inner_tee, flannel, jeans) if g])

    extras = create_hair_and_accessories(char_id, body)

    # Delete hidden body geometry strictly inside flat chest/thigh interiors (keeping shoulder/wrist/ankle continuity!)
    bm_hide = bmesh.new()
    bm_hide.from_mesh(body.data)
    zs_b = [v.co.z for v in bm_hide.verts]
    z0_b, h_b = min(zs_b), max(zs_b) - min(zs_b)
    sx_b = 0.955 if char_id == "maya" else 0.97
    del_faces = []
    for f in bm_hide.faces:
        c = f.calc_center_median()
        zn = (c.z - z0_b) / max(h_b, 1e-4)
        ax = abs(c.x) / sx_b
        if char_id == "maya":
            in_tee = 0.568 < zn < 0.678 and ax < 0.165
            in_pants = 0.145 < zn < 0.472 and ax < 0.185
        else:
            in_tee = 0.522 < zn < 0.682 and ax < 0.165
            in_pants = 0.145 < zn < 0.470 and ax < 0.185
        if in_tee or in_pants:
            del_faces.append(f)
    if del_faces:
        bmesh.ops.delete(bm_hide, geom=del_faces, context="FACES")
    bm_hide.to_mesh(body.data)
    bm_hide.free()
    body.data.update()

    # Create 6 shared slot materials BEFORE join() so Blender NEVER clamps polygon material_index to 0!
    n_slots = 6 if char_id == "easwaran" else 5
    slot_mats = [bpy.data.materials.new(f"_Slot_{char_id}_{i}") for i in range(n_slots)]

    def _attach_slots(ob, mat_tag):
        ob.data.materials.clear()
        for m in slot_mats:
            ob.data.materials.append(m)
        for f in ob.data.polygons:
            f.material_index = mat_tag

    _attach_slots(body, 0)
    for g in garments:
        tag = g.data.polygons[0].material_index if g.data.polygons else 1
        _attach_slots(g, tag)

    all_parts = [body] + garments
    for kind, obj in extras:
        tag = 3 if kind == "hair" else 4
        _attach_slots(obj, tag)
        all_parts.append(obj)

    cp.bx.select_only(all_parts, active=body)
    bpy.ops.object.join()

    mesh_ob = bpy.context.active_object
    mesh_ob.name = mesh_name
    mesh_ob.data.name = mesh_name

    cp.heal_mesh(mesh_ob, weld_dist=0.00008, remove_back_to_back=True)
    if len(mesh_ob.data.polygons) > 14200:
        dc_final = mesh_ob.modifiers.new("DecimateBudget", "DECIMATE")
        dc_final.ratio = 13600.0 / len(mesh_ob.data.polygons)
        cp.bx.select_only([mesh_ob])
        bpy.ops.object.modifier_apply(modifier=dc_final.name)
    remove_coplanar_zfighting_faces(mesh_ob, eps=0.0022)
    cp.set_ground_zero(mesh_ob, extra_z_offset=0.0)

    # Set smooth shading on curved body & clothes
    cp.bx.select_only([mesh_ob])
    bpy.ops.object.shade_smooth()

    am = mesh_ob.modifiers.new("Armature", "ARMATURE")
    am.object = rig
    mesh_ob.parent = rig
    mesh_ob.matrix_parent_inverse = rig.matrix_world.inverted()
    cp.bx.select_only([mesh_ob])
    bpy.ops.object.vertex_group_clean(group_select_mode="ALL", limit=0.005, keep_single=True)
    bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)

    uv_rep = compute_fast_uv_and_pack(mesh_ob, res=512, margin_px=6)
    create_clean_bake_material(char_id, mesh_ob, body_bc_orig)

    os.makedirs(tex_dir, exist_ok=True)
    res_b = cp.bake_maps.run(
        low=mesh_ob.name,
        maps=["basecolor", "normal"],
        res=512,
        samples=6,
        margin_px=8,
        out=tex_dir,
        name=title,
        uv_layer="UVMap",
        device="GPU",
    )
    # Remove temporary UVOrig now that T_<Name>_C.png has the clean facial eyes + garment colors baked!
    if "UVOrig" in mesh_ob.data.uv_layers:
        mesh_ob.data.uv_layers.remove(mesh_ob.data.uv_layers["UVOrig"])

    m_b = {k: bpy.path.abspath(v) for k, v in res_b.get("maps", {}).items()}
    cp.ensure_principled_material(
        mesh_ob,
        f"M_{title}",
        base_color_path=m_b["basecolor"],
        normal_path=m_b["normal"],
        roughness=0.68,
        metallic=0.0,
    )

    for ca in list(mesh_ob.data.color_attributes):
        mesh_ob.data.color_attributes.remove(ca)
    cp.apply_smooth_outline_normals(mesh_ob, attr_name="NPR_OutlineNormal")

    rig.data.pose_position = "POSE"
    cp._reset_pose(rig)
    for cname in cp.CANONICAL_6_CLIPS:
        act = bpy.data.actions.get(cname)
        if act:
            cb = cp._get_channelbag(rig, act)
            if cb:
                for fc in cb.fcurves:
                    if ".location" in fc.data_path:
                        for kp in fc.keyframe_points:
                            kp.co.y *= scale_h
                            kp.handle_left.y *= scale_h
                            kp.handle_right.y *= scale_h
                        fc.update()
    for cyc in ("idle_hero", "run_chase"):
        if bpy.data.actions.get(cyc):
            cp.loop_check.run(object=rig.name, action=cyc, fix=True)
    cp.create_additive_clips(rig)
    all_clips = list(cp.CANONICAL_6_CLIPS) + list(cp.ADDITIVE_4_CLIPS)
    for act in list(bpy.data.actions):
        if act.name not in all_clips:
            bpy.data.actions.remove(act)
    cp.push_actions_to_nla(rig, all_clips)
    rig.animation_data.action = bpy.data.actions.get("idle_hero")
    bpy.context.view_layer.update()
    if remove_coplanar_zfighting_faces(mesh_ob, eps=0.0020, use_eval=True):
        cp.apply_smooth_outline_normals(mesh_ob, attr_name="NPR_OutlineNormal")

    os.makedirs(os.path.dirname(out_blend), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=out_blend)

    exp = cp.export_and_optimize_glb(
        [rig, mesh_ob],
        build_glb,
        out_glb,
        tex_size=512,
        has_color_attr=True,
        has_morphs=False,
    )

    qa = qa_check.run(objects=[mesh_ob.name], profile="game")
    ms = mesh_stats.run(objects=[mesh_ob.name], budget="mobile")
    rc = rig_check.run(armature=rig.name, profile="unity")

    qa_out = os.path.join(ROOT, "work", "qa", f"{char_id}_rebuilt.png")
    os.makedirs(os.path.dirname(qa_out), exist_ok=True)
    build_inbaraj.render_textured_sheet(mesh_ob, qa_out, res=384)

    print(
        f"@@{char_id.upper()}_REPORT@@"
        + json.dumps({"uv": uv_rep, "export": exp, "qa": qa, "mesh_stats": ms, "rig_check": rc, "actions": sorted(all_clips)})
    )


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--char", required=True, choices=["maya", "easwaran"])
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    args = p.parse_args(argv)
    build_character(args.char)
