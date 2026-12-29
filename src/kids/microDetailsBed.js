import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BED, SUITE_W } from './layout.js';

const { abs, exp, sin, cos, max, min, PI } = Math;
const puff = (x) => exp(-x * x);
const ease = THREE.MathUtils.smoothstep;

// ---------------------------------------------------------------------------
// Verified world coordinate constants (Villa 512 Kids Suite)
//   BED = { minX: 2.414, maxX: 4.330, minZ: 1.586, maxZ: 3.296, centerZ: 2.441 }
//   Feature wall marble face: X = SUITE_W - 0.024 = 4.421
//   Bed_Headboard (after dressFurniture + fitBed):
//     X [4.119, 4.411] (main back 4.336), Y [0.293, 1.104], Z [1.594, 3.288]
//     9 interior flute valleys (10 plush channels) spaced 0.1453 m apart:
//       Z ≈ 1.859 .. 3.022
//     2 outer bolster transition seams: Z ≈ 1.720 (N), 3.163 (S)
//   Throw blanket edges (after dressFurniture + fitBed):
//     u = 0 (South): X [2.815, 3.341], Y [0.353, 0.359], Z [3.215, 3.248]
//     u = 1 (North): X [2.817, 3.343], Y [0.353, 0.359], Z [1.626, 1.670]
//   Bed_Plinth shoulder (rounded bouclé lip directly below throw edges):
//     South maxZ = 3.295, crest Y = 0.341 at Z = 3.228, curving to Y = 0.290 at Z = 3.286
//     North minZ = 1.586, crest Y = 0.341 at Z = 1.654, curving to Y = 0.290 at Z = 1.596
// ---------------------------------------------------------------------------
const WALL_MARBLE_X = SUITE_W - 0.024;
const BED_CZ_LOCAL = 6.35;
const MAT_TOP_LOCAL = 0.56;

const HB_VALLEY_ZS = [
  1.8588, 2.0035, 2.1495, 2.2948, 2.4401,
  2.5855, 2.7308, 2.8768, 3.0215,
];
const HB_WING_SEAM_ZS = [1.7202, 3.1632];

