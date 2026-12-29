"""Blender 4.5 LTS: Sculpt Museum-Grade Hero Assets for Villa 512 — Room 2
(Kids' Sculptural Suite — Royal 3-Kid Study Wall).

Builds 4 distinct named parent assemblies, each centered at its own local origin
(0, 0, 0) with bottom resting strictly flush at Y_gltf = 0.000 (Z_blender = 0)
and front facing +Z_gltf (-Y_blender):

  1. StudyChair_Root      : Royal Sculpted Barrel Study Chair
       - StudyChair_OuterShell   (horseshoe barrel backrest & sloping armrests)
       - StudyChair_InnerFlutes  (9 sculpted vertical channel-tufted plush ribs)
       - StudyChair_SeatCushion  (crowned beveled waterfall seat cushion)
       - StudyChair_Welt         (tailored perimeter & crest piping cord)
       - StudyChair_BrassFrame   (apron ring, 4 tapered saber legs, stretcher + medallion)
       - StudyChair_Glides       (4 dark nylon floor glide feet flush at Y = 0)

  2. StudyLamp_Root       : Royal Brass & Fluted Alabaster Desk Lamp
       - StudyLamp_MarbleBase    (turned stepped honed Calacatta marble plinth)
       - StudyLamp_BrassBody     (collar, arched swan-neck stem, knurled dimmer, finial)
       - StudyLamp_AlabasterShade (24-flute hollow sculpted translucent alabaster bell)
       - StudyLamp_BulbCore      (warm frosted opal diffuser bulb inside shade)

  3. StudyGlobe_Root      : Antique Brass Armillary Globe
       - StudyGlobe_MarbleBase   (turned stepped travertine/marble plinth)
       - StudyGlobe_BrassRings   (baluster pedestal, horizon ring + 4 brackets,
                                  meridian/equatorial/ecliptic rings, 23.5 deg arrow axis)
       - StudyGlobe_Sphere       (warm antique-parchment satin globe sphere)

  4. StudyTelescope_Root  : Miniature Royal Brass Tabletop Telescope
       - StudyTelescope_BrassParts   (multi-draw brass tube, finder scope, yoke, tripod)
       - StudyTelescope_WalnutBarrel (turned walnut barrel sleeve & upper tripod sleeves)
       - StudyTelescope_Lens         (recessed coated optical glass lenses)

Exports:
  - src/kids/assets/kids-study-assets.glb
  - Cycles studio proof PNG
"""

import math
from pathlib import Path
import bpy
import bmesh
import mathutils as mu

ROOT = Path(__file__).resolve().parents[1]
OUT_GLB = ROOT / "src" / "kids" / "assets" / "kids-study-assets.glb"
PROOF_PNG = Path(
    "/Users/siddharth/.t3/userdata/providers/antigravity/"
    "ac0a3dfd6dddb20962cecff6ee5fe65e19d3923be20e52c5ab52ff877f7e4c32/"
    "antigravity-acp/brain/dd6717b0-88a0-4f4e-a8f5-292b725325ae/scratch/"
    "study_assets_proof.png"
)


# =============================================================================
# Coordinate & Math Helpers
# =============================================================================

def to_bl(x, y_up, z_front):
    """Map glTF Y-up (x=Right, y=Up, z=Front) -> Blender Z-up (x, -z, y).
    Proper right-handed +90 deg X rotation (det = +1).
    """
    return mu.Vector((float(x), float(-z_front), float(y_up)))


def bl_to_gltf(vec):
    """Inverse of to_bl: Blender (X, Y, Z) -> glTF (X, Z, -Y)."""
    return mu.Vector((float(vec.x), float(vec.z), float(-vec.y)))


def clamp(v, lo, hi):
    return lo if v < lo else (hi if v > hi else v)


