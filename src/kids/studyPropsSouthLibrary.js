import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// ============================================================================
// Villa 512 — Room 2 (Kids' Sculptural Suite)
// Kid 3 (South — Artist / Astronomer) Desktop Curation + 6 Royal Library Shelves
// ============================================================================

const BAY_Z = [1.360, 2.680, 4.000];
const SHELF_LOWER_Y = 1.594;
const SHELF_UPPER_Y = 2.074;
const DESK_MARBLE_Y = 0.761;
const DESK_BLOTTER_Y = 0.7645;
const DESK3_Z = 4.000;

// ----------------------------------------------------------------------------
// Deterministic PRNG & Canvas Helpers
// ----------------------------------------------------------------------------
function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function toCanvasTex(canvas, srgb = true, rx = 1, ry = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  if (rx !== 1 || ry !== 1) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
  }
  tex.needsUpdate = true;
  return tex;
}

function setShadows(obj, cast = true, receive = true) {
  obj.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
  return obj;
}

// ----------------------------------------------------------------------------
// Safe Material Library (Clones mats.* without mutating caller materials)
// ----------------------------------------------------------------------------
function buildSharedPalette(mats) {
  const brass = mats?.champagneChromeMat
    ? mats.champagneChromeMat.clone()
    : new THREE.MeshStandardMaterial({
        color: 0xdcc296,
        metalness: 0.92,
        roughness: 0.24,
        envMapIntensity: 1.55,
      });

  const brassSatin = brass.clone();
  brassSatin.color = new THREE.Color(0xd7ba8a);
  brassSatin.roughness = 0.28;

  const darkBronze = mats?.darkBronzeMat
    ? mats.darkBronzeMat.clone()
    : new THREE.MeshStandardMaterial({
        color: 0x332a22,
        metalness: 0.82,
        roughness: 0.30,
        envMapIntensity: 1.25,
      });

  const walnut = mats?.walnutMat
    ? mats.walnutMat.clone()
    : new THREE.MeshStandardMaterial({
        color: 0x5c4230,
        roughness: 0.56,
        metalness: 0.02,
        envMapIntensity: 0.72,
      });
  walnut.aoMap = null;
  walnut.lightMap = null;
  walnut.emissive = new THREE.Color(0x000000);
  walnut.emissiveIntensity = 0;

  const walnutDark = walnut.clone();
  walnutDark.color = new THREE.Color(0x4b3526);
  walnutDark.roughness = 0.48;

  const marble = mats?.southMarbleMat
    ? mats.southMarbleMat.clone()
    : mats?.marbleWallMat
      ? mats.marbleWallMat.clone()
      : new THREE.MeshPhysicalMaterial({
          color: 0xf6f3ee,
          roughness: 0.26,
          metalness: 0.02,
          clearcoat: 0.22,
        });
  marble.aoMap = null;
  marble.emissiveMap = null;
  marble.lightMap = null;
  marble.emissive = new THREE.Color(0x000000);
  marble.emissiveIntensity = 0;
  marble.roughness = 0.26;
  marble.envMapIntensity = 0.78;

  const stonewareBase = mats?.stonewareMat
    ? mats.stonewareMat.clone()
    : new THREE.MeshStandardMaterial({
        color: 0xe2d8ca,
        roughness: 0.82,
        metalness: 0.0,
        envMapIntensity: 0.38,
      });

  const ivoryCeramic = stonewareBase.clone();
  ivoryCeramic.color = new THREE.Color(0xede6da);
  ivoryCeramic.roughness = 0.66;

  const porcelain = new THREE.MeshPhysicalMaterial({
    color: 0xf3eee6,
    roughness: 0.26,
    metalness: 0.0,
    clearcoat: 0.45,
    clearcoatRoughness: 0.22,
    envMapIntensity: 0.75,
  });

  const travertine = stonewareBase.clone();
  travertine.color = new THREE.Color(0xdccdb8);
  travertine.roughness = 0.86;

  const plasterWhite = stonewareBase.clone();
  plasterWhite.color = new THREE.Color(0xf1ece3);
  plasterWhite.roughness = 0.90;

  const alabaster = new THREE.MeshPhysicalMaterial({
    color: 0xf2ebe0,
    roughness: 0.34,
    metalness: 0.0,
    clearcoat: 0.25,
    clearcoatRoughness: 0.32,
    envMapIntensity: 0.68,
  });

  const oatmealCeramic = stonewareBase.clone();
  oatmealCeramic.color = new THREE.Color(0xd3c4b0);
  oatmealCeramic.roughness = 0.74;

  const charcoalCeramic = stonewareBase.clone();
  charcoalCeramic.color = new THREE.Color(0x524b45);
  charcoalCeramic.roughness = 0.68;

  const terracottaCream = stonewareBase.clone();
  terracottaCream.color = new THREE.Color(0xdcc6b4);
  terracottaCream.roughness = 0.78;

  const soil = mats?.soilMat
    ? mats.soilMat.clone()
    : new THREE.MeshStandardMaterial({ color: 0x2c2219, roughness: 0.98 });

  const basalt = new THREE.MeshStandardMaterial({
    color: 0x252220,
    roughness: 0.94,
    metalness: 0.02,
  });

  const foliage = mats?.foliageMat
    ? mats.foliageMat.clone()
    : new THREE.MeshPhysicalMaterial({
        color: 0x526f48,
        roughness: 0.56,
        sheen: 0.18,
        sheenColor: new THREE.Color(0x7c976b),
        side: THREE.DoubleSide,
      });

  const sageLeaf = foliage.clone();
  sageLeaf.color = new THREE.Color(0x637d5b);
  sageLeaf.roughness = 0.52;

  const succulentLeaf = new THREE.MeshPhysicalMaterial({
    color: 0x7b9579,
    roughness: 0.44,
    metalness: 0.0,
    sheen: 0.24,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0xb89c94),
    envMapIntensity: 0.42,
    side: THREE.DoubleSide,
  });

  const succulentTip = succulentLeaf.clone();
  succulentTip.color = new THREE.Color(0x889e82);
  succulentTip.sheenColor = new THREE.Color(0xc58d82);

  const stemMat = new THREE.MeshStandardMaterial({
    color: 0x4c5d41,
    roughness: 0.78,
  });

  const clearGlass = new THREE.MeshPhysicalMaterial({
    color: 0xf4f8fa,
    roughness: 0.04,
    metalness: 0.02,
    transparent: true,
    opacity: 0.26,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 2.1,
    depthWrite: false,
  });

  const frameGlass = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.06,
    metalness: 0.02,
    transparent: true,
    opacity: 0.16,
    clearcoat: 1.0,
    envMapIntensity: 1.6,
    depthWrite: false,
  });

  // Procedural book page block texture (fine cream horizontal pages)
  const pageCanvas = makeCanvas(128, 256);
  const pCtx = pageCanvas.getContext('2d');
  pCtx.fillStyle = '#efe7d6';
  pCtx.fillRect(0, 0, 128, 256);
  const pRand = mulberry32(808);
  for (let y = 0; y < 256; y += 2) {
    const shade = 216 + Math.floor(pRand() * 26);
    pCtx.fillStyle = `rgb(${shade},${shade - 7},${shade - 19})`;
    pCtx.fillRect(0, y, 128, 1);
  }
  const pageTex = toCanvasTex(pageCanvas, true, 1, 2);
  const pageMat = new THREE.MeshStandardMaterial({
    map: pageTex,
    color: 0xf5eee0,
    roughness: 0.90,
    metalness: 0.0,
  });

  const driedStemMat = new THREE.MeshStandardMaterial({
    color: 0xb7a07d,
    roughness: 0.88,
  });

  return {
    brass,
    brassSatin,
    darkBronze,
    walnut,
    walnutDark,
    marble,
    ivoryCeramic,
    porcelain,
    travertine,
    plasterWhite,
    alabaster,
    oatmealCeramic,
    charcoalCeramic,
    terracottaCream,
    soil,
    basalt,
    foliage,
    sageLeaf,
    succulentLeaf,
    succulentTip,
    stemMat,
    clearGlass,
    frameGlass,
    pageMat,
    driedStemMat,
  };
}

// ----------------------------------------------------------------------------
// Procedural Canvas Textures
// ----------------------------------------------------------------------------

function drawLinenPattern(ctx, w, h, baseHex, seed) {
  const rand = mulberry32(seed);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 2) {
    const a = 0.025 + rand() * 0.035;
    ctx.fillStyle = rand() > 0.5 ? `rgba(255,250,242,${a})` : `rgba(20,16,12,${a})`;
    ctx.fillRect(0, y, w, 1);
  }
  for (let x = 0; x < w; x += 2) {
    const a = 0.02 + rand() * 0.03;
    ctx.fillStyle = rand() > 0.5 ? `rgba(255,250,242,${a})` : `rgba(20,16,12,${a})`;
    ctx.fillRect(x, 0, 1, h);
  }
}

/**
 * High-res Golden-Amber Solar System & Constellation Astronomy Study Plate
 * for Kid 3's sleek open ultrabook screen.
 */
