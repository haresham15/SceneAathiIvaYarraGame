import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

interface GltfJson {
  nodes: { name?: string }[];
  meshes: {
    name?: string;
    primitives?: { attributes?: Record<string, number> }[];
  }[];
  skins?: { joints: number[] }[];
  animations?: { name: string; samplers: { input: number }[] }[];
  accessors: { max: number[] }[];
  images?: { mimeType?: string }[];
  extensionsUsed?: string[];
}

const CLIPS = [
  "car_roof_gesture",
  "clash_block",
  "clash_knockout",
  "idle_hero",
  "jump",
  "punch_combo",
  "run_chase",
  "slide",
  "stumble",
  "taunt_toss",
];
// Last frames at 30 fps, in CLIPS order, from the original shipped assets.
const END_FRAMES = [39, 23, 33, 60, 29, 31, 24, 29, 23, 27];
const MAX_BYTES = 430 * 1024;

function readGlb(file: string): { bytes: number; json: GltfJson } {
  const buf = readFileSync(resolve(__dirname, "../public/models", file));
  expect(buf.toString("ascii", 0, 4)).toBe("glTF");
  const jsonLength = buf.readUInt32LE(12);
  expect(buf.toString("ascii", 16, 20)).toBe("JSON");
  const json = JSON.parse(
    buf.subarray(20, 20 + jsonLength).toString("utf8"),
  ) as GltfJson;
  return { bytes: buf.length, json };
}

describe.each([
  ["inbaraj.glb", "Inbaraj"],
  ["maya.glb", "Maya"],
  ["easwaran.glb", "Easwaran"],
])("character model %s", (file, name) => {
  const { bytes, json } = readGlb(file);

  it("ships compressed and within the size budget", () => {
    expect(bytes).toBeLessThanOrEqual(MAX_BYTES);
    expect(json.extensionsUsed).toContain("KHR_draco_mesh_compression");
    expect(json.images?.length).toBeGreaterThan(0);
    expect(json.images?.every((i) => i.mimeType === "image/webp")).toBe(true);
  });

  it("keeps the shared 36-joint rig and every gameplay clip", () => {
    expect(json.skins?.[0]?.joints.length).toBe(36);
    const clips = [...(json.animations ?? [])].sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    expect(clips.map((a) => a.name)).toEqual(CLIPS);
    clips.forEach(({ samplers }, i) => {
      const times = samplers.map(({ input }) => json.accessors[input].max[0]);
      expect(Math.max(...times)).toBeCloseTo(END_FRAMES[i] / 30, 5);
    });
  });

  it("is named for its own character and includes smoothed outline normals", () => {
    const names = json.nodes.map((n) => n.name);
    expect(names).toContain(`${name}_Mesh`);
    expect(names).toContain(`${name}_Rig`);
    expect(
      json.meshes?.[0]?.primitives?.[0]?.attributes?.COLOR_0,
    ).toBeDefined();
  });
});
