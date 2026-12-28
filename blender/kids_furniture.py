"""Blender 4.5 LTS: Build Kids' Sculptural Suite — Hero Furniture, Iconic
Sculptural V-Notch Ceramic Tulip Lamps, Italian Alcove Set, Styled Media
Console & Museum-Grade Botanical Planters / Florals.

Note: Plush folded duvet, casually rumpled throw blanket, and 6 twin-panel
pinched pillows are built at high tessellation with vertex-color contact AO
and sewn perimeter piping in `src/kids/bedding.js` (sitting cleanly onto
`Bed_Mattress`: X in [0.38, 2.52], Z in [5.40, 7.30], topY = 0.56).

Coordinate convention:
- Three.js: +X East, +Y Up, +Z South (-Z North)
- Blender:  Vector((x, -z_three, y_up))

Exports:
- src/kids/assets/kids-furniture.glb
- Optional Cycles studio proofs when RENDER_PROOFS=1
"""
import math
import os
import random
from pathlib import Path
import bpy
import bmesh
import mathutils as mu

ROOT = Path(__file__).resolve().parents[1]
OUT_GLB = ROOT / "src" / "kids" / "assets" / "kids-furniture.glb"
OUT_GLB.parent.mkdir(parents=True, exist_ok=True)

PROOF_DIR = Path(
    os.environ.get(
        "PROOF_DIR",
        "/Users/siddharth/.t3/userdata/providers/antigravity/"
        "ac0a3dfd6dddb20962cecff6ee5fe65e19d3923be20e52c5ab52ff877f7e4c32/"
        "antigravity-acp/brain/dd6717b0-88a0-4f4e-a8f5-292b725325ae/scratch/proofs",
    )
)


