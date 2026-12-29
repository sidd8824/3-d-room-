import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { BED, NIGHTSTANDS } from './layout.js';

// ---------------------------------------------------------------------------
// Deterministic seeded PRNG for repeatable organic variation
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
// Procedural Canvas Textures (linen covers, spines, pages, travertine, dial)
// ---------------------------------------------------------------------------
function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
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

function drawLinenWeave(ctx, w, h, baseHex, seed = 1) {
  const rand = mulberry32(seed);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);

  // Subtle cross-hatched warp & weft linen threads
  for (let y = 0; y < h; y += 2) {
    const alpha = 0.025 + rand() * 0.035;
    ctx.fillStyle = rand() > 0.5 ? `rgba(255,250,242,${alpha})` : `rgba(30,24,18,${alpha})`;
    ctx.fillRect(0, y, w, 1);
  }
  for (let x = 0; x < w; x += 2) {
    const alpha = 0.02 + rand() * 0.03;
    ctx.fillStyle = rand() > 0.5 ? `rgba(255,250,242,${alpha})` : `rgba(30,24,18,${alpha})`;
    ctx.fillRect(x, 0, 1, h);
  }
}

function createBookCoverTex({
  baseHex,
  inkHex,
  accentHex,
  title,
  subtitle = '',
  seed = 11,
  showPlate = false,
}) {
  const w = 512;
  const h = 640;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  drawLinenWeave(ctx, w, h, baseHex, seed);

  // Soft vignette edge wear
  const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.25, w * 0.5, h * 0.5, h * 0.65);
  grad.addColorStop(0, 'rgba(255,252,246,0.06)');
  grad.addColorStop(1, 'rgba(20,14,10,0.16)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Debossed hairline frame
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.55;
  ctx.strokeRect(42, 46, w - 84, h - 92);
  ctx.globalAlpha = 1;

  // Spine hinge crease line on left
  ctx.fillStyle = 'rgba(20,16,12,0.16)';
  ctx.fillRect(28, 0, 3, h);
  ctx.fillStyle = 'rgba(255,250,240,0.08)';
  ctx.fillRect(31, 0, 2, h);

  // Editorial serif typography
  ctx.fillStyle = inkHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '500 38px Georgia, "Times New Roman", serif';
  const lines = title.split('\n');
  const startY = showPlate ? 132 : h * 0.43;
  lines.forEach((line, i) => {
    ctx.fillText(line.split('').join('\u200A'), w * 0.5, startY + i * 48);
  });

  if (subtitle) {
    ctx.globalAlpha = 0.72;
    ctx.font = '400 14px -apple-system, Helvetica, Arial, sans-serif';
    ctx.fillText(subtitle.toUpperCase().split('').join(' '), w * 0.5, startY + lines.length * 46 + 10);
    ctx.globalAlpha = 1;
  }

  // Minimalist inset architectural monochrome plate on hero coffee-table books
  if (showPlate) {
    const px = 112;
    const py = 250;
    const pw = w - 224;
    const ph = 248;
    ctx.fillStyle = 'rgba(24,20,16,0.12)';
    ctx.fillRect(px + 2, py + 2, pw, ph);
    const pg = ctx.createLinearGradient(px, py, px, py + ph);
    pg.addColorStop(0, '#c8beb0');
    pg.addColorStop(0.55, '#a89c8c');
    pg.addColorStop(1, '#7a6e60');
    ctx.fillStyle = pg;
    ctx.fillRect(px, py, pw, ph);
    // Minimal architectural arch motif
    ctx.fillStyle = '#e7dfd3';
    ctx.beginPath();
    ctx.arc(px + pw * 0.5, py + ph * 0.54, pw * 0.25, Math.PI, 0);
    ctx.lineTo(px + pw * 0.75, py + ph * 0.88);
    ctx.lineTo(px + pw * 0.25, py + ph * 0.88);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#62584d';
    ctx.beginPath();
    ctx.arc(px + pw * 0.5, py + ph * 0.56, pw * 0.16, Math.PI, 0);
    ctx.lineTo(px + pw * 0.66, py + ph * 0.88);
    ctx.lineTo(px + pw * 0.34, py + ph * 0.88);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,250,242,0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px, py, pw, ph);
  }

  // Publisher colophon
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.7;
  ctx.fillRect(w * 0.5 - 26, h - 98, 52, 1.5);
  ctx.font = '400 12px Georgia, serif';
  ctx.fillStyle = inkHex;
  ctx.fillText('EDITION VILLA 512', w * 0.5, h - 76);
  ctx.globalAlpha = 1;

  return finalizeTex(c, true);
}

function createBookSpineTex({ baseHex, inkHex, accentHex, spineText, seed = 21 }) {
  const w = 512;
  const h = 128;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  drawLinenWeave(ctx, w, h, baseHex, seed);

  // Slim debossed end bands near spine ends
  ctx.fillStyle = accentHex;
  ctx.fillRect(36, 0, 5, h);
  ctx.fillRect(46, 0, 2, h);
  ctx.fillRect(w - 41, 0, 5, h);
  ctx.fillRect(w - 48, 0, 2, h);

  ctx.fillStyle = inkHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '500 28px Georgia, "Times New Roman", serif';
  ctx.fillText(spineText.toUpperCase().split('').join('\u200A'), w * 0.5, h * 0.52);

  return finalizeTex(c, true);
}

function createPageBlockTex() {
  const w = 256;
  const h = 128;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const rand = mulberry32(99);
  ctx.fillStyle = '#efe7d8';
  ctx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y++) {
    const shade = Math.floor(215 + rand() * 30);
    const warm = Math.floor(shade - 10 - rand() * 6);
    const cool = Math.floor(warm - 16 - rand() * 8);
    ctx.fillStyle = `rgb(${shade},${warm},${cool})`;
    ctx.fillRect(0, y, w, 1);
  }
  // Subtle deckle shadow near top/bottom covers
  const topG = ctx.createLinearGradient(0, 0, 0, 14);
  topG.addColorStop(0, 'rgba(60,46,32,0.28)');
  topG.addColorStop(1, 'rgba(60,46,32,0)');
  ctx.fillStyle = topG;
  ctx.fillRect(0, 0, w, 14);
  const botG = ctx.createLinearGradient(0, h, 0, h - 14);
  botG.addColorStop(0, 'rgba(60,46,32,0.28)');
  botG.addColorStop(1, 'rgba(60,46,32,0)');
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
  const rand = mulberry32(404);

  ctx.fillStyle = '#dfd4c3';
  ctx.fillRect(0, 0, w, h);
  btx.fillStyle = '#9a9a9a';
  btx.fillRect(0, 0, w, h);

  // Horizontal sedimentary Roman travertine strata bands
  for (let i = 0; i < 140; i++) {
    const y = rand() * h;
    const thickness = 1 + rand() * 9;
    const light = rand() > 0.45;
    const a = 0.05 + rand() * 0.14;
    ctx.fillStyle = light ? `rgba(246,238,224,${a})` : `rgba(164,145,122,${a})`;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= w; x += 32) {
      const wave = Math.sin(x * 0.015 + i * 0.7) * (2 + rand() * 3);
      ctx.lineTo(x, y + wave);
    }
    ctx.lineTo(w, y + thickness);
    ctx.lineTo(0, y + thickness);
    ctx.closePath();
    ctx.fill();

    btx.fillStyle = light ? `rgba(215,215,215,${a * 0.8})` : `rgba(90,90,90,${a * 0.9})`;
    btx.fillRect(0, y, w, thickness * 0.6);
  }

  // Tiny authentic travertine honed mineral pores
  for (let i = 0; i < 320; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const pw = 2 + rand() * 14;
    const ph = 0.8 + rand() * 2.2;
    ctx.fillStyle = `rgba(130,114,96,${0.12 + rand() * 0.22})`;
    ctx.fillRect(x, y, pw, ph);
    btx.fillStyle = `rgba(45,45,45,${0.32 + rand() * 0.35})`;
    btx.fillRect(x, y, pw, ph);
  }

  return {
    map: finalizeTex(cCol, true, 1.5, 1.5),
    bumpMap: finalizeTex(cBmp, false, 1.5, 1.5),
  };
}