def smoothstep(e0, e1, x):
    if abs(e1 - e0) < 1e-8:
        return 1.0 if x >= e1 else 0.0
    t = clamp((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def cubic_bezier(p0, p1, p2, p3, t):
    u = 1.0 - t
    return (
        p0 * (u * u * u)
        + p1 * (3.0 * u * u * t)
        + p2 * (3.0 * u * t * t)
        + p3 * (t * t * t)
    )


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


# =============================================================================
# Procedural BMesh Geometry Primitives (glTF Y-up authored -> Blender Z-up)
# =============================================================================

def finalize_mesh(name, bm, parent, col, mat, smooth=True, auto_uv=False):
    """Clean normals, assign UVs if needed, create Object parented to `parent`."""
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    if auto_uv or not bm.loops.layers.uv:
        uv_layer = bm.loops.layers.uv.verify()
        for f in bm.faces:
            n = f.normal
            ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
            for loop in f.loops:
                co = loop.vert.co
                if az >= ax and az >= ay:
                    u, v = co.x, co.y
                elif ax >= ay:
                    u, v = co.y, co.z
                else:
                    u, v = co.x, co.z
                loop[uv_layer].uv = (u * 2.5, v * 2.5)

    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()

    if smooth:
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    else:
        me.polygons.foreach_set("use_smooth", [False] * len(me.polygons))
    me.update()

    obj = bpy.data.objects.new(name, me)
    col.objects.link(obj)
    obj.parent = parent
    if mat is not None:
        obj.data.materials.append(mat)
    return obj


def add_lathe(
    bm,
    uv_layer,
    profile_ry,
    segs=48,
    center=(0.0, 0.0, 0.0),
    axis_rot=None,
    cap_bottom=True,
    cap_top=True,
    r_mod_fn=None,
    uv_scale=4.0,
):
    """Revolve a list of (radius, y_local) points around local Y axis (glTF up).
    Optionally apply r_mod_fn(i_prof, theta, r) for knurling/fluting and
    axis_rot (3x3 Matrix in glTF space).
    """
    cx, cy, cz = center
    n_p = len(profile_ry)
    # Cumulative arc length along profile for clean V coords
    v_coords = [0.0]
    for i in range(1, n_p):
        dr = profile_ry[i][0] - profile_ry[i - 1][0]
        dy = profile_ry[i][1] - profile_ry[i - 1][1]
        v_coords.append(v_coords[-1] + math.hypot(dr, dy))

    rings = []
    for ip, (r_base, y_loc) in enumerate(profile_ry):
        ring = []
        for s in range(segs):
            th = (s / segs) * math.tau
            r = r_mod_fn(ip, th, r_base) if r_mod_fn else r_base
            p = mu.Vector((r * math.cos(th), y_loc, r * math.sin(th)))
            if axis_rot is not None:
                p = axis_rot @ p
            v = bm.verts.new(to_bl(p.x + cx, p.y + cy, p.z + cz))
            ring.append(v)
        rings.append(ring)

    for ip in range(n_p - 1):
        r0 = rings[ip]
        r1 = rings[ip + 1]
        v0 = v_coords[ip] * uv_scale
        v1 = v_coords[ip + 1] * uv_scale
        for s in range(segs):
            sn = (s + 1) % segs
            u0 = (s / segs) * uv_scale * 0.5
            u1 = ((s + 1) / segs) * uv_scale * 0.5
            verts = [r0[s], r0[sn], r1[sn], r1[s]]
            if len(set(verts)) == 4:
                try:
                    f = bm.faces.new(verts)
                    uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
                    for loop, uv in zip(f.loops, uvs):
                        loop[uv_layer].uv = uv
                except ValueError:
                    pass

    if cap_bottom and profile_ry[0][0] > 1e-5:
        p = mu.Vector((0.0, profile_ry[0][1], 0.0))
        if axis_rot is not None:
            p = axis_rot @ p
        vc = bm.verts.new(to_bl(p.x + cx, p.y + cy, p.z + cz))
        r0 = rings[0]
        for s in range(segs):
            sn = (s + 1) % segs
            try:
                f = bm.faces.new([vc, r0[sn], r0[s]])
                for loop in f.loops:
                    loop[uv_layer].uv = (0.5, 0.5)
            except ValueError:
                pass

    if cap_top and profile_ry[-1][0] > 1e-5:
        p = mu.Vector((0.0, profile_ry[-1][1], 0.0))
        if axis_rot is not None:
            p = axis_rot @ p
        vc = bm.verts.new(to_bl(p.x + cx, p.y + cy, p.z + cz))
        rt = rings[-1]
        for s in range(segs):
            sn = (s + 1) % segs
            try:
                f = bm.faces.new([vc, rt[s], rt[sn]])
                for loop in f.loops:
                    loop[uv_layer].uv = (0.5, 0.5)
            except ValueError:
                pass


def add_tube(
    bm,
    uv_layer,
    pts_gltf,
    radii,
    segs=16,
    closed=False,
    cap_start=True,
    cap_end=True,
    aspect=(1.0, 1.0),
    profile_pts=None,
    uv_scale=4.0,
):
    """Sweep a circular/oval or custom 2D cross-section along a 3D glTF polyline.
    Uses parallel transport frames so tubes never twist or pinch!
    """
    n = len(pts_gltf)
    if n < 2:
        return

    # Compute tangents
    tangents = []
    for i in range(n):
        if closed:
            p_prev = pts_gltf[(i - 1) % n]
            p_next = pts_gltf[(i + 1) % n]
            t = p_next - p_prev
        else:
            if i == 0:
                t = pts_gltf[1] - pts_gltf[0]
            elif i == n - 1:
                t = pts_gltf[-1] - pts_gltf[-2]
            else:
                t = pts_gltf[i + 1] - pts_gltf[i - 1]
        if t.length < 1e-8:
            t = mu.Vector((0.0, 1.0, 0.0))
        else:
            t.normalize()
        tangents.append(t)

    # Initial frame
    t0 = tangents[0]
    ref = mu.Vector((0.0, 1.0, 0.0)) if abs(t0.y) < 0.9 else mu.Vector((1.0, 0.0, 0.0))
    n_vec = t0.cross(ref).normalized()
    b_vec = t0.cross(n_vec).normalized()

    frames = [(n_vec.copy(), b_vec.copy())]
    for i in range(1, n):
        rot = tangents[i - 1].rotation_difference(tangents[i])
        n_vec = (rot @ n_vec).normalized()
        n_vec = (n_vec - tangents[i] * n_vec.dot(tangents[i])).normalized()
        b_vec = tangents[i].cross(n_vec).normalized()
        frames.append((n_vec.copy(), b_vec.copy()))

    # For closed loops, remove holonomy twist evenly
    if closed and n > 2:
        rot_end = tangents[-1].rotation_difference(tangents[0])
        n_end = (rot_end @ frames[-1][0]).normalized()
        n_end = (n_end - tangents[0] * n_end.dot(tangents[0])).normalized()
        ang = math.atan2(n_end.dot(frames[0][1]), n_end.dot(frames[0][0]))
        for i in range(n):
            corr = -ang * (i / n)
            ca, sa = math.cos(corr), math.sin(corr)
            ni, bi = frames[i]
            frames[i] = (ni * ca + bi * sa, -ni * sa + bi * ca)

    # Arc lengths for UVs
    s_len = [0.0]
    for i in range(1, n):
        s_len.append(s_len[-1] + (pts_gltf[i] - pts_gltf[i - 1]).length)

    if profile_pts is None:
        prof = [
            (math.cos(k / segs * math.tau) * aspect[0], math.sin(k / segs * math.tau) * aspect[1])
            for k in range(segs)
        ]
    else:
        prof = profile_pts
        segs = len(prof)

    rings = []
    for i in range(n):
        p = pts_gltf[i]
        r = radii[i] if isinstance(radii, (list, tuple)) else radii
        ni, bi = frames[i]
        ring = []
        for px, py in prof:
            q = p + ni * (px * r) + bi * (py * r)
            ring.append(bm.verts.new(to_bl(q.x, q.y, q.z)))
        rings.append(ring)

    ring_pairs = [(i, i + 1) for i in range(n - 1)]
    if closed:
        ring_pairs.append((n - 1, 0))

    for i0, i1 in ring_pairs:
        r0 = rings[i0]
        r1 = rings[i1]
        v0 = s_len[i0] * uv_scale
        v1 = (s_len[i1] if i1 > i0 else s_len[-1] + (pts_gltf[0] - pts_gltf[-1]).length) * uv_scale
        for s in range(segs):
            sn = (s + 1) % segs
            u0 = (s / segs)
            u1 = ((s + 1) / segs)
            try:
                f = bm.faces.new([r0[s], r0[sn], r1[sn], r1[s]])
                for loop, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                    loop[uv_layer].uv = uv
            except ValueError:
                pass

    if not closed and cap_start:
        p = pts_gltf[0]
        vc = bm.verts.new(to_bl(p.x, p.y, p.z))
        r0 = rings[0]
        for s in range(segs):
            sn = (s + 1) % segs
            try:
                f = bm.faces.new([vc, r0[sn], r0[s]])
                for loop in f.loops:
                    loop[uv_layer].uv = (0.5, 0.5)
            except ValueError:
                pass

    if not closed and cap_end:
        p = pts_gltf[-1]
        vc = bm.verts.new(to_bl(p.x, p.y, p.z))
        re = rings[-1]
        for s in range(segs):
            sn = (s + 1) % segs
            try:
                f = bm.faces.new([vc, re[s], re[sn]])
                for loop in f.loops:
                    loop[uv_layer].uv = (0.5, 0.5)
            except ValueError:
                pass


def add_beveled_ring(
    bm,
    uv_layer,
    radius,
    radial_w,
    axial_h,
    bevel=0.0006,
    segs_ring=72,
    center=(0.0, 0.0, 0.0),
    rot_mat=None,
):
    """Create a precision beveled brass ring lying in local XZ plane (axis = local Y)."""
    hw = radial_w * 0.5
    hh = axial_h * 0.5
    bv = min(bevel, hw * 0.42, hh * 0.42)
    # 8-point chamfered rectangle cross section in (dr, dy)
    sec = [
        (hw - bv, -hh),
        (hw, -hh + bv),
        (hw, hh - bv),
        (hw - bv, hh),
        (-hw + bv, hh),
        (-hw, hh - bv),
        (-hw, -hh + bv),
        (-hw + bv, -hh),
    ]
    cx, cy, cz = center
    rings = []
    for s in range(segs_ring):
        th = (s / segs_ring) * math.tau
        ct, st = math.cos(th), math.sin(th)
        ring = []
        for dr, dy in sec:
            rr = radius + dr
            p = mu.Vector((rr * ct, dy, rr * st))
            if rot_mat is not None:
                p = rot_mat @ p
            ring.append(bm.verts.new(to_bl(p.x + cx, p.y + cy, p.z + cz)))
        rings.append(ring)

    ns = len(sec)
    for s in range(segs_ring):
        sn = (s + 1) % segs_ring
        r0 = rings[s]
        r1 = rings[sn]
        u0 = s / segs_ring * 2.0
        u1 = (s + 1) / segs_ring * 2.0
        for k in range(ns):
            kn = (k + 1) % ns
            v0 = k / ns
            v1 = (k + 1) / ns
            f = bm.faces.new([r0[k], r0[kn], r1[kn], r1[k]])
            for loop, uv in zip(f.loops, [(u0, v0), (u0, v1), (u1, v1), (u1, v0)]):
                loop[uv_layer].uv = uv


def add_uv_sphere(bm, uv_layer, radius, center=(0.0, 0.0, 0.0), rot_mat=None, segs_u=48, segs_v=32):
    """Smooth UV sphere with clean equirectangular UVs, centered at glTF `center`."""
    cx, cy, cz = center
    rings = []
    for iv in range(1, segs_v):
        phi = (iv / segs_v) * math.pi  # 0 (north +Y) to pi (south -Y)
        sp, cp = math.sin(phi), math.cos(phi)
        ring = []
        for iu in range(segs_u):
            th = (iu / segs_u) * math.tau
            p = mu.Vector((radius * sp * math.cos(th), radius * cp, radius * sp * math.sin(th)))
            if rot_mat is not None:
                p = rot_mat @ p
            ring.append(bm.verts.new(to_bl(p.x + cx, p.y + cy, p.z + cz)))
        rings.append(ring)

    p_n = mu.Vector((0.0, radius, 0.0))
    p_s = mu.Vector((0.0, -radius, 0.0))
    if rot_mat is not None:
        p_n = rot_mat @ p_n
        p_s = rot_mat @ p_s
    v_n = bm.verts.new(to_bl(p_n.x + cx, p_n.y + cy, p_n.z + cz))
    v_s = bm.verts.new(to_bl(p_s.x + cx, p_s.y + cy, p_s.z + cz))

    # North cap
    top_ring = rings[0]
    for iu in range(segs_u):
        iun = (iu + 1) % segs_u
        u0 = iu / segs_u
        u1 = (iu + 1) / segs_u
        f = bm.faces.new([v_n, top_ring[iun], top_ring[iu]])
        for loop, uv in zip(f.loops, [(0.5 * (u0 + u1), 1.0), (u1, 1.0 - 1.0 / segs_v), (u0, 1.0 - 1.0 / segs_v)]):
            loop[uv_layer].uv = uv

    # Mid quads
    for ir in range(len(rings) - 1):
        r0 = rings[ir]
        r1 = rings[ir + 1]
        v0 = 1.0 - (ir + 1) / segs_v
        v1 = 1.0 - (ir + 2) / segs_v
        for iu in range(segs_u):
            iun = (iu + 1) % segs_u
            u0 = iu / segs_u
            u1 = (iu + 1) / segs_u
            f = bm.faces.new([r0[iu], r0[iun], r1[iun], r1[iu]])
            for loop, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                loop[uv_layer].uv = uv

    # South cap
    bot_ring = rings[-1]
    for iu in range(segs_u):
        iun = (iu + 1) % segs_u
        u0 = iu / segs_u
        u1 = (iu + 1) / segs_u
        f = bm.faces.new([v_s, bot_ring[iu], bot_ring[iun]])
        for loop, uv in zip(f.loops, [(0.5 * (u0 + u1), 0.0), (u0, 1.0 / segs_v), (u1, 1.0 / segs_v)]):
            loop[uv_layer].uv = uv


# =============================================================================
# PBR Materials (Clean glTF 2.0 Principled BSDF)
# =============================================================================

def make_pbr_materials():
    def pbr(name, color, rough=0.5, metal=0.0, coat=0.0, sheen=0.0, emit_col=None, emit_str=0.0, sss=0.0):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        bsdf = m.node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = metal
        if "Coat Weight" in bsdf.inputs and coat > 0.0:
            bsdf.inputs["Coat Weight"].default_value = coat
            bsdf.inputs["Coat Roughness"].default_value = 0.08
        if "Sheen Weight" in bsdf.inputs and sheen > 0.0:
            bsdf.inputs["Sheen Weight"].default_value = sheen
        if "Subsurface Weight" in bsdf.inputs and sss > 0.0:
            bsdf.inputs["Subsurface Weight"].default_value = sss
            if "Subsurface Scale" in bsdf.inputs:
                bsdf.inputs["Subsurface Scale"].default_value = 0.014
            if "Subsurface Radius" in bsdf.inputs:
                bsdf.inputs["Subsurface Radius"].default_value = (1.0, 0.88, 0.66)
        if emit_str > 0.0 and "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*(emit_col or color), 1.0)
            bsdf.inputs["Emission Strength"].default_value = emit_str
        return m

    return {
        "boucle": pbr("Study_BoucleCream", (0.76, 0.70, 0.62), rough=0.90, sheen=0.42),
        "boucle_flute": pbr("Study_BoucleFlute", (0.78, 0.72, 0.64), rough=0.88, sheen=0.48),
        "welt": pbr("Study_WeltTaupe", (0.58, 0.51, 0.43), rough=0.76, sheen=0.25),
        "brass": pbr("Study_ChampagneBrass", (0.83, 0.69, 0.42), rough=0.21, metal=0.96),
        "glides": pbr("Study_DarkNylon", (0.055, 0.055, 0.060), rough=0.52),
        "marble": pbr("Study_CalacattaMarble", (0.88, 0.85, 0.80), rough=0.22, coat=0.28),
        "alabaster": pbr(
            "Study_FlutedAlabaster",
            (0.95, 0.90, 0.80),
            rough=0.30,
            coat=0.14,
            sss=0.38,
            emit_col=(1.0, 0.85, 0.58),
            emit_str=0.48,
        ),
        "bulb": pbr(
            "Study_WarmBulb",
            (1.0, 0.95, 0.85),
            rough=0.20,
            emit_col=(1.0, 0.82, 0.52),
            emit_str=5.5,
        ),
        "parchment": pbr("Study_AntiqueParchment", (0.75, 0.64, 0.46), rough=0.36, coat=0.18),
        "walnut": pbr("Study_TurnedWalnut", (0.18, 0.105, 0.060), rough=0.32, coat=0.22),
        "lens": pbr("Study_OpticalLens", (0.05, 0.16, 0.24), rough=0.04, metal=0.18, coat=0.90),
    }


# =============================================================================
# ASSET 1: ROYAL SCULPTED STUDY CHAIR
#   Height: 0.840 m | Width: 0.540 m | Depth: 0.520 m | Seat top: 0.465 m
#   Front facing +Z_gltf, bottom flush at Y_gltf = 0.000
# =============================================================================

def chair_horseshoe_point(u):
    """Evaluate smooth G1 horseshoe centerline (x, z) and outward normal (nx, nz)
    for u in [-1, 1]: u=0 is back center (0, -0.224), u=+-1 are front arm tips.
    """
    s = abs(u)
    sgn = 1.0 if u >= 0.0 else -1.0
    u_arc = 0.64  # back barrel occupies |u| <= 0.64

    if s <= u_arc:
        th = (u / u_arc) * (math.pi * 0.5)
        rx = 0.241
        rz = 0.226
        z_off = -0.008
        x = rx * math.sin(th)
        z = z_off - rz * math.cos(th)
        # Tangent wrt increasing u
        dx = rx * math.cos(th)
        dz = rz * math.sin(th)
    else:
        a = (s - u_arc) / (1.0 - u_arc)  # 0..1 forward along armrest
        rx = 0.241
        z_off = -0.008
        arm_len = 0.186
        taper = 0.014
        x = sgn * (rx - taper * (a * a * (3.0 - 2.0 * a)))
        z = z_off + arm_len * a
        dx_da = -sgn * taper * 6.0 * a * (1.0 - a)
        dz_da = arm_len
        # Tangent wrt increasing u (on negative side u increases as a decreases)
        if u >= 0.0:
            dx, dz = dx_da, dz_da
        else:
            dx, dz = -dx_da, -dz_da

    t_len = math.hypot(dx, dz)
    tx, tz = dx / max(1e-8, t_len), dz / max(1e-8, t_len)
    # Outward normal: at u=0, tangent is (+1, 0), outward is (0, -1) -> (tz, -tx)
    nx, nz = tz, -tx
    return x, z, nx, nz, tx, tz


def chair_shell_top_y(u):
    """Graceful arched royal barrel crest dipping smoothly into sculpted armrests."""
    s = abs(u)
    # Royal arched backrest crest: 0.840 at center, gently curving down over shoulders
    crest = 0.840 - 0.022 * (s / 0.42) ** 2 if s < 0.42 else 0.818
    # Transition from crest (0.818) to sloped armrest (0.648 -> 0.618)
    arm_drop = smoothstep(0.32, 0.72, s)
    arm_slope = 0.652 - 0.032 * smoothstep(0.64, 0.96, s)
    y_hi = lerp(crest, arm_slope, arm_drop)
    # Gentle rounded drop at very front arm nose
    nose = smoothstep(0.92, 1.0, s)
    y_top = lerp(y_hi, 0.565, nose * nose)
    return y_top


def chair_recline_offset(u, v):
    """Ergonomic subtle outward barrel recline as height v goes 0 -> 1."""
    s = abs(u)
    back_weight = 0.35 + 0.65 * (1.0 - smoothstep(0.0, 0.85, s))
    return 0.021 * (v ** 1.30) * back_weight


def build_study_chair(col, mats):
    root = bpy.data.objects.new("StudyChair_Root", None)
    col.objects.link(root)

    y_bot = 0.388
    half_thick = 0.0215  # ~4.3 cm upholstered shell thickness

    # -------------------------------------------------------------------------
    # 1. StudyChair_OuterShell: Watertight sculpted barrel & armrest shell
    # -------------------------------------------------------------------------
    bm_shell = bmesh.new()
    uv_shell = bm_shell.loops.layers.uv.new("UVMap")

    n_u = 72  # along horseshoe arc
    n_p = 30  # closed cross-section loop around wall thickness (outer -> top -> inner -> bottom)

    # Precompute cross-section profile around wall thickness in normalized (d_norm, v_norm):
    # v_norm in [0, 1] along height, d_norm in [-1, +1] (+1 = outer face, -1 = inner face)
    # Smoothly rounded top crest (r = half_thick) & slightly softened bottom edge
    sec_pts = []
    # Outer wall rising from bottom-outer to top-outer (10 steps)
    for k in range(10):
        t = k / 9.0
        v_n = lerp(0.03, 0.93, t)
        belly = 0.14 * math.sin(t * math.pi)
        sec_pts.append((1.0 + belly, v_n))
    # Rounded top crest arc from outer (+1) over apex (0, 1.0) to inner (-1) (8 steps)
    for k in range(1, 8):
        ang = (k / 8.0) * math.pi
        sec_pts.append((math.cos(ang), 0.93 + 0.07 * math.sin(ang)))
    # Inner wall descending from top-inner to bottom-inner (9 steps)
    for k in range(1, 10):
        t = k / 9.0
        v_n = lerp(0.93, 0.03, t)
        # Subtle inner concave lumbar cradle
        cradle = -0.06 * math.sin(t * math.pi)
        sec_pts.append((-1.0 + cradle, v_n))
    # Rounded bottom rim from inner (-1) to outer (+1) (4 steps)
    for k in range(1, 4):
        ang = math.pi + (k / 4.0) * math.pi
        sec_pts.append((math.cos(ang), 0.03 + 0.03 * math.sin(ang)))

    n_sec = len(sec_pts)

    # Build arc-length u samples with extra density near front arm tips for crisp rounding
    u_vals = []
    for iu in range(n_u + 1):
        raw = -1.0 + 2.0 * (iu / n_u)
        # Gentle cosine clustering near ends
        u_vals.append(raw)

    rings = []
    arc_s = [0.0]
    prev_xz = None
    for iu, u in enumerate(u_vals):
        cx, cz, nx, nz, tx, tz = chair_horseshoe_point(u)
        if prev_xz is not None:
            arc_s.append(arc_s[-1] + math.hypot(cx - prev_xz[0], cz - prev_xz[1]))
        prev_xz = (cx, cz)

        y_top = chair_shell_top_y(u)
        h_local = max(0.060, y_top - y_bot)
        # Taper thickness softly at the very front arm tips for rounded cap closure
        end_taper = 1.0 - 0.35 * smoothstep(0.93, 1.0, abs(u))
        ht = half_thick * end_taper

        ring = []
        for dn, vn in sec_pts:
            # Keep top rounded crest true circular regardless of local height
            if vn > 0.93:
                top_dy = ((vn - 0.93) / 0.07) * ht
                y = (y_top - ht) + top_dy
                v_eff = clamp((y - y_bot) / max(0.01, h_local), 0.0, 1.0)
            elif vn < 0.03:
                bot_dy = (vn / 0.03) * (ht * 0.45)
                y = y_bot + bot_dy
                v_eff = 0.0
            else:
                t_mid = (vn - 0.03) / 0.90
                y = lerp(y_bot + ht * 0.45, y_top - ht, t_mid)
                v_eff = clamp((y - y_bot) / max(0.01, h_local), 0.0, 1.0)

            rec = chair_recline_offset(u, v_eff)
            off = dn * ht + rec
            px = cx + nx * off
            pz = cz + nz * off
            ring.append(bm_shell.verts.new(to_bl(px, y, pz)))
        rings.append(ring)

    # Connect rings
    for iu in range(n_u):
        r0 = rings[iu]
        r1 = rings[iu + 1]
        u0 = arc_s[iu] * 1.8
        u1 = arc_s[iu + 1] * 1.8
        for k in range(n_sec):
            kn = (k + 1) % n_sec
            v0 = k / n_sec * 2.0
            v1 = (k + 1) / n_sec * 2.0
            f = bm_shell.faces.new([r0[k], r0[kn], r1[kn], r1[k]])
            for loop, uv in zip(f.loops, [(u0, v0), (u0, v1), (u1, v1), (u1, v0)]):
                loop[uv_shell].uv = uv

    # Close left and right front arm tips with rounded pillowed end caps (3 stepped cap rings)
    for end_idx, sgn_t in ((0, -1.0), (n_u, 1.0)):
        u_end = u_vals[end_idx]
        cx, cz, nx, nz, tx, tz = chair_horseshoe_point(u_end)
        y_top = chair_shell_top_y(u_end)
        ht = half_thick * 0.65
        prev_ring = rings[end_idx]
        cap_steps = 3
        for cs in range(1, cap_steps + 1):
            frac = cs / (cap_steps + 1)
            shrink = math.cos(frac * math.pi * 0.48)
            fwd_bulge = math.sin(frac * math.pi * 0.5) * 0.015 * sgn_t
            cap_ring = []
            for dn, vn in sec_pts:
                if vn > 0.93:
                    y = (y_top - ht) + ((vn - 0.93) / 0.07) * ht
                elif vn < 0.03:
                    y = y_bot + (vn / 0.03) * (ht * 0.45)
                else:
                    y = lerp(y_bot + ht * 0.45, y_top - ht, (vn - 0.03) / 0.90)
                y_mid = 0.5 * (y_bot + y_top)
                y_c = lerp(y_mid, y, shrink)
                v_eff = clamp((y_c - y_bot) / max(0.01, y_top - y_bot), 0.0, 1.0)
                rec = chair_recline_offset(u_end, v_eff)
                off = dn * ht * shrink + rec
                px = cx + nx * off + tx * fwd_bulge
                pz = cz + nz * off + tz * fwd_bulge
                cap_ring.append(bm_shell.verts.new(to_bl(px, y_c, pz)))
            for k in range(n_sec):
                kn = (k + 1) % n_sec
                verts = (
                    [prev_ring[k], prev_ring[kn], cap_ring[kn], cap_ring[k]]
                    if end_idx == n_u
                    else [cap_ring[k], cap_ring[kn], prev_ring[kn], prev_ring[k]]
                )
                f = bm_shell.faces.new(verts)
                for loop in f.loops:
                    loop[uv_shell].uv = (0.5, 0.5)
            prev_ring = cap_ring
        # Center cap pole
        y_mid = 0.5 * (y_bot + y_top)
        rec = chair_recline_offset(u_end, 0.5)
        px = cx + nx * rec + tx * (0.016 * sgn_t)
        pz = cz + nz * rec + tz * (0.016 * sgn_t)
        vc = bm_shell.verts.new(to_bl(px, y_mid, pz))
        for k in range(n_sec):
            kn = (k + 1) % n_sec
            verts = [prev_ring[k], prev_ring[kn], vc] if end_idx == n_u else [vc, prev_ring[kn], prev_ring[k]]
            f = bm_shell.faces.new(verts)
            for loop in f.loops:
                loop[uv_shell].uv = (0.5, 0.5)

    shell_obj = finalize_mesh("StudyChair_OuterShell", bm_shell, root, col, mats["boucle"], smooth=True)

    # -------------------------------------------------------------------------
    # 2. StudyChair_InnerFlutes: 9 Sculpted Vertical Channel-Tufted Plush Ribs
    # -------------------------------------------------------------------------
    bm_flutes = bmesh.new()
    uv_flutes = bm_flutes.loops.layers.uv.new("UVMap")

    n_flutes = 9
    u_flute_span = 0.80  # wraps full backrest & sweeping well into inner arms
    seg_w = 12  # across each pillowed rib
    seg_v = 22  # vertical resolution per rib

    for fi in range(n_flutes):
        u_a = -u_flute_span + (fi / n_flutes) * (2.0 * u_flute_span)
        u_b = -u_flute_span + ((fi + 1) / n_flutes) * (2.0 * u_flute_span)
        # Small micro-tuck overlap at valleys so adjacent ribs kiss cleanly inside the crevice
        u_pad = 0.002
        u0_rib = u_a + u_pad
        u1_rib = u_b - u_pad

        grid = []
        for iv in range(seg_v + 1):
            tv = iv / seg_v  # 0 (seat tuck) -> 1 (just beneath top crest lip)
            row = []
            for iw in range(seg_w + 1):
                tw = iw / seg_w  # 0 -> 1 across rib width
                wn = tw * 2.0 - 1.0  # -1 .. +1
                u = lerp(u0_rib, u1_rib, tw)
                cx, cz, nx, nz, _, _ = chair_horseshoe_point(u)

                y_shell_top = chair_shell_top_y(u)
                y_f_bot = 0.415  # tucked cleanly below seat top (0.465)
                y_f_top = y_shell_top - 0.015  # nests gracefully inside outer rolled crest
                y = lerp(y_f_bot, y_f_top, tv)

                v_eff = clamp((y - y_bot) / max(0.01, y_shell_top - y_bot), 0.0, 1.0)
                rec = chair_recline_offset(u, v_eff)

                # Plump rounded pillow profile across rib width: crisp shadow valleys at |wn| = 1
                w_pillow = max(0.0, 1.0 - wn * wn) ** 0.52
                # Rounded top and bottom cushion tuck
                v_pillow = smoothstep(0.0, 0.08, tv) * (1.0 - smoothstep(0.88, 1.0, tv))
                # Subtle ergonomic lumbar fullness in lower-mid back
                lumbar = 1.0 + 0.16 * math.exp(-((tv - 0.38) / 0.28) ** 2)
                # Slightly slimmer ribs out toward the armrests so seat room stays generous
                arm_slim = lerp(1.0, 0.74, smoothstep(0.48, 0.82, abs(u)))

                # Inner face of outer shell is at (-half_thick + rec) along outward normal (nx, nz).
                # Rib valley tucks slightly INTO outer shell (+0.005 outward); rib crest protrudes INWARD (-0.033).
                valley_off = -half_thick + 0.005
                protrude = 0.033 * w_pillow * v_pillow * lumbar * arm_slim
                off = valley_off - protrude + rec

                # Slight crown lift at rib top center so each channel top looks softly domed
                y_domed = y + 0.006 * w_pillow * smoothstep(0.82, 0.98, tv) * (1.0 - smoothstep(0.96, 1.0, tv))

                px = cx + nx * off
                pz = cz + nz * off
                row.append(bm_flutes.verts.new(to_bl(px, y_domed, pz)))
            grid.append(row)

        # Front plush faces of rib
        for iv in range(seg_v):
            v0 = iv / seg_v * 1.6
            v1 = (iv + 1) / seg_v * 1.6
            for iw in range(seg_w):
                u0 = (fi + iw / seg_w) * 0.35
                u1 = (fi + (iw + 1) / seg_w) * 0.35
                # Face normal pointing INWARD (opposite to outward normal nx, nz)
                f = bm_flutes.faces.new([grid[iv][iw], grid[iv + 1][iw], grid[iv + 1][iw + 1], grid[iv][iw + 1]])
                for loop, uv in zip(f.loops, [(u0, v0), (u0, v1), (u1, v1), (u1, v0)]):
                    loop[uv_flutes].uv = uv

        # Back closure strip embedded inside outer shell so every flute is a closed watertight volume
        back_left = [grid[iv][0] for iv in range(seg_v + 1)]
        back_right = [grid[iv][-1] for iv in range(seg_v + 1)]
        for iv in range(seg_v):
            f = bm_flutes.faces.new([back_left[iv], back_right[iv], back_right[iv + 1], back_left[iv + 1]])
            for loop in f.loops:
                loop[uv_flutes].uv = (0.5, 0.5)
        # Top and bottom end caps
        for iw in range(seg_w):
            # Bottom
            if iw > 0 and iw < seg_w:
                pass
        # Simple fan close for top & bottom edges (already pinched to valley_off)
        v_bot_mid = bm_flutes.verts.new(
            (grid[0][0].co + grid[0][-1].co) * 0.5
        )
        v_top_mid = bm_flutes.verts.new(
            (grid[-1][0].co + grid[-1][-1].co) * 0.5
        )
        for iw in range(seg_w):
            try:
                f = bm_flutes.faces.new([v_bot_mid, grid[0][iw], grid[0][iw + 1]])
                for loop in f.loops:
                    loop[uv_flutes].uv = (0.5, 0.0)
            except ValueError:
                pass
            try:
                f = bm_flutes.faces.new([v_top_mid, grid[-1][iw + 1], grid[-1][iw]])
                for loop in f.loops:
                    loop[uv_flutes].uv = (0.5, 1.0)
            except ValueError:
                pass

    flutes_obj = finalize_mesh("StudyChair_InnerFlutes", bm_flutes, root, col, mats["boucle_flute"], smooth=True)

    # -------------------------------------------------------------------------
    # 3. StudyChair_SeatCushion: Plush Crowned Waterfall Seat Cushion
    #    Y_gltf = 0.390 .. 0.465 m
    # -------------------------------------------------------------------------
    bm_seat = bmesh.new()
    uv_seat = bm_seat.loops.layers.uv.new("UVMap")

    def seat_boundary(th):
        """Smooth D-shaped luxury seat plan perimeter in XZ for th in [0, 2*pi).
        th = 0 is +X, pi/2 is +Z (front bullnose), -pi/2 is -Z (rear tucked under flutes).
        """
        ct, st = math.cos(th), math.sin(th)
        if st >= 0.0:
            # Front waterfall rounded cushion protruding cleanly to z = +0.256
            rx = 0.236
            rz = 0.256
            # Slight superellipse fullness at front corners for comfortable thigh support
            x = rx * math.copysign(abs(ct) ** 0.86, ct)
            z = rz * (st ** 0.86)
        else:
            # Rear nested tightly into inner wall of horseshoe shell
            rx = 0.232
            rz = 0.214
            x = rx * ct
            z = rz * st
        return x, z

    n_rad_s = 64
    # Build vertical loft from bottom center -> bottom rim -> curved bevel side -> top crown -> top center
    # Radial profile layers: (r_frac, y_base, crown_add)
    seat_rings = []
    # Bottom inner ring to outer bottom edge
    y_sb = 0.390
    y_st_edge = 0.448
    y_st_peak = 0.465  # exact requested seat top!

    ring_specs = [
        # (radial_scale, y_at_edge, dome_factor)
        (0.25, y_sb, 0.0),
        (0.65, y_sb, 0.0),
        (0.92, y_sb + 0.002, 0.0),
        (0.985, y_sb + 0.011, 0.0),
        (1.005, y_sb + 0.025, 0.0),  # subtle side belly swell
        (1.002, y_sb + 0.042, 0.0),
        (0.982, y_st_edge - 0.006, 0.0),
        (0.940, y_st_edge + 0.002, 0.12),
        (0.840, y_st_edge + 0.005, 0.42),
        (0.660, y_st_edge + 0.006, 0.72),
        (0.420, y_st_edge + 0.006, 0.92),
        (0.180, y_st_edge + 0.005, 0.99),
    ]

    for rs, yb, df in ring_specs:
        ring = []
        for s in range(n_rad_s):
            th = (s / n_rad_s) * math.tau
            bx, bz = seat_boundary(th)
            px = bx * rs
            pz = bz * rs
            # Subtle organic crown peaking at 0.465 with gentle front waterfall ease
            waterfall = -0.004 * smoothstep(0.12, 0.256, pz) * (1.0 - df)
            y = yb + df * (y_st_peak - (y_st_edge + 0.005)) + waterfall
            ring.append(bm_seat.verts.new(to_bl(px, y, pz)))
        seat_rings.append(ring)

    for ir in range(len(seat_rings) - 1):
        r0 = seat_rings[ir]
        r1 = seat_rings[ir + 1]
        for s in range(n_rad_s):
            sn = (s + 1) % n_rad_s
            f = bm_seat.faces.new([r0[s], r0[sn], r1[sn], r1[s]])
            for loop in f.loops:
                co = loop.vert.co
                loop[uv_seat].uv = (co.x * 2.2 + 0.5, co.y * 2.2 + 0.5)

    # Bottom and top center caps
    v_bot_c = bm_seat.verts.new(to_bl(0.0, y_sb, 0.0))
    v_top_c = bm_seat.verts.new(to_bl(0.0, y_st_peak, 0.0))
    for s in range(n_rad_s):
        sn = (s + 1) % n_rad_s
        fb = bm_seat.faces.new([v_bot_c, seat_rings[0][sn], seat_rings[0][s]])
        for loop in fb.loops:
            loop[uv_seat].uv = (0.5, 0.5)
        ft = bm_seat.faces.new([v_top_c, seat_rings[-1][s], seat_rings[-1][sn]])
        for loop in ft.loops:
            loop[uv_seat].uv = (0.5, 0.5)

    seat_obj = finalize_mesh("StudyChair_SeatCushion", bm_seat, root, col, mats["boucle"], smooth=True)

    # -------------------------------------------------------------------------
    # 4. StudyChair_Welt: Tailored Perimeter Piping Cord
    # -------------------------------------------------------------------------
    bm_welt = bmesh.new()
    uv_welt = bm_welt.loops.layers.uv.new("UVMap")

    # (a) Seat cushion upper perimeter welt cord
    seat_welt_pts = []
    for s in range(64):
        th = (s / 64.0) * math.tau
        bx, bz = seat_boundary(th)
        px, pz = bx * 0.962, bz * 0.962
        wf = -0.003 * smoothstep(0.12, 0.256, pz)
        seat_welt_pts.append(mu.Vector((px, y_st_edge - 0.001 + wf, pz)))
    add_tube(bm_welt, uv_welt, seat_welt_pts, 0.0052, segs=10, closed=True)

    # (b) Outer shell top crest piping cord seated cleanly along the outer-top crest apex
    crest_welt_pts = []
    for iu in range(65):
        u = -0.94 + 1.88 * (iu / 64.0)
        cx, cz, nx, nz, _, _ = chair_horseshoe_point(u)
        yt = chair_shell_top_y(u)
        rec = chair_recline_offset(u, 1.0)
        end_taper = 1.0 - 0.35 * smoothstep(0.93, 1.0, abs(u))
        ht = half_thick * end_taper
        # Sit smoothly on the top-outer shoulder (ang = 30 deg from outer -> cos=0.866, sin=0.50? No, near apex ang=72 deg: cos=0.31, sin=0.95)
        ang_w = math.radians(72.0)
        off = ht * math.cos(ang_w) + rec
        yw = (yt - ht) + ht * math.sin(ang_w) + 0.0012
        crest_welt_pts.append(mu.Vector((cx + nx * off, yw, cz + nz * off)))
    add_tube(bm_welt, uv_welt, crest_welt_pts, 0.0040, segs=10, closed=False)

    # (c) Outer shell base apron seam piping cord
    base_welt_pts = []
    for iu in range(65):
        u = -0.99 + 1.98 * (iu / 64.0)
        cx, cz, nx, nz, _, _ = chair_horseshoe_point(u)
        off = half_thick * 0.96
        base_welt_pts.append(mu.Vector((cx + nx * off, y_bot + 0.004, cz + nz * off)))
    add_tube(bm_welt, uv_welt, base_welt_pts, 0.0046, segs=10, closed=False)

    welt_obj = finalize_mesh("StudyChair_Welt", bm_welt, root, col, mats["welt"], smooth=True)

    # -------------------------------------------------------------------------
    # 5. StudyChair_BrassFrame & 6. StudyChair_Glides
    # -------------------------------------------------------------------------
    bm_brass = bmesh.new()
    uv_brass = bm_brass.loops.layers.uv.new("UVMap")
    bm_glides = bmesh.new()
    uv_glides = bm_glides.loops.layers.uv.new("UVMap")

    # (a) Sleek curved under-seat perimeter brass apron ring (Y = 0.366 .. 0.391)
    apron_pts = []
    for s in range(64):
        th = (s / 64.0) * math.tau
        bx, bz = seat_boundary(th)
        apron_pts.append(mu.Vector((bx * 0.975, 0.3785, bz * 0.975)))
    # Beveled rectangular cross-section for apron bar
    apron_prof = [
        (0.0075, -0.0125),
        (0.0090, -0.0105),
        (0.0090, 0.0105),
        (0.0075, 0.0125),
        (-0.0075, 0.0125),
        (-0.0090, 0.0105),
        (-0.0090, -0.0105),
        (-0.0075, -0.0125),
    ]
    add_tube(bm_brass, uv_brass, apron_pts, 1.0, closed=True, profile_pts=apron_prof)

    # Two slender transverse under-seat support rails connecting left/right apron
    for z_rail in (-0.11, +0.11):
        rail_pts = [mu.Vector((-0.215, 0.378, z_rail)), mu.Vector((0.215, 0.378, z_rail))]
        add_tube(bm_brass, uv_brass, rail_pts, 0.008, segs=10, closed=False)

    # (b) 4 Sculptural Tapered Saber Legs + Top Collars + Foot Ferrules + Nylon Glides
    # Leg specs: (top_xz, foot_xz)
    leg_specs = [
        # Front-left & Front-right
        ((-0.190, +0.186), (-0.232, +0.234)),
        ((+0.190, +0.186), (+0.232, +0.234)),
        # Back-left & Back-right
        ((-0.188, -0.174), (-0.240, -0.244)),
        ((+0.188, -0.174), (+0.240, -0.244)),
    ]

    stretcher_joints = []
    for (tx, tz), (fx, fz) in leg_specs:
        # Smooth saber leg curve from apron (y=0.376) down to ferrule base (y=0.014)
        p0 = mu.Vector((tx, 0.376, tz))
        p1 = mu.Vector((lerp(tx, fx, 0.28), 0.260, lerp(tz, fz, 0.25)))
        p2 = mu.Vector((lerp(tx, fx, 0.66), 0.130, lerp(tz, fz, 0.62)))
        p3 = mu.Vector((fx, 0.014, fz))

        leg_pts = []
        leg_rads = []
        n_ls = 18
        for k in range(n_ls + 1):
            t = k / n_ls
            pt = cubic_bezier(p0, p1, p2, p3, t)
            leg_pts.append(pt)
            # Taper from 13.5 mm radius at apron down to 7.0 mm at ankle
            leg_rads.append(lerp(0.0135, 0.0070, t ** 0.85))
        add_tube(bm_brass, uv_brass, leg_pts, leg_rads, segs=16, aspect=(1.08, 0.92))

        # Turned brass mounting collar aligned with upper leg tangent where leg joins apron
        leg_top_dir = (leg_pts[1] - leg_pts[0]).normalized()
        rot_col = mu.Vector((0.0, -1.0, 0.0)).rotation_difference(leg_top_dir).to_matrix()
        collar_prof = [
            (0.0142, -0.022),
            (0.0165, -0.017),
            (0.0170, -0.008),
            (0.0155, -0.001),
        ]
        add_lathe(bm_brass, uv_brass, collar_prof, segs=20, center=(tx, 0.376, tz), axis_rot=rot_col, cap_bottom=False, cap_top=False)

        # Subtle brass ankle ring accent just above foot ferrule
        p_ank = cubic_bezier(p0, p1, p2, p3, 0.91)
        ank_prof = [
            (0.0076, 0.0),
            (0.0092, 0.003),
            (0.0092, 0.008),
            (0.0074, 0.011),
        ]
        add_lathe(bm_brass, uv_brass, ank_prof, segs=20, center=(p_ank.x, p_ank.y - 0.005, p_ank.z))

        # Record joint point at y ≈ 0.145 for crossed brass stretcher
        p_str = cubic_bezier(p0, p1, p2, p3, 0.62)
        stretcher_joints.append(p_str)

        # Dark nylon floor glide resting strictly flush at Y_gltf = 0.000
        glide_prof = [
            (0.0088, 0.0000),  # flat floor contact flush at Y = 0.000
            (0.0094, 0.0020),
            (0.0094, 0.0080),
            (0.0082, 0.0125),
            (0.0074, 0.0160),  # tucks cleanly into brass leg tip at 0.014
        ]
        add_lathe(bm_glides, uv_glides, glide_prof, segs=20, center=(fx, 0.0, fz), cap_bottom=True, cap_top=True)

    # (c) Slender Crossed Arched Brass Stretcher + Turned Center Medallion
    med_center = mu.Vector((0.0, 0.148, -0.004))
    for pj in stretcher_joints:
        # Gentle upward arch from leg joint to central medallion
        mid = (pj + med_center) * 0.5
        mid.y += 0.009
        sp0 = pj
        sp1 = lerp(pj, mid, 0.65)
        sp2 = lerp(med_center, mid, 0.65)
        sp3 = med_center
        s_pts = [cubic_bezier(sp0, sp1, sp2, sp3, k / 10.0) for k in range(11)]
        s_rads = [lerp(0.0055, 0.0046, k / 10.0) for k in range(11)]
        add_tube(bm_brass, uv_brass, s_pts, s_rads, segs=12)

    # Turned stepped brass center medallion
    med_prof = [
        (0.006, 0.137),
        (0.017, 0.139),
        (0.025, 0.143),
        (0.027, 0.148),
        (0.025, 0.153),
        (0.017, 0.157),
        (0.006, 0.159),
    ]
    add_lathe(bm_brass, uv_brass, med_prof, segs=32, center=(med_center.x, 0.0, med_center.z))

    brass_obj = finalize_mesh("StudyChair_BrassFrame", bm_brass, root, col, mats["brass"], smooth=True)
    glides_obj = finalize_mesh("StudyChair_Glides", bm_glides, root, col, mats["glides"], smooth=True)

    return root, [shell_obj, flutes_obj, seat_obj, welt_obj, brass_obj, glides_obj]


# =============================================================================
# ASSET 2: ROYAL BRASS & FLUTED ALABASTER DESK LAMP
#   Height: 0.450 m | Base radius: 0.078 m | Overhang facing +Z_gltf
#   Bottom flush at Y_gltf = 0.000
# =============================================================================

def build_study_lamp(col, mats):
    root = bpy.data.objects.new("StudyLamp_Root", None)
    col.objects.link(root)

    # -------------------------------------------------------------------------
    # 1. StudyLamp_MarbleBase: Turned Stepped Honed Calacatta Marble Plinth
    # -------------------------------------------------------------------------
    bm_base = bmesh.new()
    uv_base = bm_base.loops.layers.uv.new("UVMap")

    marble_prof = [
        (0.0735, 0.0000),  # flush at Y = 0.000 with delicate shadow undercut
        (0.0760, 0.0022),
        (0.0778, 0.0055),
        (0.0778, 0.0190),
        (0.0760, 0.0220),
        (0.0728, 0.0238),  # crisp architectural step
        (0.0720, 0.0285),
        (0.0695, 0.0315),
        (0.0670, 0.0322),  # honed top deck at y = 0.032 m
    ]
    add_lathe(bm_base, uv_base, marble_prof, segs=64, cap_bottom=True, cap_top=True)
    base_obj = finalize_mesh("StudyLamp_MarbleBase", bm_base, root, col, mats["marble"], smooth=True)

    # -------------------------------------------------------------------------
    # 2. StudyLamp_BrassBody: Stepped Collar, Arched Swan-Neck Stem,
    #    Knurled Rotary Dimmer, Articulated Knuckle, Crown Cap & Finial
    # -------------------------------------------------------------------------
    bm_body = bmesh.new()
    uv_body = bm_body.loops.layers.uv.new("UVMap")

    # Subtle recessed brass plinth trim ring hugging the marble step
    add_beveled_ring(bm_body, uv_body, radius=0.0748, radial_w=0.0026, axial_h=0.0022, bevel=0.0004, segs_ring=64, center=(0.0, 0.0228, 0.0))

    # Stepped brass stem base collar seated cleanly on rear half of marble plinth
    z_stem_base = -0.032
    collar_prof = [
        (0.0305, 0.0315),
        (0.0305, 0.0365),
        (0.0275, 0.0388),
        (0.0218, 0.0410),
        (0.0218, 0.0455),
        (0.0170, 0.0485),
        (0.0132, 0.0535),
        (0.0142, 0.0565),  # crisp torus ring
        (0.0108, 0.0600),
        (0.0078, 0.0640),
    ]
    add_lathe(bm_body, uv_body, collar_prof, segs=40, center=(0.0, 0.0, z_stem_base), cap_bottom=True, cap_top=True)

    # Graceful arched royal swan-neck / C-stem rising to y = 0.443 m & overhanging to z = +0.104 m
    p0 = mu.Vector((0.0, 0.060, z_stem_base))
    p1 = mu.Vector((0.0, 0.285, -0.088))
    p2 = mu.Vector((0.0, 0.480, -0.010))
    p3 = mu.Vector((0.0, 0.402, +0.104))

    # Check apex height & scale slightly so top of stem arch + radius hits y = 0.448..0.450 exactly
    stem_pts = [cubic_bezier(p0, p1, p2, p3, k / 44.0) for k in range(45)]
    max_y = max(p.y for p in stem_pts)
    target_apex = 0.4432  # + tube radius 0.0068 => exact 0.450 m total height!
    y_scale = (target_apex - 0.060) / (max_y - 0.060)
    for p in stem_pts:
        p.y = 0.060 + (p.y - 0.060) * y_scale

    stem_rads = [lerp(0.0074, 0.0062, k / 44.0) for k in range(45)]
    add_tube(bm_body, uv_body, stem_pts, stem_rads, segs=18, closed=False)

    # Decorative turned brass stem accent ring mid-rise
    p_mid = stem_pts[10]
    t_mid = (stem_pts[11] - stem_pts[9]).normalized()
    rot_mid = mu.Vector((0.0, 1.0, 0.0)).rotation_difference(t_mid).to_matrix()
    ring_prof = [
        (0.0072, -0.008),
        (0.0108, -0.004),
        (0.0114, 0.000),
        (0.0108, 0.004),
        (0.0072, 0.008),
    ]
    add_lathe(bm_body, uv_body, ring_prof, segs=24, center=(p_mid.x, p_mid.y, p_mid.z), axis_rot=rot_mid)

    # Shade mount center & forward tilt (10 deg around X so bell bathes blotter in +Z)
    shade_mount = stem_pts[-1]
    tilt_rad = math.radians(10.0)
    # Rotation around X by -tilt_rad tilts local -Y (downward shade opening) toward +Z!
    # Wait: check rotation around X by angle a: y' = y*cos(a) - z*sin(a), z' = y*sin(a) + z*cos(a)
    # For vector (0, -1, 0): y' = -cos(a), z' = -sin(a). To get z' > 0 (+Z), we need a = -tilt_rad!
    rot_shade = mu.Matrix.Rotation(-tilt_rad, 3, "X")
    shade_down = rot_shade @ mu.Vector((0.0, -1.0, 0.0))

    # Articulated brass ball-joint swivel knuckle at top of shade
    add_uv_sphere(bm_body, uv_body, radius=0.0105, center=(shade_mount.x, shade_mount.y, shade_mount.z), segs_u=20, segs_v=14)

    # Turned brass shade crown cap, finial, and inner ribbed socket holder (aligned with shade axis)
    crown_center = shade_mount + shade_down * 0.016
    crown_prof = [
        (0.0125, -0.044),  # internal socket base
        (0.0138, -0.036),
        (0.0125, -0.030),
        (0.0155, -0.018),
        (0.0255, -0.008),  # flared brass collar hugging top of alabaster dome
        (0.0272, -0.002),
        (0.0250, +0.004),
        (0.0180, +0.009),
        (0.0100, +0.014),  # meets swivel knuckle
        (0.0065, +0.018),
    ]
    add_lathe(bm_body, uv_body, crown_prof, segs=36, center=(crown_center.x, crown_center.y, crown_center.z), axis_rot=rot_shade)

    # Knurled brass rotary dimmer knob seated on front deck of marble plinth
    dim_pos = (0.0, 0.0320, +0.044)
    # Bezel washer
    bezel_prof = [
        (0.0155, 0.0000),
        (0.0155, 0.0022),
        (0.0132, 0.0038),
        (0.0115, 0.0038),
    ]
    add_lathe(bm_body, uv_body, bezel_prof, segs=32, center=dim_pos)

    # Knurled cylinder cap (24 delicate axial grip flutes)
    knob_prof = [
        (0.0108, 0.0032),
        (0.0116, 0.0046),
        (0.0116, 0.0138),
        (0.0106, 0.0155),
        (0.0085, 0.0162),
    ]

    def knurl_mod(ip, th, r):
        if ip in (1, 2):
            return r + 0.00055 * math.cos(24.0 * th)
        return r

    add_lathe(bm_body, uv_body, knob_prof, segs=72, center=dim_pos, r_mod_fn=knurl_mod)

    body_obj = finalize_mesh("StudyLamp_BrassBody", bm_body, root, col, mats["brass"], smooth=True)

    # -------------------------------------------------------------------------
    # 3. StudyLamp_AlabasterShade: 24-Flute Hollow Sculpted Alabaster Bell Dome
    #    Opening radius: 0.092 m | Height: 0.135 m
    # -------------------------------------------------------------------------
    bm_shade = bmesh.new()
    uv_shade = bm_shade.loops.layers.uv.new("UVMap")

    shade_h = 0.135
    n_flutes_lamp = 24
    segs_th = n_flutes_lamp * 4  # 96 segments around circumference -> 4 per flute, silky smooth & crisp!
    wall_t = 0.0048

    def shade_base_radius(t):
        """Graceful royal French bell-dome profile: t=0 at top collar -> t=1 at bottom rim."""
        # Top starts at r = 0.024, swells into an elegant convex dome shoulder,
        # then flares gracefully to r = 0.092 at the opening!
        s_dome = math.sin(t * math.pi * 0.5) ** 0.72
        bell_flare = 0.012 * (t ** 2.6)
        return 0.024 + (0.092 - 0.024 - 0.012) * s_dome + bell_flare

    # Build closed thick-walled hollow profile: outer top -> outer bottom -> rounded lip -> inner bottom -> inner top
    prof_rows = []
    n_vert = 22
    # Outer surface descending from y=0 down to y=-shade_h
    for iv in range(n_vert + 1):
        t = iv / n_vert
        y_loc = -t * shade_h
        r_b = shade_base_radius(t)
        # Flutes fade smoothly into the brass collar at top and deepen elegantly down the bell
        f_amp = 0.0038 * smoothstep(0.05, 0.28, t) * (0.72 + 0.28 * t)
        prof_rows.append((y_loc, r_b, f_amp, True))

    # Rounded bottom rim lip (4 steps curving inward)
    r_bot_outer = shade_base_radius(1.0)
    r_bot_mid = r_bot_outer - wall_t * 0.5
    for k in range(1, 5):
        ang = (k / 5.0) * math.pi  # 0 (outer) -> pi (inner)
        y_loc = -shade_h - math.sin(ang) * (wall_t * 0.52)
        r_b = r_bot_mid + math.cos(ang) * (wall_t * 0.5)
        f_amp = 0.0038 * max(0.0, math.cos(ang * 0.5))
        prof_rows.append((y_loc, r_b, f_amp, True))

    # Inner smooth dome surface ascending back up to top collar
    for iv in range(n_vert, -1, -1):
        t = iv / n_vert
        y_loc = -t * shade_h + (0.003 if iv == 0 else 0.0)
        r_b = max(0.014, shade_base_radius(t) - wall_t)
        # Subtle softened inner fluting echo
        f_amp = 0.0008 * smoothstep(0.08, 0.35, t)
        prof_rows.append((y_loc, r_b, f_amp, False))

    shade_rings = []
    for y_loc, r_b, f_amp, is_outer in prof_rows:
        ring = []
        for s in range(segs_th):
            th = (s / segs_th) * math.tau
            # Crisp scalloped vertical flutes (rounded lush ribs + distinct shadow valleys)
            flute = (abs(math.cos(n_flutes_lamp * 0.5 * th)) ** 0.72) if is_outer else (0.5 + 0.5 * math.cos(n_flutes_lamp * th))
            r = r_b + f_amp * (flute - 0.5)
            p = rot_shade @ mu.Vector((r * math.cos(th), y_loc, r * math.sin(th)))
            p += crown_center
            ring.append(bm_shade.verts.new(to_bl(p.x, p.y, p.z)))
        shade_rings.append(ring)

    n_pr = len(shade_rings)
    for ir in range(n_pr):
        r0 = shade_rings[ir]
        r1 = shade_rings[(ir + 1) % n_pr]
        v0 = ir / n_pr
        v1 = (ir + 1) / n_pr
        for s in range(segs_th):
            sn = (s + 1) % segs_th
            u0 = s / segs_th * 2.0
            u1 = (s + 1) / segs_th * 2.0
            f = bm_shade.faces.new([r0[s], r0[sn], r1[sn], r1[s]])
            for loop, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                loop[uv_shade].uv = uv

    shade_obj = finalize_mesh("StudyLamp_AlabasterShade", bm_shade, root, col, mats["alabaster"], smooth=True)

    # -------------------------------------------------------------------------
    # 4. StudyLamp_BulbCore: Warm Glowing Frosted Diffuser Bulb Inside Shade
    # -------------------------------------------------------------------------
    bm_bulb = bmesh.new()
    uv_bulb = bm_bulb.loops.layers.uv.new("UVMap")

    bulb_center = crown_center + shade_down * 0.068
    # Soft teardrop/G45 frosted diffuser profile
    bulb_prof = []
    n_bp = 18
    for k in range(n_bp + 1):
        t = k / n_bp  # 0 (top neck) -> 1 (bottom apex)
        ang = t * math.pi
        if t < 0.28:
            # Tapered glass neck meeting brass socket
            r = lerp(0.0115, 0.0225, smoothstep(0.0, 0.28, t))
            y_l = lerp(+0.028, +0.010, t / 0.28)
        else:
            u_s = (t - 0.28) / 0.72
            phi = lerp(0.32 * math.pi, math.pi, u_s)
            r = max(0.0006, 0.0245 * math.sin(phi))
            y_l = -0.002 + 0.0245 * math.cos(phi)
        bulb_prof.append((r, y_l))
    add_lathe(bm_bulb, uv_bulb, bulb_prof, segs=28, center=(bulb_center.x, bulb_center.y, bulb_center.z), axis_rot=rot_shade)

    bulb_obj = finalize_mesh("StudyLamp_BulbCore", bm_bulb, root, col, mats["bulb"], smooth=True)

    return root, [base_obj, body_obj, shade_obj, bulb_obj]


# =============================================================================
# ASSET 3: ANTIQUE BRASS ARMILLARY GLOBE
#   Height: 0.260 m | Radius: 0.085 m | Bottom flush at Y_gltf = 0.000
# =============================================================================

def build_study_globe(col, mats):
    root = bpy.data.objects.new("StudyGlobe_Root", None)
    col.objects.link(root)

    # -------------------------------------------------------------------------
    # 1. StudyGlobe_MarbleBase: Turned Stepped Travertine / Marble Plinth
    #    r = 0.056 m, h = 0.024 m
    # -------------------------------------------------------------------------
    bm_base = bmesh.new()
    uv_base = bm_base.loops.layers.uv.new("UVMap")

    plinth_prof = [
        (0.0535, 0.0000),  # flush at Y = 0.000
        (0.0560, 0.0020),
        (0.0560, 0.0125),
        (0.0542, 0.0148),
        (0.0505, 0.0165),
        (0.0495, 0.0215),
        (0.0468, 0.0240),  # stepped top at 0.024 m
    ]
    add_lathe(bm_base, uv_base, plinth_prof, segs=56, cap_bottom=True, cap_top=True)
    base_obj = finalize_mesh("StudyGlobe_MarbleBase", bm_base, root, col, mats["marble"], smooth=True)

    # -------------------------------------------------------------------------
    # 2. StudyGlobe_BrassRings: Classical Baluster Stem, Horizon Ring + 4 Curved
    #    Brackets, 3 Interlocking Beveled Armillary Rings, 23.5 deg Axis Spear
    # -------------------------------------------------------------------------
    bm_rings = bmesh.new()
    uv_rings = bm_rings.loops.layers.uv.new("UVMap")

    y_center = 0.166
    c_vec = mu.Vector((0.0, y_center, 0.0))
    tilt_rad = math.radians(23.5)

    # Classical turned brass pedestal stem rising from y = 0.024 to meridian cradle at y = 0.089
    ped_prof = [
        (0.0295, 0.0238),  # wide stepped foot flange on marble plinth
        (0.0295, 0.0278),
        (0.0240, 0.0308),
        (0.0180, 0.0338),
        (0.0102, 0.0385),
        (0.0076, 0.0450),  # slender lower neck
        (0.0138, 0.0535),  # classical baluster urn swell
        (0.0142, 0.0595),
        (0.0092, 0.0665),
        (0.0072, 0.0725),  # upper waist
        (0.0135, 0.0775),  # bracket hub collar
        (0.0145, 0.0825),
        (0.0110, 0.0865),
        (0.0082, 0.0895),  # meridian ring seat
    ]
    add_lathe(bm_rings, uv_rings, ped_prof, segs=36, cap_bottom=True, cap_top=True)

    # Horizontal Equatorial Horizon Ring (outer radius ~0.085 m)
    add_beveled_ring(
        bm_rings,
        uv_rings,
        radius=0.0812,
        radial_w=0.0076,
        axial_h=0.0028,
        bevel=0.0005,
        segs_ring=72,
        center=(0.0, y_center, 0.0),
    )

    # 4 Slender S-Curved Support Brackets from pedestal hub to underside of horizon ring
    # Placed at 45, 135, 225, 315 deg so they frame the vertical Meridian Ring cleanly!
    for deg in (45.0, 135.0, 225.0, 315.0):
        az = math.radians(deg)
        ca, sa = math.cos(az), math.sin(az)
        bp0 = mu.Vector((0.013 * ca, 0.080, 0.013 * sa))
        bp1 = mu.Vector((0.058 * ca, 0.084, 0.058 * sa))
        bp2 = mu.Vector((0.088 * ca, 0.122, 0.088 * sa))
        bp3 = mu.Vector((0.081 * ca, y_center - 0.001, 0.081 * sa))
        b_pts = [cubic_bezier(bp0, bp1, bp2, bp3, k / 18.0) for k in range(19)]
        b_rads = [lerp(0.0026, 0.0020, k / 18.0) for k in range(19)]
        add_tube(bm_rings, uv_rings, b_pts, b_rads, segs=10)

    # Ring 1: Outer Vertical Meridian Ring (lying in XY plane, facing front +Z!)
    rot_meridian = mu.Matrix.Rotation(math.pi * 0.5, 3, "X")
    add_beveled_ring(
        bm_rings,
        uv_rings,
        radius=0.0768,
        radial_w=0.0044,
        axial_h=0.0030,
        bevel=0.0005,
        segs_ring=72,
        center=(0.0, y_center, 0.0),
        rot_mat=rot_meridian,
    )

    # Ring 2: Tilted Equatorial Ring (perpendicular to the 23.5 deg polar axis)
    # Polar axis tilted 23.5 deg toward +X: Rotation around Z by -tilt_rad maps +Y -> (+sin, +cos, 0)!
    rot_axis = mu.Matrix.Rotation(-tilt_rad, 3, "Z")
    add_beveled_ring(
        bm_rings,
        uv_rings,
        radius=0.0722,
        radial_w=0.0038,
        axial_h=0.0026,
        bevel=0.00045,
        segs_ring=72,
        center=(0.0, y_center, 0.0),
        rot_mat=rot_axis,
    )

    # Ring 3: Interlocking Ecliptic / Zodiac Band (tilted opposite +23.5 deg relative to equator + slight yaw)
    rot_ecliptic = rot_axis @ mu.Matrix.Rotation(math.radians(32.0), 3, "Y") @ mu.Matrix.Rotation(math.radians(23.5), 3, "X")
    add_beveled_ring(
        bm_rings,
        uv_rings,
        radius=0.0744,
        radial_w=0.0024,
        axial_h=0.0058,
        bevel=0.00045,
        segs_ring=72,
        center=(0.0, y_center, 0.0),
        rot_mat=rot_ecliptic,
    )

    # Diagonal Polar Axis Arrow Spear passing through meridian poles & globe center
    # Total north tip height: 0.166 + 0.1024 * cos(23.5 deg) = 0.2599 m ≈ 0.260 m!
    spear_prof = [
        # South feathered tail tip (s = -0.095)
        (0.0008, -0.0950),
        (0.0046, -0.0900),
        (0.0030, -0.0850),
        (0.0048, -0.0815),
        (0.0022, -0.0790),
        # South meridian polar boss (s = -0.0768)
        (0.0046, -0.0785),
        (0.0046, -0.0750),
        (0.0020, -0.0742),
        # South globe polar cap (s = -0.062)
        (0.0020, -0.0645),
        (0.0058, -0.0630),
        (0.0058, -0.0600),
        # Inner shaft through globe
        (0.0018, -0.0580),
        (0.0018, +0.0580),
        # North globe polar cap (s = +0.062)
        (0.0058, +0.0600),
        (0.0058, +0.0630),
        (0.0020, +0.0645),
        # North meridian polar boss (s = +0.0768)
        (0.0020, +0.0742),
        (0.0048, +0.0750),
        (0.0048, +0.0788),
        # Sculpted royal spearhead finial up to s = +0.1024 (Y = 0.2600 m)
        (0.0022, +0.0805),
        (0.0056, +0.0855),
        (0.0062, +0.0875),
        (0.0038, +0.0925),
        (0.0014, +0.0990),
        (0.0002, +0.1024),
    ]
    add_lathe(bm_rings, uv_rings, spear_prof, segs=20, center=(0.0, y_center, 0.0), axis_rot=rot_axis)

    # 2 sculpted flat brass arrow fletching fins on the south tail for classic armillary flair
    for fin_ang in (0.0, math.pi * 0.5):
        fin_rot = rot_axis @ mu.Matrix.Rotation(fin_ang, 3, "Y")
        # Thin diamond feather fin
        t_f = 0.0007
        fin_pts_2d = [
            (-0.0095, -0.0960),
            (-0.0015, -0.0915),
            (-0.0015, -0.0805),
            (-0.0085, -0.0835),
        ]
        for sgn_x in (-1.0, 1.0):
            f_front = []
            f_back = []
            for fx, fy in fin_pts_2d:
                p_f = fin_rot @ mu.Vector((fx * sgn_x, fy, +t_f)) + c_vec
                p_b = fin_rot @ mu.Vector((fx * sgn_x, fy, -t_f)) + c_vec
                f_front.append(bm_rings.verts.new(to_bl(p_f.x, p_f.y, p_f.z)))
                f_back.append(bm_rings.verts.new(to_bl(p_b.x, p_b.y, p_b.z)))
            bm_rings.faces.new(f_front)
            bm_rings.faces.new(list(reversed(f_back)))
            for k in range(4):
                kn = (k + 1) % 4
                bm_rings.faces.new([f_front[k], f_front[kn], f_back[kn], f_back[k]])

    rings_obj = finalize_mesh("StudyGlobe_BrassRings", bm_rings, root, col, mats["brass"], smooth=True)

    # -------------------------------------------------------------------------
    # 3. StudyGlobe_Sphere: Warm Antique-Parchment Satin Celestial/World Sphere
    #    r = 0.062 m suspended on the 23.5 deg tilted axis
    # -------------------------------------------------------------------------
    bm_sphere = bmesh.new()
    uv_sphere = bm_sphere.loops.layers.uv.new("UVMap")
    add_uv_sphere(
        bm_sphere,
        uv_sphere,
        radius=0.062,
        center=(0.0, y_center, 0.0),
        rot_mat=rot_axis,
        segs_u=48,
        segs_v=32,
    )
    sphere_obj = finalize_mesh("StudyGlobe_Sphere", bm_sphere, root, col, mats["parchment"], smooth=True)

    return root, [base_obj, rings_obj, sphere_obj]


# =============================================================================
# ASSET 4: MINIATURE ROYAL BRASS TABLETOP TELESCOPE
#   Height: 0.230 m | Length: 0.240 m | Pointing gently up (+18 deg) toward +Z
#   Bottom flush at Y_gltf = 0.000
# =============================================================================

def build_study_telescope(col, mats):
    root = bpy.data.objects.new("StudyTelescope_Root", None)
    col.objects.link(root)

    bm_brass = bmesh.new()
    uv_brass = bm_brass.loops.layers.uv.new("UVMap")
    bm_walnut = bmesh.new()
    uv_walnut = bm_walnut.loops.layers.uv.new("UVMap")
    bm_lens = bmesh.new()
    uv_lens = bm_lens.loops.layers.uv.new("UVMap")

    # Optical axis pivot & orientation:
    # Lathe local +Y axis -> optical forward vector pointing up +18 deg toward +Z!
    # Check Rotation around X by +(90 - 18) = +72 deg:
    # local (0, 1, 0) -> (0, cos(72), sin(72)) = (0, +0.3090, +0.9511)!
    # local (0, 0, 1) -> (0, -sin(72), cos(72)) -> so local -Z is optical up!
    piv = mu.Vector((0.0, 0.163, -0.004))
    elev_deg = 18.0
    rot_opt = mu.Matrix.Rotation(math.radians(90.0 - elev_deg), 3, "X")
    opt_fwd = rot_opt @ mu.Vector((0.0, 1.0, 0.0))
    opt_up = rot_opt @ mu.Vector((0.0, 0.0, -1.0))
    opt_right = mu.Vector((1.0, 0.0, 0.0))

    # -------------------------------------------------------------------------
    # 1. Stepped Multi-Draw Tapered Brass Optical Tube (local Y = s along axis)
    #    Front dew shield rim at s = +0.130, rear eyepiece at s = -0.118
    # -------------------------------------------------------------------------
    tube_prof = [
        # Recessed rear ocular cup opening (s = -0.118)
        (0.0068, -0.1140),
        (0.0085, -0.1178),
        (0.0138, -0.1178),
        (0.0150, -0.1155),
        (0.0150, -0.1105),
        (0.0128, -0.1065),
        # Second (rear) draw tube
        (0.0128, -0.0750),
        # Knurled draw-stop collar #2
        (0.0168, -0.0738),
        (0.0176, -0.0715),
        (0.0176, -0.0680),
        (0.0164, -0.0668),
        # First draw tube
        (0.0164, -0.0250),
        # Beveled rear barrel reducer collar
        (0.0218, -0.0232),
        (0.0234, -0.0205),
        (0.0234, -0.0155),
        (0.0222, -0.0140),
        # Main inner brass barrel under walnut sleeve
        (0.0206, -0.0135),
        (0.0206, +0.0830),
        # Heavy front beveled objective collar
        (0.0232, +0.0838),
        (0.0252, +0.0865),
        (0.0252, +0.0930),
        (0.0242, +0.0948),
        # Flared objective dew shield extending to s = +0.130
        (0.0244, +0.1275),
        (0.0254, +0.1292),  # rolled front brass lip
        (0.0246, +0.1305),
        (0.0222, +0.1305),
        (0.0214, +0.1288),
        # Hollow interior bore back to recessed objective lens seat (s = +0.114)
        (0.0212, +0.1130),
        (0.0195, +0.1120),
    ]

    def draw_knurl(ip, th, r):
        if ip in (8, 9):  # knurled draw-stop collar
            return r + 0.00045 * math.cos(32.0 * th)
        return r

    add_lathe(
        bm_brass,
        uv_brass,
        tube_prof,
        segs=48,
        center=(piv.x, piv.y, piv.z),
        axis_rot=rot_opt,
        cap_bottom=False,
        cap_top=False,
        r_mod_fn=draw_knurl,
    )

    # Central brass pivot saddle clamping ring wrapping over walnut barrel at s = -0.008 .. +0.008
    saddle_prof = [
        (0.0220, -0.0090),
        (0.0242, -0.0075),
        (0.0245, -0.0045),
        (0.0240, 0.0000),
        (0.0245, +0.0045),
        (0.0242, +0.0075),
        (0.0220, +0.0090),
    ]
    add_lathe(bm_brass, uv_brass, saddle_prof, segs=40, center=(piv.x, piv.y, piv.z), axis_rot=rot_opt, cap_bottom=False, cap_top=False)

    # Focus rack-and-pinion thumbwheels beneath rear draw tube (s = -0.072)
    foc_center = piv + opt_fwd * (-0.070) - opt_up * 0.0175
    rot_x_axis = mu.Matrix.Rotation(math.pi * 0.5, 3, "Z")  # maps local Y -> +X
    foc_shaft_prof = [
        (0.0062, -0.0175),
        (0.0068, -0.0165),
        (0.0068, -0.0135),
        (0.0060, -0.0125),
        (0.0022, -0.0120),
        (0.0022, +0.0120),
        (0.0060, +0.0125),
        (0.0068, +0.0135),
        (0.0068, +0.0165),
        (0.0062, +0.0175),
    ]
    add_lathe(bm_brass, uv_brass, foc_shaft_prof, segs=24, center=(foc_center.x, foc_center.y, foc_center.z), axis_rot=rot_x_axis)

    # -------------------------------------------------------------------------
    # 2. Tiny Side Finder Scope + 2 Brass Saddle Brackets
    # -------------------------------------------------------------------------
    f_off = opt_right * 0.0245 + opt_up * 0.0225
    f_orig = piv + f_off
    finder_prof = [
        (0.0038, -0.008),
        (0.0056, -0.008),
        (0.0058, -0.003),
        (0.0048, +0.001),
        (0.0052, +0.056),
        (0.0074, +0.059),
        (0.0076, +0.070),
        (0.0064, +0.070),
        (0.0062, +0.064),
    ]
    add_lathe(bm_brass, uv_brass, finder_prof, segs=24, center=(f_orig.x, f_orig.y, f_orig.z), axis_rot=rot_opt, cap_bottom=True, cap_top=False)

    # 2 Delicate Brass Finder Mount Posts & Rings at s = +0.014 and s = +0.048
    for s_post in (+0.014, +0.048):
        p_main = piv + opt_fwd * s_post + f_off.normalized() * 0.0205
        p_find = piv + opt_fwd * s_post + f_off
        add_tube(bm_brass, uv_brass, [p_main, p_find], 0.0022, segs=10)
        # Small finder ring
        add_beveled_ring(
            bm_brass,
            uv_brass,
            radius=0.0062,
            radial_w=0.0018,
            axial_h=0.0035,
            bevel=0.0003,
            segs_ring=20,
            center=(p_find.x, p_find.y, p_find.z),
            rot_mat=rot_opt,
        )

    # -------------------------------------------------------------------------
    # 3. Walnut Barrel Handgrip Sleeve (StudyTelescope_WalnutBarrel)
    # -------------------------------------------------------------------------
    walnut_barrel_prof = [
        (0.0208, -0.0138),
        (0.0226, -0.0120),
        (0.0228, +0.0350),  # subtle ergonomic crown
        (0.0226, +0.0815),
        (0.0208, +0.0835),
    ]
    add_lathe(bm_walnut, uv_walnut, walnut_barrel_prof, segs=44, center=(piv.x, piv.y, piv.z), axis_rot=rot_opt, cap_bottom=False, cap_top=False)

    # -------------------------------------------------------------------------
    # 4. Central Brass Pivot Yoke, Azimuth Stem & 3-Leg Folding Tripod
    # -------------------------------------------------------------------------
    # U-shaped curved altitude fork yoke cradling the central saddle ring
    yoke_pts = [
        mu.Vector((-0.0275, piv.y, piv.z)),
        mu.Vector((-0.0285, piv.y - 0.016, piv.z)),
        mu.Vector((-0.0230, piv.y - 0.028, piv.z)),
        mu.Vector((0.0, piv.y - 0.033, piv.z)),
        mu.Vector((+0.0230, piv.y - 0.028, piv.z)),
        mu.Vector((+0.0285, piv.y - 0.016, piv.z)),
        mu.Vector((+0.0275, piv.y, piv.z)),
    ]
    yoke_prof = [
        (0.0032, -0.0042),
        (0.0038, -0.0032),
        (0.0038, +0.0032),
        (0.0032, +0.0042),
        (-0.0032, +0.0042),
        (-0.0038, +0.0032),
        (-0.0038, -0.0032),
        (-0.0032, -0.0042),
    ]
    add_tube(bm_brass, uv_brass, yoke_pts, 1.0, closed=False, profile_pts=yoke_prof)

    # Side altitude trunnions & knurled tension knobs on left/right of yoke
    trun_prof = [
        (0.0060, -0.0365),
        (0.0068, -0.0355),
        (0.0068, -0.0320),
        (0.0055, -0.0310),
        (0.0036, -0.0300),
        (0.0036, -0.0220),
    ]
    add_lathe(bm_brass, uv_brass, trun_prof, segs=20, center=(piv.x, piv.y, piv.z), axis_rot=rot_x_axis)
    trun_prof_r = [(r, -y) for (r, y) in reversed(trun_prof)]
    add_lathe(bm_brass, uv_brass, trun_prof_r, segs=20, center=(piv.x, piv.y, piv.z), axis_rot=rot_x_axis)

    # Turned brass azimuth column & tripod crown hub (y = 0.108 .. 0.132)
    hub_prof = [
        (0.0075, 0.1070),
        (0.0138, 0.1110),
        (0.0155, 0.1155),
        (0.0155, 0.1225),
        (0.0120, 0.1255),
        (0.0072, 0.1285),
        (0.0085, 0.1315),
    ]
    add_lathe(bm_brass, uv_brass, hub_prof, segs=32, center=(0.0, 0.0, piv.z), cap_bottom=True, cap_top=True)

    # 3 Slender Folding Brass/Walnut Tripod Legs + Center Stabilizer Spider
    # Azimuths: 180 deg (rear -Z), +56 deg (front-right), -56 deg (front-left)
    spider_y = 0.049
    spider_c = mu.Vector((0.0, spider_y, piv.z))
    spider_prof = [
        (0.0065, spider_y - 0.0035),
        (0.0086, spider_y - 0.0020),
        (0.0086, spider_y + 0.0020),
        (0.0065, spider_y + 0.0035),
    ]
    add_lathe(bm_brass, uv_brass, spider_prof, segs=24, center=(0.0, 0.0, piv.z))

    for deg in (180.0, 56.0, -56.0):
        az = math.radians(deg)
        sa, ca = math.sin(az), math.cos(az)
        # Direction in XZ where 0 deg = +Z, 180 deg = -Z
        p_top = mu.Vector((0.0135 * sa, 0.117, piv.z + 0.0135 * ca))
        p_foot = mu.Vector((0.0780 * sa, 0.0050, piv.z + 0.0780 * ca))
        leg_vec = p_foot - p_top
        leg_len = leg_vec.length
        leg_dir = leg_vec.normalized()
        rot_leg = mu.Vector((0.0, 1.0, 0.0)).rotation_difference(leg_dir).to_matrix()

        # Upper brass hinge collar (t = 0.00 .. 0.10)
        up_collar = [
            (0.0046, 0.000),
            (0.0052, 0.006),
            (0.0050, 0.014),
            (0.0042, 0.016),
        ]
        add_lathe(bm_brass, uv_brass, up_collar, segs=16, center=(p_top.x, p_top.y, p_top.z), axis_rot=rot_leg)

        # Dark walnut upper leg sleeve (t = 0.10 .. 0.56) -> StudyTelescope_WalnutBarrel
        w_s0 = leg_len * 0.10
        w_s1 = leg_len * 0.56
        walnut_leg_prof = [
            (0.0042, w_s0),
            (0.0048, w_s0 + 0.003),
            (0.0041, w_s1 - 0.003),
            (0.0036, w_s1),
        ]
        add_lathe(bm_walnut, uv_walnut, walnut_leg_prof, segs=16, center=(p_top.x, p_top.y, p_top.z), axis_rot=rot_leg)

        # Mid-leg brass clamping collar + lower slender tapered brass leg (t = 0.56 .. 0.96)
        lower_leg_prof = [
            (0.0044, w_s1 - 0.001),
            (0.0048, w_s1 + 0.003),
            (0.0048, w_s1 + 0.008),
            (0.0034, w_s1 + 0.010),
            (0.0026, leg_len - 0.002),
        ]
        add_lathe(bm_brass, uv_brass, lower_leg_prof, segs=16, center=(p_top.x, p_top.y, p_top.z), axis_rot=rot_leg)

        # Turned brass foot ferrule pad resting strictly flush at Y_gltf = 0.000!
        fx, fz = p_foot.x, p_foot.z
        foot_prof = [
            (0.0040, 0.0000),  # flush at Y = 0.000
            (0.0048, 0.0014),
            (0.0046, 0.0042),
            (0.0034, 0.0072),
            (0.0027, 0.0088),
        ]
        add_lathe(bm_brass, uv_brass, foot_prof, segs=18, center=(fx, 0.0, fz), cap_bottom=True, cap_top=True)

        # Slender folding brass spreader strut from leg mid-collar to center spider
        p_mid_leg = p_top + leg_dir * (w_s1 + 0.005)
        add_tube(bm_brass, uv_brass, [spider_c, p_mid_leg], 0.0017, segs=10)

    # -------------------------------------------------------------------------
    # 5. StudyTelescope_Lens: Deep Coated Convex Optical Glass Lenses
    # -------------------------------------------------------------------------
    # Main front objective lens recessed inside dew shield at s = +0.114
    lens_prof = []
    for k in range(11):
        t = k / 10.0  # 0 (edge) -> 1 (convex front center)
        r = 0.0214 * (1.0 - t)
        bulge = 0.0028 * math.sqrt(max(0.0, 1.0 - (1.0 - t) ** 2))
        lens_prof.append((max(0.0002, r), 0.1135 + bulge))
    # Back flat-ish side of lens
    lens_prof.insert(0, (0.0214, 0.1115))
    add_lathe(bm_lens, uv_lens, lens_prof, segs=36, center=(piv.x, piv.y, piv.z), axis_rot=rot_opt, cap_bottom=True, cap_top=False)

    # Finder scope front glass lens
    flens_prof = [
        (0.0063, 0.0640),
        (0.0063, 0.0652),
        (0.0035, 0.0662),
        (0.0002, 0.0666),
    ]
    add_lathe(bm_lens, uv_lens, flens_prof, segs=20, center=(f_orig.x, f_orig.y, f_orig.z), axis_rot=rot_opt, cap_bottom=True, cap_top=False)

    # Rear eyepiece ocular glass lens
    elens_prof = [
        (0.0068, -0.1120),
        (0.0068, -0.1136),
        (0.0035, -0.1144),
        (0.0002, -0.1146),
    ]
    add_lathe(bm_lens, uv_lens, elens_prof, segs=20, center=(piv.x, piv.y, piv.z), axis_rot=rot_opt, cap_bottom=True, cap_top=False)

    brass_obj = finalize_mesh("StudyTelescope_BrassParts", bm_brass, root, col, mats["brass"], smooth=True)
    walnut_obj = finalize_mesh("StudyTelescope_WalnutBarrel", bm_walnut, root, col, mats["walnut"], smooth=True)
    lens_obj = finalize_mesh("StudyTelescope_Lens", bm_lens, root, col, mats["lens"], smooth=True)

    return root, [brass_obj, walnut_obj, lens_obj]


# =============================================================================
# Verification & Reporting
# =============================================================================

def verify_and_report(assemblies):
    """Verify finite vertices, flush bottom min.y ≈ 0.000, and report tris & glTF bboxes."""
    print("\n" + "=" * 78)
    print("KIDS STUDY HERO ASSETS — VERIFICATION & GLTF Y-UP BOUNDING BOXES")
    print("=" * 78)
    grand_tris = 0
    grand_verts = 0

    for root, meshes in assemblies:
        r_min = mu.Vector((1e9, 1e9, 1e9))
        r_max = mu.Vector((-1e9, -1e9, -1e9))
        r_tris = 0
        r_verts = 0
        for obj in meshes:
            me = obj.data
            me.calc_loop_triangles()
            n_t = len(me.loop_triangles)
            n_v = len(me.vertices)
            r_tris += n_t
            r_verts += n_v
            grand_tris += n_t
            grand_verts += n_v

            m_min = mu.Vector((1e9, 1e9, 1e9))
            m_max = mu.Vector((-1e9, -1e9, -1e9))
            for v in me.vertices:
                g = bl_to_gltf(v.co)
                if not (math.isfinite(g.x) and math.isfinite(g.y) and math.isfinite(g.z)):
                    raise RuntimeError(f"Non-finite vertex in {obj.name}: {g}")
                for i in range(3):
                    if g[i] < m_min[i]:
                        m_min[i] = g[i]
                    if g[i] > m_max[i]:
                        m_max[i] = g[i]
            for i in range(3):
                r_min[i] = min(r_min[i], m_min[i])
                r_max[i] = max(r_max[i], m_max[i])

            print(
                f"    {obj.name:28s}: {n_v:6,d} verts | {n_t:6,d} tris | "
                f"Y=[{m_min.y:+.4f}, {m_max.y:+.4f}]"
            )

        sz = r_max - r_min
        print(
            f"  [{root.name}] TOTAL: {r_verts:6,d} verts, {r_tris:6,d} tris\n"
            f"    BBox glTF (m): X=[{r_min.x:+.4f}, {r_max.x:+.4f}] (W={sz.x:.4f}) | "
            f"Y=[{r_min.y:+.4f}, {r_max.y:+.4f}] (H={sz.y:.4f}) | "
            f"Z=[{r_min.z:+.4f}, {r_max.z:+.4f}] (D={sz.z:.4f})"
        )
        if abs(r_min.y) > 0.0015:
            raise RuntimeError(f"{root.name} bottom min.y = {r_min.y:.5f} is not flush at 0.000!")

    print("-" * 78)
    print(f"  GRAND TOTAL: {grand_verts:,d} verts | {grand_tris:,d} tris")
    print("=" * 78 + "\n")


# =============================================================================
# Cycles Studio Lineup Proof Render (1024x576, 32 samples, Metal GPU)
# =============================================================================

def render_studio_proof(assemblies):
    PROOF_PNG.parent.mkdir(parents=True, exist_ok=True)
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

    scene.cycles.samples = 32
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 576
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"

    # Arrange the 4 hero assemblies in an attractive gallery lineup (in Blender Z-up coords)
    # Remember: glTF (x, y_up, z_front) -> Blender (x, -z_front, y_up)
    # Rotate each slightly so 3/4 sculptural profiles, flutes, swan-neck, armillary rings, & tripod sing!
    lineup = {
        "StudyChair_Root": (to_bl(-0.56, 0.0, 0.00), math.radians(-26.0)),
        "StudyLamp_Root": (to_bl(+0.06, 0.0, +0.08), math.radians(-42.0)),
        "StudyGlobe_Root": (to_bl(+0.40, 0.0, +0.16), math.radians(16.0)),
        "StudyTelescope_Root": (to_bl(+0.70, 0.0, +0.14), math.radians(-42.0)),
    }
    for root, _ in assemblies:
        pos, yaw = lineup[root.name]
        root.location = pos
        root.rotation_euler = (0.0, 0.0, yaw)

    # Seamless curved architectural studio sweep backdrop
    bm_sweep = bmesh.new()
    uv_sw = bm_sweep.loops.layers.uv.new("UVMap")
    sweep_prof = []
    # Floor from z_front = +2.5 to -0.8, then curved cove up to y = 2.4
    for zf in (2.5, 1.0, 0.0, -0.55):
        sweep_prof.append((0.0, zf))
    for k in range(1, 13):
        ang = (k / 12.0) * (math.pi * 0.5)
        r_cove = 0.65
        sweep_prof.append((r_cove * (1.0 - math.cos(ang)), -0.55 - r_cove * math.sin(ang)))
    sweep_prof.append((2.4, -1.20))

    cols = []
    for x in (-3.2, 3.2):
        col_v = [bm_sweep.verts.new(to_bl(x, y, zf)) for (y, zf) in sweep_prof]
        cols.append(col_v)
    for k in range(len(sweep_prof) - 1):
        f = bm_sweep.faces.new([cols[0][k], cols[1][k], cols[1][k + 1], cols[0][k + 1]])
        for loop in f.loops:
            loop[uv_sw].uv = (0.5, 0.5)
    sweep_mat = bpy.data.materials.new("StudioSweep")
    sweep_mat.use_nodes = True
    bsdf = sweep_mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.28, 0.25, 0.22, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.68
    finalize_mesh("Studio_Sweep", bm_sweep, None, scene.collection, sweep_mat, smooth=True)

    # Warm gallery ambient world
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.52, 0.49, 0.45, 1.0)
        bg.inputs["Strength"].default_value = 0.28

    # Sculptural 3-point studio lighting (warm key, cool soft fill, crisp rim)
    def add_area(name, loc_gltf, tgt_gltf, energy, size_x, size_y, color):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.shape = "RECTANGLE"
        ld.energy = energy
        ld.size = size_x
        ld.size_y = size_y
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        scene.collection.objects.link(lo)
        p = to_bl(*loc_gltf)
        t = to_bl(*tgt_gltf)
        lo.location = p
        lo.rotation_euler = (t - p).to_track_quat("-Z", "Y").to_euler()

    add_area("KeyLight", (-1.95, 1.85, 1.35), (0.05, 0.36, 0.05), 245.0, 1.2, 1.1, (1.0, 0.94, 0.85))
    add_area("FillLight", (2.15, 1.20, 1.85), (0.05, 0.32, 0.05), 72.0, 1.8, 1.4, (0.85, 0.90, 1.0))
    add_area("RimLight", (0.25, 1.65, -1.55), (0.05, 0.38, 0.05), 165.0, 2.2, 0.8, (1.0, 0.96, 0.90))

    # Warm internal practical point light inside the alabaster shade so the 24 flutes glow!
    pt_d = bpy.data.lights.new("LampPractical", type="POINT")
    pt_d.energy = 12.0
    pt_d.shadow_soft_size = 0.025
    pt_d.color = (1.0, 0.82, 0.56)
    pt_o = bpy.data.objects.new("LampPractical", pt_d)
    scene.collection.objects.link(pt_o)
    # Place inside the positioned lamp's shade
    lamp_root = next(r for r, _ in assemblies if r.name == "StudyLamp_Root")
    bulb_local = to_bl(0.0, 0.315, 0.115)
    pt_o.location = lamp_root.matrix_world @ bulb_local

    # Camera framed cleanly across the entire lineup with full chair & all 3 desktop heroes visible
    cam_d = bpy.data.cameras.new("StudioCam")
    cam_d.lens = 48.0
    cam_o = bpy.data.objects.new("StudioCam", cam_d)
    scene.collection.objects.link(cam_o)
    scene.camera = cam_o

    cam_pos = to_bl(0.10, 0.72, 2.68)
    cam_tgt = to_bl(0.02, 0.39, 0.04)
    cam_o.location = cam_pos
    cam_o.rotation_euler = (cam_tgt - cam_pos).to_track_quat("-Z", "Y").to_euler()

    bpy.context.view_layer.update()
    # Recompute practical light world pos after view_layer update
    pt_o.location = lamp_root.matrix_world @ bulb_local

    scene.render.filepath = str(PROOF_PNG)
    bpy.ops.render.render(write_still=True)
    print(f"Rendered Cycles studio proof: {PROOF_PNG}")


# =============================================================================
# Main Entrypoint
# =============================================================================

def main():
    clear_scene()
    col = bpy.context.scene.collection
    mats = make_pbr_materials()

    assemblies = [
        build_study_chair(col, mats),
        build_study_lamp(col, mats),
        build_study_globe(col, mats),
        build_study_telescope(col, mats),
    ]

    verify_and_report(assemblies)

    # Export GLB while all 4 root assemblies sit cleanly at local origin (0, 0, 0)
    OUT_GLB.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for root, meshes in assemblies:
        root.select_set(True)
        for m in meshes:
            m.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=str(OUT_GLB),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_apply=True,
    )
    print(f"Exported GLB: {OUT_GLB} ({OUT_GLB.stat().st_size:,d} bytes)")

    # Offset assemblies into a studio gallery lineup & render Cycles proof PNG
    render_studio_proof(assemblies)


if __name__ == "__main__":
    main()
