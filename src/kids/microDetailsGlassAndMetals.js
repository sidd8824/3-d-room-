import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WINDOW } from './layout.js';

// Flat perimeter plaster bulkhead soffit elevation after refineCeiling().
const DEFAULT_SOFFIT_Y = 3.160;

// Exact ceiling vault cutout bounds (KidsCeil_WoodVault after refineCeiling + scene flip):
// X in [1.89, 4.21], Z in [0.945, 3.593].
// Note: (1.40, 4.65) sits squarely on the flat Y = 3.160 bulkhead soffit, clear of
// downlights (0.596 m) and micro-sensor (1.05 m). The second plate is placed at
// (3.95, 0.75) on the flat NE bulkhead soffit (0.50 m from BedsideNorth downlight,
// 0.81 m from supply diffuser, 0.20 m clear of the WoodVault north edge), because
// (3.65, 1.85) falls inside the open WoodVault cutout where no soffit plane exists.
const SPRINKLER_COORDS = [
  { x: 1.40, z: 4.65, label: 'SouthWestBulkhead' },
  { x: 3.95, z: 0.75, label: 'NorthEastBulkhead' },
];

/**
 * Normalize a BufferGeometry for safe mergeGeometries batching:
 * converts to non-indexed, ensures normals exist, and keeps only position + normal.
 */
function prepGeo(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const attr of Object.keys(g.attributes)) {
    if (attr !== 'position' && attr !== 'normal') {
      g.deleteAttribute(attr);
    }
  }
  if (!g.attributes.normal) {
    g.computeVertexNormals();
  }
  return g;
}

/**
 * Merge a list of BufferGeometries into a single clean draw-call geometry.
 */
function batchMerge(geometries) {
  const prepped = geometries.map(prepGeo);
  const merged = mergeGeometries(prepped, false);
  for (const g of geometries) g.dispose();
  for (const g of prepped) g.dispose();
  if (!merged) {
    throw new Error('microDetailsGlassAndMetals: mergeGeometries returned null');
  }
  merged.computeBoundingSphere();
  merged.computeBoundingBox();
  return merged;
}

/**
 * Build a 45°-mitered extruded trapezoidal bezel rail segment in the XZ plane.
 * Outer endpoints (x0o, z0o)-(x1o, z1o) and inner endpoints (x0i, z0i)-(x1i, z1i)
 * meet seamlessly at true 45° corners with a subtle top chamfer bevel.
 */