function createClockDialTex() {
  const s = 512;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');
  const cx = s * 0.5;
  const cy = s * 0.5;

  // Soft radial champagne-cream sunburst dial
  const grad = ctx.createRadialGradient(cx, cy * 0.86, s * 0.04, cx, cy, s * 0.5);
  grad.addColorStop(0, '#f8f2e7');
  grad.addColorStop(0.75, '#e8dcc8');
  grad.addColorStop(1, '#cfc0a8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Inner fine ring
  ctx.strokeStyle = 'rgba(72,58,44,0.32)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.39, 0, Math.PI * 2);
  ctx.stroke();

  // 60 refined tick marks (12 heavier brushed-bronze batons)
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
    const isHour = i % 5 === 0;
    const isQuarter = i % 15 === 0;
    const rOut = s * 0.43;
    const rIn = isQuarter ? s * 0.345 : isHour ? s * 0.365 : s * 0.408;
    ctx.strokeStyle = isHour ? '#2c241d' : 'rgba(54,44,35,0.45)';
    ctx.lineWidth = isQuarter ? 6.5 : isHour ? 4.2 : 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
    ctx.lineTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
    ctx.stroke();
  }

  // Subtle architectural wordmark
  ctx.fillStyle = '#3b3026';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '500 22px Georgia, serif';
  ctx.fillText('V I L L A', cx, cy - s * 0.145);
  ctx.font = '400 13px -apple-system, Helvetica, Arial, sans-serif';
  ctx.globalAlpha = 0.65;
  ctx.fillText('512 · GENÈVE', cx, cy + s * 0.21);
  ctx.globalAlpha = 1;

  return finalizeTex(c, true);
}

function createLabelTex(title, subtitle, detail) {
  const w = 512;
  const h = 256;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  drawLinenWeave(ctx, w, h, '#f2ece0', 77);

  ctx.strokeStyle = 'rgba(42,36,30,0.42)';
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, w - 40, h - 40);

  ctx.fillStyle = '#24201c';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '500 44px Georgia, serif';
  ctx.fillText(title, w * 0.5, h * 0.42);
  ctx.font = '400 18px -apple-system, Helvetica, Arial, sans-serif';
  ctx.fillStyle = '#4f463d';
  ctx.fillText(subtitle.toUpperCase(), w * 0.5, h * 0.64);
  ctx.font = '400 14px Georgia, serif';
  ctx.fillStyle = '#6f6458';
  ctx.fillText(detail, w * 0.5, h * 0.80);

  return finalizeTex(c, true);
}

// ---------------------------------------------------------------------------
// Utility helpers
// ---------------------------------------------------------------------------
function enableShadows(obj, cast = true, receive = true) {
  obj.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = cast;
    o.receiveShadow = receive;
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

// ---------------------------------------------------------------------------
// Craftsmanship Builders
// ---------------------------------------------------------------------------

/**
 * Tailored linen hardcover monograph / novel with beveled boards,
 * curved rounded spine, debossed spine bands, recessed striated cream page block,
 * and a delicate peeking silk ribbon marker.
 */
function buildHardcoverBook({
  width,       // X size (spine-to-fore-edge)
  height,      // Y total thickness
  depth,       // Z size (head-to-tail)
  coverHex,
  inkHex,
  accentHex,
  title,
  subtitle = '',
  spineText,
  ribbonHex = '#8d7b68',
  seed = 11,
  showPlate = false,
  pageMat,
}) {
  const book = new THREE.Group();
  const boardT = Math.min(0.0036, height * 0.14);
  const pageH = height - boardT * 2;
  const overhang = 0.0035;

  const coverTex = createBookCoverTex({
    baseHex: coverHex,
    inkHex,
    accentHex,
    title,
    subtitle,
    seed,
    showPlate,
  });
  const spineTex = createBookSpineTex({
    baseHex: coverHex,
    inkHex,
    accentHex,
    spineText,
    seed: seed + 17,
  });

  const boardMat = new THREE.MeshPhysicalMaterial({
    color: coverHex,
    roughness: 0.86,
    metalness: 0.0,
    sheen: 0.18,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color(0xf5efe6),
    envMapIntensity: 0.34,
  });

  const topCoverMat = boardMat.clone();
  topCoverMat.map = coverTex;
  topCoverMat.color.setHex(0xffffff);

  const spineMat = boardMat.clone();
  spineMat.map = spineTex;
  spineMat.color.setHex(0xffffff);

  // Bottom cover board
  const botGeo = new RoundedBoxGeometry(width, boardT, depth, 3, 0.0012);
  const botBoard = new THREE.Mesh(botGeo, boardMat);
  botBoard.position.y = boardT * 0.5;
  book.add(botBoard);

  // Top cover board (with crisp textured upper face)
  const topGeo = new RoundedBoxGeometry(width, boardT, depth, 3, 0.0012);
  const topBoard = new THREE.Mesh(topGeo, boardMat);
  topBoard.position.y = height - boardT * 0.5;
  book.add(topBoard);

  // Slight inset graphic plate plane just above top cover (0.18mm proud — zero z-fighting)
  const plateGeo = new THREE.PlaneGeometry(width - 0.004, depth - 0.004);
  const plateMesh = new THREE.Mesh(plateGeo, topCoverMat);
  plateMesh.rotation.x = -Math.PI / 2;
  plateMesh.position.y = height + 0.00018;
  book.add(plateMesh);

  // Recessed cream page block (open edges inset by overhang)
  const pageW = width - overhang - 0.003;
  const pageD = depth - overhang * 2;
  const pageGeo = new RoundedBoxGeometry(pageW, pageH + 0.0004, pageD, 2, 0.0007);
  const pages = new THREE.Mesh(pageGeo, pageMat);
  pages.position.set(-overhang * 0.35, boardT + pageH * 0.5, 0);
  book.add(pages);

  // Curved rounded cloth spine along +X edge facing into room when rotated properly
  // Default: spine lies on -X edge facing -X (can be rotated via yaw so spine faces viewer!)
  const spineR = height * 0.5;
  const spineGeo = new THREE.CylinderGeometry(
    spineR,
    spineR,
    depth,
    20,
    1,
    true,
    Math.PI * 0.5,
    Math.PI
  );
  // Orient cylinder length along Z, outer curved face along -X
  spineGeo.rotateX(Math.PI / 2);
  const spineMesh = new THREE.Mesh(spineGeo, spineMat);
  spineMesh.scale.set(0.38, 1, 1);
  spineMesh.position.set(-width * 0.5 + 0.001, spineR, 0);
  book.add(spineMesh);

  // Slim spine fillet cap bands (head/tail cloth headbands)
  const headbandMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.72 });
  for (const s of [-1, 1]) {
    const band = new THREE.Mesh(new RoundedBoxGeometry(0.006, pageH * 0.92, 0.0025, 2, 0.0008), headbandMat);
    band.position.set(-width * 0.5 + 0.004, boardT + pageH * 0.5, s * (pageD * 0.5 - 0.0005));
    book.add(band);
  }

  // Delicate silk ribbon bookmark peeking out on +Z fore-edge
  const ribbonMat = new THREE.MeshPhysicalMaterial({
    color: ribbonHex,
    roughness: 0.62,
    sheen: 0.45,
    side: THREE.DoubleSide,
  });
  const ribbonCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(width * 0.08, boardT + pageH * 0.48, pageD * 0.49),
    new THREE.Vector3(width * 0.09, boardT + pageH * 0.36, pageD * 0.5 + 0.012),
    new THREE.Vector3(width * 0.11, 0.0016, pageD * 0.5 + 0.022),
  ]);
  const ribbon = new THREE.Mesh(new THREE.TubeGeometry(ribbonCurve, 14, 0.0022, 6, false), ribbonMat);
  ribbon.scale.set(1.6, 0.32, 1);
  book.add(ribbon);

  enableShadows(book, true, true);
  return book;
}