function createAstronomyScreenTex() {
  const w = 1024;
  const h = 640;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const rand = mulberry32(51203);

  // Deep midnight observatory gradient
  const bg = ctx.createRadialGradient(w * 0.34, h * 0.52, 40, w * 0.45, h * 0.5, w * 0.72);
  bg.addColorStop(0, '#261e18');
  bg.addColorStop(0.38, '#141925');
  bg.addColorStop(1, '#090d16');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle starfield dust
  for (let i = 0; i < 420; i++) {
    const sx = rand() * w;
    const sy = 36 + rand() * (h - 60);
    const r = 0.5 + rand() * 1.5;
    const alpha = 0.18 + rand() * 0.7;
    ctx.fillStyle = rand() > 0.35 ? `rgba(255,232,188,${alpha})` : `rgba(196,218,255,${alpha})`;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine gilded study plate border & astrolabe degree ticks
  ctx.strokeStyle = 'rgba(224,186,120,0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(24, 42, w - 48, h - 66);
  ctx.strokeStyle = 'rgba(224,186,120,0.18)';
  ctx.strokeRect(30, 48, w - 60, h - 78);

  // Top minimalist study OS bar
  ctx.fillStyle = 'rgba(12,15,22,0.88)';
  ctx.fillRect(0, 0, w, 28);
  ctx.fillStyle = 'rgba(232,199,142,0.82)';
  ctx.font = '500 11px -apple-system, Helvetica, sans-serif';
  ctx.fillText('OBSERVATORY ATLAS  ·  SOLAR EPHEMERIS PLATE IV', 24, 18);
  ctx.textAlign = 'right';
  ctx.fillText('RA 05h 55m 10s  ·  DEC +07° 24′   10:42 AM', w - 24, 18);
  ctx.textAlign = 'left';

  // Astrolabe reference rings around Solar System focus
  const sunX = 278;
  const sunY = 342;
  ctx.save();
  ctx.strokeStyle = 'rgba(232,190,120,0.12)';
  ctx.lineWidth = 1;
  for (let r = 80; r <= 340; r += 65) {
    ctx.beginPath();
    ctx.arc(sunX, sunY, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Crosshair axes
  ctx.beginPath();
  ctx.moveTo(40, sunY);
  ctx.lineTo(745, sunY);
  ctx.moveTo(sunX, 60);
  ctx.lineTo(sunX, h - 40);
  ctx.stroke();
  ctx.restore();

  // Golden Sun with warm corona bloom
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 88);
  sunGlow.addColorStop(0, '#fff7dc');
  sunGlow.addColorStop(0.28, '#ffca6b');
  sunGlow.addColorStop(0.58, 'rgba(238,154,58,0.34)');
  sunGlow.addColorStop(1, 'rgba(238,154,58,0)');
  ctx.fillStyle = sunGlow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 88, 0, Math.PI * 2);
  ctx.fill();

  const sunCore = ctx.createRadialGradient(sunX - 6, sunY - 6, 4, sunX, sunY, 34);
  sunCore.addColorStop(0, '#fffbe8');
  sunCore.addColorStop(0.65, '#f8be56');
  sunCore.addColorStop(1, '#d8832c');
  ctx.fillStyle = sunCore;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
  ctx.fill();

  // Elliptical Orbits & Planets
  const planets = [
    { name: 'MERCURY', rx: 66, ry: 40, ang: -0.75, r: 4.5, col: '#c6b49d' },
    { name: 'VENUS', rx: 102, ry: 62, ang: 0.55, r: 7.5, col: '#e2bd85' },
    { name: 'EARTH', rx: 146, ry: 88, ang: -0.32, r: 8.5, col: '#6999c4', moon: true },
    { name: 'MARS', rx: 192, ry: 116, ang: 2.38, r: 6.5, col: '#c96f4c' },
    { name: 'JUPITER', rx: 256, ry: 154, ang: -0.18, r: 19.0, col: '#d8aa79', bands: true },
    { name: 'SATURN', rx: 326, ry: 194, ang: 0.42, r: 15.0, col: '#e5cb94', rings: true },
    { name: 'URANUS', rx: 394, ry: 230, ang: -0.58, r: 10.5, col: '#95c4c4' },
    { name: 'NEPTUNE', rx: 448, ry: 256, ang: 0.14, r: 10.0, col: '#5a7fc4' },
  ];

  for (const p of planets) {
    ctx.strokeStyle = 'rgba(228,188,122,0.30)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(sunX, sunY, p.rx, p.ry, -0.08, 0, Math.PI * 2);
    ctx.stroke();

    const cosT = Math.cos(-0.08);
    const sinT = Math.sin(-0.08);
    const lx = p.rx * Math.cos(p.ang);
    const ly = p.ry * Math.sin(p.ang);
    const px = sunX + lx * cosT - ly * sinT;
    const py = sunY + lx * sinT + ly * cosT;

    if (p.rings) {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-0.34);
      ctx.strokeStyle = 'rgba(235,204,142,0.72)';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r * 2.1, p.r * 0.62, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(180,145,90,0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r * 1.65, p.r * 0.48, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const pg = ctx.createRadialGradient(px - p.r * 0.35, py - p.r * 0.35, 1, px, py, p.r);
    pg.addColorStop(0, '#fff4df');
    pg.addColorStop(0.45, p.col);
    pg.addColorStop(1, '#221c18');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(px, py, p.r, 0, Math.PI * 2);
    ctx.fill();

    if (p.bands) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, p.r, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = 'rgba(130,72,42,0.45)';
      ctx.fillRect(px - p.r, py - 7, p.r * 2, 4);
      ctx.fillRect(px - p.r, py + 3, p.r * 2, 3.5);
      ctx.restore();
    }

    if (p.moon) {
      ctx.fillStyle = '#e7dfd0';
      ctx.beginPath();
      ctx.arc(px + 15, py - 9, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(240,210,154,0.85)';
    ctx.font = '500 10px Georgia, serif';
    ctx.fillText(p.name, px + p.r + 6, py + 4);
  }

  // Right-hand Constellation & Star Chart Panel
  const panelX = 768;
  ctx.fillStyle = 'rgba(14,18,28,0.82)';
  ctx.fillRect(panelX, 58, 218, 524);
  ctx.strokeStyle = 'rgba(224,186,120,0.40)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(panelX, 58, 218, 524);

  ctx.fillStyle = '#ecc888';
  ctx.font = '600 14px Georgia, serif';
  ctx.fillText('CONSTELLATIONS', panelX + 18, 90);
  ctx.fillStyle = 'rgba(224,195,148,0.68)';
  ctx.font = '400 10px -apple-system, Helvetica, sans-serif';
  ctx.fillText('NORTHERN CELESTIAL HEMISPHERE', panelX + 18, 108);

  // Constellation: Orion & Cassiopeia diagrams
  const drawConstellation = (pts, links, label, lx, ly) => {
    ctx.strokeStyle = 'rgba(235,196,128,0.58)';
    ctx.lineWidth = 1.2;
    for (const [a, b] of links) {
      ctx.beginPath();
      ctx.moveTo(pts[a][0], pts[a][1]);
      ctx.lineTo(pts[b][0], pts[b][1]);
      ctx.stroke();
    }
    for (const [x, y, rad] of pts) {
      const sg = ctx.createRadialGradient(x, y, 0.5, x, y, rad * 3.2);
      sg.addColorStop(0, '#fff7dc');
      sg.addColorStop(0.5, 'rgba(255,210,130,0.55)');
      sg.addColorStop(1, 'rgba(255,210,130,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(x, y, rad * 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff9ea';
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(236,204,146,0.85)';
    ctx.font = '500 11px Georgia, serif';
    ctx.fillText(label, lx, ly);
  };

  drawConstellation(
    [
      [panelX + 58, 152, 3.4],
      [panelX + 150, 160, 2.8],
      [panelX + 86, 224, 2.6],
      [panelX + 106, 228, 2.6],
      [panelX + 126, 232, 2.6],
      [panelX + 70, 304, 2.7],
      [panelX + 154, 298, 3.5],
    ],
    [[0, 1], [0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6], [5, 6]],
    'ORION  ·  α BETELGEUSE',
    panelX + 26,
    334
  );

  drawConstellation(
    [
      [panelX + 36, 402, 2.6],
      [panelX + 72, 434, 2.8],
      [panelX + 106, 412, 2.6],
      [panelX + 142, 444, 3.0],
      [panelX + 178, 410, 2.7],
    ],
    [[0, 1], [1, 2], [2, 3], [3, 4]],
    'CASSIOPEIA  ·  α SCHEDAR',
    panelX + 26,
    472
  );

  // Bottom golden caption & scale bar
  ctx.fillStyle = 'rgba(228,195,138,0.55)';
  ctx.fillRect(panelX + 18, 496, 182, 1);
  ctx.fillStyle = 'rgba(235,212,172,0.82)';
  ctx.font = '400 10px Georgia, serif';
  ctx.fillText('ECLIPTIC OBLIQUITY   23° 26′', panelX + 18, 520);
  ctx.fillText('SIDEREAL PERIOD     365.25 d', panelX + 18, 540);
  ctx.fillText('SCALE  1 : 1.496 × 10¹¹ m', panelX + 18, 560);

  // Title header upper-left
  ctx.fillStyle = '#f2d399';
  ctx.font = '500 22px Georgia, serif';
  ctx.fillText('SYSTEMA SOLARE', 48, 92);
  ctx.fillStyle = 'rgba(228,196,142,0.68)';
  ctx.font = '400 11px -apple-system, Helvetica, sans-serif';
  ctx.fillText('HELIOCENTRIC PLANETARY ORBITS & CELESTIAL SPHERE', 48, 112);

  return toCanvasTex(c, true);
}

/**
 * Stitched leather-bound art journal cover texture.
 */
function createLeatherJournalTex() {
  const w = 512;
  const h = 640;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const rand = mulberry32(419);

  // Warm cream-taupe pebble leather base
  ctx.fillStyle = '#cbbca8';
  ctx.fillRect(0, 0, w, h);

  // Fine organic leather grain pebbles
  for (let i = 0; i < 4500; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 0.8 + rand() * 1.8;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,248,236,0.08)' : 'rgba(62,48,36,0.07)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft edge burnishing
  const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.25, w * 0.5, h * 0.5, h * 0.65);
  grad.addColorStop(0, 'rgba(255,252,245,0.06)');
  grad.addColorStop(1, 'rgba(56,42,30,0.22)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Perimeter saddle stitching
  ctx.strokeStyle = '#efe6d8';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([7, 5]);
  ctx.strokeRect(26, 26, w - 52, h - 52);
  ctx.setLineDash([]);

  // Blind-debossed inner hairline & celestial compass crest
  ctx.strokeStyle = 'rgba(130,98,62,0.55)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(56, 56, w - 112, h - 112);

  // Gilded star/botanical medallion
  const cx = w * 0.5;
  const cy = h * 0.36;
  ctx.strokeStyle = '#c5a061';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(cx, cy, 52, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 42, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4;
    const len = i % 2 === 0 ? 36 : 22;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
    ctx.stroke();
  }

  ctx.fillStyle = '#5c4632';
  ctx.textAlign = 'center';
  ctx.font = '500 28px Georgia, serif';
  ctx.fillText('FIELD SKETCHES', cx, h * 0.58);
  ctx.fillStyle = '#8b6d4a';
  ctx.font = '400 13px Georgia, serif';
  ctx.fillText('OBSERVATIONS  &  WATERCOLOURS', cx, h * 0.635);

  return toCanvasTex(c, true);
}

/**
 * Watercolor lid enamel mixing tray texture with soft pigment washes.
 */
function createWatercolorLidTex() {
  const w = 256;
  const h = 512;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f5f0e6';
  ctx.fillRect(0, 0, w, h);

  const washes = [
    { y: 12, col: 'rgba(186,144,68,0.28)' },
    { y: 136, col: 'rgba(84,106,72,0.24)' },
    { y: 260, col: 'rgba(42,64,104,0.26)' },
    { y: 384, col: 'rgba(164,86,66,0.22)' },
  ];
  for (const wsh of washes) {
    ctx.strokeStyle = 'rgba(180,170,154,0.65)';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, wsh.y, w - 36, 110);
    const g = ctx.createRadialGradient(w * 0.48, wsh.y + 56, 8, w * 0.5, wsh.y + 56, 68);
    g.addColorStop(0, wsh.col);
    g.addColorStop(1, 'rgba(245,240,230,0)');
    ctx.fillStyle = g;
    ctx.fillRect(20, wsh.y + 2, w - 40, 106);
  }
  return toCanvasTex(c, true);
}

/**
 * Desk 3 Monograph Linen Covers (`CELESTIAL ATLAS` & `BOTANICAL SKETCHES`).
 */
function createMonographCoverTex({ baseHex, inkHex, accentHex, title, subtitle, motif, seed }) {
  const w = 512;
  const h = 640;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  drawLinenPattern(ctx, w, h, baseHex, seed);

  // Subtle edge shading
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.2, w * 0.5, h * 0.5, h * 0.65);
  vig.addColorStop(0, 'rgba(255,252,246,0.05)');
  vig.addColorStop(1, 'rgba(18,14,10,0.18)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // Spine crease
  ctx.fillStyle = 'rgba(16,12,8,0.18)';
  ctx.fillRect(26, 0, 3, h);

  // Editorial border
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.68;
  ctx.strokeRect(42, 42, w - 84, h - 84);
  ctx.globalAlpha = 1;

  // Title
  ctx.fillStyle = inkHex;
  ctx.textAlign = 'center';
  ctx.font = '500 34px Georgia, serif';
  const lines = title.split('\n');
  lines.forEach((line, idx) => {
    ctx.fillText(line, w * 0.5, 130 + idx * 42);
  });

  ctx.fillStyle = accentHex;
  ctx.font = '400 13px -apple-system, Helvetica, sans-serif';
  ctx.fillText(subtitle, w * 0.5, 130 + lines.length * 42 + 10);

  // Central engraving motif
  const cx = w * 0.5;
  const cy = 385;
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 2.2;
  if (motif === 'celestial') {
    ctx.beginPath();
    ctx.arc(cx, cy, 92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, cy, 118, 42, -0.35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, cy, 118, 42, 0.35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.arc(cx, cy, 12, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Botanical fern/olive sprig engraving
    ctx.beginPath();
    ctx.moveTo(cx, cy + 95);
    ctx.quadraticCurveTo(cx - 12, cy, cx + 8, cy - 92);
    ctx.stroke();
    for (let i = -3; i <= 3; i++) {
      const ly = cy + i * 24;
      const side = i % 2 === 0 ? 1 : -1;
      ctx.beginPath();
      ctx.ellipse(cx + side * 28, ly, 26, 10, side * -0.45, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx - side * 24, ly - 10, 22, 9, side * 0.45, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  return toCanvasTex(c, true);
}

/**
 * Gilded Library Book Spine CanvasTexture (shared palette of 14 curated books).
 */
function createBookSpineTex({ baseHex, inkHex, bandHex, title, author, seed }) {
  const w = 128;
  const h = 512;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  drawLinenPattern(ctx, w, h, baseHex, seed);

  // Subtle rounded spine edge shadow
  const sideGrad = ctx.createLinearGradient(0, 0, w, 0);
  sideGrad.addColorStop(0, 'rgba(15,10,6,0.26)');
  sideGrad.addColorStop(0.16, 'rgba(255,250,240,0.06)');
  sideGrad.addColorStop(0.84, 'rgba(255,250,240,0.04)');
  sideGrad.addColorStop(1, 'rgba(15,10,6,0.28)');
  ctx.fillStyle = sideGrad;
  ctx.fillRect(0, 0, w, h);

  // Gilded decorative horizontal spine bands
  ctx.fillStyle = bandHex;
  const bandYs = [38, 50, 102, h - 104, h - 52, h - 40];
  for (const by of bandYs) {
    ctx.fillRect(10, by, w - 20, by === 38 || by === h - 40 ? 4 : 2);
  }

  // Spine vertical serif title
  ctx.save();
  ctx.translate(w * 0.5, h * 0.48);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = inkHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 22px Georgia, "Times New Roman", serif';
  ctx.fillText(title, 0, 0);
  ctx.restore();

  // Small gilded colophon emblem near bottom
  ctx.strokeStyle = bandHex;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(w * 0.5, h - 76, 9, 0, Math.PI * 2);
  ctx.stroke();

  if (author) {
    ctx.fillStyle = inkHex;
    ctx.globalAlpha = 0.72;
    ctx.textAlign = 'center';
    ctx.font = '500 11px Georgia, serif';
    ctx.fillText(author, w * 0.5, 78);
    ctx.globalAlpha = 1;
  }

  return toCanvasTex(c, true);
}

/**
 * Miniature Framed Artworks for Library Shelves:
 * 1) Architectural Sepia Print (Bay 1 Lower)
 * 2) Classical Family Silhouette Portrait (Bay 2 Lower)
 * 3) Misty Golden-Sage Watercolor Landscape (Bay 3 Upper)
 */
function createFramedArtworkTex(kind) {
  const w = 384;
  const h = 480;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');

  // Museum warm cream mat board
  ctx.fillStyle = '#f3ece0';
  ctx.fillRect(0, 0, w, h);

  // Subtle beveled mat opening
  const mx = 48;
  const my = 56;
  const mw = w - 96;
  const mh = h - 112;
  ctx.fillStyle = '#d4c8b6';
  ctx.fillRect(mx - 3, my - 3, mw + 6, mh + 6);

  if (kind === 'sepia_arch') {
    const g = ctx.createLinearGradient(mx, my, mx, my + mh);
    g.addColorStop(0, '#e5d8c2');
    g.addColorStop(0.6, '#c7b398');
    g.addColorStop(1, '#8c775d');
    ctx.fillStyle = g;
    ctx.fillRect(mx, my, mw, mh);

    // Classical colonnade arches in sepia ink
    ctx.fillStyle = '#64523e';
    ctx.fillRect(mx + 22, my + 48, mw - 44, mh - 74);
    ctx.fillStyle = '#dfd0b8';
    for (let i = 0; i < 3; i++) {
      const ax = mx + 44 + i * 74;
      ctx.beginPath();
      ctx.arc(ax + 24, my + 128, 24, Math.PI, 0);
      ctx.lineTo(ax + 48, my + mh - 36);
      ctx.lineTo(ax, my + mh - 36);
      ctx.closePath();
      ctx.fill();
    }
    // Delicate architectural drafting lines
    ctx.strokeStyle = 'rgba(72,54,38,0.65)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(mx + 14, my + 14, mw - 28, mh - 28);
    ctx.fillStyle = '#4f3f2e';
    ctx.fillRect(mx + 16, my + 38, mw - 32, 12);
    ctx.fillRect(mx + 16, my + mh - 36, mw - 32, 14);
  } else if (kind === 'silhouette') {
    const g = ctx.createRadialGradient(w * 0.5, h * 0.48, 12, w * 0.5, h * 0.48, mw * 0.65);
    g.addColorStop(0, '#f4ecde');
    g.addColorStop(1, '#dfd2bc');
    ctx.fillStyle = g;
    ctx.fillRect(mx, my, mw, mh);

    // Gold oval vignette ring
    ctx.strokeStyle = '#bfa06a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.5, mw * 0.36, mh * 0.38, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Two gentle classical cameo silhouettes (parent & child profile)
    ctx.fillStyle = '#383029';
    // Taller figure left-center
    ctx.beginPath();
    ctx.ellipse(w * 0.45, h * 0.41, 24, 30, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(w * 0.44, h * 0.56, 38, 44, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    // Smaller child silhouette beside
    ctx.beginPath();
    ctx.ellipse(w * 0.59, h * 0.46, 18, 22, 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(w * 0.59, h * 0.58, 28, 32, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  } else {
    // Misty golden-sage Tuscan hills watercolor landscape
    const sky = ctx.createLinearGradient(mx, my, mx, my + mh);
    sky.addColorStop(0, '#eadbc2');
    sky.addColorStop(0.45, '#f2e6cf');
    sky.addColorStop(0.68, '#b8bfa8');
    sky.addColorStop(1, '#6f7c61');
    ctx.fillStyle = sky;
    ctx.fillRect(mx, my, mw, mh);

    // Soft glowing sun disc
    const sun = ctx.createRadialGradient(mx + mw * 0.68, my + mh * 0.32, 4, mx + mw * 0.68, my + mh * 0.32, 56);
    sun.addColorStop(0, 'rgba(255,248,224,0.92)');
    sun.addColorStop(1, 'rgba(255,235,190,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(mx, my, mw, mh * 0.6);

    // Layered watercolor hills
    const hills = [
      { y: 0.56, amp: 24, phase: 0.5, col: 'rgba(148,158,136,0.72)' },
      { y: 0.68, amp: 28, phase: 2.2, col: 'rgba(112,126,98,0.82)' },
      { y: 0.80, amp: 22, phase: 4.0, col: 'rgba(84,96,72,0.88)' },
    ];
    for (const hl of hills) {
      ctx.fillStyle = hl.col;
      ctx.beginPath();
      ctx.moveTo(mx, my + mh);
      for (let x = 0; x <= mw; x += 8) {
        const py = my + mh * hl.y + Math.sin((x / mw) * Math.PI * 2 + hl.phase) * hl.amp;
        ctx.lineTo(mx + x, py);
      }
      ctx.lineTo(mx + mw, my + mh);
      ctx.closePath();
      ctx.fill();
    }
    // Delicate cypress tree silhouettes
    ctx.fillStyle = 'rgba(56,66,48,0.85)';
    for (const [tx, ty, th] of [[0.28, 0.72, 48], [0.33, 0.74, 38], [0.74, 0.66, 42]]) {
      ctx.beginPath();
      ctx.ellipse(mx + mw * tx, my + mh * ty - th * 0.5, 5.5, th * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return toCanvasTex(c, true);
}

// ----------------------------------------------------------------------------
// Shared Book Catalog & Builder (14 Villa 512 Curated Hardcovers)
// ----------------------------------------------------------------------------
const BOOK_CATALOG = [
  { baseHex: '#ebe3d6', inkHex: '#3c3126', bandHex: '#bfa16c', title: 'ARCHITECTURE', author: 'VOL. I' },
  { baseHex: '#6f7b68', inkHex: '#efe4cc', bandHex: '#d4b782', title: 'BOTANICA', author: 'ATLAS' },
  { baseHex: '#3a2d24', inkHex: '#e6c993', bandHex: '#c8a366', title: 'STAR ATLAS', author: '1892' },
  { baseHex: '#d9cbb8', inkHex: '#423528', bandHex: '#a88c5d', title: 'CLASSICAL FORM', author: 'IV' },
  { baseHex: '#7c4c30', inkHex: '#f1d9a8', bandHex: '#d5b270', title: 'WORLD MYTHS', author: 'II' },
  { baseHex: '#4e4944', inkHex: '#ede3cf', bandHex: '#c8ad7c', title: 'THE OBSERVATORY', author: 'III' },
  { baseHex: '#cbbba4', inkHex: '#3b3025', bandHex: '#9d8254', title: 'LIGHT & SPACE', author: 'MONOGRAPH' },
  { baseHex: '#e5ddd0', inkHex: '#453b32', bandHex: '#bfa270', title: 'FLORA & FAUNA', author: 'FOLIO' },
  { baseHex: '#5c6656', inkHex: '#f0e5ce', bandHex: '#d2b47c', title: 'NATURAL HISTORY', author: 'V' },
  { baseHex: '#352922', inkHex: '#ebd09a', bandHex: '#cca768', title: 'COSMOS', author: 'EDITION' },
  { baseHex: '#d5c6b2', inkHex: '#3f342a', bandHex: '#aa8e5f', title: 'ATELIER', author: 'STUDIES' },
  { baseHex: '#84563a', inkHex: '#f3dcb0', bandHex: '#d8b674', title: 'RENAISSANCE', author: 'ART' },
  { baseHex: '#57524c', inkHex: '#efe5d2', bandHex: '#cbb07f', title: 'COLOR THEORY', author: 'VI' },
  { baseHex: '#e0d5c3', inkHex: '#3e3328', bandHex: '#b89a67', title: 'VOYAGES', author: 'MAPS' },
];

function createBookMaterialBank(pageMat) {
  return BOOK_CATALOG.map((entry, idx) => {
    const spineTex = createBookSpineTex({ ...entry, seed: 200 + idx * 17 });
    const coverMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(entry.baseHex),
      roughness: 0.78,
      metalness: 0.02,
      envMapIntensity: 0.36,
    });
    const spineMat = new THREE.MeshStandardMaterial({
      map: spineTex,
      roughness: 0.74,
      metalness: 0.04,
      envMapIntensity: 0.42,
    });
    return { coverMat, spineMat, pageMat };
  });
}

/**
 * Builds a realistic upright hardcover book whose local origin is bottom-center (y ∈ [0, h]).
 * Depth runs along X (spine faces +X toward room), height along Y, thickness along Z.
 */
function buildUprightBook(h, d, t, bookMats, sharedUnitBox) {
  const g = new THREE.Group();
  const boardT = Math.min(0.0032, t * 0.14);
  const overhang = 0.0025;

  // Front (-Z) and back (+Z) linen boards
  const leftBoard = new THREE.Mesh(sharedUnitBox, bookMats.coverMat);
  leftBoard.scale.set(d, h, boardT);
  leftBoard.position.set(0, h * 0.5, -(t - boardT) * 0.5);
  g.add(leftBoard);

  const rightBoard = new THREE.Mesh(sharedUnitBox, bookMats.coverMat);
  rightBoard.scale.set(d, h, boardT);
  rightBoard.position.set(0, h * 0.5, (t - boardT) * 0.5);
  g.add(rightBoard);

  // Spine facing +X (BoxGeometry face +X is material index 0)
  const spineThickness = Math.max(0.004, boardT * 1.35);
  const spineMats = [
    bookMats.spineMat,
    bookMats.coverMat,
    bookMats.coverMat,
    bookMats.coverMat,
    bookMats.coverMat,
    bookMats.coverMat,
  ];
  const spine = new THREE.Mesh(sharedUnitBox, spineMats);
  spine.scale.set(spineThickness, h, t);
  spine.position.set(d * 0.5 - spineThickness * 0.5, h * 0.5, 0);
  g.add(spine);

  // Recessed cream page block
  const pageBlock = new THREE.Mesh(sharedUnitBox, bookMats.pageMat);
  pageBlock.scale.set(d - spineThickness - overhang, h - overhang * 2, t - boardT * 2);
  pageBlock.position.set(-spineThickness * 0.5 - overhang * 0.5, h * 0.5, 0);
  g.add(pageBlock);

  return g;
}

/**
 * Builds a horizontal lying hardcover book whose local origin is bottom-center (y ∈ [0, t]).
 * Width along Z, depth along X (spine faces +X toward room!), thickness along Y.
 */
function buildHorizontalBook(widthZ, depthX, thickY, bookMats, sharedUnitBox) {
  const g = new THREE.Group();
  const boardT = Math.min(0.0032, thickY * 0.14);
  const overhang = 0.0025;

  const bottomBoard = new THREE.Mesh(sharedUnitBox, bookMats.coverMat);
  bottomBoard.scale.set(depthX, boardT, widthZ);
  bottomBoard.position.set(0, boardT * 0.5, 0);
  g.add(bottomBoard);

  const topBoard = new THREE.Mesh(sharedUnitBox, bookMats.coverMat);
  topBoard.scale.set(depthX, boardT, widthZ);
  topBoard.position.set(0, thickY - boardT * 0.5, 0);
  g.add(topBoard);

  // Spine facing +X (rotated cleanly so title reads horizontally along spine!)
  const spineX = 0.0045;
  const spine = new THREE.Mesh(sharedUnitBox, bookMats.coverMat);
  spine.scale.set(spineX, thickY, widthZ);
  spine.position.set(depthX * 0.5 - spineX * 0.5, thickY * 0.5, 0);
  g.add(spine);

  // Subtle gilded accent bands along front spine edge
  const pages = new THREE.Mesh(sharedUnitBox, bookMats.pageMat);
  pages.scale.set(depthX - spineX - overhang, thickY - boardT * 2, widthZ - overhang * 2);
  pages.position.set(-spineX * 0.5 - overhang * 0.5, thickY * 0.5, 0);
  g.add(pages);

  return g;
}

/**
 * Chamfered Honed-Marble & Brushed-Brass Architectural L-Bookend.
 * `side`: +1 means marble slab stands on -Z side of foot plate (supporting books on -Z);
 *         -1 means marble slab stands on +Z side (supporting books on +Z).
 */
function buildMarbleBrassBookend(pal, height = 0.135, side = 1, brassOnly = false) {
  const g = new THREE.Group();
  const depthX = 0.102;
  const slabT = brassOnly ? 0.006 : 0.020;

  // Thin brushed-brass base foot plate flush at y = 0
  const footLen = 0.068;
  const foot = new THREE.Mesh(new RoundedBoxGeometry(depthX, 0.004, footLen, 2, 0.001), pal.brass);
  foot.position.set(0, 0.002, side * (footLen * 0.5 - slabT * 0.5));
  g.add(foot);

  if (brassOnly) {
    const vert = new THREE.Mesh(new RoundedBoxGeometry(depthX, height, slabT, 2, 0.0015), pal.brass);
    vert.position.set(0, height * 0.5, 0);
    g.add(vert);
  } else {
    // Chamfered honed marble monolith
    const slab = new THREE.Mesh(new RoundedBoxGeometry(depthX, height, slabT, 3, 0.003), pal.marble);
    slab.position.set(0, height * 0.5 + 0.004, 0);
    g.add(slab);

    // Brushed brass architectural accent inlay & top cap strip
    const brassStrip = new THREE.Mesh(
      new RoundedBoxGeometry(depthX + 0.002, 0.005, slabT + 0.002, 2, 0.001),
      pal.brass
    );
    brassStrip.position.set(0, 0.0065, 0);
    g.add(brassStrip);

    const sideInlay = new THREE.Mesh(
      new RoundedBoxGeometry(0.004, height * 0.72, slabT + 0.002, 2, 0.001),
      pal.brass
    );
    sideInlay.position.set(depthX * 0.5 - 0.001, height * 0.44, 0);
    g.add(sideInlay);
  }

  return g;
}

// ----------------------------------------------------------------------------
// Reusable Sculpted Vessel, Pot, Foliage & Framed Art Builders
// ----------------------------------------------------------------------------

/**
 * Fluted cream porcelain / stoneware pot with brushed champagne-brass rim.
 */
function buildFlutedPot(radius, height, potMat, brassMat, soilMat, flutes = 24) {
  const g = new THREE.Group();

  // Outer fluted cylinder wall
  const segs = flutes * 3;
  const wallGeo = new THREE.CylinderGeometry(radius, radius * 0.86, height, segs, 14, false);
  const pos = wallGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.002) {
      const ang = Math.atan2(z, x);
      // Taper flute depth near very top & bottom rim for crisp lathe finish
      const ny = (y + height * 0.5) / height;
      const env = Math.sin(Math.min(1, Math.max(0, ny)) * Math.PI);
      const fluteOffset = Math.cos(ang * flutes) * (radius * 0.042) * Math.pow(env, 0.55);
      const scale = (r + fluteOffset) / r;
      pos.setX(i, x * scale);
      pos.setZ(i, z * scale);
    }
  }
  wallGeo.computeVertexNormals();
  const body = new THREE.Mesh(wallGeo, potMat);
  body.position.y = height * 0.5;
  g.add(body);

  // Delicate brushed champagne-brass top rim collar
  const rim = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.99, 0.0022, 10, 40), brassMat);
  rim.rotation.x = Math.PI * 0.5;
  rim.position.y = height - 0.0015;
  g.add(rim);

  // Subtle brass foot ring
  const footRing = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.855, 0.0018, 8, 36), brassMat);
  footRing.rotation.x = Math.PI * 0.5;
  footRing.position.y = 0.002;
  g.add(footRing);

  // Dark soil mound recessed slightly inside rim
  const soilDisk = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.90, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.45),
    soilMat
  );
  soilDisk.scale.set(1, 0.22, 1);
  soilDisk.position.y = height - 0.009;
  g.add(soilDisk);

  return g;
}

/**
 * Custom curved fleshy Echeveria succulent leaf geometry (origin at base, grows along +Y/+Z).
 */
function createSucculentLeafGeo(len = 0.028, width = 0.015, thickness = 0.0045) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(width * 0.55, len * 0.25, width * 0.62, len * 0.72, 0, len);
  shape.bezierCurveTo(-width * 0.62, len * 0.72, -width * 0.55, len * 0.25, 0, 0);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.35,
    bevelSize: width * 0.12,
    bevelSegments: 2,
    curveSegments: 8,
  });
  // Center thickness & curve the leaf gracefully inward like a real rosette petal
  geo.translate(0, 0, -thickness * 0.5);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = Math.max(0, y / len);
    // Gentle spoon-like inward cup + upward curl near tip
    const cupZ = -Math.pow(t, 1.8) * len * 0.26 + (x * x) * 14.0;
    pos.setZ(i, z + cupZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted heart-shaped trailing pothos/ivy leaf geometry (origin at petiole base).
 */
function createHeartLeafGeo(len = 0.026, width = 0.020) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(width * 0.75, len * 0.12, width * 0.68, len * 0.65, 0, len);
  shape.bezierCurveTo(-width * 0.68, len * 0.65, -width * 0.75, len * 0.12, 0, 0);
  const geo = new THREE.ShapeGeometry(shape, 7);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = y / len;
    const arch = Math.sin(t * Math.PI) * 0.0028 - Math.abs(x) * 0.16;
    pos.setZ(i, arch);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a cascading trailing plant pot positioned on an upper shelf (Y = 2.074).
 * Stems rise cleanly above pot rim, arch FORWARD past shelf front edge (X = 0.245)
 * while still above Y = 2.074, and then cascade gracefully downward with zero clipping!
 */
function buildTrailingShelfPlant({
  pal,
  potMat,
  potRadius = 0.042,
  potHeight = 0.075,
  potX = 0.168,
  variant = 'pothos',
  seed = 901,
}) {
  const g = new THREE.Group();
  const rand = mulberry32(seed);

  // Fluted pot grounded at y = 0
  const pot = buildFlutedPot(potRadius, potHeight, potMat, pal.brass, pal.soil, 20);
  g.add(pot);

  // Distance from pot center (potX) to clear shelf front edge (X = 0.245 + 0.010 safety)
  const edgeClearX = Math.max(0.088, 0.256 - potX);
  const soilY = potHeight - 0.004;

  const heartGeo = variant === 'pothos' ? createHeartLeafGeo(0.026, 0.020) : null;
  const beadGeo = variant === 'succulent' ? new THREE.SphereGeometry(0.0058, 9, 8) : null;
  if (beadGeo) beadGeo.scale(0.85, 1.32, 0.85);

  // Lush crown leaves around pot top
  const crownCount = variant === 'pothos' ? 14 : 18;
  for (let i = 0; i < crownCount; i++) {
    const ang = (i / crownCount) * Math.PI * 2 + rand() * 0.3;
    const rad = potRadius * (0.28 + rand() * 0.45);
    const leafMat = i % 2 === 0 ? pal.foliage : pal.sageLeaf;
    if (variant === 'pothos') {
      const leaf = new THREE.Mesh(heartGeo, leafMat);
      leaf.position.set(Math.cos(ang) * rad, soilY + 0.008 + rand() * 0.015, Math.sin(ang) * rad);
      leaf.rotation.set(0.75 + rand() * 0.45, -ang + Math.PI * 0.5, (rand() - 0.5) * 0.35);
      const sc = 0.82 + rand() * 0.38;
      leaf.scale.setScalar(sc);
      g.add(leaf);
    } else {
      const bead = new THREE.Mesh(beadGeo, i % 2 === 0 ? pal.succulentLeaf : pal.succulentTip);
      bead.position.set(Math.cos(ang) * rad, soilY + 0.007 + rand() * 0.012, Math.sin(ang) * rad);
      bead.rotation.set((rand() - 0.5) * 0.9, rand() * Math.PI, (rand() - 0.5) * 0.9);
      bead.scale.setScalar(0.95 + rand() * 0.4);
      g.add(bead);
    }
  }

  // 4 cascading trailing vines arching smoothly OVER shelf front edge (+X) & draping ~13-14.5 cm down
  const vineDefs = [
    { zOff: -0.028, drop: 0.142, swayZ: -0.018, outExtra: 0.010 },
    { zOff: -0.006, drop: 0.118, swayZ: 0.010, outExtra: 0.018 },
    { zOff: 0.014, drop: 0.148, swayZ: 0.016, outExtra: 0.008 },
    { zOff: 0.032, drop: 0.098, swayZ: 0.026, outExtra: 0.014 },
  ];

  for (let v = 0; v < vineDefs.length; v++) {
    const vd = vineDefs[v];
    // Trajectory stays STRICTLY above y = 0.006 until x >= edgeClearX!
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(potRadius * 0.35, soilY + 0.002, vd.zOff * 0.5),
      new THREE.Vector3(potRadius * 0.96, potHeight + 0.010, vd.zOff * 0.85),
      new THREE.Vector3(edgeClearX * 0.72, 0.032, vd.zOff),
      new THREE.Vector3(edgeClearX + 0.004, 0.005, vd.zOff + vd.swayZ * 0.35),
      new THREE.Vector3(edgeClearX + vd.outExtra, -vd.drop * 0.48, vd.zOff + vd.swayZ * 0.75),
      new THREE.Vector3(edgeClearX + vd.outExtra * 0.6, -vd.drop, vd.zOff + vd.swayZ),
    ]);

    const stemGeo = new THREE.TubeGeometry(curve, 22, 0.0014, 5, false);
    const stem = new THREE.Mesh(stemGeo, pal.stemMat);
    g.add(stem);

    const leafCount = variant === 'pothos' ? 10 : 14;
    for (let k = 1; k <= leafCount; k++) {
      const t = 0.18 + (k / (leafCount + 0.5)) * 0.82;
      const pt = curve.getPoint(t);
      const tan = curve.getTangent(t);
      const side = k % 2 === 0 ? 1 : -1;

      if (variant === 'pothos') {
        const leaf = new THREE.Mesh(heartGeo, k % 3 === 0 ? pal.sageLeaf : pal.foliage);
        leaf.position.copy(pt);
        leaf.position.z += side * 0.004;
        leaf.position.x += 0.003;
        // Orient leaves cascading outward toward the viewer (+X)
        const pitch = Math.atan2(-tan.y, Math.max(0.05, tan.x));
        leaf.rotation.set(
          Math.PI * 0.5 + pitch * 0.4 + (rand() - 0.5) * 0.35,
          Math.PI * 0.5 + side * 0.48,
          side * 0.35
        );
        const sc = 0.92 - t * 0.32;
        leaf.scale.setScalar(sc);
        g.add(leaf);
      } else {
        // Plump burro's-tail / string-of-pearls sage succulent beads paired along stem
        for (const s of [-1, 1]) {
          const bead = new THREE.Mesh(beadGeo, (k + s) % 2 === 0 ? pal.succulentLeaf : pal.succulentTip);
          bead.position.copy(pt);
          bead.position.z += s * 0.0052;
          bead.position.x += 0.0025;
          bead.rotation.set(0.4 * s, 0.3, -0.55);
          bead.scale.setScalar(1.0 - t * 0.28);
          g.add(bead);
        }
      }
    }
  }

  return g;
}

/**
 * Framed Miniature Artwork in Chamfered Champagne-Brass Easel Frame.
 * Front faces +X toward room, tilted gently backward (top leans -X by `tiltRad`).
 * Bottom front edge rests flush on y = 0.
 */
function buildBrassEaselFrame({ width, height, kind, pal, tiltRad = 0.16 }) {
  const g = new THREE.Group();
  const frameDepth = 0.012;
  const barW = 0.0075;

  const frameGrp = new THREE.Group();

  // 4 mitered-look champagne-brass bars
  const topBar = new THREE.Mesh(new RoundedBoxGeometry(frameDepth, barW, width, 2, 0.0015), pal.brass);
  topBar.position.set(0, height - barW * 0.5, 0);
  frameGrp.add(topBar);

  const botBar = new THREE.Mesh(new RoundedBoxGeometry(frameDepth, barW, width, 2, 0.0015), pal.brass);
  botBar.position.set(0, barW * 0.5, 0);
  frameGrp.add(botBar);

  const leftBar = new THREE.Mesh(new RoundedBoxGeometry(frameDepth, height, barW, 2, 0.0015), pal.brass);
  leftBar.position.set(0, height * 0.5, -(width - barW) * 0.5);
  frameGrp.add(leftBar);

  const rightBar = new THREE.Mesh(new RoundedBoxGeometry(frameDepth, height, barW, 2, 0.0015), pal.brass);
  rightBar.position.set(0, height * 0.5, (width - barW) * 0.5);
  frameGrp.add(rightBar);

  // Artwork canvas plane facing +X
  const artTex = createFramedArtworkTex(kind);
  const artMat = new THREE.MeshStandardMaterial({
    map: artTex,
    roughness: 0.72,
    metalness: 0.0,
  });
  const artMesh = new THREE.Mesh(new THREE.PlaneGeometry(width - barW * 1.8, height - barW * 1.8), artMat);
  artMesh.rotation.y = Math.PI * 0.5;
  artMesh.position.set(0.0012, height * 0.5, 0);
  frameGrp.add(artMesh);

  // Subtle protective glass glazing
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(width - barW * 1.8, height - barW * 1.8), pal.frameGlass);
  glass.rotation.y = Math.PI * 0.5;
  glass.position.set(0.0038, height * 0.5, 0);
  frameGrp.add(glass);

  // Velvet/walnut backing board
  const back = new THREE.Mesh(
    new THREE.BoxGeometry(0.003, height - barW * 1.6, width - barW * 1.6),
    pal.walnutDark
  );
  back.position.set(-0.003, height * 0.5, 0);
  frameGrp.add(back);

  // Tilt top back toward -X (rotate around +Z by +tiltRad)
  frameGrp.rotation.z = tiltRad;
  // Lift slightly so front-bottom brass edge sits flush at y = 0
  frameGrp.position.y = Math.sin(tiltRad) * (frameDepth * 0.5);
  g.add(frameGrp);

  // Slender brass rear easel leg touching y = 0 cleanly
  const legLen = height * 0.62;
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, legLen, 8), pal.brass);
  const hingeY = height * 0.56 * Math.cos(tiltRad);
  const hingeX = -height * 0.56 * Math.sin(tiltRad) - 0.005;
  const footX = hingeX - 0.036;
  const dx = footX - hingeX;
  const dy = 0 - hingeY;
  const actualLen = Math.hypot(dx, dy);
  leg.scale.y = actualLen / legLen;
  leg.position.set((hingeX + footX) * 0.5, hingeY * 0.5, 0);
  leg.rotation.z = Math.atan2(dx, -dy);
  g.add(leg);

  return g;
}

// ============================================================================
// PART A — DESK 3 DESKTOP CURATION (Artist / Astronomer, Z3 = 4.000 m)
// ============================================================================

/**
 * 1. Sleek Open Ultrabook Laptop (Warm Champagne-Gold / Matte Charcoal Chassis)
 * Local orientation: screen faces +Z, hinge at -Z, width along X, depth along Z.
 * Rotated by `Math.PI * 0.5 - 0.12` so screen faces the chair on +X/+Z.
 */
function buildDesk3Ultrabook(pal) {
  const g = new THREE.Group();
  g.name = 'desk3_ultrabook_laptop';

  const W = 0.282;
  const D = 0.194;
  const baseH = 0.0078;
  const footH = 0.0014;

  const aluShellMat = new THREE.MeshStandardMaterial({
    color: 0xd6c2a2, // Warm champagne-gold anodized aluminum
    metalness: 0.84,
    roughness: 0.26,
    envMapIntensity: 1.35,
  });

  const charcoalDeckMat = new THREE.MeshStandardMaterial({
    color: 0x262629,
    metalness: 0.35,
    roughness: 0.52,
    envMapIntensity: 0.65,
  });

  const keycapMat = new THREE.MeshStandardMaterial({
    color: 0x1b1c1f,
    metalness: 0.12,
    roughness: 0.44,
    envMapIntensity: 0.45,
  });

  const trackpadMat = new THREE.MeshPhysicalMaterial({
    color: 0x323030,
    metalness: 0.22,
    roughness: 0.22,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18,
    envMapIntensity: 0.85,
  });

  // 4 low-profile dark rubber feet grounded flush at y = 0
  const footGeo = new THREE.CylinderGeometry(0.0055, 0.006, footH, 12);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const f = new THREE.Mesh(footGeo, keycapMat);
      f.position.set(sx * (W * 0.42), footH * 0.5, sz * (D * 0.41));
      g.add(f);
    }
  }

  // Chamfered aluminum unibody lower chassis
  const baseMesh = new THREE.Mesh(
    new RoundedBoxGeometry(W, baseH, D, 3, 0.0024),
    aluShellMat
  );
  baseMesh.position.y = footH + baseH * 0.5;
  g.add(baseMesh);

  const deckY = footH + baseH;

  // Recessed matte charcoal keyboard deck well
  const kbWellW = W * 0.86;
  const kbWellD = D * 0.47;
  const kbWellZ = -D * 0.14;
  const kbWell = new THREE.Mesh(
    new RoundedBoxGeometry(kbWellW, 0.0014, kbWellD, 2, 0.0006),
    charcoalDeckMat
  );
  kbWell.position.set(0, deckY - 0.0002, kbWellZ);
  g.add(kbWell);

  // Instanced low-profile sculpted keycaps (5 rows × 13 cols)
  const keyGeo = new THREE.BoxGeometry(1, 1, 1);
  const rows = 5;
  const cols = 13;
  const keyInst = new THREE.InstancedMesh(keyGeo, keycapMat, rows * cols);
  const dummy = new THREE.Object3D();
  const cellW = (kbWellW - 0.012) / cols;
  const cellD = (kbWellD - 0.010) / rows;
  let kIdx = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let kw = cellW * 0.84;
      let kx = -(kbWellW - 0.012) * 0.5 + (c + 0.5) * cellW;
      // Wide spacebar in center of bottom row
      if (r === rows - 1 && c >= 4 && c <= 8) {
        if (c === 6) {
          kw = cellW * 4.75;
        } else {
          dummy.scale.set(0.0001, 0.0001, 0.0001);
          dummy.position.set(0, -1, 0);
          dummy.updateMatrix();
          keyInst.setMatrixAt(kIdx++, dummy.matrix);
          continue;
        }
      }
      const kz = kbWellZ - (kbWellD - 0.010) * 0.5 + (r + 0.5) * cellD;
      dummy.position.set(kx, deckY + 0.0009, kz);
      dummy.scale.set(kw, 0.0014, cellD * 0.82);
      dummy.updateMatrix();
      keyInst.setMatrixAt(kIdx++, dummy.matrix);
    }
  }
  keyInst.instanceMatrix.needsUpdate = true;
  g.add(keyInst);

  // Subtle side speaker grille micro-bars
  for (const sx of [-1, 1]) {
    const spk = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.0006, kbWellD * 0.85), charcoalDeckMat);
    spk.position.set(sx * (W * 0.462), deckY + 0.0001, kbWellZ);
    g.add(spk);
  }

  // Recessed precision glass trackpad
  const tp = new THREE.Mesh(
    new RoundedBoxGeometry(W * 0.36, 0.0008, D * 0.29, 2, 0.0004),
    trackpadMat
  );
  tp.position.set(0, deckY + 0.00015, D * 0.27);
  g.add(tp);

  // Front anodized thumb-scoop recess
  const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.0022, 0.004), charcoalDeckMat);
  scoop.position.set(0, deckY - 0.001, D * 0.495);
  g.add(scoop);

  // Rear clutch hinge barrel
  const hingeZ = -D * 0.475;
  const hingeY = deckY + 0.0012;
  const hinge = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0036, 0.0036, W * 0.72, 14),
    charcoalDeckMat
  );
  hinge.rotation.z = Math.PI * 0.5;
  hinge.position.set(0, hingeY, hingeZ);
  g.add(hinge);

  // Open thin-bezel aluminum screen lid angled at 106° (-16° back from vertical)
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, hingeY, hingeZ);
  lidPivot.rotation.x = -16 * (Math.PI / 180);

  const lidH = 0.186;
  const lidT = 0.0042;
  const lidShell = new THREE.Mesh(
    new RoundedBoxGeometry(W, lidH, lidT, 3, 0.0018),
    aluShellMat
  );
  lidShell.position.set(0, lidH * 0.5, 0);
  lidPivot.add(lidShell);

  // Matte black thin glass bezel
  const bezel = new THREE.Mesh(
    new THREE.PlaneGeometry(W - 0.006, lidH - 0.006),
    charcoalDeckMat
  );
  bezel.position.set(0, lidH * 0.5, lidT * 0.5 + 0.0003);
  lidPivot.add(bezel);

  // Glowing Astronomy Study Plate LCD display (emissiveIntensity: 0.42)
  const screenTex = createAstronomyScreenTex();
  const screenMat = new THREE.MeshStandardMaterial({
    map: screenTex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: screenTex,
    emissiveIntensity: 0.42,
    roughness: 0.12,
    metalness: 0.04,
    envMapIntensity: 0.85,
  });
  const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(W - 0.015, lidH - 0.018),
    screenMat
  );
  screenMesh.position.set(0, lidH * 0.5 + 0.0015, lidT * 0.5 + 0.0007);
  lidPivot.add(screenMesh);

  // Tiny webcam lens dot at top bezel center
  const camDot = new THREE.Mesh(new THREE.CircleGeometry(0.0016, 12), pal.darkBronze);
  camDot.position.set(0, lidH - 0.005, lidT * 0.5 + 0.0008);
  lidPivot.add(camDot);

  // Subtle champagne-brass circular logo emblem on rear aluminum lid back
  const rearBadge = new THREE.Mesh(new THREE.CircleGeometry(0.013, 24), pal.brass);
  rearBadge.rotation.y = Math.PI;
  rearBadge.position.set(0, lidH * 0.54, -(lidT * 0.5 + 0.0003));
  lidPivot.add(rearBadge);

  g.add(lidPivot);
  return g;
}

