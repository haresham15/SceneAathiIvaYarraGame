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
        "lash": ["#0C0706", "#160D0A", "#21140F", "#2E1D16"],
        "brow": ["#1A100C", "#26180F", "#352218", "#4A3226"],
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


# Sleek-hair cap (Maya): rounded chibi-proportioned skull ellipsoid so curls
# pull in cleanly without making the head look narrow/elongated.
CAP_C = np.array([0.0, -0.005, 1.545])
CAP_R = np.array([0.138, 0.155, 0.165])
uv_layer = me.uv_layers.active.data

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
GIRTH["maya"] = {"arm": 0.84, "hand": 0.82, "thigh": 0.9, "shin": 0.88, "torso_x": 0.87, "neck": 0.88}
GIRTH["easwaran"] = {"arm": 0.9, "hand": 0.96, "thigh": 0.92, "shin": 0.92, "torso_x": 0.93, "neck": 0.95}
SHOULDER_SHIFT = {"inbaraj": 0.0, "maya": 0.032, "easwaran": 0.012}
HAIR_SCALE = {"inbaraj": 1.0, "maya": 1.0, "easwaran": 1.2}
# Long trousers: leg radius profile (z, r) the cargo-shorts flare, pockets
# and calves are pulled in to (never pushed out), hip -> knee -> ankle.
LEG_PROFILE = {
    "maya": [(0.1, 0.052), (0.3, 0.058), (0.42, 0.060), (0.55, 0.064), (0.74, 0.070)],
    "easwaran": [(0.1, 0.042), (0.3, 0.056), (0.42, 0.054), (0.55, 0.065), (0.74, 0.072)],
}
SKULL_R = 0.17

g = GIRTH[CHAR]
coords = [v.co.copy() for v in me.vertices]
uv_of_vert = {}
for poly in me.polygons:
    for li in poly.loop_indices:
        uv_of_vert.setdefault(me.loops[li].vertex_index, uv_layer[li].uv[:])

CAP_CV = Vector(CAP_C.tolist())


def cap_scale(p):
    d = p - CAP_CV
    return 1.0 / math.sqrt((d.x / CAP_R[0]) ** 2 + (d.y / CAP_R[1]) ** 2 + (d.z / CAP_R[2]) ** 2)


def is_hair_vertex(i):
    if i not in uv_of_vert:
        return False
    _, sat, val = rgb_to_hsv(np.array(sample_base(uv_of_vert[i])))
    return (sat < 0.28 and val < 0.5) or val < 0.2