/**
 * Brushed matte-brass sculptural infinity/trefoil knot ornament.
 */
function buildBrassKnot(brassMat) {
  const pts = [];
  const steps = 128;
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    // Graceful sculptural figure-8 / trefoil-inspired ribbon loop
    const x = Math.sin(t) * 0.036 + Math.sin(2 * t) * 0.012;
    const y = Math.cos(3 * t) * 0.017 + Math.sin(t) * 0.008;
    const z = Math.cos(t) * 0.044 - Math.cos(2 * t) * 0.010;
    pts.push(new THREE.Vector3(x, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true);
  const geo = new THREE.TubeGeometry(curve, 144, 0.0068, 22, true);
  const mesh = new THREE.Mesh(geo, brassMat);
  mesh.name = 'Props_BrassKnot';
  mesh.rotation.set(0.28, 0.62, 0.16);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Hand-thrown fluted travertine footed centerpiece bowl with 3 natural river stones.
 */
function buildTravertineBowl(travertineMat) {
  const group = new THREE.Group();
  group.name = 'Props_TravertineBowl';

  // Exact hollow lathe cross-section (base pedestal foot -> shallow flared dish -> thick rim -> basin floor)
  const profile = [
    new THREE.Vector2(0.000, 0.000),
    new THREE.Vector2(0.048, 0.000),
    new THREE.Vector2(0.052, 0.005),
    new THREE.Vector2(0.046, 0.018), // graceful recessed pedestal waist
    new THREE.Vector2(0.068, 0.028),
    new THREE.Vector2(0.092, 0.046),
    new THREE.Vector2(0.104, 0.068),
    new THREE.Vector2(0.105, 0.081),
    new THREE.Vector2(0.100, 0.088), // thick rounded outer lip
    new THREE.Vector2(0.092, 0.088), // flat honed rim top
    new THREE.Vector2(0.087, 0.081), // inner lip
    new THREE.Vector2(0.078, 0.056),
    new THREE.Vector2(0.056, 0.036),
    new THREE.Vector2(0.028, 0.026),
    new THREE.Vector2(0.000, 0.024), // inner basin floor center
  ];

  const geo = new THREE.LatheGeometry(profile, 96);
  // Carve delicate vertical architectural flutes into the outer bowl wall (y in 0.024..0.082)
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.062 && y > 0.022 && y < 0.085) {
      const theta = Math.atan2(z, x);
      const mask = Math.sin(((y - 0.022) / 0.063) * Math.PI);
      const outerMask = THREE.MathUtils.smoothstep(r, 0.074, 0.095);
      const flute = Math.sin(theta * 28) * 0.0020 * mask * outerMask;
      const scale = (r + flute) / r;
      pos.setX(i, x * scale);
      pos.setZ(i, z * scale);
    }
  }
  geo.computeVertexNormals();

  const bowl = new THREE.Mesh(geo, travertineMat);
  bowl.castShadow = true;
  bowl.receiveShadow = true;
  group.add(bowl);

  // Subtle recessed dark-bronze shadow ring under foot
  const footPad = new THREE.Mesh(
    new THREE.CylinderGeometry(0.044, 0.044, 0.002, 40),
    new THREE.MeshStandardMaterial({ color: 0x2b241d, roughness: 0.9 })
  );
  footPad.position.y = 0.001;
  group.add(footPad);

  // 3 smooth organic river stones nestled cleanly inside the basin floor (floor y ≈ 0.025..0.038)
  const stoneSpecs = [
    { pos: [-0.018, 0.038, -0.012], scale: [0.030, 0.016, 0.024], rot: [0.12, 0.5, -0.15], color: 0x3f3c39, rough: 0.72, seed: 1 },
    { pos: [0.024, 0.039, 0.004], scale: [0.025, 0.014, 0.021], rot: [-0.18, 1.3, 0.2], color: 0x9b9081, rough: 0.68, seed: 2 },
    { pos: [-0.005, 0.040, 0.026], scale: [0.020, 0.013, 0.017], rot: [0.22, 2.4, 0.08], color: 0xc8bfb2, rough: 0.62, seed: 3 },
  ];

  for (const s of stoneSpecs) {
    const sg = new THREE.SphereGeometry(1, 32, 24);
    const sp = sg.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      let vx = sp.getX(i);
      let vy = sp.getY(i);
      let vz = sp.getZ(i);
      // Gentle river-tumbled harmonic organic asymmetry
      const n =
        1 +
        0.09 * Math.sin(vx * 3.1 + s.seed * 1.7) * Math.cos(vz * 2.7) +
        0.06 * Math.sin(vy * 4.2 + vx * 2.3 + s.seed);
      // Flatten bottom slightly so pebbles feel heavy and settled
      if (vy < -0.2) vy *= 0.82;
      sp.setXYZ(i, vx * n * s.scale[0], vy * n * s.scale[1], vz * n * s.scale[2]);
    }
    sg.computeVertexNormals();
    const sm = new THREE.MeshPhysicalMaterial({
      color: s.color,
      roughness: s.rough,
      metalness: 0.02,
      clearcoat: 0.14,
      clearcoatRoughness: 0.55,
      envMapIntensity: 0.52,
    });
    const stone = new THREE.Mesh(sg, sm);
    stone.position.set(...s.pos);
    stone.rotation.set(...s.rot);
    stone.castShadow = true;
    stone.receiveShadow = true;
    group.add(stone);
  }

  return group;
}

/**
 * Tall 34 cm cream matte stoneware ribbed amphora vase holding 5 slender arched
 * dried olive / pampas stems with soft ivory plumes and delicate muted-sage leaves.
 */
