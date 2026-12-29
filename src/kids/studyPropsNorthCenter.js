import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// ============================================================================
// Villa 512 — Room 2 (Kids' Sculptural Suite)
// Desk 1 (North — Young Architect/Explorer) & Desk 2 (Center — Scholar/Musician)
// Photorealistic Procedural Study Desktop Props
// ============================================================================

const MARBLE_Y = 0.761;
const BLOTTER_Y = 0.7645;

// ---------------------------------------------------------------------------
// Deterministic Seeded PRNG
// ---------------------------------------------------------------------------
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

// ---------------------------------------------------------------------------
// CanvasTexture & Geometry Utilities
// ---------------------------------------------------------------------------
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTex(canvas, srgb = true, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 8;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function enableShadows(obj, cast = true, receive = true) {
  obj.traverse((o) => {
    if (!o.isMesh) return;
    if (o.userData.noShadowCast) {
      o.castShadow = false;
      o.receiveShadow = receive;
    } else {
      o.castShadow = cast;
      o.receiveShadow = receive;
    }
  });
}

function groundTo(obj, targetY) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  if (Number.isFinite(box.min.y)) {
    obj.position.y += targetY - box.min.y;
    obj.updateMatrixWorld(true);
  }
}

function cloneMat(mat, fallbackConfig) {
  if (mat && typeof mat.clone === 'function') {
    return mat.clone();
  }
  return new THREE.MeshStandardMaterial(fallbackConfig);
}

// ---------------------------------------------------------------------------
// Procedural Canvas Textures
// ---------------------------------------------------------------------------
function drawLinenWeave(ctx, w, h, baseHex, seed = 1) {
  const rand = mulberry32(seed);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 2) {
    const a = 0.025 + rand() * 0.032;
    ctx.fillStyle = rand() > 0.5 ? `rgba(255,250,242,${a})` : `rgba(26,20,14,${a})`;
    ctx.fillRect(0, y, w, 1);
  }
  for (let x = 0; x < w; x += 2) {
    const a = 0.02 + rand() * 0.028;
    ctx.fillStyle = rand() > 0.5 ? `rgba(255,250,242,${a})` : `rgba(26,20,14,${a})`;
    ctx.fillRect(x, 0, 1, h);
  }
}

function createPageEdgeTex() {
  const w = 256;
  const h = 128;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const rand = mulberry32(107);
  ctx.fillStyle = '#efe6d5';
  ctx.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y++) {
    const v = Math.floor(214 + rand() * 30);
    const g = Math.floor(v - 9 - rand() * 6);
    const b = Math.floor(g - 15 - rand() * 8);
    ctx.fillStyle = `rgb(${v},${g},${b})`;
    ctx.fillRect(0, y, w, 1);
  }
  const topG = ctx.createLinearGradient(0, 0, 0, 14);
  topG.addColorStop(0, 'rgba(54,40,26,0.28)');
  topG.addColorStop(1, 'rgba(54,40,26,0)');
  ctx.fillStyle = topG;
  ctx.fillRect(0, 0, w, 14);
  const botG = ctx.createLinearGradient(0, h, 0, h - 14);
  botG.addColorStop(0, 'rgba(54,40,26,0.28)');
  botG.addColorStop(1, 'rgba(54,40,26,0)');
  ctx.fillStyle = botG;
  ctx.fillRect(0, h - 14, w, 14);
  return finalizeTex(c, true);
}

function createTravertineMaps() {
  const w = 512;
  const h = 512;
  const cCol = makeCanvas(w, h);
  const cBmp = makeCanvas(w, h);
  const ctx = cCol.getContext('2d');
  const btx = cBmp.getContext('2d');
  const rand = mulberry32(512);

  ctx.fillStyle = '#dfd3c1';
  ctx.fillRect(0, 0, w, h);
  btx.fillStyle = '#9a9a9a';
  btx.fillRect(0, 0, w, h);

  for (let i = 0; i < 150; i++) {
    const y = rand() * h;
    const thickness = 1 + rand() * 8;
    const light = rand() > 0.45;
    const a = 0.05 + rand() * 0.14;
    ctx.fillStyle = light ? `rgba(248,240,226,${a})` : `rgba(162,142,118,${a})`;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= w; x += 32) {
      ctx.lineTo(x, y + Math.sin(x * 0.016 + i * 0.6) * (1.8 + rand() * 2.8));
    }
    ctx.lineTo(w, y + thickness);
    ctx.lineTo(0, y + thickness);
    ctx.closePath();
    ctx.fill();
    btx.fillStyle = light ? `rgba(214,214,214,${a * 0.8})` : `rgba(88,88,88,${a * 0.9})`;
    btx.fillRect(0, y, w, thickness * 0.6);
  }
  for (let i = 0; i < 340; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const pw = 2 + rand() * 14;
    const ph = 0.8 + rand() * 2.2;
    ctx.fillStyle = `rgba(128,112,92,${0.12 + rand() * 0.22})`;
    ctx.fillRect(x, y, pw, ph);
    btx.fillStyle = `rgba(42,42,42,${0.32 + rand() * 0.35})`;
    btx.fillRect(x, y, pw, ph);
  }
  return {
    map: finalizeTex(cCol, true, 1.4, 1.4),
    bumpMap: finalizeTex(cBmp, false, 1.4, 1.4),
  };
}

