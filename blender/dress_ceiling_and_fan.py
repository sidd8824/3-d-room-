"""Build two bespoke luxury architectural assemblies in Blender 4.5 LTS:
  1. Walk-In Dressing Room 3-tier deep recessed stepped brass-cove coffered ceiling
     (with Cycles path-traced 2700K indirect cove lighting + crevice AO bakes,
     4 recessed anti-glare micro-downlights, and wall crown moldings) +
     36-butterfly cascading crystal & filigree-gold chandelier on hairline wires.
  2. Master Bedroom sculpted architectural ceiling fan (true 3D lofted twisted
     solid-walnut airfoil blades, brushed-brass blade yokes & fasteners,
     louvered brushed-brass & walnut motor housing, turned canopy & downrod).

Exports:
  - src/textures/suite-fittings.glb
  - src/textures/daylight/dress-ceiling-cove.jpg
  - src/textures/daylight/dress-ceiling-ao.jpg

Coordinate convention:
  Blender (X east, Y north = -Z_three, Z up) -> glTF/Three.js (X east, Y up, Z south).
"""
import math
from pathlib import Path
import bpy
import bmesh
import mathutils as mu
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
OUT_GLB  = ROOT / "src" / "textures" / "suite-fittings.glb"
OUT_COVE = ROOT / "src" / "textures" / "daylight" / "dress-ceiling-cove.jpg"
OUT_AO   = ROOT / "src" / "textures" / "daylight" / "dress-ceiling-ao.jpg"

def v3(x, z_three, y_up):
    return mu.Vector((x, -z_three, y_up))

# Reset scene cleanly
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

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

mat_plaster  = make_mat("Dress_Plaster",  (0.87, 0.83, 0.78), rough=0.90)
mat_brass    = make_mat("Dress_Brass",    (0.78, 0.59, 0.32), rough=0.28, metal=0.88)
mat_gold_fil = make_mat("Dress_GoldFil",  (0.84, 0.65, 0.34), rough=0.22, metal=0.92)
mat_bronze   = make_mat("Dress_Bronze",   (0.08, 0.07, 0.06), rough=0.45, metal=0.72)
mat_wire     = make_mat("Dress_Wire",     (0.55, 0.48, 0.38), rough=0.32, metal=0.85)
mat_led      = make_mat("Dress_LED",      (1.00, 0.75, 0.40), rough=0.25, emit=28.0, emit_col=(1.00, 0.70, 0.34))
mat_lens     = make_mat("Dress_Lens",     (1.00, 0.88, 0.68), rough=0.15, emit=10.0, emit_col=(1.00, 0.85, 0.58))
mat_crystal  = make_mat("Dress_Crystal",  (1.00, 0.94, 0.82), rough=0.20, emit=4.2,  emit_col=(1.00, 0.86, 0.60))
mat_walnut   = make_mat("Fan_Walnut",     (0.24, 0.14, 0.08), rough=0.42, metal=0.04)
mat_fan_brs  = make_mat("Fan_Brass",      (0.78, 0.59, 0.33), rough=0.26, metal=0.90)
mat_fan_brz  = make_mat("Fan_Bronze",     (0.10, 0.08, 0.07), rough=0.42, metal=0.78)

def create_obj(name, bm, mat, smooth=True):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    if smooth:
        for p in mesh.polygons:
            p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    return obj

def apply_bevel_and_normals(obj, width=0.003, segments=2):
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
        bm.verts.new(v3(x0, z0, y0)), bm.verts.new(v3(x1, z0, y0)),
        bm.verts.new(v3(x1, z1, y0)), bm.verts.new(v3(x0, z1, y0)),
        bm.verts.new(v3(x0, z0, y1)), bm.verts.new(v3(x1, z0, y1)),
        bm.verts.new(v3(x1, z1, y1)), bm.verts.new(v3(x0, z1, y1)),
    ]
    for f in [(0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)]:
        bm.faces.new([verts[i] for i in f])