function buildAmphoraAndStems(stonewareBaseMat, trunkMat) {
  const group = new THREE.Group();
  group.name = 'Props_StonewareAmphora';

  const vaseMat = stonewareBaseMat.clone();
  vaseMat.color.setHex(0xe8dfd3);
  vaseMat.roughness = 0.80;
  vaseMat.metalness = 0.0;
  vaseMat.envMapIntensity = 0.36;

  // 34 cm sculpted amphora profile with graceful shoulder, narrow neck & rolled rim
  const profile = [
    new THREE.Vector2(0.000, 0.000),
    new THREE.Vector2(0.043, 0.000),
    new THREE.Vector2(0.045, 0.008),
    new THREE.Vector2(0.056, 0.045),
    new THREE.Vector2(0.068, 0.095),
    new THREE.Vector2(0.072, 0.148),
    new THREE.Vector2(0.068, 0.195),
    new THREE.Vector2(0.055, 0.236),
    new THREE.Vector2(0.036, 0.268),
    new THREE.Vector2(0.027, 0.296),
    new THREE.Vector2(0.026, 0.320),
    new THREE.Vector2(0.033, 0.334),
    new THREE.Vector2(0.035, 0.340), // flared rolled lip
    new THREE.Vector2(0.029, 0.341),
    new THREE.Vector2(0.022, 0.328),
    new THREE.Vector2(0.021, 0.265), // hollow dark interior shaft
    new THREE.Vector2(0.000, 0.250),
  ];

  const vGeo = new THREE.LatheGeometry(profile, 72);
  // Subtle potter's wheel horizontal throwing ribs on exterior
  const vp = vGeo.attributes.position;
  for (let i = 0; i < vp.count; i++) {
    const x = vp.getX(i);
    const y = vp.getY(i);
    const z = vp.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.024 && y > 0.015 && y < 0.315) {
      const rib = Math.sin(y * 235) * 0.00095 + Math.sin(y * 92) * 0.00055;
      const scale = (r + rib) / r;
      vp.setX(i, x * scale);
      vp.setZ(i, z * scale);
    }
  }
  vGeo.computeVertexNormals();
  const vase = new THREE.Mesh(vGeo, vaseMat);
  vase.castShadow = true;
  vase.receiveShadow = true;
  group.add(vase);

  // Darkened inner mouth core so no light leaks into neck cavity
  const innerDark = new THREE.Mesh(
    new THREE.CylinderGeometry(0.020, 0.020, 0.02, 24),
    new THREE.MeshStandardMaterial({ color: 0x26201a, roughness: 0.96 })
  );
  innerDark.position.y = 0.268;
  group.add(innerDark);

  // 5 graceful arched dried olive / pampas stems (never extending toward wall -X < -0.075!)
  const stemMat = trunkMat.clone();
  stemMat.color.setHex(0x7c6854);
  stemMat.roughness = 0.88;

  const plumeMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6dccb,
    roughness: 0.95,
    metalness: 0.0,
    sheen: 0.55,
    sheenRoughness: 0.82,
    sheenColor: new THREE.Color(0xfff9f0),
    side: THREE.DoubleSide,
  });

  const leafMat = new THREE.MeshPhysicalMaterial({
    color: 0x7c836e, // soft dried sage-olive
    roughness: 0.78,
    metalness: 0.0,
    sheen: 0.22,
    sheenColor: new THREE.Color(0xb2b8a3),
    side: THREE.DoubleSide,
  });

  // Slender lance-shaped olive leaf blade geometry
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.0055, 0.011, 0, 0.028);
  leafShape.quadraticCurveTo(-0.0055, 0.011, 0, 0);
  const leafGeo = new THREE.ShapeGeometry(leafShape, 6);
  // Slight curl along leaf length
  const lp = leafGeo.attributes.position;
  for (let i = 0; i < lp.count; i++) {
    const ly = lp.getY(i);
    lp.setZ(i, -ly * ly * 5.0);
  }
  leafGeo.computeVertexNormals();

  // Soft feathery plume floret geometry (delicate tapered ellipsoid cluster)
  const plumeGeo = new THREE.ConeGeometry(0.0085, 0.044, 8, 2);
  plumeGeo.translate(0, 0.022, 0);

  const rand = mulberry32(512);
  const stemConfigs = [
    // Arch mainly along +/-Z and gently toward +X (away from media wall)
    { dx: 0.015, dz: -0.048, h: 0.545, type: 'pampas' },
    { dx: 0.042, dz: -0.015, h: 0.590, type: 'pampas' },
    { dx: 0.032, dz: 0.045, h: 0.530, type: 'olive' },
    { dx: -0.018, dz: 0.064, h: 0.560, type: 'olive' },
    { dx: 0.056, dz: 0.018, h: 0.505, type: 'pampas' },
  ];

  const leafMatrices = [];
  const plumeMatrices = [];
  const dummy = new THREE.Object3D();

  stemConfigs.forEach((sc, idx) => {
    const p0 = new THREE.Vector3((rand() - 0.5) * 0.009, 0.255, (rand() - 0.5) * 0.009);
    const p1 = new THREE.Vector3(sc.dx * 0.14, 0.365 + rand() * 0.015, sc.dz * 0.18);
    const p2 = new THREE.Vector3(sc.dx * 0.58, sc.h - 0.075, sc.dz * 0.62);
    const p3 = new THREE.Vector3(sc.dx, sc.h, sc.dz);
    const curve = new THREE.CatmullRomCurve3([p0, p1, p2, p3]);
    const stemMesh = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 24, sc.type === 'pampas' ? 0.0020 : 0.0018, 6, false),
      stemMat
    );
    stemMesh.castShadow = true;
    group.add(stemMesh);

    if (sc.type === 'pampas') {
      // Cluster delicate feathery ivory plume tufts along top 28% of stem
      const tuftCount = 18;
      for (let t = 0; t < tuftCount; t++) {
        const u = 0.68 + (t / (tuftCount - 1)) * 0.31;
        const pos = curve.getPoint(u);
        const tan = curve.getTangent(u);
        dummy.position.copy(pos);
        const taper = 1 - Math.abs(u - 0.84) * 2.4;
        const s = Math.max(0.45, taper) * (0.75 + rand() * 0.45);
        dummy.scale.set(s * 0.85, s * 1.1, s * 0.85);
        const angle = t * 2.399 + idx; // golden angle spiral
        dummy.lookAt(
          pos.x + tan.x * 0.4 + Math.cos(angle) * 0.22,
          pos.y + Math.abs(tan.y) * 0.55 + 0.18,
          pos.z + tan.z * 0.4 + Math.sin(angle) * 0.22
        );
        dummy.rotateX(Math.PI * 0.5);
        dummy.updateMatrix();
        plumeMatrices.push(dummy.matrix.clone());
      }
    } else {
      // Delicate alternating dried olive leaves along upper 45% of stem
      const leafCount = 14;
      for (let l = 0; l < leafCount; l++) {
        const u = 0.52 + (l / (leafCount - 1)) * 0.46;
        const pos = curve.getPoint(u);
        const angle = l * 2.4 + idx * 1.1;
        dummy.position.copy(pos);
        const s = 0.72 + (1 - Math.abs(u - 0.76)) * 0.38;
        dummy.scale.setScalar(s);
        dummy.rotation.set(0.55 + rand() * 0.45, angle, (rand() - 0.5) * 0.4);
        dummy.updateMatrix();
        leafMatrices.push(dummy.matrix.clone());
      }
    }
  });

  if (plumeMatrices.length) {
    const plumes = new THREE.InstancedMesh(plumeGeo, plumeMat, plumeMatrices.length);
    plumeMatrices.forEach((m, i) => plumes.setMatrixAt(i, m));
    plumes.instanceMatrix.needsUpdate = true;
    plumes.castShadow = false;
    plumes.receiveShadow = true;
    group.add(plumes);
  }
  if (leafMatrices.length) {
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, leafMatrices.length);
    leafMatrices.forEach((m, i) => leaves.setMatrixAt(i, m));
    leaves.instanceMatrix.needsUpdate = true;
    leaves.castShadow = true;
    leaves.receiveShadow = true;
    group.add(leaves);
  }

  return group;
}

