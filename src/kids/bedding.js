import * as THREE from 'three';
import { createKidsBeddingMaterials } from './beddingFabrics.js';

const { abs, exp, sin, cos, sqrt, pow, max, min, PI } = Math;
const puff = (x) => exp(-x * x);
const ease = THREE.MathUtils.smoothstep;

// Warm textile bounce-light occlusion: keeps deep cloth folds and contact
// shadows warm almond/taupe rather than cold neutral grey under ACES.
function setWarmShade(attr, i, shade, warmth = 1.0) {
  if (shade < 1.0) {
    const s = max(0.05, shade);
    const r = pow(s, 1.0 - 0.065 * warmth);
    const g = s;
    const b = pow(s, 1.0 + 0.115 * warmth);
    attr.setXYZ(i, r, g, b);
  } else {
    const lift = min(1.16, shade);
    attr.setXYZ(i, lift, lift * (1.0 - 0.008 * warmth), lift * (1.0 - 0.022 * warmth));
  }
}

function scaleTubeUVs(geo, uScale, vScale) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * uScale, uv.getY(i) * vScale);
  }
  uv.needsUpdate = true;
}

// Kids' Suite bed coordinate frame (strictly aligned with Bed_Mattress in kids-furniture.glb):
// Bed faces East (+X), centered at Z = 6.35:
//   Bed_Mattress: X in [0.38, 2.52], Z in [5.40, 7.30], topY = 0.56
//   Bed_Plinth:   X in [0.16, 2.66], Z in [5.26, 7.44], topY = 0.34
const BED_CZ = 6.35;
const MAT_TOP = 0.56;
const PILLOW_CZ = BED_CZ + 0.102;

// Tailored wool panel across the lower bed. Share the cut between the contact
// gradient, loft compression and wool mesh so moving its hem moves all three.
const throwStart = u => 1.41 + 0.044 * sin(6.4 * u + 0.35)
  + 0.033 * cos(13.5 * u - 0.7) + 0.016 * sin(23 * u);
const throwEnd = u => 2.145 + 0.019 * sin(5.2 * u - 0.9) + 0.013 * cos(11.8 * u + 0.4);
function throwCoverage(u, x, blur) {
  return ease(x, throwStart(u) - blur, throwStart(u) + blur)
    * (1 - ease(x, throwEnd(u) - blur, throwEnd(u) + blur));
}

