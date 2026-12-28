"""Blender 4.5 LTS: Build Kids' Sculptural Suite — Tailored Luxury Architectural
Floor-to-Ceiling Drapery:
- Drapes_Sheer  : Double-layered ultra-fine (140x28) translucent ripple-fold
                  ivory sheer curtains with natural irregular pleat depths.
- Drapes_Outer  : Heavy deep sage-charcoal velvet blackout drapes (96x32 per
                  panel) with graceful top pinch-pleats, smooth C-infinity
                  organic multi-harmonic vertical velvet folds, tailored wall
                  returns, weighted hem flare, and soft floor-kiss break.
- Drapes_Pelmet : Slim dark-bronze recessed ceiling curtain track pelmet and
                  triple extruded curtain channels tucked at Y = 3.165 / 3.225.

Exports: src/kids/assets/kids-drapes.glb
"""
import math
import random
from pathlib import Path
import bpy
import bmesh
import mathutils as mu

ROOT = Path(__file__).resolve().parents[1]
OUT_GLB = ROOT / "src" / "kids" / "assets" / "kids-drapes.glb"
OUT_GLB.parent.mkdir(parents=True, exist_ok=True)


def v3(x, z_three, y_up):
    """Map Three.js (x=East, y=Up, z=South) to Blender (X, -Z, Y)."""
    return mu.Vector((x, -z_three, y_up))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def smoothstep(edge0, edge1, x):
    t = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


def soft_clamp(val, lo, hi):
    """C-infinity smooth soft limiter (never creates flat clipped creases or shelves!)."""
    mid = 0.5 * (lo + hi)
    half = 0.5 * (hi - lo)
    return mid + half * math.tanh((val - mid) / max(1e-6, half))


def build_irregular_pleat_profile(n_folds, seed, pitch_jitter=0.18, amp_jitter=0.26):
    """Generate organic non-uniform pleat knots so drapery never looks like a rigid sine wave."""
    rng = random.Random(seed)
    raw_w = [1.0 + rng.uniform(-pitch_jitter, pitch_jitter) for _ in range(n_folds)]
    total_w = sum(raw_w)
    cum = [0.0]
    acc = 0.0
    for w in raw_w:
        acc += w / total_w
        cum.append(acc)
    cum[-1] = 1.0
    amps = [1.0 + rng.uniform(-amp_jitter, amp_jitter) for _ in range(n_folds + 1)]
    skews = [rng.uniform(-0.24, 0.24) for _ in range(n_folds + 1)]
    drifts = [rng.uniform(-0.022, 0.022) for _ in range(n_folds + 1)]
    return cum, amps, skews, drifts


def eval_pleat_field(tz, cum, amps, skews, drifts):
    """Evaluate continuous warped pleat phase, local depth, skew, and vertical drift."""
    n = len(cum) - 1
    tz_c = max(0.0, min(1.0, tz))
    idx = 0
    while idx < n - 1 and tz_c > cum[idx + 1]:
        idx += 1
    u0, u1 = cum[idx], cum[idx + 1]
    frac = (tz_c - u0) / max(1e-6, u1 - u0)
    s = smoothstep(0.0, 1.0, frac)
    phase = (idx + frac) * math.tau
    amp_mult = amps[idx] * (1.0 - s) + amps[idx + 1] * s
    skew = skews[idx] * (1.0 - s) + skews[idx + 1] * s
    drift = drifts[idx] * (1.0 - s) + drifts[idx + 1] * s
    return phase, amp_mult, skew, drift


