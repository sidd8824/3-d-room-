"""Generate seamless PBR textures for interlocking curved-hexagon radial walnut parquet.

Exact mathematical tessellation:
- Regular pointy-top hexagonal lattice (4 x 4 = 16 unique tiles per periodic patch).
- Each hexagon's 6 edges alternate convex (+b) and concave (-b) circular arcs of sagitta b = 0.24 * R.
- Adjacent tiles share the exact same circle with opposite parity, giving 100% gap-free interlocking.
- Each tile contains 18 radial wood veneer wedges sampled from the Poly Haven walnut veneer scan,
  with radial wood grain, natural per-wedge & per-tile walnut tone variation matching the reference,
  and analytical 3D V-bevel micro-grooves in the normal & roughness maps.
"""
import math
import os
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VENEER_COL = os.path.join(ROOT, "src", "textures", "daylight", "veneer-color.jpg")
VENEER_NRM = os.path.join(ROOT, "src", "textures", "daylight", "veneer-normal.jpg")
VENEER_RGH = os.path.join(ROOT, "src", "textures", "daylight", "veneer-rough.jpg")

OUT_COL = os.path.join(ROOT, "src", "textures", "radial-parquet-albedo.jpg")
OUT_NRM = os.path.join(ROOT, "src", "textures", "radial-parquet-normal.jpg")
OUT_RGH = os.path.join(ROOT, "src", "textures", "radial-parquet-rough.jpg")

# Periodic lattice: NX x NY pointy-top hexes (NY must be even).
# Width / Height = (NX * sqrt(3)) / (NY * 1.5). For 4x4: 1.1547005.
NX, NY = 4, 4
W = 2048
H = round(W / (NX * math.sqrt(3.0) / (NY * 1.5)))  # 1774 px -> exact 1:1 world aspect
R = 1.0  # circumradius in lattice units
DX = math.sqrt(3.0) * R
DY = 1.5 * R
PX = NX * DX
PY = NY * DY

# Alternating convex/concave circular arc parameters
SAGITTA = 0.235 * R
RC = ((0.5 * R) ** 2 + SAGITTA ** 2) / (2.0 * SAGITTA)
CENTER_OFF = RC - SAGITTA  # distance from chord midpoint to arc circle center

N_WEDGES = 18


def load_source(path, mode="RGB"):
    img = Image.open(path).convert(mode)
    return np.asarray(img, dtype=np.float32) / 255.0


def sample_bilinear(tex, u, v):
    th, tw = tex.shape[:2]
    x = (u % 1.0) * tw
    y = (v % 1.0) * th
    x0 = np.floor(x).astype(np.int32) % tw
    y0 = np.floor(y).astype(np.int32) % th
    x1 = (x0 + 1) % tw
    y1 = (y0 + 1) % th
    fx = (x - np.floor(x))[..., None] if tex.ndim == 3 else (x - np.floor(x))
    fy = (y - np.floor(y))[..., None] if tex.ndim == 3 else (y - np.floor(y))
    c00 = tex[y0, x0]
    c10 = tex[y0, x1]
    c01 = tex[y1, x0]
    c11 = tex[y1, x1]
    return (c00 * (1 - fx) + c10 * fx) * (1 - fy) + (c01 * (1 - fx) + c11 * fx) * fy