// ---------------------------------------------------------------------------
// 1. HIGH-RES PLUSH FOLDED IVORY DUVET (144 x 110 grid)
//    Covers X in [1.05, 2.58], Z in [5.32, 7.38]
//    Features rolled plush fold-over top cuff, multi-harmonic creases,
//    continuous corner-aware gravity drape over foot & sides, vertex-color
//    contact AO, and sewn TubeGeometry hem binding.
// ---------------------------------------------------------------------------
function duvetPoint(u, v) {
  // u spans the 2.34 m of flat cloth before bending around both sides.
  // v in [0, 1] spans bed length X: top rolled cuff -> body -> foot drape
  const zRaw = (u - 0.5) * 2.34; // local offset from BED_CZ (-1.17 .. +1.17)
  // Top cuff region v in [0, 0.16] wraps up & rolls gracefully back into X in [1.05, 1.24]
  const cuffPhase = min(1.0, v / 0.16);
  const xBase = v < 0.16
    ? 1.10 - 0.072 * sin(cuffPhase * PI) + 0.14 * cuffPhase * cuffPhase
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
  // The weight of the upturned cuff gathers the near selvage into narrow
  // fan folds. Tension eases towards the smoother exposed foot.
  const gather = puff((xBase - 1.18) / 0.19);
  const fan = 0.017 * gather * sin(76 * xBase - 19 * dz + sin(32 * xBase + dz * 9));
  const ripple = edge * (nz * nz * (sidePleat * (1 - 0.58 * ease(xBase, 2.1, 2.4)) + fan) + nx * nx * footPleat + abs(nx * nz) * cornerFold * 1.8);

  // The bound edges turn back in toward the mattress at the upholstered ledge.
  const tuck = ease(max(dx, dz), 0.21, 0.30);
  const reach = R * sin(bend) + 0.15 * fall + ripple + edge * 0.018 - tuck * 0.024;
  const drapeDrop = R * (1.0 - cos(bend)) + fall * 0.66;

  // Plush rolled fold-over top cuff (X ~ 1.05 .. 1.24) with thick organic hand-folded creases
  const cuffBell = puff((v - 0.085) / 0.072);
  const cuffCrease = -0.026 * puff((v - 0.162) / 0.028);
  const cuffWave = (0.014 * sin(8.5 * zRaw + 0.5) + 0.009 * cos(16.0 * zRaw - 0.8) + 0.005 * sin(29.0 * zRaw)) * cuffBell;
  const cuffLoft = (0.104 * cuffBell + cuffCrease + cuffWave) * (1.0 - 0.55 * ease(dz, 0.0, 0.18));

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

  const underThrow = throwCoverage(u, xBase, 0.075);

  const xOut = xBase + nx * (reach - len);
  const zOut = BED_CZ + zRaw + nz * (reach - len);
  const yRaw = MAT_TOP + 0.012 - 0.039 * puff(v / 0.035) + topLoft * (0.044 + wave + crease) + cuffLoft
    - 0.012 * underThrow - drapeDrop
    + edge * (0.007 * sin(11.0 * zRaw + 10.0 * xBase));

  const ledge = 0.351 + 0.003 * sin(20 * xBase + 13 * zRaw);
  const yOut = max(ledge, yRaw + (ledge - yRaw) * tuck);
  return new THREE.Vector3(xOut, yOut, zOut);
}

// 2. The throw follows the same unrolled cloth coordinates as the duvet.
// Offset along the mattress shoulder rather than vertically, so the gathers
// continue around the bend and down the side even in low-angle views.
function throwSample(u, v) {
  const front = throwStart(u);
  const x = front + v * (throwEnd(u) - front);
  const surface = duvetPoint(u, 0.16 + (x - 1.24) * 0.84 / 1.48);
  const z = (u - 0.5) * 2.34;
  const bend = min(PI / 2, max(0, abs(z) - 0.865) / 0.125);
  const edge = sin(bend);

  // Intersecting diagonal gathers taper individually. The last few inches
  // beside the ivory foot are pulled straighter by the bound edge.
  const pleat = (distance, width) =>
    puff(distance / (width * 1.27)) + 0.16 * puff((distance + width * 2.1) / (width * 0.95));
  const ridges =
    0.054 * pleat(v - 0.13 + 0.095 * sin(11 * u), 0.055) * puff((u - 0.79) / 0.32)
    + 0.065 * pleat(v - 0.36 + 0.19 * sin(6.5 * u + 0.2), 0.053) * puff((u - 0.65) / 0.36)
    + 0.048 * pleat(v - 0.49 - 0.14 * sin(9 * u + 0.4), 0.041) * puff((u - 0.34) / 0.29)
    + 0.058 * pleat(v - 0.58 - 0.15 * sin(7.5 * u - 0.7), 0.058) * puff((u - 0.84) / 0.22)
    + 0.035 * pleat(v - 0.79 + 0.06 * sin(13 * u), 0.045) * puff((u - 0.59) / 0.32);
  const ripple = 0.008 * (1 + sin(u * 25 + v * 13 + 1.4 * sin(v * 9)))
    + 0.004 * (1 + cos(u * 43 - v * 23))
    + 0.002 * (1 + sin(u * 64 + v * 38))
    + 0.024 * pleat(u - 0.69 + 0.28 * v + 0.06 * sin(v * 12), 0.019) * puff((v - 0.49) / 0.29)
    + 0.018 * pleat(u - 0.51 - 0.35 * v + 0.018 * cos(v * 24), 0.013) * puff((v - 0.59) / 0.23);
  const fold = 0.063 * Math.tanh((ridges + ripple) / 0.072) * (1 - 0.7 * ease(v, 0.72, 1)) * (1 - 0.47 * edge);
  const lift = 0.010 + fold;
  surface.y += lift * cos(bend) + 0.005 * edge;
  surface.z += Math.sign(z) * lift * edge;
  return { pos: surface, foldNorm: min(1, fold / 0.065), edge };
}

