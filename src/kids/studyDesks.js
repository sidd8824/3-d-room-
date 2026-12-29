import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const DESK_TOP_Y = 0.760;
const DESK_CENTERS = [1.360, 2.680, 4.000];

const DESK_SPECS = [
  {
    id: 'desk_1_north',
    label: 'I',
    centerZ: DESK_CENTERS[0],
    blotterHex: '#6e482e', // Cognac Saddle
    blotterEdgeHex: 0x4f321e,
    stitchHex: '#e4caa3',
    marbleUvOffset: [0.04, 0.08],
    woodSeed: 0.07,
  },
  {
    id: 'desk_2_center',
    label: 'II',
    centerZ: DESK_CENTERS[1],
    blotterHex: '#4a3b30', // Deep Espresso Taupe
    blotterEdgeHex: 0x31251d,
    stitchHex: '#d5bea0',
    marbleUvOffset: [0.33, 0.21],
    woodSeed: 0.41,
  },
  {
    id: 'desk_3_south',
    label: 'III',
    centerZ: DESK_CENTERS[2],
    blotterHex: '#7a6856', // Warm Greige Calfskin
    blotterEdgeHex: 0x58493b,
    stitchHex: '#ece1d1',
    marbleUvOffset: [0.61, 0.14],
    woodSeed: 0.73,
  },
];

// Deterministic PRNG for repeatable leather grain patina
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates high-res procedural full-grain saddle-leather albedo + bump textures
 * with perimeter blind-tooling, fine saddle-stitching, and 24k gold-leaf corner filigree.
 */
