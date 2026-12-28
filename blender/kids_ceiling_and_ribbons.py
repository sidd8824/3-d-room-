"""Blender 4.5 LTS: Build Kids' Sculptural Suite — Organic Kidney/Wave
Recessed Cove Ceiling with Contoured Pale-Oak Vault, Sculpted Twin Nested
Drums with Double-Profiled Mirror-Chrome Moldings, & Iconic Multi-Tier
Alcove Organic S-Curve Plaster Ribbon.

Coordinate convention:
- Three.js: +X East, +Y Up, +Z South (-Z North)
- Blender:  Vector((x, -z_three, y_up))  [pure +90 deg X rotation, right-handed]

Exports:
- src/kids/assets/kids-ceiling.glb
- src/kids/assets/kids-ceiling-cove.jpg (Cycles 1024x1024 48-spp 2700K indirect cove map on UV1)
- src/kids/assets/kids-ceiling-ao.jpg   (Cycles 1024x1024 48-spp crevice AO map on UV1)
"""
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
OUT_GLB = OUT_DIR / "kids-ceiling.glb"
OUT_COVE = OUT_DIR / "kids-ceiling-cove.jpg"
OUT_AO = OUT_DIR / "kids-ceiling-ao.jpg"

PROOF_DIR = Path(
    "/Users/siddharth/.t3/userdata/providers/antigravity/"
    "ac0a3dfd6dddb20962cecff6ee5fe65e19d3923be20e52c5ab52ff877f7e4c32/"
    "antigravity-acp/brain/dd6717b0-88a0-4f4e-a8f5-292b725325ae/scratch/proofs"
)

SUITE_W = 5.60
SUITE_D = 9.20
MAIN_Z0, MAIN_Z1 = 3.62, 9.20
ALCOVE_Z0, ALCOVE_Z1 = 0.00, 3.38
ARCH_Z0, ARCH_Z1 = 3.38, 3.62
ARCH_X0, ARCH_X1 = 1.40, 4.35
ARCH_TOP_Y = 3.08
ARCH_R = 0.68

# Twin drum master coordinates (Three.js X, Z_three)
OUTER_CX, OUTER_CZ = 2.62, 6.18
OUTER_RX, OUTER_RZ = 1.46, 1.84
INNER_CX, INNER_CZ = 2.92, 5.55
INNER_R = 0.78

# Mirror safety center (union of layout.js (2.75, 1.52, R=0.62+halo) & prompt note)
MIRROR_CX, MIRROR_CY, MIRROR_R = 2.75, 1.52, 0.62


def v3(x, z_three, y_up):
    return mu.Vector((x, -z_three, y_up))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_obj(name, bm, col, split_sharp_deg=None):
    if split_sharp_deg is not None:
        thresh = math.radians(split_sharp_deg)
        bm.normal_update()
        sharp_edges = [
            e for e in bm.edges
            if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > thresh
        ]
        if sharp_edges:
            bmesh.ops.split_edges(bm, edges=sharp_edges)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    return obj


def add_oriented_quad(bm, v0, v1, v2, v3p, ref_normal):
    """Create a quad guaranteed to face ref_normal (Blender space)."""
    e1 = v1.co - v0.co
    e2 = v3p.co - v0.co
    n = e1.cross(e2)
    if n.length_squared < 1e-14:
        e1 = v2.co - v1.co
        e2 = v0.co - v1.co
        n = e1.cross(e2)
    try:
        if n.dot(ref_normal) < 0.0:
            return bm.faces.new((v0, v3p, v2, v1))
        return bm.faces.new((v0, v1, v2, v3p))
    except ValueError:
        return None


def add_oriented_tri(bm, v0, v1, v2, ref_normal):
    n = (v1.co - v0.co).cross(v2.co - v0.co)
    try:
        if n.dot(ref_normal) < 0.0:
            return bm.faces.new((v0, v2, v1))
        return bm.faces.new((v0, v1, v2))
    except ValueError:
        return None


# ---------------------------------------------------------------------------
# 2D / 1D Spline & Curve Utilities
# ---------------------------------------------------------------------------

def eval_catmull_rom_closed(ctrl, n_out=160, alpha=0.5):
    """Closed centripetal Catmull-Rom spline uniformly resampled by arc length."""
    m = len(ctrl)
    dense = []
    sub = 24
    for i in range(m):
        p0 = ctrl[(i - 1) % m]
        p1 = ctrl[i]
        p2 = ctrl[(i + 1) % m]
        p3 = ctrl[(i + 2) % m]

        def tj(ti, pa, pb):
            d = math.hypot(pb[0] - pa[0], pb[1] - pa[1])
            return ti + max(1e-4, d) ** alpha

        t0 = 0.0
        t1 = tj(t0, p0, p1)
        t2 = tj(t1, p1, p2)
        t3 = tj(t2, p2, p3)
        for s in range(sub):
            t = t1 + (t2 - t1) * (s / sub)

            def lerp2(pa, pb, ta, tb):
                w = (t - ta) / max(1e-8, tb - ta)
                return (pa[0] * (1.0 - w) + pb[0] * w, pa[1] * (1.0 - w) + pb[1] * w)

            a1 = lerp2(p0, p1, t0, t1)
            a2 = lerp2(p1, p2, t1, t2)
            a3 = lerp2(p2, p3, t2, t3)
            b1 = lerp2(a1, a2, t0, t2)
            b2 = lerp2(a2, a3, t1, t3)
            c = lerp2(b1, b2, t1, t2)
            dense.append(c)

    cum = [0.0]
    nd = len(dense)
    for i in range(nd):
        pa = dense[i]
        pb = dense[(i + 1) % nd]
        cum.append(cum[-1] + math.hypot(pb[0] - pa[0], pb[1] - pa[1]))
    total = cum[-1]
    out = []
    idx = 0
    for k in range(n_out):
        target = (k / n_out) * total
        while idx < nd - 1 and cum[idx + 1] < target:
            idx += 1
        seg = max(1e-8, cum[idx + 1] - cum[idx])
        f = (target - cum[idx]) / seg
        pa = dense[idx]
        pb = dense[(idx + 1) % nd]
        out.append((pa[0] + (pb[0] - pa[0]) * f, pa[1] + (pb[1] - pa[1]) * f))
    return out


def eval_catmull_rom_open_1d(samples, u_vals):
    """Smooth C1 cubic Hermite interpolation on sorted (u, val) keyframes."""
    xs = [p[0] for p in samples]
    ys = [p[1] for p in samples]
    n = len(samples)
    m = [0.0] * n
    for i in range(n):
        if i == 0:
            m[i] = (ys[1] - ys[0]) / max(1e-6, xs[1] - xs[0])
        elif i == n - 1:
            m[i] = (ys[-1] - ys[-2]) / max(1e-6, xs[-1] - xs[-2])
        else:
            d0 = (ys[i] - ys[i - 1]) / max(1e-6, xs[i] - xs[i - 1])
            d1 = (ys[i + 1] - ys[i]) / max(1e-6, xs[i + 1] - xs[i])
            m[i] = 0.5 * (d0 + d1)

    res = []
    for u in u_vals:
        u = max(xs[0], min(xs[-1], u))
        seg = 0
        for i in range(n - 1):
            if xs[i] <= u <= xs[i + 1]:
                seg = i
                break
        h = max(1e-6, xs[seg + 1] - xs[seg])
        t = (u - xs[seg]) / h
        t2 = t * t
        t3 = t2 * t
        val = (
            (2 * t3 - 3 * t2 + 1) * ys[seg]
            + (t3 - 2 * t2 + t) * h * m[seg]
            + (-2 * t3 + 3 * t2) * ys[seg + 1]
            + (t3 - t2) * h * m[seg + 1]
        )
        res.append(val)
    return res


def poly_signed_area(pts):
    n = len(pts)
    s = 0.0
    for i in range(n):
        x0, z0 = pts[i]
        x1, z1 = pts[(i + 1) % n]
        s += x0 * z1 - x1 * z0
    return 0.5 * s


def curve_outward_normals(pts):
    """Outward unit 2D normals in (X, Z_three) for a closed loop."""
    n = len(pts)
    ccw = poly_signed_area(pts) > 0.0
    norms = []
    for i in range(n):
        p_prev = pts[(i - 1) % n]
        p_next = pts[(i + 1) % n]
        tx = p_next[0] - p_prev[0]
        tz = p_next[1] - p_prev[1]
        l = max(1e-8, math.hypot(tx, tz))
        tx, tz = tx / l, tz / l
        if ccw:
            norms.append((tz, -tx))
        else:
            norms.append((-tz, tx))
    return norms


def smooth_closed_curve(pts, iters=2, weight=0.25):
    cur = list(pts)
    n = len(cur)
    for _ in range(iters):
        nxt = []
        for i in range(n):
            p0 = cur[(i - 1) % n]
            p1 = cur[i]
            p2 = cur[(i + 1) % n]
            mx = 0.5 * (p0[0] + p2[0])
            mz = 0.5 * (p0[1] + p2[1])
            nxt.append((p1[0] * (1.0 - weight) + mx * weight, p1[1] * (1.0 - weight) + mz * weight))
        cur = nxt
    return cur


def offset_closed_curve(pts, norms, dist, clamp_bounds=None, smooth_iters=0):
    out = []
    for (x, z), (nx, nz) in zip(pts, norms):
        ox, oz = x + nx * dist, z + nz * dist
        if clamp_bounds is not None:
            x0, x1, z0, z1 = clamp_bounds
            ox = max(x0, min(x1, ox))
            oz = max(z0, min(z1, oz))
        out.append((ox, oz))
    if smooth_iters > 0:
        out = smooth_closed_curve(out, iters=smooth_iters, weight=0.28)
    return out


def ray_to_poly_dist(ox, oz, dx, dz, poly):
    best = 1e9
    m = len(poly)
    for k in range(m):
        x1, z1 = poly[k]
        x2, z2 = poly[(k + 1) % m]
        ex, ez = x2 - x1, z2 - z1
        denom = dx * ez - dz * ex
        if abs(denom) < 1e-10:
            continue
        qx, qz = x1 - ox, z1 - oz
        t = (qx * ez - qz * ex) / denom
        u = (qx * dz - qz * dx) / denom
        if t > 0.0 and -1e-5 <= u <= 1.0 + 1e-5:
            if t < best:
                best = t
    return best


def ellipse_pt_and_normal(cx, cz, rx, rz, ang):
    ca, sa = math.cos(ang), math.sin(ang)
    px = cx + ca * rx
    pz = cz + sa * rz
    nx, nz = ca / rx, sa / rz
    l = math.hypot(nx, nz)
    return px, pz, nx / l, nz / l


def ray_to_ellipse_dist(ox, oz, dx, dz, cx, cz, rx, rz):
    ux, uz = ox - cx, oz - cz
    a = (dx / rx) ** 2 + (dz / rz) ** 2
    b = 2.0 * ((ux * dx) / (rx * rx) + (uz * dz) / (rz * rz))
    c = (ux / rx) ** 2 + (uz / rz) ** 2 - 1.0
    disc = max(0.0, b * b - 4.0 * a * c)
    return (-b + math.sqrt(disc)) / (2.0 * a)


# ---------------------------------------------------------------------------
# 1. Organic Kidney/Wave Recessed Ceiling Bulkhead + Cove LED + Wood Vault
# ---------------------------------------------------------------------------