def add_sheer_layer(
    bm,
    uv_layer,
    x_base,
    z0,
    z1,
    y0,
    y1,
    n_folds,
    amp,
    seg_z=140,
    seg_y=28,
    seed=101,
    phase_off=0.0,
    edge_density_bias=0.16,
    max_half_env=0.029,
):
    """Build one ultra-fine (140x28) translucent ripple-fold sheer curtain with arc-length UVs."""
    cum, amps, skews, drifts = build_irregular_pleat_profile(
        n_folds, seed=seed, pitch_jitter=0.16, amp_jitter=0.25
    )
    span_z = z1 - z0
    height = y1 - y0

    verts_grid = []
    u_cloth_grid = []
    v_cloth_grid = []

    for iy in range(seg_y + 1):
        ty = iy / seg_y
        y_base = y0 + ty * height

        # Smooth continuous architectural sheer profile:
        # Crisp ripple-fold tape at top track, gently relaxing mid-window, subtle weighted lead-cord hem
        header_pinch = smoothstep(0.88, 1.0, ty)
        hem_flare = 1.0 + 0.24 * ((1.0 - ty) ** 1.6)
        mid_soften = 1.0 - 0.12 * math.sin(ty * math.pi)
        hem_curl = (1.0 - smoothstep(0.0, 0.06, ty)) * 0.007

        row_pts = []
        for iz in range(seg_z + 1):
            tz = iz / seg_z
            # Slightly fuller gathers behind side blackout stacks, airier sunlit folds across center
            tz_warped = tz - edge_density_bias * math.sin(tz * math.tau) / math.tau
            tz_warped = max(0.0, min(1.0, tz_warped))

            phase, amp_m, skew, drift = eval_pleat_field(tz_warped, cum, amps, skews, drifts)
            sway_env = math.sin(ty * math.pi) * (1.0 - 0.35 * ty)
            ph = phase + phase_off + drift * 18.0 * sway_env + 0.16 * math.sin(ty * 2.2 + tz * 4.8)

            # Soft organic ripple-fold wave + gentle second/third harmonic natural cloth curve
            w_primary = math.sin(ph + skew * 0.45)
            w_harm2 = 0.15 * math.sin(2.0 * ph - 0.30 + skew)
            w_harm3 = 0.04 * math.cos(3.0 * ph + 0.45)
            # Subtle top wave-tape definition tapering smoothly below top 12%
            w_header = header_pinch * (0.12 * math.sin(2.0 * ph))

            breeze = (
                0.0045
                * math.sin(tz * math.pi)
                * math.sin(ty * math.pi * 1.1)
                * math.sin(tz * 3.1 * math.pi + ty * 1.6 + seed)
            )

            edge_env = 0.68 + 0.32 * smoothstep(0.0, 0.04, tz) * smoothstep(1.0, 0.96, tz)
            local_amp = amp * amp_m * hem_flare * mid_soften * edge_env

            dx_raw = (w_primary + w_harm2 + w_harm3 + w_header) * local_amp - hem_curl * (0.5 + 0.5 * w_primary) + breeze
            dx = soft_clamp(dx_raw, -max_half_env, max_half_env)

            dy_top = -0.0025 * header_pinch * (0.5 - 0.5 * math.cos(ph))
            dy_bot = 0.0016 * (1.0 - smoothstep(0.0, 0.07, ty)) * (0.5 + 0.5 * math.sin(ph))

            dz_gather = 0.004 * math.cos(ph) * (0.55 + 0.45 * (1.0 - ty))
            z = z0 + tz * span_z + dz_gather * math.sin(tz * math.pi)
            x = x_base + dx
            y = max(y0, min(y1, y_base + dy_top + dy_bot))

            row_pts.append((x, z, y))

        row_u = [0.0]
        acc_len = 0.0
        for iz in range(1, seg_z + 1):
            p0 = row_pts[iz - 1]
            p1 = row_pts[iz]
            acc_len += math.hypot(p1[0] - p0[0], p1[1] - p0[1])
            row_u.append(acc_len * 0.72)

        row_verts = [bm.verts.new(v3(px, pz, py)) for (px, pz, py) in row_pts]
        verts_grid.append(row_verts)
        u_cloth_grid.append(row_u)
        v_cloth_grid.append(y_base * 0.72)

    for iy in range(seg_y):
        v0 = v_cloth_grid[iy]
        v1 = v_cloth_grid[iy + 1]
        for iz in range(seg_z):
            f = bm.faces.new((
                verts_grid[iy][iz],
                verts_grid[iy][iz + 1],
                verts_grid[iy + 1][iz + 1],
                verts_grid[iy + 1][iz],
            ))
            uvs = (
                (u_cloth_grid[iy][iz], v0),
                (u_cloth_grid[iy][iz + 1], v0),
                (u_cloth_grid[iy + 1][iz + 1], v1),
                (u_cloth_grid[iy + 1][iz], v1),
            )
            for loop, uv_co in zip(f.loops, uvs):
                loop[uv_layer].uv = uv_co