/**
 * 2. Leather-Bound Art Journal + Open Brass/Enamel 8-Well Watercolor Travel Palette + 2 Sable Brushes
 */
function buildDesk3ArtJournalAndPalette(pal) {
  const g = new THREE.Group();
  g.name = 'desk3_journal_watercolor_set';

  // --- A) Stitched Cream/Taupe Leather-Bound Art Journal ---
  const jGrp = new THREE.Group();
  jGrp.position.set(-0.016, 0, -0.022);

  const jW = 0.134; // X
  const jH = 0.016; // Y
  const jD = 0.176; // Z
  const coverT = 0.0028;

  const leatherTex = createLeatherJournalTex();
  const leatherTopMat = new THREE.MeshStandardMaterial({
    map: leatherTex,
    roughness: 0.72,
    metalness: 0.02,
    envMapIntensity: 0.35,
  });
  const leatherEdgeMat = new THREE.MeshStandardMaterial({
    color: 0xc5b59f,
    roughness: 0.76,
    metalness: 0.02,
  });

  // Bottom leather cover
  const botCov = new THREE.Mesh(new RoundedBoxGeometry(jW, coverT, jD, 2, 0.001), leatherEdgeMat);
  botCov.position.y = coverT * 0.5;
  jGrp.add(botCov);

  // Cream watercolor paper page block
  const pages = new THREE.Mesh(
    new THREE.BoxGeometry(jW - 0.007, jH - coverT * 2, jD - 0.007),
    pal.pageMat
  );
  pages.position.set(0.0015, jH * 0.5, 0);
  jGrp.add(pages);

  // Top stitched & embossed cover (CanvasTexture on +Y face)
  const topMats = [
    leatherEdgeMat,
    leatherEdgeMat,
    leatherTopMat,
    leatherEdgeMat,
    leatherEdgeMat,
    leatherEdgeMat,
  ];
  const topCov = new THREE.Mesh(new THREE.BoxGeometry(jW, coverT, jD), topMats);
  topCov.position.y = jH - coverT * 0.5;
  jGrp.add(topCov);

  // Rounded leather spine on -X edge
  const spine = new THREE.Mesh(
    new THREE.CylinderGeometry(jH * 0.5, jH * 0.5, jD, 14, 1, false, Math.PI, Math.PI),
    leatherEdgeMat
  );
  spine.rotation.x = Math.PI * 0.5;
  spine.position.set(-jW * 0.5, jH * 0.5, 0);
  jGrp.add(spine);

  // Leather wrap clasp strap + brushed champagne-brass clasp stud on +X edge
  const strap = new THREE.Mesh(
    new RoundedBoxGeometry(0.036, jH + 0.003, 0.022, 2, 0.0012),
    leatherEdgeMat
  );
  strap.position.set(jW * 0.5 - 0.015, jH * 0.5 + 0.0005, 0.002);
  jGrp.add(strap);

  const claspPlate = new THREE.Mesh(
    new RoundedBoxGeometry(0.014, 0.0025, 0.016, 2, 0.0008),
    pal.brass
  );
  claspPlate.position.set(jW * 0.5 - 0.024, jH + 0.0022, 0.002);
  jGrp.add(claspPlate);

  const claspStud = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0032, 0.002, 14), pal.brass);
  claspStud.position.set(jW * 0.5 - 0.024, jH + 0.0038, 0.002);
  jGrp.add(claspStud);

  // Olive-gold silk bookmark ribbon peeking from bottom edge (+Z)
  const ribbonMat = new THREE.MeshStandardMaterial({ color: 0x7b7857, roughness: 0.62 });
  const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.0008, 0.026), ribbonMat);
  ribbon.position.set(0.012, 0.001, jD * 0.5 + 0.010);
  ribbon.rotation.y = 0.22;
  jGrp.add(ribbon);

  g.add(jGrp);

  // --- B) Open Brass & Enamel 8-Well Watercolor Travel Palette ---
  const pGrp = new THREE.Group();
  pGrp.position.set(0.022, 0, 0.114);
  pGrp.rotation.y = -0.18;

  const tinX = 0.052;
  const tinY = 0.0105;
  const tinZ = 0.094;

  // Lower brass travel tin box
  const tinBase = new THREE.Mesh(new RoundedBoxGeometry(tinX, tinY, tinZ, 2, 0.0018), pal.brassSatin);
  tinBase.position.y = tinY * 0.5;
  pGrp.add(tinBase);

  // Cream porcelain-enamel insert tray
  const enamelMat = new THREE.MeshPhysicalMaterial({
    color: 0xf6f2ea,
    roughness: 0.20,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
  });
  const tray = new THREE.Mesh(new THREE.BoxGeometry(tinX - 0.005, 0.002, tinZ - 0.005), enamelMat);
  tray.position.y = tinY - 0.0004;
  pGrp.add(tray);

  // 8 Recessed watercolor pigment half-pans (2 rows × 4 cols)
  const pigments = [
    0xa86a32, // Raw Sienna
    0xc99a44, // Warm Ochre
    0x586b4a, // Olive Sage
    0x4a3123, // Burnt Umber
    0x273a5a, // Celestial Indigo
    0xa55744, // Venetian Terracotta
    0x464d56, // Payne's Grey
    0xbda058, // Antique Gold
  ];
  const panW = 0.0175;
  const panL = 0.0185;
  const panRimGeo = new THREE.BoxGeometry(panW + 0.002, 0.0034, panL + 0.002);
  const panColGeo = new THREE.BoxGeometry(panW - 0.0015, 0.0026, panL - 0.0015);
  for (let i = 0; i < 8; i++) {
    const r = Math.floor(i / 4);
    const col = i % 4;
    const px = (r === 0 ? -1 : 1) * 0.0112;
    const pz = -tinZ * 0.5 + 0.0145 + col * 0.0215;

    const panCup = new THREE.Mesh(panRimGeo, enamelMat);
    panCup.position.set(px, tinY + 0.0012, pz);
    pGrp.add(panCup);

    const pigMat = new THREE.MeshStandardMaterial({
      color: pigments[i],
      roughness: 0.86,
      metalness: 0.0,
    });
    const pig = new THREE.Mesh(panColGeo, pigMat);
    pig.position.set(px, tinY + 0.0019, pz);
    pGrp.add(pig);
  }

  // Hinged brass & enamel mixing lid opened at 114° (tilted back toward -X)
  const lidPivot = new THREE.Group();
  lidPivot.position.set(-tinX * 0.5, tinY, 0);
  lidPivot.rotation.z = 114 * (Math.PI / 180);

  const lidOuter = new THREE.Mesh(new RoundedBoxGeometry(tinX, 0.0036, tinZ, 2, 0.001), pal.brassSatin);
  lidOuter.position.set(tinX * 0.5, 0.0018, 0);
  lidPivot.add(lidOuter);

  const lidWashMat = new THREE.MeshPhysicalMaterial({
    map: createWatercolorLidTex(),
    roughness: 0.22,
    clearcoat: 0.62,
  });
  const lidInner = new THREE.Mesh(new THREE.PlaneGeometry(tinX - 0.005, tinZ - 0.005), lidWashMat);
  lidInner.rotation.x = Math.PI * 0.5;
  lidInner.position.set(tinX * 0.5, -0.0002, 0);
  lidPivot.add(lidInner);

  pGrp.add(lidPivot);
  g.add(pGrp);

  // --- C) 2 Tapered Walnut-Handle Sable Artist Brushes resting neatly beside palette ---
  const buildSingleLyingBrush = (length, tipColorHex) => {
    const bg = new THREE.Group();
    const hLen = length * 0.72;
    const fLen = length * 0.14;
    const bLen = length * 0.14;

    // Tapered walnut handle along +Z
    const handlePts = [
      new THREE.Vector2(0.0008, 0),
      new THREE.Vector2(0.0022, hLen * 0.35),
      new THREE.Vector2(0.0034, hLen * 0.85),
      new THREE.Vector2(0.0031, hLen),
    ];
    const handleGeo = new THREE.LatheGeometry(handlePts, 12);
    handleGeo.rotateX(Math.PI * 0.5);
    const handle = new THREE.Mesh(handleGeo, pal.walnutDark);
    bg.add(handle);

    // Crimped champagne-brass ferrule
    const ferrule = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0028, 0.0031, fLen, 12),
      pal.brass
    );
    ferrule.rotation.x = Math.PI * 0.5;
    ferrule.position.z = hLen + fLen * 0.5;
    bg.add(ferrule);

    // Sculpted sable bristle teardrop tip
    const tipPts = [
      new THREE.Vector2(0.0026, 0),
      new THREE.Vector2(0.0028, bLen * 0.32),
      new THREE.Vector2(0.0014, bLen * 0.75),
      new THREE.Vector2(0.0001, bLen),
    ];
    const tipGeo = new THREE.LatheGeometry(tipPts, 10);
    tipGeo.rotateX(Math.PI * 0.5);
    const tipMat = new THREE.MeshStandardMaterial({ color: tipColorHex, roughness: 0.76 });
    const tip = new THREE.Mesh(tipGeo, tipMat);
    tip.position.z = hLen + fLen;
    bg.add(tip);

    return bg;
  };

  const brush1 = buildSingleLyingBrush(0.156, 0x263248); // Indigo-dipped sable tip
  brush1.position.set(0.068, 0.0035, -0.055);
  brush1.rotation.y = 0.06;
  g.add(brush1);

  const brush2 = buildSingleLyingBrush(0.142, 0x5c4328); // Ochre-dipped sable tip
  brush2.position.set(0.080, 0.0035, -0.032);
  brush2.rotation.y = -0.09;
  g.add(brush2);

  return g;
}

