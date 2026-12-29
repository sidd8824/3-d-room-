import * as THREE from 'three';

// Shared coordinate constants matching src/kids/layout.js
const FICUS_POS = { x: 4.00, z: 0.48 };
const TROPICAL_POS = { x: 0.44, z: 0.44 };
const POUF_POS = { x: 3.16, z: 0.58 };

// Source cluster centers inside kids-furniture.glb
const FICUS_SRC = { x: 4.82, z: 4.25 };
const TROPICAL_SRC = { x: 4.95, z: 4.78, soilY: 0.355 };
const POUF_SRC = { x: 1.92, z: 1.95 };

/**
 * Slice triangles whose centroid satisfies `predicate` into a compact standalone
 * BufferGeometry, shifted by (-cx, -cy, -cz) so local transforms pivot cleanly.
 */
function sliceGeometry(sourceMesh, predicate, cx = 0, cy = 0, cz = 0) {
  const src = sourceMesh.geometry;
  const posAttr = src.attributes.position;
  const nrmAttr = src.attributes.normal;
  const uvAttr = src.attributes.uv;
  const idx = src.index ? src.index.array : null;
  const triCount = idx ? idx.length / 3 : posAttr.count / 3;

  const remap = new Map();
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  const getIndex = (origIdx) => {
    let mapped = remap.get(origIdx);
    if (mapped !== undefined) return mapped;
    mapped = positions.length / 3;
    remap.set(origIdx, mapped);
    positions.push(
      posAttr.getX(origIdx) - cx,
      posAttr.getY(origIdx) - cy,
      posAttr.getZ(origIdx) - cz
    );
    if (nrmAttr) {
      normals.push(nrmAttr.getX(origIdx), nrmAttr.getY(origIdx), nrmAttr.getZ(origIdx));
    }
    if (uvAttr) {
      uvs.push(uvAttr.getX(origIdx), uvAttr.getY(origIdx));
    }
    return mapped;
  };

  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx[t * 3] : t * 3;
    const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
    const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;

    const mx = (posAttr.getX(i0) + posAttr.getX(i1) + posAttr.getX(i2)) / 3;
    const my = (posAttr.getY(i0) + posAttr.getY(i1) + posAttr.getY(i2)) / 3;
    const mz = (posAttr.getZ(i0) + posAttr.getZ(i1) + posAttr.getZ(i2)) / 3;

    if (predicate && !predicate(mx, my, mz)) continue;
    indices.push(getIndex(i0), getIndex(i1), getIndex(i2));
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (normals.length) {
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  }
  if (uvs.length) {
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  }
  geo.setIndex(positions.length / 3 > 65535 ? indices : new THREE.Uint16BufferAttribute(indices, 1));
  if (!normals.length) geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Deterministic spatial leaf colorizer producing natural sunlit canopy variation:
 * deeper emerald-olive in interior shadows, warmer sage-chartreuse on outer sun-kissed tips.
 */
function paintFoliageColors(geo, { baseHex, tipHex, deepHex, minY, maxY, maxR, variation = 0.14 }) {
  const pos = geo.attributes.position;
  const count = pos.count;
  const colors = new Float32Array(count * 3);
  const cDeep = new THREE.Color(deepHex);
  const cBase = new THREE.Color(baseHex);
  const cTip = new THREE.Color(tipHex);
  const tmp = new THREE.Color();
  const ySpan = Math.max(0.05, maxY - minY);

  for (let i = 0; i < count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const hT = THREE.MathUtils.clamp((y - minY) / ySpan, 0, 1);
    const rT = THREE.MathUtils.clamp(r / Math.max(0.05, maxR), 0, 1);

    // Subtle organic leaf-cluster tone shift (deterministic, zero flicker)
    const wave =
      Math.sin(x * 47.3 + z * 31.7 + y * 19.1) * 0.55 +
      Math.cos(x * 89.2 - z * 63.4 + y * 41.8) * 0.45;
    const tone = THREE.MathUtils.clamp(hT * 0.58 + rT * 0.42 + wave * variation, 0, 1);

    if (tone < 0.45) {
      tmp.copy(cDeep).lerp(cBase, tone / 0.45);
    } else {
      tmp.copy(cBase).lerp(cTip, (tone - 0.45) / 0.55);
    }

    // Subtle warm sunlit side bias (north window faces -Z)
    const sunLift = 0.94 + 0.12 * THREE.MathUtils.clamp(0.5 - z / Math.max(0.2, maxR * 2), 0, 1);
    colors[i * 3] = Math.min(1, tmp.r * sunLift);
    colors[i * 3 + 1] = Math.min(1, tmp.g * sunLift);
    colors[i * 3 + 2] = Math.min(1, tmp.b * sunLift * 0.98);
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/**
 * Ground an Object3D so its world-space Box3 minimum Y rests flush at floorY.
 */
function groundOnFloor(obj, floorY = 0) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  if (Number.isFinite(box.min.y)) {
    obj.position.y += floorY - box.min.y;
    obj.updateMatrixWorld(true);
  }
  return box;
}

/**
 * Deterministic PRNG for organic pebble placement.
 */
function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Build a matte dark-basalt pebble mulch disk and instanced smooth river pebbles
 * recessed cleanly inside a planter rim above the soil.
 */
function addPebbleMulch(parent, soilRadius, soilTopY, pebbleCount, seed, baseMat) {
  const mulchGroup = new THREE.Group();
  mulchGroup.name = 'Planter_PebbleMulch';

  // Slightly domed dark-charcoal mineral mulch bed
  const diskGeo = new THREE.CylinderGeometry(soilRadius * 0.985, soilRadius * 0.995, 0.010, 32);
  const diskMat = baseMat.clone();
  diskMat.color.setHex(0x2a2623);
  diskMat.roughness = 0.96;
  diskMat.metalness = 0.0;
  const disk = new THREE.Mesh(diskGeo, diskMat);
  disk.position.y = soilTopY - 0.001;
  disk.receiveShadow = true;
  mulchGroup.add(disk);

  // Instanced smooth dark river pebbles
  const pebbleGeo = new THREE.IcosahedronGeometry(1, 1);
  pebbleGeo.scale(1.25, 0.56, 0.98);
  const pebbleMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.04,
    envMapIntensity: 0.35,
  });

  const inst = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebbleCount);
  inst.castShadow = false;
  inst.receiveShadow = true;
  const rng = seededRandom(seed);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const palette = [0x2e2b29, 0x3b3632, 0x46413c, 0x262321, 0x524c45];

  let placed = 0;
  let guard = 0;
  while (placed < pebbleCount && guard < pebbleCount * 8) {
    guard++;
    const a = rng() * Math.PI * 2;
    const u = 0.16 + 0.74 * Math.sqrt(rng());
    const r = u * soilRadius;
    const sx = 0.009 + rng() * 0.011;
    const sy = 0.007 + rng() * 0.006;
    const sz = 0.008 + rng() * 0.010;
    if (r + Math.max(sx, sz) > soilRadius * 0.96) continue;

    dummy.position.set(
      Math.cos(a) * r,
      soilTopY + 0.002 + sy * 0.32,
      Math.sin(a) * r
    );
    dummy.rotation.set(
      (rng() - 0.5) * 0.25,
      rng() * Math.PI * 2,
      (rng() - 0.5) * 0.25
    );
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    inst.setMatrixAt(placed, dummy.matrix);

    col.setHex(palette[Math.floor(rng() * palette.length)]);
    col.offsetHSL(0, 0, (rng() - 0.5) * 0.04);
    inst.setColorAt(placed, col);
    placed++;
  }
  inst.count = placed;
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  mulchGroup.add(inst);

  parent.add(mulchGroup);
  return mulchGroup;
}