sleek = set()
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
    # Maya: curls pressed tightly onto a sleek skull cap, including back/side hair
    # behind ears, keeping only the front face oval out of it.
    if CHAR == "maya" and region == "head" and co.z > 1.40:
        front_face = v_no[v.index][1] < -0.30 and co.z < 1.585 and abs(co.x) < 0.105 and co.y < -0.05
        if not front_face and (co.z > 1.585 or co.y > -0.02 or is_hair_vertex(v.index)):
            s_ = cap_scale(co)
            if s_ < 1.0 or co.y > 0.02 or is_hair_vertex(v.index):
                co = CAP_CV + (co - CAP_CV) * s_
                sleek.add(v.index)
    # Maya: flatten Inbaraj's left-wrist watch bulge into a smooth forearm.
    if CHAR == "maya" and gname in ("forearm.L.001", "hand.L") and 0.83 < co.z < 0.95:
        a, b = bone_segment(gname)
        c = closest_on_segment(co, a, b)
        off = co - c
        if off.length > 0.034:
            co = c + off.normalized() * 0.034
    # Easwaran: a slightly bigger mop than Inbaraj, relative to the skull.
    if CHAR == "easwaran" and region == "head" and is_hair_vertex(v.index):
        is_front_face = v_no[v.index][1] < -0.35 and co.z < 1.62 and abs(co.x) < 0.12
        jaw = co.z < 1.505 and co.y < 0.0
        off = co - HEAD_CENTER
        if not is_front_face and not jaw and off.length > SKULL_R:
            co = HEAD_CENTER + off.normalized() * (SKULL_R + (off.length - SKULL_R) * HAIR_SCALE[CHAR])
    # Long trousers: follow the leg profile about the dominant leg bone.
    if CHAR in LEG_PROFILE and region in ("thigh", "shin") and 0.1 < co.z < 0.8 and gname in RIG.data.bones:
        prof = LEG_PROFILE[CHAR]
        r_leg = float(np.interp(co.z, [z for z, _ in prof], [r for _, r in prof]))
        a, b = bone_segment(gname)
        c = closest_on_segment(co, a, b)
        c.z = co.z  # radial in the horizontal plane
        off = co - c
        fade = min(1.0, max(0.0, (0.8 - co.z) / 0.08))
        if off.length > r_leg:
            co = c + off.normalized() * (r_leg + (off.length - r_leg) * (1.0 - fade))
        elif CHAR == "maya" and region == "shin" and off.length > 1e-4:
            # Widen bare calves slightly into relaxed athletic track pants
            target_r = r_leg * 0.92
            if off.length < target_r:
                co = c + off.normalized() * (off.length + (target_r - off.length) * fade)
    # Softer, narrower jaw (Maya), leaner face (Easwaran).
    if CHAR in ("maya", "easwaran") and region == "head" and co.z < 1.5 and co.y < 0.05:
        if CHAR == "maya":
            # Lift the mouth corners out of the source frown & pull Inbaraj's protruding beard-chin up/in.
            if co.y < -0.12:
                co.z += 0.006 * math.exp(-(((abs(co.x) - 0.027) / 0.011) ** 2) - (((co.z - 1.425) / 0.009) ** 2))
            if co.z < 1.435 and co.y < -0.01:
                co.z = 1.435 - (1.435 - co.z) * 0.35
                co.y *= 0.86
            co.x *= 1.04 - 0.14 * min(1.0, (1.5 - co.z) / 0.12)
            co.z = 1.5 - (1.5 - co.z) * 0.80
        else:
            co.x *= 0.96 - 0.03 * min(1.0, (1.5 - co.z) / 0.12)
    # Maya: slight bust, narrower waist.
    if CHAR == "maya" and region == "torso":
        if co.y < 0.0:
            bz = math.exp(-(((co.z - 1.19) / 0.055) ** 2))
            bx = math.exp(-(((abs(co.x) - 0.06) / 0.045) ** 2))
            co.y -= 0.016 * bz * bx * min(1.0, -co.y / 0.08)
        co.x *= 1.0 - 0.07 * math.exp(-(((co.z - 0.99) / 0.06) ** 2))
    coords[v.index] = co

# Smooth the pressed curls into one surface, keeping it on the cap.
if sleek:
    nbr = {i: [] for i in sleek}
    for e in me.edges:
        i, j = e.vertices
        if i in nbr:
            nbr[i].append(j)
        if j in nbr:
            nbr[j].append(i)
    for _ in range(12):
        moved = {}
        for i, ns in nbr.items():
            if ns:
                avg = sum((coords[j] for j in ns), Vector()) / len(ns)
                moved[i] = coords[i].lerp(avg, 0.6)
        for i, p in moved.items():
            coords[i] = CAP_CV + (p - CAP_CV) * cap_scale(p)
    print("[build] sleek hair verts", len(sleek))

if CHAR == "maya":
    # Smooth all head vertices gently together so brow-ridge/beard spikes vanish without seam pinching
    head_verts = {
        v.index for v in me.vertices
        if REGIONS[v_region[v.index]] == "head" and coords[v.index].z > 1.38
    }
    fnbr = {i: [] for i in head_verts}
    for e in me.edges:
        i, j = e.vertices
        if i in fnbr and j in fnbr:
            fnbr[i].append(j)
            fnbr[j].append(i)
    for _ in range(12):
        step = {}
        for i, ns in fnbr.items():
            if ns and i not in sleek:
                avg = sum((coords[j] for j in ns), Vector()) / len(ns)
                step[i] = coords[i].lerp(avg, 0.55)
        for i, p in step.items():
            coords[i] = p

    # Smooth the shorts-hem step at z~0.42 so track pants flow continuously from hip to ankle.
    pant_verts = {
        v.index for v in me.vertices
        if REGIONS[v_region[v.index]] in ("thigh", "shin") and 0.32 < coords[v.index].z < 0.52
    }
    pnbr = {i: [] for i in pant_verts}
    for e in me.edges:
        i, j = e.vertices
        if i in pnbr and j in pnbr:
            pnbr[i].append(j)
            pnbr[j].append(i)
    for _ in range(8):
        step = {}
        for i, ns in pnbr.items():
            if ns:
                avg = sum((coords[j] for j in ns), Vector()) / len(ns)
                step[i] = coords[i].lerp(avg, 0.5)
        for i, p in step.items():
            coords[i] = p

