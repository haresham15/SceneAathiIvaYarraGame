"""Build the three game character GLBs from the shared Inbaraj rig.

Usage (headless):
  blender -b assets/models/inbaraj_animated.blend --python tools/blender/build_characters.py -- \
      --character maya --out build/models/maya.glb [--preview-dir <dir>]

Every character keeps the source armature, bone names, weights and the six
gameplay clips, so the runtime (src/components/InbarajModel3D.tsx) drives all
three identically. Per character this script:
  1. reshapes the body (limb girth, torso width, shoulder span, hair volume),
  2. adds character geometry (Maya's ponytail),
  3. recolours the shared 1024px atlas region by region while keeping the
     source texture's shading (luminance), using palettes taken from the actor
     reference photos in assets/concepts/actors/,
  4. exports a GLB with all clips. Compression happens afterwards with
     gltf-transform (see tools/blender/README.md).
"""

import argparse
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

# ---------------------------------------------------------------- arguments
argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--character", required=True, choices=["inbaraj", "maya", "easwaran"])
ap.add_argument("--out", required=True)
ap.add_argument("--preview-dir", default=None)
args = ap.parse_args(argv)
CHAR = args.character
NAME = CHAR.capitalize()

RIG = bpy.data.objects["GAME_RIG_Inbaraj"]
MESH = bpy.data.objects["Inbaraj_Low"]
BASE_IMG = bpy.data.images["T_Inbaraj_BaseColor"]
SIZE = BASE_IMG.size[0]

# Head landmarks in rest pose (metres). Character faces -Y.
HEAD_CENTER = Vector((0.0, 0.0, 1.56))


def hex_rgb(h):
    h = h.lstrip("#")
    return np.array([int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4)])


def srgb_to_linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


# ------------------------------------------------------------- palettes
# Ramps run dark -> light. Values are sRGB hex estimated from the reference
# photos (see plan: character sheets).
PALETTES = {
    "inbaraj": {
        "skin": ["#5A3422", "#8A5638", "#A0684A", "#C48A66"],
    },
    "maya": {
        "skin": ["#7A4A34", "#A86F52", "#C58C68", "#DDAA88"],
        "hair": ["#120B08", "#1E130E", "#2B1A14", "#47302A"],
        "tee": ["#5E0C12", "#9A1620", "#C81E28", "#E8434A"],
        "pants": ["#0A0A0D", "#141418", "#1F1F25", "#34343D"],
        "stripe": ["#B8B8C0", "#E2E2E8", "#F4F4F8", "#FFFFFF"],
        "shoe": ["#8E8E98", "#C9C9D1", "#E6E6EC", "#FAFAFC"],
        "sole": ["#4A4A52", "#5E5E68", "#70707A", "#80808A"],
        "lips": ["#7E3A36", "#9E4B45", "#B65A52", "#C8705F"],
        "bracelet": ["#6E0A10", "#A8141C", "#D02A30", "#F05058"],
    },
    "easwaran": {
        "skin": ["#4E2E1E", "#6E4430", "#8A5A3C", "#A87452"],
        "hair": ["#0B0806", "#140E0A", "#1C1410", "#30241C"],
        "check_red": ["#6E1016", "#951820", "#B3212B", "#CF3A40"],
        "check_dark": ["#3A0A0E", "#5A1015", "#721820", "#8A2228"],
        "check_black": ["#0C0C0E", "#16161A", "#1F1F24", "#2C2C33"],
        "tee": ["#0C0C0E", "#141417", "#1C1C20", "#2A2A30"],
        "jeans": ["#16243A", "#223852", "#2E4A6B", "#4A6A90"],
        "shoe": ["#141418", "#1E1E23", "#2C2C33", "#40404A"],
        "sole": ["#9A9AA2", "#C0C0C8", "#D8D8DE", "#ECECF0"],
        "strap": ["#1E140E", "#2C1F16", "#3B2A20", "#4E3A2C"],
        "silver": ["#6C7078", "#9AA0A8", "#C8CCD2", "#EEF0F4"],
    },
}
PAL = {k: np.array([hex_rgb(c) for c in v]) for k, v in PALETTES[CHAR].items()}


