import * as THREE from 'three';

const { abs, exp, sin, cos, sqrt, pow, max, min, PI } = Math;
const puff = (x) => exp(-x * x);
const ease = THREE.MathUtils.smoothstep;

// Kids' Suite bed coordinate frame (strictly aligned with Bed_Mattress in kids-furniture.glb):
// Bed faces East (+X), centered at Z = 6.35:
//   Bed_Mattress: X in [0.38, 2.52], Z in [5.40, 7.30], topY = 0.56
//   Bed_Plinth:   X in [0.16, 2.66], Z in [5.26, 7.44], topY = 0.34
const BED_CZ = 6.35;
const MAT_TOP = 0.56;

// ---------------------------------------------------------------------------
// 1. HIGH-RES PLUSH FOLDED IVORY DUVET (144 x 110 grid)
//    Covers X in [0.96, 2.58], Z in [5.32, 7.38]
//    Features rolled plush fold-over top cuff, multi-harmonic creases,
//    continuous corner-aware gravity drape over foot & sides, vertex-color
//    contact AO, and sewn TubeGeometry hem binding.
// ---------------------------------------------------------------------------
function duvetPoint(u, v) {
  // u in [0, 1] spans bed width Z: 5.10 .. 7.60 (unwrapped cloth width that folds down sides to Z in [5.32, 7.38])
  // v in [0, 1] spans bed length X: top rolled cuff -> body -> foot drape
  const zRaw = (u - 0.5) * 2.34; // local offset from BED_CZ (-1.17 .. +1.17)
  // Top cuff region v in [0, 0.16] wraps up & rolls gracefully back into X in [0.96, 1.24]
  const cuffPhase = min(1.0, v / 0.16);
  const xBase = v < 0.16
    ? 0.99 - 0.032 * sin(cuffPhase * PI) + 0.25 * (cuffPhase * cuffPhase)
    : 1.24 + ((v - 0.16) / 0.84) * 1.48; // extends to 2.72 unwrapped -> drapes cleanly around foot X=2.52 to ~2.58

  // Continuous corner-aware bend & drape over mattress sides (|z| > 0.87) and foot (x > 2.43)
  const dz = max(abs(zRaw) - 0.865, 0.0);
  const dx = max(xBase - 2.425, 0.0);
  const len = Math.hypot(dx, dz);
  const nz = len ? Math.sign(zRaw) * (dz / len) : 0.0;
  const nx = len ? dx / len : 0.0;

  // Radius of natural down-filled duvet roll over the mattress shoulder
  const R = 0.125;
  const bend = min(PI * 0.5, len / R);
  const fall = max(0.0, len - R * PI * 0.5);
  const edge = ease(len, 0.0, 0.30);

  // Multi-harmonic side pleats, foot gathers & diagonal corner folds
  const sidePleat = 0.014 * sin(14.0 * xBase + 3.2 * zRaw + sin(8.5 * xBase))
    + 0.008 * sin(31.0 * xBase - 4.5 * zRaw)
    + 0.004 * cos(58.0 * xBase + 2.8 * zRaw);
  const footPleat = 0.011 * sin(12.5 * zRaw + 3.0 * xBase)
    + 0.007 * sin(24.0 * zRaw + sin(7.0 * zRaw))
    + 0.004 * cos(41.0 * zRaw - 4.0 * xBase);
  const cornerFold = sin(12.0 * Math.atan2(dx, dz) + len * 6.5) * 0.026;
  const ripple = edge * (nz * nz * sidePleat + nx * nx * footPleat + abs(nx * nz) * cornerFold * 1.8);

  // Reach outward along bend & soft fall; stay cleanly above platform plinth ledge (Y >= 0.365)
  const reach = R * sin(bend) + 0.15 * fall + ripple + edge * 0.018;
  const drapeDrop = R * (1.0 - cos(bend)) + fall * 0.66;

  // Plush rolled fold-over top cuff (X ~ 0.96 .. 1.24) with thick organic hand-folded creases
  const cuffBell = puff((v - 0.085) / 0.072);
  const cuffCrease = -0.026 * puff((v - 0.162) / 0.028);
  const cuffWave = (0.014 * sin(8.5 * zRaw + 0.5) + 0.009 * cos(16.0 * zRaw - 0.8) + 0.005 * sin(29.0 * zRaw)) * cuffBell;
  const cuffLoft = (0.082 * cuffBell + cuffCrease + cuffWave) * (1.0 - 0.72 * ease(dz, 0.0, 0.18));

  // Natural down-filled loft pockets & multi-harmonic creases across duvet top
  const topLoft = ease(v, 0.02, 0.12) * (1.0 - 0.35 * ease(len, 0.0, 0.22));
  const wave = 0.009 * sin(7.5 * zRaw + 5.2 * xBase)
    + 0.006 * cos(14.5 * xBase - 6.0 * zRaw)
    + 0.0035 * sin(25.0 * zRaw + 12.0 * xBase)
    + 0.016 * puff((zRaw + 0.42 - 0.22 * (xBase - 1.5)) / 0.11) * puff((xBase - 1.48) / 0.34)
    - 0.010 * puff((zRaw + 0.32 - 0.22 * (xBase - 1.5)) / 0.08) * puff((xBase - 1.52) / 0.26)
    + 0.013 * puff((xBase - 1.38 - 0.14 * zRaw) / 0.065) * puff((zRaw - 0.34) / 0.42);
  const crease = 0.012 * puff((xBase - 1.72 + 0.12 * zRaw + 0.055 * sin(4.8 * zRaw)) / 0.052)
    - 0.007 * puff((xBase - 1.79 + 0.12 * zRaw + 0.055 * sin(4.8 * zRaw)) / 0.028);

  // Gentle weight compression under the charcoal throw blanket zone (X in [1.58, 2.48])
  const underThrow = ease(xBase, 1.50, 1.66) * (1.0 - ease(xBase, 2.38, 2.52));

  const xOut = xBase + nx * (reach - len);
  const zOut = BED_CZ + zRaw + nz * (reach - len);
  const yRaw = MAT_TOP + 0.012 + topLoft * (0.044 + wave + crease) + cuffLoft
    - 0.012 * underThrow - drapeDrop
    + edge * (0.007 * sin(11.0 * zRaw + 10.0 * xBase));

  // Clamp hem cleanly above platform plinth top (Y = 0.34) so zero plinth poke-through
  const yOut = max(0.362, yRaw);
  return new THREE.Vector3(xOut, yOut, zOut);
}