def kidney_aperture_curve(n=160):
    """Sweeping organic kidney/wave cutout matching reference ceiling geometry:
    - Graceful rounded U-bend right above the walnut archway (Z ~ 3.90)
    - Wide sweeping East lobe exposing generous pale blond-oak contoured vault alongside drapes
    - Iconic organic West inward S-wave pinch near the upper contour wall crater before flaring
      out toward the South-West foreground lobe!
    Ordered CCW in (X, Z_three).
    """
    ctrl = [
        # North U-bend sweeping cleanly over archway
        (2.02, 3.98),
        (2.96, 3.89),
        (3.96, 4.04),
        # East wide sweep exposing pale blond-oak contoured ceiling vault
        (4.76, 4.50),
        (5.12, 5.42),
        (5.18, 6.52),
        (5.00, 7.64),
        # South sweep behind hero camera
        (4.40, 8.46),
        (3.30, 8.70),
        (2.02, 8.60),
        # West organic kidney wave: wide foreground lobe + graceful inward S-pinch above crater
        (1.02, 8.10),
        (0.72, 7.16),
        (0.95, 6.12),
        (1.14, 5.14),
        (1.42, 4.34),
    ]
    pts = eval_catmull_rom_closed(ctrl, n_out=n, alpha=0.5)
    if poly_signed_area(pts) < 0.0:
        pts.reverse()
    return pts


def project_to_rect(cx, cz, x, z, rx0, rx1, rz0, rz1):
    dx, dz = x - cx, z - cz
    tx = (rx1 - cx) / dx if dx > 1e-6 else ((rx0 - cx) / dx if dx < -1e-6 else 1e9)
    tz = (rz1 - cz) / dz if dz > 1e-6 else ((rz0 - cz) / dz if dz < -1e-6 else 1e9)
    t = min(tx, tz)
    return (cx + dx * t, cz + dz * t)


def build_main_bulkhead_and_vault(col):
    """Build:
    - KidsCeil_Bulkhead: matte warm-white plaster soffit (Y=3.16), 8mm rounded lip bevel,
      deep overhanging curved cove riser (Y=3.16 -> 3.40), sealed alcove ceiling soffit (Y=3.24)
    - KidsCeil_WoodVault: monolithic non-overlapping pale blond-oak ceiling vault (Y=3.40) with
      4 subtle 3D stepped organic topographic curved contour reliefs (6mm drop each, zero overlaps!)
    - KidsCeil_LED: continuous warm 2700K indirect cove LED channel tucked inside overhang shelf
    """
    bm_bulk = bmesh.new()
    bm_wood = bmesh.new()
    bm_led = bmesh.new()

    n = 160
    c0 = kidney_aperture_curve(n)
    norms = curve_outward_normals(c0)
    cx, cz = 2.82, 6.22

    outer = [project_to_rect(cx, cz, x, z, -0.08, SUITE_W + 0.08, MAIN_Z0 - 0.04, SUITE_D + 0.08) for x, z in c0]
    mid_soffit = [((ox + ix) * 0.5, (oz + iz) * 0.5) for (ox, oz), (ix, iz) in zip(outer, c0)]
    cove_clamp = (0.06, SUITE_W - 0.06, MAIN_Z0 + 0.04, SUITE_D - 0.06)

    y_bot = 3.160
    y_shelf = 3.204
    y_top = 3.400
    down_n = mu.Vector((0.0, 0.0, -1.0))

    cove_steps = [
        (outer, y_bot),
        (mid_soffit, y_bot),
        (c0, y_bot),
        # 8mm crisp rounded lip bevel (4 smooth arc steps curving up into cove)
        (offset_closed_curve(c0, norms, 0.0030, cove_clamp), y_bot + 0.0012),
        (offset_closed_curve(c0, norms, 0.0062, cove_clamp), y_bot + 0.0038),
        (offset_closed_curve(c0, norms, 0.0080, cove_clamp), y_bot + 0.0080),
        # Crisp vertical inner lip fascia rising to overhanging cove trough shelf
        (offset_closed_curve(c0, norms, 0.0080, cove_clamp), y_shelf),
        # Overhanging horizontal cove trough shelf (conceals LED channel!)
        (offset_closed_curve(c0, norms, 0.080, cove_clamp, smooth_iters=1), y_shelf),
        (offset_closed_curve(c0, norms, 0.165, cove_clamp, smooth_iters=2), y_shelf),
        # Deep gracefully coved vertical plaster riser (Y=3.204 -> 3.400) catching blazing golden wash!
        (offset_closed_curve(c0, norms, 0.165, cove_clamp, smooth_iters=2), 3.246),
        (offset_closed_curve(c0, norms, 0.155, cove_clamp, smooth_iters=2), 3.294),
        (offset_closed_curve(c0, norms, 0.136, cove_clamp, smooth_iters=2), 3.340),
        (offset_closed_curve(c0, norms, 0.112, cove_clamp, smooth_iters=2), 3.376),
        (offset_closed_curve(c0, norms, 0.084, cove_clamp, smooth_iters=2), y_top),
    ]

    bulk_rings = [[bm_bulk.verts.new(v3(x, z, yh)) for x, z in pts_2d] for pts_2d, yh in cove_steps]
    for k in range(len(bulk_rings) - 1):
        ra, rb = bulk_rings[k], bulk_rings[k + 1]
        for i in range(n):
            j = (i + 1) % n
            nx, nz = norms[i]
            inward_b = mu.Vector((-nx, nz, 0.0))
            if k <= 1:
                ref_n = down_n
            elif k <= 4:
                frac = (k - 1) / 3.5
                ref_n = (down_n * (1.0 - frac) + inward_b * frac).normalized()
            elif k == 5:
                ref_n = inward_b
            elif k in (6, 7):
                ref_n = mu.Vector((0.0, 0.0, 1.0))
            else:
                frac = (k - 8) / max(1, len(bulk_rings) - 9)
                ref_n = (inward_b * (1.0 - 0.38 * frac) + down_n * (0.38 * frac)).normalized()
            add_oriented_quad(bm_bulk, ra[i], ra[j], rb[j], rb[i], ref_n)

    # Continuous warm 2700K golden LED channel tucked inside overhanging cove trough shelf
    led_in = offset_closed_curve(c0, norms, 0.038, cove_clamp, smooth_iters=1)
    led_out = offset_closed_curve(c0, norms, 0.095, cove_clamp, smooth_iters=1)
    r_led_a = [bm_led.verts.new(v3(x, z, y_shelf + 0.008)) for x, z in led_in]
    r_led_b = [bm_led.verts.new(v3(x, z, y_shelf + 0.024)) for x, z in led_out]
    r_led_c = [bm_led.verts.new(v3(x, z, y_shelf + 0.004)) for x, z in led_out]
    for i in range(n):
        j = (i + 1) % n
        nx, nz = norms[i]
        out_up = mu.Vector((nx * 0.48, -nz * 0.48, 0.88)).normalized()
        in_up = mu.Vector((-nx * 0.52, nz * 0.52, 0.85)).normalized()
        add_oriented_quad(bm_led, r_led_a[i], r_led_a[j], r_led_b[j], r_led_b[i], out_up)
        add_oriented_quad(bm_led, r_led_c[i], r_led_c[j], r_led_a[j], r_led_a[i], in_up)

    # Sealed flat alcove ceiling soffit at Y = 3.24 spanning X in [-0.08, 5.68], Z in [-0.08, 3.66]
    nx_g, nz_g = 32, 20
    ax0, ax1 = -0.08, SUITE_W + 0.08
    az0, az1 = -0.08, MAIN_Z0 + 0.04
    grid_v = []
    for ix in range(nx_g + 1):
        gx = ax0 + (ax1 - ax0) * (ix / nx_g)
        grid_v.append([bm_bulk.verts.new(v3(gx, az0 + (az1 - az0) * (iz / nz_g), 3.24)) for iz in range(nz_g + 1)])
    for ix in range(nx_g):
        for iz in range(nz_g):
            add_oriented_quad(
                bm_bulk,
                grid_v[ix][iz], grid_v[ix + 1][iz],
                grid_v[ix + 1][iz + 1], grid_v[ix][iz + 1],
                down_n,
            )

    # Hidden vertical transition seal inside archway header (Z=3.58) closing 8cm ceiling step
    sv0 = bm_bulk.verts.new(v3(-0.08, MAIN_Z0 - 0.04, y_bot))
    sv1 = bm_bulk.verts.new(v3(SUITE_W + 0.08, MAIN_Z0 - 0.04, y_bot))
    sv2 = bm_bulk.verts.new(v3(SUITE_W + 0.08, MAIN_Z0 - 0.04, 3.24))
    sv3 = bm_bulk.verts.new(v3(-0.08, MAIN_Z0 - 0.04, 3.24))
    add_oriented_quad(bm_bulk, sv0, sv1, sv2, sv3, mu.Vector((0.0, -1.0, 0.0)))

    # -----------------------------------------------------------------------
    # KidsCeil_WoodVault: Single-sheet monolithic stepped organic topographic
    # pale blond-oak ceiling vault (Y = 3.400 -> 3.376, 4 delicate 6mm steps!)
    # ZERO hidden overlapping faces -> pristine AO & crisp UV1 texel density!
    # -----------------------------------------------------------------------
    vault_outer = offset_closed_curve(c0, norms, 0.170, cove_clamp, smooth_iters=2)
    # Parameterize rays radially from outer drum center (OUTER_CX, OUTER_CZ) from the drum top
    # collar (r_drum) out to the cove wall top (r_vault), placing 4 crisp 6mm organic contoured steps
    # cleanly across the visible recessed oak ceiling band!
    n_v = 160
    # Radial profile fractions f in [0..1] from drum top rim (f=0) out to outer cove cap (f=1)
    # 4 delicate 6mm crisp-chamfered contour steps curving organically across the pale blond-oak vault!
    v_fracs = [0.00, 0.175, 0.181, 0.395, 0.401, 0.615, 0.621, 0.815, 0.821, 0.94, 1.00]
    v_ys = [3.376, 3.376, 3.382, 3.382, 3.388, 3.388, 3.394, 3.394, 3.400, 3.400, 3.400]

    v_rings = [[] for _ in v_fracs]
    # Also cap cleanly inside the drum top (1 ring inside drum rim at Y=3.376) so vault is 100% sealed!
    v_cap_in = []
    for i in range(n_v):
        ang = (i / n_v) * math.tau
        dx, dz = math.cos(ang), math.sin(ang)
        r_drum = ray_to_ellipse_dist(
            OUTER_CX, OUTER_CZ, dx, dz,
            OUTER_CX, OUTER_CZ, OUTER_RX + 0.008, OUTER_RZ + 0.008,
        )
        r_edge = ray_to_poly_dist(OUTER_CX, OUTER_CZ, dx, dz, vault_outer)
        span = max(0.22, r_edge - r_drum)
        # Subtle organic topographic wave modulation across the wide visible right oak vault
        wave = 0.048 * math.sin(2.0 * ang - 0.5) + 0.025 * math.cos(3.0 * ang + 0.7)

        v_cap_in.append(bm_wood.verts.new(v3(
            OUTER_CX + dx * (r_drum * 0.88),
            OUTER_CZ + dz * (r_drum * 0.88),
            v_ys[0],
        )))
        for fi, (f, yh) in enumerate(zip(v_fracs, v_ys)):
            if 0 < fi < len(v_fracs) - 2:
                ff = max(0.03, min(0.92, f + wave * math.sin(f * math.pi)))
            else:
                ff = f
            r_cur = r_drum + span * ff
            v_rings[fi].append(bm_wood.verts.new(v3(OUTER_CX + dx * r_cur, OUTER_CZ + dz * r_cur, yh)))

    # Connect inner seal cap (inside drum footprint, invisible from below but prevents any light leak)
    v_ctr = bm_wood.verts.new(v3(OUTER_CX, OUTER_CZ, v_ys[0]))
    for i in range(n_v):
        j = (i + 1) % n_v
        add_oriented_tri(bm_wood, v_ctr, v_cap_in[i], v_cap_in[j], down_n)
        add_oriented_quad(bm_wood, v_cap_in[i], v_cap_in[j], v_rings[0][j], v_rings[0][i], down_n)

    # Connect all monolithic stepped topographic vault rings
    for fi in range(len(v_fracs) - 1):
        ra, rb = v_rings[fi], v_rings[fi + 1]
        is_step = abs(v_ys[fi + 1] - v_ys[fi]) > 1e-4
        for i in range(n_v):
            j = (i + 1) % n_v
            if is_step:
                ang = (i / n_v) * math.tau
                out_r = mu.Vector((math.cos(ang), -math.sin(ang), 0.0))
                ref_n = (out_r * 0.65 + down_n * 0.75).normalized()
            else:
                ref_n = down_n
            add_oriented_quad(bm_wood, ra[i], ra[j], rb[j], rb[i], ref_n)

    return (
        make_obj("KidsCeil_Bulkhead", bm_bulk, col, split_sharp_deg=50.0),
        make_obj("KidsCeil_WoodVault", bm_wood, col, split_sharp_deg=42.0),
        make_obj("KidsCeil_LED", bm_led, col),
    )