/**
 * 3. Ribbed Ceramic Brush & Colored-Pencil Crock holding 9 brushes & pastel pencils
 */
function buildDesk3CeramicCrock(pal) {
  const g = new THREE.Group();
  g.name = 'desk3_ceramic_brush_crock';

  const crockH = 0.112;
  // Lathe-turned hollow matte ivory ceramic crock with tactile horizontal ribs
  const pts = [
    new THREE.Vector2(0.000, 0.000),
    new THREE.Vector2(0.032, 0.000),
    new THREE.Vector2(0.034, 0.006),
  ];
  const ribSteps = 22;
  for (let i = 0; i <= ribSteps; i++) {
    const t = i / ribSteps;
    const y = 0.008 + t * (crockH - 0.014);
    const belly = Math.sin(t * Math.PI) * 0.0055;
    const rib = Math.sin(t * Math.PI * 16) * 0.0012;
    const r = 0.0355 + belly + rib;
    pts.push(new THREE.Vector2(r, y));
  }
  // Rounded ceramic lip and deep hollow interior down to inner floor
  pts.push(new THREE.Vector2(0.0362, crockH));
  pts.push(new THREE.Vector2(0.0315, crockH));
  pts.push(new THREE.Vector2(0.0305, crockH - 0.008));
  pts.push(new THREE.Vector2(0.0285, 0.016));
  pts.push(new THREE.Vector2(0.000, 0.016));

  const crockGeo = new THREE.LatheGeometry(pts, 36);
  const crock = new THREE.Mesh(crockGeo, pal.ivoryCeramic);
  g.add(crock);

  // 9 Artist Brushes (4) & Pastel Colored Pencils (5) fanning organically upward
  const cedarMat = new THREE.MeshStandardMaterial({ color: 0xc9a57c, roughness: 0.78 });
  const pastelColors = [
    0x6e8468, // Sage green
    0xc89b52, // Warm ochre
    0xb56754, // Terracotta
    0x43577a, // Celestial indigo
    0xbe8d84, // Dusty rose clay
  ];

  const items = [
    { type: 'brush', ang: 0.25, tilt: 0.14, len: 0.205, col: 0x3b2a20, tip: 0x26201c },
    { type: 'pencil', ang: 0.95, tilt: 0.16, len: 0.172, col: pastelColors[0] },
    { type: 'brush', ang: 1.65, tilt: 0.13, len: 0.194, col: 0x523928, tip: 0x2d3a50 },
    { type: 'pencil', ang: 2.35, tilt: 0.17, len: 0.162, col: pastelColors[1] },
    { type: 'pencil', ang: 3.05, tilt: 0.15, len: 0.178, col: pastelColors[2] },
    { type: 'brush', ang: 3.78, tilt: 0.14, len: 0.188, col: 0x2e2520, tip: 0x5b4430 },
    { type: 'pencil', ang: 4.52, tilt: 0.16, len: 0.168, col: pastelColors[3] },
    { type: 'brush', ang: 5.25, tilt: 0.12, len: 0.212, col: 0x624531, tip: 0x342a22 },
    { type: 'pencil', ang: 5.88, tilt: 0.15, len: 0.158, col: pastelColors[4] },
  ];

  for (const it of items) {
    const holder = new THREE.Group();
    // Rest base on interior floor (y = 0.017), leaning outward cleanly against inner lip (r <= 0.028)
    const baseR = 0.008;
    holder.position.set(-Math.cos(it.ang) * baseR, 0.017, -Math.sin(it.ang) * baseR);
    holder.rotation.order = 'YXZ';
    holder.rotation.y = -it.ang;
    holder.rotation.z = -it.tilt;

    if (it.type === 'brush') {
      const hLen = it.len * 0.76;
      const fLen = it.len * 0.12;
      const tLen = it.len * 0.12;
      const hMat = new THREE.MeshStandardMaterial({ color: it.col, roughness: 0.42 });
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0034, 0.0018, hLen, 10), hMat);
      shaft.position.y = hLen * 0.5;
      holder.add(shaft);

      const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0034, fLen, 10), pal.brass);
      ferrule.position.y = hLen + fLen * 0.5;
      holder.add(ferrule);

      const bristle = new THREE.Mesh(
        new THREE.ConeGeometry(0.0033, tLen, 10),
        new THREE.MeshStandardMaterial({ color: it.tip, roughness: 0.80 })
      );
      bristle.position.y = hLen + fLen + tLen * 0.5;
      holder.add(bristle);
    } else {
      const bodyLen = it.len - 0.018;
      const pMat = new THREE.MeshStandardMaterial({ color: it.col, roughness: 0.52 });
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0036, 0.0036, bodyLen, 6), pMat);
      shaft.position.y = bodyLen * 0.5;
      holder.add(shaft);

      const woodCone = new THREE.Mesh(new THREE.ConeGeometry(0.0036, 0.013, 6), cedarMat);
      woodCone.position.y = bodyLen + 0.0065;
      holder.add(woodCone);

      const leadTip = new THREE.Mesh(new THREE.ConeGeometry(0.0012, 0.005, 6), pMat);
      leadTip.position.y = bodyLen + 0.0155;
      holder.add(leadTip);
    }

    g.add(holder);
  }

  return g;
}