// Evaluate underlying duvet surface height at any (x, z) so the throw NEVER pokes through!
function duvetEnvelopeAt(x, z) {
  const zOff = z - BED_CZ;
  const dz = max(abs(zOff) - 0.865, 0.0);
  const dx = max(x - 2.425, 0.0);
  const len = Math.hypot(dx, dz);
  const R = 0.125;
  const bend = min(PI * 0.5, len / R);
  const fall = max(0.0, len - R * PI * 0.5);
  const drapeDrop = R * (1.0 - cos(bend)) + fall * 0.66;
  const underThrow = ease(x, 1.50, 1.66) * (1.0 - ease(x, 2.38, 2.52));
  const wave = 0.009 * sin(7.5 * zOff + 5.2 * x)
    + 0.006 * cos(14.5 * x - 6.0 * zOff)
    + 0.0035 * sin(25.0 * zOff + 12.0 * x)
    + 0.016 * puff((zOff + 0.42 - 0.22 * (x - 1.5)) / 0.11) * puff((x - 1.48) / 0.34)
    - 0.010 * puff((zOff + 0.32 - 0.22 * (x - 1.5)) / 0.08) * puff((x - 1.52) / 0.26)
    + 0.013 * puff((x - 1.38 - 0.14 * zOff) / 0.065) * puff((zOff - 0.34) / 0.42);
  const crease = 0.012 * puff((x - 1.72 + 0.12 * zOff + 0.055 * sin(4.8 * zOff)) / 0.052)
    - 0.007 * puff((x - 1.79 + 0.12 * zOff + 0.055 * sin(4.8 * zOff)) / 0.028);
  const topLoft = 1.0 - 0.35 * ease(len, 0.0, 0.22);
  return max(0.362, MAT_TOP + 0.012 + topLoft * (0.044 + wave + crease) - 0.012 * underThrow - drapeDrop);
}

