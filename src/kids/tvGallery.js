import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const DEFAULT_ANCHOR = { x: 0.082, y: 1.44, z: 2.441 };

// 55" Samsung Frame TV architectural dimensions (metres)
const SCREEN_W = 1.24;
const SCREEN_H = 0.70;
const BEZEL_W = 1.28;
const BEZEL_H = 0.74;
const INNER_STEP_W = 1.254;
const INNER_STEP_H = 0.714;

const GALLERY_MODES = [
  { key: 'off', label: 'Standby Mirror', matStrength: 0.0, exposure: 0.0, biasOpacity: 0.0, biasTint: 0xffc682 },
  { key: 'relief', label: 'Sculpted Plaster', matStrength: 1.0, exposure: 0.74, biasOpacity: 0.20, biasTint: 0xffcf94 },
  { key: 'horizon', label: 'Solstice Horizon', matStrength: 0.26, exposure: 0.78, biasOpacity: 0.24, biasTint: 0xffc47a },
  { key: 'dusk', label: 'Nocturnal Dusk', matStrength: 0.0, exposure: 0.90, biasOpacity: 0.34, biasTint: 0xffa652 },
];

/** Deterministic PRNG so procedural artwork & grain are reproducible every load. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

/** Fine directional brushed champagne-brass texture set for Frame moldings. */
function createBrushedBrassMaps(anisotropy = 8) {
  const size = 256;
  const colCanvas = makeCanvas(size, size);
  const bumpCanvas = makeCanvas(size, size);
  const roughCanvas = makeCanvas(size, size);

  const cCtx = colCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');

  cCtx.fillStyle = '#c8af80';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#4c4c4c';
  rCtx.fillRect(0, 0, size, size);

  const rand = mulberry32(51201);
  for (let y = 0; y < size; y++) {
    const tone = (rand() - 0.5) * 18;
    const bVal = Math.round(128 + tone * 2.2);
    const rVal = Math.round(74 - tone * 0.9);
    const r = Math.min(255, Math.max(0, Math.round(202 + tone)));
    const g = Math.min(255, Math.max(0, Math.round(177 + tone * 0.88)));
    const b = Math.min(255, Math.max(0, Math.round(130 + tone * 0.68)));

    cCtx.fillStyle = `rgb(${r},${g},${b})`;
    cCtx.fillRect(0, y, size, 1);

    bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bCtx.fillRect(0, y, size, 1);

    rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
    rCtx.fillRect(0, y, size, 1);

    // Occasional micro-satin brush streaks
    if (rand() < 0.35) {
      const sx = rand() * size;
      const len = 36 + rand() * 140;
      const alpha = 0.08 + rand() * 0.10;
      cCtx.fillStyle = rand() > 0.45 ? `rgba(242,226,188,${alpha})` : `rgba(128,104,68,${alpha})`;
      cCtx.fillRect(sx, y, len, 1);
      bCtx.fillStyle = rand() > 0.5 ? `rgba(215,215,215,${alpha * 1.6})` : `rgba(60,60,60,${alpha * 1.6})`;
      bCtx.fillRect(sx, y, len, 1);
    }
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3.2, 0.35);
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3.2, 0.35);
  bumpMap.anisotropy = anisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3.2, 0.35);
  roughnessMap.anisotropy = anisotropy;

  return { map, bumpMap, roughnessMap };
}

/** Paints subtle woven museum linen grain over a 2D canvas. */
function applyCanvasLinenGrain(ctx, w, h, seed, alpha = 0.065) {
  const rand = mulberry32(seed);
  ctx.save();
  // Horizontal warp threads
  for (let y = 0; y < h; y += 2) {
    const v = rand() > 0.5 ? 255 : 22;
    const a = alpha * (0.35 + rand() * 0.65);
    ctx.fillStyle = `rgba(${v},${v - 6},${v - 14},${a.toFixed(4)})`;
    ctx.fillRect(0, y, w, 1);
  }
  // Vertical weft threads
  for (let x = 0; x < w; x += 3) {
    const v = rand() > 0.5 ? 248 : 30;
    const a = alpha * 0.68 * (0.3 + rand() * 0.7);
    ctx.fillStyle = `rgba(${v},${v - 5},${v - 12},${a.toFixed(4)})`;
    ctx.fillRect(x, 0, 1, h);
  }
  // Soft fine paper speckling for matte pigment realism
  for (let i = 0; i < 4800; i++) {
    const px = rand() * w;
    const py = rand() * h;
    const lum = rand() > 0.45 ? 255 : 24;
    ctx.fillStyle = `rgba(${lum},${lum - 4},${lum - 10},${(alpha * 0.45 * rand()).toFixed(4)})`;
    ctx.fillRect(px, py, 1.5, 1.5);
  }
  ctx.restore();
}