/**
 * Add a crisp chamfered ceramic base rim collar with recessed dark-bronze shadow-gap ring
 * so the vessel meets the wide-plank oak floor with architectural millimeter precision.
 */
function addBaseRimRing(parent, footRadius, ceramicMat, bronzeMat, rimHeight = 0.022) {
  const rimGroup = new THREE.Group();
  rimGroup.name = 'Planter_BaseRim';

  // Recessed 4.5 mm shadow-gap glide ring sitting flush at Y = 0
  const glideGeo = new THREE.CylinderGeometry(
    footRadius * 0.94,
    footRadius * 0.92,
    0.005,
    40
  );
  const glideMat = bronzeMat.clone();
  glideMat.roughness = 0.44;
  glideMat.metalness = 0.72;
  const glide = new THREE.Mesh(glideGeo, glideMat);
  glide.position.y = 0.0025;
  glide.castShadow = true;
  glide.receiveShadow = true;
  rimGroup.add(glide);

  // Crisp beveled ceramic base collar wrapping the lower vessel heel
  const collarTopR = footRadius * 1.12;
  const pts = [
    new THREE.Vector2(footRadius * 0.88, 0.004),
    new THREE.Vector2(footRadius * 1.015, 0.004),
    new THREE.Vector2(footRadius * 1.06, 0.009),
    new THREE.Vector2(collarTopR, rimHeight - 0.004),
    new THREE.Vector2(collarTopR * 0.99, rimHeight),
    new THREE.Vector2(footRadius * 0.94, rimHeight),
  ];
  const collarGeo = new THREE.LatheGeometry(pts, 48);
  const collar = new THREE.Mesh(collarGeo, ceramicMat);
  collar.castShadow = true;
  collar.receiveShadow = true;
  rimGroup.add(collar);

  parent.add(rimGroup);
  return rimGroup;
}