// ---------------------------------------------------------------------------
// 2. HIGH-RES CASUALLY RUMPLED CHARCOAL-TAUPE THROW BLANKET (112 x 56 grid)
//    Covers X in [1.56, 2.50], Z in [5.28, 7.42]
//    Seated strictly above duvet with ZERO poke-through, deep diagonal/transverse
//    gathered ripples, fold-trough vertex-color shading (18-24% valley darkening),
//    and rolled woven perimeter binding.
// ---------------------------------------------------------------------------
function throwSample(u, v) {
  // u in [0, 1] spans bed width Z (draping gracefully down South & North mattress sides to Y ~ 0.37)
  // v in [0, 1] spans throw length X (~1.56 .. 2.50) with organically rumpled wavy borders
  const zRaw = (u - 0.5) * 2.58; // -1.29 .. +1.29

  // Casually tossed wavy front & back edges (matches relaxed throw in reference photo)
  const frontEdge = 1.57 + 0.058 * sin(u * 6.4 + 0.35) + 0.028 * cos(u * 13.5 - 0.7) + 0.016 * sin(u * 23.0);
  const backEdge = 2.44 + 0.046 * sin(u * 5.2 - 0.9) + 0.024 * cos(u * 11.8 + 0.4) - 0.015 * sin(u * 19.0);
  const xBase = frontEdge + v * (backEdge - frontEdge);

  // Side & subtle foot drape wrapping cleanly OUTSIDE the duvet shoulder (clearance +0.026 m outward)
  const dz = max(abs(zRaw) - 0.875, 0.0);
  const dx = max(xBase - 2.44, 0.0);
  const len = Math.hypot(dx, dz);
  const nz = len ? Math.sign(zRaw) * (dz / len) : 0.0;
  const nx = len ? dx / len : 0.0;

  const R = 0.160; // wider shoulder radius than duvet (0.125) so throw rides cleanly OUTSIDE duvet side drape
  const bend = min(PI * 0.5, len / R);
  const fall = max(0.0, len - R * PI * 0.5);
  const edge = ease(len, 0.0, 0.28);

  // Rich multi-frequency rumpled cloth gather ridges (5 angled pinched ridges + transverse ripples)
  const s1 = v - 0.18 + 0.14 * sin(u * 4.8 + 0.3) - 0.08 * (u - 0.5);
  const s2 = v - 0.39 - 0.11 * cos(u * 5.5 - 0.4) + 0.12 * (u - 0.5);
  const s3 = v - 0.58 + 0.13 * sin(u * 6.2 + 1.2) - 0.06 * (u - 0.5);
  const s4 = v - 0.77 - 0.09 * sin(u * 7.0 - 0.6) + 0.10 * (u - 0.5);
  const s5 = v - 0.91 + 0.06 * cos(u * 9.0 + 0.9);

  // Sharply pinched diagonal folds (positive crests rising cleanly above duvet!)
  const ridges = 0.042 * puff(s1 / 0.055) * (0.55 + 0.45 * sin(u * 5.0 + 0.8))
    + 0.048 * puff(s2 / 0.050) * (0.60 + 0.40 * cos(u * 6.3 - 0.5))
    + 0.045 * puff(s3 / 0.048) * (0.50 + 0.50 * sin(u * 7.8 + 1.4))
    + 0.036 * puff(s4 / 0.052) * (0.55 + 0.45 * cos(u * 4.7 + 0.2))
    + 0.024 * puff(s5 / 0.045);

  // Medium diagonal cloth gather waves & fine fabric crinkles
  const medRipple = 0.014 * (0.5 + 0.5 * sin(u * 21.0 + v * 11.5 + 1.4 * sin(v * 9.0)))
    + 0.009 * (0.5 + 0.5 * cos(u * 34.0 - v * 16.0));
  const fineCrinkle = 0.0038 * (0.5 + 0.5 * sin(u * 58.0 + v * 28.0));

  const topMask = 1.0 - 0.68 * edge;
  const foldHeight = (ridges + medRipple + fineCrinkle) * topMask;

  // Lateral cloth gather bunching (strictly positive outward pleats on side drape => ZERO duvet poke-through!)
  const sidePleat = edge * (0.011 * (0.5 + 0.5 * sin(16.0 * xBase + 5.0 * zRaw))
    + 0.006 * (0.5 + 0.5 * cos(33.0 * xBase - 4.0 * zRaw)));
  const xGather = 0.018 * sin(v * 18.0 + u * 9.0) * topMask;

  const reach = R * sin(bend) + 0.15 * fall + sidePleat + edge * 0.032;
  const xOut = xBase + xGather + nx * (reach - len);
  const zOut = BED_CZ + zRaw + nz * (reach - len);

  // Compute exact underlying duvet height on the mattress top; on the vertical draped sides,
  // clearance is strictly outward along +/-Z (reach > duvet reach by >= 2.8 cm!), so it drops
  // smoothly down to Y ~ 0.372 with ZERO poke-through anywhere on top OR sides!
  const duvY = duvetEnvelopeAt(xOut, zOut);
  const drapeDrop = R * (1.0 - cos(bend)) + fall * 0.68;
  const naturalY = MAT_TOP + 0.068 + foldHeight - drapeDrop
    + edge * (0.008 * sin(19.0 * xBase + 6.0 * zRaw));
  const topGuard = (1.0 - ease(len, 0.16, 0.28)) * (duvY + 0.020 + foldHeight * 0.72);
  const yOut = max(0.368, max(naturalY, topGuard));

  // Normalize fold elevation [0..1] for crisp photographic valley/trough vertex shading
  const foldNorm = min(1.0, foldHeight / 0.062);
  return { pos: new THREE.Vector3(xOut, yOut, zOut), foldNorm, edge };
}

