#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "../..");

const LAYER_PIPELINE = "C:/Users/hares/.agents/skills/nano-banana-parallax/scripts/layer_pipeline.mjs";
const require = createRequire(LAYER_PIPELINE);
const { GoogleGenAI } = await import(pathToFileURL(require.resolve("@google/genai")).href);
const sharp = (await import(pathToFileURL(require.resolve("sharp")).href)).default;

const WORK_DIR = path.join(ROOT, "work", "nb_raw");
const PARALLAX_DIR = path.join(ROOT, "public", "assets", "parallax");
const EXPRESSIONS_DIR = path.join(ROOT, "public", "assets", "expressions");
const VECTORS_DIR = path.join(ROOT, "public", "assets", "vectors");
const REFINED_CONCEPTS_DIR = path.join(ROOT, "assets", "concepts", "refined");
const MANIFEST_PATH = path.join(ROOT, "public", "assets", "manifest.json");

for (const d of [WORK_DIR, PARALLAX_DIR, EXPRESSIONS_DIR, VECTORS_DIR, REFINED_CONCEPTS_DIR]) {
  fs.mkdirSync(d, { recursive: true });
}

function loadApiKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  for (const envName of [".env.local", ".env"]) {
    const p = path.join(ROOT, envName);
    if (!fs.existsSync(p)) continue;
    const text = fs.readFileSync(p, "utf8");
    const m = text.match(/^GEMINI_API_KEY=(.+)$/m);
    if (m) return m[1].trim().replace(/^["']|["']$/g, "");
  }
  throw new Error("GEMINI_API_KEY is not set in environment or .env");
}

const STYLE_CHAR = [
  "Madurai 1970s Spider-Verse Tamil comic noir character art aesthetic.",
  "Palette anchors: Aathiram Flame #FF6B1A, Velvet Indigo #1A1025, Neon Cyan #2EC4B6, Danger Coral #E63946, Banana Gold #FFD166, crisp Ink Black #0D0A14 linework, subtle Ben-Day halftone shading.",
  "STRICT ISOLATION RULE: render ONLY the isolated subject against 100% empty transparent alpha background. ZERO background scenery, ZERO buildings, ZERO temples, ZERO cars, ZERO trees, ZERO skies, ZERO text, ZERO boxes, ZERO floating halo cards.",
].join(" ");

const STYLE_ENV = [
  "Madurai 1970s Spider-Verse Tamil comic noir illustration aesthetic.",
  "Authentic South Indian architectural atmosphere (stepped Dravidian temple gopuram silhouettes, coconut palms, plastered limestone bazaar walls, weathered wooden eaves, vintage round Hindustan Ambassador sedans, 3-wheel black-yellow auto-rickshaws).",
  "Palette anchors: Aathiram Flame #FF6B1A, Velvet Indigo #1A1025, Neon Cyan #2EC4B6, Danger Coral #E63946, Banana Gold #FFD166, bold Ink Black #0D0A14 contours, Ben-Day halftone shading.",
  "STRICTLY NO readable English/Latin text, NO neon words, NO speech bubbles, NO UI frames.",
].join(" ");

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function runLayerPipeline(args) {
  return execFileSync(process.execPath, [LAYER_PIPELINE, ...args], {
    cwd: ROOT,
    encoding: "utf8",
  });
}

function runLayerPipelineAsync(args, timeoutMs = 150000) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [LAYER_PIPELINE, ...args], {
      cwd: ROOT,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error(`Timeout after ${timeoutMs}ms running layer_pipeline.mjs ${args[0]}`));
    }, timeoutMs);
    child.stdout.on("data", (d) => (stdout += d.toString()));
    child.stderr.on("data", (d) => (stderr += d.toString()));
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(stdout);
      else reject(new Error(`layer_pipeline exited ${code}: ${(stderr || stdout).slice(0, 400)}`));
    });
  });
}

async function generateLayer({
  label,
  prompt,
  rawOutPath,
  refs = [],
  background = "opaque",
  size = "2K",
  ratio = "16:9",
  thinking = "high",
  style = "env",
  force = false,
}) {
  if (!force && fs.existsSync(rawOutPath) && fs.statSync(rawOutPath).size > 2048) {
    console.log(`    [CACHE] reusing ${path.relative(ROOT, rawOutPath)}`);
    return rawOutPath;
  }

  const stylePrefix = style === "clean_vector" ? "" : (style === "char" ? STYLE_CHAR : STYLE_ENV);
  const promptText = stylePrefix ? `${stylePrefix} ${prompt}` : prompt;
  const args = [
    "generate",
    "--prompt",
    promptText,
    "--out",
    rawOutPath,
    "--size",
    size,
    "--ratio",
    ratio,
    "--background",
    background,
    "--thinking",
    thinking,
  ];
  for (const r of refs) {
    const abs = path.isAbsolute(r) ? r : path.join(ROOT, r);
    if (!fs.existsSync(abs)) throw new Error(`[${label}] Missing reference: ${abs}`);
    args.push("--ref", abs);
  }

  const maxRetries = 4;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const out = await runLayerPipelineAsync(args);
      if (!fs.existsSync(rawOutPath)) {
        throw new Error(`Expected output missing: ${rawOutPath}. Log: ${out}`);
      }
      return rawOutPath;
    } catch (err) {
      const msg = String(err?.message || err);
      const retryable = /429|500|502|503|504|RESOURCE_EXHAUSTED|UNAVAILABLE|Timeout|ECONNRESET|No image/i.test(msg);
      if (!retryable || attempt === maxRetries) {
        throw new Error(`[${label}] failed (attempt ${attempt}/${maxRetries}): ${msg}`);
      }
      const waitMs = 3000 * Math.pow(2, attempt - 1);
      console.warn(`    [RETRY ${attempt}/${maxRetries}] ${label} in ${waitMs}ms: ${msg.slice(0, 120)}`);
      await sleep(waitMs);
    }
  }
}

