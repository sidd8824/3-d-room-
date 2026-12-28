"""Blender 4.5 LTS: Build Kids' Sculptural Suite — Museum-Grade CNC-Carved
Topographic Contour Feature Wall & Grand Rounded-Top Walnut Archway Partition.

Coordinate convention:
- Three.js: +X East, +Y Up, +Z South (-Z North)
- Blender:  Vector((x, -z_three, y_up))

Exports:
- src/kids/assets/kids-feature-wall.glb
- src/kids/assets/kids-wall-glow.jpg (Cycles 2700K indirect grazing LED map on UV1)
- src/kids/assets/kids-wall-ao.jpg   (Cycles crevice AO map on UV1)

Exact exported mesh names:
- KidsWall_MarbleSlabs
- KidsWall_ContourLobes
- KidsWall_LowerRipples
- KidsWall_LEDStrips
- KidsArch_TimberWall
- KidsArch_BronzeTrim
- KidsArch_LED
- KidsArch_GlassFrame
"""
import argparse
import math
from pathlib import Path

import bpy
import bmesh
import mathutils as mu
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "src" / "kids" / "assets"
OUT_DIR.mkdir(parents=True, exist_ok=True)
OUT_GLB = OUT_DIR / "kids-feature-wall.glb"
OUT_GLOW = OUT_DIR / "kids-wall-glow.jpg"
OUT_AO = OUT_DIR / "kids-wall-ao.jpg"

TEX_DIR = ROOT / "src" / "textures"
DEFAULT_PROOF_DIR = Path(
    "/Users/siddharth/.t3/userdata/providers/antigravity/"
    "ac0a3dfd6dddb20962cecff6ee5fe65e19d3923be20e52c5ab52ff877f7e4c32/"
    "antigravity-acp/brain/dd6717b0-88a0-4f4e-a8f5-292b725325ae/scratch/proofs"
)

SUITE_W = 5.60
CEIL_H = 3.30
WALL_TOP_Y = 3.32
ARCH_TOP_WALL_Y = 3.34
MAIN_Z0, MAIN_Z1 = 3.62, 9.20
ARCH_Z0, ARCH_Z1 = 3.38, 3.62
ARCH_X0, ARCH_X1 = 1.38, 4.35
ARCH_TOP_Y = 3.08
ARCH_R = 0.70

MARBLE_FACE_X = 0.024


def v3(x, z_three, y_up):
    return mu.Vector((x, -z_three, y_up))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def clamp(v, lo, hi):
    return lo if v < lo else (hi if v > hi else v)