// ---------------------------------------------------------------------------
// 3. SOFT PILLOW CONTACT AO FOR DUVET
// ---------------------------------------------------------------------------
function pillowContactShade(p) {
  const row = (xFront, halfW) =>
    puff((p.x - xFront) / 0.085) * puff(max(0.0, abs(p.z - BED_CZ) - halfW) / 0.08);
  return 0.42 * max(row(1.00, 0.58), row(1.06, 0.46));
}

// ---------------------------------------------------------------------------
// 4. CLOTH SHEET + SEWN TUBE-GEOMETRY HEM BINDING BUILDER
// ---------------------------------------------------------------------------
function buildDuvet(group, baseMat) {
  const cloth = baseMat.clone();
  cloth.side = THREE.DoubleSide;
  cloth.vertexColors = true;
  if ('sheen' in cloth) cloth.sheen = 0.16;
  cloth.envMapIntensity = 0.72;

  const wSegs = 144;
  const hSegs = 110;
  const geo = new THREE.PlaneGeometry(1, 1, wSegs, hSegs);
  const { position, uv } = geo.attributes;
  const shading = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3);

  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i);
    const v = 1.0 - uv.getY(i);
    const p = duvetPoint(u, v);
    position.setXYZ(i, p.x, p.y, p.z);
    // Clean world-scaled cloth UVs for fine linen weave
    uv.setXY(i, u * 2.4, v * 1.9);

    // Multi-source soft vertex-color contact AO:
    // - front pillow shadow along cuff
    // - cuff fold tuck shadow groove (v ~ 0.16)
    // - under-throw blanket contact shadow (X in [1.54, 2.50])
    // - lower mattress-to-plinth tuck shadow (Y < 0.46)
    const cuffShadow = 0.24 * puff((v - 0.162) / 0.032) * (1.0 - ease(abs(p.z - BED_CZ), 0.85, 1.02));
    const throwOverlap = 0.24 * ease(p.x, 1.50, 1.64) * (1.0 - ease(p.x, 2.42, 2.54));
    const hemTuck = 0.18 * ease(0.47 - p.y, 0.0, 0.12);
    const shade = max(0.56, 0.94 - pillowContactShade(p) - cuffShadow - throwOverlap - hemTuck);
    shading.setXYZ(i, shade, shade, shade);
  }
  geo.setAttribute('color', shading);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, cloth);
  mesh.name = 'KidsBed_Duvet';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  // Sewn rolled hem binding (TubeGeometry) tracing exact perimeter
  const edgePts = [];
  const stepW = 2;
  const stepH = 2;
  for (let i = 0; i < wSegs; i += stepW) edgePts.push(duvetPoint(i / wSegs, 0));
  for (let i = 0; i < hSegs; i += stepH) edgePts.push(duvetPoint(1, i / hSegs));
  for (let i = wSegs; i > 0; i -= stepW) edgePts.push(duvetPoint(i / wSegs, 1));
  for (let i = hSegs; i > 0; i -= stepH) edgePts.push(duvetPoint(0, i / hSegs));
  const binding = new THREE.CatmullRomCurve3(edgePts, true);
  const trimGeo = new THREE.TubeGeometry(binding, edgePts.length * 2, 0.0046, 6, true);
  trimGeo.setAttribute(
    'color',
    new THREE.BufferAttribute(new Float32Array(trimGeo.attributes.position.count * 3).fill(0.84), 3)
  );
  const trimMesh = new THREE.Mesh(trimGeo, cloth);
  trimMesh.name = 'KidsBed_DuvetHem';
  trimMesh.castShadow = true;
  trimMesh.receiveShadow = true;
  group.add(trimMesh);
}