# ------------------------------------------------- vertex groups → regions
vg_names = {g.index: g.name for g in MESH.vertex_groups}
REGION_OF_GROUP = {}
for idx, name in vg_names.items():
    if name in ("spine.005", "spine.006"):
        REGION_OF_GROUP[idx] = "head"
    elif name == "spine.004":
        REGION_OF_GROUP[idx] = "neck"
    elif name.startswith(("spine", "breast", "shoulder")):
        REGION_OF_GROUP[idx] = "torso"
    elif name.startswith(("upper_arm", "forearm")):
        REGION_OF_GROUP[idx] = "arm"
    elif name.startswith("hand"):
        REGION_OF_GROUP[idx] = "hand"
    elif name.startswith("pelvis"):
        REGION_OF_GROUP[idx] = "hip"
    elif name.startswith("thigh"):
        REGION_OF_GROUP[idx] = "thigh"
    elif name.startswith("shin"):
        REGION_OF_GROUP[idx] = "shin"
    elif name.startswith(("foot", "toe")):
        REGION_OF_GROUP[idx] = "foot"
REGIONS = ["none", "head", "neck", "torso", "arm", "hand", "hip", "thigh", "shin", "foot"]
REGION_ID = {r: i for i, r in enumerate(REGIONS)}

me = MESH.data
nv = len(me.vertices)
v_co = np.array([v.co[:] for v in me.vertices])
v_no = np.array([v.normal[:] for v in me.vertices])
v_region = np.zeros(nv, dtype=np.int32)
v_group = np.full(nv, -1, dtype=np.int32)
for v in me.vertices:
    best, bw = -1, 0.0
    for g in v.groups:
        if g.weight > bw:
            best, bw = g.group, g.weight
    v_group[v.index] = best
    v_region[v.index] = REGION_ID[REGION_OF_GROUP.get(best, "none")]

# ------------------------------------------------------ base texture arrays
base = np.array(BASE_IMG.pixels[:], dtype=np.float32).reshape(SIZE, SIZE, 4)[:, :, :3]


def sample_base(uv):
    x = min(SIZE - 1, max(0, int(uv[0] * SIZE)))
    y = min(SIZE - 1, max(0, int(uv[1] * SIZE)))
    return base[y, x]


def rgb_to_hsv(rgb):
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx = np.max(rgb, axis=-1)
    mn = np.min(rgb, axis=-1)
    d = mx - mn
    h = np.zeros_like(mx)
    m = d > 1e-6
    rm = m & (mx == r)
    gm = m & (mx == g) & ~rm
    bm = m & ~rm & ~gm
    h[rm] = ((g[rm] - b[rm]) / d[rm]) % 6
    h[gm] = (b[gm] - r[gm]) / d[gm] + 2
    h[bm] = (r[bm] - g[bm]) / d[bm] + 4
    h = h * 60.0
    s = np.where(mx > 1e-6, d / np.maximum(mx, 1e-6), 0)
    return h, s, mx


# ------------------------------------------- rasterise texel → 3D lookup
me.calc_loop_triangles()
uv_layer = me.uv_layers.active.data
tex_pos = np.zeros((SIZE, SIZE, 3), dtype=np.float32)
tex_nrm = np.zeros((SIZE, SIZE, 3), dtype=np.float32)
tex_reg = np.zeros((SIZE, SIZE), dtype=np.int32)
tex_grp = np.full((SIZE, SIZE), -1, dtype=np.int32)
covered = np.zeros((SIZE, SIZE), dtype=bool)

for tri in me.loop_triangles:
    uvs = np.array([uv_layer[l].uv[:] for l in tri.loops]) * SIZE - 0.5
    vids = list(tri.vertices)
    x0, y0 = np.floor(uvs.min(axis=0)).astype(int)
    x1, y1 = np.ceil(uvs.max(axis=0)).astype(int)
    x0, y0 = max(x0, 0), max(y0, 0)
    x1, y1 = min(x1, SIZE - 1), min(y1, SIZE - 1)
    if x1 < x0 or y1 < y0:
        continue
    xs, ys = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
    (ax, ay), (bx, by), (cx, cy) = uvs
    den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(den) < 1e-12:
        continue
    w0 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / den
    w1 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / den
    w2 = 1 - w0 - w1
    inside = (w0 >= -0.02) & (w1 >= -0.02) & (w2 >= -0.02)
    if not inside.any():
        continue
    W = np.stack([w0[inside], w1[inside], w2[inside]], axis=-1)
    yy, xx = ys[inside], xs[inside]
    tex_pos[yy, xx] = W @ v_co[vids]
    tex_nrm[yy, xx] = W @ v_no[vids]
    dom = np.argmax(W, axis=-1)
    tex_reg[yy, xx] = v_region[np.array(vids)[dom]]
    tex_grp[yy, xx] = v_group[np.array(vids)[dom]]
    covered[yy, xx] = True