function createLeatherMaps() {
  const w = 512;
  const h = 512;
  const cCol = makeCanvas(w, h);
  const cBmp = makeCanvas(w, h);
  const ctx = cCol.getContext('2d');
  const btx = cBmp.getContext('2d');
  const rand = mulberry32(808);

  ctx.fillStyle = '#6c4128';
  ctx.fillRect(0, 0, w, h);
  btx.fillStyle = '#808080';
  btx.fillRect(0, 0, w, h);

  // Warm pull-up leather mottling
  for (let i = 0; i < 70; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 24 + rand() * 64;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const warm = rand() > 0.45;
    g.addColorStop(0, warm ? 'rgba(136,82,46,0.12)' : 'rgba(58,31,16,0.12)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Fine natural pebble grain
  for (let i = 0; i < 4200; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 0.8 + rand() * 2.2;
    const hi = rand() > 0.5;
    ctx.fillStyle = hi ? 'rgba(165,108,68,0.08)' : 'rgba(34,17,8,0.12)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    btx.fillStyle = hi ? 'rgba(175,175,175,0.22)' : 'rgba(65,65,65,0.26)';
    btx.beginPath();
    btx.arc(x, y, r, 0, Math.PI * 2);
    btx.fill();
  }

  // Perimeter cream saddle stitching
  ctx.strokeStyle = '#d7c3a3';
  ctx.lineWidth = 3.2;
  ctx.setLineDash([9, 7]);
  ctx.strokeRect(24, 24, w - 48, h - 48);
  ctx.setLineDash([]);

  return {
    map: finalizeTex(cCol, true),
    bumpMap: finalizeTex(cBmp, false),
  };
}

/**
 * High-res Architectural CAD + Villa 512 Study Notes laptop display texture
 */
function createLaptopScreenTex() {
  const w = 1024;
  const h = 640;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');

  // Deep architectural slate CAD backdrop
  ctx.fillStyle = '#121720';
  ctx.fillRect(0, 0, w, h);

  // Top macOS-style menu bar
  ctx.fillStyle = '#1b222e';
  ctx.fillRect(0, 0, w, 28);
  const dots = ['#e36b62', '#e4b754', '#5bc269'];
  dots.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(18 + i * 16, 14, 4.5, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = '#c8d2df';
  ctx.font = '500 12px -apple-system, Helvetica, Arial, sans-serif';
  ctx.fillText('ArchStudio 512  —  Villa_512_KidsSuite_Plan.cad', 84, 18);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#9aa8ba';
  ctx.fillText('SCALE 1:25   ·   10:10 AM', w - 16, 18);
  ctx.textAlign = 'left';

  // Left CAD layer & tool rail
  ctx.fillStyle = '#171d27';
  ctx.fillRect(0, 28, 168, h - 52);
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(168, 28);
  ctx.lineTo(168, h - 24);
  ctx.stroke();

  ctx.fillStyle = '#d5b275';
  ctx.font = '600 11px -apple-system, Helvetica, sans-serif';
  ctx.fillText('PROJECT LAYERS', 16, 54);

  const layers = [
    ['●', '#e8c27a', '01_VAULT_RINGS'],
    ['●', '#7ec8e3', '02_CONTOUR_WALL'],
    ['●', '#98d4a0', '03_STUDY_DESKS'],
    ['●', '#e09a78', '04_ARCH_SECTION'],
    ['○', '#7d8896', '05_LIGHT_COVE'],
    ['●', '#d8d2c6', '06_DIMENSIONS'],
  ];
  layers.forEach(([sym, col, name], idx) => {
    const y = 78 + idx * 28;
    if (idx === 0) {
      ctx.fillStyle = 'rgba(213,178,117,0.12)';
      ctx.fillRect(8, y - 14, 152, 22);
    }
    ctx.fillStyle = col;
    ctx.font = '12px monospace';
    ctx.fillText(sym, 16, y);
    ctx.fillStyle = '#cfd7e2';
    ctx.font = '11px monospace';
    ctx.fillText(name, 32, y);
  });

  // Mini isometric preview card in left rail
  ctx.strokeStyle = 'rgba(126,200,227,0.35)';
  ctx.strokeRect(16, 280, 136, 112);
  ctx.strokeStyle = '#7ec8e3';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(84, 300);
  ctx.lineTo(132, 326);
  ctx.lineTo(84, 352);
  ctx.lineTo(36, 326);
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(36, 326);
  ctx.lineTo(36, 366);
  ctx.lineTo(84, 386);
  ctx.lineTo(132, 366);
  ctx.lineTo(132, 326);
  ctx.moveTo(84, 352);
  ctx.lineTo(84, 386);
  ctx.stroke();

  // Main CAD Blueprint Canvas (X: 168..748)
  const vx0 = 168;
  const vx1 = 754;
  const vy0 = 28;
  const vy1 = h - 24;

  // Fine technical drafting grid
  ctx.strokeStyle = 'rgba(116,158,204,0.09)';
  ctx.lineWidth = 1;
  for (let x = vx0; x <= vx1; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, vy0);
    ctx.lineTo(x, vy1);
    ctx.stroke();
  }
  for (let y = vy0; y <= vy1; y += 24) {
    ctx.beginPath();
    ctx.moveTo(vx0, y);
    ctx.lineTo(vx1, y);
    ctx.stroke();
  }

  // Villa 512 Floor Plan Outline
  const px = 224;
  const py = 74;
  const pw = 290;
  const ph = 370;
  ctx.strokeStyle = '#e8eff7';
  ctx.lineWidth = 3;
  ctx.strokeRect(px, py, pw, ph);

  // Study desks along west wall (left)
  ctx.strokeStyle = '#98d4a0';
  ctx.lineWidth = 1.8;
  ctx.fillStyle = 'rgba(152,212,160,0.12)';
  [py + 34, py + 148, py + 262].forEach((dy) => {
    ctx.fillRect(px + 6, dy, 46, 94);
    ctx.strokeRect(px + 6, dy, 46, 94);
  });

  // Twin ceiling vault rings overlay (dashed champagne gold)
  ctx.strokeStyle = '#e8c27a';
  ctx.lineWidth = 1.8;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.arc(px + pw * 0.56, py + ph * 0.34, 72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(px + pw * 0.56, py + ph * 0.64, 56, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Bed & alcove plan silhouette on east side
  ctx.strokeStyle = '#7ec8e3';
  ctx.lineWidth = 1.6;
  ctx.fillStyle = 'rgba(126,200,227,0.10)';
  ctx.fillRect(px + 132, py + 110, 148, 152);
  ctx.strokeRect(px + 132, py + 110, 148, 152);

  // Arch Elevation Study (right inside viewport)
  const ax = 548;
  const ay = 135;
  ctx.strokeStyle = '#e09a78';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ax + 86, ay + 120, 74, Math.PI, 0);
  ctx.lineTo(ax + 160, ay + 250);
  ctx.lineTo(ax + 12, ay + 250);
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(232,194,122,0.75)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(ax + 86, ay + 120, 52, Math.PI, 0);
  ctx.lineTo(ax + 138, ay + 250);
  ctx.moveTo(ax + 34, ay + 120);
  ctx.lineTo(ax + 34, ay + 250);
  ctx.stroke();

  // Dimension callouts
  ctx.strokeStyle = '#e8c27a';
  ctx.fillStyle = '#e8c27a';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(px, py - 18);
  ctx.lineTo(px + pw, py - 18);
  ctx.moveTo(px, py - 24);
  ctx.lineTo(px, py - 12);
  ctx.moveTo(px + pw, py - 24);
  ctx.lineTo(px + pw, py - 12);
  ctx.stroke();
  ctx.font = '12px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('4.45 m  (14\' 7")', px + pw * 0.5, py - 24);
  ctx.fillText('ARCH ELEVATION  R = 1.42 m', ax + 86, ay + 276);
  ctx.textAlign = 'left';

  // Compass rose in bottom-left of viewport
  const rx = 228;
  const ry = 530;
  ctx.strokeStyle = 'rgba(232,194,122,0.7)';
  ctx.beginPath();
  ctx.arc(rx, ry, 26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(rx, ry - 32);
  ctx.lineTo(rx, ry + 32);
  ctx.moveTo(rx - 32, ry);
  ctx.lineTo(rx + 32, ry);
  ctx.stroke();
  ctx.fillStyle = '#e8c27a';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('N', rx - 4, ry - 36);

  // Right Floating Geometry Study Notes Panel (warm parchment card)
  ctx.fillStyle = '#181f2a';
  ctx.fillRect(vx1, vy0, w - vx1, vy1 - vy0);
  ctx.fillStyle = '#f5efe2';
  ctx.fillRect(vx1 + 14, vy0 + 18, w - vx1 - 28, 356);
  ctx.fillStyle = '#2d251d';
  ctx.font = 'bold 14px Georgia, serif';
  ctx.fillText('VILLA 512 STUDY NOTES', vx1 + 28, vy0 + 48);
  ctx.fillStyle = '#b68c4a';
  ctx.fillRect(vx1 + 28, vy0 + 58, 120, 2);

  ctx.fillStyle = '#3d342b';
  ctx.font = '12px Georgia, serif';
  const noteLines = [
    '1. Golden Ratio Arch:',
    '   φ = (1 + √5) / 2 ≈ 1.618',
    '   Springline H = 2.18 m',
    '',
    '2. Acoustic Vault Rings:',
    '   Outer Ø = 2.40 m',
    '   Inner Ø = 1.62 m',
    '',
    '3. Study Bench Module:',
    '   Top Y = 0.761 m marble',
    '   Blotter inlay = 3.5 mm',
    '',
    '4. Daylight Incidence:',
    '   North window 11:00 solar',
  ];
  noteLines.forEach((line, idx) => {
    ctx.fillText(line, vx1 + 28, vy0 + 84 + idx * 20);
  });

  // Mini geometry diagram inside notes panel
  ctx.strokeStyle = '#3d5875';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(vx1 + 135, vy0 + 474, 54, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(vx1 + 135, vy0 + 420);
  ctx.lineTo(vx1 + 182, vy0 + 501);
  ctx.lineTo(vx1 + 88, vy0 + 501);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = '#b8c8db';
  ctx.font = '11px monospace';
  ctx.fillText('INSCRIBED EQUILATERAL · 60°', vx1 + 36, vy0 + 554);

  // Bottom CAD status bar
  ctx.fillStyle = '#1d2532';
  ctx.fillRect(0, h - 24, w, 24);
  ctx.fillStyle = '#92a3b8';
  ctx.font = '11px monospace';
  ctx.fillText('GRID SNAP: ON   ORTHO: ON   X: 0.305   Y: 0.764   Z: 1.180   MM', 16, h - 8);

  return finalizeTex(c, true);
}

/**
 * Laptop recessed keyboard deck & micro-speaker grille texture
 */
function createKeyboardDeckTex() {
  const w = 1024;
  const h = 512;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');

  // Dark anodized keyboard recess background
  ctx.fillStyle = '#1b1d21';
  ctx.fillRect(0, 0, w, h);

  // Side speaker micro-perforations
  ctx.fillStyle = '#0e1013';
  for (const baseX of [18, w - 76]) {
    for (let y = 32; y < h - 32; y += 9) {
      for (let x = baseX; x < baseX + 58; x += 8) {
        ctx.beginPath();
        ctx.arc(x, y, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 6 rows of crisp chiclet keys
  const kLeft = 96;
  const kRight = w - 96;
  const kTop = 26;
  const kW = kRight - kLeft;
  const rowCounts = [14, 14, 14, 13, 12, 8];
  const rowHeights = [52, 68, 68, 68, 68, 72];
  const gap = 10;
  let curY = kTop;

  rowCounts.forEach((count, rIdx) => {
    const rh = rowHeights[rIdx];
    const totalGap = gap * (count - 1);
    const baseKeyW = (kW - totalGap) / count;
    let curX = kLeft;

    for (let k = 0; k < count; k++) {
      let kw = baseKeyW;
      if (rIdx === 5) {
        // Spacebar row
        const weights = [1.0, 1.0, 1.15, 4.6, 1.15, 1.0, 1.0, 1.0];
        const sumW = weights.reduce((a, b) => a + b, 0);
        kw = ((kW - totalGap) * weights[k]) / sumW;
      } else if (rIdx === 1 && k === count - 1) {
        kw = baseKeyW * 1.0;
      }

      // Key bevel shadow
      ctx.fillStyle = '#0b0c0f';
      ctx.fillRect(curX - 1, curY - 1, kw + 2, rh + 2);

      // Matte charcoal keycap
      const kg = ctx.createLinearGradient(curX, curY, curX, curY + rh);
      kg.addColorStop(0, '#2a2d33');
      kg.addColorStop(1, '#202227');
      ctx.fillStyle = kg;
      ctx.fillRect(curX, curY, kw, rh);

      // Delicate backlit key legend dot/glyph
      if (!(rIdx === 5 && k === 3)) {
        ctx.fillStyle = 'rgba(235,238,244,0.58)';
        ctx.fillRect(curX + kw * 0.36, curY + rh * 0.44, Math.min(14, kw * 0.28), 3);
      }
      curX += kw + gap;
    }
    curY += rh + gap;
  });

  return finalizeTex(c, true);
}

/**
 * Hand-drawn linen Architecture Sketchbook open spread texture (1024 × 768)
 */
function createSketchbookSpreadTex() {
  const w = 1024;
  const h = 768;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const rand = mulberry32(314);

  // Warm cream cotton rag paper
  ctx.fillStyle = '#f5ede0';
  ctx.fillRect(0, 0, w, h);

  // Subtle cold-press paper grain
  for (let i = 0; i < 6000; i++) {
    const x = rand() * w;
    const y = rand() * h;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(120,98,74,0.035)' : 'rgba(255,253,248,0.06)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Faint architectural dot/graph guide lines on right page
  ctx.fillStyle = 'rgba(122,110,96,0.18)';
  for (let x = 556; x < w - 36; x += 22) {
    for (let y = 52; y < h - 48; y += 22) {
      ctx.fillRect(x, y, 1.8, 1.8);
    }
  }

  // Center spine gutter shadow
  const gutter = ctx.createLinearGradient(w * 0.5 - 56, 0, w * 0.5 + 56, 0);
  gutter.addColorStop(0, 'rgba(65,50,34,0)');
  gutter.addColorStop(0.42, 'rgba(65,50,34,0.18)');
  gutter.addColorStop(0.5, 'rgba(42,30,18,0.34)');
  gutter.addColorStop(0.58, 'rgba(65,50,34,0.16)');
  gutter.addColorStop(1, 'rgba(65,50,34,0)');
  ctx.fillStyle = gutter;
  ctx.fillRect(w * 0.5 - 56, 0, 112, h);

  // LEFT PAGE: Hand-drawn Architectural Arch Elevation & Proportions
  ctx.strokeStyle = '#383028';
  ctx.lineWidth = 2.0;
  // Double elevation frame
  ctx.strokeRect(48, 56, 412, 650);

  // Header title
  ctx.fillStyle = '#2f2720';
  ctx.font = 'italic 22px Georgia, serif';
  ctx.fillText('Study IV — Arched Loggia', 72, 102);
  ctx.strokeStyle = 'rgba(90,74,58,0.45)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(72, 114);
  ctx.lineTo(426, 114);
  ctx.stroke();

  // Construction axis & golden circles (light graphite)
  ctx.strokeStyle = 'rgba(95,86,74,0.38)';
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(254, 148);
  ctx.lineTo(254, 580);
  ctx.moveTo(92, 340);
  ctx.lineTo(416, 340);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(254, 340, 128, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Main arched portico sketch (hand-inked double passes)
  ctx.strokeStyle = '#2e2721';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(254, 340, 114, Math.PI, 0);
  ctx.lineTo(368, 560);
  ctx.lineTo(140, 560);
  ctx.closePath();
  ctx.stroke();

  // Inner arch recess + shadow hatching
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.arc(254, 340, 82, Math.PI, 0);
  ctx.lineTo(336, 560);
  ctx.moveTo(172, 340);
  ctx.lineTo(172, 560);
  ctx.stroke();

  // Architectural diagonal hatching inside shadow arch
  ctx.strokeStyle = 'rgba(58,48,38,0.36)';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 16; i++) {
    const yy = 278 + i * 16;
    ctx.beginPath();
    ctx.moveTo(178, yy);
    ctx.lineTo(214, yy - 24);
    ctx.stroke();
  }

  // Stepped travertine plinth
  ctx.strokeStyle = '#2e2721';
  ctx.lineWidth = 2.1;
  ctx.strokeRect(112, 560, 284, 18);
  ctx.strokeRect(98, 578, 312, 16);

  // Dimension ticks & handwritten captions
  ctx.fillStyle = '#4a3d31';
  ctx.font = '14px Georgia, serif';
  ctx.fillText('R = 1.42 m', 268, 286);
  ctx.fillText('SCALE  1 : 20  ·  HONED TRAVERTINE', 94, 636);
  ctx.font = 'italic 13px Georgia, serif';
  ctx.fillStyle = '#6b5a49';
  ctx.fillText('Fig. 12 — Warm indirect cove lighting along inner intrados', 78, 672);

  // RIGHT PAGE: Skylight Vault Study + Handwritten Notes
  ctx.fillStyle = '#2e2721';
  ctx.font = 'italic 22px Georgia, serif';
  ctx.fillText('Vault & Proportions', 562, 102);

  // Concentric oculus sketch
  const cx = 752;
  const cy = 248;
  ctx.strokeStyle = '#332b23';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(cx, cy, 98, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, 66, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(150,94,54,0.65)';
  ctx.beginPath();
  ctx.arc(cx, cy, 38, 0, Math.PI * 2);
  ctx.stroke();
  // Radial ribs
  ctx.strokeStyle = 'rgba(56,46,38,0.42)';
  ctx.lineWidth = 1.1;
  for (let a = 0; a < 12; a++) {
    const th = (a / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(th) * 38, cy + Math.sin(th) * 38);
    ctx.lineTo(cx + Math.cos(th) * 98, cy + Math.sin(th) * 98);
    ctx.stroke();
  }

  // Handwritten study notes & equations
  ctx.fillStyle = '#393028';
  ctx.font = 'italic 17px Georgia, serif';
  const lines = [
    '• Golden proportion:  a / b = 1.618',
    '• Twin plaster rings nested above desk',
    '• Soft warm LED wash (2700 K) in cove',
    '• Check brass rail clearance (20 mm)',
    '• Sketch botanical shadows at 4 PM',
  ];
  lines.forEach((txt, i) => {
    const y = 410 + i * 38;
    ctx.fillText(txt, 566, y);
    ctx.strokeStyle = 'rgba(120,104,88,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(566, y + 8);
    ctx.lineTo(954, y + 8);
    ctx.stroke();
  });

  // Small geometric sketch at bottom right
  ctx.strokeStyle = '#7d4d32';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(584, 616, 134, 82);
  ctx.beginPath();
  ctx.moveTo(584, 698);
  ctx.lineTo(667, 616);
  ctx.lineTo(718, 698);
  ctx.stroke();
  ctx.fillStyle = '#7d4d32';
  ctx.font = '13px monospace';
  ctx.fillText('1 : 1.618', 744, 664);

  return finalizeTex(c, true);
}

/**
 * Hardcover Encyclopedia Cover & Spine Textures
 */
function createEncyclopediaCoverTex({ baseHex, inkHex, accentHex, title, subtitle, seed }) {
  const w = 512;
  const h = 640;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  drawLinenWeave(ctx, w, h, baseHex, seed);

  // Subtle book edge patina
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.25, w * 0.5, h * 0.5, h * 0.65);
  vig.addColorStop(0, 'rgba(255,250,242,0.06)');
  vig.addColorStop(1, 'rgba(10,8,6,0.22)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // Double gold-foil debossed border
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3;
  ctx.strokeRect(36, 40, w - 72, h - 80);
  ctx.lineWidth = 1.2;
  ctx.strokeRect(46, 50, w - 92, h - 100);

  // Spine hinge groove
  ctx.fillStyle = 'rgba(0,0,0,0.24)';
  ctx.fillRect(24, 0, 4, h);

  // Gold-foil architectural compass emblem
  const cx = w * 0.5;
  const cy = 415;
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 58, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 44, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy - 68);
  ctx.lineTo(cx + 12, cy);
  ctx.lineTo(cx, cy + 68);
  ctx.lineTo(cx - 12, cy);
  ctx.closePath();
  ctx.stroke();

  // Foil typography
  ctx.fillStyle = inkHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 38px Georgia, "Times New Roman", serif';
  const lines = title.split('\n');
  lines.forEach((line, idx) => {
    ctx.fillText(line.split('').join('\u200A'), cx, 165 + idx * 52);
  });

  ctx.fillStyle = accentHex;
  ctx.fillRect(cx - 56, 266, 112, 2);
  ctx.font = '400 15px -apple-system, Helvetica, Arial, sans-serif';
  ctx.fillStyle = inkHex;
  ctx.fillText(subtitle.toUpperCase().split('').join(' '), cx, 294);
  ctx.font = '400 13px Georgia, serif';
  ctx.fillText('ROYAL LIBRARY · VILLA 512', cx, h - 78);

  return finalizeTex(c, true);
}

function createEncyclopediaSpineTex({ baseHex, inkHex, accentHex, spineText, seed }) {
  const w = 512;
  const h = 128;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  drawLinenWeave(ctx, w, h, baseHex, seed);

  // Gold foil spine bands
  ctx.fillStyle = accentHex;
  [36, 44, w - 42, w - 50].forEach((x) => ctx.fillRect(x, 0, 4, h));

  ctx.fillStyle = inkHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 26px Georgia, "Times New Roman", serif';
  ctx.fillText(spineText.toUpperCase().split('').join('\u200A'), w * 0.5, h * 0.52);

  return finalizeTex(c, true);
}

/**
 * Brass Architectural Scale Ruler Engraved Millimeter Marks Texture
 */
function createRulerScaleTex() {
  const w = 1024;
  const h = 128;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#cdb07a';
  ctx.fillRect(0, 0, w, h);

  // Brushed brass horizontal streaks
  const rand = mulberry32(733);
  for (let y = 0; y < h; y += 2) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,246,220,0.08)' : 'rgba(92,70,38,0.07)';
    ctx.fillRect(0, y, w, 1);
  }

  // Crisp engraved metric millimeter & centimeter ticks
  ctx.strokeStyle = '#332615';
  ctx.fillStyle = '#2d2112';
  ctx.font = 'bold 20px -apple-system, Helvetica, sans-serif';
  ctx.textAlign = 'center';
  const pad = 42;
  const usable = w - pad * 2;
  const totalMM = 150;
  for (let mm = 0; mm <= totalMM; mm++) {
    const x = pad + (mm / totalMM) * usable;
    const isCM = mm % 10 === 0;
    const isHalf = mm % 5 === 0;
    const tickLen = isCM ? 42 : isHalf ? 28 : 16;
    ctx.lineWidth = isCM ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, tickLen);
    ctx.stroke();
    if (isCM) {
      ctx.fillText(String(mm / 10), x, 68);
    }
  }
  ctx.font = '600 16px Georgia, serif';
  ctx.fillText('1 : 20   ·   VILLA 512 BRASS SCALE   ·   CM', w * 0.5, 108);
  return finalizeTex(c, true);
}

/**
 * Tablet Screen Texture: Classical Music Score + Geometry Homework Split Sheet
 */
function createTabletScreenTex() {
  const w = 1024;
  const h = 720;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');

  // Sleek obsidian app chrome + warm cream paper workspace
  ctx.fillStyle = '#1b1d22';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#faf5eb';
  ctx.fillRect(18, 44, w - 36, h - 62);

  // Top tablet app bar
  ctx.fillStyle = '#d4c3a3';
  ctx.font = '500 14px -apple-system, Helvetica, sans-serif';
  ctx.fillText('♪  Conservatoire Folio  |  Nocturne Op. 9 No. 2 & Geometry Lab', 26, 28);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#9ea6b2';
  ctx.fillText('10:10   ·   94% ▮', w - 26, 28);
  ctx.textAlign = 'left';

  // Vertical divider between Music Score (left) and Geometry Homework (right)
  ctx.strokeStyle = 'rgba(84,70,54,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w * 0.54, 62);
  ctx.lineTo(w * 0.54, h - 36);
  ctx.stroke();

  // LEFT HALF: Classical Music Score
  ctx.fillStyle = '#251e18';
  ctx.textAlign = 'center';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText('NOCTURNE IN E♭ MAJOR', 286, 94);
  ctx.font = 'italic 14px Georgia, serif';
  ctx.fillStyle = '#5c4e40';
  ctx.fillText('Andante · espressivo  (Op. 9, No. 2)', 286, 118);
  ctx.textAlign = 'left';

  const drawGrandStaff = (topY, seedOffset) => {
    const rand = mulberry32(900 + seedOffset);
    const sx0 = 48;
    const sx1 = 526;
    ctx.strokeStyle = '#2c251e';
    ctx.lineWidth = 1.4;
    // Treble & bass 5-line staves
    for (const stY of [topY, topY + 62]) {
      for (let l = 0; l < 5; l++) {
        ctx.beginPath();
        ctx.moveTo(sx0, stY + l * 8);
        ctx.lineTo(sx1, stY + l * 8);
        ctx.stroke();
      }
    }
    // Left brace & barlines
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(sx0, topY);
    ctx.lineTo(sx0, topY + 94);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    [206, 366, sx1].forEach((bx) => {
      ctx.beginPath();
      ctx.moveTo(bx, topY);
      ctx.lineTo(bx, topY + 94);
      ctx.stroke();
    });

    // Stylised clef marks
    ctx.fillStyle = '#241e18';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.fillText('𝄞', sx0 + 6, topY + 28);
    ctx.font = 'bold 28px Georgia, serif';
    ctx.fillText('𝄢', sx0 + 8, topY + 86);

    // Musical notes with stems & beams
    for (let m = 0; m < 3; m++) {
      const mStart = sx0 + 52 + m * 158;
      let prevX = 0;
      let prevStemY = 0;
      for (let n = 0; n < 4; n++) {
        const nx = mStart + n * 34;
        const ny = topY + 4 + Math.floor(rand() * 7) * 4;
        // Note head
        ctx.fillStyle = '#221c16';
        ctx.beginPath();
        ctx.ellipse(nx, ny, 5.2, 3.8, -0.32, 0, Math.PI * 2);
        ctx.fill();
        // Stem
        ctx.strokeStyle = '#221c16';
        ctx.lineWidth = 1.6;
        const stemY = ny - 26;
        ctx.beginPath();
        ctx.moveTo(nx + 4.5, ny);
        ctx.lineTo(nx + 4.5, stemY);
        ctx.stroke();
        // Beam pairs
        if (n % 2 === 1) {
          ctx.lineWidth = 3.6;
          ctx.beginPath();
          ctx.moveTo(prevX + 4.5, prevStemY);
          ctx.lineTo(nx + 4.5, stemY);
          ctx.stroke();
        }
        prevX = nx;
        prevStemY = stemY;

        // Bass accompaniment chord
        const bny = topY + 66 + Math.floor(rand() * 5) * 5;
        ctx.beginPath();
        ctx.ellipse(nx, bny, 4.8, 3.6, -0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(nx - 4.2, bny);
        ctx.lineTo(nx - 4.2, bny + 22);
        ctx.stroke();
      }
    }

    // Expression slur
    ctx.strokeStyle = '#3c3024';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(sx0 + 60, topY - 10);
    ctx.quadraticCurveTo(sx0 + 180, topY - 26, sx0 + 310, topY - 10);
    ctx.stroke();
  };

  drawGrandStaff(164, 1);
  drawGrandStaff(324, 2);
  drawGrandStaff(484, 3);

  // Subtle stylus markup highlight in warm amber
  ctx.fillStyle = 'rgba(219,165,68,0.22)';
  ctx.fillRect(216, 314, 142, 42);
  ctx.fillStyle = '#995526';
  ctx.font = 'italic 13px Georgia, serif';
  ctx.fillText('rit. gently here ↗', 226, 304);

  // RIGHT HALF: Geometry Homework Grid & Proof
  const gx0 = 576;
  ctx.strokeStyle = 'rgba(110,145,180,0.16)';
  ctx.lineWidth = 1;
  for (let x = gx0; x < w - 34; x += 22) {
    ctx.beginPath();
    ctx.moveTo(x, 66);
    ctx.lineTo(x, h - 38);
    ctx.stroke();
  }
  for (let y = 66; y < h - 38; y += 22) {
    ctx.beginPath();
    ctx.moveTo(gx0, y);
    ctx.lineTo(w - 34, y);
    ctx.stroke();
  }

  ctx.fillStyle = '#24344c';
  ctx.font = 'bold 20px Georgia, serif';
  ctx.fillText('Geometry · Circle Theorems', gx0 + 14, 96);

  // Inscribed right triangle diagram
  const dcx = gx0 + 206;
  const dcy = 244;
  const dr = 98;
  ctx.strokeStyle = '#254b7a';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(dcx, dcy, dr, 0, Math.PI * 2);
  ctx.stroke();
  // Diameter & triangle
  ctx.strokeStyle = '#1f2b3a';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(dcx - dr, dcy);
  ctx.lineTo(dcx + dr, dcy);
  ctx.lineTo(dcx + 36, dcy - 91);
  ctx.closePath();
  ctx.stroke();
  // Right-angle marker
  ctx.strokeStyle = '#b44d32';
  ctx.lineWidth = 2;
  ctx.strokeRect(dcx + 27, dcy - 82, 12, 12);

  // Vertex labels
  ctx.fillStyle = '#1f2b3a';
  ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText('A', dcx - dr - 18, dcy + 6);
  ctx.fillText('B', dcx + dr + 8, dcy + 6);
  ctx.fillText('C (90°)', dcx + 30, dcy - 102);
  ctx.fillText('O', dcx - 6, dcy + 20);

  // Handwritten blue-ink proof lines
  ctx.fillStyle = '#1d4478';
  ctx.font = 'italic 17px Georgia, serif';
  const proof = [
    'Thales Theorem Proof:',
    'OA = OB = OC = r  (radii)',
    '∠OAC = ∠OCA = α',
    '∠OBC = ∠OCB = β',
    '2α + 2β = 180°  ⇒  α + β = 90°  ✓',
    '∴  ∠ACB is always a right angle.',
  ];
  proof.forEach((line, idx) => {
    ctx.fillText(line, gx0 + 18, 404 + idx * 38);
  });

  return finalizeTex(c, true);
}

/**
 * Open Hardcover Literature / Natural Science Textbook Spread Texture (1024 × 768)
 */
function createTextbookSpreadTex() {
  const w = 1024;
  const h = 768;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const rand = mulberry32(612);

  // Warm antique ivory book paper
  ctx.fillStyle = '#f3ebd8';
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 4500; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(130,108,80,0.03)' : 'rgba(255,252,244,0.05)';
    ctx.fillRect(rand() * w, rand() * h, 2, 2);
  }

  // Spine gutter shading
  const gutter = ctx.createLinearGradient(w * 0.5 - 58, 0, w * 0.5 + 58, 0);
  gutter.addColorStop(0, 'rgba(60,44,28,0)');
  gutter.addColorStop(0.42, 'rgba(60,44,28,0.18)');
  gutter.addColorStop(0.5, 'rgba(38,26,14,0.36)');
  gutter.addColorStop(0.58, 'rgba(60,44,28,0.17)');
  gutter.addColorStop(1, 'rgba(60,44,28,0)');
  ctx.fillStyle = gutter;
  ctx.fillRect(w * 0.5 - 58, 0, 116, h);

  // Running headers & page numbers
  ctx.fillStyle = '#5c4e3e';
  ctx.font = '13px Georgia, serif';
  ctx.fillText('142', 56, 56);
  ctx.textAlign = 'center';
  ctx.fillText('CHAPTER VII  ·  OPTICS & NATURAL FORM', 268, 56);
  ctx.fillText('BOTANICAL SYMMETRY', 756, 56);
  ctx.textAlign = 'right';
  ctx.fillText('143', w - 56, 56);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(92,78,62,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(56, 68);
  ctx.lineTo(466, 68);
  ctx.moveTo(558, 68);
  ctx.lineTo(w - 56, 68);
  ctx.stroke();

  // LEFT PAGE: Crisp serif typography + Optical Prism Diagram
  ctx.fillStyle = '#2b241d';
  ctx.font = 'bold 42px Georgia, serif';
  ctx.fillText('L', 62, 126);

  ctx.font = '13.5px Georgia, serif';
  const drawTextBlock = (x, yStart, width, numLines, indentFirst = 0) => {
    for (let i = 0; i < numLines; i++) {
      const lx = i < 2 ? x + indentFirst : x;
      const lw = (i === numLines - 1 ? 0.68 : 0.94 + rand() * 0.06) * (width - (i < 2 ? indentFirst : 0));
      const ly = yStart + i * 21;
      // Simulated realistic crisp printed word segments
      let cx = lx;
      while (cx < lx + lw - 12) {
        const wordW = 16 + rand() * 44;
        const clamped = Math.min(wordW, lx + lw - cx);
        ctx.fillStyle = 'rgba(42,35,28,0.82)';
        ctx.fillRect(cx, ly, clamped, 3.2);
        ctx.fillStyle = 'rgba(42,35,28,0.34)';
        ctx.fillRect(cx, ly + 3.2, clamped, 1.4);
        cx += clamped + 7 + rand() * 4;
      }
    }
  };

  drawTextBlock(62, 94, 400, 9, 36);

  // Optical Refraction Prism Figure box
  ctx.strokeStyle = 'rgba(72,58,44,0.45)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(72, 304, 380, 206);

  // Glass prism triangle
  ctx.fillStyle = 'rgba(180,206,220,0.28)';
  ctx.strokeStyle = '#2c251d';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(262, 336);
  ctx.lineTo(328, 456);
  ctx.lineTo(196, 456);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Incoming light beam & refracted spectrum rays
  ctx.strokeStyle = '#383028';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(100, 422);
  ctx.lineTo(222, 406);
  ctx.stroke();
  const spectrum = ['#b84232', '#c87e2e', '#b9a632', '#3d7c54', '#335c8a'];
  spectrum.forEach((col, i) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(222, 406);
    ctx.lineTo(298, 402 + i * 6);
    ctx.lineTo(426, 388 + i * 16);
    ctx.stroke();
  });
  ctx.fillStyle = '#4e4134';
  ctx.font = 'italic 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Fig. 7.4 — Dispersion of white light through a crown-glass prism.', 262, 492);
  ctx.textAlign = 'left';

  drawTextBlock(62, 536, 400, 8, 0);

  // RIGHT PAGE: Vintage Botanical Plate + Editorial Notes
  ctx.strokeStyle = 'rgba(58,82,62,0.5)';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(574, 96, 376, 384);
  ctx.strokeStyle = 'rgba(58,82,62,0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(582, 104, 360, 368);

  // Botanical stem & graceful paired fern leaves
  ctx.strokeStyle = '#35523b';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(756, 444);
  ctx.quadraticCurveTo(738, 290, 774, 134);
  ctx.stroke();

  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    const sy = 412 - t * 244;
    const sx = 754 + Math.sin(t * 2.2) * 8;
    const leafLen = 68 - Math.abs(t - 0.42) * 58;
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(dir * (0.48 + t * 0.25));
      ctx.fillStyle = i % 2 === 0 ? 'rgba(66,104,70,0.72)' : 'rgba(84,122,82,0.68)';
      ctx.strokeStyle = '#2c4632';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(dir * leafLen * 0.5, -16, dir * leafLen, -4);
      ctx.quadraticCurveTo(dir * leafLen * 0.5, 16, 0, 0);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.fillStyle = '#374436';
  ctx.textAlign = 'center';
  ctx.font = 'italic 16px Georgia, serif';
  ctx.fillText('Plate XIV — Adiantum capillus-veneris', 762, 506);
  ctx.textAlign = 'left';

  drawTextBlock(566, 536, 396, 8, 0);

  return finalizeTex(c, true);
}

/**
 * Mini Analog Desk Clock Champagne Sunburst Dial (512 × 512)
 */
function createClockDialTex() {
  const s = 512;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');
  const cx = s * 0.5;
  const cy = s * 0.5;

  const grad = ctx.createRadialGradient(cx, cy * 0.85, s * 0.04, cx, cy, s * 0.5);
  grad.addColorStop(0, '#fbf6ec');
  grad.addColorStop(0.74, '#eadec9');
  grad.addColorStop(1, '#cfc0a7');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  ctx.strokeStyle = 'rgba(72,58,44,0.34)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.40, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2 - Math.PI * 2 * 0.25;
    const isHour = i % 5 === 0;
    const isQuarter = i % 15 === 0;
    const rOut = s * 0.44;
    const rIn = isQuarter ? s * 0.34 : isHour ? s * 0.365 : s * 0.414;
    ctx.strokeStyle = isHour ? '#29211a' : 'rgba(54,44,35,0.46)';
    ctx.lineWidth = isQuarter ? 7 : isHour ? 4.4 : 1.7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
    ctx.lineTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
    ctx.stroke();
  }

  ctx.fillStyle = '#382d22';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 22px Georgia, serif';
  ctx.fillText('V I L L A', cx, cy - s * 0.14);
  ctx.font = '400 13px -apple-system, Helvetica, sans-serif';
  ctx.globalAlpha = 0.7;
  ctx.fillText('512 · GENÈVE', cx, cy + s * 0.21);
  ctx.globalAlpha = 1;

  return finalizeTex(c, true);
}

// ---------------------------------------------------------------------------
// Shared Sub-Builders (Open Arched Books, Hardcover Books, Pencils, Pens)
// ---------------------------------------------------------------------------

/**
 * Watertight curved arched page block for open books/sketchbooks.
 * Local orientation:
 *   Spine along X ([-pageH/2 .. +pageH/2])
 *   Left page at +Z (user's left when facing -X), Right page at -Z (user's right)
 *   Bottom of page at +X (near user), Top of page at -X (toward wall)
 */
function createArchedPageBlockMesh({ pageW, pageH, blockT, archH, spreadTex, edgeTex }) {
  const group = new THREE.Group();
  const segU = 44;
  const segV = 12;

  const evalY = (u) => {
    const t = Math.abs(u - 0.5) * 2; // 0 at spine, 1 at outer fore-edge
    const gutterLift = 1 - Math.exp(-t * 9.5);
    const crown = Math.sin(Math.pow(t, 0.62) * Math.PI) * archH;
    return 0.002 + gutterLift * blockT + crown;
  };

  // Top arched printed page surface (+Y normals)
  const topPos = [];
  const topUv = [];
  const topIdx = [];
  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const x = (0.5 - v) * pageH; // v=0 -> +pageH/2 (bottom), v=1 -> -pageH/2 (top)
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const z = (0.5 - u) * (pageW * 2); // u=0 -> +pageW (left), u=1 -> -pageW (right)
      topPos.push(x, evalY(u), z);
      topUv.push(u, v);
    }
  }
  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = (iv + 1) * stride + iu + 1;
      const d = (iv + 1) * stride + iu;
      // Verified T_u (-Z) x T_v (-X) = +Y
      topIdx.push(a, b, c, a, c, d);
    }
  }
  const topGeo = new THREE.BufferGeometry();
  topGeo.setAttribute('position', new THREE.Float32BufferAttribute(topPos, 3));
  topGeo.setAttribute('uv', new THREE.Float32BufferAttribute(topUv, 2));
  topGeo.setIndex(topIdx);
  topGeo.computeVertexNormals();

  const topMat = new THREE.MeshStandardMaterial({
    map: spreadTex,
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.25,
  });
  group.add(new THREE.Mesh(topGeo, topMat));

  // Side page-block skirt walls (striated cream pages)
  const sidePos = [];
  const sideUv = [];
  const sideIdx = [];
  let vBase = 0;

  const pushQuad = (p0, p1, p2, p3, u0, u1) => {
    sidePos.push(...p0, ...p1, ...p2, ...p3);
    sideUv.push(u0, 0, u1, 0, u1, 1, u0, 1);
    sideIdx.push(vBase, vBase + 1, vBase + 2, vBase, vBase + 2, vBase + 3);
    vBase += 4;
  };

  // Tail edge (+X, v=0) & Head edge (-X, v=1)
  for (let iu = 0; iu < segU; iu++) {
    const u0 = iu / segU;
    const u1 = (iu + 1) / segU;
    const z0 = (0.5 - u0) * (pageW * 2);
    const z1 = (0.5 - u1) * (pageW * 2);
    const y0 = evalY(u0);
    const y1 = evalY(u1);
    // Tail (+X facing outward): p0=(+X,0,z0), p1=(+X,0,z1) -> edge is -Z, up is +Y -> (-Z)x(+Y) = -X; reverse order for +X!
    pushQuad(
      [pageH * 0.5, 0, z1],
      [pageH * 0.5, 0, z0],
      [pageH * 0.5, y0, z0],
      [pageH * 0.5, y1, z1],
      u1,
      u0
    );
    // Head (-X facing outward)
    pushQuad(
      [-pageH * 0.5, 0, z0],
      [-pageH * 0.5, 0, z1],
      [-pageH * 0.5, y1, z1],
      [-pageH * 0.5, y0, z0],
      u0,
      u1
    );
  }

  // Left fore-edge (+Z, u=0) & Right fore-edge (-Z, u=1)
  const yEdge = evalY(0);
  // +Z outward: (-X -> +X) x (+Y) = (+X)x(+Y) = +Z
  pushQuad(
    [-pageH * 0.5, 0, pageW],
    [pageH * 0.5, 0, pageW],
    [pageH * 0.5, yEdge, pageW],
    [-pageH * 0.5, yEdge, pageW],
    0,
    1
  );
  // -Z outward
  pushQuad(
    [pageH * 0.5, 0, -pageW],
    [-pageH * 0.5, 0, -pageW],
    [-pageH * 0.5, yEdge, -pageW],
    [pageH * 0.5, yEdge, -pageW],
    0,
    1
  );

  const sideGeo = new THREE.BufferGeometry();
  sideGeo.setAttribute('position', new THREE.Float32BufferAttribute(sidePos, 3));
  sideGeo.setAttribute('uv', new THREE.Float32BufferAttribute(sideUv, 2));
  sideGeo.setIndex(sideIdx);
  sideGeo.computeVertexNormals();

  const sideMat = new THREE.MeshStandardMaterial({
    map: edgeTex,
    roughness: 0.90,
    metalness: 0.0,
    envMapIntensity: 0.22,
  });
  group.add(new THREE.Mesh(sideGeo, sideMat));

  return { group, evalY };
}

/**
 * Sharpened Hexagonal Wooden Pencil (lying along local +Y from tip=0 to eraser=length)
 */
function buildHexPencil({ length = 0.168, radius = 0.0036, bodyHex = '#b57b42', eraserHex = '#d8a09c', brassMat }) {
  const g = new THREE.Group();
  const tipLen = 0.0065;
  const coneLen = 0.017;
  const ferruleLen = 0.012;
  const eraserLen = 0.007;
  const shaftLen = length - tipLen - coneLen - ferruleLen - eraserLen;

  // Graphite point
  const leadMat = new THREE.MeshStandardMaterial({ color: 0x222326, roughness: 0.45, metalness: 0.15 });
  const lead = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.34, tipLen, 8), leadMat);
  lead.rotation.x = Math.PI;
  lead.position.y = tipLen * 0.5;
  g.add(lead);

  // Exposed sharpened cedar wood cone
  const cedarMat = new THREE.MeshStandardMaterial({ color: 0xd9b388, roughness: 0.84, metalness: 0.0 });
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.34, coneLen, 6), cedarMat);
  cone.position.y = tipLen + coneLen * 0.5;
  g.add(cone);

  // Lacquered hexagonal barrel
  const barrelMat = new THREE.MeshPhysicalMaterial({
    color: bodyHex,
    roughness: 0.42,
    metalness: 0.02,
    clearcoat: 0.35,
    clearcoatRoughness: 0.3,
  });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, shaftLen, 6), barrelMat);
  shaft.position.y = tipLen + coneLen + shaftLen * 0.5;
  g.add(shaft);

  // Brass crimp ferrule
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.03, radius * 1.03, ferruleLen, 14), brassMat);
  ferrule.position.y = tipLen + coneLen + shaftLen + ferruleLen * 0.5;
  g.add(ferrule);

  // Soft matte eraser tip
  const eraserMat = new THREE.MeshStandardMaterial({ color: eraserHex, roughness: 0.92, metalness: 0.0 });
  const eraser = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.96, radius * 0.96, eraserLen, 12), eraserMat);
  eraser.position.y = tipLen + coneLen + shaftLen + ferruleLen + eraserLen * 0.5;
  g.add(eraser);

  return g;
}

