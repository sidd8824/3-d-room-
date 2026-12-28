"""Generate ultra-crisp, zero-cartoon, photographic-grade PBR surface textures
for Room 2 (Kids' Sculptural Suite) in src/kids/assets/:

1. kids-marble.jpg       (2048x2048): Cool alabaster-white Statuario/Calacatta
                                      marble with rich multi-scale fBm diagonal
                                      cool-grey & warm-taupe crystalline veining,
                                      branching spider-veins, and calcite depth.
2. kids-oak-albedo.jpg   (2048x2048): Pale honey-blond matte European wide-plank
   kids-oak-normal.jpg   (2048x2048)  oak (10 wide vertical planks, staggered
   kids-oak-rough.jpg    (2048x2048)  end-joints, fine fibers, cathedral rings,
                                      1.5mm warm micro-bevels, rough 0.48..0.68).
3. kids-rug.jpg          (1024x1024): Luxury slate-taupe hand-woven wool rug with
   kids-rug-normal.jpg   (1024x1024)  organic micro-boucle weave, subtle tonal
                                      ivory-grey stone veins, stitched binding.
4. city-garden-view.jpg  (2048x1152): Photorealistic Cycles-rendered high-key
                                      sunlit luxury city skyline in morning haze
                                      + crisp feathery 3D tropical palm fronds &
                                      balcony greenery in the lower right.
5. kids-screen-art.jpg   (1280x720) : Museum-quality minimalist sculptural lime
                                      plaster & champagne-gold leaf relief art.
"""
import math
import random
import tempfile
import time
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "src" / "kids" / "assets"
OUT_DIR.mkdir(parents=True, exist_ok=True)


# =============================================================================
# Core Seamless Periodic 2D Gradient Noise & Utilities
# =============================================================================

def periodic_perlin(u, v, fx, fy, rng):
    """True C2 quintic periodic 2D Perlin gradient noise on integer lattice (fx, fy).
    Strictly tileable across [0, 1) x [0, 1) even when u, v are domain-warped.
    """
    angles = rng.uniform(0.0, math.tau, (fy, fx)).astype(np.float32)
    gx = np.cos(angles)
    gy = np.sin(angles)

    x = np.mod(u * fx, fx)
    y = np.mod(v * fy, fy)
    x0 = np.floor(x).astype(np.int32)
    y0 = np.floor(y).astype(np.int32)
    dx = x - x0
    dy = y - y0
    x0 = np.mod(x0, fx)
    y0 = np.mod(y0, fy)
    x1 = np.mod(x0 + 1, fx)
    y1 = np.mod(y0 + 1, fy)

    sx = dx * dx * dx * (dx * (dx * 6.0 - 15.0) + 10.0)
    sy = dy * dy * dy * (dy * (dy * 6.0 - 15.0) + 10.0)

    n00 = gx[y0, x0] * dx + gy[y0, x0] * dy
    n10 = gx[y0, x1] * (dx - 1.0) + gy[y0, x1] * dy
    n01 = gx[y1, x0] * dx + gy[y1, x0] * (dy - 1.0)
    n11 = gx[y1, x1] * (dx - 1.0) + gy[y1, x1] * (dy - 1.0)

    nx0 = n00 + sx * (n10 - n00)
    nx1 = n01 + sx * (n11 - n01)
    return nx0 + sy * (nx1 - nx0)


def periodic_fbm(u, v, base_fx, base_fy, octaves, rng, gain=0.5, lacunarity=2):
    """Multi-octave seamless periodic fractal Brownian motion."""
    total = np.zeros_like(u, dtype=np.float32)
    amp = 1.0
    norm = 0.0
    fx, fy = int(base_fx), int(base_fy)
    for _ in range(octaves):
        total += amp * periodic_perlin(u, v, fx, fy, rng)
        norm += amp
        amp *= gain
        fx *= lacunarity
        fy *= lacunarity
    return total / norm


def periodic_ridged_fbm(u, v, base_fx, base_fy, octaves, rng, gain=0.52, lacunarity=2):
    """Ridged multifractal periodic noise for sharp branching crystalline spider-veins."""
    total = np.zeros_like(u, dtype=np.float32)
    amp = 1.0
    norm = 0.0
    weight = np.ones_like(u, dtype=np.float32)
    fx, fy = int(base_fx), int(base_fy)
    for _ in range(octaves):
        n = 1.0 - np.abs(periodic_perlin(u, v, fx, fy, rng))
        n = np.clip(n, 0.0, 1.0)
        n = n * n * weight
        weight = np.clip(n * 1.85, 0.14, 1.0)
        total += n * amp
        norm += amp
        amp *= gain
        fx *= lacunarity
        fy *= lacunarity
    return total / norm


def height_to_normal_rgb(h, strength=1.0, wrap=True):
    """Convert 2D heightfield to OpenGL tangent-space normal map RGB in [0, 1] (+Y up)."""
    if wrap:
        gx = (
            np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)
            + 0.5 * (np.roll(np.roll(h, -1, axis=1), -1, axis=0) - np.roll(np.roll(h, 1, axis=1), -1, axis=0))
            + 0.5 * (np.roll(np.roll(h, -1, axis=1), 1, axis=0) - np.roll(np.roll(h, 1, axis=1), 1, axis=0))
        ) * 0.25
        gy = (
            np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)
            + 0.5 * (np.roll(np.roll(h, -1, axis=0), -1, axis=1) - np.roll(np.roll(h, 1, axis=0), -1, axis=1))
            + 0.5 * (np.roll(np.roll(h, -1, axis=0), 1, axis=1) - np.roll(np.roll(h, 1, axis=0), 1, axis=1))
        ) * 0.25
    else:
        hp = np.pad(h, 1, mode="edge")
        gx = (
            (hp[1:-1, 2:] - hp[1:-1, :-2])
            + 0.5 * (hp[:-2, 2:] - hp[:-2, :-2])
            + 0.5 * (hp[2:, 2:] - hp[2:, :-2])
        ) * 0.25
        gy = (
            (hp[2:, 1:-1] - hp[:-2, 1:-1])
            + 0.5 * (hp[2:, :-2] - hp[:-2, :-2])
            + 0.5 * (hp[2:, 2:] - hp[:-2, 2:])
        ) * 0.25

    nx = -gx * strength
    ny = gy * strength
    nz = np.ones_like(h, dtype=np.float32)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    nx *= inv_len
    ny *= inv_len
    nz *= inv_len
    return np.stack([nx * 0.5 + 0.5, ny * 0.5 + 0.5, nz * 0.5 + 0.5], axis=-1)


def save_rgb(arr01, path, quality=93):
    img = Image.fromarray(np.clip(arr01 * 255.0 + 0.5, 0, 255).astype(np.uint8), mode="RGB")
    img.save(path, quality=quality, optimize=True, subsampling=0)
    print(f"  wrote {path.relative_to(ROOT)} ({img.size[0]}x{img.size[1]}, {path.stat().st_size:,} bytes)")


def save_gray(arr01, path, quality=90):
    img = Image.fromarray(np.clip(arr01 * 255.0 + 0.5, 0, 255).astype(np.uint8), mode="L")
    img.save(path, quality=quality, optimize=True)
    print(f"  wrote {path.relative_to(ROOT)} ({img.size[0]}x{img.size[1]}, {path.stat().st_size:,} bytes)")


# =============================================================================
# 1. Cool Alabaster-White Statuario / Calacatta Marble (2048x2048)
# =============================================================================

