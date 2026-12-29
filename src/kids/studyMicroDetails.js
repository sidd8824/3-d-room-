import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// ---------------------------------------------------------------------------
// Constants — Villa 512 Room 2 (Kids' Sculptural Suite) Royal Study Wall
// ---------------------------------------------------------------------------

const BAY_ZS = [1.360, 2.680, 4.000];
const BAY_NUMERALS = ['I', 'II', 'III'];

const WALL_X = 0.036;        // Marble backsplash face inside all 3 bays (+X)
const DESK_BACK_X = 0.042;   // Desk rear edge (6 mm shadow reveal off marble)
const PINBOARD_X = 0.052;    // Front brass frame / pinboard plane (linen recessed at 0.049)
const PINBOARD_CY = 1.185;   // Center of Y ∈ [0.945, 1.425]
const SHELF_TRIM_X = 0.2468; // Lower-shelf center brass inlay nose front face
const SHELF_TRIM_Y = 1.577;  // Lower-shelf center brass trim center Y
const SHELF_LED_YS = [1.556, 2.036]; // Lower & upper under-shelf LED strip Ys

// ---------------------------------------------------------------------------
// Deterministic PRNG & Canvas Helpers
// ---------------------------------------------------------------------------

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function finalizeColorTex(canvas, anisotropy = 8) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function addPaperGrain(ctx, w, h, seed, baseHex, strength = 14) {
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);

  const rand = makeRng(seed);
  // Subtle warm cotton fiber & laid-paper texture
  for (let i = 0; i < 1600; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const len = 3 + rand() * 14;
    const ang = (rand() - 0.5) * 0.4;
    const bright = rand() > 0.48;
    const a = (0.015 + rand() * 0.03) * (strength / 14);
    ctx.strokeStyle = bright ? `rgba(255,252,244,${a})` : `rgba(110,92,70,${a})`;
    ctx.lineWidth = 0.7 + rand() * 0.9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Ultra-subtle paper edge vignette for authentic archival stock depth
  const grad = ctx.createRadialGradient(
    w * 0.5, h * 0.48, Math.min(w, h) * 0.34,
    w * 0.5, h * 0.5, Math.max(w, h) * 0.72
  );
  grad.addColorStop(0, 'rgba(255,250,242,0.0)');
  grad.addColorStop(1, 'rgba(92,76,56,0.08)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

// ---------------------------------------------------------------------------
// Procedural Hardware, Braided Cord, Diffuser & Plaque Textures
// ---------------------------------------------------------------------------

function makeBrushedBrassBumpTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 512, 512);

  const rand = makeRng(51231);
  for (let y = 0; y < 512; y++) {
    const shade = 116 + Math.floor((rand() - 0.5) * 32);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(0, y, 512, 1);
  }
  for (let i = 0; i < 380; i++) {
    const y = Math.floor(rand() * 512);
    const x = Math.floor(rand() * 512);
    const w = 55 + Math.floor(rand() * 220);
    const a = 0.05 + rand() * 0.13;
    ctx.fillStyle = rand() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
    ctx.fillRect(x, y, w, 1);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function makeUsbPlateDecalTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Subtle etched hairline frame inside USB module
  ctx.strokeStyle = 'rgba(42,32,22,0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 16, 220, 224);

  // Top etched label: USB-C
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,246,228,0.34)';
  ctx.font = '600 22px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
  ctx.fillText('USB-C', 128, 49);
  ctx.fillStyle = 'rgba(40,30,20,0.86)';
  ctx.fillText('USB-C', 128, 47);

  // Micro port index dots beside ports
  ctx.font = '500 14px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
  ctx.fillStyle = 'rgba(46,35,24,0.68)';
  ctx.fillText('PD 1', 50, 96);
  ctx.fillText('PD 2', 50, 160);

  // Bottom etched label: 65W PD
  ctx.fillStyle = 'rgba(255,246,228,0.30)';
  ctx.font = '600 18px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
  ctx.fillText('65W  PD', 128, 211);
  ctx.fillStyle = 'rgba(44,33,22,0.78)';
  ctx.fillText('65W  PD', 128, 209);

  return finalizeColorTex(c, 8);
}

function makeMedallionPlaqueTexture(numeral) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 172;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);

  // Fine engraved hairline cartouche border
  ctx.strokeStyle = 'rgba(46,34,20,0.62)';
  ctx.lineWidth = 3;
  ctx.strokeRect(22, 18, c.width - 44, c.height - 36);

  ctx.strokeStyle = 'rgba(255,247,230,0.32)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(25, 21, c.width - 50, c.height - 42);

  // Delicate architectural flanking rules & diamond flourishes
  const cy = c.height * 0.51;
  ctx.strokeStyle = 'rgba(42,30,18,0.58)';
  ctx.fillStyle = 'rgba(42,30,18,0.65)';
  ctx.lineWidth = 2.2;
  for (const dir of [-1, 1]) {
    const sx = c.width * 0.5 + dir * 74;
    const ex = c.width * 0.5 + dir * 158;
    ctx.beginPath();
    ctx.moveTo(sx, cy);
    ctx.lineTo(ex, cy);
    ctx.stroke();

    // Small engraved lozenge diamond
    const dx = c.width * 0.5 + dir * 172;
    ctx.beginPath();
    ctx.moveTo(dx, cy - 6);
    ctx.lineTo(dx + 6, cy);
    ctx.lineTo(dx, cy + 6);
    ctx.lineTo(dx - 6, cy);
    ctx.closePath();
    ctx.fill();
  }

  // Regal etched serif Roman numeral with bright bottom bevel highlight
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 94px "Didot", "Bodoni 72", "Playfair Display", Georgia, "Times New Roman", serif';

  ctx.fillStyle = 'rgba(255,246,225,0.42)';
  ctx.fillText(numeral, c.width * 0.5, cy + 3);

  ctx.fillStyle = 'rgba(30,21,12,0.92)';
  ctx.fillText(numeral, c.width * 0.5, cy);

  return finalizeColorTex(c, 8);
}

function makeBraidedCordTextures() {
  const size = 256;
  const col = document.createElement('canvas');
  col.width = col.height = size;
  const cCtx = col.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = bump.height = size;
  const bCtx = bump.getContext('2d');

  cCtx.fillStyle = '#8b7e6e';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#7c7c7c';
  bCtx.fillRect(0, 0, size, size);

  // Herringbone braided linen textile weave
  const step = 16;
  for (let y = -size; y < size * 2; y += step) {
    for (let x = -size; x < size * 2; x += step) {
      const parity = ((Math.floor(x / step) + Math.floor(y / step)) & 1) === 0;
      cCtx.strokeStyle = parity ? '#9c8f7e' : '#766a5b';
      cCtx.lineWidth = 5.5;
      cCtx.beginPath();
      if (parity) {
        cCtx.moveTo(x, y);
        cCtx.lineTo(x + step, y + step);
      } else {
        cCtx.moveTo(x + step, y);
        cCtx.lineTo(x, y + step);
      }
      cCtx.stroke();

      bCtx.strokeStyle = parity ? '#d4d4d4' : '#3a3a3a';
      bCtx.lineWidth = 5.0;
      bCtx.beginPath();
      if (parity) {
        bCtx.moveTo(x, y);
        bCtx.lineTo(x + step, y + step);
      } else {
        bCtx.moveTo(x + step, y);
        bCtx.lineTo(x, y + step);
      }
      bCtx.stroke();
    }
  }

  const map = finalizeColorTex(col, 4);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(18, 2.5);

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(18, 2.5);
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

function makePrismaticLensBumpTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 64);

  // Fine longitudinal micro-prismatic optical flutes
  for (let y = 0; y < 64; y++) {
    const wave = Math.sin((y / 64) * Math.PI * 2 * 16);
    const v = Math.round(128 + wave * 64);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, 256, 1);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  tex.anisotropy = 4;
  return tex;
}

function makeSoftShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Soft multi-pass blurred rectangular paper drop shadow
  for (let i = 0; i < 8; i++) {
    const pad = 10 + i * 3.5;
    const a = 0.045;
    ctx.fillStyle = `rgba(38,29,20,${a})`;
    ctx.beginPath();
    ctx.roundRect(pad, pad, 256 - pad * 2, 256 - pad * 2, 12);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  return tex;
}

// ---------------------------------------------------------------------------
// Curated Pinboard Artwork Procedural CanvasTextures (12 Architectural Pieces)
// ---------------------------------------------------------------------------

