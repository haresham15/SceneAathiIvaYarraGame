"""Rebuild, heal, preserve clean texture islands, add 4 clips, NPR_OutlineNormal, and export public/models/inbaraj.glb."""
import json
import os
import sys

import bpy
from mathutils import Vector

THIS_DIR = os.path.dirname(os.path.abspath(__file__))
if THIS_DIR not in sys.path:
    sys.path.insert(0, THIS_DIR)

import common_pipeline as cp  # noqa: E402
import loop_check  # noqa: E402
import mesh_stats  # noqa: E402
import qa_check  # noqa: E402
import rig_check  # noqa: E402

ROOT = cp.ROOT
SRC_BLEND = os.path.join(ROOT, "assets", "models", "inbaraj_animated.blend")
TEX_DIR = os.path.join(ROOT, "work", "textures", "inbaraj")
BUILD_GLB = os.path.join(ROOT, "build", "models", "inbaraj_raw_export.glb")
OUT_GLB = os.path.join(ROOT, "public", "models", "inbaraj.glb")
OUT_BLEND = os.path.join(ROOT, "work", "blends", "inbaraj_rebuilt.blend")


def render_textured_sheet(ob, out_path, res=384):
    """Render 2x2 textured turnaround preview using Workbench TEXTURE shading."""
    import numpy as np
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sh = sc.display.shading
    sh.light = "STUDIO"
    sh.color_type = "TEXTURE"
    sh.show_object_outline = True
    sc.render.resolution_x = res
    sc.render.resolution_y = res
    sc.render.film_transparent = True

    cam_d = bpy.data.cameras.new("QA_TexCam")
    cam_d.lens = 50
    cam = bpy.data.objects.new("QA_TexCam", cam_d)
    sc.collection.objects.link(cam)
    sc.camera = cam

    center = Vector((0.0, 0.0, 0.90))
    dist = 3.2
    views = [
        ("front", (0.0, -1.0, 0.08)),
        ("right", (1.0, 0.0, 0.08)),
        ("back", (0.0, 1.0, 0.08)),
        ("tq", (0.65, -0.75, 0.25)),
    ]
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    imgs = []
    for name, dvec in views:
        d = Vector(dvec).normalized()
        cam.location = center + d * dist
        cam.rotation_euler = (center - cam.location).to_track_quat("-Z", "Y").to_euler()
        vp = os.path.splitext(out_path)[0] + f"_{name}.png"
        sc.render.filepath = vp
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(vp, check_existing=False)
        arr = np.empty(res * res * 4, dtype=np.float32)
        im.pixels.foreach_get(arr)
        imgs.append(arr.reshape(res, res, 4))
        bpy.data.images.remove(im)
        if os.path.exists(vp):
            os.unlink(vp)

    sheet = np.zeros((res * 2, res * 2, 4), dtype=np.float32)
    for i, a in enumerate(imgs):
        rr, cc = 1 - i // 2, i % 2
        sheet[rr * res : (rr + 1) * res, cc * res : (cc + 1) * res] = a
    out_im = bpy.data.images.new("QA_TexSheet", res * 2, res * 2, alpha=True)
    out_im.pixels.foreach_set(sheet.ravel())
    out_im.filepath_raw = out_path
    out_im.file_format = "PNG"
    out_im.save()
    bpy.data.images.remove(out_im)
    bpy.data.objects.remove(cam, do_unlink=True)
    bpy.data.cameras.remove(cam_d)


def build():
    bpy.ops.wm.open_mainfile(filepath=SRC_BLEND)
    cp.bx.object_mode()

    rig = bpy.data.objects["GAME_RIG_Inbaraj"]
    rig.name = "Inbaraj_Rig"
    rig.data.name = "Inbaraj_Rig"

    mesh_ob = bpy.data.objects["Inbaraj_Low"]
    mesh_ob.name = "Inbaraj_Mesh"
    mesh_ob.data.name = "Inbaraj_Mesh"

    rig.data.pose_position = "REST"
    cp._reset_pose(rig)
    bpy.context.view_layer.update()

    # Heal mesh topology (0 winding errors, 0 non-manifold interior tris, 0 back-to-back, ground Z == 0.0)
    cp.heal_mesh(mesh_ob, weld_dist=0.00012, remove_back_to_back=True)
    cp.set_ground_zero(mesh_ob, extra_z_offset=0.0)

    # Preserve original clean contiguous UV islands while healing the 4 collapsed zero-area UV faces in-place
    fixed_uv = cp.heal_zero_uvs_in_place(mesh_ob)
    zero_after = cp.count_zero_uv_faces(mesh_ob)

    # Ensure single-sided Principled BSDF (doubleSided = false) wiring crisp original T_Inbaraj_BaseColor & T_Inbaraj_Normal
    os.makedirs(TEX_DIR, exist_ok=True)
    bc_img = bpy.data.images.get("T_Inbaraj_BaseColor")
    nm_img = bpy.data.images.get("T_Inbaraj_Normal")
    bc_path = os.path.join(TEX_DIR, "T_Inbaraj_Clean_BC.png")
    nm_path = os.path.join(TEX_DIR, "T_Inbaraj_Clean_N.png")
    if bc_img:
        bc_img.filepath_raw = bc_path
        bc_img.file_format = "PNG"
        bc_img.save()
    if nm_img:
        nm_img.filepath_raw = nm_path
        nm_img.file_format = "PNG"
        nm_img.save()

    cp.ensure_principled_material(
        mesh_ob,
        "M_Inbaraj",
        base_color_path=bc_path,
        normal_path=nm_path,
        roughness=0.68,
        metallic=0.0,
    )

    # Bake welded object-space NPR_OutlineNormal into POINT-domain COLOR_0
    cp.apply_smooth_outline_normals(mesh_ob, attr_name="NPR_OutlineNormal")

    # Restore Pose mode, check loops on cyclic core clips, and synthesize the 4 additive clips
    rig.data.pose_position = "POSE"
    cp._reset_pose(rig)
    for cyc in ("idle_hero", "run_chase"):
        if bpy.data.actions.get(cyc):
            loop_check.run(object=rig.name, action=cyc, fix=True)
    cp.create_additive_clips(rig)
    all_clips = list(cp.CANONICAL_6_CLIPS) + list(cp.ADDITIVE_4_CLIPS)
    for act in list(bpy.data.actions):
        if act.name not in all_clips:
            bpy.data.actions.remove(act)
    cp.push_actions_to_nla(rig, all_clips)
    rig.animation_data.action = bpy.data.actions.get("idle_hero")

    os.makedirs(os.path.dirname(OUT_BLEND), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)

    exp_res = cp.export_and_optimize_glb(
        [rig, mesh_ob],
        BUILD_GLB,
        OUT_GLB,
        tex_size=512,
        has_color_attr=True,
        has_morphs=False,
    )

    qa = qa_check.run(objects=[mesh_ob.name], profile="game")
    ms = mesh_stats.run(objects=[mesh_ob.name], budget="mobile")
    rc = rig_check.run(armature=rig.name, profile="unity")

    qa_sheet = os.path.join(ROOT, "work", "qa", "inbaraj_textured_sheet.png")
    render_textured_sheet(mesh_ob, qa_sheet, res=384)

    report = {
        "uv": {"fixed_zero_uv": fixed_uv, "zero_uv_faces": zero_after},
        "export": exp_res,
        "qa": qa,
        "mesh_stats": ms,
        "rig_check": rc,
        "actions": sorted([a.name for a in bpy.data.actions]),
    }
    print("@@INBARAJ_REPORT@@" + json.dumps(report))


if __name__ == "__main__":
    build()