def generate_marble():
    t0 = time.time()
    print("1/5 Generating 2048x2048 Cool Alabaster-White Statuario/Calacatta Marble...")
    W = H = 2048
    rng = np.random.default_rng(4088)

    xs = (np.arange(W, dtype=np.float32) + 0.5) / W
    ys = (np.arange(H, dtype=np.float32) + 0.5) / H
    u, v = np.meshgrid(xs, ys)

    # Multi-scale tectonic shear + micro-crystalline fracture domain warping
    wx1 = periodic_fbm(u, v, 2, 2, 4, rng, gain=0.54)
    wy1 = periodic_fbm(u + 0.37, v + 0.19, 2, 2, 4, rng, gain=0.54)
    u1 = u + 0.16 * wx1
    v1 = v + 0.16 * wy1

    wx2 = periodic_fbm(u1, v1, 6, 6, 5, rng, gain=0.55)
    wy2 = periodic_fbm(u1 + 0.53, v1 + 0.29, 6, 6, 5, rng, gain=0.55)
    u2 = u1 + 0.052 * wx2
    v2 = v1 + 0.052 * wy2

    crinkle = periodic_fbm(u2, v2, 20, 20, 4, rng, gain=0.56)

    # Translucent cool-alabaster stone body (~240, 238, 234 - ZERO yellow-beige!)
    calcite_broad = periodic_fbm(u1, v1, 3, 3, 5, rng, gain=0.58)
    calcite_med = periodic_fbm(u2, v2, 9, 9, 4, rng, gain=0.54)
    # Soft misty breccia pockets embedded in alabaster body (typical of real Italian Statuario!)
    breccia_mist = np.clip((calcite_broad + 0.18) * 1.15, 0.0, 1.0) * 0.22

    base_rgb = np.array([240.5, 238.5, 234.5], dtype=np.float32) / 255.0
    col_breccia = np.array([218.0, 219.5, 220.5], dtype=np.float32) / 255.0
    stone = np.empty((H, W, 3), dtype=np.float32)
    shift = calcite_broad * 0.036 + calcite_med * 0.018
    stone[..., 0] = base_rgb[0] + shift * 0.96
    stone[..., 1] = base_rgb[1] + shift * 0.98
    stone[..., 2] = base_rgb[2] + shift * 1.02
    stone = stone * (1.0 - breccia_mist[..., None]) + col_breccia * breccia_mist[..., None]

    # --- Sculptural Sweeping Diagonal Calacatta / Statuario Mineral Rivers ---
    # Periodic diagonal flow (u + v) sweeps bottom-left -> top-right matching reference left wall!
    s_a = 1.0 * u2 + 1.0 * v2 + 0.34 * wx1 + 0.058 * crinkle
    s_b = 1.0 * u2 + 1.0 * v2 - 0.38 + 0.28 * wy1 + 0.048 * crinkle
    s_c = 2.0 * u2 + 1.0 * v2 + 0.22 + 0.30 * wx2 + 0.042 * crinkle

    # Variable-width geological vein corridors (wide misty ribbons tapering to crisp mineral fractures!)
    width_var_a = np.clip(0.55 + 0.95 * (periodic_fbm(u1, v1, 3, 3, 3, rng) + 0.45), 0.32, 1.65)
    width_var_b = np.clip(0.50 + 0.90 * (periodic_fbm(u1 + 0.41, v1 + 0.67, 3, 3, 3, rng) + 0.40), 0.28, 1.55)

    d_a = np.abs(np.sin(math.pi * (s_a + 0.14)))
    d_b = np.abs(np.sin(math.pi * (s_b)))
    d_c = np.abs(np.sin(math.pi * (s_c)))

    env_a = np.clip((periodic_fbm(u1, v1, 2, 2, 3, rng) + 0.56) * 1.30, 0.28, 1.0)
    env_b = np.clip((periodic_fbm(u1 + 0.33, v1 + 0.72, 2, 2, 3, rng) + 0.44) * 1.35, 0.12, 1.0)
    env_c = np.clip((periodic_fbm(u1 + 0.79, v1 + 0.18, 3, 3, 3, rng) + 0.32) * 1.45, 0.0, 0.95)
    mottle = np.clip(0.62 + 0.75 * periodic_fbm(u2, v2, 8, 8, 4, rng), 0.22, 1.35)

    # Rich 3-layer optical mineral vein anatomy: broad translucent grey cloud + mid slate body + sharp dark core
    halo = np.clip(
        np.exp(-d_a / (0.145 * width_var_a)) * env_a * 0.58
        + np.exp(-d_b / (0.115 * width_var_b)) * env_b * 0.48
        + np.exp(-d_c / 0.075) * env_c * 0.34,
        0.0, 0.92,
    )
    mid = np.clip(
        np.exp(-d_a / (0.042 * width_var_a)) * env_a * mottle * 0.76
        + np.exp(-d_b / (0.032 * width_var_b)) * env_b * mottle * 0.64
        + np.exp(-d_c / 0.018) * env_c * 0.48,
        0.0, 0.96,
    )
    core = np.clip(
        np.exp(-d_a / 0.0085) * env_a * np.clip(mottle * 1.15, 0.2, 1.0) * 0.90
        + np.exp(-d_b / 0.0070) * env_b * 0.78
        + np.exp(-d_c / 0.0055) * env_c * 0.55,
        0.0, 1.0,
    )

    # --- Branching Crystalline Spider-Veins & Fine Mineral Tributaries ---
    ridge_main = periodic_ridged_fbm(u2, v2, 4, 4, 5, rng, gain=0.54)
    ridge_fine = periodic_ridged_fbm(u2 + 0.47, v2 + 0.23, 8, 8, 4, rng, gain=0.52)
    # Cluster spider-veins naturally around the main marble corridors while sending delicate threads across white slabs
    corridor = np.clip(0.38 + 1.55 * halo, 0.35, 1.55)
    spider_med = np.power(np.clip(ridge_main, 0.0, 1.0), 12.0) * corridor * 0.82
    spider_hair = np.power(np.clip(ridge_fine, 0.0, 1.0), 19.0) * corridor * 0.72
    spider = np.clip(spider_med + spider_hair, 0.0, 1.0)

    # Subtle warm-taupe/greige dolomite veining localized organically in ~30% of veins
    taupe_mask = np.clip((periodic_fbm(u1 + 0.24, v1 + 0.68, 3, 3, 3, rng) + 0.24) * 1.7, 0.0, 1.0)

    col_halo = np.array([196.0, 198.0, 201.0], dtype=np.float32) / 255.0
    col_mid_cool = np.array([144.0, 148.0, 154.0], dtype=np.float32) / 255.0
    col_mid_taupe = np.array([162.0, 154.0, 145.0], dtype=np.float32) / 255.0
    col_core_cool = np.array([92.0, 96.0, 102.0], dtype=np.float32) / 255.0
    col_core_taupe = np.array([116.0, 106.0, 96.0], dtype=np.float32) / 255.0
    col_spider_cool = np.array([118.0, 121.0, 126.0], dtype=np.float32) / 255.0

    # Subtle bright healed-calcite luminescence flanking primary fissures
    healed = np.clip(np.exp(-((d_a - 0.055) ** 2) / 0.0011) * env_a, 0.0, 1.0) * 0.025
    stone += healed[..., None]

    # Layer mineral veining cleanly from translucent misty clouds -> sharp fractured veins
    t_halo = np.clip(halo * 0.76, 0.0, 0.78)[..., None]
    stone = stone * (1.0 - t_halo) + col_halo * t_halo

    mid_col = col_mid_cool * (1.0 - taupe_mask[..., None] * 0.38) + col_mid_taupe * (taupe_mask[..., None] * 0.38)
    t_mid = np.clip(mid * 0.74, 0.0, 0.80)[..., None]
    stone = stone * (1.0 - t_mid) + mid_col * t_mid

    spider_col = col_spider_cool * (1.0 - taupe_mask[..., None] * 0.36) + col_core_taupe * (taupe_mask[..., None] * 0.36)
    t_spider = np.clip(spider * 0.74, 0.0, 0.80)[..., None]
    stone = stone * (1.0 - t_spider) + spider_col * t_spider

    core_col = col_core_cool * (1.0 - taupe_mask[..., None] * 0.36) + col_core_taupe * (taupe_mask[..., None] * 0.36)
    t_core = np.clip(core * 0.80, 0.0, 0.86)[..., None]
    stone = stone * (1.0 - t_core) + core_col * t_core

    # Micro-crystalline translucent calcite speckle
    grain = rng.normal(0.0, 0.0055, (H, W, 1)).astype(np.float32)
    stone = np.clip(stone + grain, 0.0, 1.0)

    save_rgb(stone, OUT_DIR / "kids-marble.jpg", quality=93)
    print(f"    done in {time.time() - t0:.1f}s (mean RGB={stone.mean(axis=(0, 1)) * 255})")


# =============================================================================
# 2. Pale Honey-Blond Matte European Wide-Plank Oak PBR (2048x2048)
# =============================================================================