function createMiteredBar(x0o, z0o, x1o, z1o, x1i, z1i, x0i, z0i, yBot, yTop, inset = 0.0007) {
  const cx = (x0o + x1o + x1i + x0i) * 0.25;
  const cz = (z0o + z1o + z1i + z0i) * 0.25;
  const shrink = (x, z) => {
    const dx = x - cx;
    const dz = z - cz;
    const len = Math.hypot(dx, dz) || 1;
    return [x - (dx / len) * inset, z - (dz / len) * inset];
  };

  const b = [
    [x0o, z0o],
    [x1o, z1o],
    [x1i, z1i],
    [x0i, z0i],
  ];
  const t = b.map(([x, z]) => shrink(x, z));

  const positions = [];
  const pushTri = (ax, ay, az, bx, by, bz, cx_, cy_, cz_) => {
    positions.push(ax, ay, az, bx, by, bz, cx_, cy_, cz_);
  };
  const pushQuad = (p0, p1, p2, p3) => {
    pushTri(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
    pushTri(p0[0], p0[1], p0[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2]);
  };

  // Top face (+Y normal)
  pushQuad(
    [t[0][0], yTop, t[0][1]],
    [t[3][0], yTop, t[3][1]],
    [t[2][0], yTop, t[2][1]],
    [t[1][0], yTop, t[1][1]]
  );

  // Side chamfer skirts (4 sides)
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    pushQuad(
      [b[i][0], yBot, b[i][1]],
      [t[i][0], yTop, t[i][1]],
      [t[j][0], yTop, t[j][1]],
      [b[j][0], yBot, b[j][1]]
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Probe the live transformed KidsCeil_Bulkhead mesh in ceilingGroup for the exact
 * flat soffit elevation at world (tx, tz), falling back to DEFAULT_SOFFIT_Y.
 */
function sampleBulkheadSoffitY(ceilingGroup, tx, tz) {
  if (!ceilingGroup) return DEFAULT_SOFFIT_Y;
  let bulkhead = null;
  ceilingGroup.traverse((o) => {
    if (o.isMesh && o.name === 'KidsCeil_Bulkhead') bulkhead = o;
  });
  if (!bulkhead || !bulkhead.geometry?.attributes?.position) return DEFAULT_SOFFIT_Y;

  ceilingGroup.updateMatrixWorld(true);
  const pos = bulkhead.geometry.attributes.position;
  const idx = bulkhead.geometry.index;
  const mat = bulkhead.matrixWorld;
  const triCount = idx ? idx.count / 3 : pos.count / 3;

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  let bestY = null;

  for (let t = 0; t < triCount; t++) {
    const a = idx ? idx.getX(t * 3) : t * 3;
    const b = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
    const c = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;

    vA.fromBufferAttribute(pos, a).applyMatrix4(mat);
    vB.fromBufferAttribute(pos, b).applyMatrix4(mat);
    vC.fromBufferAttribute(pos, c).applyMatrix4(mat);

    const denom = (vB.z - vC.z) * (vA.x - vC.x) + (vC.x - vB.x) * (vA.z - vC.z);
    if (Math.abs(denom) < 1e-8) continue;

    const l1 = ((vB.z - vC.z) * (tx - vC.x) + (vC.x - vB.x) * (tz - vC.z)) / denom;
    const l2 = ((vC.z - vA.z) * (tx - vC.x) + (vA.x - vC.x) * (tz - vC.z)) / denom;
    const l3 = 1 - l1 - l2;

    if (l1 >= -1e-4 && l2 >= -1e-4 && l3 >= -1e-4) {
      const hy = l1 * vA.y + l2 * vB.y + l3 * vC.y;
      if (hy >= 3.12 && hy <= 3.28) {
        if (bestY === null || hy < bestY) bestY = hy;
      }
    }
  }

  return bestY !== null ? bestY : DEFAULT_SOFFIT_Y;
}

/**
 * Create a closed cylindrical ring/cup lathe geometry centered on the Y axis.
 */
function createLatheProfile(points, segments = 40) {
  const vec2s = points.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(vec2s, segments);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 1. Flush Brushed-Bronze Architectural Linear Floor Convector / Air Curtain Grille
 *    Embedded flush into the honey-blond oak floor in front of the window:
 *    X = 0.88..3.20 m, Z = 0.160..0.260 m (clean 4 mm reveal off the Calacatta sill's
 *    0.156 m transition bead, and strictly north of window bench legs at Z = 0.28..0.64 m).
 */
function buildLinearFloorConvector(materials) {
  const g = new THREE.Group();
  g.name = 'KidsLinearFloorConvector';

  const xMin = 0.88;
  const xMax = 3.20;
  // Clear of floorTransitionStrip (Z_max = 0.156) and bench zone (Z_min = 0.280)
  const zMin = 0.160;
  const zMax = 0.260;
  const frameW = 0.011;

  const ixMin = xMin + frameW;
  const ixMax = xMax - frameW;
  const izMin = zMin + frameW;
  const izMax = zMax - frameW;
  const cx = (xMin + xMax) * 0.5;
  const cz = (zMin + zMax) * 0.5;
  const innerLen = ixMax - ixMin;
  const innerDep = izMax - izMin;

  // Seated cleanly above floorDetail.js FLOOR_AO_Y = 0.0014 to guarantee zero Z-fighting.
  const yBase = 0.0017;
  const yPlenumTop = 0.0020;
  const yBezelTop = 0.0034;
  const yLouverTop = 0.0036;

  // --- Matte-black plenum trough + angled internal cavity walls + thermal ribs ---
  const plenumGeos = [];
  const baseBox = new THREE.BoxGeometry(innerLen + 0.004, yPlenumTop - yBase, innerDep + 0.004);
  baseBox.translate(cx, (yBase + yPlenumTop) * 0.5, cz);
  plenumGeos.push(baseBox);

  // Inner dark shadow-step liners along long edges
  for (const sz of [izMin + 0.0012, izMax - 0.0012]) {
    const liner = new THREE.BoxGeometry(innerLen + 0.002, 0.0012, 0.0024);
    liner.translate(cx, yPlenumTop + 0.0005, sz);
    plenumGeos.push(liner);
  }
  // Inner dark shadow-step liners along end edges
  for (const sx of [ixMin + 0.0012, ixMax - 0.0012]) {
    const endLiner = new THREE.BoxGeometry(0.0024, 0.0012, innerDep);
    endLiner.translate(sx, yPlenumTop + 0.0005, cz);
    plenumGeos.push(endLiner);
  }
  // Two subtle internal expansion-bay cross baffles inside the dark trough
  for (const bx of [ixMin + innerLen / 3, ixMin + (innerLen * 2) / 3]) {
    const rib = new THREE.BoxGeometry(0.006, 0.0008, innerDep - 0.004);
    rib.translate(bx, yPlenumTop + 0.0003, cz);
    plenumGeos.push(rib);
  }

  const plenumMesh = new THREE.Mesh(batchMerge(plenumGeos), materials.plenumBlack);
  plenumMesh.name = 'Convector_PlenumTrough';
  plenumMesh.castShadow = false;
  plenumMesh.receiveShadow = true;
  g.add(plenumMesh);

  // --- 48 crisp fine brushed-bronze horizontal louver bars + guide ledges + tie rods ---
  const bronzeGeos = [];
  const barCount = 48;
  const barW = 0.0175;
  const barD = innerDep - 0.0055;
  const barH = 0.0014;
  const firstX = ixMin + 0.022;
  const lastX = ixMax - 0.022;

  for (let i = 0; i < barCount; i++) {
    const t = i / (barCount - 1);
    const bx = THREE.MathUtils.lerp(firstX, lastX, t);

    // Subtle crowned top chamfer profile (wider seat, razor-crisp gleaming top edge)
    const bar = createMiteredBar(
      bx - barW * 0.5, cz - barD * 0.5,
      bx + barW * 0.5, cz - barD * 0.5,
      bx + barW * 0.5, cz + barD * 0.5,
      bx - barW * 0.5, cz + barD * 0.5,
      yLouverTop - barH,
      yLouverTop,
      0.0008
    );
    bronzeGeos.push(bar);
  }

  // Twin recessed longitudinal tension/spacer tie-rods tying all 48 louvers together
  for (const rz of [cz - innerDep * 0.24, cz + innerDep * 0.24]) {
    const rod = new THREE.BoxGeometry(innerLen - 0.002, 0.0006, 0.0026);
    rod.translate(cx, yPlenumTop + 0.00055, rz);
    bronzeGeos.push(rod);
  }

  // Continuous recessed inner bronze seating ledges along north & south cavity walls
  for (const lz of [izMin + 0.0024, izMax - 0.0024]) {
    const ledge = new THREE.BoxGeometry(innerLen, 0.0009, 0.0022);
    ledge.translate(cx, yPlenumTop + 0.00065, lz);
    bronzeGeos.push(ledge);
  }

  const louversMesh = new THREE.Mesh(batchMerge(bronzeGeos), materials.brushedBronze);
  louversMesh.name = 'Convector_BronzeLouvers48';
  louversMesh.castShadow = false;
  louversMesh.receiveShadow = true;
  g.add(louversMesh);

  // --- Razor-thin 45° mitered brushed-brass floor trim bezel + corner rivets ---
  const brassGeos = [];
  // North rail (window side)
  brassGeos.push(createMiteredBar(xMin, zMin, xMax, zMin, ixMax, izMin, ixMin, izMin, yBase, yBezelTop, 0.0008));
  // South rail (room side)
  brassGeos.push(createMiteredBar(xMax, zMax, xMin, zMax, ixMin, izMax, ixMax, izMax, yBase, yBezelTop, 0.0008));
  // West end rail
  brassGeos.push(createMiteredBar(xMin, zMax, xMin, zMin, ixMin, izMin, ixMin, izMax, yBase, yBezelTop, 0.0008));
  // East end rail
  brassGeos.push(createMiteredBar(xMax, zMin, xMax, zMax, ixMax, izMax, ixMax, izMin, yBase, yBezelTop, 0.0008));

  // Four subtle flush corner leveling screw heads on the mitered bezel
  for (const sx of [xMin + 0.022, xMax - 0.022]) {
    for (const sz of [zMin + frameW * 0.5, zMax - frameW * 0.5]) {
      const cap = new THREE.CylinderGeometry(0.0022, 0.0024, 0.0005, 16);
      cap.translate(sx, yBezelTop + 0.00005, sz);
      brassGeos.push(cap);
    }
  }

  const bezelMesh = new THREE.Mesh(batchMerge(brassGeos), materials.brushedBrass);
  bezelMesh.name = 'Convector_MiteredBrassBezel';
  bezelMesh.castShadow = false;
  bezelMesh.receiveShadow = true;
  g.add(bezelMesh);

  return g;
}

/**
 * 2. Pair of Concealed Flush Architectural Ceiling Fire Sprinkler Cover Plates
 *    54 mm Ø matte off-white flat disc, 2 mm recessed dark shadow reveal ring,
 *    and delicate concentric thermal release lip seated flush on the bulkhead soffit.
 */
function buildCeilingSprinklerPlates(ceilingGroup, materials) {
  const g = new THREE.Group();
  g.name = 'KidsCeilingSprinklerPlates';

  const plateGeos = [];
  const shadowGeos = [];
  const lipGeos = [];

  // Shared local profile radii (meters): 54 mm Ø total cover assembly (R = 0.0270 m)
  const R_TRIM_OUT = 0.0305;   // feather-edge plaster collar
  const R_OUTER = 0.0270;      // 54 mm Ø nominal concealed plate footprint
  const R_SHADOW_IN = 0.0250;  // 2 mm recessed dark shadow reveal gap (0.0250..0.0270)
  const R_LIP_OUT = 0.0176;    // concentric thermal solder lip
  const R_LIP_IN = 0.0168;

  for (const spec of SPRINKLER_COORDS) {
    const sy = sampleBulkheadSoffitY(ceilingGroup, spec.x, spec.z);

    // Matte off-white outer feather collar + inner 50 mm Ø flat cover disc with bevel edge
    // Winding: bottom faces (-Y) go inner->outer (+r), outer walls (+r) go bottom->top (+y).
    const outerCollar = createLatheProfile([
      [R_OUTER, 0.0018],
      [R_OUTER, -0.0010],
      [R_OUTER + 0.0008, -0.0010],
      [R_TRIM_OUT, -0.0004],
      [R_TRIM_OUT, 0.0018],
      [R_OUTER, 0.0018],
    ], 44);
    outerCollar.translate(spec.x, sy, spec.z);
    plateGeos.push(outerCollar);

    const flatDisc = createLatheProfile([
      [0.0001, -0.0011],
      [R_SHADOW_IN - 0.0007, -0.0011],
      [R_SHADOW_IN, -0.0006],
      [R_SHADOW_IN, 0.0012],
      [0.0001, 0.0012],
    ], 44);
    flatDisc.translate(spec.x, sy, spec.z);
    plateGeos.push(flatDisc);

    // 2 mm recessed dark shadow reveal ring + hairline thermal seam groove
    const revealRing = createLatheProfile([
      [R_SHADOW_IN - 0.0001, -0.0003],
      [R_OUTER + 0.0001, -0.0003],
      [R_OUTER + 0.0001, 0.0022],
      [R_SHADOW_IN - 0.0001, 0.0022],
      [R_SHADOW_IN - 0.0001, -0.0003],
    ], 44);
    revealRing.translate(spec.x, sy, spec.z);
    shadowGeos.push(revealRing);

    const thermalGroove = createLatheProfile([
      [R_LIP_IN, -0.00135],
      [R_LIP_OUT, -0.00135],
      [R_LIP_OUT, -0.0008],
      [R_LIP_IN, -0.0008],
      [R_LIP_IN, -0.00135],
    ], 44);
    thermalGroove.translate(spec.x, sy, spec.z);
    shadowGeos.push(thermalGroove);

    // Tiny concentric thermal release lip ring right inside the seam
    const thermalLip = createLatheProfile([
      [R_LIP_IN - 0.0011, -0.0010],
      [R_LIP_IN - 0.0011, -0.00155],
      [R_LIP_IN - 0.0008, -0.0018],
      [R_LIP_IN - 0.0004, -0.0018],
      [R_LIP_IN, -0.00165],
      [R_LIP_IN, -0.0010],
    ], 44);
    thermalLip.translate(spec.x, sy, spec.z);
    lipGeos.push(thermalLip);
  }

  const platesMesh = new THREE.Mesh(batchMerge(plateGeos), materials.sprinklerWhite);
  platesMesh.name = 'Ceiling_SprinklerCoverPlates';
  platesMesh.castShadow = false;
  platesMesh.receiveShadow = true;

  const shadowsMesh = new THREE.Mesh(batchMerge(shadowGeos), materials.plenumBlack);
  shadowsMesh.name = 'Ceiling_SprinklerShadowRings';
  shadowsMesh.castShadow = false;
  shadowsMesh.receiveShadow = true;

  const lipsMesh = new THREE.Mesh(batchMerge(lipGeos), materials.sprinklerLip);
  lipsMesh.name = 'Ceiling_SprinklerThermalLips';
  lipsMesh.castShadow = false;
  lipsMesh.receiveShadow = true;

  g.add(platesMesh, shadowsMesh, lipsMesh);
  return g;
}

/**
 * 3. Subtle Brushed-Brass Recessed Door Frame Fastener Caps & Micro Glazing Spigot Bolts
 *    Positioned at the window bottom track outer corners (X ≈ 0.80, 2.04, 3.28),
 *    seated strictly proud of windowDetail.js's track shoulder (Z = 0.032..0.040,
 *    Y = 0.025..0.028) and jamb inner face (Z = 0.050, above Calacatta sill Y = 0.022).
 */
function buildWindowFastenersAndSpigots(materials) {
  const g = new THREE.Group();
  g.name = 'KidsWindowFastenersAndSpigots';

  const brassGeos = [];
  const darkGeos = [];

  const winCenter = (WINDOW.left + WINDOW.right) * 0.5;
  const trackCornerXs = [0.80, 2.04, 3.28];

  // Low-profile countersunk brass spigot bolt resting cleanly on the sloped track lip
  // (Z = 0.0355, Y = 0.0272) at all three bottom-track datum stations.
  // Winding: outer walls (+r) go bottom->top (+y); top faces (+Y) go outer->inner (-r).
  for (const x of trackCornerXs) {
    // Stepped washer bezel + chamfered spigot cap
    const bolt = createLatheProfile([
      [0.0021, 0.0002],
      [0.0072, 0.0002],
      [0.0068, 0.0014],
      [0.0052, 0.0017],
      [0.0038, 0.0026],
      [0.0021, 0.0026],
    ], 24);
    bolt.rotateX(0.32); // match gentle inner track shoulder slope toward +Z
    bolt.translate(x, 0.0270, 0.0355);
    brassGeos.push(bolt);

    // Crisp dark anodized hex Allen socket recess
    const socket = new THREE.CylinderGeometry(0.0020, 0.0018, 0.0016, 6);
    socket.rotateX(0.32);
    socket.translate(x, 0.0289, 0.0361);
    darkGeos.push(socket);
  }

  // Flanking micro track-anchor screw caps near center interlock corner
  for (const dx of [-0.026, 0.026]) {
    const x = winCenter + dx;
    const cap = createLatheProfile([
      [0.0040, 0.0001],
      [0.0038, 0.0009],
      [0.0029, 0.0016],
      [0.0013, 0.0016],
    ], 18);
    cap.rotateX(0.32);
    cap.translate(x, 0.0270, 0.0358);
    brassGeos.push(cap);

    const slot = new THREE.BoxGeometry(0.0036, 0.0006, 0.0008);
    slot.rotateX(0.32);
    slot.translate(x, 0.0284, 0.0363);
    darkGeos.push(slot);
  }

  // Recessed brushed-brass fastener caps on the room-facing inner jamb corners (Z = 0.0505)
  for (const x of [0.805, 3.282]) {
    for (const y of [0.038, 0.072]) {
      const flange = createLatheProfile([
        [0.0068, 0.0],
        [0.0064, 0.0007],
        [0.0052, 0.0014],
        [0.0019, 0.0014],
      ], 24);
      flange.rotateX(Math.PI * 0.5);
      flange.translate(x, y, 0.0502);
      brassGeos.push(flange);

      const bore = new THREE.CylinderGeometry(0.0018, 0.0016, 0.0010, 6);
      bore.rotateX(Math.PI * 0.5);
      bore.translate(x, y, 0.0513);
      darkGeos.push(bore);
    }
  }

  // Micro glazing spigot retaining pin at bottom inner corner of the active interlock stile
  const pin = createLatheProfile([
    [0.0050, 0.0],
    [0.0048, 0.0008],
    [0.0041, 0.0013],
    [0.0030, 0.0022],
    [0.0001, 0.0022],
  ], 22);
  pin.rotateX(Math.PI * 0.5);
  pin.translate(winCenter, 0.048, 0.0322);
  brassGeos.push(pin);

  const pinGroove = createLatheProfile([
    [0.0038, 0.0011],
    [0.0044, 0.0011],
    [0.0044, 0.0004],
    [0.0038, 0.0004],
  ], 20);
  pinGroove.rotateX(Math.PI * 0.5);
  pinGroove.translate(winCenter, 0.048, 0.0322);
  darkGeos.push(pinGroove);

  const brassMesh = new THREE.Mesh(batchMerge(brassGeos), materials.brushedBrass);
  brassMesh.name = 'Window_BrassFastenersAndSpigots';
  brassMesh.castShadow = false;
  brassMesh.receiveShadow = true;

  const darkMesh = new THREE.Mesh(batchMerge(darkGeos), materials.plenumBlack);
  darkMesh.name = 'Window_FastenerRecesses';
  darkMesh.castShadow = false;
  darkMesh.receiveShadow = true;

  g.add(brassMesh, darkMesh);
  return g;
}

/**
 * Build hyper-real architectural micro-details for the Villa 512 Kids' Suite:
 *  1. Flush brushed-bronze 48-bar linear floor convector / air curtain grille
 *  2. Pair of concealed flush 54 mm Ø ceiling fire sprinkler cover plates
 *  3. Recessed brushed-brass window frame fastener caps & micro glazing spigot bolts
 */
export function buildMicroDetailsGlassAndMetals(suite, ceilingGroup, mats = {}) {
  const materials = {
    plenumBlack: new THREE.MeshStandardMaterial({
      color: 0x090808,
      roughness: 0.96,
      metalness: 0.04,
      envMapIntensity: 0.12,
    }),
    brushedBronze: mats.darkBronzeMat
      ? mats.darkBronzeMat.clone()
      : new THREE.MeshStandardMaterial({ color: 0x5c4632, metalness: 0.88, roughness: 0.28 }),
    brushedBrass: mats.champagneChromeMat
      ? mats.champagneChromeMat.clone()
      : new THREE.MeshStandardMaterial({ color: 0xd8be8e, metalness: 0.93, roughness: 0.22 }),
    sprinklerWhite: new THREE.MeshStandardMaterial({
      color: 0xf2ede6,
      roughness: 0.90,
      metalness: 0.0,
      envMapIntensity: 0.20,
    }),
    sprinklerLip: new THREE.MeshStandardMaterial({
      color: 0xe6dfd4,
      roughness: 0.68,
      metalness: 0.12,
      envMapIntensity: 0.30,
    }),
  };

  // Refine bronze & brass sheen for crisp grazing window light glints
  materials.brushedBronze.color.setHex(0x6e543a);
  materials.brushedBronze.metalness = 0.89;
  materials.brushedBronze.roughness = 0.27;
  materials.brushedBronze.envMapIntensity = 1.45;

  materials.brushedBrass.color.setHex(0xdcc292);
  materials.brushedBrass.metalness = 0.94;
  materials.brushedBrass.roughness = 0.20;
  materials.brushedBrass.envMapIntensity = 1.70;

  const group = new THREE.Group();
  group.name = 'KidsMicroDetailsGlassAndMetals';

  group.add(buildLinearFloorConvector(materials));
  group.add(buildWindowFastenersAndSpigots(materials));

  if (suite) suite.add(group);

  if (ceilingGroup) {
    ceilingGroup.add(buildCeilingSprinklerPlates(ceilingGroup, materials));
  }

  return { group };
}