function parseInspectAlpha(out) {
  const nums = {};
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/([A-Za-z_ ]+):\s*([0-9.]+%?)/);
    if (m) nums[m[1].trim().toLowerCase().replace(/\s+/g, "_")] = m[2];
  }
  return { raw: out.trim(), parsed: nums };
}

async function finalizeOpaqueWebp(rawPath, outWebpPath, width, height, bleedHex = "#1A1025") {
  await sharp(rawPath)
    .resize(width, height, { fit: "cover", position: "center" })
    .flatten({ background: bleedHex })
    .webp({ quality: 88, effort: 5 })
    .toFile(outWebpPath);
  const stat = fs.statSync(outWebpPath);
  return { path: outWebpPath, bytes: stat.size, width, height };
}

async function finalizeRgbaOutput(
  rawPath,
  outPath,
  width,
  height,
  { bleedRgb = "13,10,20", fit = "contain", position = "south" } = {}
) {
  const stem = path.basename(outPath, path.extname(outPath));
  const resizedPng = path.join(WORK_DIR, `${stem}_resized.png`);
  const cleanedTmpWebp = path.join(WORK_DIR, `${stem}_cleaned.webp`);
  const cleanedTmpPng = path.join(WORK_DIR, `${stem}_cleaned.png`);

  await sharp(rawPath)
    .ensureAlpha()
    .resize(width, height, {
      fit,
      position,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toFile(resizedPng);

  runLayerPipeline([
    "clean-rgba",
    "--src",
    resizedPng,
    "--out",
    cleanedTmpWebp,
    "--bleed",
    bleedRgb,
    "--png-out",
    cleanedTmpPng,
  ]);

  const pipe = sharp(cleanedTmpPng)
    .ensureAlpha()
    .resize(width, height, {
      fit: "fill",
    });

  if (path.extname(outPath).toLowerCase() === ".png") {
    await pipe.png({ compressionLevel: 9 }).toFile(outPath);
  } else {
    await pipe.webp({ quality: 86, alphaQuality: 92, effort: 5 }).toFile(outPath);
  }

  for (const tmp of [cleanedTmpWebp, cleanedTmpPng]) {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
  }

  const alphaOut = runLayerPipeline(["inspect-alpha", "--src", outPath]);
  const stat = fs.statSync(outPath);
  return {
    path: outPath,
    bytes: stat.size,
    width,
    height,
    alphaReport: parseInspectAlpha(alphaOut),
  };
}

function updateManifest(mutator) {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
  mutator(manifest);
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + "\n", "utf8");
}

// ============================================================================
// TRACK 1A: Decompose 4 Key Comic Plates into Aligned 3-Plane Parallax Layers
// ============================================================================
const COMIC_DECOMPOSITIONS = [
  {
    id: "suriya_splash",
    src: "public/assets/comics/suriya_splash.webp",
    refs: ["_docs/Character refs/Inbaraj - turnaround.jpg", "assets/concepts/actors/suriya/suriya_scene_01_orange_tee.jpg"],
    scenePrompt:
      "Preserve the EXACT camera angle, warm sunset twilight color palette, Madurai dusty street perspective, Meenakshi temple gopuram silhouette, and vintage Indian bazaar buildings of Image 1 (first reference). Generate ONLY the CLEAN BACKGROUND LAYER: remove the foreground running man Inbaraj completely and remove foreground comic speed lines, seamlessly filling the road and temple dusk behind him. Keep the center/left backdrop calmer so foreground title typography stays legible.",
    midPrompt:
      "Using Image 1 as the exact pixel-coordinate compositional layout and the character references for likeness, extract ONLY the dynamic running foreground hero Inbaraj (burnt-orange henley, charcoal cargo pants, mustache/goatee, wrist cuff, heroic forward sprint) centered on the EXACT same position as Image 1 onto a PURE TRANSPARENT RGBA BACKGROUND. Zero street, zero sky, zero buildings, zero white box fill.",
    nearPrompt:
      "Extract ONLY the outer foreground parallax accents matching Image 1 onto a PURE TRANSPARENT RGBA BACKGROUND: outer diagonal black comic speed-lines, flying #FF6B1A glowing embers, and dynamic wind streaks positioned strictly near the outer left, right, and bottom perimeter borders. Keep the central 60% of the canvas completely transparent.",
  },
  {
    id: "maya_unlocked",
    src: "public/assets/comics/maya_unlocked.webp",
    refs: ["_docs/Character refs/Maya - turnaround.jpg", "assets/concepts/actors/nazriya/nazriya_maya_07_portrait_smile.jpg"],
    scenePrompt:
      "Preserve the EXACT Madurai neon-cyan and flame-orange workshop sky gradients, distant terracotta rooftops, and temple spire silhouettes of Image 1. Generate ONLY the CLEAN BACKGROUND LAYER: completely remove Maya and remove foreground sparkle bursts and speed lines, seamlessly painting the comic halftone sky and skyline behind her. Keep center high-contrast safe for HUD unlock banners.",
    midPrompt:
      "Using Image 1 for exact framing and screen coordinates and Image 2-3 for Maya/Nazriya likeness, isolate ONLY Maya (messy dark high ponytail, silver hoop earrings, charcoal-crimson cropped athletic tee, olive-charcoal high-waist cargo pants, red right-wrist bracelet, chunky sneakers) in identical heroic triumphant stance onto a PURE TRANSPARENT RGBA BACKGROUND. Zero background walls, zero halftone backdrop.",
    nearPrompt:
      "Generate ONLY foreground unlock celebration parallax accents matching Image 1 onto a PURE TRANSPARENT RGBA BACKGROUND: cyan #2EC4B6 & banana gold #FFD166 geometric comic burst shards and speed streaks framing ONLY the extreme outer perimeter corners. Keep the central 65% completely transparent.",
  },
  {
    id: "car_roof_inba",
    src: "public/assets/comics/car_roof_inba.webp",
    refs: ["_docs/Character refs/Inbaraj - turnaround.jpg", "assets/concepts/actors/suriya/suriya_scene_03_running_cargo.jpg"],
    scenePrompt:
      "Preserve the EXACT dramatic low-angle Madurai traffic blockade scene of Image 1: gridlocked vintage curved Hindustan Ambassador sedans (turquoise and terracotta rust), auto-rickshaws, bazaar shutters, and dusty golden sky. Generate ONLY the CLEAN BACKGROUND LAYER: remove the leaping hero Inbaraj from the car roof and remove foreground motion lines, cleanly completing the Ambassador car roof and background street.",
    midPrompt:
      "Using Image 1 as exact leap pose, camera angle, and screen coordinates, extract ONLY the mid-air leaping hero Inbaraj wearing his signature outfit matching Image 2-3 (burnt-orange henley shirt with rolled sleeves, dark charcoal cargo pants, rugged street sneakers, wrist cuff, thick dark mustache/goatee — strictly NO blue shirt, NO shorts, NO sandals) PLUS the flat glowing white/amber roof-impact shockwave ring under his boots onto a PURE TRANSPARENT RGBA BACKGROUND. Zero background cars, zero buildings, zero lightning cobwebs.",
    nearPrompt:
      "Generate ONLY foreground climax parallax speed-slashes matching Image 1 onto a PURE TRANSPARENT RGBA BACKGROUND: razor-sharp diagonal black ink slashes, kicked-up dust gravel fragments, and #FF6B1A sparks along extreme bottom and outer left/right corners. Keep the central 60% clear.",
  },
  {
    id: "i_see_you_inba",
    src: "public/assets/comics/i_see_you_inba.webp",
    refs: ["_docs/Character refs/Inbaraj - turnaround.jpg", "assets/concepts/actors/suriya/suriya_scene_06_two_fingers_red.jpg"],
    scenePrompt:
      "Preserve the EXACT high-contrast Aathiram climax crimson #E63946, flame #FF6B1A, and velvet indigo #1A1025 radiating halftone speed beams converging on the lower street focal point of Image 1. Generate ONLY the CLEAN BACKDROP LAYER: completely remove Inbaraj and his raised hand so the intense crimson-orange rays span cleanly edge to edge.",
    midPrompt:
      "Using Image 1 for exact close-up composition and pixel alignment, isolate ONLY Inbaraj (fierce narrowed eyes, dark wavy hair, mustache/goatee, burnt-orange henley collar, and iconic two-fingers-from-eyes 'I SEE YOU' warning hand gesture) onto a PURE TRANSPARENT RGBA BACKGROUND. Crisp #0D0A14 ink linework and rim highlights, zero background rays.",
    nearPrompt:
      "Generate ONLY foreground parallax accent framing matching Image 1 onto a PURE TRANSPARENT RGBA BACKGROUND: dark ink comic speed needles, ember sparks, and corner halftone vignette clusters strictly in the outer 20% perimeter. Center 65% covering eyes and hand must remain completely clear.",
  },
];

async function runPool(items, concurrency, worker) {
  const queue = [...items];
  const runners = Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
    while (queue.length > 0) {
      const next = queue.shift();
      if (next !== undefined) await worker(next);
    }
  });
  await Promise.all(runners);
}