/**
 * Luxury Lacquer & Gold-Nib Fountain Pen (aligned along local +X, centered at X=0)
 */
function buildFountainPen({ brassMat, capped = false, lacquerHex = '#17191d' }) {
  const g = new THREE.Group();
  const lacquerMat = new THREE.MeshPhysicalMaterial({
    color: lacquerHex,
    roughness: 0.14,
    metalness: 0.05,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
  });
  const goldMat = brassMat.clone();
  goldMat.color.setHex(0xdfc084);
  goldMat.roughness = 0.2;
  goldMat.metalness = 0.94;

  // Tapered main barrel
  const barrelProfile = [
    new THREE.Vector2(0.0005, 0.0),
    new THREE.Vector2(0.0038, 0.005),
    new THREE.Vector2(0.0054, 0.032),
    new THREE.Vector2(0.0058, 0.082),
    new THREE.Vector2(0.0046, 0.098),
    new THREE.Vector2(0.0036, 0.104),
  ];
  const barrelGeo = new THREE.LatheGeometry(barrelProfile, 20);
  barrelGeo.rotateZ(-Math.PI * 0.5);
  const barrel = new THREE.Mesh(barrelGeo, lacquerMat);
  barrel.position.x = -0.062;
  g.add(barrel);

  // Brass mid-band & tail finial ring
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.0036, 20), goldMat);
  band.rotation.z = Math.PI * 0.5;
  band.position.x = 0.020;
  g.add(band);

  if (capped) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0064, 0.0061, 0.054, 20), lacquerMat);
    cap.rotation.z = Math.PI * 0.5;
    cap.position.x = 0.046;
    g.add(cap);
    const capCrown = new THREE.Mesh(new THREE.SphereGeometry(0.0061, 16, 12), goldMat);
    capCrown.position.x = 0.072;
    g.add(capCrown);
    const clip = new THREE.Mesh(new RoundedBoxGeometry(0.038, 0.0018, 0.0024, 2, 0.0006), goldMat);
    clip.position.set(0.048, 0.0074, 0);
    g.add(clip);
  } else {
    // Exposed engraved 18k gold nib
    const nibShape = new THREE.Shape();
    nibShape.moveTo(0, -0.0032);
    nibShape.quadraticCurveTo(0.008, -0.0036, 0.020, 0);
    nibShape.quadraticCurveTo(0.008, 0.0036, 0, 0.0032);
    nibShape.closePath();
    const nibGeo = new THREE.ExtrudeGeometry(nibShape, { depth: 0.0009, bevelEnabled: false });
    nibGeo.rotateX(Math.PI * 0.5);
    const nib = new THREE.Mesh(nibGeo, goldMat);
    nib.position.set(0.041, 0.001, 0);
    g.add(nib);

    // Black feed under nib
    const feed = new THREE.Mesh(new THREE.ConeGeometry(0.0028, 0.017, 10), lacquerMat);
    feed.rotation.z = -Math.PI * 0.5;
    feed.position.set(0.049, -0.0006, 0);
    g.add(feed);
  }

  return g;
}