# ---------------------------------------------------------------------------
# 2. Sculpted Suspended Outer Oval Drum & Offset Inner Circular Drum
#    with Double-Profiled Mirror-Chrome Moldings
# ---------------------------------------------------------------------------

def build_chrome_molding_ring(bm, cx, cz, rx, rz, y_bot, profile, n=144):
    """Closed watertight double-profiled mirror-chrome architectural molding ring."""
    m = len(profile)
    p_cx = sum(p[0] for p in profile) / m
    p_cy = sum(p[1] for p in profile) / m

    rings = []
    out_norms_2d = []
    for i in range(n):
        ang = (i / n) * math.tau
        px, pz, nx, nz = ellipse_pt_and_normal(cx, cz, rx, rz, ang)
        out_norms_2d.append((nx, nz))
        rings.append([bm.verts.new(v3(px + nx * dr, pz + nz * dr, y_bot + dy)) for dr, dy in profile])

    for i in range(n):
        j = (i + 1) % n
        nx, nz = out_norms_2d[i]
        rad_b = mu.Vector((nx, -nz, 0.0))
        up_b = mu.Vector((0.0, 0.0, 1.0))
        for k in range(m):
            kn = (k + 1) % m
            dr0, dy0 = profile[k]
            dr1, dy1 = profile[kn]
            sr, sy = dr1 - dr0, dy1 - dy0
            mr, my = 0.5 * (dr0 + dr1) - p_cx, 0.5 * (dy0 + dy1) - p_cy
            nr, ny = sy, -sr
            if nr * mr + ny * my < 0.0:
                nr, ny = -nr, -ny
            ref_n = rad_b * nr + up_b * ny
            if ref_n.length_squared < 1e-12:
                ref_n = rad_b
            else:
                ref_n.normalize()
            add_oriented_quad(bm, rings[i][k], rings[j][k], rings[j][kn], rings[i][kn], ref_n)


def build_nested_drums(col):
    """Build:
    - KidsCeil_OuterDrum: deep sculpted outer drum skirt (Y=3.40 -> 3.13, 27cm depth!),
      boldly contoured pale-oak/travertine recessed inner underside with 4 crisp 9mm curved
      topographic stepped bands wrapping asymmetrically around the inner drum, and a crisp
      deep recessed dark shadow-reveal circular pocket!
    - KidsCeil_OuterMetalRim: 4.8cm tall bold double-profiled mirror-polished chrome band
    - KidsCeil_InnerDrum: offset circular drum dropping to Y=3.06m with dark recessed shadow-gap
      neck and smooth flat-matte warm-white plaster center (NOT glowing!)
    - KidsCeil_InnerMetalRim: 4.5cm tall razor-crisp double-stepped mirror-polished chrome ring
    """
    bm_od = bmesh.new()
    bm_or = bmesh.new()
    bm_id = bmesh.new()
    bm_ir = bmesh.new()

    down_n = mu.Vector((0.0, 0.0, -1.0))

    # --- 1. Outer Oval Drum Deep Sculpted Skirt (Y = 3.405 -> 3.175, 27.5cm total drop to 3.128) ---
    n_out = 144
    y_outer_bot = 3.128
    # Sculpted curved drum collar dropping boldly from the oak vault down to the chrome bezel
    skirt_profile = [
        (0.012, 3.405),  # tucked cleanly into ceiling vault
        (0.012, 3.388),  # 1.7cm crisp ceiling junction shadow-reveal groove
        (0.056, 3.380),  # bold sculptural upper drum flare!
        (0.052, 3.342),
        (0.044, 3.296),
        (0.034, 3.248),
        (0.023, 3.204),
        (0.014, 3.174),  # seats flush into outer chrome crown
        (-0.014, 3.174),  # inner return shelf
    ]
    sk_rings = []
    sk_norms = []
    for i in range(n_out):
        ang = (i / n_out) * math.tau
        px, pz, nx, nz = ellipse_pt_and_normal(OUTER_CX, OUTER_CZ, OUTER_RX, OUTER_RZ, ang)
        sk_norms.append((nx, nz))
        sk_rings.append([bm_od.verts.new(v3(px + nx * dr, pz + nz * dr, yh)) for dr, yh in skirt_profile])

    for i in range(n_out):
        j = (i + 1) % n_out
        nx, nz = sk_norms[i]
        out_b = mu.Vector((nx, -nz, 0.0))
        for k in range(len(skirt_profile) - 1):
            if k == 1:
                ref_n = (out_b * 0.4 + mu.Vector((0.0, 0.0, 0.9))).normalized()
            elif k == len(skirt_profile) - 2:
                ref_n = down_n
            else:
                ref_n = out_b
            add_oriented_quad(bm_od, sk_rings[i][k], sk_rings[j][k], sk_rings[j][k + 1], sk_rings[i][k + 1], ref_n)

    # --- 2. Outer Drum Contoured Recessed Underside + Deep Dark Circular Shadow-Reveal Pocket ---
    # Eccentric polar quad mesh centered at (INNER_CX, INNER_CZ) spanning from the crisp
    # recessed circular shadow pocket out to the outer oval bezel, featuring 4 unmistakable
    # 9mm architectural curved stepped topographic ledges curving around the inner drum!
    n_pol = 128
    r_pocket = INNER_R + 0.040  # Crisp 10mm dark shadow reveal gap around inner chrome outer edge (0.810)
    y_under_base = 3.148        # Lowest inner terrace around inner drum pocket
    y_pocket_top = 3.212        # Deep 6.4cm dark shadow reveal pocket!

    # 4 crisp 9mm architectural stepped topographic contours rising gracefully outward across the bowl!
    # Tight 0.6% chamfer width creates razor-crisp architectural shadow & highlight contour lines!
    fracs = [0.00, 0.14, 0.225, 0.231, 0.425, 0.431, 0.625, 0.631, 0.805, 0.811, 0.95, 1.00]
    step_rises = [0.000, 0.000, 0.000, 0.009, 0.009, 0.018, 0.018, 0.027, 0.027, 0.036, 0.036, 0.036]

    pocket_top_ring = []
    pocket_in_ring = []
    under_rings = [[] for _ in fracs]

    for i in range(n_pol):
        ang = (i / n_pol) * math.tau
        dx, dz = math.cos(ang), math.sin(ang)
        r_max = ray_to_ellipse_dist(
            INNER_CX, INNER_CZ, dx, dz,
            OUTER_CX, OUTER_CZ, OUTER_RX - 0.010, OUTER_RZ - 0.010,
        )
        px_p, pz_p = INNER_CX + dx * r_pocket, INNER_CZ + dz * r_pocket
        px_in, pz_in = INNER_CX + dx * (INNER_R - 0.05), INNER_CZ + dz * (INNER_R - 0.05)
        pocket_in_ring.append(bm_od.verts.new(v3(px_in, pz_in, y_pocket_top)))
        pocket_top_ring.append(bm_od.verts.new(v3(px_p, pz_p, y_pocket_top)))

        span = max(0.18, r_max - r_pocket)
        w_mod = 0.052 * math.sin(2.0 * ang + 0.65) + 0.028 * math.cos(3.0 * ang - 0.45)
        # Express bold 9mm steps across the generous South-West moon & sleek softer steps on tight arch-right
        step_scale = min(1.0, max(0.45, (span - 0.14) / 0.75))

        for fi, (f, dy_step) in enumerate(zip(fracs, step_rises)):
            if 0 < fi < len(fracs) - 1:
                ff = max(0.02, min(0.97, f + w_mod * math.sin(f * math.pi)))
            else:
                ff = f
            r_cur = r_pocket + span * ff
            yh = y_under_base + dy_step * step_scale
            under_rings[fi].append(bm_od.verts.new(v3(INNER_CX + dx * r_cur, INNER_CZ + dz * r_cur, yh)))

    for i in range(n_pol):
        j = (i + 1) % n_pol
        ang = (i / n_pol) * math.tau
        in_rad = mu.Vector((-math.cos(ang), math.sin(ang), 0.0))
        add_oriented_quad(bm_od, pocket_in_ring[i], pocket_in_ring[j], pocket_top_ring[j], pocket_top_ring[i], down_n)
        add_oriented_quad(bm_od, pocket_top_ring[i], pocket_top_ring[j], under_rings[0][j], under_rings[0][i], in_rad)

    for fi in range(len(fracs) - 1):
        ra, rb = under_rings[fi], under_rings[fi + 1]
        is_step = abs(step_rises[fi + 1] - step_rises[fi]) > 1e-4
        for i in range(n_pol):
            j = (i + 1) % n_pol
            if is_step:
                ang = (i / n_pol) * math.tau
                out_rad = mu.Vector((math.cos(ang), -math.sin(ang), 0.0))
                ref_n = (out_rad * 0.72 + down_n * 0.68).normalized()
            else:
                ref_n = down_n
            add_oriented_quad(bm_od, ra[i], ra[j], rb[j], rb[i], ref_n)

    # --- 3. Outer Bold Double-Profiled Mirror-Chrome Molding Band (4.8cm tall) ---
    outer_chrome_profile = [
        (-0.015, 0.056),  # inner wall rising cleanly to meet contoured underside bowl
        (-0.015, 0.012),  # crisp inner vertical chrome bezel
        (-0.010, 0.002),  # inner lower chamfer
        (-0.002, 0.000),  # bottom inner edge
        ( 0.016, 0.000),  # crisp flat bottom mirror band
        ( 0.028, 0.004),  # lower outer fillet
        ( 0.038, 0.013),  # lower bold mirror chrome belly (bright!)
        ( 0.038, 0.021),  # lower band shoulder
        ( 0.026, 0.023),  # deep crisp dark mid-band architectural V-groove!
        ( 0.026, 0.029),  # top of mid-band groove
        ( 0.042, 0.032),  # upper proud chrome collar ridge!
        ( 0.044, 0.041),  # upper mirror collar face
        ( 0.032, 0.047),  # upper crown bevel
        ( 0.012, 0.048),  # crown top seating flush under drum skirt
        (-0.008, 0.048),  # inner top return
    ]
    build_chrome_molding_ring(
        bm_or, OUTER_CX, OUTER_CZ, OUTER_RX, OUTER_RZ,
        y_bot=y_outer_bot, profile=outer_chrome_profile, n=144,
    )

    # --- 4. Nested Offset Inner Circular Drum (Y = 3.06m, flat matte plaster, NOT glowing!) ---
    n_in = 128
    y_inner_bot = 3.058
    y_inner_face = 3.066  # Recessed 8mm inside crisp chrome bezel
    r_neck = INNER_R - 0.028  # Deeply recessed shadow-gap neck inside pocket!

    neck_b, neck_t = [], []
    for i in range(n_in):
        a = (i / n_in) * math.tau
        px = INNER_CX + math.cos(a) * r_neck
        pz = INNER_CZ + math.sin(a) * r_neck
        neck_b.append(bm_id.verts.new(v3(px, pz, y_inner_bot + 0.040)))
        neck_t.append(bm_id.verts.new(v3(px, pz, y_pocket_top + 0.004)))
    for i in range(n_in):
        j = (i + 1) % n_in
        a = (i / n_in) * math.tau
        out_r = mu.Vector((math.cos(a), -math.sin(a), 0.0))
        add_oriented_quad(bm_id, neck_b[i], neck_b[j], neck_t[j], neck_t[i], out_r)

    r_disc = INNER_R - 0.016
    disc_rings = []
    for ri in range(1, 7):
        rf = r_disc * (ri / 6.0)
        disc_rings.append([
            bm_id.verts.new(v3(INNER_CX + math.cos(i / n_in * math.tau) * rf,
                               INNER_CZ + math.sin(i / n_in * math.tau) * rf,
                               y_inner_face))
            for i in range(n_in)
        ])
    v_ic = bm_id.verts.new(v3(INNER_CX, INNER_CZ, y_inner_face))
    for i in range(n_in):
        j = (i + 1) % n_in
        add_oriented_tri(bm_id, v_ic, disc_rings[0][i], disc_rings[0][j], down_n)
    for k in range(len(disc_rings) - 1):
        for i in range(n_in):
            j = (i + 1) % n_in
            add_oriented_quad(bm_id, disc_rings[k][i], disc_rings[k][j], disc_rings[k + 1][j], disc_rings[k + 1][i], down_n)

    # --- 5. Inner Razor-Crisp Double-Stepped Mirror-Chrome Ring (4.5cm tall) ---
    inner_chrome_profile = [
        (-0.018, 0.014),  # inner bezel hugging matte white plaster face
        (-0.016, 0.003),  # inner lower chamfer
        (-0.008, 0.000),  # bottom inner edge
        ( 0.009, 0.000),  # flat bottom bright mirror face
        ( 0.018, 0.004),  # lower outer bevel
        ( 0.023, 0.012),  # lower bright chrome ring
        ( 0.023, 0.017),  # lower step shoulder
        ( 0.015, 0.019),  # deep crisp dark stepped reveal groove!
        ( 0.015, 0.025),  # groove top
        ( 0.030, 0.028),  # outer second stepped mirror-chrome ring!
        ( 0.032, 0.037),  # upper outer chrome band
        ( 0.024, 0.044),  # upper bevel receding into crisp shadow gap
        (-0.006, 0.045),  # top lip tucking into recessed neck
        (-0.018, 0.032),  # back return
    ]
    build_chrome_molding_ring(
        bm_ir, INNER_CX, INNER_CZ, INNER_R, INNER_R,
        y_bot=y_inner_bot, profile=inner_chrome_profile, n=128,
    )

    return (
        make_obj("KidsCeil_OuterDrum", bm_od, col, split_sharp_deg=34.0),
        make_obj("KidsCeil_OuterMetalRim", bm_or, col, split_sharp_deg=30.0),
        make_obj("KidsCeil_InnerDrum", bm_id, col, split_sharp_deg=42.0),
        make_obj("KidsCeil_InnerMetalRim", bm_ir, col, split_sharp_deg=30.0),
    )