async function runTrack1A(opts) {
  console.log("\n=== TRACK 1A: Comic Plate 3-Plane Parallax Decomposition ===");
  const filtered = COMIC_DECOMPOSITIONS.filter((s) => !opts.only || s.id === opts.only);
  await runPool(filtered, 2, async (spec) => {
    const outScene = path.join(PARALLAX_DIR, `${spec.id}_scene.webp`);
    const outMid = path.join(PARALLAX_DIR, `${spec.id}_mid.webp`);
    const outNear = path.join(PARALLAX_DIR, `${spec.id}_near.webp`);

    const entry = {
      scene: `/assets/parallax/${spec.id}_scene.webp`,
      mid: `/assets/parallax/${spec.id}_mid.webp`,
      near: `/assets/parallax/${spec.id}_near.webp`,
    };

    if (!opts.force && fs.existsSync(outScene) && fs.existsSync(outMid) && fs.existsSync(outNear)) {
      console.log(`  [SKIP] ${spec.id} (all 3 planes exist)`);
      updateManifest((m) => {
        m.parallax = { ...(m.parallax || {}), [spec.id]: entry };
      });
      return;
    }

    console.log(`  [GEN] Decomposing ${spec.id}...`);
    const rawS = await generateLayer({
      label: `${spec.id}:scene`,
      prompt: spec.scenePrompt,
      rawOutPath: path.join(WORK_DIR, `${spec.id}_scene_raw.webp`),
      refs: [spec.src, ...spec.refs],
      background: "opaque",
      size: "2K",
      ratio: "16:9",
      force: opts.force,
    });
    const sceneRes = await finalizeOpaqueWebp(rawS, outScene, 1920, 1080);
    console.log(`    ${spec.id} scene -> ${(sceneRes.bytes / 1024).toFixed(1)} KB (${sceneRes.width}x${sceneRes.height})`);

    const rawM = await generateLayer({
      label: `${spec.id}:mid`,
      prompt: spec.midPrompt,
      rawOutPath: path.join(WORK_DIR, `${spec.id}_mid_raw.webp`),
      refs: [spec.src, ...spec.refs, rawS],
      background: "transparent",
      size: "2K",
      ratio: "16:9",
      style: "char",
      force: opts.force,
    });
    const midRes = await finalizeRgbaOutput(rawM, outMid, 1920, 1080, { fit: "cover", position: "center" });
    console.log(`    ${spec.id} mid   -> ${(midRes.bytes / 1024).toFixed(1)} KB`, JSON.stringify(midRes.alphaReport.parsed));

    const rawN = await generateLayer({
      label: `${spec.id}:near`,
      prompt: spec.nearPrompt,
      rawOutPath: path.join(WORK_DIR, `${spec.id}_near_raw.webp`),
      refs: [spec.src, rawM],
      background: "transparent",
      size: "2K",
      ratio: "16:9",
      style: "char",
      force: opts.force,
    });
    const nearRes = await finalizeRgbaOutput(rawN, outNear, 1920, 1080, { fit: "cover", position: "center" });
    console.log(`    ${spec.id} near  -> ${(nearRes.bytes / 1024).toFixed(1)} KB`, JSON.stringify(nearRes.alphaReport.parsed));

    updateManifest((m) => {
      m.parallax = { ...(m.parallax || {}), [spec.id]: entry };
    });
  });
}