// ---------------------------------------------------------------------------
// 3. SOFT PILLOW CONTACT AO FOR DUVET
// ---------------------------------------------------------------------------
function pillowContactShade(p) {
  const row = (xFront, halfW) =>
    puff((p.x - xFront) / 0.085) * puff(max(0.0, abs(p.z - PILLOW_CZ) - halfW) / 0.08);
  return 0.42 * max(row(1.00, 0.60), row(1.06, 0.46));
}

// ---------------------------------------------------------------------------
// 4. CLOTH SHEET + SEWN TUBE-GEOMETRY HEM BINDING BUILDER
// ---------------------------------------------------------------------------
function reverseWinding(geo) {
  const idx = geo.index.array;
  for (let i = 0; i < idx.length; i += 3) {
    [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
  }
}

function buildDuvet(group, cloth, hemCloth) {
  const wSegs = 144;
  const hSegs = 110;
  const geo = new THREE.PlaneGeometry(1, 1, wSegs, hSegs);
  // Grid rows run toward +X and columns toward +Z. Face the weave upward.
  reverseWinding(geo);
  const { position, uv } = geo.attributes;
  const shading = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3);

  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i);
    const v = 1.0 - uv.getY(i);
    const p = duvetPoint(u, v);
    position.setXYZ(i, p.x, p.y, p.z);
    // Physical world-scaled cloth UVs (1.82 m width x 1.31 m length) for isotropic percale weave
    uv.setXY(i, u * 1.82, v * 1.31);

    // Multi-source soft vertex-color contact AO:
    // - front pillow shadow along cuff
    // - cuff fold tuck shadow groove (v ~ 0.16) + gentle sunlit rolled cuff crown lift
    // - under-throw blanket contact shadow
    // - lower mattress-to-plinth tuck shadow (Y < 0.46)
    const cuffShadow = 0.25 * puff((v - 0.162) / 0.032) * (1.0 - ease(abs(p.z - BED_CZ), 0.85, 1.02));
    const cuffCrown = 0.045 * puff((v - 0.082) / 0.055) * (1.0 - ease(abs(p.z - BED_CZ), 0.86, 1.06));
    const throwOverlap = 0.46 * throwCoverage(u, p.x, 0.046) + 0.11 * throwCoverage(u, p.x, 0.13);
    const hemTuck = 0.18 * ease(0.47 - p.y, 0.0, 0.12);
    const shade = max(0.36, 0.95 + cuffCrown - pillowContactShade(p) - cuffShadow - throwOverlap - hemTuck);
    setWarmShade(shading, i, shade, 1.0);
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
  scaleTubeUVs(trimGeo, 6.2, 0.08);
  const trimPos = trimGeo.attributes.position;
  const trimShade = new THREE.BufferAttribute(new Float32Array(trimPos.count * 3), 3);
  for (let i = 0; i < trimPos.count; i++) {
    const py = trimPos.getY(i);
    const hemDrop = 0.16 * ease(0.47 - py, 0.0, 0.12);
    setWarmShade(trimShade, i, max(0.58, 0.87 - hemDrop), 1.05);
  }
  trimGeo.setAttribute('color', trimShade);
  const trimMesh = new THREE.Mesh(trimGeo, hemCloth);
  trimMesh.name = 'KidsBed_DuvetHem';
  trimMesh.castShadow = true;
  trimMesh.receiveShadow = true;
  group.add(trimMesh);
}