def build_extruded_poly(name, outer_pts, holes_pts, y_bot, thickness, mat, bevel=0.003):
    curve_data = bpy.data.curves.new(name + "_c", type='CURVE')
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

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        if f.normal.z > 0:
            f.normal_flip()
    res = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
    top_v = [g for g in res["geom"] if isinstance(g, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=top_v, vec=(0.0, 0.0, thickness))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()

    obj.data.materials.clear()
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    apply_bevel_and_normals(obj, width=bevel, segments=2)
    return obj

def rect_pts(x0, x1, z0, z1):
    return [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]

def circle_pts(cx, cz, r, segs=24):
    return [(cx + r * math.cos(2*math.pi*i/segs), cz + r * math.sin(2*math.pi*i/segs)) for i in range(segs)]

def add_rect_frame_bm(bm, x0, x1, z0, z1, thick_in, y0, y1):
    """Build a crisp 4-sided rectangular hollow ring of thickness thick_in inward from [x0..x1, z0..z1]."""
    add_box_bm(bm, x0, x1, z0, z0 + thick_in, y0, y1)
    add_box_bm(bm, x0, x1, z1 - thick_in, z1, y0, y1)
    add_box_bm(bm, x0, x0 + thick_in, z0 + thick_in, z1 - thick_in, y0, y1)
    add_box_bm(bm, x1 - thick_in, x1, z0 + thick_in, z1 - thick_in, y0, y1)

def add_lathe_bm(bm, cx, cz, y_base, profile_ry, segs=40):
    """Add a smooth lathe-turned solid of revolution around vertical axis (cx, cz)."""
    rings = []
    for (r, dy) in profile_ry:
        if r <= 1e-4:
            rings.append([bm.verts.new(v3(cx, cz, y_base + dy))])
        else:
            rings.append([bm.verts.new(v3(cx + r * math.cos(2*math.pi*i/segs),
                                          cz + r * math.sin(2*math.pi*i/segs),
                                          y_base + dy)) for i in range(segs)])
    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        if len(r0) == 1 and len(r1) > 1:
            for i in range(segs):
                bm.faces.new([r0[0], r1[i], r1[(i + 1) % segs]])
        elif len(r1) == 1 and len(r0) > 1:
            for i in range(segs):
                bm.faces.new([r0[i], r1[0], r0[(i + 1) % segs]])
        elif len(r0) > 1 and len(r1) > 1:
            for i in range(segs):
                j = (i + 1) % segs
                bm.faces.new([r0[i], r0[j], r1[j], r1[i]])

# =========================================================================
# PART 1: WALK-IN DRESSING ROOM 3-TIER STEPPED BRASS-COVE COFFERED CEILING
#   Room bounds: X ∈ [4.70, 8.38], Z ∈ [3.56, 6.10]
#   Open dressing aisle: X ∈ [4.70, 7.77], Z ∈ [3.56, 5.495]
#   Wardrobe crowns occupy X >= 7.77 & Z >= 5.495 up to Y = 3.085!
# =========================================================================
plaster_objs = []
brass_objs   = []
gold_objs    = []
bronze_objs  = []
wire_objs    = []
led_objs     = []
lens_objs    = []
crystal_objs = []

# Distinct non-overlapping vertical elevations (25 cm total deep coffer volume!)
Y0 = 3.085  # Outer perimeter flat plaster soffit (meets wardrobe crowns seamlessly!)
Y1 = 3.165  # Tier 1 stepped coffer ceiling (+8.0 cm)
Y2 = 3.245  # Tier 2 stepped coffer ceiling (+8.0 cm)
Y3 = 3.330  # Tier 3 deepest central coffer ceiling (+8.5 cm)

# Nested rectangular coffer apertures (centered cleanly over aisle X=6.235, Z=4.525)
T1 = (4.94, 7.53, 3.80, 5.25)   # 2.59 m x 1.45 m
T2 = (5.14, 7.33, 4.00, 5.05)   # 2.19 m x 1.05 m
T3 = (5.34, 7.13, 4.20, 4.85)   # 1.79 m x 0.65 m

# 1a. Outer perimeter soffit (Y0 = 3.085 .. 3.120) with 4 sleek corner downlight apertures
dl_coords = [
    (4.82, 3.68),
    (7.65, 3.68),
    (4.82, 5.37),
    (7.65, 5.37),
]
outer_holes = [rect_pts(*T1)[::-1]] + [circle_pts(x, z, 0.023, 22)[::-1] for (x, z) in dl_coords]
plaster_objs.append(build_extruded_poly(
    "Dress_OuterSoffit", rect_pts(4.702, 8.378, 3.562, 6.098), outer_holes, Y0, 0.036, mat_plaster, bevel=0.0025
))

# Crisp 2-step architectural wall crown molding along North (Z=3.56) & West (X=4.70) plaster walls
bm_cr = bmesh.new()
add_box_bm(bm_cr, 4.702, 7.77, 3.562, 3.600, Y0 - 0.016, Y0)
add_box_bm(bm_cr, 4.702, 7.77, 3.562, 3.582, Y0 - 0.030, Y0 - 0.016)
add_box_bm(bm_cr, 4.702, 4.740, 3.562, 5.495, Y0 - 0.016, Y0)
add_box_bm(bm_cr, 4.702, 4.722, 3.562, 5.495, Y0 - 0.030, Y0 - 0.016)
plaster_objs.append(create_obj("Dress_Crown", bm_cr, mat_plaster, smooth=False))

# Helper to build one complete nested stepped cove tier (plaster soffit + undercut cove pocket +
# concealed 2700K LED strip + proud chamfered brushed champagne-brass fascia trim!)
def add_coffer_tier(idx, ap_prev, ap_curr, y_prev, y_curr, brass_h, has_inner_hole=True):
    px0, px1, pz0, pz1 = ap_prev
    cx0, cx1, cz0, cz1 = ap_curr
    pocket = 0.075  # 7.5 cm deep hidden undercut cove pocket behind previous tier's brass fascia!

    # Horizontal ceiling tray slab spanning from hidden pocket behind ap_prev inward to ap_curr
    outer = rect_pts(px0 - pocket, px1 + pocket, pz0 - pocket, pz1 + pocket)
    holes = [rect_pts(*ap_curr)[::-1]] if has_inner_hole else []
    slab_h = 0.032 if has_inner_hole else 0.025
    plaster_objs.append(build_extruded_poly(
        f"Dress_Tier{idx}_Slab", outer, holes, y_curr, slab_h, mat_plaster, bevel=0.0025 if has_inner_hole else 0.0
    ))

    # Vertical enclosure riser wall at the back of the hidden undercut cove pocket (y_prev+0.032 -> y_curr)
    bm_w = bmesh.new()
    add_rect_frame_bm(bm_w, px0 - pocket - 0.015, px1 + pocket + 0.015,
                      pz0 - pocket - 0.015, pz1 + pocket + 0.015, 0.016, y_prev + 0.032, y_curr + 0.002)
    # Low 1.1 cm plaster cove baffle lip right behind the brass fascia
    add_rect_frame_bm(bm_w, px0 - 0.020, px1 + 0.020, pz0 - 0.020, pz1 + 0.020, 0.012, y_prev + 0.034, y_prev + 0.045)
    plaster_objs.append(create_obj(f"Dress_Tier{idx}_PocketWall", bm_w, mat_plaster, smooth=False))

    # Precision brushed champagne-brass vertical fascia bar hugging ap_prev's inner rim (1.5 mm PROUD -> ZERO z-fighting!)
    bm_br = bmesh.new()
    b_t = 0.010
    add_rect_frame_bm(bm_br, px0 - 0.0015, px1 + 0.0015, pz0 - 0.0015, pz1 + 0.0015,
                      b_t, y_prev - 0.002, y_prev + brass_h)
    brass_objs.append(create_obj(f"Dress_Tier{idx}_BrassFascia", bm_br, mat_brass, smooth=False))

    # Subtle recessed dark-bronze shadow reveal micro-line right at the upper brass edge (crisp luxury detailing!)
    bm_sh = bmesh.new()
    add_rect_frame_bm(bm_sh, px0 - 0.004, px1 + 0.004, pz0 - 0.004, pz1 + 0.004,
                      0.004, y_prev + brass_h, y_prev + brass_h + 0.005)
    bronze_objs.append(create_obj(f"Dress_Tier{idx}_ShadowLine", bm_sh, mat_bronze, smooth=False))

    # Hidden continuous 2700K golden LED cove strip tucked cleanly inside the 7.5 cm undercut pocket!
    bm_led = bmesh.new()
    add_rect_frame_bm(bm_led, px0 - 0.052, px1 + 0.052, pz0 - 0.052, pz1 + 0.052,
                      0.024, y_prev + 0.042, y_prev + 0.062)
    led_objs.append(create_obj(f"Dress_Tier{idx}_LED", bm_led, mat_led, smooth=False))

# Build all 3 nested stepped architectural coffer tiers!
add_coffer_tier(1, T1, T2, Y0, Y1, brass_h=0.028, has_inner_hole=True)
add_coffer_tier(2, T2, T3, Y1, Y2, brass_h=0.025, has_inner_hole=True)
add_coffer_tier(3, T3, T3, Y2, Y3, brass_h=0.023, has_inner_hole=False)

# 1b. Four sleek deep-recessed anti-glare architectural pin-spot downlights (replacing huge black circles!)
for idx, (dx, dz) in enumerate(dl_coords):
    segs = 24
    # Slim brushed champagne-brass micro-trim collar (r = 22..29 mm)
    bm_tr = bmesh.new()
    r0, r1 = 0.022, 0.029
    rb0 = [bm_tr.verts.new(v3(dx + r0*math.cos(2*math.pi*i/segs), dz + r0*math.sin(2*math.pi*i/segs), Y0 - 0.002)) for i in range(segs)]
    rb1 = [bm_tr.verts.new(v3(dx + r1*math.cos(2*math.pi*i/segs), dz + r1*math.sin(2*math.pi*i/segs), Y0 - 0.002)) for i in range(segs)]
    rt1 = [bm_tr.verts.new(v3(dx + r1*math.cos(2*math.pi*i/segs), dz + r1*math.sin(2*math.pi*i/segs), Y0 + 0.003)) for i in range(segs)]
    for i in range(segs):
        j = (i + 1) % segs
        bm_tr.faces.new([rb0[i], rb1[i], rb1[j], rb0[j]])
        bm_tr.faces.new([rb1[i], rt1[i], rt1[j], rb1[j]])
    brass_objs.append(create_obj(f"Dress_DL_Trim_{idx}", bm_tr, mat_brass, smooth=True))

    # Deep matte dark-bronze anti-glare cylindrical baffle (2.5 cm recessed!)
    bm_bf = bmesh.new()
    bb = [bm_bf.verts.new(v3(dx + 0.022*math.cos(2*math.pi*i/segs), dz + 0.022*math.sin(2*math.pi*i/segs), Y0 - 0.001)) for i in range(segs)]
    bt = [bm_bf.verts.new(v3(dx + 0.018*math.cos(2*math.pi*i/segs), dz + 0.018*math.sin(2*math.pi*i/segs), Y0 + 0.025)) for i in range(segs)]
    for i in range(segs):
        j = (i + 1) % segs
        bm_bf.faces.new([bb[i], bb[j], bt[j], bt[i]])
    bronze_objs.append(create_obj(f"Dress_DL_Baffle_{idx}", bm_bf, mat_bronze, smooth=True))

    # Recessed warm optical lens
    bm_ln = bmesh.new()
    lr = [bm_ln.verts.new(v3(dx + 0.018*math.cos(2*math.pi*i/segs), dz + 0.018*math.sin(2*math.pi*i/segs), Y0 + 0.022)) for i in range(segs)]
    bm_ln.faces.new(lr[::-1])
    lens_objs.append(create_obj(f"Dress_DL_Lens_{idx}", bm_ln, mat_lens, smooth=False))

# =========================================================================
# PART 2: CASCADING LUXURY CRYSTAL & FILIGREE-GOLD BUTTERFLY CHANDELIER (36 BUTTERFLIES!)
#   Graceful double-wave sinusoidal 3D swarm suspended from Y3 = 3.330 m on
#   hairline 0.9 mm metallic wires + micro 6.5 mm turned brass ceiling pins!
# =========================================================================
def sample_bezier_chain(segs_ctrl, per_seg=6):
    pts = []
    for (p0, p1, p2, p3) in segs_ctrl:
        for k in range(per_seg):
            t = k / per_seg
            mt = 1.0 - t
            x = mt**3*p0[0] + 3*mt**2*t*p1[0] + 3*mt*t**2*p2[0] + t**3*p3[0]
            y = mt**3*p0[1] + 3*mt**2*t*p1[1] + 3*mt*t**2*p2[1] + t**3*p3[1]
            pts.append((x, y))
    return pts

# Graceful realistic butterfly forewing & scalloped hindwing outlines (local metres, +X right wing)
FOREWING_OUTLINE = sample_bezier_chain([
    ((0.002, 0.004), (0.018, 0.036), (0.056, 0.068), (0.082, 0.064)),  # Swept leading edge
    ((0.082, 0.064), (0.094, 0.058), (0.086, 0.034), (0.074, 0.018)),  # Rounded wingtip & upper scallop
    ((0.074, 0.018), (0.062, 0.005), (0.032, -0.002), (0.002, -0.002)), # Trailing margin back to thorax
], per_seg=6)

HINDWING_OUTLINE = sample_bezier_chain([
    ((0.002, -0.001), (0.034, 0.000), (0.062, -0.012), (0.064, -0.030)), # Upper edge of hindwing
    ((0.064, -0.030), (0.065, -0.048), (0.048, -0.062), (0.034, -0.058)), # Outer scalloped lobe
    ((0.034, -0.058), (0.022, -0.054), (0.010, -0.034), (0.002, -0.014)), # Inner margin
], per_seg=5)

def add_tube_path_bm(bm, pts3, r, segs=5, closed=False):
    """Sweep a lightweight polygonal filigree wire along 3D points."""
    n = len(pts3)
    rings = []
    up = mu.Vector((0, 0, 1))
    for i in range(n):
        p_prev = pts3[(i - 1) % n] if closed else pts3[max(0, i - 1)]
        p_next = pts3[(i + 1) % n] if closed else pts3[min(n - 1, i + 1)]
        tang = (p_next - p_prev)
        if tang.length < 1e-6:
            tang = mu.Vector((1, 0, 0))
        else:
            tang.normalize()
        ref = up if abs(tang.dot(up)) < 0.92 else mu.Vector((1, 0, 0))
        u_ax = tang.cross(ref).normalized()
        v_ax = tang.cross(u_ax).normalized()
        ring = []
        for k in range(segs):
            a = 2 * math.pi * k / segs
            ring.append(bm.verts.new(pts3[i] + (u_ax * math.cos(a) + v_ax * math.sin(a)) * r))
        rings.append(ring)
    count = n if closed else n - 1
    for i in range(count):
        r0, r1 = rings[i], rings[(i + 1) % n]
        for k in range(segs):
            kn = (k + 1) % segs
            bm.faces.new([r0[k], r1[k], r1[kn], r0[kn]])

def add_wing_pane_bm(bm, pts2, side, fold_rad, xform, scale, thickness=0.0022):
    """Create a subtly cambered 3D crystal wing pane with beveled thickness."""
    # Map 2D (u, v) -> local 3D with gentle wing arch camber & V-dihedral fold
    cf, sf = math.cos(fold_rad), math.sin(fold_rad)
    top_verts = []
    bot_verts = []
    for (u, v) in pts2:
        su = side * u * scale
        sv = v * scale
        # Subtle organic arch camber across wing span
        camber = 0.006 * scale * math.sin(min(1.0, u / 0.09) * math.pi)
        # Rotate around local Y (body axis) by wing dihedral fold_rad
        lx = su * cf - camber * sf
        ly = sv
        lz = su * sf + camber * cf
        p_top = xform @ mu.Vector((lx, ly, lz + thickness * 0.5))
        p_bot = xform @ mu.Vector((lx, ly, lz - thickness * 0.5))
        top_verts.append(bm.verts.new(p_top))
        bot_verts.append(bm.verts.new(p_bot))
    # Center fan vertex for clean triangulation of slightly concave wing outline
    cu = sum(p[0] for p in pts2) / len(pts2)
    cv = sum(p[1] for p in pts2) / len(pts2)
    su, sv = side * cu * scale, cv * scale
    camber = 0.006 * scale * math.sin(min(1.0, cu / 0.09) * math.pi)
    lx = su * cf - camber * sf
    lz = su * sf + camber * cf
    ct = bm.verts.new(xform @ mu.Vector((lx, sv, lz + thickness * 0.5)))
    cb = bm.verts.new(xform @ mu.Vector((lx, sv, lz - thickness * 0.5)))
    n = len(pts2)
    for i in range(n):
        j = (i + 1) % n
        if side > 0:
            bm.faces.new([ct, top_verts[i], top_verts[j]])
            bm.faces.new([cb, bot_verts[j], bot_verts[i]])
            bm.faces.new([top_verts[i], bot_verts[i], bot_verts[j], top_verts[j]])
        else:
            bm.faces.new([ct, top_verts[j], top_verts[i]])
            bm.faces.new([cb, bot_verts[i], bot_verts[j]])
            bm.faces.new([top_verts[j], bot_verts[j], bot_verts[i], top_verts[i]])

def wing_pt3(u, v, side, fold_rad, xform, scale, z_off=0.0):
    cf, sf = math.cos(fold_rad), math.sin(fold_rad)
    su = side * u * scale
    sv = v * scale
    camber = 0.006 * scale * math.sin(min(1.0, u / 0.09) * math.pi) + z_off
    lx = su * cf - camber * sf
    lz = su * sf + camber * cf
    return xform @ mu.Vector((lx, sv, lz))

bm_bf_gold    = bmesh.new()
bm_bf_crystal = bmesh.new()
bm_bf_wires   = bmesh.new()
bm_bf_pins    = bmesh.new()

# Generate 36 sculptural butterflies in 2 intertwining graceful 3D sinusoidal flight ribbons!
butterflies = []
# Stream 1: 20 primary butterflies sweeping gracefully down the full length of Tier 3
for i in range(20):
    u = i / 19.0
    x = 5.38 + u * 1.70
    z = 4.52 + 0.17 * math.sin(u * math.pi * 2.2 + 0.3) + 0.05 * math.cos(i * 2.7)
    # Sweeping catenary-wave drape: highest near ends (2.88m), cascading gracefully down to 2.48m in center!
    y = 2.50 + 0.34 * ((2.0 * u - 1.0) ** 2) + 0.07 * math.sin(u * math.pi * 4.0 + 0.4)
    sc = 0.92 + 0.24 * (0.5 + 0.5 * math.sin(i * 1.9 + 0.5))
    is_filigree = (i % 3 == 1)  # ~33% openwork filigree gold, ~67% glowing frosted crystal!
    yaw = math.atan2(0.17 * math.pi * 2.2 * math.cos(u * math.pi * 2.2 + 0.3), 1.70) + 0.25 * math.sin(i * 2.3)
    pitch = 0.38 + 0.28 * math.sin(i * 1.7)
    roll = 0.32 * math.cos(i * 2.1)
    fold = 0.42 + 0.28 * math.sin(i * 1.45)
    butterflies.append((x, y, z, sc, is_filigree, yaw, pitch, roll, fold))

# Stream 2: 16 companion butterflies weaving slightly higher & offset for lush depth from every angle
for i in range(16):
    u = (i + 0.35) / 16.0
    x = 5.42 + u * 1.62
    z = 4.52 - 0.19 * math.sin(u * math.pi * 2.2 + 0.8) + 0.04 * math.sin(i * 3.1)
    y = 2.66 + 0.26 * ((2.0 * u - 1.0) ** 2) + 0.08 * math.cos(u * math.pi * 3.5)
    sc = 0.72 + 0.20 * (0.5 + 0.5 * math.cos(i * 2.2))
    is_filigree = (i % 3 == 0)
    yaw = math.atan2(-0.19 * math.pi * 2.2 * math.cos(u * math.pi * 2.2 + 0.8), 1.62) - 0.28 * math.cos(i * 1.8)
    pitch = 0.44 + 0.26 * math.cos(i * 1.9)
    roll = -0.35 * math.sin(i * 2.4)
    fold = 0.50 + 0.30 * math.cos(i * 1.6)
    butterflies.append((x, y, z, sc, is_filigree, yaw, pitch, roll, fold))

for (bx, by, bz, sc, is_filigree, yaw, pitch, roll, fold) in butterflies:
    # 1. Tiny turned brushed-brass ceiling pin escutcheon at Y3 = 3.330 m (r = 6.5 mm)
    add_lathe_bm(bm_bf_pins, bx, bz, Y3, [
        (0.0075, 0.0), (0.0075, -0.002), (0.0055, -0.005), (0.0038, -0.010), (0.001, -0.010)
    ], segs=12)

    # 2. Ultra-thin hairline suspension cable (r = 0.85 mm!) dropping straight from ceiling pin to thorax
    wire_top = v3(bx, bz, Y3 - 0.008)
    wire_bot = v3(bx, bz, by + 0.006 * sc)
    add_tube_path_bm(bm_bf_wires, [wire_top, wire_bot], 0.00085, segs=5, closed=False)

    # Local butterfly transform in Blender world space
    # Local +Y = forward flight direction, local +Z = dorsal up, local +X = right wing
    rot = mu.Euler((pitch, roll, yaw), 'XYZ').to_matrix().to_4x4()
    xform = mu.Matrix.Translation(v3(bx, bz, by)) @ rot

    # 3. Sculpted tapered brushed-gold thorax & abdomen + delicate curved antennae
    body_pts = [xform @ mu.Vector((0, (t - 0.42) * 0.052 * sc, -0.002 * sc * (t - 0.5)**2)) for t in [0.0, 0.28, 0.58, 0.82, 1.0]]
    add_tube_path_bm(bm_bf_gold, body_pts, 0.0034 * sc, segs=6, closed=False)
    for side in (-1, 1):
        ant = [
            xform @ mu.Vector((side * 0.001 * sc, 0.024 * sc, 0.001 * sc)),
            xform @ mu.Vector((side * 0.007 * sc, 0.036 * sc, 0.006 * sc)),
            xform @ mu.Vector((side * 0.014 * sc, 0.044 * sc, 0.009 * sc)),
        ]
        add_tube_path_bm(bm_bf_gold, ant, 0.0008 * sc, segs=4, closed=False)

    # 4. Sculpted left & right forewings + hindwings
    for side in (-1, 1):
        f_fold = side * fold
        h_fold = side * (fold * 0.86)  # hindwing subtly flatter for ultra-natural silhouette

        # Outer gold filigree rim wires for both forewing & hindwing
        fw3 = [wing_pt3(u, v, side, f_fold, xform, sc) for (u, v) in FOREWING_OUTLINE]
        hw3 = [wing_pt3(u, v, side, h_fold, xform, sc) for (u, v) in HINDWING_OUTLINE]
        add_tube_path_bm(bm_bf_gold, fw3, 0.0022 * sc, segs=5, closed=True)
        add_tube_path_bm(bm_bf_gold, hw3, 0.0019 * sc, segs=5, closed=True)

        # Delicate internal gold wing venation (radiating veins + filigree cross-arcs)
        fw_veins = [
            [(0.003, 0.004), (0.038, 0.038), (0.076, 0.056)],
            [(0.003, 0.002), (0.044, 0.022), (0.078, 0.034)],
            [(0.003, 0.000), (0.038, 0.008), (0.066, 0.014)],
        ]
        hw_veins = [
            [(0.003, -0.004), (0.034, -0.014), (0.058, -0.028)],
            [(0.003, -0.008), (0.026, -0.028), (0.042, -0.052)],
        ]
        for vp in fw_veins:
            add_tube_path_bm(bm_bf_gold, [wing_pt3(u, v, side, f_fold, xform, sc) for (u, v) in vp], 0.0013 * sc, segs=4, closed=False)
        for vp in hw_veins:
            add_tube_path_bm(bm_bf_gold, [wing_pt3(u, v, side, h_fold, xform, sc) for (u, v) in vp], 0.0012 * sc, segs=4, closed=False)

        if is_filigree:
            # Openwork antique-gold filigree butterfly: add delicate inner filigree scrollwork rings!
            inner_fw = [(u * 0.62 + 0.014, v * 0.60 + 0.006) for (u, v) in FOREWING_OUTLINE[::2]]
            inner_hw = [(u * 0.58 + 0.010, v * 0.58 - 0.006) for (u, v) in HINDWING_OUTLINE[::2]]
            add_tube_path_bm(bm_bf_gold, [wing_pt3(u, v, side, f_fold, xform, sc) for (u, v) in inner_fw], 0.0012 * sc, segs=4, closed=True)
            add_tube_path_bm(bm_bf_gold, [wing_pt3(u, v, side, h_fold, xform, sc) for (u, v) in inner_hw], 0.0011 * sc, segs=4, closed=True)
        else:
            # Luminous frosted-crystal / alabaster winged butterfly!
            add_wing_pane_bm(bm_bf_crystal, FOREWING_OUTLINE, side, f_fold, xform, sc, thickness=0.0022 * sc)
            add_wing_pane_bm(bm_bf_crystal, HINDWING_OUTLINE, side, h_fold, xform, sc, thickness=0.0020 * sc)

gold_objs.append(create_obj("Butterflies_GoldFiligree", bm_bf_gold, mat_gold_fil, smooth=True))
crystal_objs.append(create_obj("Butterflies_CrystalWings", bm_bf_crystal, mat_crystal, smooth=True))
wire_objs.append(create_obj("Butterflies_Wires", bm_bf_wires, mat_wire, smooth=True))
brass_objs.append(create_obj("Butterflies_Pins", bm_bf_pins, mat_brass, smooth=True))

# =========================================================================
# PART 3: BESPOKE ARCHITECTURAL SCULPTED WALNUT & CHAMPAGNE-BRASS BEDROOM FAN
#   Mounted cleanly on Wave B (Y = 3.350 m) at (X = 2.52, Z = 2.26)!
#   True 3D lofted twisted airfoil walnut blades + louvered brass/walnut hub!
# =========================================================================
FX, FZ, FY_CEIL = 2.52, 2.26, 3.350
Y_HUB = 3.035  # Blades sweep cleanly at ~3.03m (31.5 cm below Wave B, generous headroom!)

bm_fan_brass  = bmesh.new()
bm_fan_walnut = bmesh.new()
bm_fan_bronze = bmesh.new()

# 3a. Precision lathe-turned brushed champagne-brass ceiling canopy + recessed shadow collar
add_lathe_bm(bm_fan_brass, FX, FZ, FY_CEIL, [
    (0.082,  0.002), (0.082, -0.006), (0.074, -0.010), (0.074, -0.015),
    (0.068, -0.022), (0.054, -0.044), (0.036, -0.056), (0.020, -0.060),
    (0.014, -0.062),
], segs=44)

# Sleek dark-bronze recessed shadow ring tucked at canopy ceiling seam
add_lathe_bm(bm_fan_bronze, FX, FZ, FY_CEIL, [
    (0.075, -0.009), (0.075, -0.014), (0.071, -0.014), (0.071, -0.009),
], segs=36)

# 3b. Tapered brushed-brass downrod (r = 1.3 cm) + sculpted lower coupling bell
add_lathe_bm(bm_fan_brass, FX, FZ, Y_HUB, [
    (0.013, 0.258), (0.013, 0.082), (0.022, 0.076), (0.038, 0.062), (0.058, 0.052),
], segs=36)

# 3c. Sculpted multi-tiered architectural motor housing (diameter 22.8 cm)
# Upper brushed-brass crown ring + lower brushed-brass bevel ring + flush spun-brass bottom medallion
add_lathe_bm(bm_fan_brass, FX, FZ, Y_HUB, [
    # Upper crown collar
    (0.056,  0.054), (0.098,  0.050), (0.112,  0.042), (0.114,  0.034), (0.104,  0.032),
], segs=48)
add_lathe_bm(bm_fan_brass, FX, FZ, Y_HUB, [
    # Lower chamfered brass trim ring & softly dished spun-brass bottom medallion
    (0.114, -0.026), (0.114, -0.034), (0.106, -0.044), (0.086, -0.052),
    (0.056, -0.057), (0.026, -0.060), (0.001, -0.061),
], segs=48)

# Satin walnut sculpted mid-motor barrel (sits cleanly between upper & lower brass rings)
add_lathe_bm(bm_fan_walnut, FX, FZ, Y_HUB, [
    (0.108,  0.022), (0.115,  0.018), (0.116,  0.000), (0.115, -0.022), (0.108, -0.028),
], segs=48)

# Recessed dark-bronze upper ventilation cavity + bottom concentric accent hairline ring
add_lathe_bm(bm_fan_bronze, FX, FZ, Y_HUB, [
    (0.104,  0.034), (0.104,  0.020), (0.109,  0.020), (0.109,  0.034),
], segs=40)
add_lathe_bm(bm_fan_bronze, FX, FZ, Y_HUB, [
    (0.059, -0.056), (0.059, -0.059), (0.055, -0.059), (0.055, -0.056),
], segs=40)

# 24 machined vertical brushed-brass cooling louver fins around upper ventilation recess
for k in range(24):
    a = 2 * math.pi * k / 24
    ca, sa = math.cos(a), math.sin(a)
    r_in, r_out = 0.103, 0.112
    w_fin = 0.0022
    pts = [
        (r_in, -w_fin), (r_out, -w_fin), (r_out, w_fin), (r_in, w_fin)
    ]
    v_b = [bm_fan_brass.verts.new(v3(FX + pr*ca - pw*sa, FZ + pr*sa + pw*ca, Y_HUB + 0.021)) for (pr, pw) in pts]
    v_t = [bm_fan_brass.verts.new(v3(FX + pr*ca - pw*sa, FZ + pr*sa + pw*ca, Y_HUB + 0.034)) for (pr, pw) in pts]
    for i in range(4):
        j = (i + 1) % 4
        bm_fan_brass.faces.new([v_b[i], v_b[j], v_t[j], v_t[i]])

# 3d. THREE TRUE 3D LOFTED HAND-CARVED SOLID-WALNUT AIRFOIL BLADES (1.36 m / 53.5" sweep!)
def add_sculpted_airfoil_blade(bm_wood, bm_yoke, angle_rad):
    ca, sa = math.cos(angle_rad), math.sin(angle_rad)

    def to_world(r_span, c_chord, y_thick):
        # Rotate (r_span, c_chord) in XZ plane by angle_rad around (FX, FZ)
        wx = FX + r_span * ca - c_chord * sa
        wz = FZ + r_span * sa + c_chord * ca
        return v3(wx, wz, Y_HUB + y_thick)

    # 18 radial stations from blade root (r=0.102m) to gracefully rounded wingtip (r=0.680m)
    stations = 18
    prof_n = 16  # Smooth closed NACA-inspired cambered airfoil cross-section
    rings = []

    for s_idx in range(stations + 1):
        u = s_idx / stations
        r = 0.102 + u * 0.578  # 0.102 .. 0.680 m

        # Organic scimitar paddle chord width: sleek root (5.8cm) -> sculpted belly (15.4cm) -> rounded tip!
        if u < 0.88:
            chord = 0.056 + 0.100 * math.sin((u / 0.88) ** 0.72 * math.pi * 0.82)
        else:
            # Smooth elliptical rounded wingtip taper
            tu = (u - 0.88) / 0.12
            tip_base = 0.056 + 0.100 * math.sin(math.pi * 0.82)
            chord = max(0.008, tip_base * math.sqrt(max(0.0, 1.0 - tu * tu)))

        # Swept scimitar centerline curve in chord direction
        sweep_c = 0.038 * math.sin(u * math.pi * 1.12) - 0.015 * (u ** 2)
        # Graceful subtle upward dihedral scoop toward tip (+1.6 cm)
        dihedral_y = 0.016 * (u ** 1.8) - 0.002
        # True aerodynamic twist: 15.5 deg at root -> 6.8 deg at tip!
        twist = math.radians(15.5 * (1.0 - u) + 6.8 * u)
        ct, st = math.cos(twist), math.sin(twist)
        # Blade thickness tapers organically from 15 mm at root to 4.5 mm at tip
        thick = (0.015 * (1.0 - 0.68 * u)) * (math.sqrt(max(0.05, 1.0 - max(0.0, (u - 0.88) / 0.12)**2)))

        ring = []
        for k in range(prof_n):
            phi = 2.0 * math.pi * k / prof_n
            # Parameterize smooth teardrop airfoil (rounded leading edge at phi=0, sleek trailing edge at phi=pi)
            xc = 0.5 * math.cos(phi)  # -0.5 (trailing) .. +0.5 (leading)
            half_t = 0.5 * thick * math.sin(phi) * (0.72 + 0.36 * (xc + 0.5))
            # Subtle upper convex camber & lower aerodynamic scoop
            camber = 0.0055 * (1.0 - 4.0 * xc * xc) * (1.0 - 0.4 * u)
            lc = xc * chord
            ly = half_t + camber
            # Apply twist
            tc = lc * ct - ly * st + sweep_c
            ty = lc * st + ly * ct + dihedral_y
            ring.append(bm_wood.verts.new(to_world(r, tc, ty)))
        rings.append(ring)

    for s_idx in range(stations):
        r0, r1 = rings[s_idx], rings[s_idx + 1]
        for k in range(prof_n):
            kn = (k + 1) % prof_n
            bm_wood.faces.new([r0[k], r1[k], r1[kn], r0[kn]])
    # Cap tip & root cleanly
    bm_wood.faces.new(rings[0][::-1])
    bm_wood.faces.new(rings[-1])

    # Precision machined brushed-brass blade-root mounting yoke clasping root (r=0.105..0.175)
    # Follows blade root twist cleanly!
    y_twist = math.radians(14.5)
    ct, st = math.cos(y_twist), math.sin(y_twist)
    y_verts = []
    for (rr, cc, yy) in [
        (0.104, -0.026, -0.010), (0.178, -0.022, -0.008), (0.178, 0.022, -0.008), (0.104, 0.026, -0.010),
        (0.104, -0.026,  0.009), (0.178, -0.022,  0.007), (0.178, 0.022,  0.007), (0.104, 0.026,  0.009),
    ]:
        tc = cc * ct - yy * st + 0.004
        ty = cc * st + yy * ct - 0.002
        y_verts.append(bm_yoke.verts.new(to_world(rr, tc, ty)))
    for f in [(0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)]:
        bm_yoke.faces.new([y_verts[i] for i in f])

    # Twin recessed brushed-brass cap-head fasteners on underside of blade yoke
    for fc in (-0.011, 0.011):
        rr = 0.156
        tc = fc * ct + 0.008 * st + 0.004
        ty = fc * st - 0.009 * ct - 0.002
        wx = FX + rr * ca - tc * sa
        wz = FZ + rr * sa + tc * ca
        add_lathe_bm(bm_yoke, wx, wz, Y_HUB + ty, [
            (0.0048, 0.002), (0.0048, -0.0025), (0.0036, -0.0035), (0.0005, -0.0035)
        ], segs=12)

for i in range(3):
    add_sculpted_airfoil_blade(bm_fan_walnut, bm_fan_brass, i * 2.0 * math.pi / 3.0 + 0.42)

fan_walnut_obj = create_obj("BedroomFan_Walnut", bm_fan_walnut, mat_walnut, smooth=True)
fan_brass_obj  = create_obj("BedroomFan_Brass",  bm_fan_brass,  mat_fan_brs, smooth=True)
fan_bronze_obj = create_obj("BedroomFan_Bronze", bm_fan_bronze, mat_fan_brz, smooth=True)

# Clean radial walnut wood grain UVs along each sculpted fan blade
uv_fw = fan_walnut_obj.data.uv_layers.new(name="UVMap")
for poly in fan_walnut_obj.data.polygons:
    for li in poly.loop_indices:
        co = fan_walnut_obj.data.vertices[fan_walnut_obj.data.loops[li].vertex_index].co
        dx, dy = co.x - FX, (-co.y) - FZ
        rad = math.hypot(dx, dy)
        ang = math.atan2(dy, dx)
        uv_fw.data[li].uv = (rad * 1.45, ang * 0.45 + co.z * 2.0)

# =========================================================================
# JOIN DRESSING ROOM CEILING & BUTTERFLY PARTS + BUILD UV0 & UV1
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

dress_plaster = join_group(plaster_objs, "DressCeiling_Plaster")
dress_brass   = join_group(brass_objs,   "DressCeiling_Brass")
dress_gold    = join_group(gold_objs,    "DressButterfly_Gold")
dress_bronze  = join_group(bronze_objs,  "DressCeiling_Bronze")
dress_wires   = join_group(wire_objs,    "DressButterfly_Wires")
dress_led     = join_group(led_objs,     "DressCeiling_LED")
dress_lens    = join_group(lens_objs,    "DressCeiling_Lens")
dress_crystal = join_group(crystal_objs, "DressButterfly_Crystal")

# UV0 (1.52m real-world plaster scale) + UV1 (clean non-overlapping Lightmap atlas for Cycles!)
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

    uv1 = mesh.uv_layers.new(name="Lightmap")
    mesh.uv_layers.active = uv1
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.015, area_weight=0.0, correct_aspect=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    mesh.uv_layers.active = uv0

setup_plaster_uvs(dress_plaster)

for obj in [dress_brass, dress_gold, dress_bronze, dress_wires, dress_led, dress_lens, dress_crystal, fan_brass_obj, fan_bronze_obj]:
    mesh = obj.data
    if not mesh.uv_layers:
        uv = mesh.uv_layers.new(name="UVMap")
        for poly in mesh.polygons:
            for li in poly.loop_indices:
                co = mesh.vertices[mesh.loops[li].vertex_index].co
                uv.data[li].uv = ((co.x - co.y) * 1.8, co.z * 3.0)

# =========================================================================
# CYCLES METAL GPU BAKE FOR DRESSING ROOM 3-TIER INDIRECT COVE LIGHT & AO!
# =========================================================================
scene.render.engine = 'CYCLES'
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
except Exception:
    scene.cycles.device = 'CPU'

scene.cycles.samples = 128
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 6
scene.cycles.diffuse_bounces = 4
scene.cycles.sample_clamp_indirect = 8.0

world = bpy.data.worlds.new("DressBakeWorld")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.0, 0.0, 0.0, 1.0)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.0
scene.world = world