def generate_oak_pbr():
    t0 = time.time()
    print("2/5 Generating 2048x2048 Pale Honey-Blond European Wide-Plank Oak PBR...")
    W = H = 2048
    N_PLANKS = 10
    rng = np.random.default_rng(7099)

    xs = (np.arange(W, dtype=np.float32) + 0.5) / W
    ys = (np.arange(H, dtype=np.float32) + 0.5) / H
    u, v = np.meshgrid(xs, ys)

    # 10 wide vertical planks along U with staggered non-aligned end-joints (2 boards per column)
    plank_u_f = u * N_PLANKS
    col_id = np.floor(plank_u_f).astype(np.int32) % N_PLANKS
    lx = (plank_u_f - np.floor(plank_u_f)) - 0.5  # [-0.5, 0.5]

    joint_a = np.array([0.13, 0.61, 0.34, 0.82, 0.07, 0.52, 0.26, 0.73, 0.43, 0.89], dtype=np.float32)
    board_len_a = np.array([0.48, 0.52, 0.46, 0.54, 0.51, 0.47, 0.53, 0.49, 0.51, 0.48], dtype=np.float32)

    ja = joint_a[col_id]
    dv_a = np.mod(v - ja, 1.0)
    la = board_len_a[col_id]
    is_seg_b = dv_a >= la
    row_id = is_seg_b.astype(np.int32)
    board_id = col_id * 2 + row_id
    n_boards = N_PLANKS * 2

    ly = np.where(is_seg_b, dv_a - la, dv_a)
    board_len_local = np.where(is_seg_b, 1.0 - la, la)

    plank_w_px = W / N_PLANKS
    dist_v_seam_px = (0.5 - np.abs(lx)) * plank_w_px
    dist_h_joint_px = np.minimum(ly, board_len_local - ly) * H

    # Natural honey-blond European white oak palette strictly spanning #d7bd96..#e4cca6
    col_low = np.array([214.0, 187.0, 148.0], dtype=np.float32) / 255.0
    col_high = np.array([230.0, 206.0, 168.0], dtype=np.float32) / 255.0
    t_tone = np.linspace(0.0, 1.0, n_boards, dtype=np.float32)[rng.permutation(n_boards)]
    t_tone = np.clip(t_tone * 0.82 + rng.uniform(0.0, 0.18, n_boards).astype(np.float32), 0.0, 1.0)
    board_rgb = col_low[None, :] * (1.0 - t_tone[:, None]) + col_high[None, :] * t_tone[:, None]
    hue_shift = rng.uniform(-0.016, 0.016, (n_boards, 1)).astype(np.float32)
    board_rgb[:, 0] += hue_shift[:, 0]
    board_rgb[:, 2] -= hue_shift[:, 0] * 0.90

    # Per-board 3D log-slice grain parameters (mix of organic plain-sawn cathedrals & rift/quarter-sawn straight grain)
    is_cathedral = rng.random(n_boards) < 0.58
    pith_cx = np.where(
        is_cathedral,
        rng.uniform(-0.42, 0.42, n_boards),
        rng.choice([-1.0, 1.0], n_boards) * rng.uniform(0.85, 1.65, n_boards),
    ).astype(np.float32)
    pith_z = rng.uniform(0.16, 0.48, n_boards).astype(np.float32)
    grain_tilt_x = rng.uniform(-0.10, 0.10, n_boards).astype(np.float32)
    grain_tilt_z = np.where(
        is_cathedral,
        rng.uniform(0.45, 1.05, n_boards) * rng.choice([-1.0, 1.0], n_boards),
        rng.uniform(-0.18, 0.18, n_boards),
    ).astype(np.float32)
    ring_freq = rng.uniform(18.0, 32.0, n_boards).astype(np.float32)
    u_off = rng.uniform(0.0, 1.0, n_boards).astype(np.float32)
    v_off = rng.uniform(0.0, 1.0, n_boards).astype(np.float32)
    board_rough_off = rng.uniform(-0.035, 0.035, n_boards).astype(np.float32)
    board_step_h = rng.uniform(-0.05, 0.05, n_boards).astype(np.float32)

    bu = np.mod(lx * 0.24 + u_off[board_id], 1.0)
    bv = np.mod(ly * 0.78 + v_off[board_id], 1.0)

    # Rich multi-scale organic growth turbulence (eliminates geometric/parabolic look!)
    wobble_broad = periodic_fbm(bu, bv, 3, 2, 4, rng, gain=0.52) * 0.145
    wobble_med = periodic_fbm(bu + 0.19, bv + 0.43, 12, 5, 3, rng, gain=0.55) * 0.038
    wobble_micro = periodic_perlin(bu, bv, 44, 10, rng) * 0.014

    rx = (lx - pith_cx[board_id] + ly * grain_tilt_x[board_id] + wobble_med * 0.65) * 1.48
    rz = pith_z[board_id] + (ly - 0.25) * grain_tilt_z[board_id] + wobble_broad
    rad = np.sqrt(rx * rx + rz * rz + 0.022) + wobble_med + wobble_micro

    # Tasteful tiny select-grade oak pin-knots (only 3 subtle tight knots across 20 boards)
    knot_mask = np.zeros((H, W), dtype=np.float32)
    for kb in (2, 11, 17):
        kx = rng.uniform(-0.24, 0.24)
        ky = rng.uniform(0.10, 0.34)
        kr = rng.uniform(0.018, 0.028)
        in_b = (board_id == kb)
        dk = np.sqrt((lx - kx) ** 2 + ((ly - ky) * 0.35) ** 2)
        rad = np.where(in_b, rad + 0.036 * np.exp(-(dk * dk) / (kr * kr * 4.2)), rad)
        knot_mask = np.where(in_b, np.maximum(knot_mask, np.exp(-(dk * dk) / (kr * kr * 0.75))), knot_mask)

    # Multi-harmonic natural European white oak growth rings (softer, feathery, organically modulated!)
    ring_mod = 0.62 + 0.55 * periodic_fbm(bu + 0.51, bv + 0.12, 6, 3, 3, rng)
    ring_phase = rad * ring_freq[board_id] * math.tau
    ring_s = 0.5 + 0.5 * np.sin(ring_phase + 0.35 * np.sin(ring_phase * 2.0))
    latewood = (np.power(ring_s, 2.4) * 0.62 + np.power(ring_s, 6.5) * 0.38) * np.clip(ring_mod, 0.38, 1.18)

    # High-detail anisotropic brushed longitudinal oak wood fibers (3 spatial scales!)
    fiber_broad = periodic_fbm(bu, bv, 32, 3, 3, rng, gain=0.55)
    fiber_med = periodic_perlin(bu, bv, 110, 8, rng) * 0.60 + periodic_perlin(bu + 0.3, bv, 220, 14, rng) * 0.40
    fiber_ultra = periodic_perlin(bu + 0.61, bv + 0.27, 420, 26, rng)

    # Authentic European oak open-vessel micro-pores (fine crisp elongated vertical pores!)
    pore_n1 = periodic_perlin(bu + 0.31, bv + 0.17, 175, 22, rng)
    pore_n2 = periodic_perlin(bu + 0.77, bv + 0.49, 310, 34, rng)
    earlywood_zone = 0.38 + 0.62 * (1.0 - latewood)
    pores_main = np.clip((pore_n1 - 0.30) / 0.30, 0.0, 1.0) ** 1.7 * earlywood_zone
    pores_fine = np.clip((pore_n2 - 0.34) / 0.28, 0.0, 1.0) ** 1.9 * earlywood_zone
    pores = np.clip(pores_main * 0.72 + pores_fine * 0.52, 0.0, 1.0)

    # Subtle silky European quarter-sawn oak medullary rays (faint pale shimmering cross-flecks)
    ray_field = periodic_perlin(bu + bv * 0.06, bv, 26, 78, rng)
    quarter_mask = (~is_cathedral)[board_id].astype(np.float32)
    medullary = np.clip((ray_field - 0.40) / 0.32, 0.0, 1.0) * (0.25 + 0.75 * quarter_mask)

    # Natural sapwood/heartwood gentle across-board & longitudinal tonal flow
    sapwood = periodic_perlin(bu, bv, 2, 2, rng) * 0.036 + lx * rng.uniform(-0.04, 0.04, n_boards).astype(np.float32)[board_id]

    # --- Compose Photographic Honey-Blond Albedo ---
    albedo = board_rgb[board_id].copy()
    albedo *= (1.0 + sapwood[..., None])

    # Delicate honey-tan cathedral grain
    albedo += latewood[..., None] * np.array([-0.060, -0.070, -0.078], dtype=np.float32)
    # Multi-scale silky wood fibers
    fib_tot = (fiber_broad * 0.026 + fiber_med * 0.022 + fiber_ultra * 0.014)[..., None]
    albedo += fib_tot * np.array([0.96, 0.90, 0.80], dtype=np.float32)
    # Crisp European oak open-vessel pores (warm amber-chestnut micro-streaks)
    albedo += pores[..., None] * np.array([-0.088, -0.102, -0.112], dtype=np.float32)
    # Pale silky medullary rays
    albedo += medullary[..., None] * np.array([0.030, 0.027, 0.021], dtype=np.float32)
    # Subtle select-grade pin-knots
    albedo = albedo * (1.0 - knot_mask[..., None] * 0.42) + (
        np.array([0.50, 0.38, 0.25], dtype=np.float32) * (knot_mask[..., None] * 0.42)
    )

    # --- Crisp 1.5 mm Warm Architectural Micro-Bevel Plank Grooves (NOT black ink lines!) ---
    v_core = 1.05
    v_bevel = 3.2
    h_core = 0.85
    h_bevel = 2.2

    tv = np.clip((dist_v_seam_px - v_core) / (v_bevel - v_core), 0.0, 1.0)
    th = np.clip((dist_h_joint_px - h_core) / (h_bevel - h_core), 0.0, 1.0)

    # Warm roasted oak shadow inside micro-bevels (long edges slightly deeper, end-joints refined hairline!)
    groove_col = np.array([0.46, 0.36, 0.25], dtype=np.float32)
    v_blend = (1.0 - np.sqrt(tv)) * 0.66
    h_blend = (1.0 - np.sqrt(th)) * 0.50
    seam_blend = np.maximum(v_blend, h_blend)[..., None]
    albedo = albedo * (1.0 - seam_blend) + (albedo * groove_col) * seam_blend
    albedo = np.clip(albedo, 0.0, 1.0)

    # --- OpenGL Normal Map (kids-oak-normal.jpg) ---
    wood_h = (
        latewood * 0.22
        + fiber_med * 0.16
        + fiber_ultra * 0.10
        - pores * 0.62
        + medullary * 0.06
        + board_step_h[board_id] * 0.24
    )
    bevel_depth_v = np.where(dist_v_seam_px < v_bevel, (1.0 - tv) * 1.95, 0.0)
    bevel_depth_h = np.where(dist_h_joint_px < h_bevel, (1.0 - th) * 1.35, 0.0)
    total_h = wood_h - np.maximum(bevel_depth_v, bevel_depth_h)
    normal_rgb = height_to_normal_rgb(total_h, strength=0.60, wrap=True)

    # --- Realistic Matte-Satin Roughness Map (0.48..0.68 on wood, 0.82 in micro-bevels) ---
    rough = (
        0.565
        - latewood * 0.052
        + pores * 0.095
        - medullary * 0.036
        + fiber_med * 0.022
        + board_rough_off[board_id]
    )
    rough = np.clip(rough, 0.48, 0.68)
    g_fac = np.minimum(tv, th)
    rough = np.where(g_fac < 1.0, rough * g_fac + 0.82 * (1.0 - g_fac), rough)
    rough = np.clip(rough, 0.48, 0.85)

    save_rgb(albedo, OUT_DIR / "kids-oak-albedo.jpg", quality=93)
    save_rgb(normal_rgb, OUT_DIR / "kids-oak-normal.jpg", quality=90)
    save_gray(rough, OUT_DIR / "kids-oak-rough.jpg", quality=88)
    print(f"    done in {time.time() - t0:.1f}s (mean albedo RGB={albedo.mean(axis=(0, 1)) * 255}, mean rough={rough.mean():.3f})")


# =============================================================================
# 3. Luxury Slate-Taupe Hand-Woven Wool Rug + Normal Map (1024x1024)
# =============================================================================