def smoothstep(edge0, edge1, x):
    t = clamp((x - edge0) / (edge1 - edge0 + 1e-12), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def sigmoid(x):
    if x >= 0.0:
        e = math.exp(-x)
        return 1.0 / (1.0 + e)
    e = math.exp(x)
    return e / (1.0 + e)


def softplus(x, k=3.0):
    kx = k * x
    if kx > 20.0:
        return x
    return math.log(1.0 + math.exp(kx)) / k


def make_obj(name, bm, col, smooth=True):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = smooth
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    return obj


def add_box_bm(bm, x0, x1, z0, z1, y0, y1, bevel=0.0, segments=2):
    cx = (x0 + x1) * 0.5
    cz = (z0 + z1) * 0.5
    cy = (y0 + y1) * 0.5
    sx, sz, sy = abs(x1 - x0), abs(z1 - z0), abs(y1 - y0)
    if sx < 1e-6 or sz < 1e-6 or sy < 1e-6:
        return []
    mat = mu.Matrix.Translation(v3(cx, cz, cy)) @ mu.Matrix.Diagonal((sx, sz, sy, 1.0))
    res = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    if bevel > 0.0:
        verts = res["verts"]
        edges = list({e for v in verts for e in v.link_edges})
        bmesh.ops.bevel(
            bm,
            geom=edges,
            offset=bevel,
            segments=segments,
            affect="EDGES",
            clamp_overlap=True,
        )
    return res["verts"]


# ---------------------------------------------------------------------------
# 1. Large-Format Crisp Calacatta/Statuario Marble Slabs (5 cols x 3 tiers)
# ---------------------------------------------------------------------------
def build_marble_slabs(col):
    """5x3 large-format Calacatta marble slabs at X=0.024 with crisp 2.5mm
    beveled shadow-groove joints and slim shadow-groove backing strips.
    """
    bm = bmesh.new()
    z_splits = [3.62, 4.74, 5.86, 6.98, 8.10, 9.20]
    y_splits = [0.00, 1.12, 2.24, WALL_TOP_Y]

    half_gap = 0.00125  # 2.5 mm shadow-groove between adjacent slabs
    bev = 0.0020        # 2.0 mm crisp chamfered edge
    x_back = 0.015
    x_bev = MARBLE_FACE_X - bev
    x_front = MARBLE_FACE_X

    for zi in range(len(z_splits) - 1):
        za = z_splits[zi] + (half_gap if zi > 0 else 0.0)
        zb = z_splits[zi + 1] - (half_gap if zi < len(z_splits) - 2 else 0.0)
        for yi in range(len(y_splits) - 1):
            ya = y_splits[yi] + (half_gap if yi > 0 else 0.0)
            yb = y_splits[yi + 1] - (half_gap if yi < len(y_splits) - 2 else 0.0)

            r_back = [
                bm.verts.new(v3(x_back, za, ya)),
                bm.verts.new(v3(x_back, zb, ya)),
                bm.verts.new(v3(x_back, zb, yb)),
                bm.verts.new(v3(x_back, za, yb)),
            ]
            r_mid = [
                bm.verts.new(v3(x_bev, za, ya)),
                bm.verts.new(v3(x_bev, zb, ya)),
                bm.verts.new(v3(x_bev, zb, yb)),
                bm.verts.new(v3(x_bev, za, yb)),
            ]
            r_top = [
                bm.verts.new(v3(x_front, za + bev, ya + bev)),
                bm.verts.new(v3(x_front, zb - bev, ya + bev)),
                bm.verts.new(v3(x_front, zb - bev, yb - bev)),
                bm.verts.new(v3(x_front, za + bev, yb - bev)),
            ]
            for i in range(4):
                j = (i + 1) % 4
                bm.faces.new((r_back[i], r_back[j], r_mid[j], r_mid[i]))
                bm.faces.new((r_mid[i], r_mid[j], r_top[j], r_top[i]))
            bm.faces.new((r_top[0], r_top[1], r_top[2], r_top[3]))

    # Slim recessed shadow-backing strips ONLY behind the 2.5mm joints
    strip_hw = 0.004
    for zj in z_splits[1:-1]:
        v0 = bm.verts.new(v3(x_back, zj - strip_hw, 0.0))
        v1 = bm.verts.new(v3(x_back, zj + strip_hw, 0.0))
        v2 = bm.verts.new(v3(x_back, zj + strip_hw, WALL_TOP_Y))
        v3p = bm.verts.new(v3(x_back, zj - strip_hw, WALL_TOP_Y))
        bm.faces.new((v0, v1, v2, v3p))
    for yj in y_splits[1:-1]:
        v0 = bm.verts.new(v3(x_back, MAIN_Z0, yj - strip_hw))
        v1 = bm.verts.new(v3(x_back, MAIN_Z1, yj - strip_hw))
        v2 = bm.verts.new(v3(x_back, MAIN_Z1, yj + strip_hw))
        v3p = bm.verts.new(v3(x_back, MAIN_Z0, yj + strip_hw))
        bm.faces.new((v0, v1, v2, v3p))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return make_obj("KidsWall_MarbleSlabs", bm, col, smooth=False)


# ---------------------------------------------------------------------------
# 2. Hero Sculptural Topographic Contour Relief (Lobe 1 + Lobe 2)
# ---------------------------------------------------------------------------
def lobe1_map(a, b):
    """Diffeomorphic organic S-wave / broad-eared teardrop mapping (a, b) -> (Z, Y).
    Matches reference photo precisely:
    - Broad, generously rounded organic upper-left ear dome (Z ~ [7.15..8.68], Y ~ [2.05..2.92])
    - Graceful concave S-curve waist on left marble edge (Z ~ 7.72, Y ~ 1.42)
    - Dramatic sleek sweeping golden-backlit tail rising behind left nightstand (Z ~ 9.05, Y ~ 0.22)
    - Full sculpted right belly curving neatly beside Lobe 2 & lower ripples (Z ~ 6.38)
    """
    y_sp = 1.54 + 1.32 * a

    tail_swing = softplus(-(a + 0.08), k=3.2)
    ear_bend = softplus(a - 0.05, k=2.4)
    z_sp = 7.06 + 0.92 * ear_bend + 2.08 * tail_swing

    w_base = 0.78 * (0.09 + 0.91 * sigmoid(3.8 * (a + 0.42)))

    head_round = smoothstep(-0.15, 0.75, a)
    b_abs = abs(b)
    b_shaped = math.copysign(b_abs ** (1.0 - 0.15 * head_round), b) if b_abs > 1e-8 else 0.0

    if b < 0.0:
        waist = 1.0 - 0.36 * math.exp(-(((a + 0.18) / 0.34) ** 2))
        ear_swell = 1.0 + 0.22 * math.exp(-(((a - 0.56) / 0.42) ** 2))
        w_eff = w_base * waist * ear_swell
    else:
        belly = 1.0 + 0.16 * math.exp(-(((a - 0.05) / 0.46) ** 2))
        w_eff = w_base * belly

    z = z_sp - b_shaped * w_eff
    y = y_sp - 0.18 * b_shaped * w_eff * (0.45 + 0.55 * head_round)

    return (clamp(z, 6.20, 9.08), clamp(y, 0.20, 2.98))


def sample_lobe1_ring(n_seg, s):
    """Sample closed smooth contour ring for Lobe 1 at normalized level s in [0, 1].
    Tight focal crest (r -> 0.05) so all 26 strata wrap gracefully with NO large blank flat cap!
    """
    # Strict nesting guarantee: |du_c/ds| < |dr_u/ds| and |dv_c/ds| < |dr_v/ds|
    r_u = 1.0 - 0.945 * (s ** 0.80)
    r_v = 1.0 - 0.945 * (s ** 0.88)
    u_c = 0.34 * (s ** 0.72)
    v_c = 0.22 * (s ** 0.85)

    pts = []
    meta = []
    for k in range(n_seg):
        ang = (k / n_seg) * math.tau
        u0 = math.cos(ang)
        v0 = math.sin(ang)
        a = u_c + r_u * u0
        b = v_c + r_v * v0
        z, y = lobe1_map(a, b)
        pts.append((z, y))
        meta.append((a, b, ang))
    return pts, meta


def lobe1_relief_x(a, b, z, y, s):
    """Progressive relief depth X in [0.072 .. 0.238] for Lobe 1's 26 strata.
    Cantilevered outer overhang at X=0.072m (48mm off marble) lets rich silky
    2700K golden light pour freely out onto the white Calacatta marble slabs!
    """
    x_nom = 0.072 + 0.166 * (s ** 0.82)
    tail_taper = 0.46 + 0.54 * sigmoid(3.8 * (a + 0.58))
    x_val = 0.048 + (x_nom - 0.048) * tail_taper
    # Headboard clearance guard behind bed headboard (Z < 7.46, Y < 1.26, X_hb = 0.14)
    if z < 7.46 and y < 1.26:
        hb_mask = smoothstep(7.46, 7.18, z) * smoothstep(1.26, 1.06, y)
        x_val = min(x_val, 0.126 + (1.0 - hb_mask) * 0.115)
    return x_val


def sample_lobe2_ring(n_seg, s):
    """Upper-center deeply carved eccentric concentric oval vortex (Lobe 2).
    Smooth unbroken tilted oval spanning:
    - Upper-left tip kissing ceiling soffit (Z ~ 6.95, Y ~ 3.20)
    - Lower-right luminous overhanging crescent bowl above headboard (Z ~ 4.55, Y ~ 1.48)
    """
    zc_base, yc_base = 5.74, 2.36
    tilt = math.radians(38.0)
    ct, st = math.cos(tilt), math.sin(tilt)

    # Shrink deeply to tight sculpted inner eye (r -> 0.08)
    r_maj = 1.38 * (1.0 - 0.92 * (s ** 0.88))
    r_min = 0.69 * (1.0 - 0.92 * (s ** 0.90))

    # Eccentric vortex eye drift toward upper-left/lower-left (+u, -v) so the
    # LOWER-RIGHT INNER BOWL opens wide as a luminous golden curved amphitheater!
    du_shift = 0.30 * (s ** 0.84)
    dv_shift = -0.15 * (s ** 0.84)

    pts = []
    for k in range(n_seg):
        ang = (k / n_seg) * math.tau
        cu = math.cos(ang)
        sv = math.sin(ang)
        organic = 1.0 - 0.05 * cu + 0.03 * math.sin(2.0 * ang - 0.4)
        u_loc = du_shift + cu * r_maj * organic
        v_loc = dv_shift + sv * r_min * organic
        z = zc_base + u_loc * ct - v_loc * st
        y = yc_base + u_loc * st + v_loc * ct
        pts.append((z, y))
    return pts


def offset_closed_loop_2d(pts, dist):
    """Smoothly offset a closed 2D loop (z, y) inward (dist > 0) or outward (dist < 0)."""
    n = len(pts)
    area2 = 0.0
    for i in range(n):
        z0, y0 = pts[i]
        z1, y1 = pts[(i + 1) % n]
        area2 += z0 * y1 - z1 * y0
    sign = 1.0 if area2 > 0.0 else -1.0

    out = []
    for i in range(n):
        zp, yp = pts[(i - 1) % n]
        zc, yc = pts[i]
        zn, yn = pts[(i + 1) % n]
        tz, ty = zn - zp, yn - yp
        tl = math.hypot(tz, ty) + 1e-9
        nz = -ty / tl * sign
        ny = tz / tl * sign
        out.append((zc + nz * dist, yc + ny * dist))
    return out


def bridge_ring_quads(bm, ring_a, ring_b):
    n = len(ring_a)
    for k in range(n):
        kn = (k + 1) % n
        try:
            bm.faces.new((ring_a[k], ring_a[kn], ring_b[kn], ring_b[k]))
        except ValueError:
            pass


def build_contour_lobes(col):
    """Build ONE museum-grade multi-lobe organic topographic relief:
    - Lobe 1: 26 nested stepped laminated strata with broad rounded upper ear,
      graceful concave S-waist, sweeping lower-left tail, and deep open cantilevered
      2700K backlit LED cove spilling rich warm golden light across the marble!
    - Lobe 2: 26 hollow nested deeply carved concentric oval vortex rings stepping
      deeply inward from a bold overhanging lip (X=0.255m) through an OPEN 40mm
      luminous lower-right crescent LED cove down to X=0.048m in the deep eye!
    - ZERO rectangular neon border bars!
    """
    bm_lobes = bmesh.new()
    bm_led = bmesh.new()

    n_seg1 = 128
    layers_1 = 26
    bev = 0.0025  # 2.5 mm crisp architectural bevel

    # ------------------------------------------------------------------
    # LOBE 1: Continuous Watertight Quad-Ring Terraced Shell (26 strata)
    # ------------------------------------------------------------------
    rings_pts = []
    rings_x = []
    rings_meta = []
    for i in range(layers_1):
        s = i / (layers_1 - 1)
        pts, meta = sample_lobe1_ring(n_seg1, s)
        xs = [lobe1_relief_x(a, b, z, y, s) for (z, y), (a, b, _) in zip(pts, meta)]
        rings_pts.append(pts)
        rings_x.append(xs)
        rings_meta.append(meta)

    outer_pts = rings_pts[0]
    outer_xs = rings_x[0]
    n1 = len(outer_pts)
    area2 = sum(
        outer_pts[i][0] * outer_pts[(i + 1) % n1][1] - outer_pts[(i + 1) % n1][0] * outer_pts[i][1]
        for i in range(n1)
    )
    sgn1 = 1.0 if area2 > 0.0 else -1.0
    in_norms1 = []
    for i in range(n1):
        zp, yp = outer_pts[(i - 1) % n1]
        zn, yn = outer_pts[(i + 1) % n1]
        tz, ty = zn - zp, yn - yp
        tl = math.hypot(tz, ty) + 1e-9
        in_norms1.append((-ty / tl * sgn1, tz / tl * sgn1))

    # Deep cantilevered shadow-cove pedestal recessed 115mm inward so abundant golden
    # backlit light pours cleanly onto the white Calacatta marble slabs!
    inset_mount = []
    for k in range(n1):
        z, y = outer_pts[k]
        nz, ny = in_norms1[k]
        a0, _, _ = rings_meta[0][k]
        tail_scale = 0.20 + 0.80 * sigmoid(4.2 * (a0 + 0.62))
        d_mount = 0.115 * tail_scale
        inset_mount.append((z + nz * d_mount, y + ny * d_mount))

    r_mount = [bm_lobes.verts.new(v3(MARBLE_FACE_X - 0.002, z, y)) for z, y in inset_mount]
    r_cove_ceil = [bm_lobes.verts.new(v3(x - 0.010, z, y)) for (z, y), x in zip(inset_mount, outer_xs)]
    r_outer_under = [bm_lobes.verts.new(v3(x - 0.008, z, y)) for (z, y), x in zip(outer_pts, outer_xs)]

    bridge_ring_quads(bm_lobes, r_mount, r_cove_ceil)
    bridge_ring_quads(bm_lobes, r_cove_ceil, r_outer_under)

    prev_ring = r_outer_under
    for i in range(layers_1):
        pts = rings_pts[i]
        xs = rings_x[i]
        pts_bev = offset_closed_loop_2d(pts, bev)

        r_riser_top = [bm_lobes.verts.new(v3(x - bev, z, y)) for (z, y), x in zip(pts, xs)]
        r_shoulder = [bm_lobes.verts.new(v3(x, z, y)) for (z, y), x in zip(pts_bev, xs)]

        bridge_ring_quads(bm_lobes, prev_ring, r_riser_top)
        bridge_ring_quads(bm_lobes, r_riser_top, r_shoulder)

        if i < layers_1 - 1:
            next_pts = rings_pts[i + 1]
            # Crisp 2.2mm micro-crevice undercut at foot of each lamella for deep shadow bands!
            r_tread_in = [bm_lobes.verts.new(v3(x - 0.0022, z, y)) for (z, y), x in zip(next_pts, xs)]
            bridge_ring_quads(bm_lobes, r_shoulder, r_tread_in)
            prev_ring = r_tread_in
        else:
            cx = sum(p[0] for p in pts_bev) / n_seg1
            cy = sum(p[1] for p in pts_bev) / n_seg1
            x_cap = sum(xs) / n_seg1 + 0.002
            mid_ring = [
                bm_lobes.verts.new(v3(x_cap - 0.001, cx + (z - cx) * 0.45, cy + (y - cy) * 0.45))
                for z, y in pts_bev
            ]
            bridge_ring_quads(bm_lobes, r_shoulder, mid_ring)
            v_ctr = bm_lobes.verts.new(v3(x_cap, cx, cy))
            for k in range(n_seg1):
                kn = (k + 1) % n_seg1
                bm_lobes.faces.new((mid_ring[k], mid_ring[kn], v_ctr))

    # Concealed 2700K golden LED cove ribbon tucked cleanly UNDER Lobe 1's cantilevered overhang!
    # Wide tilted backlit emitter pouring rich warm amber-gold light across the white marble slabs
    # behind the sweeping S-curve tail, concave waist, and outer rounded ear!
    for k in range(n_seg1):
        kn = (k + 1) % n_seg1
        a0, b0, _ = rings_meta[0][k]
        a1, b1, _ = rings_meta[0][kn]
        tail_scale0 = 0.22 + 0.78 * sigmoid(4.2 * (a0 + 0.62))
        tail_scale1 = 0.22 + 0.78 * sigmoid(4.2 * (a1 + 0.62))

        z0, y0 = outer_pts[k]
        z1, y1 = outer_pts[kn]
        nz0, ny0 = in_norms1[k]
        nz1, ny1 = in_norms1[kn]

        # Generous recessed glowing cove along entire lower-left S-curve & perimeter
        # (brighter wider strip along the signature backlit lower-left S-curve & tail!)
        glow_w0 = 1.0 if (b0 < 0.18 or a0 < -0.25) else 0.55
        glow_w1 = 1.0 if (b1 < 0.18 or a1 < -0.25) else 0.55

        d_out0 = (0.010 if glow_w0 > 0.8 else 0.022) * tail_scale0
        d_in0 = (0.064 if glow_w0 > 0.8 else 0.044) * tail_scale0
        d_out1 = (0.010 if glow_w1 > 0.8 else 0.022) * tail_scale1
        d_in1 = (0.064 if glow_w1 > 0.8 else 0.044) * tail_scale1

        x_hi0 = outer_xs[k] - 0.011
        x_lo0 = max(MARBLE_FACE_X + 0.006, outer_xs[k] - 0.040)
        x_hi1 = outer_xs[kn] - 0.011
        x_lo1 = max(MARBLE_FACE_X + 0.006, outer_xs[kn] - 0.040)

        va = bm_led.verts.new(v3(x_lo0, z0 + nz0 * d_in0, y0 + ny0 * d_in0))
        vb = bm_led.verts.new(v3(x_lo1, z1 + nz1 * d_in1, y1 + ny1 * d_in1))
        vc = bm_led.verts.new(v3(x_hi1, z1 + nz1 * d_out1, y1 + ny1 * d_out1))
        vd = bm_led.verts.new(v3(x_hi0, z0 + nz0 * d_out0, y0 + ny0 * d_out0))
        bm_led.faces.new((vd, vc, vb, va))

    # ------------------------------------------------------------------
    # LOBE 2: Deep Carved Concentric Oval Vortex (26 hollow stepped rings)
    # ------------------------------------------------------------------
    n_seg2 = 128
    layers_2 = 26

    # Build 26 hollow rings starting inside a bold 42mm-thick outer overhanging cowl!
    # Ring 0 = outer overhanging cowl (X=0.256m), dropping 38mm into an OPEN architectural
    # crescent light cove (X=0.214m), then 25 razor-crisp carved concentric steps down to X=0.046m!
    vortex_pts = [sample_lobe2_ring(n_seg2, 0.0)]
    for i in range(1, layers_2 + 1):
        # Start ring 1 cleanly 48mm inside outer lip so outer cowl is rock-solid with zero poke-through
        s_ring = 0.055 + 0.945 * ((i - 1) / (layers_2 - 1))
        vortex_pts.append(sample_lobe2_ring(n_seg2, s_ring))

    vortex_x = [0.256]
    for i in range(1, layers_2 + 1):
        t = (i - 1) / (layers_2 - 1)
        # Drop cleanly 38mm from outer lip (0.256 -> 0.216) creating a TRUE open light cove,
        # then step progressively deeply inward across 25 rings down to 0.046m!
        vortex_x.append(0.216 - 0.170 * (t ** 0.88))

    # Sculpted overhanging outer shell of Lobe 2 with wide open backlit marble cove
    v_out = vortex_pts[0]
    v_out_bev = offset_closed_loop_2d(v_out, bev)
    v_out_under = offset_closed_loop_2d(v_out, 0.028)
    v_out_mount = offset_closed_loop_2d(v_out, 0.115)

    rv_mount = [bm_lobes.verts.new(v3(MARBLE_FACE_X - 0.002, z, y)) for z, y in v_out_mount]
    rv_cove_back = [bm_lobes.verts.new(v3(0.092, z, y)) for z, y in v_out_mount]
    rv_cove_lip = [bm_lobes.verts.new(v3(0.125, z, y)) for z, y in v_out_under]
    rv_side = [bm_lobes.verts.new(v3(0.205, z, y)) for z, y in v_out]
    rv_lip_out = [bm_lobes.verts.new(v3(vortex_x[0] - bev, z, y)) for z, y in v_out]
    rv_lip_top = [bm_lobes.verts.new(v3(vortex_x[0], z, y)) for z, y in v_out_bev]

    bridge_ring_quads(bm_lobes, rv_mount, rv_cove_back)
    bridge_ring_quads(bm_lobes, rv_cove_back, rv_cove_lip)
    bridge_ring_quads(bm_lobes, rv_cove_lip, rv_side)
    bridge_ring_quads(bm_lobes, rv_side, rv_lip_out)
    bridge_ring_quads(bm_lobes, rv_lip_out, rv_lip_top)

    prev_vring = rv_lip_top
    for i in range(layers_2):
        x_cur = vortex_x[i]
        x_nxt = vortex_x[i + 1]
        pts_in = vortex_pts[i + 1]
        pts_nose_pre = offset_closed_loop_2d(pts_in, -bev)

        r_nose_top = [bm_lobes.verts.new(v3(x_cur, z, y)) for z, y in pts_nose_pre]
        r_nose_bev = [bm_lobes.verts.new(v3(x_cur - bev, z, y)) for z, y in pts_in]

        if i == 0:
            # REAL OPEN 40mm-DEEP ARCHITECTURAL COVE SLOT under the outer cowl lip!
            # Recesses cleanly 24mm outward inside the 48mm cowl thickness (zero poke-through!)
            # along the lower-right & right inner crescent (ang in [90 deg .. 270 deg])!
            pts_cove_recess = offset_closed_loop_2d(pts_in, -0.024)
            r_cove_ceil = []
            r_cove_back_w = []
            r_step_bot = []
            for k in range(n_seg2):
                ang = (k / n_seg2) * math.tau
                # Smooth open cove along the entire lower-right & right half (u < 0)
                cove_w = smoothstep(math.radians(78), math.radians(115), ang) * (
                    1.0 - smoothstep(math.radians(248), math.radians(285), ang)
                )
                z_in, y_in = pts_in[k]
                z_r, y_r = pts_cove_recess[k]
                z_u = z_in + (z_r - z_in) * cove_w
                y_u = y_in + (y_r - y_in) * cove_w
                # Clean open 40mm vertical step from X=0.256 down to X=0.216
                r_cove_ceil.append(bm_lobes.verts.new(v3(x_cur - 0.009, z_u, y_u)))
                r_cove_back_w.append(bm_lobes.verts.new(v3(x_nxt, z_u, y_u)))
                r_step_bot.append(bm_lobes.verts.new(v3(x_nxt, z_in, y_in)))
            bridge_ring_quads(bm_lobes, prev_vring, r_nose_top)
            bridge_ring_quads(bm_lobes, r_nose_top, r_nose_bev)
            bridge_ring_quads(bm_lobes, r_nose_bev, r_cove_ceil)
            bridge_ring_quads(bm_lobes, r_cove_ceil, r_cove_back_w)
            bridge_ring_quads(bm_lobes, r_cove_back_w, r_step_bot)
            prev_vring = r_step_bot
        else:
            # Crisp 2.0mm shadow undercut groove at every carved step riser!
            pts_in_grooved = offset_closed_loop_2d(pts_in, -0.0022)
            r_groove = [bm_lobes.verts.new(v3(x_nxt + 0.001, z, y)) for z, y in pts_in_grooved]
            r_step_bot = [bm_lobes.verts.new(v3(x_nxt, z, y)) for z, y in pts_in]
            bridge_ring_quads(bm_lobes, prev_vring, r_nose_top)
            bridge_ring_quads(bm_lobes, r_nose_top, r_nose_bev)
            bridge_ring_quads(bm_lobes, r_nose_bev, r_groove)
            bridge_ring_quads(bm_lobes, r_groove, r_step_bot)
            prev_vring = r_step_bot

    # Smooth quad-ring back-cap closing the deepest inner vortex eye (X=0.046m)
    eye_pts = vortex_pts[layers_2]
    eye_x = vortex_x[layers_2]
    ez = sum(p[0] for p in eye_pts) / n_seg2
    ey = sum(p[1] for p in eye_pts) / n_seg2
    eye_mid = [
        bm_lobes.verts.new(v3(eye_x - 0.002, ez + (z - ez) * 0.45, ey + (y - ey) * 0.45))
        for z, y in eye_pts
    ]
    bridge_ring_quads(bm_lobes, prev_vring, eye_mid)
    v_eye_ctr = bm_lobes.verts.new(v3(eye_x - 0.003, ez, ey))
    for k in range(n_seg2):
        kn = (k + 1) % n_seg2
        bm_lobes.faces.new((eye_mid[k], eye_mid[kn], v_eye_ctr))

    # LUMINOUS CRESCENT GOLDEN LED COVE inside the OPEN 40mm lower-right overhanging cove
    # of Lobe 2 (ang in [90 deg .. 275 deg])! Angled inward across all 26 carved vortex rings
    # so intense silky 2700K golden amber light pools vividly inside the sculpted vortex bowl!
    pts_cove_led_back = offset_closed_loop_2d(vortex_pts[1], -0.019)
    pts_cove_led_front = offset_closed_loop_2d(vortex_pts[1], -0.002)
    for k in range(n_seg2):
        kn = (k + 1) % n_seg2
        ang = (k / n_seg2) * math.tau
        if math.radians(90) <= ang <= math.radians(275):
            z0a, y0a = pts_cove_led_back[k]
            z1a, y1a = pts_cove_led_back[kn]
            z0b, y0b = pts_cove_led_front[k]
            z1b, y1b = pts_cove_led_front[kn]
            # Tall 30mm angled golden LED diffuser inside the 40mm open cove lip!
            x_a = vortex_x[1] + 0.003   # 0.219m (above ring 1 floor 0.216m -> zero occlusion!)
            x_b = vortex_x[0] - 0.010   # 0.246m (tucked cleanly under outer lip 0.256m!)
            va = bm_led.verts.new(v3(x_a, z0a, y0a))
            vb = bm_led.verts.new(v3(x_a, z1a, y1a))
            vc = bm_led.verts.new(v3(x_b, z1b, y1b))
            vd = bm_led.verts.new(v3(x_b, z0b, y0b))
            bm_led.faces.new((va, vb, vc, vd))

    # Concealed outer backlit perimeter LED tucked cleanly behind Lobe 2's overhanging shell
    # washing warm golden light smoothly onto the marble slabs around & above Lobe 2!
    led2_in = offset_closed_loop_2d(v_out, 0.078)
    led2_out = offset_closed_loop_2d(v_out, 0.036)
    for k in range(n_seg2):
        kn = (k + 1) % n_seg2
        z0i, y0i = led2_in[k]
        z1i, y1i = led2_in[kn]
        z0o, y0o = led2_out[k]
        z1o, y1o = led2_out[kn]
        va = bm_led.verts.new(v3(0.056, z0i, y0i))
        vb = bm_led.verts.new(v3(0.056, z1i, y1i))
        vc = bm_led.verts.new(v3(0.092, z1o, y1o))
        vd = bm_led.verts.new(v3(0.092, z0o, y0o))
        bm_led.faces.new((vd, vc, vb, va))

    bmesh.ops.recalc_face_normals(bm_lobes, faces=bm_lobes.faces)
    return (
        make_obj("KidsWall_ContourLobes", bm_lobes, col, smooth=True),
        make_obj("KidsWall_LEDStrips", bm_led, col, smooth=True),
    )


# ---------------------------------------------------------------------------
# 3. Continuous High-Relief CNC-Carved Lower-Right Topographic Ripple Terrain
# ---------------------------------------------------------------------------
def _point_in_poly_dist(z, y, poly):
    """Signed distance to closed 2D polygon: >0 outside, <0 inside."""
    inside = False
    min_d2 = 1e9
    n = len(poly)
    for i in range(n):
        z0, y0 = poly[i]
        z1, y1 = poly[(i + 1) % n]
        if (y0 > y) != (y1 > y):
            z_int = z0 + (y - y0) * (z1 - z0) / (y1 - y0 + 1e-12)
            if z < z_int:
                inside = not inside
        dz, dy = z1 - z0, y1 - y0
        l2 = dz * dz + dy * dy + 1e-12
        t = clamp(((z - z0) * dz + (y - y0) * dy) / l2, 0.0, 1.0)
        px, py = z0 + t * dz, y0 + t * dy
        d2 = (z - px) ** 2 + (y - py) ** 2
        if d2 < min_d2:
            min_d2 = d2
    d = math.sqrt(min_d2)
    return -d if inside else d


def build_lower_ripples(col):
    """True continuous sculpted CNC-milled topographic relief surface
    (224 x 140 high-res displacement grid covering Z in [3.64, 7.42], Y in [0.08, 2.38]).
    ~22 razor-crisp architectural stepped topographic contour ridges & deep
    shadowed valleys radiating upward behind the bed headboard and flowing
    seamlessly underneath Lobe 1 & Lobe 2 — ZERO flat pad border, ZERO UV speckles!
    """
    bm = bmesh.new()

    nz, ny = 224, 140
    z0, z1 = 3.64, 7.42
    y0, y1 = 0.08, 2.38

    lobe1_poly, _ = sample_lobe1_ring(72, 0.0)
    lobe2_poly = sample_lobe2_ring(72, 0.0)

    n_contours = 21.0
    tanh_k = math.tanh(2.3)

    x_grid = [[MARBLE_FACE_X - 0.002] * (nz + 1) for _ in range(ny + 1)]

    for iy in range(ny + 1):
        y = y0 + (iy / ny) * (y1 - y0)
        for iz in range(nz + 1):
            z = z0 + (iz / nz) * (z1 - z0)

            # Silky organic fluid warp so contour terraces sweep naturally
            zw = z + 0.15 * math.sin(y * 2.05 - 0.45) + 0.07 * math.cos(z * 1.65 + y * 1.35)
            yw = y + 0.13 * math.sin(z * 1.50 + 0.30) - 0.06 * math.sin(y * 2.35 - z * 1.05)

            # 1. Concentric arched topographic mound rising directly behind headboard center
            d1_sq = ((zw - 5.62) / 1.14) ** 2 + ((yw - 0.88) / 1.05) ** 2
            h1 = math.exp(-d1_sq)

            # 2. Sweeping saddle wave hugging the underside of Lobe 2 up toward archway
            ur = (zw - 4.35) * 0.78 + (yw - 1.62) * 0.62
            vr = -(zw - 4.35) * 0.62 + (yw - 1.62) * 0.78
            h2 = 0.78 * math.exp(-((ur / 1.44) ** 2 + (vr / 0.56) ** 2))

            # 3. Organic flow bridge tucking cleanly under Lobe 1's lower-right belly
            d3_sq = ((zw - 6.50) / 0.88) ** 2 + ((yw - 1.24) / 0.76) ** 2
            h3 = 0.48 * math.exp(-d3_sq)

            h_field = clamp(h1 + 0.72 * h2 + 0.34 * h3, 0.0, 1.15)

            # ~21-24 crisp architectural CNC stepped contour ridges & deep shadowed grooves
            phase = h_field * n_contours
            step_i = math.floor(phase)
            frac = phase - step_i

            f_step = 0.5 + 0.5 * math.tanh(4.6 * (frac - 0.5)) / tanh_k
            terrace_base = clamp((step_i + f_step) / n_contours, 0.0, 1.0)
            ridge_crest = smoothstep(0.08, 0.32, frac) * (1.0 - smoothstep(0.68, 0.92, frac))

            # Purely organic feathering mask (zero straight rectangular cutoffs!)
            m_organic = smoothstep(0.10, 0.36, h_field)
            m_arch_edge = smoothstep(z0, z0 + 0.14, z)
            m_right_edge = smoothstep(z1, z1 - 0.25, z)
            m_floor = smoothstep(y0, y0 + 0.24, y)
            m_top = smoothstep(y1, y1 - 0.24, y)

            # Tuck smoothly beneath Lobe 1 & Lobe 2 overhangs
            d_l1 = _point_in_poly_dist(z, y, lobe1_poly)
            d_l2 = _point_in_poly_dist(z, y, lobe2_poly)
            m_l1 = smoothstep(-0.08, 0.05, d_l1)
            m_l2 = smoothstep(-0.07, 0.05, d_l2)

            # Clean clearance behind north nightstand (Z in [4.24, 5.20], Y < 0.56)
            ns_z = smoothstep(4.20, 4.34, z) * smoothstep(5.24, 5.10, z)
            ns_y = smoothstep(0.58, 0.44, y)
            m_ns = 1.0 - 0.88 * ns_z * ns_y

            mask = m_organic * m_arch_edge * m_right_edge * m_floor * m_top * m_l1 * m_l2 * m_ns

            # High-relief sculptural CNC steps peaking at X ~ 0.090m (clear of headboard X=0.14m!)
            relief = mask * (0.032 * terrace_base + 0.036 * ridge_crest)
            x_grid[iy][iz] = (MARBLE_FACE_X - 0.002) + relief

    v_map = [[None] * (nz + 1) for _ in range(ny + 1)]
    kept_quads = [[False] * nz for _ in range(ny)]

    for iy in range(ny):
        for iz in range(nz):
            if max(
                x_grid[iy][iz],
                x_grid[iy][iz + 1],
                x_grid[iy + 1][iz + 1],
                x_grid[iy + 1][iz],
            ) > MARBLE_FACE_X + 0.0004:
                kept_quads[iy][iz] = True

    def get_v(iy, iz):
        if v_map[iy][iz] is None:
            z = z0 + (iz / nz) * (z1 - z0)
            y = y0 + (iy / ny) * (y1 - y0)
            v_map[iy][iz] = bm.verts.new(v3(x_grid[iy][iz], z, y))
        return v_map[iy][iz]

    for iy in range(ny):
        for iz in range(nz):
            if not kept_quads[iy][iz]:
                continue
            bm.faces.new((
                get_v(iy, iz),
                get_v(iy, iz + 1),
                get_v(iy + 1, iz + 1),
                get_v(iy + 1, iz),
            ))

    # Watertight recessed perimeter skirt tucked behind marble face
    bm.edges.ensure_lookup_table()
    boundary_edges = [e for e in bm.edges if e.is_boundary]
    skirt_verts = {}
    for e in boundary_edges:
        for v in e.verts:
            if v not in skirt_verts:
                co = v.co.copy()
                co.x = MARBLE_FACE_X - 0.004
                skirt_verts[v] = bm.verts.new(co)
    for e in boundary_edges:
        v0, v1 = e.verts
        try:
            bm.faces.new((v0, v1, skirt_verts[v1], skirt_verts[v0]))
        except ValueError:
            pass

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return make_obj("KidsWall_LowerRipples", bm, col, smooth=True)


# ---------------------------------------------------------------------------
# 4. Grand Rounded-Top Walnut Archway Partition (Z in [3.38, 3.62])
# ---------------------------------------------------------------------------
def arch_y_at_x(x):
    if x <= ARCH_X0 or x >= ARCH_X1:
        return 0.0
    cx_l = ARCH_X0 + ARCH_R
    cx_r = ARCH_X1 - ARCH_R
    cy = ARCH_TOP_Y - ARCH_R
    if x < cx_l:
        dx = cx_l - x
        return cy + math.sqrt(max(0.0, ARCH_R * ARCH_R - dx * dx))
    if x > cx_r:
        dx = x - cx_r
        return cy + math.sqrt(max(0.0, ARCH_R * ARCH_R - dx * dx))
    return ARCH_TOP_Y


def arch_opening_pts(arc_segs=36):
    pts = [(ARCH_X0, 0.0)]
    cy = ARCH_TOP_Y - ARCH_R
    cx_l = ARCH_X0 + ARCH_R
    cx_r = ARCH_X1 - ARCH_R
    for i in range(arc_segs + 1):
        a = math.pi - (i / arc_segs) * (math.pi * 0.5)
        pts.append((cx_l + math.cos(a) * ARCH_R, cy + math.sin(a) * ARCH_R))
    for i in range(arc_segs + 1):
        a = math.pi * 0.5 - (i / arc_segs) * (math.pi * 0.5)
        pts.append((cx_r + math.cos(a) * ARCH_R, cy + math.sin(a) * ARCH_R))
    pts.append((ARCH_X1, 0.0))
    return pts


def add_arch_plank_panel(bm, xa, xb, z_back, z_front, y_top, is_front=True):
    bev = 0.0020
    in_arch = (xb > ARCH_X0 + 1e-4) and (xa < ARCH_X1 - 1e-4)
    if not in_arch:
        xs = [xa, xb]
        ys = [0.0, 0.0]
    else:
        n_sub = 8 if (xa < ARCH_X0 + ARCH_R or xb > ARCH_X1 - ARCH_R) else 2
        xs = [xa + (xb - xa) * (k / n_sub) for k in range(n_sub + 1)]
        ys = [arch_y_at_x(x) for x in xs]

    z_mid = z_front - bev if is_front else z_front + bev
    xa_in = xa + bev
    xb_in = xb - bev

    for k in range(len(xs) - 1):
        x0, x1 = xs[k], xs[k + 1]
        y0, y1 = ys[k], ys[k + 1]
        x0_f = max(xa_in, min(xb_in, x0))
        x1_f = max(xa_in, min(xb_in, x1))

        v0 = bm.verts.new(v3(x0_f, z_front, y0))
        v1 = bm.verts.new(v3(x1_f, z_front, y1))
        v2 = bm.verts.new(v3(x1_f, z_front, y_top))
        v3p = bm.verts.new(v3(x0_f, z_front, y_top))
        bm.faces.new((v0, v1, v2, v3p) if is_front else (v3p, v2, v1, v0))

    for x_edge, x_face, side in ((xa, xa_in, -1), (xb, xb_in, 1)):
        y_bot = ys[0] if side == -1 else ys[-1]
        va = bm.verts.new(v3(x_edge, z_back, y_bot))
        vb = bm.verts.new(v3(x_edge, z_back, y_top))
        vc = bm.verts.new(v3(x_edge, z_mid, y_top))
        vd = bm.verts.new(v3(x_edge, z_mid, y_bot))
        ve = bm.verts.new(v3(x_face, z_front, y_top))
        vf = bm.verts.new(v3(x_face, z_front, y_bot))
        bm.faces.new((va, vb, vc, vd))
        bm.faces.new((vd, vc, ve, vf))


def build_arch_partition(col):
    """Grand walnut-clad rounded-top archway partition at Z in [3.38, 3.62],
    height Y in [0.00, 3.34]:
    - Smooth continuous recessed V-grooved walnut plank paneling (4mm grooves,
      zero jagged spiky tops!)
    - Precision-beveled slim dark-bronze inner arch liner + showcase mullions
    - Floor-to-ceiling smoked glass left showcase bays (X in [0.02, 1.24])
    - Subtle concealed architectural hairline LED wash
    """
    bm_wood = bmesh.new()
    bm_bronze = bmesh.new()
    bm_led = bmesh.new()
    bm_glass = bmesh.new()

    z_core0 = ARCH_Z0 + 0.009
    z_core1 = ARCH_Z1 - 0.009

    add_box_bm(bm_wood, 1.24, ARCH_X0, z_core0, z_core1, 0.0, ARCH_TOP_WALL_Y)
    add_box_bm(bm_wood, ARCH_X1, SUITE_W, z_core0, z_core1, 0.0, ARCH_TOP_WALL_Y)
    add_box_bm(bm_wood, 0.02, 1.24, ARCH_Z0, ARCH_Z1, 0.0, 0.075, bevel=0.002, segments=1)
    add_box_bm(bm_wood, 0.02, 1.24, ARCH_Z0, ARCH_Z1, 3.165, ARCH_TOP_WALL_Y, bevel=0.002, segments=1)

    pts_arch = arch_opening_pts(arc_segs=36)
    for i in range(len(pts_arch) - 1):
        x0, y0 = pts_arch[i]
        x1, y1 = pts_arch[i + 1]
        if y0 < 0.005 and y1 < 0.005:
            continue
        for zf, rev in ((z_core1, False), (z_core0, True)):
            p0 = bm_wood.verts.new(v3(x0, zf, y0))
            p1 = bm_wood.verts.new(v3(x1, zf, y1))
            p2 = bm_wood.verts.new(v3(x1, zf, ARCH_TOP_WALL_Y))
            p3 = bm_wood.verts.new(v3(x0, zf, ARCH_TOP_WALL_Y))
            bm_wood.faces.new((p3, p2, p1, p0) if rev else (p0, p1, p2, p3))

    plank_w = 0.145
    groove_half = 0.002
    x_cur = 1.24
    while x_cur < SUITE_W - 0.01:
        x_nxt = min(SUITE_W, x_cur + plank_w)
        splits = [x_cur]
        for bx in (ARCH_X0, ARCH_X1):
            if x_cur + 0.015 < bx < x_nxt - 0.015:
                splits.append(bx)
        splits.append(x_nxt)
        for s_idx in range(len(splits) - 1):
            xa = splits[s_idx] + (groove_half if splits[s_idx] > 1.241 else 0.0)
            xb = splits[s_idx + 1] - (groove_half if splits[s_idx + 1] < SUITE_W - 0.001 else 0.0)
            if xb - xa > 0.014:
                add_arch_plank_panel(bm_wood, xa, xb, z_core1, ARCH_Z1, ARCH_TOP_WALL_Y, is_front=True)
                add_arch_plank_panel(bm_wood, xa, xb, z_core0, ARCH_Z0, ARCH_TOP_WALL_Y, is_front=False)
        x_cur = x_nxt

    add_box_bm(bm_wood, 1.24, SUITE_W, ARCH_Z1 - 0.004, ARCH_Z1 + 0.004, 3.168, ARCH_TOP_WALL_Y)

    # Precision-beveled slim dark-bronze inner arch liner
    liner_thick = 0.024
    z_br0 = ARCH_Z0 - 0.006
    z_br1 = ARCH_Z1 + 0.006
    bev_b = 0.003

    n_ap = len(pts_arch)
    arch_normals = []
    for i in range(n_ap):
        xp, yp = pts_arch[max(0, i - 1)]
        xn, yn = pts_arch[min(n_ap - 1, i + 1)]
        dx, dy = xn - xp, yn - yp
        l = math.hypot(dx, dy) + 1e-9
        nx, ny = -dy / l, dx / l
        xc, yc = pts_arch[i]
        if (xc - 2.865) * nx + (yc - 1.2) * ny < 0:
            nx, ny = -nx, -ny
        arch_normals.append((nx, ny))

    rings_br = []
    for (xc, yc), (nx, ny) in zip(pts_arch, arch_normals):
        p_in_0 = (xc, z_br0 + bev_b, yc)
        p_in_1 = (xc, z_br1 - bev_b, yc)
        p_ch_1 = (xc + nx * bev_b, z_br1, yc + ny * bev_b)
        p_out_1 = (xc + nx * liner_thick, z_br1, yc + ny * liner_thick)
        p_ret_1 = (xc + nx * liner_thick, ARCH_Z1 - 0.002, yc + ny * liner_thick)
        p_ret_0 = (xc + nx * liner_thick, ARCH_Z0 + 0.002, yc + ny * liner_thick)
        p_out_0 = (xc + nx * liner_thick, z_br0, yc + ny * liner_thick)
        p_ch_0 = (xc + nx * bev_b, z_br0, yc + ny * bev_b)
        ring = [bm_bronze.verts.new(v3(x, z, y)) for x, z, y in (
            p_in_0, p_in_1, p_ch_1, p_out_1, p_ret_1, p_ret_0, p_out_0, p_ch_0
        )]
        rings_br.append(ring)

    for i in range(n_ap - 1):
        ra = rings_br[i]
        rb = rings_br[i + 1]
        for k in range(8):
            kn = (k + 1) % 8
            bm_bronze.faces.new((ra[k], ra[kn], rb[kn], rb[k]))

    # Left-Wing Floor-to-Ceiling Smoked-Glass Bronze Showcase (`X in [0.02, 1.24]`)
    add_box_bm(bm_bronze, 0.020, 0.052, ARCH_Z0 + 0.008, ARCH_Z1 - 0.008, 0.075, 3.165, bevel=0.002, segments=1)
    add_box_bm(bm_bronze, 1.208, 1.240, ARCH_Z0 + 0.008, ARCH_Z1 - 0.008, 0.075, 3.165, bevel=0.002, segments=1)
    add_box_bm(bm_bronze, 0.616, 0.644, ARCH_Z0 + 0.012, ARCH_Z1 - 0.012, 0.075, 3.165, bevel=0.002, segments=1)
    add_box_bm(bm_bronze, 0.020, 1.240, ARCH_Z0 + 0.008, ARCH_Z1 - 0.008, 0.075, 0.108, bevel=0.002, segments=1)
    add_box_bm(bm_bronze, 0.020, 1.240, ARCH_Z0 + 0.008, ARCH_Z1 - 0.008, 3.132, 3.165, bevel=0.002, segments=1)
    for ys in (0.86, 1.62, 2.38):
        add_box_bm(bm_bronze, 0.052, 0.616, ARCH_Z0 + 0.028, ARCH_Z1 - 0.028, ys, ys + 0.016, bevel=0.0015, segments=1)
        add_box_bm(bm_bronze, 0.644, 1.208, ARCH_Z0 + 0.028, ARCH_Z1 - 0.028, ys, ys + 0.016, bevel=0.0015, segments=1)

    for z_pane in (ARCH_Z1 - 0.042, ARCH_Z0 + 0.042):
        add_box_bm(bm_glass, 0.052, 0.616, z_pane - 0.004, z_pane + 0.004, 0.108, 3.132)
        add_box_bm(bm_glass, 0.644, 1.208, z_pane - 0.004, z_pane + 0.004, 0.108, 3.132)

    # Subtle Architectural Concealed Hairline LED Wash (`KidsArch_LED`)
    add_box_bm(bm_led, 0.055, SUITE_W - 0.03, ARCH_Z1 - 0.004, ARCH_Z1 + 0.008, 3.154, 3.164)
    add_box_bm(bm_led, 0.053, 0.060, ARCH_Z1 - 0.024, ARCH_Z1 - 0.014, 0.115, 3.125)
    add_box_bm(bm_led, 1.200, 1.207, ARCH_Z1 - 0.024, ARCH_Z1 - 0.014, 0.115, 3.125)
    add_box_bm(bm_led, SUITE_W - 0.028, SUITE_W - 0.020, ARCH_Z1 - 0.003, ARCH_Z1 + 0.008, 0.04, 3.155)

    for bm in (bm_wood, bm_bronze, bm_led, bm_glass):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    return (
        make_obj("KidsArch_TimberWall", bm_wood, col, smooth=False),
        make_obj("KidsArch_BronzeTrim", bm_bronze, col, smooth=True),
        make_obj("KidsArch_LED", bm_led, col, smooth=False),
        make_obj("KidsArch_GlassFrame", bm_glass, col, smooth=False),
    )


# ---------------------------------------------------------------------------
# 5. World-Scale UV0 + Mathematically Disjoint Non-Overlapping UV1 Atlas
# ---------------------------------------------------------------------------
def _remap_uv_layer_to_box(obj, layer_name, u0, u1, v0, v1):
    """Normalize an object's UV layer tightly into [u0..u1] x [v0..v1]."""
    uv_layer = obj.data.uv_layers[layer_name]
    us = [d.uv[0] for d in uv_layer.data]
    vs = [d.uv[1] for d in uv_layer.data]
    if not us:
        return
    min_u, max_u = min(us), max(us)
    min_v, max_v = min(vs), max(vs)
    du = max(max_u - min_u, 1e-6)
    dv = max(max_v - min_v, 1e-6)
    span_u = u1 - u0
    span_v = v1 - v0
    for d in uv_layer.data:
        nu = (d.uv[0] - min_u) / du
        nv = (d.uv[1] - min_v) / dv
        d.uv = (u0 + nu * span_u, v0 + nv * span_v)


def assign_uvs(all_objs, marble_obj, lobes_obj, ripples_obj):
    """Assign world-scaled planar UV0 (UVMap) + 100% disjoint non-overlapping UV1 (BakeUV):
    - KidsWall_ContourLobes : Smart-UV (angle_limit=76 deg) mapped strictly to TOP [0.008..0.992] x [0.405..0.992]
    - KidsWall_MarbleSlabs  : Smart-UV (angle_limit=66 deg) mapped strictly to BOTTOM-LEFT [0.008..0.475] x [0.008..0.393]
    - KidsWall_LowerRipples : ONE continuous unbroken planar island mapped strictly to BOTTOM-RIGHT [0.487..0.992] x [0.008..0.393]
    Guaranteed >10px separation between meshes, ZERO overlap, ZERO micro-island speckles!
    """
    for obj in all_objs:
        me = obj.data
        uv0 = me.uv_layers.new(name="UVMap")
        uv1 = me.uv_layers.new(name="BakeUV")
        me.uv_layers.active = uv0
        for poly in me.polygons:
            for li in poly.loop_indices:
                v = obj.matrix_world @ me.vertices[me.loops[li].vertex_index].co
                x, z_t, y = v.x, -v.y, v.z
                if "Arch" in obj.name:
                    uv0.data[li].uv = (x / 2.2, y / 2.2)
                else:
                    uv0.data[li].uv = (z_t / 2.8, y / 2.8)
                uv1.data[li].uv = (z_t, y)

    # Smart-UV Project MarbleSlabs & ContourLobes independently (each packs cleanly into [0..1]^2)
    for obj, ang_deg, margin in ((marble_obj, 66.0, 0.006), (lobes_obj, 76.0, 0.004)):
        bpy.ops.object.select_all(action="DESELECT")
        obj.data.uv_layers.active = obj.data.uv_layers["BakeUV"]
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(
            angle_limit=math.radians(ang_deg),
            island_margin=margin,
            area_weight=0.0,
            correct_aspect=True,
            scale_to_bounds=True,
        )
        bpy.ops.object.mode_set(mode="OBJECT")

    # Place each mesh strictly into its own mathematically disjoint UV1 atlas region!
    _remap_uv_layer_to_box(lobes_obj,   "BakeUV", 0.008, 0.992, 0.405, 0.992)
    _remap_uv_layer_to_box(marble_obj,  "BakeUV", 0.008, 0.475, 0.008, 0.393)
    _remap_uv_layer_to_box(ripples_obj, "BakeUV", 0.487, 0.992, 0.008, 0.393)

    for obj in all_objs:
        obj.data.uv_layers.active = obj.data.uv_layers["UVMap"]


# ---------------------------------------------------------------------------
# 6. High-Quality Cycles Path-Traced Baking (1024x1024, 48 samples, OIDN)
# ---------------------------------------------------------------------------
def configure_cycles(scene, samples=48, use_denoise=True):
    scene.render.engine = "CYCLES"
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "METAL"
        prefs.refresh_devices()
        gpu_found = False
        for d in prefs.devices:
            if d.type == "METAL":
                d.use = True
                gpu_found = True
            else:
                d.use = False
        scene.cycles.device = "GPU" if gpu_found else "CPU"
    except Exception:
        scene.cycles.device = "CPU"

    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.015
    scene.cycles.use_denoising = use_denoise
    if use_denoise and hasattr(scene.cycles, "denoiser"):
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 1
    scene.cycles.transmission_bounces = 1
    scene.cycles.transparent_max_bounces = 2


def add_bake_helpers(col):
    """Temporary room bounce enclosure + subtle concealed top ceiling-cove area wash."""
    helpers = []

    bm_room = bmesh.new()
    add_box_bm(bm_room, -0.05, SUITE_W, MAIN_Z0, MAIN_Z1, -0.04, 0.0)
    add_box_bm(bm_room, -0.05, SUITE_W, MAIN_Z0, MAIN_Z1, 3.165, 3.24)
    add_box_bm(bm_room, -0.05, SUITE_W, MAIN_Z1, MAIN_Z1 + 0.08, 0.0, 3.30)
    bmesh.ops.recalc_face_normals(bm_room, faces=bm_room.faces)
    room_obj = make_obj("_BakeHelper_RoomBounce", bm_room, col, smooth=False)

    mat_room = bpy.data.materials.new("_BakeHelperMat")
    mat_room.use_nodes = True
    bsdf = mat_room.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.45, 0.40, 0.35, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.92
    room_obj.data.materials.append(mat_room)
    helpers.append(room_obj)

    # Soft concealed downward ceiling-cove warm wash grazing top of Calacatta marble
    ld = bpy.data.lights.new("_BakeHelper_CeilWash", type="AREA")
    ld.shape = "RECTANGLE"
    ld.size = 4.60
    ld.size_y = 0.16
    ld.energy = 42.0
    ld.color = (1.0, 0.68, 0.28)
    ld.spread = math.radians(95.0)
    l_obj = bpy.data.objects.new("_BakeHelper_CeilWash", ld)
    l_obj.location = v3(0.22, 6.85, 3.15)
    l_obj.rotation_euler = mu.Euler((0.0, math.radians(-26.0), math.radians(90.0)), "XYZ")
    col.objects.link(l_obj)
    helpers.append(l_obj)

    return helpers


def bake_wall_maps(col, bake_targets, led_obj, arch_objs):
    """Bake 1024x1024 Cycles 2700K indirect grazing LED lightmap + crisp crevice AO on UV1."""
    scene = bpy.context.scene
    configure_cycles(scene, samples=64, use_denoise=True)
    scene.render.bake.margin = 6

    mat_wall = bpy.data.materials.new("BakeWallMat")
    mat_wall.use_nodes = True
    nt_w = mat_wall.node_tree
    bsdf = nt_w.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.94, 0.91, 0.87, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.86

    # Rich 2700K warm golden LED emitter powering Lobe 1's backlit spill & Lobe 2's vortex bowl!
    mat_led = bpy.data.materials.new("BakeLedMat")
    mat_led.use_nodes = True
    nt_l = mat_led.node_tree
    nt_l.nodes.clear()
    out_l = nt_l.nodes.new("ShaderNodeOutputMaterial")
    emis_l = nt_l.nodes.new("ShaderNodeEmission")
    emis_l.inputs["Color"].default_value = (1.0, 0.60, 0.20, 1.0)
    emis_l.inputs["Strength"].default_value = 105.0
    nt_l.links.new(emis_l.outputs["Emission"], out_l.inputs["Surface"])
    led_obj.data.materials.clear()
    led_obj.data.materials.append(mat_led)

    mat_arch_occ = bpy.data.materials.new("BakeArchOcc")
    mat_arch_occ.use_nodes = True
    bsdf_a = mat_arch_occ.node_tree.nodes.get("Principled BSDF")
    bsdf_a.inputs["Base Color"].default_value = (0.18, 0.12, 0.08, 1.0)
    bsdf_a.inputs["Roughness"].default_value = 0.80
    for ao in arch_objs:
        ao.data.materials.clear()
        ao.data.materials.append(mat_arch_occ)

    world = bpy.data.worlds.new("BakeWorld")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.0, 0.0, 0.0, 1.0)
    bg.inputs["Strength"].default_value = 0.0
    scene.world = world

    helpers = add_bake_helpers(col)

    glow_img = bpy.data.images.new("KidsWallGlow", 1024, 1024, alpha=False, float_buffer=True)
    ao_img = bpy.data.images.new("KidsWallAO", 1024, 1024, alpha=False, float_buffer=True)

    bpy.ops.object.select_all(action="DESELECT")
    for obj in bake_targets:
        obj.data.materials.clear()
        obj.data.materials.append(mat_wall)
        obj.data.uv_layers.active = obj.data.uv_layers["BakeUV"]
        obj.select_set(True)
    bpy.context.view_layer.objects.active = bake_targets[0]

    tex_node = nt_w.nodes.new("ShaderNodeTexImage")
    tex_node.image = glow_img
    nt_w.nodes.active = tex_node

    print("Baking Kids' Wall 2700K LED grazing illumination (1024x1024, 48 spp, OIDN)...")
    scene.cycles.bake_type = "DIFFUSE"
    scene.render.bake.use_pass_direct = True
    scene.render.bake.use_pass_indirect = True
    scene.render.bake.use_pass_color = False
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, margin=6)

    px = np.array(glow_img.pixels[:], dtype=np.float32).reshape(1024, 1024, 4)[::-1, :, :3]
    px = np.maximum(px, 0.0) * 1.48
    lum = 0.2126 * px[:, :, 0:1] + 0.7152 * px[:, :, 1:2] + 0.0722 * px[:, :, 2:3]
    px_tm = px / (1.0 + 0.48 * lum)
    px_tm = np.clip(px_tm, 0.0, 1.0)
    srgb = np.where(px_tm <= 0.0031308, px_tm * 12.92, 1.055 * (px_tm ** (1.0 / 2.4)) - 0.055)
    pil_glow = Image.fromarray(np.clip(srgb * 255.0, 0, 255).astype(np.uint8), "RGB")
    pil_glow = pil_glow.filter(ImageFilter.GaussianBlur(radius=1.05))
    pil_glow.save(OUT_GLOW, quality=94)
    print("Saved", OUT_GLOW, OUT_GLOW.stat().st_size, "bytes")

    # Crisp Short-Range Crevice AO via ShaderNodeAmbientOcclusion (distance = 0.20m)
    print("Baking Kids' Wall crisp crevice AO (1024x1024, 48 spp, distance=0.20m)...")
    led_obj.hide_render = True

    mat_ao = bpy.data.materials.new("BakeAOMat")
    mat_ao.use_nodes = True
    nt_a = mat_ao.node_tree
    nt_a.nodes.clear()
    out_a = nt_a.nodes.new("ShaderNodeOutputMaterial")
    emis_a = nt_a.nodes.new("ShaderNodeEmission")
    ao_node = nt_a.nodes.new("ShaderNodeAmbientOcclusion")
    ao_node.samples = 16
    ao_node.inputs["Distance"].default_value = 0.20
    gamma_a = nt_a.nodes.new("ShaderNodeGamma")
    gamma_a.inputs["Gamma"].default_value = 1.48
    nt_a.links.new(ao_node.outputs["AO"], gamma_a.inputs["Color"])
    nt_a.links.new(gamma_a.outputs["Color"], emis_a.inputs["Color"])
    nt_a.links.new(emis_a.outputs["Emission"], out_a.inputs["Surface"])

    tex_ao = nt_a.nodes.new("ShaderNodeTexImage")
    tex_ao.image = ao_img
    nt_a.nodes.active = tex_ao

    for obj in bake_targets:
        obj.data.materials.clear()
        obj.data.materials.append(mat_ao)

    scene.cycles.samples = 48
    bpy.ops.object.bake(type="EMIT", margin=6)

    px_ao = np.array(ao_img.pixels[:], dtype=np.float32).reshape(1024, 1024, 4)[::-1, :, :3]
    px_ao = np.clip(px_ao, 0.14, 1.0)
    pil_ao = Image.fromarray(np.clip(px_ao * 255.0, 0, 255).astype(np.uint8), "RGB")
    pil_ao = pil_ao.filter(ImageFilter.GaussianBlur(radius=0.35))
    pil_ao.save(OUT_AO, quality=94)
    print("Saved", OUT_AO, OUT_AO.stat().st_size, "bytes")

    led_obj.hide_render = False
    for h in helpers:
        bpy.data.objects.remove(h, do_unlink=True)
    for obj in bake_targets:
        obj.data.uv_layers.active = obj.data.uv_layers["UVMap"]