# Hide bedroom fan & butterflies during ceiling cove bake so butterflies don't cast blotchy shadows on ceiling
for o in [fan_walnut_obj, fan_brass_obj, fan_bronze_obj, dress_gold, dress_crystal, dress_wires, dress_lens]:
    o.hide_render = True

# Temporary dressing room walls & floor for realistic warm bounce
bm_droom = bmesh.new()
add_box_bm(bm_droom, 4.65, 8.42, 3.52, 6.14, -0.05, 0.0)
add_box_bm(bm_droom, 4.65, 4.70, 3.52, 6.14, 0.0, Y0)
add_box_bm(bm_droom, 8.38, 8.43, 3.52, 6.14, 0.0, Y0)
add_box_bm(bm_droom, 4.65, 8.42, 3.52, 3.56, 0.0, Y0)
add_box_bm(bm_droom, 4.65, 8.42, 6.10, 6.15, 0.0, Y0)
temp_droom = create_obj("_TempDressRoom", bm_droom, make_mat("_TempDW", (0.52, 0.45, 0.37), rough=0.95), smooth=False)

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

print("Baking Cycles 2700K 3-tier dressing cove lighting (1024x1024, 128 samples)...", flush=True)
cove_lin = bake_map(dress_plaster, "DressCoveBake", "DIFFUSE", size=1024, pass_filter={'DIRECT', 'INDIRECT'})
print("Dress cove percentiles:", np.percentile(cove_lin, [5, 50, 80, 92, 99]), flush=True)
ref_scale = max(0.35, float(np.percentile(cove_lin, 93.0)) * 0.45)
cove_norm = cove_lin / ref_scale
cove_tone = cove_norm / (1.0 + 0.80 * cove_norm)
cove_srgb = np.clip(np.power(np.clip(cove_tone, 0.0, 1.0), 1.0 / 2.2) * 255.0, 0, 255).astype(np.uint8)
Image.fromarray(cove_srgb).filter(ImageFilter.GaussianBlur(1.4)).save(OUT_COVE, quality=94)