def generate_rug():
    t0 = time.time()
    print("3/5 Generating 1024x1024 Luxury Slate-Taupe Hand-Woven Wool Rug & Normal...")
    W = H = 1024
    rng = np.random.default_rng(9177)

    xs = (np.arange(W, dtype=np.float32) + 0.5) / W
    ys = (np.arange(H, dtype=np.float32) + 0.5) / H
    u, v = np.meshgrid(xs, ys)

    # --- Organic Hand-Loomed Belgian Micro-Boucle Wool Weave (ZERO grid moire!) ---
    # Organic hand-loomed yarn course wander
    row_jitter = periodic_fbm(u, v, 5, 10, 3, rng) * 0.0085
    col_jitter = periodic_fbm(u, v, 10, 5, 3, rng) * 0.0085
    uw = u + col_jitter
    vw = v + row_jitter

    # Slightly coarser organic yarn pitch (136 weft x 164 warp) + randomized slub variation -> zero pixel moire!
    weft_freq = 136.0
    warp_freq = 164.0
    row_idx = np.floor(vw * weft_freq)
    warp_phase = (uw * warp_freq + 0.5 * np.mod(row_idx, 2.0)) * math.tau
    weft_phase = (vw * weft_freq) * math.tau

    loop_x = 0.5 + 0.5 * np.cos(warp_phase)
    loop_y = 0.5 + 0.5 * np.cos(weft_phase)
    # Natural twisted wool yarn slub thickness & organic knot-to-knot height variance
    slub_var = 0.55 + 0.78 * periodic_fbm(u, v, 24, 48, 3, rng)
    knot_var = 0.65 + 0.65 * periodic_perlin(u, v, 84, 84, rng)
    boucle_loops = np.power(loop_x * loop_y, 0.58) * np.clip(slub_var, 0.42, 1.35) * np.clip(knot_var, 0.55, 1.30)

    # Fine multi-tone wool fiber heather & plush pile micro-fuzz
    heather_fiber = periodic_perlin(u, v, 140, 220, rng) * 0.55 + periodic_perlin(u + 0.4, v + 0.2, 260, 140, rng) * 0.45
    micro_fuzz = rng.normal(0.0, 0.08, (H, W)).astype(np.float32)
    weave_h = boucle_loops * 0.72 + heather_fiber * 0.20 + micro_fuzz * 0.08

    # --- Base Luxury Muted Slate-Taupe Hand-Dyed Wool Abrash ---
    abrash_loom = periodic_fbm(u, v, 2, 6, 4, rng, gain=0.56)
    abrash_pile = periodic_fbm(u + 0.29, v + 0.61, 4, 4, 4, rng, gain=0.54)
    base_col = np.array([132.0, 130.5, 126.5], dtype=np.float32) / 255.0

    rug = np.empty((H, W, 3), dtype=np.float32)
    abrash_d = abrash_loom * 0.040 + abrash_pile * 0.028
    rug[..., 0] = base_col[0] + abrash_d * 1.01
    rug[..., 1] = base_col[1] + abrash_d * 1.00
    rug[..., 2] = base_col[2] + abrash_d * 0.97

    # Tactile heather wool variegation (tiny warm-greige & cool-slate spun wool threads!)
    heather_col = np.stack([
        heather_fiber * 0.028 + micro_fuzz * 0.018,
        heather_fiber * 0.026 + micro_fuzz * 0.018,
        heather_fiber * 0.022 + micro_fuzz * 0.017,
    ], axis=-1)
    rug = rug * (0.89 + 0.20 * boucle_loops[..., None]) + heather_col

    # --- Subtle Delicate Tonal Ivory-Grey Organic Stone-Vein Lines ---
    # Poetic gossamer marble-silk wisps woven subtly into the slate-taupe wool (matching reference!)
    wvx = periodic_fbm(u, v, 2, 2, 4, rng, gain=0.54)
    wvy = periodic_fbm(u + 0.37, v + 0.61, 2, 2, 4, rng, gain=0.54)
    uv_x = u + 0.22 * wvx
    uv_y = v + 0.22 * wvy
    crink = periodic_fbm(uv_x, uv_y, 7, 7, 3, rng) * 0.052

    # Sweeping asymmetrical fractured mineral paths (organic & refined, NOT repeating stripes!)
    d1 = np.abs((uv_x * 0.84 + uv_y * 0.66 - 0.74) + crink)
    d2 = np.abs((uv_x * 0.52 - uv_y * 0.90 + 0.22) + crink * 1.15)
    d3 = np.abs((uv_x * 0.94 + uv_y * 0.34 - 1.02) + crink * 0.90)
    d4 = np.abs((uv_x * 0.42 + uv_y * 0.96 - 0.46) + crink * 1.05)

    m1 = np.clip((periodic_fbm(u + 0.14, v + 0.42, 2, 2, 3, rng) + 0.52) * 1.35, 0.0, 1.0)
    m2 = np.clip((periodic_fbm(u + 0.67, v + 0.17, 2, 2, 3, rng) + 0.40) * 1.40, 0.0, 1.0)
    m3 = np.clip((periodic_fbm(u + 0.81, v + 0.73, 3, 3, 3, rng) + 0.35) * 1.45, 0.0, 1.0)
    m4 = np.clip((periodic_fbm(u + 0.22, v + 0.88, 3, 3, 3, rng) + 0.28) * 1.45, 0.0, 1.0)

    vein_soft = (
        np.exp(-d1 / 0.026) * m1 * 0.34
        + np.exp(-d2 / 0.022) * m2 * 0.30
        + np.exp(-d3 / 0.018) * m3 * 0.26
        + np.exp(-d4 / 0.018) * m4 * 0.24
    )
    vein_crisp = (
        np.exp(-d1 / 0.0048) * m1 * 0.85
        + np.exp(-d2 / 0.0042) * m2 * 0.78
        + np.exp(-d3 / 0.0038) * m3 * 0.70
        + np.exp(-d4 / 0.0038) * m4 * 0.65
    )
    ridge_wisp = periodic_ridged_fbm(uv_x, uv_y, 3, 3, 4, rng, gain=0.52)
    wisp_mask = np.clip((periodic_fbm(u + 0.51, v + 0.38, 2, 2, 2, rng) + 0.24) * 1.45, 0.0, 1.0)
    vein_wisp = np.power(np.clip(ridge_wisp, 0.0, 1.0), 18.0) * wisp_mask * 0.68

    vein_total = np.clip(vein_soft * 0.42 + vein_crisp * 0.76 + vein_wisp * 0.58, 0.0, 0.92)
    # Ivory-silver silk vein threads physically follow the boucle yarn tufts!
    vein_woven = vein_total * (0.64 + 0.36 * boucle_loops)
    col_ivory_vein = np.array([194.0, 192.0, 187.0], dtype=np.float32) / 255.0

    # --- Sleek Tailored Stitched Perimeter Binding (16px refined wool overlock border) ---
    px_x = np.arange(W, dtype=np.float32)[None, :]
    px_y = np.arange(H, dtype=np.float32)[:, None]
    d_left = px_x
    d_right = (W - 1.0) - px_x
    d_top = px_y
    d_bot = (H - 1.0) - px_y
    d_edge = np.minimum(np.minimum(d_left, d_right), np.minimum(d_top, d_bot))

    bind_w = 16.0
    in_field = np.clip((d_edge - (bind_w + 3.0)) / 5.0, 0.0, 1.0)
    vein_woven *= in_field
    rug = rug * (1.0 - vein_woven[..., None] * 0.64) + col_ivory_vein * (vein_woven[..., None] * 0.64)

    is_horz_edge = np.minimum(d_top, d_bot) < np.minimum(d_left, d_right)
    along_edge = np.where(is_horz_edge, px_x, px_y)
    whip_stitch = 0.5 + 0.5 * np.cos(along_edge * (math.tau / 4.8))
    d_miter = np.abs(np.minimum(d_left, d_right) - np.minimum(d_top, d_bot))
    miter_groove = np.exp(-(d_miter ** 2) / 2.2) * (d_edge < bind_w)

    in_binding = np.clip((bind_w - d_edge) / 1.6, 0.0, 1.0)
    seam_groove = np.exp(-((d_edge - bind_w) ** 2) / 2.8)
    outer_roll = np.clip(d_edge / 4.0, 0.0, 1.0)

    binding_col = np.array([104.0, 102.5, 99.0], dtype=np.float32) / 255.0
    binding_tex = binding_col[None, None, :] * (0.91 + 0.15 * whip_stitch[..., None] + heather_fiber[..., None] * 0.04)
    binding_tex *= (1.0 - 0.18 * miter_groove[..., None])

    rug = rug * (1.0 - in_binding[..., None]) + binding_tex * in_binding[..., None]
    rug *= (1.0 - 0.28 * seam_groove[..., None]) * (0.78 + 0.22 * outer_roll[..., None])
    rug = np.clip(rug, 0.0, 1.0)

    # --- OpenGL Normal Map (kids-rug-normal.jpg) ---
    binding_h = 0.52 + 0.38 * whip_stitch - 0.30 * miter_groove
    total_h = weave_h * (1.0 - in_binding) + binding_h * in_binding
    total_h += vein_woven * 0.16
    total_h -= seam_groove * 0.78
    total_h *= (0.48 + 0.52 * outer_roll)

    normal_rgb = height_to_normal_rgb(total_h, strength=1.50, wrap=False)

    save_rgb(rug, OUT_DIR / "kids-rug.jpg", quality=93)
    save_rgb(normal_rgb, OUT_DIR / "kids-rug-normal.jpg", quality=90)
    print(f"    done in {time.time() - t0:.1f}s (mean RGB={rug.mean(axis=(0, 1)) * 255})")


# =============================================================================
# 4. Photorealistic Bright Hazy Sunlit City Skyline & Balcony Greenery (2048x1152)
#    Rendered with Blender 4.5 Cycles Metal: airy open morning sky above stepped
#    glass-and-steel skyscrapers in aerial haze + vivid backlit 3D tropical palm
#    fronds & lush foliage rising cleanly in the lower right foreground.
# =============================================================================

