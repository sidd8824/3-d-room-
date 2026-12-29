import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Bespoke sculptural Italian window bench placement (Villa 512 Kids Suite).
// Centered beneath the Z=0 window span [0.779, 3.308]:
//   - Clears sheer/blackout drapes (Z <= 0.26)
//   - Clears walk route target at (2.80, 1.48, 1.02) by 0.38 m
//   - Clears bed (minZ = 1.586) and both corner plants (X ≈ 0.46, 4.00)
//   - Total bounding box strictly within X ∈ [1.28, 2.70], Z ∈ [0.27, 0.66], Y ∈ [0, 0.62]
const BENCH_MIN_X = 1.320;
const BENCH_MAX_X = 2.660;
const BENCH_W = BENCH_MAX_X - BENCH_MIN_X; // 1.340 m
const BENCH_CX = (BENCH_MIN_X + BENCH_MAX_X) * 0.5; // 1.990 m

const BENCH_MIN_Z = 0.280;
const BENCH_MAX_Z = 0.640;
const BENCH_D = BENCH_MAX_Z - BENCH_MIN_Z; // 0.360 m
const BENCH_CZ = (BENCH_MIN_Z + BENCH_MAX_Z) * 0.5; // 0.460 m

// Vertical architectural datum elevations (metres, floor Y = 0.000)
const GLIDE_H = 0.008;
const PLINTH_BOT_Y = 0.350;
const PLINTH_TOP_Y = 0.385;
const PLINTH_H = PLINTH_TOP_Y - PLINTH_BOT_Y; // 0.035 m

// Asymmetric Italian tray composition:
// Exposed honed travertine ledge on the left (X = 1.320..1.665) for the open magazine;
// tailored plush ivory bouclé cushion spanning center-right (X = 1.665..2.635).
const CUSHION_MIN_X = 1.665;
const CUSHION_MAX_X = 2.635;
const CUSHION_W = CUSHION_MAX_X - CUSHION_MIN_X; // 0.970 m
const CUSHION_CX = (CUSHION_MIN_X + CUSHION_MAX_X) * 0.5; // 2.150 m
const CUSHION_D = 0.316; // Z ∈ [0.302, 0.618], 22 mm travertine reveal front & back
const CUSHION_BOT_Y = PLINTH_TOP_Y; // 0.385 m
const CUSHION_EDGE_H = 0.042; // 42 mm tailored vertical boxing
const CUSHION_CROWN_H = 0.018; // +18 mm soft plush dome -> peak Y = 0.445 m
const CUSHION_CORNER_R = 0.038;

// Recessed brushed champagne-brass blade leg positions
const LEG_LEFT_X = 1.490;
const LEG_RIGHT_X = 2.490;
const LEG_SPREAD_HALF_Z = 0.140; // Foot glides at Z = 0.320 and 0.600
const STRETCHER_Y = 0.088;

function makeRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Signed distance from (x, z) to a centered rounded rectangle in XZ.
 * Negative inside, 0 on border, positive outside.
 */
function sdRoundedRect(x, z, hw, hd, r) {
  const qx = Math.abs(x) - (hw - r);
  const qz = Math.abs(z) - (hd - r);
  const ox = Math.max(qx, 0);
  const oz = Math.max(qz, 0);
  return Math.hypot(ox, oz) + Math.min(Math.max(qx, qz), 0) - r;
}

/**
 * Generates an ordered closed loop of 2D [x, z] points around a rounded rectangle.
 */
function buildRoundedRectPoints(hw, hd, r, cornerSegs = 12) {
  const pts = [];
  const corners = [
    [hw - r, hd - r, 0],
    [-(hw - r), hd - r, Math.PI * 0.5],
    [-(hw - r), -(hd - r), Math.PI],
    [hw - r, -(hd - r), Math.PI * 1.5],
  ];
  for (const [cx, cz, startA] of corners) {
    for (let i = 0; i <= cornerSegs; i++) {
      const a = startA + (Math.PI * 0.5 * i) / cornerSegs;
      pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
    }
  }
  return pts;
}

/**
 * Procedural honed warm travertine / Calacatta stone texture set (albedo + bump + roughness).
 */