nl = np.linalg.norm(tex_nrm, axis=-1, keepdims=True)
tex_nrm = tex_nrm / np.maximum(nl, 1e-6)
P = tex_pos
N = tex_nrm
X, Y, Z = P[..., 0], P[..., 1], P[..., 2]
R = tex_reg


def in_groups(*prefixes):
    ids = [i for i, n in vg_names.items() if n.startswith(prefixes)]
    return np.isin(tex_grp, ids)


def reg(*names):
    return np.isin(R, [REGION_ID[n] for n in names])


# ------------------------------------------------------- base classification
H, S, V = rgb_to_hsv(base)
lum = base @ np.array([0.2126, 0.7152, 0.0722])
dark = V < 0.2
blue = (H > 185) & (H < 255) & (S > 0.2) & (V > 0.12)
khaki = (H > 25) & (H < 60) & (S > 0.15) & (S < 0.62) & (V > 0.3)
skinlike = (H < 40) & (S > 0.25) & (V > 0.28) & ~blue

head_r = reg("head", "neck")
front = N[..., 1] < -0.35
# Face landmarks (rest pose, measured from a front projection of the head
# texels; the face plane sits at y~-0.2): hairline z~1.62, brows ~1.545,
# eyes ~1.525, nose 1.47-1.51, mustache ~1.45, mouth ~1.425, chin ~1.38.
hairish = ((S < 0.28) & (V < 0.5)) | (V < 0.2)
eye_zone = head_r & front & (Z > 1.505) & (Z < 1.565) & (np.abs(X) < 0.1)
lower_face = head_r & (Z < 1.505) & (Y < 0.0)
hair_mask = (
    head_r
    & covered
    & ~eye_zone
    & ~lower_face
    & (hairish | (Z > 1.62) | ((N[..., 1] > 0.25) & (Z > 1.45)))
)
beard_mask = lower_face & hairish & covered
tee_mask = blue & reg("torso", "arm", "neck", "hip")
shorts_mask = (khaki | (dark & ~blue)) & reg("hip", "thigh") & ~skinlike
# Eyes and brows keep their source pixels; only skin inside the eye zone is recoloured.
skin_mask = (
    covered
    & ~hair_mask
    & ~beard_mask
    & ~tee_mask
    & ~shorts_mask
    & ~reg("foot")
    & ~(eye_zone & ~skinlike)
)
foot_mask = reg("foot")
# Smooth shading term from the normal, for areas whose source detail we drop.
facing = np.clip(-N[..., 1] * 0.5 + 0.5, 0, 1)

print(
    "[build] coverage %.1f%% hair %d tee %d shorts %d skin %d beard %d"
    % (
        100 * covered.mean(),
        hair_mask.sum(),
        tee_mask.sum(),
        shorts_mask.sum(),
        skin_mask.sum(),
        beard_mask.sum(),
    )
)


def ramp(name, mask, lo=None, hi=None, levels=6, mix=1.0, t_override=None):
    """Paint `mask` with palette ramp `name`, keeping the source shading."""
    if not mask.any():
        return
    if t_override is not None:
        t = t_override[mask]
    else:
        L = lum[mask]
        a = np.percentile(L, 4) if lo is None else lo
        b = np.percentile(L, 96) if hi is None else hi
        t = np.clip((L - a) / max(b - a, 1e-4), 0, 1)
    if levels:
        t = np.round(t * (levels - 1)) / (levels - 1)
    stops = PAL[name]
    k = len(stops) - 1
    f = t * k
    i = np.clip(np.floor(f).astype(int), 0, k - 1)
    fr = (f - i)[:, None]
    col = stops[i] * (1 - fr) + stops[i + 1] * fr
    out[mask] = out[mask] * (1 - mix) + col * mix