def generate_city_garden_view():
    import bpy
    import bmesh
    import mathutils as mu

    t0 = time.time()
    print("4/5 Rendering 2048x1152 Photorealistic City Skyline & Palm Balcony Vista (Cycles Metal)...")

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    col = scene.collection

    # Cycles Metal GPU + OpenImageDenoise
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    has_gpu = False
    for d in prefs.devices:
        if d.type == "METAL":
            d.use = True
            has_gpu = True
        else:
            d.use = False
    scene.cycles.device = "GPU" if has_gpu else "CPU"
    scene.cycles.samples = 56
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.012
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 3
    scene.cycles.transmission_bounces = 4
    scene.cycles.transparent_max_bounces = 6

    scene.render.resolution_x = 2048
    scene.render.resolution_y = 1152
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = -0.22

    # Physical Mist pass for realistic aerial haze (foreground palms = 0.0 mist, distant towers -> 0.85)
    view_layer = scene.view_layers[0]
    view_layer.use_pass_mist = True
    scene.world = bpy.data.worlds.new("MorningSkyWorld")
    world = scene.world
    world.mist_settings.use_mist = True
    world.mist_settings.start = 24.0
    world.mist_settings.depth = 380.0
    world.mist_settings.falloff = "QUADRATIC"

    # Airy bright high-key morning ivory sky gradient
    world.use_nodes = True
    wn = world.node_tree.nodes
    wl = world.node_tree.links
    wn.clear()
    tex_coord = wn.new("ShaderNodeTexCoord")
    sep = wn.new("ShaderNodeSeparateXYZ")
    ramp = wn.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.93, 0.91, 0.87, 1.0)
    e_mid = ramp.color_ramp.elements.new(0.26)
    e_mid.color = (0.96, 0.95, 0.93, 1.0)
    ramp.color_ramp.elements[1].position = 0.85
    ramp.color_ramp.elements[1].color = (0.91, 0.935, 0.965, 1.0)
    bg = wn.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 2.05
    w_out = wn.new("ShaderNodeOutputWorld")
    wl.new(tex_coord.outputs["Generated"], sep.inputs["Vector"])
    wl.new(sep.outputs["Z"], ramp.inputs["Fac"])
    wl.new(ramp.outputs["Color"], bg.inputs["Color"])
    wl.new(bg.outputs["Background"], w_out.inputs["Surface"])

    # Warm crisp sunlit morning key sun from upper-right-back (raking glass towers + backlighting palm fronds!)
    sun_data = bpy.data.lights.new("MorningSun", type="SUN")
    sun_data.energy = 6.2
    sun_data.angle = math.radians(2.2)
    sun_data.color = (1.0, 0.95, 0.86)
    sun_obj = bpy.data.objects.new("MorningSun", sun_data)
    sun_obj.rotation_euler = (math.radians(48), math.radians(22), math.radians(-42))
    col.objects.link(sun_obj)

    # Cool subtle sky fill for glass depth & natural shaded palm undersides
    fill_data = bpy.data.lights.new("SkyFill", type="SUN")
    fill_data.energy = 0.85
    fill_data.angle = math.radians(40.0)
    fill_data.color = (0.82, 0.90, 1.0)
    fill_obj = bpy.data.objects.new("SkyFill", fill_data)
    fill_obj.rotation_euler = (math.radians(60), math.radians(-12), math.radians(130))
    col.objects.link(fill_obj)

    # Penthouse camera at Z=34m looking slightly upward (+4.2 deg) so top 35-42% is open bright morning sky!
    cam_data = bpy.data.cameras.new("VistaCam")
    cam_data.lens = 35.0
    cam_data.clip_start = 0.2
    cam_data.clip_end = 1500.0
    cam_data.dof.use_dof = True
    cam_data.dof.focus_distance = 4.4
    cam_data.dof.aperture_fstop = 8.0
    cam_obj = bpy.data.objects.new("VistaCam", cam_data)
    cam_obj.location = (0.0, 0.0, 34.0)
    cam_obj.rotation_euler = (math.radians(94.2), 0.0, 0.0)
    col.objects.link(cam_obj)
    scene.camera = cam_obj

    # --- Crisp Procedural Architectural Curtain-Wall Glass & Steel Tower Shaders ---
    def make_tower_mat(name, base_col, glass_col, floor_h=3.4, bay_w=2.8, louver=False):
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        nt = mat.node_tree
        ns = nt.nodes
        ls = nt.links
        ns.clear()

        out = ns.new("ShaderNodeOutputMaterial")
        bsdf = ns.new("ShaderNodeBsdfPrincipled")
        ls.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

        tc = ns.new("ShaderNodeTexCoord")
        sep = ns.new("ShaderNodeSeparateXYZ")
        ls.new(tc.outputs["Object"], sep.inputs["Vector"])

        m_div_z = ns.new("ShaderNodeMath")
        m_div_z.operation = "FLOORED_MODULO"
        m_div_z.inputs[1].default_value = floor_h
        ls.new(sep.outputs["Z"], m_div_z.inputs[0])

        m_norm_z = ns.new("ShaderNodeMath")
        m_norm_z.operation = "DIVIDE"
        m_norm_z.inputs[1].default_value = floor_h
        ls.new(m_div_z.outputs[0], m_norm_z.inputs[0])

        spandrel = ns.new("ShaderNodeMath")
        spandrel.operation = "LESS_THAN"
        spandrel.inputs[1].default_value = 0.44 if louver else 0.27
        ls.new(m_norm_z.outputs[0], spandrel.inputs[0])

        m_add_xy = ns.new("ShaderNodeMath")
        m_add_xy.operation = "ADD"
        ls.new(sep.outputs["X"], m_add_xy.inputs[0])
        ls.new(sep.outputs["Y"], m_add_xy.inputs[1])

        m_div_x = ns.new("ShaderNodeMath")
        m_div_x.operation = "FLOORED_MODULO"
        m_div_x.inputs[1].default_value = bay_w
        ls.new(m_add_xy.outputs[0], m_div_x.inputs[0])

        m_norm_x = ns.new("ShaderNodeMath")
        m_norm_x.operation = "DIVIDE"
        m_norm_x.inputs[1].default_value = bay_w
        ls.new(m_div_x.outputs[0], m_norm_x.inputs[0])

        mullion = ns.new("ShaderNodeMath")
        mullion.operation = "LESS_THAN"
        mullion.inputs[1].default_value = 0.10 if louver else 0.14
        ls.new(m_norm_x.outputs[0], mullion.inputs[0])

        frame_mask = ns.new("ShaderNodeMath")
        frame_mask.operation = "MAXIMUM"
        ls.new(spandrel.outputs[0], frame_mask.inputs[0])
        ls.new(mullion.outputs[0], frame_mask.inputs[1])

        # Subtle room/curtain variation behind glass panes
        noise = ns.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 0.16
        noise.inputs["Detail"].default_value = 2.5
        ls.new(tc.outputs["Object"], noise.inputs["Vector"])

        glass_mix = ns.new("ShaderNodeMix")
        glass_mix.data_type = "RGBA"
        glass_mix.inputs["A"].default_value = (*glass_col, 1.0)
        glass_mix.inputs["B"].default_value = (
            min(1.0, glass_col[0] * 1.45),
            min(1.0, glass_col[1] * 1.45),
            min(1.0, glass_col[2] * 1.45),
            1.0,
        )
        ls.new(noise.outputs["Fac"], glass_mix.inputs["Factor"])

        col_mix = ns.new("ShaderNodeMix")
        col_mix.data_type = "RGBA"
        col_mix.inputs["B"].default_value = (*base_col, 1.0)
        ls.new(frame_mask.outputs[0], col_mix.inputs["Factor"])
        ls.new(glass_mix.outputs["Result"], col_mix.inputs["A"])
        ls.new(col_mix.outputs["Result"], bsdf.inputs["Base Color"])

        rgh_mix = ns.new("ShaderNodeMapRange")
        rgh_mix.inputs["To Min"].default_value = 0.08
        rgh_mix.inputs["To Max"].default_value = 0.56
        ls.new(frame_mask.outputs[0], rgh_mix.inputs["Value"])
        ls.new(rgh_mix.outputs["Result"], bsdf.inputs["Roughness"])

        met_mix = ns.new("ShaderNodeMapRange")
        met_mix.inputs["To Min"].default_value = 0.52
        met_mix.inputs["To Max"].default_value = 0.22
        ls.new(frame_mask.outputs[0], met_mix.inputs["Value"])
        ls.new(met_mix.outputs["Result"], bsdf.inputs["Metallic"])
        return mat

    # Richer steel-and-glass architectural contrasts so towers read crisply through airy morning mist!
    tower_mats = [
        make_tower_mat("GlassSilver", (0.64, 0.66, 0.69), (0.28, 0.35, 0.43), floor_h=3.4, bay_w=2.6),
        make_tower_mat("GlassWarmAlu", (0.72, 0.70, 0.67), (0.34, 0.39, 0.44), floor_h=3.2, bay_w=3.0),
        make_tower_mat("GlassBlueSteel", (0.56, 0.61, 0.66), (0.24, 0.32, 0.42), floor_h=3.6, bay_w=2.5),
        make_tower_mat("WhiteLouver", (0.86, 0.85, 0.83), (0.38, 0.42, 0.46), floor_h=2.5, bay_w=3.4, louver=True),
        make_tower_mat("PaleStoneTower", (0.75, 0.73, 0.70), (0.30, 0.35, 0.40), floor_h=3.2, bay_w=2.8),
    ]

    # City horizon ground plane
    bm_g = bmesh.new()
    bmesh.ops.create_grid(bm_g, x_segments=1, y_segments=1, size=700.0)
    for v in bm_g.verts:
        v.co.y += 260.0
        v.co.z = -10.0
    m_g = bpy.data.meshes.new("CityGround")
    bm_g.to_mesh(m_g)
    bm_g.free()
    g_obj = bpy.data.objects.new("CityGround", m_g)
    g_mat = bpy.data.materials.new("CityGroundMat")
    g_mat.use_nodes = True
    g_mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.68, 0.68, 0.66, 1.0)
    g_mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.9
    g_obj.data.materials.append(g_mat)
    col.objects.link(g_obj)

    # --- Build Composed Luxury Skyline (crowns peaking cleanly with ~38% open airy morning sky above!) ---
    rng = random.Random(2028)

    def add_skyscraper(name, cx, cy, w, d, h, mat, setback_levels=1, spire_h=0.0, yaw=0.0):
        bm = bmesh.new()
        cur_w, cur_d = w, d
        z_cur = -10.0
        tiers = setback_levels + 1
        for t in range(tiers):
            th = (h - z_cur) * (0.68 if t < tiers - 1 else 1.0)
            res = bmesh.ops.create_cube(bm, size=1.0)
            for v in res["verts"]:
                v.co.x *= cur_w
                v.co.y *= cur_d
                v.co.z = (v.co.z + 0.5) * th + z_cur
            z_cur += th
            cur_w *= rng.uniform(0.66, 0.80)
            cur_d *= rng.uniform(0.68, 0.82)

        # Architectural rooftop crown / mechanical parapet
        res = bmesh.ops.create_cube(bm, size=1.0)
        for v in res["verts"]:
            v.co.x *= cur_w * 0.58
            v.co.y *= cur_d * 0.58
            v.co.z = (v.co.z + 0.5) * rng.uniform(2.2, 4.5) + z_cur

        if spire_h > 0.1:
            res = bmesh.ops.create_cone(
                bm, cap_ends=True, cap_tris=False, segments=8, radius1=0.55, radius2=0.06, depth=spire_h
            )
            for v in res["verts"]:
                v.co.z += z_cur + spire_h * 0.5

        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(name, mesh)
        obj.location = (cx, cy, 0.0)
        obj.rotation_euler = (0.0, 0.0, math.radians(yaw))
        obj.data.materials.append(mat)
        col.objects.link(obj)

    # Note: Camera at Z=34m, pitch=+4.2 deg, vertical half-FOV ~ 18.7 deg
    # Top of frame at Y=160m is Z = 34 + 160*tan(22.9 deg) = 101.5m; at Y=280m is Z = 152m!
    # So mid-tier towers h ~ 52..76m and far supertalls h ~ 85..118m leave ~35-42% luminous open morning sky!

    # Crisp white horizontal-louvered architectural building in lower-mid-right behind palm fronds (like reference!)
    add_skyscraper("LouverHero", cx=32.0, cy=108.0, w=25.0, d=18.0, h=38.0, mat=tower_mats[3], setback_levels=0, yaw=7.0)
    add_skyscraper("LouverLeft", cx=-44.0, cy=118.0, w=20.0, d=16.0, h=44.0, mat=tower_mats[3], setback_levels=1, yaw=-6.0)

    # Tier 1: Midground sleek glass-and-steel skyscrapers (Y in [135, 205])
    mid_specs = [
        (-105, 162, 18, 16, 60, 1, 0, 5),
        (-78, 175, 20, 18, 72, 2, 10, -7),
        (-52, 160, 17, 16, 56, 1, 0, 4),
        (-26, 152, 19, 16, 68, 2, 8, -5),
        (2, 168, 21, 18, 78, 2, 14, 6),
        (28, 182, 18, 16, 66, 1, 0, -9),
        (54, 158, 19, 16, 62, 1, 0, 5),
        (80, 172, 21, 18, 74, 2, 11, -6),
        (106, 165, 18, 16, 58, 1, 0, 8),
        (-130, 180, 20, 18, 64, 1, 0, -4),
        (132, 178, 20, 18, 62, 1, 0, 6),
    ]
    for i, (cx, cy, w, d, h, sb, sp, yaw) in enumerate(mid_specs):
        add_skyscraper(f"MidTower_{i}", cx, cy, w, d, h, tower_mats[i % len(tower_mats)], sb, sp, yaw)

    # Tier 2: Far atmospheric mist supertall skyline (Y in [245, 360])
    far_specs = [
        (-165, 275, 26, 22, 92, 2, 14, 5),
        (-128, 290, 28, 24, 108, 2, 18, -6),
        (-92, 260, 24, 20, 88, 1, 0, 7),
        (-60, 285, 28, 24, 116, 3, 22, -4),
        (-28, 268, 24, 20, 98, 2, 12, 5),
        (8, 305, 30, 24, 124, 3, 26, -7),
        (42, 275, 25, 22, 104, 2, 16, 6),
        (76, 295, 28, 24, 114, 2, 20, -5),
        (110, 265, 24, 20, 94, 1, 0, 4),
        (145, 288, 26, 22, 102, 2, 16, -8),
        (180, 295, 25, 22, 90, 1, 0, 3),
    ]
    for i, (cx, cy, w, d, h, sb, sp, yaw) in enumerate(far_specs):
        add_skyscraper(f"FarTower_{i}", cx, cy, w, d, h, tower_mats[(i + 2) % len(tower_mats)], sb, sp, yaw)

    # Urban mid-rise base blocks filling the lower horizon cleanly
    for i in range(20):
        cx = -145.0 + i * 15.2 + rng.uniform(-3.0, 3.0)
        cy = rng.uniform(125.0, 210.0)
        w = rng.uniform(14.0, 20.0)
        d = rng.uniform(12.0, 16.0)
        h = rng.uniform(22.0, 42.0)
        add_skyscraper(f"BaseBlock_{i}", cx, cy, w, d, h, tower_mats[i % len(tower_mats)], 0, 0.0, rng.uniform(-8, 8))

    # --- Vivid Natural Backlit Tropical Palm & Balcony Foliage Shaders ---
    def make_leaf_mat(name, base_col, trans_col, rough=0.30):
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        nt = mat.node_tree
        ns = nt.nodes
        ls = nt.links
        ns.clear()

        out = ns.new("ShaderNodeOutputMaterial")
        mix_sh = ns.new("ShaderNodeMixShader")
        mix_sh.inputs["Fac"].default_value = 0.28
        bsdf = ns.new("ShaderNodeBsdfPrincipled")
        bsdf.inputs["Base Color"].default_value = (*base_col, 1.0)
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Specular IOR Level"].default_value = 0.58
        bsdf.inputs["Coat Weight"].default_value = 0.24
        bsdf.inputs["Coat Roughness"].default_value = 0.22

        trans = ns.new("ShaderNodeBsdfTranslucent")
        trans.inputs["Color"].default_value = (*trans_col, 1.0)

        ls.new(bsdf.outputs["BSDF"], mix_sh.inputs[1])
        ls.new(trans.outputs["BSDF"], mix_sh.inputs[2])
        ls.new(mix_sh.outputs["Shader"], out.inputs["Surface"])
        return mat

    # Rich sunlit tropical botanical chlorophyll greens (vibrant & natural, zero washed-out fog!)
    palm_bright = make_leaf_mat("PalmBright", (0.14, 0.28, 0.055), (0.48, 0.66, 0.14), rough=0.26)
    palm_mid = make_leaf_mat("PalmMid", (0.085, 0.20, 0.042), (0.32, 0.50, 0.11), rough=0.30)
    palm_deep = make_leaf_mat("PalmDeep", (0.050, 0.14, 0.030), (0.20, 0.36, 0.075), rough=0.34)
    broad_leaf_mat = make_leaf_mat("BroadLeaf", (0.068, 0.175, 0.036), (0.26, 0.44, 0.09), rough=0.24)
    stem_mat = make_leaf_mat("PalmStem", (0.14, 0.24, 0.06), (0.26, 0.38, 0.10), rough=0.42)

    def build_palm_frond(name, base_pos, length, yaw_deg, pitch_deg, arch_drop, roll_deg, n_pairs, mat, seed):
        r = random.Random(seed)
        bm_stem = bmesh.new()
        bm_leaf = bmesh.new()

        yaw = math.radians(yaw_deg)
        pitch = math.radians(pitch_deg)
        roll = math.radians(roll_deg)

        fwd0 = mu.Vector((math.sin(yaw) * math.cos(pitch), math.cos(yaw) * math.cos(pitch), math.sin(pitch))).normalized()
        world_up = mu.Vector((0.0, 0.0, 1.0))
        right0 = fwd0.cross(world_up)
        if right0.length < 1e-4:
            right0 = mu.Vector((1.0, 0.0, 0.0))
        right0.normalize()
        up0 = right0.cross(fwd0).normalized()

        cr, sr = math.cos(roll), math.sin(roll)
        right = right0 * cr + up0 * sr
        up = -right0 * sr + up0 * cr

        def stem_pt(t):
            return (
                mu.Vector(base_pos)
                + fwd0 * (t * length)
                + up * (math.sin(t * math.pi * 0.72) * length * 0.16 - (t ** 2.15) * arch_drop)
                + right * (math.sin(t * math.pi) * length * 0.04 * (1 if seed % 2 == 0 else -1))
            )

        n_seg = 24
        prev_ring = None
        for i in range(n_seg + 1):
            t = i / n_seg
            p = stem_pt(t)
            rad = 0.011 * (1.0 - 0.82 * t)
            tang = (stem_pt(min(1.0, t + 0.02)) - stem_pt(max(0.0, t - 0.02))).normalized()
            r_loc = tang.cross(up).normalized()
            u_loc = r_loc.cross(tang).normalized()
            ring = []
            for a_i in range(4):
                ang = a_i * math.pi * 0.5
                ring.append(bm_stem.verts.new(p + (r_loc * math.cos(ang) + u_loc * math.sin(ang)) * rad))
            if prev_ring is not None:
                for k in range(4):
                    kn = (k + 1) % 4
                    bm_stem.faces.new((prev_ring[k], prev_ring[kn], ring[kn], ring[k]))
            prev_ring = ring

        for k in range(n_pairs):
            t = 0.10 + 0.88 * (k / max(1, n_pairs - 1))
            p_root = stem_pt(t)
            tang = (stem_pt(min(1.0, t + 0.02)) - stem_pt(max(0.0, t - 0.02))).normalized()
            r_loc = tang.cross(up).normalized()
            u_loc = r_loc.cross(tang).normalized()

            env = math.sin(math.pow((t - 0.08) / 0.92, 0.72) * math.pi)
            leaf_len = length * (0.28 + 0.10 * env) * (0.45 + 0.55 * env) * r.uniform(0.90, 1.10)
            leaf_w = 0.017 + 0.015 * env

            for side in (-1.0, 1.0):
                ang_fwd = math.radians(42.0 + 18.0 * t + r.uniform(-5.0, 5.0))
                lift = 0.24 + 0.16 * r.uniform(-0.5, 1.0)
                dir_l = (r_loc * (side * math.sin(ang_fwd)) + tang * math.cos(ang_fwd) + u_loc * lift).normalized()
                blade_side = dir_l.cross(u_loc).normalized()

                droop = leaf_len * (0.24 + 0.22 * r.uniform(0.0, 1.0))
                segs = 4
                rows = []
                for s in range(segs + 1):
                    ts = s / segs
                    center = p_root + dir_l * (ts * leaf_len) - mu.Vector((0.0, 0.0, (ts ** 2.0) * droop))
                    w_cur = leaf_w * math.sin(math.pow(ts, 0.65) * math.pi * 0.92 + 0.12) * (1.0 - ts * 0.92)
                    if s == segs:
                        rows.append([bm_leaf.verts.new(center)])
                    else:
                        v_mid = bm_leaf.verts.new(center + u_loc * (w_cur * 0.25))
                        v_l = bm_leaf.verts.new(center - blade_side * w_cur)
                        v_r = bm_leaf.verts.new(center + blade_side * w_cur)
                        rows.append([v_l, v_mid, v_r])

                for s in range(segs):
                    if s < segs - 1:
                        bm_leaf.faces.new((rows[s][0], rows[s][1], rows[s + 1][1], rows[s + 1][0]))
                        bm_leaf.faces.new((rows[s][1], rows[s][2], rows[s + 1][2], rows[s + 1][1]))
                    else:
                        tip = rows[s + 1][0]
                        bm_leaf.faces.new((rows[s][0], rows[s][1], tip))
                        bm_leaf.faces.new((rows[s][1], rows[s][2], tip))

        for suffix, bm, m in (("_stem", bm_stem, stem_mat), ("_leaf", bm_leaf, mat)):
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            mesh = bpy.data.meshes.new(name + suffix)
            bm.to_mesh(mesh)
            bm.free()
            for p in mesh.polygons:
                p.use_smooth = True
            obj = bpy.data.objects.new(name + suffix, mesh)
            obj.data.materials.append(m)
            col.objects.link(obj)

    def build_broad_leaf_spray(name, base_pos, n_leaves, spread_scale, mat, seed):
        r = random.Random(seed)
        bm = bmesh.new()
        for _ in range(n_leaves):
            yaw = math.radians(r.uniform(-112.0, -28.0))
            pitch = math.radians(r.uniform(22.0, 56.0))
            llen = r.uniform(0.58, 1.12) * spread_scale
            lw = llen * r.uniform(0.18, 0.27)
            fwd = mu.Vector((math.sin(yaw) * math.cos(pitch), math.cos(yaw) * math.cos(pitch), math.sin(pitch))).normalized()
            side = fwd.cross(mu.Vector((0.0, 0.0, 1.0))).normalized()
            up = side.cross(fwd).normalized()
            p0 = mu.Vector(base_pos) + mu.Vector((r.uniform(-0.28, 0.28), r.uniform(-0.22, 0.22), r.uniform(-0.10, 0.10)))
            droop = llen * r.uniform(0.26, 0.42)
            segs = 6
            rows = []
            for s in range(segs + 1):
                ts = s / segs
                c = p0 + fwd * (ts * llen) - mu.Vector((0.0, 0.0, (ts ** 2.1) * droop))
                w_cur = lw * math.sin(math.pow(ts, 0.72) * math.pi)
                if s == 0 or s == segs:
                    rows.append([bm.verts.new(c)])
                else:
                    vm = bm.verts.new(c - up * (w_cur * 0.14))
                    vl = bm.verts.new(c - side * w_cur + up * (w_cur * 0.08))
                    vr = bm.verts.new(c + side * w_cur + up * (w_cur * 0.08))
                    rows.append([vl, vm, vr])
            bm.faces.new((rows[0][0], rows[1][1], rows[1][0]))
            bm.faces.new((rows[0][0], rows[1][2], rows[1][1]))
            for s in range(1, segs - 1):
                bm.faces.new((rows[s][0], rows[s][1], rows[s + 1][1], rows[s + 1][0]))
                bm.faces.new((rows[s][1], rows[s][2], rows[s + 1][2], rows[s + 1][1]))
            bm.faces.new((rows[segs - 1][0], rows[segs - 1][1], rows[segs][0]))
            bm.faces.new((rows[segs - 1][1], rows[segs - 1][2], rows[segs][0]))

        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        for p in mesh.polygons:
            p.use_smooth = True
        obj = bpy.data.objects.new(name, mesh)
        obj.data.materials.append(mat)
        col.objects.link(obj)

    # Feathery sunlit Areca palm fronds & lush tropical foliage sweeping gracefully in lower-right foreground!
    # Camera at Z=34.0, pitch=+4.2 deg -> at Y=4.0m, vertical center is Z=34.3m, bottom edge is Z~32.95m
    frond_specs = [
        ((1.88, 3.65, 32.85), 2.02, -72.0, 46.0, 0.42, 22.0, 44, palm_bright, 301),
        ((2.08, 3.92, 32.82), 2.22, -62.0, 56.0, 0.48, -18.0, 46, palm_mid, 302),
        ((1.65, 4.10, 32.78), 1.82, -82.0, 34.0, 0.36, 30.0, 40, palm_bright, 303),
        ((2.24, 4.22, 32.88), 2.10, -50.0, 62.0, 0.40, -10.0, 44, palm_deep, 304),
        ((1.40, 4.35, 32.68), 1.62, -88.0, 24.0, 0.30, 16.0, 38, palm_mid, 305),
        ((2.35, 3.85, 33.02), 1.90, -76.0, 48.0, 0.38, -28.0, 42, palm_bright, 306),
        ((1.12, 4.72, 32.62), 1.72, -74.0, 30.0, 0.34, 20.0, 38, palm_deep, 307),
        ((0.76, 5.05, 32.58), 1.54, -64.0, 26.0, 0.30, 14.0, 36, palm_mid, 308),
    ]
    for i, spec in enumerate(frond_specs):
        build_palm_frond(f"PalmFrond_{i}", *spec)

    # Lush tropical balcony foliage nestled cleanly at the lower-right base of the palm cluster
    build_broad_leaf_spray("BalconyFoliageR1", (1.92, 3.82, 32.82), 12, 1.08, broad_leaf_mat, 401)
    build_broad_leaf_spray("BalconyFoliageR2", (1.38, 4.28, 32.70), 9, 0.88, palm_deep, 402)

    # Compositor: beauty + Mist depth pass into temp dir
    scene.use_nodes = True
    ct = scene.node_tree
    cn = ct.nodes
    cl = ct.links
    cn.clear()
    rl = cn.new("CompositorNodeRLayers")
    comp_out = cn.new("CompositorNodeComposite")
    cl.new(rl.outputs["Image"], comp_out.inputs["Image"])

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        mist_out = cn.new("CompositorNodeOutputFile")
        mist_out.base_path = str(tmp)
        mist_out.format.file_format = "PNG"
        mist_out.format.color_mode = "BW"
        mist_out.format.color_depth = "16"
        mist_out.file_slots[0].path = "mist_"
        cl.new(rl.outputs["Mist"], mist_out.inputs[0])

        beauty_path = tmp / "beauty.png"
        scene.render.filepath = str(beauty_path)
        scene.render.image_settings.file_format = "PNG"
        scene.render.image_settings.color_mode = "RGB"
        scene.render.image_settings.color_depth = "8"

        bpy.ops.render.render(write_still=True)

        beauty = np.asarray(Image.open(beauty_path).convert("RGB"), dtype=np.float32) / 255.0
        mist_files = sorted(tmp.glob("mist_*.png"))
        mist_raw = np.asarray(Image.open(mist_files[0]), dtype=np.float32) / 65535.0
        if mist_raw.ndim == 3:
            mist_raw = mist_raw[..., 0]

    # --- Photographic High-Key Morning Aerial Perspective Haze & Soft Daylight Bloom ---
    H_img, W_img = beauty.shape[:2]
    yv = np.linspace(0.0, 1.0, H_img, dtype=np.float32)[:, None]
    xv = np.linspace(0.0, 1.0, W_img, dtype=np.float32)[None, :]

    # High-key warm-ivory morning sky haze (#f5f3ef top -> #f1eee8 horizon)
    sky_top = np.array([245.0, 243.5, 240.0], dtype=np.float32) / 255.0
    sky_hor = np.array([242.0, 239.0, 233.0], dtype=np.float32) / 255.0
    haze_col = sky_top[None, None, :] * (1.0 - yv[..., None]) + sky_hor[None, None, :] * yv[..., None]

    # Soft sunlit morning sky radiance in upper-right
    sun_glow = np.exp(-(((xv - 0.78) ** 2) / 0.24 + ((yv - 0.15) ** 2) / 0.14)) * 0.04
    haze_col = np.clip(haze_col + sun_glow[..., None] * np.array([1.0, 0.96, 0.88], dtype=np.float32), 0.0, 1.0)

    # Foreground palm fronds (mist < 0.03) stay 100% crisp, saturated, and haze-free!
    # Midground glass skyscrapers (~36-58% haze) stay crisp & architectural; far supertalls (~74-86%) melt into morning ivory mist!
    is_bg = (mist_raw >= 0.03).astype(np.float32)
    haze_amt = is_bg * np.clip(0.18 + 0.66 * np.power(mist_raw, 0.78), 0.0, 0.86)
    # Soft atmospheric sky blend only on pure sky (mist >= 0.98) & subtle lower-horizon valley mist
    horizon_veil = np.clip((yv - 0.56) / 0.44, 0.0, 1.0) * 0.18 * is_bg
    haze_amt = np.clip(haze_amt + horizon_veil, 0.0, 0.92)
    haze_amt = np.where(mist_raw > 0.97, 0.96, haze_amt)

    comp = beauty * (1.0 - haze_amt[..., None]) + haze_col * haze_amt[..., None]

    # Delicate optical morning daylight bloom around bright sky & sunlit glass edges
    bright = np.clip((comp - 0.86) / 0.14, 0.0, 1.0)
    bright_img = Image.fromarray((bright * 255).astype(np.uint8), mode="RGB").filter(ImageFilter.GaussianBlur(radius=16))
    bloom = np.asarray(bright_img, dtype=np.float32) / 255.0
    comp = np.clip(comp + bloom * 0.055, 0.0, 1.0)

    save_rgb(comp, OUT_DIR / "city-garden-view.jpg", quality=93)
    print(f"    done in {time.time() - t0:.1f}s (device={'METAL' if has_gpu else 'CPU'})")