// ============================================================================
// TRACK 1B: Multi-Expression Transparent Comms Portraits + Lounging Maya 2K
// ============================================================================
const EXPRESSION_SPECS = [
  {
    id: "mayaComms",
    filePrefix: "maya_comms",
    refs: [
      "public/assets/comics/maya_comms.webp",
      "_docs/Character refs/Maya - turnaround.jpg",
      "assets/concepts/actors/nazriya/nazriya_maya_07_portrait_smile.jpg",
      "assets/concepts/actors/nazriya/nazriya_maya_02_shh_closeup.jpg",
    ],
    neutral:
      "Centered head-and-shoulders comic bust portrait of MAYA anchored cleanly to the bottom edge on a PURE TRANSPARENT RGBA background (zero box border, clear top & side margins). Dark brown messy high ponytail, silver hoop earrings, dark charcoal-maroon athletic tee with teal tactical walkie-talkie strap. Expression: NEUTRAL confident subtle smirk, alert steady forward gaze, bold #0D0A14 ink contours.",
    alert:
      "Keep the EXACT same framing, head scale, hair silhouette, clothing, and bottom-anchored crop as Image 1 (reference portrait) on a PURE TRANSPARENT RGBA background. Change ONLY Maya's facial expression to URGENT ALERT: fiercely narrowed brows, shouting urgent radio callout mouth slightly open, glowing #2EC4B6 neon cyan rim light along hair and cheek.",
    hype:
      "Keep the EXACT same framing, head scale, hair silhouette, clothing, and bottom-anchored crop as Image 1 (reference portrait) on a PURE TRANSPARENT RGBA background. Change ONLY Maya's facial expression to HYPE TRIUMPH: radiant fearless celebratory grin, wide energized eyes, fiery #FF6B1A orange & #FFD166 gold rim light catching cheekbones.",
  },
  {
    id: "inbaComms",
    filePrefix: "inba_comms",
    refs: [
      "public/assets/comics/inba_comms.webp",
      "_docs/Character refs/Inbaraj - turnaround.jpg",
      "assets/concepts/actors/suriya/suriya_scene_01_orange_tee.jpg",
      "assets/concepts/actors/suriya/suriya_scene_04_lighter_closeup.jpg",
    ],
    neutral:
      "Centered head-and-shoulders comic bust portrait of INBARAJ anchored cleanly to the bottom edge on a PURE TRANSPARENT RGBA background (zero box border, clear top & side margins). Swept dark wavy hair with silvered temple streak, thick groomed dark mustache and goatee, sharp jawline, burnt-orange henley collar. Expression: NEUTRAL calm stoic hunter focus, steady determined eyes, bold #0D0A14 ink contours.",
    alert:
      "Keep the EXACT same framing, head scale, hair silhouette, mustache/goatee, orange henley collar, and bottom-anchored crop as Image 1 (reference portrait) on a PURE TRANSPARENT RGBA background. Change ONLY Inbaraj's expression to INTENSE ALERT: locked glaring furrowed brows, clenched jaw gritted teeth, sharp #E63946 crimson danger rim highlight.",
    hype:
      "Keep the EXACT same framing, head scale, hair silhouette, mustache/goatee, orange henley collar, and bottom-anchored crop as Image 1 (reference portrait) on a PURE TRANSPARENT RGBA background. Change ONLY Inbaraj's expression to AATHIRAM HYPE: fierce confident predator half-grin, blazing intense eyes, roaring #FF6B1A flame and #FFD166 gold halftone rim light.",
  },
];