/**
 * 4. Stack of 2 Linen-Bound Art Monographs (`CELESTIAL ATLAS` & `BOTANICAL SKETCHES`)
 *    topped by a Sculpted Champagne-Brass & Walnut-Handle Optical Magnifying Glass
 */
function buildDesk3MonographsAndMagnifier(pal) {
  const g = new THREE.Group();
  g.name = 'desk3_monographs_and_magnifier';

  const buildDetailedMonograph = ({ wX, hY, dZ, coverTex, edgeHex }) => {
    const bg = new THREE.Group();
    const bT = 0.003;
    const edgeMat = new THREE.MeshStandardMaterial({ color: edgeHex, roughness: 0.78 });
    const topMat = new THREE.MeshStandardMaterial({ map: coverTex, roughness: 0.76 });

    const bot = new THREE.Mesh(new THREE.BoxGeometry(wX, bT, dZ), edgeMat);
    bot.position.y = bT * 0.5;
    bg.add(bot);

    const pages = new THREE.Mesh(new THREE.BoxGeometry(wX - 0.007, hY - bT * 2, dZ - 0.007), pal.pageMat);
    pages.position.set(0.001, hY * 0.5, 0);
    bg.add(pages);

    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.0045, hY, dZ), edgeMat);
    spine.position.set(-wX * 0.5 + 0.00225, hY * 0.5, 0);
    bg.add(spine);

    const top = new THREE.Mesh(new THREE.BoxGeometry(wX, bT, dZ), [
      edgeMat,
      edgeMat,
      topMat,
      edgeMat,
      edgeMat,
      edgeMat,
    ]);
    top.position.y = hY - bT * 0.5;
    bg.add(top);

    return bg;
  };

  // Bottom monograph: CELESTIAL ATLAS (minX stays cleanly clear of Telescope!)
  const celTex = createMonographCoverTex({
    baseHex: '#352c25',
    inkHex: '#ebd29f',
    accentHex: '#cfa968',
    title: 'CELESTIAL\nATLAS',
    subtitle: 'OBSERVATORY PLATES  ·  VOL. II',
    motif: 'celestial',
    seed: 611,
  });
  const book1 = buildDetailedMonograph({
    wX: 0.140,
    hY: 0.021,
    dZ: 0.178,
    coverTex: celTex,
    edgeHex: 0x352c25,
  });
  g.add(book1);

  // Top monograph: BOTANICAL SKETCHES (rotated gently)
  const botTex = createMonographCoverTex({
    baseHex: '#e3dacb',
    inkHex: '#3f4739',
    accentHex: '#68765e',
    title: 'BOTANICAL\nSKETCHES',
    subtitle: 'FLORA  &  HERBARIUM STUDIES',
    motif: 'botanical',
    seed: 617,
  });
  const book2 = buildDetailedMonograph({
    wX: 0.124,
    hY: 0.018,
    dZ: 0.160,
    coverTex: botTex,
    edgeHex: 0xd9cebc,
  });
  book2.position.set(0.002, 0.021, -0.003);
  book2.rotation.y = 0.12;
  g.add(book2);

  // Turned Champagne-Brass & Walnut-Handle Optical Magnifying Glass resting on top (y = 0.039)
  const mag = new THREE.Group();
  const topY = 0.021 + 0.018;
  const bezelR = 0.034;
  const bezelH = 0.008;

  // Chamfered brass outer lens bezel ring
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(bezelR, bezelH * 0.48, 16, 40),
    pal.brass
  );
  ring.rotation.x = Math.PI * 0.5;
  ring.position.y = bezelH * 0.5;
  mag.add(ring);

  // Inner optical retaining step ring
  const stepRing = new THREE.Mesh(
    new THREE.TorusGeometry(bezelR - 0.0032, 0.0018, 10, 36),
    pal.brassSatin
  );
  stepRing.rotation.x = Math.PI * 0.5;
  stepRing.position.y = bezelH * 0.5;
  mag.add(stepRing);

  // Crystal-clear biconvex domed optical glass lens
  const lens = new THREE.Mesh(new THREE.SphereGeometry(bezelR - 0.002, 28, 16), pal.clearGlass);
  lens.scale.set(1, 0.16, 1);
  lens.position.y = bezelH * 0.52;
  mag.add(lens);

  // Brass neck collar
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0052, 0.016, 14), pal.brass);
  neck.rotation.x = Math.PI * 0.5;
  neck.position.set(0, bezelH * 0.5, bezelR + 0.008);
  mag.add(neck);

  // Lathe-turned tapered dark walnut handle
  const hPts = [
    new THREE.Vector2(0.0048, 0.000),
    new THREE.Vector2(0.0064, 0.016),
    new THREE.Vector2(0.0072, 0.048),
    new THREE.Vector2(0.0062, 0.072),
    new THREE.Vector2(0.0044, 0.078),
  ];
  const hGeo = new THREE.LatheGeometry(hPts, 16);
  hGeo.rotateX(Math.PI * 0.5);
  const handle = new THREE.Mesh(hGeo, pal.walnutDark);
  handle.position.set(0, bezelH * 0.5, bezelR + 0.015);
  mag.add(handle);

  // Turned brass end finial cap
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.0048, 12, 10), pal.brass);
  finial.position.set(0, bezelH * 0.5, bezelR + 0.094);
  mag.add(finial);

  // Rest diagonally on top of BOTANICAL SKETCHES
  mag.position.set(-0.008, topY, -0.022);
  mag.rotation.y = 0.48;
  g.add(mag);

  return g;
}