/**
 * Tailored Linen-Bound Study Encyclopedia
 */
function buildEncyclopedia({
  width,
  height,
  depth,
  coverHex,
  inkHex,
  accentHex,
  title,
  subtitle,
  spineText,
  ribbonHex,
  seed,
  pageEdgeMat,
}) {
  const book = new THREE.Group();
  const boardT = Math.min(0.0036, height * 0.14);
  const pageH = height - boardT * 2;
  const overhang = 0.0038;

  const coverTex = createEncyclopediaCoverTex({ baseHex: coverHex, inkHex, accentHex, title, subtitle, seed });
  const spineTex = createEncyclopediaSpineTex({ baseHex: coverHex, inkHex, accentHex, spineText, seed: seed + 13 });

  const boardMat = new THREE.MeshPhysicalMaterial({
    color: coverHex,
    roughness: 0.85,
    metalness: 0.0,
    sheen: 0.2,
    sheenRoughness: 0.82,
    sheenColor: new THREE.Color(0xf4ede0),
    envMapIntensity: 0.34,
  });

  const topMat = boardMat.clone();
  topMat.map = coverTex;
  topMat.color.setHex(0xffffff);

  const spineMat = boardMat.clone();
  spineMat.map = spineTex;
  spineMat.color.setHex(0xffffff);

  // Bottom board
  const botBoard = new THREE.Mesh(new RoundedBoxGeometry(width, boardT, depth, 2, 0.0008), boardMat);
  botBoard.position.y = boardT * 0.5;
  book.add(botBoard);

  // Top board with gold-foil cover artwork on +Y face
  const topBoardMats = [boardMat, boardMat, topMat, boardMat, boardMat, boardMat];
  const topBoard = new THREE.Mesh(new THREE.BoxGeometry(width, boardT, depth), topBoardMats);
  topBoard.position.y = height - boardT * 0.5;
  book.add(topBoard);

  // Recessed cream page block
  const pageW = width - overhang * 1.4;
  const pageD = depth - overhang * 2;
  const pages = new THREE.Mesh(new THREE.BoxGeometry(pageW, pageH, pageD), pageEdgeMat);
  pages.position.set(overhang * 0.25, boardT + pageH * 0.5, 0);
  book.add(pages);

  // Curved rounded cloth spine along +X (facing room!)
  const spineR = height * 0.5;
  const spineGeo = new THREE.CylinderGeometry(spineR, spineR, depth, 18, 1, true, 0, Math.PI);
  spineGeo.rotateX(Math.PI * 0.5);
  const spine = new THREE.Mesh(spineGeo, spineMat);
  spine.position.set(width * 0.5 - spineR * 0.15, height * 0.5, 0);
  book.add(spine);

  // Raised debossed spine ribs
  for (const zOff of [-depth * 0.38, -depth * 0.33, depth * 0.33, depth * 0.38]) {
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(spineR + 0.0006, 0.0009, 8, 16, Math.PI),
      boardMat
    );
    rib.rotation.y = Math.PI * 0.5;
    rib.position.set(width * 0.5 - spineR * 0.15, height * 0.5, zOff);
    book.add(rib);
  }

  // Subtle peeking silk bookmark ribbon at fore-edge
  const ribbonMat = new THREE.MeshStandardMaterial({ color: ribbonHex, roughness: 0.72, side: THREE.DoubleSide });
  const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.0009, 0.0075), ribbonMat);
  ribbon.position.set(-width * 0.5 - 0.005, boardT + pageH * 0.36, depth * 0.12);
  ribbon.rotation.y = 0.22;
  book.add(ribbon);

  return book;
}

