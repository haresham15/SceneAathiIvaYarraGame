#!/usr/bin/env node
/**
 * Normalize raw Blender orthographic sprite renders using sprite-pipeline rules:
 *   - Uniform global scale factor across every frame of a strip
 *   - Consistent bottom-center anchor placement
 *   - Crisp 2px comic sticker outline (#FFFFFF) around clean alpha edges
 *   - Export compressed transparent WebP sheets + preview PNG sheets + update manifest.json
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = process.cwd();
const RAW_DIR = path.resolve(ROOT, "work/sprites_raw");
const OUT_SPRITES = path.resolve(ROOT, "public/assets/sprites");
const QA_DIR = path.resolve(ROOT, "work/qa");
const MANIFEST_PATH = path.resolve(ROOT, "public/assets/manifest.json");

const SPECS = [
  {
    id: "inbaraj_combat",
    manifestKey: "inbarajCombat2D",
    outFile: "inbaraj_combat_strip.webp",
    frames: 8,
    cellW: 192,
    cellH: 256,
    padTop: 14,
    padBottom: 10,
    padSide: 12,
    rimPx: 2,
  },
  {
    id: "maya_combat",
    manifestKey: "mayaCombat2D",
    outFile: "maya_combat_strip.webp",
    frames: 8,
    cellW: 192,
    cellH: 256,
    padTop: 14,
    padBottom: 10,
    padSide: 12,
    rimPx: 2,
  },
  {
    id: "easwaran_combat",
    manifestKey: "easwaranCombat2D",
    outFile: "easwaran_combat_strip.webp",
    frames: 8,
    cellW: 192,
    cellH: 256,
    padTop: 14,
    padBottom: 10,
    padSide: 12,
    rimPx: 2,
  },
  {
    id: "bystanders",
    manifestKey: "bystanders",
    outFile: "bystanders_strip.webp",
    frames: 4,
    cellW: 160,
    cellH: 224,
    padTop: 12,
    padBottom: 8,
    padSide: 10,
    rimPx: 2,
  },
  {
    id: "auto_rickshaw",
    manifestKey: "autoRickshaw",
    outFile: "auto_rickshaw_strip.webp",
    frames: 2,
    cellW: 320,
    cellH: 256,
    padTop: 18,
    padBottom: 12,
    padSide: 14,
    rimPx: 2,
  },
  {
    id: "trophy",
    manifestKey: "trophyCup",
    outFile: "trophy_cup.webp",
    frames: 1,
    cellW: 256,
    cellH: 256,
    padTop: 18,
    padBottom: 18,
    padSide: 18,
    rimPx: 2,
  },
];

function getAlphaBounds(buf, w, h, alphaThresh = 18) {
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = buf[(y * w + x) * 4 + 3];
      if (a >= alphaThresh) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX) return { left: 0, top: 0, width: 1, height: 1 };
  return { left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

function addWhiteStickerRim(cellBuf, w, h, rimPx = 2) {
  const out = Buffer.from(cellBuf);
  const r2 = rimPx * rimPx;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const a = cellBuf[idx + 3];
      if (a >= 160) continue;
      let hit = false;
      for (let dy = -rimPx; dy <= rimPx && !hit; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -rimPx; dx <= rimPx; dx++) {
          if (dx * dx + dy * dy > r2) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= w) continue;
          if (cellBuf[(ny * w + nx) * 4 + 3] >= 120) {
            hit = true;
            break;
          }
        }
      }
      if (hit) {
        // Composite original semi-transparent pixel cleanly over pure #FFFFFF comic sticker outline
        const alphaF = a / 255;
        out[idx] = Math.round(cellBuf[idx] * alphaF + 255 * (1 - alphaF));
        out[idx + 1] = Math.round(cellBuf[idx + 1] * alphaF + 255 * (1 - alphaF));
        out[idx + 2] = Math.round(cellBuf[idx + 2] * alphaF + 255 * (1 - alphaF));
        out[idx + 3] = 255;
      }
    }
  }
  return out;
}

fs.mkdirSync(OUT_SPRITES, { recursive: true });
fs.mkdirSync(QA_DIR, { recursive: true });

const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
manifest.spriteStrips = manifest.spriteStrips || {};
manifest.models = manifest.models || {};

const charactersOnly = process.argv.includes("--characters");
for (const spec of SPECS) {
  if (charactersOnly && !spec.id.endsWith("_combat")) continue;
  const dir = path.join(RAW_DIR, spec.id);
  const crops = [];
  for (let i = 0; i < spec.frames; i++) {
    const file = path.join(dir, `${String(i).padStart(2, "0")}.png`);
    if (!fs.existsSync(file)) {
      throw new Error(`Missing raw sprite frame: ${file}`);
    }
    const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const bounds = getAlphaBounds(data, info.width, info.height);
    const cropped = await sharp(file)
      .extract(bounds)
      .ensureAlpha()
      .toBuffer();
    crops.push({ buf: cropped, w: bounds.width, h: bounds.height });
  }

  // Uniform global scale across EVERY frame so heights/widths never warp frame-to-frame
  const availH = spec.cellH - spec.padTop - spec.padBottom - spec.rimPx * 2;
  const availW = spec.cellW - spec.padSide * 2 - spec.rimPx * 2;
  const maxRawH = Math.max(...crops.map((c) => c.h));
  const maxRawW = Math.max(...crops.map((c) => c.w));
  const globalScale = Math.min(availH / maxRawH, availW / maxRawW);

  const sheetW = spec.cellW * spec.frames;
  const composites = [];
  for (let i = 0; i < crops.length; i++) {
    const c = crops[i];
    const rw = Math.max(1, Math.round(c.w * globalScale));
    const rh = Math.max(1, Math.round(c.h * globalScale));
    const resized = await sharp(c.buf)
      .resize(rw, rh, { kernel: sharp.kernel.lanczos3 })
      .ensureAlpha()
      .raw()
      .toBuffer();

    // Place at bottom-center anchor inside blank cell
    const cell = Buffer.alloc(spec.cellW * spec.cellH * 4, 0);
    const ox = Math.floor((spec.cellW - rw) / 2);
    const oy = spec.cellH - spec.padBottom - spec.rimPx - rh;
    for (let y = 0; y < rh; y++) {
      const dstY = oy + y;
      if (dstY < 0 || dstY >= spec.cellH) continue;
      for (let x = 0; x < rw; x++) {
        const dstX = ox + x;
        if (dstX < 0 || dstX >= spec.cellW) continue;
        const si = (y * rw + x) * 4;
        const di = (dstY * spec.cellW + dstX) * 4;
        cell[di] = resized[si];
        cell[di + 1] = resized[si + 1];
        cell[di + 2] = resized[si + 2];
        cell[di + 3] = resized[si + 3];
      }
    }

    const rimmed = addWhiteStickerRim(cell, spec.cellW, spec.cellH, spec.rimPx);
    composites.push({
      input: rimmed,
      raw: { width: spec.cellW, height: spec.cellH, channels: 4 },
      left: i * spec.cellW,
      top: 0,
    });
  }

  const outWebp = path.join(OUT_SPRITES, spec.outFile);
  const baseSheet = sharp({
    create: { width: sheetW, height: spec.cellH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  }).composite(composites);

  await baseSheet.clone().webp({ quality: 88, alphaQuality: 96 }).toFile(outWebp);
  // Save checkerboard-dark preview PNG for easy visual review via read_file
  const qaBg = sharp({
    create: { width: sheetW, height: spec.cellH, channels: 4, background: { r: 22, g: 24, b: 36, alpha: 1 } },
  }).composite(composites);
  await qaBg.png().toFile(path.join(QA_DIR, `sprites_${spec.id}.png`));

  const kb = (fs.statSync(outWebp).size / 1024).toFixed(1);
  console.log(`[SPRITE] ${spec.outFile} (${sheetW}x${spec.cellH}, ${spec.frames}f, scale=${globalScale.toFixed(3)}, ${kb} KB)`);
  manifest.spriteStrips[spec.manifestKey] = {
    src: `/assets/sprites/${spec.outFile}`,
    frames: spec.frames,
    frameWidth: spec.cellW,
    frameHeight: spec.cellH,
  };
}

if (!charactersOnly) {
  manifest.models.ambassadorCar = "/models/ambassador_car.glb";
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  console.log("[SPRITE] manifest.json updated with normalized spriteStrips + ambassadorCar");
}