def add_velvet_drape_panel(
    bm,
    uv_layer,
    x_base,
    z0,
    z1,
    y0,
    y1,
    n_folds,
    amp,
    wall_side="low",
    seg_z=96,
    seg_y=32,
    seed=201,
):
    """Build a heavy tailored velvet blackout panel (96x32) with:
    - Smooth tailored top pinch-pleat header gathered neatly inside the ceiling pelmet
      (shallower tight pinch-pleat ridges at Y=top blossoming gracefully into deep velvet columns!)
    - C-infinity smooth asymmetric multi-harmonic organic folds (ZERO flat clipping / shelves!)
    - Subtle gravity lateral drift & soft diagonal secondary velvet folds
    - Graceful weighted hem flare, subtle blind-stitched hem welt, and soft floor-kiss break at Y=0.004
    - Tailored wall-side return + rounded thick inner leading-edge hem
    """
    cum, amps, skews, drifts = build_irregular_pleat_profile(
        n_folds, seed=seed, pitch_jitter=0.20, amp_jitter=0.28
    )
    span_z = z1 - z0
    height = y1 - y0

    verts_grid = []
    u_cloth_grid = []
    v_cloth_grid = []

    for iy in range(seg_y + 1):
        u_lin = iy / seg_y
        # Slightly denser sampling near top pinch-pleats and floor-kiss hem
        ty = u_lin - 0.05 * math.sin(u_lin * math.tau)
        ty = max(0.0, min(1.0, ty))
        y_base = y0 + ty * height

        # Smooth, continuous, shelf-free vertical tailoring envelopes:
        # 1. Top pinch-pleat header zone: gently narrows depth near ceiling track (0.64x at ty=1)
        #    while adding delicate narrow pinch-pleat flutes right at the top 14%
        header_t = smoothstep(0.84, 1.0, ty)
        pinch_flute_w = smoothstep(0.76, 0.99, ty)
        # 2. Organic fold blossoming from narrow tailored top header -> lush mid-body -> weighted hem flare!
        #    At ty=1.0 -> 0.62, at ty=0.7 -> 0.92, at ty=0.35 -> 1.02, at ty=0.0 -> 1.24
        body_depth = 0.62 + 0.34 * (1.0 - smoothstep(0.74, 1.0, ty)) + 0.28 * ((1.0 - ty) ** 1.75)
        # 3. Gentle weighted floor-kiss flare & curl right above floor (bottom ~16 cm)
        floor_kiss = (1.0 - smoothstep(0.0, 0.085, ty)) ** 1.4
        # 4. Very subtle blind-stitched bottom hem welt (~8 cm from floor)
        hem_welt = 0.0022 * smoothstep(0.020, 0.027, ty) * (1.0 - smoothstep(0.027, 0.036, ty))

        # Graceful bottom sweep widening ~4.2 cm toward window opening + slight top header tuck
        lead_flare = 0.042 * ((1.0 - ty) ** 1.70)
        header_tuck = -0.018 * (ty ** 2.4)

        row_pts = []
        for iz in range(seg_z + 1):
            tz = iz / seg_z
            s_lead = tz if wall_side == "low" else (1.0 - tz)

            phase, amp_m, skew, drift = eval_pleat_field(tz, cum, amps, skews, drifts)

            # Organic gravity lateral drift & gentle S-relaxation down the 3.16m drop
            sway_env = math.sin(ty * math.pi) * (1.0 - 0.30 * ty)
            low_relax = (1.0 - ty) ** 1.5
            ph = phase + drift * 34.0 * sway_env + 0.14 * math.sin(ty * 2.1 + tz * 3.8 + seed) * low_relax

            # Plump room-facing velvet column crests (-X) & deeper narrow recessed valleys (+X)
            c1 = -math.cos(ph + skew * 0.45)
            c2 = -0.20 * math.cos(2.0 * ph - 0.18 + skew * 0.55)
            c3 = 0.055 * math.sin(3.0 * ph + 0.35)

            # Delicate tailored top pinch-pleats: sharpens each pleat crest cleanly right below the track
            # while smoothly diminishing depth so there is ZERO bulging shelf!
            pinch_detail = pinch_flute_w * (
                -0.16 * math.cos(3.0 * ph)
                + 0.08 * math.cos(2.0 * ph)
            )

            # Soft organic diagonal secondary velvet tension folds across mid-lower body
            sec_fold = (
                0.095
                * (1.0 - header_t)
                * math.sin(ty * 4.4 + tz * n_folds * 2.8 + seed)
                * math.sin(ty * math.pi)
            )

            # Fuller luxurious pleats toward the window-facing leading edge
            lead_depth = 0.84 + 0.26 * smoothstep(0.12, 0.92, s_lead)
            wall_taper = smoothstep(0.0, 0.055, s_lead)

            local_amp = amp * amp_m * body_depth * lead_depth * (0.42 + 0.58 * wall_taper)
            dx_wave = (c1 + c2 + c3 + pinch_detail + sec_fold) * local_amp

            # Smooth C-infinity soft envelope preserving planter clearance (X>=5.215) & sheer clearance (X<=5.382)
            dx = soft_clamp(dx_wave, -0.084, 0.072)

            # Soft weighted floor-kiss curl subtly sweeping the bottom crests outward into the room
            dx -= floor_kiss * (0.014 + 0.008 * max(0.0, -c1)) * wall_taper
            dx -= hem_welt * wall_taper

            # Tailored architectural wall-side return wrapping smoothly toward East wall pier
            return_t = 1.0 - smoothstep(0.0, 0.065, s_lead)
            dx += return_t * 0.140

            # Soft rounded inner leading-edge turn-back
            lead_hem_t = smoothstep(0.955, 1.0, s_lead)
            dx += lead_hem_t * 0.016

            # Lateral Z coordinate with graceful bottom flare sweep & gentle pinch-pleat gather
            lead_dir = 1.0 if wall_side == "low" else -1.0
            z_sweep = lead_dir * (lead_flare + header_tuck) * (s_lead ** 1.35)
            z_pinch = 0.011 * math.sin(ph) * (0.50 + 0.50 * pinch_flute_w) * math.sin(s_lead * math.pi)
            z = z0 + tz * span_z + z_sweep + z_pinch

            # Delicate scalloped top carrier catenary (~4 mm) & soft floor-kiss undulation
            dy_top = -0.0040 * header_t * (0.5 - 0.5 * math.cos(ph))
            dy_bot = 0.0020 * floor_kiss * (0.5 + 0.5 * math.cos(ph))
            y = max(y0, min(y1, y_base + dy_top + dy_bot))

            row_pts.append((x_base + dx, z, y))

        # Folded inner leading-edge hem thickness so leading edge looks bespoke & substantial from all angles
        if wall_side == "low":
            p_lead = row_pts[-1]
            row_pts.append((p_lead[0] + 0.016, p_lead[1] - 0.004, p_lead[2]))
            row_pts.append((p_lead[0] + 0.032, p_lead[1] - 0.016, p_lead[2]))
        else:
            p_lead = row_pts[0]
            row_pts.insert(0, (p_lead[0] + 0.016, p_lead[1] + 0.004, p_lead[2]))
            row_pts.insert(0, (p_lead[0] + 0.032, p_lead[1] + 0.016, p_lead[2]))

        # Cumulative horizontal cloth arc-length UVs (zero stretching on deep folds!)
        row_u = [0.0]
        acc_len = 0.0
        for k in range(1, len(row_pts)):
            p0 = row_pts[k - 1]
            p1 = row_pts[k]
            acc_len += math.hypot(p1[0] - p0[0], p1[1] - p0[1])
            row_u.append(acc_len * 0.78)

        row_verts = [bm.verts.new(v3(px, pz, py)) for (px, pz, py) in row_pts]
        verts_grid.append(row_verts)
        u_cloth_grid.append(row_u)
        v_cloth_grid.append(y_base * 0.78)

    n_cols = len(verts_grid[0]) - 1
    for iy in range(seg_y):
        v0 = v_cloth_grid[iy]
        v1 = v_cloth_grid[iy + 1]
        for iz in range(n_cols):
            f = bm.faces.new((
                verts_grid[iy][iz],
                verts_grid[iy][iz + 1],
                verts_grid[iy + 1][iz + 1],
                verts_grid[iy + 1][iz],
            ))
            uvs = (
                (u_cloth_grid[iy][iz], v0),
                (u_cloth_grid[iy][iz + 1], v0),
                (u_cloth_grid[iy + 1][iz + 1], v1),
                (u_cloth_grid[iy + 1][iz], v1),
            )
            for loop, uv_co in zip(f.loops, uvs):
                loop[uv_layer].uv = uv_co