// BAY 1 — Card 1: Weekly Study Timetable Card (Architect / Explorer)
function makeBay1TimetableTexture() {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 480;
  const ctx = c.getContext('2d');
  addPaperGrain(ctx, 640, 480, 101, '#f4efe6', 14);

  // Double hairline editorial border
  ctx.strokeStyle = '#b9a68b';
  ctx.lineWidth = 2;
  ctx.strokeRect(22, 22, 596, 436);
  ctx.strokeStyle = 'rgba(185,166,139,0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(28, 28, 584, 424);

  // Header
  ctx.fillStyle = '#383027';
  ctx.font = '600 22px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.fillText('WEEKLY STUDIO TIMETABLE', 320, 66);

  ctx.fillStyle = '#8b7964';
  ctx.font = '500 11px -apple-system, "Helvetica Neue", sans-serif';
  ctx.fillText('AUTUMN TERM  ·  BAY I  ·  ARCHITECTURE & DISCOVERY', 320, 88);

  // Grid geometry
  const gx = 52, gy = 112, gw = 536, gh = 314;
  const days = ['MON', 'TUE', 'WED', 'THU', 'FRI'];
  const times = ['09:00', '11:00', '14:00', '16:00'];
  const colW = (gw - 58) / days.length;
  const rowH = (gh - 32) / times.length;

  ctx.strokeStyle = 'rgba(132,115,94,0.34)';
  ctx.lineWidth = 1;
  ctx.strokeRect(gx, gy, gw, gh);

  // Day headers
  ctx.fillStyle = 'rgba(216,204,186,0.38)';
  ctx.fillRect(gx, gy, gw, 32);
  ctx.fillStyle = '#4a3f34';
  ctx.font = '600 12px -apple-system, "Helvetica Neue", sans-serif';
  days.forEach((d, i) => {
    const cx = gx + 58 + i * colW;
    ctx.beginPath();
    ctx.moveTo(cx, gy);
    ctx.lineTo(cx, gy + gh);
    ctx.stroke();
    ctx.fillText(d, cx + colW * 0.5, gy + 20);
  });

  // Time rows
  ctx.textAlign = 'right';
  ctx.font = '500 11px -apple-system, "Helvetica Neue", sans-serif';
  ctx.fillStyle = '#756654';
  times.forEach((t, r) => {
    const ry = gy + 32 + r * rowH;
    ctx.beginPath();
    ctx.moveTo(gx, ry);
    ctx.lineTo(gx + gw, ry);
    ctx.stroke();
    ctx.fillText(t, gx + 48, ry + rowH * 0.5 + 4);
  });

  // Tasteful muted study blocks
  const blocks = [
    [0, 0, 'GEOMETRY', '#e6dac8'],
    [1, 0, 'WORLD MAP', '#dce2d8'],
    [2, 0, 'GEOMETRY', '#e6dac8'],
    [3, 0, 'FRENCH', '#ebe2d4'],
    [4, 0, 'MATHS LAB', '#e6dac8'],
    [0, 1, 'DRAFTING', '#e8d7c6'],
    [2, 1, 'HISTORY', '#dfe2dc'],
    [4, 1, 'SKETCH', '#e8d7c6'],
    [1, 2, 'MODELS', '#e6dac8'],
    [3, 2, 'READING', '#ebe2d4'],
    [0, 3, 'ATLAS', '#dce2d8'],
    [2, 3, 'CHESS', '#e8d7c6'],
    [4, 3, 'STUDIO', '#dfe2dc'],
  ];

  ctx.textAlign = 'center';
  for (const [d, r, label, fill] of blocks) {
    const bx = gx + 58 + d * colW + 4;
    const by = gy + 32 + r * rowH + 5;
    ctx.fillStyle = fill;
    ctx.fillRect(bx, by, colW - 8, rowH - 10);
    ctx.strokeStyle = 'rgba(130,112,92,0.28)';
    ctx.strokeRect(bx, by, colW - 8, rowH - 10);
    ctx.fillStyle = '#3f352b';
    ctx.font = '600 10.5px -apple-system, "Helvetica Neue", sans-serif';
    ctx.fillText(label, bx + (colW - 8) * 0.5, by + (rowH - 10) * 0.5 + 4);
  }

  return finalizeColorTex(c);
}

// BAY 1 — Card 2: Elevation Sketch of a Classical Dome
function makeBay1DomeSketchTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 672;
  const ctx = c.getContext('2d');
  addPaperGrain(ctx, 512, 672, 102, '#f1e9da', 16);

  // Subtle architectural drafting margin
  ctx.strokeStyle = 'rgba(92,76,58,0.42)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(26, 26, 460, 620);

  const cx = 256;
  const baseY = 535;

  // Faint construction / proportion dashed grid lines
  ctx.save();
  ctx.setLineDash([5, 6]);
  ctx.strokeStyle = 'rgba(138,118,92,0.42)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx, 72);
  ctx.lineTo(cx, 565);
  ctx.moveTo(74, 345);
  ctx.lineTo(438, 345);
  ctx.moveTo(74, 425);
  ctx.lineTo(438, 425);
  // Golden proportion circle around dome
  ctx.arc(cx, 345, 132, Math.PI, 0, false);
  ctx.stroke();
  ctx.restore();

  // Sepia architectural ink elevation
  ctx.strokeStyle = '#3f3124';
  ctx.fillStyle = 'rgba(138,114,88,0.12)';
  ctx.lineWidth = 2.0;

  // Stepped podium plinth
  ctx.fillRect(92, baseY - 22, 328, 22);
  ctx.strokeRect(92, baseY - 22, 328, 22);
  ctx.strokeRect(80, baseY - 10, 352, 10);

  // Lower colonnade & pedimented portico
  ctx.strokeRect(114, 425, 284, 88);
  // 6 classical columns
  const colXs = [132, 174, 216, 296, 338, 380];
  for (const x of colXs) {
    ctx.fillStyle = '#f1e9da';
    ctx.fillRect(x - 7, 434, 14, 76);
    ctx.strokeRect(x - 7, 434, 14, 76);
    // Ionic capital & base
    ctx.strokeRect(x - 10, 428, 20, 6);
    ctx.strokeRect(x - 10, 508, 20, 5);
  }
  // Central arched doorway
  ctx.beginPath();
  ctx.moveTo(234, 513);
  ctx.lineTo(234, 466);
  ctx.arc(cx, 466, 22, Math.PI, 0, false);
  ctx.lineTo(278, 513);
  ctx.fillStyle = 'rgba(66,50,36,0.22)';
  ctx.fill();
  ctx.stroke();

  // Classical triangular pediment
  ctx.beginPath();
  ctx.moveTo(100, 425);
  ctx.lineTo(cx, 376);
  ctx.lineTo(412, 425);
  ctx.closePath();
  ctx.fillStyle = 'rgba(154,132,104,0.16)';
  ctx.fill();
  ctx.stroke();

  // Drum beneath dome with paired pilasters & arched clerestory windows
  ctx.strokeRect(138, 338, 236, 48);
  for (let i = -2; i <= 2; i++) {
    const wx = cx + i * 42;
    ctx.beginPath();
    ctx.moveTo(wx - 9, 378);
    ctx.lineTo(wx - 9, 356);
    ctx.arc(wx, 356, 9, Math.PI, 0, false);
    ctx.lineTo(wx + 9, 378);
    ctx.fillStyle = 'rgba(68,52,38,0.25)';
    ctx.fill();
    ctx.stroke();
  }

  // Hemispherical classical cupola dome with vertical ribs
  ctx.beginPath();
  ctx.arc(cx, 338, 118, Math.PI, 0, false);
  ctx.fillStyle = 'rgba(158,136,108,0.18)';
  ctx.fill();
  ctx.stroke();

  // Subtle shading hatch & ribs on cupola
  ctx.lineWidth = 1.2;
  for (const frac of [-0.68, -0.36, 0, 0.36, 0.68]) {
    ctx.beginPath();
    ctx.ellipse(cx, 338, Math.abs(frac) * 118 + 2, 118, 0, Math.PI, 0, false);
    ctx.strokeStyle = 'rgba(63,49,36,0.52)';
    ctx.stroke();
  }

  // Lantern & finial atop dome
  ctx.strokeStyle = '#3f3124';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(cx - 22, 184, 44, 36);
  ctx.beginPath();
  ctx.arc(cx, 184, 22, Math.PI, 0, false);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, 162);
  ctx.lineTo(cx, 134);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, 148, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = '#3f3124';
  ctx.fill();

  // Architectural plate title & scale bar
  ctx.fillStyle = '#47392b';
  ctx.font = 'italic 18px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.fillText('Fig. IV · Classical Cupola Elevation', cx, 588);

  // Graphic scale bar
  ctx.strokeStyle = '#5a4a39';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(176, 608, 160, 7);
  for (let i = 0; i < 4; i++) {
    if (i % 2 === 0) {
      ctx.fillStyle = '#5a4a39';
      ctx.fillRect(176 + i * 40, 608, 40, 7);
    }
  }

  return finalizeColorTex(c);
}

