import * as THREE from 'three';

// =========================================================================
// SCULPTURAL 3D MULTI-LAYERED GYPSUM WAVE FALSE CEILING (NO CHANDELIER)
// Exact bedroom footprint: X ∈ [0.00, 4.50], Z ∈ [0.00, 6.10]
// True 3D physical overlapping gypsum topography (Y = 3.22 .. 3.53 m):
//   - Layer A (Y=3.22): West soffit with smooth frameless elongated teardrop
//                       recessed cove cutout + hidden 360° undercut LED pocket
//   - Layer B (Y=3.33): 1st cascading brass-edged sweeping S-wave (+11 cm)
//   - Layer C (Y=3.43): 2nd cascading brass-edged sweeping S-wave (+10 cm)
//   - Layer D (Y=3.25): Far-East brass-edged sweeping wave framing Onyx wall
//   - Upper Ceiling (Y=3.53): Smooth matte plaster inside teardrop & East cove
//   - Exact SDF-baked velvety 2700K indirect cove bounce + live dimming
// =========================================================================

const Z_MIN = 0.46; // Meets North window curtain pelmet cleanly
const Z_MAX = 5.84; // Clean South crown border
const Z_SPAN = Z_MAX - Z_MIN;
const SAMPLES = 140;

// Graceful non-parallel sweeping S-wave curves (t ∈ [0, 1] -> Z ∈ [Z_MIN, Z_MAX])
function xWave1(t) {
  return 1.88 + 0.42 * Math.sin(Math.PI * 2 * t - 0.18) - 0.08 * Math.cos(Math.PI * t);
}
function xWave2(t) {
  return 2.58 + 0.44 * Math.sin(Math.PI * 2 * t + 0.08) - 0.05 * Math.cos(Math.PI * t);
}
function xWave3(t) {
  return 3.30 + 0.42 * Math.sin(Math.PI * 2 * t + 0.34) + 0.04 * Math.cos(Math.PI * t);
}
function xWave4(t) {
  // Sweeping East wave soffit edge (stays cleanly West of bedside pendants at X=4.096)
  return 3.86 + 0.22 * Math.sin(Math.PI * 2 * t + 0.72) - 0.06 * Math.cos(Math.PI * t);
}

function zAt(t) {
  return Z_MIN + t * Z_SPAN;
}

// Smooth closed elongated teardrop/pear cutout inside the West soffit (Layer A).
// Points ordered COUNTER-CLOCKWISE in world (X, Z) so right-hand outward normal points OUT of the hole.
function sampleTeardropPoints(n = 160) {
  const ctrl = [
    [0.98, 0.94],  // North apex
    [1.46, 1.12],  // NE rounded shoulder
    [1.76, 1.64],  // Wide East lobe belly
    [1.70, 2.26],  // Mid-East swell
    [1.38, 2.88],  // Graceful waist hugging xWave1
    [1.08, 3.60],  // Narrowing lower-East curve
    [1.04, 4.38],  // Lower-East curve
    [1.08, 5.02],  // South tail East turn
    [0.82, 5.26],  // Rounded South tail tip
    [0.54, 5.02],  // South tail West turn
    [0.45, 4.20],  // Smooth West flank
    [0.44, 3.10],  // Mid-West flank
    [0.44, 2.00],  // Upper-West flank
    [0.54, 1.22],  // NW rounded shoulder
  ].map(([x, z]) => new THREE.Vector3(x, 0, z));

  const closedSpline = new THREE.CatmullRomCurve3(ctrl, true, 'centripetal', 0.5);
  return closedSpline.getSpacedPoints(n).slice(0, -1).map(v => new THREE.Vector2(v.x, v.z));
}

// Compute signed area of a closed 2D polygon in (x, z) to guarantee true outward normals
function polygonSignedArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a * 0.5;
}

// Compute smooth outward unit normal at index i of a closed 2D polygon
function closedOutwardNormal(pts, i, ccwSign) {
  const n = pts.length;
  const prev = pts[(i - 1 + n) % n];
  const next = pts[(i + 1) % n];
  const tx = next.x - prev.x;
  const tz = next.y - prev.y;
  const len = Math.hypot(tx, tz) || 1;
  // For CCW polygon (ccwSign > 0), outward normal is (+tz, -tx)
  return new THREE.Vector2((tz / len) * ccwSign, (-tx / len) * ccwSign);
}