// ============================================================================
// DESK 1 BUILDERS (North — Young Architect / Explorer)
// ============================================================================

/**
 * 1.1 Sleek Open Aluminum Ultrabook Pro (108° open lid, backlit CAD floor-plan)
 * Local: front edge / screen faces +Z, width along X.
 */
function buildAluminumLaptop() {
  const laptop = new THREE.Group();
  laptop.name = 'Desk1_AluminumLaptop';

  const baseW = 0.294;
  const baseH = 0.0096;
  const baseD = 0.204;

  const aluMat = new THREE.MeshPhysicalMaterial({
    color: 0xc8c9cc,
    roughness: 0.28,
    metalness: 0.88,
    clearcoat: 0.18,
    clearcoatRoughness: 0.34,
    envMapIntensity: 1.05,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x16181c,
    roughness: 0.42,
    metalness: 0.2,
  });

  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x1a1b1e,
    roughness: 0.9,
    metalness: 0.0,
  });

  // 4 rubber micro-feet (inset so all 4 sit squarely on blotter)
  const footH = 0.0016;
  for (const fx of [-baseW * 0.40, baseW * 0.40]) {
    for (const fz of [-baseD * 0.37, baseD * 0.37]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.0085, footH, 16), rubberMat);
      foot.position.set(fx, footH * 0.5, fz);
      laptop.add(foot);
    }
  }

  // Precision chamfered aluminum unibody base
  const chassis = new THREE.Mesh(new RoundedBoxGeometry(baseW, baseH, baseD, 4, 0.0032), aluMat);
  chassis.position.y = footH + baseH * 0.5;
  laptop.add(chassis);

  // Front thumb-open scoop notch
  const notch = new THREE.Mesh(new RoundedBoxGeometry(0.056, 0.0026, 0.006, 2, 0.001), darkTrimMat);
  notch.position.set(0, footH + baseH - 0.001, baseD * 0.5 - 0.0025);
  laptop.add(notch);

  // USB-C ports along left & right edges
  for (const side of [-1, 1]) {
    for (const pz of [-0.068, -0.052]) {
      const port = new THREE.Mesh(new RoundedBoxGeometry(0.002, 0.0026, 0.0085, 2, 0.0008), darkTrimMat);
      port.position.set(side * (baseW * 0.5 - 0.0005), footH + baseH * 0.52, pz);
      laptop.add(port);
    }
  }

  // Recessed dark island keyboard deck with high-res keycap texture
  const kbTex = createKeyboardDeckTex();
  const kbMat = new THREE.MeshStandardMaterial({
    map: kbTex,
    roughness: 0.52,
    metalness: 0.08,
  });
  const kbDeck = new THREE.Mesh(new THREE.BoxGeometry(baseW * 0.90, 0.0012, baseD * 0.49), kbMat);
  kbDeck.position.set(0, footH + baseH + 0.0002, -baseD * 0.145);
  laptop.add(kbDeck);

  // Subtle 3D raised key rows for crisp raking-light catch
  const keyRailMat = new THREE.MeshStandardMaterial({ color: 0x202328, roughness: 0.55, metalness: 0.05 });
  for (let r = 0; r < 6; r++) {
    const zRow = -baseD * 0.345 + r * (baseD * 0.08);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(baseW * 0.72, 0.0014, 0.010), keyRailMat);
    bar.position.set(0, footH + baseH + 0.0009, zRow);
    laptop.add(bar);
  }

  // Glass Force Touch trackpad with precision hairline recess
  const trackpadMat = new THREE.MeshPhysicalMaterial({
    color: 0xb7b9bd,
    roughness: 0.18,
    metalness: 0.72,
    clearcoat: 0.65,
    clearcoatRoughness: 0.12,
  });
  const trackpad = new THREE.Mesh(new RoundedBoxGeometry(0.112, 0.0009, 0.072, 2, 0.0004), trackpadMat);
  trackpad.position.set(0, footH + baseH + 0.0002, baseD * 0.285);
  laptop.add(trackpad);

  // Dark anodized barrel hinge along rear edge
  const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, baseW * 0.74, 16), darkTrimMat);
  hinge.rotation.z = Math.PI * 0.5;
  hinge.position.set(0, footH + baseH + 0.0012, -baseD * 0.475);
  laptop.add(hinge);

  // Hinged aluminum display lid opened to 108° (tilted 18° past vertical)
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, footH + baseH + 0.0018, -baseD * 0.475);
  lidPivot.rotation.x = -THREE.MathUtils.degToRad(18); // 90° + 18° = 108° open angle!
  laptop.add(lidPivot);

  const lidH = 0.196;
  const lidT = 0.0042;
  const lidBody = new THREE.Mesh(new RoundedBoxGeometry(baseW, lidH, lidT, 3, 0.0018), aluMat);
  lidBody.position.set(0, lidH * 0.5, 0);
  lidPivot.add(lidBody);

  // Obsidian glossy display glass bezel
  const bezelMat = new THREE.MeshPhysicalMaterial({
    color: 0x0d0e11,
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(baseW - 0.006, lidH - 0.006, 0.0009), bezelMat);
  bezel.position.set(0, lidH * 0.5, lidT * 0.5 + 0.0002);
  lidPivot.add(bezel);

  // Glowing high-res Villa 512 CAD screen (soft emissive backlight, no bloom blowout)
  const screenTex = createLaptopScreenTex();
  const screenMat = new THREE.MeshStandardMaterial({
    map: screenTex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: screenTex,
    emissiveIntensity: 0.42,
    roughness: 0.14,
    metalness: 0.04,
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(baseW - 0.018, lidH - 0.022), screenMat);
  screen.position.set(0, lidH * 0.5 + 0.002, lidT * 0.5 + 0.0009);
  screen.userData.noShadowCast = true;
  lidPivot.add(screen);

  // Subtle webcam dot at top bezel center
  const camDot = new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.0016, 0.0005, 10), aluMat);
  camDot.rotation.x = Math.PI * 0.5;
  camDot.position.set(0, lidH - 0.0062, lidT * 0.5 + 0.0009);
  lidPivot.add(camDot);

  return laptop;
}

/**
 * 1.2 Open Linen Architecture Sketchbook + Brass Scale Ruler + 2 Cedar Pencils
 */
function buildArchitectureSketchbook(brassMat, pageEdgeTex) {
  const group = new THREE.Group();
  group.name = 'Desk1_ArchitectureSketchbook';

  const pageW = 0.098; // each page width (spread = 0.196 m)
  const pageH = 0.152;
  const boardT = 0.0032;
  const overhang = 0.0045;

  const linenMat = new THREE.MeshPhysicalMaterial({
    color: 0xc8bcae,
    roughness: 0.88,
    metalness: 0.0,
    sheen: 0.22,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color(0xf6efe4),
  });

  // Left & right flat linen hardcover boards + central spine trough
  const boardW = pageW + overhang;
  const boardH = pageH + overhang * 2;
  for (const side of [-1, 1]) {
    const board = new THREE.Mesh(new RoundedBoxGeometry(boardH, boardT, boardW, 2, 0.0008), linenMat);
    board.position.set(0, boardT * 0.5, side * (boardW * 0.5 + 0.004));
    group.add(board);
  }
  const spineFlat = new THREE.Mesh(new RoundedBoxGeometry(boardH, boardT * 0.9, 0.014, 2, 0.0006), linenMat);
  spineFlat.position.set(0, boardT * 0.45, 0);
  group.add(spineFlat);

  // Curved arched cotton rag paper pages with architectural sketches
  const spreadTex = createSketchbookSpreadTex();
  const { group: pageBlock, evalY } = createArchedPageBlockMesh({
    pageW,
    pageH,
    blockT: 0.0085,
    archH: 0.0075,
    spreadTex,
    edgeTex: pageEdgeTex,
  });
  pageBlock.position.y = boardT;
  group.add(pageBlock);

  // Curled terracotta silk ribbon marker draping out the bottom (+X)
  const ribbonCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-pageH * 0.46, boardT + 0.003, 0.0),
    new THREE.Vector3(0.0, boardT + 0.0035, 0.003),
    new THREE.Vector3(pageH * 0.48, boardT + 0.0035, 0.008),
    new THREE.Vector3(pageH * 0.56, boardT * 0.7, 0.016),
    new THREE.Vector3(pageH * 0.63, 0.0006, 0.024),
  ]);
  const ribbonGeo = new THREE.TubeGeometry(ribbonCurve, 24, 0.0014, 6, false);
  ribbonGeo.scale(1, 0.28, 1.9);
  const ribbonMat = new THREE.MeshStandardMaterial({ color: 0x9b4636, roughness: 0.72 });
  group.add(new THREE.Mesh(ribbonGeo, ribbonMat));

  // Real triangular brushed-brass architectural scale ruler (16 cm) resting across upper-right page
  const rulerLen = 0.160;
  const rTri = 0.0085;
  const triShape = new THREE.Shape();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(a) * rTri;
    const y = Math.sin(a) * rTri;
    if (i === 0) triShape.moveTo(x, y);
    else triShape.lineTo(x, y);
  }
  triShape.closePath();
  const rulerGeo = new THREE.ExtrudeGeometry(triShape, {
    depth: rulerLen,
    bevelEnabled: true,
    bevelThickness: 0.0006,
    bevelSize: 0.0005,
    bevelSegments: 2,
  });
  rulerGeo.center();
  const rulerMat = brassMat.clone();
  rulerMat.map = createRulerScaleTex();
  rulerMat.roughness = 0.30;
  rulerMat.metalness = 0.86;
  const ruler = new THREE.Mesh(rulerGeo, rulerMat);
  const rulerPageY = boardT + evalY(0.76);
  ruler.position.set(-0.026, rulerPageY + rTri * 0.52, -0.056);
  ruler.rotation.y = 0.42;
  group.add(ruler);

  // 2 sharpened hexagonal cedar pencils resting naturally across the bottom-right corner
  const pencil1 = buildHexPencil({ length: 0.156, radius: 0.0035, bodyHex: '#c68a46', eraserHex: '#dda49f', brassMat });
  pencil1.rotation.z = Math.PI * 0.5;
  pencil1.rotation.y = -0.34;
  pencil1.position.set(0.054, boardT + evalY(0.80) + 0.0036, -0.058);
  group.add(pencil1);

  const pencil2 = buildHexPencil({ length: 0.148, radius: 0.0034, bodyHex: '#314459', eraserHex: '#e2d7c8', brassMat });
  pencil2.rotation.z = Math.PI * 0.5;
  pencil2.rotation.y = -0.22;
  pencil2.position.set(0.068, boardT + evalY(0.84) + 0.0035, -0.044);
  group.add(pencil2);

  return group;
}

/**
 * 1.3 Fluted Travertine & Brass Pen Cup with Pencils, Brass Scissors & Fountain Pen
 */