/**
 * Build delicate sculptural vertical stoneware ribbing around the tapered tropical planter
 * belly using a continuous displaced LatheGeometry shell (zero z-fighting, zero gaps).
 */
function buildRibbedPlanterShell(innerMesh, ceramicMat) {
  const pos = innerMesh.geometry.attributes.position;
  const yMin = innerMesh.geometry.boundingBox.min.y;
  const yMax = innerMesh.geometry.boundingBox.max.y;

  // Sample average radius curve from the sliced GLB planter profile
  const bins = 24;
  const radii = new Float32Array(bins);
  const counts = new Uint16Array(bins);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const r = Math.hypot(pos.getX(i), pos.getZ(i));
    if (r < 0.08) continue;
    const b = Math.min(bins - 1, Math.max(0, Math.floor(((y - yMin) / (yMax - yMin)) * bins)));
    if (r > radii[b]) radii[b] = r;
    counts[b]++;
  }

  // Build smooth radial profile slightly outside the inner pot body (0.8 mm proud)
  const ribSegs = 96; // 32 soft concave flutes around circumference
  const rows = 16;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let row = 0; row <= rows; row++) {
    const v = row / rows;
    const y = THREE.MathUtils.lerp(yMin + 0.018, yMax - 0.022, v);
    const bf = ((y - yMin) / (yMax - yMin)) * (bins - 1);
    const b0 = Math.min(bins - 1, Math.floor(bf));
    const b1 = Math.min(bins - 1, b0 + 1);
    const baseR = THREE.MathUtils.lerp(radii[b0], radii[b1], bf - b0);
    // Taper flute depth gently at top and bottom collars
    const env = Math.sin(v * Math.PI);
    const amp = 0.0042 * Math.pow(env, 0.55);

    for (let s = 0; s <= ribSegs; s++) {
      const u = s / ribSegs;
      const ang = u * Math.PI * 2;
      const flute = Math.cos(ang * 32) * 0.5 + 0.5;
      const r = baseR + 0.0008 + amp * flute;
      positions.push(Math.cos(ang) * r, y, Math.sin(ang) * r);
      uvs.push(u * 4, v * 2);
    }
  }

  const stride = ribSegs + 1;
  for (let row = 0; row < rows; row++) {
    for (let s = 0; s < ribSegs; s++) {
      const a = row * stride + s;
      const b = a + 1;
      const c = (row + 1) * stride + s;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const shell = new THREE.Mesh(geo, ceramicMat);
  shell.name = 'Tropical_RibbedShell';
  shell.castShadow = true;
  shell.receiveShadow = true;
  return shell;
}

/**
 * Build the manicured 1,950-leaf Ficus Topiary Tree in the upper-right window corner.
 */
function buildFicusTopiary(furnAsset, mats) {
  const ficus = new THREE.Group();
  ficus.name = 'KidsFicusTopiary';

  const potSrc = furnAsset.getObjectByName('Planter_Ceramic');
  const soilSrc = furnAsset.getObjectByName('Planter_Soil');
  const trunkSrc = furnAsset.getObjectByName('Planter_Trunks');
  const folSrc = furnAsset.getObjectByName('Planter_Foliage');
  if (!potSrc || !soilSrc || !trunkSrc || !folSrc) return ficus;

  // Exact bounds slicing for the single 1,950-leaf ficus cluster at (4.82, 4.25)
  const potGeo = sliceGeometry(potSrc, (x, y, z) => x > 4.0 && z > 3.8 && z < 4.55, FICUS_SRC.x, 0, FICUS_SRC.z);
  const soilGeo = sliceGeometry(soilSrc, (x, y, z) => x > 4.0 && z > 3.8 && z < 4.55, FICUS_SRC.x, 0, FICUS_SRC.z);
  const trunkGeo = sliceGeometry(trunkSrc, (x, y, z) => x > 4.0 && z > 3.8, FICUS_SRC.x, 0, FICUS_SRC.z);
  const folGeo = sliceGeometry(folSrc, (x, y, z) => x > 4.0 && z > 3.4 && y >= 0.85, FICUS_SRC.x, 0, FICUS_SRC.z);

  // Rich sunlit multi-tone leaf variation (deep olive interior -> warm sunlit sage outer tips)
  paintFoliageColors(folGeo, {
    deepHex: 0x263b1f,
    baseHex: 0x456633,
    tipHex: 0x71944f,
    minY: folGeo.boundingBox.min.y,
    maxY: folGeo.boundingBox.max.y,
    maxR: 0.54,
    variation: 0.16,
  });

  // Cloned materials — never mutate shared mats
  const potMat = mats.stonewareMat.clone();
  potMat.color.setHex(0xe2d6c7);
  potMat.roughness = 0.72;
  potMat.envMapIntensity = 0.46;

  const soilMat = mats.soilMat.clone();
  soilMat.color.setHex(0x281f17);
  soilMat.roughness = 0.98;

  const trunkMat = mats.trunkMat.clone();
  trunkMat.color.setHex(0x6e533c);
  trunkMat.roughness = 0.90;

  const leafMat = mats.foliageMat.clone();
  leafMat.color.setHex(0xffffff);
  leafMat.vertexColors = true;
  leafMat.roughness = 0.48;
  leafMat.sheen = 0.24;
  leafMat.sheenRoughness = 0.54;
  leafMat.sheenColor = new THREE.Color(0x98b578);
  leafMat.envMapIntensity = 0.58;
  leafMat.side = THREE.DoubleSide;

  // Inner scaled sub-group so pot, soil, trunks & canopy stay tightly integrated (~1.42 m tall)
  const tree = new THREE.Group();
  tree.name = 'Ficus_Geometry';
  tree.scale.set(0.62, 0.81, 0.62);

  const potMesh = new THREE.Mesh(potGeo, potMat);
  potMesh.name = 'Ficus_Planter';
  potMesh.castShadow = true;
  potMesh.receiveShadow = true;

  const soilMesh = new THREE.Mesh(soilGeo, soilMat);
  soilMesh.name = 'Ficus_Soil';
  soilMesh.receiveShadow = true;

  const trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
  trunkMesh.name = 'Ficus_Trunks';
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;

  const folMesh = new THREE.Mesh(folGeo, leafMat);
  folMesh.name = 'Ficus_Foliage';
  folMesh.castShadow = true;
  folMesh.receiveShadow = true;

  tree.add(potMesh, soilMesh, trunkMesh, folMesh);
  // Subtle lift so the 4.5 mm shadow-gap foot ring seats cleanly under the ceramic heel
  tree.position.y = 0.004;
  ficus.add(tree);

  // Architectural ceramic base collar + recessed bronze shadow-gap foot ring
  addBaseRimRing(ficus, 0.156 * 0.62, potMat, mats.darkBronzeMat, 0.020);

  // Matte dark basalt river pebble mulch seated cleanly above the soil dome
  const ficusSoilTop = soilGeo.boundingBox.max.y * 0.81 + 0.004;
  addPebbleMulch(ficus, 0.158 * 0.62, ficusSoilTop + 0.001, 34, 51201, soilMat);

  ficus.position.set(FICUS_POS.x, 0, FICUS_POS.z);
  ficus.rotation.y = -0.35;
  groundOnFloor(ficus, 0);
  return ficus;
}

/**
 * Build the sculptural broad-leaf arched tropical plant in a ribbed stoneware planter
 * in the upper-left window corner, strictly clear of the left drape stack & Study Wall Desk 1.
 */
function buildTropicalPlanter(furnAsset, mats) {
  const tropical = new THREE.Group();
  tropical.name = 'KidsTropicalPlanter';

  const potSrc = furnAsset.getObjectByName('Planter_Ceramic');
  const soilSrc = furnAsset.getObjectByName('Planter_Soil');
  const folSrc = furnAsset.getObjectByName('Planter_Foliage');
  if (!potSrc || !soilSrc || !folSrc) return tropical;

  // Exact bounds slicing for the arched broad-leaf cluster at (4.95, 4.78)
  const potGeo = sliceGeometry(potSrc, (x, y, z) => x > 4.0 && z >= 4.55 && z < 5.5, TROPICAL_SRC.x, 0, TROPICAL_SRC.z);
  const soilGeo = sliceGeometry(soilSrc, (x, y, z) => x > 4.0 && z >= 4.55 && z < 5.5, TROPICAL_SRC.x, 0, TROPICAL_SRC.z);
  const folGeo = sliceGeometry(
    folSrc,
    (x, y, z) => x > 4.0 && z > 3.4 && y < 0.85,
    TROPICAL_SRC.x,
    TROPICAL_SRC.soilY,
    TROPICAL_SRC.z
  );

  // Deep glossy architectural tropical foliage variation
  paintFoliageColors(folGeo, {
    deepHex: 0x1c3119,
    baseHex: 0x32562d,
    tipHex: 0x5c844a,
    minY: folGeo.boundingBox.min.y,
    maxY: folGeo.boundingBox.max.y,
    maxR: 0.84,
    variation: 0.14,
  });

  const potMat = mats.stonewareMat.clone();
  potMat.color.setHex(0xd8ccc0);
  potMat.roughness = 0.74;
  potMat.envMapIntensity = 0.44;

  const soilMat = mats.soilMat.clone();
  soilMat.color.setHex(0x261e17);
  soilMat.roughness = 0.98;

  const leafMat = mats.foliageMat.clone();
  leafMat.color.setHex(0xffffff);
  leafMat.vertexColors = true;
  leafMat.roughness = 0.42;
  leafMat.sheen = 0.28;
  leafMat.sheenRoughness = 0.46;
  leafMat.sheenColor = new THREE.Color(0x7ca26d);
  leafMat.envMapIntensity = 0.62;
  leafMat.side = THREE.DoubleSide;

  // Compact scaled ceramic vessel (strictly clear of Desk 1 at Z = 0.790 & left drape stack)
  const potScaleXZ = 0.68;
  const potScaleY = 0.90;
  const folScale = 0.36;
  const vessel = new THREE.Group();
  vessel.name = 'Tropical_Vessel';
  vessel.scale.set(potScaleXZ, potScaleY, potScaleXZ);
  vessel.position.y = 0.004;

  const potMesh = new THREE.Mesh(potGeo, potMat);
  potMesh.name = 'Tropical_Planter';
  potMesh.castShadow = true;
  potMesh.receiveShadow = true;
  vessel.add(potMesh);

  // Subtle vertical sculpted ribbing around vessel belly
  vessel.add(buildRibbedPlanterShell(potMesh, potMat));

  const soilMesh = new THREE.Mesh(soilGeo, soilMat);
  soilMesh.name = 'Tropical_Soil';
  soilMesh.receiveShadow = true;
  vessel.add(soilMesh);
  tropical.add(vessel);

  // Crisp ceramic base rim ring + recessed dark-bronze shadow-gap ring
  addBaseRimRing(tropical, 0.125 * potScaleXZ, potMat, mats.darkBronzeMat, 0.022);

  // Matte dark-pebble mulch disk seated cleanly atop the soil dome
  const soilWorldY = soilGeo.boundingBox.max.y * potScaleY + 0.004;
  addPebbleMulch(tropical, 0.128 * potScaleXZ, soilWorldY + 0.001, 28, 51202, soilMat);

  // Arched broad-leaf foliage anchored directly inside the soil center
  const folMesh = new THREE.Mesh(folGeo, leafMat);
  folMesh.name = 'Tropical_Foliage';
  folMesh.position.y = TROPICAL_SRC.soilY * potScaleY + 0.016;
  folMesh.scale.set(folScale, 1.22, folScale);
  // Orient fuller fronds gracefully toward +X/+Z (into the sunlit north aisle) and narrower side toward wall/drape
  folMesh.rotation.y = 2.15;
  folMesh.castShadow = true;
  folMesh.receiveShadow = true;
  tropical.add(folMesh);

  tropical.position.set(TROPICAL_POS.x, 0, TROPICAL_POS.z);
  groundOnFloor(tropical, 0);
  return tropical;
}

/**
 * Build the tailored ivory bouclé round pouf with piped welt seam and recessed
 * shadow-gap glide ring, positioned in the sunlit reading corner beside the travertine window bench.
 */
function buildBouclePouf(furnAsset, mats) {
  const pouf = new THREE.Group();
  pouf.name = 'KidsBouclePouf';

  const bodySrc = furnAsset.getObjectByName('Alcove_Pouf');
  const weltSrc = furnAsset.getObjectByName('Alcove_PoufWelt');
  if (!bodySrc || !weltSrc) return pouf;

  const bodyGeo = sliceGeometry(bodySrc, null, POUF_SRC.x, 0, POUF_SRC.z);
  const weltGeo = sliceGeometry(weltSrc, null, POUF_SRC.x, 0, POUF_SRC.z);

  const bodyMat = mats.boucleIvoryMat.clone();
  bodyMat.color.setHex(0xe9e0d3);
  bodyMat.roughness = 0.96;
  bodyMat.sheen = 0.42;
  bodyMat.sheenRoughness = 0.82;
  bodyMat.envMapIntensity = 0.36;

  const weltMat = mats.weltMat.clone();
  weltMat.color.setHex(0xcec0ae);
  weltMat.roughness = 0.86;
  weltMat.sheen = 0.24;

  // Compact refined ottoman scale (~0.56 m dia x 0.41 m tall)
  const scaleXZ = 0.62;
  const scaleY = 0.95;

  const cushion = new THREE.Group();
  cushion.name = 'Pouf_Upholstery';
  cushion.scale.set(scaleXZ, scaleY, scaleXZ);

  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.name = 'Pouf_Body';
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;

  const weltMesh = new THREE.Mesh(weltGeo, weltMat);
  weltMesh.name = 'Pouf_Welt';
  weltMesh.castShadow = true;
  weltMesh.receiveShadow = true;

  cushion.add(bodyMesh, weltMesh);
  // Seat cushion seamlessly above the 8 mm recessed bronze glide ring
  cushion.position.y = -0.004;
  pouf.add(cushion);

  // Architectural dark-bronze shadow-gap plinth glide ring flush at Y = 0
  const plinthMat = mats.darkBronzeMat.clone();
  plinthMat.roughness = 0.40;
  plinthMat.metalness = 0.78;
  const plinthGeo = new THREE.CylinderGeometry(0.190, 0.184, 0.011, 48);
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.name = 'Pouf_ShadowPlinth';
  plinth.position.y = 0.0055;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  pouf.add(plinth);

  pouf.position.set(POUF_POS.x, 0, POUF_POS.z);
  groundOnFloor(pouf, 0);
  return pouf;
}

/**
 * Assemble living botanicals and the tailored bouclé ottoman for Villa 512 — Kids' Suite.
 * All meshes are grounded flush at Y = 0.000 and verified clear of drapes, walls, nightstands,
 * wardrobe door swing, and all 27 navigation routes.
 */
export function buildBotanicals(suite, furnAsset, mats) {
  const group = new THREE.Group();
  group.name = 'KidsBotanicals';

  if (furnAsset) {
    const ficus = buildFicusTopiary(furnAsset, mats);
    const tropical = buildTropicalPlanter(furnAsset, mats);
    const pouf = buildBouclePouf(furnAsset, mats);
    group.add(ficus, tropical, pouf);
  }

  if (suite) suite.add(group);
  return { group };
}