# ---------------------------------------------------------------------------
# 3. ICONIC ALCOVE STEPPED ORGANIC S-CURVE PLASTER RIBBON & CONCEALED LEDS
# ---------------------------------------------------------------------------

def add_ceiling_cloud_with_oval_pocket(bm_rib, bm_led):
    """Upper-left alcove ceiling organic cloud/crescent lobe (X~1.12..2.80, Z~1.12..3.06)
    with a crisp dark-shadow-grooved recessed oval ceiling pocket & blazing concealed golden
    backlit crescent edge halo matching the upper-left arch view of the reference photo!
    """
    n = 112
    ctrl = [
        (1.16, 2.86),
        (1.86, 2.98),
        (2.60, 2.86),  # front-right crescent lobe point
        (2.42, 2.36),  # sweeping inward S-bay
        (1.92, 1.86),  # deep golden S-canyon pinch beside hero S-ribbon!
        (2.32, 1.34),  # graceful sweeping lower crescent horn
        (1.84, 1.08),  # north cloud tail extending deep into alcove sightline!
        (1.26, 1.38),
        (1.08, 2.10),
    ]
    c_out = eval_catmull_rom_closed(ctrl, n_out=n, alpha=0.5)
    if poly_signed_area(c_out) < 0.0:
        c_out.reverse()

    # Nested recessed oval pocket prominently framed inside upper-left arch curve
    ocx, ocz = 1.72, 2.12
    orx, orz = 0.42, 0.54
    rot = math.radians(-18.0)
    cr, sr = math.cos(rot), math.sin(rot)

    y_ceil = 3.240
    y_recess = 3.204   # Generous 3.6cm cantilevered shadow cove recess for blazing golden halo!
    y_front = 3.162    # 7.8cm architectural soffit depth
    y_pocket = 3.214   # Deep 5.2cm recessed oval ceiling pocket floor
    y_groove = 3.232   # Crisp dark architectural shadow-reveal groove outlining oval pocket!
    down_n = mu.Vector((0.0, 0.0, -1.0))

    outer_pts, pocket_pts, groove_out_pts, groove_in_pts, pocket_lip_pts = [], [], [], [], []
    for i in range(n):
        ang = (i / n) * math.tau
        lx, lz = math.cos(ang) * orx, math.sin(ang) * orz
        px_ov = ocx + lx * cr - lz * sr
        pz_ov = ocz + lx * sr + lz * cr
        dx, dz = px_ov - ocx, pz_ov - ocz
        r_ov = math.hypot(dx, dz)
        ux, uz = dx / r_ov, dz / r_ov
        r_edge = max(r_ov + 0.11, ray_to_poly_dist(ocx, ocz, ux, uz, c_out))
        outer_pts.append((ocx + ux * r_edge, ocz + uz * r_edge))
        pocket_lip_pts.append((ocx + ux * (r_ov + 0.018), ocz + uz * (r_ov + 0.018)))
        groove_out_pts.append((ocx + ux * (r_ov + 0.010), ocz + uz * (r_ov + 0.010)))
        groove_in_pts.append((ocx + ux * (r_ov - 0.004), ocz + uz * (r_ov - 0.004)))
        pocket_pts.append((ocx + ux * (r_ov - 0.008), ocz + uz * (r_ov - 0.008)))

    outer_pts = smooth_closed_curve(outer_pts, iters=3, weight=0.28)
    out_n = curve_outward_normals(outer_pts)

    c_core = offset_closed_curve(outer_pts, out_n, -0.062, smooth_iters=2)
    c_front_bev = offset_closed_curve(outer_pts, out_n, -0.008, smooth_iters=1)

    r_ctop = [bm_rib.verts.new(v3(x, z, y_ceil + 0.002)) for x, z in c_core]
    r_cbot = [bm_rib.verts.new(v3(x, z, y_recess)) for x, z in c_core]
    r_oback = [bm_rib.verts.new(v3(x, z, y_recess)) for x, z in outer_pts]
    r_omid = [bm_rib.verts.new(v3(x, z, y_front + 0.008)) for x, z in outer_pts]
    r_fedge = [bm_rib.verts.new(v3(x, z, y_front)) for x, z in c_front_bev]
    r_fmid = [
        bm_rib.verts.new(v3(0.5 * (ax + bx), 0.5 * (az + bz), y_front))
        for (ax, az), (bx, bz) in zip(c_front_bev, pocket_lip_pts)
    ]
    r_plip = [bm_rib.verts.new(v3(x, z, y_front)) for x, z in pocket_lip_pts]
    r_pbev = [bm_rib.verts.new(v3(x, z, y_front + 0.008)) for x, z in groove_out_pts]
    # Crisp 1.4cm wide x 2.0cm deep recessed shadow-reveal groove around oval pocket rim!
    r_gtop_o = [bm_rib.verts.new(v3(x, z, y_groove)) for x, z in groove_out_pts]
    r_gtop_i = [bm_rib.verts.new(v3(x, z, y_groove)) for x, z in groove_in_pts]
    r_ptop = [bm_rib.verts.new(v3(x, z, y_pocket)) for x, z in pocket_pts]
    r_pin1 = [bm_rib.verts.new(v3(ocx + (x - ocx) * 0.52, ocz + (z - ocz) * 0.52, y_pocket)) for x, z in pocket_pts]
    v_pc = bm_rib.verts.new(v3(ocx, ocz, y_pocket))

    for i in range(n):
        j = (i + 1) % n
        nx, nz = out_n[i]
        out_b = mu.Vector((nx, -nz, 0.0))
        in_b = -out_b
        up_b = mu.Vector((0.0, 0.0, 1.0))

        add_oriented_quad(bm_rib, r_ctop[i], r_ctop[j], r_cbot[j], r_cbot[i], out_b)
        add_oriented_quad(bm_rib, r_cbot[i], r_cbot[j], r_oback[j], r_oback[i], up_b)
        add_oriented_quad(bm_rib, r_oback[i], r_oback[j], r_omid[j], r_omid[i], out_b)
        add_oriented_quad(bm_rib, r_omid[i], r_omid[j], r_fedge[j], r_fedge[i], (out_b + down_n).normalized())
        add_oriented_quad(bm_rib, r_fedge[i], r_fedge[j], r_fmid[j], r_fmid[i], down_n)
        add_oriented_quad(bm_rib, r_fmid[i], r_fmid[j], r_plip[j], r_plip[i], down_n)
        # Oval pocket crisp dark shadow-reveal groove & recessed floor
        add_oriented_quad(bm_rib, r_plip[i], r_plip[j], r_pbev[j], r_pbev[i], (in_b + down_n).normalized())
        add_oriented_quad(bm_rib, r_pbev[i], r_pbev[j], r_gtop_o[j], r_gtop_o[i], in_b)
        add_oriented_quad(bm_rib, r_gtop_o[i], r_gtop_o[j], r_gtop_i[j], r_gtop_i[i], down_n)
        add_oriented_quad(bm_rib, r_gtop_i[i], r_gtop_i[j], r_ptop[j], r_ptop[i], out_b)
        add_oriented_quad(bm_rib, r_ptop[i], r_ptop[j], r_pin1[j], r_pin1[i], down_n)
        add_oriented_tri(bm_rib, v_pc, r_pin1[i], r_pin1[j], down_n)

    # Concealed backlit 2700K golden LED tucked strictly 2.2cm BEHIND overhanging cloud edge!
    c_led = offset_closed_curve(outer_pts, out_n, -0.022, smooth_iters=2)
    r_la = [bm_led.verts.new(v3(x, z, y_recess + 0.004)) for x, z in c_led]
    r_lb = [bm_led.verts.new(v3(x, z, y_ceil - 0.008)) for x, z in c_led]
    for i in range(n):
        j = (i + 1) % n
        nx, nz = out_n[i]
        emit_n = mu.Vector((nx * 0.72, -nz * 0.72, 0.70)).normalized()
        add_oriented_quad(bm_led, r_la[i], r_la[j], r_lb[j], r_lb[i], emit_n)