function buildThrowBlanket(group, cloth, trimCloth) {
  const wSegs = 144;
  const hSegs = 72;
  const geo = new THREE.PlaneGeometry(1, 1, wSegs, hSegs);
  // Grid rows run toward +X and columns toward +Z. Face the weave upward.
  reverseWinding(geo);
  const { position, uv } = geo.attributes;
  const shading = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3);

  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i);
    const v = 1.0 - uv.getY(i);
    const { pos, foldNorm, edge } = throwSample(u, v);
    position.setXYZ(i, pos.x, pos.y, pos.z);
    // Physical cloth aspect ratio (1.95 m across bed x 0.68 m along length) for undistorted wool twill
    uv.setXY(i, u * 1.95, v * 0.68);

    // Shadow the hollows between the wool ridges and the stitched return,
    // lifting sunlit crests smoothly to match the reference marled wool folds.
    const valleyDarken = (1.0 - foldNorm) * 0.36 * (1.0 - 0.30 * edge);
    const crestLift = foldNorm * 0.24;
    const seam = 0.16 * puff((min(v, 1 - v) - 0.028) / 0.010);
    const edgeDropShade = 0.15 * ease(0.46 - pos.y, 0.0, 0.11);
    const shade = max(0.42, 0.96 - valleyDarken + crestLift - edgeDropShade - seam);
    setWarmShade(shading, i, shade, 0.95);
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
  const trimGeo = new THREE.TubeGeometry(binding, edgePts.length * 2, 0.0035, 6, true);
  scaleTubeUVs(trimGeo, 5.2, 0.10);
  const trimPos = trimGeo.attributes.position;
  const trimShade = new THREE.BufferAttribute(new Float32Array(trimPos.count * 3), 3);
  for (let i = 0; i < trimPos.count; i++) {
    const py = trimPos.getY(i);
    const drop = 0.14 * ease(0.46 - py, 0.0, 0.11);
    setWarmShade(trimShade, i, max(0.58, 0.88 - drop), 0.95);
  }
  trimGeo.setAttribute('color', trimShade);
  const trimMesh = new THREE.Mesh(trimGeo, trimCloth);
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
function addPinchedPillow(parent, fabric, opts) {
  const { w, h, d, x, y, z, lean, yaw = 0, tilt = 0, shadeTopY = 0.78, name = 'KidsBed_Pillow' } = opts;

  const group = new THREE.Group();
  group.name = name;
  group.position.set(x, y, z);
  // Order YXZ: first rotate local +Z (front face) to +X (+PI/2 + yaw), then lean top back (-X) via -lean
  group.rotation.order = 'YXZ';
  const phase = x * 17.3 + z * 11.7;
  group.rotation.set(-lean, PI * 0.5 + yaw + 0.04 * sin(phase), tilt);

  // Press both sides of each cushion against the same inclined contact
  // plane as its neighbour. Ease into compression over the last 25 mm
  // to keep the fabric round at the boundary of each contact patch.
  const toLocal = group.quaternion.clone().invert();
  const pt = new THREE.Vector3();
  const compress = d => d < -0.025 ? 0 : d > 0.025 ? d : (d + 0.025) ** 2 / 0.1;
  function settle(px, py, pz) {
    pt.set(px, py, pz).applyQuaternion(group.quaternion).add(group.position);
    // Settle the lower third into a flat, load-bearing base while retaining
    // the uneven profile of the upper corners.
    pt.y -= 0.035 * (1 - ease(pt.y, 0.565, 0.775));
    pt.y += compress(MAT_TOP - 0.012 - pt.y);
    const tiltOffset = 0.59 * (pt.y - 0.75);
    const depth = pt.x + tiltOffset;
    pt.x += compress(opts.back - depth) - compress(depth - opts.front);
    pt.x -= compress(pt.x - 1.048);
    return pt.sub(group.position).applyQuaternion(toLocal);
  }

  function applyContactAO(geo, isWelt = false, microCrease = null) {
    const p = geo.attributes.position;
    const shades = new THREE.BufferAttribute(new Float32Array(3 * p.count), 3);
    for (let i = 0; i < p.count; i++) {
      const ly = p.getY(i);
      const lz = p.getZ(i);
      const worldH = (p.getX(i) * sin(tilt) + ly * cos(tilt)) * cos(lean) + lz * sin(lean) + y;
      // Soft contact shadow where lower edge nests in mattress/duvet & behind the next pillow row
      const overlap = ease(worldH, shadeTopY - 0.075, shadeTopY + 0.065);
      const baseContact = ease(worldH, MAT_TOP + 0.01, MAT_TOP + 0.14);
      const backShade = 0.88 + 0.12 * ease(lz, -d * 0.45, d * 0.35);
      const creaseFactor = microCrease ? microCrease[i] : 1.0;
      const light = (isWelt ? 0.76 : 0.96) * (0.56 + 0.44 * overlap) * (0.50 + 0.50 * baseContact) * backShade * creaseFactor;
      setWarmShade(shades, i, light, 1.05);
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
    const microCrease = new Float32Array(p.count);

    for (let i = 0; i < p.count; i++) {
      // Concentrate mesh vertices tightly around the curved return into the pinched seam
      const u = sin((p.getX(i) * PI) * 0.5);
      const v = sin((p.getY(i) * PI) * 0.5);
      const a = 1.0 - u * u;
      const b = 1.0 - v * v;

      // Soft organic corner rounding + gentle center top slouch dip
      const radius = h * (0.065 + 0.06 * max(0, -v) + 0.015 * sin(phase + u + v));
      const cx = max(0.0, 1.0 - ((1.0 - abs(u)) * w) / (2.0 * radius));
      const cy = max(0.0, 1.0 - ((1.0 - abs(v)) * h) / (2.0 * radius));
      const corner = radius * (1.0 - Math.SQRT1_2) * cx * cx * cy * cy;

      const dip = (0.125 + 0.030 * sin(phase)) * puff((u - 0.20 * cos(phase)) / 0.28);
      const px = u * w * 0.5 * (1.0 - 0.062 * b + 0.012 * sin(7.0 * v + phase) * b) - Math.sign(u) * corner;
      const py = v * h * 0.5 * (1.0 + 0.020 * a - dip * max(0.0, v))
        - Math.sign(v) * corner
        + 0.015 * h * sin(6.0 * u + phase)
        + 0.006 * h * cos(12.0 * u - phase);

      // Broad down loft, diagonal tension creases & subtle pinched seam inset groove
      const edgeDist = min((1.0 - abs(u)) * w, (1.0 - abs(v)) * h) * 0.5;
      const seamInset = puff((edgeDist - 0.014) / 0.006);
      const fill = pow(max(0.0, a * b), 0.52) * (1.0 + 0.075 * (1.0 - a * b)) * (1.0 - 0.14 * seamInset);

      const fold = (t) => 0.36 * puff((t - 0.10) / 0.09) - puff(t / 0.058);
      const tension = fold(v - 0.31 + 0.14 * sin(phase + u) - 0.45 * a)
        + 0.72 * fold(v + 0.37 + 0.10 * cos(phase) - 0.28 * a);
      const crease = fold(u - 0.56 + 0.08 * sin(phase) + 0.22 * b)
        + 0.76 * fold(u + 0.62 + 0.08 * cos(phase) - 0.27 * b);

      const loft = 0.52 + 0.032 * sin(4.0 * u + phase + v) + 0.014 * cos(7.0 * v - 3.0 * u + phase)
        + 0.17 * tension * exp(-a * 1.85) + 0.16 * crease * exp(-b * 1.9)
        - 0.055 * puff((u - 0.22 * cos(phase) + 0.09 * b) / 0.085) * max(0.0, v)
        + 0.045 * sin(16.0 * u + phase + v * 3.0) * max(0.0, -v);

      const seamWave = 0.009 * sin(4.0 * u + phase + v) + 0.004 * cos(6.0 * v + phase);
      const depth = d * fill * loft;

      // Subtle micro-occlusion inside pinched seam groove & diagonal tension valleys
      const valley = max(0.0, -(tension * exp(-a * 1.85) + crease * exp(-b * 1.9)));
      microCrease[i] = max(0.84, 1.0 - 0.09 * seamInset - 0.075 * min(1.0, valley) + 0.025 * a * b);

      // Edge-wrapped textile UVs so linen/bouclé grain wraps naturally around corners
      uvAttr.setXY(
        i,
        2.0 * px + 0.5 + phase * 0.36 + u * d * 0.38 * (1.0 - sqrt(max(0.0, a))),
        2.0 * py + 0.5 + v * d * 0.38 * (1.0 - sqrt(max(0.0, b)))
      );
      const settled = settle(px, py, seamWave + side * depth);
      p.setXYZ(i, settled.x, settled.y, settled.z);
    }

    if (side < 0) {
      reverseWinding(geo);
    } else {
      for (let i = 0; i < segW; i++) edgePts.push(new THREE.Vector3().fromBufferAttribute(p, i));
      for (let i = 0; i < segH; i++) edgePts.push(new THREE.Vector3().fromBufferAttribute(p, (segW + 1) * i + segW));
      for (let i = segW; i > 0; i--) edgePts.push(new THREE.Vector3().fromBufferAttribute(p, (segW + 1) * segH + i));
      for (let i = segH; i > 0; i--) edgePts.push(new THREE.Vector3().fromBufferAttribute(p, (segW + 1) * i));
    }

    geo.computeVertexNormals();
    group.add(applyContactAO(geo, false, microCrease));
  }

  // Sewn perimeter piping cord around pillow seam
  const weltGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edgePts, true), 210, 0.0027, 7, true);
  scaleTubeUVs(weltGeo, 2.0 * (w + h) * 1.4, 0.06);
  group.add(applyContactAO(weltGeo, true));
  parent.add(group);
}