def v3(x, z_three, y_up):
    return mu.Vector((x, -z_three, y_up))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def smoothstep(edge0, edge1, x):
    t = max(0.0, min(1.0, (x - edge0) / max(1e-8, edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


def make_obj(name, bm, col, subsurf_levels=0):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    if subsurf_levels > 0:
        mod = obj.modifiers.new(name="Subsurf", type="SUBSURF")
        mod.levels = subsurf_levels
        mod.render_levels = subsurf_levels
        mod.boundary_smooth = "PRESERVE_CORNERS"
        depsgraph = bpy.context.evaluated_depsgraph_get()
        eval_obj = obj.evaluated_get(depsgraph)
        new_mesh = bpy.data.meshes.new_from_object(eval_obj)
        for p in new_mesh.polygons:
            p.use_smooth = True
        old_mesh = obj.data
        obj.modifiers.clear()
        obj.data = new_mesh
        bpy.data.meshes.remove(old_mesh)
        new_mesh.name = name
    return obj


def add_tube_along_points(bm, pts, radius, segs=10, closed=False, r_end=None):
    """Sweep a smooth circular tube (constant or linearly tapered) along 3D Blender points."""
    n = len(pts)
    if n < 2:
        return
    rings = []
    prev_n = None
    for i, p in enumerate(pts):
        if closed:
            t = (pts[(i + 1) % n] - pts[(i - 1) % n])
        elif i == 0:
            t = pts[1] - pts[0]
        elif i == n - 1:
            t = pts[-1] - pts[-2]
        else:
            t = pts[i + 1] - pts[i - 1]
        if t.length < 1e-8:
            t = mu.Vector((0, 0, 1))
        else:
            t.normalize()
        if prev_n is None:
            ref = mu.Vector((0, 0, 1)) if abs(t.z) < 0.9 else mu.Vector((1, 0, 0))
            nrm = (ref - ref.dot(t) * t).normalized()
        else:
            nrm = (prev_n - prev_n.dot(t) * t)
            if nrm.length < 1e-6:
                ref = mu.Vector((0, 0, 1)) if abs(t.z) < 0.9 else mu.Vector((1, 0, 0))
                nrm = (ref - ref.dot(t) * t).normalized()
            else:
                nrm.normalize()
        prev_n = nrm
        binrm = t.cross(nrm).normalized()
        u_frac = i / max(1, n - 1)
        r = radius if r_end is None else (radius * (1.0 - u_frac) + r_end * u_frac)
        ring = []
        for s in range(segs):
            a = (s / segs) * math.tau
            offset = (math.cos(a) * nrm + math.sin(a) * binrm) * r
            ring.append(bm.verts.new(p + offset))
        rings.append(ring)

    count = n if closed else n - 1
    for i in range(count):
        ra = rings[i]
        rb = rings[(i + 1) % n]
        for s in range(segs):
            s2 = (s + 1) % segs
            bm.faces.new((ra[s], ra[s2], rb[s2], rb[s]))
    if not closed:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])


def add_lathe(bm, cx, cz, y0, profile_ry, segs=48, cap_bottom=True, cap_top=False, ripple_amp=0.0):
    """Lathe a smooth rotational mesh around vertical axis at (cx, cz).
    profile_ry: list of (radius, y_local). If radius <= 1e-5, treated as pole vertex.
    """
    rings = []
    for k, (rad, yl) in enumerate(profile_ry):
        y = y0 + yl
        if rad <= 1e-5:
            rings.append([bm.verts.new(v3(cx, cz, y))])
        else:
            r_eff = rad + (ripple_amp * math.sin(k * 1.65) if ripple_amp else 0.0)
            ring = []
            for i in range(segs):
                a = (i / segs) * math.tau
                ring.append(bm.verts.new(v3(cx + math.cos(a) * r_eff, cz - math.sin(a) * r_eff, y)))
            rings.append(ring)

    for k in range(len(rings) - 1):
        ra, rb = rings[k], rings[k + 1]
        if len(ra) == 1 and len(rb) > 1:
            for i in range(segs):
                j = (i + 1) % segs
                bm.faces.new((ra[0], rb[i], rb[j]))
        elif len(ra) > 1 and len(rb) == 1:
            for i in range(segs):
                j = (i + 1) % segs
                bm.faces.new((ra[i], rb[0], ra[j]))
        elif len(ra) > 1 and len(rb) > 1:
            for i in range(segs):
                j = (i + 1) % segs
                bm.faces.new((ra[i], ra[j], rb[j], rb[i]))

    if cap_bottom and len(rings[0]) > 1:
        bm.faces.new(list(reversed(rings[0])))
    if cap_top and len(rings[-1]) > 1:
        bm.faces.new(rings[-1])


def rounded_rect_loop(x0, x1, z0, z1, r_back, r_front, arc_segs=10, edge_segs=6):
    """Return CCW 2D points (x, z_three) around a rounded rectangle with independent
    west/back (-X) and east/front (+X) corner radii, plus outward normals (nx, nz_three).
    Note: ordered CCW in Blender XY (x, -z_three).
    """
    # Corners in Blender XY order:
    # 0: (+X, -Z_three) = Front-North (x1 - r_front, z0 + r_front), angles 0 -> pi/2 in Blender XY
    # 1: (-X, -Z_three) = Back-North  (x0 + r_back,  z0 + r_back),  angles pi/2 -> pi
    # 2: (-X, +Z_three) = Back-South  (x0 + r_back,  z1 - r_back),  angles pi -> 3pi/2
    # 3: (+X, +Z_three) = Front-South (x1 - r_front, z1 - r_front), angles 3pi/2 -> 2pi
    corners = [
        (x1 - r_front, z0 + r_front, r_front, 0.0, math.pi * 0.5),
        (x0 + r_back, z0 + r_back, r_back, math.pi * 0.5, math.pi),
        (x0 + r_back, z1 - r_back, r_back, math.pi, math.pi * 1.5),
        (x1 - r_front, z1 - r_front, r_front, math.pi * 1.5, math.tau),
    ]
    pts = []
    nrms = []
    for ci, (ox, oz, rad, a0, a1) in enumerate(corners):
        for s in range(arc_segs + 1):
            a = a0 + (s / arc_segs) * (a1 - a0)
            nx = math.cos(a)
            ny_bl = math.sin(a)
            nz = -ny_bl
            pts.append((ox + nx * rad, oz + nz * rad))
            nrms.append((nx, nz))
        # Subdivide straight segment to next corner
        nx_c, nz_c, rad_n, na0, _ = corners[(ci + 1) % 4]
        p_end = (nx_c + math.cos(na0) * rad_n, nz_c - math.sin(na0) * rad_n)
        p_start = pts[-1]
        enx, enz = nrms[-1]
        for e in range(1, edge_segs):
            t = e / edge_segs
            pts.append((p_start[0] + (p_end[0] - p_start[0]) * t, p_start[1] + (p_end[1] - p_start[1]) * t))
            nrms.append((enx, enz))
    return pts, nrms


def add_hardcover_book(bm, cx, cz, y0, length, width, thickness, yaw_rad=0.0):
    """Build a realistic hardcover book with overhanging boards, curved spine & recessed page block."""
    rot = mu.Matrix.Rotation(yaw_rad, 4, "Z")
    tr = mu.Matrix.Translation(v3(cx, cz, y0)) @ rot
    board_t = min(0.0032, thickness * 0.14)
    page_h = thickness - 2.0 * board_t
    # Bottom board & top board
    for bz in (board_t * 0.5, thickness - board_t * 0.5):
        m = tr @ mu.Matrix.Translation((0.0, 0.0, bz)) @ mu.Matrix.Diagonal((length, width, board_t, 1.0))
        res = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
        edges = list({e for v in res["verts"] for e in v.link_edges})
        bmesh.ops.bevel(bm, geom=edges, offset=0.0008, segments=1, affect="EDGES", clamp_overlap=True)
    # Spine along -X side
    spine_m = tr @ mu.Matrix.Translation((-length * 0.5 + board_t * 0.6, 0.0, thickness * 0.5)) @ mu.Matrix.Diagonal((board_t * 1.4, width, thickness, 1.0))
    res_s = bmesh.ops.create_cube(bm, size=1.0, matrix=spine_m)
    edges_s = list({e for v in res_s["verts"] for e in v.link_edges})
    bmesh.ops.bevel(bm, geom=edges_s, offset=board_t * 0.45, segments=2, affect="EDGES", clamp_overlap=True)
    # Recessed page block
    inset = 0.005
    page_m = tr @ mu.Matrix.Translation((inset * 0.25, 0.0, thickness * 0.5)) @ mu.Matrix.Diagonal((length - inset * 1.5, width - inset * 2.0, page_h, 1.0))
    bmesh.ops.create_cube(bm, size=1.0, matrix=page_m)


# =============================================================================
# 1. HERO CURVED PLATFORM BED, PIPED WELT, 10-CHANNEL HEADBOARD & MATTRESS
# =============================================================================
def build_bed(col):
    cz = 6.35
    x0, x1 = 0.16, 2.66
    z0, z1 = 5.26, 7.44

    # --- A. Bed_Plinth: Ultra-smooth Subsurf(2) curved upholstered platform + shadow toe-kick ---
    bm_plinth = bmesh.new()
    pts, nrms = rounded_rect_loop(x0, x1, z0, z1, r_back=0.14, r_front=0.34, arc_segs=10, edge_segs=6)
    n_p = len(pts)

    # Cross-section profile (outward_offset_from_perimeter, y_height)
    # Starts at recessed bottom toe-kick, sweeps out to softly pillowed upholstered belly,
    # rolls cleanly over the top shoulder, across the cushioned ledge, and down to mattress deck.
    plinth_profile = [
        (-0.085, 0.000),  # Toe-kick floor edge
        (-0.085, 0.036),  # Toe-kick top recess
        (-0.032, 0.036),  # Underside upholstered return
        (-0.014, 0.052),  # Lower rounded curve
        (0.006, 0.115),   # Soft lower belly swell
        (0.014, 0.185),   # Plush mid-height upholstered crown
        (0.006, 0.265),   # Upper side curve
        (-0.012, 0.318),  # Top shoulder roll
        (-0.030, 0.338),  # Top welt crease seat
        (-0.075, 0.343),  # Cushioned top ledge crest
        (-0.135, 0.338),  # Inner ledge lip
        (-0.155, 0.320),  # Mattress pocket bevel
        (-0.160, 0.295),  # Mattress deck recess
    ]
    rings = []
    for off, yh in plinth_profile:
        ring = []
        for (px, pz), (nx, nz) in zip(pts, nrms):
            ring.append(bm_plinth.verts.new(v3(px + nx * off, pz + nz * off, yh)))
        rings.append(ring)

    for k in range(len(rings) - 1):
        ra, rb = rings[k], rings[k + 1]
        for i in range(n_p):
            j = (i + 1) % n_p
            bm_plinth.faces.new((ra[i], ra[j], rb[j], rb[i]))

    # Close inner mattress deck & bottom floor plate cleanly with center pole (quad-friendly fan)
    cx_bed = (x0 + x1) * 0.5
    top_center = bm_plinth.verts.new(v3(cx_bed, cz, 0.295))
    bot_center = bm_plinth.verts.new(v3(cx_bed, cz, 0.000))
    for i in range(n_p):
        j = (i + 1) % n_p
        bm_plinth.faces.new((rings[-1][i], rings[-1][j], top_center))
        bm_plinth.faces.new((rings[0][j], rings[0][i], bot_center))

    # --- B. Bed_Welt: Real 6 mm continuous piped welt cord on platform & headboard ---
    bm_welt = bmesh.new()
    welt_r = 0.0042  # ~8.4mm visual cord seated half-embedded -> crisp 6mm visible piped bead
    plinth_welt_pts = [v3(px - nx * 0.024, pz - nz * 0.024, 0.336) for (px, pz), (nx, nz) in zip(pts, nrms)]
    add_tube_along_points(bm_welt, plinth_welt_pts, radius=welt_r, segs=10, closed=True)

    # --- C. Bed_Headboard: Thick rounded-shoulder outer bolster + 10 deeply puffed channels ---
    bm_hb = bmesh.new()

    # 1) Inverted-U outer curved bolster surround path in (z_three, y_up)
    # Left bolster centerline Z = 5.345, right Z = 7.355, top Y = 1.135, corner radius R = 0.16
    # Cross-section radius in Z/Y = 0.085 (outer bounds: Z in [5.26, 7.44], Y_top = 1.22),
    # X centered at 0.26 with half-depth 0.12 (X in [0.14, 0.38]).
    r_hb_c = 0.16
    z_l, z_r = 5.345, 7.355
    y_bot, y_top = 0.30, 1.135
    u_path = []  # (z, y, out_z, out_y)
    # Up left leg
    for k in range(10):
        t = k / 9.0
        u_path.append((z_l, y_bot + t * (y_top - r_hb_c - y_bot), -1.0, 0.0))
    # Left-top rounded corner arc (angle pi -> pi/2)
    for k in range(1, 11):
        a = math.pi - (k / 10.0) * (math.pi * 0.5)
        u_path.append((z_l + r_hb_c + math.cos(a) * r_hb_c, y_top - r_hb_c + math.sin(a) * r_hb_c, math.cos(a), math.sin(a)))
    # Top span
    for k in range(1, 14):
        t = k / 14.0
        u_path.append((z_l + r_hb_c + t * ((z_r - r_hb_c) - (z_l + r_hb_c)), y_top, 0.0, 1.0))
    # Right-top rounded corner arc (angle pi/2 -> 0)
    for k in range(0, 11):
        a = math.pi * 0.5 - (k / 10.0) * (math.pi * 0.5)
        u_path.append((z_r - r_hb_c + math.cos(a) * r_hb_c, y_top - r_hb_c + math.sin(a) * r_hb_c, math.cos(a), math.sin(a)))
    # Down right leg
    for k in range(1, 10):
        t = k / 9.0
        u_path.append((z_r, (y_top - r_hb_c) - t * (y_top - r_hb_c - y_bot), 1.0, 0.0))

    # Sweep plump squircle bolster cross-section along u_path
    cs_segs = 18
    hb_rings = []
    hb_welt_outer = []
    hb_welt_inner = []
    for pz, py, oz, oy in u_path:
        ring = []
        for s in range(cs_segs):
            a = (s / cs_segs) * math.tau
            ca, sa = math.cos(a), math.sin(a)
            # Soft squircle fullness (flattened slightly at wall back X=0.14, plush forward X=0.38)
            sx = math.copysign(abs(ca) ** 0.82, ca) * 0.120
            sr = math.copysign(abs(sa) ** 0.85, sa) * 0.086
            x_val = 0.260 + sx
            z_val = pz + oz * sr
            y_val = py + oy * sr
            ring.append(bm_hb.verts.new(v3(x_val, z_val, y_val)))
        hb_rings.append(ring)
        # Outer shoulder welt (front-outer 45° crest of bolster)
        hb_welt_outer.append(v3(0.260 + 0.098, pz + oz * 0.068, py + oy * 0.068))
        # Inner framing welt (tucked along channel seam)
        hb_welt_inner.append(v3(0.260 + 0.068, pz - oz * 0.082, py - oy * 0.082))

    for i in range(len(hb_rings) - 1):
        ra, rb = hb_rings[i], hb_rings[i + 1]
        for s in range(cs_segs):
            s2 = (s + 1) % cs_segs
            bm_hb.faces.new((ra[s], rb[s], rb[s2], ra[s2]))
    bm_hb.faces.new(list(reversed(hb_rings[0])))
    bm_hb.faces.new(hb_rings[-1])

    # Add headboard outer & inner piped welts
    add_tube_along_points(bm_welt, hb_welt_outer, radius=welt_r, segs=10, closed=False)
    add_tube_along_points(bm_welt, hb_welt_inner, radius=welt_r * 0.85, segs=8, closed=False)

    # 2) Solid upholstered rear backing panel sealing behind the 10 channels
    back_m = mu.Matrix.Translation(v3(0.195, cz, 0.72)) @ mu.Matrix.Diagonal((0.11, 2.02, 0.86, 1.0))
    res_b = bmesh.ops.create_cube(bm_hb, size=1.0, matrix=back_m)
    edges_b = list({e for v in res_b["verts"] for e in v.link_edges})
    bmesh.ops.bevel(bm_hb, geom=edges_b, offset=0.04, segments=2, affect="EDGES", clamp_overlap=True)

    # 3) 10 Deeply Puffed Plump Vertical Upholstered Channel Bolsters
    n_ch = 10
    ch_z0, ch_z1 = 5.415, 7.285
    ch_w = (ch_z1 - ch_z0) / n_ch
    ch_y0, ch_y1 = 0.30, 1.072
    nu, nv = 14, 20

    for ci in range(n_ch):
        zc = ch_z0 + (ci + 0.5) * ch_w
        # Slightly shorten outer-most channels near top bolster corners so they tuck seamlessly
        corner_trim = 0.022 if ci in (0, n_ch - 1) else 0.0
        y_hi = ch_y1 - corner_trim
        ch_grid = []
        for iv in range(nv + 1):
            tv = iv / nv
            v_n = tv * 2.0 - 1.0  # -1..+1
            y_val = ch_y0 + tv * (y_hi - ch_y0)
            # Soft rounded pillow top & bottom tuck
            v_bulge = math.pow(max(0.0, 1.0 - abs(v_n) ** 4.2), 0.42)
            belly = 1.0 + 0.09 * math.sin(tv * math.pi)
            row = []
            for iu in range(nu + 1):
                tu = iu / nu
                u_n = tu * 2.0 - 1.0  # -1..+1
                # Deep plush cylindrical puff with crisp pinched stitch trough at u_n = +/-1
                u_bulge = math.pow(max(0.0, 1.0 - abs(u_n) ** 2.35), 0.52)
                # Subtle realistic upholstery stitch pucker near trough edges
                pucker = 0.003 * math.sin(tv * 16.0 + ci * 1.7) * (u_n * u_n)
                z_val = zc + u_n * (ch_w * 0.495)
                x_val = 0.245 + (0.168 * u_bulge * v_bulge * belly) + pucker
                row.append(bm_hb.verts.new(v3(x_val, z_val, y_val)))
            ch_grid.append(row)

        for iv in range(nv):
            for iu in range(nu):
                bm_hb.faces.new((
                    ch_grid[iv][iu],
                    ch_grid[iv][iu + 1],
                    ch_grid[iv + 1][iu + 1],
                    ch_grid[iv + 1][iu],
                ))
        # Close back edges to backing panel cleanly
        for iv in range(nv):
            v_b0 = bm_hb.verts.new(v3(0.22, ch_z0 + ci * ch_w + 0.002, ch_y0 + (iv / nv) * (y_hi - ch_y0)))
            v_b1 = bm_hb.verts.new(v3(0.22, ch_z0 + ci * ch_w + 0.002, ch_y0 + ((iv + 1) / nv) * (y_hi - ch_y0)))
            bm_hb.faces.new((v_b0, ch_grid[iv][0], ch_grid[iv + 1][0], v_b1))

    # --- D. Bed_Mattress: Soft crowned pillow-top mattress with fitted-sheet corner creases ---
    # Exact target bounds: X in [0.38, 2.52], Z in [5.40, 7.30], Y in [0.30, 0.56]
    bm_mat = bmesh.new()
    m_x0, m_x1 = 0.38, 2.52
    m_z0, m_z1 = 5.40, 7.30
    m_y0, m_y1 = 0.30, 0.56
    m_cx, m_cz, m_cy = (m_x0 + m_x1) * 0.5, (m_z0 + m_z1) * 0.5, (m_y0 + m_y1) * 0.5
    m_hx, m_hz, m_hy = (m_x1 - m_x0) * 0.5, (m_z1 - m_z0) * 0.5, (m_y1 - m_y0) * 0.5

    # Build a high-res sculpted pillow-top cube (16x16x8 grid) then deform organically
    res_m = bmesh.ops.create_cube(bm_mat, size=2.0)
    bmesh.ops.subdivide_edges(bm_mat, edges=bm_mat.edges[:], cuts=14, use_grid_fill=True)
    for v in bm_mat.verts:
        ux, uy, uz = v.co.x, v.co.y, v.co.z  # in [-1, 1]
        # Map to rounded pillow-top superellipsoid / beveled box
        # Round horizontal corners nicely (larger at foot +X, tighter at headboard -X)
        r_c = 0.14 if ux > 0 else 0.08
        rx = m_hx - r_c
        rz = m_hz - r_c
        px = ux * m_hx
        pz = uz * m_hz
        # Corner pull-in
        ox = max(0.0, abs(px) - rx)
        oz = max(0.0, abs(pz) - rz)
        if ox > 0.0 and oz > 0.0:
            ang = math.atan2(oz, ox)
            d_box = max(ox, oz)
            d_rad = math.hypot(ox, oz)
            scale_c = d_box / max(1e-6, d_rad)
            # Blend smoothly toward rounded corner
            px = math.copysign(rx + ox * scale_c, px)
            pz = math.copysign(rz + oz * scale_c, pz)

        # Pillow-top edge roll along Y (vertical uy in [-1, 1])
        edge_dist = min(m_hx - abs(px), m_hz - abs(pz))
        shoulder = smoothstep(0.0, 0.075, edge_dist)
        py = uy * m_hy
        if uy > 0.55:
            # Soft rounded top lip + gentle 5mm center crown (strictly topY ~ 0.560)
            t_top = (uy - 0.55) / 0.45
            roll_drop = (1.0 - shoulder) * 0.036 * (t_top ** 1.6)
            crown = 0.005 * (1.0 - ux * ux) * (1.0 - uz * uz) * t_top
            py = py - roll_drop + crown
        elif uy < -0.65:
            t_bot = (-0.65 - uy) / 0.35
            py = py + (1.0 - shoulder) * 0.028 * (t_bot ** 1.6)

        # Tailored pillow-top tape groove at uy ~ 0.62 and subtle fitted-sheet corner creases on sides
        if edge_dist < 0.045:
            tape_pinch = 0.0055 * math.exp(-((uy - 0.62) / 0.11) ** 2)
            # Subtle diagonal fitted-sheet creases concentrated near the 4 vertical corners
            corner_prox = smoothstep(0.45, 0.96, abs(ux)) * smoothstep(0.45, 0.96, abs(uz))
            sheet_crease = 0.0052 * corner_prox * math.sin(uy * 11.0 + (ux * uz) * 8.0) * (1.0 - abs(uy) * 0.4)
            # Gentle tension fold along side walls
            side_wave = 0.0024 * math.sin(px * 9.5 + pz * 7.2 + uy * 4.0) * (1.0 - uy * uy)
            inward = tape_pinch - sheet_crease - side_wave
            mag = math.hypot(px, pz) + 1e-6
            px -= (px / mag) * inward
            pz -= (pz / mag) * inward

        v.co = v3(m_cx + px, m_cz + pz, m_cy + py)

    obj_plinth = make_obj("Bed_Plinth", bm_plinth, col, subsurf_levels=1)
    obj_welt = make_obj("Bed_Welt", bm_welt, col, subsurf_levels=0)
    obj_hb = make_obj("Bed_Headboard", bm_hb, col, subsurf_levels=1)
    obj_mat = make_obj("Bed_Mattress", bm_mat, col, subsurf_levels=1)
    return [obj_plinth, obj_welt, obj_hb, obj_mat]


# =============================================================================
# 2. FLOATING CURVED BULLNOSE NIGHTSTANDS & ICONIC V-NOTCH TULIP CERAMIC LAMPS
# =============================================================================
def bullnose_nightstand_loop(x0, x1, z_inner, z_outer, is_south, arc_segs=26, straight_segs=10):
    """Build exact D-shaped bullnose plan contour matching reference photo:
    - Straight architectural inner end (toward bed) with crisp R=0.018 corner
    - Sweeping full-depth semicircular bullnose outer end (R = (x1-x0)/2 = 0.28 m)
    Returned in CCW order in Blender XY (x, -z_three).
    """
    r_bn = (x1 - x0) * 0.5  # 0.28 m
    cx = (x0 + x1) * 0.5    # 0.30 m
    r_in = 0.018
    pts = []
    if is_south:
        # z_inner = 7.55, z_outer = 8.53; bullnose center at (cx, z_outer - r_bn = 8.25)
        cz_bn = z_outer - r_bn
        # Start at back-inner corner (x0, z_inner) -> go CCW in Blender XY:
        # Wait: in Blender XY, y_bl = -z_three, so smaller z_three is HIGHER y_bl!
        # Let's trace CCW in Blender XY:
        # 1) Inner straight edge (+Y_bl = z_inner) going from +X (x1 - r_in) to -X (x0)
        # 2) Back wall straight edge (-X = x0) going from z_inner to cz_bn
        # 3) Bullnose semicircle (bottom in Blender XY, angles pi -> 2pi) around (cx, cz_bn)
        # 4) Front straight edge (+X = x1) going from cz_bn back to z_inner + r_in
        # 5) Small front-inner corner arc (angles 0 -> pi/2)
        # Front-inner arc (0 -> pi/2)
        for s in range(5):
            a = (s / 4.0) * (math.pi * 0.5)
            pts.append((x1 - r_in + math.cos(a) * r_in, z_inner + r_in - math.sin(a) * r_in))
        # Inner straight edge to back wall
        for s in range(1, 7):
            t = s / 6.0
            pts.append(((x1 - r_in) * (1.0 - t) + x0 * t, z_inner))
        # Back wall edge from z_inner to cz_bn
        for s in range(1, straight_segs):
            t = s / straight_segs
            pts.append((x0, z_inner + (cz_bn - z_inner) * t))
        # Full semicircular bullnose (angles pi -> 2pi in Blender XY => sin(a) <= 0 => z >= cz_bn)
        for s in range(arc_segs + 1):
            a = math.pi + (s / arc_segs) * math.pi
            pts.append((cx + math.cos(a) * r_bn, cz_bn - math.sin(a) * r_bn))
        # Front straight edge from cz_bn back up to z_inner + r_in
        for s in range(1, straight_segs):
            t = s / straight_segs
            pts.append((x1, cz_bn + (z_inner + r_in - cz_bn) * t))
    else:
        # North nightstand (mirrored): z_inner = 5.15, z_outer = 4.17; bullnose center at (cx, 4.45)
        cz_bn = z_outer + r_bn
        # CCW in Blender XY:
        # 1) Bullnose semicircle at top of Blender XY (angles 0 -> pi => sin(a) >= 0 => z <= cz_bn)
        for s in range(arc_segs + 1):
            a = (s / arc_segs) * math.pi
            pts.append((cx + math.cos(a) * r_bn, cz_bn - math.sin(a) * r_bn))
        # 2) Back wall straight edge (-X = x0) from cz_bn down to z_inner
        for s in range(1, straight_segs):
            t = s / straight_segs
            pts.append((x0, cz_bn + (z_inner - cz_bn) * t))
        # 3) Inner straight edge (z = z_inner) from x0 to x1 - r_in
        for s in range(1, 7):
            t = s / 6.0
            pts.append((x0 * (1.0 - t) + (x1 - r_in) * t, z_inner))
        # 4) Front-inner corner arc (angles 3pi/2 -> 2pi)
        for s in range(5):
            a = math.pi * 1.5 + (s / 4.0) * (math.pi * 0.5)
            pts.append((x1 - r_in + math.cos(a) * r_in, z_inner - r_in - math.sin(a) * r_in))
        # 5) Front straight edge (+X = x1) from z_inner - r_in back to cz_bn
        for s in range(1, straight_segs):
            t = s / straight_segs
            pts.append((x1, (z_inner - r_in) + (cz_bn - (z_inner - r_in)) * t))
    return pts


def add_extruded_beveled_loop(bm, pts_xz, y0, y1, bevel=0.006, segs=3):
    """Extrude a closed 2D CCW loop (x, z_three) from y0 to y1 with smooth top/bottom bevels."""
    n = len(pts_xz)
    cx = sum(p[0] for p in pts_xz) / n
    cz = sum(p[1] for p in pts_xz) / n

    # Compute local outward 2D normals for clean inset
    nrms = []
    for i in range(n):
        p_prev = pts_xz[(i - 1) % n]
        p_next = pts_xz[(i + 1) % n]
        # Tangent in Blender XY: (dx, -dz)
        tx = p_next[0] - p_prev[0]
        ty = -(p_next[1] - p_prev[1])
        # Outward right normal of CCW curve in Blender XY is (ty, -tx)
        nx, ny = ty, -tx
        l = math.hypot(nx, ny) + 1e-8
        nrms.append((nx / l, -ny / l))  # convert back to (nx, nz_three)

    # Profile steps: bottom bevel, vertical wall, top bevel
    prof = []
    for s in range(segs + 1):
        a = (s / segs) * (math.pi * 0.5)  # 0 (flat bottom) -> pi/2 (outer wall)
        inset = bevel * (1.0 - math.sin(a))
        yh = y0 + bevel * (1.0 - math.cos(a))
        prof.append((inset, yh))
    for s in range(segs + 1):
        a = (s / segs) * (math.pi * 0.5)  # 0 (outer wall) -> pi/2 (flat top)
        inset = bevel * (1.0 - math.cos(a))
        yh = y1 - bevel * (1.0 - math.sin(a))
        prof.append((inset, yh))

    rings = []
    for inset, yh in prof:
        ring = []
        for (px, pz), (nx, nz) in zip(pts_xz, nrms):
            ring.append(bm.verts.new(v3(px - nx * inset, pz - nz * inset, yh)))
        rings.append(ring)

    for k in range(len(rings) - 1):
        ra, rb = rings[k], rings[k + 1]
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((ra[i], ra[j], rb[j], rb[i]))

    # Cap top & bottom cleanly with pole fan
    top_c = bm.verts.new(v3(cx, cz, y1))
    bot_c = bm.verts.new(v3(cx, cz, y0))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((rings[-1][i], rings[-1][j], top_c))
        bm.faces.new((rings[0][j], rings[0][i], bot_c))


def add_sculptural_tulip_lamp(bm_base, bm_shade, cx, cz, y0, facing_bl_angle):
    """Jeweler-grade iconic V-notched dark ceramic tulip ovoid cup + nested glowing
    pointed frosted alabaster teardrop dome matching reference photo!
    """
    # --- 1) Ceramic Tulip Cup (64 angular x 32 vertical rings, real 5.5 mm thick hollow shell) ---
    n_ang = 64
    n_h = 26
    h_max = 0.225  # y: 0.52 -> 0.745
    wall_t = 0.0062  # crisp visible glazed ceramic wall thickness

    def ovoid_r(t):
        # Plump sculptural pebble-ovoid cup: seated foot -> wide belly (R=0.135) -> gentle inward lip
        if t < 0.06:
            return 0.072 + (0.095 - 0.072) * smoothstep(0.0, 0.06, t)
        # Smooth asymmetric super-ellipse peaking at t ~ 0.44
        s = (t - 0.06) / 0.94
        return 0.095 + 0.040 * math.sin(s * math.pi * 0.84) + 0.014 * math.sin(s * math.pi) - 0.018 * (s ** 2.4)

    def rim_t_at(dphi):
        """C1-smooth sculptural tulip petal rim height t_rim in [0.56, 1.00] with
        a crisp-yet-graceful V-cleft at dphi=0 smoothly rounding over two tulip petal
        shoulders (zero sharp 90-degree corners!).
        """
        ap = abs(dphi)
        # Smooth V-cleft width ~48 deg half-angle, smoothly peaking at petal shoulders ~54 deg
        cleft_w = 0.86
        if ap < cleft_w:
            u = ap / cleft_w  # 0 at front V-bottom -> 1 at rounded petal shoulder peak
            # Sharp-bottomed V-shape near u=0 with 5mm notch fillet, transitioning smoothly
            # with zero slope (C1 continuous!) into the petal crest at u=1:
            v_core = (math.sqrt(u * u + 0.014) - math.sqrt(0.014)) / (math.sqrt(1.014) - math.sqrt(0.014))
            # Smooth C1 shoulder rounding: f(u) = sin(v_core * pi/2)^0.92 => slope ~linear at V tip, 0 at shoulder!
            petal_rise = math.sin(v_core * math.pi * 0.5) ** 0.90
            return 0.56 + 0.44 * petal_rise
        else:
            # Gentle graceful tulip rim curving smoothly around sides & back (1.00 -> 0.90)
            u_back = (ap - cleft_w) / (math.pi - cleft_w)
            return 1.00 - 0.10 * (0.5 - 0.5 * math.cos(u_back * math.pi))

    # Outer wall rings (j = 0..n_h), then 5 rounded rim-lip rings, then inner cavity down to t = 0.14
    outer_rings = []
    lip_rings = []
    inner_rings = []
    n_lip = 5
    n_in = 14

    for j in range(n_h + 1):
        frac = j / n_h
        ring = []
        for i in range(n_ang):
            dphi = (i / n_ang) * math.tau
            if dphi > math.pi:
                dphi -= math.tau
            ang = facing_bl_angle + dphi
            t = frac * rim_t_at(dphi)
            r = ovoid_r(t)
            y = y0 + t * h_max
            ring.append(bm_base.verts.new(v3(cx + math.cos(ang) * r, cz - math.sin(ang) * r, y)))
        outer_rings.append(ring)

    # Rounded beveled ceramic petal lip (sweeping smoothly from r_out to r_out - wall_t)
    for k in range(1, n_lip):
        a_lip = (k / n_lip) * math.pi  # 0 (outer) -> pi (inner)
        r_off = wall_t * 0.5 * (1.0 - math.cos(a_lip))
        y_off = wall_t * 0.45 * math.sin(a_lip)
        ring = []
        for i in range(n_ang):
            dphi = (i / n_ang) * math.tau
            if dphi > math.pi:
                dphi -= math.tau
            ang = facing_bl_angle + dphi
            t_r = rim_t_at(dphi)
            r = max(0.02, ovoid_r(t_r) - r_off)
            y = y0 + t_r * h_max + y_off
            ring.append(bm_base.verts.new(v3(cx + math.cos(ang) * r, cz - math.sin(ang) * r, y)))
        lip_rings.append(ring)

    # Inner hollow ceramic cavity wall descending from rim_t down to interior floor t=0.14
    for j in range(n_in + 1):
        frac = j / n_in
        ring = []
        for i in range(n_ang):
            dphi = (i / n_ang) * math.tau
            if dphi > math.pi:
                dphi -= math.tau
            ang = facing_bl_angle + dphi
            t_top = rim_t_at(dphi)
            t = t_top * (1.0 - frac) + 0.14 * frac
            r = max(0.02, ovoid_r(t) - wall_t)
            y = y0 + t * h_max
            ring.append(bm_base.verts.new(v3(cx + math.cos(ang) * r, cz - math.sin(ang) * r, y)))
        inner_rings.append(ring)

    all_rings = outer_rings + lip_rings + inner_rings
    for k in range(len(all_rings) - 1):
        ra, rb = all_rings[k], all_rings[k + 1]
        for i in range(n_ang):
            j = (i + 1) % n_ang
            bm_base.faces.new((ra[i], ra[j], rb[j], rb[i]))

    # Cap bottom ceramic foot & inner cavity floor
    foot_c = bm_base.verts.new(v3(cx, cz, y0))
    in_c = bm_base.verts.new(v3(cx, cz, y0 + 0.14 * h_max))
    for i in range(n_ang):
        j = (i + 1) % n_ang
        bm_base.faces.new((outer_rings[0][j], outer_rings[0][i], foot_c))
        bm_base.faces.new((inner_rings[-1][i], inner_rings[-1][j], in_c))

    # --- 2) Glowing Frosted Alabaster Pointed Teardrop Dome (Lamp_GlassShade) ---
    # Nestled cleanly inside the hollow ceramic tulip cup (Y = 0.575 -> 0.805 m)
    # Single C-infinity smooth analytic almond-dome profile: vertical tangent at shoulder,
    # graceful conical almond taper, and silky horizontal-tangent rounded apex (ZERO bump/seam!).
    shade_profile = []
    y_sh0 = y0 + 0.055
    h_belly = 0.102  # lower belly tucked inside ceramic cup
    h_dome = 0.128   # upper glowing almond dome rising cleanly through tulip V-cleft
    r_max = 0.111
    shade_profile.append((0.0, 0.0))
    # Lower belly nested inside cup (14 rings -> vertical tangent at top of belly)
    for k in range(14):
        s = k / 13.0
        yl = s * h_belly
        r = 0.068 + (r_max - 0.068) * math.sin(s * math.pi * 0.5)
        shade_profile.append((r, yl))
    # Smooth C-infinity almond dome (28 rings, concentrated gently near apex)
    for k in range(1, 29):
        t = k / 28.0
        a = t * (math.pi * 0.5)
        r = r_max * math.cos(a) * (1.0 - 0.30 * math.sin(a))
        yl = h_belly + h_dome * (math.sin(a) ** 0.84)
        shade_profile.append((max(0.0, r), yl))
    add_lathe(bm_shade, cx, cz, y_sh0, shade_profile, segs=64, cap_bottom=False, cap_top=False)


def add_accent_bud_bowl(bm, cx, cz, y0, r_max=0.066, h=0.048):
    """Low sculpted thick-walled matte ceramic bud bowl sitting beside the tulip lamp."""
    prof = [
        (0.000, 0.000),
        (r_max * 0.52, 0.000),
        (r_max * 0.72, h * 0.08),
        (r_max * 0.89, h * 0.24),
        (r_max * 0.99, h * 0.46),
        (r_max * 1.00, h * 0.66),
        (r_max * 0.95, h * 0.84),
        (r_max * 0.87, h * 0.96),
        (r_max * 0.80, h * 1.00),
        (r_max * 0.72, h * 0.96),
        (r_max * 0.66, h * 0.74),
        (r_max * 0.52, h * 0.36),
        (0.000, h * 0.26),
    ]
    add_lathe(bm, cx, cz, y0, prof, segs=48, cap_bottom=False, cap_top=False)


def build_nightstands_and_lamps(col):
    bm_ns = bmesh.new()
    bm_seams = bmesh.new()
    bm_lbase = bmesh.new()
    bm_lshade = bmesh.new()
    bm_bowl = bmesh.new()

    # South nightstand: Z = 8.04, width = 0.98 -> [7.55, 8.53]
    # North nightstand: Z = 4.66, width = 0.98 -> [4.17, 5.15]
    configs = [
        (8.04, 7.55, 8.53, True, 8.04, 7.75, -0.44),   # South foreground (faces camera +X/+Z)
        (4.66, 4.17, 5.15, False, 4.66, 4.95, -0.32),  # North background
    ]
    for cz, z_in, z_out, is_south, lamp_z, bowl_z, lamp_ang in configs:
        loop = bullnose_nightstand_loop(0.02, 0.58, z_in, z_out, is_south=is_south, arc_segs=28, straight_segs=10)
        add_extruded_beveled_loop(bm_ns, loop, 0.22, 0.52, bevel=0.007, segs=3)

        # Crisp 3 mm recessed vertical shadow-gap drawer joint + thin inset bottom plinth reveal
        # Main vertical drawer joint right before the curved bullnose transition (visible in ref photo!)
        joint_zs = [8.21, 7.88] if is_south else [4.49, 4.82]
        for jz in joint_zs:
            m_j = mu.Matrix.Translation(v3(0.579, jz, 0.37)) @ mu.Matrix.Diagonal((0.005, 0.0032, 0.286, 1.0))
            bmesh.ops.create_cube(bm_seams, size=1.0, matrix=m_j)
        # Subtle recessed horizontal shadow reveal just beneath top bevel
        z_str0 = min(z_in + 0.02, joint_zs[0])
        z_str1 = max(z_in + 0.02, joint_zs[0])
        m_top_g = mu.Matrix.Translation(v3(0.579, (z_str0 + z_str1) * 0.5, 0.506)) @ mu.Matrix.Diagonal((0.005, abs(z_str1 - z_str0), 0.003, 1.0))
        bmesh.ops.create_cube(bm_seams, size=1.0, matrix=m_top_g)
        # Thin inset recessed floating plinth reveal beneath carcass (Y = 0.205..0.222)
        inset_loop = bullnose_nightstand_loop(0.03, 0.535, z_in + 0.03 if is_south else z_in - 0.03,
                                              z_out - 0.045 if is_south else z_out + 0.045,
                                              is_south=is_south, arc_segs=20, straight_segs=6)
        add_extruded_beveled_loop(bm_seams, inset_loop, 0.204, 0.223, bevel=0.002, segs=1)

        # Iconic sculptural V-notch tulip ceramic lamp & companion accent bowl
        add_sculptural_tulip_lamp(bm_lbase, bm_lshade, 0.30, lamp_z, 0.52, facing_bl_angle=lamp_ang)
        add_accent_bud_bowl(bm_bowl, 0.23, bowl_z, 0.52, r_max=0.064 if is_south else 0.052, h=0.046 if is_south else 0.038)

    return [
        make_obj("Nightstand_Body", bm_ns, col),
        make_obj("Nightstand_Seams", bm_seams, col),
        make_obj("Lamp_CeramicBase", bm_lbase, col),
        make_obj("Lamp_GlassShade", bm_lshade, col),
        make_obj("Lamp_AccentBowl", bm_bowl, col),
    ]


# =============================================================================
# 3. ALCOVE FURNITURE, WATERFALL GLASS TABLE, DESK, MEDIA CONSOLE & STYLING
# =============================================================================
def add_sculptural_vase(bm, cx, cz, y0, scale=1.0, style="amphora"):
    """Lathed museum-grade ceramic vessels (amphora, ribbed, bottle, donut/ring)."""
    if style == "donut":
        # Sculptural hollow organic ceramic donut/ring vase
        r_maj = 0.088 * scale
        r_min = 0.036 * scale
        n_maj, n_min = 32, 16
        rings = []
        for i in range(n_maj):
            a = (i / n_maj) * math.tau
            # Slight organic oval height stretch & flat seated base
            ca, sa = math.cos(a), math.sin(a)
            pc_x = cx + ca * r_maj
            pc_y = y0 + r_maj + r_min * 0.72 + sa * r_maj * 1.12
            # Tangent along ring in (X, Y_up) plane
            tx, ty = -sa, ca * 1.12
            tl = math.hypot(tx, ty) + 1e-6
            nx, ny = ty / tl, -tx / tl  # radial outward in (X, Y)
            ring = []
            for j in range(n_min):
                b = (j / n_min) * math.tau
                cb, sb = math.cos(b), math.sin(b)
                rx_off = nx * cb * r_min
                ry_off = ny * cb * r_min
                rz_off = sb * (r_min * 0.78)
                y_final = max(y0, pc_y + ry_off)
                ring.append(bm.verts.new(v3(pc_x + rx_off, cz + rz_off, y_final)))
            rings.append(ring)
        for i in range(n_maj):
            ra, rb = rings[i], rings[(i + 1) % n_maj]
            for j in range(n_min):
                j2 = (j + 1) % n_min
                bm.faces.new((ra[j], ra[j2], rb[j2], rb[j]))
        # Small top vase neck collar
        add_lathe(bm, cx, cz, y0 + r_maj * 2.12 + r_min * 0.65,
                  [(0.022 * scale, 0.0), (0.024 * scale, 0.035 * scale), (0.018 * scale, 0.036 * scale), (0.017 * scale, 0.005 * scale)],
                  segs=20, cap_bottom=False, cap_top=False)
        return

    if style == "amphora":
        prof = [
            (0.000, 0.000), (0.044, 0.000), (0.068, 0.055), (0.078, 0.115),
            (0.066, 0.175), (0.036, 0.220), (0.042, 0.250), (0.036, 0.252),
            (0.030, 0.215), (0.000, 0.160),
        ]
        ripple = 0.0
    elif style == "ribbed":
        prof = []
        h = 0.21
        prof.append((0.0, 0.0))
        prof.append((0.056, 0.0))
        for k in range(18):
            t = k / 17.0
            r = 0.060 + 0.012 * math.sin(t * math.pi) + 0.0038 * math.sin(t * 28.0)
            prof.append((r, 0.006 + t * (h - 0.012)))
        prof.extend([(0.056, h), (0.048, h - 0.005), (0.046, h * 0.45), (0.0, h * 0.42)])
        ripple = 0.0
    elif style == "bottle":
        prof = [
            (0.000, 0.000), (0.052, 0.000), (0.074, 0.045), (0.076, 0.105),
            (0.058, 0.160), (0.024, 0.195), (0.022, 0.255), (0.026, 0.268),
            (0.020, 0.268), (0.017, 0.205), (0.000, 0.180),
        ]
        ripple = 0.0
    else:  # pebble pot
        prof = [
            (0.000, 0.000), (0.045, 0.000), (0.072, 0.035), (0.076, 0.072),
            (0.062, 0.105), (0.042, 0.118), (0.036, 0.114), (0.034, 0.070), (0.000, 0.060),
        ]
        ripple = 0.0
    prof_s = [(r * scale, y * scale) for r, y in prof]
    add_lathe(bm, cx, cz, y0, prof_s, segs=32, cap_bottom=False, cap_top=False, ripple_amp=ripple)


def build_alcove_and_media_furniture(col):
    bm_pouf = bmesh.new()
    bm_pouf_welt = bmesh.new()
    bm_chair = bmesh.new()
    bm_legs = bmesh.new()
    bm_table = bmesh.new()
    bm_books = bmesh.new()
    bm_desk = bmesh.new()
    bm_brass = bmesh.new()
    bm_media = bmesh.new()
    bm_decor = bmesh.new()

    # --- 1) Alcove_Pouf & Alcove_PoufWelt (X = 1.92, Z = 1.95, R = 0.45, H = 0.44) ---
    px, pz = 1.92, 1.95
    pouf_segs = 56
    # Profile (radius, y_up): recessed shadow base -> curved drum -> tailored mid-waist seam pinch ->
    # plush rounded top cushion -> subtle organic center depression
    pouf_prof = [
        (0.000, 0.012),
        (0.350, 0.012),
        (0.350, 0.040),  # recessed shadow base reveal
        (0.382, 0.048),
        (0.424, 0.095),
        (0.446, 0.175),
        (0.450, 0.245),
        (0.442, 0.270),
        (0.424, 0.285),  # deeply tailored horizontal mid-waist seam groove
        (0.444, 0.300),
        (0.455, 0.340),
        (0.447, 0.384),
        (0.416, 0.418),
        (0.365, 0.436),
        (0.285, 0.443),  # plush top cushion shoulder crest
        (0.180, 0.438),
        (0.085, 0.430),
        (0.000, 0.424),  # subtle organic seat cushion depression (-19mm)
    ]
    p_rings = []
    for rad, yh in pouf_prof:
        if rad <= 1e-5:
            p_rings.append([bm_pouf.verts.new(v3(px, pz, yh))])
        else:
            ring = []
            for i in range(pouf_segs):
                a = (i / pouf_segs) * math.tau
                # Subtle organic soft upholstery micro-variation on top cushion
                soft = 0.003 * math.sin(a * 3.0 + 0.6) * smoothstep(0.30, 0.44, yh) * (rad / 0.45)
                ring.append(bm_pouf.verts.new(v3(px + math.cos(a) * rad, pz - math.sin(a) * rad, yh + soft)))
            p_rings.append(ring)
    for k in range(len(p_rings) - 1):
        ra, rb = p_rings[k], p_rings[k + 1]
        if len(ra) == 1:
            for i in range(pouf_segs):
                bm_pouf.faces.new((ra[0], rb[i], rb[(i + 1) % pouf_segs]))
        elif len(rb) == 1:
            for i in range(pouf_segs):
                bm_pouf.faces.new((ra[i], rb[0], ra[(i + 1) % pouf_segs]))
        else:
            for i in range(pouf_segs):
                j = (i + 1) % pouf_segs
                bm_pouf.faces.new((ra[i], ra[j], rb[j], rb[i]))

    # Piped welt cord seated cleanly inside the tailored mid-waist seam + lower seam
    welt_mid = [v3(px + math.cos(i / 64 * math.tau) * 0.433, pz - math.sin(i / 64 * math.tau) * 0.433, 0.285) for i in range(64)]
    welt_bot = [v3(px + math.cos(i / 56 * math.tau) * 0.376, pz - math.sin(i / 56 * math.tau) * 0.376, 0.046) for i in range(56)]
    add_tube_along_points(bm_pouf_welt, welt_mid, radius=0.0058, segs=10, closed=True)
    add_tube_along_points(bm_pouf_welt, welt_bot, radius=0.0038, segs=8, closed=True)

    # --- 2) Alcove_Armchair & Alcove_ChairLegs (X = 3.55, Z = 1.55, facing coffee table (2.75, 2.08)) ---
    ch_x, ch_z = 3.55, 1.55
    # Forward direction toward coffee table (2.75, 2.08) in Three.js (X, Z) -> (-0.80, +0.53)
    fwd_x, fwd_z = -0.80, 0.53
    fl = math.hypot(fwd_x, fwd_z)
    fwd_x, fwd_z = fwd_x / fl, fwd_z / fl
    # Chair right vector in Three.js (X, Z): cross(up, fwd)? Wait: forward (+Z_loc), right (+X_loc):
    # Sitting in chair looking along fwd: right is (-fwd_z, +fwd_x) in (X, Z)!
    # Check: if fwd = (0, 1) (South), right = (-1, 0) (West). Correct!
    rgt_x, rgt_z = -fwd_z, fwd_x

    def ch_pt(lx, lz, ly):
        """Transform local chair coords (lx=right, lz=forward, ly=up) to Blender world vector."""
        wx = ch_x + rgt_x * lx + fwd_x * lz
        wz = ch_z + rgt_z * lx + fwd_z * lz
        return v3(wx, wz, ly)

    # A) Contoured Slim Padded Shell Seat (thickness ~4.8 cm, subtle ergonomic pitch + rounded waterfall lip)
    seat_n = 36
    seat_rings = []
    # Vertical cross-section slices around rounded-D seat contour (scale_r, ly_off)
    seat_prof = [
        (0.00, 0.402), (0.72, 0.404), (0.94, 0.410), (1.00, 0.425),
        (0.99, 0.444), (0.92, 0.456), (0.72, 0.460), (0.35, 0.456), (0.00, 0.453),
    ]
    for s_scale, ly_base in seat_prof:
        if s_scale <= 1e-5:
            seat_rings.append([bm_chair.verts.new(ch_pt(0.0, 0.0, ly_base))])
        else:
            ring = []
            for i in range(seat_n):
                a = (i / seat_n) * math.tau
                ca, sa = math.cos(a), math.sin(a)
                # Slightly wider at front (sa > 0), softly curved squircle
                w_front = 1.0 + 0.08 * max(0.0, sa)
                lx = math.copysign(abs(ca) ** 0.80, ca) * 0.285 * w_front * s_scale
                lz = math.copysign(abs(sa) ** 0.82, sa) * 0.265 * s_scale
                # Ergonomic gentle backward pitch (+1.4 cm front, -1.2 cm back) + front waterfall lip
                pitch = 0.015 * (lz / 0.265) - 0.010 * max(0.0, (lz / 0.265) - 0.72) ** 2
                # Subtle seat cushion center contour
                dish = -0.007 * (1.0 - s_scale * s_scale) if ly_base > 0.44 else 0.0
                ring.append(bm_chair.verts.new(ch_pt(lx, lz, ly_base + pitch + dish)))
            seat_rings.append(ring)
    for k in range(len(seat_rings) - 1):
        ra, rb = seat_rings[k], seat_rings[k + 1]
        if len(ra) == 1:
            for i in range(seat_n):
                bm_chair.faces.new((ra[0], rb[i], rb[(i + 1) % seat_n]))
        elif len(rb) == 1:
            for i in range(seat_n):
                bm_chair.faces.new((ra[i], rb[0], ra[(i + 1) % seat_n]))
        else:
            for i in range(seat_n):
                j = (i + 1) % seat_n
                bm_chair.faces.new((ra[i], ra[j], rb[j], rb[i]))

    # B) Swept Slim Curved Wraparound Italian Backrest & Outward-Curved Armrests
    # Sweeps from left armrest (-106 deg) around spine (0 deg) to right armrest (+106 deg)
    n_arc = 36
    n_v = 10
    thick_prof = [0.025, 0.028, 0.027, 0.025, 0.023, 0.021, 0.019, 0.017]  # slim ~4.6->3.4 cm shell
    # Build closed cross-section rings at each arc station so top, bottom, inner, outer faces are seamless!
    back_rings = []
    # Cross-section loop around height (inner bottom -> inner top -> rounded crest -> outer top -> outer bottom)
    for ia in range(n_arc + 1):
        u = ia / n_arc  # 0 (left armrest tip) -> 0.5 (spine center) -> 1.0 (right armrest tip)
        ang = math.radians(-108.0 + 216.0 * u)  # 0 is straight back (-lz)
        # Armrest height sweeps gracefully from 0.56 m at front tips up to 0.81 m at spine crest!
        arch_s = math.sin(u * math.pi)
        y_lo = 0.415 + 0.035 * (1.0 - arch_s)  # wraps cleanly onto seat edge
        y_hi = 0.565 + 0.245 * (arch_s ** 0.72)
        # Taper thickness softly at armrest front tips
        tip_taper = 0.72 + 0.28 * math.sin(u * math.pi)
        # Radial base ellipse matching rear/side perimeter of seat
        sa, ca = math.sin(ang), math.cos(ang)  # sa -> lx, -ca -> lz (back is -lz)
        rx_base, rz_base = 0.282, 0.258

        # Construct 16-vertex closed cross-section ring at this arc station
        cs = []
        # Inner surface going bottom -> top (7 pts)
        for iv in range(7):
            tv = iv / 6.0
            ly = y_lo + tv * (y_hi - y_lo)
            # Graceful outward ergonomic flare + gentle recline as backrest rises
            flare = 0.048 * (tv ** 1.35) * (0.70 + 0.30 * (1.0 - arch_s))  # armrests flare gently outward!
            recline_z = -0.055 * (tv ** 1.25) * arch_s
            half_t = (0.026 - 0.008 * tv) * tip_taper
            r_in_x = rx_base + flare - half_t
            r_in_z = rz_base + flare - half_t
            cs.append(ch_pt(sa * r_in_x, -ca * r_in_z + recline_z, ly))
        # Rounded top crest (2 pts)
        ly_top = y_hi + 0.009 * tip_taper
        flare_t = 0.048 * (0.70 + 0.30 * (1.0 - arch_s))
        rec_t = -0.055 * arch_s
        cs.append(ch_pt(sa * (rx_base + flare_t), -ca * (rz_base + flare_t) + rec_t, ly_top))
        # Outer surface going top -> bottom (7 pts)
        for iv in range(6, -1, -1):
            tv = iv / 6.0
            ly = y_lo + tv * (y_hi - y_lo)
            flare = 0.048 * (tv ** 1.35) * (0.70 + 0.30 * (1.0 - arch_s))
            recline_z = -0.055 * (tv ** 1.25) * arch_s
            half_t = (0.026 - 0.008 * tv) * tip_taper
            r_out_x = rx_base + flare + half_t
            r_out_z = rz_base + flare + half_t
            cs.append(ch_pt(sa * r_out_x, -ca * r_out_z + recline_z, ly))
        # Bottom rounded belly (1 pt)
        cs.append(ch_pt(sa * rx_base, -ca * rz_base, y_lo - 0.008))

        back_rings.append([bm_chair.verts.new(p) for p in cs])

    n_cs = len(back_rings[0])
    for ia in range(n_arc):
        ra, rb = back_rings[ia], back_rings[ia + 1]
        for k in range(n_cs):
            k2 = (k + 1) % n_cs
            bm_chair.faces.new((ra[k], ra[k2], rb[k2], rb[k]))
    # Smooth rounded end caps at left & right armrest tips
    c_start = bm_chair.verts.new(sum((v.co for v in back_rings[0]), mu.Vector()) / n_cs)
    c_end = bm_chair.verts.new(sum((v.co for v in back_rings[-1]), mu.Vector()) / n_cs)
    for k in range(n_cs):
        k2 = (k + 1) % n_cs
        bm_chair.faces.new((back_rings[0][k2], back_rings[0][k], c_start))
        bm_chair.faces.new((back_rings[-1][k], back_rings[-1][k2], c_end))

    # C) 4 Slender Tapered Angled Walnut/Bronze Legs + Under-Seat Cross-Frame & Brass Ferrules
    leg_specs = [
        (-0.185, 0.165, -0.245, 0.225),   # Front-left
        (0.185, 0.165, 0.245, 0.225),     # Front-right
        (-0.175, -0.165, -0.240, -0.235), # Rear-left
        (0.175, -0.165, 0.240, -0.235),   # Rear-right
    ]
    for tx, tz, bx, bz in leg_specs:
        p_top = ch_pt(tx, tz, 0.408)
        p_mid = ch_pt(tx * 0.45 + bx * 0.55, tz * 0.45 + bz * 0.55, 0.19)
        p_fer = ch_pt(tx * 0.10 + bx * 0.90, tz * 0.10 + bz * 0.90, 0.055)
        p_bot = ch_pt(bx, bz, 0.012)
        add_tube_along_points(bm_legs, [p_top, p_mid, p_fer], radius=0.0175, segs=14, closed=False, r_end=0.0115)
        # Subtle turned lower brass ferrule tip
        add_tube_along_points(bm_brass, [p_fer, p_bot], radius=0.0122, segs=14, closed=False, r_end=0.0095)
    # Sleek crossed under-seat structural bars
    add_tube_along_points(bm_legs, [ch_pt(-0.185, 0.165, 0.398), ch_pt(0.175, -0.165, 0.398)], radius=0.013, segs=10)
    add_tube_along_points(bm_legs, [ch_pt(0.185, 0.165, 0.398), ch_pt(-0.175, -0.165, 0.398)], radius=0.013, segs=10)

    # --- 3) Alcove_GlassTable: Thick 20 mm Beveled Clear Waterfall Glass Coffee Table ---
    # Exact dims: X = 2.75, Z = 2.08, 0.92 x 0.58 x 0.36 m (Y = 0.012 .. 0.362)
    gt_x, gt_z = 2.75, 2.08
    gt_w, gt_d, gt_h, gt_t = 0.92, 0.58, 0.352, 0.020
    # Build continuous curved waterfall U-extrusion along Z (depth 0.58) with 20mm thick glass & 42mm curved miter bends
    r_out, r_in = 0.044, 0.044 - gt_t
    hx = gt_w * 0.5
    y_g0, y_g1 = 0.012, 0.012 + gt_h
    wf_pts = []  # 2D profile in (x_local, y_world), closed loop around the inverted-U glass sheet
    # Outer trace: left foot -> up left leg -> left bend -> across top -> right bend -> down right leg -> right foot
    wf_pts.append((-hx, y_g0))
    wf_pts.append((-hx, y_g1 - r_out))
    for s in range(1, 9):
        a = math.pi - (s / 8.0) * (math.pi * 0.5)
        wf_pts.append((-hx + r_out + math.cos(a) * r_out, y_g1 - r_out + math.sin(a) * r_out))
    for s in range(0, 9):
        a = math.pi * 0.5 - (s / 8.0) * (math.pi * 0.5)
        wf_pts.append((hx - r_out + math.cos(a) * r_out, y_g1 - r_out + math.sin(a) * r_out))
    wf_pts.append((hx, y_g0))
    # Inner trace going back right foot -> up right inner -> right inner bend -> left inner bend -> left foot
    wf_pts.append((hx - gt_t, y_g0))
    wf_pts.append((hx - gt_t, y_g1 - r_out))
    for s in range(1, 9):
        a = (s / 8.0) * (math.pi * 0.5)
        wf_pts.append((hx - r_out + math.cos(a) * r_in, y_g1 - r_out + math.sin(a) * r_in))
    for s in range(0, 9):
        a = math.pi * 0.5 + (s / 8.0) * (math.pi * 0.5)
        wf_pts.append((-hx + r_out + math.cos(a) * r_in, y_g1 - r_out + math.sin(a) * r_in))
    wf_pts.append((-hx + gt_t, y_g0))

    # Extrude waterfall glass profile along Z with crisp 2.5mm polished front/back chamfers
    hz = gt_d * 0.5
    z_slices = [(-hz, 0.002), (-hz + 0.0025, 0.0), (hz - 0.0025, 0.0), (hz, 0.002)]
    wf_rings = []
    n_wf = len(wf_pts)
    for zl, chamfer in z_slices:
        ring = []
        for idx, (lx, ly) in enumerate(wf_pts):
            # Pull slight chamfer inward on top/bottom edges
            ring.append(bm_table.verts.new(v3(gt_x + lx, gt_z + zl, ly)))
        wf_rings.append(ring)
    for k in range(len(wf_rings) - 1):
        ra, rb = wf_rings[k], wf_rings[k + 1]
        for i in range(n_wf):
            j = (i + 1) % n_wf
            bm_table.faces.new((ra[i], rb[i], rb[j], ra[j]))
    # Cap front & back glass faces cleanly by bridging outer & inner halves as clean quads!
    half = n_wf // 2
    for z_ring, flip in ((wf_rings[0], False), (wf_rings[-1], True)):
        for i in range(half - 1):
            a0, a1 = z_ring[i], z_ring[i + 1]
            b0, b1 = z_ring[n_wf - 1 - i], z_ring[n_wf - 2 - i]
            if flip:
                bm_table.faces.new((a0, a1, b1, b0))
            else:
                bm_table.faces.new((a1, a0, b0, b1))

    # Crisp inset lower tempered glass shelf spanning cleanly between waterfall legs (Y = 0.13)
    m_sh = mu.Matrix.Translation(v3(gt_x, gt_z, 0.132)) @ mu.Matrix.Diagonal((gt_w - 2.0 * gt_t - 0.004, gt_d - 0.04, 0.016, 1.0))
    res_sh = bmesh.ops.create_cube(bm_table, size=1.0, matrix=m_sh)
    bmesh.ops.bevel(bm_table, geom=list({e for v in res_sh["verts"] for e in v.link_edges}), offset=0.002, segments=1, affect="EDGES", clamp_overlap=True)

    # --- 4) Alcove_Books: Styled Hardcover Art Books + Minimalist Ceramic Bowl on Glass Table ---
    add_hardcover_book(bm_books, gt_x - 0.14, gt_z + 0.03, y_g1, 0.30, 0.23, 0.032, yaw_rad=0.08)
    add_hardcover_book(bm_books, gt_x - 0.12, gt_z + 0.01, y_g1 + 0.032, 0.24, 0.185, 0.026, yaw_rad=-0.16)
    add_hardcover_book(bm_books, gt_x + 0.06, gt_z - 0.02, 0.140, 0.29, 0.22, 0.028, yaw_rad=0.04)  # lower shelf book
    # Minimalist sculptural ceramic footed catchall bowl on coffee table
    add_lathe(bm_books, gt_x + 0.24, gt_z - 0.04, y_g1, [
        (0.000, 0.000), (0.042, 0.000), (0.046, 0.012), (0.088, 0.024),
        (0.098, 0.046), (0.092, 0.049), (0.082, 0.030), (0.042, 0.018), (0.000, 0.016),
    ], segs=36, cap_bottom=False, cap_top=False)

    # --- 5) Alcove_Desk & Alcove_DeskBrass (X in [1.65, 3.65], Z in [0.04, 0.54], Y in [0.56, 0.72]) ---
    desk_loop, _ = rounded_rect_loop(1.65, 3.65, 0.04, 0.54, r_back=0.18, r_front=0.18, arc_segs=10, edge_segs=6)
    add_extruded_beveled_loop(bm_desk, desk_loop, 0.56, 0.712, bevel=0.010, segs=3)
    # Recessed stepped travertine top inlay slab
    desk_top_loop, _ = rounded_rect_loop(1.68, 3.62, 0.055, 0.525, r_back=0.16, r_front=0.16, arc_segs=10, edge_segs=6)
    add_extruded_beveled_loop(bm_desk, desk_top_loop, 0.710, 0.724, bevel=0.004, segs=2)
    # Sleek brass front drawer reveal inlay
    m_db = mu.Matrix.Translation(v3(2.65, 0.542, 0.638)) @ mu.Matrix.Diagonal((1.62, 0.006, 0.010, 1.0))
    bmesh.ops.create_cube(bm_brass, size=1.0, matrix=m_db)

    # Slim Architectural Brass Desk Lamp on Alcove Desk (X = 2.04, Z = 0.26, Y = 0.724)
    dl_x, dl_z, dl_y = 2.04, 0.26, 0.724
    add_lathe(bm_brass, dl_x, dl_z, dl_y, [
        (0.0, 0.0), (0.074, 0.0), (0.074, 0.014), (0.068, 0.018), (0.014, 0.022), (0.009, 0.026),
    ], segs=32, cap_bottom=False, cap_top=False)
    # Graceful curved brass gooseneck stem
    stem_pts = [
        v3(dl_x, dl_z, dl_y + 0.022),
        v3(dl_x - 0.01, dl_z - 0.02, dl_y + 0.16),
        v3(dl_x + 0.01, dl_z - 0.01, dl_y + 0.30),
        v3(dl_x + 0.06, dl_z + 0.04, dl_y + 0.385),
        v3(dl_x + 0.105, dl_z + 0.07, dl_y + 0.375),
    ]
    add_tube_along_points(bm_brass, stem_pts, radius=0.0068, segs=12, closed=False, r_end=0.0055)
    # Spun-brass minimalist angled dome shade at tip
    add_lathe(bm_brass, dl_x + 0.115, dl_z + 0.075, dl_y + 0.300, [
        (0.096, 0.000), (0.090, 0.025), (0.072, 0.055), (0.042, 0.074), (0.016, 0.080),
        (0.000, 0.081), (0.014, 0.074), (0.068, 0.050), (0.090, 0.002),
    ], segs=32, cap_bottom=False, cap_top=False)

    # Desk Ceramic Styling (placed into South_Decor so stoneware/matte ceramic wraps cleanly)
    add_sculptural_vase(bm_decor, 3.24, 0.24, dl_y, scale=0.95, style="ribbed")
    add_sculptural_vase(bm_decor, 3.40, 0.32, dl_y, scale=0.72, style="pebble")
    add_hardcover_book(bm_decor, 2.70, 0.30, dl_y, 0.26, 0.19, 0.026, yaw_rad=0.05)

    # --- 6) South_MediaConsole & Flanking Curved Display Shelves (X = 2.30, Z = 8.92) ---
    med_loop, _ = rounded_rect_loop(1.10, 3.50, 8.68, 9.18, r_back=0.20, r_front=0.20, arc_segs=10, edge_segs=6)
    add_extruded_beveled_loop(bm_media, med_loop, 0.26, 0.56, bevel=0.012, segs=3)
    # Brushed-brass front trim inlay along media console
    m_mb = mu.Matrix.Translation(v3(2.30, 8.678, 0.425)) @ mu.Matrix.Diagonal((1.96, 0.006, 0.012, 1.0))
    bmesh.ops.create_cube(bm_brass, size=1.0, matrix=m_mb)

    # Flanking curved floating display shelves (clear of marble fillets at 0.96 & 3.64 and door at 4.245)
    shelf_cols = [
        (0.56, 0.62),  # Left: X in [0.25, 0.87]
        (3.92, 0.50),  # Right: X in [3.67, 4.17]
    ]
    shelf_ys = (1.12, 1.54, 1.96)
    for sx, sw in shelf_cols:
        for sy in shelf_ys:
            sh_loop, _ = rounded_rect_loop(sx - sw * 0.5, sx + sw * 0.5, 8.90, 9.18, r_back=0.06, r_front=0.06, arc_segs=6, edge_segs=4)
            add_extruded_beveled_loop(bm_media, sh_loop, sy, sy + 0.036, bevel=0.006, segs=2)

    # Rich South Console & Shelf Styling (South_Decor)
    # On Media Console top (Y = 0.56)
    add_sculptural_vase(bm_decor, 1.44, 8.92, 0.56, scale=0.88, style="ribbed")
    add_hardcover_book(bm_decor, 1.66, 8.88, 0.56, 0.28, 0.21, 0.030, yaw_rad=0.10)
    add_hardcover_book(bm_decor, 1.68, 8.89, 0.590, 0.22, 0.17, 0.024, yaw_rad=-0.08)
    add_sculptural_vase(bm_decor, 3.16, 8.92, 0.56, scale=1.02, style="donut")
    add_sculptural_vase(bm_decor, 2.94, 8.86, 0.56, scale=0.72, style="pebble")

    # Left floating shelves (X = 0.56, Z = 9.03)
    add_sculptural_vase(bm_decor, 0.44, 9.03, 1.156, scale=0.95, style="amphora")
    add_sculptural_vase(bm_decor, 0.66, 9.01, 1.156, scale=0.75, style="pebble")
    add_hardcover_book(bm_decor, 0.54, 9.02, 1.576, 0.25, 0.18, 0.028, yaw_rad=0.04)
    add_hardcover_book(bm_decor, 0.56, 9.02, 1.604, 0.21, 0.15, 0.024, yaw_rad=-0.09)
    bmesh.ops.create_uvsphere(bm_decor, u_segments=20, v_segments=14, radius=0.048,
                              matrix=mu.Matrix.Translation(v3(0.56, 9.02, 1.674)))
    add_sculptural_vase(bm_decor, 0.46, 9.03, 1.996, scale=0.88, style="ribbed")
    add_sculptural_vase(bm_decor, 0.68, 9.02, 1.996, scale=0.76, style="bottle")

    # Right floating shelves (X = 3.92, Z = 9.03)
    add_sculptural_vase(bm_decor, 3.84, 9.02, 1.156, scale=0.88, style="donut")
    add_sculptural_vase(bm_decor, 4.04, 9.03, 1.156, scale=0.68, style="pebble")
    for bi, bx in enumerate((3.79, 3.83, 3.87, 3.91)):
        bh = 0.21 + 0.02 * (bi % 2)
        m_bk = mu.Matrix.Translation(v3(bx, 9.03, 1.576 + bh * 0.5)) @ mu.Matrix.Diagonal((0.028, 0.17, bh, 1.0))
        bmesh.ops.create_cube(bm_decor, size=1.0, matrix=m_bk)
    add_accent_bud_bowl(bm_decor, 4.04, 9.01, 1.576, r_max=0.062, h=0.048)
    add_sculptural_vase(bm_decor, 3.86, 9.03, 1.996, scale=0.92, style="bottle")
    add_sculptural_vase(bm_decor, 4.04, 9.01, 1.996, scale=0.68, style="amphora")

    return [
        make_obj("Alcove_Pouf", bm_pouf, col, subsurf_levels=1),
        make_obj("Alcove_PoufWelt", bm_pouf_welt, col),
        make_obj("Alcove_Armchair", bm_chair, col, subsurf_levels=1),
        make_obj("Alcove_ChairLegs", bm_legs, col),
        make_obj("Alcove_GlassTable", bm_table, col),
        make_obj("Alcove_Books", bm_books, col),
        make_obj("Alcove_Desk", bm_desk, col),
        make_obj("Alcove_DeskBrass", bm_brass, col),
        make_obj("South_MediaConsole", bm_media, col),
        make_obj("South_Decor", bm_decor, col),
    ]


# =============================================================================
# 4. MUSEUM-GRADE BOTANICAL PLANTERS, TOPIARY, TROPICAL LEAVES & FLORALS
# =============================================================================
def add_stoneware_belly_pot(bm_pot, bm_soil, cx, cz, pot_r, pot_h, style="belly"):
    """Lathed double-walled matte cream stoneware belly pot or tall floor urn + mounded soil."""
    if style == "urn":
        prof = [
            (0.00, 0.00), (0.58, 0.00), (0.64, 0.06), (0.55, 0.13),
            (0.84, 0.34), (1.00, 0.56), (0.94, 0.74), (0.64, 0.88),
            (0.72, 0.98), (0.68, 1.00), (0.60, 0.96), (0.56, 0.84), (0.58, 0.78),
        ]
        soil_y = 0.84 * pot_h
        soil_r = 0.56 * pot_r
    else:
        prof = [
            (0.00, 0.00), (0.62, 0.00), (0.86, 0.16), (0.98, 0.38),
            (1.00, 0.54), (0.94, 0.74), (0.82, 0.92), (0.76, 0.98),
            (0.72, 1.00), (0.66, 0.97), (0.64, 0.86), (0.62, 0.82),
        ]
        soil_y = 0.87 * pot_h
        soil_r = 0.65 * pot_r
    prof_scaled = [(r * pot_r, y * pot_h) for r, y in prof]
    add_lathe(bm_pot, cx, cz, 0.0, prof_scaled, segs=36, cap_bottom=False, cap_top=False, ripple_amp=0.0012)

    # Organic gently mounded dark soil surface
    if bm_soil is not None:
        s_segs = 20
        r_mid = []
        r_out = []
        c_v = bm_soil.verts.new(v3(cx, cz, soil_y + 0.018))
        for i in range(s_segs):
            a = (i / s_segs) * math.tau
            bump = 0.005 * math.sin(a * 5.0 + cx)
            r_mid.append(bm_soil.verts.new(v3(cx + math.cos(a) * soil_r * 0.55, cz - math.sin(a) * soil_r * 0.55, soil_y + 0.010 + bump)))
            r_out.append(bm_soil.verts.new(v3(cx + math.cos(a) * soil_r, cz - math.sin(a) * soil_r, soil_y - 0.004)))
        for i in range(s_segs):
            j = (i + 1) % s_segs
            bm_soil.faces.new((c_v, r_mid[i], r_mid[j]))
            bm_soil.faces.new((r_mid[i], r_out[i], r_out[j], r_mid[j]))


def eval_bezier3(p0, p1, p2, t):
    u = 1.0 - t
    return p0 * (u * u) + p1 * (2.0 * u * t) + p2 * (t * t)


def add_curved_ficus_leaf(bm, pos, rot_mat, length, width):
    """Add a 6-vertex, 4-quad cupped curved elliptical ficus leaf blade (zero flat diamonds!)."""
    # Local coords: +Y along leaf blade, +/-X width, +Z slight upward cup / downward arch
    hl = length
    hw = width * 0.5
    p_base = pos + rot_mat @ mu.Vector((0.0, 0.0, 0.0))
    p_l1 = pos + rot_mat @ mu.Vector((-hw * 0.92, hl * 0.36, 0.007))
    p_m1 = pos + rot_mat @ mu.Vector((0.0, hl * 0.38, 0.002))
    p_r1 = pos + rot_mat @ mu.Vector((hw * 0.92, hl * 0.36, 0.007))
    p_l2 = pos + rot_mat @ mu.Vector((-hw * 0.74, hl * 0.72, 0.003))
    p_m2 = pos + rot_mat @ mu.Vector((0.0, hl * 0.74, -0.002))
    p_r2 = pos + rot_mat @ mu.Vector((hw * 0.74, hl * 0.72, 0.003))
    p_tip = pos + rot_mat @ mu.Vector((0.0, hl, -0.009))

    vb = bm.verts.new(p_base)
    vl1, vm1, vr1 = bm.verts.new(p_l1), bm.verts.new(p_m1), bm.verts.new(p_r1)
    vl2, vm2, vr2 = bm.verts.new(p_l2), bm.verts.new(p_m2), bm.verts.new(p_r2)
    vt = bm.verts.new(p_tip)

    bm.faces.new((vb, vm1, vl1))
    bm.faces.new((vb, vr1, vm1))
    bm.faces.new((vl1, vm1, vm2, vl2))
    bm.faces.new((vm1, vr1, vr2, vm2))
    bm.faces.new((vl2, vm2, vt))
    bm.faces.new((vm2, vr2, vt))


def add_ficus_tree(bm_pot, bm_soil, bm_trunk, bm_leaf, cx, cz, pot_r, pot_h,
                   crown_cy, crown_r, n_branches, n_leaves, rng, manicured=True):
    """Build an ultra-lush branching ficus / olive tree with natural sinuous trunk,
    staggered primary/secondary/tertiary twigs & dense twig-anchored curved leaves
    (ZERO floating leaves!).
    """
    add_stoneware_belly_pot(bm_pot, bm_soil, cx, cz, pot_r, pot_h, style="belly")

    # Sinuous main woody trunk with organic root flare & subtle S-bend
    y_soil = pot_h * 0.85
    y_fork_lo = crown_cy - crown_r * (0.94 if manicured else 0.82)
    y_fork_hi = crown_cy - crown_r * (0.42 if manicured else 0.35)
    p0 = v3(cx, cz, y_soil - 0.01)
    p1 = v3(cx + rng.uniform(-0.028, 0.028), cz + rng.uniform(-0.028, 0.028), y_soil + (y_fork_lo - y_soil) * 0.45)
    p2 = v3(cx + rng.uniform(-0.022, 0.022), cz + rng.uniform(-0.022, 0.022), y_fork_hi)
    trunk_pts = [eval_bezier3(p0, p1, p2, k / 8.0) for k in range(9)]
    add_tube_along_points(bm_trunk, trunk_pts, radius=0.030 if manicured else 0.024, segs=10, closed=False, r_end=0.014)

    crown_center = v3(cx, cz, crown_cy)
    leaf_anchors = []  # (pos, dir_out) strictly along real twigs so ZERO leaves float!

    # Staggered primary branches (outer ring + 2 central upright crown leader branches for full spherical dome!)
    total_branches = n_branches + 2
    for bi in range(total_branches):
        is_leader = bi >= n_branches
        if is_leader:
            ang = (bi - n_branches) * math.pi + rng.uniform(-0.5, 0.5)
            fork_t = 0.90 + 0.10 * (bi - n_branches)
            b_start = eval_bezier3(p0, p1, p2, fork_t)
            elev = rng.uniform(0.95, 1.25)  # fills upper-center dome smoothly without poking above sphere
            reach = crown_r * rng.uniform(0.45, 0.62)
        else:
            ang = (bi / n_branches) * math.tau + rng.uniform(-0.22, 0.22)
            fork_t = 0.58 + 0.40 * ((bi * 3) % n_branches) / max(1, n_branches - 1)
            b_start = eval_bezier3(p0, p1, p2, fork_t)
            elev = rng.uniform(-0.22, 0.78) if manicured else rng.uniform(-0.15, 0.92)
            reach = crown_r * rng.uniform(0.60, 0.80)
        b_end = crown_center + mu.Vector((
            math.cos(ang) * math.cos(elev) * reach,
            math.sin(ang) * math.cos(elev) * reach,
            math.sin(elev) * reach * (0.84 if manicured else 0.92),
        ))
        b_mid = b_start.lerp(b_end, 0.5) + mu.Vector((rng.uniform(-0.03, 0.03), rng.uniform(-0.03, 0.03), 0.035))
        b_pts = [eval_bezier3(b_start, b_mid, b_end, k / 5.0) for k in range(6)]
        add_tube_along_points(bm_trunk, b_pts, radius=0.0125, segs=7, closed=False, r_end=0.0052)

        # 4 secondary sub-branches fanning out uniformly to fill every quadrant of the topiary sphere
        for si in range(4):
            sa = ang + (si - 1.5) * (0.85 if is_leader else 0.45) + rng.uniform(-0.22, 0.22)
            s_elev = (rng.uniform(0.65, 1.35) if is_leader else elev + rng.uniform(-0.55, 0.65))
            s_start = eval_bezier3(b_start, b_mid, b_end, rng.uniform(0.45, 0.98))
            s_len = crown_r * rng.uniform(0.30, 0.50)
            s_end = s_start + mu.Vector((
                math.cos(sa) * math.cos(s_elev) * s_len,
                math.sin(sa) * math.cos(s_elev) * s_len,
                math.sin(s_elev) * s_len * 0.90,
            ))
            rel = s_end - crown_center
            max_r = crown_r * (rng.uniform(0.84, 0.98) if manicured else rng.uniform(0.75, 1.12))
            if rel.length > max_r:
                s_end = crown_center + rel.normalized() * max_r
            s_mid = s_start.lerp(s_end, 0.5) + mu.Vector((0, 0, 0.02))
            add_tube_along_points(bm_trunk, [s_start, s_mid, s_end], radius=0.0050, segs=5, closed=False, r_end=0.0020)

            # 3 fine tertiary shoots per secondary branch carrying dense leafy rosettes
            for ti in range(3):
                ta = sa + (ti - 1) * 0.70 + rng.uniform(-0.25, 0.25)
                t_start = eval_bezier3(s_start, s_mid, s_end, rng.uniform(0.42, 1.0))
                t_len = crown_r * rng.uniform(0.16, 0.30)
                t_dir = mu.Vector((math.cos(ta), math.sin(ta), rng.uniform(-0.35, 0.85))).normalized()
                t_end = t_start + t_dir * t_len
                rel_t = t_end - crown_center
                max_rt = crown_r * (rng.uniform(0.88, 1.03) if manicured else rng.uniform(0.78, 1.16))
                if rel_t.length > max_rt:
                    t_end = crown_center + rel_t.normalized() * max_rt
                add_tube_along_points(bm_trunk, [t_start, t_end], radius=0.0022, segs=4, closed=False, r_end=0.0012)
                for frac in (0.35, 0.68, 1.0):
                    ap = t_start.lerp(t_end, frac)
                    od = (ap - crown_center)
                    od = od.normalized() if od.length > 1e-4 else t_dir
                    leaf_anchors.append((ap, od))

    # Sprout dense curved elliptical ficus leaves tightly in natural botanical clusters around every twig anchor!
    n_anc = len(leaf_anchors)
    for li in range(n_leaves):
        ap, od = leaf_anchors[li % n_anc]
        # Tight natural spray radius around actual twig (<= 0.085 m => ZERO floating leaves!)
        jitter = mu.Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))).normalized()
        lpos = ap + jitter * rng.uniform(0.005, 0.088)
        rel = lpos - crown_center
        if manicured:
            # Manicured spherical orb with gentle 0.94 vertical roundness (matches reference topiary!)
            rel_s = mu.Vector((rel.x, rel.y, rel.z / 0.92))
            max_r = crown_r * rng.uniform(0.90, 1.02)
            if rel_s.length > max_r:
                rel_s = rel_s.normalized() * max_r
                lpos = crown_center + mu.Vector((rel_s.x, rel_s.y, rel_s.z * 0.92))
        else:
            max_r = crown_r * rng.uniform(0.82, 1.16)
            if rel.length > max_r:
                lpos = crown_center + rel.normalized() * max_r

        out = (lpos - crown_center)
        out_dir = out.normalized() if out.length > 1e-4 else od
        yaw = math.atan2(out_dir.y, out_dir.x) - math.pi * 0.5 + rng.uniform(-0.72, 0.72)
        pitch = math.asin(max(-0.95, min(0.95, out_dir.z))) - rng.uniform(0.10, 0.42)
        roll = rng.uniform(-0.70, 0.70)
        rot_m = mu.Euler((pitch, roll, yaw), "XYZ").to_matrix()
        ll = rng.uniform(0.058, 0.094)
        lw = ll * rng.uniform(0.50, 0.64)  # fuller natural elliptical ficus foliage
        add_curved_ficus_leaf(bm_leaf, lpos, rot_m, ll, lw)