def add_extruded_box(bm, uv_layer, x0, x1, z0, z1, y0, y1):
    """Add an axis-aligned architectural metal prism with clean box UVs."""
    corners = [
        v3(x0, z0, y0),
        v3(x1, z0, y0),
        v3(x1, z1, y0),
        v3(x0, z1, y0),
        v3(x0, z0, y1),
        v3(x1, z0, y1),
        v3(x1, z1, y1),
        v3(x0, z1, y1),
    ]
    vs = [bm.verts.new(c) for c in corners]
    quads = (
        (0, 3, 2, 1),
        (4, 5, 6, 7),
        (0, 1, 5, 4),
        (2, 3, 7, 6),
        (0, 4, 7, 3),
        (1, 2, 6, 5),
    )
    for q in quads:
        f = bm.faces.new([vs[i] for i in q])
        for loop in f.loops:
            co = loop.vert.co
            loop[uv_layer].uv = (-co.y * 0.5, co.x * 0.5 + co.z * 0.5)


def add_recessed_track_pelmet(bm, uv_layer, z0, z1, y_track, track_xs):
    """Build slim dark-bronze recessed architectural curtain track pelmet."""
    x_front = 5.205
    x_back = 5.535

    # Front slim dark-bronze shadow-gap reveal trim fascia tucked neatly into ceiling soffit
    add_extruded_box(bm, uv_layer, x_front, x_front + 0.014, z0, z1, y_track - 0.008, y_track + 0.036)
    # Recessed top pocket backing plate above tracks
    add_extruded_box(bm, uv_layer, x_front, x_back, z0, z1, y_track + 0.022, y_track + 0.036)
    # End-return pelmet cheeks closing both ends neatly
    for ez0, ez1 in ((z0, z0 + 0.012), (z1 - 0.012, z1)):
        add_extruded_box(bm, uv_layer, x_front, x_back, ez0, ez1, y_track - 0.006, y_track + 0.036)

    # Triple extruded C-channel curtain tracks with recessed bottom carrier slots
    for idx, tx in enumerate(track_xs):
        hw = 0.015 if idx == 0 else 0.011
        slot_hw = 0.0045 if idx == 0 else 0.0035
        th = 0.019 if idx == 0 else 0.015
        yt0 = y_track
        yt1 = y_track + th
        add_extruded_box(bm, uv_layer, tx - hw, tx + hw, z0 + 0.012, z1 - 0.012, yt1 - 0.004, yt1)
        add_extruded_box(bm, uv_layer, tx - hw, tx - hw + 0.0035, z0 + 0.012, z1 - 0.012, yt0, yt1 - 0.004)
        add_extruded_box(bm, uv_layer, tx + hw - 0.0035, tx + hw, z0 + 0.012, z1 - 0.012, yt0, yt1 - 0.004)
        add_extruded_box(bm, uv_layer, tx - hw, tx - slot_hw, z0 + 0.012, z1 - 0.012, yt0, yt0 + 0.0032)
        add_extruded_box(bm, uv_layer, tx + slot_hw, tx + hw, z0 + 0.012, z1 - 0.012, yt0, yt0 + 0.0032)