# Sneakers: Taubin-smooth the sandal toes into a rounded shoe without
# shrinking it; the flat sole stays put.
if CHAR != "inbaraj":
    foot = {v.index for v in me.vertices if REGIONS[v_region[v.index]] == "foot" and v.co.z > 0.012}
    fn = {i: [] for i in foot}
    for e in me.edges:
        i, j = e.vertices
        if i in fn:
            fn[i].append(j)
        if j in fn:
            fn[j].append(i)
    for it in range(30):
        lam = 0.5 if it % 2 == 0 else -0.53
        step = {}
        for i, ns in fn.items():
            if ns:
                avg = sum((coords[j] for j in ns), Vector()) / len(ns)
                step[i] = coords[i] + (avg - coords[i]) * lam
        for i, p in step.items():
            p.z = max(p.z, 0.012)
            coords[i] = p

disp = np.array([(coords[v.index] - v.co).length for v in me.vertices])
by_region = {r: float(disp[v_region == REGION_ID[r]].max(initial=0)) for r in REGIONS}
print("[build] moved %d verts, max %.3f m, by region %s" % ((disp > 1e-4).sum(), disp.max(), {k: round(v, 3) for k, v in by_region.items() if v}))
for v in me.vertices:
    v.co = coords[v.index]
me.update()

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


# ------------------------------------------- rasterise texel → 3D lookup
# Texels map to both the source and the reshaped surface: masks come from the
# source, while Maya's hairline is drawn on the final head.
me.calc_loop_triangles()
v_co_def = np.array([c[:] for c in coords])
v_no_def = np.array([v.normal[:] for v in me.vertices])
v_sleek = np.zeros(nv, dtype=bool)
v_sleek[list(sleek)] = True
tex_pos = np.zeros((SIZE, SIZE, 3), dtype=np.float32)
tex_posd = np.zeros((SIZE, SIZE, 3), dtype=np.float32)
tex_sleek = np.zeros((SIZE, SIZE), dtype=bool)
tex_nrmd = np.zeros((SIZE, SIZE, 3), dtype=np.float32)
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
    tex_posd[yy, xx] = W @ v_co_def[vids]
    tex_nrmd[yy, xx] = W @ v_no_def[vids]
    tex_sleek[yy, xx] = v_sleek[np.array(vids)[np.argmax(W, axis=-1)]]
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
# Painted shading follows the final (reshaped) surface.
ND = tex_nrmd / np.maximum(np.linalg.norm(tex_nrmd, axis=-1, keepdims=True), 1e-6)
facing = np.clip(-ND[..., 1] * 0.5 + 0.5, 0, 1)

# Eye whites give the eye centres, so painted features follow the real eyes.
whites = eye_zone & covered & (V > 0.5) & (S < 0.3)
EYES = []
for sgn in (-1.0, 1.0):
    m = whites & (np.sign(X) == sgn)
    if m.sum() > 5:
        EYES.append((float(X[m].mean()), float(Z[m].mean())))
FACE_CX = float(np.mean([e[0] for e in EYES])) if len(EYES) == 2 else 0.0
print("[build] eyes", [(round(x, 3), round(z, 3)) for x, z in EYES], "face cx %.3f" % FACE_CX)


def ellipse_d(cx, cz, ax, az):
    return ((X - cx) / ax) ** 2 + ((Z - cz) / az) ** 2


def enlarge_eyes(scale=1.2, ax=0.024, az=0.012):
    """Resample each eye's source pixels about its centre, so the eyes read
    larger without touching the geometry."""
    from mathutils.kdtree import KDTree

    src = eye_zone & covered
    idx = np.argwhere(src)
    tree = KDTree(len(idx))
    for n, (yy, xx) in enumerate(idx):
        tree.insert((X[yy, xx], Z[yy, xx], 0.0), n)
    tree.balance()
    keep = np.zeros_like(src)
    for cx, cz in EYES:
        tgt = np.argwhere(src & (ellipse_d(cx, cz, ax * scale, az * scale) <= 1.0))
        for yy, xx in tgt:
            px = cx + (X[yy, xx] - cx) / scale
            pz = cz + (Z[yy, xx] - cz) / scale
            _, n, _ = tree.find((px, pz, 0.0))
            sy, sx = idx[n]
            out[yy, xx] = base[sy, sx]
            keep[yy, xx] = True
    return keep