/**
 * Mode 2 — "Solstice Horizon" (1024×576)
 * Minimalist architectural horizon: warm linen sky, misty layered dunes,
 * brushed champagne-gold sun arc, delicate gold horizon datum, linen grain.
 */
function createHorizonArtworkTexture(anisotropy = 8) {
  const w = 1024;
  const h = 576;
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const rand = mulberry32(90210);

  // Warm linen & parchment atmospheric sky
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.68);
  sky.addColorStop(0.0, '#d8d0c4');
  sky.addColorStop(0.28, '#e6ded2');
  sky.addColorStop(0.62, '#f0e7da');
  sky.addColorStop(0.88, '#ead7bc');
  sky.addColorStop(1.0, '#dcc09d');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Very subtle architectural warm plaster clouds / atmospheric washes
  for (let i = 0; i < 14; i++) {
    const cx = rand() * w;
    const cy = h * (0.08 + rand() * 0.44);
    const rx = 140 + rand() * 260;
    const ry = 28 + rand() * 68;
    const wash = ctx.createRadialGradient(cx, cy, ry * 0.1, cx, cy, rx);
    const bright = rand() > 0.4;
    wash.addColorStop(0, bright ? 'rgba(255,249,240,0.20)' : 'rgba(182,167,148,0.12)');
    wash.addColorStop(1, 'rgba(235,226,214,0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fillStyle = wash;
    ctx.fill();
    ctx.restore();
  }

  // Soft solar atmospheric halo behind the brushed-gold sun arc
  const sunX = w * 0.56;
  const sunY = h * 0.545;
  const sunR = 116;
  const halo = ctx.createRadialGradient(sunX, sunY, sunR * 0.45, sunX, sunY, sunR * 3.1);
  halo.addColorStop(0.0, 'rgba(246,217,164,0.52)');
  halo.addColorStop(0.32, 'rgba(238,200,142,0.24)');
  halo.addColorStop(0.68, 'rgba(228,194,152,0.08)');
  halo.addColorStop(1.0, 'rgba(228,194,152,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);

  // Brushed gold sun disc (upper hemisphere softly rising behind mist)
  const sunGrad = ctx.createLinearGradient(sunX - sunR, sunY - sunR, sunX + sunR, sunY + sunR * 0.35);
  sunGrad.addColorStop(0.0, '#f3dfb6');
  sunGrad.addColorStop(0.38, '#d9ba80');
  sunGrad.addColorStop(0.72, '#c59e5f');
  sunGrad.addColorStop(1.0, '#a8834a');
  ctx.save();
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, Math.PI * 1.0, Math.PI * 2.0, false);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = sunGrad;
  ctx.fillRect(sunX - sunR, sunY - sunR, sunR * 2, sunR * 1.1);

  // Fine gold-leaf horizontal brushing lines across the sun disc
  for (let y = sunY - sunR; y < sunY; y += 2) {
    const a = 0.04 + rand() * 0.09;
    ctx.fillStyle = rand() > 0.42 ? `rgba(255,244,218,${a})` : `rgba(130,98,52,${a})`;
    ctx.fillRect(sunX - sunR, y, sunR * 2, 1);
  }
  ctx.restore();

  // Concentric minimalist architectural brass arc floating above the sun
  ctx.save();
  ctx.strokeStyle = 'rgba(189,154,96,0.48)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR + 28, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(162,128,74,0.22)';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR + 62, Math.PI * 1.18, Math.PI * 1.78);
  ctx.stroke();
  ctx.restore();

  // Helper for silky layered desert dunes / travertine ridges
  const drawRidge = (baseY, ampA, freqA, phaseA, ampB, freqB, phaseB, colorTop, colorBot, rimColor = null) => {
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 6) {
      const nx = x / w;
      const y =
        baseY +
        Math.sin(nx * Math.PI * freqA + phaseA) * ampA +
        Math.sin(nx * Math.PI * freqB + phaseB) * ampB;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, baseY - ampA - ampB, 0, h);
    grad.addColorStop(0.0, colorTop);
    grad.addColorStop(0.45, colorBot);
    grad.addColorStop(1.0, colorBot);
    ctx.fillStyle = grad;
    ctx.fill();

    if (rimColor) {
      ctx.beginPath();
      for (let x = 0; x <= w; x += 6) {
        const nx = x / w;
        const y =
          baseY +
          Math.sin(nx * Math.PI * freqA + phaseA) * ampA +
          Math.sin(nx * Math.PI * freqB + phaseB) * ampB;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = rimColor;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  };

  // Distant misty ridge
  drawRidge(h * 0.565, 22, 1.35, 0.4, 9, 3.1, 1.2, '#dfd4c4', '#cbbca7');

  // Atmospheric valley haze band right below sun
  const mist = ctx.createLinearGradient(0, h * 0.52, 0, h * 0.69);
  mist.addColorStop(0.0, 'rgba(244,234,218,0.0)');
  mist.addColorStop(0.5, 'rgba(244,234,218,0.44)');
  mist.addColorStop(1.0, 'rgba(244,234,218,0.0)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, h * 0.52, w, h * 0.17);

  // Midground travertine dune
  drawRidge(h * 0.635, 28, 1.65, 2.05, 11, 2.7, 0.4, '#cdb79c', '#ae9477', 'rgba(248,236,214,0.45)');

  // Warm shadowed contour ridge
  drawRidge(h * 0.728, 34, 1.25, 4.15, 14, 2.4, 2.2, '#b89f82', '#8e755a', 'rgba(235,213,178,0.34)');

  // Foreground serene architectural sand sweep
  drawRidge(h * 0.835, 26, 1.4, 0.9, 10, 2.9, 3.5, '#7c654d', '#503f2f', 'rgba(218,186,136,0.28)');

  // Minimalist fine architectural brass datum line across horizon
  ctx.strokeStyle = 'rgba(212,181,126,0.34)';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(w * 0.08, h * 0.546);
  ctx.lineTo(w * 0.92, h * 0.546);
  ctx.stroke();

  // Delicate architectural edge vignette (gallery lighting falloff)
  const vig = ctx.createRadialGradient(w * 0.54, h * 0.46, h * 0.24, w * 0.5, h * 0.5, w * 0.68);
  vig.addColorStop(0.0, 'rgba(255,250,240,0.0)');
  vig.addColorStop(1.0, 'rgba(58,44,30,0.19)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // Tactile linen canvas grain
  applyCanvasLinenGrain(ctx, w, h, 31415, 0.062);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Mode 3 — "Nocturnal Dusk" (1024×576)
 * Moody ambient golden dusk / nocturnal luxury abstract waves glowing warmly.
 */
function createDuskArtworkTexture(anisotropy = 8) {
  const w = 1024;
  const h = 576;
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const rand = mulberry32(42077);

  // Rich nocturnal espresso-obsidian to smoked amber horizon gradient
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0.0, '#121011');
  bg.addColorStop(0.28, '#1e1714');
  bg.addColorStop(0.52, '#3a2719');
  bg.addColorStop(0.70, '#5a381d');
  bg.addColorStop(0.86, '#2a1a10');
  bg.addColorStop(1.0, '#110b08');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Warm molten horizon bloom
  const ember = ctx.createRadialGradient(w * 0.44, h * 0.54, 18, w * 0.46, h * 0.54, w * 0.52);
  ember.addColorStop(0.0, 'rgba(255,198,112,0.62)');
  ember.addColorStop(0.22, 'rgba(224,142,64,0.34)');
  ember.addColorStop(0.55, 'rgba(128,68,28,0.14)');
  ember.addColorStop(1.0, 'rgba(18,12,10,0)');
  ctx.fillStyle = ember;
  ctx.fillRect(0, 0, w, h);

  // Secondary subtle moonlight-champagne ambient wash upper right
  const upperGlow = ctx.createRadialGradient(w * 0.78, h * 0.22, 10, w * 0.78, h * 0.22, w * 0.34);
  upperGlow.addColorStop(0.0, 'rgba(218,176,118,0.14)');
  upperGlow.addColorStop(1.0, 'rgba(18,14,14,0)');
  ctx.fillStyle = upperGlow;
  ctx.fillRect(0, 0, w, h);

  // Flowing sculpted abstract silk/dune waves with luminous gold-leaf rim edges
  const waveLayers = [
    { y: 0.44, a1: 30, f1: 1.5, p1: 0.8, a2: 12, f2: 3.1, p2: 1.7, c1: '#261a14', c2: '#150f0c', rim: 'rgba(232,174,98,0.32)', lw: 1.6 },
    { y: 0.53, a1: 38, f1: 1.25, p1: 2.3, a2: 16, f2: 2.6, p2: 0.4, c1: '#3d2515', c2: '#1a110b', rim: 'rgba(255,204,116,0.58)', lw: 2.2 },
    { y: 0.61, a1: 42, f1: 1.4, p1: 4.0, a2: 14, f2: 3.2, p2: 2.1, c1: '#2e1c11', c2: '#140c08', rim: 'rgba(246,184,96,0.52)', lw: 1.9 },
    { y: 0.70, a1: 34, f1: 1.65, p1: 5.1, a2: 18, f2: 2.5, p2: 3.4, c1: '#492b15', c2: '#190f09', rim: 'rgba(255,212,130,0.68)', lw: 2.4 },
    { y: 0.80, a1: 28, f1: 1.35, p1: 1.5, a2: 12, f2: 2.9, p2: 0.9, c1: '#24160d', c2: '#0f0906', rim: 'rgba(222,162,82,0.44)', lw: 1.7 },
    { y: 0.89, a1: 20, f1: 1.6, p1: 3.2, a2: 9, f2: 3.4, p2: 2.5, c1: '#19100a', c2: '#090604', rim: 'rgba(186,130,66,0.28)', lw: 1.2 },
  ];

  for (const l of waveLayers) {
    const baseY = h * l.y;
    const pts = [];
    for (let x = 0; x <= w; x += 6) {
      const nx = x / w;
      const y =
        baseY +
        Math.sin(nx * Math.PI * l.f1 + l.p1) * l.a1 +
        Math.cos(nx * Math.PI * l.f2 + l.p2) * l.a2;
      pts.push([x, y]);
    }

    ctx.beginPath();
    ctx.moveTo(0, h);
    for (const [x, y] of pts) ctx.lineTo(x, y);
    ctx.lineTo(w, h);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, baseY - l.a1 - l.a2, 0, Math.min(h, baseY + 150));
    grad.addColorStop(0.0, l.c1);
    grad.addColorStop(1.0, l.c2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Soft glowing aura right under the ridge crest
    ctx.save();
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.strokeStyle = l.rim;
    ctx.lineWidth = l.lw * 4.2;
    ctx.globalAlpha = 0.22;
    ctx.stroke();

    // Crisp gilded crest line
    ctx.globalAlpha = 1.0;
    ctx.lineWidth = l.lw;
    ctx.stroke();
    ctx.restore();
  }

  // Fine drifting luminous gold-dust flecks in the upper twilight sky
  for (let i = 0; i < 65; i++) {
    const sx = rand() * w;
    const sy = rand() * h * 0.62;
    const sr = 0.7 + rand() * 2.1;
    const a = 0.10 + rand() * 0.42;
    const sp = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr * 2.4);
    sp.addColorStop(0.0, `rgba(255,224,162,${a})`);
    sp.addColorStop(1.0, 'rgba(255,190,108,0)');
    ctx.fillStyle = sp;
    ctx.beginPath();
    ctx.arc(sx, sy, sr * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft perimeter gallery vignette for rich OLED depth
  const vig = ctx.createRadialGradient(w * 0.48, h * 0.56, h * 0.18, w * 0.5, h * 0.5, w * 0.65);
  vig.addColorStop(0.0, 'rgba(0,0,0,0)');
  vig.addColorStop(1.0, 'rgba(4,2,1,0.52)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // Subtle matte textile grain to eliminate digital banding
  applyCanvasLinenGrain(ctx, w, h, 88221, 0.045);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/** Smooth feathered warm bias glow mask positioned behind the TV on the marble wall. */
function createBiasGlowTexture() {
  const w = 512;
  const h = 384;
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  // Draw soft rounded-rectangle luminous diffusion layers
  const padX = w * 0.13;
  const padY = h * 0.17;
  const rw = w - padX * 2;
  const rh = h - padY * 2;

  ctx.save();
  ctx.filter = 'blur(34px)';
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.beginPath();
  ctx.roundRect(padX, padY, rw, rh, 22);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.filter = 'blur(16px)';
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.roundRect(padX + 12, padY + 12, rw - 24, rh - 24, 16);
  ctx.fill();
  ctx.restore();

  // Subtle edge vignette ensures zero visible quad boundary
  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;
  for (let y = 0; y < h; y++) {
    const ny = Math.abs((y / (h - 1)) * 2 - 1);
    const fy = 1 - Math.pow(Math.max(0, (ny - 0.65) / 0.35), 2);
    for (let x = 0; x < w; x++) {
      const nx = Math.abs((x / (w - 1)) * 2 - 1);
      const fx = 1 - Math.pow(Math.max(0, (nx - 0.68) / 0.32), 2);
      const idx = (y * w + x) * 4 + 3;
      data[idx] = Math.round(data[idx] * Math.max(0, fx) * Math.max(0, fy));
    }
  }
  ctx.putImageData(img, 0, 0);

  return new THREE.CanvasTexture(canvas);
}

/** Normalizes BufferGeometry for safe mergeGeometries calls. */
function prepForMerge(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  }
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      g.deleteAttribute(key);
    }
  }
  return g;
}

/** Builds a single 45-degree mitered Frame molding rail in the XY plane extruded along +Z. */
function makeMiterRail(points, depth, bevelSize = 0.0014, bevelThickness = 0.0016, uvScaleX = 1, uvScaleY = 1) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevelSize > 0,
    bevelSegments: 2,
    steps: 1,
    bevelSize,
    bevelThickness,
  });

  // Align brushing direction with each rail's long axis.
  const uv = geo.attributes.uv;
  const pos = geo.attributes.position;
  for (let i = 0; i < uv.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    uv.setXY(i, (px * uvScaleX + py * uvScaleY) * 1.4, pz * 16.0);
  }
  return prepForMerge(geo);
}