function createLeatherBlotterTextures(baseHex, stitchHex, romanLabel, seed) {
  const W = 1024;
  const H = 640;

  const colCanvas = document.createElement('canvas');
  colCanvas.width = W;
  colCanvas.height = H;
  const ctx = colCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = W;
  bumpCanvas.height = H;
  const bCtx = bumpCanvas.getContext('2d');

  const base = new THREE.Color(baseHex);
  const dark = base.clone().multiplyScalar(0.68);
  const light = base.clone().lerp(new THREE.Color(0xf2dcc0), 0.14);

  // 1. Base saddle-leather patina gradient (subtle hand-burnished center-to-edge depth)
  const radGrad = ctx.createRadialGradient(W * 0.5, H * 0.52, W * 0.08, W * 0.5, H * 0.5, W * 0.62);
  radGrad.addColorStop(0, `#${light.getHexString()}`);
  radGrad.addColorStop(0.62, `#${base.getHexString()}`);
  radGrad.addColorStop(1, `#${dark.getHexString()}`);
  ctx.fillStyle = radGrad;
  ctx.fillRect(0, 0, W, H);

  bCtx.fillStyle = '#848484';
  bCtx.fillRect(0, 0, W, H);

  // 2. Organic pebbled calfskin micro-grain & subtle tonal mottling
  const rand = mulberry32(seed);
  for (let i = 0; i < 420; i++) {
    const px = rand() * W;
    const py = rand() * H;
    const r = 18 + rand() * 58;
    const g = ctx.createRadialGradient(px, py, 1, px, py, r);
    const alpha = 0.025 + rand() * 0.03;
    g.addColorStop(0, rand() > 0.5 ? `rgba(255,236,210,${alpha})` : `rgba(18,10,5,${alpha * 1.25})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 16000; i++) {
    const px = rand() * W;
    const py = rand() * H;
    const pr = 0.7 + rand() * 1.65;
    const bright = rand() > 0.48;
    ctx.fillStyle = bright ? 'rgba(255,244,228,0.045)' : 'rgba(15,8,4,0.065)';
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();

    bCtx.fillStyle = bright ? 'rgba(215,215,215,0.20)' : 'rgba(42,42,42,0.22)';
    bCtx.beginPath();
    bCtx.arc(px, py, pr, 0, Math.PI * 2);
    bCtx.fill();
  }

  // 3. Hand-burnished outer bevel edge vignette
  const edgeW = 14;
  ctx.strokeStyle = 'rgba(18, 10, 5, 0.42)';
  ctx.lineWidth = edgeW;
  ctx.strokeRect(edgeW * 0.5, edgeW * 0.5, W - edgeW, H - edgeW);

  // 4. Recessed blind-tooled crease channel
  const creaseInset = 22;
  ctx.strokeStyle = 'rgba(20, 11, 6, 0.55)';
  ctx.lineWidth = 2.4;
  ctx.strokeRect(creaseInset, creaseInset, W - creaseInset * 2, H - creaseInset * 2);

  bCtx.strokeStyle = '#383838';
  bCtx.lineWidth = 3.2;
  bCtx.strokeRect(creaseInset, creaseInset, W - creaseInset * 2, H - creaseInset * 2);

  // 5. Fine saddle-stitching perimeter border (crisp angled needle stitches + dimpled stitch holes)
  const stitchInset = 32;
  const drawStitchEdge = (x0, y0, x1, y1) => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    const ux = dx / len;
    const uy = dy / len;
    const step = 12;
    const dashLen = 6.2;
    const count = Math.floor(len / step);
    for (let i = 0; i < count; i++) {
      const t0 = i * step + 2.5;
      const sx0 = x0 + ux * t0;
      const sy0 = y0 + uy * t0;
      const sx1 = sx0 + ux * dashLen;
      const sy1 = sy0 + uy * dashLen;

      // Subtle needle hole shadow
      ctx.fillStyle = 'rgba(14, 8, 4, 0.72)';
      ctx.beginPath();
      ctx.arc(sx0, sy0, 1.35, 0, Math.PI * 2);
      ctx.fill();

      // Raised saddle-stitch thread
      ctx.strokeStyle = stitchHex;
      ctx.lineWidth = 1.9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx0, sy0);
      ctx.lineTo(sx1, sy1);
      ctx.stroke();

      // Matching bump highlight for raised thread & recessed pore
      bCtx.fillStyle = '#242424';
      bCtx.beginPath();
      bCtx.arc(sx0, sy0, 1.5, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.strokeStyle = '#e8e8e8';
      bCtx.lineWidth = 2.1;
      bCtx.lineCap = 'round';
      bCtx.beginPath();
      bCtx.moveTo(sx0, sy0);
      bCtx.lineTo(sx1, sy1);
      bCtx.stroke();
    }
  };

  drawStitchEdge(stitchInset, stitchInset, W - stitchInset, stitchInset);
  drawStitchEdge(W - stitchInset, stitchInset, W - stitchInset, H - stitchInset);
  drawStitchEdge(W - stitchInset, H - stitchInset, stitchInset, H - stitchInset);
  drawStitchEdge(stitchInset, H - stitchInset, stitchInset, stitchInset);

  // 6. Delicate 24k Gold-Leaf Tooling — Double Hairline Border + Royal Corner Filigree Scrollwork
  const goldOuter = 48;
  const goldInner = 56;
  const goldStroke = '#d9b56c';
  const goldHighlight = '#f0d494';

  const strokeGoldLine = (targetCtx, isBump) => {
    targetCtx.strokeStyle = isBump ? '#565656' : goldStroke;
    targetCtx.lineWidth = isBump ? 2.4 : 1.75;
    targetCtx.strokeRect(goldOuter, goldOuter, W - goldOuter * 2, H - goldOuter * 2);
    targetCtx.lineWidth = isBump ? 1.4 : 1.05;
    targetCtx.strokeRect(goldInner, goldInner, W - goldInner * 2, H - goldInner * 2);
  };
  strokeGoldLine(ctx, false);
  strokeGoldLine(bCtx, true);

  // Corner gold-leaf filigree scrollwork motif (mirrored into all 4 corners)
  const drawCornerFiligree = (targetCtx, isBump) => {
    const corners = [
      [goldInner, goldInner, 1, 1],
      [W - goldInner, goldInner, -1, 1],
      [W - goldInner, H - goldInner, -1, -1],
      [goldInner, H - goldInner, 1, -1],
    ];
    for (const [cx, cy, sx, sy] of corners) {
      targetCtx.save();
      targetCtx.translate(cx, cy);
      targetCtx.scale(sx, sy);

      targetCtx.strokeStyle = isBump ? '#4c4c4c' : goldHighlight;
      targetCtx.fillStyle = isBump ? '#4c4c4c' : goldStroke;
      targetCtx.lineWidth = 1.6;
      targetCtx.lineCap = 'round';

      // Inner L-bracket filigree frame
      targetCtx.beginPath();
      targetCtx.moveTo(4, 62);
      targetCtx.lineTo(4, 4);
      targetCtx.lineTo(62, 4);
      targetCtx.stroke();

      // Diagonal acanthus fan + twin classical S-scrolls
      targetCtx.beginPath();
      targetCtx.moveTo(8, 8);
      targetCtx.quadraticCurveTo(26, 12, 34, 34);
      targetCtx.quadraticCurveTo(12, 26, 8, 8);
      targetCtx.stroke();

      // Upper scroll curl
      targetCtx.beginPath();
      targetCtx.moveTo(14, 10);
      targetCtx.bezierCurveTo(32, 6, 48, 12, 54, 22);
      targetCtx.bezierCurveTo(58, 28, 48, 32, 44, 26);
      targetCtx.stroke();

      // Left scroll curl
      targetCtx.beginPath();
      targetCtx.moveTo(10, 14);
      targetCtx.bezierCurveTo(6, 32, 12, 48, 22, 54);
      targetCtx.bezierCurveTo(28, 58, 32, 48, 26, 44);
      targetCtx.stroke();

      // Small corner diamond floret + pearl dots
      targetCtx.beginPath();
      targetCtx.moveTo(22, 16);
      targetCtx.lineTo(27, 22);
      targetCtx.lineTo(22, 27);
      targetCtx.lineTo(16, 22);
      targetCtx.closePath();
      targetCtx.fill();

      for (const [dx, dy, dr] of [
        [38, 13, 1.8],
        [13, 38, 1.8],
        [48, 8, 1.4],
        [8, 48, 1.4],
        [34, 34, 2.0],
      ]) {
        targetCtx.beginPath();
        targetCtx.arc(dx, dy, dr, 0, Math.PI * 2);
        targetCtx.fill();
      }
      targetCtx.restore();
    }
  };
  drawCornerFiligree(ctx, false);
  drawCornerFiligree(bCtx, true);

  // Subtle gold-leaf royal cartouche emblem at top-center edge (bespoke Roman numeral I / II / III)
  const drawTopCrest = (targetCtx, isBump) => {
    targetCtx.save();
    targetCtx.translate(W * 0.5, goldInner + 22);
    targetCtx.strokeStyle = isBump ? '#505050' : goldStroke;
    targetCtx.fillStyle = isBump ? '#505050' : goldHighlight;
    targetCtx.lineWidth = 1.3;

    // Delicate symmetrical horizontal wing flourishes
    for (const s of [-1, 1]) {
      targetCtx.beginPath();
      targetCtx.moveTo(s * 24, 0);
      targetCtx.bezierCurveTo(s * 42, -7, s * 64, 6, s * 84, -1);
      targetCtx.stroke();
      targetCtx.beginPath();
      targetCtx.arc(s * 90, -1, 1.7, 0, Math.PI * 2);
      targetCtx.fill();
    }
    // Small oval cartouche ring
    targetCtx.beginPath();
    targetCtx.ellipse(0, 0, 21, 11, 0, 0, Math.PI * 2);
    targetCtx.stroke();

    targetCtx.font = '600 13px Georgia, "Times New Roman", serif';
    targetCtx.textAlign = 'center';
    targetCtx.textBaseline = 'middle';
    targetCtx.fillText(romanLabel, 0, 0.5);
    targetCtx.restore();
  };
  drawTopCrest(ctx, false);
  drawTopCrest(bCtx, true);

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 8;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

/**
 * Creates a rounded-rectangle Shape centered at (0, 0) in 2D (x = width, y = depth),
 * optionally rounding only the front corners (+y) for the curved-front pedestal cabinet.
 */
function createRoundedRectShape(w, d, rFront, rBack = rFront) {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const rf = Math.min(rFront, hw * 0.95, hd * 0.95);
  const rb = Math.min(rBack, hw * 0.95, hd * 0.95);
  const shape = new THREE.Shape();

  shape.moveTo(-hw + rb, -hd);
  shape.lineTo(hw - rb, -hd);
  if (rb > 0) shape.quadraticCurveTo(hw, -hd, hw, -hd + rb);
  shape.lineTo(hw, hd - rf);
  if (rf > 0) shape.quadraticCurveTo(hw, hd, hw - rf, hd);
  shape.lineTo(-hw + rf, hd);
  if (rf > 0) shape.quadraticCurveTo(-hw, hd, -hw, hd - rf);
  shape.lineTo(-hw, -hd + rb);
  if (rb > 0) shape.quadraticCurveTo(-hw, -hd, -hw + rb, -hd);

  return shape;
}

/**
 * Builds an extruded horizontal plate/ring lying in the XZ plane (thickness along Y),
 * centered vertically at y = 0.
 */
function createHorizontalExtrusion(shape, height, bevel = 0.001, curveSegments = 16) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments,
  });
  // ExtrudeGeometry extrudes along +Z; rotate -90° around X so depth goes along +Y
  // Note: 2D shape X -> world X, 2D shape Y -> world -Z (we flip Z symmetry cleanly when symmetric)
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -height * 0.5, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a hollow rectangular-rounded perimeter brass band lying in the XZ plane
 * so perimeter brass inlays wrap smoothly around corners with zero seams.
 */
function createPerimeterBandGeometry(depthX, widthZ, bandWidth, heightY, cornerR = 0.006) {
  // Shape 2D X = world X (depthX), Shape 2D Y = world Z (widthZ)
  const outer = createRoundedRectShape(depthX, widthZ, cornerR, cornerR);
  const inner = createRoundedRectShape(
    Math.max(0.004, depthX - bandWidth * 2),
    Math.max(0.004, widthZ - bandWidth * 2),
    Math.max(0.001, cornerR - bandWidth),
    Math.max(0.001, cornerR - bandWidth)
  );
  outer.holes.push(inner);
  return createHorizontalExtrusion(outer, heightY, 0, 14);
}

/**
 * Builds a front-curved pedestal collar/body extrusion in XZ plane where:
 *   - world X is depth (front is +X, back is -X)
 *   - world Z is width
 */
function createCurvedFrontExtrusion(depthX, widthZ, frontR, heightY, bevel = 0.0012) {
  const b = Math.max(0, bevel);
  const hd = Math.max(0.01, depthX - b * 2) * 0.5;
  const hw = Math.max(0.01, widthZ - b * 2) * 0.5;
  const rf = Math.min(Math.max(0.002, frontR - b), hd * 0.85, hw * 0.85);
  const rb = 0.004;
  // In 2D shape: x -> world X, y -> world -Z (symmetric in Z so ±hw is identical)
  const s = new THREE.Shape();
  s.moveTo(-hd + rb, -hw);
  s.lineTo(hd - rf, -hw);
  s.quadraticCurveTo(hd, -hw, hd, -hw + rf);
  s.lineTo(hd, hw - rf);
  s.quadraticCurveTo(hd, hw, hd - rf, hw);
  s.lineTo(-hd + rb, hw);
  s.quadraticCurveTo(-hd, hw, -hd, hw - rb);
  s.lineTo(-hd, -hw + rb);
  s.quadraticCurveTo(-hd, -hw, -hd + rb, -hw);
  return createHorizontalExtrusion(s, Math.max(0.001, heightY - b * 2), b, 16);
}

/**
 * Builds THREE completely separate, standalone, bespoke royal writing tables
 * along the West Wall (X = 0), facing +X into the bedroom, with 180 mm open air
 * separation between adjacent desks and 9 interactive slide-out drawers.
 */
export function buildStudyDesks(parent, mats) {
  const group = new THREE.Group();
  group.name = 'KidsRoyalStudyDesks';
  parent.add(group);

  // --- Cloned & Bespoke Materials (strictly never mutate shared mats.*) ---
  const walnutFrameMat = mats.walnutMat.clone();
  walnutFrameMat.color.multiplyScalar(0.86);
  walnutFrameMat.roughness = 0.44;
  walnutFrameMat.envMapIntensity = 0.96;

  const walnutReedMat = mats.walnutMat.clone();
  walnutReedMat.color.multiplyScalar(0.75);
  walnutReedMat.roughness = 0.39;
  walnutReedMat.envMapIntensity = 1.05;

  const walnutInteriorMat = mats.walnutMat.clone();
  walnutInteriorMat.color.lerp(new THREE.Color(0xc4a17d), 0.28);
  walnutInteriorMat.roughness = 0.56;
  walnutInteriorMat.envMapIntensity = 0.68;

  const woodMats = new Set([walnutFrameMat, walnutReedMat, walnutInteriorMat]);

  const brassMat = mats.champagneChromeMat.clone();
  brassMat.roughness = 0.20;
  brassMat.metalness = 0.94;
  brassMat.envMapIntensity = 1.75;

  const brassBrightMat = mats.champagneChromeMat.clone();
  brassBrightMat.color.offsetHSL(0.0, 0.02, 0.04);
  brassBrightMat.roughness = 0.13;
  brassBrightMat.metalness = 0.97;
  brassBrightMat.envMapIntensity = 2.02;

  const bronzeMat = mats.darkBronzeMat.clone();
  bronzeMat.roughness = 0.34;
  bronzeMat.metalness = 0.80;
  bronzeMat.envMapIntensity = 1.08;

  const feltGlideMat = new THREE.MeshStandardMaterial({
    color: 0x1c1917,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.15,
  });

  const grommetBrushMat = new THREE.MeshStandardMaterial({
    color: 0x151311,
    roughness: 0.95,
    metalness: 0.05,
    envMapIntensity: 0.20,
  });

  const suedeLiningMat = new THREE.MeshPhysicalMaterial({
    color: 0xb58b61,
    roughness: 0.88,
    metalness: 0.0,
    sheen: 0.42,
    sheenRoughness: 0.82,
    sheenColor: new THREE.Color(0xe2c4a2),
    envMapIntensity: 0.32,
  });

  const suedeDividerMat = new THREE.MeshPhysicalMaterial({
    color: 0x99704a,
    roughness: 0.84,
    metalness: 0.0,
    sheen: 0.34,
    sheenRoughness: 0.80,
    sheenColor: new THREE.Color(0xc9a580),
    envMapIntensity: 0.34,
  });

  const unitBox = new THREE.BoxGeometry();

  const mkGroup = (owner, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    owner.add(g);
    return g;
  };

  const addMesh = (owner, geo, mat, x = 0, y = 0, z = 0, opts = null) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (opts) {
      if (opts.rx || opts.ry || opts.rz) m.rotation.set(opts.rx || 0, opts.ry || 0, opts.rz || 0);
      if (opts.sx || opts.sy || opts.sz) m.scale.set(opts.sx || 1, opts.sy || 1, opts.sz || 1);
      if (opts.woodAxis) m.userData.woodAxis = opts.woodAxis;
      if (opts.woodUv) m.userData.woodUv = opts.woodUv;
      if (opts.preserveUv) m.userData.preserveUv = true;
    }
    owner.add(m);
    return m;
  };

  const addBox = (owner, mat, x, y, z, w, h, d, opts = null) =>
    addMesh(owner, unitBox, mat, x, y, z, { ...opts, sx: w, sy: h, sz: d });

  const addRBox = (owner, mat, x, y, z, w, h, d, r = 0.003, seg = 2, opts = null) => {
    const radius = Math.min(r, w * 0.44, h * 0.44, d * 0.44);
    return addMesh(owner, new RoundedBoxGeometry(w, h, d, seg, radius), mat, x, y, z, opts);
  };

  const addCyl = (owner, mat, x, y, z, rt, rb, h, seg = 14, opts = null) =>
    addMesh(owner, new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, opts);

  // Clean world-scaled box-projected wood UVs so walnut grain aligns naturally
  // ('vertical' for legs/reeds/cheeks; 'horizontalZ' for desktop/aprons/drawer fronts)
  function applyWoodUV(geo, axis = 'vertical', offsetX = 0, offsetY = 0) {
    const pos = geo.attributes.position;
    const norm = geo.attributes.normal;
    let uv = geo.attributes.uv;
    if (!uv) {
      uv = new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);
      geo.setAttribute('uv', uv);
    }
    const along = 0.46;
    const across = 0.82;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      const nx = Math.abs(norm.getX(i));
      const ny = Math.abs(norm.getY(i));
      const nz = Math.abs(norm.getZ(i));
      if (axis === 'horizontalZ') {
        if (ny > 0.5 && ny >= nx && ny >= nz) {
          uv.setXY(i, pz * along + offsetY, px * across + offsetX);
        } else if (nz > nx) {
          uv.setXY(i, px * along + offsetY, py * across + offsetX);
        } else {
          uv.setXY(i, pz * along + offsetY, py * across + offsetX);
        }
      } else if (axis === 'horizontalX') {
        if (ny > 0.5 && ny >= nx && ny >= nz) {
          uv.setXY(i, px * along + offsetY, pz * across + offsetX);
        } else if (nx > nz) {
          uv.setXY(i, pz * along + offsetY, py * across + offsetX);
        } else {
          uv.setXY(i, px * along + offsetY, py * across + offsetX);
        }
      } else {
        // Strictly vertical grain along Y
        if (ny > 0.5 && ny >= nx && ny >= nz) {
          uv.setXY(i, px * along + offsetY, pz * across + offsetX);
        } else {
          const horiz = nx > nz ? pz : px;
          uv.setXY(i, py * along + offsetY, horiz * across + offsetX);
        }
      }
    }
    uv.needsUpdate = true;
  }

  function normalizeForMerge(rawGeo) {
    const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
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

  function batchGroup(owner) {
    const parts = new Map();
    const kept = [];
    for (const child of [...owner.children]) {
      if (!child.isMesh) {
        kept.push(child);
        continue;
      }
      child.updateMatrix();
      const geo = normalizeForMerge(child.geometry);
      geo.applyMatrix4(child.matrix);
      if (woodMats.has(child.material) && !child.userData.preserveUv) {
        const [ox, oy] = child.userData.woodUv ?? [0, 0];
        applyWoodUV(geo, child.userData.woodAxis || 'vertical', ox, oy);
      }
      if (!parts.has(child.material)) parts.set(child.material, []);
      parts.get(child.material).push(geo);
      owner.remove(child);
    }
    for (const [mat, geos] of parts) {
      const merged = mergeGeometries(geos, false);
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = mat !== feltGlideMat && mat !== grommetBrushMat;
      mesh.receiveShadow = true;
      owner.add(mesh);
    }
  }

  // --- Reusable Turned Brass Profiles (LatheGeometry) ---
  // 1. Turned Gallery Rail Balustrade Post (h = 0.028 m, seated from y = 0 to y = 0.028)
  const balusterPoints = [
    new THREE.Vector2(0.0052, 0.000),
    new THREE.Vector2(0.0052, 0.0022),
    new THREE.Vector2(0.0034, 0.0040),
    new THREE.Vector2(0.0023, 0.0070),
    new THREE.Vector2(0.0038, 0.0125),
    new THREE.Vector2(0.0026, 0.0175),
    new THREE.Vector2(0.0022, 0.0215),
    new THREE.Vector2(0.0038, 0.0245),
    new THREE.Vector2(0.0032, 0.0275),
    new THREE.Vector2(0.0001, 0.0280),
  ];
  const balusterGeo = new THREE.LatheGeometry(balusterPoints, 14);

  // 2. Turned Sabot Foot Ferrule for Left Fluted Legs (Y = 0.004..0.112, h = 0.108 m)
  const sabotPoints = [
    new THREE.Vector2(0.0132, 0.000),
    new THREE.Vector2(0.0144, 0.004),
    new THREE.Vector2(0.0128, 0.009),
    new THREE.Vector2(0.0136, 0.022),
    new THREE.Vector2(0.0156, 0.072),
    new THREE.Vector2(0.0168, 0.098),
    new THREE.Vector2(0.0188, 0.103),
    new THREE.Vector2(0.0172, 0.108),
  ];
  const sabotGeo = new THREE.LatheGeometry(sabotPoints, 20);

  // 3. Turned Brass Capital Collar for Left Fluted Legs (Y = 0.640..0.672, h = 0.032 m)
  const capitalPoints = [
    new THREE.Vector2(0.0210, 0.000),
    new THREE.Vector2(0.0235, 0.004),
    new THREE.Vector2(0.0212, 0.009),
    new THREE.Vector2(0.0228, 0.016),
    new THREE.Vector2(0.0252, 0.024),
    new THREE.Vector2(0.0246, 0.032),
  ];
  const capitalGeo = new THREE.LatheGeometry(capitalPoints, 20);

  // 4. Central Brass Ring Band for Left Fluted Legs (h = 0.018 m)
  const midBandPoints = [
    new THREE.Vector2(0.0190, -0.009),
    new THREE.Vector2(0.0216, -0.006),
    new THREE.Vector2(0.0204, -0.002),
    new THREE.Vector2(0.0224, 0.000),
    new THREE.Vector2(0.0204, 0.002),
    new THREE.Vector2(0.0216, 0.006),
    new THREE.Vector2(0.0190, 0.009),
  ];
  const midBandGeo = new THREE.LatheGeometry(midBandPoints, 20);

  // 5. Turned Royal Ring-Pull Rosette Boss (facing +X after rotation)
  const pullBossPoints = [
    new THREE.Vector2(0.0105, 0.000),
    new THREE.Vector2(0.0098, 0.003),
    new THREE.Vector2(0.0068, 0.006),
    new THREE.Vector2(0.0076, 0.010),
    new THREE.Vector2(0.0052, 0.013),
    new THREE.Vector2(0.0001, 0.014),
  ];
  const pullBossGeo = new THREE.LatheGeometry(pullBossPoints, 16);
  pullBossGeo.rotateZ(-Math.PI / 2); // Aligns axis along +X

  // Helper: Sculpted Royal Brass Ring-Pull + Beveled Escutcheon on a Pedestal Drawer Front
  function addRoyalRingPull(owner, faceX, centerY, centerZ) {
    // Stepped beveled brass backplate escutcheon
    addRBox(owner, brassMat, faceX + 0.0018, centerY, centerZ, 0.0036, 0.038, 0.048, 0.0012, 2);
    addRBox(owner, bronzeMat, faceX + 0.0035, centerY, centerZ, 0.0014, 0.031, 0.041, 0.0008, 1);
    addRBox(owner, brassBrightMat, faceX + 0.0044, centerY, centerZ, 0.0024, 0.026, 0.036, 0.0012, 2);

    // 2 tiny flush ornamental brass pin rivets on left/right of escutcheon
    for (const sz of [-1, 1]) {
      addCyl(owner, brassBrightMat, faceX + 0.0056, centerY, centerZ + sz * 0.0135, 0.0018, 0.0022, 0.0022, 10, {
        rz: Math.PI / 2,
      });
    }

    // Central turned boss stud
    addMesh(owner, pullBossGeo, brassBrightMat, faceX + 0.0052, centerY, centerZ);

    // Hanging sculpted torus ring pull (lightly angled outward as if resting naturally)
    const ringGeo = new THREE.TorusGeometry(0.0175, 0.0031, 12, 26);
    ringGeo.rotateY(Math.PI / 2); // Ring plane lies in YZ, facing +X
    // Pivot hang point slightly below the central boss
    addMesh(owner, ringGeo, brassBrightMat, faceX + 0.0155, centerY - 0.0145, centerZ, {
      rz: 0.14,
    });
    // Tiny sculpted collar clasp at top of ring where it meets the boss
    addCyl(owner, brassMat, faceX + 0.0125, centerY + 0.001, centerZ, 0.0040, 0.0040, 0.007, 10, {
      rx: Math.PI / 2,
    });
  }

  // Helper: Slim Knurled Champagne-Brass Bar Pull for the Center Pencil Drawer
  function addKnurledBarPull(owner, faceX, centerY, centerZ) {
    const halfSpan = 0.074;
    const barX = faceX + 0.021;
    // Recessed slim dark-bronze shadow backplate
    addRBox(owner, bronzeMat, faceX + 0.001, centerY, centerZ, 0.002, 0.016, 0.176, 0.0008, 1);
    // Two stepped brass mounting rosettes + standoffs
    for (const sz of [-1, 1]) {
      const pz = centerZ + sz * (halfSpan - 0.010);
      addCyl(owner, brassMat, faceX + 0.003, centerY, pz, 0.0085, 0.0095, 0.004, 14, { rz: Math.PI / 2 });
      addCyl(owner, brassBrightMat, faceX + 0.012, centerY, pz, 0.0042, 0.0048, 0.016, 12, { rz: Math.PI / 2 });
      // Polished chamfered brass bar end-caps
      addCyl(owner, brassBrightMat, barX, centerY, centerZ + sz * (halfSpan + 0.002), 0.0052, 0.0046, 0.010, 14, {
        rx: Math.PI / 2,
      });
    }
    // Main slender bar core
    addCyl(owner, brassMat, barX, centerY, centerZ, 0.0046, 0.0046, halfSpan * 2, 16, { rx: Math.PI / 2 });
    // Fine knurled grip center zone (micro-beaded tactile rings catching crisp specular glints)
    const knurlCount = 21;
    const knurlSpan = 0.096;
    for (let k = 0; k < knurlCount; k++) {
      const kz = centerZ - knurlSpan * 0.5 + (k / (knurlCount - 1)) * knurlSpan;
      addCyl(owner, brassBrightMat, barX, centerY, kz, 0.0054, 0.0054, 0.0024, 14, { rx: Math.PI / 2 });
    }
  }

  // Helper: Sculpted Tapered Brushed Champagne-Brass Saber Pedestal Foot (Y = 0.000..0.098 m)
  function addSaberFoot(owner, topX, topZ, flareDirX, flareDirZ) {
    // 4 mm matte dark felt floor glide seated strictly at Y = 0.000..0.004 m
    const botX = topX + flareDirX * 0.009;
    const botZ = topZ + flareDirZ * 0.009;
    addCyl(owner, feltGlideMat, botX, 0.002, botZ, 0.0095, 0.0100, 0.004, 14);

    // Sculpted saber sweep curve from floor glide up to pedestal plinth collar
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(botX, 0.004, botZ),
      new THREE.Vector3(topX + flareDirX * 0.0042, 0.036, topZ + flareDirZ * 0.0042),
      new THREE.Vector3(topX + flareDirX * 0.0012, 0.068, topZ + flareDirZ * 0.0012),
      new THREE.Vector3(topX, 0.098, topZ),
    ]);

    // Tapered custom tube along the saber spline (thicker at top socket, slender ankle at foot)
    const segs = 12;
    const radSegs = 14;
    const tubeGeo = new THREE.TubeGeometry(curve, segs, 0.011, radSegs, false);
    const pos = tubeGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const py = pos.getY(i);
      const t = THREE.MathUtils.clamp((py - 0.004) / 0.094, 0, 1);
      const center = curve.getPointAt(t);
      // Taper radius from 0.72x at bottom foot up to 1.24x at top shoulder
      const scale = 0.72 + 0.52 * Math.pow(t, 0.85);
      pos.setXYZ(
        i,
        center.x + (pos.getX(i) - center.x) * scale,
        py,
        center.z + (pos.getZ(i) - center.z) * scale
      );
    }
    tubeGeo.computeVertexNormals();
    addMesh(owner, tubeGeo, brassMat);

    // Bright brass ankle ferrule collar ring & top pedestal mounting flange
    addCyl(owner, brassBrightMat, botX, 0.009, botZ, 0.0096, 0.0102, 0.010, 14);
    addCyl(owner, brassBrightMat, topX, 0.095, topZ, 0.0185, 0.0155, 0.006, 16);
  }

  // Helper: Sculpted Royal Fluted Left Column Leg (Y = 0.000..0.722 m)
  function addFlutedColumnLeg(owner, cx, cz, seed) {
    // 1. 4 mm matte dark felt floor glide (Y = 0.000..0.004)
    addCyl(owner, feltGlideMat, cx, 0.002, cz, 0.0135, 0.0138, 0.004, 16);

    // 2. Tapered brushed champagne-brass sabot foot ferrule (Y = 0.004..0.112)
    addMesh(owner, sabotGeo, brassBrightMat, cx, 0.004, cz);

    // 3. Stretcher junction brass sleeve collar (Y = 0.145)
    addCyl(owner, brassMat, cx, 0.145, cz, 0.0195, 0.0190, 0.024, 18);
    addCyl(owner, brassBrightMat, cx, 0.158, cz, 0.0205, 0.0205, 0.0035, 18);
    addCyl(owner, brassBrightMat, cx, 0.132, cz, 0.0200, 0.0200, 0.0035, 18);

    // 4. Tapered dark-walnut column core + 10 radial vertical fluted reeds (Y = 0.112..0.640)
    const shaftH = 0.528;
    const shaftY = 0.112 + shaftH * 0.5;
    addCyl(owner, walnutFrameMat, cx, shaftY, cz, 0.0208, 0.0152, shaftH, 16, {
      woodAxis: 'vertical',
      woodUv: [seed, 0.12],
    });

    const nFlutes = 10;
    for (let f = 0; f < nFlutes; f++) {
      const ang = (f / nFlutes) * Math.PI * 2;
      const rMid = 0.0176;
      const fx = cx + Math.cos(ang) * rMid;
      const fz = cz + Math.sin(ang) * rMid;
      // Subtle outward tilt matching the column taper (0.0152 -> 0.0208 over 0.528 m)
      const tilt = Math.atan2(0.0056, shaftH);
      const fluteGeo = new THREE.CylinderGeometry(0.0044, 0.0031, shaftH - 0.006, 8);
      fluteGeo.rotateZ(-tilt);
      fluteGeo.rotateY(-ang);
      addMesh(owner, fluteGeo, walnutReedMat, fx, shaftY, fz, {
        woodAxis: 'vertical',
        woodUv: [seed + f * 0.09, f * 0.05],
      });
    }

    // 5. Central turned bright-brass waist ring band (Y = 0.375)
    addMesh(owner, midBandGeo, brassBrightMat, cx, 0.375, cz);

    // 6. Turned brass capital collar (Y = 0.640..0.672)
    addMesh(owner, capitalGeo, brassBrightMat, cx, 0.640, cz);

    // 7. Square beveled dark-walnut capital block + top brass desktop tie plate (Y = 0.672..0.722)
    addRBox(owner, walnutFrameMat, cx, 0.694, cz, 0.044, 0.044, 0.044, 0.0025, 2, {
      woodAxis: 'vertical',
      woodUv: [seed + 0.2, 0.3],
    });
    addRBox(owner, brassMat, cx, 0.674, cz, 0.046, 0.004, 0.046, 0.001, 1);
    addRBox(owner, brassMat, cx, 0.718, cz, 0.046, 0.008, 0.046, 0.0015, 1);
  }

  // Helper: Mitered hairline champagne-brass trim rectangle on a drawer front facing +X
  function addBrassDrawerInlayFrame(owner, faceX, centerY, centerZ, h, w, inset = 0.014, barW = 0.0032) {
    const ix = faceX + 0.0008;
    const innerH = h - inset * 2;
    const innerW = w - inset * 2;
    // Top & bottom horizontal brass strips
    addRBox(owner, brassBrightMat, ix, centerY + innerH * 0.5, centerZ, 0.0024, barW, innerW + barW, 0.0006, 1);
    addRBox(owner, brassBrightMat, ix, centerY - innerH * 0.5, centerZ, 0.0024, barW, innerW + barW, 0.0006, 1);
    // Left & right vertical brass strips
    addRBox(owner, brassBrightMat, ix, centerY, centerZ - innerW * 0.5, 0.0024, innerH + barW, barW, 0.0006, 1);
    addRBox(owner, brassBrightMat, ix, centerY, centerZ + innerW * 0.5, 0.0024, innerH + barW, barW, 0.0006, 1);
  }

  // --- Build the 3 Completely Separate Standalone Royal Study Tables ---
  const desks = [];
  const drawers = [];

  for (let i = 0; i < DESK_SPECS.length; i++) {
    const spec = DESK_SPECS[i];
    const deskGroup = mkGroup(group, 0, 0, spec.centerZ);
    deskGroup.name = `RoyalStudyDesk_${i + 1}`;
    const staticChassis = mkGroup(deskGroup);
    staticChassis.name = `DeskChassis_${i + 1}`;

    // =========================================================================
    // 1. MULTI-LAYERED ROYAL DESKTOP (Y = 0.722..0.760 m, marble to 0.761, blotter to 0.7645)
    // =========================================================================
    const X_MIN = 0.042;
    const X_MAX = 0.622;
    const DESK_D = X_MAX - X_MIN; // 0.580 m
    const X_MID = (X_MIN + X_MAX) * 0.5; // 0.332 m
    const DESK_W = 1.140;

    // 1a. Outer sculpted bullnose dark-walnut perimeter frame (0.580 x 0.038 x 1.140 m, Y = 0.722..0.760)
    addRBox(staticChassis, walnutFrameMat, X_MID, 0.741, 0, DESK_D - 0.0008, 0.038, DESK_W - 0.0008, 0.011, 4, {
      woodAxis: 'horizontalZ',
      woodUv: [spec.woodSeed, 0.11],
    });
    // Subtle recessed under-bevel dark-walnut cove & dark-bronze shadow reveal beneath desktop
    addRBox(staticChassis, walnutFrameMat, X_MID, 0.7215, 0, DESK_D - 0.026, 0.009, DESK_W - 0.026, 0.003, 2, {
      woodAxis: 'horizontalZ',
      woodUv: [spec.woodSeed + 0.15, 0.25],
    });
    addBox(staticChassis, bronzeMat, X_MID, 0.7195, 0, DESK_D - 0.036, 0.005, DESK_W - 0.036);

    // 1b. Recessed Brushed Champagne-Brass Perimeter Inlay Fillet (3.5 mm wide)
    // Outer bullnose perimeter gleaming hairline wrapping all 4 edges flush at exact 0.580 x 1.140 m
    const outerFilletGeo = createPerimeterBandGeometry(DESK_D, DESK_W, 0.0035, 0.0035, 0.011);
    addMesh(staticChassis, outerFilletGeo, brassBrightMat, X_MID, 0.741, 0);

    // Top-surface recessed 3.5 mm brass framing fillet encircling the inset Calacatta marble slab
    const marbleFrameGeo = createPerimeterBandGeometry(0.507, 1.067, 0.0035, 0.0028, 0.004);
    addMesh(staticChassis, marbleFrameGeo, brassBrightMat, X_MID, 0.7598, 0);

    // 1c. Inset Honed Calacatta/Statuario Marble Top Slab (0.500 x 0.008 x 1.060 m, Y = 0.753..0.761)
    const marbleMat = mats.southMarbleMat.clone();
    marbleMat.lightMap = null;
    marbleMat.aoMap = null;
    marbleMat.color.setHex(0xf9f7f3);
    marbleMat.roughness = 0.22;
    marbleMat.metalness = 0.02;
    marbleMat.clearcoat = 0.32;
    marbleMat.clearcoatRoughness = 0.20;
    marbleMat.envMapIntensity = 0.92;
    marbleMat.needsUpdate = true;

    const marbleGeo = new RoundedBoxGeometry(0.500, 0.008, 1.060, 2, 0.002);
    // Clean planar world-scaled UVs with unique per-desk quarry offset
    const mPos = marbleGeo.attributes.position;
    const mUv = marbleGeo.attributes.uv;
    const [mu, mv] = spec.marbleUvOffset;
    for (let k = 0; k < mPos.count; k++) {
      const px = mPos.getX(k);
      const pz = mPos.getZ(k);
      mUv.setXY(k, (pz + 0.53) * 0.72 + mu, (px + 0.25) * 0.72 + mv);
    }
    mUv.needsUpdate = true;
    const marbleMesh = new THREE.Mesh(marbleGeo, marbleMat);
    marbleMesh.position.set(X_MID, 0.757, 0);
    marbleMesh.castShadow = true;
    marbleMesh.receiveShadow = true;
    deskGroup.add(marbleMesh);

    // 1d. Inlaid Saddle-Leather Writing Blotter Pad (0.350 x 0.0035 x 0.560 m, top at Y = 0.7645 m)
    // Centered in front of the seat at X = 0.395 m, Z_local = -0.140 m
    const blotterX = 0.395;
    const blotterZ = -0.140;
    const blotterD = 0.350;
    const blotterW = 0.560;
    const blotterH = 0.0035;

    const { map: leatherMap, bumpMap: leatherBump } = createLeatherBlotterTextures(
      spec.blotterHex,
      spec.stitchHex,
      spec.label,
      1009 + i * 7919
    );

    const blotterEdgeMat = new THREE.MeshPhysicalMaterial({
      color: spec.blotterEdgeHex,
      roughness: 0.54,
      metalness: 0.02,
      sheen: 0.22,
      sheenRoughness: 0.72,
      envMapIntensity: 0.48,
    });

    const blotterTopMat = new THREE.MeshPhysicalMaterial({
      map: leatherMap,
      bumpMap: leatherBump,
      bumpScale: 0.0014,
      roughness: 0.52,
      metalness: 0.04,
      clearcoat: 0.14,
      clearcoatRoughness: 0.42,
      sheen: 0.24,
      sheenRoughness: 0.70,
      sheenColor: new THREE.Color(0xebd4b8),
      envMapIntensity: 0.58,
    });

    // Subtle 1.5 mm brushed-brass blotter tray base surround + hand-burnished leather beveled body
    addRBox(staticChassis, brassMat, blotterX, 0.7618, blotterZ, blotterD + 0.004, 0.0018, blotterW + 0.004, 0.0008, 1);
    const blotterBody = new THREE.Mesh(
      new RoundedBoxGeometry(blotterD, blotterH - 0.0004, blotterW, 2, 0.0014),
      blotterEdgeMat
    );
    blotterBody.position.set(blotterX, 0.761 + (blotterH - 0.0004) * 0.5, blotterZ);
    blotterBody.castShadow = true;
    blotterBody.receiveShadow = true;
    deskGroup.add(blotterBody);

    // Crisp planar top leather writing skin with exact [0..1] UVs facing +Y (top at Y = 0.7645 m)
    // Oriented so Roman numeral cartouche sits at the top-center (-X rear edge) facing the seated kid (+X)
    const skinGeo = new THREE.PlaneGeometry(blotterW - 0.004, blotterD - 0.004, 1, 1);
    skinGeo.rotateX(-Math.PI / 2);
    skinGeo.rotateY(Math.PI / 2);
    const blotterTop = new THREE.Mesh(skinGeo, blotterTopMat);
    blotterTop.position.set(blotterX, 0.7645, blotterZ);
    blotterTop.receiveShadow = true;
    deskGroup.add(blotterTop);

    // 1e. Flush Brushed-Brass Hinged Cable Grommet at back-left corner (X = 0.115, Z_local = -0.450, Y = 0.7615)
    const gX = 0.115;
    const gZ = -0.450;
    const gY = 0.7615;
    // Outer chamfered rectangular-rounded brushed-brass bezel
    addRBox(staticChassis, brassMat, gX, gY, gZ, 0.044, 0.0024, 0.064, 0.001, 2);
    // Dark recessed interior well & matte bristle brush pass-through slot along front lip
    addBox(staticChassis, bronzeMat, gX, gY + 0.0004, gZ, 0.034, 0.0018, 0.054);
    addBox(staticChassis, grommetBrushMat, gX + 0.011, gY + 0.0008, gZ, 0.009, 0.0016, 0.048);
    // Flush satin brass hinged flip lid (covering rear 70% of well) + tiny pivot pin & finger notch
    addRBox(staticChassis, brassBrightMat, gX - 0.0045, gY + 0.0009, gZ, 0.023, 0.0018, 0.050, 0.0006, 1);
    addCyl(staticChassis, brassMat, gX - 0.0165, gY + 0.0013, gZ, 0.0016, 0.0016, 0.042, 8, { rx: Math.PI / 2 });
    addBox(staticChassis, bronzeMat, gX + 0.005, gY + 0.0013, gZ, 0.003, 0.0012, 0.014);

    // 1f. Low Brass Back Gallery Rail (Y = 0.760..0.788 m, h = 0.028 m, X = 0.062, Z_local ∈ [-0.480, +0.480])
    const railX = 0.062;
    const railHalfW = 0.480;
    const nPosts = 7;
    for (let p = 0; p < nPosts; p++) {
      const pz = -railHalfW + (p / (nPosts - 1)) * (railHalfW * 2);
      addMesh(staticChassis, balusterGeo, brassBrightMat, railX, 0.760, pz);
      // Tiny brass ball finials at the two outer ends (top strictly at Y = 0.7880 m)
      if (p === 0 || p === nPosts - 1) {
        addMesh(staticChassis, new THREE.SphereGeometry(0.0036, 12, 10), brassBrightMat, railX, 0.7844, pz);
      }
    }
    // Primary upper turned brass gallery rail (top flush at Y = 0.788 m)
    addCyl(staticChassis, brassBrightMat, railX, 0.7848, 0, 0.0031, 0.0031, railHalfW * 2, 14, { rx: Math.PI / 2 });
    // Secondary slender lower brass filigree rail
    addCyl(staticChassis, brassMat, railX, 0.7685, 0, 0.0019, 0.0019, railHalfW * 2, 12, { rx: Math.PI / 2 });

    // =========================================================================
    // 2. RIGHT-SIDE CURVED FLUTED WALNUT 2-DRAWER PEDESTAL CABINET
    //    Z_local ∈ [+0.240, +0.555] (width 0.315), X ∈ [0.055, 0.595] (depth 0.540), Y ∈ [0.098, 0.722]
    // =========================================================================
    const pedZMin = 0.240;
    const pedZMax = 0.555;
    const pedW = pedZMax - pedZMin; // 0.315 m
    const pedZMid = (pedZMin + pedZMax) * 0.5; // +0.3975 m
    const pedXMin = 0.055;
    const pedXMax = 0.595;
    const pedD = pedXMax - pedXMin; // 0.540 m
    const pedXMid = (pedXMin + pedXMax) * 0.5; // 0.325 m
    const pedFrontR = 0.026;

    // 2a. 4 Sculpted Tapered Brushed Champagne-Brass Saber Pedestal Feet (Y = 0.004..0.098) + Felt Glides (0.000..0.004)
    addSaberFoot(staticChassis, 0.546, pedZMin + 0.038, +1, -1);
    addSaberFoot(staticChassis, 0.546, pedZMax - 0.038, +1, +1);
    addSaberFoot(staticChassis, 0.096, pedZMin + 0.038, -1, -1);
    addSaberFoot(staticChassis, 0.096, pedZMax - 0.038, -1, +1);

    // 2b. Horizontal Brushed Champagne-Brass Plinth Collar framing the curved-front pedestal base (Y = 0.098..0.110)
    const plinthCollarGeo = createCurvedFrontExtrusion(pedD, pedW, pedFrontR, 0.012, 0.0012);
    addMesh(staticChassis, plinthCollarGeo, brassMat, pedXMid, 0.104, pedZMid);
    // Crisp dark-bronze shadow reveal atop the plinth collar (Y = 0.110..0.114)
    const plinthRevealGeo = createCurvedFrontExtrusion(pedD - 0.008, pedW - 0.008, pedFrontR - 0.004, 0.004, 0);
    addMesh(staticChassis, plinthRevealGeo, bronzeMat, pedXMid, 0.112, pedZMid);

    // Top walnut cap & slim champagne-brass top reveal under desktop (Y = 0.708..0.722)
    const pedTopCapGeo = createCurvedFrontExtrusion(pedD - 0.002, pedW - 0.002, pedFrontR - 0.001, 0.008, 0.001);
    addMesh(staticChassis, pedTopCapGeo, walnutFrameMat, pedXMid, 0.712, pedZMid, {
      woodAxis: 'horizontalX',
      woodUv: [spec.woodSeed + 0.3, 0.14],
    });
    const pedTopBrassGeo = createCurvedFrontExtrusion(pedD - 0.006, pedW - 0.006, pedFrontR - 0.003, 0.0045, 0.0006);
    addMesh(staticChassis, pedTopBrassGeo, brassMat, pedXMid, 0.7185, pedZMid);

    // 2c. Hollow Pedestal Carcass Walls (so interactive drawers slide inside a real walnut cabinet)
    const bodyY0 = 0.114;
    const bodyY1 = 0.708;
    const bodyH = bodyY1 - bodyY0; // 0.594 m
    const bodyYC = (bodyY0 + bodyY1) * 0.5;

    // Bottom structural floor deck of pedestal
    const pedBottomDeck = createCurvedFrontExtrusion(pedD - 0.006, pedW - 0.006, pedFrontR - 0.003, 0.010, 0);
    addMesh(staticChassis, pedBottomDeck, walnutInteriorMat, pedXMid, 0.117, pedZMid, {
      woodAxis: 'horizontalX',
      woodUv: [spec.woodSeed, 0.18],
    });
    // Rear solid back wall (X = 0.055..0.075)
    addBox(staticChassis, walnutFrameMat, 0.065, bodyYC, pedZMid, 0.020, bodyH, pedW - 0.012, {
      woodAxis: 'vertical',
      woodUv: [spec.woodSeed + 0.12, 0.05],
    });
    // Inner knee-facing left cheek wall (Z_local = +0.240..+0.268, X = 0.058..0.568)
    addRBox(staticChassis, walnutFrameMat, 0.313, bodyYC, pedZMin + 0.014, 0.510, bodyH, 0.028, 0.0025, 2, {
      woodAxis: 'vertical',
      woodUv: [spec.woodSeed + 0.21, 0.19],
    });
    // Outer right cheek structural backing behind the 3D vertical flutes (Z_local = +0.527..+0.547, X = 0.058..0.568)
    addBox(staticChassis, walnutFrameMat, 0.313, bodyYC, pedZMax - 0.018, 0.510, bodyH, 0.020, {
      woodAxis: 'vertical',
      woodUv: [spec.woodSeed + 0.33, 0.09],
    });
    // Dark-bronze horizontal drawer divider reveal (Y = 0.415..0.425) + interior telescopic slide rails
    addBox(staticChassis, bronzeMat, 0.568, 0.420, pedZMid, 0.028, 0.009, 0.252);
    for (const ry of [0.220, 0.520]) {
      for (const rz of [pedZMin + 0.031, pedZMax - 0.031]) {
        addBox(staticChassis, bronzeMat, 0.335, ry, rz, 0.456, 0.016, 0.006);
      }
    }

    // 2d. Real 3D Vertical Fluted Walnut Tambour Reeds wrapping the outer right side + BOTH curved front bullnose cheeks!
    const reedR = 0.0072;
    const reedH = bodyH - 0.002;
    // Outer right wall reeds (Z_local = pedZMax - reedR = +0.5478, X = 0.064..0.568)
    const nSideReeds = 33;
    for (let r = 0; r < nSideReeds; r++) {
      const rx = 0.064 + (r / (nSideReeds - 1)) * (0.568 - 0.064);
      addCyl(staticChassis, walnutReedMat, rx, bodyYC, pedZMax - reedR, reedR, reedR, reedH, 10, {
        woodAxis: 'vertical',
        woodUv: [spec.woodSeed + r * 0.07, r * 0.03],
      });
    }
    // Curved front-right & front-left bullnose cheek reeds (cleanly framing drawer opening Z ∈ [0.277, 0.518])
    const arcCenterX = pedXMax - pedFrontR; // 0.569
    const arcRadius = pedFrontR - reedR; // 0.0188
    const nCornerReeds = 4;
    for (let c = 1; c <= nCornerReeds; c++) {
      const theta = (c / nCornerReeds) * (Math.PI * 0.44);
      const cx = arcCenterX + Math.sin(theta) * arcRadius;
      const czRight = pedZMax - pedFrontR + Math.cos(theta) * arcRadius;
      addCyl(staticChassis, walnutReedMat, cx, bodyYC, czRight, reedR, reedR, reedH, 10, {
        woodAxis: 'vertical',
        woodUv: [spec.woodSeed + 0.5 + c * 0.08, c * 0.04],
      });
      // Mirror on curved front-left bullnose cheek
      const czLeft = pedZMin + pedFrontR - Math.cos(theta) * arcRadius;
      addCyl(staticChassis, walnutReedMat, cx, bodyYC, czLeft, reedR, reedR, reedH, 10, {
        woodAxis: 'vertical',
        woodUv: [spec.woodSeed + 0.7 + c * 0.08, c * 0.04],
      });
    }
    // Opaque walnut corner backing columns tucked behind the curved reeds (strictly outside drawer opening Z ∈ [0.274, 0.521])
    addCyl(staticChassis, walnutFrameMat, 0.573, bodyYC, pedZMax - 0.019, 0.013, 0.013, reedH, 12, {
      woodAxis: 'vertical',
      woodUv: [spec.woodSeed + 0.2, 0.1],
    });
    addCyl(staticChassis, walnutFrameMat, 0.573, bodyYC, pedZMin + 0.019, 0.013, 0.013, reedH, 12, {
      woodAxis: 'vertical',
      woodUv: [spec.woodSeed + 0.3, 0.1],
    });

    // Subtle vertical brass hairline accent trim along the inner knee-side walnut panel
    addRBox(staticChassis, brassMat, 0.315, bodyYC, pedZMin + 0.0005, 0.003, bodyH - 0.06, 0.002, 0.0005, 1);

    // =========================================================================
    // 3. LEFT-SIDE SCULPTED ROYAL FLUTED TWIN-COLUMN LEG FRAME
    //    Z_local = -0.515 m, X ∈ [0.085, 0.565], Y ∈ [0.000, 0.722]
    // =========================================================================
    const legZ = -0.515;
    const frontLegX = 0.540;
    const rearLegX = 0.110;
    addFlutedColumnLeg(staticChassis, frontLegX, legZ, spec.woodSeed + 0.11);
    addFlutedColumnLeg(staticChassis, rearLegX, legZ, spec.woodSeed + 0.43);

    // Upper left side walnut apron beam tying the front & rear leg capitals cleanly under desktop (Y = 0.654..0.718)
    addRBox(staticChassis, walnutFrameMat, 0.325, 0.686, legZ, 0.430, 0.064, 0.032, 0.0025, 2, {
      woodAxis: 'horizontalX',
      woodUv: [spec.woodSeed + 0.22, 0.08],
    });
    // Hairline champagne-brass inlay strip on outer (-Z) face of the left side apron beam
    addRBox(staticChassis, brassBrightMat, 0.325, 0.686, legZ - 0.0165, 0.370, 0.0032, 0.002, 0.0006, 1);
    // Lower brass beading trim along bottom edge of side apron
    addRBox(staticChassis, brassMat, 0.325, 0.653, legZ, 0.410, 0.0035, 0.034, 0.0008, 1);

    // Sculpted Arched Brushed Champagne-Brass & Walnut H-Stretcher Tie Bar (Y = 0.145 m -> apex 0.172 m)
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(rearLegX, 0.145, legZ),
      new THREE.Vector3(0.215, 0.162, legZ),
      new THREE.Vector3(0.325, 0.172, legZ),
      new THREE.Vector3(0.435, 0.162, legZ),
      new THREE.Vector3(frontLegX, 0.145, legZ),
    ]);
    // Walnut arched spine
    addMesh(staticChassis, new THREE.TubeGeometry(archCurve, 24, 0.0105, 12, false), walnutFrameMat, 0, 0, 0, {
      woodAxis: 'horizontalX',
      woodUv: [spec.woodSeed + 0.5, 0.2],
    });
    // Upper & lower gleaming brushed-brass filigree arch rails hugging the walnut stretcher
    const upperArchCurve = new THREE.CatmullRomCurve3(
      archCurve.points.map((pt) => new THREE.Vector3(pt.x, pt.y + 0.0115, pt.z))
    );
    const lowerArchCurve = new THREE.CatmullRomCurve3(
      archCurve.points.map((pt) => new THREE.Vector3(pt.x, pt.y - 0.0115, pt.z))
    );
    addMesh(staticChassis, new THREE.TubeGeometry(upperArchCurve, 24, 0.0028, 10, false), brassBrightMat);
    addMesh(staticChassis, new THREE.TubeGeometry(lowerArchCurve, 24, 0.0028, 10, false), brassBrightMat);

    // Turned Brass Central Medallion crowning the stretcher arch apex (X = 0.325, Y = 0.172, Z = -0.515)
    addCyl(staticChassis, brassMat, 0.325, 0.172, legZ, 0.023, 0.023, 0.026, 20, { rx: Math.PI / 2 });
    const haloGeo = new THREE.TorusGeometry(0.024, 0.0032, 10, 24);
    addMesh(staticChassis, haloGeo, brassBrightMat, 0.325, 0.172, legZ - 0.0115);
    addMesh(staticChassis, haloGeo, brassBrightMat, 0.325, 0.172, legZ + 0.0115);
    addMesh(staticChassis, new THREE.SphereGeometry(0.0085, 14, 10), brassBrightMat, 0.325, 0.172, legZ - 0.013);
    addMesh(staticChassis, new THREE.SphereGeometry(0.0085, 14, 10), brassBrightMat, 0.325, 0.172, legZ + 0.013);

    // Slim rear horizontal brushed-brass structural tie-rod connecting rear left leg to rear-left pedestal leg
    // (positioned far back at X = 0.103, Y = 0.145 so knee space X > 0.15 m is 100% open!)
    const rearTieZ0 = legZ;
    const rearTieZ1 = pedZMin + 0.038;
    const rearTieLen = rearTieZ1 - rearTieZ0;
    addCyl(staticChassis, brassMat, 0.103, 0.145, (rearTieZ0 + rearTieZ1) * 0.5, 0.0068, 0.0068, rearTieLen, 14, {
      rx: Math.PI / 2,
    });
    // Subtle decorative brass center ring collar on rear tie bar
    addCyl(staticChassis, brassBrightMat, 0.103, 0.145, -0.130, 0.0105, 0.0105, 0.018, 16, { rx: Math.PI / 2 });

    // =========================================================================
    // 4. SLIM UNDER-DESK WALNUT MODESTY APRON (Y = 0.648..0.722 m, X ∈ [0.085, 0.585])
    //    Frames the generous knee space (Y = 0.000..0.648, clear width 0.731 m >= 0.720 m)
    // =========================================================================
    const apronY0 = 0.648;
    const apronY1 = 0.722;
    const apronH = apronY1 - apronY0; // 0.074 m
    const apronYC = (apronY0 + apronY1) * 0.5; // 0.685 m

    // Rear modesty rail spanning between rear left leg and pedestal (X = 0.085..0.107, Z ∈ [-0.495, +0.245])
    addRBox(staticChassis, walnutFrameMat, 0.096, apronYC, -0.125, 0.022, apronH, 0.740, 0.002, 2, {
      woodAxis: 'horizontalZ',
      woodUv: [spec.woodSeed + 0.31, 0.24],
    });
    // Slim bottom champagne-brass trim bead under rear modesty rail
    addBox(staticChassis, brassMat, 0.096, apronY0 + 0.002, -0.125, 0.024, 0.004, 0.736);

    // Left & right inner drawer-bay cheeks + slim bottom dust shelf (Y = 0.648..0.653)
    addBox(staticChassis, walnutFrameMat, 0.340, apronYC, -0.486, 0.470, apronH, 0.016, {
      woodAxis: 'horizontalX',
      woodUv: [spec.woodSeed + 0.14, 0.06],
    });
    addBox(staticChassis, walnutFrameMat, 0.340, apronYC, 0.229, 0.470, apronH, 0.016, {
      woodAxis: 'horizontalX',
      woodUv: [spec.woodSeed + 0.24, 0.16],
    });
    // Slim horizontal dust-panel soffit capping the top of the knee-zone cleanly at Y = 0.648..0.653
    addBox(staticChassis, walnutFrameMat, 0.340, apronY0 + 0.0025, -0.130, 0.470, 0.005, 0.706, {
      woodAxis: 'horizontalZ',
      woodUv: [spec.woodSeed + 0.17, 0.21],
    });
    // Recessed dark-bronze front lip trim beneath the center pencil drawer
    addBox(staticChassis, bronzeMat, 0.576, apronY0 + 0.0025, -0.130, 0.016, 0.005, 0.702);

    // Merge all static chassis parts by material for optimal GPU draw calls!
    batchGroup(staticChassis);

    // =========================================================================
    // 5. THREE INTERACTIVE SLIDE-OUT DRAWERS PER DESK (9 DRAWERS TOTAL)
    // =========================================================================
    const deskDrawers = [];

    // 5A. CENTER UNDER-DESK INTERACTIVE PENCIL DRAWER
    //     Z_local ∈ [-0.475, +0.215] (width 0.690 m, center -0.130), Y = 0.654..0.718 m (height 0.064)
    //     Slides +0.22 m along +X when clicked!
    const pencilDrawer = mkGroup(deskGroup, 0, 0, 0);
    pencilDrawer.name = `Desk${i + 1}_CenterPencilDrawer`;
    const pZ = -0.130;
    const pW = 0.690;
    const pH = 0.064;
    const pY = 0.686;
    const pFrontX = 0.573; // Front face sits at X = 0.584 (tucked cleanly under desktop front 0.622)
    const pFrontT = 0.022;
    const pBoxD = 0.420;
    const pBoxW = pW - 0.026;
    const pBoxX = pFrontX - pFrontT * 0.5 - pBoxD * 0.5;

    // Smooth mitered beveled dark-walnut drawer front + hairline brass inlay frame + knurled brass bar pull
    addRBox(pencilDrawer, walnutFrameMat, pFrontX, pY, pZ, pFrontT, pH, pW, 0.003, 2, {
      woodAxis: 'horizontalZ',
      woodUv: [spec.woodSeed + 0.45, 0.13],
    });
    addBrassDrawerInlayFrame(pencilDrawer, pFrontX + pFrontT * 0.5, pY, pZ, pH, pW, 0.011, 0.0028);
    addKnurledBarPull(pencilDrawer, pFrontX + pFrontT * 0.5, pY, pZ);

    // Solid walnut drawer box (floor, left/right sides, rear panel)
    const pFloorY = pY - pH * 0.5 + 0.006;
    const pSideH = 0.048;
    const pSideY = pFloorY + pSideH * 0.5 + 0.002;
    addBox(pencilDrawer, walnutInteriorMat, pBoxX, pFloorY, pZ, pBoxD, 0.008, pBoxW, {
      woodAxis: 'horizontalZ',
      woodUv: [spec.woodSeed, 0.2],
    });
    addBox(pencilDrawer, walnutInteriorMat, pBoxX, pSideY, pZ - pBoxW * 0.5 + 0.007, pBoxD, pSideH, 0.014, {
      woodAxis: 'horizontalX',
      woodUv: [spec.woodSeed + 0.1, 0.3],
    });
    addBox(pencilDrawer, walnutInteriorMat, pBoxX, pSideY, pZ + pBoxW * 0.5 - 0.007, pBoxD, pSideH, 0.014, {
      woodAxis: 'horizontalX',
      woodUv: [spec.woodSeed + 0.2, 0.3],
    });
    addBox(pencilDrawer, walnutInteriorMat, pBoxX - pBoxD * 0.5 + 0.007, pSideY, pZ, 0.014, pSideH, pBoxW - 0.028, {
      woodAxis: 'horizontalZ',
      woodUv: [spec.woodSeed + 0.3, 0.2],
    });

    // Camel-suede divided stationery tray interior!
    const trayPadY = pFloorY + 0.006;
    const trayH = 0.026;
    const trayWallY = trayPadY + trayH * 0.5;
    addRBox(pencilDrawer, suedeLiningMat, pBoxX + 0.006, trayPadY, pZ, pBoxD - 0.026, 0.004, pBoxW - 0.030, 0.001, 1);

    // Two primary suede-wrapped vertical dividers splitting drawer into:
    // Left fountain-pen bay, Center sketchbook bay, Right accessory compartments
    for (const divZ of [pZ - 0.125, pZ + 0.135]) {
      addRBox(pencilDrawer, suedeDividerMat, pBoxX + 0.006, trayWallY, divZ, pBoxD - 0.032, trayH, 0.009, 0.0015, 1);
      addRBox(pencilDrawer, brassBrightMat, pBoxX + 0.006, trayPadY + trayH + 0.001, divZ, pBoxD - 0.036, 0.0022, 0.005, 0.0005, 1);
    }
    // Cross-divider in right accessory zone (front clips tray & rear compass/eraser tray)
    const rightZoneCenterZ = pZ + 0.228;
    const rightZoneW = 0.165;
    addRBox(pencilDrawer, suedeDividerMat, pBoxX + 0.015, trayWallY, rightZoneCenterZ, 0.009, trayH, rightZoneW, 0.0015, 1);
    addRBox(pencilDrawer, brassBrightMat, pBoxX + 0.015, trayPadY + trayH + 0.001, rightZoneCenterZ, 0.005, 0.0022, rightZoneW - 0.006, 0.0005, 1);
    // Scalloped pen-rest ribs in the left stationery trough
    for (const rx of [pBoxX + 0.115, pBoxX - 0.065]) {
      addRBox(pencilDrawer, suedeDividerMat, rx, trayPadY + 0.006, pZ - 0.225, 0.010, 0.009, 0.158, 0.003, 1);
    }

    batchGroup(pencilDrawer);
    pencilDrawer.userData = {
      isStudyDeskDrawer: true,
      deskIndex: i,
      drawerType: 'pencil',
      open: false,
      progress: 0,
      slideDist: 0.22,
      baseX: 0,
    };
    deskDrawers.push(pencilDrawer);
    drawers.push(pencilDrawer);

    // 5B & 5C. TWO INTERACTIVE PEDESTAL DRAWERS (Upper Utility & Lower Deep File/Book Drawer)
    //          Slide +0.26 m along +X when clicked!
    const pedDrawerSpecs = [
      {
        type: 'upper',
        name: `Desk${i + 1}_PedestalUpperDrawer`,
        yMin: 0.425,
        yMax: 0.705, // height 0.280 m
        isUpper: true,
      },
      {
        type: 'lower',
        name: `Desk${i + 1}_PedestalLowerDrawer`,
        yMin: 0.118,
        yMax: 0.415, // height 0.297 m
        isUpper: false,
      },
    ];

    for (const dSpec of pedDrawerSpecs) {
      const drw = mkGroup(deskGroup, 0, 0, 0);
      drw.name = dSpec.name;
      const dH = dSpec.yMax - dSpec.yMin;
      const dY = (dSpec.yMin + dSpec.yMax) * 0.5;
      const dW = 0.241; // Clean 5 mm shadow reveal inside the curved fluted cheeks (Z ∈ [0.277, 0.518])
      const dFrontT = 0.022;
      const dFrontX = 0.581; // Front face at X = 0.592 (flush with curved bullnose cheek apex!)
      const dBoxD = 0.460;
      const dBoxW = 0.232;
      const dBoxX = dFrontX - dFrontT * 0.5 - dBoxD * 0.5;

      // Beveled walnut drawer front frame
      addRBox(drw, walnutFrameMat, dFrontX, dY, pedZMid, dFrontT, dH, dW, 0.0035, 2, {
        woodAxis: 'vertical',
        woodUv: [spec.woodSeed + (dSpec.isUpper ? 0.19 : 0.61), 0.12],
      });

      // Vertical fluted walnut center panel reeds inset on drawer front
      const flutePanelH = dH - 0.036;
      const flutePanelW = dW - 0.036;
      const nFrontReeds = 13;
      const frontReedR = 0.0068;
      for (let f = 0; f < nFrontReeds; f++) {
        const fz = pedZMid - flutePanelW * 0.5 + 0.008 + (f / (nFrontReeds - 1)) * (flutePanelW - 0.016);
        addCyl(drw, walnutReedMat, dFrontX + dFrontT * 0.5 - 0.0032, dY, fz, frontReedR, frontReedR, flutePanelH, 8, {
          woodAxis: 'vertical',
          woodUv: [spec.woodSeed + f * 0.06, dSpec.isUpper ? 0.1 : 0.4],
        });
      }

      // Mitered champagne-brass hairline inset trim frame surrounding the fluted center panel
      addBrassDrawerInlayFrame(drw, dFrontX + dFrontT * 0.5, dY, pedZMid, dH, dW, 0.015, 0.0034);

      // Sculpted Royal Brass Ring-Pull + Escutcheon
      addRoyalRingPull(drw, dFrontX + dFrontT * 0.5 + 0.0022, dY + dH * 0.06, pedZMid);

      // Solid walnut drawer box (floor, sides, back)
      const boxFloorY = dSpec.yMin + 0.018;
      const boxSideH = dSpec.isUpper ? 0.195 : 0.225;
      const boxSideY = boxFloorY + boxSideH * 0.5 + 0.004;
      addBox(drw, walnutInteriorMat, dBoxX, boxFloorY, pedZMid, dBoxD, 0.012, dBoxW, {
        woodAxis: 'horizontalX',
        woodUv: [spec.woodSeed, 0.25],
      });
      addBox(drw, walnutInteriorMat, dBoxX, boxSideY, pedZMid - dBoxW * 0.5 + 0.007, dBoxD, boxSideH, 0.014, {
        woodAxis: 'horizontalX',
        woodUv: [spec.woodSeed + 0.15, 0.1],
      });
      addBox(drw, walnutInteriorMat, dBoxX, boxSideY, pedZMid + dBoxW * 0.5 - 0.007, dBoxD, boxSideH, 0.014, {
        woodAxis: 'horizontalX',
        woodUv: [spec.woodSeed + 0.35, 0.1],
      });
      addBox(drw, walnutInteriorMat, dBoxX - dBoxD * 0.5 + 0.007, boxSideY, pedZMid, 0.014, boxSideH, dBoxW - 0.028, {
        woodAxis: 'vertical',
        woodUv: [spec.woodSeed + 0.25, 0.2],
      });

      // Warm camel-suede lined interior tray!
      const suedeFloorY = boxFloorY + 0.008;
      addRBox(drw, suedeLiningMat, dBoxX + 0.004, suedeFloorY, pedZMid, dBoxD - 0.024, 0.005, dBoxW - 0.030, 0.001, 1);

      if (dSpec.isUpper) {
        // Upper utility drawer: plush camel-suede organizer divider + brass top capping strips
        const divH = 0.042;
        addRBox(drw, suedeDividerMat, dBoxX + 0.055, suedeFloorY + divH * 0.5, pedZMid, 0.009, divH, dBoxW - 0.032, 0.0015, 1);
        addRBox(drw, brassBrightMat, dBoxX + 0.055, suedeFloorY + divH + 0.001, pedZMid, 0.005, 0.0024, dBoxW - 0.036, 0.0005, 1);
        // Front small-items split
        addRBox(drw, suedeDividerMat, dBoxX + 0.135, suedeFloorY + divH * 0.45, pedZMid, 0.150, divH * 0.9, 0.008, 0.0015, 1);
      } else {
        // Lower deep file/book drawer: camel-suede lined base + twin gleaming brass folio rail bars
        for (const rz of [pedZMid - dBoxW * 0.5 + 0.018, pedZMid + dBoxW * 0.5 - 0.018]) {
          addCyl(drw, brassBrightMat, dBoxX + 0.005, boxFloorY + boxSideH - 0.018, rz, 0.0032, 0.0032, dBoxD - 0.026, 10, {
            rz: Math.PI / 2,
          });
        }
        // Subtle camel-suede rear bookend divider
        addRBox(drw, suedeDividerMat, dBoxX - 0.040, suedeFloorY + 0.055, pedZMid, 0.010, 0.110, dBoxW - 0.034, 0.002, 1);
      }

      batchGroup(drw);
      drw.userData = {
        isStudyDeskDrawer: true,
        deskIndex: i,
        drawerType: dSpec.type,
        open: false,
        progress: 0,
        slideDist: 0.26,
        baseX: 0,
      };
      deskDrawers.push(drw);
      drawers.push(drw);
    }

    desks.push({
      index: i,
      id: spec.id,
      label: spec.label,
      centerZ: spec.centerZ,
      zMin: spec.centerZ - DESK_W * 0.5,
      zMax: spec.centerZ + DESK_W * 0.5,
      xMin: X_MIN,
      xMax: X_MAX,
      blotterColor: spec.blotterHex,
      group: deskGroup,
      drawers: deskDrawers,
    });
  }

  function findDrawer(hitMesh) {
    let cur = hitMesh;
    while (cur && cur !== group) {
      if (cur.userData?.isStudyDeskDrawer) return cur;
      cur = cur.parent;
    }
    return null;
  }

  function interact(hitMesh) {
    const drw = findDrawer(hitMesh);
    if (!drw) return false;
    drw.userData.open = !drw.userData.open;
    return true;
  }

  function closeAll() {
    for (const drw of drawers) {
      drw.userData.open = false;
    }
  }

  function update(dt) {
    const safeDt = Math.min(Math.max(dt || 0, 0), 0.1);
    let moving = false;
    const dampSpeed = 5.4;

    for (const drw of drawers) {
      const target = drw.userData.open ? 1 : 0;
      const diff = target - drw.userData.progress;
      if (Math.abs(diff) > 0.0008) {
        drw.userData.progress += diff * Math.min(1, safeDt * dampSpeed);
        moving = true;
      } else {
        drw.userData.progress = target;
      }
      const p = drw.userData.progress;
      const eased = p * p * (3 - 2 * p);
      drw.position.x = drw.userData.baseX + eased * drw.userData.slideDist;
    }

    return moving;
  }

  return {
    group,
    desks,
    drawers,
    interact,
    update,
    closeAll,
    DESK_TOP_Y,
    DESK_CENTERS: [...DESK_CENTERS],
  };
}