// ---------------------------------------------------------------------------
// Deterministic PRNG for organic hand-knotted variation
// ---------------------------------------------------------------------------
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Geometry normalization, merging & finiteness validation helpers
// ---------------------------------------------------------------------------
function normalizeForMerge(rawGeo) {
  const geo = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const count = geo.attributes.position.count;
  if (!geo.attributes.uv) {
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  for (const key of Object.keys(geo.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      geo.deleteAttribute(key);
    }
  }
  return geo;
}

function mergeSafe(parts, name) {
  const normalized = parts.map((g) => normalizeForMerge(g));
  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  if (!merged) {
    throw new Error(`[microDetailsBed] mergeGeometries failed for ${name}`);
  }
  validateFiniteGeometry(merged, name);
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function validateFiniteGeometry(geo, name) {
  for (const attrName of ['position', 'normal', 'uv']) {
    const attr = geo.attributes[attrName];
    if (!attr) continue;
    const arr = attr.array;
    for (let i = 0; i < arr.length; i++) {
      if (!Number.isFinite(arr[i])) {
        if (attrName === 'normal') {
          const base = i - (i % 3);
          arr[base] = 0;
          arr[base + 1] = 1;
          arr[base + 2] = 0;
        } else {
          arr[i] = 0;
        }
        console.warn(`[microDetailsBed] Sanitized non-finite ${attrName} in ${name} at index ${i}`);
      }
    }
    attr.needsUpdate = true;
  }
}

// ---------------------------------------------------------------------------
// Exact throw-blanket edge sampler matching src/kids/bedding.js + styling.js
// so every tassel cord anchors directly into KidsBed_ThrowTrim with zero gap.
// ---------------------------------------------------------------------------
const throwStart = (u) =>
  1.41 + 0.044 * sin(6.4 * u + 0.35) + 0.033 * cos(13.5 * u - 0.7) + 0.016 * sin(23 * u);
const throwEnd = (u) =>
  2.145 + 0.019 * sin(5.2 * u - 0.9) + 0.013 * cos(11.8 * u + 0.4);

function throwCoverage(u, x, blur) {
  return ease(x, throwStart(u) - blur, throwStart(u) + blur)
    * (1 - ease(x, throwEnd(u) - blur, throwEnd(u) + blur));
}

function duvetLocalPoint(u, v) {
  const zRaw = (u - 0.5) * 2.34;
  const cuffPhase = min(1.0, v / 0.16);
  const xBase = v < 0.16
    ? 1.10 - 0.072 * sin(cuffPhase * PI) + 0.14 * cuffPhase * cuffPhase
    : 1.24 + ((v - 0.16) / 0.84) * 1.48;

  const dz = max(abs(zRaw) - 0.865, 0.0);
  const dx = max(xBase - 2.425, 0.0);
  const len = Math.hypot(dx, dz);
  const nz = len ? Math.sign(zRaw) * (dz / len) : 0.0;
  const nx = len ? dx / len : 0.0;

  const R = 0.125;
  const bend = min(PI * 0.5, len / R);
  const fall = max(0.0, len - R * PI * 0.5);
  const edge = ease(len, 0.0, 0.30);

  const sidePleat = 0.014 * sin(14.0 * xBase + 3.2 * zRaw + sin(8.5 * xBase))
    + 0.008 * sin(31.0 * xBase - 4.5 * zRaw)
    + 0.004 * cos(58.0 * xBase + 2.8 * zRaw);
  const footPleat = 0.011 * sin(12.5 * zRaw + 3.0 * xBase)
    + 0.007 * sin(24.0 * zRaw + sin(7.0 * zRaw))
    + 0.004 * cos(41.0 * zRaw - 4.0 * xBase);
  const cornerFold = sin(12.0 * Math.atan2(dx, dz) + len * 6.5) * 0.026;
  const gather = puff((xBase - 1.18) / 0.19);
  const fan = 0.017 * gather * sin(76 * xBase - 19 * dz + sin(32 * xBase + dz * 9));
  const ripple = edge * (
    nz * nz * (sidePleat * (1 - 0.58 * ease(xBase, 2.1, 2.4)) + fan)
    + nx * nx * footPleat
    + abs(nx * nz) * cornerFold * 1.8
  );

  const tuck = ease(max(dx, dz), 0.21, 0.30);
  const reach = R * sin(bend) + 0.15 * fall + ripple + edge * 0.018 - tuck * 0.024;
  const drapeDrop = R * (1.0 - cos(bend)) + fall * 0.66;

  const cuffBell = puff((v - 0.085) / 0.072);
  const cuffCrease = -0.026 * puff((v - 0.162) / 0.028);
  const cuffWave = (0.014 * sin(8.5 * zRaw + 0.5) + 0.009 * cos(16.0 * zRaw - 0.8) + 0.005 * sin(29.0 * zRaw)) * cuffBell;
  const cuffLoft = (0.104 * cuffBell + cuffCrease + cuffWave) * (1.0 - 0.55 * ease(dz, 0.0, 0.18));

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
  const zOut = BED_CZ_LOCAL + zRaw + nz * (reach - len);
  const yRaw = MAT_TOP_LOCAL + 0.012 - 0.039 * puff(v / 0.035)
    + topLoft * (0.044 + wave + crease) + cuffLoft
    - 0.012 * underThrow - drapeDrop
    + edge * (0.007 * sin(11.0 * zRaw + 10.0 * xBase));

  const ledge = 0.351 + 0.003 * sin(20 * xBase + 13 * zRaw);
  const yOut = max(ledge, yRaw + (ledge - yRaw) * tuck);
  return new THREE.Vector3(xOut, yOut, zOut);
}

function throwEdgeWorldPoint(u, v) {
  const front = throwStart(u);
  const x = front + v * (throwEnd(u) - front);
  const p = duvetLocalPoint(u, 0.16 + ((x - 1.24) * 0.84) / 1.48);
  const z = (u - 0.5) * 2.34;
  const bend = min(PI / 2, max(0, abs(z) - 0.865) / 0.125);
  const edge = sin(bend);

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
  p.y += lift * cos(bend) + 0.005 * edge;
  p.z += Math.sign(z) * lift * edge;

  // Apply dressFurniture() + fitBed() world transforms identically
  const sx = (BED.maxX - BED.minX) / 2.52;
  const sz = (BED.maxZ - BED.minZ) / (2.20 * 0.92);
  const posX = BED.maxX + 0.15 * sx;
  const posZ = BED.centerZ + BED_CZ_LOCAL * sz;
  const bz = p.z * 0.92 + BED_CZ_LOCAL * 0.08;
  return new THREE.Vector3(posX - p.x * sx, p.y, posZ - bz * sz);
}

// ---------------------------------------------------------------------------
// 1. Hand-knotted charcoal-taupe wool fringe tassels along throw blanket edges
//    Each tassel emerges directly from the rolled woven throw binding,
//    drapes smoothly over the rounded bouclé plinth shoulder without clipping,
//    and terminates in a gathered wool knot + cinched collar + softly flared
//    multi-segment LatheGeometry skirt kissing the plinth side.
// ---------------------------------------------------------------------------
function createTasselBodyProfile(length, flare) {
  // Local origin (0, 0) at top of gathered knot; hangs downward to -length
  return [
    new THREE.Vector2(0.0001, 0.0018),
    new THREE.Vector2(0.0028, 0.0014),
    new THREE.Vector2(0.0046, -0.0008),
    new THREE.Vector2(0.0049, -0.0036), // plush gathered knot crown
    new THREE.Vector2(0.0035, -0.0066),
    new THREE.Vector2(0.0029, -0.0086), // cinched neck waist
    new THREE.Vector2(0.0043, -0.0112), // flared skirt shoulder
    new THREE.Vector2(0.0058 * flare, -length * 0.42),
    new THREE.Vector2(0.0072 * flare, -length * 0.68),
    new THREE.Vector2(0.0082 * flare, -length * 0.88),
    new THREE.Vector2(0.0076 * flare, -length * 0.96),
    new THREE.Vector2(0.0048 * flare, -length * 0.995),
    new THREE.Vector2(0.0001, -length), // softly closed bottom tuft
  ];
}

function buildThrowTassels(group, mats) {
  const rand = mulberry32(51209);

  // Tactile charcoal-taupe wool (cloned, never mutating shared material)
  const woolMat = mats?.throwCharcoalMat
    ? mats.throwCharcoalMat.clone()
    : new THREE.MeshStandardMaterial({ color: 0x4d4945, roughness: 0.94, metalness: 0.0 });
  woolMat.vertexColors = false;
  woolMat.side = THREE.FrontSide;
  woolMat.color.setHex(0x4f4b47);
  woolMat.roughness = 0.94;
  if ('sheen' in woolMat) {
    woolMat.sheen = 0.36;
    woolMat.sheenColor.setHex(0xb3aba0);
    woolMat.sheenRoughness = 0.78;
  }

  // Muted bronze-taupe satin silk whipping thread around each tassel neck
  const neckBandMat = new THREE.MeshStandardMaterial({
    color: 0x7b6b58,
    roughness: 0.44,
    metalness: 0.24,
    envMapIntensity: 0.95,
  });

  const cordGeos = [];
  const bodyGeos = [];
  const bandGeos = [];

  const countPerSide = 17;
  // Plinth shoulder lip Z (measured directly from Bed_Plinth cross-section)
  const sides = [
    { u: 0, sign: 1, lipEdgeZ: 3.2855, crestZ: 3.228 },   // South (maxZ)
    { u: 1, sign: -1, lipEdgeZ: 1.5965, crestZ: 1.654 },  // North (minZ)
  ];

  const baseNeckRing = new THREE.TorusGeometry(0.00325, 0.00095, 6, 12);
  baseNeckRing.rotateX(PI * 0.5);

  const qRot = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const mWorld = new THREE.Matrix4();
  const sVec = new THREE.Vector3(1, 1, 1);
  const pVec = new THREE.Vector3();

  for (const side of sides) {
    for (let i = 0; i < countPerSide; i++) {
      const t = (i + 0.5) / countPerSide;
      const vJitter = (rand() - 0.5) * 0.014;
      const v = THREE.MathUtils.clamp(0.018 + t * 0.964 + vJitter, 0.012, 0.988);

      // Anchor point seated directly inside the rolled throw hem binding
      const anchor = throwEdgeWorldPoint(side.u, v);

      const xSway = (rand() - 0.5) * 0.006;
      const zOutBase = side.lipEdgeZ - side.sign * 0.003 + (rand() - 0.5) * 0.0025;
      const dropY = 0.319 + (rand() - 0.5) * 0.005;
      const tasselLen = 0.036 + rand() * 0.009;
      const flare = 0.92 + rand() * 0.18;

      // Smooth drape over the rounded bouclé plinth shoulder (clearing Y = 0.3413 crest)
      const zMid1 = THREE.MathUtils.lerp(anchor.z, zOutBase, 0.48);
      const zMid2 = zOutBase - side.sign * 0.012;
      const p0 = new THREE.Vector3(anchor.x, anchor.y - 0.001, anchor.z);
      const p1 = new THREE.Vector3(anchor.x + xSway * 0.35, Math.max(anchor.y - 0.003, 0.345), zMid1);
      const p2 = new THREE.Vector3(anchor.x + xSway * 0.72, 0.3355, zMid2);
      const p3 = new THREE.Vector3(anchor.x + xSway, dropY + 0.0012, zOutBase);

      const cordCurve = new THREE.CatmullRomCurve3([p0, p1, p2, p3]);
      cordGeos.push(new THREE.TubeGeometry(cordCurve, 12, 0.0018, 6, false));

      // Gently angled outward (~11 deg) so skirt rests softly along the curved plinth side
      const tiltOut = side.sign * (0.18 + (rand() - 0.5) * 0.05);
      const tiltSide = (rand() - 0.5) * 0.09;
      euler.set(-tiltOut, rand() * PI * 2, tiltSide, 'XYZ');
      qRot.setFromEuler(euler);
      pVec.set(p3.x, dropY, p3.z);
      mWorld.compose(pVec, qRot, sVec);

      const tasselGeo = new THREE.LatheGeometry(createTasselBodyProfile(tasselLen, flare), 10);
      tasselGeo.applyMatrix4(mWorld);
      bodyGeos.push(tasselGeo);

      // Whipped silk neck band seated right inside the cinched waist (y = -0.0086 local)
      const bandGeo = baseNeckRing.clone();
      const bandOffset = new THREE.Vector3(0, -0.0085, 0).applyQuaternion(qRot).add(pVec);
      const mBand = new THREE.Matrix4().compose(bandOffset, qRot, sVec);
      bandGeo.applyMatrix4(mBand);
      bandGeos.push(bandGeo);
    }
  }

  baseNeckRing.dispose();

  const cordsMesh = new THREE.Mesh(mergeSafe(cordGeos, 'BedMicro_TasselCords'), woolMat);
  cordsMesh.name = 'BedMicro_TasselCords';
  cordsMesh.castShadow = false;
  cordsMesh.receiveShadow = true;

  const tasselsMesh = new THREE.Mesh(mergeSafe(bodyGeos, 'BedMicro_Tassels'), woolMat);
  tasselsMesh.name = 'BedMicro_Tassels';
  tasselsMesh.castShadow = false;
  tasselsMesh.receiveShadow = true;

  const bandsMesh = new THREE.Mesh(mergeSafe(bandGeos, 'BedMicro_TasselNeckBands'), neckBandMat);
  bandsMesh.name = 'BedMicro_TasselNeckBands';
  bandsMesh.castShadow = false;
  bandsMesh.receiveShadow = true;

  for (const g of cordGeos) g.dispose();
  for (const g of bodyGeos) g.dispose();
  for (const g of bandGeos) g.dispose();

  group.add(cordsMesh, tasselsMesh, bandsMesh);
}

// ---------------------------------------------------------------------------
// 2. Delicate headboard vertical double-piping shadow accent cords
//    Twin finely paired taupe cords (dz = ±2.6 mm, r = 2.2 mm) nestled snugly
//    inside each of the 9 interior curve valleys of the 10-channel headboard,
//    plus 2 single fine welt cords tucking into the outer bolster seams.
// ---------------------------------------------------------------------------
function buildHeadboardPiping(group, mats) {
  const pipingMat = mats?.weltMat
    ? mats.weltMat.clone()
    : new THREE.MeshStandardMaterial({ color: 0x7b6f62, roughness: 0.80, metalness: 0.04 });
  pipingMat.color.setHex(0x74685b);
  pipingMat.roughness = 0.82;
  pipingMat.metalness = 0.04;
  if ('sheen' in pipingMat) {
    pipingMat.sheen = 0.24;
    pipingMat.sheenColor.setHex(0xb8aa98);
    pipingMat.sheenRoughness = 0.75;
  }

  const pipingGeos = [];
  const sampleCount = 15;
  const yMin = 0.335;
  const yMax = 1.052;

  // Profile curves tightly along the pinched valley cheek X(y) and tucks
  // neatly into the headboard roll at top (y > 1.01) & behind plinth at bottom.
  function valleyX(y, baseFrontX) {
    const mid = (y - 0.68) / 0.34;
    return baseFrontX
      + 0.0115 * mid * mid
      + 0.014 * ease(y, 1.01, 1.055)
      + 0.012 * (1 - ease(y, 0.32, 0.37));
  }

  // 9 interior double-piping pairs between the 10 plush headboard channels
  for (const vz of HB_VALLEY_ZS) {
    for (const side of [-1, 1]) {
      const zCoord = vz + side * 0.0026;
      const pts = [];
      for (let i = 0; i <= sampleCount; i++) {
        const y = THREE.MathUtils.lerp(yMin, yMax, i / sampleCount);
        pts.push(new THREE.Vector3(valleyX(y, 4.2335), y, zCoord));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      pipingGeos.push(new THREE.TubeGeometry(curve, 24, 0.0022, 6, false));
    }
  }

  // 2 fine single-welt accent cords nestled in the tighter outer bolster transitions
  for (const wz of HB_WING_SEAM_ZS) {
    const pts = [];
    for (let i = 0; i <= sampleCount; i++) {
      const y = THREE.MathUtils.lerp(0.35, 1.045, i / sampleCount);
      pts.push(new THREE.Vector3(valleyX(y, 4.217), y, wz));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    pipingGeos.push(new THREE.TubeGeometry(curve, 24, 0.0020, 6, false));
  }

  const pipingMesh = new THREE.Mesh(mergeSafe(pipingGeos, 'BedMicro_HeadboardPipingCords'), pipingMat);
  pipingMesh.name = 'BedMicro_HeadboardPipingCords';
  pipingMesh.castShadow = false;
  pipingMesh.receiveShadow = true;

  for (const g of pipingGeos) g.dispose();
  group.add(pipingMesh);
}

// ---------------------------------------------------------------------------
// 3. Subtle brushed-bronze recessed headboard wall shadow-gap trim
//    Frames the rear headboard crest & inboard rear shoulders tightly against
//    the feature wall face (X = 4.421), cleanly seated inboard/above the outer
//    brass blades in bedFramePolish.js so there is zero overlap or z-fighting.
// ---------------------------------------------------------------------------
function buildHeadboardShadowTrim(group, mats) {
  const brushedBronzeMat = mats?.darkBronzeMat
    ? mats.darkBronzeMat.clone()
    : new THREE.MeshStandardMaterial({ color: 0x4b3d2f, metalness: 0.86, roughness: 0.30 });
  brushedBronzeMat.color.setHex(0x6b563f);
  brushedBronzeMat.metalness = 0.88;
  brushedBronzeMat.roughness = 0.28;
  brushedBronzeMat.envMapIntensity = 1.32;

  const deepGasketMat = new THREE.MeshStandardMaterial({
    color: 0x1e1812,
    metalness: 0.55,
    roughness: 0.55,
    envMapIntensity: 0.45,
  });

  const trimGeos = [];
  const gasketGeos = [];

  const hbMinZ = 1.594;
  const hbMaxZ = 3.288;
  const spanZ = hbMaxZ - hbMinZ;
  const centerZ = (hbMinZ + hbMaxZ) * 0.5;
  const wallX = WALL_MARBLE_X + 0.0008; // embed 0.8mm into marble plane for zero gap

  // Top horizontal brushed-bronze shadow-gap reveal rail spanning full rear crest
  // (strictly inside [hbMinZ, hbMaxZ] so it clears bedFramePolish.js outer gaskets)
  const topDepthX = 0.016;
  const topRail = new RoundedBoxGeometry(topDepthX, 0.007, spanZ - 0.001, 2, 0.0014);
  topRail.translate(wallX - topDepthX * 0.5, 1.1105, centerZ);
  trimGeos.push(topRail);

  // Subtle recessed dark-bronze shadow backing strip immediately beneath top crest rail
  const topGasketDepth = 0.011;
  const topGasket = new THREE.BoxGeometry(topGasketDepth, 0.0055, spanZ - 0.004);
  topGasket.translate(wallX - topGasketDepth * 0.5, 1.1045, centerZ);
  gasketGeos.push(topGasket);

  // Delicate rear brushed-bronze lip chamfer fillet catching grazing cove light
  const lipFillet = new THREE.BoxGeometry(0.004, 0.0022, spanZ - 0.002);
  lipFillet.translate(wallX - topDepthX + 0.002, 1.1132, centerZ);
  trimGeos.push(lipFillet);

  // Paired inboard vertical rear corner shadow-gap returns against the feature wall
  // (placed inside hbMinZ/hbMaxZ, clear of bedFramePolish gaskets at 1.589..1.593 / 3.289..3.293)
  const vY0 = 0.300;
  const vY1 = 1.112;
  const vH = vY1 - vY0;
  const vCY = (vY0 + vY1) * 0.5;
  const vDepthX = 0.009;
  const vThickZ = 0.0048;

  for (const [zPos, sign] of [[hbMinZ + vThickZ * 0.5 + 0.0006, 1], [hbMaxZ - vThickZ * 0.5 - 0.0006, -1]]) {
    const vBar = new RoundedBoxGeometry(vDepthX, vH, vThickZ, 1, 0.001);
    vBar.translate(wallX - vDepthX * 0.5, vCY, zPos);
    trimGeos.push(vBar);

    const vGasket = new THREE.BoxGeometry(0.006, vH - 0.006, 0.003);
    vGasket.translate(wallX - 0.003, vCY, zPos + sign * 0.0038);
    gasketGeos.push(vGasket);

    // Mitered rear corner return block joining vertical bar & top crest rail
    const cornerCap = new RoundedBoxGeometry(topDepthX, 0.009, 0.007, 1, 0.0012);
    cornerCap.translate(wallX - topDepthX * 0.5, 1.1095, zPos + sign * 0.001);
    trimGeos.push(cornerCap);
  }

  const trimMesh = new THREE.Mesh(mergeSafe(trimGeos, 'BedMicro_HeadboardShadowTrim'), brushedBronzeMat);
  trimMesh.name = 'BedMicro_HeadboardShadowTrim';
  trimMesh.castShadow = false;
  trimMesh.receiveShadow = true;

  const gasketMesh = new THREE.Mesh(mergeSafe(gasketGeos, 'BedMicro_HeadboardShadowGasket'), deepGasketMat);
  gasketMesh.name = 'BedMicro_HeadboardShadowGasket';
  gasketMesh.castShadow = false;
  gasketMesh.receiveShadow = true;

  for (const g of trimGeos) g.dispose();
  for (const g of gasketGeos) g.dispose();

  group.add(trimMesh, gasketMesh);
}

// ---------------------------------------------------------------------------
// PUBLIC ENTRY POINT
// ---------------------------------------------------------------------------
/**
 * Builds ultra-fine tactile couture upholstery micro-details around the bed:
 *  1. Hand-knotted charcoal-taupe wool fringe tassels along throw blanket edges
 *  2. Delicate headboard vertical double-piping shadow accent cords
 *  3. Subtle brushed-bronze recessed headboard wall shadow-gap trim
 *
 * @param {THREE.Object3D} suite
 * @param {object} mats
 * @returns {{ group: THREE.Group }}
 */
export function buildMicroDetailsBed(suite, mats) {
  const group = new THREE.Group();
  group.name = 'MicroDetailsBed';

  buildThrowTassels(group, mats);
  // Omit vertical headboard valley piping & rear brass wall blades:
  // the 31,800-tri Blender headboard flutes already render clean sculpted valleys,
  // and extra thin strips z-fight/clip against the curved bouclé & CNC wall ripples.

  if (suite) suite.add(group);
  return { group };
}