def make_obj(name, bm, col, smooth=True):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = smooth
    if mesh.uv_layers:
        mesh.uv_layers.active = mesh.uv_layers[0]
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    return obj


def main():
    clear_scene()
    col = bpy.context.scene.collection

    # =========================================================================
    # 1. DRAPES_SHEER: Double-layered ultra-fine (140x28) ripple-fold ivory sheers
    # =========================================================================
    bm_sheer = bmesh.new()
    uv_sheer = bm_sheer.loops.layers.uv.new("UVMap")

    # Main East panoramic window: Z in [3.90, 8.80], Y in [0.005, 3.16]
    add_sheer_layer(
        bm_sheer, uv_sheer,
        x_base=5.422, z0=3.90, z1=8.80, y0=0.005, y1=3.16,
        n_folds=27, amp=0.026, seg_z=140, seg_y=28,
        seed=101, phase_off=0.15, edge_density_bias=0.16, max_half_env=0.030,
    )
    add_sheer_layer(
        bm_sheer, uv_sheer,
        x_base=5.488, z0=3.90, z1=8.80, y0=0.005, y1=3.16,
        n_folds=34, amp=0.021, seg_z=140, seg_y=28,
        seed=102, phase_off=1.45, edge_density_bias=0.09, max_half_env=0.026,
    )

    # Alcove East window: Z in [0.30, 3.16], Y in [0.005, 3.22]
    add_sheer_layer(
        bm_sheer, uv_sheer,
        x_base=5.422, z0=0.30, z1=3.16, y0=0.005, y1=3.22,
        n_folds=17, amp=0.025, seg_z=140, seg_y=28,
        seed=103, phase_off=0.55, edge_density_bias=0.13, max_half_env=0.030,
    )
    add_sheer_layer(
        bm_sheer, uv_sheer,
        x_base=5.488, z0=0.30, z1=3.16, y0=0.005, y1=3.22,
        n_folds=22, amp=0.020, seg_z=140, seg_y=28,
        seed=104, phase_off=2.10, edge_density_bias=0.07, max_half_env=0.026,
    )

    # =========================================================================
    # 2. DRAPES_OUTER: Heavy tailored sage-charcoal velvet blackout panels (96x32)
    # =========================================================================
    bm_outer = bmesh.new()
    uv_outer = bm_outer.loops.layers.uv.new("UVMap")

    # Main window side panels: Z in [3.68, 4.72] & [7.95, 9.10], Y in [0.004, 3.16]
    add_velvet_drape_panel(
        bm_outer, uv_outer,
        x_base=5.305, z0=3.68, z1=4.72, y0=0.004, y1=3.16,
        n_folds=7, amp=0.068, wall_side="low", seg_z=96, seg_y=32, seed=201,
    )
    add_velvet_drape_panel(
        bm_outer, uv_outer,
        x_base=5.305, z0=7.95, z1=9.10, y0=0.004, y1=3.16,
        n_folds=8, amp=0.070, wall_side="high", seg_z=96, seg_y=32, seed=202,
    )

    # Alcove window side panels: Z in [0.18, 0.90] & [2.55, 3.30], Y in [0.004, 3.22]
    add_velvet_drape_panel(
        bm_outer, uv_outer,
        x_base=5.305, z0=0.18, z1=0.90, y0=0.004, y1=3.22,
        n_folds=5, amp=0.064, wall_side="low", seg_z=96, seg_y=32, seed=203,
    )
    add_velvet_drape_panel(
        bm_outer, uv_outer,
        x_base=5.305, z0=2.55, z1=3.30, y0=0.004, y1=3.22,
        n_folds=5, amp=0.064, wall_side="high", seg_z=96, seg_y=32, seed=204,
    )

    # =========================================================================
    # 3. DRAPES_PELMET: Slim dark-bronze recessed ceiling curtain track rails
    # =========================================================================
    bm_pelmet = bmesh.new()
    uv_pelmet = bm_pelmet.loops.layers.uv.new("UVMap")

    track_xs = (5.305, 5.422, 5.488)
    add_recessed_track_pelmet(bm_pelmet, uv_pelmet, z0=3.65, z1=9.13, y_track=3.165, track_xs=track_xs)
    add_recessed_track_pelmet(bm_pelmet, uv_pelmet, z0=0.15, z1=3.33, y_track=3.225, track_xs=track_xs)

    s_obj = make_obj("Drapes_Sheer", bm_sheer, col, smooth=True)
    o_obj = make_obj("Drapes_Outer", bm_outer, col, smooth=True)
    p_obj = make_obj("Drapes_Pelmet", bm_pelmet, col, smooth=False)

    bpy.ops.object.select_all(action="DESELECT")
    for obj in (s_obj, o_obj, p_obj):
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
    print(f"Exported {OUT_GLB} ({OUT_GLB.stat().st_size:,} bytes)")
    for obj in (s_obj, o_obj, p_obj):
        print(f"  {obj.name}: {len(obj.data.vertices):,} verts, {len(obj.data.polygons):,} polys")


if __name__ == "__main__":
    main()