def curved_hex_sdf(px, py):
    """Exact signed distance to the alternating convex/concave curved hexagon centered at (0,0).
    Negative inside, positive outside, 0 on the interlocking boundary.
    Also returns outward unit normal (nx, ny) of the closest curved edge.
    """
    # Pointy-top hex vertices at 30 + k*60 deg; edge k has outward normal at 60 + k*60 deg.
    sdf = np.full_like(px, -1e9)
    best_nx = np.zeros_like(px)
    best_ny = np.zeros_like(px)
    apothem = (math.sqrt(3.0) * 0.5) * R

    for k in range(6):
        ang = math.radians(60.0 * k + 60.0)
        nx, ny = math.cos(ang), math.sin(ang)
        mx, my = apothem * nx, apothem * ny
        if k % 2 == 0:
            # Convex outward arc: circle center is inside at M - CENTER_OFF * N
            ox, oy = mx - CENTER_OFF * nx, my - CENTER_OFF * ny
            vx, vy = px - ox, py - oy
            dist = np.hypot(vx, vy)
            d = dist - RC  # <= 0 inside
            inv = 1.0 / np.maximum(dist, 1e-6)
            enx, eny = vx * inv, vy * inv
        else:
            # Concave inward arc: circle center is outside at M + CENTER_OFF * N
            ox, oy = mx + CENTER_OFF * nx, my + CENTER_OFF * ny
            vx, vy = px - ox, py - oy
            dist = np.hypot(vx, vy)
            d = RC - dist  # <= 0 inside
            inv = 1.0 / np.maximum(dist, 1e-6)
            enx, eny = -vx * inv, -vy * inv

        mask = d > sdf
        sdf = np.where(mask, d, sdf)
        best_nx = np.where(mask, enx, best_nx)
        best_ny = np.where(mask, eny, best_ny)

    return sdf, best_nx, best_ny


