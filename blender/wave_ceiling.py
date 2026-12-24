"""Build a high-detail architectural 3D multi-layered gypsum wave false ceiling
in Blender 4.5 LTS, bake real Cycles path-traced 2700K indirect cove lighting
and crevice Ambient Occlusion, and export src/textures/wave-ceiling.glb.

Coordinate convention:
- Blender (X east, Y north = -Z_three, Z up) -> glTF/Three.js (X east, Y up, Z south).
- Master Bedroom footprint: X in [0.00, 4.50], Z_three in [0.00, 6.10] (Y_b in [-6.10, 0.00]).
- Zero coplanar faces: every tier has distinct physical Z_b elevation with >= 1.5 cm clearance.
"""
import math
import os
from pathlib import Path
import bpy
import bmesh
import mathutils as mu
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
OUT_GLB = ROOT / "src" / "textures" / "wave-ceiling.glb"
OUT_COVE = ROOT / "src" / "textures" / "daylight" / "wave-ceiling-cove.jpg"
OUT_AO = ROOT / "src" / "textures" / "daylight" / "wave-ceiling-ao.jpg"

# Room & recessed aperture dimensions (Three.js world metres)
ROOM_W = 4.50
ROOM_L = 6.10
AP_X0, AP_X1 = 0.24, 4.26   # 4.02 m recessed architectural aperture width
AP_Z0, AP_Z1 = 0.52, 5.66   # 5.14 m recessed aperture length (clears North curtain pelmet at Z=0.445!)

# Distinct non-overlapping vertical elevations (Y_three / Z_blender)
Y_FRAME = 3.220  # Continuous outer perimeter plaster bulkhead (lowest layer around all 4 walls)
Y_A     = 3.255  # Layer A: West sculpted wave soffit with smooth frameless teardrop cutout (+3.5 cm)
Y_D     = 3.275  # Layer D: Far-East brass-edged sweeping wave framing Onyx wall (+5.5 cm)
Y_B     = 3.350  # Layer B: 1st cascading brass-edged sweeping S-wave (+9.5 cm above A)
Y_TD    = 3.410  # Teardrop smooth recessed upper ceiling (+15.5 cm above A)
Y_C     = 3.445  # Layer C: 2nd cascading brass-edged sweeping S-wave (+9.5 cm above B)
Y_TOP   = 3.545  # Highest structural upper ceiling inside East wave channel (+10 cm above C)

SAMPLES = 120

def v3(x, z_three, y_up):
    """Convert Three.js (x, z, y) -> Blender (x, -z, y)."""
    return mu.Vector((x, -z_three, y_up))

# Sweeping non-parallel organic S-wave curves across Z in [AP_Z0 - 0.04, AP_Z1 + 0.04]
# (Tucked 4 cm smoothly behind the continuous outer perimeter bulkhead at North & South!)
W_Z0 = AP_Z0 - 0.05
W_Z1 = AP_Z1 + 0.05

def z_at(t):
    return W_Z0 + t * (W_Z1 - W_Z0)

def x_wave1(t):
    return 1.88 + 0.41 * math.sin(math.pi * 2 * t - 0.18) - 0.07 * math.cos(math.pi * t)

def x_wave2(t):
    return 2.58 + 0.43 * math.sin(math.pi * 2 * t + 0.08) - 0.05 * math.cos(math.pi * t)

def x_wave3(t):
    return 3.28 + 0.41 * math.sin(math.pi * 2 * t + 0.34) + 0.04 * math.cos(math.pi * t)

def x_wave4(t):
    # Sweeping East wave edge framing the backlit Onyx Wave wall
    return 3.84 + 0.21 * math.sin(math.pi * 2 * t + 0.70) - 0.05 * math.cos(math.pi * t)