def clean_skin(mask, base_t=0.5, span=0.38):
    """Skin with smooth shading from the normal: drops the source's baked
    facial hair, wrinkles and muscle lines."""
    ramp("skin", mask, t_override=base_t + span * facing, levels=0)


# Sneakers cover the foot up to the ankle; everything above is trousers,
# including the khaki back pockets that read as skin by colour.
SHOE_TOP = 0.095
shoe_mask = (reg("foot") | reg("shin")) & covered & (Z < SHOE_TOP)
sole_mask = shoe_mask & (Z <= 0.022)
pants_mask = (
    (reg("hip", "thigh", "shin", "foot") | (reg("torso") & (Z < 0.8)) | (khaki & reg("torso", "hip") & (Z < 0.92)))
    & covered
    & ~tee_mask
    & ~shoe_mask
    & ~reg("arm", "hand")
)
# Smooth cloth light from the rest-pose normal (key light high and in front),
# so no source wrinkles, pockets or hems survive.
cloth_light = np.clip(ND @ np.array([0.25, -0.55, 0.8]), 0, 1)


def mix_color(mask, hexcol, amt):
    if mask.any():
        out[mask] = out[mask] * (1 - amt) + hex_rgb(hexcol) * amt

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
    # Face rebuilt from clean skin; only the eyes keep their source pixels.
    # Hair is the pressed-flat cap minus a face oval, both measured on the
    # final head: a rounded hairline peaking at z~1.63, temples clear.
    # Maya: project directly from the approved turnaround views (maya_mv_{front,side,back}.png)
    # for the head, torso, and legs so her face, hair, red tee, and striped track pants match 1:1.
    concepts_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "assets", "concepts")
    mv_front_img = bpy.data.images.load(os.path.join(concepts_dir, "maya_mv_front.png"), check_existing=True)
    mv_side_img = bpy.data.images.load(os.path.join(concepts_dir, "maya_mv_side.png"), check_existing=True)
    mv_back_img = bpy.data.images.load(os.path.join(concepts_dir, "maya_mv_back.png"), check_existing=True)

    def _to_arr(bimg):
        w_, h_ = bimg.size
        return np.array(bimg.pixels[:], dtype=np.float32).reshape(h_, w_, 4)

    arr_f = _to_arr(mv_front_img)
    arr_s = _to_arr(mv_side_img)
    arr_b = _to_arr(mv_back_img)

    def _sample_mv(arr, u_arr, v_arr):
        h_, w_, _ = arr.shape
        cx = np.clip((u_arr * w_).astype(np.int32), 0, w_ - 1)
        cy = np.clip((v_arr * h_).astype(np.int32), 0, h_ - 1)
        p = arr[cy, cx]
        rgb = p[..., :3].copy()
        alpha = p[..., 3]
        return rgb, alpha

    # Project head region (excluding neck) from maya_mv_front / back / side
    head_proj = reg("head") & covered
    XD, YD, ZD = tex_posd[..., 0], tex_posd[..., 1], tex_posd[..., 2]
    # Map rounded head onto maya_mv_front.png
    hu_f = 0.5 + (XD / 0.135) * 0.18
    hv = 0.685 + np.clip((ZD - 1.415) / 0.335, 0.0, 1.0) * 0.295
    hu_b = 1.0 - hu_f
    hu_s = 0.5 + (YD / 0.15) * 0.22

    cf, af = _sample_mv(arr_f, hu_f, hv)
    cb, ab = _sample_mv(arr_b, hu_b, hv)
    cs, as_ = _sample_mv(arr_s, hu_s, hv)

    wf = np.maximum(0.0, -ND[..., 1]) ** 1.4 * (af > 0.3)
    wb = np.maximum(0.0, ND[..., 1]) ** 1.4 * (ab > 0.3)
    ws = (np.maximum(0.0, np.abs(ND[..., 0]) - 0.35) / 0.65) ** 1.4 * (as_ > 0.3)
    tw = wf + wb + ws
    valid_h = head_proj & (tw > 1e-4)
    out[valid_h] = (
        (wf[valid_h, None] * cf[valid_h] + wb[valid_h, None] * cb[valid_h] + ws[valid_h, None] * cs[valid_h])
        / tw[valid_h, None]
    )
    # Fallback dark hair for any back/crown texels where alpha was low
    miss_h = head_proj & ~valid_h
    if miss_h.any():
        out[miss_h] = PAL["hair"][1]

    # Clean under-chin / neck / arms / hands skin + red beaded bracelet on right wrist + no watch
    under_chin = head_proj & (ZD < 1.425) & (YD < -0.02)
    clean_skin(under_chin | (reg("neck") & ~tee_mask & covered) | (skin_mask & reg("arm", "hand")), base_t=0.55, span=0.35)
    watch = in_groups("forearm.L.001", "hand.L") & covered & (Z > 0.82) & (Z < 0.96) & ~tee_mask
    clean_skin(watch, base_t=0.55, span=0.35)
    wrist_r = in_groups("forearm.R.001") & (Z < 0.905) & (Z > 0.885)
    flat("bracelet", wrist_r & covered, 2)
    beads = wrist_r & covered & ((np.floor((X + Y) * 400) % 2) == 0)
    flat("bracelet", beads, 3)

    # Red crew tee, black track pants with crisp white side stripe, white/grey sneakers
    ramp("tee", tee_mask)
    legs = pants_mask
    ramp("pants", legs, t_override=0.18 + 0.6 * cloth_light, levels=5)
    side = np.sign(X)
    stripe = legs & reg("thigh", "shin") & (ND[..., 0] * side > 0.50) & (np.abs(YD - 0.004) < 0.022)
    flat("stripe", stripe, 2)
    ramp("shoe", shoe_mask & ~sole_mask, t_override=0.35 + 0.6 * cloth_light, levels=4)
    flat("sole", sole_mask, 2)
    flat("pants", shoe_mask & (Z > SHOE_TOP - 0.008), 3)