// BAY 1 — Card 3: Sepia World Map Postcard
function makeBay1WorldMapTexture() {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 440;
  const ctx = c.getContext('2d');
  addPaperGrain(ctx, 640, 440, 103, '#efe6d5', 15);

  // Cream postcard outer frame & ocean tint
  ctx.fillStyle = '#e7decb';
  ctx.fillRect(28, 28, 584, 384);
  ctx.strokeStyle = '#6f5c47';
  ctx.lineWidth = 2.2;
  ctx.strokeRect(28, 28, 584, 384);
  ctx.lineWidth = 1;
  ctx.strokeRect(34, 34, 572, 372);

  // Latitude & longitude graticule
  ctx.strokeStyle = 'rgba(116,96,74,0.28)';
  ctx.lineWidth = 1;
  for (let y = 78; y <= 370; y += 48) {
    ctx.beginPath();
    ctx.moveTo(34, y);
    ctx.lineTo(606, y);
    ctx.stroke();
  }
  for (let x = 86; x <= 560; x += 66) {
    ctx.beginPath();
    ctx.moveTo(x, 34);
    ctx.lineTo(x, 406);
    ctx.stroke();
  }

  // Stylized vintage cartographic continents in warm sepia-ochre
  const drawPoly = (pts) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fillStyle = 'rgba(162,134,98,0.52)';
    ctx.fill();
    ctx.strokeStyle = '#5e4b37';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  };

  // North America
  drawPoly([[78,108],[156,88],[208,118],[184,174],[144,196],[128,224],[102,190],[82,148]]);
  // South America
  drawPoly([[152,232],[196,244],[216,288],[184,358],[162,366],[154,306],[138,262]]);
  // Europe + Asia
  drawPoly([[278,106],[344,92],[448,88],[546,112],[556,162],[502,216],[462,202],[432,248],[398,210],[354,194],[312,174],[272,152]]);
  // Africa
  drawPoly([[284,186],[344,186],[372,234],[348,318],[318,342],[298,292],[274,232]]);
  // Australia
  drawPoly([[476,274],[536,276],[548,318],[510,336],[470,312]]);

  // Delicate compass rose in lower-left ocean
  const rcx = 92, rcy = 336;
  ctx.strokeStyle = '#5a4835';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(rcx, rcy, 24, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const len = i % 2 === 0 ? 28 : 16;
    ctx.beginPath();
    ctx.moveTo(rcx, rcy);
    ctx.lineTo(rcx + Math.cos(a) * len, rcy + Math.sin(a) * len);
    ctx.stroke();
  }

  // Cartouche title
  ctx.fillStyle = '#f2eadb';
  ctx.fillRect(216, 354, 208, 36);
  ctx.strokeStyle = '#6f5c47';
  ctx.strokeRect(216, 354, 208, 36);
  ctx.fillStyle = '#473829';
  ctx.font = '600 15px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.fillText('ORBIS TERRARUM', 320, 377);

  return finalizeColorTex(c);
}

// BAY 1 — Card 4: Cream Memo Note
function makeBay1MemoTexture() {
  const c = document.createElement('canvas');
  c.width = 420;
  c.height = 390;
  const ctx = c.getContext('2d');
  addPaperGrain(ctx, 420, 390, 104, '#f8f3e9', 12);

  // Subtle gold letterhead bar
  ctx.fillStyle = '#c8ae82';
  ctx.fillRect(34, 34, 352, 3);

  ctx.fillStyle = '#5a4b3a';
  ctx.font = '600 16px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'left';
  ctx.fillText('STUDIO NOTES', 36, 66);

  // Faint ruled lines
  ctx.strokeStyle = 'rgba(176,158,134,0.34)';
  ctx.lineWidth = 1;
  for (let y = 114; y <= 340; y += 44) {
    ctx.beginPath();
    ctx.moveTo(34, y);
    ctx.lineTo(386, y);
    ctx.stroke();
  }

  // Neat checklist items
  const items = [
    [true, 'Dome elevation scale 1:50'],
    [true, 'Balsa bridge truss sketch'],
    [false, 'Finish Atlas Ch. 4'],
    [false, 'Pack compass & ruler'],
    [false, 'Geometry problem set'],
  ];

  ctx.font = 'italic 19px Georgia, "Times New Roman", serif';
  items.forEach(([done, text], idx) => {
    const y = 106 + idx * 44;
    ctx.strokeStyle = '#6c5a46';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(42, y - 14, 15, 15);
    if (done) {
      ctx.beginPath();
      ctx.moveTo(45, y - 7);
      ctx.lineTo(50, y - 2);
      ctx.lineTo(61, y - 15);
      ctx.strokeStyle = '#9c7d4d';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
    ctx.fillStyle = done ? '#7a6c5c' : '#3a3026';
    ctx.fillText(text, 72, y);
  });

  return finalizeColorTex(c);
}

// BAY 2 — Card 1: Study Schedule Card (Scholar / Musician)
function makeBay2ScheduleTexture() {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 480;
  const ctx = c.getContext('2d');
  addPaperGrain(ctx, 640, 480, 201, '#f6f2ea', 13);

  ctx.strokeStyle = '#a89a84';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, 592, 432);

  ctx.fillStyle = '#332d26';
  ctx.font = '600 22px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.fillText('CONSERVATORY & STUDY LOG', 320, 68);

  ctx.fillStyle = '#847664';
  ctx.font = '500 11px -apple-system, "Helvetica Neue", sans-serif';
  ctx.fillText('BAY II  ·  LITERATURE, BOTANY & CHAMBER MUSIC', 320, 90);

  const rows = [
    ['MONDAY', 'Piano Scales & Arpeggios', 'Botany Sketchbook'],
    ['TUESDAY', 'Classical Literature', 'Nocturne Sight-Reading'],
    ['WEDNESDAY', 'Natural History Lab', 'Latin & Poetry'],
    ['THURSDAY', 'Harmony & Counterpoint', 'Mathematics'],
    ['FRIDAY', 'Chamber Practice', 'Essay Draft'],
    ['SATURDAY', 'Recital Rehearsal', 'Free Reading'],
  ];

  rows.forEach(([day, am, pm], idx) => {
    const y = 132 + idx * 52;
    ctx.fillStyle = idx % 2 === 0 ? 'rgba(224,215,200,0.34)' : 'rgba(244,238,228,0.22)';
    ctx.fillRect(46, y - 22, 548, 42);
    ctx.strokeStyle = 'rgba(150,136,116,0.26)';
    ctx.beginPath();
    ctx.moveTo(46, y + 20);
    ctx.lineTo(594, y + 20);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#6f5c43';
    ctx.font = '600 12px -apple-system, "Helvetica Neue", sans-serif';
    ctx.fillText(day, 60, y + 3);

    ctx.fillStyle = '#383129';
    ctx.font = '15px Georgia, "Times New Roman", serif';
    ctx.fillText(am, 184, y + 3);
    ctx.fillStyle = '#554a3d';
    ctx.fillText(pm, 404, y + 3);
  });

  return finalizeColorTex(c);
}