def norm_lum(*masks):
    """Source luminance normalised separately inside each mask, so areas that
    were different materials (e.g. shorts cloth vs bare skin) shade evenly."""
    t = np.zeros(lum.shape, dtype=np.float32)
    for m in masks:
        if m.any():
            a, b = np.percentile(lum[m], 4), np.percentile(lum[m], 96)
            t[m] = np.clip((lum[m] - a) / max(b - a, 1e-4), 0, 1)
    return t


def flat(name, mask, step=2):
    if mask.any():
        out[mask] = PAL[name][step]


out = base.copy()

# ------------------------------------------------------- per character paint
if CHAR == "inbaraj":
    # Photo-matched skin; everything else is already on-model.
    ramp("skin", skin_mask, mix=0.55)

elif CHAR == "maya":
    ramp("skin", skin_mask)
    # Clean lower face and neck: no beard, soft shading from the normal.
    clean = (lower_face | (reg("neck") & ~tee_mask)) & covered
    ramp("skin", clean, t_override=0.45 + 0.4 * facing, levels=5)
    lips = head_r & front & (np.abs(X) < 0.026) & (Z > 1.418) & (Z < 1.434) & (N[..., 1] < -0.6)
    flat("lips", lips, 2)
    # Combed-back hair: smooth top light plus fine strands, not curls.
    strands = 0.08 * np.sin(np.arctan2(X, Y + 0.05) * 38.0)
    hair_t = np.clip(0.28 + 0.4 * np.clip(N[..., 2], 0, 1) + strands, 0, 1)
    ramp("hair", hair_mask, t_override=hair_t, levels=5)
    brows = eye_zone & hairish & (Z > 1.538)
    ramp("hair", brows, mix=0.6)
    # Thinner, arched brows: clear the heavy upper edge.
    thin = brows & ((Z > 1.553) | ((Z > 1.548) & (np.abs(X) < 0.035)))
    ramp("skin", thin, t_override=0.45 + 0.4 * facing, levels=5)
    ramp("tee", tee_mask)
    legs = (reg("hip", "thigh", "shin") | (reg("torso") & (Z < 0.8))) & ~tee_mask & covered
    ramp("pants", legs, t_override=0.2 + 0.55 * norm_lum(legs & shorts_mask, legs & ~shorts_mask))
    side = np.sign(X)
    stripe = reg("thigh", "shin") & (N[..., 0] * side > 0.8) & (np.abs(Y - 0.004) < 0.013)
    flat("stripe", stripe & covered, 2)
    ramp("shoe", foot_mask & (Z > 0.022))
    flat("sole", foot_mask & (Z <= 0.022), 2)
    wrist_r = in_groups("forearm.R.001") & (Z < 0.905) & (Z > 0.885)
    flat("bracelet", wrist_r & covered, 2)
    beads = wrist_r & covered & ((np.floor((X + Y) * 400) % 2) == 0)
    flat("bracelet", beads, 3)