# ---------------------------------------------------------------------------
# 7. Export GLB (Clean geometry, UV0 + UV1, exact mesh names)
# ---------------------------------------------------------------------------
def export_glb(all_objs):
    for obj in all_objs:
        obj.data.uv_layers.active = obj.data.uv_layers["UVMap"]
    bpy.ops.object.select_all(action="DESELECT")
    for obj in all_objs:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(OUT_GLB),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="NONE",
        export_apply=True,
    )
    print("Exported", OUT_GLB, OUT_GLB.stat().st_size, "bytes")

    total_tris = 0
    for obj in all_objs:
        tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
        total_tris += tris
        print(f"  {obj.name:24s}: {tris:7d} tris")
    print(f"  {'TOTAL':24s}: {total_tris:7d} tris")


# ---------------------------------------------------------------------------
# 8. Multi-Angle Blender Cycles Studio Proof Verification (960x540, 24 spp)
# ---------------------------------------------------------------------------
def _make_tex_shader(name, img_path=None, base_color=(0.9, 0.87, 0.82, 1.0),
                     roughness=0.75, metallic=0.0, coat=0.0, uv_scale=1.0,
                     ao_path=None, ao_factor=0.75):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat

    color_out = None
    if img_path and Path(img_path).exists():
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(str(img_path), check_existing=True)
        uv = nt.nodes.new("ShaderNodeUVMap")
        uv.uv_map = "UVMap"
        mapping = nt.nodes.new("ShaderNodeMapping")
        mapping.inputs["Scale"].default_value = (uv_scale, uv_scale, 1.0)
        nt.links.new(uv.outputs["UV"], mapping.inputs["Vector"])
        nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
        color_out = tex.outputs["Color"]

    if ao_path and Path(ao_path).exists():
        tex_ao = nt.nodes.new("ShaderNodeTexImage")
        tex_ao.image = bpy.data.images.load(str(ao_path), check_existing=True)
        tex_ao.image.colorspace_settings.name = "Non-Color"
        uv1 = nt.nodes.new("ShaderNodeUVMap")
        uv1.uv_map = "BakeUV"
        nt.links.new(uv1.outputs["UV"], tex_ao.inputs["Vector"])

        mix_ao = nt.nodes.new("ShaderNodeMix")
        mix_ao.data_type = "RGBA"
        mix_ao.blend_type = "MULTIPLY"
        mix_ao.inputs["Factor"].default_value = ao_factor
        if color_out is not None:
            nt.links.new(color_out, mix_ao.inputs["A"])
        else:
            mix_ao.inputs["A"].default_value = base_color
        nt.links.new(tex_ao.outputs["Color"], mix_ao.inputs["B"])
        nt.links.new(mix_ao.outputs["Result"], bsdf.inputs["Base Color"])
    elif color_out is not None:
        nt.links.new(color_out, bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = base_color

    return mat


def render_studio_proofs(col, objs_dict, proof_dir):
    """Render 3 photographic Cycles studio proof views (960x540, 24 spp, OIDN)
    with realistic marble/walnut/plaster shaders, live 2700K grazing LED emitters,
    and raking East window daylight.
    """
    proof_dir = Path(proof_dir)
    proof_dir.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    configure_cycles(scene, samples=24, use_denoise=True)
    scene.render.resolution_x = 960
    scene.render.resolution_y = 540
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Punchy"
    except Exception:
        pass
    scene.view_settings.exposure = 0.05

    mat_marble = _make_tex_shader(
        "ProofMarble",
        img_path=TEX_DIR / "calacatta-marble.jpg",
        roughness=0.25,
        coat=0.22,
        uv_scale=1.35,
        ao_path=OUT_AO,
        ao_factor=0.45,
    )
    mat_contour = _make_tex_shader(
        "ProofContour",
        base_color=(0.74, 0.66, 0.56, 1.0),
        roughness=0.72,
        ao_path=OUT_AO,
        ao_factor=0.90,
    )
    mat_ripples = _make_tex_shader(
        "ProofRipples",
        base_color=(0.91, 0.88, 0.84, 1.0),
        roughness=0.76,
        ao_path=OUT_AO,
        ao_factor=0.88,
    )
    mat_walnut = _make_tex_shader(
        "ProofWalnut",
        img_path=TEX_DIR / "walnut-wood.jpg",
        roughness=0.56,
        uv_scale=1.6,
    )
    mat_bronze = _make_tex_shader(
        "ProofBronze",
        base_color=(0.13, 0.09, 0.06, 1.0),
        roughness=0.28,
        metallic=0.86,
    )

    mat_glass = bpy.data.materials.new("ProofSmokedGlass")
    mat_glass.use_nodes = True
    bsdf_g = mat_glass.node_tree.nodes.get("Principled BSDF")
    bsdf_g.inputs["Base Color"].default_value = (0.14, 0.12, 0.10, 1.0)
    bsdf_g.inputs["Roughness"].default_value = 0.08
    if "Alpha" in bsdf_g.inputs:
        bsdf_g.inputs["Alpha"].default_value = 0.36

    # Warm 2700K architectural LED emitters (rich amber-gold pouring onto marble & inside vortex bowl!)
    mat_led = bpy.data.materials.new("ProofLed")
    mat_led.use_nodes = True
    nt_l = mat_led.node_tree
    nt_l.nodes.clear()
    out_l = nt_l.nodes.new("ShaderNodeOutputMaterial")
    emis_l = nt_l.nodes.new("ShaderNodeEmission")
    emis_l.inputs["Color"].default_value = (1.0, 0.56, 0.16, 1.0)
    emis_l.inputs["Strength"].default_value = 135.0
    nt_l.links.new(emis_l.outputs["Emission"], out_l.inputs["Surface"])

    # Delicate slightly softer intensity on Arch hairline LEDs
    mat_arch_led = bpy.data.materials.new("ProofArchLed")
    mat_arch_led.use_nodes = True
    nt_al = mat_arch_led.node_tree
    nt_al.nodes.clear()
    out_al = nt_al.nodes.new("ShaderNodeOutputMaterial")
    emis_al = nt_al.nodes.new("ShaderNodeEmission")
    emis_al.inputs["Color"].default_value = (1.0, 0.66, 0.28, 1.0)
    emis_al.inputs["Strength"].default_value = 48.0
    nt_al.links.new(emis_al.outputs["Emission"], out_al.inputs["Surface"])

    mat_assign = {
        "KidsWall_MarbleSlabs": mat_marble,
        "KidsWall_ContourLobes": mat_contour,
        "KidsWall_LowerRipples": mat_ripples,
        "KidsWall_LEDStrips": mat_led,
        "KidsArch_TimberWall": mat_walnut,
        "KidsArch_BronzeTrim": mat_bronze,
        "KidsArch_LED": mat_arch_led,
        "KidsArch_GlassFrame": mat_glass,
    }
    for name, mat in mat_assign.items():
        obj = objs_dict[name]
        obj.data.materials.clear()
        obj.data.materials.append(mat)

    bm_fl = bmesh.new()
    add_box_bm(bm_fl, -0.05, SUITE_W, 0.0, MAIN_Z1, -0.04, 0.0)
    bmesh.ops.recalc_face_normals(bm_fl, faces=bm_fl.faces)
    fl_obj = make_obj("_ProofFloor", bm_fl, col, smooth=False)
    fl_mat = _make_tex_shader("ProofOak", img_path=TEX_DIR / "oak-floor.jpg", roughness=0.54, uv_scale=1.0)
    me_f = fl_obj.data
    uv_f = me_f.uv_layers.new(name="UVMap")
    for poly in me_f.polygons:
        for li in poly.loop_indices:
            co = me_f.vertices[me_f.loops[li].vertex_index].co
            uv_f.data[li].uv = (co.x / 2.4, -co.y / 2.4)
    fl_obj.data.materials.append(fl_mat)

    bm_cl = bmesh.new()
    add_box_bm(bm_cl, -0.05, SUITE_W, 0.0, MAIN_Z1, 3.165, 3.24)
    bmesh.ops.recalc_face_normals(bm_cl, faces=bm_cl.faces)
    cl_obj = make_obj("_ProofCeil", bm_cl, col, smooth=False)
    cl_obj.data.materials.append(_make_tex_shader("ProofCeilMat", base_color=(0.88, 0.85, 0.80, 1.0), roughness=0.88))

    bm_alc = bmesh.new()
    add_box_bm(bm_alc, 0.0, SUITE_W, 0.0, 0.08, 0.0, 3.25)
    bmesh.ops.recalc_face_normals(bm_alc, faces=bm_alc.faces)
    alc_obj = make_obj("_ProofAlcoveBack", bm_alc, col, smooth=False)
    alc_obj.data.materials.append(_make_tex_shader("ProofAlcoveMat", base_color=(0.45, 0.34, 0.24, 1.0), roughness=0.72))

    world = bpy.data.worlds.new("ProofWorld")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.30, 0.27, 0.24, 1.0)
    bg.inputs["Strength"].default_value = 0.18
    scene.world = world

    def add_area(name, loc, target, sx, sy, energy, color, spread_deg=110.0):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.shape = "RECTANGLE"
        ld.size = sx
        ld.size_y = sy
        ld.energy = energy
        ld.color = color
        ld.spread = math.radians(spread_deg)
        lo = bpy.data.objects.new(name, ld)
        lo.location = loc
        direction = target - loc
        lo.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        col.objects.link(lo)
        return lo

    # Balanced raking daylight from East window so 2700K golden coves sing dramatically!
    add_area("_ProofWinDay", v3(5.35, 7.60, 2.05), v3(0.0, 5.80, 1.40), 3.6, 2.4, 165.0, (1.0, 0.95, 0.88), 75.0)
    add_area("_ProofCeilWash", v3(0.24, 6.80, 3.12), v3(0.02, 6.80, 1.80), 4.4, 0.16, 36.0, (1.0, 0.66, 0.26), 95.0)
    add_area("_ProofAlcoveGlow", v3(2.85, 1.50, 2.40), v3(2.85, 0.10, 1.30), 2.4, 1.6, 145.0, (1.0, 0.80, 0.52), 120.0)

    cam_data = bpy.data.cameras.new("ProofCam")
    cam_data.sensor_width = 36.0
    cam_obj = bpy.data.objects.new("ProofCam", cam_data)
    col.objects.link(cam_obj)
    scene.camera = cam_obj

    views = [
        ("wall_hero_angle.png",      v3(3.95, 8.95, 1.38), v3(0.30, 5.80, 1.65), 22.0),
        ("wall_front_elevation.png", v3(4.50, 6.40, 1.65), v3(0.00, 6.40, 1.65), 24.0),
        ("wall_grazing_profile.png", v3(1.30, 8.80, 1.40), v3(0.10, 5.20, 1.70), 28.0),
    ]

    proof_paths = []
    for fname, pos, tgt, lens_mm in views:
        cam_data.lens = lens_mm
        cam_obj.location = pos
        cam_obj.rotation_euler = (tgt - pos).to_track_quat("-Z", "Y").to_euler()
        out_path = proof_dir / fname
        scene.render.filepath = str(out_path)
        print(f"Rendering studio proof {fname} ({lens_mm}mm)...")
        bpy.ops.render.render(write_still=True)
        proof_paths.append(out_path)

    return proof_paths


def main():
    parser = argparse.ArgumentParser(description="Build Kids' Feature Wall & Archway")
    parser.add_argument("--no-proof", action="store_true", help="Skip Cycles studio proof renders")
    parser.add_argument("--proof-dir", type=str, default=str(DEFAULT_PROOF_DIR), help="Proof output folder")
    args, _ = parser.parse_known_args()

    clear_scene()
    col = bpy.context.scene.collection

    marble = build_marble_slabs(col)
    lobes, led = build_contour_lobes(col)
    ripples = build_lower_ripples(col)
    arch_wood, arch_bronze, arch_led, arch_glass = build_arch_partition(col)

    all_objs = [marble, lobes, led, ripples, arch_wood, arch_bronze, arch_led, arch_glass]
    bake_targets = [marble, lobes, ripples]
    arch_objs = [arch_wood, arch_bronze, arch_led, arch_glass]

    assign_uvs(all_objs, marble, lobes, ripples)
    bake_wall_maps(col, bake_targets, led, arch_objs)
    export_glb(all_objs)

    if not args.no_proof:
        objs_dict = {o.name: o for o in all_objs}
        render_studio_proofs(col, objs_dict, args.proof_dir)


if __name__ == "__main__":
    main()