function buildThrowBlanket(group, baseMat) {
  const cloth = baseMat.clone();
  cloth.side = THREE.DoubleSide;
  cloth.vertexColors = true;
  if ('sheen' in cloth) cloth.sheen = 0.14;
  cloth.envMapIntensity = 0.68;

  const wSegs = 112;
  const hSegs = 56;
  const geo = new THREE.PlaneGeometry(1, 1, wSegs, hSegs);
  const { position, uv } = geo.attributes;
  const shading = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3);

  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i);
    const v = 1.0 - uv.getY(i);
    const { pos, foldNorm, edge } = throwSample(u, v);
    position.setXYZ(i, pos.x, pos.y, pos.z);
    uv.setXY(i, u * 2.5, v * 1.15);

    // Photographic fold-trough vertex shading: darken deep cloth valleys by ~20%
    // and gently brighten exposed ridge crests so every rumpled fold reads clearly!
    const valleyDarken = (1.0 - foldNorm) * 0.21 * (1.0 - 0.45 * edge);
    const crestLift = foldNorm * 0.05;
    const edgeDropShade = 0.14 * ease(0.46 - pos.y, 0.0, 0.11);
    const shade = max(0.62, min(1.06, 0.99 - valleyDarken + crestLift - edgeDropShade));
    shading.setXYZ(i, shade, shade, shade);
  }
  geo.setAttribute('color', shading);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, cloth);
  mesh.name = 'KidsBed_Throw';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  // Rolled woven edge binding following the casually undulating throw perimeter
  const edgePts = [];
  for (let i = 0; i < wSegs; i += 2) edgePts.push(throwSample(i / wSegs, 0).pos);
  for (let i = 0; i < hSegs; i += 2) edgePts.push(throwSample(1, i / hSegs).pos);
  for (let i = wSegs; i > 0; i -= 2) edgePts.push(throwSample(i / wSegs, 1).pos);
  for (let i = hSegs; i > 0; i -= 2) edgePts.push(throwSample(0, i / hSegs).pos);
  const binding = new THREE.CatmullRomCurve3(edgePts, true);
  const trimGeo = new THREE.TubeGeometry(binding, edgePts.length * 2, 0.0068, 6, true);
  trimGeo.setAttribute(
    'color',
    new THREE.BufferAttribute(new Float32Array(trimGeo.attributes.position.count * 3).fill(0.86), 3)
  );
  const trimMesh = new THREE.Mesh(trimGeo, cloth);
  trimMesh.name = 'KidsBed_ThrowTrim';
  trimMesh.castShadow = true;
  trimMesh.receiveShadow = true;
  group.add(trimMesh);
}