def add_broadleaf_tropical_plant(bm_pot, bm_soil, bm_trunk, bm_leaf, cx, cz, pot_r, pot_h, n_leaves, rng):
    """Companion matte stoneware pot + lush GREEN arching curved petioles + 18 wide drooping
    7x4 tropical banana / strelitzia leaves (ZERO bare brown sticks!).
    """
    add_stoneware_belly_pot(bm_pot, bm_soil, cx, cz, pot_r, pot_h, style="belly")
    y_soil = pot_h * 0.85

    # Golden-angle phyllotaxis across 3 lush overlapping botanical tiers
    golden = 2.3999632
    for i in range(n_leaves):
        tier = i / max(1, n_leaves - 1)  # 0 (inner upright) -> 1 (outer sweeping arch)
        ang = i * golden + rng.uniform(-0.16, 0.16)
        # Curving GREEN fleshy petiole sweeping gracefully upward & outward from plant crown
        pet_len = rng.uniform(0.24, 0.40) * (0.82 + 0.34 * tier)
        elev_start = rng.uniform(1.12, 1.38) - 0.50 * tier
        p0 = v3(cx + math.cos(ang) * 0.022, cz - math.sin(ang) * 0.022, y_soil - 0.015)
        p1 = v3(
            cx + math.cos(ang) * pet_len * 0.32,
            cz - math.sin(ang) * pet_len * 0.32,
            y_soil + pet_len * math.sin(elev_start) * 0.80,
        )
        p2 = v3(
            cx + math.cos(ang) * pet_len * math.cos(elev_start * 0.56),
            cz - math.sin(ang) * pet_len * math.cos(elev_start * 0.56),
            y_soil + pet_len * math.sin(elev_start * 0.86),
        )
        pet_pts = [eval_bezier3(p0, p1, p2, k / 6.0) for k in range(7)]
        # Put lush green fleshy tropical petioles into bm_leaf (NOT brown woody bark!)
        add_tube_along_points(bm_leaf, pet_pts, radius=0.010, segs=7, closed=False, r_end=0.0052)

        # Build 7x4 wide, gracefully arching banana / strelitzia leaf blade continuing smoothly from p2!
        tang = (pet_pts[-1] - pet_pts[-2]).normalized()
        rad_xy = mu.Vector((math.cos(ang), math.sin(ang), 0.0)).normalized()
        side_xy = mu.Vector((-rad_xy.y, rad_xy.x, 0.0))
        up_v = mu.Vector((0.0, 0.0, 1.0))

        blade_len = rng.uniform(0.42, 0.60) * (0.84 + 0.28 * tier)
        blade_w = rng.uniform(0.145, 0.215) * (0.86 + 0.24 * tier)
        droop = rng.uniform(0.16, 0.30) * (0.72 + 0.52 * tier)
        twist = rng.uniform(-0.20, 0.20)
        wave_seed = rng.uniform(0.0, math.tau)

        init_slope = max(0.06, tang.z * 0.70)
        segs_u = 7
        segs_v = 4
        grid = []
        midrib_pts = []
        for iu in range(segs_u + 1):
            u = iu / segs_u
            # Wide lush oblong-paddle banana/strelitzia blade (generous rounded base -> soft acute tip)
            w_env = (math.sin(u * math.pi) ** 0.48) * (1.0 - 0.14 * u)
            if iu == 0:
                w_env = 0.14
            elif iu == segs_u:
                w_env = 0.0
            half_w = blade_w * 0.5 * w_env

            fwd_dist = blade_len * (u - 0.10 * (u ** 3.0))
            spine_z = blade_len * init_slope * u - droop * (u ** 1.85)
            spine_pt = p2 + rad_xy * fwd_dist + up_v * spine_z
            if iu <= 5:
                midrib_pts.append(spine_pt - up_v * 0.002)

            tw = twist * u
            ct, st = math.cos(tw), math.sin(tw)
            lat_dir = side_xy * ct + up_v * st
            nrm_dir = (-side_xy * st + up_v * ct)

            row = []
            for iv in range(segs_v + 1):
                vn = (iv / segs_v) * 2.0 - 1.0  # -1.0, -0.5, 0.0, +0.5, +1.0
                midrib_cup = (0.028 * abs(vn) - 0.015 * (vn * vn)) * (0.4 + 0.6 * w_env)
                edge_ripple = 0.0075 * math.sin(u * 10.5 + wave_seed) * (abs(vn) ** 1.4) * w_env
                pt = spine_pt + lat_dir * (vn * half_w) + nrm_dir * (midrib_cup + edge_ripple)
                row.append(bm_leaf.verts.new(pt))
            grid.append(row)

        # Tapered central midrib spine along underside of tropical leaf blade
        add_tube_along_points(bm_leaf, midrib_pts, radius=0.0050, segs=5, closed=False, r_end=0.0014)

        for iu in range(segs_u):
            for iv in range(segs_v):
                bm_leaf.faces.new((
                    grid[iu][iv],
                    grid[iu + 1][iv],
                    grid[iu + 1][iv + 1],
                    grid[iu][iv + 1],
                ))


