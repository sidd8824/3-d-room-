import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BED, CEIL_H } from './layout.js';

/**
 * Generates a subtle micro-perforated acoustic weave albedo + bump map
 * for the soundbar grille so close-up views show real textile grain.
 */
function createAcousticFabricTextures() {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = colCanvas.height = size;
  const cCtx = colCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  cCtx.fillStyle = '#18181a';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#b0b0b0';
  bCtx.fillRect(0, 0, size, size);

  const step = 8;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const ox = (y / step) % 2 === 0 ? 0 : step * 0.5;
      const px = (x + ox) % size;
      // Subtle woven thread highlight
      cCtx.fillStyle = '#252528';
      cCtx.fillRect(px, y, 3, 2);
      // Micro-perforation pore
      cCtx.fillStyle = '#0c0c0e';
      cCtx.beginPath();
      cCtx.arc(px + 4, y + 4, 1.35, 0, Math.PI * 2);
      cCtx.fill();

      bCtx.fillStyle = '#242424';
      bCtx.beginPath();
      bCtx.arc(px + 4, y + 4, 1.6, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.fillStyle = '#dadada';
      bCtx.fillRect(px, y, 3, 2);
    }
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(9.0, 0.7);
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(9.0, 0.7);
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

/**
 * Normalizes a BufferGeometry for safe mergeGeometries batching:
 * converts to non-indexed, keeps only position/normal/uv, applies matrix.
 */
function prepForMerge(rawGeo, matrix = null) {
  const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
  if (matrix) g.applyMatrix4(matrix);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const count = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      g.deleteAttribute(key);
    }
  }
  return g;
}

/**
 * Builds a single mitered 45-degree perimeter frame bar in the YZ plane
 * (extruded along +X) for crisp hairline champagne-brass stone framing.
 */