// ---------------------------------------------------------------------------
// 5. HYPER-REALISTIC TWIN-PANEL PINCHED PILLOWS (68 x 44 + SEWN PIPING + AO)
//    Directly inspired by Master Bedroom's src/furniture/pieces.js craftsmanship,
//    oriented for Kids' Suite bed facing +X (headboard at West X ~ 0.40).
// ---------------------------------------------------------------------------
function addPinchedPillow(parent, fabricCache, baseMat, opts) {
  const { w, h, d, x, y, z, lean, yaw = 0, tilt = 0, shadeTopY = 0.78, name = 'KidsBed_Pillow' } = opts;

  const group = new THREE.Group();
  group.name = name;
  group.position.set(x, y, z);
  // Order YXZ: first rotate local +Z (front face) to +X (+PI/2 + yaw), then lean top back (-X) via -lean
  group.rotation.order = 'YXZ';
  const phase = x * 17.3 + z * 11.7;
  group.rotation.set(-lean, PI * 0.5 + yaw + 0.04 * sin(phase), tilt);

  let fabric = fabricCache.get(baseMat);
  if (!fabric) {
    fabric = baseMat.clone();
    fabric.vertexColors = true;
    if ('sheen' in fabric) fabric.sheen = 0.15;
    fabric.envMapIntensity = 0.72;
    fabricCache.set(baseMat, fabric);
  }

  function applyContactAO(geo, isWelt = false) {
    const p = geo.attributes.position;
    const shades = new THREE.BufferAttribute(new Float32Array(3 * p.count), 3);
    for (let i = 0; i < p.count; i++) {
      const ly = p.getY(i);
      const lz = p.getZ(i);
      const worldH = ly * cos(lean) + y;
      // Soft contact shadow where lower edge nests in mattress/duvet & behind the next pillow row
      const overlap = ease(worldH, shadeTopY - 0.075, shadeTopY + 0.065);
      const baseContact = ease(worldH, MAT_TOP + 0.01, MAT_TOP + 0.14);
      const backShade = 0.88 + 0.12 * ease(lz, -d * 0.45, d * 0.35);
      const light = (isWelt ? 0.64 : 0.93) * (0.72 + 0.28 * overlap) * (0.74 + 0.26 * baseContact) * backShade;
      shades.setXYZ(i, light, light, light);
    }
    geo.setAttribute('color', shades);
    const m = new THREE.Mesh(geo, fabric);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  const segW = 68;
  const segH = 44;
  const edgePts = [];

  for (const side of [-1, 1]) {
    const geo = new THREE.PlaneGeometry(2, 2, segW, segH);
    const p = geo.attributes.position;
    const uvAttr = geo.attributes.uv;

    for (let i = 0; i < p.count; i++) {
      // Concentrate mesh vertices tightly around the curved return into the pinched seam
      const u = sin((p.getX(i) * PI) * 0.5);
      const v = sin((p.getY(i) * PI) * 0.5);
      const a = 1.0 - u * u;
      const b = 1.0 - v * v;

      // Soft organic corner rounding + gentle center top slouch dip
      const radius = h * (0.118 + 0.022 * sin(phase + u + v));
      const cx = max(0.0, 1.0 - ((1.0 - abs(u)) * w) / (2.0 * radius));
      const cy = max(0.0, 1.0 - ((1.0 - abs(v)) * h) / (2.0 * radius));
      const corner = radius * (1.0 - Math.SQRT1_2) * cx * cx * cy * cy;

      const dip = (0.098 + 0.030 * sin(phase)) * puff((u - 0.20 * cos(phase)) / 0.28);
      const px = u * w * 0.5 * (1.0 - 0.030 * b + 0.012 * sin(7.0 * v + phase) * b) - Math.sign(u) * corner;
      const py = v * h * 0.5 * (1.0 + 0.020 * a - dip * max(0.0, v))
        - Math.sign(v) * corner
        + 0.015 * h * sin(6.0 * u + phase)
        + 0.006 * h * cos(12.0 * u - phase);

      // Broad down loft, diagonal tension creases & subtle pinched seam inset groove
      const edgeDist = min((1.0 - abs(u)) * w, (1.0 - abs(v)) * h) * 0.5;
      const seamInset = puff((edgeDist - 0.014) / 0.006);
      const fill = pow(max(0.0, a * b), 0.39) * (1.0 + 0.075 * (1.0 - a * b)) * (1.0 - 0.14 * seamInset);

      const fold = (t) => 0.36 * puff((t - 0.10) / 0.09) - puff(t / 0.058);
      const tension = fold(v - 0.31 + 0.14 * sin(phase + u) - 0.45 * a)
        + 0.72 * fold(v + 0.37 + 0.10 * cos(phase) - 0.28 * a);
      const crease = fold(u - 0.56 + 0.08 * sin(phase) + 0.22 * b)
        + 0.76 * fold(u + 0.62 + 0.08 * cos(phase) - 0.27 * b);

      const loft = 0.52 + 0.032 * sin(4.0 * u + phase + v) + 0.014 * cos(7.0 * v - 3.0 * u + phase)
        + 0.105 * tension * exp(-a * 1.85) + 0.091 * crease * exp(-b * 1.9)
        - 0.055 * puff((u - 0.22 * cos(phase) + 0.09 * b) / 0.085) * max(0.0, v)
        + 0.045 * sin(16.0 * u + phase + v * 3.0) * max(0.0, -v);

      const seamWave = 0.009 * sin(4.0 * u + phase + v) + 0.004 * cos(6.0 * v + phase);
      const depth = d * fill * loft;

      // Edge-wrapped textile UVs so linen/bouclé grain wraps naturally around corners
      uvAttr.setXY(
        i,
        2.0 * px + 0.5 + phase * 0.36 + u * d * 0.38 * (1.0 - sqrt(max(0.0, a))),
        2.0 * py + 0.5 + v * d * 0.38 * (1.0 - sqrt(max(0.0, b)))
      );
      p.setXYZ(i, px, py, seamWave + side * depth);
    }

    if (side < 0) {
      const idx = geo.index.array;
      for (let i = 0; i < idx.length; i += 3) {
        [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
      }
    } else {
      for (let i = 0; i < segW; i++) edgePts.push(new THREE.Vector3().fromBufferAttribute(p, i));
      for (let i = 0; i < segH; i++) edgePts.push(new THREE.Vector3().fromBufferAttribute(p, (segW + 1) * i + segW));
      for (let i = segW; i > 0; i--) edgePts.push(new THREE.Vector3().fromBufferAttribute(p, (segW + 1) * segH + i));
      for (let i = segH; i > 0; i--) edgePts.push(new THREE.Vector3().fromBufferAttribute(p, (segW + 1) * i));
    }

    geo.computeVertexNormals();
    group.add(applyContactAO(geo, false));
  }

  // Sewn perimeter piping cord around pillow seam
  const weltGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edgePts, true), 210, 0.0038, 7, true);
  group.add(applyContactAO(weltGeo, true));
  parent.add(group);
}