def add_hydrangea_floret(bm, center, rot_m, r_pet):
    """Build a crisp miniature 4-petal cupped floral rosette (hydrangea floret)."""
    vc = bm.verts.new(center)
    for k in range(4):
        a = k * (math.pi * 0.5)
        ca, sa = math.cos(a), math.sin(a)
        p1 = center + rot_m @ mu.Vector((ca * r_pet * 0.55 - sa * r_pet * 0.42, sa * r_pet * 0.55 + ca * r_pet * 0.42, r_pet * 0.22))
        p2 = center + rot_m @ mu.Vector((ca * r_pet * 1.15, sa * r_pet * 1.15, r_pet * 0.34))
        p3 = center + rot_m @ mu.Vector((ca * r_pet * 0.55 + sa * r_pet * 0.42, sa * r_pet * 0.55 - ca * r_pet * 0.42, r_pet * 0.22))
        bm.faces.new((vc, bm.verts.new(p1), bm.verts.new(p2), bm.verts.new(p3)))


def add_alcove_floral_urn(bm_pot, bm_soil, bm_trunk, bm_leaf, bm_floral, cx, cz, rng):
    """Tall sculpted floor urn behind alcove pouf (X=1.48, Z=1.45) topped with lush dense
    clusters of delicate cream/blush dried hydrangea blooms & fine stems.
    """
    pot_r, pot_h = 0.175, 0.66
    add_stoneware_belly_pot(bm_pot, bm_soil, cx, cz, pot_r, pot_h, style="urn")

    # 11 billowing hydrangea panicle heads on graceful arching stems
    head_specs = [
        (0.00, 0.00, 1.32, 0.125),
        (-0.15, 0.08, 1.24, 0.115),
        (0.16, 0.06, 1.22, 0.115),
        (-0.08, -0.14, 1.26, 0.110),
        (0.12, -0.14, 1.19, 0.105),
        (-0.24, -0.04, 1.09, 0.105),
        (0.24, -0.05, 1.08, 0.105),
        (0.02, 0.19, 1.12, 0.108),
        (-0.14, 0.20, 1.02, 0.098),
        (0.17, 0.18, 1.00, 0.095),
        (-0.02, -0.22, 1.04, 0.096),
    ]
    for dx, dz, hy, h_rad in head_specs:
        p0 = v3(cx + dx * 0.15, cz + dz * 0.15, pot_h * 0.82)
        p2 = v3(cx + dx, cz + dz, hy)
        p1 = p0.lerp(p2, 0.5) + mu.Vector((dx * 0.25, -dz * 0.25, 0.08))
        pts = [eval_bezier3(p0, p1, p2, k / 5.0) for k in range(6)]
        add_tube_along_points(bm_trunk, pts, radius=0.0038, segs=6, closed=False, r_end=0.0022)

        # 42 dense delicate 4-petal hydrangea florets forming each cloud-like blossom head
        for _ in range(42):
            u_d = mu.Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))).normalized()
            r_off = h_rad * rng.uniform(0.55, 1.05)
            fpos = p2 + mu.Vector((u_d.x * r_off, u_d.y * r_off, u_d.z * r_off * 0.85))
            # Orient floret outward along surface normal of cluster
            q = u_d.to_track_quat("Z", "Y").to_matrix() @ mu.Matrix.Rotation(rng.uniform(0, math.tau), 3, "Z")
            add_hydrangea_floret(bm_floral, fpos, q, r_pet=rng.uniform(0.015, 0.024))

    # 44 delicate green eucalyptus/hydrangea accent leaves around lower rim of bouquet
    for i in range(44):
        ang = (i / 44.0) * math.tau + rng.uniform(-0.2, 0.2)
        r_l = rng.uniform(0.11, 0.28)
        ly = rng.uniform(0.70, 1.04)
        lpos = v3(cx + math.cos(ang) * r_l, cz - math.sin(ang) * r_l, ly)
        rot_m = mu.Euler((rng.uniform(-0.4, 0.35), rng.uniform(-0.5, 0.5), ang - math.pi * 0.5)).to_matrix()
        add_curved_ficus_leaf(bm_leaf, lpos, rot_m, rng.uniform(0.068, 0.110), rng.uniform(0.036, 0.056))