/**
 * Honed travertine coaster tray with smoked amber-glass luxury candle (flicker light!),
 * slim matte-brass wick trimmer, and low sculptural ceramic sphere on a brass ring.
 */
function buildCandleTray(travertineMat, brassMat, flameLights) {
  const group = new THREE.Group();
  group.name = 'Props_CandleTray';

  // Tray slab with raised perimeter lip (zero z-fighting, real milled bevels)
  const tw = 0.146;
  const td = 0.228;
  const baseH = 0.010;
  const lipH = 0.008;
  const rimT = 0.008;

  // 4 subtle recessed dark-bronze corner felt pads (2 mm high)
  const padMat = new THREE.MeshStandardMaterial({ color: 0x26201a, roughness: 0.92 });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.002, 16), padMat);
      pad.position.set(sx * (tw * 0.5 - 0.018), 0.001, sz * (td * 0.5 - 0.022));
      group.add(pad);
    }
  }

  const base = new THREE.Mesh(new RoundedBoxGeometry(tw, baseH, td, 3, 0.003), travertineMat);
  base.position.y = 0.002 + baseH * 0.5;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const trayFloorY = 0.002 + baseH; // 0.012 m

  // Milled raised lip walls around perimeter
  const longRailGeo = new RoundedBoxGeometry(rimT, lipH, td, 3, 0.0022);
  const shortRailGeo = new RoundedBoxGeometry(tw - rimT * 2 + 0.004, lipH, rimT, 3, 0.0022);
  for (const sx of [-1, 1]) {
    const r = new THREE.Mesh(longRailGeo, travertineMat);
    r.position.set(sx * (tw * 0.5 - rimT * 0.5), trayFloorY + lipH * 0.5 - 0.001, 0);
    r.castShadow = true;
    r.receiveShadow = true;
    group.add(r);
  }
  for (const sz of [-1, 1]) {
    const r = new THREE.Mesh(shortRailGeo, travertineMat);
    r.position.set(0, trayFloorY + lipH * 0.5 - 0.001, sz * (td * 0.5 - rimT * 0.5));
    r.castShadow = true;
    r.receiveShadow = true;
    group.add(r);
  }

  // ---- 1. Smoked Amber-Glass Luxury Scented Candle ----
  const candle = new THREE.Group();
  candle.position.set(-0.012, trayFloorY, 0.044);
  group.add(candle);

  const glassProfile = [
    new THREE.Vector2(0.000, 0.000),
    new THREE.Vector2(0.036, 0.000),
    new THREE.Vector2(0.039, 0.004),
    new THREE.Vector2(0.041, 0.088),
    new THREE.Vector2(0.039, 0.091),
    new THREE.Vector2(0.0365, 0.088),
    new THREE.Vector2(0.0355, 0.011), // thick luxury glass punt base
    new THREE.Vector2(0.000, 0.011),
  ];
  const glassGeo = new THREE.LatheGeometry(glassProfile, 56);
  const amberGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x6c3d18,
    roughness: 0.07,
    metalness: 0.04,
    transparent: true,
    opacity: 0.54,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    ior: 1.52,
    envMapIntensity: 1.65,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const glassJar = new THREE.Mesh(glassGeo, amberGlassMat);
  glassJar.castShadow = false;
  glassJar.receiveShadow = false;
  glassJar.renderOrder = 2;
  candle.add(glassJar);

  // Cream soy-wax body with subtle concave melt pool at top
  const waxProfile = [
    new THREE.Vector2(0.000, 0.012),
    new THREE.Vector2(0.0348, 0.012),
    new THREE.Vector2(0.0350, 0.064),
    new THREE.Vector2(0.025, 0.061),
    new THREE.Vector2(0.000, 0.0595),
  ];
  const waxMat = new THREE.MeshPhysicalMaterial({
    color: 0xf2e8d6,
    roughness: 0.58,
    emissive: new THREE.Color(0xffa644),
    emissiveIntensity: 0.22,
    sheen: 0.25,
    sheenColor: new THREE.Color(0xffd7a0),
  });
  const wax = new THREE.Mesh(new THREE.LatheGeometry(waxProfile, 40), waxMat);
  wax.castShadow = true;
  wax.receiveShadow = true;
  candle.add(wax);

  // Cotton label facing +X (toward center of room)
  const labelTex = createLabelTex('SANTAL', 'Amber & Cedar', '240 g · Gurgaon');
  const labelMat = new THREE.MeshStandardMaterial({
    map: labelTex,
    roughness: 0.90,
    metalness: 0.0,
  });
  const labelGeo = new THREE.CylinderGeometry(0.0413, 0.0413, 0.042, 32, 1, true, -Math.PI * 0.36, Math.PI * 0.72);
  labelGeo.rotateY(Math.PI * 0.5);
  const label = new THREE.Mesh(labelGeo, labelMat);
  label.position.y = 0.042;
  candle.add(label);

  // Blackened cotton wick
  const wick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0009, 0.0012, 0.010, 8),
    new THREE.MeshStandardMaterial({ color: 0x1b1714, roughness: 0.95 })
  );
  wick.position.set(0, 0.064, 0);
  wick.rotation.z = 0.14;
  candle.add(wick);

  // Delicate layered teardrop flame
  const flameGroup = new THREE.Group();
  flameGroup.position.set(0.0006, 0.0685, 0);
  const flameShape = [
    new THREE.Vector2(0.000, 0.000),
    new THREE.Vector2(0.0032, 0.004),
    new THREE.Vector2(0.0028, 0.010),
    new THREE.Vector2(0.000, 0.019),
  ];
  const outerFlame = new THREE.Mesh(
    new THREE.LatheGeometry(flameShape, 14),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.4, 1.35, 0.35),
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const innerFlame = new THREE.Mesh(
    new THREE.LatheGeometry(flameShape, 12),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(3.2, 2.8, 1.9),
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    })
  );
  innerFlame.scale.set(0.55, 0.62, 0.55);
  innerFlame.position.y = 0.0012;
  flameGroup.add(outerFlame, innerFlame);
  candle.add(flameGroup);

  // Subtle warm local point light tied to flame tip
  const flameLight = new THREE.PointLight(0xffb45c, 0.16, 1.45, 2);
  flameLight.position.set(0, 0.088, 0);
  candle.add(flameLight);
  flameLights.push(flameLight);

  // ---- 2. Low Sculptural Ceramic Sphere on tiny brass collar ring ----
  const sphereGroup = new THREE.Group();
  sphereGroup.position.set(0.014, trayFloorY, -0.056);
  const ringStand = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.0028, 14, 36), brassMat);
  ringStand.rotation.x = Math.PI / 2;
  ringStand.position.y = 0.0028;
  ringStand.castShadow = true;
  sphereGroup.add(ringStand);

  const ceramicSphereMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6dcd0,
    roughness: 0.72,
    metalness: 0.0,
    clearcoat: 0.12,
    clearcoatRoughness: 0.58,
    envMapIntensity: 0.42,
  });
  const sphereR = 0.027;
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(sphereR, 36, 28), ceramicSphereMat);
  sphere.position.y = 0.0028 + Math.sqrt(sphereR * sphereR - 0.017 * 0.017);
  sphere.castShadow = true;
  sphere.receiveShadow = true;
  sphereGroup.add(sphere);
  group.add(sphereGroup);

  // ---- 3. Slim Matte-Brass Wick Trimmer resting cleanly beside candle ----
  const trimmer = new THREE.Group();
  trimmer.name = 'Props_WickTrimmer';
  trimmer.position.set(0.044, trayFloorY, -0.002);
  trimmer.rotation.y = 0.12;
  // Two graceful long thin handles
  for (const s of [-1, 1]) {
    const shaftCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.008, 0.0022, -0.064),
      new THREE.Vector3(s * 0.004, 0.0022, -0.010),
      new THREE.Vector3(s * 0.001, 0.0032, 0.036),
      new THREE.Vector3(s * 0.001, 0.0028, 0.068),
    ]);
    const shaft = new THREE.Mesh(new THREE.TubeGeometry(shaftCurve, 18, 0.0016, 8, false), brassMat);
    shaft.castShadow = true;
    trimmer.add(shaft);
    // Oval finger loop at tail end
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.0085, 0.0015, 10, 24), brassMat);
    loop.rotation.x = Math.PI / 2;
    loop.scale.set(0.85, 1.35, 1);
    loop.position.set(s * 0.0105, 0.0016, -0.072);
    loop.castShadow = true;
    trimmer.add(loop);
  }
  // Tiny pivot rivet + round circular trimmer cup plate
  const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.005, 12), brassMat);
  rivet.position.set(0, 0.0025, 0.048);
  trimmer.add(rivet);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.0018, 20), brassMat);
  disc.position.set(0, 0.0018, 0.070);
  disc.castShadow = true;
  trimmer.add(disc);
  group.add(trimmer);

  return group;
}