// ---------------------------------------------------------------------------
// PUBLIC ENTRY POINT
// ---------------------------------------------------------------------------
export function addKidsBedding(parent, mats) {
  const bedding = new THREE.Group();
  bedding.name = 'KidsSuite_Bedding';

  const fabrics = createKidsBeddingMaterials(mats);

  buildDuvet(bedding, fabrics.duvetMat, fabrics.duvetHemMat);
  buildThrowBlanket(bedding, fabrics.throwMat, fabrics.throwTrimMat);

  // Low, overlapping rows with progressively more recline toward the cuff.
  // Vary the two halves slightly as each cushion bears a different load.
  const rows = [
    { label: 'Back', back: 0.38, front: 0.615, mat: fabrics.pillowBackMat, x: 0.534, y: 0.723, w: 0.82, h: 0.480, d: 0.182,
      offset: 0.437, lean: 0.50, yaw: 0.048, tilt: 0.042, shadeTopY: 0.91 },
    { label: 'Mid', back: 0.616, front: 0.79, mat: fabrics.pillowMidMat, x: 0.726, y: 0.704, w: 0.75, h: 0.456, d: 0.172,
      offset: 0.398, lean: 0.58, yaw: -0.044, tilt: -0.052, shadeTopY: 0.84 },
    { label: 'Front', back: 0.791, front: 1.1, mat: fabrics.pillowFrontMat, x: 0.91, y: 0.687, w: 0.574, h: 0.386, d: 0.158,
      offset: 0.317, lean: 0.62, yaw: 0.088, tilt: 0.063, shadeTopY: 0.71 },
  ];
  for (const row of rows) {
    for (const [idx, sign] of [-1, 1].entries()) {
      addPinchedPillow(bedding, row.mat, {
        ...row, name: `KidsBed_Pillow${row.label}_${idx}`,
        x: row.x + sign * 0.009,
        z: PILLOW_CZ + sign * row.offset,
        lean: row.lean + sign * 0.035,
        yaw: row.yaw * sign,
        tilt: row.tilt * sign,
      });
    }
  }

  parent.add(bedding);
  return bedding;
}