def add_marble_wall_dried_twig(bm_pot, bm_trunk, bm_floral, cx, cz, y0, rng):
    """Minimalist slender sculptural bud vessel + poetic branching dried botanical twig
    rising gracefully near the foreground left nightstand & Calacatta marble wall.
    """
    # Slender matte ceramic bud vessel resting cleanly on nightstand outer bullnose (Y = 0.52)
    add_lathe(bm_pot, cx, cz, y0, [
        (0.000, 0.000), (0.030, 0.000), (0.038, 0.042), (0.035, 0.095),
        (0.020, 0.145), (0.018, 0.175), (0.021, 0.180), (0.015, 0.180), (0.013, 0.120), (0.000, 0.100),
    ], segs=28, cap_bottom=False, cap_top=False)

    # 3 poetic ultra-slender forking dried branches sweeping up against marble wall
    main_branches = [
        [(cx, cz, y0 + 0.15), (cx - 0.04, cz - 0.04, y0 + 0.52), (cx + 0.02, cz - 0.12, y0 + 0.96)],
        [(cx, cz, y0 + 0.15), (cx + 0.03, cz + 0.02, y0 + 0.44), (cx - 0.02, cz + 0.08, y0 + 0.80)],
        [(cx, cz, y0 + 0.15), (cx - 0.05, cz - 0.10, y0 + 0.38), (cx - 0.01, cz - 0.22, y0 + 0.68)],
    ]
    for b_spec in main_branches:
        p0, p1, p2 = [v3(*p) for p in b_spec]
        pts = [eval_bezier3(p0, p1, p2, k / 8.0) for k in range(9)]
        add_tube_along_points(bm_trunk, pts, radius=0.0032, segs=6, closed=False, r_end=0.0010)
        # Delicate side spriglets + tiny dried botanical buds
        for k in range(2, 8):
            st = pts[k]
            for side in (-1, 1):
                if rng.random() < 0.35:
                    continue
                twig_dir = mu.Vector((rng.uniform(-0.04, 0.07), side * rng.uniform(0.05, 0.13), rng.uniform(0.06, 0.15)))
                end = st + twig_dir
                mid = st.lerp(end, 0.5) + mu.Vector((0, 0, 0.015))
                add_tube_along_points(bm_trunk, [st, mid, end], radius=0.0014, segs=5, closed=False, r_end=0.0007)
                # Tiny minimalist dried floral bud cluster at twig tip & mid
                for bt in (0.65, 1.0):
                    bpos = eval_bezier3(st, mid, end, bt)
                    rot_m = mu.Euler((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(0, math.tau))).to_matrix()
                    add_hydrangea_floret(bm_floral, bpos, rot_m, r_pet=rng.uniform(0.007, 0.012))