def add_upper_right_ceiling_accent_wave(bm_rib, bm_led):
    """Sculpted upper-right alcove ceiling cantilevered wave lobe (X~3.85..5.15, Z~1.25..3.15)
    completing the multi-tier cascading wave rhythm visible at top-right of the reference archway!
    """
    n = 88
    ctrl = [
        (4.18, 3.12),
        (5.12, 3.06),
        (5.22, 2.28),
        (4.92, 1.46),
        (4.28, 1.32),
        (4.02, 1.96),
        (4.24, 2.58),
    ]
    c_out = eval_catmull_rom_closed(ctrl, n_out=n, alpha=0.5)
    if poly_signed_area(c_out) < 0.0:
        c_out.reverse()
    out_n = curve_outward_normals(c_out)

    y_ceil = 3.240
    y_recess = 3.210
    y_front = 3.180
    down_n = mu.Vector((0.0, 0.0, -1.0))

    c_core = offset_closed_curve(c_out, out_n, -0.055, smooth_iters=2)
    c_bev = offset_closed_curve(c_out, out_n, -0.007, smooth_iters=1)

    cx = sum(p[0] for p in c_out) / n
    cz = sum(p[1] for p in c_out) / n

    r_ctop = [bm_rib.verts.new(v3(x, z, y_ceil + 0.002)) for x, z in c_core]
    r_cbot = [bm_rib.verts.new(v3(x, z, y_recess)) for x, z in c_core]
    r_oback = [bm_rib.verts.new(v3(x, z, y_recess)) for x, z in c_out]
    r_omid = [bm_rib.verts.new(v3(x, z, y_front + 0.007)) for x, z in c_out]
    r_fedge = [bm_rib.verts.new(v3(x, z, y_front)) for x, z in c_bev]
    r_fmid = [bm_rib.verts.new(v3(cx + (x - cx) * 0.5, cz + (z - cz) * 0.5, y_front)) for x, z in c_bev]
    v_ctr = bm_rib.verts.new(v3(cx, cz, y_front))

    for i in range(n):
        j = (i + 1) % n
        nx, nz = out_n[i]
        out_b = mu.Vector((nx, -nz, 0.0))
        up_b = mu.Vector((0.0, 0.0, 1.0))
        add_oriented_quad(bm_rib, r_ctop[i], r_ctop[j], r_cbot[j], r_cbot[i], out_b)
        add_oriented_quad(bm_rib, r_cbot[i], r_cbot[j], r_oback[j], r_oback[i], up_b)
        add_oriented_quad(bm_rib, r_oback[i], r_oback[j], r_omid[j], r_omid[i], out_b)
        add_oriented_quad(bm_rib, r_omid[i], r_omid[j], r_fedge[j], r_fedge[i], (out_b + down_n).normalized())
        add_oriented_quad(bm_rib, r_fedge[i], r_fedge[j], r_fmid[j], r_fmid[i], down_n)
        add_oriented_tri(bm_rib, v_ctr, r_fmid[i], r_fmid[j], down_n)

    # Concealed backlit LED along inner/west curved edge
    c_led = offset_closed_curve(c_out, out_n, -0.022, smooth_iters=2)
    r_la = [bm_led.verts.new(v3(x, z, y_recess + 0.004)) for x, z in c_led]
    r_lb = [bm_led.verts.new(v3(x, z, y_ceil - 0.006)) for x, z in c_led]
    for i in range(n):
        j = (i + 1) % n
        nx, nz = out_n[i]
        emit_n = mu.Vector((nx * 0.72, -nz * 0.72, 0.70)).normalized()
        add_oriented_quad(bm_led, r_la[i], r_la[j], r_lb[j], r_lb[i], emit_n)


def alcove_spine_profile(u):
    """Smooth continuous architectural spine:
    - Alcove ceiling (Y=3.24, Z: 3.16 -> 0.54) for u in [0.00, 0.44]
    - Graceful 0.52m radius curved ceiling-to-wall cove for u in [0.44, 0.58]
    - North walnut back wall (Z=0.02, Y: 2.72 -> 0.06) for u in [0.58, 1.00]
    """
    r_cove = 0.52
    z_start = 3.16
    z_cove = 0.02 + r_cove  # 0.54
    y_ceil = 3.24
    y_cove = y_ceil - r_cove  # 2.72
    y_end = 0.03

    if u <= 0.44:
        f = u / 0.44
        z = z_start - f * (z_start - z_cove)
        y = y_ceil
        return z, y, 0.0, -1.0
    elif u <= 0.58:
        f = (u - 0.44) / 0.14
        ang = f * (math.pi * 0.5)
        z = z_cove - math.sin(ang) * r_cove
        y = y_cove + math.cos(ang) * r_cove
        return z, y, math.sin(ang), -math.cos(ang)
    else:
        f = (u - 0.58) / 0.42
        z = 0.02
        y = y_cove - f * (y_cove - y_end)
        return z, y, 1.0, 0.0


def clamp_mirror_and_desk(us, xls, xrs):
    """Programmatically guarantee zero clipping against dark circular mirror & floating alcove desk."""
    steps = len(us) - 1

    def apply_constraints():
        for s in range(steps + 1):
            z, y, _, _ = alcove_spine_profile(us[s])
            if z < 0.35:
                # Keep clean ~14cm walnut halo margin around layout.js mirror (2.75, 1.52, R=0.62+halo)
                # AND prompt mirror (2.60, 1.42, R=0.56)
                for mcx, mcy, min_r in ((MIRROR_CX, MIRROR_CY, 0.78), (2.60, 1.42, 0.72)):
                    dy = y - mcy
                    if abs(dy) < min_r:
                        req_x = mcx + math.sqrt(max(0.0, min_r * min_r - dy * dy))
                        if xls[s] < req_x:
                            xls[s] = req_x
                            xrs[s] = max(xrs[s], req_x + 0.46)
                # Guaranteed crisp clearance beside floating desk (maxX = 3.85, Y in [0.56, 0.74])
                if 0.34 <= y <= 0.92:
                    if xls[s] < 4.02:
                        xls[s] = 4.02
                        xrs[s] = max(xrs[s], 4.52)

    apply_constraints()
    for _ in range(3):
        for s in range(1, steps):
            xls[s] = 0.25 * xls[s - 1] + 0.50 * xls[s] + 0.25 * xls[s + 1]
            xrs[s] = 0.25 * xrs[s - 1] + 0.50 * xrs[s] + 0.25 * xrs[s + 1]
    # Final smooth pass guaranteeing strict desk clearance >= 3.98m after smoothing
    for s in range(steps + 1):
        z, y, _, _ = alcove_spine_profile(us[s])
        if z < 0.35 and 0.42 <= y <= 0.84 and xls[s] < 3.98:
            xls[s] = 3.98
            xrs[s] = max(xrs[s], 4.48)
    return xls, xrs


def add_cantilevered_s_ribbon(
    bm_rib,
    bm_led,
    x_left_keys,
    x_right_keys,
    steps=120,
    d_base=0.0,
    core_depth=0.036,
    slab_thick=0.040,
    cantilever_l=0.062,
    cantilever_r=0.062,
    led_left=True,
    led_right=True,
):
    """Build a 120-step cantilevered sculptural architectural plaster S-wave ribbon with
    generous 3.6cm floating shadow cove recess, crisp 7mm beveled front edges, graceful
    organic bottom taper, and concealed 2700K golden LED strips strictly inset 2.0cm behind
    the overhanging front edges!
    """
    us = [s / steps for s in range(steps + 1)]
    xls = eval_catmull_rom_open_1d(x_left_keys, us)
    xrs = eval_catmull_rom_open_1d(x_right_keys, us)
    xls, xrs = clamp_mirror_and_desk(us, xls, xrs)

    bev = 0.007
    sec_verts = []
    led_l_a, led_l_b = [], []
    led_r_a, led_r_b = [], []

    for s in range(steps + 1):
        u = us[s]
        z, y, nz, ny = alcove_spine_profile(u)
        xl, xr = xls[s], xrs[s]
        w = max(0.26, xr - xl)
        cl = min(cantilever_l, w * 0.28)
        cr = min(cantilever_r, w * 0.28)

        # Graceful architectural taper at the floor baseboard (u > 0.94) so it settles organically
        end_fade = 1.0
        if u > 0.94:
            t_end = (u - 0.94) / 0.06
            end_fade = max(0.28, 1.0 - 0.72 * (t_end * t_end))
        dm = d_base + core_depth * end_fade
        df = dm + slab_thick * end_fade

        def pt(x_val, depth_val):
            return v3(x_val, z + nz * depth_val, y + ny * depth_val)

        ring = [
            bm_rib.verts.new(pt(xl + cl, d_base - 0.004)),  # 0: root
            bm_rib.verts.new(pt(xl + cl, dm)),              # 1: shadow neck
            bm_rib.verts.new(pt(xl, dm)),                   # 2: left cantilever underside
            bm_rib.verts.new(pt(xl, df - bev)),             # 3: left fascia
            bm_rib.verts.new(pt(xl + bev, df)),             # 4: left front bevel
            bm_rib.verts.new(pt(xr - bev, df)),             # 5: right front bevel
            bm_rib.verts.new(pt(xr, df - bev)),             # 6: right fascia
            bm_rib.verts.new(pt(xr, dm)),                   # 7: right cantilever underside
            bm_rib.verts.new(pt(xr - cr, dm)),              # 8: right shadow neck
            bm_rib.verts.new(pt(xr - cr, d_base - 0.004)),  # 9: right root
        ]
        sec_verts.append(ring)

        # Concealed 2700K LED strip tucked strictly 1.9cm BEHIND the cantilevered edge inside the
        # generous 3.8cm floating shadow recess — sprays a wide blazing silky golden halo onto the
        # ceiling, walnut wall, and Tier-2 plaster while remaining 100% hidden from front views!
        inset_l = min(0.019, cl * 0.40)
        inset_r = min(0.019, cr * 0.40)
        ld0 = d_base + 0.005
        ld1 = max(ld0 + 0.020, dm - 0.003)
        if led_left:
            led_l_a.append(bm_led.verts.new(pt(xl + inset_l, ld0)))
            led_l_b.append(bm_led.verts.new(pt(xl + inset_l, ld1)))
        if led_right:
            led_r_a.append(bm_led.verts.new(pt(xr - inset_r, ld0)))
            led_r_b.append(bm_led.verts.new(pt(xr - inset_r, ld1)))

    for s in range(steps):
        u_mid = 0.5 * (us[s] + us[s + 1])
        _, _, nz, ny = alcove_spine_profile(u_mid)
        front_b = mu.Vector((0.0, -nz, ny)).normalized()
        back_b = -front_b
        left_b = mu.Vector((-1.0, 0.0, 0.0))
        right_b = mu.Vector((1.0, 0.0, 0.0))

        seg_normals = [
            left_b,
            back_b,
            left_b,
            (left_b + front_b).normalized(),
            front_b,
            (right_b + front_b).normalized(),
            right_b,
            back_b,
            right_b,
        ]
        ra, rb = sec_verts[s], sec_verts[s + 1]
        for k in range(9):
            add_oriented_quad(bm_rib, ra[k], rb[k], rb[k + 1], ra[k + 1], seg_normals[k])

        if 0.015 <= u_mid <= 0.96:
            if led_left:
                emit_l = (left_b * 0.68 + back_b * 0.73).normalized()
                add_oriented_quad(bm_led, led_l_a[s], led_l_a[s + 1], led_l_b[s + 1], led_l_b[s], emit_l)
            if led_right:
                emit_r = (right_b * 0.68 + back_b * 0.73).normalized()
                add_oriented_quad(bm_led, led_r_a[s], led_r_a[s + 1], led_r_b[s + 1], led_r_b[s], emit_r)

    # Clean end caps
    for ring, cn in ((sec_verts[0], mu.Vector((0.0, -1.0, 0.0))), (sec_verts[-1], mu.Vector((0.0, 0.0, -1.0)))):
        add_oriented_quad(bm_rib, ring[0], ring[1], ring[8], ring[9], cn)
        add_oriented_quad(bm_rib, ring[2], ring[3], ring[6], ring[7], cn)
        add_oriented_quad(bm_rib, ring[3], ring[4], ring[5], ring[6], cn)

    return us, xls, xrs