print("Baking Cycles short-range crevice AO (0.35m, 1024x1024)...", flush=True)
temp_droom.hide_render = True
ao_mat = bpy.data.materials.new("DressAO_BakeMat")
ao_mat.use_nodes = True
ao_nodes = ao_mat.node_tree.nodes
ao_links = ao_mat.node_tree.links
ao_nodes.clear()
n_out = ao_nodes.new("ShaderNodeOutputMaterial")
n_emit = ao_nodes.new("ShaderNodeEmission")
n_ao = ao_nodes.new("ShaderNodeAmbientOcclusion")
n_ao.samples = 16
n_ao.inputs["Distance"].default_value = 0.35
ao_links.new(n_ao.outputs["AO"], n_emit.inputs["Color"])
ao_links.new(n_emit.outputs["Emission"], n_out.inputs["Surface"])

orig_m = dress_plaster.data.materials[0]
dress_plaster.data.materials[0] = ao_mat
scene.cycles.samples = 16
ao_lin = bake_map(dress_plaster, "DressAOBake", "EMIT", size=1024)
dress_plaster.data.materials[0] = orig_m
bpy.data.materials.remove(ao_mat)

print("Dress AO percentiles:", np.percentile(ao_lin, [2, 15, 50, 85, 99]), flush=True)
ao_soft = 0.40 + 0.60 * np.clip(ao_lin, 0.0, 1.0)
ao_u8 = np.clip(ao_soft * 255.0, 0, 255).astype(np.uint8)
Image.fromarray(ao_u8).filter(ImageFilter.GaussianBlur(0.8)).save(OUT_AO, quality=93)

# Remove temp bake room & unhide everything for GLB export
bpy.data.objects.remove(temp_droom, do_unlink=True)
export_objs = [
    dress_plaster, dress_brass, dress_gold, dress_bronze, dress_wires,
    dress_led, dress_lens, dress_crystal,
    fan_walnut_obj, fan_brass_obj, fan_bronze_obj,
]
for o in export_objs:
    o.hide_render = False
    print(f"Export {o.name}: {len(o.data.vertices)} verts, {len(o.data.polygons)} polys", flush=True)

bpy.ops.object.select_all(action='DESELECT')
for o in export_objs:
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