async function runTrack1B(opts) {
  console.log("\n=== TRACK 1B: Comms Multi-Expression Portraits + Lounging Maya 2K ===");
  const exprUpdates = {};

  for (const spec of EXPRESSION_SPECS) {
    if (opts.only && spec.id !== opts.only) continue;
    const outs = {
      neutral: path.join(EXPRESSIONS_DIR, `${spec.filePrefix}_neutral.webp`),
      alert: path.join(EXPRESSIONS_DIR, `${spec.filePrefix}_alert.webp`),
      hype: path.join(EXPRESSIONS_DIR, `${spec.filePrefix}_hype.webp`),
    };
    exprUpdates[spec.id] = {
      neutral: `/assets/expressions/${spec.filePrefix}_neutral.webp`,
      alert: `/assets/expressions/${spec.filePrefix}_alert.webp`,
      hype: `/assets/expressions/${spec.filePrefix}_hype.webp`,
    };

    if (!opts.force && fs.existsSync(outs.neutral) && fs.existsSync(outs.alert) && fs.existsSync(outs.hype)) {
      console.log(`  [SKIP] ${spec.id} (neutral/alert/hype exist)`);
      continue;
    }

    console.log(`  [GEN] Portrait expression trio for ${spec.id}...`);
    const rawN = await generateLayer({
      label: `${spec.id}:neutral`,
      prompt: spec.neutral,
      rawOutPath: path.join(WORK_DIR, `${spec.filePrefix}_neutral_raw.webp`),
      refs: spec.refs,
      background: "transparent",
      size: "1K",
      ratio: "1:1",
      style: "char",
      force: opts.force,
    });
    const rN = await finalizeRgbaOutput(rawN, outs.neutral, 512, 512, { fit: "contain", position: "south" });
    console.log(`    neutral -> ${(rN.bytes / 1024).toFixed(1)} KB`, JSON.stringify(rN.alphaReport.parsed));

    const rawA = await generateLayer({
      label: `${spec.id}:alert`,
      prompt: spec.alert,
      rawOutPath: path.join(WORK_DIR, `${spec.filePrefix}_alert_raw.webp`),
      refs: [rawN, ...spec.refs],
      background: "transparent",
      size: "1K",
      ratio: "1:1",
      style: "char",
      force: opts.force,
    });
    const rA = await finalizeRgbaOutput(rawA, outs.alert, 512, 512, { fit: "contain", position: "south" });
    console.log(`    alert   -> ${(rA.bytes / 1024).toFixed(1)} KB`, JSON.stringify(rA.alphaReport.parsed));

    const rawH = await generateLayer({
      label: `${spec.id}:hype`,
      prompt: spec.hype,
      rawOutPath: path.join(WORK_DIR, `${spec.filePrefix}_hype_raw.webp`),
      refs: [rawN, ...spec.refs],
      background: "transparent",
      size: "1K",
      ratio: "1:1",
      style: "char",
      force: opts.force,
    });
    const rH = await finalizeRgbaOutput(rawH, outs.hype, 512, 512, { fit: "contain", position: "south" });
    console.log(`    hype    -> ${(rH.bytes / 1024).toFixed(1)} KB`, JSON.stringify(rH.alphaReport.parsed));
  }

  // Upgrade lounging_maya -> 2K transparent RGBA
  const loungingOut = path.join(ROOT, "public", "assets", "comics", "lounging_maya_2k.webp");
  if (!opts.only || opts.only === "lounging_maya_2k") {
    if (opts.force || !fs.existsSync(loungingOut)) {
      console.log("  [GEN] Upgrading lounging_maya -> 2K transparent RGBA...");
      const rawL = await generateLayer({
        label: "lounging_maya_2k",
        prompt:
          "Recreate Maya casually lounging at ultra-crisp 2K comic fidelity matching Image 1 pose, attitude, cropped tee, cargo trousers, sneakers, and bracelet, isolated cleanly onto a PURE TRANSPARENT RGBA background with zero box frame or solid backdrop.",
        rawOutPath: path.join(WORK_DIR, "lounging_maya_2k_raw.webp"),
        refs: [
          "public/assets/comics/lounging_maya.webp",
          "_docs/Character refs/Maya - turnaround.jpg",
          "assets/concepts/actors/nazriya/nazriya_maya_10_red_tee_trackpants.jpg",
        ],
        background: "transparent",
        size: "2K",
        ratio: "1:1",
        style: "char",
        force: opts.force,
      });
      const rL = await finalizeRgbaOutput(rawL, loungingOut, 1536, 1536, { fit: "contain", position: "center" });
      console.log(`    lounging_maya_2k -> ${(rL.bytes / 1024).toFixed(1)} KB`, JSON.stringify(rL.alphaReport.parsed));
    } else {
      console.log("  [SKIP] lounging_maya_2k.webp exists");
    }
  }

  updateManifest((m) => {
    m.expressions = { ...(m.expressions || {}), ...exprUpdates };
    m.tierBImages = { ...(m.tierBImages || {}), loungingMaya: "/assets/comics/lounging_maya_2k.webp" };
  });
}