def build_alcove_ribbons(col):
    """Build the iconic multi-tier sculptural organic S-wave plaster ribbon inside the alcove:
    1. Upper-left alcove ceiling organic cloud lobe + dark-grooved recessed oval ceiling pocket
    2. Upper-right alcove ceiling companion accent wave lobe
    3. Companion Tier-2 wider cantilevered plaster wave (rear/right terraced cascade)
    4. Hero Tier-1 proud cantilevered sweeping S-wave plaster ribbon (7.6cm soffit thickness!)
       with dramatic ceiling S-swing and sculpted wrap around the right of the circular dark mirror
    5. Concealed warm 2700K golden LED strips strictly tucked behind overhanging plaster edges.
    """
    bm_rib = bmesh.new()
    bm_led = bmesh.new()

    # 1. Upper-left alcove ceiling cloud & crisp dark-rimmed nested oval pocket
    add_ceiling_cloud_with_oval_pocket(bm_rib, bm_led)

    # 2. Upper-right alcove ceiling companion wave lobe
    add_upper_right_ceiling_accent_wave(bm_rib, bm_led)

    # 3. Companion Tier-2 (Rear/Right Wider Terraced Wave, depth 0.00 -> 0.066m)
    # Widens generously on the right side of Tier 1 so Tier 1's concealed right LED washes a
    # dramatic glowing golden ribbon gradient right across Tier 2's smooth sculpted plaster!
    tier2_left = [
        (0.00, 3.05),
        (0.14, 2.55),
        (0.28, 2.80),
        (0.44, 3.15),
        (0.58, 2.95),
        (0.68, 3.35),
        (0.78, 3.70),
        (0.88, 3.98),
        (1.00, 4.06),
    ]
    tier2_right = [
        (0.00, 4.55),
        (0.14, 4.35),
        (0.28, 4.18),
        (0.44, 4.42),
        (0.58, 4.22),
        (0.68, 4.52),
        (0.78, 4.84),
        (0.88, 5.00),
        (1.00, 4.86),
    ]
    add_cantilevered_s_ribbon(
        bm_rib, bm_led,
        tier2_left, tier2_right,
        steps=120,
        d_base=0.000,
        core_depth=0.034,
        slab_thick=0.032,
        cantilever_l=0.050,
        cantilever_r=0.068,
        led_left=False,
        led_right=True,   # Wide golden halo washing right onto ceiling & fluted walnut wall!
    )

    # 4. Hero Tier-1 (Front/Proud Sweeping Organic S-Curve Plaster Ribbon, depth 0.058 -> 0.134m!)
    # Bold S-curve across alcove ceiling -> smooth curved cove -> dramatic S-wave cinch above mirror
    # -> sweeping crescent wrap tightly around right flank of dark circular mirror -> graceful floor sweep!
    tier1_left = [
        (0.00, 2.68),  # wide bold ceiling launch (w = 0.96m)
        (0.12, 2.18),  # strong leftward S-bend across mid-ceiling!
        (0.24, 2.12),  # deep iconic S-canyon beside upper-left cloud!
        (0.36, 2.74),  # swinging boldly right across north ceiling!
        (0.48, 2.95),  # cresting ceiling-wall cove
        (0.58, 2.60),  # sharp iconic leftward S-cinch right above dark mirror!
        (0.65, 2.72),  # sweeping closely over upper-right mirror crown
        (0.72, 3.44),  # dramatic turn right around mirror arc
        (0.79, 3.56),  # hugging right flank of dark circular mirror (~15cm walnut halo gap!)
        (0.87, 3.88),  # flaring cleanly above desk corner
        (0.93, 3.98),  # cleanly clearing desk maxX = 3.85!
        (1.00, 3.98),  # flowing cleanly down to floor
    ]
    tier1_right = [
        (0.00, 3.64),  # w = 0.96m
        (0.12, 3.04),  # w = 0.86m
        (0.24, 2.86),  # w = 0.74m
        (0.36, 3.38),  # w = 0.64m
        (0.48, 3.55),  # w = 0.60m
        (0.58, 3.12),  # w = 0.52m (graceful sculptural cinch!)
        (0.65, 3.22),  # w = 0.50m
        (0.72, 3.96),  # w = 0.52m
        (0.79, 4.22),  # w = 0.66m (generous sculptural wave belly!)
        (0.87, 4.52),  # w = 0.64m
        (0.93, 4.54),  # w = 0.56m
        (1.00, 4.44),  # w = 0.46m
    ]
    us, xls1, xrs1 = add_cantilevered_s_ribbon(
        bm_rib, bm_led,
        tier1_left, tier1_right,
        steps=120,
        d_base=0.058,
        core_depth=0.038,
        slab_thick=0.040,   # Total cantilevered soffit thickness = 7.8cm!
        cantilever_l=0.072,
        cantilever_r=0.068,
        led_left=True,      # Blazing golden halo onto ceiling, walnut wall, & mirror flank!
        led_right=True,     # Blazing golden indirect wash across Tier-2 plaster step right below!
    )

    # Recessed structural mounting core behind Tier-1 (d=0.000 -> 0.062, deeply inset 9.5cm from edges)
    # so Tier-1 has zero floating gaps from side angles while keeping its deep golden shadow pocket open!
    steps_b = len(us) - 1
    b_l0, b_l1, b_r1, b_r0 = [], [], [], []
    for s in range(steps_b + 1):
        z, y, nz, ny = alcove_spine_profile(us[s])
        xl_b = xls1[s] + 0.095
        xr_b = max(xl_b + 0.14, xrs1[s] - 0.12)
        b_l0.append(bm_rib.verts.new(v3(xl_b, z - nz * 0.004, y - ny * 0.004)))
        b_l1.append(bm_rib.verts.new(v3(xl_b, z + nz * 0.062, y + ny * 0.062)))
        b_r1.append(bm_rib.verts.new(v3(xr_b, z + nz * 0.062, y + ny * 0.062)))
        b_r0.append(bm_rib.verts.new(v3(xr_b, z - nz * 0.004, y - ny * 0.004)))
    for s in range(steps_b):
        add_oriented_quad(bm_rib, b_l0[s], b_l0[s + 1], b_l1[s + 1], b_l1[s], mu.Vector((-1.0, 0.0, 0.0)))
        add_oriented_quad(bm_rib, b_r1[s], b_r1[s + 1], b_r0[s + 1], b_r0[s], mu.Vector((1.0, 0.0, 0.0)))

    return (
        make_obj("KidsAlcove_Ribbons", bm_rib, col, split_sharp_deg=38.0),
        make_obj("KidsAlcove_RibbonLED", bm_led, col),
    )


def build_roof_blocker(col):
    bm = bmesh.new()
    v0 = bm.verts.new(v3(-0.22, -0.22, 3.48))
    v1 = bm.verts.new(v3(SUITE_W + 0.22, -0.22, 3.48))
    v2 = bm.verts.new(v3(SUITE_W + 0.22, SUITE_D + 0.22, 3.48))
    v3p = bm.verts.new(v3(-0.22, SUITE_D + 0.22, 3.48))
    add_oriented_quad(bm, v0, v1, v2, v3p, mu.Vector((0.0, 0.0, -1.0)))
    return make_obj("KidsCeil_RoofBlocker", bm, col)


# ---------------------------------------------------------------------------
# 4. UV0 (World-Scale Architectural Triplanar) & UV1 (Zero-Overlap Lightmap)
# ---------------------------------------------------------------------------

def assign_uvs(objects):
    for obj in objects:
        me = obj.data
        uv0 = me.uv_layers.new(name="UVMap")
        uv1 = me.uv_layers.new(name="BakeUV")
        me.uv_layers.active = uv0
        for poly in me.polygons:
            n = poly.normal
            ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
            for li in poly.loop_indices:
                v = obj.matrix_world @ me.vertices[me.loops[li].vertex_index].co
                x, z_t, y_u = v.x, -v.y, v.z
                if az >= ax and az >= ay:
                    uv0.data[li].uv = (x / 2.2, z_t / 2.2)
                elif ay >= ax:
                    uv0.data[li].uv = (x / 2.2, y_u / 2.2)
                else:
                    uv0.data[li].uv = (z_t / 2.2, y_u / 2.2)
                uv1.data[li].uv = (
                    0.02 + 0.96 * max(0.0, min(1.0, x / SUITE_W)),
                    0.02 + 0.96 * max(0.0, min(1.0, z_t / SUITE_D)),
                )


# ---------------------------------------------------------------------------
# 5. Temporary Proxy Architecture for Physically Accurate Baking & Studio Proofs
# ---------------------------------------------------------------------------

def add_box_bm(bm, x0, x1, z0, z1, y0, y1):
    cx, cz, cy = (x0 + x1) * 0.5, (z0 + z1) * 0.5, (y0 + y1) * 0.5
    sx, sz, sy = abs(x1 - x0), abs(z1 - z0), abs(y1 - y0)
    mat = mu.Matrix.Translation(v3(cx, cz, cy)) @ mu.Matrix.Diagonal((sx, sz, sy, 1.0))
    bmesh.ops.create_cube(bm, size=1.0, matrix=mat)