elif CHAR == "easwaran":
    ramp("skin", skin_mask & ~reg("arm") | (skin_mask & reg("hand")))
    ramp("hair", hair_mask | beard_mask)
    # --- flannel: torso + full sleeves, open over a black tee
    shirt = (tee_mask | (reg("arm") & covered)) & ~reg("hand")
    cell = 0.042
    a = np.floor((X + Y * 0.6 + 1.0) / cell).astype(int) % 2
    b = np.floor((Z + 1.0) / cell).astype(int) % 2
    sh_lum = lum.copy()
    L = sh_lum[shirt]
    lo, hi = (np.percentile(L, 4), np.percentile(L, 96)) if shirt.any() else (0, 1)
    tval = np.clip((sh_lum - lo) / max(hi - lo, 1e-4), 0, 1) * 0.7 + 0.3
    red = shirt & (a == 0) & (b == 0)
    blk = shirt & (a == 1) & (b == 1)
    mid = shirt & ~red & ~blk
    ramp("check_red", red, t_override=tval)
    ramp("check_dark", mid, t_override=tval)
    ramp("check_black", blk, t_override=tval)
    open_front = reg("torso", "neck", "hip") & (N[..., 1] < -0.45) & (np.abs(X) < 0.06) & (Z > 0.74)
    ramp("tee", (tee_mask | open_front) & open_front)
    placket = reg("torso", "hip") & (N[..., 1] < -0.45) & (np.abs(np.abs(X) - 0.066) < 0.007) & (Z > 0.74)
    flat("check_dark", placket & covered, 1)
    cuff = in_groups("forearm.L.001", "forearm.R.001") & (Z < 0.93)
    ramp("check_red", cuff & covered, t_override=np.full(cuff.shape, 0.85))
    # --- sling strap: character right shoulder to left hip, front and back
    p0 = np.array([-0.15, 1.25])
    p1 = np.array([0.17, 0.80])
    d = p1 - p0
    d = d / np.linalg.norm(d)
    rel_x, rel_z = X - p0[0], Z - p0[1]
    dist = np.abs(rel_x * d[1] - rel_z * d[0])
    strap = reg("torso", "hip") & (dist < 0.017) & (Z > 0.78) & (Z < 1.27)
    ramp("strap", strap & covered)
    # --- dog tag on a thin chain
    chain = reg("torso", "neck") & (N[..., 1] < -0.5) & (np.abs(Z - (1.30 - 1.5 * np.abs(X))) < 0.004) & (np.abs(X) < 0.06)
    flat("silver", chain & covered, 1)
    tag = reg("torso") & (N[..., 1] < -0.5) & (np.abs(X) < 0.011) & (Z > 1.175) & (Z < 1.205)
    ramp("silver", tag & covered)
    # --- jeans and dark sneakers
    legs = reg("hip", "thigh", "shin") & ~shirt & ~strap & ~open_front & covered
    ramp("jeans", legs, t_override=0.2 + 0.6 * norm_lum(legs & shorts_mask, legs & ~shorts_mask))
    ramp("shoe", foot_mask & (Z > 0.022))
    flat("sole", foot_mask & (Z <= 0.022), 2)

# Gutters keep a dilated copy of their neighbours so mips never bleed black.
filled = covered.copy()
for _ in range(6):
    if filled.all():
        break
    grow = np.zeros_like(filled)
    acc = np.zeros_like(out)
    cnt = np.zeros(filled.shape, dtype=np.float32)
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        sf = np.roll(filled, (dy, dx), axis=(0, 1))
        so = np.roll(out, (dy, dx), axis=(0, 1))
        m = sf & ~filled
        acc[m] += so[m]
        cnt[m] += 1
        grow |= m
    out[grow] = acc[grow] / cnt[grow][:, None]
    filled |= grow

# ------------------------------------------------------------- geometry
def set_mode(obj, mode):
    bpy.context.view_layer.objects.active = obj
    for o in bpy.context.selected_objects:
        o.select_set(False)
    obj.select_set(True)
    bpy.ops.object.mode_set(mode=mode)


def bone_segment(name):
    b = RIG.data.bones[name]
    return Vector(b.head_local), Vector(b.tail_local)


def closest_on_segment(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-9)))
    return a + ab * t


GIRTH = {"inbaraj": {}, "maya": {}, "easwaran": {}}
GIRTH["maya"] = {"arm": 0.84, "hand": 0.9, "thigh": 0.9, "shin": 0.88, "torso_x": 0.87, "neck": 0.88}
GIRTH["easwaran"] = {"arm": 0.9, "hand": 0.96, "thigh": 0.92, "shin": 0.92, "torso_x": 0.93, "neck": 0.95}
SHOULDER_SHIFT = {"inbaraj": 0.0, "maya": 0.032, "easwaran": 0.012}
HAIR_SCALE = {"inbaraj": 1.0, "maya": 0.12, "easwaran": 1.45}
SHORTS_TO_PANTS = {"maya": 0.12, "easwaran": 0.3}
SKULL_R = 0.17

g = GIRTH[CHAR]
coords = [v.co.copy() for v in me.vertices]
uv_of_vert = {}
for poly in me.polygons:
    for li in poly.loop_indices:
        uv_of_vert.setdefault(me.loops[li].vertex_index, uv_layer[li].uv[:])

arm_groups = {i for i, n in vg_names.items() if n.startswith(("upper_arm", "forearm", "hand"))}
shoulder_groups = {i for i, n in vg_names.items() if n.startswith("shoulder")}