def build_planters(col):
    rng = random.Random(2026)
    bm_pot = bmesh.new()
    bm_soil = bmesh.new()
    bm_trunk = bmesh.new()
    bm_leaf = bmesh.new()
    bm_floral = bmesh.new()

    # 1. Foreground Right Hero Ficus/Olive Topiary Tree (X = 4.82, Z = 4.25, 1,950+ twig-anchored leaves)
    add_ficus_tree(
        bm_pot, bm_soil, bm_trunk, bm_leaf,
        cx=4.82, cz=4.25, pot_r=0.25, pot_h=0.50,
        crown_cy=1.38, crown_r=0.45, n_branches=7, n_leaves=1950, rng=rng, manicured=True,
    )

    # 2. Foreground Right Hero Broad-Leaf Tropical Plant (X = 4.95, Z = 4.78, 18 lush curved 7x4 leaves)
    add_broadleaf_tropical_plant(
        bm_pot, bm_soil, bm_trunk, bm_leaf,
        cx=4.95, cz=4.78, pot_r=0.20, pot_h=0.40, n_leaves=18, rng=rng,
    )

    # 3. Alcove Left Floral Arrangement behind Pouf (X = 1.48, Z = 1.45)
    add_alcove_floral_urn(bm_pot, bm_soil, bm_trunk, bm_leaf, bm_floral, cx=1.48, cz=1.45, rng=rng)

    # 4. Left Marble Wall Delicate Dried Botanical Twig (X = 0.24, Z = 8.44, seated cleanly on nightstand outer bullnose)
    add_marble_wall_dried_twig(bm_pot, bm_trunk, bm_floral, cx=0.24, cz=8.44, y0=0.52, rng=rng)

    # 5. Alcove Right Potted Ficus Tree beside Window (X = 4.45, Z = 1.50, 820+ twig-anchored leaves)
    add_ficus_tree(
        bm_pot, bm_soil, bm_trunk, bm_leaf,
        cx=4.45, cz=1.50, pot_r=0.21, pot_h=0.44,
        crown_cy=1.34, crown_r=0.39, n_branches=6, n_leaves=840, rng=rng, manicured=False,
    )

    return [
        make_obj("Planter_Ceramic", bm_pot, col),
        make_obj("Planter_Soil", bm_soil, col),
        make_obj("Planter_Trunks", bm_trunk, col),
        make_obj("Planter_Foliage", bm_leaf, col),
        make_obj("Planter_Florals", bm_floral, col),
    ]