function makeMiterBar(pointsYZ, depthX) {
  const shape = new THREE.Shape();
  shape.moveTo(pointsYZ[0][0], pointsYZ[0][1]);
  for (let i = 1; i < pointsYZ.length; i++) {
    shape.lineTo(pointsYZ[i][0], pointsYZ[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: depthX,
    bevelEnabled: false,
  });
  // ExtrudeGeometry builds in XY plane extruded along +Z.
  // Map shape X -> world Z, shape Y -> world Y, extrude Z -> world X.
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const sx = pos.getX(i);
    const sy = pos.getY(i);
    const sz = pos.getZ(i);
    pos.setXYZ(i, sz, sy, sx);

    const nx = nrm.getX(i);
    const ny = nrm.getY(i);
    const nz = nrm.getZ(i);
    nrm.setXYZ(i, nz, ny, nx);
  }
  // Flip triangle winding after swapping X and Z axes (handedness flip).
  if (geo.index) {
    const idx = geo.index;
    for (let i = 0; i < idx.count; i += 3) {
      const b = idx.getX(i + 1);
      const c = idx.getX(i + 2);
      idx.setX(i + 1, c);
      idx.setX(i + 2, b);
    }
  } else {
    for (let i = 0; i < pos.count; i += 3) {
      const bx = pos.getX(i + 1), by = pos.getY(i + 1), bz = pos.getZ(i + 1);
      const cx = pos.getX(i + 2), cy = pos.getY(i + 2), cz = pos.getZ(i + 2);
      pos.setXYZ(i + 1, cx, cy, cz);
      pos.setXYZ(i + 2, bx, by, bz);

      const nbx = nrm.getX(i + 1), nby = nrm.getY(i + 1), nbz = nrm.getZ(i + 1);
      const ncx = nrm.getX(i + 2), ncy = nrm.getY(i + 2), ncz = nrm.getZ(i + 2);
      nrm.setXYZ(i + 1, ncx, ncy, ncz);
      nrm.setXYZ(i + 2, nbx, nby, nbz);

      const uv = geo.attributes.uv;
      if (uv) {
        const bu = uv.getX(i + 1), bv = uv.getY(i + 1);
        const cu = uv.getX(i + 2), cv = uv.getY(i + 2);
        uv.setXY(i + 1, cu, cv);
        uv.setXY(i + 2, bu, bv);
      }
    }
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds a rounded-front credenza profile in world XZ (back flat at xMin,
 * rounded bullnose corners on the front at xMax with radius R), extruded
 * along +Y from y=0 to y=height. Optional bevel creates crisp bullnose edges.
 */
function makeBullnosePlanGeometry(xMin, xMax, zHalf, radius, height, bevelSize = 0, bevelThickness = 0, bevelSegs = 2) {
  const bxMin = xMin + bevelSize;
  const bxMax = xMax - bevelSize;
  const bzHalf = zHalf - bevelSize;
  const r = Math.min(radius - bevelSize, bzHalf * 0.95, (bxMax - bxMin) * 0.95);

  // Shape coordinates: sx = x, sy = -z (rotated around X by -PI/2 maps (sx, sy, sz) -> (sx, sz, -sy) = (x, y, z))
  const shape = new THREE.Shape();
  shape.moveTo(bxMin, -bzHalf);
  shape.lineTo(bxMax - r, -bzHalf);
  shape.absarc(bxMax - r, -bzHalf + r, r, -Math.PI * 0.5, 0, false);
  shape.lineTo(bxMax, bzHalf - r);
  shape.absarc(bxMax - r, bzHalf - r, r, 0, Math.PI * 0.5, false);
  shape.lineTo(bxMin, bzHalf);
  shape.closePath();

  const innerDepth = Math.max(0.001, height - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    curveSegments: 16,
    bevelEnabled: bevelSize > 0 && bevelThickness > 0,
    bevelSize,
    bevelThickness,
    bevelSegments: bevelSegs,
  });

  // Rotate so extrude +Z becomes +Y, shape +Y becomes -Z
  geo.rotateX(-Math.PI * 0.5);
  // Shift vertically so exact bottom sits at y = 0 and top sits at y = height
  geo.computeBoundingBox();
  const minY = geo.boundingBox.min.y;
  geo.translate(0, -minY, 0);

  // Assign clean world-scale planar UVs so stone/wood grain reads naturally
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const ny = Math.abs(nrm.getY(i));
    if (ny > 0.5) {
      uv.setXY(i, (pz + zHalf) / (zHalf * 2), (px - xMin) / (xMax - xMin));
    } else {
      uv.setXY(i, (pz + zHalf) * 0.65, py * 1.4);
    }
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Assigns exact symmetrical UV coordinates to one half of the book-matched
 * marble slab so veining mirrors cleanly across the centerline Z = centerZ.
 */
function applyBookMatchUV(geo, sideSign, halfWidth, yMin, yMax) {
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const height = yMax - yMin;
  for (let i = 0; i < pos.count; i++) {
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    // Distance from centerline (0 at center seam, 1 at outer wing edge)
    const distFromCenter = THREE.MathUtils.clamp((pz * sideSign) / halfWidth, 0, 1);
    // Mirror U symmetrically from 0.08..0.92 inside the marble texture
    const u = 0.08 + distFromCenter * 0.42;
    const v = THREE.MathUtils.clamp((py - yMin) / height, 0, 1);
    uv.setXY(i, u, v);
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
}

/**
 * Builds the bespoke luxury Italian media wall centerpiece along X = 0,
 * centered at Z = BED.centerZ. All static sub-meshes are batched by material
 * via mergeGeometries for minimal draw calls.
 *
 * @param {THREE.Object3D} parent
 * @param {object} mats
 * @returns {{ group: THREE.Group, ledMeshes: THREE.Mesh[], lights: THREE.Light[], consoleTopY: number, tvAnchor: { x: number, y: number, z: number } }}
 */
export function buildMediaWall(parent, mats) {
  const CZ = BED.centerZ;
  const H = CEIL_H; // 3.30 m
  const CONSOLE_TOP_Y = 0.568;
  const TV_Y = 1.44;
  const TV_ANCHOR = { x: 0.082, y: TV_Y, z: CZ };

  const group = new THREE.Group();
  group.name = 'KidsMediaWall';
  // Work in local coords where Z = 0 is the media wall centerline (BED.centerZ)
  group.position.set(0, 0, CZ);
  parent.add(group);

  // ---- Cloned & calibrated materials (never mutate shared mats) ----
  const marbleBase = mats.southMarbleMat.clone();
  marbleBase.lightMap = null;
  marbleBase.aoMap = null;
  marbleBase.color.setHex(0xf3efe9);
  marbleBase.roughness = 0.28;
  marbleBase.metalness = 0.02;
  marbleBase.clearcoat = 0.22;
  marbleBase.clearcoatRoughness = 0.28;
  marbleBase.envMapIntensity = 0.68;
  if (marbleBase.map) {
    const mTex = marbleBase.map.clone();
    mTex.wrapS = mTex.wrapT = THREE.MirroredRepeatWrapping;
    mTex.repeat.set(1, 1);
    mTex.needsUpdate = true;
    marbleBase.map = mTex;
  }

  const travertineMat = mats.southMarbleMat.clone();
  travertineMat.lightMap = null;
  travertineMat.aoMap = null;
  travertineMat.color.setHex(0xe9e1d5);
  travertineMat.roughness = 0.38;
  travertineMat.metalness = 0.01;
  travertineMat.clearcoat = 0.14;
  travertineMat.clearcoatRoughness = 0.38;
  travertineMat.envMapIntensity = 0.54;
  if (travertineMat.map) {
    const tTex = travertineMat.map.clone();
    tTex.wrapS = tTex.wrapT = THREE.RepeatWrapping;
    tTex.repeat.set(1.6, 0.55);
    tTex.needsUpdate = true;
    travertineMat.map = tTex;
  }

  const walnutMat = mats.walnutMat.clone();
  walnutMat.color.setHex(0xa88260);
  walnutMat.roughness = 0.56;
  walnutMat.metalness = 0.03;
  walnutMat.envMapIntensity = 0.66;

  const walnutDarkMat = mats.walnutMat.clone();
  walnutDarkMat.color.setHex(0x6e5139);
  walnutDarkMat.roughness = 0.66;
  walnutDarkMat.metalness = 0.02;
  walnutDarkMat.envMapIntensity = 0.48;

  const bronzeMat = mats.darkBronzeMat.clone();
  bronzeMat.color.setHex(0x27201b);
  bronzeMat.metalness = 0.78;
  bronzeMat.roughness = 0.34;
  bronzeMat.envMapIntensity = 1.05;

  const brassMat = mats.champagneChromeMat.clone();
  brassMat.color.setHex(0xd8bc8d);
  brassMat.metalness = 0.90;
  brassMat.roughness = 0.25;
  brassMat.envMapIntensity = 1.38;

  const aluminumMat = new THREE.MeshStandardMaterial({
    color: 0x62605d,
    metalness: 0.86,
    roughness: 0.30,
    envMapIntensity: 1.15,
  });

  const soundbarBodyMat = new THREE.MeshStandardMaterial({
    color: 0x1b1b1d,
    metalness: 0.36,
    roughness: 0.42,
    envMapIntensity: 0.82,
  });

  const acousticTex = createAcousticFabricTextures();
  const acousticFabricMat = new THREE.MeshStandardMaterial({
    map: acousticTex.map,
    bumpMap: acousticTex.bumpMap,
    bumpScale: 0.0022,
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.06,
    envMapIntensity: 0.35,
  });

  const standbyLedMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.7, 0.95, 0.35),
  });

  const biasHaloMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.45, 0.98, 0.54),
    side: THREE.DoubleSide,
  });

  // Main cove LED strips share mats.warmLedMat so scene lighting moods sync automatically.
  const coveLedMat = mats.warmLedMat;

  // ---- Batching buckets ----
  const batches = new Map();
  const pushGeo = (mat, geo, matrix = null) => {
    const prepped = prepForMerge(geo, matrix);
    if (!batches.has(mat)) batches.set(mat, []);
    batches.get(mat).push(prepped);
  };

  const m4 = new THREE.Matrix4();
  const pushBox = (mat, sx, sy, sz, px, py, pz) => {
    const g = new THREE.BoxGeometry(sx, sy, sz);
    m4.makeTranslation(px, py, pz);
    pushGeo(mat, g, m4);
    g.dispose();
  };

  const pushRoundedBox = (mat, sx, sy, sz, segs, radius, px, py, pz) => {
    const g = new RoundedBoxGeometry(sx, sy, sz, segs, radius);
    m4.makeTranslation(px, py, pz);
    pushGeo(mat, g, m4);
    g.dispose();
  };

  const ledMeshes = [];
  const lights = [];

  const addLedMesh = (name, geo, mat, px, py, pz) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.position.set(px, py, pz);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    group.add(mesh);
    ledMeshes.push(mesh);
    return mesh;
  };

  // =========================================================================
  // 1. BOOK-MATCHED MARBLE CENTER PANEL
  //    Span: Z = [-1.16..+1.16] (world 1.281..3.601), Y = [0.08..3.26], X = [0..0.042]
  // =========================================================================
  const marbleHalf = 1.16;
  const reveal = 0.014; // 14 mm recessed dark-bronze shadow reveal
  const slabInnerHalf = marbleHalf - reveal; // 1.146 m
  const centerJointHalf = 0.0012; // 2.4 mm hairline bronze book-match seam
  const slabY0 = 0.08 + reveal; // 0.094 m
  const slabY1 = 3.26 - reveal; // 3.246 m
  const slabH = slabY1 - slabY0; // 3.152 m
  const slabCY = (slabY0 + slabY1) * 0.5;
  const slabW = slabInnerHalf - centerJointHalf; // 1.1448 m per half
  const slabDepth = 0.024; // X = [0.018..0.042]

  // Sealed architectural backing plane spanning the full elevation width behind reveals
  pushBox(bronzeMat, 0.018, H, 3.452, 0.009, H * 0.5, 0);

  // Center brushed champagne-brass base plinth boot (Y = 0..0.066)
  pushBox(brassMat, 0.036, 0.066, marbleHalf * 2, 0.018, 0.033, 0);
  // Crisp 14 mm shadow reveal strip directly above base boot
  pushBox(bronzeMat, 0.020, 0.014, marbleHalf * 2, 0.010, 0.073, 0);

  // Recessed top ceiling shadow gap cap (Y = 3.26..3.30)
  pushBox(bronzeMat, 0.022, 0.040, marbleHalf * 2, 0.011, 3.280, 0);

  // Center butterfly book-match dark-bronze seam between left & right marble halves
  pushBox(bronzeMat, slabDepth + 0.001, slabH, centerJointHalf * 2, 0.018 + slabDepth * 0.5, slabCY, 0);

  // Left (-Z) and Right (+Z) book-matched beveled stone slabs
  for (const side of [-1, 1]) {
    const g = new RoundedBoxGeometry(slabDepth, slabH, slabW, 2, 0.0028);
    const cz = side * (centerJointHalf + slabW * 0.5);
    g.translate(0.018 + slabDepth * 0.5, slabCY, cz);
    applyBookMatchUV(g, side, slabInnerHalf, slabY0, slabY1);
    pushGeo(marbleBase, g);
    g.dispose();
  }

  // Mitered brushed champagne-brass hairline border strips (6 mm face, protruding 2 mm proud to X=0.044)
  const bThick = 0.006;
  const bDepth = 0.026; // X = [0.018..0.044]
  const zOut = slabInnerHalf + 0.001;
  const zIn = zOut - bThick;
  const yTopOut = slabY1 + 0.001;
  const yTopIn = yTopOut - bThick;
  const yBotOut = slabY0 - 0.001;
  const yBotIn = yBotOut + bThick;

  const miterBars = [
    // Top horizontal miter bar
    [[-zOut, yTopOut], [zOut, yTopOut], [zIn, yTopIn], [-zIn, yTopIn]],
    // Bottom horizontal miter bar
    [[-zIn, yBotIn], [zIn, yBotIn], [zOut, yBotOut], [-zOut, yBotOut]],
    // North (-Z) vertical miter bar
    [[-zOut, yBotOut], [-zIn, yBotIn], [-zIn, yTopIn], [-zOut, yTopOut]],
    // South (+Z) vertical miter bar
    [[zIn, yBotIn], [zOut, yBotOut], [zOut, yTopOut], [zIn, yTopIn]],
  ];
  for (const pts of miterBars) {
    const barGeo = makeMiterBar(pts, bDepth);
    barGeo.translate(0.018, 0, 0);
    pushGeo(brassMat, barGeo);
    barGeo.dispose();
  }

  // Concealed top & bottom horizontal warm LED wash strips inside the 14 mm marble shadow reveals
  addLedMesh(
    'MediaWall_TopMarbleLED',
    new THREE.BoxGeometry(0.008, 0.005, slabInnerHalf * 2 - 0.04),
    coveLedMat,
    0.024,
    3.257,
    0
  );
  addLedMesh(
    'MediaWall_BottomMarbleLED',
    new THREE.BoxGeometry(0.008, 0.005, slabInnerHalf * 2 - 0.04),
    coveLedMat,
    0.024,
    0.083,
    0
  );

  // =========================================================================
  // 2. PAIR OF VERTICALLY FLUTED WALNUT WING TOWERS
  //    Span: Z = [-1.72..-1.18] and [+1.18..+1.72], Y = [0.08..3.26], X = [0..0.085]
  //    14 actual 3D rounded half-round fluted walnut reeds per tower!
  // =========================================================================
  const wingInnerZ = 1.18;
  const wingOuterZ = 1.72;
  const wingW = wingOuterZ - wingInnerZ; // 0.54 m
  const wingH = 3.26 - 0.08; // 3.18 m
  const wingCY = 1.67;
  const cheekT = 0.006; // 6 mm side framing cheeks
  const reedCount = 14;
  const reedBayW = wingW - cheekT * 2; // 0.528 m
  const reedPitch = reedBayW / reedCount; // ~0.03771 m
  const reedR = 0.0155; // 31 mm wide reeds -> crisp ~6.7 mm dark troughs
  const reedDepthScale = (0.085 - 0.056) / reedR; // projects from X=0.056 out to exact X=0.085
  const reedH = wingH - 0.012; // tucked cleanly inside top/bottom 6 mm brass caps

  const sharedReedGeo = new THREE.CylinderGeometry(reedR, reedR, reedH, 14, 1);
  sharedReedGeo.scale(reedDepthScale, 1, 1);

  for (const side of [-1, 1]) {
    const wCenterZ = side * (wingInnerZ + wingW * 0.5);
    const zMin = Math.min(side * wingInnerZ, side * wingOuterZ);
    const zMax = Math.max(side * wingInnerZ, side * wingOuterZ);

    // Slim brushed champagne-brass base boot (Y = 0..0.072, recessed 3 mm from reed apex)
    pushBox(brassMat, 0.082, 0.072, wingW, 0.041, 0.036, wCenterZ);
    // 8 mm recessed dark-bronze shadow reveal above base boot
    pushBox(bronzeMat, 0.058, 0.008, wingW, 0.029, 0.076, wCenterZ);

    // Recessed dark-bronze top ceiling shadow gap cap (Y = 3.26..3.30)
    pushBox(bronzeMat, 0.052, 0.040, wingW, 0.026, 3.280, wCenterZ);

    // Wing structural carcass backing & dark trough plane
    pushBox(bronzeMat, 0.048, wingH, wingW, 0.024, wingCY, wCenterZ);
    // Warm dark-walnut trough inner board so grazing angles never show cold gaps
    pushBox(walnutDarkMat, 0.010, reedH, reedBayW, 0.051, wingCY, wCenterZ);

    // Inner & outer solid dark-bronze vertical cheeks framing the reeds (full 85 mm depth)
    pushBox(bronzeMat, 0.085, wingH, cheekT, 0.0425, wingCY, zMin + cheekT * 0.5);
    pushBox(bronzeMat, 0.085, wingH, cheekT, 0.0425, wingCY, zMax - cheekT * 0.5);

    // Crisp outer perimeter return capping the media wall into the plaster wall
    pushBox(bronzeMat, 0.085, H, 0.006, 0.0425, H * 0.5, side * (wingOuterZ + 0.003));

    // Top & bottom brushed champagne-brass reed retainer caps (6 mm tall, exact flush at X=0.085)
    pushBox(brassMat, 0.030, 0.006, reedBayW, 0.070, 0.083, wCenterZ);
    pushBox(brassMat, 0.030, 0.006, reedBayW, 0.070, 3.257, wCenterZ);

    // 14 real 3D fluted walnut vertical reeds per wing tower
    const startZ = wCenterZ - reedBayW * 0.5 + reedPitch * 0.5;
    for (let i = 0; i < reedCount; i++) {
      const rz = startZ + i * reedPitch;
      m4.makeTranslation(0.056, wingCY, rz);
      pushGeo(walnutMat, sharedReedGeo, m4);
    }

    // Subtle diffuser baffle lip on the inner edge of the wing sheltering the vertical cove LED
    pushBox(bronzeMat, 0.012, wingH - 0.02, 0.004, 0.039, wingCY, side * (wingInnerZ - 0.002));

    // Recessed vertical warm LED cove diffuser strip tucked in the 20 mm shadow channel
    // between marble edge (1.16) and fluted wing (1.18)
    addLedMesh(
      side < 0 ? 'MediaWall_NorthCoveLED' : 'MediaWall_SouthCoveLED',
      new THREE.BoxGeometry(0.008, wingH - 0.03, 0.005),
      coveLedMat,
      0.025,
      wingCY,
      side * 1.170
    );
  }
  sharedReedGeo.dispose();

  // =========================================================================
  // 3. SCULPTED FLOATING WALNUT CREDENZA
  //    Span: Z = [-1.08..+1.08] (2.16 m wide), X = [0.02..0.35], body Y = [0.30..0.54]
  //    Honed travertine chamfered slab Y = [0.54..0.568], X = [0.015..0.360]
  // =========================================================================
  const credHalfZ = 1.08;
  const credFrontX = 0.350;
  const credBackX = 0.020;
  const cornerR = 0.120; // curved bullnose vertical end-cheeks
  const credBotY = 0.300;
  const credTopY = 0.540;
  const credH = credTopY - credBotY; // 0.240 m
  const credCY = (credBotY + credTopY) * 0.5;

  // Inner dark-bronze structural carcass (creates crisp 3-4 mm shadow reveals between drawers)
  const carcassGeo = makeBullnosePlanGeometry(credBackX, credFrontX - 0.022, credHalfZ - 0.014, cornerR - 0.014, credH - 0.012);
  carcassGeo.translate(0, credBotY + 0.006, 0);
  pushGeo(bronzeMat, carcassGeo);
  carcassGeo.dispose();

  // Bottom chamfered walnut under-body apron (so low bed angles show warm sculpted walnut)
  const apronGeo = makeBullnosePlanGeometry(credBackX, credFrontX - 0.010, credHalfZ - 0.006, cornerR - 0.006, 0.014, 0.003, 0.003, 2);
  apronGeo.translate(0, credBotY, 0);
  pushGeo(walnutDarkMat, apronGeo);
  apronGeo.dispose();

  // Concealed top walnut shadow apron directly under travertine slab overhang
  const topApronGeo = makeBullnosePlanGeometry(credBackX, credFrontX - 0.012, credHalfZ - 0.006, cornerR - 0.006, 0.016, 0.002, 0.002, 2);
  topApronGeo.translate(0, credTopY - 0.016, 0);
  pushGeo(walnutDarkMat, topApronGeo);
  topApronGeo.dispose();

  // Wrapped vertical fluted walnut slats along BOTH curved bullnose end-cheeks & side returns
  const cheekReedH = 0.214; // Y = [0.312..0.526]
  const cheekReedCY = 0.312 + cheekReedH * 0.5;
  const cheekReedGeo = new THREE.CylinderGeometry(0.011, 0.011, cheekReedH, 10, 1);
  const arcCenterX = credFrontX - cornerR; // 0.230
  const curveSteps = 9;
  const qRot = new THREE.Quaternion();
  const vPos = new THREE.Vector3();
  const vScale = new THREE.Vector3(1.15, 1, 1);
  const yAxis = new THREE.Vector3(0, 1, 0);

  for (const side of [-1, 1]) {
    const arcCenterZ = side * (credHalfZ - cornerR); // ±0.960
    const slatR = cornerR - 0.013; // slats peak cleanly right at R = 0.120

    // Curved tambour slats around the 90-degree bullnose corner
    for (let i = 0; i < curveSteps; i++) {
      const t = (i + 0.5) / curveSteps;
      const theta = t * Math.PI * 0.5; // 0 = front (+X), PI/2 = side (±Z)
      const px = arcCenterX + Math.cos(theta) * slatR;
      const pz = arcCenterZ + side * Math.sin(theta) * slatR;
      vPos.set(px, cheekReedCY, pz);
      qRot.setFromAxisAngle(yAxis, -side * theta);
      m4.compose(vPos, qRot, vScale);
      pushGeo(walnutMat, cheekReedGeo, m4);
    }

    // Flat side return slats from curve tangent (X = 0.23) back to the marble face (X = 0.042)
    const sideSteps = 7;
    const xStart = 0.056;
    const xEnd = arcCenterX - 0.010;
    for (let i = 0; i < sideSteps; i++) {
      const px = xStart + ((i + 0.5) / sideSteps) * (xEnd - xStart);
      vPos.set(px, cheekReedCY, side * (credHalfZ - 0.013));
      qRot.setFromAxisAngle(yAxis, Math.PI * 0.5);
      m4.compose(vPos, qRot, vScale);
      pushGeo(walnutMat, cheekReedGeo, m4);
    }

    // Wait to add the single wrap-around brass reveal band cleanly below both drawers and curved slats
  }
  cheekReedGeo.dispose();

  // Slim brushed champagne-brass hairline collar tucked cleanly inside the 12 mm lower shadow reveal
  const cheekTrimGeo = makeBullnosePlanGeometry(credBackX + 0.022, credFrontX - 0.008, credHalfZ - 0.006, cornerR - 0.006, 0.004);
  cheekTrimGeo.translate(0, credBotY + 0.007, 0);
  pushGeo(brassMat, cheekTrimGeo);
  cheekTrimGeo.dispose();

  // 4 Distinct recessed fluted drawer fronts with 4 mm dark shadow reveals + brass edge pulls
  const flatSpanZ = (credHalfZ - cornerR) * 2; // 1.920 m
  const drawerGap = 0.004;
  const drawerCount = 4;
  const drawerW = (flatSpanZ - (drawerCount + 1) * drawerGap) / drawerCount; // 0.475 m each
  const drawerY0 = 0.312;
  const drawerY1 = 0.520;
  const drawerH = drawerY1 - drawerY0; // 0.208 m
  const drawerCY = (drawerY0 + drawerY1) * 0.5;
  const drawerReedCount = 13;
  const drawerReedPad = 0.008;
  const drawerReedSpan = drawerW - drawerReedPad * 2;
  const drawerReedPitch = drawerReedSpan / drawerReedCount;
  const drawerReedR = 0.0135;
  const drawerReedGeo = new THREE.CylinderGeometry(drawerReedR, drawerReedR, drawerH - 0.010, 12, 1);
  drawerReedGeo.scale(0.88, 1, 1); // projects from X=0.338 to X=0.350

  for (let d = 0; d < drawerCount; d++) {
    const dz = -flatSpanZ * 0.5 + drawerGap + drawerW * 0.5 + d * (drawerW + drawerGap);

    // Beveled walnut drawer substrate behind the vertical flutes
    pushRoundedBox(walnutDarkMat, 0.014, drawerH, drawerW, 2, 0.002, 0.332, drawerCY, dz);

    // 13 actual 3D vertical fluted walnut slats per drawer front (52 total!)
    const z0 = dz - drawerReedSpan * 0.5 + drawerReedPitch * 0.5;
    for (let r = 0; r < drawerReedCount; r++) {
      m4.makeTranslation(0.338, drawerCY - 0.002, z0 + r * drawerReedPitch);
      pushGeo(walnutMat, drawerReedGeo, m4);
    }

    // Crisp horizontal brushed champagne-brass L-channel finger pull along each drawer top lip
    pushRoundedBox(brassMat, 0.024, 0.005, drawerW - 0.004, 2, 0.001, 0.339, drawerY1 + 0.003, dz);
    pushBox(brassMat, 0.0035, 0.011, drawerW - 0.004, 0.3492, drawerY1 - 0.002, dz);
  }
  drawerReedGeo.dispose();

  // Honed Travertine / Calacatta chamfered bullnose countertop slab (exact Y = 0.540..0.568)
  const slabGeo = makeBullnosePlanGeometry(0.015, 0.360, 1.088, 0.128, 0.028, 0.004, 0.004, 3);
  slabGeo.translate(0, credTopY, 0);
  pushGeo(travertineMat, slabGeo);
  slabGeo.dispose();

  // Recessed matte-bronze media niche fascia accent & IR receiver lip tucked cleanly under center overhang
  pushRoundedBox(bronzeMat, 0.012, 0.012, 1.10, 2, 0.002, 0.344, credTopY - 0.009, 0);
  // Subtle recessed dark cable pass-through grommet flush at back center of travertine top (behind soundbar)
  pushRoundedBox(bronzeMat, 0.056, 0.004, 0.120, 2, 0.0015, 0.070, CONSOLE_TOP_Y + 0.001, 0);
  pushBox(soundbarBodyMat, 0.022, 0.005, 0.064, 0.068, CONSOLE_TOP_Y + 0.0015, 0);

  // Concealed under-credenza floating warm LED diffuser strip (Y = 0.296) + shadow baffle skirt
  pushBox(bronzeMat, 0.008, 0.008, 1.88, 0.205, 0.297, 0);
  addLedMesh(
    'MediaWall_UnderCredenzaLED',
    new THREE.BoxGeometry(0.016, 0.006, 1.86),
    coveLedMat,
    0.175,
    0.296,
    0
  );

  // Subtle warm floor-bounce PointLight tucked underneath the floating credenza
  const floorBounce = new THREE.PointLight(0xffbe6d, 0.44, 2.35, 2.0);
  floorBounce.position.set(0.28, 0.22, 0);
  group.add(floorBounce);
  lights.push(floorBounce);

  // =========================================================================
  // 4. FLAGSHIP MINIMALIST SOUNDBAR
  //    Seated flush at Y = 0.568..0.630, X = [0.14..0.24], Z = [-0.52..+0.52]
  // =========================================================================
  const sbLen = 1.04;
  const sbDepth = 0.10;
  const sbChassisH = 0.057;
  const sbFootH = 0.005;
  const sbX = 0.19; // spans X = [0.14..0.24]
  const sbCY = CONSOLE_TOP_Y + sbFootH + sbChassisH * 0.5; // top exact at 0.630

  // Two recessed vibration-isolation feet grounded flush at Y = 0.568
  for (const s of [-1, 1]) {
    pushRoundedBox(bronzeMat, 0.062, sbFootH, 0.072, 2, 0.0015, sbX, CONSOLE_TOP_Y + sbFootH * 0.5, s * 0.41);
  }

  // Matte charcoal rounded chassis
  pushRoundedBox(soundbarBodyMat, sbDepth, sbChassisH, sbLen, 4, 0.014, sbX, sbCY, 0);

  // Micro-perforated dark acoustic fabric front grille
  pushRoundedBox(acousticFabricMat, 0.006, 0.044, sbLen - 0.036, 3, 0.003, 0.239, sbCY, 0);

  // Razor-slim brushed champagne-brass top front accent hairline & center bezel badge
  pushRoundedBox(brassMat, 0.004, 0.0022, sbLen - 0.034, 1, 0.0008, 0.235, CONSOLE_TOP_Y + 0.0598, 0);
  pushRoundedBox(brassMat, 0.0035, 0.0075, 0.044, 2, 0.001, 0.2422, sbCY, 0);

  // Subtle warm amber standby pinhole LED on front right of soundbar grille
  const standbyDot = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 10, 10), standbyLedMat);
  standbyDot.name = 'Soundbar_StandbyLED';
  standbyDot.position.set(0.2422, sbCY, 0.445);
  group.add(standbyDot);

  // =========================================================================
  // 5. TV BACKING HALO & RECESSED CABLE CHANNEL
  //    Mount plate X = [0.042..0.068], centered at Y = 1.44, Z = 0
  // =========================================================================
  const mountW = 1.06;
  const mountH = 0.54;
  // Flush dark-bronze wall mount backing plate (back kisses marble face at X=0.042, front kisses TV back at X=0.068)
  pushRoundedBox(bronzeMat, 0.026, mountH, mountW, 2, 0.004, 0.055, TV_Y, 0);

  // Concealed ultra-slim stone-matched vertical cable raceway dropping invisibly behind TV into console grommet
  const racewayTopY = TV_Y - mountH * 0.5 + 0.02; // 1.19
  const racewayBotY = CONSOLE_TOP_Y; // 0.568
  const racewayH = racewayTopY - racewayBotY;
  const racewayCY = (racewayTopY + racewayBotY) * 0.5;
  const stoneRacewayMat = marbleBase.clone();
  stoneRacewayMat.color.setHex(0xe8e4dc);
  stoneRacewayMat.roughness = 0.42;
  pushRoundedBox(stoneRacewayMat, 0.011, racewayH, 0.018, 2, 0.002, 0.0475, racewayCY, 0);
  // Subtle hairline recessed edge reveal along the slim channel
  pushBox(brassMat, 0.004, racewayH, 0.0018, 0.0445, racewayCY, -0.0098);
  pushBox(brassMat, 0.004, racewayH, 0.0018, 0.0445, racewayCY, 0.0098);

  // Subtle warm cinema-grade bias LED halo ring tucked right behind the TV bezel
  const haloThick = 0.007;
  const haloX = 0.052;
  const hHW = mountW * 0.5 + 0.006;
  const hHH = mountH * 0.5 + 0.006;
  const haloParts = [
    new THREE.BoxGeometry(0.008, haloThick, hHW * 2).translate(0, hHH, 0),
    new THREE.BoxGeometry(0.008, haloThick, hHW * 2).translate(0, -hHH, 0),
    new THREE.BoxGeometry(0.008, hHH * 2, haloThick).translate(0, 0, -hHW),
    new THREE.BoxGeometry(0.008, hHH * 2, haloThick).translate(0, 0, hHW),
  ];
  const haloGeo = mergeGeometries(haloParts.map((g) => prepForMerge(g)));
  haloParts.forEach((g) => g.dispose());
  addLedMesh('MediaWall_TVBiasHalo', haloGeo, biasHaloMat, haloX, TV_Y, 0);

  // =========================================================================
  // 6. BATCH ALL STATIC SUB-MESHES BY MATERIAL
  // =========================================================================
  const matLabels = new Map([
    [marbleBase, 'MediaWall_BookMatchedMarble'],
    [stoneRacewayMat, 'MediaWall_CableRaceway'],
    [travertineMat, 'MediaWall_TravertineTop'],
    [walnutMat, 'MediaWall_FlutedWalnut'],
    [walnutDarkMat, 'MediaWall_WalnutSubstrate'],
    [bronzeMat, 'MediaWall_DarkBronzeReveals'],
    [brassMat, 'MediaWall_ChampagneBrass'],
    [aluminumMat, 'MediaWall_CableRaceway'],
    [soundbarBodyMat, 'MediaWall_SoundbarChassis'],
    [acousticFabricMat, 'MediaWall_SoundbarGrille'],
  ]);

  for (const [mat, geos] of batches) {
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = matLabels.get(mat) || 'MediaWall_Batch';
    const isTinyTrim = mat === brassMat || mat === aluminumMat;
    mesh.castShadow = !isTinyTrim && mat !== marbleBase;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  return {
    group,
    ledMeshes,
    lights,
    consoleTopY: CONSOLE_TOP_Y,
    tvAnchor: TV_ANCHOR,
  };
}