function buildFlutedPenCup(travertineMat, brassMat) {
  const cup = new THREE.Group();
  cup.name = 'Desk1_FlutedPenCup';

  const cupR = 0.039;
  const cupH = 0.104;
  const wallT = 0.006;

  // Lathe-turned hollow inner + outer body
  const profile = [
    new THREE.Vector2(0.001, 0.002),
    new THREE.Vector2(cupR - 0.004, 0.002),
    new THREE.Vector2(cupR - 0.001, 0.006),
    new THREE.Vector2(cupR, 0.012),
    new THREE.Vector2(cupR, cupH - 0.004),
    new THREE.Vector2(cupR - 0.002, cupH),
    new THREE.Vector2(cupR - wallT, cupH),
    new THREE.Vector2(cupR - wallT, 0.012),
    new THREE.Vector2(0.001, 0.012),
  ];
  const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 36), travertineMat);
  cup.add(body);

  // 20 sculptural exterior vertical flutes
  const fluteCount = 20;
  const fluteGeo = new THREE.CapsuleGeometry(0.0032, cupH - 0.028, 4, 8);
  for (let i = 0; i < fluteCount; i++) {
    const a = (i / fluteCount) * Math.PI * 2;
    const flute = new THREE.Mesh(fluteGeo, travertineMat);
    flute.position.set(Math.cos(a) * (cupR - 0.0012), cupH * 0.5 + 0.001, Math.sin(a) * (cupR - 0.0012));
    cup.add(flute);
  }

  // Brushed-brass top rim collar & recessed foot ring
  const topRim = new THREE.Mesh(new THREE.TorusGeometry(cupR - wallT * 0.45, 0.0032, 14, 36), brassMat);
  topRim.rotation.x = Math.PI * 0.5;
  topRim.position.y = cupH + 0.0005;
  cup.add(topRim);

  const footRing = new THREE.Mesh(new THREE.CylinderGeometry(cupR - 0.003, cupR - 0.002, 0.0045, 32), brassMat);
  footRing.position.y = 0.00225;
  cup.add(footRing);

  // 7 varied study writing instruments leaning naturally inside the cup
  const pencilConfigs = [
    { hex: '#c88d48', len: 0.174, ang: 0.2, tilt: 0.16 },
    { hex: '#2f4e6b', len: 0.168, ang: 1.35, tilt: 0.18 },
    { hex: '#506b4f', len: 0.162, ang: 2.35, tilt: 0.15 },
    { hex: '#9e473a', len: 0.170, ang: 3.45, tilt: 0.17 },
  ];
  pencilConfigs.forEach((cfg) => {
    const holder = new THREE.Group();
    const p = buildHexPencil({ length: cfg.len, radius: 0.0036, bodyHex: cfg.hex, brassMat });
    // Put eraser end down into cup, sharpened tip pointing up!
    p.rotation.z = Math.PI;
    p.position.y = cfg.len;
    holder.add(p);
    holder.position.set(Math.cos(cfg.ang) * 0.006, 0.013, Math.sin(cfg.ang) * 0.006);
    holder.rotation.set(Math.sin(cfg.ang) * cfg.tilt, cfg.ang, -Math.cos(cfg.ang) * cfg.tilt);
    cup.add(holder);
  });

  // 5. Matte-black technical architectural fine-liner pen
  const linerHolder = new THREE.Group();
  const linerMat = new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.52, metalness: 0.1 });
  const linerBody = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.138, 14), linerMat);
  linerBody.position.y = 0.069;
  linerHolder.add(linerBody);
  const linerClip = new THREE.Mesh(new THREE.BoxGeometry(0.0018, 0.036, 0.0022), brassMat);
  linerClip.position.set(0.0048, 0.116, 0);
  linerHolder.add(linerClip);
  linerHolder.position.set(-0.007, 0.013, -0.008);
  linerHolder.rotation.set(-0.14, 0.4, 0.15);
  cup.add(linerHolder);

  // 6. Brass-capped fountain pen standing upright
  const fpHolder = new THREE.Group();
  const fp = buildFountainPen({ brassMat, capped: true, lacquerHex: '#222b26' });
  fp.rotation.z = Math.PI * 0.5;
  fp.position.y = 0.072;
  fpHolder.add(fp);
  fpHolder.position.set(0.008, 0.013, -0.006);
  fpHolder.rotation.set(-0.12, -0.5, -0.14);
  cup.add(fpHolder);

  // 7. Forged-brass architect's scissors (blades inside cup, twin oval handles gleaming above rim)
  const scHolder = new THREE.Group();
  const bladeMat = brassMat.clone();
  bladeMat.color.setHex(0xdcc28c);
  bladeMat.roughness = 0.24;
  bladeMat.metalness = 0.92;
  for (const s of [-1, 1]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.088, 0.0016), bladeMat);
    blade.position.set(s * 0.0014, 0.046, s * 0.0012);
    blade.rotation.z = s * 0.045;
    scHolder.add(blade);

    const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.0018, 0.046, 8), bladeMat);
    shank.position.set(s * 0.006, 0.108, s * 0.001);
    shank.rotation.z = -s * 0.14;
    scHolder.add(shank);

    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.0115, 0.0019, 10, 22), bladeMat);
    loop.scale.set(0.82, 1.18, 1.0);
    loop.position.set(s * 0.0135, 0.140, s * 0.001);
    scHolder.add(loop);
  }
  const pivotScrew = new THREE.Mesh(new THREE.CylinderGeometry(0.0024, 0.0024, 0.005, 12), bladeMat);
  pivotScrew.rotation.x = Math.PI * 0.5;
  pivotScrew.position.set(0, 0.086, 0);
  scHolder.add(pivotScrew);

  scHolder.position.set(-0.002, 0.014, 0.007);
  scHolder.rotation.set(0.14, 0.55, 0.05);
  cup.add(scHolder);

  return cup;
}

/**
 * 1.4 Neat Stack of 2 Linen-Bound Study Encyclopedias
 */
function buildEncyclopediaStack(pageEdgeMat) {
  const stack = new THREE.Group();
  stack.name = 'Desk1_EncyclopediaStack';

  const book1 = buildEncyclopedia({
    width: 0.184,
    height: 0.030,
    depth: 0.232,
    coverHex: '#2b3847',
    inkHex: '#e4c78a',
    accentHex: '#c9a664',
    title: 'ATLAS OF\nARCHITECTURE',
    subtitle: 'Classical & Modern Forms',
    spineText: 'Atlas of Architecture',
    ribbonHex: '#b38c4e',
    seed: 101,
    pageEdgeMat,
  });
  book1.rotation.y = -0.05;
  stack.add(book1);

  const book2 = buildEncyclopedia({
    width: 0.166,
    height: 0.026,
    depth: 0.212,
    coverHex: '#6c3b34',
    inkHex: '#ead3a3',
    accentHex: '#d4b374',
    title: 'NATURAL\nHISTORY',
    subtitle: 'Compendium of Wonders',
    spineText: 'Natural History',
    ribbonHex: '#3c5243',
    seed: 202,
    pageEdgeMat,
  });
  book2.position.set(-0.004, 0.030, -0.003);
  book2.rotation.y = 0.09;
  stack.add(book2);

  return stack;
}

// ============================================================================
// DESK 2 BUILDERS (Center — Scholar / Musician)
// ============================================================================

/**
 * 2.1 Sculpted Walnut & Brushed-Brass Tablet Stand with Sleek Tablet + Stylus
 * Local: tablet faces +Z.
 */
function buildTabletStandSetup(walnutMat, brassMat) {
  const setup = new THREE.Group();
  setup.name = 'Desk2_TabletStand';

  const standW = 0.154;

  // Sculpted dark-walnut angled easel profile (extruded along X)
  const standShape = new THREE.Shape();
  standShape.moveTo(-0.044, 0.0);
  standShape.lineTo(0.050, 0.0);
  standShape.lineTo(0.052, 0.015);
  standShape.lineTo(0.042, 0.017);
  // Front stylus channel dip
  standShape.quadraticCurveTo(0.036, 0.010, 0.029, 0.016);
  // Front retaining lip for tablet bottom edge
  standShape.lineTo(0.022, 0.022);
  standShape.lineTo(0.015, 0.012);
  // Angled backrest plane (68° from horizontal)
  standShape.lineTo(-0.022, 0.106);
  standShape.lineTo(-0.036, 0.102);
  standShape.quadraticCurveTo(-0.044, 0.055, -0.044, 0.0);
  standShape.closePath();

  const standGeo = new THREE.ExtrudeGeometry(standShape, {
    depth: standW,
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.0022,
    bevelSegments: 3,
  });
  // Rotate so profile is in Y-Z plane with backrest toward -Z and stylus groove toward +Z
  standGeo.rotateY(-Math.PI * 0.5);
  standGeo.translate(standW * 0.5, 0, 0);
  const walnutBody = new THREE.Mesh(standGeo, walnutMat);
  setup.add(walnutBody);

  // Brushed-brass weighted foot inlay bars on left & right flanks
  for (const side of [-1, 1]) {
    const flank = new THREE.Mesh(new RoundedBoxGeometry(0.004, 0.012, 0.092, 2, 0.0012), brassMat);
    flank.position.set(side * (standW * 0.5 + 0.002), 0.008, 0.002);
    setup.add(flank);
  }

  // Brushed-brass upper back support rail
  const backBar = new THREE.Mesh(new THREE.CylinderGeometry(0.0038, 0.0038, standW + 0.014, 14), brassMat);
  backBar.rotation.z = Math.PI * 0.5;
  backBar.position.set(0, 0.094, -0.030);
  setup.add(backBar);

  // Sleek obsidian/aluminum tablet (0.245 × 0.175 × 0.006 m) seated in cradle
  const tabW = 0.245;
  const tabH = 0.175;
  const tabT = 0.0062;
  const tabGroup = new THREE.Group();

  const frameMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b3e45,
    roughness: 0.28,
    metalness: 0.86,
    clearcoat: 0.25,
  });
  const glassBezelMat = new THREE.MeshPhysicalMaterial({
    color: 0x101114,
    roughness: 0.08,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });

  const frame = new THREE.Mesh(new RoundedBoxGeometry(tabW, tabH, tabT, 3, 0.0025), frameMat);
  tabGroup.add(frame);

  const bezel = new THREE.Mesh(new THREE.BoxGeometry(tabW - 0.005, tabH - 0.005, 0.0008), glassBezelMat);
  bezel.position.z = tabT * 0.5 + 0.0002;
  tabGroup.add(bezel);

  // High-res classical music score & geometry homework display
  const tabScreenTex = createTabletScreenTex();
  const tabScreenMat = new THREE.MeshStandardMaterial({
    map: tabScreenTex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: tabScreenTex,
    emissiveIntensity: 0.38,
    roughness: 0.12,
    metalness: 0.04,
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(tabW - 0.017, tabH - 0.017), tabScreenMat);
  screen.position.z = tabT * 0.5 + 0.0008;
  screen.userData.noShadowCast = true;
  tabGroup.add(screen);

  // Position tablet cleanly resting inside cradle at 68° viewing tilt (-22° around X)
  const tiltRad = THREE.MathUtils.degToRad(22);
  tabGroup.rotation.x = -tiltRad;
  tabGroup.position.set(
    0,
    0.014 + Math.cos(tiltRad) * (tabH * 0.5),
    0.016 - Math.sin(tiltRad) * (tabH * 0.5)
  );
  setup.add(tabGroup);

  // Slim matte-white & brushed-brass digital stylus resting in the stand's front groove
  const stylus = new THREE.Group();
  const stylusBodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f2ee,
    roughness: 0.28,
    metalness: 0.04,
    clearcoat: 0.45,
  });
  const sLen = 0.158;
  const sRad = 0.0042;
  const sBarrel = new THREE.Mesh(new THREE.CylinderGeometry(sRad, sRad, sLen - 0.018, 16), stylusBodyMat);
  sBarrel.rotation.z = Math.PI * 0.5;
  stylus.add(sBarrel);

  const sCollar = new THREE.Mesh(new THREE.CylinderGeometry(sRad * 1.03, sRad * 1.03, 0.006, 16), brassMat);
  sCollar.rotation.z = Math.PI * 0.5;
  sCollar.position.x = -(sLen - 0.018) * 0.5 + 0.016;
  stylus.add(sCollar);

  const sTip = new THREE.Mesh(new THREE.ConeGeometry(sRad, 0.015, 16), stylusBodyMat);
  sTip.rotation.z = -Math.PI * 0.5;
  sTip.position.x = (sLen - 0.018) * 0.5 + 0.0075;
  stylus.add(sTip);

  const sEnd = new THREE.Mesh(new THREE.SphereGeometry(sRad, 14, 10), brassMat);
  sEnd.position.x = -(sLen - 0.018) * 0.5;
  stylus.add(sEnd);

  stylus.position.set(0.006, 0.0175, 0.036);
  setup.add(stylus);

  return setup;
}

/**
 * 2.2 Open Hardcover Literature/Science Textbook with Curved Pages & Brass Fountain Pen
 */
function buildOpenTextbook(brassMat, pageEdgeTex) {
  const group = new THREE.Group();
  group.name = 'Desk2_OpenTextbook';

  const pageW = 0.118; // open spread = 0.236 m
  const pageH = 0.172;
  const boardT = 0.0038;
  const overhang = 0.0052;

  const forestCoverMat = new THREE.MeshPhysicalMaterial({
    color: 0x223b2f,
    roughness: 0.80,
    metalness: 0.02,
    sheen: 0.25,
    sheenRoughness: 0.78,
    sheenColor: new THREE.Color(0x6e9178),
  });

  // Forest-green hardcover boards with gold-tooled perimeter accents
  const boardW = pageW + overhang;
  const boardH = pageH + overhang * 2;
  for (const side of [-1, 1]) {
    const board = new THREE.Mesh(new RoundedBoxGeometry(boardH, boardT, boardW, 2, 0.0009), forestCoverMat);
    board.position.set(0, boardT * 0.5, side * (boardW * 0.5 + 0.005));
    group.add(board);

    // Subtle gold-tooled trim strip along outer edge
    const trim = new THREE.Mesh(new THREE.BoxGeometry(boardH - 0.008, 0.0006, 0.0022), brassMat);
    trim.position.set(0, boardT + 0.0001, side * (boardW + 0.001));
    group.add(trim);
  }
  const spine = new THREE.Mesh(new RoundedBoxGeometry(boardH, boardT * 0.92, 0.018, 2, 0.0007), forestCoverMat);
  spine.position.set(0, boardT * 0.46, 0);
  group.add(spine);

  // Curved arched ivory pages with optics & botanical plate typography
  const spreadTex = createTextbookSpreadTex();
  const { group: pageBlock, evalY } = createArchedPageBlockMesh({
    pageW,
    pageH,
    blockT: 0.0125,
    archH: 0.0095,
    spreadTex,
    edgeTex: pageEdgeTex,
  });
  pageBlock.position.y = boardT;
  group.add(pageBlock);

  // Burgundy silk bookmark ribbon draping gracefully across the page gutter and fore-edge
  const ribCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-pageH * 0.48, boardT + 0.003, 0.0),
    new THREE.Vector3(0.0, boardT + 0.004, -0.003),
    new THREE.Vector3(pageH * 0.48, boardT + 0.004, -0.010),
    new THREE.Vector3(pageH * 0.56, boardT * 0.65, -0.018),
    new THREE.Vector3(pageH * 0.63, 0.0007, -0.026),
  ]);
  const ribGeo = new THREE.TubeGeometry(ribCurve, 24, 0.0015, 6, false);
  ribGeo.scale(1, 0.26, 2.0);
  const ribMat = new THREE.MeshStandardMaterial({ color: 0x6b1d28, roughness: 0.68 });
  group.add(new THREE.Mesh(ribGeo, ribMat));

  // Uncapped black-lacquer & 18k gold-nib fountain pen resting diagonally across right page
  const pen = buildFountainPen({ brassMat, capped: false, lacquerHex: '#15171b' });
  const penY = boardT + evalY(0.75) + 0.0056;
  pen.position.set(0.014, penY, -0.056);
  pen.rotation.y = 0.58;
  group.add(pen);

  // Matching pen cap with brass pocket clip resting neatly beside the upper corner
  const capGroup = new THREE.Group();
  const capMat = new THREE.MeshPhysicalMaterial({
    color: 0x15171b,
    roughness: 0.14,
    metalness: 0.06,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
  });
  const capCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.0064, 0.0061, 0.052, 20), capMat);
  capCyl.rotation.z = Math.PI * 0.5;
  capGroup.add(capCyl);
  const capBand = new THREE.Mesh(new THREE.CylinderGeometry(0.0066, 0.0066, 0.0038, 20), brassMat);
  capBand.rotation.z = Math.PI * 0.5;
  capBand.position.x = -0.022;
  capGroup.add(capBand);
  const capClip = new THREE.Mesh(new RoundedBoxGeometry(0.036, 0.0018, 0.0024, 2, 0.0006), brassMat);
  capClip.position.set(0.002, 0.0072, 0);
  capGroup.add(capClip);

  capGroup.position.set(-0.052, boardT + evalY(0.82) + 0.0062, -0.072);
  capGroup.rotation.y = -0.35;
  group.add(capGroup);

  return group;
}