def generate():
    print(f"Generating {W}x{H} radial curved-hex walnut parquet PBR maps...")
    src_col = load_source(VENEER_COL, "RGB")
    src_nrm = load_source(VENEER_NRM, "RGB") * 2.0 - 1.0
    src_rgh = load_source(VENEER_RGH, "L")

    # Normalize source veneer color so we can tint each tile & wedge accurately to the reference palette
    mean_rgb = src_col.mean(axis=(0, 1))
    grain_factor = src_col / np.maximum(mean_rgb, 1e-4)

    # World coordinates in periodic patch [0, PX) x [0, PY)
    xs = (np.arange(W, dtype=np.float32) + 0.5) / W * PX
    ys = (np.arange(H, dtype=np.float32) + 0.5) / H * PY
    gx, gy = np.meshgrid(xs, ys)

    # Step 1: Assign every pixel to its nearest regular pointy-top hex center (Voronoi cell)
    best_d2 = np.full((H, W), 1e9, dtype=np.float32)
    tile_row = np.zeros((H, W), dtype=np.int32)
    tile_col = np.zeros((H, W), dtype=np.int32)
    rel_x = np.zeros((H, W), dtype=np.float32)
    rel_y = np.zeros((H, W), dtype=np.float32)

    for row in range(NY):
        for col in range(NX):
            cx = (col + (0.5 if row % 2 else 0.0)) * DX
            cy = row * DY
            dx_p = ((gx - cx + PX * 0.5) % PX) - PX * 0.5
            dy_p = ((gy - cy + PY * 0.5) % PY) - PY * 0.5
            d2 = dx_p * dx_p + dy_p * dy_p
            better = d2 < best_d2
            best_d2 = np.where(better, d2, best_d2)
            tile_row = np.where(better, row, tile_row)
            tile_col = np.where(better, col, tile_col)
            rel_x = np.where(better, dx_p, rel_x)
            rel_y = np.where(better, dy_p, rel_y)

    # Step 2: Check the 3 concave edges (k = 1, 3, 5) of the Voronoi hex.
    # Across each concave edge, the neighboring hex's convex lobe bulges inward with circle (O_k, RC).
    apothem = (math.sqrt(3.0) * 0.5) * R
    # Outward edge normals at 60*k deg (pointy-top hex vertices at 30 + 60*k deg, edges at 0, 60, 120, 180, 240, 300 deg)
    edge_dirs = [(math.cos(math.radians(60.0 * k)), math.sin(math.radians(60.0 * k))) for k in range(6)]
    # Corresponding (d_row, d_col_even, d_col_odd) neighbor offsets for pointy-top hexes:
    # k=0 (0 deg, +X): (0, +1, +1)
    # k=1 (60 deg, +X/+Y): (+1, 0, +1)
    # k=2 (120 deg, -X/+Y): (+1, -1, 0)
    # k=3 (180 deg, -X): (0, -1, -1)
    # k=4 (240 deg, -X/-Y): (-1, -1, 0)
    # k=5 (300 deg, +X/-Y): (-1, 0, +1)
    nb_offsets = [
        (0, 1, 1),
        (1, 0, 1),
        (1, -1, 0),
        (0, -1, -1),
        (-1, -1, 0),
        (-1, 0, 1),
    ]

    orig_rx = rel_x.copy()
    orig_ry = rel_y.copy()
    orig_row = tile_row.copy()
    orig_col = tile_col.copy()

    # Track minimum unsigned distance to any interlocking curved boundary + outward edge normal
    edge_dist = np.full((H, W), 1e9, dtype=np.float32)
    edge_nx = np.zeros((H, W), dtype=np.float32)
    edge_ny = np.zeros((H, W), dtype=np.float32)

    for k in (1, 3, 5):
        nx, ny = edge_dirs[k]
        mx, my = apothem * nx, apothem * ny
        ox, oy = mx + CENTER_OFF * nx, my + CENTER_OFF * ny
        vx, vy = orig_rx - ox, orig_ry - oy
        dist = np.hypot(vx, vy)
        stolen = dist < RC
        # Neighbor center is at +DX * (nx, ny) relative to orig center
        nb_rx = orig_rx - DX * nx
        nb_ry = orig_ry - DX * ny
        dr, dc_even, dc_odd = nb_offsets[k]
        nb_row = (orig_row + dr) % NY
        nb_col = (orig_col + np.where((orig_row % 2) == 0, dc_even, dc_odd)) % NX

        tile_row = np.where(stolen, nb_row, tile_row)
        tile_col = np.where(stolen, nb_col, tile_col)
        rel_x = np.where(stolen, nb_rx, rel_x)
        rel_y = np.where(stolen, nb_ry, rel_y)

    # Step 3: Now every pixel has its EXACT owning tile (tile_row, tile_col) and (rel_x, rel_y).
    # Compute exact distance to the closest of the 6 curved arcs of its owning tile!
    # Restrict each arc check to its angular sector (with generous +/-18 deg overlap for convex lobes).
    pix_ang = np.arctan2(rel_y, rel_x)  # [-pi, pi]
    for k in range(6):
        ang_k = math.radians(60.0 * k)
        nx, ny = edge_dirs[k]
        mx, my = apothem * nx, apothem * ny
        # Angular difference from edge normal
        da = np.abs(((pix_ang - ang_k + math.pi) % (2.0 * math.pi)) - math.pi)
        in_sector = da < math.radians(52.0)
        if k % 2 == 0:
            # Convex edge: circle center inside at M - CENTER_OFF * N, inside means dist <= RC
            ox, oy = mx - CENTER_OFF * nx, my - CENTER_OFF * ny
            vx, vy = rel_x - ox, rel_y - oy
            dist = np.hypot(vx, vy)
            d_in = np.maximum(RC - dist, 0.0)
            inv = 1.0 / np.maximum(dist, 1e-6)
            enx, eny = vx * inv, vy * inv
        else:
            # Concave edge: circle center outside at M + CENTER_OFF * N, inside means dist >= RC
            ox, oy = mx + CENTER_OFF * nx, my + CENTER_OFF * ny
            vx, vy = rel_x - ox, rel_y - oy
            dist = np.hypot(vx, vy)
            d_in = np.maximum(dist - RC, 0.0)
            inv = 1.0 / np.maximum(dist, 1e-6)
            enx, eny = -vx * inv, -vy * inv

        closer = in_sector & (d_in < edge_dist)
        edge_dist = np.where(closer, d_in, edge_dist)
        edge_nx = np.where(closer, enx, edge_nx)
        edge_ny = np.where(closer, eny, edge_ny)

    tile_id = tile_row * NX + tile_col

    # Polar coordinates inside each tile
    rad = np.hypot(rel_x, rel_y)
    theta = np.arctan2(rel_y, rel_x)  # [-pi, pi]

    # Deterministic per-tile rotation offset (small, natural) and rich reference walnut tone classes
    rng = np.random.default_rng(2026)
    # 4 natural walnut archetypes directly sampled from the reference photo:
    # 0: warm golden-chestnut, 1: medium roasted walnut, 2: deep espresso walnut, 3: high-contrast honey-walnut
    archetypes = np.array([
        [0.44, 0.255, 0.135],  # warm golden-chestnut (top tile)
        [0.39, 0.235, 0.132],  # medium walnut (left tile)
        [0.245, 0.155, 0.105], # deep dark espresso walnut (right tile)
        [0.43, 0.250, 0.138],  # warm honey-walnut starburst (bottom tile)
    ], dtype=np.float32)
    # Arrange 16 tiles with balanced non-clustering variation (no two deep dark tiles adjacent)
    tile_arch = np.array([
        0, 2, 1, 3,
        1, 3, 0, 2,
        2, 0, 3, 1,
        3, 1, 2, 0,
    ], dtype=np.int32)
    tile_base = archetypes[tile_arch] * rng.uniform(0.94, 1.06, (16, 1)).astype(np.float32)
    tile_rot = rng.uniform(0, 2 * math.pi / N_WEDGES, 16).astype(np.float32)
    tile_contrast = np.where(tile_arch == 3, 0.24, np.where(tile_arch == 2, 0.13, 0.17)).astype(np.float32)

    # Radial wedge index (0..N_WEDGES-1)
    ang_shifted = (theta + tile_rot[tile_id]) % (2.0 * math.pi)
    wedge_f = ang_shifted / (2.0 * math.pi) * N_WEDGES
    wedge_id = np.floor(wedge_f).astype(np.int32) % N_WEDGES
    wedge_frac = wedge_f - np.floor(wedge_f)  # [0, 1) across the wedge
    # Distance to nearest radial wedge seam in world lattice units
    wedge_arc_dist = np.minimum(wedge_frac, 1.0 - wedge_frac) * (2.0 * math.pi / N_WEDGES) * rad

    # Unique per-(tile, wedge) grain offset, tone shift, and sheen variation
    tw_id = tile_id * N_WEDGES + wedge_id
    n_tw = 16 * N_WEDGES
    w_u_off = rng.uniform(0.0, 1.0, n_tw).astype(np.float32)
    w_v_off = rng.uniform(0.0, 1.0, n_tw).astype(np.float32)
    w_flip = rng.choice([-1.0, 1.0], n_tw).astype(np.float32)
    # Natural light/dark wedge alternation (stronger on sunburst tiles, subtle on espresso tiles)
    w_tone_raw = rng.normal(0.0, 0.65, n_tw).astype(np.float32)
    # Add gentle alternating bias so adjacent wedges visibly contrast like hand-laid marquetry
    alt = np.where((np.arange(n_tw) % 2) == 0, 0.35, -0.35).astype(np.float32)
    w_tone = np.clip(w_tone_raw + alt, -1.25, 1.25)
    w_warmth = rng.uniform(-0.04, 0.05, n_tw).astype(np.float32)
    w_rough_shift = rng.uniform(-0.06, 0.06, n_tw).astype(np.float32)

    # Local polar coordinates inside each wedge:
    # Wood grain in veneer-color.jpg runs along V (vertical) or U? Let's sample radially along grain!
    # Check veneer-color.jpg orientation: grain runs horizontally (along U), so map rad -> U, arc -> V!
    wedge_center_ang = (wedge_id + 0.5) * (2.0 * math.pi / N_WEDGES) - tile_rot[tile_id]
    ca = np.cos(wedge_center_ang)
    sa = np.sin(wedge_center_ang)
    # Radial coordinate along wedge centerline and tangential coordinate across wedge
    loc_r = rel_x * ca + rel_y * sa
    loc_t = -rel_x * sa + rel_y * ca

    # Sample real walnut veneer scan along the wedge grain (scale ~0.55 repeats per tile radius)
    u_tex = loc_r * 0.42 * w_flip[tw_id] + w_u_off[tw_id]
    v_tex = loc_t * 0.85 + w_v_off[tw_id]

    g_col = sample_bilinear(grain_factor, u_tex, v_tex)
    g_nrm = sample_bilinear(src_nrm, u_tex, v_tex)
    g_rgh = sample_bilinear(src_rgh, u_tex, v_tex)

    # Rotate veneer tangent-space normal into tile world space along each radial wedge
    gnx = g_nrm[..., 0] * w_flip[tw_id]
    gny = g_nrm[..., 1]
    gnz = g_nrm[..., 2]
    wnx = gnx * ca - gny * sa
    wny = gnx * sa + gny * ca
    wnz = gnz

    # Compose albedo: tile base walnut tone * per-wedge tonal shift * real walnut grain
    tone_mult = 1.0 + w_tone[tw_id] * tile_contrast[tile_id]
    base = tile_base[tile_id] * tone_mult[..., None]
    # Warmth shift (more amber/honey on lighter wedges, slightly cooler cocoa on darker wedges)
    base[..., 0] *= (1.0 + w_warmth[tw_id])
    base[..., 2] *= (1.0 - w_warmth[tw_id] * 0.8)
    albedo = base * (0.22 + 0.78 * g_col)

    # Subtle radial center darkening where all 18 veneers converge
    center_ao = 0.88 + 0.12 * np.clip(rad / 0.045, 0.0, 1.0)
    albedo *= center_ao[..., None]

    # 1) Crisp V-bevel interlocking tile grooves (edge_dist >= 0 inside tile)
    groove_w = 0.0085 * R   # ~2.6 mm physical V-bevel half-width (sharp & architectural!)
    seam_core = 0.0028 * R  # ~0.8 mm dark shadow groove core
    bevel_t = np.clip((edge_dist - seam_core) / (groove_w - seam_core), 0.0, 1.0)
    groove_ao = 0.24 + 0.76 * np.sqrt(bevel_t)
    albedo *= groove_ao[..., None]

    # 2) Ultra-fine hairline marquetry seam between the 18 radial wedges
    wedge_seam = np.clip(wedge_arc_dist / (0.0028 * R), 0.0, 1.0)
    wedge_ao = 0.74 + 0.26 * wedge_seam
    albedo *= wedge_ao[..., None]

    # Compose Normal Map: radial wood grain + V-bevel tile edges + micro wedge seam
    # Smoothly tilt normal outward along the beveled edge of each curved tile
    bevel_slope = np.where(edge_dist < groove_w, (1.0 - bevel_t) * 0.65, 0.0)
    # Zero out slope right inside the dark groove floor so it doesn't shimmer
    bevel_slope = np.where(edge_dist < seam_core, 0.0, bevel_slope)
    # Flip Y for OpenGL normal convention (Three.js expects +Y up in UV space)
    nx_tot = wnx * 0.42 + edge_nx * bevel_slope
    ny_tot = -(wny * 0.42 + edge_ny * bevel_slope)
    nz_tot = np.maximum(wnz, 0.5)
    n_len = np.sqrt(nx_tot * nx_tot + ny_tot * ny_tot + nz_tot * nz_tot)
    nx_tot /= n_len
    ny_tot /= n_len
    nz_tot /= n_len
    normal_rgb = np.stack([nx_tot * 0.5 + 0.5, ny_tot * 0.5 + 0.5, nz_tot * 0.5 + 0.5], axis=-1)

    # Compose Roughness Map: satin-oiled walnut (0.36..0.56) + per-wedge sheen + matte grooves (0.88)
    rough = 0.40 + (g_rgh - 0.5) * 0.24 + w_rough_shift[tw_id]
    # Slightly glossier on lighter honey wedges, more satin on dark espresso tiles
    rough = np.where(tile_arch[tile_id] == 2, rough + 0.04, rough)
    rough = np.where(edge_dist < groove_w, 0.40 + 0.48 * (1.0 - bevel_t), rough)
    rough = np.clip(rough, 0.26, 0.90)

    # Convert linear-ish albedo to crisp sRGB and save optimized JPEGs
    albedo_srgb = np.clip(albedo, 0.0, 1.0)
    Image.fromarray((albedo_srgb * 255).astype(np.uint8), mode="RGB").save(OUT_COL, quality=92, optimize=True)
    Image.fromarray((np.clip(normal_rgb, 0.0, 1.0) * 255).astype(np.uint8), mode="RGB").save(OUT_NRM, quality=90, optimize=True)
    Image.fromarray((rough * 255).astype(np.uint8), mode="L").save(OUT_RGH, quality=88, optimize=True)

    for p in (OUT_COL, OUT_NRM, OUT_RGH):
        print(f"  wrote {os.path.relpath(p, ROOT)} ({os.path.getsize(p):,} bytes)")


if __name__ == "__main__":
    generate()