/** Assembles 4 crisp mitered rails forming a rectangular frame border. */
function buildMiteredFrameGeometry(outerW, outerH, innerW, innerH, depth, zStart, bevel = 0.0014) {
  const ow = outerW * 0.5;
  const oh = outerH * 0.5;
  const iw = innerW * 0.5;
  const ih = innerH * 0.5;

  const top = makeMiterRail([[-ow, oh], [ow, oh], [iw, ih], [-iw, ih]], depth, bevel, bevel, 1, 0);
  const bottom = makeMiterRail([[-iw, -ih], [iw, -ih], [ow, -oh], [-ow, -oh]], depth, bevel, bevel, 1, 0);
  const left = makeMiterRail([[-ow, -oh], [-iw, -ih], [-iw, ih], [-ow, oh]], depth, bevel, bevel, 0, 1);
  const right = makeMiterRail([[iw, -ih], [ow, -oh], [ow, oh], [iw, ih]], depth, bevel, bevel, 0, 1);

  const merged = mergeGeometries([top, bottom, left, right], false);
  merged.translate(0, 0, zStart);
  return merged;
}

/** Tiny 1x1 neutral plaster fallback texture in case screenArtTex is omitted. */
function createFallbackArtTexture() {
  const data = new Uint8Array([224, 214, 198, 255]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds the upgraded 55" Samsung Frame TV architectural gallery unit.
 *
 * @param {THREE.Object3D} parent
 * @param {THREE.Texture} screenArtTex Sculpted plaster & gold-leaf artwork texture
 * @param {THREE.Object3D[]} reflectionTargets Receives planar Reflector mesh
 * @param {{ anchor?: { x: number, y: number, z: number }, anisotropy?: number, initialMode?: number|string }} [opts]
 */
export function buildGalleryTV(parent, screenArtTex, reflectionTargets, opts = {}) {
  const anchor = {
    x: opts.anchor?.x ?? DEFAULT_ANCHOR.x,
    y: opts.anchor?.y ?? DEFAULT_ANCHOR.y,
    z: opts.anchor?.z ?? DEFAULT_ANCHOR.z,
  };
  const anisotropy = opts.anisotropy ?? 8;

  const group = new THREE.Group();
  group.name = 'KidsGalleryTV';
  group.position.set(anchor.x, anchor.y, anchor.z);
  group.rotation.y = Math.PI / 2; // Local +Z faces +X toward bed & suite interior
  parent.add(group);

  // ── 1. Materials ────────────────────────────────────────────────────────────
  const brassMaps = createBrushedBrassMaps(anisotropy);
  const brassFrameMat = new THREE.MeshStandardMaterial({
    name: 'TV_ChampagneBrassMat',
    color: 0xe6d3ae,
    map: brassMaps.map,
    bumpMap: brassMaps.bumpMap,
    bumpScale: 0.0012,
    roughnessMap: brassMaps.roughnessMap,
    roughness: 0.34,
    metalness: 0.88,
  });

  const innerBezelMat = new THREE.MeshStandardMaterial({
    name: 'TV_MatteInnerBezelMat',
    color: 0x0f0f11,
    roughness: 0.72,
    metalness: 0.14,
  });

  const chassisMat = new THREE.MeshStandardMaterial({
    name: 'TV_AnodizedChassisMat',
    color: 0x18181b,
    roughness: 0.48,
    metalness: 0.56,
  });

  const lensMat = new THREE.MeshPhysicalMaterial({
    color: 0x090a0d,
    roughness: 0.08,
    metalness: 0.25,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });

  const ledMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.4, 0.24, 0.10), // Crisp ruby-amber pinhole standby indicator
  });

  // ── 2. Rear chassis, standoff shadow box & cooling louver detail ────────────
  const chassis = new THREE.Mesh(
    new RoundedBoxGeometry(1.262, 0.722, 0.024, 2, 0.003),
    chassisMat
  );
  chassis.name = 'TV_Chassis';
  chassis.position.z = -0.001; // Back at -0.013 (world X=0.069, clears mediaWall mount plate at 0.068)
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  group.add(chassis);

  // Subtle recessed slim-fit wall bracket shadow reveal behind chassis
  const bracket = new THREE.Mesh(
    new RoundedBoxGeometry(0.96, 0.44, 0.010, 2, 0.002),
    innerBezelMat
  );
  bracket.name = 'TV_WallBracketReveal';
  bracket.position.z = -0.016;
  group.add(bracket);

  // Subtle upper rear ventilation slots visible from sharp side angles
  const ventGeos = [];
  for (let i = -3; i <= 3; i++) {
    const g = new THREE.BoxGeometry(0.11, 0.004, 0.003);
    g.translate(i * 0.145, 0.352, -0.004);
    ventGeos.push(prepForMerge(g));
  }
  const vents = new THREE.Mesh(mergeGeometries(ventGeos, false), innerBezelMat);
  vents.name = 'TV_TopVents';
  group.add(vents);

  // ── 3. Mitered matte-black inner anti-glare bezel step ──────────────────────
  const innerBezelGeo = buildMiteredFrameGeometry(
    INNER_STEP_W,
    INNER_STEP_H,
    SCREEN_W,
    SCREEN_H,
    0.0062,
    0.011,
    0.0004
  );
  const innerBezel = new THREE.Mesh(innerBezelGeo, innerBezelMat);
  innerBezel.name = 'TV_MatteInnerBezel';
  innerBezel.castShadow = false;
  innerBezel.receiveShadow = true;
  group.add(innerBezel);

  // ── 4. Mitered beveled brushed champagne-brass outer Frame moldings ─────────
  const brassFrameGeo = buildMiteredFrameGeometry(
    BEZEL_W,
    BEZEL_H,
    INNER_STEP_W,
    INNER_STEP_H,
    0.029,
    -0.0105,
    0.0014
  );
  const brassFrame = new THREE.Mesh(brassFrameGeo, brassFrameMat);
  brassFrame.name = 'TV_BrassFrame';
  brassFrame.castShadow = true;
  brassFrame.receiveShadow = true;
  group.add(brassFrame);

  // Fine stepped satin brass inner chamfer lip framing the black anti-glare step
  const innerLipGeo = buildMiteredFrameGeometry(
    INNER_STEP_W + 0.0036,
    INNER_STEP_H + 0.0036,
    INNER_STEP_W - 0.0008,
    INNER_STEP_H - 0.0008,
    0.0018,
    0.0164,
    0.00025
  );
  const innerLip = new THREE.Mesh(innerLipGeo, brassFrameMat);
  innerLip.name = 'TV_BrassInnerChamfer';
  group.add(innerLip);

  // ── 5. Lower-right ambient lux sensor module & standby pinhole LED ──────────
  const sensorGroup = new THREE.Group();
  sensorGroup.name = 'TV_SensorModule';
  sensorGroup.position.set(0.50, -BEZEL_H * 0.5 - 0.0035, 0.008);
  group.add(sensorGroup);

  const sensorBody = new THREE.Mesh(
    new RoundedBoxGeometry(0.046, 0.0072, 0.018, 2, 0.0018),
    innerBezelMat
  );
  sensorBody.castShadow = true;
  sensorGroup.add(sensorBody);

  const sensorCollar = new THREE.Mesh(
    new RoundedBoxGeometry(0.048, 0.0014, 0.019, 1, 0.0005),
    brassFrameMat
  );
  sensorCollar.position.y = 0.0032;
  sensorGroup.add(sensorCollar);

  // Tiny dark optical lux sensor photodiode
  const photodiode = new THREE.Mesh(new THREE.CylinderGeometry(0.0021, 0.0021, 0.0018, 16), lensMat);
  photodiode.rotation.x = Math.PI / 2;
  photodiode.position.set(-0.011, -0.0002, 0.0088);
  sensorGroup.add(photodiode);

  // Tiny standby pinhole LED (visible when TV is off)
  const standbyLed = new THREE.Mesh(new THREE.SphereGeometry(0.00155, 12, 8), ledMat);
  standbyLed.name = 'TV_StandbyLED';
  standbyLed.position.set(0.013, -0.0002, 0.0092);
  sensorGroup.add(standbyLed);

  // ── 6. Subtle TV rear ambient bias glow plane on marble wall ────────────────
  const biasGlowTex = createBiasGlowTexture();
  const biasGlowMat = new THREE.MeshBasicMaterial({
    map: biasGlowTex,
    color: new THREE.Color(0xffc47a),
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: true,
  });
  const biasGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.68, 1.14), biasGlowMat);
  biasGlow.name = 'TV_BiasGlow';
  biasGlow.position.z = -0.036; // Tucked right behind the TV bezel on the marble slab
  biasGlow.visible = false;
  biasGlow.raycast = () => {};
  group.add(biasGlow);

  // ── 7. Crisp planar Reflector standby mirror glass (obsidian OLED tint) ─────
  const screenGeo = new THREE.PlaneGeometry(SCREEN_W, SCREEN_H);
  const mirror = new Reflector(screenGeo, {
    clipBias: 0.003,
    textureWidth: 1024,
    textureHeight: 576,
    color: 0x26292e,
    multisample: 0,
  });
  mirror.name = 'TV_StandbyMirror';
  mirror.position.z = 0.0155;

  // Linear-space HDR Fresnel obsidian OLED glass shader (composer applies ACES + sRGB)
  const mirrorMat = mirror.material;
  mirrorMat.vertexShader = /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec2 vPanelUv;
    varying vec3 vWorldPos;
    varying vec3 vWorldNormal;
    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vPanelUv = uv;
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      vWorldNormal = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;
  mirrorMat.fragmentShader = /* glsl */ `
    uniform sampler2D tDiffuse;
    varying vec4 vUv;
    varying vec2 vPanelUv;
    varying vec3 vWorldPos;
    varying vec3 vWorldNormal;
    void main() {
      vec3 V = normalize(cameraPosition - vWorldPos);
      float ndotv = clamp(abs(dot(vWorldNormal, V)), 0.0, 1.0);
      // Schlick-inspired anti-glare OLED reflection: subtle head-on, richer at grazing angles
      float fresnel = 0.14 + 0.34 * pow(1.0 - ndotv, 3.2);
      vec3 room = max(texture2DProj(tDiffuse, vUv).rgb, vec3(0.0));
      // Soft dark AR-coating edge seal right inside the matte bezel step
      vec2 edge = min(vPanelUv, 1.0 - vPanelUv);
      float seal = mix(0.76, 1.0, smoothstep(0.0, 0.022, min(edge.x, edge.y)));
      // Deep obsidian OLED base + subtle cool-slate coated reflection
      vec3 obsidian = vec3(0.005, 0.006, 0.008);
      vec3 glass = (obsidian + room * fresnel * vec3(0.88, 0.94, 1.0)) * seal;
      gl_FragColor = vec4(glass, 1.0);
    }
  `;
  group.add(mirror);
  if (Array.isArray(reflectionTargets)) reflectionTargets.push(mirror);

  // ── 8. Live Gallery Art Surface (matte Frame TV canvas + passe-partout mat) ─
  const reliefTex = screenArtTex || createFallbackArtTexture();
  const horizonTex = createHorizonArtworkTexture(anisotropy);
  const duskTex = createDuskArtworkTexture(anisotropy);
  const modeTextures = [null, reliefTex, horizonTex, duskTex];

  // Linear-space HDR matte gallery canvas shader (zero phone-screen glare!)
  const artMat = new THREE.ShaderMaterial({
    name: 'TV_GalleryArtMat',
    uniforms: {
      uMap: { value: reliefTex },
      uMatStrength: { value: 1.0 },
      uExposure: { value: 0.74 },
      uAspect: { value: SCREEN_W / SCREEN_H },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uMatStrength;
      uniform float uExposure;
      uniform float uAspect;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      void main() {
        // Aspect-corrected inner gallery mat border (museum cotton rag passe-partout)
        float borderY = mix(0.0, 0.088, uMatStrength);
        float borderX = borderY / uAspect;
        vec2 lo = vec2(borderX, borderY);
        vec2 hi = vec2(1.0) - lo;

        // Soft paper weave & warm gallery alabaster tone for the archival mat
        float grain = (hash21(vUv * vec2(620.0, 350.0)) - 0.5) * 0.018;
        float topWash = mix(0.91, 1.04, smoothstep(0.0, 1.0, vUv.y));
        vec3 matColor = vec3(0.79, 0.75, 0.69) * topWash + grain;

        // Inside window? Sample artwork smoothly fitted inside the mat opening
        vec2 innerUv = (vUv - lo) / max(hi - lo, vec2(0.001));
        vec2 dMin = vUv - lo;
        vec2 dMax = hi - vUv;
        float insideDist = min(min(dMin.x, dMin.y), min(dMax.x, dMax.y));
        float isArt = step(0.0, insideDist);

        // Crisp 45-degree beveled white-core inner mat cut edge + delicate recess shadow
        float bevelBand = 1.0 - smoothstep(0.0, 0.0055, abs(insideDist));
        float outerBevel = step(insideDist, 0.0) * bevelBand * smoothstep(0.01, 0.3, uMatStrength);
        float innerShadow = mix(1.0, 0.80 + 0.20 * smoothstep(0.0, 0.014, insideDist), smoothstep(0.01, 0.3, uMatStrength));
        // Subtle directional overhead gallery cast shadow along top inner cut
        float topCast = 1.0 - 0.14 * (1.0 - smoothstep(0.0, 0.022, dMax.y)) * smoothstep(0.01, 0.3, uMatStrength);

        vec3 artSample = texture2D(uMap, clamp(innerUv, 0.0, 1.0)).rgb;
        // Subtle matte canvas texture + soft natural museum edge falloff
        vec2 edge = min(vUv, 1.0 - vUv);
        float edgeFalloff = mix(0.90, 1.0, smoothstep(0.0, 0.055, min(edge.x, edge.y)));
        vec3 artLinear = artSample * innerShadow * topCast + grain * 0.35;

        // Combine archival mat & artwork
        vec3 col = mix(matColor + outerBevel * 0.16, artLinear, isArt);

        // Subtle overhead gallery light gradient (reads like illuminated matte canvas)
        float galleryLight = (0.93 + 0.11 * smoothstep(0.05, 0.92, vUv.y)) * edgeFalloff;
        // Ultra-faint warm anti-glare bezel corner shadow inside the outer brass Frame lip
        float lipShade = mix(0.88, 1.0, smoothstep(0.0, 0.018, min(edge.x, edge.y)));

        gl_FragColor = vec4(max(col, vec3(0.0)) * uExposure * galleryLight * lipShade, 1.0);
      }
    `,
  });

  const artPlane = new THREE.Mesh(screenGeo, artMat);
  artPlane.name = 'TV_GalleryArt';
  artPlane.position.z = 0.0161;
  artPlane.visible = false;
  group.add(artPlane);

  // ── 9. Mode state management & ambient boost hook ───────────────────────────
  let modeIndex = 0;
  let ambientBoost = 1.0;

  function resolveModeIndex(target) {
    if (typeof target === 'string') {
      const found = GALLERY_MODES.findIndex((m) => m.key === target.toLowerCase());
      return found >= 0 ? found : 0;
    }
    if (typeof target === 'number' && Number.isFinite(target)) {
      const n = GALLERY_MODES.length;
      return ((Math.floor(target) % n) + n) % n;
    }
    return 0;
  }

  function applyState() {
    const cfg = GALLERY_MODES[modeIndex];
    const isActive = modeIndex !== 0;

    artPlane.visible = isActive;
    standbyLed.visible = !isActive;

    if (isActive) {
      artMat.uniforms.uMap.value = modeTextures[modeIndex] || reliefTex;
      artMat.uniforms.uMatStrength.value = cfg.matStrength;
      // Gently counterbalance room mood boost so art looks natural in bright day & moody night
      const exposureScale = THREE.MathUtils.clamp(0.76 + (1.0 / Math.max(0.55, ambientBoost)) * 0.24, 0.78, 1.12);
      artMat.uniforms.uExposure.value = cfg.exposure * exposureScale;
    }

    // Subtle warm bias halo behind bezel increases smoothly in evening/night moods
    const biasOpacity = isActive ? THREE.MathUtils.clamp(cfg.biasOpacity * ambientBoost, 0.0, 0.48) : 0.0;
    biasGlow.visible = biasOpacity > 0.002;
    biasGlowMat.opacity = biasOpacity;
    biasGlowMat.color.setHex(cfg.biasTint);
  }

  function setMode(target) {
    modeIndex = resolveModeIndex(target);
    applyState();
    return modeIndex;
  }

  function toggle() {
    return setMode((modeIndex + 1) % GALLERY_MODES.length);
  }

  function setAmbientBoost(boost) {
    if (typeof boost === 'number' && Number.isFinite(boost)) {
      ambientBoost = Math.max(0.15, boost);
      applyState();
    }
  }

  // Initialize cleanly (default: 'off' obsidian mirror standby)
  setMode(opts.initialMode ?? 0);

  return {
    group,
    mesh: mirror,
    artMesh: artPlane,
    get on() {
      return modeIndex !== 0;
    },
    get mode() {
      return GALLERY_MODES[modeIndex].key;
    },
    get modeLabel() {
      return GALLERY_MODES[modeIndex].label;
    },
    toggle,
    setMode,
    setAmbientBoost,
  };
}