/**
 * 2.3 Royal Brushed-Brass & Blown-Glass Sand Hourglass
 */
function buildBrassHourglass(brassMat) {
  const hg = new THREE.Group();
  hg.name = 'Desk2_BrassHourglass';

  const totalH = 0.168;
  const capR = 0.043;
  const capH = 0.011;

  // Turned tiered champagne-brass bottom & top caps
  const capProfile = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(capR, 0.0),
    new THREE.Vector2(capR, 0.0045),
    new THREE.Vector2(capR - 0.003, 0.0065),
    new THREE.Vector2(capR - 0.0045, capH - 0.002),
    new THREE.Vector2(capR - 0.008, capH),
    new THREE.Vector2(0.001, capH),
  ];
  const botCap = new THREE.Mesh(new THREE.LatheGeometry(capProfile, 36), brassMat);
  hg.add(botCap);

  const topCap = new THREE.Mesh(new THREE.LatheGeometry(capProfile, 36), brassMat);
  topCap.rotation.x = Math.PI;
  topCap.position.y = totalH;
  hg.add(topCap);

  // 3 slender lathe-turned brass gallery pillars with decorative mid-collars
  const pillarH = totalH - capH * 2;
  const pillarR = capR - 0.0085;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const px = Math.cos(a) * pillarR;
    const pz = Math.sin(a) * pillarR;

    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0021, 0.0021, pillarH + 0.002, 12), brassMat);
    rod.position.set(px, totalH * 0.5, pz);
    hg.add(rod);

    // Decorative turned mid-ring & top/bottom collars
    for (const ry of [capH + 0.006, totalH * 0.5, totalH - capH - 0.006]) {
      const bead = new THREE.Mesh(new THREE.TorusGeometry(0.0030, 0.0012, 8, 16), brassMat);
      bead.rotation.x = Math.PI * 0.5;
      bead.position.set(px, ry, pz);
      hg.add(bead);
    }

    // Top tiny acorn finial
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 12, 10), brassMat);
    finial.position.set(px, totalH + 0.0022, pz);
    hg.add(finial);
  }

  // Clear blown-glass pinched double-bulb (LatheGeometry)
  const glassPts = [];
  const steps = 36;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0..1 from bottom cap to top cap
    const y = capH + 0.001 + t * (pillarH - 0.002);
    const u = (t - 0.5) * 2; // -1..+1
    const absU = Math.abs(u);
    // Smooth pinched hourglass waist at u=0, full curved bulbs around |u|=0.58, tapered neck at |u|=1
    const bulb = Math.sin(Math.pow(absU, 0.85) * Math.PI) * 0.024;
    const baseWaist = 0.0032 + Math.pow(absU, 2.2) * 0.009;
    const r = Math.max(0.0032, bulb + baseWaist);
    glassPts.push(new THREE.Vector2(r, y));
  }
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xf7fbff,
    roughness: 0.05,
    metalness: 0.0,
    // Thin decorative glass should not trigger a second full-room render.
    ior: 1.48,
    transparent: true,
    depthWrite: false,
    opacity: 0.13,
    envMapIntensity: 1.25,
  });
  const glassBulb = new THREE.Mesh(new THREE.LatheGeometry(glassPts, 36), glassMat);
  glassBulb.userData.noShadowCast = true;
  hg.add(glassBulb);

  // Warm golden-ivory quartz sand inside lower & upper bulbs + delicate falling stream
  const sandMat = new THREE.MeshStandardMaterial({
    color: 0xdec496,
    roughness: 0.92,
    metalness: 0.04,
  });

  // Lower piled sand mound
  const lowSandPts = [
    new THREE.Vector2(0.0005, capH + 0.003),
    new THREE.Vector2(0.023, capH + 0.004),
    new THREE.Vector2(0.025, capH + 0.018),
    new THREE.Vector2(0.019, capH + 0.032),
    new THREE.Vector2(0.008, capH + 0.044),
    new THREE.Vector2(0.0005, capH + 0.050),
  ];
  hg.add(new THREE.Mesh(new THREE.LatheGeometry(lowSandPts, 28), sandMat));

  // Upper draining sand cone (funneling into neck)
  const upSandPts = [
    new THREE.Vector2(0.0005, totalH * 0.5 + 0.002),
    new THREE.Vector2(0.0035, totalH * 0.5 + 0.009),
    new THREE.Vector2(0.016, totalH * 0.5 + 0.024),
    new THREE.Vector2(0.023, totalH * 0.5 + 0.038),
    new THREE.Vector2(0.015, totalH * 0.5 + 0.035),
    new THREE.Vector2(0.0005, totalH * 0.5 + 0.028),
  ];
  hg.add(new THREE.Mesh(new THREE.LatheGeometry(upSandPts, 28), sandMat));

  // Fine falling sand thread
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.0007, 0.0009, 0.038, 8), sandMat);
  stream.position.y = totalH * 0.5 - 0.014;
  hg.add(stream);

  return hg;
}

/**
 * 2.4 Fluted Cream Porcelain Tea/Cocoa Mug on Honed Travertine Coaster
 */
function buildPorcelainMugOnCoaster(travertineMat, brassMat, stonewareMat) {
  const group = new THREE.Group();
  group.name = 'Desk2_PorcelainMugAndCoaster';

  // Honed travertine coaster with chamfered edge & flush brushed-brass rim band
  const coasterR = 0.054;
  const coasterH = 0.0085;
  const coasterProfile = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(coasterR - 0.002, 0.0),
    new THREE.Vector2(coasterR, 0.0018),
    new THREE.Vector2(coasterR, coasterH - 0.0018),
    new THREE.Vector2(coasterR - 0.0022, coasterH),
    new THREE.Vector2(0.001, coasterH),
  ];
  const coaster = new THREE.Mesh(new THREE.LatheGeometry(coasterProfile, 36), travertineMat);
  group.add(coaster);

  const coasterRim = new THREE.Mesh(
    new THREE.CylinderGeometry(coasterR + 0.0005, coasterR + 0.0005, coasterH - 0.0032, 36, 1, true),
    brassMat
  );
  coasterRim.position.y = coasterH * 0.5;
  group.add(coasterRim);

  // Fluted warm cream porcelain mug sitting on coaster top
  const mug = new THREE.Group();
  mug.position.y = coasterH;
  group.add(mug);

  const mugR = 0.039;
  const mugH = 0.092;
  const glazeMat = cloneMat(stonewareMat, { color: 0xf4eee3, roughness: 0.22 });
  glazeMat.color.setHex(0xf5efe4);
  glazeMat.roughness = 0.16;
  glazeMat.metalness = 0.02;
  if ('clearcoat' in glazeMat) {
    glazeMat.clearcoat = 0.82;
    glazeMat.clearcoatRoughness = 0.12;
  }

  // Hollow porcelain mug shell (tapered stoneware foot, gently flared lip)
  const mugPts = [
    new THREE.Vector2(0.001, 0.001),
    new THREE.Vector2(mugR * 0.78, 0.001),
    new THREE.Vector2(mugR * 0.84, 0.007),
    new THREE.Vector2(mugR * 0.96, 0.018),
    new THREE.Vector2(mugR, mugH * 0.55),
    new THREE.Vector2(mugR * 1.02, mugH - 0.003),
    new THREE.Vector2(mugR * 0.98, mugH),
    new THREE.Vector2(mugR * 0.91, mugH - 0.003),
    new THREE.Vector2(mugR * 0.88, 0.012),
    new THREE.Vector2(0.001, 0.012),
  ];
  mug.add(new THREE.Mesh(new THREE.LatheGeometry(mugPts, 36), glazeMat));

  // Delicate fluted exterior vertical ribs
  const ribGeo = new THREE.CapsuleGeometry(0.0022, mugH * 0.58, 4, 8);
  const ribCount = 24;
  for (let i = 0; i < ribCount; i++) {
    const a = (i / ribCount) * Math.PI * 2;
    // Leave small smooth space where ear handle joins around a ≈ 0
    if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.24) continue;
    const rib = new THREE.Mesh(ribGeo, glazeMat);
    rib.position.set(Math.cos(a) * (mugR - 0.0005), mugH * 0.48, Math.sin(a) * (mugR - 0.0005));
    mug.add(rib);
  }

  // Sculpted curved C-ear porcelain handle
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(mugR * 0.94, mugH * 0.78, 0),
    new THREE.Vector3(mugR + 0.020, mugH * 0.81, 0),
    new THREE.Vector3(mugR + 0.027, mugH * 0.54, 0),
    new THREE.Vector3(mugR + 0.018, mugH * 0.27, 0),
    new THREE.Vector3(mugR * 0.92, mugH * 0.25, 0),
  ]);
  const handleGeo = new THREE.TubeGeometry(handleCurve, 24, 0.0046, 12, false);
  handleGeo.scale(1.0, 1.0, 1.35);
  mug.add(new THREE.Mesh(handleGeo, glazeMat));

  // Rich glossy dark hot-cocoa surface meniscus inside mug
  const cocoaMat = new THREE.MeshPhysicalMaterial({
    color: 0x351b10,
    roughness: 0.09,
    metalness: 0.02,
    clearcoat: 0.95,
    clearcoatRoughness: 0.06,
  });
  const cocoa = new THREE.Mesh(new THREE.CircleGeometry(mugR * 0.89, 28), cocoaMat);
  cocoa.rotation.x = -Math.PI * 0.5;
  cocoa.position.y = mugH - 0.015;
  mug.add(cocoa);

  // Subtle crema/foam ring around meniscus perimeter
  const cremaMat = new THREE.MeshStandardMaterial({ color: 0x8a5b3c, roughness: 0.45 });
  const crema = new THREE.Mesh(new THREE.RingGeometry(mugR * 0.79, mugR * 0.895, 28), cremaMat);
  crema.rotation.x = -Math.PI * 0.5;
  crema.position.y = mugH - 0.0146;
  mug.add(crema);

  return group;
}

/**
 * 2.5a Saddle-Leather Valet Catch-All Tray + Brass Paperclips + Eraser + Brass Sphere Paperweight
 */
