import * as THREE from 'three';

const SIZE = 512;
const MASK = SIZE - 1;
const SHIFT = 9; // 1 << 9 === 512
const { sin, cos, sqrt, min, max, abs, PI } = Math;

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clampByte(v) {
  return v <= 0 ? 0 : v >= 255 ? 255 : (v + 0.5) | 0;
}

function hash2(x, y, seed) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function hash1(x, seed) {
  let h = Math.imul(x, 374761393) + Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Fast periodic 2D value-noise table sampled with smoothstep interpolation
function buildPeriodicGrid(period, seed) {
  const g = new Float32Array(period * period);
  for (let y = 0; y < period; y++) {
    for (let x = 0; x < period; x++) {
      g[y * period + x] = hash2(x, y, seed);
    }
  }
  return g;
}

function samplePeriodic(grid, period, u, v) {
  const fx = u * period;
  const fy = v * period;
  const x0 = fx | 0;
  const y0 = fy | 0;
  const tx = fx - x0;
  const ty = fy - y0;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const ix0 = x0 % period;
  const iy0 = y0 % period;
  const ix1 = (ix0 + 1) % period;
  const iy1 = (iy0 + 1) % period;
  const r0 = iy0 * period;
  const r1 = iy1 * period;
  const a = grid[r0 + ix0] + (grid[r0 + ix1] - grid[r0 + ix0]) * sx;
  const b = grid[r1 + ix0] + (grid[r1 + ix1] - grid[r1 + ix0]) * sx;
  return a + (b - a) * sy;
}

// Periodic 1D yarn slub profile (threads x steps) for coherent fiber thickness/tone runs
function buildYarnSlubs(threads, steps, seed) {
  const data = new Float32Array(threads * steps);
  for (let t = 0; t < threads; t++) {
    const base = hash1(t, seed) - 0.5;
    for (let s = 0; s < steps; s++) {
      const a = hash2(t, s, seed + 17) - 0.5;
      const b = hash2(t, (s + 1) % steps, seed + 17) - 0.5;
      // Sparse organic slub swelling
      const swell = hash2(t, s, seed + 53) > 0.84 ? 0.55 * hash2(t, s, seed + 89) : 0;
      data[t * steps + s] = base * 0.45 + (a + b) * 0.35 + swell;
    }
  }
  return data;
}

function sampleYarnSlub(slubs, steps, threadIdx, coord01) {
  const f = coord01 * steps;
  const s0 = f | 0;
  const t = f - s0;
  const st = t * t * (3 - 2 * t);
  const i0 = s0 % steps;
  const i1 = (i0 + 1) % steps;
  const row = threadIdx * steps;
  return slubs[row + i0] + (slubs[row + i1] - slubs[row + i0]) * st;
}

function buildNormalData(height, strength) {
  const out = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) {
    const yD = ((y - 1) & MASK) << SHIFT;
    const y0 = y << SHIFT;
    const yU = ((y + 1) & MASK) << SHIFT;
    for (let x = 0; x < SIZE; x++) {
      const xL = (x - 1) & MASK;
      const xR = (x + 1) & MASK;

      const hL = height[y0 + xL];
      const hR = height[y0 + xR];
      const hD = height[yD + x];
      const hU = height[yU + x];
      const hDL = height[yD + xL];
      const hDR = height[yD + xR];
      const hUL = height[yU + xL];
      const hUR = height[yU + xR];

      // 3x3 periodic Sobel; DataTexture flipY=false means +y is +v (tangent +Y)
      const dx = ((hUR + 2 * hR + hDR) - (hUL + 2 * hL + hDL)) * 0.125;
      const dy = ((hUL + 2 * hU + hUR) - (hDL + 2 * hD + hDR)) * 0.125;

      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const invLen = 1.0 / sqrt(nx * nx + ny * ny + nz * nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y0 + x) << 2;
      out[idx] = clampByte((nx * 0.5 + 0.5) * 255);
      out[idx + 1] = clampByte((ny * 0.5 + 0.5) * 255);
      out[idx + 2] = clampByte((nz * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  return out;
}

function makeDataTex(data, srgb, rx, ry, aniso) {
  const tex = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = aniso;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function cloneRepeat(tex, rx, ry) {
  const t = tex.clone();
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

// Precomputed rounded cylindrical yarn cross-section lookup table per pitch
function buildProfileLUT(pitch, sharp = true) {
  const lut = new Float32Array(pitch);
  for (let i = 0; i < pitch; i++) {
    const s = sin(((i + 0.5) / pitch) * PI);
    lut[i] = sharp ? (s <= 0 ? 0 : sqrt(s) * (0.35 + 0.65 * s)) : s;
  }
  return lut;
}

// ---------------------------------------------------------------------------
// 1. MARLED WARM CHARCOAL-TAUPE WOVEN WOOL-CASHMERE THROW
//    Fine 2x2 twill weave (128 yarns/tile) with soft brushed cashmere-wool nap,
//    organic marled heathering and subtle twisted-ply micro-relief.
// ---------------------------------------------------------------------------
function synthesizeThrowMaps(aniso) {
  const threads = 128; // 4 px per yarn pitch -> dense, plush luxury wool weave
  const pitch = SIZE / threads;
  const invPitch = 1 / pitch;
  const invSize = 1 / SIZE;
  const profLUT = buildProfileLUT(pitch, false);

  const albedo = new Uint8Array(SIZE * SIZE * 4);
  const rough = new Uint8Array(SIZE * SIZE * 4);
  const height = new Float32Array(SIZE * SIZE);

  const warpSlub = buildYarnSlubs(threads, 16, 101);
  const weftSlub = buildYarnSlubs(threads, 16, 203);
  const warpTone = new Float32Array(threads);
  const weftTone = new Float32Array(threads);
  const warpWarm = new Float32Array(threads);
  const weftWarm = new Float32Array(threads);
  for (let i = 0; i < threads; i++) {
    const wR = hash1(i, 307);
    const hR = hash1(i, 409);
    warpTone[i] = (wR - 0.5) * 0.24 + (wR > 0.82 ? 0.11 : 0) - (wR < 0.18 ? 0.08 : 0);
    weftTone[i] = (hR - 0.5) * 0.28 + (hR > 0.76 ? 0.15 : 0) - (hR < 0.16 ? 0.07 : 0);
    warpWarm[i] = (hash1(i, 503) - 0.5) * 0.10;
    weftWarm[i] = (hash1(i, 601) - 0.5) * 0.12;
  }

  const macroNoise = buildPeriodicGrid(8, 709);
  const midNoise = buildPeriodicGrid(24, 811);
  const napNoise = buildPeriodicGrid(96, 907);
  const fuzzNoise = buildPeriodicGrid(192, 991);

  // Calibrated warm stone-charcoal wool base (yields avg sRGB ~#6e665c)
  const baseR = 122;
  const baseG = 113;
  const baseB = 103;

  for (let y = 0; y < SIZE; y++) {
    const v = y * invSize;
    const hi = y >> 2;
    const py = y & 3;
    const ly = py * invPitch;
    const weftProf = 0.34 + 0.66 * profLUT[py];

    for (let x = 0; x < SIZE; x++) {
      const u = x * invSize;
      const wi = x >> 2;
      const px = x & 3;
      const lx = px * invPitch;
      const warpProf = 0.34 + 0.66 * profLUT[px];

      // Fine 2x2 wool twill with subtle herringbone break every 16 warp yarns
      const diag = (wi & 16) ? (wi - hi) : (wi + hi);
      const twillPhase = diag & 3;
      const warpOnTop = twillPhase < 2;

      const wSlub = sampleYarnSlub(warpSlub, 16, wi, v);
      const hSlub = sampleYarnSlub(weftSlub, 16, hi, u);

      const warpH = warpProf * ((warpOnTop ? 0.86 : 0.48) + 0.09 * wSlub);
      const weftH = weftProf * ((!warpOnTop ? 0.86 : 0.48) + 0.09 * hSlub);

      const macro = samplePeriodic(macroNoise, 8, u, v) - 0.5;
      const mid = samplePeriodic(midNoise, 24, u, v) - 0.5;
      const nap = samplePeriodic(napNoise, 96, u, v) - 0.5;
      const fuzz = samplePeriodic(fuzzNoise, 192, u, v) - 0.5;

      const isWarp = warpH >= weftH;
      const hTop = isWarp ? warpH : weftH;
      // Soft plush brushed-wool cavity (no harsh wicker holes); keep high-freq fuzz
      // mostly in albedo/roughness so normal derivatives stay smooth and shimmer-free.
      const gap = clamp01((hTop - 0.24) / 0.66);
      const hVal = clamp01(hTop * 0.72 + 0.16 * (mid + 0.5) + 0.10 * (nap + 0.5) + 0.02 * (fuzz + 0.5));

      const tone = isWarp
        ? warpTone[wi] + wSlub * 0.16
        : weftTone[hi] + hSlub * 0.19 + 0.04;
      const warm = isWarp ? warpWarm[wi] : weftWarm[hi] + 0.02;

      // Brushed cashmere-wool marl flecks & soft organic tonal clouding
      const fleck = (nap > 0.30 ? (nap - 0.30) * 0.55 : nap * 0.12) + fuzz * 0.10;
      const cavityAO = 0.76 + 0.24 * gap;
      const shade = cavityAO * (1.0 + tone + fleck + macro * 0.11 + mid * 0.08);

      const pIdx = (y << SHIFT) + x;
      height[pIdx] = hVal;

      const idx = pIdx << 2;
      albedo[idx] = clampByte(baseR * shade * (1.0 + warm * 0.35));
      albedo[idx + 1] = clampByte(baseG * shade * (1.0 + warm * 0.12));
      albedo[idx + 2] = clampByte(baseB * shade * (1.0 - warm * 0.28));
      albedo[idx + 3] = 255;

      // Plush wool-cashmere roughness: 0.79 on brushed nap crowns to 0.97 in valleys
      const rVal = clamp01(0.97 - 0.15 * gap - 0.03 * (nap + 0.5));
      const rb = clampByte(rVal * 255);
      rough[idx] = rb;
      rough[idx + 1] = rb;
      rough[idx + 2] = rb;
      rough[idx + 3] = 255;
    }
  }

  const normalData = buildNormalData(height, 2.9);
  const rx = 4.2;
  const ry = 4.2;
  return {
    map: makeDataTex(albedo, true, rx, ry, aniso),
    normalMap: makeDataTex(normalData, false, rx, ry, aniso),
    roughnessMap: makeDataTex(rough, false, rx, ry, aniso),
  };
}

// ---------------------------------------------------------------------------
// 2. STONEWASHED IVORY PERCALE-LINEN DUVET
//    Fine high-thread-count plain weave with organic cotton-linen micro-slubs
//    and very gentle washed cloth undulation for crisp yet supple light roll-off.
// ---------------------------------------------------------------------------
function synthesizeDuvetMaps(aniso) {
  const threads = 128; // 4 px per thread pitch -> crisp hotel percale-linen
  const pitch = SIZE / threads;
  const invSize = 1 / SIZE;
  const profLUT = buildProfileLUT(pitch, false);

  const albedo = new Uint8Array(SIZE * SIZE * 4);
  const rough = new Uint8Array(SIZE * SIZE * 4);
  const height = new Float32Array(SIZE * SIZE);

  const warpSlub = buildYarnSlubs(threads, 16, 1103);
  const weftSlub = buildYarnSlubs(threads, 16, 1201);
  const clothWave1 = buildPeriodicGrid(6, 1307);
  const clothWave2 = buildPeriodicGrid(16, 1409);
  const microFiber = buildPeriodicGrid(64, 1511);

  // Warm sunlit ivory-cream percale base
  const baseR = 242;
  const baseG = 234;
  const baseB = 222;

  for (let y = 0; y < SIZE; y++) {
    const v = y * invSize;
    const hi = y >> 2;
    const weftProf = profLUT[y & 3];

    for (let x = 0; x < SIZE; x++) {
      const u = x * invSize;
      const wi = x >> 2;
      const warpProf = profLUT[x & 3];

      const warpOnTop = ((wi + hi) & 1) === 0;
      const wSlub = sampleYarnSlub(warpSlub, 16, wi, v);
      const hSlub = sampleYarnSlub(weftSlub, 16, hi, u);

      const warpH = warpProf * (warpOnTop ? 0.84 : 0.50) + 0.04 * wSlub * warpProf;
      const weftH = weftProf * (!warpOnTop ? 0.84 : 0.50) + 0.04 * hSlub * weftProf;

      const topH = max(warpH, weftH);
      const slub = warpH >= weftH ? wSlub : hSlub;

      // Subtle organic washed-cotton undulation breaks up CG smoothness
      const wave1 = samplePeriodic(clothWave1, 6, u, v) - 0.5;
      const wave2 = samplePeriodic(clothWave2, 16, u, v) - 0.5;
      const fiber = samplePeriodic(microFiber, 64, u, v) - 0.5;

      const hVal = clamp01(0.38 * topH + 0.34 * (wave1 + 0.5) + 0.18 * (wave2 + 0.5) + 0.03 * fiber);
      const cavity = 0.91 + 0.09 * clamp01(topH);
      const shade = cavity * (1.0 + slub * 0.038 + wave1 * 0.034 + wave2 * 0.024 + fiber * 0.014);

      const pIdx = (y << SHIFT) + x;
      height[pIdx] = hVal;

      const idx = pIdx << 2;
      // Micro-grooves lean subtly warmer ivory-sand rather than cool grey
      const grooveWarm = (1.0 - clamp01(topH)) * 0.022;
      albedo[idx] = clampByte(baseR * shade * (1.0 + grooveWarm * 0.25));
      albedo[idx + 1] = clampByte(baseG * shade);
      albedo[idx + 2] = clampByte(baseB * shade * (1.0 - grooveWarm));
      albedo[idx + 3] = 255;

      // Crisp satin-matte cotton percale: 0.75 on crowns, 0.93 in micro-pores
      const rVal = clamp01(0.92 - 0.15 * clamp01(topH) + 0.03 * wave2 + 0.015 * fiber);
      const rb = clampByte(rVal * 255);
      rough[idx] = rb;
      rough[idx + 1] = rb;
      rough[idx + 2] = rb;
      rough[idx + 3] = 255;
    }
  }

  const normalData = buildNormalData(height, 2.2);
  const rx = 4.6;
  const ry = 4.6;
  return {
    map: makeDataTex(albedo, true, rx, ry, aniso),
    normalMap: makeDataTex(normalData, false, rx, ry, aniso),
    roughnessMap: makeDataTex(rough, false, rx, ry, aniso),
  };
}

// ---------------------------------------------------------------------------
// 3. BELGIAN SLUB UPHOLSTERY LINEN (Back Mocha-Taupe & Mid Oatmeal Pillows)
//    Fine tight plain weave (128 yarns/tile) with organic warp/weft slub runs,
//    warm flax tone variation and crisp dry woven relief.
// ---------------------------------------------------------------------------
function synthesizeLinenMaps(cfg, aniso) {
  const { baseRGB, contrast, repeat, seed, normalStrength } = cfg;
  const threads = 128; // 4 px per linen thread -> authentic tight Belgian upholstery linen
  const pitch = SIZE / threads;
  const invSize = 1 / SIZE;
  const profLUT = buildProfileLUT(pitch, false);

  const albedo = new Uint8Array(SIZE * SIZE * 4);
  const rough = new Uint8Array(SIZE * SIZE * 4);
  const height = new Float32Array(SIZE * SIZE);

  const warpSlub = buildYarnSlubs(threads, 12, seed + 11);
  const weftSlub = buildYarnSlubs(threads, 12, seed + 37);
  const warpTint = new Float32Array(threads);
  const weftTint = new Float32Array(threads);
  for (let i = 0; i < threads; i++) {
    warpTint[i] = (hash1(i, seed + 71) - 0.5) * contrast;
    weftTint[i] = (hash1(i, seed + 97) - 0.5) * contrast * 1.15 + 0.02;
  }

  const macro = buildPeriodicGrid(8, seed + 131);
  const mid = buildPeriodicGrid(24, seed + 157);
  const grain = buildPeriodicGrid(96, seed + 173);

  for (let y = 0; y < SIZE; y++) {
    const v = y * invSize;
    const hi = y >> 2;
    const weftProf = 0.38 + 0.62 * profLUT[y & 3];

    for (let x = 0; x < SIZE; x++) {
      const u = x * invSize;
      const wi = x >> 2;
      const warpProf = 0.38 + 0.62 * profLUT[x & 3];

      const warpOnTop = ((wi + hi) & 1) === 0;
      const wSlub = sampleYarnSlub(warpSlub, 12, wi, v);
      const hSlub = sampleYarnSlub(weftSlub, 12, hi, u);

      const warpH = warpProf * ((warpOnTop ? 0.86 : 0.50) + 0.12 * wSlub);
      const weftH = weftProf * ((!warpOnTop ? 0.86 : 0.50) + 0.12 * hSlub);

      const isWarp = warpH >= weftH;
      const topH = isWarp ? warpH : weftH;
      const mVal = samplePeriodic(macro, 8, u, v) - 0.5;
      const midVal = samplePeriodic(mid, 24, u, v) - 0.5;
      const gVal = samplePeriodic(grain, 96, u, v) - 0.5;

      const hVal = clamp01(topH * 0.74 + 0.14 * (midVal + 0.5) + 0.03 * (gVal + 0.5) + 0.09 * (mVal + 0.5));
      const cavity = 0.85 + 0.15 * clamp01((topH - 0.25) / 0.65);
      const slubTone = isWarp
        ? warpTint[wi] + wSlub * 0.13
        : weftTint[hi] + hSlub * 0.16;
      const shade = cavity * (1.0 + slubTone + mVal * 0.06 + midVal * 0.04 + gVal * 0.028);

      const pIdx = (y << SHIFT) + x;
      height[pIdx] = hVal;

      const idx = pIdx << 2;
      const warmShift = (1.0 - clamp01(topH)) * 0.035;
      albedo[idx] = clampByte(baseRGB[0] * shade * (1.0 + warmShift * 0.3));
      albedo[idx + 1] = clampByte(baseRGB[1] * shade);
      albedo[idx + 2] = clampByte(baseRGB[2] * shade * (1.0 - warmShift));
      albedo[idx + 3] = 255;

      // Subtle flax luster on raised slub crowns (0.78) to dry matte troughs (0.95)
      const rVal = clamp01(0.95 - 0.14 * clamp01(topH) + 0.02 * gVal);
      const rb = clampByte(rVal * 255);
      rough[idx] = rb;
      rough[idx + 1] = rb;
      rough[idx + 2] = rb;
      rough[idx + 3] = 255;
    }
  }

  const normalData = buildNormalData(height, normalStrength);
  return {
    map: makeDataTex(albedo, true, repeat, repeat, aniso),
    normalMap: makeDataTex(normalData, false, repeat, repeat, aniso),
    roughnessMap: makeDataTex(rough, false, repeat, repeat, aniso),
  };
}

// ---------------------------------------------------------------------------
// 4. WARM ALABASTER-OATMEAL TEXTURED LINEN-BOUCLE (Front Accent Pillows)
//    Fine 2x2 basketweave (128 yarns/tile) with soft organic looped bouclé nubs
//    and warm oatmeal-taupe micro-crevices.
// ---------------------------------------------------------------------------
function synthesizeFrontBoucleLinenMaps(aniso) {
  const threads = 128;
  const pitch = SIZE / threads;
  const invSize = 1 / SIZE;
  const profLUT = buildProfileLUT(pitch, false);

  const albedo = new Uint8Array(SIZE * SIZE * 4);
  const rough = new Uint8Array(SIZE * SIZE * 4);
  const height = new Float32Array(SIZE * SIZE);

  const warpSlub = buildYarnSlubs(threads, 12, 2111);
  const weftSlub = buildYarnSlubs(threads, 12, 2207);
  const nubGrid = buildPeriodicGrid(48, 2309);
  const fineLoop = buildPeriodicGrid(96, 2411);
  const macro = buildPeriodicGrid(8, 2503);

  // Warm stone-cream / oatmeal-ivory base (slightly warmer & richer than smooth duvet)
  const baseR = 228;
  const baseG = 220;
  const baseB = 207;

  for (let y = 0; y < SIZE; y++) {
    const v = y * invSize;
    const hi = y >> 2;
    const weftProf = 0.36 + 0.64 * profLUT[y & 3];

    for (let x = 0; x < SIZE; x++) {
      const u = x * invSize;
      const wi = x >> 2;
      const warpProf = 0.36 + 0.64 * profLUT[x & 3];

      // Fine 2x2 textured linen-bouclé weave
      const warpOnTop = (((wi >> 1) + (hi >> 1)) & 1) === 0;
      const wSlub = sampleYarnSlub(warpSlub, 12, wi, v);
      const hSlub = sampleYarnSlub(weftSlub, 12, hi, u);

      // Soft organic bouclé yarn loops/nubs nestled along raised intersections
      const nubRaw = samplePeriodic(nubGrid, 48, u, v);
      const loopRaw = samplePeriodic(fineLoop, 96, u, v);
      const nub = nubRaw > 0.50 ? (nubRaw - 0.50) * 0.52 : 0;
      const mVal = samplePeriodic(macro, 8, u, v) - 0.5;

      const warpH = warpProf * ((warpOnTop ? 0.85 : 0.46) + 0.11 * wSlub);
      const weftH = weftProf * ((!warpOnTop ? 0.85 : 0.46) + 0.11 * hSlub);
      const topH = max(warpH, weftH);

      const hVal = clamp01(topH * 0.68 + nub * 0.48 + (loopRaw - 0.5) * 0.06 + mVal * 0.07);
      const cavity = 0.86 + 0.14 * clamp01((topH - 0.24) / 0.64);
      const shade = cavity * (1.0 + (warpH >= weftH ? wSlub : hSlub) * 0.08 + nub * 0.13 + (loopRaw - 0.5) * 0.038 + mVal * 0.045);

      const pIdx = (y << SHIFT) + x;
      height[pIdx] = hVal;

      const idx = pIdx << 2;
      const creviceWarm = (1.0 - clamp01(topH)) * 0.045;
      albedo[idx] = clampByte(baseR * shade * (1.0 + creviceWarm * 0.22));
      albedo[idx + 1] = clampByte(baseG * shade);
      albedo[idx + 2] = clampByte(baseB * shade * (1.0 - creviceWarm));
      albedo[idx + 3] = 255;

      const rVal = clamp01(0.96 - 0.13 * clamp01(topH + nub * 0.5));
      const rb = clampByte(rVal * 255);
      rough[idx] = rb;
      rough[idx + 1] = rb;
      rough[idx + 2] = rb;
      rough[idx + 3] = 255;
    }
  }

  const normalData = buildNormalData(height, 2.85);
  const rep = 3.0;
  return {
    map: makeDataTex(albedo, true, rep, rep, aniso),
    normalMap: makeDataTex(normalData, false, rep, rep, aniso),
    roughnessMap: makeDataTex(rough, false, rep, rep, aniso),
  };
}

// ---------------------------------------------------------------------------
// PUBLIC FACTORY (cached singleton textures, lightweight cloned materials)
// ---------------------------------------------------------------------------
let cachedSets = null;

function getFabricTextureSets(aniso) {
  if (cachedSets) return cachedSets;
  const clampedAniso = min(16, max(4, aniso || 8));
  cachedSets = {
    throwWool: synthesizeThrowMaps(clampedAniso),
    duvetPercale: synthesizeDuvetMaps(clampedAniso),
    pillowBackLinen: synthesizeLinenMaps({
      baseRGB: [160, 143, 122], // Warm toasted mocha-taupe flax linen
      contrast: 0.18,
      repeat: 2.8,
      seed: 3109,
      normalStrength: 2.6,
    }, clampedAniso),
    pillowMidLinen: synthesizeLinenMaps({
      baseRGB: [197, 185, 168], // Warm sandy-oatmeal woven linen
      contrast: 0.14,
      repeat: 3.2,
      seed: 4111,
      normalStrength: 2.3,
    }, clampedAniso),
    pillowFrontBoucle: synthesizeFrontBoucleLinenMaps(clampedAniso),
  };
  return cachedSets;
}

export function createKidsBeddingMaterials(mats) {
  const aniso = mats?.duvetMat?.map?.anisotropy || 8;
  const envBase = mats?.duvetMat?.envMapIntensity ?? 0.42;
  const sets = getFabricTextureSets(aniso);

  // 1. Duvet cloth & tailored French-seamed hem
  const duvetMat = new THREE.MeshPhysicalMaterial({
    map: sets.duvetPercale.map,
    normalMap: sets.duvetPercale.normalMap,
    normalScale: new THREE.Vector2(0.36, 0.36),
    roughnessMap: sets.duvetPercale.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    color: 0xfbf7f0,
    specularIntensity: 0.38,
    sheen: 0.42,
    sheenRoughness: 0.68,
    sheenColor: new THREE.Color(0xfff7ea),
    envMapIntensity: envBase,
    vertexColors: true,
    side: THREE.DoubleSide,
  });

  const duvetHemMat = duvetMat.clone();
  duvetHemMat.map = cloneRepeat(sets.duvetPercale.map, 3.8, 3.8);
  duvetHemMat.normalMap = cloneRepeat(sets.duvetPercale.normalMap, 3.8, 3.8);
  duvetHemMat.roughnessMap = cloneRepeat(sets.duvetPercale.roughnessMap, 3.8, 3.8);
  duvetHemMat.normalScale = new THREE.Vector2(0.42, 0.42);
  duvetHemMat.color.setHex(0xf2eae0);
  duvetHemMat.side = THREE.FrontSide;

  // 2. Marled charcoal-taupe wool-cashmere throw & braided selvedge trim
  const throwMat = new THREE.MeshPhysicalMaterial({
    map: sets.throwWool.map,
    normalMap: sets.throwWool.normalMap,
    normalScale: new THREE.Vector2(0.64, 0.64),
    roughnessMap: sets.throwWool.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    color: 0xf7f2eb,
    specularIntensity: 0.34,
    sheen: 0.64,
    sheenRoughness: 0.64,
    sheenColor: new THREE.Color(0xdfd5c7),
    envMapIntensity: 0.42,
    vertexColors: true,
    side: THREE.DoubleSide,
  });

  const throwTrimMat = throwMat.clone();
  throwTrimMat.map = cloneRepeat(sets.throwWool.map, 5.2, 5.2);
  throwTrimMat.normalMap = cloneRepeat(sets.throwWool.normalMap, 5.2, 5.2);
  throwTrimMat.roughnessMap = cloneRepeat(sets.throwWool.roughnessMap, 5.2, 5.2);
  throwTrimMat.normalScale = new THREE.Vector2(0.70, 0.70);
  throwTrimMat.color.setHex(0xe8e1d7);
  throwTrimMat.sheen = 0.54;
  throwTrimMat.side = THREE.FrontSide;

  // 3. Three distinct pillow upholstery fabrics (Back, Mid, Front)
  const pillowBackMat = new THREE.MeshPhysicalMaterial({
    map: sets.pillowBackLinen.map,
    normalMap: sets.pillowBackLinen.normalMap,
    normalScale: new THREE.Vector2(0.50, 0.50),
    roughnessMap: sets.pillowBackLinen.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    color: 0xf8f3ec,
    specularIntensity: 0.36,
    sheen: 0.48,
    sheenRoughness: 0.70,
    sheenColor: new THREE.Color(0xe2d4c1),
    envMapIntensity: 0.40,
    vertexColors: true,
  });

  const pillowMidMat = new THREE.MeshPhysicalMaterial({
    map: sets.pillowMidLinen.map,
    normalMap: sets.pillowMidLinen.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: sets.pillowMidLinen.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    color: 0xfaf6f0,
    specularIntensity: 0.36,
    sheen: 0.46,
    sheenRoughness: 0.70,
    sheenColor: new THREE.Color(0xf3ebde),
    envMapIntensity: 0.40,
    vertexColors: true,
  });

  const pillowFrontMat = new THREE.MeshPhysicalMaterial({
    map: sets.pillowFrontBoucle.map,
    normalMap: sets.pillowFrontBoucle.normalMap,
    normalScale: new THREE.Vector2(0.50, 0.50),
    roughnessMap: sets.pillowFrontBoucle.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    color: 0xfbf8f2,
    specularIntensity: 0.34,
    sheen: 0.56,
    sheenRoughness: 0.64,
    sheenColor: new THREE.Color(0xfbf5ec),
    envMapIntensity: 0.40,
    vertexColors: true,
  });

  return {
    duvetMat,
    duvetHemMat,
    throwMat,
    throwTrimMat,
    pillowBackMat,
    pillowMidMat,
    pillowFrontMat,
  };
}