elif CHAR == "easwaran":
    ramp("skin", skin_mask & ~reg("arm") | (skin_mask & reg("hand")))
    ramp("hair", hair_mask)
    # Naslen: thin mustache, short chin beard, stubble along the jaw.
    face_low = lower_face & covered
    clean_skin(face_low, base_t=0.45)
    dx = X - FACE_CX
    noise = np.random.default_rng(11).random(Z.shape)
    hair_c = PAL["hair"][1]
    # Thin mustache.
    stache = face_low & (np.abs(dx) < 0.034) & (Z > 1.437) & (Z < 1.437 + 0.009 * (1 - 0.7 * (dx / 0.034) ** 2)) & (Y < -0.1)
    # Scruffy beard: dense along the jaw and chin, fading up the cheeks;
    # the lower lip and the area under it stay mostly clear.
    jaw_d = np.clip((1.445 - Z) / 0.05, 0, 1)
    lip_clear = (np.abs(dx) < 0.026) & (Z > 1.41) & (Z < 1.436)
    density = np.where(lip_clear, 0.08, 0.1 + 0.6 * jaw_d)
    beard = (beard_mask | (face_low & (Z < 1.425))) & ~stache
    a = np.where(noise < density, 0.8, 0.18)
    m = beard & covered
    out[m] = out[m] * (1 - a[m][:, None]) + hair_c * a[m][:, None]
    m = stache & (noise < 0.9)
    out[m] = out[m] * 0.15 + hair_c * 0.85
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
    legs = pants_mask & ~shirt & ~strap & ~open_front
    denim = 0.06 * (np.random.default_rng(5).random(Z.shape) - 0.5)
    ramp("jeans", legs, t_override=np.clip(0.2 + 0.6 * cloth_light + denim, 0, 1), levels=5)
    ramp("shoe", shoe_mask & ~sole_mask, t_override=0.3 + 0.6 * cloth_light, levels=4)
    flat("sole", sole_mask, 2)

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