// ============================================================================
// TRACK 1C: Game Backdrops (Boot Title, Arena 2D, 3 Wave Horizons) + Orthos
// ============================================================================
async function runTrack1C(opts) {
  console.log("\n=== TRACK 1C: Game Multi-Plane Backdrops, Horizons & Blender Orthos ===");

  if (!opts.only || opts.only === "bootTitle") {
    const outS = path.join(PARALLAX_DIR, "boot_scene.webp");
    const outM = path.join(PARALLAX_DIR, "boot_mid.webp");
    const outN = path.join(PARALLAX_DIR, "boot_near.webp");
    if (opts.force || !fs.existsSync(outS) || !fs.existsSync(outM) || !fs.existsSync(outN)) {
      console.log("  [GEN] bootTitle 3-plane parallax...");
      const rawS = await generateLayer({
        label: "bootTitle:scene",
        prompt:
          "16:9 Madurai 1970s golden twilight far sky backdrop ONLY. Top 65% calm deep Velvet Indigo #1A1025 blending cleanly down to warm #FF6B1A sunset horizon glow behind distant muted Tirumalai Nayakkar Palace domes and temple gopuram silhouettes along lower bottom 25%. Keep center & upper-left sky quiet, low-frequency, and dark-contrast safe for bright typography. Zero foreground objects or characters.",
        rawOutPath: path.join(WORK_DIR, "boot_scene_raw.webp"),
        background: "opaque",
        size: "2K",
        ratio: "16:9",
        force: opts.force,
      });
      await finalizeOpaqueWebp(rawS, outS, 1920, 1080);

      const rawM = await generateLayer({
        label: "bootTitle:mid",
        prompt:
          "Matching Image 1 horizon perspective, generate ONLY the mid-ground Madurai bazaar rooftop & streetlayer onto a PURE TRANSPARENT RGBA background: silhouetted limestone eaves, iron shutters, warm festoon bulbs, palm fronds, and hanging power lines along the lower 38% ONLY. Upper 62% completely empty and transparent.",
        rawOutPath: path.join(WORK_DIR, "boot_mid_raw.webp"),
        refs: [rawS],
        background: "transparent",
        size: "2K",
        ratio: "16:9",
        force: opts.force,
      });
      await finalizeRgbaOutput(rawM, outM, 1920, 1080, { fit: "cover", position: "south" });

      const rawN = await generateLayer({
        label: "bootTitle:near",
        prompt:
          "Generate ONLY extreme foreground corner framing accents matching Image 1-2 onto a PURE TRANSPARENT RGBA background: vintage ornate iron bracket & bunting flag fragment on top-right/bottom-left edges plus drifting gold sparkles along the extreme border corners (<15% coverage). Center 70% completely clear.",
        rawOutPath: path.join(WORK_DIR, "boot_near_raw.webp"),
        refs: [rawS, rawM],
        background: "transparent",
        size: "2K",
        ratio: "16:9",
        force: opts.force,
      });
      await finalizeRgbaOutput(rawN, outN, 1920, 1080, { fit: "cover", position: "center" });
    } else {
      console.log("  [SKIP] bootTitle planes exist");
    }
    updateManifest((m) => {
      m.parallax.bootTitle = {
        scene: "/assets/parallax/boot_scene.webp",
        mid: "/assets/parallax/boot_mid.webp",
        near: "/assets/parallax/boot_near.webp",
      };
    });
  }

  if (!opts.only || opts.only === "bazaarArena") {
    const outS = path.join(PARALLAX_DIR, "arena_sky.webp");
    const outM = path.join(PARALLAX_DIR, "arena_mid.webp");
    const outN = path.join(PARALLAX_DIR, "arena_near.webp");
    if (opts.force || !fs.existsSync(outS) || !fs.existsSync(outM) || !fs.existsSync(outN)) {
      console.log("  [GEN] bazaarArena 3-plane parallax...");
      const rawS = await generateLayer({
        label: "bazaarArena:scene",
        prompt:
          "Side-view 16:9 2D fighting game sky backdrop ONLY: moody Madurai night market sky in Velvet Indigo #1A1025 & Twilight Violet #28183A with subtle Ben-Day clouds, warm glowing crescent moon haze, and distant temple gopuram silhouettes along bottom horizon. Upper sky serene and clean for fight HUD gauges.",
        rawOutPath: path.join(WORK_DIR, "arena_sky_raw.webp"),
        background: "opaque",
        size: "2K",
        ratio: "16:9",
        force: opts.force,
      });
      await finalizeOpaqueWebp(rawS, outS, 1920, 1080);

      const rawM = await generateLayer({
        label: "bazaarArena:mid",
        prompt:
          "Orthographic side-view 2D beat-em-up Madurai hardware bazaar shopfronts layer onto a PURE TRANSPARENT RGBA background aligned with Image 1: wooden pillar verandas, rolled teal/rust corrugated iron shutters, brass oil lamps, striped fabric awnings along lower-middle band. Keep top 30% sky transparent, bottom edge flat and grounded.",
        rawOutPath: path.join(WORK_DIR, "arena_mid_raw.webp"),
        refs: [rawS],
        background: "transparent",
        size: "2K",
        ratio: "16:9",
        force: opts.force,
      });
      await finalizeRgbaOutput(rawM, outM, 1920, 1080, { fit: "cover", position: "south" });

      const rawN = await generateLayer({
        label: "bazaarArena:near",
        prompt:
          "Foreground parallax corner props onto a PURE TRANSPARENT RGBA background: silhouetted stacked wooden hardware crates, rope coils, and marigold flower garlands ONLY along far left/right bottom corners (<18% coverage). Keep central 75% arena lane 100% transparent.",
        rawOutPath: path.join(WORK_DIR, "arena_near_raw.webp"),
        refs: [rawS, rawM],
        background: "transparent",
        size: "2K",
        ratio: "16:9",
        force: opts.force,
      });
      await finalizeRgbaOutput(rawN, outN, 1920, 1080, { fit: "cover", position: "center" });
    } else {
      console.log("  [SKIP] bazaarArena planes exist");
    }
    updateManifest((m) => {
      m.parallax.bazaarArena = {
        scene: "/assets/parallax/arena_sky.webp",
        mid: "/assets/parallax/arena_mid.webp",
        near: "/assets/parallax/arena_near.webp",
      };
    });
  }

  const HORIZONS = [
    {
      key: "horizonSunset",
      file: "horizon_sunset.webp",
      prompt:
        "Seamless ultra-wide 21:9 Madurai Wave 1 SUNSET dusk horizon painting ONLY: deep Velvet Indigo #1A1025 sky at top blending through warm magenta-coral to #FF6B1A flame amber horizon behind flat distant silhouettes of Meenakshi temple gopurams and coconut palms along bottom 22%. Horizontally tileable left/right edges, zero road or foreground cars.",
    },
    {
      key: "horizonMonsoon",
      file: "horizon_monsoon.webp",
      prompt:
        "Seamless ultra-wide 21:9 Madurai Wave 2 MONSOON STORM horizon painting ONLY: stormy indigo #0F1A2E cloud bank lit by jagged #2EC4B6 electric cyan lightning glow behind dark wet South Indian temple spire silhouettes along bottom 22%. Horizontally tileable left/right edges, zero street or foreground.",
    },
    {
      key: "horizonMidnight",
      file: "horizon_midnight.webp",
      prompt:
        "Seamless ultra-wide 21:9 Madurai Wave 3 AATHIRAM RUSH crimson night horizon painting ONLY: dark #0D0A14 night zenith sliced by blazing #E63946 coral & #FFD166 gold searchlights above sharp Madurai skyline silhouettes along bottom 22%. Horizontally continuous edges, zero street or characters.",
    },
  ];
  for (const h of HORIZONS) {
    if (opts.only && opts.only !== h.key) continue;
    const outPath = path.join(PARALLAX_DIR, h.file);
    if (opts.force || !fs.existsSync(outPath)) {
      console.log(`  [GEN] ${h.key} -> ${h.file}...`);
      const rawH = await generateLayer({
        label: h.key,
        prompt: h.prompt,
        rawOutPath: path.join(WORK_DIR, `${h.key}_raw.webp`),
        background: "opaque",
        size: "2K",
        ratio: "21:9",
        force: opts.force,
      });
      await finalizeOpaqueWebp(rawH, outPath, 1920, 640);
    } else {
      console.log(`  [SKIP] ${h.file} exists`);
    }
    updateManifest((m) => {
      m.parallax[h.key] = { scene: `/assets/parallax/${h.file}` };
    });
  }

  const ORTHO_CHARACTERS = [
    {
      id: "maya",
      refs: [
        "_docs/Character refs/Maya - turnaround.jpg",
        "assets/concepts/maya_mv_front.png",
        "assets/concepts/actors/nazriya/nazriya_maya_07_portrait_smile.jpg",
        "assets/concepts/actors/nazriya/nazriya_maya_09_street_maroon_tee.jpg",
      ],
      front:
        "Orthographic studio 3D-modeling FRONT A-POSE turnaround of MAYA alone, centered full-body head-to-toe on a PURE TRANSPARENT RGBA background, arms held clean 40 degrees A-pose, feet hip-width apart standing straight. Athletic young female proportions (narrow shoulders, defined waist, clean neckline): dark brown messy high ponytail, silver hoop earrings, charcoal-crimson cropped athletic t-shirt showing clean waist band, fitted olive-charcoal high-waist cargo pants with clean pockets & ankle cuffs, single red-coral beaded bracelet on RIGHT wrist ONLY (no watch on left wrist), chunky white-coral-black sneakers. Flat unshaded studio diffuse lighting for Blender UV baking, zero cast shadows.",
      side:
        "Strict ORTHOGRAPHIC RIGHT SIDE PROFILE A-POSE view of the EXACT character shown in Image 1 on a PURE TRANSPARENT RGBA background, pixel-aligned horizontally at crown, shoulders, tee hem, cargo waistband, knees, and sneaker soles with Image 1. Flat diffuse studio lighting.",
      back:
        "Strict ORTHOGRAPHIC BACK A-POSE view of the EXACT character shown in Image 1 on a PURE TRANSPARENT RGBA background, pixel-aligned vertically from top of high ponytail to sneaker heels matching Image 1. Flat diffuse studio lighting.",
    },
    {
      id: "easwaran",
      refs: [
        "_docs/Character refs/Red flannel character - turnaround.jpg",
        "assets/concepts/easwaran_mv_front.png",
        "assets/concepts/actors/naslen/naslen_easwaran_01_red_plaid_portrait.jpg",
        "assets/concepts/actors/naslen/naslen_easwaran_05_plaid_bench_jeans.jpg",
      ],
      front:
        "Orthographic studio 3D-modeling FRONT A-POSE turnaround of EASWARAN alone, centered full-body head-to-toe on a PURE TRANSPARENT RGBA background, arms clean 40 degrees A-pose, legs straight. Lean agile young male proportions: tousled dark wavy curly hair, clean youthful face (NO beard), crisp OPEN unbuttoned red-and-black buffalo-plaid flannel overshirt over fitted jet-black crew tee, metallic silver dog-tag chain, diagonal black crossbody sling strap across chest, fitted slim medium-blue denim jeans with clean hems, white-and-black sneakers. Flat diffuse studio lighting for Blender texture baking.",
      side:
        "Strict ORTHOGRAPHIC RIGHT SIDE PROFILE A-POSE view of the EXACT character in Image 1 on a PURE TRANSPARENT RGBA background, pixel-aligned vertically at hair crown, flannel collar, waist, knees, and sneaker soles matching Image 1. Flat diffuse studio lighting.",
      back:
        "Strict ORTHOGRAPHIC BACK A-POSE view of the EXACT character in Image 1 on a PURE TRANSPARENT RGBA background showing plaid flannel back panel, diagonal crossbody pack strapped cleanly over plaid shirt, blue denim jeans, and sneaker heels pixel-aligned to Image 1. Flat diffuse studio lighting.",
    },
  ];

  for (const oc of ORTHO_CHARACTERS) {
    if (opts.only && opts.only !== `${oc.id}_ortho`) continue;
    const outF = path.join(REFINED_CONCEPTS_DIR, `${oc.id}_ortho_front.png`);
    const outS = path.join(REFINED_CONCEPTS_DIR, `${oc.id}_ortho_side.png`);
    const outB = path.join(REFINED_CONCEPTS_DIR, `${oc.id}_ortho_back.png`);
    if (!opts.force && fs.existsSync(outF) && fs.existsSync(outS) && fs.existsSync(outB)) {
      console.log(`  [SKIP] ${oc.id}_ortho_{front,side,back}.png exist`);
      continue;
    }
    console.log(`  [GEN] Orthographic A-pose sheets for ${oc.id}...`);
    const rawF = await generateLayer({
      label: `${oc.id}:ortho_front`,
      prompt: oc.front,
      rawOutPath: path.join(WORK_DIR, `${oc.id}_ortho_front_raw.webp`),
      refs: oc.refs,
      background: "transparent",
      size: "2K",
      ratio: "2:3",
      style: "char",
      force: opts.force,
    });
    await finalizeRgbaOutput(rawF, outF, 1024, 1536, { fit: "contain", position: "south" });

    const rawS = await generateLayer({
      label: `${oc.id}:ortho_side`,
      prompt: oc.side,
      rawOutPath: path.join(WORK_DIR, `${oc.id}_ortho_side_raw.webp`),
      refs: [rawF, ...oc.refs],
      background: "transparent",
      size: "2K",
      ratio: "2:3",
      style: "char",
      force: opts.force,
    });
    await finalizeRgbaOutput(rawS, outS, 1024, 1536, { fit: "contain", position: "south" });

    const rawB = await generateLayer({
      label: `${oc.id}:ortho_back`,
      prompt: oc.back,
      rawOutPath: path.join(WORK_DIR, `${oc.id}_ortho_back_raw.webp`),
      refs: [rawF, ...oc.refs],
      background: "transparent",
      size: "2K",
      ratio: "2:3",
      style: "char",
      force: opts.force,
    });
    await finalizeRgbaOutput(rawB, outB, 1024, 1536, { fit: "contain", position: "south" });
    console.log(`    saved ${oc.id}_ortho_{front,side,back}.png (1024x1536 transparent PNG)`);
  }
}