def build_proxy_room_shell(col):
    proxies = {}

    bm_room = bmesh.new()
    add_box_bm(bm_room, -0.18, 0.00, -0.18, SUITE_D + 0.18, -0.05, 3.45)
    add_box_bm(bm_room, -0.18, SUITE_W + 0.18, SUITE_D, SUITE_D + 0.18, -0.05, 3.45)
    add_box_bm(bm_room, SUITE_W, SUITE_W + 0.18, -0.18, 0.35, -0.05, 3.45)
    add_box_bm(bm_room, SUITE_W, SUITE_W + 0.18, 3.10, 3.95, -0.05, 3.45)
    add_box_bm(bm_room, SUITE_W, SUITE_W + 0.18, 8.75, SUITE_D + 0.18, -0.05, 3.45)
    bmesh.ops.recalc_face_normals(bm_room, faces=bm_room.faces)
    proxies["room_walls"] = make_obj("_Proxy_RoomWalls", bm_room, col)

    bm_fl = bmesh.new()
    add_box_bm(bm_fl, -0.1, SUITE_W + 0.1, -0.1, SUITE_D + 0.1, -0.08, 0.00)
    bmesh.ops.recalc_face_normals(bm_fl, faces=bm_fl.faces)
    proxies["floor"] = make_obj("_Proxy_Floor", bm_fl, col)

    bm_wal = bmesh.new()
    add_box_bm(bm_wal, -0.10, SUITE_W + 0.10, -0.18, 0.00, 0.0, 3.36)
    x = 0.65
    while x < SUITE_W - 0.15:
        add_box_bm(bm_wal, x - 0.018, x + 0.018, 0.00, 0.018, 0.0, 3.28)
        x += 0.085
    add_box_bm(bm_wal, 0.0, ARCH_X0, ARCH_Z0, ARCH_Z1, 0.0, 3.34)
    add_box_bm(bm_wal, ARCH_X1, SUITE_W, ARCH_Z0, ARCH_Z1, 0.0, 3.34)
    arch_pts = [(ARCH_X0, 0.0)]
    cy_l = ARCH_TOP_Y - ARCH_R
    cx_l = ARCH_X0 + ARCH_R
    cx_r = ARCH_X1 - ARCH_R
    for i in range(18):
        a = math.pi - (i / 17) * (math.pi * 0.5)
        arch_pts.append((cx_l + math.cos(a) * ARCH_R, cy_l + math.sin(a) * ARCH_R))
    for i in range(18):
        a = math.pi * 0.5 - (i / 17) * (math.pi * 0.5)
        arch_pts.append((cx_r + math.cos(a) * ARCH_R, cy_l + math.sin(a) * ARCH_R))
    arch_pts.append((ARCH_X1, 0.0))
    for i in range(len(arch_pts) - 1):
        x0, y0 = arch_pts[i]
        x1, y1 = arch_pts[i + 1]
        if y0 < 0.01 and y1 < 0.01:
            continue
        for zf, ref_y in ((ARCH_Z1, -1.0), (ARCH_Z0, 1.0)):
            p0 = bm_wal.verts.new(v3(x0, zf, y0))
            p1 = bm_wal.verts.new(v3(x1, zf, y1))
            p2 = bm_wal.verts.new(v3(x1, zf, 3.34))
            p3 = bm_wal.verts.new(v3(x0, zf, 3.34))
            add_oriented_quad(bm_wal, p0, p1, p2, p3, mu.Vector((0.0, ref_y, 0.0)))
        s0 = bm_wal.verts.new(v3(x0, ARCH_Z0, y0))
        s1 = bm_wal.verts.new(v3(x1, ARCH_Z0, y1))
        s2 = bm_wal.verts.new(v3(x1, ARCH_Z1, y1))
        s3 = bm_wal.verts.new(v3(x0, ARCH_Z1, y0))
        in_dir = mu.Vector((2.875 - 0.5 * (x0 + x1), 0.0, 1.2 - 0.5 * (y0 + y1))).normalized()
        add_oriented_quad(bm_wal, s0, s1, s2, s3, in_dir)
    bmesh.ops.recalc_face_normals(bm_wal, faces=bm_wal.faces)
    proxies["walnut"] = make_obj("_Proxy_Walnut", bm_wal, col)

    bm_mir = bmesh.new()
    m_mat = mu.Matrix.Translation(v3(MIRROR_CX, 0.052, MIRROR_CY)) @ mu.Matrix.Rotation(math.pi * 0.5, 4, "X")
    bmesh.ops.create_cone(bm_mir, cap_ends=True, cap_tris=False, segments=64, radius1=MIRROR_R, radius2=MIRROR_R, depth=0.022, matrix=m_mat)
    bmesh.ops.recalc_face_normals(bm_mir, faces=bm_mir.faces)
    proxies["mirror"] = make_obj("_Proxy_Mirror", bm_mir, col)

    bm_desk = bmesh.new()
    add_box_bm(bm_desk, 1.75, 3.85, 0.02, 0.56, 0.56, 0.74)
    bmesh.ops.recalc_face_normals(bm_desk, faces=bm_desk.faces)
    proxies["desk"] = make_obj("_Proxy_Desk", bm_desk, col)

    return proxies


# ---------------------------------------------------------------------------
# 6. High-Quality Zero-Noise Cycles Baking (1024x1024, 48 samples)
# ---------------------------------------------------------------------------

def edge_preserving_denoise(img_rgb, radius=2, sigma_color=0.16):
    """Fast vectorized bilateral filter in NumPy to eliminate Cycles indirect bake grain
    while keeping architectural cove & ribbon shadow edges razor-crisp!
    """
    h, w, _ = img_rgb.shape
    pad = np.pad(img_rgb, ((radius, radius), (radius, radius), (0, 0)), mode="edge")
    acc = np.zeros_like(img_rgb, dtype=np.float32)
    wsum = np.zeros((h, w, 1), dtype=np.float32)
    inv_2sc2 = 1.0 / (2.0 * sigma_color * sigma_color)
    inv_2ss2 = 1.0 / (2.0 * (radius * 0.75) ** 2)
    for dy in range(-radius, radius + 1):
        for dx in range(-radius, radius + 1):
            ws = math.exp(-(dx * dx + dy * dy) * inv_2ss2)
            nbr = pad[radius + dy : radius + dy + h, radius + dx : radius + dx + w, :]
            diff = nbr - img_rgb
            dist2 = np.sum(diff * diff, axis=2, keepdims=True)
            wc = np.exp(-dist2 * inv_2sc2) * ws
            acc += nbr * wc
            wsum += wc
    return acc / np.maximum(wsum, 1e-6)


def bake_ceiling_maps(targets, ceil_led, rib_led, roof_obj, proxies):
    """Bake:
    - kids-ceiling-cove.jpg: 1024x1024 48-spp silky smooth 2700K indirect cove & alcove ribbon halo map
    - kids-ceiling-ao.jpg:   1024x1024 48-spp razor-crisp architectural crevice AO (dist=0.38m)
    """
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.samples = 64
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 1
    # Firefly suppression for silky noise-free indirect cove lighting
    scene.cycles.sample_clamp_direct = 8.0
    scene.cycles.sample_clamp_indirect = 3.0
    scene.render.bake.margin = 6

    mat_c = bpy.data.materials.new("BakeCeilMat")
    mat_c.use_nodes = True
    nt_c = mat_c.node_tree
    bsdf_c = nt_c.nodes.get("Principled BSDF")
    bsdf_c.inputs["Base Color"].default_value = (0.94, 0.91, 0.87, 1.0)
    bsdf_c.inputs["Roughness"].default_value = 0.88

    # Keep proxy floor darker during cove bake so KidsCeil_InnerDrum underside stays calm matte
    # white plaster (NOT a glowing light panel!), while walnut wall still reflects warm golden bounce!
    mat_proxy_wall = bpy.data.materials.new("BakeProxyWall")
    mat_proxy_wall.use_nodes = True
    mat_proxy_wall.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (0.28, 0.24, 0.20, 1.0)

    mat_proxy_floor = bpy.data.materials.new("BakeProxyFloor")
    mat_proxy_floor.use_nodes = True
    mat_proxy_floor.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (0.12, 0.10, 0.08, 1.0)

    mat_proxy_walnut = bpy.data.materials.new("BakeProxyWalnut")
    mat_proxy_walnut.use_nodes = True
    mat_proxy_walnut.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (0.38, 0.24, 0.14, 1.0)

    proxies["room_walls"].data.materials.append(mat_proxy_wall)
    proxies["floor"].data.materials.append(mat_proxy_floor)
    proxies["walnut"].data.materials.append(mat_proxy_walnut)
    proxies["mirror"].data.materials.append(mat_proxy_walnut)
    proxies["desk"].data.materials.append(mat_proxy_wall)

    def make_led_mat(name, col_rgb, strength):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        nt = m.node_tree
        nt.nodes.clear()
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        emis = nt.nodes.new("ShaderNodeEmission")
        emis.inputs["Color"].default_value = (*col_rgb, 1.0)
        emis.inputs["Strength"].default_value = strength
        nt.links.new(emis.outputs["Emission"], out.inputs["Surface"])
        return m

    mat_ceil_led = make_led_mat("BakeCeilLedMat", (1.0, 0.68, 0.28), 58.0)
    mat_rib_led = make_led_mat("BakeRibLedMat", (1.0, 0.66, 0.25), 86.0)
    ceil_led.data.materials.append(mat_ceil_led)
    rib_led.data.materials.append(mat_rib_led)

    world = bpy.data.worlds.new("BakeWorld")
    world.use_nodes = True
    world.node_tree.nodes.get("Background").inputs["Color"].default_value = (0.0, 0.0, 0.0, 1.0)
    world.node_tree.nodes.get("Background").inputs["Strength"].default_value = 0.0
    scene.world = world

    cove_img = bpy.data.images.new("KidsCeilCove", 1024, 1024, alpha=False, float_buffer=True)
    ao_img = bpy.data.images.new("KidsCeilAO", 1024, 1024, alpha=False, float_buffer=True)

    bpy.ops.object.select_all(action="DESELECT")
    for obj in targets:
        obj.data.materials.clear()
        obj.data.materials.append(mat_c)
        obj.data.uv_layers.active = obj.data.uv_layers["BakeUV"]
        obj.select_set(True)
    bpy.context.view_layer.objects.active = targets[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0.010, scale_to_bounds=True)
    bpy.ops.object.mode_set(mode="OBJECT")

    tex_node = nt_c.nodes.new("ShaderNodeTexImage")
    tex_node.image = cove_img
    nt_c.nodes.active = tex_node

    print("Baking Kids' Ceiling 2700K cove & alcove ribbon indirect lighting (1024x1024, 64 spp)...")
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, margin=6)

    px = np.array(cove_img.pixels[:], dtype=np.float32).reshape(1024, 1024, 4)[::-1, :, :3]
    # Filmic soft-shoulder rolloff + perceptual-space bilateral denoise -> silky smooth even in dark zones!
    px = px * 1.24
    px = px / (1.0 + 0.38 * px)
    px = np.clip(px, 0.0, 1.0)
    px_p = np.sqrt(px)
    px_p = edge_preserving_denoise(px_p, radius=3, sigma_color=0.16)
    px_p = edge_preserving_denoise(px_p, radius=2, sigma_color=0.11)
    px = np.clip(px_p * px_p, 0.0, 1.0)
    srgb = np.where(px <= 0.0031308, px * 12.92, 1.055 * (px ** (1.0 / 2.4)) - 0.055)
    Image.fromarray(np.clip(srgb * 255.0, 0, 255).astype(np.uint8), "RGB").filter(
        ImageFilter.GaussianBlur(radius=0.55)
    ).save(OUT_COVE, quality=94)
    print("Saved", OUT_COVE, OUT_COVE.stat().st_size, "bytes")

    # Bake Razor-Crisp Architectural Crevice AO via ShaderNodeAmbientOcclusion (distance=0.38m)
    print("Baking Kids' Ceiling architectural crevice AO (1024x1024, 48 spp, dist=0.38m)...")
    scene.cycles.samples = 48
    mat_ao = bpy.data.materials.new("BakeCreviceAOMat")
    mat_ao.use_nodes = True
    nt_ao = mat_ao.node_tree
    nt_ao.nodes.clear()
    out_ao = nt_ao.nodes.new("ShaderNodeOutputMaterial")
    emis_ao = nt_ao.nodes.new("ShaderNodeEmission")
    ao_node = nt_ao.nodes.new("ShaderNodeAmbientOcclusion")
    ao_node.samples = 16
    ao_node.inputs["Distance"].default_value = 0.38
    gamma_ao = nt_ao.nodes.new("ShaderNodeGamma")
    gamma_ao.inputs["Gamma"].default_value = 1.38
    nt_ao.links.new(ao_node.outputs["AO"], gamma_ao.inputs["Color"])
    nt_ao.links.new(gamma_ao.outputs["Color"], emis_ao.inputs["Color"])
    nt_ao.links.new(emis_ao.outputs["Emission"], out_ao.inputs["Surface"])

    tex_ao = nt_ao.nodes.new("ShaderNodeTexImage")
    tex_ao.image = ao_img
    nt_ao.nodes.active = tex_ao

    # Exclude thin concealed LED strips & RoofBlocker from AO occlusion
    ceil_led.hide_render = True
    rib_led.hide_render = True
    roof_obj.hide_render = True

    for obj in targets:
        obj.data.materials.clear()
        obj.data.materials.append(mat_ao)
    bpy.ops.object.bake(type="EMIT", margin=6)

    ceil_led.hide_render = False
    rib_led.hide_render = False
    roof_obj.hide_render = False

    px_ao = np.array(ao_img.pixels[:], dtype=np.float32).reshape(1024, 1024, 4)[::-1, :, :3]
    px_ao = np.clip(px_ao, 0.14, 1.0)
    px_ao = edge_preserving_denoise(px_ao, radius=1, sigma_color=0.12)
    Image.fromarray(np.clip(px_ao * 255.0, 0, 255).astype(np.uint8), "RGB").filter(
        ImageFilter.GaussianBlur(radius=0.45)
    ).save(OUT_AO, quality=94)
    print("Saved", OUT_AO, OUT_AO.stat().st_size, "bytes")

    for obj in targets:
        obj.data.uv_layers.active = obj.data.uv_layers["UVMap"]
        obj.data.materials.clear()
    ceil_led.data.materials.clear()
    rib_led.data.materials.clear()