// Exact distance from point (x, z) to a polyline of Vector2 points
function distToPolyline(x, z, pts, closed = false) {
  let minD2 = Infinity;
  const count = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < count; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const abx = b.x - a.x;
    const abz = b.y - a.y;
    const len2 = abx * abx + abz * abz;
    let t = len2 > 1e-9 ? ((x - a.x) * abx + (z - a.y) * abz) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    const dx = x - (a.x + t * abx);
    const dz = z - (a.y + t * abz);
    const d2 = dx * dx + dz * dz;
    if (d2 < minD2) minD2 = d2;
  }
  return Math.sqrt(minD2);
}

// High-resolution SDF-baked matte warm-ivory plaster albedo + golden cove bounce
function createWaveBounceTexture(glowSources, aoSources = []) {
  const W = 448;
  const H = 608;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(W, H);
  const data = img.data;

  let seed = 918273;
  const noise = () => {
    seed = (seed * 16807) % 2147483647;
    return ((seed - 1) / 2147483646) - 0.5;
  };

  for (let py = 0; py < H; py++) {
    const z = (py / (H - 1)) * 6.10;
    for (let px = 0; px < W; px++) {
      const x = (px / (W - 1)) * 4.50;

      let energy = 0;
      for (const src of glowSources) {
        const d = distToPolyline(x, z, src.pts, src.closed);
        const core = Math.exp(-d / (src.spread * 0.25)) * 0.78;
        const halo = Math.exp(-d / src.spread) * 0.52;
        energy += (core + halo) * src.strength;
      }
      energy = Math.min(1.4, energy);

      let ao = 1.0;
      for (const src of aoSources) {
        const d = distToPolyline(x, z, src.pts, src.closed);
        ao *= 1.0 - src.strength * Math.exp(-d / src.spread);
      }

      // Velvety warm-ivory matte plaster (#e5dcd0 -> luminous warm champagne-gold in coves)
      const n = noise() * 2.8;
      const r = Math.min(255, Math.max(0, (228 + energy * 48) * ao + n));
      const g = Math.min(255, Math.max(0, (219 + energy * 24) * ao + n));
      const b = Math.min(255, Math.max(0, (206 - energy * 18) * ao + n));

      const idx = (py * W + px) * 4;
      data[idx]     = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Matching warm 2700K golden emissive map (strictly zero away from cove pockets!)
function createWaveEmissiveTexture(glowSources) {
  const W = 448;
  const H = 608;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(W, H);
  const data = img.data;

  for (let py = 0; py < H; py++) {
    const z = (py / (H - 1)) * 6.10;
    for (let px = 0; px < W; px++) {
      const x = (px / (W - 1)) * 4.50;
      let energy = 0;
      for (const src of glowSources) {
        const d = distToPolyline(x, z, src.pts, src.closed);
        const core = Math.exp(-d / (src.spread * 0.22)) * 0.88;
        const halo = Math.exp(-d / (src.spread * 0.86)) * 0.44;
        energy += (core + halo) * src.strength;
      }
      energy = Math.min(1.0, energy);

      const idx = (py * W + px) * 4;
      data[idx]     = Math.round(255 * Math.pow(energy, 0.80));
      data[idx + 1] = Math.round(200 * Math.pow(energy, 0.96));
      data[idx + 2] = Math.round(118 * Math.pow(energy, 1.20));
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Extrude a 2D world-(X,Z) Shape into a 3D horizontal gypsum ceiling slab
// sitting from yBottom to yBottom + thickness, with world-aligned UVs!
function makeWorldCeilingSlab(shape, yBottom, thickness, bevel = 0.005) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.004, thickness - bevel * 2),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 52,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, yBottom + bevel, 0);

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uv.setXY(i, x / 4.50, 1.0 - z / 6.10);
  }
  geo.computeVertexNormals();
  return geo;
}

// Build a continuous 3D brushed antique-brass metallic curved edge inlay strip
// hugging the exact vertical front lip of a sweeping S-wave curve.
function makeCurvedBrassEdge(pts, yBottom, height, thickness, outwardSign = 1) {
  const n = pts.length;
  const positions = [];
  const uvs = [];
  const indices = [];

  const h = height;
  const t = thickness;
  const profile = [
    [-0.003, -0.002],
    [ t * 0.84, -0.002],
    [ t,      0.002],
    [ t,      h - 0.002],
    [ t * 0.84, h],
    [-0.003,  h],
    [-0.003, -0.002],
  ];
  const m = profile.length;

  let arcLen = 0;
  for (let i = 0; i < n; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const curr = pts[i];
    const next = pts[Math.min(n - 1, i + 1)];
    if (i > 0) arcLen += curr.distanceTo(prev);

    const tx = next.x - prev.x;
    const tz = next.y - prev.y;
    const len = Math.hypot(tx, tz) || 1;
    const nx = (tz / len) * outwardSign;
    const nz = (-tx / len) * outwardSign;

    for (let j = 0; j < m; j++) {
      const [offN, offY] = profile[j];
      positions.push(curr.x + nx * offN, yBottom + offY, curr.y + nz * offN);
      uvs.push(arcLen * 2.5, j / (m - 1));
    }
  }

  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < m - 1; j++) {
      const a = i * m + j;
      const b = a + 1;
      const c = (i + 1) * m + j;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Build a continuous glowing warm 2700K LED cove tube tucked invisibly inside a curved undercut pocket
function makeCurvedCoveLed(pts, yPos, offsetDir, normalSign = -1, closed = false, radius = 0.011) {
  const n = pts.length;
  const ccwSign = closed ? (polygonSignedArea(pts) >= 0 ? 1 : -1) : 1;
  const curvePts = [];
  for (let i = 0; i < n; i++) {
    let nx, nz;
    if (closed) {
      const norm = closedOutwardNormal(pts, i, ccwSign);
      nx = norm.x * normalSign;
      nz = norm.y * normalSign;
    } else {
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(n - 1, i + 1)];
      const tx = next.x - prev.x;
      const tz = next.y - prev.y;
      const len = Math.hypot(tx, tz) || 1;
      nx = (tz / len) * normalSign;
      nz = (-tx / len) * normalSign;
    }
    const curr = pts[i];
    curvePts.push(new THREE.Vector3(curr.x + nx * offsetDir, yPos, curr.y + nz * offsetDir));
  }
  const curve = new THREE.CatmullRomCurve3(curvePts, closed, 'centripetal', 0.5);
  return new THREE.TubeGeometry(curve, closed ? 160 : 120, radius, 8, closed);
}

// Build a clean vertical cylindrical wall along a closed 2D curve from yBot to yTop
function makeClosedVerticalWall(pts, yBot, yTop) {
  const n = pts.length;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= n; i++) {
    const p = pts[i % n];
    positions.push(p.x, yBot, p.y);
    uvs.push(p.x / 4.50, 1.0 - p.y / 6.10);
    positions.push(p.x, yTop, p.y);
    uvs.push(p.x / 4.50, 1.0 - p.y / 6.10);
  }
  for (let i = 0; i < n; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    // Double-sided wall indices
    indices.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createPinpointGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0.0, 'rgba(255, 248, 228, 1.0)');
  g.addColorStop(0.30, 'rgba(255, 232, 184, 0.85)');
  g.addColorStop(0.65, 'rgba(255, 210, 140, 0.25)');
  g.addColorStop(1.0, 'rgba(255, 200, 125, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWaveStripShape(leftFn, rightFn, z0 = Z_MIN, z1 = Z_MAX) {
  const shape = new THREE.Shape();
  for (let i = 0; i <= SAMPLES; i++) {
    const t = i / SAMPLES;
    const z = z0 + t * (z1 - z0);
    const x = leftFn(t);
    if (i === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  }
  for (let i = SAMPLES; i >= 0; i--) {
    const t = i / SAMPLES;
    const z = z0 + t * (z1 - z0);
    const x = rightFn(t);
    shape.lineTo(x, -z);
  }
  shape.closePath();
  return shape;
}

// Install the complete chandelier-free 3D Sculptural Multi-Layered Wave False Ceiling
export function installCustomBedroomCeiling(ceilingGroup, mats, addBox, addDownlight, addCircuitLight) {
  const root = new THREE.Group();
  root.name = 'SculpturalWaveCeiling';
  ceilingGroup.add(root);

  const plaster = mats.ceilingPlasterMat;
  const trim = mats.warmTaupeTrimMat;

  // Sample all 4 sweeping S-waves + smooth closed teardrop curve
  const wave1Pts = [];
  const wave2Pts = [];
  const wave3Pts = [];
  const wave4Pts = [];
  for (let i = 0; i <= SAMPLES; i++) {
    const t = i / SAMPLES;
    const z = zAt(t);
    wave1Pts.push(new THREE.Vector2(xWave1(t), z));
    wave2Pts.push(new THREE.Vector2(xWave2(t), z));
    wave3Pts.push(new THREE.Vector2(xWave3(t), z));
    wave4Pts.push(new THREE.Vector2(xWave4(t), z));
  }
  const teardropPts = sampleTeardropPoints(160);
  const tdSign = polygonSignedArea(teardropPts) >= 0 ? 1 : -1;

  // Generous 3D multi-tier vertical elevations (dramatic stepped relief & zero wall clipping!)
  const Y_A   = 3.220; // Layer A: Lowest West soffit (with teardrop cove cutout)
  const Y_D   = 3.255; // Layer D: Far-East brass-edged wave framing Onyx wall & pendants
  const Y_B   = 3.330; // Layer B: 1st cascading brass-edged S-wave (+11 cm above Layer A!)
  const Y_C   = 3.430; // Layer C: 2nd cascading brass-edged S-wave (+10 cm above Layer B!)
  const Y_TD  = 3.390; // Upper smooth matte ceiling plane inside the teardrop cutout (+17 cm deep!)
  const Y_TOP = 3.530; // Highest upper ceiling plane inside East wave channel (+10 cm above Layer C!)

  const coveLedMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.5, 1.80, 0.90),
  });

  // Rich satin brushed antique-brass edge inlay material
  const brassInlayMat = mats.chandelierBrassMat.clone();
  brassInlayMat.color.setHex(0xd49c50);
  brassInlayMat.roughness = 0.32;
  brassInlayMat.metalness = 0.88;
  brassInlayMat.envMapIntensity = 1.85;

  const glowMaterials = [];
  function makeLitPlasterMaterial(glowSources, aoSources = [], baseEmissive = 0.85, side = THREE.FrontSide) {
    const bounceMap = createWaveBounceTexture(glowSources, aoSources);
    const emissiveMap = createWaveEmissiveTexture(glowSources);
    const mat = new THREE.MeshStandardMaterial({
      map: bounceMap,
      emissive: new THREE.Color(0xffdfa6),
      emissiveMap,
      emissiveIntensity: baseEmissive,
      roughness: 0.89,
      metalness: 0.0,
      envMapIntensity: 0.22,
      side,
    });
    glowMaterials.push({ mat, baseEmissive });
    return mat;
  }

  // =========================================================================
  // 1. UPPER RECESSED CEILING PLANES (SEPARATE CLEAN MAPS FOR TEARDROP VS EAST COVE!)
  // =========================================================================
  // 1a. East wave channel upper ceiling (Y = 3.53 m), lit strictly by Wave 3 & Wave 4 coves
  const eastTopMat = makeLitPlasterMaterial(
    [
      { pts: wave3Pts, closed: false, spread: 0.44, strength: 1.08 },
      { pts: wave4Pts, closed: false, spread: 0.36, strength: 0.98 },
    ],
    [],
    0.94
  );
  const eastTopPlane = new THREE.Mesh(new THREE.PlaneGeometry(4.50, 6.10), eastTopMat);
  eastTopPlane.rotation.x = Math.PI / 2;
  eastTopPlane.position.set(2.25, Y_TOP, 3.05);
  eastTopPlane.receiveShadow = true;
  root.add(eastTopPlane);

  // 1b. Dedicated Teardrop interior recessed ceiling plane (Y = 3.39 m), lit PURELY by the 360° teardrop cove!
  //     Zero cross-bleed from other waves -> velvety, completely smooth interior gradient!
  const teardropTopMat = makeLitPlasterMaterial(
    [
      { pts: teardropPts, closed: true, spread: 0.32, strength: 1.08 },
    ],
    [],
    0.92,
    THREE.DoubleSide
  );
  // True normal-offset outer pocket boundary (7 cm behind the teardrop rim, zero self-intersection!)
  const tdOuterPts = teardropPts.map((p, i) => {
    const n = closedOutwardNormal(teardropPts, i, tdSign);
    return new THREE.Vector2(p.x + n.x * 0.075, p.y + n.y * 0.075);
  });
  const tdCapShape = new THREE.Shape();
  tdOuterPts.forEach((p, idx) => {
    if (idx === 0) tdCapShape.moveTo(p.x, -p.y);
    else tdCapShape.lineTo(p.x, -p.y);
  });
  tdCapShape.closePath();
  // Smooth ceiling lid capping the teardrop at Y_TD = 3.39 m
  const tdLidGeo = makeWorldCeilingSlab(tdCapShape, Y_TD, 0.014, 0.0);
  const tdLidMesh = new THREE.Mesh(tdLidGeo, teardropTopMat);
  tdLidMesh.receiveShadow = true;
  root.add(tdLidMesh);

  // Clean vertical recessed pocket riser wall around tdOuterPts (7.5 cm hidden behind rim!)
  const tdPocketWallGeo = makeClosedVerticalWall(tdOuterPts, Y_A + 0.048, Y_TD + 0.005);
  const tdPocketWall = new THREE.Mesh(tdPocketWallGeo, teardropTopMat);
  root.add(tdPocketWall);

  // Solid shadow-casting roof slab above Y_TOP + sealed perimeter side walls (zero sunlight leaks)
  const roofCap = addBox(root, 4.54, 0.12, 6.14, plaster, 2.25, Y_TOP + 0.07, 3.05, true);
  roofCap.receiveShadow = false;
  addBox(root, 0.10, Y_TOP - Y_A + 0.14, 6.14, plaster, -0.05, (Y_A + Y_TOP + 0.14) * 0.5, 3.05, true);
  addBox(root, 0.10, Y_TOP - Y_A + 0.14, 6.14, plaster,  4.55, (Y_A + Y_TOP + 0.14) * 0.5, 3.05, true);
  addBox(root, 4.54, Y_TOP - Y_A + 0.14, 0.10, plaster,  2.25, (Y_A + Y_TOP + 0.14) * 0.5, -0.05, true);
  addBox(root, 4.54, Y_TOP - Y_A + 0.14, 0.10, plaster,  2.25, (Y_A + Y_TOP + 0.14) * 0.5,  6.15, true);

  // =========================================================================
  // 2. LAYER A: WEST GYPSUM WAVE SOFFIT WITH SMOOTH FRAMELESS TEARDROP CUTOUT (Y = 3.220 m)
  // =========================================================================
  const layerAShape = makeWaveStripShape(() => 0.0, xWave1, Z_MIN, Z_MAX);
  const teardropHole = new THREE.Path();
  teardropPts.forEach((p, idx) => {
    if (idx === 0) teardropHole.moveTo(p.x, -p.y);
    else teardropHole.lineTo(p.x, -p.y);
  });
  teardropHole.closePath();
  layerAShape.holes.push(teardropHole);

  const layerAMat = makeLitPlasterMaterial(
    [
      { pts: teardropPts, closed: true,  spread: 0.12, strength: 0.22 },
      { pts: wave1Pts,    closed: false, spread: 0.12, strength: 0.22 },
    ],
    [],
    0.28
  );
  const layerAMesh = new THREE.Mesh(makeWorldCeilingSlab(layerAShape, Y_A, 0.054, 0.006), layerAMat);
  layerAMesh.castShadow = true;
  layerAMesh.receiveShadow = true;
  root.add(layerAMesh);

  // Hidden glowing 2700K LED cove tube tucked OUTWARD (+1) 3.8 cm BEHIND the teardrop rim inside the undercut pocket!
  // Completely concealed from view below while emitting warm golden light out of the curved crease!
  const teardropLed = new THREE.Mesh(
    makeCurvedCoveLed(teardropPts, Y_A + 0.064, 0.038, 1, true, 0.010),
    coveLedMat
  );
  root.add(teardropLed);

  // Hidden glowing 2700K LED cove tube tucked West (-1) 3.4 cm behind Layer A's East wave edge (xWave1)
  const wave1Led = new THREE.Mesh(
    makeCurvedCoveLed(wave1Pts, Y_A + 0.064, 0.034, -1, false, 0.011),
    coveLedMat
  );
  root.add(wave1Led);

  // =========================================================================
  // 3. LAYER B: FIRST CASCADING BRASS-EDGED S-WAVE GYPSUM RIBBON (Y = 3.330 m)
  // =========================================================================
  const layerBShape = makeWaveStripShape(t => xWave1(t) - 0.18, xWave2, Z_MIN, Z_MAX);
  const layerBMat = makeLitPlasterMaterial(
    [
      { pts: wave1Pts, closed: false, spread: 0.44, strength: 1.12 },
      { pts: wave2Pts, closed: false, spread: 0.12, strength: 0.22 },
    ],
    [],
    0.94
  );
  const layerBMesh = new THREE.Mesh(makeWorldCeilingSlab(layerBShape, Y_B, 0.052, 0.005), layerBMat);
  layerBMesh.castShadow = true;
  layerBMesh.receiveShadow = true;
  root.add(layerBMesh);

  // Crisp continuous inlaid brushed antique-brass curved edge trim along Wave 2!
  const brassWave2 = new THREE.Mesh(
    makeCurvedBrassEdge(wave2Pts, Y_B, 0.050, 0.015, 1),
    brassInlayMat
  );
  root.add(brassWave2);

  // Hidden 2700K LED cove tube tucked behind Layer B's East undercut edge (xWave2)
  const wave2Led = new THREE.Mesh(
    makeCurvedCoveLed(wave2Pts, Y_B + 0.062, 0.034, -1, false, 0.011),
    coveLedMat
  );
  root.add(wave2Led);

  // =========================================================================
  // 4. LAYER C: SECOND CASCADING BRASS-EDGED S-WAVE GYPSUM RIBBON (Y = 3.430 m)
  // =========================================================================
  const layerCShape = makeWaveStripShape(t => xWave2(t) - 0.18, xWave3, Z_MIN, Z_MAX);
  const layerCMat = makeLitPlasterMaterial(
    [
      { pts: wave2Pts, closed: false, spread: 0.46, strength: 1.14 },
      { pts: wave3Pts, closed: false, spread: 0.12, strength: 0.22 },
    ],
    [],
    0.94
  );
  const layerCMesh = new THREE.Mesh(makeWorldCeilingSlab(layerCShape, Y_C, 0.048, 0.005), layerCMat);
  layerCMesh.castShadow = true;
  layerCMesh.receiveShadow = true;
  root.add(layerCMesh);

  // Crisp continuous inlaid brushed antique-brass curved edge trim along Wave 3!
  const brassWave3 = new THREE.Mesh(
    makeCurvedBrassEdge(wave3Pts, Y_C, 0.046, 0.015, 1),
    brassInlayMat
  );
  root.add(brassWave3);

  // Hidden 2700K LED cove tube tucked behind Layer C's East undercut edge (xWave3)
  const wave3Led = new THREE.Mesh(
    makeCurvedCoveLed(wave3Pts, Y_C + 0.058, 0.034, -1, false, 0.011),
    coveLedMat
  );
  root.add(wave3Led);

  // =========================================================================
  // 5. LAYER D: FAR-EAST BRASS-EDGED SCULPTURAL WAVE SOFFIT (Y = 3.255 m)
  //    Frames the backlit Onyx Wave feature wall & cleanly hosts both bedside pendants!
  // =========================================================================
  const layerDShape = makeWaveStripShape(xWave4, () => 4.50, Z_MIN, Z_MAX);
  const layerDMat = makeLitPlasterMaterial(
    [
      { pts: wave4Pts, closed: false, spread: 0.14, strength: 0.25 },
    ],
    [],
    0.30
  );
  const layerDMesh = new THREE.Mesh(makeWorldCeilingSlab(layerDShape, Y_D, 0.054, 0.005), layerDMat);
  layerDMesh.castShadow = true;
  layerDMesh.receiveShadow = true;
  root.add(layerDMesh);

  // Crisp continuous inlaid brushed antique-brass curved edge trim facing West along Wave 4!
  const brassWave4 = new THREE.Mesh(
    makeCurvedBrassEdge(wave4Pts, Y_D, 0.052, 0.015, -1),
    brassInlayMat
  );
  root.add(brassWave4);

  // Hidden 2700K LED cove tube tucked behind Layer D's West undercut edge (xWave4)
  const wave4Led = new THREE.Mesh(
    makeCurvedCoveLed(wave4Pts, Y_D + 0.064, 0.034, 1, false, 0.011),
    coveLedMat
  );
  root.add(wave4Led);

  // =========================================================================
  // 6. PERIMETER ARCHITECTURAL FRAME, CROWN MOLDING & 4 CORNER PINPOINT DOWNLIGHTS
  // =========================================================================
  const perimMat = makeLitPlasterMaterial([], [], 0.0);

  // Clean North & South border soffits framing the wave field and tying into walls & curtain pelmet
  addBox(root, 4.50, 0.31, Z_MIN + 0.01, perimMat, 2.25, Y_A + 0.155, (Z_MIN + 0.01) * 0.5, true);
  addBox(root, 4.50, 0.31, 6.10 - Z_MAX + 0.01, perimMat, 2.25, Y_A + 0.155, (Z_MAX - 0.01 + 6.10) * 0.5, true);

  // Fine stepped cornice bead along the inner edges of the North & South perimeter borders
  addBox(root, 4.50, 0.016, 0.022, trim, 2.25, Y_A + 0.008, Z_MIN + 0.015, false);
  addBox(root, 4.50, 0.016, 0.022, trim, 2.25, Y_A + 0.008, Z_MAX - 0.015, false);

  // Crisp stepped wall crown molding around West & South perimeter walls
  addBox(root, 0.042, 0.022, 6.10, plaster, 0.021, Y_A - 0.011, 3.05, false);
  addBox(root, 0.020, 0.014, 6.10, trim,    0.010, Y_A - 0.028, 3.05, false);
  addBox(root, 4.50,  0.022, 0.042, plaster, 2.25, Y_A - 0.011, 6.079, false);
  addBox(root, 4.50,  0.014, 0.020, trim,    2.25, Y_A - 0.028, 6.090, false);

  // Brushed-brass escutcheon rosettes where the two bedside pendants emerge cleanly from Layer D
  for (const pz of [0.56, 3.96]) {
    const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.018, 28), brassInlayMat);
    rose.position.set(4.096, Y_D - 0.007, pz);
    root.add(rose);
  }

  // 4 discreet frameless warm-white corner pinpoint downlights
  const pinGlowMat = new THREE.MeshBasicMaterial({
    map: createPinpointGlowTexture(),
    transparent: true,
    opacity: 0.90,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const cornerLights = [
    [0.34, 0.72, Y_A],
    [0.34, 5.56, Y_A],
    [4.18, 0.88, Y_D],
    [4.18, 5.56, Y_D],
  ];
  for (const [dx, dz, dy] of cornerLights) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.020, 0.030, 20), trim);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(dx, dy - 0.001, dz);
    root.add(ring);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.020, 18), mats.downlightLensMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(dx, dy - 0.0015, dz);
    root.add(lens);
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.10, 0.10), pinGlowMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.set(dx, dy - 0.003, dz);
    root.add(halo);
  }

  // =========================================================================
  // 7. ARCHITECTURAL WARM INDIRECT CEILING LIGHTING CIRCUITS
  // =========================================================================
  addCircuitLight('chandelier', 0xffe4bc, 0.95, 8.8, 1.8, 2.30, 2.95, 1.85, root);
  addCircuitLight('chandelier', 0xffe4bc, 0.95, 8.8, 1.8, 2.20, 2.95, 4.35, root);
  addCircuitLight('coves', 0xffda9e, 0.65, 6.8, 1.9, 1.10, 3.08, 2.60, root);
  addCircuitLight('coves', 0xffda9e, 0.65, 6.8, 1.9, 3.10, 3.12, 3.40, root);

  let chandelierOn = true;
  let coveOn = true;
  let lastBoost = 1.0;

  function refreshCeilingGlow() {
    const active = chandelierOn || coveOn;
    const scale = active ? Math.max(0.75, lastBoost) * (chandelierOn && coveOn ? 1.0 : 0.65) : 0.0;
    for (const { mat, baseEmissive } of glowMaterials) {
      mat.emissiveIntensity = baseEmissive * scale;
    }
    if (active) {
      coveLedMat.color.setRGB(2.5 * scale, 1.80 * scale, 0.90 * scale);
      pinGlowMat.opacity = Math.min(0.95, 0.90 * scale);
    } else {
      coveLedMat.color.setHex(0x50463b);
      pinGlowMat.opacity = 0.0;
    }
  }

  return {
    setChandelierVisual(on, moodBoost = 1.0) {
      chandelierOn = on;
      lastBoost = moodBoost;
      refreshCeilingGlow();
    },
    setCoveVisual(on, moodBoost = 1.0) {
      coveOn = on;
      lastBoost = moodBoost;
      refreshCeilingGlow();
    },
  };
}