// BAY 2 — Card 2: Botanical Leaf Etching Print
function makeBay2BotanicalTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 672;
  const ctx = c.getContext('2d');
  addPaperGrain(ctx, 512, 672, 202, '#f5efe4', 15);

  // Copperplate engraving plate impression border
  ctx.strokeStyle = 'rgba(104,92,74,0.42)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(32, 32, 448, 608);
  ctx.strokeStyle = 'rgba(104,92,74,0.22)';
  ctx.strokeRect(42, 42, 428, 588);

  // Graceful olive / eucalyptus botanical sprig
  ctx.strokeStyle = '#3f4938';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(232, 540);
  ctx.bezierCurveTo(238, 430, 266, 300, 256, 128);
  ctx.stroke();

  // Secondary side twig
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(246, 378);
  ctx.bezierCurveTo(205, 342, 165, 290, 146, 224);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(256, 310);
  ctx.bezierCurveTo(304, 274, 342, 232, 362, 174);
  ctx.stroke();

  // Helper to draw finely veined botanical leaf
  const drawLeaf = (x, y, ang, len, wid, tint) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.48, -wid, len, 0);
    ctx.quadraticCurveTo(len * 0.48, wid, 0, 0);
    ctx.fillStyle = tint;
    ctx.fill();
    ctx.strokeStyle = '#394232';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Central midrib & delicate lateral veins
    ctx.beginPath();
    ctx.moveTo(2, 0);
    ctx.lineTo(len * 0.92, 0);
    ctx.strokeStyle = 'rgba(57,66,50,0.65)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    for (let t = 0.24; t <= 0.76; t += 0.17) {
      ctx.beginPath();
      ctx.moveTo(len * t, 0);
      ctx.lineTo(len * (t + 0.14), -wid * 0.45);
      ctx.moveTo(len * t, 0);
      ctx.lineTo(len * (t + 0.14), wid * 0.45);
      ctx.stroke();
    }
    ctx.restore();
  };

  const leaves = [
    [238, 456, -2.55, 92, 22, 'rgba(104,120,90,0.44)'],
    [244, 434, -0.58, 96, 24, 'rgba(116,130,98,0.48)'],
    [252, 346, -0.45, 88, 22, 'rgba(98,114,84,0.46)'],
    [256, 266, -2.52, 86, 21, 'rgba(118,132,102,0.44)'],
    [258, 218, -0.52, 82, 20, 'rgba(104,120,90,0.46)'],
    [256, 152, -1.62, 66, 17, 'rgba(122,136,104,0.50)'],
    [194, 322, -2.65, 76, 18, 'rgba(112,126,96,0.44)'],
    [164, 268, -2.18, 72, 18, 'rgba(100,115,86,0.46)'],
    [314, 248, -0.42, 78, 19, 'rgba(114,128,98,0.46)'],
    [346, 198, -0.82, 70, 17, 'rgba(102,118,88,0.45)'],
  ];
  for (const l of leaves) drawLeaf(...l);

  // Small botanical olive berries
  const berries = [[218, 356], [288, 286], [228, 248]];
  for (const [bx, by] of berries) {
    ctx.beginPath();
    ctx.ellipse(bx, by, 7, 10, 0.3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(126,110,82,0.55)';
    ctx.fill();
    ctx.strokeStyle = '#473c2c';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  ctx.fillStyle = '#4a4236';
  ctx.font = 'italic 19px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.fillText('Olea europaea  ·  Plate XII', 256, 594);

  return finalizeColorTex(c);
}

// BAY 2 — Card 3: Minimalist Sheet-Music Excerpt
function makeBay2SheetMusicTexture() {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 450;
  const ctx = c.getContext('2d');
  addPaperGrain(ctx, 640, 450, 203, '#f7f1e5', 14);

  ctx.fillStyle = '#332b23';
  ctx.font = '600 22px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.fillText('NOCTURNE IN E♭', 320, 58);

  ctx.fillStyle = '#6c5f4e';
  ctx.font = 'italic 14px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'left';
  ctx.fillText('Andante cantabile', 52, 86);
  ctx.textAlign = 'right';
  ctx.fillText('Op. 9, No. 2', 588, 86);

  const drawStaffSystem = (topY) => {
    ctx.strokeStyle = '#53473b';
    ctx.lineWidth = 1.25;
    for (let s = 0; s < 5; s++) {
      const y = topY + s * 11;
      ctx.beginPath();
      ctx.moveTo(48, y);
      ctx.lineTo(592, y);
      ctx.stroke();
    }
    // Barlines
    for (const bx of [48, 224, 408, 592]) {
      ctx.beginPath();
      ctx.moveTo(bx, topY);
      ctx.lineTo(bx, topY + 44);
      ctx.stroke();
    }
    // Stylized minimal treble clef scroll
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(68, topY + 52);
    ctx.bezierCurveTo(64, topY + 18, 76, topY - 12, 72, topY + 12);
    ctx.bezierCurveTo(62, topY + 26, 82, topY + 34, 70, topY + 44);
    ctx.stroke();
  };

  drawStaffSystem(120);
  drawStaffSystem(224);
  drawStaffSystem(328);

  // Crisp eighth-note & quarter-note musical phrases with stems & slurs
  const drawNote = (x, y, stemUp = true) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.32);
    ctx.fillStyle = '#2d251d';
    ctx.beginPath();
    ctx.ellipse(0, 0, 6.2, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = '#2d251d';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    if (stemUp) {
      ctx.moveTo(x + 5.2, y);
      ctx.lineTo(x + 5.2, y - 34);
    } else {
      ctx.moveTo(x - 5.2, y);
      ctx.lineTo(x - 5.2, y + 34);
    }
    ctx.stroke();
  };

  const phrases = [
    [120, [33, 22, 16, 22, 11, 5, 16, 22, 27, 16, 11, 22]],
    [224, [27, 22, 16, 11, 5, 11, 16, 22, 33, 27, 22, 16]],
    [328, [22, 16, 11, 22, 27, 33, 22, 16, 11, 5, 16, 22]],
  ];

  for (const [sy, offsets] of phrases) {
    offsets.forEach((dy, i) => {
      const nx = 104 + i * 42;
      const ny = sy + dy;
      drawNote(nx, ny, dy > 20);
      // Connect pairs with clean beam
      if (i % 2 === 1) {
        const prevY = sy + offsets[i - 1];
        const up = dy > 20 && offsets[i - 1] > 20;
        ctx.strokeStyle = '#2d251d';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        if (up) {
          ctx.moveTo(nx - 42 + 5.2, prevY - 34);
          ctx.lineTo(nx + 5.2, ny - 34);
        } else {
          ctx.moveTo(nx - 42 - 5.2, prevY + 34);
          ctx.lineTo(nx - 5.2, ny + 34);
        }
        ctx.stroke();
      }
    });
    // Graceful legato slur arc
    ctx.strokeStyle = 'rgba(45,37,29,0.72)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(104, sy - 8);
    ctx.quadraticCurveTo(210, sy - 28, 314, sy - 8);
    ctx.stroke();
  }

  return finalizeColorTex(c);
}

// BAY 2 — Card 4: Geometric Golden-Ratio Diagram
function makeBay2GoldenRatioTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  addPaperGrain(ctx, 512, 512, 204, '#f1e8d8', 15);

  ctx.strokeStyle = 'rgba(110,92,70,0.42)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(24, 24, 464, 464);

  // Golden rectangle centered in card (w = 376, h = 232 -> ratio 1.62)
  const rx = 68, ry = 128, rw = 376, rh = 232;
  ctx.fillStyle = 'rgba(202,175,130,0.14)';
  ctx.fillRect(rx, ry, rw, rh);

  ctx.strokeStyle = '#3f3428';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(rx, ry, rw, rh);

  // Fibonacci square subdivisions
  const s1 = rh;          // 232
  const s2 = rw - s1;     // 144
  const s3 = rh - s2;     // 88
  const s4 = s2 - s3;     // 56
  const s5 = s3 - s4;     // 32

  ctx.lineWidth = 1.25;
  ctx.strokeStyle = 'rgba(68,56,42,0.72)';
  ctx.beginPath();
  // Vertical split 1
  ctx.moveTo(rx + s1, ry);
  ctx.lineTo(rx + s1, ry + rh);
  // Horizontal split 2
  ctx.moveTo(rx + s1, ry + s2);
  ctx.lineTo(rx + rw, ry + s2);
  // Vertical split 3
  ctx.moveTo(rx + s1 + s4, ry + s2);
  ctx.lineTo(rx + s1 + s4, ry + rh);
  // Horizontal split 4
  ctx.moveTo(rx + s1, ry + s2 + s5);
  ctx.lineTo(rx + s1 + s4, ry + s2 + s5);
  ctx.stroke();

  // Golden-ochre logarithmic spiral composed of exact quarter-circle arcs
  ctx.strokeStyle = '#9f783d';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(rx + s1, ry + s1, s1, Math.PI, Math.PI * 1.5, false);
  ctx.arc(rx + s1, ry + s2, s2, Math.PI * 1.5, 0, false);
  ctx.arc(rx + s1 + s4, ry + s2, s3, 0, Math.PI * 0.5, false);
  ctx.arc(rx + s1 + s4, ry + s2 + s5, s4, Math.PI * 0.5, Math.PI, false);
  ctx.arc(rx + s1 + s5, ry + s2 + s5, s5, Math.PI, Math.PI * 1.5, false);
  ctx.stroke();

  // Subtle compass arc & proportion annotation
  ctx.fillStyle = '#473a2c';
  ctx.font = 'italic 22px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.fillText('φ  =  (1 + √5) / 2  ≈  1.618', 256, 422);

  ctx.fillStyle = '#7e6c56';
  ctx.font = '600 12px -apple-system, "Helvetica Neue", sans-serif';
  ctx.fillText('SECTIO AUREA  ·  HARMONIC PROPORTION', 256, 86);

  return finalizeColorTex(c);
}