def catmull_rom_closed(ctrl, n):
    """Sample n evenly-parameterized points along a closed centripetal Catmull-Rom spline in 2D."""
    m = len(ctrl)
    pts = []
    segs_per = max(4, n // m)
    for i in range(m):
        p0 = np.array(ctrl[(i - 1) % m], dtype=float)
        p1 = np.array(ctrl[i], dtype=float)
        p2 = np.array(ctrl[(i + 1) % m], dtype=float)
        p3 = np.array(ctrl[(i + 2) % m], dtype=float)
        for j in range(segs_per):
            u = j / segs_per
            u2, u3 = u * u, u * u * u
            # Standard Catmull-Rom with tension 0.5
            p = 0.5 * (
                (2.0 * p1)
                + (-p0 + p2) * u
                + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * u2
                + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * u3
            )
            pts.append((float(p[0]), float(p[1])))
    return pts

def sample_teardrop():
    ctrl = [
        (0.98, 1.00),  # North apex
        (1.44, 1.18),  # NE rounded shoulder
        (1.72, 1.68),  # Wide East lobe belly
        (1.66, 2.28),  # Mid-East swell
        (1.36, 2.88),  # Graceful waist following xWave1
        (1.08, 3.58),  # Narrowing lower-East curve
        (1.04, 4.32),  # Lower-East curve
        (1.06, 4.92),  # South tail East turn
        (0.82, 5.16),  # Rounded South tail tip
        (0.56, 4.92),  # South tail West turn
        (0.47, 4.15),  # Smooth West flank
        (0.46, 3.10),  # Mid-West flank
        (0.46, 2.04),  # Upper-West flank
        (0.56, 1.28),  # NW rounded shoulder
    ]
    return catmull_rom_closed(ctrl, 112)

def signed_area_2d(pts):
    a = 0.0
    n = len(pts)
    for i in range(n):
        x0, z0 = pts[i]
        x1, z1 = pts[(i + 1) % n]
        a += x0 * z1 - x1 * z0
    return 0.5 * a

def curve_normals(pts, closed=False, outward_sign=1.0):
    """Compute unit normals in (x, z) plane. For open curves running +z, +1 points +x (East)."""
    n = len(pts)
    if closed:
        ccw = 1.0 if signed_area_2d(pts) >= 0 else -1.0
        sign = ccw * outward_sign
    else:
        sign = outward_sign
    norms = []
    for i in range(n):
        p0 = pts[(i - 1) % n] if closed else pts[max(0, i - 1)]
        p1 = pts[(i + 1) % n] if closed else pts[min(n - 1, i + 1)]
        tx, tz = p1[0] - p0[0], p1[1] - p0[1]
        ln = math.hypot(tx, tz) or 1.0
        norms.append(((tz / ln) * sign, (-tx / ln) * sign))
    return norms

# Reset Blender scene cleanly
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# Materials (named cleanly so Three.js binds real scanned PBR materials + Cycles lightmaps)
def make_mat(name, color, rough=0.88, metal=0.0, emit=0.0, emit_col=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emit > 0:
        bsdf.inputs["Emission Color"].default_value = (*(emit_col or color), 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit
    return m

mat_plaster = make_mat("Ceiling_Plaster", (0.86, 0.82, 0.77), rough=0.90)
mat_brass   = make_mat("Ceiling_Brass",   (0.76, 0.56, 0.30), rough=0.30, metal=0.88)
mat_bronze  = make_mat("Ceiling_Bronze",  (0.08, 0.07, 0.06), rough=0.45, metal=0.72)
mat_led     = make_mat("Ceiling_LED",     (1.00, 0.76, 0.42), rough=0.25, emit=28.0, emit_col=(1.00, 0.70, 0.34))
mat_lens    = make_mat("Ceiling_Lens",    (1.00, 0.88, 0.68), rough=0.15, emit=10.0, emit_col=(1.00, 0.85, 0.58))
mat_blocker = make_mat("Ceiling_Blocker", (0.82, 0.78, 0.73), rough=0.92)

def create_obj(name, bm, mat, smooth=True):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    if smooth:
        for poly in mesh.polygons:
            poly.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    return obj

def apply_bevel_and_normals(obj, width=0.004, segments=2):
    if width > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = width
        mod.segments = segments
        mod.limit_method = 'ANGLE'
        mod.angle_limit = math.radians(32)
        mod.harden_normals = False
    wn = obj.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    wn.keep_sharp = False
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target='MESH')
    obj.select_set(False)

def add_box_bm(bm, x0, x1, z0, z1, y0, y1):
    verts = [
        bm.verts.new(v3(x0, z0, y0)),
        bm.verts.new(v3(x1, z0, y0)),
        bm.verts.new(v3(x1, z1, y0)),
        bm.verts.new(v3(x0, z1, y0)),
        bm.verts.new(v3(x0, z0, y1)),
        bm.verts.new(v3(x1, z0, y1)),
        bm.verts.new(v3(x1, z1, y1)),
        bm.verts.new(v3(x0, z1, y1)),
    ]
    faces = [
        (0, 1, 2, 3), (7, 6, 5, 4),
        (0, 4, 5, 1), (1, 5, 6, 2),
        (2, 6, 7, 3), (3, 7, 4, 0),
    ]
    for f in faces:
        bm.faces.new([verts[i] for i in f])

def build_extruded_polygon_with_holes(name, outer_pts, holes_pts, y_bot, thickness, mat, bevel=0.004):
    """Create a watertight 3D slab in Blender using a filled 2D Curve -> Mesh + Solidify/Bevel."""
    curve_data = bpy.data.curves.new(name + "_curve", type='CURVE')
    curve_data.dimensions = '2D'
    curve_data.fill_mode = 'BOTH'
    curve_data.resolution_u = 1

    for ring in [outer_pts] + list(holes_pts):
        sp = curve_data.splines.new('POLY')
        sp.points.add(len(ring) - 1)
        for i, (x, z) in enumerate(ring):
            sp.points[i].co = (x, -z, 0.0, 1.0)
        sp.use_cyclic_u = True

    obj = bpy.data.objects.new(name, curve_data)
    scene.collection.objects.link(obj)
    obj.location = (0.0, 0.0, y_bot)

    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target='MESH')

    # Clean up and extrude upward cleanly to y_bot + thickness
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # Ensure initial flat faces point downward (-Z) before extruding upward (+Z)
    for f in bm.faces:
        if f.normal.z > 0:
            f.normal_flip()
    res = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
    top_verts = [g for g in res["geom"] if isinstance(g, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=top_verts, vec=(0.0, 0.0, thickness))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()

    obj.data.materials.clear()
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    apply_bevel_and_normals(obj, width=bevel, segments=2)
    return obj

def build_swept_profile(name, pts, profile_ny, y_base, mat, closed=False, outward_sign=1.0):
    """Sweep a 2D cross-section [(n_offset, y_offset), ...] cleanly along a 2D (x, z) curve."""
    norms = curve_normals(pts, closed=closed, outward_sign=outward_sign)
    bm = bmesh.new()
    m = len(profile_ny)
    n = len(pts)
    rings = []
    for i in range(n):
        px, pz = pts[i]
        nx, nz = norms[i]
        ring = [bm.verts.new(v3(px + nx * dn, pz + nz * dn, y_base + dy)) for (dn, dy) in profile_ny]
        rings.append(ring)
    seg_count = n if closed else n - 1
    for i in range(seg_count):
        r0 = rings[i]
        r1 = rings[(i + 1) % n]
        for j in range(m):
            jn = (j + 1) % m
            bm.faces.new([r0[j], r1[j], r1[jn], r0[jn]])
    if not closed:
        # Cap ends cleanly
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    obj = create_obj(name, bm, mat, smooth=True)
    return obj

# Sample all curves cleanly
ts = [i / SAMPLES for i in range(SAMPLES + 1)]
wave1 = [(x_wave1(t), z_at(t)) for t in ts]
wave2 = [(x_wave2(t), z_at(t)) for t in ts]
wave3 = [(x_wave3(t), z_at(t)) for t in ts]
wave4 = [(x_wave4(t), z_at(t)) for t in ts]
teardrop = sample_teardrop()

plaster_objs = []
brass_objs = []
bronze_objs = []
led_objs = []
lens_objs = []

# =========================================================================
# 1. CONTINUOUS OUTER PERIMETER BULKHEAD + STEPPED WALL CROWN MOLDING
#    Wraps seamlessly around ALL FOUR WALLS at Y_FRAME = 3.220 m!
#    Inner aperture: [AP_X0..AP_X1] x [AP_Z0..AP_Z1] with 4 corner downlight holes!
# =========================================================================
corner_lights = [
    (0.36, 0.72),
    (0.36, 5.46),
    (4.14, 0.92),
    (4.14, 5.46),
]

def circle_hole(cx, cz, r, segs=24):
    return [(cx + r * math.cos(2 * math.pi * i / segs), cz + r * math.sin(2 * math.pi * i / segs)) for i in range(segs)]

outer_rect = [(0.002, 0.002), (ROOM_W - 0.002, 0.002), (ROOM_W - 0.002, ROOM_L - 0.002), (0.002, ROOM_L - 0.002)]
inner_ap = [(AP_X0, AP_Z0), (AP_X0, AP_Z1), (AP_X1, AP_Z1), (AP_X1, AP_Z0)]

# Punch real circular holes for the 4 recessed anti-glare downlights & South-West linear AC slot!
# Wait: downlights at (0.36, 0.72) sit inside Layer A (West) / Layer D (East), so put 4 downlights
# cleanly inside the flat perimeter bulkhead borders (North/South corners at Z=0.49? No: South Z=5.88, West/East corners!)
bulkhead_lights = [
    (0.52, 5.88),
    (3.98, 5.88),
    (0.14, 2.25),
    (0.14, 4.45),
]
# Let's place 4 symmetrical recessed downlights cleanly inside the flat bulkhead borders:
# South border (Z = 5.88, width 44cm): X = 0.85, 2.25, 3.65 (3 downlights) + North-West/East corners inside wave soffits!
# Actually, 4 crisp corner downlights on the South bulkhead + North-side flat corners looks ultra-clean!
ac_x0, ac_x1, ac_z0, ac_z1 = 0.72, 1.92, 5.84, 5.892  # 1.20m x 5.2cm linear AC diffuser slot in South bulkhead
ac_hole = [(ac_x0, ac_z0), (ac_x0, ac_z1), (ac_x1, ac_z1), (ac_x1, ac_z0)]

dl_bulkhead = [(0.42, 5.87), (2.48, 5.87), (4.06, 5.87)]
holes_frame = [inner_ap, ac_hole] + [circle_hole(x, z, 0.028, 24) for (x, z) in dl_bulkhead]

bulkhead = build_extruded_polygon_with_holes(
    "Ceiling_OuterBulkhead", outer_rect, holes_frame, Y_FRAME, 0.044, mat_plaster, bevel=0.003
)
plaster_objs.append(bulkhead)

# Crisp architectural stepped shadow-gap return lip & upward fascia around the inner aperture [AP_X0..AP_X1, AP_Z0..AP_Z1]
# Ties North & South bulkhead cleanly up to Y_TOP with ZERO exposed raw wave slab ends!
bm_ap = bmesh.new()
# North fascia wall at Z = AP_Z0 (from Y_FRAME + 0.042 up to Y_TOP)
add_box_bm(bm_ap, AP_X0 - 0.04, AP_X1 + 0.04, AP_Z0 - 0.04, AP_Z0, Y_FRAME + 0.042, Y_TOP)
# South fascia wall at Z = AP_Z1
add_box_bm(bm_ap, AP_X0 - 0.04, AP_X1 + 0.04, AP_Z1, AP_Z1 + 0.04, Y_FRAME + 0.042, Y_TOP)
# West & East fascia walls sealing the bulkhead cavity cleanly up to Y_TOP
add_box_bm(bm_ap, AP_X0 - 0.04, AP_X0, AP_Z0, AP_Z1, Y_FRAME + 0.042, Y_TOP)
add_box_bm(bm_ap, AP_X1, AP_X1 + 0.04, AP_Z0, AP_Z1, Y_FRAME + 0.042, Y_TOP)
plaster_objs.append(create_obj("Ceiling_ApertureFascia", bm_ap, mat_plaster, smooth=False))

# Fine brushed-brass inner shadow-reveal trim framing the recessed wave aperture cleanly
ap_loop = [(AP_X0, AP_Z0), (AP_X1, AP_Z0), (AP_X1, AP_Z1), (AP_X0, AP_Z1)]
bm_ap_trim = bmesh.new()
for (x0, x1, z0, z1) in [
    (AP_X0, AP_X1, AP_Z0 - 0.008, AP_Z0),
    (AP_X0, AP_X1, AP_Z1, AP_Z1 + 0.008),
    (AP_X0 - 0.008, AP_X0, AP_Z0, AP_Z1),
    (AP_X1, AP_X1 + 0.008, AP_Z0, AP_Z1),
]:
    add_box_bm(bm_ap_trim, x0, x1, z0, z1, Y_FRAME + 0.040, Y_FRAME + 0.048)
brass_objs.append(create_obj("Ceiling_ApertureTrim", bm_ap_trim, mat_brass, smooth=False))

# Multi-stepped architectural crown cornice molding around West, South, and East-Archway walls
bm_crown = bmesh.new()
# West wall stepped crown (2 crisp steps)
add_box_bm(bm_crown, 0.003, 0.048, 0.003, ROOM_L - 0.003, Y_FRAME - 0.018, Y_FRAME)
add_box_bm(bm_crown, 0.003, 0.024, 0.003, ROOM_L - 0.003, Y_FRAME - 0.036, Y_FRAME - 0.018)
# South wall stepped crown (2 crisp steps)
add_box_bm(bm_crown, 0.003, ROOM_W - 0.003, ROOM_L - 0.048, ROOM_L - 0.003, Y_FRAME - 0.018, Y_FRAME)
add_box_bm(bm_crown, 0.003, ROOM_W - 0.003, ROOM_L - 0.024, ROOM_L - 0.003, Y_FRAME - 0.036, Y_FRAME - 0.018)
# East Archway crown (South of Onyx feature wall, Z = 4.52..6.10)
add_box_bm(bm_crown, ROOM_W - 0.048, ROOM_W - 0.003, 4.52, ROOM_L - 0.003, Y_FRAME - 0.018, Y_FRAME)
add_box_bm(bm_crown, ROOM_W - 0.024, ROOM_W - 0.003, 4.52, ROOM_L - 0.003, Y_FRAME - 0.036, Y_FRAME - 0.018)
plaster_objs.append(create_obj("Ceiling_CrownMolding", bm_crown, mat_plaster, smooth=False))

# Minimalist Recessed Double-Slot Linear AC Diffuser in South-West bulkhead (tactile realism!)
bm_ac = bmesh.new()
# Outer slim matte dark-bronze frame flange sitting 2mm proud
add_box_bm(bm_ac, ac_x0 - 0.010, ac_x1 + 0.010, ac_z0 - 0.008, ac_z0, Y_FRAME - 0.002, Y_FRAME + 0.036)
add_box_bm(bm_ac, ac_x0 - 0.010, ac_x1 + 0.010, ac_z1, ac_z1 + 0.008, Y_FRAME - 0.002, Y_FRAME + 0.036)
add_box_bm(bm_ac, ac_x0 - 0.010, ac_x0, ac_z0, ac_z1, Y_FRAME - 0.002, Y_FRAME + 0.036)
add_box_bm(bm_ac, ac_x1, ac_x1 + 0.010, ac_z0, ac_z1, Y_FRAME - 0.002, Y_FRAME + 0.036)
# Center linear divider vane (creates crisp twin architectural air slots)
mid_z = 0.5 * (ac_z0 + ac_z1)
add_box_bm(bm_ac, ac_x0, ac_x1, mid_z - 0.005, mid_z + 0.005, Y_FRAME + 0.002, Y_FRAME + 0.036)
# Recessed dark plenum ceiling cap inside the AC slot
add_box_bm(bm_ac, ac_x0 - 0.005, ac_x1 + 0.005, ac_z0 - 0.005, ac_z1 + 0.005, Y_FRAME + 0.036, Y_FRAME + 0.044)
bronze_objs.append(create_obj("Ceiling_ACDiffuser", bm_ac, mat_bronze, smooth=False))

# =========================================================================
# 2. LAYER A: WEST SCULPTED GYPSUM WAVE SOFFIT WITH SMOOTH TEARDROP COVE (Y_A = 3.255 m)
#    Tucks cleanly behind AP_X0 (0.20 m) and AP_Z0/AP_Z1!
# =========================================================================
layer_a_outer = [(AP_X0 - 0.03, W_Z0)] + wave1 + [(AP_X0 - 0.03, W_Z1)]
layer_a_holes = [teardrop, circle_hole(0.40, 0.72, 0.026, 20), circle_hole(0.40, 5.42, 0.026, 20)]
layer_a = build_extruded_polygon_with_holes(
    "Ceiling_LayerA", layer_a_outer, layer_a_holes, Y_A, 0.044, mat_plaster, bevel=0.0045
)
plaster_objs.append(layer_a)

# Sculpted low plaster cove lip (1 cm return) + generous recessed 2700K LED emitter strip
# so rich indirect golden cove light floods smoothly 35-50 cm across every overlapping wave tier!
lip_profile_out = [(0.008, 0.042), (0.022, 0.042), (0.022, 0.052), (0.008, 0.052)]
plaster_objs.append(build_swept_profile("Ceiling_TeardropLip", teardrop, lip_profile_out, Y_A, mat_plaster, closed=True, outward_sign=1.0))
plaster_objs.append(build_swept_profile("Ceiling_Wave1Lip", wave1, lip_profile_out, Y_A, mat_plaster, closed=False, outward_sign=-1.0))

# Dedicated Teardrop Recessed Ceiling Cap (Y_TD = 3.410 m) + Recessed Pocket Riser Wall
td_norms = curve_normals(teardrop, closed=True, outward_sign=1.0)
td_outer = [(p[0] + n[0] * 0.095, p[1] + n[1] * 0.095) for p, n in zip(teardrop, td_norms)]
td_cap = build_extruded_polygon_with_holes(
    "Ceiling_TeardropCap", td_outer, [], Y_TD, 0.018, mat_plaster, bevel=0.0
)
plaster_objs.append(td_cap)

# Vertical closure wall of the teardrop undercut pocket (9.5 cm hidden behind rim!)
td_wall_profile = [(0.095, 0.042), (0.108, 0.042), (0.108, Y_TD - Y_A + 0.004), (0.095, Y_TD - Y_A + 0.004)]
plaster_objs.append(build_swept_profile("Ceiling_TeardropWall", teardrop, td_wall_profile, Y_A, mat_plaster, closed=True, outward_sign=1.0))

# Concealed 360° Teardrop LED channel + Wave 1 LED channel (tucked cleanly inside undercut pocket!)
led_profile = [(0.026, 0.048), (0.054, 0.048), (0.054, 0.072), (0.026, 0.072)]
led_objs.append(build_swept_profile("Ceiling_TeardropLED", teardrop, led_profile, Y_A, mat_led, closed=True, outward_sign=1.0))
led_objs.append(build_swept_profile("Ceiling_Wave1LED", wave1, led_profile, Y_A, mat_led, closed=False, outward_sign=-1.0))

# =========================================================================
# 3. LAYER B: FIRST CASCADING BRASS-EDGED S-WAVE GYPSUM RIBBON (Y_B = 3.350 m)
#    Tucks 16 cm behind Wave 1 -> sweeps to Wave 2 with precision non-overlapping brass fascia!
# =========================================================================
wave1_back = [(x - 0.16, z) for (x, z) in wave1]
layer_b_outer = wave1_back + wave2[::-1]
layer_b = build_extruded_polygon_with_holes(
    "Ceiling_LayerB", layer_b_outer, [], Y_B, 0.044, mat_plaster, bevel=0.004
)
plaster_objs.append(layer_b)

# Precision chamfered brushed antique-brass edge inlay on Waves 2, 3, 4:
# Starts 2 mm PROUD (+0.002 -> +0.016) of the plaster edge so ZERO coplanar z-fighting!
brass_fascia_profile = [
    (0.0020, -0.0020),
    (0.0130, -0.0020),
    (0.0155,  0.0020),
    (0.0155,  0.0400),
    (0.0130,  0.0430),
    (0.0020,  0.0430),
]
brass_objs.append(build_swept_profile("Ceiling_Wave2Brass", wave2, brass_fascia_profile, Y_B, mat_brass, closed=False, outward_sign=1.0))
plaster_objs.append(build_swept_profile("Ceiling_Wave2Lip", wave2, lip_profile_out, Y_B, mat_plaster, closed=False, outward_sign=-1.0))
led_objs.append(build_swept_profile("Ceiling_Wave2LED", wave2, led_profile, Y_B, mat_led, closed=False, outward_sign=-1.0))

# =========================================================================
# 4. LAYER C: SECOND CASCADING BRASS-EDGED S-WAVE GYPSUM RIBBON (Y_C = 3.445 m)
# =========================================================================
wave2_back = [(x - 0.16, z) for (x, z) in wave2]
layer_c_outer = wave2_back + wave3[::-1]
layer_c = build_extruded_polygon_with_holes(
    "Ceiling_LayerC", layer_c_outer, [], Y_C, 0.042, mat_plaster, bevel=0.004
)
plaster_objs.append(layer_c)

brass_objs.append(build_swept_profile("Ceiling_Wave3Brass", wave3, brass_fascia_profile, Y_C, mat_brass, closed=False, outward_sign=1.0))
plaster_objs.append(build_swept_profile("Ceiling_Wave3Lip", wave3, lip_profile_out, Y_C, mat_plaster, closed=False, outward_sign=-1.0))
led_objs.append(build_swept_profile("Ceiling_Wave3LED", wave3, led_profile, Y_C, mat_led, closed=False, outward_sign=-1.0))

# =========================================================================
# 5. LAYER D: FAR-EAST BRASS-EDGED SCULPTURAL WAVE SOFFIT (Y_D = 3.275 m)
#    Frames the backlit Onyx Wave feature wall & cleanly hosts bedside pendant rosettes!
# =========================================================================
layer_d_outer = wave4 + [(AP_X1 + 0.03, W_Z1), (AP_X1 + 0.03, W_Z0)]
layer_d_holes = [circle_hole(4.12, 5.42, 0.026, 20)]
layer_d = build_extruded_polygon_with_holes(
    "Ceiling_LayerD", layer_d_outer, layer_d_holes, Y_D, 0.044, mat_plaster, bevel=0.004
)
plaster_objs.append(layer_d)

brass_objs.append(build_swept_profile("Ceiling_Wave4Brass", wave4, brass_fascia_profile, Y_D, mat_brass, closed=False, outward_sign=-1.0))
plaster_objs.append(build_swept_profile("Ceiling_Wave4Lip", wave4, lip_profile_out, Y_D, mat_plaster, closed=False, outward_sign=1.0))
led_objs.append(build_swept_profile("Ceiling_Wave4LED", wave4, led_profile, Y_D, mat_led, closed=False, outward_sign=1.0))

# =========================================================================
# 6. UPPER STRUCTURAL PLASTER CEILING (Y_TOP = 3.545 m) + SINGLE FLAT ROOF BLOCKER
#    Closed solid 2 cm slab (never backface-culled!) so its downward plaster face gets
#    real Poly Haven plaster normalMap + crisp Cycles golden cove bounce from Waves 3 & 4!
# =========================================================================
bm_top = bmesh.new()
add_box_bm(bm_top, AP_X0 - 0.02, AP_X1 + 0.02, AP_Z0 - 0.02, AP_Z1 + 0.02, Y_TOP, Y_TOP + 0.02)
plaster_objs.append(create_obj("Ceiling_TopPlane", bm_top, mat_plaster, smooth=False))

# Single lightweight flat shadow-blocking roof cap sitting cleanly ABOVE Ceiling_TopPlane
bm_roof = bmesh.new()
add_box_bm(bm_roof, -0.02, ROOM_W + 0.02, -0.02, ROOM_L + 0.02, Y_TOP + 0.035, Y_TOP + 0.11)
# Seal narrow perimeter gap between outer walls (Y=3.25) and roof cap (Y=3.56) OUTSIDE room bounds
add_box_bm(bm_roof, -0.08, -0.005, -0.02, ROOM_L + 0.02, Y_FRAME, Y_TOP + 0.10)
add_box_bm(bm_roof, ROOM_W + 0.005, ROOM_W + 0.08, -0.02, ROOM_L + 0.02, Y_FRAME, Y_TOP + 0.10)
add_box_bm(bm_roof, -0.02, ROOM_W + 0.02, -0.08, -0.005, Y_FRAME, Y_TOP + 0.10)
add_box_bm(bm_roof, -0.02, ROOM_W + 0.02, ROOM_L + 0.005, ROOM_L + 0.08, Y_FRAME, Y_TOP + 0.10)
roof_blocker = create_obj("Ceiling_RoofBlocker", bm_roof, mat_blocker, smooth=False)

# =========================================================================
# 7. PRECISION RECESSED ANTI-GLARE ARCHITECTURAL DOWNLIGHTS & PENDANT ROSETTES
# =========================================================================
all_downlights = [
    (0.42, 5.87, Y_FRAME),
    (2.48, 5.87, Y_FRAME),
    (4.06, 5.87, Y_FRAME),
    (0.40, 0.72, Y_A),
    (0.40, 5.42, Y_A),
    (4.12, 5.42, Y_D),
]
for idx, (dx, dz, dy) in enumerate(all_downlights):
    # Slim bevelled brushed-brass micro-trim collar (r=26..34 mm)
    bm_tr = bmesh.new()
    segs = 24
    r_in, r_out = 0.025, 0.034
    ring_b0 = [bm_tr.verts.new(v3(dx + r_in * math.cos(2*math.pi*i/segs), dz + r_in * math.sin(2*math.pi*i/segs), dy - 0.002)) for i in range(segs)]
    ring_b1 = [bm_tr.verts.new(v3(dx + r_out * math.cos(2*math.pi*i/segs), dz + r_out * math.sin(2*math.pi*i/segs), dy - 0.002)) for i in range(segs)]
    ring_t1 = [bm_tr.verts.new(v3(dx + r_out * math.cos(2*math.pi*i/segs), dz + r_out * math.sin(2*math.pi*i/segs), dy + 0.003)) for i in range(segs)]
    for i in range(segs):
        j = (i + 1) % segs
        bm_tr.faces.new([ring_b0[i], ring_b1[i], ring_b1[j], ring_b0[j]])
        bm_tr.faces.new([ring_b1[i], ring_t1[i], ring_t1[j], ring_b1[j]])
    brass_objs.append(create_obj(f"DL_Trim_{idx}", bm_tr, mat_brass, smooth=True))

    # Deep matte-black anti-glare cylindrical baffle (2.6 cm recessed!)
    bm_bf = bmesh.new()
    r_b = 0.025
    b_bot = [bm_bf.verts.new(v3(dx + r_b * math.cos(2*math.pi*i/segs), dz + r_b * math.sin(2*math.pi*i/segs), dy - 0.001)) for i in range(segs)]
    b_top = [bm_bf.verts.new(v3(dx + r_b * 0.85 * math.cos(2*math.pi*i/segs), dz + r_b * 0.85 * math.sin(2*math.pi*i/segs), dy + 0.026)) for i in range(segs)]
    for i in range(segs):
        j = (i + 1) % segs
        bm_bf.faces.new([b_bot[i], b_bot[j], b_top[j], b_top[i]])
    bronze_objs.append(create_obj(f"DL_Baffle_{idx}", bm_bf, mat_bronze, smooth=True))

    # Recessed glowing warm LED optics disc inside baffle
    bm_ln = bmesh.new()
    l_ring = [bm_ln.verts.new(v3(dx + 0.021 * math.cos(2*math.pi*i/segs), dz + 0.021 * math.sin(2*math.pi*i/segs), dy + 0.023)) for i in range(segs)]
    bm_ln.faces.new(l_ring[::-1])
    lens_objs.append(create_obj(f"DL_Lens_{idx}", bm_ln, mat_lens, smooth=False))

# Two turned stepped brushed-brass bedside pendant escutcheon rosettes
for idx, (px, pz, py) in enumerate([(4.096, 0.56, Y_D), (4.096, 3.96, Y_D)]):
    bm_r = bmesh.new()
    segs = 28
    # Stepped flanged canopy disk
    for (r0, r1, h0, h1) in [(0.052, 0.048, -0.006, 0.002), (0.044, 0.036, -0.015, -0.006)]:
        rb = [bm_r.verts.new(v3(px + r1 * math.cos(2*math.pi*i/segs), pz + r1 * math.sin(2*math.pi*i/segs), py + h0)) for i in range(segs)]
        rt = [bm_r.verts.new(v3(px + r0 * math.cos(2*math.pi*i/segs), pz + r0 * math.sin(2*math.pi*i/segs), py + h1)) for i in range(segs)]
        for i in range(segs):
            j = (i + 1) % segs
            bm_r.faces.new([rb[i], rt[i], rt[j], rb[j]])
        bm_r.faces.new(rb[::-1])
    brass_objs.append(create_obj(f"Pendant_Rose_{idx}", bm_r, mat_brass, smooth=True))

# =========================================================================
# 8. JOIN EACH MATERIAL GROUP INTO SINGLE CLEAN DRAW CALLS & BUILD UV0 + UV1
# =========================================================================
def join_group(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    res = bpy.context.view_layer.objects.active
    res.name = name
    res.data.name = name
    return res

plaster_mesh_obj = join_group(plaster_objs, "WaveCeiling_Plaster")
brass_mesh_obj   = join_group(brass_objs,   "WaveCeiling_Brass")
bronze_mesh_obj  = join_group(bronze_objs,  "WaveCeiling_Bronze")
led_mesh_obj     = join_group(led_objs,     "WaveCeiling_LED")
lens_mesh_obj    = join_group(lens_objs,    "WaveCeiling_Lens")

# Build UV0 (real-world 1.52m triplanar plaster scale) + UV1 (clean non-overlapping lightmap atlas)
def setup_plaster_uvs(obj):
    mesh = obj.data
    while mesh.uv_layers:
        mesh.uv_layers.remove(mesh.uv_layers[0])
    uv0 = mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        nx, ny, nz = abs(poly.normal.x), abs(poly.normal.y), abs(poly.normal.z)
        for li in poly.loop_indices:
            co = mesh.vertices[mesh.loops[li].vertex_index].co
            if nz >= nx and nz >= ny:
                u, v = co.x / 1.52, -co.y / 1.52
            elif nx >= ny:
                u, v = -co.y / 1.52, co.z / 1.52
            else:
                u, v = co.x / 1.52, co.z / 1.52
            uv0.data[li].uv = (u, v)

    # UV1: Clean non-overlapping Smart UV Project atlas specifically for Cycles lightmap & AO baking!
    uv1 = mesh.uv_layers.new(name="Lightmap")
    mesh.uv_layers.active = uv1
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.012, area_weight=0.0, correct_aspect=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    mesh.uv_layers.active = uv0

setup_plaster_uvs(plaster_mesh_obj)

# Simple world-scale UVs for brass, bronze, led, lens
for obj in [brass_mesh_obj, bronze_mesh_obj, led_mesh_obj, lens_mesh_obj, roof_blocker]:
    mesh = obj.data
    uv = mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            co = mesh.vertices[mesh.loops[li].vertex_index].co
            uv.data[li].uv = ((co.x - co.y) * 1.6, co.z * 3.0)

# =========================================================================
# 9. TRUE BLENDER CYCLES PATH-TRACED COVE LIGHTMAP + CREVICE AO BAKE!
# =========================================================================
scene.render.engine = 'CYCLES'
# Try Apple Metal GPU first, fallback cleanly to CPU
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    metal_devs = [d for d in prefs.devices if d.type == 'METAL']
    if metal_devs:
        for d in prefs.devices:
            d.use = (d.type == 'METAL')
        scene.cycles.device = 'GPU'
        print("Using Cycles Metal GPU:", [d.name for d in metal_devs], flush=True)
    else:
        scene.cycles.device = 'CPU'
except Exception as e:
    print("Cycles GPU init fallback to CPU:", e, flush=True)
    scene.cycles.device = 'CPU'

scene.cycles.samples = 128
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 6
scene.cycles.diffuse_bounces = 4
scene.cycles.sample_clamp_indirect = 8.0

# Pitch-black world so ONLY our real sculpted 2700K cove LEDs illuminate the plaster for the cove lightmap!
world = bpy.data.worlds.new("BakeWorld")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.0, 0.0, 0.0, 1.0)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.0
scene.world = world

# Add temporary matte neutral floor & room walls during Cycles bake so indirect bounce feels physically grounded
bm_room = bmesh.new()
add_box_bm(bm_room, -0.05, ROOM_W + 0.05, -0.05, ROOM_L + 0.05, -0.05, 0.0)
add_box_bm(bm_room, -0.05, 0.0, 0.0, ROOM_L, 0.0, Y_FRAME)
add_box_bm(bm_room, ROOM_W, ROOM_W + 0.05, 0.0, ROOM_L, 0.0, Y_FRAME)
add_box_bm(bm_room, 0.0, ROOM_W, -0.05, 0.0, 0.0, Y_FRAME)
add_box_bm(bm_room, 0.0, ROOM_W, ROOM_L, ROOM_L + 0.05, 0.0, Y_FRAME)
temp_room = create_obj("_TempBakeRoom", bm_room, make_mat("_TempWall", (0.55, 0.48, 0.40), rough=0.95), smooth=False)

def bake_map(obj, img_name, bake_type, size=1024, pass_filter=None):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    obj.data.uv_layers.active = obj.data.uv_layers["Lightmap"]
    im = bpy.data.images.new(img_name, size, size, float_buffer=True)
    im.colorspace_settings.name = 'Non-Color'
    nodes = obj.active_material.node_tree.nodes
    tex_node = nodes.new("ShaderNodeTexImage")
    tex_node.image = im
    nodes.active = tex_node
    kwargs = {"type": bake_type, "margin": 8, "use_clear": True}
    if pass_filter is not None:
        kwargs["pass_filter"] = pass_filter
    bpy.ops.object.bake(**kwargs)
    pixels = np.asarray(im.pixels[:], dtype=np.float32).reshape(size, size, 4)[::-1, :, :3]
    nodes.remove(tex_node)
    bpy.data.images.remove(im)
    obj.data.uv_layers.active = obj.data.uv_layers["UVMap"]
    return pixels

print("Baking Cycles 2700K indirect cove lighting (1024x1024, 128 samples)...", flush=True)
cove_lin = bake_map(plaster_mesh_obj, "WaveCoveBake", "DIFFUSE", size=1024, pass_filter={'DIRECT', 'INDIRECT'})
print("Cove linear percentiles:", np.percentile(cove_lin, [5, 50, 80, 92, 99]), flush=True)
# Calibrate tone curve to visible cove bounce (not crushed by hidden trough peaks!)
# Gives rich velvety 2700K golden wash spilling 35-50 cm across every sculpted wave tier!
ref_scale = max(0.35, float(np.percentile(cove_lin, 93.0)) * 0.48)
cove_norm = cove_lin / ref_scale
cove_tone = cove_norm / (1.0 + 0.85 * cove_norm)
cove_srgb = np.clip(np.power(np.clip(cove_tone, 0.0, 1.0), 1.0 / 2.2) * 255.0, 0, 255).astype(np.uint8)
Image.fromarray(cove_srgb).filter(ImageFilter.GaussianBlur(1.5)).save(OUT_COVE, quality=94)

print("Baking Cycles short-range crevice Ambient Occlusion (0.38m, 1024x1024)...", flush=True)
# Hide enclosing temp room & roof cap so open soffits bake clean white (~0.98)
# while crevices, stepped corners, crown moldings, and recessed coves get crisp realistic AO!
temp_room.hide_render = True
roof_blocker.hide_render = True
ao_mat = bpy.data.materials.new("WaveAO_BakeMat")
ao_mat.use_nodes = True
ao_nodes = ao_mat.node_tree.nodes
ao_links = ao_mat.node_tree.links
ao_nodes.clear()
n_out = ao_nodes.new("ShaderNodeOutputMaterial")
n_emit = ao_nodes.new("ShaderNodeEmission")
n_ao = ao_nodes.new("ShaderNodeAmbientOcclusion")
n_ao.samples = 16
n_ao.inputs["Distance"].default_value = 0.38
ao_links.new(n_ao.outputs["AO"], n_emit.inputs["Color"])
ao_links.new(n_emit.outputs["Emission"], n_out.inputs["Surface"])

orig_mat = plaster_mesh_obj.data.materials[0]
plaster_mesh_obj.data.materials[0] = ao_mat
scene.cycles.samples = 16
ao_lin = bake_map(plaster_mesh_obj, "WaveAOBake", "EMIT", size=1024)
plaster_mesh_obj.data.materials[0] = orig_mat
bpy.data.materials.remove(ao_mat)
roof_blocker.hide_render = False

print("AO percentiles:", np.percentile(ao_lin, [2, 15, 50, 85, 99]), flush=True)
# Lift deepest hidden cavity AO floor gently to 0.38 so plaster crevices stay rich warm taupe, never black!
ao_soft = 0.38 + 0.62 * np.clip(ao_lin, 0.0, 1.0)
ao_u8 = np.clip(ao_soft * 255.0, 0, 255).astype(np.uint8)
Image.fromarray(ao_u8).filter(ImageFilter.GaussianBlur(0.8)).save(OUT_AO, quality=93)

# Remove temporary bake room before exporting GLB!
bpy.data.objects.remove(temp_room, do_unlink=True)

# Print final mesh stats
for o in [plaster_mesh_obj, brass_mesh_obj, bronze_mesh_obj, led_mesh_obj, lens_mesh_obj, roof_blocker]:
    print(f"Export mesh {o.name}: {len(o.data.vertices)} verts, {len(o.data.polygons)} polys", flush=True)

# Export clean GLB with both UVMap (TEXCOORD_0) and Lightmap (TEXCOORD_1) + smooth normals
bpy.ops.object.select_all(action='DESELECT')
for o in [plaster_mesh_obj, brass_mesh_obj, bronze_mesh_obj, led_mesh_obj, lens_mesh_obj, roof_blocker]:
    o.select_set(True)

bpy.ops.export_scene.gltf(
    filepath=str(OUT_GLB),
    export_format='GLB',
    use_selection=True,
    export_yup=True,
    export_normals=True,
    export_texcoords=True,
    export_materials='PLACEHOLDER',
    export_cameras=False,
    export_lights=False,
)
print(f"Exported {OUT_GLB} ({OUT_GLB.stat().st_size} bytes)", flush=True)