def add_ponytail():
    """Tapered ponytail tube, rigid to the head bone, UV'd into hair texels."""
    import bmesh

    bm = bmesh.new()
    # Seated cleanly inside the back of the sleek skull cap so there is no gap.
    path = [
        Vector((0.0, 0.095, 1.62)),
        Vector((0.0, 0.145, 1.63)),
        Vector((0.012, 0.205, 1.56)),
        Vector((-0.010, 0.220, 1.46)),
        Vector((0.010, 0.208, 1.36)),
        Vector((0.0, 0.192, 1.27)),
        Vector((0.0, 0.175, 1.20)),
    ]
    radii = [0.028, 0.044, 0.056, 0.052, 0.042, 0.028, 0.012]
    sides = 12
    rings = []
    for i, (p, r) in enumerate(zip(path, radii)):
        nxt = path[min(i + 1, len(path) - 1)]
        prv = path[max(i - 1, 0)]
        t = (nxt - prv).normalized()
        u = t.cross(Vector((1, 0, 0))).normalized()
        w = t.cross(u).normalized()
        ring = [bm.verts.new(p + (u * math.cos(2 * math.pi * k / sides) + w * math.sin(2 * math.pi * k / sides)) * r) for k in range(sides)]
        rings.append(ring)
    tie_faces = set()
    for i in range(len(rings) - 1):
        for k in range(sides):
            f = bm.faces.new((rings[i][k], rings[i][(k + 1) % sides], rings[i + 1][(k + 1) % sides], rings[i + 1][k]))
            if i == 0:
                tie_faces.add(f)
    tip = bm.verts.new(path[-1] + (path[-1] - path[-2]).normalized() * 0.03)
    for k in range(sides):
        bm.faces.new((rings[-1][k], rings[-1][(k + 1) % sides], tip))
    bm.faces.index_update()
    tie_faces = {f.index for f in tie_faces}
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    pm = bpy.data.meshes.new("Ponytail")
    bm.to_mesh(pm)
    bm.free()
    obj = bpy.data.objects.new("Ponytail", pm)
    bpy.context.scene.collection.objects.link(obj)
    # UVs: sample a solid hair patch of the new atlas; first ring -> black hair tie.
    hair_idx = np.argwhere(hair_mask & covered & reg("head") & (N[..., 1] > 0.3) & (Z > 1.62))
    tie_idx = np.argwhere(pants_mask & covered)
    pm.uv_layers.new(name="UVMap")
    uvd = pm.uv_layers[0].data
    rng = np.random.default_rng(7)
    for poly in pm.polygons:
        poly.use_smooth = True
        tie = poly.index in tie_faces
        src = tie_idx if tie and len(tie_idx) else hair_idx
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


# -------------------------------------------------------------- normal map
# The source normal map carries Inbaraj's sculpt detail (frown lines, beard,
# curls, cargo pockets, muscles). Flatten it where the character differs.
BASE_NRM = bpy.data.images["T_Inbaraj_Normal"]
nrm = np.array(BASE_NRM.pixels[:], dtype=np.float32).reshape(SIZE, SIZE, 4)
FLAT_N = np.array([0.5, 0.5, 1.0], dtype=np.float32)


def flatten(mask, amt):
    if mask.any():
        nrm[mask, :3] = nrm[mask, :3] * (1 - amt) + FLAT_N * amt


if CHAR != "inbaraj":
    flatten(shoe_mask, 1.0)
if CHAR == "maya":
    flatten(head_proj | hair_mask | watch, 1.0)
    flatten(legs, 0.9)
    flatten(reg("arm") & covered, 0.6)
    flatten(reg("hand") & covered, 0.35)
elif CHAR == "easwaran":
    flatten(face_low, 0.7)
    flatten(head_r & front & covered & ~hair_mask & ~face_low, 0.35)
    flatten(legs, 0.9)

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
if CHAR != "inbaraj":
    nimg = bpy.data.images.new(f"T_{NAME}_Normal", SIZE, SIZE, alpha=True, is_data=True)
    nimg.colorspace_settings.name = "Non-Color"
    nimg.pixels.foreach_set(np.clip(nrm, 0, 1).ravel())
    nimg.pack()
    for n in mat.node_tree.nodes:
        if n.type == "TEX_IMAGE" and n.image == BASE_NRM:
            n.image = nimg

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