for v in me.vertices:
    co = coords[v.index]
    region = REGIONS[v_region[v.index]]
    gname = vg_names.get(v_group[v.index], "")
    # Limb girth: pull toward the dominant bone's axis.
    key = {"arm": "arm", "hand": "hand", "thigh": "thigh", "shin": "shin", "neck": "neck"}.get(region)
    if key and key in g and gname in RIG.data.bones:
        a, b = bone_segment(gname)
        c = closest_on_segment(co, a, b)
        co = c + (co - c) * g[key]
    if region in ("torso", "hip") and "torso_x" in g and co.z > 0.78:
        f = g["torso_x"] if region == "torso" else (1 + g["torso_x"]) / 2
        co.x *= f
    # Shoulder span: slide the arm chain inward.
    shift = SHOULDER_SHIFT[CHAR]
    if shift and co.z > 0.7:
        w_arm = sum(gr.weight for gr in v.groups if gr.group in arm_groups)
        w_sh = sum(gr.weight for gr in v.groups if gr.group in shoulder_groups)
        dx = shift * min(1.0, w_arm + 0.5 * w_sh)
        co.x -= math.copysign(dx, co.x)
    # Hair volume: compress (Maya) or expand (Easwaran) the curls relative
    # to the skull, so the hairline itself does not move.
    if region == "head" and HAIR_SCALE[CHAR] != 1.0 and v.index in uv_of_vert:
        h, sat, val = rgb_to_hsv(np.array(sample_base(uv_of_vert[v.index])))
        is_front_face = v_no[v.index][1] < -0.35 and co.z < 1.62 and abs(co.x) < 0.12
        if not is_front_face and ((sat < 0.28 and val < 0.5) or val < 0.2 or co.z > 1.62):
            off = co - HEAD_CENTER
            r = off.length
            if r > SKULL_R:
                k = HAIR_SCALE[CHAR]
                if CHAR == "maya":
                    # Pulled back: flatten top/back most, keep temples and fringe.
                    if co.y < -0.1 or (abs(co.x) > 0.14 and co.z < 1.62):
                        k = 0.55
                    elif co.z < 1.66 and co.y < 0.0:
                        k = 0.3
                co = HEAD_CENTER + off.normalized() * (SKULL_R + (r - SKULL_R) * k)
    # Long trousers: pull the cargo-shorts flare (r~0.115 at the hem) in
    # toward the thigh axis; knee skin sits at r~0.06. Fades out at the hip.
    if CHAR in SHORTS_TO_PANTS and region == "thigh" and 0.36 < co.z < 0.68:
        a, b = bone_segment(gname)
        c = closest_on_segment(co, a, b)
        off = co - c
        r_leg = 0.072
        fade = min(1.0, max(0.0, (0.68 - co.z) / 0.08))
        if off.length > r_leg:
            k = 1.0 - (1.0 - SHORTS_TO_PANTS[CHAR]) * fade
            co = c + off.normalized() * (r_leg + (off.length - r_leg) * k)
    # Maya: softer, narrower jaw.
    if CHAR == "maya" and region == "head" and co.z < 1.5 and co.y < 0.05:
        co.x *= 0.92 - 0.08 * min(1.0, (1.5 - co.z) / 0.12)
    coords[v.index] = co

disp = np.array([(coords[v.index] - v.co).length for v in me.vertices])
by_region = {r: float(disp[v_region == REGION_ID[r]].max(initial=0)) for r in REGIONS}
print("[build] moved %d verts, max %.3f m, by region %s" % ((disp > 1e-4).sum(), disp.max(), {k: round(v, 3) for k, v in by_region.items() if v}))
for v in me.vertices:
    v.co = coords[v.index]

# Bones follow the shoulder shift so joints stay inside the mesh.
shift = SHOULDER_SHIFT[CHAR]
if shift:
    set_mode(RIG, "EDIT")
    for eb in RIG.data.edit_bones:
        if eb.name.startswith(("upper_arm", "forearm", "hand")):
            s = math.copysign(shift, eb.head.x)
            eb.head.x -= s
            eb.tail.x -= s
        elif eb.name.startswith("shoulder"):
            eb.tail.x -= math.copysign(shift, eb.tail.x)
    bpy.ops.object.mode_set(mode="OBJECT")