/**
 * 5. Miniature Potted Echeveria Succulent in Fluted Brass-Rimmed Porcelain Pot
 */
function buildDesk3EcheveriaSucculent(pal) {
  const g = new THREE.Group();
  g.name = 'desk3_echeveria_succulent';

  const potR = 0.040; // 8 cm diameter
  const potH = 0.068;
  const pot = buildFlutedPot(potR, potH, pal.porcelain, pal.brass, pal.basalt, 24);
  g.add(pot);

  // Tiny basalt volcanic gravel pebbles over dark soil
  const rand = mulberry32(3620);
  const pebbleGeo = new THREE.DodecahedronGeometry(0.0028, 0);
  for (let i = 0; i < 16; i++) {
    const a = rand() * Math.PI * 2;
    const r = 0.020 + rand() * 0.014;
    const p = new THREE.Mesh(pebbleGeo, pal.basalt);
    p.position.set(Math.cos(a) * r, potH - 0.006, Math.sin(a) * r);
    p.scale.set(1.2, 0.55, 0.9);
    p.rotation.y = rand() * Math.PI;
    g.add(p);
  }

  // 3 Concentric Tiers of Sculpted Curved Echeveria Rosette Leaves + Inner Crown
  const rosette = new THREE.Group();
  rosette.position.y = potH - 0.003;

  const tiers = [
    { count: 10, len: 0.032, w: 0.017, tilt: 1.06, yOff: 0.000, phase: 0.00, mat: pal.succulentTip },
    { count: 8, len: 0.026, w: 0.014, tilt: 0.72, yOff: 0.005, phase: 0.34, mat: pal.succulentLeaf },
    { count: 6, len: 0.019, w: 0.011, tilt: 0.40, yOff: 0.009, phase: 0.68, mat: pal.succulentLeaf },
    { count: 4, len: 0.012, w: 0.007, tilt: 0.16, yOff: 0.012, phase: 0.25, mat: pal.succulentTip },
  ];

  for (const t of tiers) {
    const leafGeo = createSucculentLeafGeo(t.len, t.w, 0.0042);
    for (let i = 0; i < t.count; i++) {
      const ang = (i / t.count) * Math.PI * 2 + t.phase;
      const pivot = new THREE.Group();
      pivot.position.y = t.yOff;
      pivot.rotation.y = ang;

      const leaf = new THREE.Mesh(leafGeo, t.mat);
      leaf.rotation.x = t.tilt;
      leaf.position.z = 0.002;
      pivot.add(leaf);
      rosette.add(pivot);
    }
  }

  g.add(rosette);
  return g;
}

// ============================================================================
// PART B — ALL 6 ROYAL UPPER LIBRARY SHELVES (Bays 1, 2, 3 × Lower & Upper)
// ============================================================================

/**
 * Helper to place an upright cluster of curated books (with optional leaning end-book
 * whose bottom edge rests strictly flush at y = 0 with exact trigonometry).
 */
function buildBookCluster({
  specs,
  startZ,
  dir = 1, // +1 advances toward +Z, -1 advances toward -Z
  spineFrontX = 0.212,
  bookBank,
  unitBox,
  leanLast = 0, // radians (e.g. 0.22 to lean last book against previous book)
}) {
  const g = new THREE.Group();
  let curZ = startZ;

  for (let i = 0; i < specs.length; i++) {
    const s = specs[i];
    const bMats = bookBank[s.idx % bookBank.length];
    const book = buildUprightBook(s.h, s.d, s.t, bMats, unitBox);
    const xPos = spineFrontX - s.d * 0.5 - (s.recess || 0);

    const isLast = i === specs.length - 1;
    if (isLast && leanLast > 0) {
      const alpha = leanLast;
      // Tilt top toward the previous book (-dir):
      // Rotating around X by (-dir * alpha) shifts top (y = h) along Z by (-dir * h * sin(alpha)).
      // Lifting center by (t/2)*sin(alpha) grounds the lowest corner flush at y = 0!
      book.rotation.x = -dir * alpha;
      const zContactShift = s.h * Math.sin(alpha) + (s.t * 0.5) * Math.cos(alpha) + 0.002;
      book.position.set(xPos, (s.t * 0.5) * Math.sin(alpha), curZ + dir * zContactShift);
      curZ += dir * (zContactShift + s.t * 0.5);
    } else {
      book.position.set(xPos, 0, curZ + dir * (s.t * 0.5));
      curZ += dir * (s.t + 0.0022);
    }
    g.add(book);
  }

  return { group: g, endZ: curZ };
}

/**
 * Helper to place a horizontal stack of 2 curated hardcover books (flush at y = 0).
 */
function buildHorizontalStack({ books, spineFrontX = 0.210, bookBank, unitBox }) {
  const g = new THREE.Group();
  let curY = 0;
  for (let i = 0; i < books.length; i++) {
    const b = books[i];
    const bMats = bookBank[b.idx % bookBank.length];
    const meshGrp = buildHorizontalBook(b.wZ, b.dX, b.tY, bMats, unitBox);
    meshGrp.position.set(spineFrontX - b.dX * 0.5, curY, b.zOff || 0);
    meshGrp.rotation.y = b.rotY || 0;
    g.add(meshGrp);
    curY += b.tY;
  }
  return { group: g, topY: curY };
}

/**
 * Bay 1 Lower: Ribbed Stoneware Bud Vase with delicate dried botanical sprigs.
 */
function buildRibbedBudVase(pal) {
  const g = new THREE.Group();
  const pts = [
    new THREE.Vector2(0.000, 0.000),
    new THREE.Vector2(0.025, 0.000),
    new THREE.Vector2(0.036, 0.022),
    new THREE.Vector2(0.043, 0.055),
    new THREE.Vector2(0.041, 0.085),
    new THREE.Vector2(0.028, 0.115),
    new THREE.Vector2(0.015, 0.140),
    new THREE.Vector2(0.013, 0.168),
    new THREE.Vector2(0.018, 0.182),
    new THREE.Vector2(0.014, 0.182),
    new THREE.Vector2(0.010, 0.145),
  ];
  // Add subtle artisanal horizontal wheel-thrown ribs
  const smoothPts = [];
  for (let i = 0; i < pts.length - 2; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    smoothPts.push(a);
    if (i >= 1 && i <= 5) {
      const mid = new THREE.Vector2((a.x + b.x) * 0.5 + 0.0014, (a.y + b.y) * 0.5);
      smoothPts.push(mid);
    }
  }
  smoothPts.push(pts[pts.length - 2], pts[pts.length - 1]);

  const vase = new THREE.Mesh(new THREE.LatheGeometry(smoothPts, 32), pal.ivoryCeramic);
  g.add(vase);

  // 2 delicate dried golden botanical sprigs emerging gracefully
  const sprigCurves = [
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.145, 0),
      new THREE.Vector3(0.008, 0.215, -0.012),
      new THREE.Vector3(0.018, 0.275, -0.026),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.145, 0),
      new THREE.Vector3(-0.005, 0.205, 0.014),
      new THREE.Vector3(0.006, 0.252, 0.028),
    ]),
  ];
  const podGeo = new THREE.SphereGeometry(0.0042, 7, 6);
  podGeo.scale(0.65, 1.65, 0.65);

  for (const crv of sprigCurves) {
    g.add(new THREE.Mesh(new THREE.TubeGeometry(crv, 14, 0.0013, 5, false), pal.driedStemMat));
    for (let k = 0; k < 5; k++) {
      const t = 0.52 + k * 0.11;
      const pt = crv.getPoint(t);
      const pod = new THREE.Mesh(podGeo, pal.driedStemMat);
      pod.position.copy(pt);
      pod.position.z += (k % 2 === 0 ? 1 : -1) * 0.005;
      pod.rotation.x = (k % 2 === 0 ? 1 : -1) * 0.55;
      g.add(pod);
    }
  }

  return g;
}

/**
 * Bay 1 Lower: Sculpted Brushed-Brass Geometric Polyhedron Sculpture.
 */
function buildBrassPolyhedron(pal, radius = 0.045) {
  const g = new THREE.Group();
  // Faceted inner brass icosahedron + crisp geometric wireframe edges
  const icoGeo = new THREE.IcosahedronGeometry(radius, 0);
  const edgeGeo = new THREE.EdgesGeometry(icoGeo);
  const pos = edgeGeo.attributes.position;
  const strutMat = pal.brass;
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const quat = new THREE.Quaternion();

  const unitCyl = new THREE.CylinderGeometry(0.0022, 0.0022, 1, 6);
  const segCount = pos.count / 2;
  const inst = new THREE.InstancedMesh(unitCyl, strutMat, segCount);
  const mat4 = new THREE.Matrix4();
  const scale = new THREE.Vector3();

  for (let i = 0; i < segCount; i++) {
    vA.fromBufferAttribute(pos, i * 2);
    vB.fromBufferAttribute(pos, i * 2 + 1);
    dir.subVectors(vB, vA);
    const len = dir.length();
    mid.addVectors(vA, vB).multiplyScalar(0.5);
    quat.setFromUnitVectors(up, dir.normalize());
    scale.set(1, len, 1);
    mat4.compose(mid, quat, scale);
    inst.setMatrixAt(i, mat4);
  }
  inst.instanceMatrix.needsUpdate = true;

  // Inner suspended brass core sphere
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(radius * 0.42, 0), pal.brassSatin);
  const cage = new THREE.Group();
  cage.add(inst, core);
  // Rest cleanly on a flat triangular face -> y offset = inradius of icosahedron (~0.7946 * R)
  cage.rotation.set(0.36, 0.42, 0.18);
  cage.position.y = radius * 0.84;
  g.add(cage);

  return g;
}

/**
 * Bay 1 Upper: Matte Ivory Ceramic Sculptural Donut/Loop Vessel.
 */
function buildIvorySculpturalVessel(pal) {
  const g = new THREE.Group();
  const R = 0.068;
  const tubeR = 0.024;
  // Architectural hollow circular ceramic loop vase
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R, tubeR, 20, 44), pal.ivoryCeramic);
  ring.rotation.y = Math.PI * 0.5;
  ring.scale.set(1.0, 1.12, 0.72);
  ring.position.y = R * 1.12 + tubeR * 0.62;
  g.add(ring);

  // Subtle flat ceramic plinth foot merging seamlessly into bottom curve
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.030, 0.018, 24),
    pal.ivoryCeramic
  );
  base.position.y = 0.009;
  g.add(base);

  // Slender offset bottleneck opening at top
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.018, 0.036, 20),
    pal.ivoryCeramic
  );
  neck.position.set(0, R * 2.15 + 0.014, 0);
  g.add(neck);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.0025, 10, 24), pal.ivoryCeramic);
  rim.rotation.x = Math.PI * 0.5;
  rim.position.set(0, R * 2.15 + 0.032, 0);
  g.add(rim);

  return g;
}

/**
 * Bay 2 Lower (Hero Centerpiece): Royal Brushed-Brass Trophy Cup with Twin S-Handles
 * & Embossed Laurel Medallion on Stepped Honed Calacatta Marble Plinth.
 */