/**
 * Brushed-brass coaster with ribbed amber crystal bedside carafe & inverted glass tumbler.
 */
function buildBedsideCarafe(brassMat) {
  const group = new THREE.Group();
  group.name = 'Props_BedsideCarafe';

  // Felt pad under coaster
  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.042, 0.0015, 36),
    new THREE.MeshStandardMaterial({ color: 0x2a231c, roughness: 0.94 })
  );
  pad.position.y = 0.00075;
  group.add(pad);

  // Machined brass coaster with chamfered raised lip
  const coasterProfile = [
    new THREE.Vector2(0.000, 0.0015),
    new THREE.Vector2(0.046, 0.0015),
    new THREE.Vector2(0.048, 0.0045),
    new THREE.Vector2(0.046, 0.0065),
    new THREE.Vector2(0.043, 0.0065),
    new THREE.Vector2(0.042, 0.0042),
    new THREE.Vector2(0.000, 0.0042),
  ];
  const coaster = new THREE.Mesh(new THREE.LatheGeometry(coasterProfile, 56), brassMat);
  coaster.castShadow = true;
  coaster.receiveShadow = true;
  group.add(coaster);

  const coasterTopY = 0.0042;

  const amberCrystalMat = new THREE.MeshPhysicalMaterial({
    color: 0xc27b35,
    roughness: 0.04,
    metalness: 0.05,
    transparent: true,
    opacity: 0.36,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    ior: 1.54,
    envMapIntensity: 2.1,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Optic-ribbed bedside carafe
  const carafeProfile = [
    new THREE.Vector2(0.000, 0.000),
    new THREE.Vector2(0.031, 0.000),
    new THREE.Vector2(0.036, 0.012),
    new THREE.Vector2(0.038, 0.052),
    new THREE.Vector2(0.032, 0.092),
    new THREE.Vector2(0.022, 0.118), // pinched neck
    new THREE.Vector2(0.021, 0.138),
    new THREE.Vector2(0.029, 0.158),
    new THREE.Vector2(0.030, 0.163),
    new THREE.Vector2(0.0275, 0.163),
    new THREE.Vector2(0.019, 0.136),
    new THREE.Vector2(0.020, 0.115),
    new THREE.Vector2(0.035, 0.052),
    new THREE.Vector2(0.030, 0.008),
    new THREE.Vector2(0.000, 0.008),
  ];
  const carafeGeo = new THREE.LatheGeometry(carafeProfile, 64);
  const cp = carafeGeo.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    const x = cp.getX(i);
    const y = cp.getY(i);
    const z = cp.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.022 && y > 0.010 && y < 0.105) {
      const theta = Math.atan2(z, x);
      const mask = Math.sin(((y - 0.010) / 0.095) * Math.PI);
      const rib = Math.sin(theta * 24) * 0.0012 * mask;
      const s = (r + rib) / r;
      cp.setX(i, x * s);
      cp.setZ(i, z * s);
    }
  }
  carafeGeo.computeVertexNormals();
  const carafe = new THREE.Mesh(carafeGeo, amberCrystalMat);
  carafe.position.y = coasterTopY;
  carafe.renderOrder = 2;
  group.add(carafe);

  // Interior crystal-clear water volume with subtle specular meniscus
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0xe3b97e,
    roughness: 0.03,
    metalness: 0.02,
    transparent: true,
    opacity: 0.24,
    clearcoat: 1.0,
    ior: 1.33,
    envMapIntensity: 1.4,
    depthWrite: false,
  });
  const waterProfile = [
    new THREE.Vector2(0.000, 0.009),
    new THREE.Vector2(0.029, 0.009),
    new THREE.Vector2(0.034, 0.052),
    new THREE.Vector2(0.032, 0.072),
    new THREE.Vector2(0.000, 0.071),
  ];
  const water = new THREE.Mesh(new THREE.LatheGeometry(waterProfile, 40), waterMat);
  water.position.y = coasterTopY;
  water.renderOrder = 1;
  group.add(water);

  // Inverted matching ribbed amber crystal tumbler cap perched over carafe neck
  const tumblerProfile = [
    new THREE.Vector2(0.000, 0.000),
    new THREE.Vector2(0.024, 0.000),
    new THREE.Vector2(0.027, 0.058),
    new THREE.Vector2(0.025, 0.058),
    new THREE.Vector2(0.022, 0.007),
    new THREE.Vector2(0.000, 0.007),
  ];
  const tGeo = new THREE.LatheGeometry(tumblerProfile, 48);
  const tp = tGeo.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i);
    const y = tp.getY(i);
    const z = tp.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.020 && y > 0.008 && y < 0.056) {
      const theta = Math.atan2(z, x);
      const s = (r + Math.sin(theta * 20) * 0.00085) / r;
      tp.setX(i, x * s);
      tp.setZ(i, z * s);
    }
  }
  tGeo.computeVertexNormals();
  const tumbler = new THREE.Mesh(tGeo, amberCrystalMat);
  // Flip upside down so solid glass base sits neatly atop the flared carafe lip
  tumbler.rotation.x = Math.PI;
  tumbler.position.y = coasterTopY + 0.168;
  tumbler.renderOrder = 3;
  group.add(tumbler);

  return group;
}