def add_ponytail():
    """Tapered ponytail tube, rigid to the head bone, UV'd into hair texels."""
    import bmesh

    bm = bmesh.new()
    path = [
        Vector((0.0, 0.1, 1.7)),
        Vector((0.0, 0.165, 1.665)),
        Vector((0.0, 0.205, 1.595)),
        Vector((0.0, 0.215, 1.505)),
        Vector((0.0, 0.2, 1.415)),
        Vector((0.0, 0.175, 1.335)),
    ]
    radii = [0.035, 0.05, 0.048, 0.04, 0.03, 0.014]
    sides = 8
    rings = []
    for i, (p, r) in enumerate(zip(path, radii)):
        nxt = path[min(i + 1, len(path) - 1)]
        prv = path[max(i - 1, 0)]
        t = (nxt - prv).normalized()
        u = t.cross(Vector((1, 0, 0))).normalized()
        w = t.cross(u).normalized()
        ring = [bm.verts.new(p + (u * math.cos(2 * math.pi * k / sides) + w * math.sin(2 * math.pi * k / sides)) * r) for k in range(sides)]
        rings.append(ring)
    for i in range(len(rings) - 1):
        for k in range(sides):
            bm.faces.new((rings[i][k], rings[i][(k + 1) % sides], rings[i + 1][(k + 1) % sides], rings[i + 1][k]))
    tip = bm.verts.new(path[-1] + (path[-1] - path[-2]).normalized() * 0.03)
    for k in range(sides):
        bm.faces.new((rings[-1][k], rings[-1][(k + 1) % sides], tip))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    pm = bpy.data.meshes.new("Ponytail")
    bm.to_mesh(pm)
    bm.free()
    obj = bpy.data.objects.new("Ponytail", pm)
    bpy.context.scene.collection.objects.link(obj)
    # UVs: sample a solid hair patch of the new atlas; first ring -> red tie.
    hair_idx = np.argwhere(hair_mask & covered & reg("head") & (N[..., 1] > 0.3) & (Z > 1.62))
    tee_idx = np.argwhere(tee_mask & covered)
    pm.uv_layers.new(name="UVMap")
    uvd = pm.uv_layers[0].data
    rng = np.random.default_rng(7)
    for poly in pm.polygons:
        tie = all(pm.vertices[pm.loops[li].vertex_index].co.z > 1.67 for li in poly.loop_indices)
        src = tee_idx if tie and len(tee_idx) else hair_idx
        yx = src[rng.integers(len(src))]
        for li in poly.loop_indices:
            uvd[li].uv = ((yx[1] + 0.5) / SIZE, (yx[0] + 0.5) / SIZE)
    vg = obj.vertex_groups.new(name="spine.006")
    vg.add([v.index for v in pm.vertices], 1.0, "REPLACE")
    obj.parent = MESH.parent
    obj.data.materials.append(MESH.data.materials[0])
    for o in bpy.context.selected_objects:
        o.select_set(False)
    obj.select_set(True)
    MESH.select_set(True)
    bpy.context.view_layer.objects.active = MESH
    bpy.ops.object.join()


# ------------------------------------------------------------ write texture
img = bpy.data.images.new(f"T_{NAME}_BaseColor", SIZE, SIZE, alpha=True)
rgba = np.concatenate([np.clip(out, 0, 1), np.ones((SIZE, SIZE, 1), dtype=np.float32)], axis=-1)
img.pixels.foreach_set(rgba.ravel())
img.pack()
mat = MESH.data.materials[0]
mat.name = f"M_{NAME}"
for n in mat.node_tree.nodes:
    if n.type == "TEX_IMAGE" and n.image == BASE_IMG:
        n.image = img

if CHAR == "maya":
    add_ponytail()

MESH.name = f"{NAME}_Mesh"
MESH.data.name = f"{NAME}_Mesh"
RIG.name = f"{NAME}_Rig"
RIG.data.name = f"{NAME}_Armature"

if args.preview_dir:
    os.makedirs(args.preview_dir, exist_ok=True)
    preview = img.copy()
    preview.filepath_raw = os.path.join(args.preview_dir, f"{CHAR}_atlas.png")
    preview.file_format = "PNG"
    preview.save()
    bpy.data.images.remove(preview)

# ----------------------------------------------------------------- export
os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
for o in bpy.context.scene.objects:
    o.select_set(o in (RIG, MESH))
bpy.ops.export_scene.gltf(
    filepath=os.path.abspath(args.out),
    export_format="GLB",
    use_selection=True,
    export_animation_mode="ACTIONS",
    export_skins=True,
    export_yup=True,
    export_apply=False,
    export_image_format="AUTO",
)
print("[build] wrote", args.out)