function buildRoyalBrassTrophy(pal) {
  const g = new THREE.Group();

  // Stepped honed Calacatta marble plinth (total plinth H = 0.044)
  const p1 = new THREE.Mesh(new RoundedBoxGeometry(0.094, 0.012, 0.094, 2, 0.002), pal.marble);
  p1.position.y = 0.006;
  g.add(p1);

  const trim = new THREE.Mesh(new RoundedBoxGeometry(0.088, 0.004, 0.088, 2, 0.001), pal.brass);
  trim.position.y = 0.014;
  g.add(trim);

  const p2 = new THREE.Mesh(new RoundedBoxGeometry(0.080, 0.028, 0.080, 2, 0.002), pal.marble);
  p2.position.y = 0.030;
  g.add(p2);

  // Lathe-turned royal ceremonial champagne-brass chalice/cup
  const baseY = 0.044;
  const cupPts = [
    new THREE.Vector2(0.032, 0.000),
    new THREE.Vector2(0.030, 0.008),
    new THREE.Vector2(0.018, 0.018),
    new THREE.Vector2(0.010, 0.032),
    new THREE.Vector2(0.015, 0.046), // Stem knop
    new THREE.Vector2(0.009, 0.058),
    new THREE.Vector2(0.020, 0.072),
    new THREE.Vector2(0.038, 0.098),
    new THREE.Vector2(0.048, 0.145),
    new THREE.Vector2(0.052, 0.184),
    new THREE.Vector2(0.056, 0.194), // Flared royal lip
    new THREE.Vector2(0.051, 0.196),
    new THREE.Vector2(0.045, 0.182),
    new THREE.Vector2(0.036, 0.105),
    new THREE.Vector2(0.000, 0.088),
  ];
  const cup = new THREE.Mesh(new THREE.LatheGeometry(cupPts, 36), pal.brass);
  cup.position.y = baseY;
  g.add(cup);

  // Twin sculpted S-scroll handles (left & right along ±Z)
  for (const side of [-1, 1]) {
    const crv = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, baseY + 0.178, side * 0.049),
      new THREE.Vector3(0, baseY + 0.186, side * 0.076),
      new THREE.Vector3(0, baseY + 0.148, side * 0.082),
      new THREE.Vector3(0, baseY + 0.112, side * 0.064),
      new THREE.Vector3(0, baseY + 0.095, side * 0.036),
    ]);
    const handle = new THREE.Mesh(new THREE.TubeGeometry(crv, 22, 0.0036, 10, false), pal.brass);
    g.add(handle);
  }

  // Embossed Brass Laurel Medallion on front face (+X)
  const med = new THREE.Group();
  med.position.set(0.047, baseY + 0.136, 0);
  med.rotation.y = Math.PI * 0.5;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.0022, 10, 24), pal.brassSatin);
  med.add(ring);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.0025, 20), pal.brass);
  disc.rotation.x = Math.PI * 0.5;
  med.add(disc);
  // Subtle brass laurel leaves around wreath
  const leafGeo = new THREE.SphereGeometry(0.0028, 6, 5);
  leafGeo.scale(1.6, 0.65, 0.5);
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI * 0.35 + (i / 9) * Math.PI * 1.7;
    const lf = new THREE.Mesh(leafGeo, pal.brass);
    lf.position.set(Math.cos(a) * 0.0145, Math.sin(a) * 0.0145, 0.0018);
    lf.rotation.z = a + Math.PI * 0.5;
    med.add(lf);
  }
  g.add(med);

  return g;
}

/**
 * Bay 2 Lower: Carved Honed-Travertine Miniature Roman Arch Sculpture.
 */
function buildTravertineArchSculpture(pal) {
  const g = new THREE.Group();
  const w = 0.094;
  const h = 0.148;
  const d = 0.036;

  const shape = new THREE.Shape();
  shape.moveTo(-w * 0.5, 0);
  shape.lineTo(-w * 0.5, h - w * 0.5);
  shape.absarc(0, h - w * 0.5, w * 0.5, Math.PI, 0, true);
  shape.lineTo(w * 0.5, 0);
  shape.lineTo(w * 0.24, 0);
  shape.lineTo(w * 0.24, h - w * 0.52);
  shape.absarc(0, h - w * 0.52, w * 0.24, 0, Math.PI, false);
  shape.lineTo(-w * 0.24, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: d,
    bevelEnabled: true,
    bevelThickness: 0.0028,
    bevelSize: 0.0022,
    bevelSegments: 2,
    curveSegments: 24,
  });
  geo.translate(0, 0, -d * 0.5);
  // Orient arch opening facing +X (width along Z, depth along X)
  geo.rotateY(Math.PI * 0.5);
  const arch = new THREE.Mesh(geo, pal.travertine);
  arch.position.y = 0.0022;
  g.add(arch);

  return g;
}

/**
 * Bay 2 Upper: Sculptural Ribbed Alabaster Pedestal Bowl.
 */
function buildRibbedAlabasterBowl(pal) {
  const g = new THREE.Group();
  const pts = [
    new THREE.Vector2(0.000, 0.000),
    new THREE.Vector2(0.044, 0.000),
    new THREE.Vector2(0.046, 0.012),
    new THREE.Vector2(0.036, 0.024),
    new THREE.Vector2(0.068, 0.044),
    new THREE.Vector2(0.080, 0.072),
    new THREE.Vector2(0.082, 0.084),
    new THREE.Vector2(0.075, 0.084),
    new THREE.Vector2(0.064, 0.056),
    new THREE.Vector2(0.030, 0.032),
    new THREE.Vector2(0.000, 0.028),
  ];
  const bowlGeo = new THREE.LatheGeometry(pts, 48);
  // Sculpt subtle vertical flutes along outer belly
  const pos = bowlGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (y > 0.028 && r > 0.048) {
      const ang = Math.atan2(z, x);
      const flute = Math.cos(ang * 28) * 0.0018;
      const sc = (r + flute) / r;
      pos.setX(i, x * sc);
      pos.setZ(i, z * sc);
    }
  }
  bowlGeo.computeVertexNormals();
  g.add(new THREE.Mesh(bowlGeo, pal.alabaster));
  return g;
}

/**
 * Bay 2 Upper: Brushed-Brass Kinetic Armillary Orb Sculpture on Walnut Plinth.
 */
function buildBrassKineticOrb(pal) {
  const g = new THREE.Group();

  // Turned dark walnut & brass cylinder plinth
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.040, 0.030, 28), pal.walnutDark);
  plinth.position.y = 0.015;
  g.add(plinth);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.010, 20), pal.brass);
  collar.position.y = 0.035;
  g.add(collar);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0038, 0.044, 12), pal.brass);
  stem.position.y = 0.060;
  g.add(stem);

  // Nested brushed-brass kinetic gimbal rings
  const orbCenterY = 0.144;
  const ringDefs = [
    { r: 0.064, t: 0.0032, rx: 0.15, ry: 0.25, rz: 0.0 },
    { r: 0.052, t: 0.0028, rx: 1.12, ry: -0.42, rz: 0.35 },
    { r: 0.039, t: 0.0025, rx: -0.68, ry: 0.85, rz: 0.55 },
  ];
  for (const rd of ringDefs) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rd.r, rd.t, 12, 44), pal.brass);
    ring.position.y = orbCenterY;
    ring.rotation.set(rd.rx, rd.ry, rd.rz);
    g.add(ring);
  }

  // Diagonal celestial axis rod & brushed-brass central planetoid sphere
  const axis = new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.0016, 0.142, 8), pal.brassSatin);
  axis.position.y = orbCenterY;
  axis.rotation.set(0.35, 0, -0.42);
  g.add(axis);

  const core = new THREE.Mesh(new THREE.SphereGeometry(0.013, 18, 14), pal.brass);
  core.position.y = orbCenterY;
  g.add(core);

  return g;
}

/**
 * Bay 2 Upper: Warm Dark-Walnut Keepsake Box with Brass Inlay & Front Clasp.
 */
function buildWalnutKeepsakeBox(pal) {
  const g = new THREE.Group();
  const dX = 0.112;
  const hY = 0.064;
  const wZ = 0.162;

  const lower = new THREE.Mesh(new RoundedBoxGeometry(dX, hY * 0.68, wZ, 3, 0.003), pal.walnutDark);
  lower.position.y = hY * 0.34;
  g.add(lower);

  // Hairline champagne-brass inlay seam
  const seam = new THREE.Mesh(new THREE.BoxGeometry(dX + 0.0012, 0.003, wZ + 0.0012), pal.brass);
  seam.position.y = hY * 0.695;
  g.add(seam);

  // Mitered walnut lid
  const lid = new THREE.Mesh(new RoundedBoxGeometry(dX, hY * 0.28, wZ, 3, 0.003), pal.walnut);
  lid.position.y = hY * 0.86;
  g.add(lid);

  // Front champagne-brass clasp escutcheon facing +X
  const plate = new THREE.Mesh(new RoundedBoxGeometry(0.003, 0.022, 0.024, 2, 0.001), pal.brass);
  plate.position.set(dX * 0.5 + 0.001, hY * 0.66, 0);
  g.add(plate);

  const latch = new THREE.Mesh(new RoundedBoxGeometry(0.004, 0.010, 0.009, 2, 0.001), pal.brassSatin);
  latch.position.set(dX * 0.5 + 0.0028, hY * 0.72, 0);
  g.add(latch);

  return g;
}

/**
 * Bay 3 Lower: Sculpted White Plaster Miniature Torus-Knot Art Piece on Dark Plinth.
 */
function buildPlasterSculpturePiece(pal) {
  const g = new THREE.Group();

  // Crisp square dark-bronze gallery plinth
  const base = new THREE.Mesh(new RoundedBoxGeometry(0.072, 0.024, 0.072, 2, 0.002), pal.darkBronze);
  base.position.y = 0.012;
  g.add(base);

  const brassCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.020, 14), pal.brass);
  brassCollar.position.y = 0.032;
  g.add(brassCollar);

  // Flowing matte white gesso plaster infinity torus knot sculpture
  const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(0.044, 0.013, 88, 16, 2, 3), pal.plasterWhite);
  knot.position.y = 0.106;
  knot.rotation.set(0.25, 0.65, 0.10);
  g.add(knot);

  return g;
}

/**
 * Bay 3 Lower: Twin Stoneware Apothecary Jars with Turned Walnut-and-Brass Stoppers.
 */
function buildApothecaryJar(pal, jarMat, radius, height) {
  const g = new THREE.Group();
  const bodyH = height * 0.78;
  const pts = [
    new THREE.Vector2(0.000, 0.000),
    new THREE.Vector2(radius * 0.88, 0.000),
    new THREE.Vector2(radius, 0.010),
    new THREE.Vector2(radius, bodyH * 0.72),
    new THREE.Vector2(radius * 0.88, bodyH * 0.88),
    new THREE.Vector2(radius * 0.56, bodyH * 0.96),
    new THREE.Vector2(radius * 0.58, bodyH),
    new THREE.Vector2(radius * 0.48, bodyH),
  ];
  g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 28), jarMat));

  // Brass neck collar ring
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.56, 0.0022, 8, 24),
    pal.brass
  );
  collar.rotation.x = Math.PI * 0.5;
  collar.position.y = bodyH;
  g.add(collar);

  // Turned spherical walnut stopper lid
  const stopperR = radius * 0.48;
  const stopper = new THREE.Mesh(new THREE.SphereGeometry(stopperR, 18, 14), pal.walnutDark);
  stopper.position.y = bodyH + stopperR * 0.78;
  g.add(stopper);

  return g;
}

/**
 * Bay 3 Upper: Sculptural Matte Travertine Twin Vases.
 */
function buildTravertineVase(pal, radius, height, bulbous = false) {
  const pts = bulbous
    ? [
        new THREE.Vector2(0.000, 0.000),
        new THREE.Vector2(radius * 0.76, 0.000),
        new THREE.Vector2(radius, height * 0.36),
        new THREE.Vector2(radius * 0.94, height * 0.62),
        new THREE.Vector2(radius * 0.52, height * 0.84),
        new THREE.Vector2(radius * 0.48, height),
        new THREE.Vector2(radius * 0.38, height),
        new THREE.Vector2(radius * 0.36, height * 0.80),
      ]
    : [
        new THREE.Vector2(0.000, 0.000),
        new THREE.Vector2(radius * 0.86, 0.000),
        new THREE.Vector2(radius, height * 0.24),
        new THREE.Vector2(radius * 0.92, height * 0.74),
        new THREE.Vector2(radius * 0.56, height * 0.90),
        new THREE.Vector2(radius * 0.52, height),
        new THREE.Vector2(radius * 0.40, height),
        new THREE.Vector2(radius * 0.38, height * 0.82),
      ];
  return new THREE.Mesh(new THREE.LatheGeometry(pts, 28), pal.travertine);
}

// ============================================================================
// MAIN EXPORT
// ============================================================================