// ---------------------------------------------------------------------------
// PUBLIC ENTRY POINT
// ---------------------------------------------------------------------------
export function addKidsBedding(parent, mats) {
  const bedding = new THREE.Group();
  bedding.name = 'KidsSuite_Bedding';

  const duvetMat = mats.duvetMat || mats.mattressMat;
  const throwMat = mats.throwCharcoalMat || mats.mattressMat;
  const backMat = mats.pillowTaupeMat || mats.mattressMat;
  const midMat = mats.pillowMidMat || mats.mattressMat;
  const frontMat = mats.pillowCreamMat || mats.boucleIvoryMat || mats.mattressMat;

  buildDuvet(bedding, duvetMat);
  buildThrowBlanket(bedding, throwMat);

  const fabricCache = new WeakMap();

  // 2 Back Euro Pillows (pillowTaupeMat): X = 0.54, Z = 5.88 & 6.82, W = 0.78, H = 0.48, D = 0.17
  for (const [idx, pz] of [5.88, 6.82].entries()) {
    const sgn = idx === 0 ? -1 : 1;
    addPinchedPillow(bedding, fabricCache, backMat, {
      name: `KidsBed_PillowBack_${idx}`,
      x: 0.54,
      y: 0.810,
      z: pz,
      w: 0.78,
      h: 0.48,
      d: 0.17,
      lean: 0.27,
      yaw: sgn * 0.035,
      tilt: sgn * 0.022,
      shadeTopY: 0.93,
    });
  }

  // 2 Mid Pillows (pillowMidMat): X = 0.74, Z = 5.92 & 6.78, W = 0.66, H = 0.42, D = 0.16
  for (const [idx, pz] of [5.92, 6.78].entries()) {
    const sgn = idx === 0 ? -1 : 1;
    addPinchedPillow(bedding, fabricCache, midMat, {
      name: `KidsBed_PillowMid_${idx}`,
      x: 0.74,
      y: 0.780,
      z: pz,
      w: 0.66,
      h: 0.42,
      d: 0.16,
      lean: 0.34,
      yaw: -sgn * 0.048,
      tilt: sgn * 0.032,
      shadeTopY: 0.86,
    });
  }

  // 2 Front Accent Cushions (pillowCreamMat): X = 0.93, Z = 5.98 & 6.72, W = 0.50, H = 0.36, D = 0.15
  for (const [idx, pz] of [5.98, 6.72].entries()) {
    const sgn = idx === 0 ? -1 : 1;
    addPinchedPillow(bedding, fabricCache, frontMat, {
      name: `KidsBed_PillowFront_${idx}`,
      x: 0.93,
      y: 0.750,
      z: pz,
      w: 0.50,
      h: 0.36,
      d: 0.15,
      lean: 0.42,
      yaw: sgn * 0.105,
      tilt: -sgn * 0.042,
      shadeTopY: 0.75,
    });
  }

  parent.add(bedding);
  return bedding;
}