// BAY 3 — Card 1: Constellation Star-Chart Card (Artist / Astronomer)
function makeBay3StarChartTexture() {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 520;
  const ctx = c.getContext('2d');
  addPaperGrain(ctx, 640, 520, 301, '#f3ece0', 12);

  // Deep velvety midnight-indigo celestial chart framed in warm museum ivory
  const pad = 28;
  const bg = ctx.createRadialGradient(320, 240, 20, 320, 240, 310);
  bg.addColorStop(0, '#1e283b');
  bg.addColorStop(0.65, '#141c2c');
  bg.addColorStop(1, '#0e1420');
  ctx.fillStyle = bg;
  ctx.fillRect(pad, pad, 640 - pad * 2, 520 - pad * 2 - 44);

  // Fine champagne-gold celestial circles & ecliptic grid
  const cx = 320, cy = 234, rad = 186;
  ctx.strokeStyle = 'rgba(222,196,144,0.34)';
  ctx.lineWidth = 1.2;
  for (const r of [rad, rad * 0.68, rad * 0.36]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 20, cy + Math.sin(a) * 20);
    ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
    ctx.stroke();
  }

  // Background starfield
  const rand = makeRng(3019);
  for (let i = 0; i < 140; i++) {
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand()) * (rad - 6);
    const sx = cx + Math.cos(a) * d;
    const sy = cy + Math.sin(a) * d;
    const sr = 0.6 + rand() * 1.4;
    ctx.fillStyle = `rgba(248,236,206,${0.25 + rand() * 0.55})`;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Constellations: Ursa Major, Cassiopeia, Orion in champagne-gold hairlines
  const constellations = [
    [[196, 178], [234, 166], [268, 176], [298, 198], [336, 192], [344, 224], [302, 226]],
    [[378, 128], [404, 152], [430, 138], [452, 162], [476, 142]],
    [[212, 286], [264, 278], [242, 312], [250, 316], [258, 320], [228, 358], [282, 348]],
  ];

  ctx.strokeStyle = 'rgba(232,204,148,0.78)';
  ctx.lineWidth = 1.4;
  for (const poly of constellations) {
    ctx.beginPath();
    ctx.moveTo(poly[0][0], poly[0][1]);
    for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
    ctx.stroke();

    for (const [sx, sy] of poly) {
      ctx.fillStyle = '#fff5dc';
      ctx.beginPath();
      ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Museum caption on cream bottom band
  ctx.fillStyle = '#332d26';
  ctx.font = '600 16px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.fillText('CELESTIAL ATLAS  ·  NORTHERN HEMISPHERE', 320, 480);

  return finalizeColorTex(c);
}

// BAY 3 — Card 2: Warm Terracotta & Sage Abstract Watercolor Study
function makeBay3WatercolorTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 672;
  const ctx = c.getContext('2d');
  addPaperGrain(ctx, 512, 672, 302, '#f7f2e8', 18);

  // Soft layered translucent washes (terracotta, sage, warm sand)
  const drawWash = (cx, cy, rx, ry, rot, colInner, colOuter) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    const g = ctx.createRadialGradient(0, 0, Math.min(rx, ry) * 0.12, 0, 0, Math.max(rx, ry));
    g.addColorStop(0, colInner);
    g.addColorStop(0.75, colOuter);
    g.addColorStop(1, 'rgba(247,242,232,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawWash(210, 236, 155, 128, -0.25, 'rgba(196,120,86,0.58)', 'rgba(196,120,86,0.22)');
  drawWash(316, 398, 162, 138, 0.35, 'rgba(128,144,120,0.54)', 'rgba(128,144,120,0.18)');
  drawWash(186, 456, 118, 96, -0.18, 'rgba(214,184,142,0.52)', 'rgba(214,184,142,0.15)');
  drawWash(312, 208, 98, 86, 0.2, 'rgba(216,158,122,0.40)', 'rgba(216,158,122,0.08)');

  // Painterly organic arch & serene charcoal ink gesture
  ctx.fillStyle = 'rgba(182,108,78,0.44)';
  ctx.beginPath();
  ctx.arc(236, 360, 92, Math.PI, 0, false);
  ctx.lineTo(328, 520);
  ctx.lineTo(144, 520);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(54,47,40,0.68)';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(118, 398);
  ctx.bezierCurveTo(188, 224, 326, 212, 384, 344);
  ctx.stroke();

  // Subtle matte white passe-partout gallery border
  ctx.strokeStyle = '#f7f2e8';
  ctx.lineWidth = 34;
  ctx.strokeRect(17, 17, 478, 638);
  ctx.strokeStyle = 'rgba(140,126,108,0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(34, 34, 444, 604);

  return finalizeColorTex(c);
}

// BAY 3 — Card 3: Moon-Phase Print
function makeBay3MoonPhaseTexture() {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 368;
  const ctx = c.getContext('2d');
  addPaperGrain(ctx, 640, 368, 303, '#f3ece0', 12);

  // Warm charcoal-stone matte print field inside ivory frame
  ctx.fillStyle = '#282522';
  ctx.fillRect(24, 24, 592, 320);
  ctx.strokeStyle = 'rgba(218,194,152,0.42)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(34, 34, 572, 300);

  // Subtle horizontal golden axis
  ctx.strokeStyle = 'rgba(218,194,152,0.22)';
  ctx.beginPath();
  ctx.moveTo(58, 178);
  ctx.lineTo(582, 178);
  ctx.stroke();

  // 7 crisp lunar phases across the horizontal axis
  const r = 27;
  const xs = [96, 170, 244, 320, 396, 470, 544];
  const phases = [-0.72, -0.35, 0.0, 1.0, 0.0, 0.35, 0.72]; // shadow offset factor

  xs.forEach((mx, i) => {
    const my = 178;
    // Faint moon ring outline
    ctx.strokeStyle = 'rgba(232,216,184,0.38)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(mx, my, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.arc(mx, my, r, 0, Math.PI * 2);
    ctx.clip();

    // Illuminated ivory-gold lunar disc
    const mg = ctx.createRadialGradient(mx - 6, my - 6, 4, mx, my, r);
    mg.addColorStop(0, '#faf2e1');
    mg.addColorStop(1, '#d9c59e');
    ctx.fillStyle = mg;
    ctx.fillRect(mx - r, my - r, r * 2, r * 2);

    // Subtle dark shadow mask for crescents & quarters
    if (i !== 3) {
      ctx.fillStyle = '#282522';
      if (i === 0) {
        ctx.beginPath();
        ctx.arc(mx - 12, my, r * 0.96, 0, Math.PI * 2);
        ctx.fill();
      } else if (i === 1) {
        ctx.fillRect(mx - r, my - r, r, r * 2);
      } else if (i === 2) {
        ctx.beginPath();
        ctx.ellipse(mx - r * 0.78, my, r * 0.65, r * 1.05, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (i === 4) {
        ctx.beginPath();
        ctx.ellipse(mx + r * 0.78, my, r * 0.65, r * 1.05, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (i === 5) {
        ctx.fillRect(mx, my - r, r, r * 2);
      } else if (i === 6) {
        ctx.beginPath();
        ctx.arc(mx + 12, my, r * 0.96, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Unused local ref guard
    void phases[i];
    ctx.restore();
  });

  ctx.fillStyle = '#e5d4b4';
  ctx.font = '500 15px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.fillText('L U N A R   C Y C L E S', 320, 286);

  return finalizeColorTex(c);
}

// BAY 3 — Card 4: Neat Color-Swatch Card
function makeBay3ColorSwatchTexture() {
  const c = document.createElement('canvas');
  c.width = 440;
  c.height = 480;
  const ctx = c.getContext('2d');
  addPaperGrain(ctx, 440, 480, 304, '#f8f4ec', 12);

  ctx.fillStyle = '#3d352c';
  ctx.font = '600 15px -apple-system, "Helvetica Neue", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ATELIER PIGMENT PALETTE', 220, 46);

  const swatches = [
    ['#e4d7c3', 'NO. 01', 'TRAVERTINE'],
    ['#c5845d', 'NO. 02', 'TERRACOTTA'],
    ['#87967d', 'NO. 03', 'SAGE LEAF'],
    ['#c8a46c', 'NO. 04', 'RAW OCHRE'],
    ['#7d6752', 'NO. 05', 'WARM UMBER'],
    ['#293446', 'NO. 06', 'MIDNIGHT'],
  ];

  swatches.forEach(([hex, code, name], idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 42 + col * 188;
    const y = 74 + row * 126;

    ctx.fillStyle = hex;
    ctx.fillRect(x, y, 168, 82);
    ctx.strokeStyle = 'rgba(84,72,58,0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, 168, 82);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#7e705f';
    ctx.font = '600 10.5px -apple-system, "Helvetica Neue", sans-serif';
    ctx.fillText(code, x, y + 98);
    ctx.fillStyle = '#3d342a';
    ctx.font = '500 11.5px Georgia, "Times New Roman", serif';
    ctx.fillText(name, x + 52, y + 98);
  });

  return finalizeColorTex(c);
}

// ---------------------------------------------------------------------------
// Geometry Helpers
// ---------------------------------------------------------------------------

function makeBox(w, h, d, r, mat, x = 0, y = 0, z = 0, cast = true, receive = true) {
  const rad = Math.min(r, w * 0.45, h * 0.45, d * 0.45);
  const geo = rad > 0.0002
    ? new RoundedBoxGeometry(w, h, d, 2, rad)
    : new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

// ---------------------------------------------------------------------------
// Public Builder: buildStudyMicroDetails(parent, mats) -> { group, ledMeshes }
// ---------------------------------------------------------------------------

export function buildStudyMicroDetails(parent, mats = {}) {
  const group = new THREE.Group();
  group.name = 'KidsStudyMicroDetails';
  const ledMeshes = [];

  // Shared procedural textures
  const brushedBump = makeBrushedBrassBumpTexture();
  const usbDecalTex = makeUsbPlateDecalTexture();
  const cordTex = makeBraidedCordTextures();
  const prismBump = makePrismaticLensBumpTexture();
  const softShadowTex = makeSoftShadowTexture();

  // Cloned architectural materials (never mutating shared mats.*)
  const brassFrameMat = mats.champagneChromeMat
    ? mats.champagneChromeMat.clone()
    : new THREE.MeshStandardMaterial({ color: 0xdcc296, metalness: 0.92, roughness: 0.24 });
  brassFrameMat.color.setHex(0xdcc296);
  brassFrameMat.metalness = 0.94;
  brassFrameMat.roughness = 0.25;
  brassFrameMat.bumpMap = brushedBump;
  brassFrameMat.bumpScale = 0.00035;
  brassFrameMat.envMapIntensity = 1.65;

  const brassInsertMat = mats.champagneChromeMat
    ? mats.champagneChromeMat.clone()
    : new THREE.MeshStandardMaterial({ color: 0xe5d0ac, metalness: 0.92, roughness: 0.28 });
  brassInsertMat.color.setHex(0xe5d0ac);
  brassInsertMat.metalness = 0.92;
  brassInsertMat.roughness = 0.28;
  brassInsertMat.bumpMap = brushedBump;
  brassInsertMat.bumpScale = 0.00028;
  brassInsertMat.envMapIntensity = 1.50;

  const brassBevelMat = mats.champagneChromeMat
    ? mats.champagneChromeMat.clone()
    : new THREE.MeshStandardMaterial({ color: 0xedd9b8, metalness: 0.97, roughness: 0.14 });
  brassBevelMat.color.setHex(0xedd9b8);
  brassBevelMat.metalness = 0.97;
  brassBevelMat.roughness = 0.14;
  brassBevelMat.envMapIntensity = 1.95;

  const bronzeMat = mats.darkBronzeMat
    ? mats.darkBronzeMat.clone()
    : new THREE.MeshStandardMaterial({ color: 0x2b231c, metalness: 0.80, roughness: 0.34 });
  bronzeMat.color.setHex(0x2b231c);
  bronzeMat.metalness = 0.80;
  bronzeMat.roughness = 0.34;
  bronzeMat.envMapIntensity = 1.15;

  const shadowCavityMat = new THREE.MeshStandardMaterial({
    color: 0x100d0a,
    roughness: 0.92,
    metalness: 0.08,
  });

  const socketShutterMat = new THREE.MeshStandardMaterial({
    color: 0x181512,
    roughness: 0.52,
    metalness: 0.16,
    envMapIntensity: 0.55,
  });

  const usbGoldMat = new THREE.MeshStandardMaterial({
    color: 0xd1a458,
    metalness: 0.95,
    roughness: 0.24,
  });

  const epdmRubberMat = new THREE.MeshStandardMaterial({
    color: 0x1e1b18,
    roughness: 0.88,
    metalness: 0.04,
  });

  const braidedCordMat = new THREE.MeshStandardMaterial({
    map: cordTex.map,
    bumpMap: cordTex.bumpMap,
    bumpScale: 0.0012,
    color: 0xa49684,
    roughness: 0.92,
    metalness: 0.02,
    envMapIntensity: 0.35,
  });

  const plugBodyMat = new THREE.MeshStandardMaterial({
    color: 0x3b332c,
    roughness: 0.62,
    metalness: 0.08,
    envMapIntensity: 0.45,
  });

  const paperEdgeMat = new THREE.MeshStandardMaterial({
    color: 0xefe7d9,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.25,
  });

  const steelNeedleMat = new THREE.MeshStandardMaterial({
    color: 0xbcb8b0,
    metalness: 0.92,
    roughness: 0.22,
  });

  const softShadowMat = new THREE.MeshBasicMaterial({
    map: softShadowTex,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const ledAmberMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.75, 1.08, 0.36),
  });

  const diffuserLensMat = new THREE.MeshPhysicalMaterial({
    color: 0xfff5e4,
    emissive: new THREE.Color(0xffd592),
    emissiveIntensity: 0.46,
    bumpMap: prismBump,
    bumpScale: 0.0005,
    roughness: 0.34,
    metalness: 0.0,
    transmission: 0.18,
    transparent: true,
    opacity: 0.90,
    clearcoat: 0.25,
    clearcoatRoughness: 0.36,
    envMapIntensity: 0.55,
  });

  // Shared hardware sub-helpers matching hardware.js Palladiom quality
  const addLedPinhole = (target, x, y, z, r = 0.00072) => {
    const bezel = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 1.65, r * 1.65, 0.0012, 14),
      shadowCavityMat
    );
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(x, y, z);
    target.add(bezel);

    const led = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, 0.0015, 12),
      ledAmberMat
    );
    led.rotation.x = Math.PI / 2;
    led.position.set(x, y, z + 0.00028);
    led.name = 'StudyMicroLED';
    target.add(led);
    ledMeshes.push(led);
    return led;
  };

  const addDecal = (target, w, h, tex, x, y, z) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    m.position.set(x, y, z);
    target.add(m);
    return m;
  };

  const buildUniversalSocket = (target, cx, cy, zFace, scale = 1.0) => {
    const s = scale;
    target.add(makeBox(0.052 * s, 0.052 * s, 0.0030, 0.0022 * s, bronzeMat, cx, cy, zFace - 0.0004, false, true));
    target.add(makeBox(0.045 * s, 0.045 * s, 0.0024, 0.0016 * s, socketShutterMat, cx, cy, zFace + 0.0004, false, true));

    const wellRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.0155 * s, 0.0011 * s, 10, 28),
      bronzeMat
    );
    wellRim.position.set(cx, cy - 0.0025 * s, zFace + 0.0016);
    target.add(wellRim);

    const earth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0034 * s, 0.0034 * s, 0.002, 16),
      shadowCavityMat
    );
    earth.rotation.x = Math.PI / 2;
    earth.position.set(cx, cy + 0.0076 * s, zFace + 0.0011);
    target.add(earth);

    for (const sx of [-1, 1]) {
      const slot = makeBox(
        0.0066 * s, 0.0029 * s, 0.002, 0.0008 * s,
        shadowCavityMat, cx + sx * 0.0086 * s, cy - 0.0074 * s, zFace + 0.0011, false, false
      );
      slot.rotation.z = sx * 0.16;
      target.add(slot);

      const roundPin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0024 * s, 0.0024 * s, 0.0022, 12),
        shadowCavityMat
      );
      roundPin.rotation.x = Math.PI / 2;
      roundPin.position.set(cx + sx * 0.0088 * s, cy - 0.0074 * s, zFace + 0.0011);
      target.add(roundPin);
    }

    target.add(makeBox(0.015 * s, 0.0028 * s, 0.0022, 0.0006 * s, brassFrameMat, cx, cy + 0.0185 * s, zFace + 0.0014, false, false));
  };

  const buildUsbCPort = (target, cx, cy, zFace) => {
    const rim = makeBox(0.0132, 0.0062, 0.0024, 0.0028, brassBevelMat, cx, cy, zFace + 0.0004, false, false);
    const cavity = makeBox(0.0102, 0.0036, 0.0026, 0.0016, shadowCavityMat, cx, cy, zFace + 0.0008, false, false);
    const tongue = makeBox(0.0070, 0.0008, 0.0022, 0.0002, usbGoldMat, cx, cy, zFace + 0.0012, false, false);
    target.add(rim, cavity, tongue);
  };

  // Shared turned 3D champagne-brass push-pin geometry (architectural brass thumbtack)
  const pinProfile = [
    new THREE.Vector2(0.0000, 0.0000),
    new THREE.Vector2(0.0030, 0.0000),
    new THREE.Vector2(0.0032, 0.0010), // seated brass collar base
    new THREE.Vector2(0.0019, 0.0024), // concave turned waist
    new THREE.Vector2(0.0020, 0.0044),
    new THREE.Vector2(0.0036, 0.0060), // flared ergonomic grip crown
    new THREE.Vector2(0.0034, 0.0068),
    new THREE.Vector2(0.0018, 0.0074),
    new THREE.Vector2(0.0000, 0.0076),
  ];
  const pinHeadGeo = new THREE.LatheGeometry(pinProfile, 20);
  pinHeadGeo.rotateX(Math.PI / 2); // align lathe +Y outward along local +Z (+X world)
  const pinNeedleGeo = new THREE.CylinderGeometry(0.00048, 0.00025, 0.0068, 8);
  pinNeedleGeo.rotateX(Math.PI / 2);

  const addPushPin = (target, x, y, zCardFront) => {
    const pin = new THREE.Group();
    pin.position.set(x, y, zCardFront);
    const needle = new THREE.Mesh(pinNeedleGeo, steelNeedleMat);
    needle.position.z = -0.0032; // Pierces cleanly back into recessed Belgian linen at X = 0.049
    const head = new THREE.Mesh(pinHeadGeo, brassBevelMat);
    head.castShadow = true;
    head.receiveShadow = true;
    pin.add(needle, head);
    target.add(pin);
  };

  // -------------------------------------------------------------------------
  // LAYER 1: 3 BESPOKE DESK-LEVEL CHAMPAGNE-BRASS POWER + 65W USB-C WALL PLATES
  //          Mounted flush on marble backsplash at X = 0.036, Y = 0.855, Z = Z_i - 0.340
  // -------------------------------------------------------------------------
  const plateW = 0.148, plateH = 0.068, plateD = 0.008;

  BAY_ZS.forEach((bayZ, idx) => {
    const plate = new THREE.Group();
    plate.name = `StudyMicro_DeskPowerPlate_${idx + 1}`;
    plate.position.set(WALL_X, 0.855, bayZ - 0.340);
    plate.rotation.y = Math.PI / 2; // local +Z -> world +X, local +X -> world -Z (L->R)
    group.add(plate);

    // Dark-bronze recessed shadow-gap collar grounded flush to marble X = 0.036
    plate.add(makeBox(plateW - 0.005, plateH - 0.005, 0.0036, 0.0015, bronzeMat, 0, 0, 0.0018));
    // Beveled brushed champagne-brass outer wall plate (148 × 68 × 8 mm)
    plate.add(makeBox(plateW, plateH, plateD, 0.0016, brassFrameMat, 0, 0, 0.0022 + plateD * 0.5));
    // Machined polished chamfer lip framing the recessed module well
    plate.add(makeBox(plateW - 0.010, plateH - 0.010, 0.0016, 0.0008, brassBevelMat, 0, 0, 0.0098, false, true));
    // Dark recessed inner cavity well
    plate.add(makeBox(plateW - 0.014, plateH - 0.014, 0.0022, 0.0006, shadowCavityMat, 0, 0, 0.0096, false, false));

    const zFace = 0.0108;

    // Left Module: Recessed Indian/Universal 3-Pin Power Socket with obsidian shutter
    buildUniversalSocket(plate, -0.032, 0, zFace + 0.0006, 0.96);

    // Hairline machined bronze divider bar
    plate.add(makeBox(0.0022, 0.052, 0.0032, 0.0004, bronzeMat, 0.003, 0, zFace + 0.0005, false, false));

    // Right Module: Dual 65W USB-C PD ports + etched label + warm amber pinhole LED
    const usbX = 0.035;
    plate.add(makeBox(0.056, 0.052, 0.0028, 0.0011, brassInsertMat, usbX, 0, zFace + 0.0006, false, true));
    addDecal(plate, 0.052, 0.049, usbDecalTex, usbX, 0, zFace + 0.00225);
    buildUsbCPort(plate, usbX + 0.0055, 0.0068, zFace + 0.0018);
    buildUsbCPort(plate, usbX + 0.0055, -0.0068, zFace + 0.0018);
    addLedPinhole(plate, usbX + 0.0205, 0.0185, zFace + 0.0022, 0.00062);
  });

  // -------------------------------------------------------------------------
  // LAYER 2: 3 CURATED LINEN PINBOARD COLLAGES (Front linen face X = 0.052 m)
  //          Cards sit cleanly at X = 0.0535..0.0555 m with zero z-fighting
  // -------------------------------------------------------------------------
  const pinboardCollages = [
    // Bay 1: Kid 1 — Architect / Explorer
    [
      { name: 'Timetable',  tex: makeBay1TimetableTexture(),   w: 0.215, h: 0.160, x: -0.235, y:  0.092, tiltDeg:  2.8, pins: 2 },
      { name: 'MemoNote',   tex: makeBay1MemoTexture(),        w: 0.135, h: 0.125, x: -0.245, y: -0.105, tiltDeg: -5.1, pins: 1 },
      { name: 'DomeSketch', tex: makeBay1DomeSketchTexture(),  w: 0.174, h: 0.228, x:  0.008, y:  0.008, tiltDeg: -3.5, pins: 2 },
      { name: 'WorldMap',   tex: makeBay1WorldMapTexture(),    w: 0.196, h: 0.136, x:  0.236, y: -0.022, tiltDeg:  4.6, pins: 2 },
    ],
    // Bay 2: Kid 2 — Scholar / Musician
    [
      { name: 'Schedule',   tex: makeBay2ScheduleTexture(),    w: 0.210, h: 0.156, x: -0.235, y:  0.088, tiltDeg: -3.1, pins: 2 },
      { name: 'Botanical',  tex: makeBay2BotanicalTexture(),   w: 0.166, h: 0.228, x: -0.006, y: -0.005, tiltDeg:  3.7, pins: 2 },
      { name: 'SheetMusic', tex: makeBay2SheetMusicTexture(),  w: 0.204, h: 0.144, x:  0.230, y:  0.095, tiltDeg: -4.3, pins: 2 },
      { name: 'GoldenRat',  tex: makeBay2GoldenRatioTexture(), w: 0.148, h: 0.148, x:  0.222, y: -0.102, tiltDeg:  5.0, pins: 1 },
    ],
    // Bay 3: Kid 3 — Artist / Astronomer
    [
      { name: 'StarChart',  tex: makeBay3StarChartTexture(),   w: 0.210, h: 0.170, x: -0.235, y:  0.084, tiltDeg:  3.2, pins: 2 },
      { name: 'Watercolor', tex: makeBay3WatercolorTexture(),  w: 0.168, h: 0.224, x:  0.002, y: -0.006, tiltDeg: -3.9, pins: 2 },
      { name: 'MoonPhase',  tex: makeBay3MoonPhaseTexture(),   w: 0.200, h: 0.115, x:  0.232, y:  0.110, tiltDeg:  4.2, pins: 2 },
      { name: 'Swatches',   tex: makeBay3ColorSwatchTexture(), w: 0.144, h: 0.154, x:  0.228, y: -0.094, tiltDeg: -5.3, pins: 1 },
    ],
  ];

  const cardThick = 0.0015; // Realistic 1.5 mm archival paper card thickness

  BAY_ZS.forEach((bayZ, bayIdx) => {
    const collageGroup = new THREE.Group();
    collageGroup.name = `StudyMicro_PinboardCollage_${bayIdx + 1}`;
    collageGroup.position.set(PINBOARD_X, PINBOARD_CY, bayZ);
    collageGroup.rotation.y = Math.PI / 2; // local +Z -> world +X (outward from linen)
    group.add(collageGroup);

    pinboardCollages[bayIdx].forEach((card, cIdx) => {
      const holder = new THREE.Group();
      holder.name = `PinCard_${bayIdx + 1}_${card.name}`;
      // Subtle stagger in X ∈ [0.05425, 0.05485] -> back ≥ 0.0535, front ≤ 0.0556 (zero z-fight!)
      const cardCenterZ = 0.0023 + (cIdx % 2) * 0.00035;
      holder.position.set(card.x, card.y, 0);
      holder.rotation.z = THREE.MathUtils.degToRad(card.tiltDeg);
      collageGroup.add(holder);

      // Soft translucent drop shadow resting gently off linen at X = 0.05255
      const shadowPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(card.w + 0.014, card.h + 0.014),
        softShadowMat
      );
      shadowPlane.position.set(0.0032, -0.0038, 0.00055 + (cIdx % 2) * 0.0001);
      holder.add(shadowPlane);

      // Multi-material 1.5 mm archival card (front face = crisp print, edges/back = cotton paper)
      const frontMat = new THREE.MeshStandardMaterial({
        map: card.tex,
        roughness: 0.86,
        metalness: 0.0,
        envMapIntensity: 0.28,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const cardMesh = new THREE.Mesh(
        new THREE.BoxGeometry(card.w, card.h, cardThick),
        [paperEdgeMat, paperEdgeMat, paperEdgeMat, paperEdgeMat, frontMat, paperEdgeMat]
      );
      cardMesh.position.z = cardCenterZ;
      cardMesh.castShadow = true;
      cardMesh.receiveShadow = true;
      holder.add(cardMesh);

      // Turned 3D champagne-brass push-pins piercing top corners or top center
      const pinZ = cardCenterZ + cardThick * 0.5;
      const pinY = card.h * 0.5 - 0.013;
      if (card.pins === 2) {
        const pinX = card.w * 0.5 - 0.016;
        addPushPin(holder, -pinX, pinY, pinZ);
        addPushPin(holder,  pinX, pinY, pinZ);
      } else {
        addPushPin(holder, 0, pinY, pinZ);
      }
    });
  });

  // -------------------------------------------------------------------------
  // LAYER 3: 3 ENGRAVED ROYAL CHAMPAGNE-BRASS BAY MEDALLION PLAQUES (I, II, III)
  //          Centered on lower-shelf center brass trim (X = 0.246, Y = 1.577, Z = Z_i)
  // -------------------------------------------------------------------------
  const plqW = 0.054, plqH = 0.018, plqD = 0.0025;
  const rivetGeo = new THREE.CylinderGeometry(0.00115, 0.00115, 0.0009, 12);
  rivetGeo.rotateX(Math.PI / 2);

  BAY_ZS.forEach((bayZ, idx) => {
    const numeral = BAY_NUMERALS[idx];
    const plaque = new THREE.Group();
    plaque.name = `StudyMicro_BayMedallion_${numeral}`;
    plaque.position.set(SHELF_TRIM_X, SHELF_TRIM_Y, bayZ);
    plaque.rotation.y = Math.PI / 2;
    group.add(plaque);

    // Hairline dark-bronze recessed shadow groove backing flush at X = 0.246
    plaque.add(makeBox(plqW + 0.0018, plqH + 0.0018, 0.0009, 0.0004, bronzeMat, 0, 0, 0.00045, false, true));
    // Slim beveled brushed champagne-brass medallion (54 × 18 × 2.5 mm)
    plaque.add(makeBox(plqW, plqH, plqD, 0.0011, brassFrameMat, 0, 0, 0.0006 + plqD * 0.5, true, true));

    // Crisp laser-etched Roman numeral artwork face (zero z-fighting)
    const plaqueTex = makeMedallionPlaqueTexture(numeral);
    addDecal(plaque, plqW - 0.0025, plqH - 0.0020, plaqueTex, 0, 0, 0.0006 + plqD + 0.00022);

    // Twin microscopic countersunk cabinetmaker rivet pins
    for (const sx of [-1, 1]) {
      const rivet = new THREE.Mesh(rivetGeo, brassBevelMat);
      rivet.position.set(sx * (plqW * 0.5 - 0.0042), 0, 0.0006 + plqD + 0.0001);
      plaque.add(rivet);
    }
  });

  // -------------------------------------------------------------------------
  // LAYER 4: CONCEALED UNDER-DESK BRAIDED LINEN POWER CORDS & BRASS CABLE CLIPS
  //          Envelope: X = 0.055..0.115, Y = 0.08..0.75, Z = Z_i - 0.450
  // -------------------------------------------------------------------------
  const saddleArcGeo = new THREE.TorusGeometry(0.0052, 0.0015, 8, 18, Math.PI * 1.15);
  const clipScrewGeo = new THREE.CylinderGeometry(0.0012, 0.0012, 0.0012, 10);
  clipScrewGeo.rotateZ(Math.PI / 2);

  BAY_ZS.forEach((bayZ, idx) => {
    const cordZ = bayZ - 0.450;
    const cordGroup = new THREE.Group();
    cordGroup.name = `StudyMicro_UnderDeskCord_${idx + 1}`;
    group.add(cordGroup);

    // 1. Under-desk brass grommet exit sleeve + dark rubber strain-relief bushing
    //    Directly beneath the desk's flush cable grommet (X = 0.115, Z = bayZ - 0.450, desk underside Y = 0.720)
    const grommetSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0155, 0.0145, 0.008, 22),
      brassFrameMat
    );
    grommetSleeve.position.set(0.115, 0.720, cordZ);
    cordGroup.add(grommetSleeve);

    const grommetBushing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0062, 0.0046, 0.012, 16),
      epdmRubberMat
    );
    grommetBushing.position.set(0.115, 0.713, cordZ);
    cordGroup.add(grommetBushing);

    // 2. Recessed low wall power outlet box at (X = 0.036, Y = 0.240, Z = cordZ)
    const lowBox = new THREE.Group();
    lowBox.name = `StudyMicro_LowWallOutlet_${idx + 1}`;
    lowBox.position.set(WALL_X, 0.240, cordZ);
    lowBox.rotation.y = Math.PI / 2;
    cordGroup.add(lowBox);

    const lbW = 0.084, lbH = 0.064, lbD = 0.008;
    lowBox.add(makeBox(lbW - 0.004, lbH - 0.004, 0.0032, 0.0012, shadowCavityMat, 0, 0, 0.0016));
    lowBox.add(makeBox(lbW, lbH, lbD, 0.0016, bronzeMat, 0, 0, 0.0016 + lbD * 0.5));
    lowBox.add(makeBox(lbW - 0.008, lbH - 0.008, 0.0014, 0.0008, brassFrameMat, 0, 0, 0.0094, false, true));
    buildUniversalSocket(lowBox, 0, 0, 0.0102, 0.92);

    // Sleek low-profile right-angle matte-bronze power plug seated into low outlet
    lowBox.add(makeBox(0.028, 0.030, 0.013, 0.0035, plugBodyMat, 0, -0.002, 0.0172, true, true));
    const strainBoot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0052, 0.0040, 0.014, 14),
      epdmRubberMat
    );
    strainBoot.position.set(0, -0.022, 0.0185);
    lowBox.add(strainBoot);

    // 3. Gracefully drooping matte-taupe braided textile power cable (TubeGeometry)
    //    Starts at grommet exit (0.115, 0.716), clips cleanly at Y = 0.555 & 0.370, loops to Y = 0.172,
    //    and returns neatly into the right-angle plug strain-relief at (0.055, 0.214).
    const curvePts = [
      new THREE.Vector3(0.115, 0.716, cordZ),
      new THREE.Vector3(0.102, 0.674, cordZ + 0.004),
      new THREE.Vector3(0.066, 0.618, cordZ + 0.007),
      new THREE.Vector3(0.056, 0.555, cordZ + 0.008), // Upper brass wall clip
      new THREE.Vector3(0.059, 0.462, cordZ + 0.006), // Gentle natural bow between clips
      new THREE.Vector3(0.056, 0.370, cordZ + 0.004), // Lower brass wall clip
      new THREE.Vector3(0.068, 0.268, cordZ - 0.004),
      new THREE.Vector3(0.072, 0.178, cordZ - 0.008), // Graceful slack drip loop
      new THREE.Vector3(0.060, 0.172, cordZ - 0.003),
      new THREE.Vector3(0.055, 0.214, cordZ),         // Enters plug boot cleanly
    ];
    const cordCurve = new THREE.CatmullRomCurve3(curvePts, false, 'catmullrom', 0.45);
    const cordMesh = new THREE.Mesh(
      new THREE.TubeGeometry(cordCurve, 44, 0.0034, 12, false),
      braidedCordMat
    );
    cordMesh.castShadow = true;
    cordMesh.receiveShadow = true;
    cordGroup.add(cordMesh);

    // 4. Two tiny brushed-brass wall cable saddle clips holding the cord neatly to marble wall
    const clips = [
      { y: 0.555, z: cordZ + 0.008 },
      { y: 0.370, z: cordZ + 0.004 },
    ];
    clips.forEach((cl, cIdx) => {
      const clip = new THREE.Group();
      clip.name = `StudyMicro_CableClip_${idx + 1}_${cIdx + 1}`;
      clip.position.set(WALL_X, cl.y, cl.z);
      cordGroup.add(clip);

      // Wall-mounted brushed brass base plate flush at X = 0.036
      clip.add(makeBox(0.0024, 0.011, 0.022, 0.0008, brassFrameMat, 0.0012, 0, 0, false, true));
      // Twin microscopic bronze fastener heads
      for (const sz of [-0.0075, 0.0075]) {
        const scr = new THREE.Mesh(clipScrewGeo, bronzeMat);
        scr.position.set(0.0026, 0, sz);
        clip.add(scr);
      }
      // Precision brass standoff stem reaching cable center at local x = 0.020 (world X = 0.056)
      clip.add(makeBox(0.016, 0.0065, 0.0065, 0.0012, brassInsertMat, 0.0095, 0, 0, true, true));
      // Arched brass omega saddle cradling the braided cord cleanly
      const saddle = new THREE.Mesh(saddleArcGeo, brassBevelMat);
      saddle.rotation.x = Math.PI / 2;
      saddle.rotation.z = -Math.PI * 0.575;
      saddle.position.set(0.0195, 0, 0);
      saddle.castShadow = true;
      clip.add(saddle);
    });
  });

  // -------------------------------------------------------------------------
  // LAYER 5A: SUBTLE WALL-TO-DESK BRASS ALIGNMENT BUMPERS
  //           Precision 6 mm architectural reveal cleats bridging X = 0.036..0.042
  // -------------------------------------------------------------------------
  const bumperShaftGeo = new THREE.CylinderGeometry(0.0046, 0.0052, 0.0046, 18);
  bumperShaftGeo.rotateZ(Math.PI / 2);
  const bumperPadGeo = new THREE.CylinderGeometry(0.0042, 0.0042, 0.0014, 16);
  bumperPadGeo.rotateZ(Math.PI / 2);

  BAY_ZS.forEach((bayZ, idx) => {
    for (const side of [-1, 1]) {
      const bz = bayZ + side * 0.350;
      const bumper = new THREE.Group();
      bumper.name = `StudyMicro_WallBumper_${idx + 1}_${side < 0 ? 'N' : 'S'}`;
      // Tucked 15 mm below desk marble top (Y = 0.745), bridging X = 0.036..0.042 cleanly
      bumper.position.set(WALL_X, 0.745, bz);
      group.add(bumper);

      // Slim satin brass wall flange flush on marble wall
      bumper.add(makeBox(0.0014, 0.014, 0.026, 0.0005, brassFrameMat, 0.0007, 0, 0, false, true));
      // Turned brass alignment standoff pin
      const shaft = new THREE.Mesh(bumperShaftGeo, brassBevelMat);
      shaft.position.set(0.0031, 0, 0);
      bumper.add(shaft);
      // Dark acoustic EPDM cushion kissing desk back face at X = 0.042 (DESK_BACK_X)
      const pad = new THREE.Mesh(bumperPadGeo, epdmRubberMat);
      pad.position.set(DESK_BACK_X - WALL_X - 0.0007, 0, 0);
      bumper.add(pad);
    }
  });

  // -------------------------------------------------------------------------
  // LAYER 5B: UNDER-SHELF TASK-LIGHT MICRO-PRISMATIC LENS DIFFUSERS (6 CHANNELS)
  //           Exact match to studyWall.js recessed bronze LED channel (X = 0.080..0.110,
  //           LED strip at X = 0.095, Y = 1.556 / 2.036, clear between corbels at cz ± 0.526)
  // -------------------------------------------------------------------------
  const channelLen = 1.022; // Spans cz ± 0.511 (end-caps stop at ±0.519, clearing corbels at ±0.521)
  const channelX = 0.095;   // Exact center of studyWall.js under-shelf LED strip (X ∈ [0.080, 0.110])
  const channelW = 0.030;   // Exact 30 mm bronze extrusion width
  const lensW = 0.0216;     // 21.6 mm micro-prismatic polycarbonate diffuser nested between baffle lips

  BAY_ZS.forEach((bayZ, bayIdx) => {
    SHELF_LED_YS.forEach((ledY, tierIdx) => {
      const ch = new THREE.Group();
      ch.name = `StudyMicro_ShelfDiffuser_${bayIdx + 1}_${tierIdx === 0 ? 'Lower' : 'Upper'}`;
      ch.position.set(channelX, ledY, bayZ);
      group.add(ch);

      // Matte-frosted polycarbonate micro-prismatic optical lens diffuser sitting right below LED strip
      const lens = makeBox(
        lensW, 0.0022, channelLen - 0.002, 0.0005,
        diffuserLensMat, 0, -0.0022, 0, false, false
      );
      lens.name = `StudyMicro_PrismaticLens_${bayIdx + 1}_${tierIdx + 1}`;
      ch.add(lens);

      // Subtle champagne-brass hairline retention rails framing front & back of the prismatic lens
      for (const sx of [-1, 1]) {
        ch.add(makeBox(
          0.0014, 0.0014, channelLen - 0.002, 0.0003,
          brassBevelMat, sx * (lensW * 0.5 + 0.0009), -0.0026, 0, false, false
        ));
      }

      // Machined brushed champagne-brass architectural end-caps closing both ends cleanly inside corbels
      for (const sz of [-1, 1]) {
        const capZ = sz * (channelLen * 0.5 + 0.0038);
        ch.add(makeBox(
          channelW + 0.0014, 0.0052, 0.0076, 0.0009,
          brassFrameMat, 0, -0.0006, capZ, true, true
        ));
        // Tiny chamfered specular cap fillet
        ch.add(makeBox(
          channelW - 0.004, 0.0012, 0.0062, 0.0003,
          brassBevelMat, 0, -0.0032, capZ, false, false
        ));
      }
    });
  });

  if (parent) parent.add(group);
  return { group, ledMeshes };
}