# =============================================================================
# 5. Museum-Quality Minimalist Plaster & Gold-Leaf Relief Artwork (1280x720)
#    Solid opaque sculpted lime-plaster strata + crisp notched-trowel flutes +
#    burnished hand-gilded champagne-gold leaf under raking gallery lighting.
# =============================================================================

def generate_screen_art():
    t0 = time.time()
    print("5/5 Generating 1280x720 Museum-Quality Plaster & Gold Abstract Artwork...")
    W, H = 2560, 1440
    rng = np.random.default_rng(5590)

    xs = (np.arange(W, dtype=np.float32) + 0.5) / W
    ys = (np.arange(H, dtype=np.float32) + 0.5) / H
    u, v = np.meshgrid(xs, ys)
    ax = (u - 0.5) * (W / H)
    ay = 0.5 - v

    # Hand-troweled matte Venetian lime-plaster micro-texture & linen ground
    trowel_broad = periodic_fbm(u, v, 3, 2, 4, rng, gain=0.54)
    trowel_med = periodic_fbm(u + 0.27, v + 0.43, 12, 7, 4, rng, gain=0.56)
    trowel_fine = periodic_fbm(u + 0.61, v + 0.19, 36, 20, 3, rng, gain=0.55)
    lime_grit = periodic_perlin(u, v, 190, 110, rng) * 0.45 + rng.normal(0.0, 0.22, (H, W)).astype(np.float32)
    canvas_tooth = np.cos(u * 460.0 * math.tau) * np.cos(v * 260.0 * math.tau) * 0.035

    plaster_micro = trowel_med * 0.18 + trowel_fine * 0.10 + lime_grit * 0.055 + canvas_tooth

    # Base gallery warm alabaster-linen gesso canvas
    height = 0.25 * trowel_broad + plaster_micro
    albedo = np.empty((H, W, 3), dtype=np.float32)
    albedo[..., 0] = 0.905 + trowel_broad * 0.032 + trowel_med * 0.018
    albedo[..., 1] = 0.880 + trowel_broad * 0.030 + trowel_med * 0.016
    albedo[..., 2] = 0.840 + trowel_broad * 0.025 + trowel_med * 0.014

    warp_a = periodic_fbm(u, v, 2, 2, 3, rng) * 0.055

    # --- Opaque Stratum 1: Warm Travertine-Sand Sculpted Dune Plane (Left-Lower) ---
    d_dune = np.hypot((ax + 0.36) * 0.78, (ay + 0.50) * 1.12) + warp_a
    m_dune = np.clip((0.83 - d_dune) / 0.0065, 0.0, 1.0)
    dune_lip = np.exp(-((d_dune - 0.826) ** 2) / 0.000045) * 0.34
    h_dune = 0.72 + 0.22 * trowel_broad + plaster_micro * 1.15 + dune_lip
    height = height * (1.0 - m_dune) + h_dune * m_dune
    col_sand = np.array([0.818, 0.780, 0.728], dtype=np.float32) + trowel_med[..., None] * 0.028
    albedo = albedo * (1.0 - m_dune[..., None]) + col_sand * m_dune[..., None]

    # --- Opaque Stratum 2: Deep Sculpted Warm Charcoal-Umber Arch (Lower-Right) ---
    d_taupe = np.hypot((ax - 0.38) * 0.90, (ay + 0.54) * 1.04) + warp_a * 0.55
    m_taupe = np.clip((0.72 - d_taupe) / 0.006, 0.0, 1.0)
    taupe_lip = np.exp(-((d_taupe - 0.716) ** 2) / 0.00004) * 0.30
    h_taupe = 1.18 + 0.18 * trowel_broad + plaster_micro * 1.10 + taupe_lip
    height = height * (1.0 - m_taupe) + h_taupe * m_taupe
    col_taupe = np.array([0.335, 0.308, 0.285], dtype=np.float32) + trowel_med[..., None] * 0.024
    albedo = albedo * (1.0 - m_taupe[..., None]) + col_taupe * m_taupe[..., None]

    # --- Opaque Stratum 3: Hand-Combed Notched-Trowel Fluted Lime-Plaster Arc ---
    cx_c, cy_c = -0.10, -0.32
    rx_c = ax - cx_c
    ry_c = ay - cy_c
    r_comb = np.hypot(rx_c, ry_c) + warp_a * 0.18
    ang_comb = np.arctan2(ry_c, rx_c)

    # Crisp opaque sculptural silhouette (solid thick plaster slab sitting cleanly ON TOP!)
    r_in = np.clip((r_comb - 0.31) / 0.0055, 0.0, 1.0)
    r_out = np.clip((0.68 - r_comb) / 0.0055, 0.0, 1.0)
    ang_env = np.clip((ang_comb - 0.16) / 0.014, 0.0, 1.0) * np.clip((2.40 - ang_comb) / 0.014, 0.0, 1.0)
    m_comb = r_in * r_out * ang_env

    # Crisp organic notched-trowel plaster comb ridges (16 parallel sculpted lime ribs)
    tremor = periodic_fbm(u, v, 5, 3, 3, rng) * 0.0085
    flute_phase = (r_comb + tremor) * 142.0
    flutes = np.power(0.5 + 0.5 * np.sin(flute_phase), 0.72)
    comb_rim = (
        np.exp(-((r_comb - 0.312) ** 2) / 0.000035) + np.exp(-((r_comb - 0.678) ** 2) / 0.000035)
    ) * ang_env * 0.36
    h_comb = 1.62 + 0.92 * flutes + plaster_micro * 1.15 + comb_rim
    height = height * (1.0 - m_comb) + h_comb * m_comb
    col_comb = np.array([0.928, 0.905, 0.870], dtype=np.float32) + trowel_med[..., None] * 0.022
    albedo = albedo * (1.0 - m_comb[..., None]) + col_comb * m_comb[..., None]

    # --- Opaque Stratum 4: Solid Raised Sculpted Alabaster Disc (Cleanly Opaque Over Flutes!) ---
    d_disc = np.hypot(ax - 0.25, ay - 0.11) + warp_a * 0.08
    m_disc = np.clip((0.205 - d_disc) / 0.0045, 0.0, 1.0)
    disc_lip = np.exp(-((d_disc - 0.203) ** 2) / 0.000028) * 0.38
    # Flat hand-troweled matte plaster face sitting solidly ABOVE the combed flutes (h=2.75!)
    h_disc = 2.75 + 0.16 * trowel_broad + plaster_micro * 1.25 + disc_lip
    height = height * (1.0 - m_disc) + h_disc * m_disc
    col_disc = np.array([0.942, 0.922, 0.892], dtype=np.float32) + trowel_med[..., None] * 0.020
    albedo = albedo * (1.0 - m_disc[..., None]) + col_disc * m_disc[..., None]

    # --- Stratum 5: Hand-Gilded Ragged-Edge Burnished Champagne-Gold Leaf ---
    foil_patina = periodic_fbm(u, v, 16, 10, 4, rng, gain=0.56)
    foil_crackle = periodic_ridged_fbm(u, v, 22, 14, 3, rng)
    foil_tear = periodic_fbm(u + 0.33, v + 0.71, 8, 5, 3, rng)

    # 1) Generous organic burnished gold-leaf crescent hugging the right rim of the alabaster disc
    d_gold_in = np.hypot(ax - 0.215, ay - 0.118) + foil_tear * 0.024
    m_gold_cres = (
        m_disc
        * np.clip((d_gold_in - 0.155) / 0.012, 0.0, 1.0)
        * np.clip((ax - 0.22) / 0.045, 0.0, 1.0)
    )
    # 2) Organic hand-gilded kintsugi gold-leaf vein arcing delicately across the plaster relief
    curve_y = -0.055 + 0.125 * np.sin(ax * 2.35 + 0.45) + periodic_fbm(u, v, 3, 2, 3, rng) * 0.042
    d_rib = np.abs(ay - curve_y)
    rib_env = np.clip(1.0 - np.abs(ax - 0.04) / 0.74, 0.0, 1.0) ** 0.72
    rib_w = (0.0042 + 0.012 * np.clip(foil_patina + 0.48, 0.0, 1.0)) * rib_env
    m_gold_rib = np.clip((rib_w - d_rib) / 0.0024, 0.0, 1.0) * (rib_env > 0.04)

    gold_mask = np.clip(m_gold_cres + m_gold_rib, 0.0, 1.0)
    # Authentic hand-laid gold-leaf micro-patina & ragged leaf fissures
    leaf_edge_var = np.clip(0.84 + 0.42 * foil_patina - 0.32 * (foil_crackle ** 7), 0.0, 1.0)
    gold_mask = np.clip(gold_mask * leaf_edge_var, 0.0, 1.0)
    height += gold_mask * 0.16

    # --- Crisp Raking Gallery Track-Light Shading + Directional Cast Shadow + Metallic Gold ---
    nrm_rgb = height_to_normal_rgb(height, strength=2.6, wrap=False)
    nx = nrm_rgb[..., 0] * 2.0 - 1.0
    ny = nrm_rgb[..., 1] * 2.0 - 1.0
    nz = nrm_rgb[..., 2] * 2.0 - 1.0

    # Warm gallery track light raking from upper-left (-0.60, +0.48, +0.64)
    lx, ly, lz = -0.60, 0.48, 0.64
    l_len = math.sqrt(lx * lx + ly * ly + lz * lz)
    lx, ly, lz = lx / l_len, ly / l_len, lz / l_len
    ndotl = np.clip(nx * lx + ny * ly + nz * lz, 0.0, 1.0)
    ndotl_fill = np.clip(nx * 0.45 + ny * (-0.38) + nz * 0.81, 0.0, 1.0)

    # Crisp physical short-range cast drop shadow along light direction (replaces blurry halo!)
    # Shift height down-right along light ray (dx = +10px, dy = +8px) to compute genuine relief shadow!
    shadow = np.ones((H, W), dtype=np.float32)
    for step, (sx_i, sy_i, w_s) in enumerate(((5, 4, 0.22), (11, 9, 0.20), (18, 14, 0.16), (26, 21, 0.10))):
        h_occl = np.roll(np.roll(height, sy_i, axis=0), sx_i, axis=1)
        # Mask wrap edges cleanly
        h_occl[:sy_i, :] = height[:sy_i, :]
        h_occl[:, :sx_i] = height[:, :sx_i]
        occl = np.clip((h_occl - height - 0.22) * 0.85, 0.0, 1.0)
        shadow -= occl * w_s
    shadow = np.clip(shadow, 0.56, 1.0)
    # Soften shadow slightly (realistic gallery softbox penumbra, zero double-halo!)
    shadow = np.asarray(
        Image.fromarray((shadow * 255).astype(np.uint8), mode="L").filter(ImageFilter.GaussianBlur(radius=5)),
        dtype=np.float32,
    ) / 255.0

    key_col = np.array([1.05, 0.99, 0.91], dtype=np.float32)
    fill_col = np.array([0.85, 0.87, 0.91], dtype=np.float32)
    irr = ndotl[..., None] * 0.72 * shadow[..., None] * key_col + ndotl_fill[..., None] * 0.28 * fill_col + 0.12
    plaster_lit = albedo * irr

    # Burnished metallic champagne-gold leaf shading (GGX highlight + warm foil gleam)
    hx, hy, hz = lx, ly, lz + 1.0
    h_len = math.sqrt(hx * hx + hy * hy + hz * hz)
    hx, hy, hz = hx / h_len, hy / h_len, hz / h_len
    ndoth = np.clip(nx * hx + ny * hy + nz * hz, 0.0, 1.0)
    spec = np.power(ndoth, 11.0) * 0.72 + np.power(ndoth, 46.0) * 0.58
    gold_base = np.array([0.81, 0.66, 0.38], dtype=np.float32)
    gold_hi = np.array([1.00, 0.92, 0.68], dtype=np.float32)
    gold_lit = (
        gold_base * (0.38 + 0.58 * ndotl[..., None] * shadow[..., None] + 0.16 * foil_patina[..., None])
        + gold_hi * spec[..., None] * shadow[..., None] * (0.76 + 0.24 * foil_patina[..., None])
    )

    final = plaster_lit * (1.0 - gold_mask[..., None]) + gold_lit * gold_mask[..., None]

    # Subtle gallery framing vignette
    vig = 1.0 - 0.11 * np.clip(((u - 0.5) * 1.45) ** 2 + ((v - 0.5) * 1.45) ** 2, 0.0, 1.0)
    final = np.clip(final * vig[..., None], 0.0, 1.0)

    img_hi = Image.fromarray(np.clip(final * 255.0 + 0.5, 0, 255).astype(np.uint8), mode="RGB")
    img_out = img_hi.resize((1280, 720), Image.Resampling.LANCZOS)
    out_path = OUT_DIR / "kids-screen-art.jpg"
    img_out.save(out_path, quality=94, optimize=True, subsampling=0)
    print(f"  wrote {out_path.relative_to(ROOT)} ({img_out.size[0]}x{img_out.size[1]}, {out_path.stat().st_size:,} bytes)")
    print(f"    done in {time.time() - t0:.1f}s")


def main():
    t_all = time.time()
    generate_marble()
    generate_oak_pbr()
    generate_rug()
    generate_city_garden_view()
    generate_screen_art()
    print(f"All Kids' Suite PBR textures generated successfully in {time.time() - t_all:.1f}s.")


if __name__ == "__main__":
    main()
