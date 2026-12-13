// Run after both review_characters.py modes, from the repository root.
import { mkdir, readFile } from "node:fs/promises";
import sharp from "sharp";

const out = "docs/character-review";
const before = "work/qa/character-baseline";
const after = "work/qa/character-final";
const views = ["front", "side", "back", "quarter"];
const poses = [
  "idle_hero",
  "run_chase",
  "jump",
  "slide",
  "punch_combo",
  "stumble",
  "clash_block",
  "clash_knockout",
  "taunt_toss",
  "car_roof_gesture",
];
// Hand-measured heights above the soles, plus six sRGB samples from each front illustration.
const refs = {
  inbaraj: [[85, 71, 44, 24, 7], "c78962 b07553 273343 82694a 977b53 1e1f21"],
  maya: [[89, 77, 60, 27, 9], "db9265 b0543d 813138 5c5645 cc716b 120f0e"],
  easwaran: [[89, 76, 49, 26, 6], "c48257 934834 d73c40 302a27 3e5e72 070908"],
};

function svg(width, height, body) {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" font-family="Arial" font-size="19" fill="#fcf7ed">${body}</svg>`,
  );
}

function label(width, title) {
  return svg(
    width,
    44,
    `<rect width="100%" height="100%" fill="#19242e"/><text x="18" y="29" font-weight="bold">${title}</text>`,
  );
}

async function guide(name) {
  const [heights, colors] = refs[name];
  const { joints_from_floor: joints } = JSON.parse(
    await readFile(`${after}/${name}.json`, "utf8"),
  );
  const measured = [null, joints.upper_arm, null, joints.shin, joints.foot];
  const labels = ["Eye line", "Shoulder", "Waistband", "Knee", "Ankle"];
  return svg(
    416,
    520,
    `
    <rect width="100%" height="100%" fill="#263644"/>
    <g fill="#ffc877"><text x="24" y="42">Above soles</text><text x="192" y="42">Sheet</text><text x="285" y="42">Rig joint</text></g>
    ${labels.map((k, i) => `<g transform="translate(24,${85 + 38 * i})"><text>${k}</text><text x="168">${heights[i]}%</text><text x="261">${measured[i] === null ? "—" : (measured[i] * 100).toFixed(1) + "%"}</text></g>`).join("")}
    <text x="24" y="301" fill="#ffc877">Illustrated palette / sRGB</text>
    ${colors
      .split(" ")
      .map(
        (c, i) =>
          `<g transform="translate(${24 + 126 * (i % 3)},${324 + 92 * Math.floor(i / 3)})"><rect width="110" height="46" fill="#${c}"/><text y="70">#${c}</text></g>`,
      )
      .join("")}`,
  );
}

async function reference(name, i) {
  if (i === 3) return guide(name);
  let art;
  if (name === "inbaraj") {
    const [left, width] = [
      [28, 406],
      [449, 164],
      [609, 410],
    ][i];
    art = sharp("assets/concepts/inbaraj_turnaround.png").extract({
      left,
      top: 17,
      width,
      height: 546,
    });
  } else {
    art = sharp(`assets/concepts/refined/${name}_ortho_${views[i]}.png`).trim({
      threshold: 15,
    });
  }
  return art
    .resize(416, 500, { fit: "contain", background: "#c0c0c0" })
    .extend({ top: 10, bottom: 10, background: "#c0c0c0" })
    .png()
    .toBuffer();
}

async function sheet(file, columns, size, labels, cells) {
  const [w, h] = size;
  const width = w * columns;
  const height = (h + 44) * labels.length;
  const images = [];
  for (const [row, title] of labels.entries()) {
    const top = row * (h + 44);
    images.push({ input: label(width, title), top, left: 0 });
    for (let col = 0; col < columns; col++) {
      images.push({
        input: await cells(row, col),
        left: col * w,
        top: top + 44,
      });
    }
  }
  await sharp({ create: { width, height, channels: 3, background: "#c0c0c0" } })
    .composite(images)
    .webp({ quality: 91 })
    .toFile(`${out}/${file}.webp`);
}

await mkdir(out, { recursive: true });
for (const name of process.argv.length > 2
  ? process.argv.slice(2)
  : Object.keys(refs)) {
  const title = name.toUpperCase();
  await sheet(
    name,
    4,
    [416, 520],
    [
      `${title}    /    Illustrated reference        Front     ·     Side     ·     Back`,
      "Shipped GLB    /    Rest pose        Front     ·     Side     ·     Back     ·     Three-quarter",
      "Rebuilt GLB    /    Rest pose        Same height and orthographic scale",
      "Rebuilt GLB    /    Triangulated wireframe",
    ],
    (row, col) => {
      if (!row) return reference(name, col);
      const dir = row === 1 ? before : after;
      const view = row === 3 ? "wire-" + views[col] : views[col];
      return sharp(`${dir}/${name}-${view}.png`)
        .resize(416, 520)
        .png()
        .toBuffer();
    },
  );
  await sheet(
    `${name}-poses`,
    5,
    [440, 440],
    [0, 5].map(
      (i) => `${title}    /    ${poses.slice(i, i + 5).join("    ·    ")}`,
    ),
    (row, col) => `${after}/${name}-${poses[row * 5 + col]}.png`,
  );
}