# =============================================================================
# 5. CLEAN TRIPLANAR BOX UV PROJECTION (ZERO DISTORTION)
# =============================================================================
def assign_triplanar_uvs(objects, scale=1.0):
    """Assign clean normal-aligned world-space triplanar UVs (1 UV unit = 1 meter)
    so bouclé, linen, lacquer, wood & ceramic textures wrap with zero stretching.
    """
    for obj in objects:
        me = obj.data
        if "UVMap" in me.uv_layers:
            uv0 = me.uv_layers["UVMap"]
        else:
            uv0 = me.uv_layers.new(name="UVMap")
        me.uv_layers.active = uv0
        mw = obj.matrix_world
        for poly in me.polygons:
            n = poly.normal
            ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
            for li in poly.loop_indices:
                v = mw @ me.vertices[me.loops[li].vertex_index].co
                if az >= ax and az >= ay:
                    uv0.data[li].uv = (v.x * scale, v.y * scale)
                elif ax >= ay:
                    uv0.data[li].uv = (v.y * scale, v.z * scale)
                else:
                    uv0.data[li].uv = (v.x * scale, v.z * scale)


# =============================================================================
# 6. OPTIONAL CYCLES STUDIO PROOF RENDERING (RENDER_PROOFS=1)
# =============================================================================
def render_studio_proofs(all_objs):
    PROOF_DIR.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.refresh_devices()
    metal_devs = [d for d in prefs.devices if d.type == "METAL"]
    if metal_devs:
        prefs.compute_device_type = "METAL"
        for d in prefs.devices:
            d.use = d.type == "METAL"
        scene.cycles.device = "GPU"
    else:
        scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 800
    scene.render.resolution_y = 600
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"

    # Balanced architectural studio environment with crisp contrast so every fold & welt pops
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.52, 0.48, 0.44, 1.0)
        bg.inputs["Strength"].default_value = 0.42

    # Studio preview materials
    def make_mat(name, col_rgba, rough=0.65, metal=0.0, coat=0.0, trans=0.0, emit=0.0, emit_col=None):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        bsdf = m.node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Base Color"].default_value = col_rgba
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = metal
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = coat
        if "Transmission Weight" in bsdf.inputs:
            bsdf.inputs["Transmission Weight"].default_value = trans
        if emit > 0.0 and "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = emit_col or col_rgba
            bsdf.inputs["Emission Strength"].default_value = emit
        return m

    mats = {
        "boucle": make_mat("P_Boucle", (0.76, 0.69, 0.60, 1.0), rough=0.92),
        "welt": make_mat("P_Welt", (0.62, 0.54, 0.45, 1.0), rough=0.76),
        "mattress": make_mat("P_Mattress", (0.85, 0.80, 0.72, 1.0), rough=0.88),
        "lacquer": make_mat("P_Lacquer", (0.78, 0.71, 0.62, 1.0), rough=0.32, coat=0.30),
        "bronze": make_mat("P_Bronze", (0.10, 0.08, 0.06, 1.0), rough=0.30, metal=0.80),
        "ceramic_dark": make_mat("P_LampCeramic", (0.11, 0.085, 0.068, 1.0), rough=0.38, coat=0.45),
        "lamp_glow": make_mat("P_LampGlow", (1.0, 0.94, 0.84, 1.0), rough=0.25, emit=4.8, emit_col=(1.0, 0.82, 0.56, 1.0)),
        "glass": make_mat("P_Glass", (0.86, 0.92, 0.90, 1.0), rough=0.04, trans=0.94, coat=0.55),
        "brass": make_mat("P_Brass", (0.80, 0.64, 0.38, 1.0), rough=0.20, metal=0.95),
        "books": make_mat("P_Books", (0.62, 0.55, 0.46, 1.0), rough=0.72),
        "stoneware": make_mat("P_Stoneware", (0.72, 0.65, 0.56, 1.0), rough=0.76),
        "soil": make_mat("P_Soil", (0.08, 0.055, 0.035, 1.0), rough=0.98),
        "trunk": make_mat("P_Trunk", (0.17, 0.11, 0.065, 1.0), rough=0.88),
        "foliage": make_mat("P_Foliage", (0.09, 0.20, 0.06, 1.0), rough=0.46, coat=0.22),
        "florals": make_mat("P_Florals", (0.90, 0.81, 0.76, 1.0), rough=0.82),
        "floor": make_mat("P_Floor", (0.58, 0.49, 0.39, 1.0), rough=0.52),
    }
    assign = {
        "Bed_Plinth": "boucle", "Bed_Welt": "welt", "Bed_Headboard": "boucle", "Bed_Mattress": "mattress",
        "Nightstand_Body": "lacquer", "Nightstand_Seams": "bronze",
        "Lamp_CeramicBase": "ceramic_dark", "Lamp_GlassShade": "lamp_glow", "Lamp_AccentBowl": "ceramic_dark",
        "Alcove_Pouf": "boucle", "Alcove_PoufWelt": "welt", "Alcove_Armchair": "boucle", "Alcove_ChairLegs": "bronze",
        "Alcove_GlassTable": "glass", "Alcove_Books": "books", "Alcove_Desk": "lacquer", "Alcove_DeskBrass": "brass",
        "South_MediaConsole": "lacquer", "South_Decor": "stoneware",
        "Planter_Ceramic": "stoneware", "Planter_Soil": "soil", "Planter_Trunks": "trunk",
        "Planter_Foliage": "foliage", "Planter_Florals": "florals",
    }
    for obj in all_objs:
        m = mats[assign[obj.name]]
        obj.data.materials.clear()
        obj.data.materials.append(m)

    # Studio floor plane & sculpted directional key + cool soft fill area lights
    bpy.ops.mesh.primitive_plane_add(size=24.0, location=(2.8, -4.6, 0.0))
    fl = bpy.context.active_object
    fl.data.materials.append(mats["floor"])

    def add_area(loc, target, energy, size, color=(1.0, 0.96, 0.90)):
        ld = bpy.data.lights.new("Area", type="AREA")
        ld.energy = energy
        ld.size = size
        ld.color = color
        lo = bpy.data.objects.new("Area", ld)
        scene.collection.objects.link(lo)
        lo.location = v3(*loc)
        lo.rotation_euler = (v3(*target) - v3(*loc)).to_track_quat("-Z", "Y").to_euler()

    add_area((5.8, 5.2, 2.9), (1.3, 6.4, 0.55), 540, 2.2, (1.0, 0.94, 0.84))
    add_area((1.8, 10.2, 2.0), (1.2, 6.5, 0.60), 190, 2.4, (0.86, 0.91, 1.0))
    add_area((5.0, 2.8, 2.7), (2.5, 1.5, 0.55), 480, 2.2, (1.0, 0.94, 0.85))
    add_area((2.2, 3.6, 2.2), (4.8, 4.5, 1.05), 360, 1.8, (1.0, 0.95, 0.86))

    cam_d = bpy.data.cameras.new("ProofCam")
    cam_o = bpy.data.objects.new("ProofCam", cam_d)
    scene.collection.objects.link(cam_o)
    scene.camera = cam_o

    shots = [
        ("furn_bed_3_4.png", (4.05, 8.52, 1.44), (1.05, 6.62, 0.56), 29.0),
        ("furn_lamp_closeup.png", (0.96, 8.36, 0.78), (0.28, 7.98, 0.65), 52.0),
        ("furn_alcove_set.png", (2.78, 4.32, 1.44), (2.60, 1.52, 0.54), 30.0),
        ("furn_planters_closeup.png", (2.72, 5.65, 1.15), (4.86, 4.48, 0.94), 34.0),
    ]
    for fname, pos, tgt, lens in shots:
        cam_d.lens = lens
        cam_o.location = v3(*pos)
        cam_o.rotation_euler = (v3(*tgt) - v3(*pos)).to_track_quat("-Z", "Y").to_euler()
        out_p = PROOF_DIR / fname
        scene.render.filepath = str(out_p)
        bpy.ops.render.render(write_still=True)
        print("Rendered proof:", out_p)


def main():
    clear_scene()
    col = bpy.context.scene.collection
    all_objs = []
    all_objs += build_bed(col)
    all_objs += build_nightstands_and_lamps(col)
    all_objs += build_alcove_and_media_furniture(col)
    all_objs += build_planters(col)
    assign_triplanar_uvs(all_objs, scale=1.0)

    total_tris = 0
    print("--- Kids Furniture Mesh Summary ---")
    for obj in all_objs:
        me = obj.data
        me.calc_loop_triangles()
        n_tris = len(me.loop_triangles)
        total_tris += n_tris
        print(f"  {obj.name:22s}: {len(me.vertices):6d} verts, {n_tris:6d} tris")
    print(f"  {'TOTAL':22s}: {total_tris:6d} tris")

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

    if os.environ.get("RENDER_PROOFS") == "1":
        render_studio_proofs(all_objs)


if __name__ == "__main__":
    main()