function buildLeatherValetTray(brassMat) {
  const tray = new THREE.Group();
  tray.name = 'Desk2_LeatherValetTray';

  const maps = createLeatherMaps();
  const leatherMat = new THREE.MeshStandardMaterial({
    map: maps.map,
    bumpMap: maps.bumpMap,
    bumpScale: 0.0014,
    roughness: 0.66,
    metalness: 0.02,
    envMapIntensity: 0.48,
  });

  const w = 0.146; // X
  const d = 0.112; // Z
  const wallH = 0.020;
  const wallT = 0.0036;

  // Flat stitched leather base pad
  const base = new THREE.Mesh(new RoundedBoxGeometry(w, 0.0042, d, 2, 0.0012), leatherMat);
  base.position.y = 0.0021;
  tray.add(base);

  // 4 gently flared raised leather side walls
  const flare = 0.18;
  for (const s of [-1, 1]) {
    // North/South walls (along X)
    const wallX = new THREE.Mesh(new RoundedBoxGeometry(w + 0.004, wallH, wallT, 2, 0.001), leatherMat);
    wallX.position.set(0, wallH * 0.5 + 0.001, s * (d * 0.5 + 0.001));
    wallX.rotation.x = s * flare;
    tray.add(wallX);

    // East/West walls (along Z)
    const wallZ = new THREE.Mesh(new RoundedBoxGeometry(wallT, wallH, d + 0.004, 2, 0.001), leatherMat);
    wallZ.position.set(s * (w * 0.5 + 0.001), wallH * 0.5 + 0.001, 0);
    wallZ.rotation.z = -s * flare;
    tray.add(wallZ);
  }

  // Pinched-corner brass snap rivets
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pinch = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0036, wallH * 0.92, 10), leatherMat);
      pinch.position.set(sx * (w * 0.5 + 0.001), wallH * 0.5 + 0.001, sz * (d * 0.5 + 0.001));
      tray.add(pinch);

      const snap = new THREE.Mesh(new THREE.SphereGeometry(0.0026, 10, 8), brassMat);
      snap.position.set(sx * (w * 0.5 + 0.0032), wallH * 0.72, sz * (d * 0.5 + 0.0032));
      tray.add(snap);
    }
  }

  // 1. Turned Brushed-Brass Paperweight Sphere resting on slim brass collar ring
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.0022, 12, 24), brassMat);
  ring.rotation.x = Math.PI * 0.5;
  ring.position.set(-0.032, 0.0042 + 0.0022, -0.010);
  tray.add(ring);

  const sphereMat = brassMat.clone();
  sphereMat.roughness = 0.16;
  sphereMat.metalness = 0.95;
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.0195, 28, 22), sphereMat);
  sphere.position.set(-0.032, 0.0042 + 0.0185, -0.010);
  tray.add(sphere);

  // 2. Classic Architectural Vinyl Drafting Eraser with Navy Cardboard Sleeve
  const eraserGroup = new THREE.Group();
  const vinylMat = new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.88 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x24364a, roughness: 0.74 });
  const block = new THREE.Mesh(new RoundedBoxGeometry(0.044, 0.010, 0.019, 2, 0.0015), vinylMat);
  eraserGroup.add(block);
  const sleeve = new THREE.Mesh(new RoundedBoxGeometry(0.028, 0.0108, 0.020, 2, 0.0008), sleeveMat);
  sleeve.position.x = -0.005;
  eraserGroup.add(sleeve);
  const goldBand = new THREE.Mesh(new THREE.BoxGeometry(0.0025, 0.0112, 0.0204), brassMat);
  goldBand.position.x = 0.006;
  eraserGroup.add(goldBand);
  eraserGroup.position.set(0.028, 0.0042 + 0.0054, -0.020);
  eraserGroup.rotation.y = -0.26;
  tray.add(eraserGroup);

  // 3. Three bent-wire brushed-brass paperclips
  const buildPaperclip = () => {
    const pts = [
      new THREE.Vector3(-0.008, 0, -0.002),
      new THREE.Vector3(0.009, 0, -0.002),
      new THREE.Vector3(0.012, 0, 0.001),
      new THREE.Vector3(0.009, 0, 0.004),
      new THREE.Vector3(-0.011, 0, 0.004),
      new THREE.Vector3(-0.014, 0, 0.0005),
      new THREE.Vector3(-0.011, 0, -0.004),
      new THREE.Vector3(0.011, 0, -0.004),
      new THREE.Vector3(0.014, 0, 0.0),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    return new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.00065, 6, false), brassMat);
  };

  [
    [0.020, 0.018, 0.42],
    [0.036, 0.026, -0.68],
    [0.008, 0.030, 1.15],
  ].forEach(([px, pz, ry]) => {
    const clip = buildPaperclip();
    clip.position.set(px, 0.0050, pz);
    clip.rotation.y = ry;
    tray.add(clip);
  });

  return tray;
}

/**
 * 2.5b Mini Brushed-Brass Analog Desk Clock (set to 10:10, facing local +Z)
 */
function buildMiniBrassClock(brassMat) {
  const clock = new THREE.Group();
  clock.name = 'Desk2_MiniBrassClock';

  const r = 0.031;
  const depth = 0.021;

  // Tilted clock body perched on two turned brass ball feet + subtle rear stand pin
  const body = new THREE.Group();
  body.position.set(0, r + 0.0045, 0);
  body.rotation.x = -0.18; // gentle upward tilt for easy reading from desk & room
  clock.add(body);

  // Machined brushed-brass drum housing
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.02, depth, 36), brassMat);
  drum.rotation.x = Math.PI * 0.5;
  body.add(drum);

  // Stepped front bezel ring
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(r - 0.0018, 0.0028, 12, 36), brassMat);
  bezel.position.z = depth * 0.5;
  body.add(bezel);

  // Champagne sunburst analog dial
  const dialMat = new THREE.MeshStandardMaterial({
    map: createClockDialTex(),
    roughness: 0.42,
    metalness: 0.06,
  });
  const dial = new THREE.Mesh(new THREE.CircleGeometry(r - 0.0032, 36), dialMat);
  dial.position.z = depth * 0.5 + 0.0005;
  body.add(dial);

  // 3D hands set cleanly to classic watchmaker's 10:10
  const handMat = new THREE.MeshStandardMaterial({ color: 0x201b16, roughness: 0.25, metalness: 0.72 });
  // Hour hand (~10:10 -> 305° clockwise from 12 = +55° CCW from +Y)
  const hrPivot = new THREE.Group();
  hrPivot.position.z = depth * 0.5 + 0.0018;
  hrPivot.rotation.z = THREE.MathUtils.degToRad(55);
  const hrHand = new THREE.Mesh(new THREE.BoxGeometry(0.0024, r * 0.48, 0.0008), handMat);
  hrHand.position.y = r * 0.19;
  hrPivot.add(hrHand);
  body.add(hrPivot);

  // Minute hand (10 min -> 60° clockwise from 12 = -60° CCW from +Y)
  const minPivot = new THREE.Group();
  minPivot.position.z = depth * 0.5 + 0.0024;
  minPivot.rotation.z = THREE.MathUtils.degToRad(-60);
  const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.0016, r * 0.70, 0.0007), handMat);
  minHand.position.y = r * 0.28;
  minPivot.add(minHand);
  body.add(minPivot);

  // Slender seconds hand (36 sec)
  const secMat = new THREE.MeshStandardMaterial({ color: 0x9b3b2c, roughness: 0.3, metalness: 0.5 });
  const secPivot = new THREE.Group();
  secPivot.position.z = depth * 0.5 + 0.0030;
  secPivot.rotation.z = THREE.MathUtils.degToRad(144);
  const secHand = new THREE.Mesh(new THREE.BoxGeometry(0.0008, r * 0.76, 0.0005), secMat);
  secHand.position.y = r * 0.26;
  secPivot.add(secHand);
  body.add(secPivot);

  // Center brass pinion cap
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.0024, 0.0024, 0.002, 14), brassMat);
  pin.rotation.x = Math.PI * 0.5;
  pin.position.z = depth * 0.5 + 0.0028;
  body.add(pin);

  // Clear protective watch crystal
  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.04,
    metalness: 0.0,
    ior: 1.5,
    transparent: true,
    depthWrite: false,
    opacity: 0.08,
  });
  const crystal = new THREE.Mesh(new THREE.CircleGeometry(r - 0.0024, 32), crystalMat);
  crystal.position.z = depth * 0.5 + 0.0038;
  crystal.userData.noShadowCast = true;
  body.add(crystal);

  // Top turned brass crown finial & ring
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0026, 0.0032, 0.006, 12), brassMat);
  stem.position.set(0, r + 0.0025, 0);
  body.add(stem);
  const crownRing = new THREE.Mesh(new THREE.TorusGeometry(0.0052, 0.0012, 8, 20), brassMat);
  crownRing.position.set(0, r + 0.009, 0);
  body.add(crownRing);

  // Two turned brass ball feet grounded cleanly on desk marble
  for (const fx of [-0.017, 0.017]) {
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.0046, 14, 12), brassMat);
    foot.position.set(fx, 0.0046, 0.004);
    clock.add(foot);
  }
  const rearProp = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0022, 0.022, 10), brassMat);
  rearProp.position.set(0, 0.010, -0.014);
  rearProp.rotation.x = 0.42;
  clock.add(rearProp);

  return clock;
}

// ============================================================================
// MAIN EXPORT
// ============================================================================
export function buildStudyPropsNorthCenter(parent, mats = {}) {
  const root = new THREE.Group();
  root.name = 'StudyProps_NorthCenter';
  if (parent) parent.add(root);

  // Clone all shared materials to avoid mutating scene-wide instances
  const walnutMat = cloneMat(mats.walnutMat, {
    color: 0x5c3e28,
    roughness: 0.56,
    metalness: 0.02,
  });

  const brassMat = cloneMat(mats.champagneChromeMat, {
    color: 0xd4b986,
    roughness: 0.26,
    metalness: 0.90,
  });
  brassMat.color.setHex(0xd6ba82);
  brassMat.roughness = 0.26;
  brassMat.metalness = 0.90;

  const travertineMaps = createTravertineMaps();
  const travertineMat = new THREE.MeshStandardMaterial({
    map: travertineMaps.map,
    bumpMap: travertineMaps.bumpMap,
    bumpScale: 0.0016,
    roughness: 0.62,
    metalness: 0.02,
    envMapIntensity: 0.48,
  });

  const pageEdgeTex = createPageEdgeTex();
  const pageEdgeMat = new THREE.MeshStandardMaterial({
    map: pageEdgeTex,
    roughness: 0.90,
    metalness: 0.0,
    envMapIntensity: 0.24,
  });

  // =========================================================================
  // DESK 1 (NORTH — Young Architect / Explorer, Z1 = 1.360)
  // Blotter: X=[0.220..0.570], Z=[0.940..1.500], Y=0.7645 | Marble Y=0.761
  // Clear of Lamp (0.175, 0.955 r=0.095), Grommet (0.115, 0.910),
  // Armillary Globe (0.220, 1.745 r=0.085), Back Rail (X=0.062)
  // =========================================================================
  const desk1 = new THREE.Group();
  desk1.name = 'Desk1_NorthStudyProps';
  root.add(desk1);

  // 1. Sleek Open Aluminum Laptop facing +X toward chair
  const laptop = buildAluminumLaptop();
  laptop.position.set(0.318, BLOTTER_Y, 1.210);
  laptop.rotation.y = Math.PI * 0.5 + 0.08;
  enableShadows(laptop);
  groundTo(laptop, BLOTTER_Y);
  desk1.add(laptop);

  // 2. Open Linen Architecture Sketchbook + Brass Scale Ruler + 2 Cedar Pencils
  const sketchbook = buildArchitectureSketchbook(brassMat, pageEdgeTex);
  sketchbook.position.set(0.438, BLOTTER_Y, 1.514);
  sketchbook.rotation.y = -0.16;
  enableShadows(sketchbook);
  groundTo(sketchbook, BLOTTER_Y);
  desk1.add(sketchbook);

  // 3. Fluted Travertine & Brass Pen Cup with Pencils, Brass Scissors & Fountain Pen
  const penCup = buildFlutedPenCup(travertineMat, brassMat);
  penCup.position.set(0.210, MARBLE_Y, 1.545);
  penCup.rotation.y = 0.45;
  enableShadows(penCup);
  groundTo(penCup, MARBLE_Y);
  desk1.add(penCup);

  // 4. Neat Stack of 2 Linen-Bound Study Encyclopedias (clear in front of Armillary Globe)
  const encyclopedias = buildEncyclopediaStack(pageEdgeMat);
  encyclopedias.position.set(0.448, MARBLE_Y, 1.765);
  enableShadows(encyclopedias);
  groundTo(encyclopedias, MARBLE_Y);
  desk1.add(encyclopedias);

  // =========================================================================
  // DESK 2 (CENTER — Scholar / Musician, Z2 = 2.680)
  // Blotter: X=[0.220..0.570], Z=[2.260..2.820], Y=0.7645 | Marble Y=0.761
  // Clear of Lamp (0.175, 2.275 r=0.095), Grommet (0.115, 2.230), Back Rail (X=0.062)
  // =========================================================================
  const desk2 = new THREE.Group();
  desk2.name = 'Desk2_CenterStudyProps';
  root.add(desk2);

  // 1. Sculpted Walnut & Brushed-Brass Tablet Stand + Sleek Tablet + Stylus
  const tabletStand = buildTabletStandSetup(walnutMat, brassMat);
  tabletStand.position.set(0.264, BLOTTER_Y, 2.518);
  tabletStand.rotation.y = Math.PI * 0.5 - 0.08;
  enableShadows(tabletStand);
  groundTo(tabletStand, BLOTTER_Y);
  desk2.add(tabletStand);

  // 2. Open Hardcover Literature/Science Textbook + Curved Pages + Fountain Pen
  const textbook = buildOpenTextbook(brassMat, pageEdgeTex);
  textbook.position.set(0.445, BLOTTER_Y, 2.644);
  textbook.rotation.y = 0.12;
  enableShadows(textbook);
  groundTo(textbook, BLOTTER_Y);
  desk2.add(textbook);

  // 3. Royal Brushed-Brass & Blown-Glass Sand Hourglass
  const hourglass = buildBrassHourglass(brassMat);
  hourglass.position.set(0.235, MARBLE_Y, 2.965);
  hourglass.rotation.y = 0.32;
  enableShadows(hourglass);
  groundTo(hourglass, MARBLE_Y);
  desk2.add(hourglass);

  // 4. Porcelain Tea/Cocoa Mug on Honed Travertine Coaster
  const mugAndCoaster = buildPorcelainMugOnCoaster(travertineMat, brassMat, mats.stonewareMat);
  mugAndCoaster.position.set(0.435, MARBLE_Y, 2.980);
  mugAndCoaster.rotation.y = -0.68; // Handle angled comfortably toward right hand / room
  enableShadows(mugAndCoaster);
  groundTo(mugAndCoaster, MARBLE_Y);
  desk2.add(mugAndCoaster);

  // 5a. Saddle-Leather Valet Catch-All Tray + Brass Paperweight Sphere + Paperclips + Eraser
  const valetTray = buildLeatherValetTray(brassMat);
  valetTray.position.set(0.285, MARBLE_Y, 3.142);
  valetTray.rotation.y = 0.07;
  enableShadows(valetTray);
  groundTo(valetTray, MARBLE_Y);
  desk2.add(valetTray);

  // 5b. Mini Brushed-Brass Analog Desk Clock (10:10) facing the room
  const deskClock = buildMiniBrassClock(brassMat);
  deskClock.position.set(0.452, MARBLE_Y, 3.142);
  deskClock.rotation.y = Math.PI * 0.5 - 0.32;
  enableShadows(deskClock);
  groundTo(deskClock, MARBLE_Y);
  desk2.add(deskClock);

  return root;
}