/**
 * Tiny minimalist matte-brass round analog alarm clock with procedural canvas dial
 * and physical 3D hands set precisely to 7:15.
 */
function buildAlarmClock(brassMat) {
  const group = new THREE.Group();
  group.name = 'Props_AlarmClock';

  const r = 0.032;
  const bodyDepth = 0.022;
  const centerY = r + 0.006;

  // Machined cylindrical body + rounded rear bezel
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, bodyDepth, 48), brassMat);
  body.rotation.x = Math.PI / 2;
  body.position.y = centerY;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Front chamfered bezel ring framing the recessed dial
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(r - 0.0018, 0.0024, 14, 48), brassMat);
  bezel.position.set(0, centerY, bodyDepth * 0.5 - 0.0006);
  bezel.castShadow = true;
  group.add(bezel);

  // Two sleek angled brass peg feet lifting case 6 mm
  for (const s of [-1, 1]) {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.0026, 0.0030, 0.014, 14), brassMat);
    foot.position.set(s * 0.016, 0.0065, 0);
    foot.rotation.z = s * -0.45;
    foot.castShadow = true;
    group.add(foot);
  }

  // Tiny top brass snooze plunger button
  const crownStem = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.006, 12), brassMat);
  crownStem.position.set(0, centerY + r + 0.002, 0);
  group.add(crownStem);
  const crownCap = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0060, 0.0035, 24), brassMat);
  crownCap.position.set(0, centerY + r + 0.0055, 0);
  crownCap.castShadow = true;
  group.add(crownCap);

  // Procedural canvas cream sunburst dial
  const dialTex = createClockDialTex();
  const dial = new THREE.Mesh(
    new THREE.CircleGeometry(r - 0.0026, 48),
    new THREE.MeshStandardMaterial({ map: dialTex, roughness: 0.52, metalness: 0.08 })
  );
  dial.position.set(0, centerY, bodyDepth * 0.5 + 0.0004);
  group.add(dial);

  // Physical 3D clock hands set to 7:15
  const handMat = new THREE.MeshStandardMaterial({ color: 0x201c18, roughness: 0.35, metalness: 0.65 });
  const secMat = new THREE.MeshStandardMaterial({ color: 0xc2934e, roughness: 0.25, metalness: 0.85 });

  // Hour hand: 7.25 hours -> angle clockwise from 12 o'clock = (7.25 / 12) * 2PI
  const hourAngle = -((7.25 / 12) * Math.PI * 2);
  const hourPivot = new THREE.Group();
  hourPivot.position.set(0, centerY, bodyDepth * 0.5 + 0.0014);
  hourPivot.rotation.z = hourAngle;
  const hourHand = new THREE.Mesh(new RoundedBoxGeometry(0.0022, 0.015, 0.0008, 1, 0.0002), handMat);
  hourHand.position.y = 0.0062;
  hourPivot.add(hourHand);
  group.add(hourPivot);

  // Minute hand: 15 min -> -PI/2
  const minPivot = new THREE.Group();
  minPivot.position.set(0, centerY, bodyDepth * 0.5 + 0.0022);
  minPivot.rotation.z = -Math.PI / 2;
  const minHand = new THREE.Mesh(new RoundedBoxGeometry(0.0015, 0.0215, 0.0007, 1, 0.0002), handMat);
  minHand.position.y = 0.0092;
  minPivot.add(minHand);
  group.add(minPivot);

  // Fine brass second hand at ~25 seconds
  const secPivot = new THREE.Group();
  secPivot.position.set(0, centerY, bodyDepth * 0.5 + 0.0029);
  secPivot.rotation.z = -((24 / 60) * Math.PI * 2);
  const secHand = new THREE.Mesh(new THREE.BoxGeometry(0.0006, 0.025, 0.0004), secMat);
  secHand.position.y = 0.0075;
  secPivot.add(secHand);
  group.add(secPivot);

  // Center pin cap
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.0020, 0.0020, 0.0026, 16), brassMat);
  pin.rotation.x = Math.PI / 2;
  pin.position.set(0, centerY, bodyDepth * 0.5 + 0.0025);
  group.add(pin);

  // Clear watch crystal lens
  const lens = new THREE.Mesh(
    new THREE.CircleGeometry(r - 0.0024, 48),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.03,
      metalness: 0.05,
      transparent: true,
      opacity: 0.14,
      clearcoat: 1.0,
      envMapIntensity: 1.8,
      depthWrite: false,
    })
  );
  lens.position.set(0, centerY, bodyDepth * 0.5 + 0.0036);
  lens.renderOrder = 3;
  group.add(lens);

  groundTo(group, 0);
  return group;
}

/**
 * Tiny sculpted matte white porcelain ring dish holding a dainty 18k gold ring band.
 */
function buildRingDish(stonewareBaseMat) {
  const group = new THREE.Group();
  group.name = 'Props_RingDish';

  const porcelainMat = stonewareBaseMat.clone();
  porcelainMat.color.setHex(0xf3efe9);
  porcelainMat.roughness = 0.36;
  porcelainMat.metalness = 0.0;
  porcelainMat.envMapIntensity = 0.62;

  const profile = [
    new THREE.Vector2(0.000, 0.000),
    new THREE.Vector2(0.024, 0.000),
    new THREE.Vector2(0.038, 0.007),
    new THREE.Vector2(0.044, 0.015),
    new THREE.Vector2(0.041, 0.017),
    new THREE.Vector2(0.034, 0.010),
    new THREE.Vector2(0.018, 0.005),
    new THREE.Vector2(0.000, 0.0042),
  ];
  const geo = new THREE.LatheGeometry(profile, 56);
  // Subtle hand-pinched organic rim wave
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.025) {
      const a = Math.atan2(z, x);
      pos.setY(i, y + Math.sin(a * 3 + 0.4) * 0.0014 * ((r - 0.025) / 0.02));
    }
  }
  geo.computeVertexNormals();
  const dish = new THREE.Mesh(geo, porcelainMat);
  dish.castShadow = true;
  dish.receiveShadow = true;
  group.add(dish);

  // Dainty 18k gold solitaire ring nestled casually on the dish floor
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe8c474,
    metalness: 0.98,
    roughness: 0.14,
    envMapIntensity: 2.0,
  });
  const ringHolder = new THREE.Group();
  ringHolder.position.set(0.004, 0.0062, -0.003);
  ringHolder.rotation.set(Math.PI * 0.44, 0.35, -0.22);

  const band = new THREE.Mesh(new THREE.TorusGeometry(0.0102, 0.00125, 14, 36), goldMat);
  band.castShadow = true;
  ringHolder.add(band);

  // Tiny faceted solitaire diamond accent
  const gem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.0024, 0),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.02,
      metalness: 0.1,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.88,
      envMapIntensity: 2.5,
    })
  );
  gem.position.set(0, 0.0124, 0);
  ringHolder.add(gem);
  group.add(ringHolder);

  return group;
}

/**
 * Tiny amber apothecary pillow-mist / hand-cream glass bottle with matte black cap.
 */