// ============================================================================
// TRACK 1D: Scene Emblem Layered Crest (clean transparent badge plate)
// ============================================================================
async function runTrack1D(opts) {
  console.log("\n=== TRACK 1D: Scene Emblem Crest Plate ===");
  const outSvg = path.join(VECTORS_DIR, "scene_emblem_layered.svg");
  const outPlate = path.join(VECTORS_DIR, "scene_emblem_plate.webp");
  if (!opts.force && (fs.existsSync(outSvg) || fs.existsSync(outPlate))) {
    console.log("  [SKIP] scene emblem exists");
    return;
  }

  // Generate clean geometric arcade comic crest backing without trademarked names
  try {
    const rawE = await generateLayer({
      label: "scene_emblem_plate",
      prompt:
        "Bold flat vector arcade UI crest backing plate on pure transparent alpha background: slanted dark indigo #1A1025 hexagonal nameplate framed by dynamic warm #FF6B1A orange & #FFD166 gold lightning streaks and #2EC4B6 teal corner slashes with crisp #0D0A14 comic ink borders. Center surface clean and uncluttered, no letters or typography.",
      rawOutPath: path.join(WORK_DIR, "scene_emblem_raw.webp"),
      refs: ["public/assets/parallax/boot_scene.webp"],
      background: "transparent",
      size: "1K",
      ratio: "16:9",
      style: "clean_vector",
      force: opts.force,
    });
    await finalizeRgbaOutput(rawE, outPlate, 1024, 576, { fit: "contain", position: "center" });
    updateManifest((m) => {
      m.parallax = m.parallax || {};
      m.parallax.sceneEmblem = { scene: "/assets/vectors/scene_emblem_plate.webp" };
    });
    return;
  } catch (err) {
    console.warn(`    [FALLBACK] Generating deterministic layered SVG crest: ${err.message}`);
  }

  // Deterministic high-craft comic halftone SVG crest fallback if API blocks emblem prompt
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" fill="none">
  <defs>
    <linearGradient id="flameGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FFD166"/>
      <stop offset="55%" stop-color="#FF6B1A"/>
      <stop offset="100%" stop-color="#E63946"/>
    </linearGradient>
    <linearGradient id="indigoGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#28183A"/>
      <stop offset="100%" stop-color="#1A1025"/>
    </linearGradient>
    <pattern id="halftone" width="12" height="12" patternUnits="userSpaceOnUse">
      <circle cx="6" cy="6" r="2.2" fill="#FF6B1A" fill-opacity="0.24"/>
    </pattern>
  </defs>
  <g id="layer-burst">
    <polygon points="84,120 260,72 195,168 62,190" fill="#2EC4B6" stroke="#0D0A14" stroke-width="5"/>
    <polygon points="940,456 764,504 829,408 962,386" fill="#2EC4B6" stroke="#0D0A14" stroke-width="5"/>
    <polygon points="118,412 246,470 218,364" fill="url(#flameGrad)" stroke="#0D0A14" stroke-width="5"/>
    <polygon points="906,164 778,106 806,212" fill="url(#flameGrad)" stroke="#0D0A14" stroke-width="5"/>
  </g>
  <g id="layer-plate-shadow" transform="translate(10,12)">
    <polygon points="150,118 900,98 866,464 116,482" fill="#0D0A14"/>
  </g>
  <g id="layer-plate-core">
    <polygon points="150,118 900,98 866,464 116,482" fill="url(#indigoGrad)" stroke="#FF6B1A" stroke-width="8"/>
    <polygon points="168,136 882,118 850,446 134,464" fill="url(#halftone)" stroke="#2EC4B6" stroke-width="3" stroke-opacity="0.7"/>
    <path d="M188 158 L310 154 M738 424 L832 420" stroke="#FFD166" stroke-width="7" stroke-linecap="square"/>
  </g>
</svg>`;
  fs.writeFileSync(outSvg, svg, "utf8");
  updateManifest((m) => {
    m.parallax = m.parallax || {};
    m.parallax.sceneEmblem = { scene: "/assets/vectors/scene_emblem_layered.svg" };
  });
}

function parseCli() {
  const args = process.argv.slice(2);
  const opts = { track: "all", force: false, only: null };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--track" && args[i + 1]) opts.track = args[++i].toLowerCase();
    else if (a === "--force") opts.force = true;
    else if (a === "--only" && args[i + 1]) opts.only = args[++i];
  }
  return opts;
}

async function main() {
  const opts = parseCli();
  if (opts.track === "1a" || opts.track === "all") await runTrack1A(opts);
  if (opts.track === "1b" || opts.track === "all") await runTrack1B(opts);
  if (opts.track === "1c" || opts.track === "all") await runTrack1C(opts);
  if (opts.track === "1d" || opts.track === "all") await runTrack1D(opts);
  console.log("\n[DONE] Nano Banana 3 Phase 1 pipeline completed.");
}

main().catch((err) => {
  console.error("[FATAL]", err?.message || err);
  process.exit(1);
});