export function buildStudyPropsSouthLibrary(parent, mats) {
  const root = new THREE.Group();
  root.name = 'study_props_south_library';

  const pal = buildSharedPalette(mats);
  const bookBank = createBookMaterialBank(pal.pageMat);
  const unitBox = new THREE.BoxGeometry(1, 1, 1);

  // ==========================================================================
  // PART A — DESK 3 DESKTOP CURATION (Z3 = 4.000 m)
  // ==========================================================================
  const desk3Group = new THREE.Group();
  desk3Group.name = 'desk3_props_artist_astronomer';

  // 1. Sleek Open Ultrabook Laptop (on leather blotter Y = 0.7645)
  const laptop = buildDesk3Ultrabook(pal);
  laptop.position.set(0.300, DESK_BLOTTER_Y, 3.840);
  laptop.rotation.y = Math.PI * 0.5 - 0.12;
  desk3Group.add(laptop);

  // 2. Leather-Bound Art Journal + Watercolor Palette Tin + 2 Sable Brushes
  const journalSet = buildDesk3ArtJournalAndPalette(pal);
  journalSet.position.set(0.445, DESK_BLOTTER_Y, 4.100);
  journalSet.rotation.y = 0.15;
  desk3Group.add(journalSet);

  // 3. Ribbed Ceramic Brush & Colored-Pencil Crock (on marble top Y = 0.761)
  const crock = buildDesk3CeramicCrock(pal);
  crock.position.set(0.215, DESK_MARBLE_Y, 4.145);
  desk3Group.add(crock);

  // 4. Sculpted Brass Magnifying Glass + Stack of 2 Art Monographs
  const monographs = buildDesk3MonographsAndMagnifier(pal);
  monographs.position.set(0.440, DESK_MARBLE_Y, 4.390);
  desk3Group.add(monographs);

  // 5. Miniature Potted Echeveria Succulent in Fluted Brass-Rimmed Porcelain Pot
  const succulent = buildDesk3EcheveriaSucculent(pal);
  succulent.position.set(0.390, DESK_MARBLE_Y, 3.620);
  desk3Group.add(succulent);

  root.add(desk3Group);

  // ==========================================================================
  // PART B — ALL 6 ROYAL UPPER LIBRARY SHELVES
  // ==========================================================================
  const libraryGroup = new THREE.Group();
  libraryGroup.name = 'royal_6_shelf_library';

  // --------------------------------------------------------------------------
  // SHELF 1: BAY 1 LOWER (Z = 1.360, Y = 1.594)
  // --------------------------------------------------------------------------
  {
    const shelf = new THREE.Group();
    shelf.name = 'shelf_bay1_lower';
    shelf.position.set(0, SHELF_LOWER_Y, BAY_Z[0]);

    // 6 Upright Books (varied height/thickness) + Marble & Brass Bookend
    const c1 = buildBookCluster({
      specs: [
        { idx: 0, h: 0.275, d: 0.156, t: 0.032 },
        { idx: 2, h: 0.252, d: 0.148, t: 0.028, recess: 0.005 },
        { idx: 1, h: 0.264, d: 0.152, t: 0.034 },
        { idx: 4, h: 0.228, d: 0.142, t: 0.026, recess: 0.008 },
        { idx: 3, h: 0.246, d: 0.150, t: 0.030 },
        { idx: 5, h: 0.218, d: 0.140, t: 0.026, recess: 0.004 },
      ],
      startZ: -0.465,
      dir: 1,
      spineFrontX: 0.214,
      bookBank,
      unitBox,
    });
    shelf.add(c1.group);

    const be1 = buildMarbleBrassBookend(pal, 0.138, 1, false);
    be1.position.set(0.155, 0, c1.endZ + 0.011);
    shelf.add(be1);

    // Framed Miniature Architectural Sepia Print (brass easel frame)
    const sepiaFrame = buildBrassEaselFrame({
      width: 0.134,
      height: 0.172,
      kind: 'sepia_arch',
      pal,
      tiltRad: 0.16,
    });
    sepiaFrame.position.set(0.152, 0, -0.055);
    sepiaFrame.rotation.y = 0.08;
    shelf.add(sepiaFrame);

    // Ribbed Stoneware Bud Vase with delicate dried botanicals
    const budVase = buildRibbedBudVase(pal);
    budVase.position.set(0.154, 0, 0.125);
    shelf.add(budVase);

    // Horizontal Stack of 2 Books topped by Brushed-Brass Geometric Polyhedron
    const hStack = buildHorizontalStack({
      books: [
        { idx: 9, wZ: 0.218, dX: 0.154, tY: 0.028, rotY: 0.02 },
        { idx: 7, wZ: 0.194, dX: 0.140, tY: 0.024, rotY: -0.07, zOff: 0.004 },
      ],
      spineFrontX: 0.212,
      bookBank,
      unitBox,
    });
    hStack.group.position.z = 0.345;
    shelf.add(hStack.group);

    const poly = buildBrassPolyhedron(pal, 0.044);
    poly.position.set(0.148, hStack.topY, 0.348);
    shelf.add(poly);

    libraryGroup.add(shelf);
  }

  // --------------------------------------------------------------------------
  // SHELF 2: BAY 1 UPPER (Z = 1.360, Y = 2.074 — outer ends <= 0.22 m for arch!)
  // --------------------------------------------------------------------------
  {
    const shelf = new THREE.Group();
    shelf.name = 'shelf_bay1_upper';
    shelf.position.set(0, SHELF_UPPER_Y, BAY_Z[0]);

    // Horizontal Book Stack (low profile under left arch curve)
    const hStack = buildHorizontalStack({
      books: [
        { idx: 6, wZ: 0.202, dX: 0.146, tY: 0.025, rotY: -0.03 },
        { idx: 11, wZ: 0.178, dX: 0.136, tY: 0.022, rotY: 0.05 },
      ],
      spineFrontX: 0.210,
      bookBank,
      unitBox,
    });
    hStack.group.position.z = -0.355;
    shelf.add(hStack.group);

    // Matte Ivory Ceramic Sculptural Vessel
    const vessel = buildIvorySculpturalVessel(pal);
    vessel.position.set(0.148, 0, -0.148);
    vessel.rotation.y = 0.18;
    shelf.add(vessel);

    // Small Fluted Porcelain Pot with Cascading Trailing Pothos/Ivy Vine (draping 14 cm over front brass edge!)
    const pothosPotX = 0.168;
    const pothos = buildTrailingShelfPlant({
      pal,
      potMat: pal.porcelain,
      potRadius: 0.043,
      potHeight: 0.076,
      potX: pothosPotX,
      variant: 'pothos',
      seed: 101,
    });
    pothos.position.set(pothosPotX, 0, 0.045);
    shelf.add(pothos);

    // 5 Upright Books stepped shorter toward right arch curve + sleek brass bookend
    const beRight = buildMarbleBrassBookend(pal, 0.125, -1, true);
    beRight.position.set(0.155, 0, 0.205);
    shelf.add(beRight);

    const c2 = buildBookCluster({
      specs: [
        { idx: 8, h: 0.222, d: 0.146, t: 0.030 },
        { idx: 0, h: 0.210, d: 0.142, t: 0.028, recess: 0.005 },
        { idx: 12, h: 0.198, d: 0.138, t: 0.028 },
        { idx: 3, h: 0.186, d: 0.134, t: 0.026, recess: 0.004 },
        { idx: 10, h: 0.172, d: 0.130, t: 0.026 },
      ],
      startZ: 0.212,
      dir: 1,
      spineFrontX: 0.212,
      bookBank,
      unitBox,
      leanLast: 0.19,
    });
    shelf.add(c2.group);

    libraryGroup.add(shelf);
  }

  // --------------------------------------------------------------------------
  // SHELF 3: BAY 2 LOWER (Z = 2.680, Y = 1.594 — Center Hero Bay!)
  // --------------------------------------------------------------------------
  {
    const shelf = new THREE.Group();
    shelf.name = 'shelf_bay2_lower';
    shelf.position.set(0, SHELF_LOWER_Y, BAY_Z[1]);

    // Left Symmetrical Upright Book Cluster (5 books) + Marble/Brass Bookend
    const cLeft = buildBookCluster({
      specs: [
        { idx: 2, h: 0.268, d: 0.154, t: 0.032 },
        { idx: 0, h: 0.252, d: 0.148, t: 0.030, recess: 0.004 },
        { idx: 8, h: 0.240, d: 0.146, t: 0.028 },
        { idx: 4, h: 0.228, d: 0.142, t: 0.026, recess: 0.005 },
        { idx: 13, h: 0.216, d: 0.138, t: 0.028 },
      ],
      startZ: -0.468,
      dir: 1,
      spineFrontX: 0.214,
      bookBank,
      unitBox,
    });
    shelf.add(cLeft.group);

    const beL = buildMarbleBrassBookend(pal, 0.138, 1, false);
    beL.position.set(0.155, 0, cLeft.endZ + 0.011);
    shelf.add(beL);

    // Travertine Arch Sculpture
    const travArch = buildTravertineArchSculpture(pal);
    travArch.position.set(0.146, 0, -0.152);
    travArch.rotation.y = 0.12;
    shelf.add(travArch);

    // Centered Royal Brass Trophy Cup with Laurel Medallion on Marble Plinth
    const trophy = buildRoyalBrassTrophy(pal);
    trophy.position.set(0.148, 0, 0.000);
    shelf.add(trophy);

    // Tiny Brass-Framed Family Portrait Silhouette
    const portrait = buildBrassEaselFrame({
      width: 0.088,
      height: 0.114,
      kind: 'silhouette',
      pal,
      tiltRad: 0.18,
    });
    portrait.position.set(0.156, 0, 0.152);
    portrait.rotation.y = -0.14;
    shelf.add(portrait);

    // Right Symmetrical Upright Book Cluster (5 books) + Marble/Brass Bookend
    const cRight = buildBookCluster({
      specs: [
        { idx: 9, h: 0.268, d: 0.154, t: 0.032 },
        { idx: 7, h: 0.252, d: 0.148, t: 0.030, recess: 0.004 },
        { idx: 1, h: 0.240, d: 0.146, t: 0.028 },
        { idx: 11, h: 0.228, d: 0.142, t: 0.026, recess: 0.005 },
        { idx: 6, h: 0.216, d: 0.138, t: 0.028 },
      ],
      startZ: 0.468,
      dir: -1,
      spineFrontX: 0.214,
      bookBank,
      unitBox,
    });
    shelf.add(cRight.group);

    const beR = buildMarbleBrassBookend(pal, 0.138, -1, false);
    beR.position.set(0.155, 0, cRight.endZ - 0.011);
    shelf.add(beR);

    libraryGroup.add(shelf);
  }

  // --------------------------------------------------------------------------
  // SHELF 4: BAY 2 UPPER (Z = 2.680, Y = 2.074 — outer ends <= 0.22 m for arch!)
  // --------------------------------------------------------------------------
  {
    const shelf = new THREE.Group();
    shelf.name = 'shelf_bay2_upper';
    shelf.position.set(0, SHELF_UPPER_Y, BAY_Z[1]);

    // Sculptural Ribbed Alabaster Bowl (low profile under left arch)
    const alabasterBowl = buildRibbedAlabasterBowl(pal);
    alabasterBowl.position.set(0.146, 0, -0.345);
    shelf.add(alabasterBowl);

    // 4 Leaning Upright Monographs (anchored by brass bookend on left, 4th book artfully leaning!)
    const beMid = buildMarbleBrassBookend(pal, 0.125, -1, true);
    beMid.position.set(0.154, 0, -0.190);
    shelf.add(beMid);

    const cMon = buildBookCluster({
      specs: [
        { idx: 3, h: 0.242, d: 0.150, t: 0.032 },
        { idx: 5, h: 0.230, d: 0.146, t: 0.028, recess: 0.005 },
        { idx: 0, h: 0.218, d: 0.142, t: 0.028 },
        { idx: 12, h: 0.210, d: 0.138, t: 0.026 },
      ],
      startZ: -0.184,
      dir: 1,
      spineFrontX: 0.212,
      bookBank,
      unitBox,
      leanLast: 0.25,
    });
    shelf.add(cMon.group);

    // Brushed-Brass Kinetic Orb Sculpture
    const orb = buildBrassKineticOrb(pal);
    orb.position.set(0.148, 0, 0.135);
    shelf.add(orb);

    // Warm Dark-Walnut Keepsake Box with Brass Clasp (low profile under right arch)
    const box = buildWalnutKeepsakeBox(pal);
    box.position.set(0.150, 0, 0.342);
    box.rotation.y = -0.04;
    shelf.add(box);

    libraryGroup.add(shelf);
  }

  // --------------------------------------------------------------------------
  // SHELF 5: BAY 3 LOWER (Z = 4.000, Y = 1.594 — Above Kid 3 Artist/Astronomer!)
  // --------------------------------------------------------------------------
  {
    const shelf = new THREE.Group();
    shelf.name = 'shelf_bay3_lower';
    shelf.position.set(0, SHELF_LOWER_Y, BAY_Z[2]);

    // 6 Upright Art Books + Brass & Marble Bookend
    const cArt = buildBookCluster({
      specs: [
        { idx: 11, h: 0.278, d: 0.156, t: 0.032 },
        { idx: 1, h: 0.262, d: 0.150, t: 0.030, recess: 0.005 },
        { idx: 7, h: 0.248, d: 0.148, t: 0.028 },
        { idx: 9, h: 0.270, d: 0.152, t: 0.032, recess: 0.003 },
        { idx: 10, h: 0.236, d: 0.144, t: 0.028 },
        { idx: 12, h: 0.220, d: 0.140, t: 0.026, recess: 0.006 },
      ],
      startZ: -0.466,
      dir: 1,
      spineFrontX: 0.214,
      bookBank,
      unitBox,
    });
    shelf.add(cArt.group);

    const beArt = buildMarbleBrassBookend(pal, 0.138, 1, false);
    beArt.position.set(0.155, 0, cArt.endZ + 0.011);
    shelf.add(beArt);

    // Sculpted White Plaster Miniature Torus Art Piece
    const plasterArt = buildPlasterSculpturePiece(pal);
    plasterArt.position.set(0.148, 0, -0.055);
    shelf.add(plasterArt);

    // Twin Stoneware Apothecary Jars (staggered heights & depth)
    const jarTall = buildApothecaryJar(pal, pal.oatmealCeramic, 0.036, 0.156);
    jarTall.position.set(0.132, 0, 0.098);
    shelf.add(jarTall);

    const jarShort = buildApothecaryJar(pal, pal.charcoalCeramic, 0.040, 0.118);
    jarShort.position.set(0.166, 0, 0.172);
    shelf.add(jarShort);

    // Horizontal Book Pair + small carved travertine sphere paperweight
    const hPair = buildHorizontalStack({
      books: [
        { idx: 4, wZ: 0.216, dX: 0.152, tY: 0.027, rotY: -0.02 },
        { idx: 0, wZ: 0.192, dX: 0.140, tY: 0.023, rotY: 0.06, zOff: -0.004 },
      ],
      spineFrontX: 0.212,
      bookBank,
      unitBox,
    });
    hPair.group.position.z = 0.352;
    shelf.add(hPair.group);

    // Subtle brass ring & honed travertine sphere resting on horizontal pair
    const sphereRing = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0022, 8, 24), pal.brass);
    sphereRing.rotation.x = Math.PI * 0.5;
    sphereRing.position.set(0.152, hPair.topY + 0.002, 0.350);
    shelf.add(sphereRing);

    const travSphere = new THREE.Mesh(new THREE.SphereGeometry(0.028, 22, 16), pal.travertine);
    travSphere.position.set(0.152, hPair.topY + 0.026, 0.350);
    shelf.add(travSphere);

    libraryGroup.add(shelf);
  }

  // --------------------------------------------------------------------------
  // SHELF 6: BAY 3 UPPER (Z = 4.000, Y = 2.074 — outer ends <= 0.22 m for arch!)
  // --------------------------------------------------------------------------
  {
    const shelf = new THREE.Group();
    shelf.name = 'shelf_bay3_upper';
    shelf.position.set(0, SHELF_UPPER_Y, BAY_Z[2]);

    // 5 Upright Books stepped shorter toward left arch curve + brass bookend
    const c5 = buildBookCluster({
      specs: [
        { idx: 13, h: 0.172, d: 0.132, t: 0.026 },
        { idx: 6, h: 0.186, d: 0.136, t: 0.028, recess: 0.004 },
        { idx: 2, h: 0.200, d: 0.140, t: 0.030 },
        { idx: 8, h: 0.214, d: 0.144, t: 0.028, recess: 0.003 },
        { idx: 0, h: 0.226, d: 0.148, t: 0.030 },
      ],
      startZ: -0.425,
      dir: 1,
      spineFrontX: 0.212,
      bookBank,
      unitBox,
    });
    shelf.add(c5.group);

    const be5 = buildMarbleBrassBookend(pal, 0.125, 1, true);
    be5.position.set(0.154, 0, c5.endZ + 0.006);
    shelf.add(be5);

    // Matte Travertine Twin Vases (staggered heights & organic silhouettes)
    const vaseA = buildTravertineVase(pal, 0.033, 0.208, false);
    vaseA.position.set(0.134, 0, -0.095);
    shelf.add(vaseA);

    const vaseB = buildTravertineVase(pal, 0.039, 0.148, true);
    vaseB.position.set(0.168, 0, -0.022);
    shelf.add(vaseB);

    // Small Trailing Sage Succulent Pot Draping Softly Down over front shelf edge
    const succPotX = 0.168;
    const trailingSucc = buildTrailingShelfPlant({
      pal,
      potMat: pal.terracottaCream,
      potRadius: 0.040,
      potHeight: 0.072,
      potX: succPotX,
      variant: 'succulent',
      seed: 303,
    });
    trailingSucc.position.set(succPotX, 0, 0.130);
    shelf.add(trailingSucc);

    // Framed Watercolor Landscape Miniature in Champagne-Brass Frame (fits inside right arch!)
    const wcFrame = buildBrassEaselFrame({
      width: 0.138,
      height: 0.164,
      kind: 'watercolor',
      pal,
      tiltRad: 0.16,
    });
    wcFrame.position.set(0.150, 0, 0.332);
    wcFrame.rotation.y = -0.10;
    shelf.add(wcFrame);

    libraryGroup.add(shelf);
  }

  root.add(libraryGroup);

  // Enable clean shadows across all curated props & library objects
  setShadows(root, true, true);

  if (parent) {
    parent.add(root);
  }
  return root;
}