# ---------------------------------------------------------------------------
# 7. Mandatory 3-Angle Cycles Studio Proof Verification (960x540, 24 spp)
# ---------------------------------------------------------------------------

def render_studio_proofs(col, objs, proxies):
    """Render 3 realistic Cycles architectural studio proof shots (960x540, 24 spp)."""
    PROOF_DIR.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 4
    scene.cycles.sample_clamp_direct = 16.0
    scene.cycles.sample_clamp_indirect = 8.0
    scene.render.resolution_x = 960
    scene.render.resolution_y = 540
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = 0.05

    world = bpy.data.worlds.new("ProofWorld")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.42, 0.36, 0.30, 1.0)
    bg.inputs["Strength"].default_value = 0.32
    scene.world = world

    def make_plaster_mat(name, color=(0.82, 0.78, 0.72), rough=0.84):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        bsdf = m.node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = rough
        return m

    def make_oak_mat(name, col_a=(0.66, 0.56, 0.45), col_b=(0.50, 0.41, 0.31), rough=0.56):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        nt = m.node_tree
        bsdf = nt.nodes.get("Principled BSDF")
        tex_coord = nt.nodes.new("ShaderNodeTexCoord")
        mapping = nt.nodes.new("ShaderNodeMapping")
        mapping.inputs["Scale"].default_value = (14.0, 2.0, 6.0)
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 3.0
        noise.inputs["Detail"].default_value = 8.0
        noise.inputs["Distortion"].default_value = 0.5
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].position = 0.28
        ramp.color_ramp.elements[0].color = (*col_b, 1.0)
        ramp.color_ramp.elements[1].position = 0.72
        ramp.color_ramp.elements[1].color = (*col_a, 1.0)
        nt.links.new(tex_coord.outputs["Object"], mapping.inputs["Vector"])
        nt.links.new(mapping.outputs["Vector"], noise.inputs["Vector"])
        nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
        nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = rough
        return m

    def make_chrome_mat(name):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        bsdf = m.node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Base Color"].default_value = (0.85, 0.77, 0.65, 1.0)
        bsdf.inputs["Metallic"].default_value = 1.0
        bsdf.inputs["Roughness"].default_value = 0.05
        return m

    def make_emis_mat(name, col_rgb, strength):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        nt = m.node_tree
        nt.nodes.clear()
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        em = nt.nodes.new("ShaderNodeEmission")
        em.inputs["Color"].default_value = (*col_rgb, 1.0)
        em.inputs["Strength"].default_value = strength
        nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
        return m

    mat_plaster = make_plaster_mat("ProofPlaster", (0.82, 0.78, 0.73), 0.85)
    mat_inner_plaster = make_plaster_mat("ProofInnerPlaster", (0.84, 0.81, 0.76), 0.88)
    mat_ribbon_plaster = make_plaster_mat("ProofRibbonPlaster", (0.87, 0.84, 0.79), 0.76)
    mat_oak = make_oak_mat("ProofBlondOak", (0.64, 0.54, 0.43), (0.50, 0.40, 0.30), 0.58)
    mat_outer_drum = make_oak_mat("ProofOuterDrumOak", (0.72, 0.63, 0.52), (0.58, 0.48, 0.38), 0.62)
    mat_walnut = make_oak_mat("ProofWalnut", (0.28, 0.17, 0.10), (0.16, 0.09, 0.05), 0.54)
    mat_chrome = make_chrome_mat("ProofChampagneChrome")
    mat_ceil_led = make_emis_mat("ProofCeilLED", (1.0, 0.68, 0.26), 95.0)
    mat_rib_led = make_emis_mat("ProofRibLED", (1.0, 0.65, 0.24), 145.0)
    mat_floor = make_oak_mat("ProofFloorOak", (0.48, 0.36, 0.24), (0.36, 0.26, 0.16), 0.52)
    mat_mirror = bpy.data.materials.new("ProofSmokedMirror")
    mat_mirror.use_nodes = True
    bsdf_m = mat_mirror.node_tree.nodes.get("Principled BSDF")
    bsdf_m.inputs["Base Color"].default_value = (0.04, 0.036, 0.032, 1.0)
    bsdf_m.inputs["Metallic"].default_value = 0.94
    bsdf_m.inputs["Roughness"].default_value = 0.03

    def set_mat(obj, mat):
        obj.data.materials.clear()
        obj.data.materials.append(mat)

    set_mat(objs["bulk"], mat_plaster)
    set_mat(objs["wood"], mat_oak)
    set_mat(objs["outer_d"], mat_outer_drum)
    set_mat(objs["outer_r"], mat_chrome)
    set_mat(objs["inner_d"], mat_inner_plaster)
    set_mat(objs["inner_r"], mat_chrome)
    set_mat(objs["ceil_led"], mat_ceil_led)
    set_mat(objs["ribbons"], mat_ribbon_plaster)
    set_mat(objs["rib_led"], mat_rib_led)
    set_mat(objs["roof"], mat_plaster)

    set_mat(proxies["room_walls"], make_plaster_mat("ProofWalls", (0.58, 0.53, 0.47), 0.85))
    set_mat(proxies["floor"], mat_floor)
    set_mat(proxies["walnut"], mat_walnut)
    set_mat(proxies["mirror"], mat_mirror)
    set_mat(proxies["desk"], make_plaster_mat("ProofDesk", (0.64, 0.56, 0.47), 0.46))

    def add_area_light(name, pos, target, energy, color, sx, sy):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.energy = energy
        ld.color = color
        ld.shape = "RECTANGLE"
        ld.size = sx
        ld.size_y = sy
        lo = bpy.data.objects.new(name, ld)
        lo.location = v3(*pos)
        direction = v3(*target) - lo.location
        lo.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        col.objects.link(lo)
        return lo

    # Balanced daylight & warm interior bounce so golden coves, chrome bands, & oak contours shine!
    add_area_light("ProofWinMain", (5.50, 6.35, 1.60), (1.80, 6.20, 1.50), 210.0, (1.0, 0.94, 0.84), 4.4, 2.7)
    add_area_light("ProofWinAlcove", (5.50, 1.72, 1.60), (2.20, 1.40, 1.40), 90.0, (1.0, 0.93, 0.82), 2.5, 2.7)
    add_area_light("ProofWestFill", (0.35, 6.30, 1.85), (2.80, 6.10, 2.60), 55.0, (1.0, 0.76, 0.46), 3.6, 1.8)

    bm_mh = bmesh.new()
    m_ring, m_out = [], []
    for i in range(64):
        a = (i / 64) * math.tau
        m_ring.append(bm_mh.verts.new(v3(MIRROR_CX + math.cos(a) * (MIRROR_R - 0.01), 0.036, MIRROR_CY + math.sin(a) * (MIRROR_R - 0.01))))
        m_out.append(bm_mh.verts.new(v3(MIRROR_CX + math.cos(a) * (MIRROR_R + 0.035), 0.036, MIRROR_CY + math.sin(a) * (MIRROR_R + 0.035))))
    for i in range(64):
        j = (i + 1) % 64
        add_oriented_quad(bm_mh, m_ring[i], m_ring[j], m_out[j], m_out[i], mu.Vector((0.0, -1.0, 0.0)))
    mh_obj = make_obj("_Proxy_MirrorHalo", bm_mh, col)
    set_mat(mh_obj, make_emis_mat("ProofMirrorHalo", (1.0, 0.70, 0.30), 28.0))

    cam_data = bpy.data.cameras.new("ProofCam")
    cam_obj = bpy.data.objects.new("ProofCam", cam_data)
    col.objects.link(cam_obj)
    scene.camera = cam_obj

    shots = [
        ("ceil_hero_upward.png", (3.95, 1.38, 8.95), (2.65, 3.10, 5.75), 18.0),
        ("ceil_side_profile.png", (0.80, 1.80, 6.20), (2.85, 3.05, 5.85), 22.0),
        ("alcove_ribbons_front.png", (2.80, 1.48, 4.20), (2.82, 1.98, 0.25), 18.0),
    ]

    for fname, (px, py, pz), (tx, ty, tz), lens in shots:
        cam_data.lens = lens
        cam_obj.location = v3(px, pz, py)
        direction = v3(tx, tz, ty) - cam_obj.location
        cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        out_path = PROOF_DIR / fname
        scene.render.filepath = str(out_path)
        print(f"Rendering Cycles studio proof: {out_path} ...")
        bpy.ops.render.render(write_still=True)
        print(f"Saved proof: {out_path} ({out_path.stat().st_size} bytes)")


# ---------------------------------------------------------------------------
# Main Build -> Bake -> Export GLB -> Render 3 Studio Proofs
# ---------------------------------------------------------------------------

def main():
    clear_scene()
    col = bpy.context.scene.collection

    bulk, wood, ceil_led = build_main_bulkhead_and_vault(col)
    outer_d, outer_r, inner_d, inner_r = build_nested_drums(col)
    ribbons, rib_led = build_alcove_ribbons(col)
    roof = build_roof_blocker(col)

    export_objs = [bulk, wood, outer_d, outer_r, inner_d, inner_r, ceil_led, ribbons, rib_led, roof]
    assign_uvs(export_objs)

    total_tris = 0
    print("=== Exported Mesh Triangle Audit ===")
    for obj in export_objs:
        tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
        total_tris += tris
        print(f"  {obj.name:24s}: {tris:6d} tris ({len(obj.data.vertices):6d} verts)")
    print(f"  {'TOTAL':24s}: {total_tris:6d} tris")

    proxies = build_proxy_room_shell(col)
    bake_ceiling_maps([bulk, wood, outer_d, inner_d, ribbons], ceil_led, rib_led, roof, proxies)

    bpy.ops.object.select_all(action="DESELECT")
    for obj in export_objs:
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

    render_studio_proofs(
        col,
        {
            "bulk": bulk,
            "wood": wood,
            "outer_d": outer_d,
            "outer_r": outer_r,
            "inner_d": inner_d,
            "inner_r": inner_r,
            "ceil_led": ceil_led,
            "ribbons": ribbons,
            "rib_led": rib_led,
            "roof": roof,
        },
        proxies,
    )


if __name__ == "__main__":
    main()