function createTravertineTextures() {
  const w = 512;
  const h = 256;
  const rand = makeRand(51218);

  const colCanvas = document.createElement('canvas');
  colCanvas.width = w;
  colCanvas.height = h;
  const cCtx = colCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d');

  const rghCanvas = document.createElement('canvas');
  rghCanvas.width = w;
  rghCanvas.height = h;
  const rCtx = rghCanvas.getContext('2d');

  // Warm honed alabaster-travertine base gradient
  const baseGrad = cCtx.createLinearGradient(0, 0, w, h);
  baseGrad.addColorStop(0.0, '#eae1d4');
  baseGrad.addColorStop(0.45, '#e3d8c8');
  baseGrad.addColorStop(0.75, '#e8dfd1');
  baseGrad.addColorStop(1.0, '#dfd2c0');
  cCtx.fillStyle = baseGrad;
  cCtx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#848484';
  bCtx.fillRect(0, 0, w, h);

  rCtx.fillStyle = '#737373'; // ~0.45 honed stone roughness
  rCtx.fillRect(0, 0, w, h);

  // Soft banded horizontal sedimentary travertine strata
  for (let i = 0; i < 68; i++) {
    const y = rand() * h;
    const bandH = 2 + rand() * 14;
    const warm = rand() > 0.35;
    const alpha = 0.045 + rand() * 0.095;
    cCtx.fillStyle = warm
      ? `rgba(${Math.round(188 + rand() * 32)}, ${Math.round(170 + rand() * 28)}, ${Math.round(145 + rand() * 26)}, ${alpha})`
      : `rgba(${Math.round(238 + rand() * 14)}, ${Math.round(231 + rand() * 12)}, ${Math.round(220 + rand() * 12)}, ${alpha})`;
    cCtx.beginPath();
    cCtx.moveTo(0, y);
    for (let x = 0; x <= w; x += 32) {
      const wave = Math.sin(x * 0.012 + i * 0.7) * (1.8 + rand() * 2.2);
      cCtx.lineTo(x, y + wave);
    }
    cCtx.lineTo(w, y + bandH);
    for (let x = w; x >= 0; x -= 32) {
      const wave = Math.sin(x * 0.012 + i * 0.7 + 0.6) * (1.8 + rand() * 2.2);
      cCtx.lineTo(x, y + bandH + wave);
    }
    cCtx.closePath();
    cCtx.fill();

    const bt = Math.round(118 + rand() * 26);
    bCtx.fillStyle = `rgba(${bt},${bt},${bt},0.16)`;
    bCtx.fillRect(0, y, w, Math.max(1.5, bandH * 0.5));
  }

  // Flowing delicate Calacatta taupe & dove-grey mineral veins
  for (let v = 0; v < 14; v++) {
    const startY = rand() * h;
    const drift = (rand() - 0.5) * 46;
    const isWarm = v % 3 !== 0;
    const lineW = 0.7 + rand() * 2.4;
    const alpha = 0.14 + rand() * 0.18;

    cCtx.strokeStyle = isWarm
      ? `rgba(154, 134, 110, ${alpha})`
      : `rgba(146, 142, 136, ${alpha * 0.85})`;
    cCtx.lineWidth = lineW;
    cCtx.lineCap = 'round';
    cCtx.beginPath();

    bCtx.strokeStyle = `rgba(88, 88, 88, ${0.18 + rand() * 0.18})`;
    bCtx.lineWidth = lineW * 0.85;
    bCtx.beginPath();

    rCtx.strokeStyle = `rgba(145, 145, 145, ${0.22})`;
    rCtx.lineWidth = lineW * 1.1;
    rCtx.beginPath();

    const freq1 = 0.008 + rand() * 0.012;
    const freq2 = 0.025 + rand() * 0.030;
    const p1 = rand() * Math.PI * 2;
    const p2 = rand() * Math.PI * 2;

    for (let x = 0; x <= w; x += 8) {
      const t = x / w;
      const y =
        startY +
        t * drift +
        Math.sin(x * freq1 + p1) * 14 +
        Math.sin(x * freq2 + p2) * 4.5;
      if (x === 0) {
        cCtx.moveTo(x, y);
        bCtx.moveTo(x, y);
        rCtx.moveTo(x, y);
      } else {
        cCtx.lineTo(x, y);
        bCtx.lineTo(x, y);
        rCtx.lineTo(x, y);
      }
    }
    cCtx.stroke();
    bCtx.stroke();
    rCtx.stroke();
  }

  // Fine honed travertine micro-pores (subtle tactile mineral pits)
  for (let i = 0; i < 420; i++) {
    const px = rand() * w;
    const py = rand() * h;
    const pw = 2 + rand() * 14;
    const ph = 0.6 + rand() * 1.5;
    cCtx.fillStyle = `rgba(168, 150, 128, ${0.08 + rand() * 0.12})`;
    cCtx.fillRect(px, py, pw, ph);
    bCtx.fillStyle = `rgba(92, 92, 92, ${0.18 + rand() * 0.22})`;
    bCtx.fillRect(px, py, pw, ph);
    rCtx.fillStyle = `rgba(162, 162, 162, ${0.26})`;
    rCtx.fillRect(px, py, pw, ph);
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(rghCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 4;

  return { map, bumpMap, roughnessMap };
}

/**
 * Fine directional brushed-brass anisotropy bump map.
 */
function createBrushedBrassBump() {
  const size = 128;
  const rand = makeRand(51231);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y++) {
    const tone = Math.round(108 + rand() * 40);
    ctx.fillStyle = `rgba(${tone},${tone},${tone},0.55)`;
    ctx.fillRect(0, y, size, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = 4;
  return tex;
}

/**
 * High-resolution editorial spread texture for the open minimalist design magazine.
 */
function createMagazineSpreadTexture() {
  const w = 1024;
  const h = 720;
  const rand = makeRand(51249);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Uncoated warm ivory art paper base
  ctx.fillStyle = '#f5f0e7';
  ctx.fillRect(0, 0, w, h);

  // Subtle fine paper tooth
  for (let i = 0; i < 650; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const shade = rand() > 0.5 ? 255 : 210;
    ctx.fillStyle = `rgba(${shade},${shade - 6},${shade - 14},0.06)`;
    ctx.fillRect(x, y, 2 + rand() * 4, 1 + rand() * 2);
  }

  // ---- LEFT PAGE: Minimalist Architecture Monograph ----
  const lm = 54;
  // Running header & hairline rule
  ctx.fillStyle = '#4e463d';
  ctx.font = '500 13px Georgia, serif';
  ctx.fillText('ARCHITETTURA  ·  ISSUE 14', lm, 56);
  ctx.strokeStyle = 'rgba(78,70,61,0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(lm, 68);
  ctx.lineTo(462, 68);
  ctx.stroke();

  // Warm monochrome architectural arch study
  const px = lm;
  const py = 106;
  const pw = 398;
  const ph = 290;
  const skyGrad = ctx.createLinearGradient(px, py, px, py + ph);
  skyGrad.addColorStop(0, '#c8bca9');
  skyGrad.addColorStop(1, '#dfd5c5');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(px, py, pw, ph);

  // Architectural wall mass with arched opening & golden sunlight wedge
  ctx.fillStyle = '#a49582';
  ctx.fillRect(px, py, pw, ph);
  ctx.fillStyle = '#efe6d8';
  ctx.beginPath();
  ctx.moveTo(px + 96, py + ph);
  ctx.lineTo(px + 96, py + 150);
  ctx.arc(px + 199, py + 150, 103, Math.PI, 0, false);
  ctx.lineTo(px + 302, py + ph);
  ctx.closePath();
  ctx.fill();

  // Soft interior diagonal sun shadow across the arch
  ctx.fillStyle = 'rgba(130, 114, 94, 0.34)';
  ctx.beginPath();
  ctx.moveTo(px + 96, py + ph);
  ctx.lineTo(px + 225, py + 188);
  ctx.lineTo(px + 302, py + ph);
  ctx.closePath();
  ctx.fill();

  // Minimalist travertine bench silhouette inside the arch study
  ctx.fillStyle = '#c4b6a2';
  ctx.fillRect(px + 126, py + 240, 146, 12);
  ctx.fillStyle = '#736556';
  ctx.fillRect(px + 148, py + 252, 6, 38);
  ctx.fillRect(px + 244, py + 252, 6, 38);

  // Editorial serif title & dual caption columns
  ctx.fillStyle = '#2d2721';
  ctx.font = '400 28px Georgia, serif';
  ctx.fillText('Quiet Forms in Stone', lm, 444);

  ctx.fillStyle = '#6f655a';
  ctx.font = '400 12px Georgia, serif';
  const colText = [
    'Carved travertine, brushed brass,',
    'and unbleached bouclé settle into',
    'a calm dialogue with northern light.',
    'Proportion replaces ornament.',
  ];
  colText.forEach((line, i) => {
    ctx.fillText(line, lm, 478 + i * 21);
  });

  // Minimal hairline graphic blocks for secondary right sub-column
  ctx.fillStyle = 'rgba(84, 74, 62, 0.42)';
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(lm + 228, 472 + i * 16, i === 5 ? 112 : 168, 2.2);
  }

  // Left folio
  ctx.fillStyle = '#7d7367';
  ctx.font = '400 11px Georgia, serif';
  ctx.fillText('042', lm, h - 38);

  // ---- RIGHT PAGE: Full-Margin Gallery Composition ----
  const rx = 556;
  const ry = 76;
  const rw = 408;
  const rh = 468;

  // Soft warm plaster frame backdrop
  const artGrad = ctx.createLinearGradient(rx, ry, rx + rw, ry + rh);
  artGrad.addColorStop(0.0, '#e5dbcc');
  artGrad.addColorStop(0.55, '#d6c5ae');
  artGrad.addColorStop(1.0, '#c0aa90');
  ctx.fillStyle = artGrad;
  ctx.fillRect(rx, ry, rw, rh);

  // Sculptural abstract organic composition (sage / terracotta / alabaster)
  ctx.fillStyle = '#60685a';
  ctx.beginPath();
  ctx.ellipse(rx + 150, ry + 320, 96, 128, -0.18, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#b48a6a';
  ctx.beginPath();
  ctx.arc(rx + 258, ry + 206, 86, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f2ece2';
  ctx.beginPath();
  ctx.arc(rx + 206, ry + 266, 52, 0, Math.PI * 2);
  ctx.fill();

  // Delicate architectural horizon line
  ctx.strokeStyle = 'rgba(48, 40, 32, 0.35)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(rx + 40, ry + 382);
  ctx.lineTo(rx + rw - 40, ry + 382);
  ctx.stroke();

  // Right page headline & caption
  ctx.fillStyle = '#2d2721';
  ctx.font = 'italic 400 22px Georgia, serif';
  ctx.fillText('Light & Material', rx, 594);
  ctx.fillStyle = '#756b5e';
  ctx.font = '400 11px Georgia, serif';
  ctx.fillText('STUDY IV  ·  MILANO AUTUMN COLLECTION', rx, 620);

  // Right folio
  ctx.fillStyle = '#7d7367';
  ctx.font = '400 11px Georgia, serif';
  ctx.fillText('043', rx + rw - 24, h - 38);

  // ---- CENTRAL SPINE GUTTER AO SHADOW ----
  const gutterGrad = ctx.createLinearGradient(w * 0.5 - 52, 0, w * 0.5 + 52, 0);
  gutterGrad.addColorStop(0.0, 'rgba(38, 28, 18, 0.0)');
  gutterGrad.addColorStop(0.38, 'rgba(38, 28, 18, 0.09)');
  gutterGrad.addColorStop(0.49, 'rgba(26, 18, 10, 0.32)');
  gutterGrad.addColorStop(0.51, 'rgba(26, 18, 10, 0.32)');
  gutterGrad.addColorStop(0.62, 'rgba(38, 28, 18, 0.09)');
  gutterGrad.addColorStop(1.0, 'rgba(38, 28, 18, 0.0)');
  ctx.fillStyle = gutterGrad;
  ctx.fillRect(w * 0.5 - 52, 0, 104, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Subtle feathered floor contact shadow decal beneath the bench footprint.
 * Stronger directly beneath the dual brass blades & nylon glides, softly diffused
 * under the floating stone plinth and slightly biased away from the Z=0 window.
 */
function createContactShadowTexture() {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const img = ctx.createImageData(w, h);
  const data = img.data;

  // Normalized coordinates matching plane dimensions (1.40 m x 0.375 m)
  const legLX = (LEG_LEFT_X - BENCH_CX) / 0.70;
  const legRX = (LEG_RIGHT_X - BENCH_CX) / 0.70;
  const footFrontZ = LEG_SPREAD_HALF_Z / 0.1875;
  const footBackZ = -LEG_SPREAD_HALF_Z / 0.1875;

  for (let py = 0; py < h; py++) {
    const nz = (py / (h - 1)) * 2 - 1; // -1 (window side) to +1 (room side)
    const edgeZ = smoothstep(0.98, 0.52, Math.abs(nz));

    for (let px = 0; px < w; px++) {
      const nx = (px / (w - 1)) * 2 - 1; // -1 (left) to +1 (right)
      const edgeX = smoothstep(0.98, 0.68, Math.abs(nx));

      // Soft ambient bounce shadow beneath the entire plinth (shifted slightly +Z from window light)
      const plinthD = Math.hypot(nx * 0.96, (nz - 0.10) * 1.16);
      const plinthShadow = Math.pow(smoothstep(1.06, 0.18, plinthD), 1.65) * 0.24;

      // Directional shadows under left and right dual-blade leg arches
      const archL = Math.exp(-((nx - legLX) * (nx - legLX)) / 0.014 - (nz * nz) / 0.72) * 0.16;
      const archR = Math.exp(-((nx - legRX) * (nx - legRX)) / 0.014 - (nz * nz) / 0.72) * 0.16;

      // Slender shadow directly under the central brass stretcher bar
      const inStretcher = smoothstep(legRX + 0.08, legRX - 0.02, nx) * smoothstep(legLX - 0.08, legLX + 0.02, nx);
      const stretcherAO = inStretcher * Math.exp(-((nz - 0.04) * (nz - 0.04)) / 0.032) * 0.11;

      // Crisp small contact AO pools right beneath the 4 nylon floor glides
      let glides = 0;
      const pts = [
        [legLX, footBackZ],
        [legLX, footFrontZ],
        [legRX, footBackZ],
        [legRX, footFrontZ],
      ];
      for (const [gx, gz] of pts) {
        const d2 = ((nx - gx) * (nx - gx)) / 0.0028 + ((nz - gz) * (nz - gz)) / 0.020;
        glides = Math.max(glides, Math.exp(-d2) * 0.42);
      }

      const raw = 1 - (1 - plinthShadow) * (1 - archL) * (1 - archR) * (1 - stretcherAO) * (1 - glides);
      const alpha = clamp01(raw * edgeX * edgeZ);

      // Tiny Jimenez noise dither to prevent 8-bit alpha banding
      const ign = (52.9829189 * ((0.06711056 * px + 0.00583715 * py) % 1)) % 1;
      const aByte = Math.max(0, Math.min(255, Math.round(alpha * 255 + (ign - 0.5) * 0.8)));

      const idx = (py * w + px) * 4;
      data[idx] = 28;
      data[idx + 1] = 20;
      data[idx + 2] = 12;
      data[idx + 3] = aByte;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Builds the gently domed multi-segment plush ivory bouclé cushion geometry
 * seated at local Y = 0 and peaking at Y = CUSHION_EDGE_H + CUSHION_CROWN_H.
 */
function buildTailoredCushionGeometry(width, depth, edgeH, crownH, cornerR) {
  const segX = 48;
  const segZ = 24;
  const hw = width * 0.5;
  const hd = depth * 0.5;

  // Base subdivided box reshaped cleanly into a rounded-corner pillowed cushion
  const segY = 10;
  const geo = new THREE.BoxGeometry(width, edgeH, depth, segX, segY, segZ);
  const pos = geo.attributes.position;

  // Two subtle tailored blind-tuft cross creases at 1/3 and 2/3 width
  const seam1 = -width / 6;
  const seam2 = width / 6;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // 1. Round XZ corners cleanly while preserving straight sides
    const innerHW = hw - cornerR;
    const innerHD = hd - cornerR;
    const cx = THREE.MathUtils.clamp(x, -innerHW, innerHW);
    const cz = THREE.MathUtils.clamp(z, -innerHD, innerHD);
    const dx = x - cx;
    const dz = z - cz;
    const dist = Math.hypot(dx, dz);
    if (dist > 1e-6) {
      const clampedR = Math.min(dist, cornerR);
      // Slight soft box-rounding blend so edges feel upholstered rather than extruded
      const scale = clampedR / dist;
      x = cx + dx * scale;
      z = cz + dz * scale;
    }

    // Normalized vertical height [0 = bottom, 1 = top]
    const ny = (y + edgeH * 0.5) / edgeH;
    // Signed distance to rounded perimeter (0 on edge, negative inside)
    const sd = sdRoundedRect(x, z, hw, hd, cornerR);
    const insideFrac = clamp01(-sd / Math.min(hw, hd) * 1.15);

    // 2. Plush vertical side boxing belly (soft pillowed outward bulge near mid-height)
    const sideBelly = Math.sin(ny * Math.PI) * 0.0042;
    const topPinch = smoothstep(0.76, 1.0, ny) * -0.0022;
    const botPinch = smoothstep(0.22, 0.0, ny) * -0.0025;
    if (Math.abs(sd) < 0.025 && (Math.abs(x) > hw * 0.25 || Math.abs(z) > hd * 0.25)) {
      const edgeProx = smoothstep(0.025, 0.0, Math.abs(sd));
      const nxOut = dist > 1e-5 ? dx / dist : Math.sign(x) * (Math.abs(x) > hw - 0.04 ? 1 : 0);
      const nzOut = dist > 1e-5 ? dz / dist : Math.sign(z) * (Math.abs(z) > hd - 0.04 ? 1 : 0);
      const nLen = Math.hypot(nxOut, nzOut);
      if (nLen > 1e-5) {
        const push = (sideBelly + topPinch + botPinch) * edgeProx;
        x += (nxOut / nLen) * push;
        z += (nzOut / nLen) * push;
      }
    }

    // 3. Soft domed plush top crown + very subtle tailored cross-bay puckering
    let outY = ny * edgeH;
    if (ny > 0.5) {
      const topWeight = smoothstep(0.5, 1.0, ny);
      const dome = Math.pow(insideFrac, 0.62) * crownH;

      // Subtle tailored crease depression along the two 1/3-width seam channels
      const crease1 = Math.exp(-Math.pow((x - seam1) / 0.018, 2)) * 0.0030;
      const crease2 = Math.exp(-Math.pow((x - seam2) / 0.018, 2)) * 0.0030;
      const creaseFade = smoothstep(0.0, 0.22, insideFrac);

      // Whisper-soft organic upholstery loft variation
      const wave =
        (Math.sin(x * 11.5 + z * 4.2) * 0.0007 + Math.cos(x * 6.0 - z * 9.0) * 0.0005) *
        insideFrac;

      outY += (dome - (crease1 + crease2) * creaseFade + wave) * topWeight;
    }

    // Gently tuck bottom edge inward 0.5 mm near perimeter to sit flush on stone with welt
    if (ny < 0.08) {
      outY = Math.max(0, outY);
    }

    pos.setXYZ(i, x, outY, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a closed perimeter welt cord geometry tracing the rounded rectangle edge.
 */
function buildWeltCord(width, depth, cornerR, yBase, cordRadius, cornerPull = 0, radialSegs = 10) {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const rawPts = buildRoundedRectPoints(hw, hd, cornerR, 14);
  const seam1 = -width / 6;
  const seam2 = width / 6;

  const curvePts = rawPts.map(([px, pz]) => {
    const cornerness =
      smoothstep(hw - cornerR * 1.4, hw, Math.abs(px)) *
      smoothstep(hd - cornerR * 1.4, hd, Math.abs(pz));
    const seamDip =
      (Math.exp(-Math.pow((px - seam1) / 0.02, 2)) +
        Math.exp(-Math.pow((px - seam2) / 0.02, 2))) *
      (cornerPull > 0 ? 0.0011 : 0);
    return new THREE.Vector3(px, yBase + cornerPull * cornerness - seamDip, pz);
  });

  const curve = new THREE.CatmullRomCurve3(curvePts, true, 'catmullrom', 0.25);
  return new THREE.TubeGeometry(curve, 140, cordRadius, radialSegs, true);
}

/**
 * Builds one sculptural arched dual-blade brass leg support in local coordinates
 * (centered at X = 0, Z = 0, resting on Y = GLIDE_H and rising to Y = 0.348).
 */
function buildArchedBladeLeg(brassMat, darkBronzeMat, glideMat, label) {
  const leg = new THREE.Group();
  leg.name = `WindowBench_Leg_${label}`;

  // Graceful symmetrical curved blade extruded along X
  const buildSingleBlade = (zSign) => {
    const shape = new THREE.Shape();
    // Profile in (Z, Y) plane: narrow sleek tip at floor (GLIDE_H), curving gently inward toward the apron
    const zBotOut = zSign * 0.150;
    const zBotIn = zSign * 0.130;
    const zMidOut = zSign * 0.146;
    const zMidIn = zSign * 0.125;
    const zTopOut = zSign * 0.104;
    const zTopIn = zSign * 0.078;
    const yTop = PLINTH_BOT_Y - 0.006; // 0.344 m

    if (zSign > 0) {
      shape.moveTo(zBotIn, GLIDE_H + 0.002);
      shape.lineTo(zBotOut, GLIDE_H + 0.002);
      shape.bezierCurveTo(
        zMidOut + 0.008, 0.115,
        zMidOut - 0.006, 0.235,
        zTopOut, yTop
      );
      shape.lineTo(zTopIn, yTop);
      shape.bezierCurveTo(
        zMidIn - 0.004, 0.235,
        zMidIn + 0.004, 0.115,
        zBotIn, GLIDE_H + 0.002
      );
    } else {
      shape.moveTo(zBotOut, GLIDE_H + 0.002);
      shape.lineTo(zBotIn, GLIDE_H + 0.002);
      shape.bezierCurveTo(
        zMidIn - 0.004, 0.115,
        zMidIn + 0.004, 0.235,
        zTopIn, yTop
      );
      shape.lineTo(zTopOut, yTop);
      shape.bezierCurveTo(
        zMidOut + 0.006, 0.235,
        zMidOut - 0.008, 0.115,
        zBotOut, GLIDE_H + 0.002
      );
    }
    shape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.012,
      bevelEnabled: true,
      bevelThickness: 0.0018,
      bevelSize: 0.0015,
      bevelSegments: 3,
      curveSegments: 24,
    });
    // Map extruded shape (x=shapeX=Z, y=shapeY=Y, z=depth=X) into world (X, Y, Z)
    bladeGeo.rotateY(Math.PI * 0.5);
    bladeGeo.translate(-0.006, 0, 0);

    const mesh = new THREE.Mesh(bladeGeo, brassMat);
    mesh.name = `WindowBench_Blade_${label}_${zSign > 0 ? 'Front' : 'Back'}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  leg.add(buildSingleBlade(1));
  leg.add(buildSingleBlade(-1));

  // Upper mounting arch bridge connecting dual blades cleanly beneath the brass apron
  const bridgeGeo = new RoundedBoxGeometry(0.022, 0.014, 0.214, 3, 0.003);
  const bridge = new THREE.Mesh(bridgeGeo, brassMat);
  bridge.name = `WindowBench_LegTopBridge_${label}`;
  bridge.position.set(0, PLINTH_BOT_Y - 0.013, 0);
  bridge.castShadow = true;
  bridge.receiveShadow = true;
  leg.add(bridge);

  // Subtle decorative upper arch curve gusset between blades
  const archGeo = new THREE.TorusGeometry(0.076, 0.0052, 10, 28, Math.PI);
  archGeo.rotateY(Math.PI * 0.5);
  archGeo.scale(1.0, 0.72, 1.0);
  const arch = new THREE.Mesh(archGeo, brassMat);
  arch.position.set(0, 0.284, 0);
  arch.castShadow = true;
  arch.receiveShadow = true;
  leg.add(arch);

  // Lower horizontal blade crossbar locking into the central stretcher bar
  const lowerBarGeo = new RoundedBoxGeometry(0.015, 0.011, 0.278, 3, 0.003);
  const lowerBar = new THREE.Mesh(lowerBarGeo, brassMat);
  lowerBar.name = `WindowBench_LegCrossbar_${label}`;
  lowerBar.position.set(0, STRETCHER_Y, 0);
  lowerBar.castShadow = true;
  lowerBar.receiveShadow = true;
  leg.add(lowerBar);

  // Machined brass collar node at the stretcher junction
  const nodeGeo = new THREE.CylinderGeometry(0.0115, 0.0115, 0.024, 20);
  nodeGeo.rotateZ(Math.PI * 0.5);
  const node = new THREE.Mesh(nodeGeo, brassMat);
  node.position.set(0, STRETCHER_Y, 0);
  node.castShadow = true;
  node.receiveShadow = true;
  leg.add(node);

  // Dark nylon floor glides seated cleanly at Y = 0.000 + elastomer brass-seat collars
  const glideGeo = new THREE.CylinderGeometry(0.0125, 0.0108, GLIDE_H, 18);
  const ringGeo = new THREE.CylinderGeometry(0.0138, 0.0132, 0.003, 18);
  for (const zSign of [-1, 1]) {
    const zPos = zSign * LEG_SPREAD_HALF_Z;
    const glide = new THREE.Mesh(glideGeo, glideMat);
    glide.name = `WindowBench_FloorGlide_${label}_${zSign > 0 ? 'Front' : 'Back'}`;
    glide.position.set(0, GLIDE_H * 0.5, zPos);
    glide.castShadow = true;
    glide.receiveShadow = true;
    leg.add(glide);

    const collar = new THREE.Mesh(ringGeo, darkBronzeMat);
    collar.position.set(0, GLIDE_H + 0.0015, zPos);
    collar.castShadow = true;
    collar.receiveShadow = true;
    leg.add(collar);
  }

  return leg;
}

/**
 * Evaluates a soft pinched-corner linen accent pillow surface point for normalized
 * face parameters u ∈ [-1, 1] (width), v ∈ [-1, 1] (height), and face sign ∈ {-1, +1}.
 */
function evalPillowPoint(u, v, sign, hw, hh, maxHalfThick) {
  // Classic pinched knife-edge corners with slight soft dog-ear flare
  const rCorner = Math.abs(u * v);
  const edgeX = 1 - u * u;
  const edgeY = 1 - v * v;

  // Slightly concave middle-edge pull and flared corner ears
  const waistX = 1 - 0.045 * edgeY;
  const waistY = 1 - 0.038 * edgeX;
  // Soft casual "karate-chop" dip along top center ridge
  const topChop = v > 0.35 ? Math.exp(-(u * u) / 0.14) * smoothstep(0.35, 1.0, v) * 0.022 : 0;
  // Full gravity settle bulge slightly lower than centerline
  const gravityShift = -0.04 * edgeX * edgeY;

  const px = u * hw * (waistX + 0.055 * rCorner);
  const py = v * hh * (waistY + 0.055 * rCorner) - topChop;

  // Full soft puffed loft fading crisply to zero along all 4 sewn knife-edge seams
  const env = Math.pow(Math.max(0, edgeX * edgeY), 0.58);
  const lowerFullness = 1 + 0.18 * smoothstep(0.4, -0.65, v);
  const crease =
    Math.sin(u * 6.5 + v * 3.8) * 0.0022 +
    Math.cos(u * 9.0 - v * 5.2) * 0.0014;
  // Slight forward lean belly from gravity resting against corner
  const slouchZ = (v * v - 0.25) * 0.008;

  const pz = sign * (maxHalfThick * env * lowerFullness + crease * env) + slouchZ + gravityShift * 0.02;
  return new THREE.Vector3(px, py, pz);
}

/**
 * Builds the casual draped accent throw pillow with sewn perimeter piping cord.
 */
function buildAccentPillow(pillowMat, weltMat) {
  const pillowGroup = new THREE.Group();
  pillowGroup.name = 'WindowBench_AccentPillow';

  const hw = 0.136; // ~0.272 m wide
  const hh = 0.084; // ~0.168 m tall (lumbar proportion)
  const maxHalfThick = 0.042; // ~0.084 m loft
  const segU = 34;
  const segV = 26;

  // Build front and back faces sharing exact perimeter vertices (closed watertight shell)
  const positions = [];
  const uvs = [];
  const indices = [];

  for (const sign of [1, -1]) {
    const baseOffset = positions.length / 3;
    for (let j = 0; j <= segV; j++) {
      const v = (j / segV) * 2 - 1;
      for (let i = 0; i <= segU; i++) {
        const u = (i / segU) * 2 - 1;
        const p = evalPillowPoint(u, v, sign, hw, hh, maxHalfThick);
        positions.push(p.x, p.y, p.z);
        uvs.push(i / segU, j / segV);
      }
    }
    const stride = segU + 1;
    for (let j = 0; j < segV; j++) {
      for (let i = 0; i < segU; i++) {
        const a = baseOffset + j * stride + i;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        if (sign > 0) {
          indices.push(a, b, d, a, d, c);
        } else {
          indices.push(a, d, b, a, c, d);
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const cushionMesh = new THREE.Mesh(geo, pillowMat);
  cushionMesh.name = 'WindowBench_AccentPillowBody';
  cushionMesh.castShadow = true;
  cushionMesh.receiveShadow = true;
  pillowGroup.add(cushionMesh);

  // Sewn perimeter piping cord following the exact pinched knife-edge curve
  const seamPts = [];
  const edgeSteps = 18;
  for (let i = 0; i < edgeSteps; i++) seamPts.push(evalPillowPoint(-1 + (2 * i) / edgeSteps, 1, 0, hw, hh, 0));
  for (let i = 0; i < edgeSteps; i++) seamPts.push(evalPillowPoint(1, 1 - (2 * i) / edgeSteps, 0, hw, hh, 0));
  for (let i = 0; i < edgeSteps; i++) seamPts.push(evalPillowPoint(1 - (2 * i) / edgeSteps, -1, 0, hw, hh, 0));
  for (let i = 0; i < edgeSteps; i++) seamPts.push(evalPillowPoint(-1, -1 + (2 * i) / edgeSteps, 0, hw, hh, 0));

  const pipeCurve = new THREE.CatmullRomCurve3(seamPts, true, 'catmullrom', 0.25);
  const pipeGeo = new THREE.TubeGeometry(pipeCurve, 112, 0.0028, 8, true);
  const pipeMesh = new THREE.Mesh(pipeGeo, weltMat);
  pipeMesh.name = 'WindowBench_AccentPillowPiping';
  pipeMesh.castShadow = true;
  pipeMesh.receiveShadow = true;
  pillowGroup.add(pipeMesh);

  return pillowGroup;
}

/**
 * Builds the curved open-paged minimalist design magazine resting on the travertine ledge.
 */
function buildOpenMagazine(spreadTex) {
  const mag = new THREE.Group();
  mag.name = 'WindowBench_OpenMagazine';

  const spreadW = 0.260;
  const halfW = spreadW * 0.5;
  const pageD = 0.184;
  const coverH = 0.0018;
  const stackH = 0.0046;

  // Outer linen-card cover board resting dead-flush on Y = 0
  const coverMat = new THREE.MeshStandardMaterial({
    color: 0xc8bfb2,
    roughness: 0.80,
    metalness: 0.0,
    envMapIntensity: 0.35,
  });
  const coverGeo = new RoundedBoxGeometry(spreadW + 0.006, coverH, pageD + 0.004, 2, 0.0007);
  const cover = new THREE.Mesh(coverGeo, coverMat);
  cover.position.set(0, coverH * 0.5, 0);
  cover.castShadow = true;
  cover.receiveShadow = true;
  mag.add(cover);

  // Warm uncoated cream paper page-block edges under left & right arched spreads
  const paperEdgeMat = new THREE.MeshStandardMaterial({
    color: 0xebe4d8,
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.30,
  });
  const stackGeo = new THREE.BoxGeometry(halfW - 0.003, stackH, pageD - 0.002);
  for (const side of [-1, 1]) {
    const stack = new THREE.Mesh(stackGeo, paperEdgeMat);
    stack.position.set(side * (halfW * 0.5 + 0.0015), coverH + stackH * 0.5, 0);
    stack.castShadow = true;
    stack.receiveShadow = true;
    mag.add(stack);
  }

  // Spine crease backing strip beneath the gutter
  const spineGeo = new THREE.BoxGeometry(0.012, 0.0032, pageD);
  const spine = new THREE.Mesh(spineGeo, coverMat);
  spine.position.set(0, coverH + 0.0016, 0);
  mag.add(spine);

  // Sculpted double-arch open top editorial spread
  const spreadGeo = new THREE.PlaneGeometry(spreadW, pageD, 48, 8);
  spreadGeo.rotateX(-Math.PI * 0.5);
  const sPos = spreadGeo.attributes.position;
  for (let i = 0; i < sPos.count; i++) {
    const x = sPos.getX(i);
    const z = sPos.getZ(i);
    const t = Math.abs(x) / halfW; // 0 at spine gutter, 1 at outer fore-edge
    // Smooth book-gutter arch peaking gently around t = 0.24 then relaxing flat
    const arch = Math.sin(Math.pow(t, 0.55) * Math.PI * 0.92) * 0.0108;
    // Whisper-soft outer corner relaxation curl
    const cornerLift =
      smoothstep(0.58, 1.0, t) * smoothstep(0.20, 1.0, z / (pageD * 0.5)) * (x > 0 ? 0.0048 : 0.0014);
    const baseLift = coverH + stackH * (0.45 + 0.55 * smoothstep(0.0, 0.14, t));
    sPos.setY(i, baseLift + arch + cornerLift);
  }
  spreadGeo.computeVertexNormals();

  const spreadMat = new THREE.MeshStandardMaterial({
    map: spreadTex,
    roughness: 0.72,
    metalness: 0.0,
    envMapIntensity: 0.34,
    side: THREE.DoubleSide,
  });
  const spreadMesh = new THREE.Mesh(spreadGeo, spreadMat);
  spreadMesh.name = 'WindowBench_OpenMagazineSpread';
  spreadMesh.castShadow = true;
  spreadMesh.receiveShadow = true;
  mag.add(spreadMesh);

  // Delicate secondary cream sheet resting just beneath the lifted right editorial spread
  const curlGeo = new THREE.PlaneGeometry(halfW - 0.003, pageD - 0.002, 20, 6);
  curlGeo.rotateX(-Math.PI * 0.5);
  curlGeo.translate(halfW * 0.5, 0, 0);
  const cPos = curlGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i);
    const z = cPos.getZ(i);
    const t = clamp01(x / halfW);
    const arch = Math.sin(Math.pow(t, 0.55) * Math.PI * 0.92) * 0.0108;
    const zFront = clamp01((z + pageD * 0.5) / pageD);
    const flutter = Math.pow(t, 1.6) * Math.pow(zFront, 1.6) * 0.0022;
    const baseLift = coverH + stackH * (0.45 + 0.55 * smoothstep(0.0, 0.14, t));
    cPos.setY(i, baseLift + arch + flutter - 0.0018);
  }
  curlGeo.computeVertexNormals();
  const curlMat = new THREE.MeshStandardMaterial({
    color: 0xf4efe6,
    roughness: 0.76,
    metalness: 0.0,
    envMapIntensity: 0.32,
    side: THREE.DoubleSide,
  });
  const curlMesh = new THREE.Mesh(curlGeo, curlMat);
  curlMesh.name = 'WindowBench_OpenMagazineSheet';
  curlMesh.castShadow = true;
  curlMesh.receiveShadow = true;
  mag.add(curlMesh);

  return mag;
}

/**
 * Builds the bespoke low sculptural Italian Window Bench beneath the Z=0 window.
 * @param {THREE.Object3D} suite Parent Kids Suite group (attached automatically if provided)
 * @param {Record<string, any>} mats Shared material registry from createKidsMaterials()
 * @returns {{ group: THREE.Group }}
 */
export function buildMicroDetailsFurniture(suite, mats = {}) {
  const group = new THREE.Group();
  group.name = 'KidsMicroDetailsFurniture';

  // ---- MATERIALS (seamlessly reusing suite materials where provided) ----
  const travertineTex = createTravertineTextures();
  const travertineMat = new THREE.MeshPhysicalMaterial({
    map: travertineTex.map,
    bumpMap: travertineTex.bumpMap,
    bumpScale: 0.0018,
    roughnessMap: travertineTex.roughnessMap,
    roughness: 0.52,
    metalness: 0.02,
    clearcoat: 0.14,
    clearcoatRoughness: 0.34,
    color: 0xf7f1e7,
    envMapIntensity: 0.58,
  });

  const brassBump = createBrushedBrassBump();
  let brassMat;
  if (mats.champagneChromeMat) {
    brassMat = mats.champagneChromeMat.clone();
    brassMat.bumpMap = brassBump;
    brassMat.bumpScale = 0.0006;
  } else {
    brassMat = new THREE.MeshStandardMaterial({
      color: 0xdcc296,
      metalness: 0.92,
      roughness: 0.24,
      bumpMap: brassBump,
      bumpScale: 0.0006,
      envMapIntensity: 1.55,
    });
  }

  const darkBronzeMat =
    mats.darkBronzeMat ||
    new THREE.MeshStandardMaterial({
      color: 0x332a22,
      metalness: 0.82,
      roughness: 0.30,
      envMapIntensity: 1.25,
    });

  const glideMat = new THREE.MeshStandardMaterial({
    color: 0x1b1917,
    roughness: 0.78,
    metalness: 0.05,
    envMapIntensity: 0.22,
  });

  const boucleMat =
    mats.boucleIvoryMat ||
    new THREE.MeshPhysicalMaterial({
      color: 0xe6ddd1,
      roughness: 0.96,
      sheen: 0.38,
      sheenRoughness: 0.84,
      sheenColor: new THREE.Color(0xf7f1e8),
      envMapIntensity: 0.34,
    });

  const weltMat =
    mats.weltMat ||
    new THREE.MeshPhysicalMaterial({
      color: 0xd2c6b6,
      roughness: 0.86,
      sheen: 0.22,
      sheenRoughness: 0.82,
      sheenColor: new THREE.Color(0xe6dccd),
      envMapIntensity: 0.32,
    });

  const pillowMat =
    mats.pillowTaupeMat ||
    new THREE.MeshPhysicalMaterial({
      color: 0xbba892,
      roughness: 0.96,
      sheen: 0.28,
      sheenRoughness: 0.86,
      sheenColor: new THREE.Color(0xdccbb8),
      envMapIntensity: 0.42,
    });

  // ---- 1. HONED TRAVERTINE / CALACATTA CHAMFERED PLINTH FRAME (Y = 0.350..0.385) ----
  const plinthGeo = new RoundedBoxGeometry(BENCH_W, PLINTH_H, BENCH_D, 6, 0.011);
  const plinth = new THREE.Mesh(plinthGeo, travertineMat);
  plinth.name = 'WindowBench_TravertinePlinth';
  plinth.position.set(BENCH_CX, PLINTH_BOT_Y + PLINTH_H * 0.5, BENCH_CZ);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // Recessed dark-bronze shadow gasket reveal directly beneath stone slab
  const gasketGeo = new RoundedBoxGeometry(BENCH_W - 0.116, 0.004, BENCH_D - 0.088, 2, 0.002);
  const gasket = new THREE.Mesh(gasketGeo, darkBronzeMat);
  gasket.name = 'WindowBench_ShadowGasket';
  gasket.position.set(BENCH_CX, PLINTH_BOT_Y - 0.002, BENCH_CZ);
  gasket.castShadow = true;
  gasket.receiveShadow = true;
  group.add(gasket);

  // Recessed brushed champagne-brass structural apron collar under the stone plinth
  const apronGeo = new RoundedBoxGeometry(BENCH_W - 0.148, 0.014, BENCH_D - 0.106, 3, 0.004);
  const apron = new THREE.Mesh(apronGeo, brassMat);
  apron.name = 'WindowBench_BrassApron';
  apron.position.set(BENCH_CX, PLINTH_BOT_Y - 0.010, BENCH_CZ);
  apron.castShadow = true;
  apron.receiveShadow = true;
  group.add(apron);

  // Tiny machined brass countersunk fastener heads along underside apron perimeter
  const boltGeo = new THREE.CylinderGeometry(0.0038, 0.0038, 0.0024, 12);
  for (const bx of [LEG_LEFT_X - 0.045, LEG_LEFT_X + 0.045, LEG_RIGHT_X - 0.045, LEG_RIGHT_X + 0.045]) {
    for (const bz of [BENCH_CZ - 0.095, BENCH_CZ + 0.095]) {
      const bolt = new THREE.Mesh(boltGeo, darkBronzeMat);
      bolt.position.set(bx, PLINTH_BOT_Y - 0.0175, bz);
      group.add(bolt);
    }
  }

  // ---- 2. TAILORED PLUSH IVORY BOUCLÉ CUSHION + SEWN PERIMETER WELT CORDS (Y = 0.385..0.445) ----
  const cushionGroup = new THREE.Group();
  cushionGroup.name = 'WindowBench_BoucleCushion';
  cushionGroup.position.set(CUSHION_CX, CUSHION_BOT_Y, BENCH_CZ);

  const cushionGeo = buildTailoredCushionGeometry(
    CUSHION_W,
    CUSHION_D,
    CUSHION_EDGE_H,
    CUSHION_CROWN_H,
    CUSHION_CORNER_R
  );
  const cushionMesh = new THREE.Mesh(cushionGeo, boucleMat);
  cushionMesh.name = 'WindowBench_BoucleCushionBody';
  cushionMesh.castShadow = true;
  cushionMesh.receiveShadow = true;
  cushionGroup.add(cushionMesh);

  // Crisp sewn top perimeter welt cord
  const topWeltGeo = buildWeltCord(
    CUSHION_W - 0.003,
    CUSHION_D - 0.003,
    CUSHION_CORNER_R - 0.001,
    CUSHION_EDGE_H - 0.0015,
    0.0036,
    0.0032
  );
  const topWelt = new THREE.Mesh(topWeltGeo, weltMat);
  topWelt.name = 'WindowBench_CushionWeltTop';
  topWelt.castShadow = true;
  topWelt.receiveShadow = true;
  cushionGroup.add(topWelt);

  // Crisp sewn bottom perimeter welt cord hugging the honed travertine frame
  const botWeltGeo = buildWeltCord(
    CUSHION_W - 0.002,
    CUSHION_D - 0.002,
    CUSHION_CORNER_R - 0.001,
    0.0036,
    0.0033,
    0.0
  );
  const botWelt = new THREE.Mesh(botWeltGeo, weltMat);
  botWelt.name = 'WindowBench_CushionWeltBottom';
  botWelt.castShadow = true;
  botWelt.receiveShadow = true;
  cushionGroup.add(botWelt);

  // Four subtle vertical corner piped seam cords tying upper and lower welts together
  const cornerOffsets = [
    [CUSHION_W * 0.5 - CUSHION_CORNER_R * 0.293, CUSHION_D * 0.5 - CUSHION_CORNER_R * 0.293],
    [-(CUSHION_W * 0.5 - CUSHION_CORNER_R * 0.293), CUSHION_D * 0.5 - CUSHION_CORNER_R * 0.293],
    [-(CUSHION_W * 0.5 - CUSHION_CORNER_R * 0.293), -(CUSHION_D * 0.5 - CUSHION_CORNER_R * 0.293)],
    [CUSHION_W * 0.5 - CUSHION_CORNER_R * 0.293, -(CUSHION_D * 0.5 - CUSHION_CORNER_R * 0.293)],
  ];
  cornerOffsets.forEach(([ox, oz], idx) => {
    const dirX = Math.sign(ox);
    const dirZ = Math.sign(oz);
    const vCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ox, 0.0036, oz),
      new THREE.Vector3(ox + dirX * 0.0022, CUSHION_EDGE_H * 0.5, oz + dirZ * 0.0022),
      new THREE.Vector3(ox - dirX * 0.0015, CUSHION_EDGE_H + 0.0017, oz - dirZ * 0.0015),
    ]);
    const vPipe = new THREE.Mesh(new THREE.TubeGeometry(vCurve, 12, 0.0026, 8, false), weltMat);
    vPipe.name = `WindowBench_CushionCornerSeam_${idx}`;
    vPipe.castShadow = true;
    vPipe.receiveShadow = true;
    cushionGroup.add(vPipe);
  });

  group.add(cushionGroup);

  // ---- 3. ARCHITECTURAL BRUSHED CHAMPAGNE-BRASS RECESSED BLADE LEGS (Y = 0.000..0.350) ----
  const legLeft = buildArchedBladeLeg(brassMat, darkBronzeMat, glideMat, 'Left');
  legLeft.position.set(LEG_LEFT_X, 0, BENCH_CZ);
  group.add(legLeft);

  const legRight = buildArchedBladeLeg(brassMat, darkBronzeMat, glideMat, 'Right');
  legRight.position.set(LEG_RIGHT_X, 0, BENCH_CZ);
  group.add(legRight);

  // Slender lower longitudinal brushed brass stretcher bar connecting both arched supports
  const stretcherLen = LEG_RIGHT_X - LEG_LEFT_X; // 1.000 m
  const stretcherGeo = new RoundedBoxGeometry(stretcherLen + 0.004, 0.011, 0.020, 3, 0.004);
  const stretcher = new THREE.Mesh(stretcherGeo, brassMat);
  stretcher.name = 'WindowBench_BrassStretcher';
  stretcher.position.set((LEG_LEFT_X + LEG_RIGHT_X) * 0.5, STRETCHER_Y, BENCH_CZ);
  stretcher.castShadow = true;
  stretcher.receiveShadow = true;
  group.add(stretcher);

  // Twin slender upper tie rails framing the underside shadow line
  const upperRailGeo = new RoundedBoxGeometry(stretcherLen, 0.009, 0.014, 2, 0.003);
  for (const rz of [-0.088, 0.088]) {
    const rail = new THREE.Mesh(upperRailGeo, brassMat);
    rail.position.set((LEG_LEFT_X + LEG_RIGHT_X) * 0.5, PLINTH_BOT_Y - 0.013, BENCH_CZ + rz);
    rail.castShadow = true;
    rail.receiveShadow = true;
    group.add(rail);
  }

  // ---- 4a. CASUAL DRAPED ACCENT THROW PILLOW (right corner, strictly inside X<=2.70, Z∈[0.27,0.66], Y<=0.62) ----
  const pillow = buildAccentPillow(pillowMat, weltMat);
  pillow.position.set(2.448, 0.508, 0.436);
  pillow.rotation.order = 'YXZ';
  pillow.rotation.y = -0.32; // Casually angled inward toward the bed / room center
  pillow.rotation.x = -0.42; // Gently leaning back toward the window sheer drapes
  pillow.rotation.z = 0.05;  // Subtle natural slouch
  group.add(pillow);

  // ---- 4b. OPEN-PAGED MINIMALIST DESIGN MAGAZINE (left side of honed travertine ledge) ----
  const spreadTex = createMagazineSpreadTexture();
  const magazine = buildOpenMagazine(spreadTex);
  magazine.position.set(1.495, PLINTH_TOP_Y, 0.464);
  magazine.rotation.y = 0.14;
  group.add(magazine);

  // ---- 5. SUBTLE FEATHERED FLOOR CONTACT SHADOW DECAL (Y = 0.002, strictly inside bounds) ----
  const shadowTex = createContactShadowTexture();
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.40, 0.375), shadowMat);
  shadowPlane.name = 'WindowBench_ContactShadow';
  shadowPlane.rotation.x = -Math.PI * 0.5;
  shadowPlane.position.set(BENCH_CX, 0.002, BENCH_CZ);
  group.add(shadowPlane);

  if (suite) suite.add(group);
  return { group };
}