function buildApothecaryBottle() {
  const group = new THREE.Group();
  group.name = 'Props_ApothecaryBottle';

  const amberMat = new THREE.MeshPhysicalMaterial({
    color: 0x5c2f10,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.72,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    ior: 1.52,
    envMapIntensity: 1.75,
    depthWrite: false,
  });

  const profile = [
    new THREE.Vector2(0.000, 0.000),
    new THREE.Vector2(0.019, 0.000),
    new THREE.Vector2(0.0215, 0.003),
    new THREE.Vector2(0.0215, 0.058),
    new THREE.Vector2(0.019, 0.066),
    new THREE.Vector2(0.0105, 0.074),
    new THREE.Vector2(0.0105, 0.082),
    new THREE.Vector2(0.000, 0.082),
  ];
  const bottle = new THREE.Mesh(new THREE.LatheGeometry(profile, 44), amberMat);
  bottle.castShadow = true;
  bottle.receiveShadow = true;
  bottle.renderOrder = 2;
  group.add(bottle);

  // Cotton-rag minimalist label wrapped around front face
  const labelTex = createLabelTex('NO. 04', 'Hinoki Mist', '50 ml · e 1.7 fl oz');
  const labelGeo = new THREE.CylinderGeometry(0.0219, 0.0219, 0.036, 32, 1, true, -Math.PI * 0.42, Math.PI * 0.84);
  const label = new THREE.Mesh(
    labelGeo,
    new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.90, metalness: 0.0 })
  );
  label.position.y = 0.032;
  group.add(label);

  // Matte-black collar + ribbed spray cap
  const capMat = new THREE.MeshStandardMaterial({ color: 0x1e1d1c, roughness: 0.56, metalness: 0.14 });
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.0118, 0.0118, 0.012, 28), capMat);
  collar.position.y = 0.079;
  collar.castShadow = true;
  group.add(collar);

  // Cylindrical upper spray cap with beveled crown
  const capCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.0098, 0.0102, 0.022, 28), capMat);
  capCyl.position.y = 0.095;
  capCyl.castShadow = true;
  group.add(capCyl);
  // Subtle champagne atomizer ring accent between collar and cap
  const ring = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0114, 0.0114, 0.0022, 28),
    new THREE.MeshStandardMaterial({ color: 0xc9ab76, metalness: 0.92, roughness: 0.25 })
  );
  ring.position.y = 0.0852;
  group.add(ring);

  return group;
}

// ---------------------------------------------------------------------------
// Main Export
// ---------------------------------------------------------------------------
export function buildProps(suite, mats, opts = {}) {
  const consoleTopY = opts.consoleTopY ?? 0.568;
  const nightstandTopY = opts.nightstandTopY ?? 0.520;

  const group = new THREE.Group();
  group.name = 'KidsSuiteProps';
  suite.add(group);

  const flameLights = [];

  // Shared cloned materials (never mutate caller's shared material instances!)
  const pageTex = createPageBlockTex();
  const pageMat = new THREE.MeshStandardMaterial({
    map: pageTex,
    color: 0xf4ede0,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.26,
  });

  const brushedBrassMat = mats.champagneChromeMat.clone();
  brushedBrassMat.color.setHex(0xd6b57c);
  brushedBrassMat.metalness = 0.94;
  brushedBrassMat.roughness = 0.24;
  brushedBrassMat.envMapIntensity = 1.65;

  // =========================================================================
  // 2. NORTH NIGHTSTAND STYLING (Z=[0.867..1.437], topY = 0.520)
  //    Existing Lamp: center (4.207, 1.220), box X=[4.113..4.304] Z=[1.139..1.301]
  //    Existing AccentBowl: center (4.255, 1.383), box X=[4.212..4.297] Z=[1.347..1.419]
  // =========================================================================
  const northStand = new THREE.Group();
  northStand.name = 'Props_NorthNightstand';
  group.add(northStand);

  // Small hardcover bedside novel (slightly angled in clear north-front space)
  const northNovel = buildHardcoverBook({
    width: 0.148,
    height: 0.022,
    depth: 0.114,
    coverHex: '#9c9586',
    inkHex: '#26221c',
    accentHex: '#d4be91',
    title: 'STILL\nMORNINGS',
    subtitle: 'Notes on Calm',
    spineText: 'Still Mornings',
    ribbonHex: '#4f554a',
    seed: 51,
    pageMat,
  });
  northNovel.name = 'Props_NorthNovel';
  northNovel.position.set(4.132, nightstandTopY, 1.005);
  // Spine faces -X (toward bed/room)
  northNovel.rotation.y = -0.19;
  groundTo(northNovel, nightstandTopY);
  northStand.add(northNovel);

  // Sleek brass coaster + ribbed amber crystal carafe & inverted glass tumbler
  const carafe = buildBedsideCarafe(brushedBrassMat);
  carafe.position.set(4.306, nightstandTopY, 0.985);
  groundTo(carafe, nightstandTopY);
  northStand.add(carafe);

  // Minimalist matte-brass round analog alarm clock (7:15) facing room (-X, +Z)
  const clock = buildAlarmClock(brushedBrassMat);
  clock.position.set(4.094, nightstandTopY, 1.352);
  clock.rotation.y = -0.92;
  groundTo(clock, nightstandTopY);
  northStand.add(clock);

  // =========================================================================
  // 3. SOUTH NIGHTSTAND STYLING (Z=[3.333..3.903], topY = 0.520)
  //    Existing Lamp: center (4.216, 3.618), box X=[4.106..4.326] Z=[3.534..3.702]
  //    Existing AccentBowl: center (4.269, 3.449), box X=[4.230..4.309] Z=[3.419..3.480]
  //    Bed headboard ends at Z=3.288
  // =========================================================================
  const southStand = new THREE.Group();
  southStand.name = 'Props_SouthNightstand';
  group.add(southStand);

  // Angled small linen book (front-south open bay, prominent in bed_detail camera)
  const southBook = buildHardcoverBook({
    width: 0.148,
    height: 0.021,
    depth: 0.106,
    coverHex: '#dfd4c4',
    inkHex: '#332b23',
    accentHex: '#a5895b',
    title: 'ATELIER\nLIVING',
    subtitle: 'Quiet Objects',
    spineText: 'Atelier Living',
    ribbonHex: '#7d6852',
    seed: 67,
    pageMat,
  });
  southBook.name = 'Props_SouthBook';
  southBook.position.set(4.236, nightstandTopY, 3.816);
  southBook.rotation.y = 0.16;
  groundTo(southBook, nightstandTopY);
  southStand.add(southBook);

  // Tiny sculpted white ceramic ring dish holding dainty 18k gold ring band
  const ringDish = buildRingDish(mats.stonewareMat);
  ringDish.position.set(4.106, nightstandTopY, 3.435);
  ringDish.rotation.y = -0.65;
  groundTo(ringDish, nightstandTopY);
  southStand.add(ringDish);

  // Tiny amber apothecary pillow-mist bottle with matte black cap (facing bed_detail camera)
  const bottle = buildApothecaryBottle();
  bottle.position.set(4.086, nightstandTopY, 3.796);
  bottle.rotation.y = -1.30;
  groundTo(bottle, nightstandTopY);
  southStand.add(bottle);

  // Keep layout imports referenced clearly (debug metadata)
  group.userData.bounds = {
    consoleTopY,
    nightstandTopY,
    bedCenterZ: BED.centerZ,
    nightstands: NIGHTSTANDS,
  };

  return { group, flameLights };
}
