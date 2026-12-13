"""Build characters against the original game armature and clip library."""
import os
from pathlib import Path
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common_pipeline as cp
from character_bodies import assemble, fit_rig, grip
import loop_check


def build(name="inbaraj"):
    root = Path(cp.ROOT)
    bpy.ops.wm.open_mainfile(filepath=str(root/"assets/models/inbaraj_animated.blend"))
    cp.bx.object_mode()
    rig = bpy.data.objects["GAME_RIG_Inbaraj"]
    rig.name = rig.data.name = name.title()+"_Rig"
    bpy.data.objects.remove(bpy.data.objects["Inbaraj_Low"], do_unlink=True)
    rig.data.pose_position = "REST"
    cp._reset_pose(rig)
    fit_rig(rig, name)
    mesh = assemble(name, rig)
    bpy.context.view_layer.update()
    assert len(rig.data.bones) == 36
    assert abs(min(v.co.z for v in mesh.data.vertices)) < .001
    assert len(mesh.data.loop_triangles) <= 15000

    rig.data.pose_position = "POSE"
    cp._reset_pose(rig)
    for cyc in ("idle_hero", "run_chase"):
        loop_check.run(object=rig.name, action=cyc, fix=True)
    cp.create_additive_clips(rig)
    grip(rig, name)
    clips = cp.CANONICAL_6_CLIPS + cp.ADDITIVE_4_CLIPS
    assert len(cp.push_actions_to_nla(rig, clips)) == 10
    rig.animation_data.action = bpy.data.actions["idle_hero"]
    bpy.context.scene.frame_set(1)
    bpy.data.orphans_purge(do_recursive=True)
    folder = root/"assets/models"
    folder.mkdir(parents=True, exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(folder/f"{name}_rebuilt.blend"), compress=True)

    report = cp.export_and_optimize_glb([rig,mesh], str(root/f"build/models/{name}_raw_export.glb"),
                                        str(root/f"public/models/{name}.glb"), tex_size=1024)
    print(name, len(mesh.data.loop_triangles), report, flush=True)


if __name__ == "__main__":
    build()
