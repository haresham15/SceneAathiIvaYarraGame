#!/usr/bin/env node
/**
 * Unified Blender 5.3 Asset QA & GLB Budget Gate.
 * Runs blender-asset-qa/scripts/qa_check.py and blender-game-optimization/scripts/mesh_stats.py
 * against shipped GLBs under public/models/ and enforces zero errors + web/mobile limits.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const ROOT = process.cwd();
const BLENDER_EXE =
  process.env.BLENDER_BIN ||
  "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe";

const TARGETS = [
  { file: "public/models/inbaraj.glb", mesh: "Inbaraj_Mesh", rig: "Inbaraj_Rig", kind: "character", maxKb: 430 },
  { file: "public/models/maya.glb", mesh: "Maya_Mesh", rig: "Maya_Rig", kind: "character", maxKb: 430 },
  { file: "public/models/easwaran.glb", mesh: "Easwaran_Mesh", rig: "Easwaran_Rig", kind: "character", maxKb: 430 },
  { file: "public/models/ambassador_car.glb", mesh: "SM_AmbassadorCar", rig: null, kind: "prop", maxKb: 160, optional: true },
];

function runBlenderExpr(expr) {
  const out = execFileSync(
    BLENDER_EXE,
    ["-b", "--factory-startup", "--python-exit-code", "1", "--python-expr", expr],
    { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  );
  const lines = out.split(/\r?\n/);
  const jsonLine = lines.find((l) => l.startsWith("@@QAJSON@@"));
  if (!jsonLine) {
    throw new Error(`No @@QAJSON@@ output from Blender:\n${out}`);
  }
  return JSON.parse(jsonLine.slice("@@QAJSON@@".length));
}

let allPassed = true;
for (const t of TARGETS) {
  const abs = path.resolve(ROOT, t.file);
  if (!fs.existsSync(abs)) {
    if (t.optional) {
      console.log(`[SKIP] ${t.file} (optional prop not yet generated)`);
      continue;
    }
    console.error(`[FAIL] Missing required asset: ${t.file}`);
    allPassed = false;
    continue;
  }

  const kb = fs.statSync(abs).size / 1024;
  const expr = `
import json, sys, bpy
bpy.ops.import_scene.gltf(filepath=${JSON.stringify(abs)})
sys.path.insert(0, ${JSON.stringify(path.resolve(ROOT, ".agents/skills/blender-asset-qa/scripts"))})
sys.path.insert(0, ${JSON.stringify(path.resolve(ROOT, ".agents/skills/blender-game-optimization/scripts"))})
sys.path.insert(0, ${JSON.stringify(path.resolve(ROOT, ".agents/skills/blender-character-rigging/scripts"))})
import qa_check, mesh_stats, rig_check
qa = qa_check.run(objects=[${JSON.stringify(t.mesh)}], profile="game")
ms = mesh_stats.run(objects=[${JSON.stringify(t.mesh)}], budget="mobile")
rc = rig_check.run(armature=${JSON.stringify(t.rig)}, profile="unity") if ${t.rig ? "True" : "False"} else {"pass": True, "errors": [], "warnings": []}
print("@@QAJSON@@" + json.dumps({"qa": qa, "stats": ms, "rig": rc}))
`;
  const report = runBlenderExpr(expr);
  const { qa, stats, rig } = report;
  const objStats = qa.objects?.[t.mesh] ?? {};
  const sizeOk = kb <= t.maxKb;
  const statsPass = stats?.budget ? stats.budget.pass : stats?.pass;
  const pass = Boolean(qa.pass) && Boolean(statsPass) && Boolean(rig.pass) && sizeOk;
  if (!pass) allPassed = false;

  console.log(
    `${pass ? "[PASS]" : "[FAIL]"} ${t.file} (${kb.toFixed(1)}/${t.maxKb} KB) | ` +
      `tris=${objStats.tris ?? "?"} uv_fill=${objStats.uv_coverage_pct ?? "?"}% ` +
      `zero_uv=${objStats.uv_zero_area_faces ?? "?"} zfight=${(qa.zfighting ?? []).length} ` +
      `ground_z=${qa.ground_z} errors=${JSON.stringify([...(qa.errors ?? []), ...(rig.errors ?? [])])}`,
  );
}

if (!allPassed) process.exit(1);
