import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CEIL_H } from './layout.js';

/**
 * Exact architectural constants for the Villa 512 — Room 2 Royal Arched Study Wall
 * along the West Wall (X = 0.000 m, inward normal +X).
 */
export const STUDY_WALL_BOUNDS = { minZ: 0.640, maxZ: 4.720 };
export const STUDY_SHELF_TOP_Y = [1.594, 2.074];
export const STUDY_BAYS = [
  { id: 'north', index: 0, centerZ: 1.360, minZ: 0.760, maxZ: 1.960, width: 1.200 },
  { id: 'center', index: 1, centerZ: 2.680, minZ: 2.080, maxZ: 3.280, width: 1.200 },
  { id: 'south', index: 2, centerZ: 4.000, minZ: 3.400, maxZ: 4.600, width: 1.200 },
];

const PILASTER_CENTERS = [0.700, 2.020, 3.340, 4.660];
const SOFFIT_Y = 3.160;
const WALL_X0 = 0.0005; // 0.5 mm proud of plaster wall X=0 to prevent z-fighting

/**
 * Generates a fine procedural Belgian linen canvas texture (albedo + bump)
 * featuring cross-hatch warp/weft weave threads and delicate diamond tufting lines.
 */
function createBelgianLinenTextures() {
  if (typeof document === 'undefined') {
    return { map: null, bumpMap: null };
  }

  const size = 512;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = colCanvas.height = size;
  const cCtx = colCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  // Warm ivory-oatmeal Belgian linen base
  cCtx.fillStyle = '#ebe3d5';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Deterministic pseudo-random helper for organic slub threads
  let seed = 51237;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Fine cross-hatch warp & weft weave
  const step = 4;
  for (let y = 0; y < size; y += step) {
    const shade = Math.round((rand() - 0.5) * 10);
    cCtx.fillStyle = `rgb(${232 + shade}, ${223 + shade}, ${208 + shade})`;
    cCtx.fillRect(0, y, size, 1.5);
    bCtx.fillStyle = shade > 0 ? '#969696' : '#6c6c6c';
    bCtx.fillRect(0, y, size, 1.5);
  }
  for (let x = 0; x < size; x += step) {
    const shade = Math.round((rand() - 0.5) * 10);
    cCtx.fillStyle = `rgba(${222 + shade}, ${212 + shade}, ${196 + shade}, 0.55)`;
    cCtx.fillRect(x, 0, 1.5, size);
    bCtx.fillStyle = shade > 0 ? 'rgba(165,165,165,0.55)' : 'rgba(95,95,95,0.55)';
    bCtx.fillRect(x, 0, 1.5, size);
  }

  // Subtle alternating basketweave texture highlights
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const bright = ((x / step + y / step) & 1) === 0;
      cCtx.fillStyle = bright ? 'rgba(255,250,242,0.22)' : 'rgba(176,162,142,0.16)';
      cCtx.fillRect(x, y, 2, 2);
      bCtx.fillStyle = bright ? 'rgba(210,210,210,0.25)' : 'rgba(60,60,60,0.22)';
      bCtx.fillRect(x, y, 2, 2);
    }
  }

  // Fine architectural diamond quilting / tufting lines (45° & 135° lattice)
  const diagStep = 128;
  const drawDiamondLattice = (ctx, stroke, width, offsetX = 0, offsetY = 0) => {
    ctx.save();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    for (let k = -size; k <= size * 2; k += diagStep) {
      ctx.beginPath();
      ctx.moveTo(k + offsetX, offsetY);
      ctx.lineTo(k + size + offsetX, size + offsetY);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(k + offsetX, offsetY);
      ctx.lineTo(k - size + offsetX, size + offsetY);
      ctx.stroke();
    }
    ctx.restore();
  };

  // Soft quilted groove shadow + warm champagne ribbon stitch line
  drawDiamondLattice(cCtx, 'rgba(138, 122, 102, 0.24)', 3.2, 0.8, 1.0);
  drawDiamondLattice(cCtx, 'rgba(205, 185, 152, 0.52)', 1.2, 0, 0);
  drawDiamondLattice(bCtx, 'rgba(36, 36, 36, 0.65)', 3.0, 0, 0);
  drawDiamondLattice(bCtx, 'rgba(220, 220, 220, 0.35)', 1.2, -1.5, -1.5);

  // Delicate tufted dimple shading at diamond intersections
  for (let y = 0; y <= size; y += diagStep * 0.5) {
    for (let x = 0; x <= size; x += diagStep * 0.5) {
      if (Math.round((x + y) / (diagStep * 0.5)) % 2 !== 0) continue;
      const grad = cCtx.createRadialGradient(x, y, 0.5, x, y, 9);
      grad.addColorStop(0, 'rgba(118, 102, 84, 0.28)');
      grad.addColorStop(1, 'rgba(118, 102, 84, 0)');
      cCtx.fillStyle = grad;
      cCtx.beginPath();
      cCtx.arc(x, y, 9, 0, Math.PI * 2);
      cCtx.fill();

      const bGrad = bCtx.createRadialGradient(x, y, 0.5, x, y, 8);
      bGrad.addColorStop(0, 'rgba(20, 20, 20, 0.72)');
      bGrad.addColorStop(1, 'rgba(128, 128, 128, 0)');
      bCtx.fillStyle = bGrad;
      bCtx.beginPath();
      bCtx.arc(x, y, 8, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  // Subtle recessed inner-frame vignette shadow
  const vig = cCtx.createRadialGradient(size * 0.5, size * 0.5, size * 0.32, size * 0.5, size * 0.5, size * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(92, 78, 62, 0.14)');
  cCtx.fillStyle = vig;
  cCtx.fillRect(0, 0, size, size);

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1.6, 1.0);
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1.6, 1.0);
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

/**
 * Normalizes a BufferGeometry for safe mergeGeometries batching:
 * converts to non-indexed, applies optional matrix, preserves only position/normal/uv.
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
 * Applies clean world-scale triplanar UVs so plaster, walnut, and metal textures
 * read crisply without stretching on extruded profiles.
 */
function applyWorldPlanarUV(geo, scale = 0.85, uprightWood = false) {
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  let uv = geo.attributes.uv;
  if (!uv) {
    uv = new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);
    geo.setAttribute('uv', uv);
  }
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const nx = Math.abs(nrm.getX(i));
    const ny = Math.abs(nrm.getY(i));
    if (ny > 0.5) {
      uv.setXY(i, pz * scale, px * scale);
    } else if (nx > 0.5) {
      uv.setXY(i, uprightWood ? py * scale * 0.55 : pz * scale, uprightWood ? pz * scale : py * scale);
    } else {
      uv.setXY(i, uprightWood ? py * scale * 0.55 : px * scale, uprightWood ? px * scale : py * scale);
    }
  }
}

/**
 * Extrudes a 2D shape authored in local (u = -(z - centerZ), v = y) along +X
 * from exact x0 to x1 using a proper rigid rotateY(+PI/2) (preserving outward winding).
 */
function extrudeYZShape(shape, x0, x1, centerZ, opts = {}) {
  const bevelEnabled = !!opts.bevelEnabled;
  const bevelThickness = bevelEnabled ? (opts.bevelThickness ?? 0.002) : 0;
  const bevelSize = bevelEnabled ? (opts.bevelSize ?? 0.0015) : 0;
  const bevelSegments = bevelEnabled ? (opts.bevelSegments ?? 2) : 1;
  const innerDepth = Math.max(0.0008, (x1 - x0) - bevelThickness * 2);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    curveSegments: opts.curveSegments ?? 36,
    bevelEnabled,
    bevelThickness,
    bevelSize,
    bevelSegments,
  });

  // Proper rotation (det = +1): (sx, sy, sz) -> (sz, sy, -sx)
  geo.rotateY(Math.PI * 0.5);
  geo.computeBoundingBox();
  const minX = geo.boundingBox.min.x;
  geo.translate(x0 - minX, 0, centerZ);
  applyWorldPlanarUV(geo, opts.uvScale ?? 0.85, !!opts.uprightWood);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds a single 45-degree mitered frame bar in the YZ plane extruded along [x0, x1].
 * Points are specified in [localZ, worldY] counter-clockwise in the (localZ, Y) plane.
 */
function makeMiterBarYZ(pointsLocalZY, x0, x1, centerZ) {
  const shape = new THREE.Shape();
  // Map localZ -> sx = -localZ so rotateY(+PI/2) restores z = centerZ + localZ.
  // Reverse order so flipping X preserves counter-clockwise winding in shape space.
  const n = pointsLocalZY.length;
  shape.moveTo(-pointsLocalZY[n - 1][0], pointsLocalZY[n - 1][1]);
  for (let i = n - 2; i >= 0; i--) {
    shape.lineTo(-pointsLocalZY[i][0], pointsLocalZY[i][1]);
  }
  shape.closePath();
  return extrudeYZShape(shape, x0, x1, centerZ, {
    bevelEnabled: false,
    curveSegments: 1,
    uvScale: 1.5,
  });
}

/**
 * Builds the extruded Roman/elliptical spandrel fascia for a single bay.
 * Outer bounds: localZ ∈ [-halfOuter, +halfOuter], Y ∈ [ySpring, yTop].
 * Inner arch opening: semi-ellipse (a, b) centered at (0, ySpring).
 */
function makeArchSpandrelGeometry(x0, x1, centerZ, halfOuter, ySpring, yTop, archA, archB) {
  const bevelSize = 0.0014;
  const bevelThickness = 0.0018;
  const ho = halfOuter - bevelSize;
  const ys = ySpring + bevelSize;
  const yt = yTop - bevelSize;
  const a = archA + bevelSize;
  const b = archB + bevelSize;
  const segs = 44;

  const shape = new THREE.Shape();
  // CCW contour: bottom-left -> left arch foot -> over arch -> right arch foot -> bottom-right -> top-right -> top-left
  shape.moveTo(-ho, ys);
  shape.lineTo(-a, ys);
  for (let i = 1; i <= segs; i++) {
    const t = (i / segs) * Math.PI;
    const sx = -a * Math.cos(t);
    const sy = ySpring + b * Math.sin(t);
    shape.lineTo(sx, Math.max(ys, sy));
  }
  shape.lineTo(ho, ys);
  shape.lineTo(ho, yt);
  shape.lineTo(-ho, yt);
  shape.closePath();

  return extrudeYZShape(shape, x0, x1, centerZ, {
    bevelEnabled: true,
    bevelSize,
    bevelThickness,
    bevelSegments: 2,
    curveSegments: 1,
    uvScale: 0.75,
  });
}

/**
 * Builds an extruded elliptical arch ribbon/molding between inner (aIn, bIn)
 * and outer (aOut, bOut) semi-ellipses springing from ySpring.
 */
function makeArchRibbonGeometry(x0, x1, centerZ, ySpring, aIn, bIn, aOut, bOut, bevel = false) {
  const segs = 36;
  const shape = new THREE.Shape();
  shape.moveTo(-aOut, ySpring);
  shape.lineTo(-aIn, ySpring);
  for (let i = 1; i <= segs; i++) {
    const t = (i / segs) * Math.PI;
    shape.lineTo(-aIn * Math.cos(t), ySpring + bIn * Math.sin(t));
  }
  shape.lineTo(aOut, ySpring);
  for (let i = segs - 1; i >= 0; i--) {
    const t = (i / segs) * Math.PI;
    shape.lineTo(-aOut * Math.cos(t), ySpring + bOut * Math.sin(t));
  }
  shape.closePath();

  return extrudeYZShape(shape, x0, x1, centerZ, {
    bevelEnabled: bevel,
    bevelSize: bevel ? 0.0009 : 0,
    bevelThickness: bevel ? 0.0012 : 0,
    bevelSegments: 1,
    curveSegments: 1,
    uvScale: 1.4,
  });
}

/**
 * Builds a sculpted classical tapered keystone medallion at the arch apex.
 */
function makeKeystoneGeometry(x0, x1, centerZ, yBot, yTop, halfWBot, halfWTop) {
  const shape = new THREE.Shape();
  shape.moveTo(-halfWBot, yBot);
  shape.lineTo(halfWBot, yBot);
  shape.lineTo(halfWTop, yTop);
  shape.lineTo(-halfWTop, yTop);
  shape.closePath();

  return extrudeYZShape(shape, x0, x1, centerZ, {
    bevelEnabled: true,
    bevelSize: 0.0018,
    bevelThickness: 0.0022,
    bevelSegments: 2,
    curveSegments: 1,
    uvScale: 1.6,
  });
}

/**
 * Builds a slim sculptural curved brushed-brass architectural shelf corbel bracket
 * in the XY plane, extruded along Z centered on bracketZ.
 */
function makeCorbelBracketGeometry(xBack, xFront, yTop, dropH, thicknessZ, bracketZ) {
  const bevel = 0.001;
  const innerT = Math.max(0.001, thicknessZ - bevel * 2);

  const shape = new THREE.Shape();
  shape.moveTo(xBack, yTop);
  shape.lineTo(xBack, yTop - dropH);
  shape.lineTo(xBack + 0.014, yTop - dropH);
  // Graceful concave classical scroll curve sweeping up to cradle the shelf underside
  shape.bezierCurveTo(
    xBack + 0.018, yTop - dropH * 0.34,
    xBack + (xFront - xBack) * 0.44, yTop - 0.016,
    xFront - 0.004, yTop - 0.012
  );
  shape.lineTo(xFront, yTop);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerT,
    curveSegments: 14,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
  });

  geo.computeBoundingBox();
  const midZ = (geo.boundingBox.min.z + geo.boundingBox.max.z) * 0.5;
  geo.translate(0, 0, bracketZ - midZ);
  applyWorldPlanarUV(geo, 2.0, false);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Assigns symmetrical butterfly book-match UVs to one half of a bay's marble panel
 * so veining mirrors cleanly across the bay centerline Z = centerZ.
 */
function applyBayBookMatchUV(geo, centerZ, sideSign, halfWidth, yMin, yMax) {
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const h = yMax - yMin;
  for (let i = 0; i < pos.count; i++) {
    const py = pos.getY(i);
    const pz = pos.getZ(i) - centerZ;
    const dist = THREE.MathUtils.clamp((pz * sideSign) / halfWidth, 0, 1);
    const u = 0.10 + dist * 0.42;
    const v = THREE.MathUtils.clamp((py - yMin) / h, 0, 1);
    uv.setXY(i, u, v);
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
}

/**
 * Builds the bespoke Royal Arched Palace-Library Study Wall along the West Wall (X = 0)
 * spanning Z = 0.640..4.720 m, with 4 fluted walnut & champagne-brass pilasters,
 * 3 symmetrical backlit Roman-arched marble bays, 6 floating walnut/brass library shelves,
 * and 3 tailored Belgian-linen & brass architectural pinboards.
 *
 * @param {THREE.Object3D} parent
 * @param {object} mats - Material dictionary from createKidsMaterials()
 * @returns {{ group: THREE.Group, ledMeshes: THREE.Mesh[], lights: THREE.Light[], bays: typeof STUDY_BAYS, shelfTopY: typeof STUDY_SHELF_TOP_Y }}
 */
export function buildStudyWall(parent, mats) {
  const group = new THREE.Group();
  group.name = 'KidsRoyalStudyWall';
  parent.add(group);

  // =========================================================================
  // 1. CLONED & CALIBRATED MATERIALS (never mutate shared mats.*)
  // =========================================================================
  const marbleMat = mats.southMarbleMat.clone();
  marbleMat.lightMap = null;
  marbleMat.aoMap = null;
  marbleMat.color.setHex(0xf5f0e8);
  marbleMat.roughness = 0.27;
  marbleMat.metalness = 0.02;
  marbleMat.clearcoat = 0.24;
  marbleMat.clearcoatRoughness = 0.26;
  marbleMat.envMapIntensity = 0.72;
  if (marbleMat.map) {
    const mTex = marbleMat.map.clone();
    mTex.wrapS = mTex.wrapT = THREE.MirroredRepeatWrapping;
    mTex.repeat.set(1, 1);
    mTex.needsUpdate = true;
    marbleMat.map = mTex;
  }

  const archPlasterMat = mats.cleanWallMat.clone();
  archPlasterMat.lightMap = null;
  archPlasterMat.aoMap = null;
  archPlasterMat.color.setHex(0xf1e8db);
  archPlasterMat.roughness = 0.72;
  archPlasterMat.metalness = 0.0;
  archPlasterMat.envMapIntensity = 0.44;

  const walnutMat = mats.walnutMat.clone();
  walnutMat.color.setHex(0xa67e5b);
  walnutMat.roughness = 0.52;
  walnutMat.metalness = 0.03;
  walnutMat.envMapIntensity = 0.74;

  const walnutDarkMat = mats.walnutMat.clone();
  walnutDarkMat.color.setHex(0x6b4d36);
  walnutDarkMat.roughness = 0.60;
  walnutDarkMat.metalness = 0.02;
  walnutDarkMat.envMapIntensity = 0.56;

  const bronzeMat = mats.darkBronzeMat.clone();
  bronzeMat.color.setHex(0x28201a);
  bronzeMat.metalness = 0.80;
  bronzeMat.roughness = 0.32;
  bronzeMat.envMapIntensity = 1.10;

  const brassMat = mats.champagneChromeMat.clone();
  brassMat.color.setHex(0xdcc192);
  brassMat.metalness = 0.92;
  brassMat.roughness = 0.23;
  brassMat.envMapIntensity = 1.52;

  const linenTex = createBelgianLinenTextures();
  const pinboardLinenMat = new THREE.MeshPhysicalMaterial({
    map: linenTex.map,
    bumpMap: linenTex.bumpMap,
    bumpScale: 0.0024,
    color: 0xfbf7f0,
    roughness: 0.92,
    metalness: 0.0,
    sheen: 0.30,
    sheenRoughness: 0.82,
    sheenColor: new THREE.Color(0xf8f2e8),
    envMapIntensity: 0.34,
  });

  // Share mats.warmLedMat so lighting circuits & mood transitions sync automatically
  const ledMat = mats.warmLedMat;

  // =========================================================================
  // 2. BATCHING BUCKETS & GEOMETRY HELPERS
  // =========================================================================
  const batches = new Map();
  const pushGeo = (mat, geo, matrix = null) => {
    const prepped = prepForMerge(geo, matrix);
    if (!batches.has(mat)) batches.set(mat, []);
    batches.get(mat).push(prepped);
  };

  const m4 = new THREE.Matrix4();

  const pushBoxSpan = (mat, x0, x1, y0, y1, z0, z1, uprightWood = false) => {
    const sx = x1 - x0;
    const sy = y1 - y0;
    const sz = z1 - z0;
    if (sx <= 0.0002 || sy <= 0.0002 || sz <= 0.0002) return;
    const g = new THREE.BoxGeometry(sx, sy, sz);
    g.translate((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
    applyWorldPlanarUV(g, 0.85, uprightWood);
    pushGeo(mat, g);
    g.dispose();
  };

  const pushRoundedSpan = (mat, x0, x1, y0, y1, z0, z1, radius = 0.0025, segs = 2, uprightWood = false) => {
    const sx = x1 - x0;
    const sy = y1 - y0;
    const sz = z1 - z0;
    if (sx <= 0.0003 || sy <= 0.0003 || sz <= 0.0003) return;
    const r = Math.min(radius, sx * 0.42, sy * 0.42, sz * 0.42);
    const g = new RoundedBoxGeometry(sx, sy, sz, segs, r);
    g.translate((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
    applyWorldPlanarUV(g, 0.85, uprightWood);
    pushGeo(mat, g);
    g.dispose();
  };

  const ledMeshes = [];
  const lights = [];

  const addLedMesh = (name, geo, px = 0, py = 0, pz = 0) => {
    const mesh = new THREE.Mesh(geo, ledMat);
    mesh.name = name;
    mesh.position.set(px, py, pz);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    group.add(mesh);
    ledMeshes.push(mesh);
    return mesh;
  };

  const { minZ, maxZ } = STUDY_WALL_BOUNDS; // 0.640 .. 4.720

  // =========================================================================
  // 3. ARCHITECTURAL BACKING & CONTINUOUS TOP ROYAL CORNICE ENTABLATURE
  // =========================================================================
  // Sealed dark-bronze architectural backing behind entire study wall elevation
  pushBoxSpan(bronzeMat, WALL_X0, 0.012, 0.000, CEIL_H, minZ, maxZ);

  // Outer North (Z=0.640) & South (Z=4.720) crisp bronze return end-caps into plaster wall
  pushBoxSpan(bronzeMat, WALL_X0, 0.115, 0.000, SOFFIT_Y, minZ, minZ + 0.004);
  pushBoxSpan(bronzeMat, WALL_X0, 0.115, 0.000, SOFFIT_Y, maxZ - 0.004, maxZ);

  // Continuous Top Royal Cornice Entablature Beam (Y = 3.080..3.160, Z = 0.640..4.720, X = 0..0.125)
  // Step 1: Lower walnut architrave bed molding
  pushRoundedSpan(walnutDarkMat, WALL_X0, 0.114, 3.080, 3.102, minZ, maxZ, 0.002, 2);
  // Step 2: Hairline brushed champagne-brass lower fillet bead
  pushRoundedSpan(brassMat, 0.106, 0.118, 3.102, 3.107, minZ, maxZ, 0.001, 2);
  // Step 3: Main stepped walnut royal cornice crown frieze
  pushRoundedSpan(walnutMat, WALL_X0, 0.125, 3.107, 3.144, minZ, maxZ, 0.003, 3);
  // Step 4: Slim brushed champagne-brass upper crown inlay strip
  pushRoundedSpan(brassMat, 0.114, 0.127, 3.144, 3.151, minZ, maxZ, 0.0012, 2);
  // Step 5: Recessed dark-bronze ceiling shadow reveal beneath bulkhead soffit (Y = 3.151..3.160)
  pushBoxSpan(bronzeMat, WALL_X0, 0.104, 3.151, SOFFIT_Y, minZ, maxZ);
  // Step 6: Cleanly sealed structural closure behind ceiling soffit (Y = 3.160..CEIL_H = 3.30)
  pushBoxSpan(bronzeMat, WALL_X0, 0.095, SOFFIT_Y, CEIL_H, minZ, maxZ);

  // =========================================================================
  // 4. FOUR TALL VERTICAL ROYAL FLUTED WALNUT & CHAMPAGNE-BRASS PILASTERS
  //    Centers: Z = 0.700, 2.020, 3.340, 4.660 m (width 0.120 m, X = 0..0.115)
  // =========================================================================
  const pilHalfW = 0.060;
  const cheekT = 0.006;
  const reedBayW = 0.120 - cheekT * 2; // 0.108 m
  const reedCount = 5;
  const reedPitch = reedBayW / reedCount; // 0.0216 m
  const reedR = 0.0096; // 19.2 mm wide reeds -> crisp 2.4 mm shadowed flutes
  const reedCenterX = 0.100;
  const reedDepthScale = (0.115 - reedCenterX) / reedR; // peaks at exact X = 0.115 m
  const reedY0 = 0.108;
  const reedY1 = 3.035;
  const reedH = reedY1 - reedY0; // 2.927 m
  const reedCY = (reedY0 + reedY1) * 0.5;

  const sharedReedGeo = new THREE.CylinderGeometry(reedR, reedR, reedH, 14, 1);
  sharedReedGeo.scale(reedDepthScale, 1, 1);

  for (let p = 0; p < PILASTER_CENTERS.length; p++) {
    const zp = PILASTER_CENTERS[p];
    const zL = zp - pilHalfW;
    const zR = zp + pilHalfW;
    const clampZ = (z) => THREE.MathUtils.clamp(z, minZ, maxZ);

    // Heavy brushed champagne-brass stepped plinth boot (Y = 0.000..0.095, X = 0..0.112)
    pushRoundedSpan(brassMat, WALL_X0, 0.112, 0.000, 0.070, clampZ(zL - 0.001), clampZ(zR + 0.001), 0.0022, 2);
    // Crisp 3 mm dark-bronze horizontal plinth step reveal
    pushBoxSpan(bronzeMat, WALL_X0, 0.104, 0.070, 0.073, zL, zR);
    // Upper stepped brass plinth collar
    pushRoundedSpan(brassMat, WALL_X0, 0.108, 0.073, 0.095, zL, zR, 0.0018, 2);

    // Recessed 8 mm dark-bronze shadow reveal (Y = 0.095..0.103)
    pushBoxSpan(bronzeMat, WALL_X0, 0.088, 0.095, 0.103, zL + 0.002, zR - 0.002);

    // Pilaster structural dark-bronze carcass & warm dark-walnut trough board
    pushBoxSpan(bronzeMat, WALL_X0, 0.090, 0.103, 3.035, zL + cheekT, zR - cheekT);
    pushBoxSpan(walnutDarkMat, 0.090, 0.100, reedY0, reedY1, zL + cheekT, zR - cheekT, true);

    // Crisp dark-bronze vertical side cheeks framing the 5 walnut reeds
    pushRoundedSpan(bronzeMat, WALL_X0, 0.113, 0.103, 3.035, zL, zL + cheekT, 0.0012, 2);
    pushRoundedSpan(bronzeMat, WALL_X0, 0.113, 0.103, 3.035, zR - cheekT, zR, 0.0012, 2);

    // Bottom & top brushed champagne-brass reed-retainer caps
    pushRoundedSpan(brassMat, 0.082, 0.115, 0.103, 0.108, zL + cheekT, zR - cheekT, 0.001, 2);
    pushRoundedSpan(brassMat, 0.082, 0.115, 3.030, 3.035, zL + cheekT, zR - cheekT, 0.001, 2);

    // 5 real 3D half-round vertically fluted quarter-sawn walnut reeds (Y = 0.108..3.035, X peak = 0.115)
    const startZ = (zL + cheekT) + reedPitch * 0.5;
    for (let r = 0; r < reedCount; r++) {
      const rz = startZ + r * reedPitch;
      m4.makeTranslation(reedCenterX, reedCY, rz);
      pushGeo(walnutMat, sharedReedGeo, m4);
    }

    // Tiered Royal Cornice Capital (Y = 3.035..3.160)
    // Recessed necking groove
    pushBoxSpan(bronzeMat, WALL_X0, 0.098, 3.035, 3.042, zL + 0.001, zR - 0.001);
    // Lower hairline brushed champagne-brass fillet molding
    pushRoundedSpan(brassMat, 0.082, 0.120, 3.042, 3.048, clampZ(zL - 0.003), clampZ(zR + 0.003), 0.0012, 2);
    // Stepped dark-walnut royal crown block
    pushRoundedSpan(walnutDarkMat, WALL_X0, 0.122, 3.048, 3.076, clampZ(zL - 0.004), clampZ(zR + 0.004), 0.0025, 2);
    // Upper hairline brushed champagne-brass fillet molding
    pushRoundedSpan(brassMat, 0.084, 0.126, 3.076, 3.082, clampZ(zL - 0.005), clampZ(zR + 0.005), 0.0012, 2);
    // Proud pilaster entablature breakfront crowning into the continuous cornice beam
    pushRoundedSpan(walnutMat, 0.095, 0.129, 3.082, 3.145, clampZ(zL - 0.005), clampZ(zR + 0.005), 0.0022, 2);
    pushRoundedSpan(brassMat, 0.116, 0.131, 3.145, 3.151, clampZ(zL - 0.006), clampZ(zR + 0.006), 0.001, 2);
    pushBoxSpan(bronzeMat, 0.085, 0.108, 3.151, SOFFIT_Y, zL, zR);
  }
  sharedReedGeo.dispose();

  // =========================================================================
  // 5. THREE SYMMETRICAL GRAND RECESSED ROMAN-ARCHED PALACE-LIBRARY BAYS
  // =========================================================================
  const ARCH_SPRING_Y = 2.480;
  const ARCH_TOP_Y = 3.080;
  const ARCH_HALF_W = 0.560;
  const ARCH_PEAK_Y = 3.020;
  const ARCH_B = ARCH_PEAK_Y - ARCH_SPRING_Y; // 0.540 m

  const tackGeo = new THREE.SphereGeometry(0.0042, 10, 8);
  tackGeo.scale(0.55, 1, 1);

  for (const bay of STUDY_BAYS) {
    const cz = bay.centerZ;
    const bayMinZ = bay.minZ; // cz - 0.600
    const bayMaxZ = bay.maxZ; // cz + 0.600

    // -----------------------------------------------------------------------
    // 5A. Recessed Book-Matched Honed Statuario/Calacatta Marble Back Panel
    //     X = 0.012..0.036, Y = 0.095..3.120, Z = cz ± 0.595
    // -----------------------------------------------------------------------
    // Brushed champagne-brass base plinth (Y = 0..0.088, X = 0..0.046)
    pushRoundedSpan(brassMat, WALL_X0, 0.046, 0.000, 0.088, bayMinZ, bayMaxZ, 0.0016, 2);
    // Recessed 7 mm dark-bronze base shadow reveal (Y = 0.088..0.095)
    pushBoxSpan(bronzeMat, WALL_X0, 0.024, 0.088, 0.095, bayMinZ, bayMaxZ);

    const marbleY0 = 0.095;
    const marbleY1 = 3.120;
    const marbleH = marbleY1 - marbleY0; // 3.025 m
    const marbleCY = (marbleY0 + marbleY1) * 0.5;
    const marbleHalf = 0.595;
    const seamHalf = 0.0012; // 2.4 mm hairline bronze vertical book-match center seam
    const slabW = marbleHalf - seamHalf;
    const slabDepth = 0.024; // X = 0.012..0.036

    // Center hairline dark-bronze book-match vertical seam
    pushBoxSpan(bronzeMat, 0.012, 0.0368, marbleY0, marbleY1, cz - seamHalf, cz + seamHalf);

    // North (-Z) and South (+Z) book-matched beveled marble halves
    for (const side of [-1, 1]) {
      const g = new RoundedBoxGeometry(slabDepth, marbleH, slabW, 2, 0.0022);
      const halfCenterZ = cz + side * (seamHalf + slabW * 0.5);
      g.translate(0.012 + slabDepth * 0.5, marbleCY, halfCenterZ);
      applyBayBookMatchUV(g, cz, side, marbleHalf, marbleY0, marbleY1);
      pushGeo(marbleMat, g);
      g.dispose();
    }

    // -----------------------------------------------------------------------
    // 5B. Vertical Concealed Warm 2700K LED Grazing Strips
    //     Tucked inside recessed dark-bronze shadow channels flanking each pilaster
    // -----------------------------------------------------------------------
    const vertLedY0 = 0.112;
    const vertLedY1 = ARCH_SPRING_Y - 0.018; // stops cleanly beneath arch impost
    const vertLedH = vertLedY1 - vertLedY0;
    const vertLedCY = (vertLedY0 + vertLedY1) * 0.5;

    for (const side of [-1, 1]) {
      const edgeZ = cz + side * 0.600;
      const ledZ = edgeZ - side * 0.0026;
      const baffleZ = edgeZ - side * 0.0052;
      // Slim dark-bronze shadow grazing baffle lip sheltering LED from sideways glare
      pushBoxSpan(
        bronzeMat,
        0.048,
        0.068,
        vertLedY0 - 0.006,
        vertLedY1 + 0.006,
        Math.min(edgeZ, baffleZ),
        Math.max(edgeZ, baffleZ)
      );
      addLedMesh(
        `StudyWall_Bay${bay.index + 1}_${side < 0 ? 'North' : 'South'}PilasterLED`,
        new THREE.BoxGeometry(0.006, vertLedH, 0.0032),
        0.041,
        vertLedCY,
        ledZ
      );
    }

    // -----------------------------------------------------------------------
    // 5C. Sculpted Recessed Roman/Elliptical Royal Arch Crown (Y = 2.480..3.080)
    //     Projecting X = 0.036..0.105 m with real backlit cove cavity behind lip
    // -----------------------------------------------------------------------
    // Perimeter returns sealing the arch cove pocket cleanly back to the marble face (X = 0.036)
    pushBoxSpan(archPlasterMat, 0.036, 0.060, ARCH_TOP_Y - 0.014, ARCH_TOP_Y, bayMinZ, bayMaxZ);
    pushBoxSpan(archPlasterMat, 0.036, 0.060, ARCH_SPRING_Y, ARCH_TOP_Y, bayMinZ, bayMinZ + 0.018);
    pushBoxSpan(archPlasterMat, 0.036, 0.060, ARCH_SPRING_Y, ARCH_TOP_Y, bayMaxZ - 0.018, bayMaxZ);

    // Sculpted extruded Roman/elliptical spandrel fascia in honed warm cream plaster (X = 0.058..0.105)
    const spandrelGeo = makeArchSpandrelGeometry(
      0.058,
      0.105,
      cz,
      0.600,
      ARCH_SPRING_Y,
      ARCH_TOP_Y,
      ARCH_HALF_W,
      ARCH_B
    );
    pushGeo(archPlasterMat, spandrelGeo);
    spandrelGeo.dispose();

    // Sculpted Classical Impost Springer Blocks at Y = 2.456..2.482 anchoring arch feet to pilasters
    for (const side of [-1, 1]) {
      const zIn = cz + side * (ARCH_HALF_W - 0.006);
      const zOut = cz + side * 0.600;
      const z0 = Math.min(zIn, zOut);
      const z1 = Math.max(zIn, zOut);
      pushRoundedSpan(walnutDarkMat, 0.036, 0.108, 2.460, 2.480, z0, z1, 0.002, 2);
      pushRoundedSpan(brassMat, 0.052, 0.111, 2.478, 2.483, z0 - 0.002, z1 + 0.002, 0.001, 2);
      pushRoundedSpan(brassMat, 0.052, 0.110, 2.456, 2.460, z0, z1, 0.001, 2);
    }

    // Double-Stepped Brushed Champagne-Brass Architrave Trim tracing the inner curve
    // Inner architrave liner & proud step
    const innerArchBrass = makeArchRibbonGeometry(
      0.058,
      0.108,
      cz,
      ARCH_SPRING_Y,
      ARCH_HALF_W - 0.004,
      ARCH_B - 0.004,
      ARCH_HALF_W + 0.009,
      ARCH_B + 0.009,
      true
    );
    pushGeo(brassMat, innerArchBrass);
    innerArchBrass.dispose();

    // Outer stepped champagne-brass architrave fillet (8 mm recessed cream plaster flute between bands)
    const outerArchBrass = makeArchRibbonGeometry(
      0.099,
      0.111,
      cz,
      ARCH_SPRING_Y,
      ARCH_HALF_W + 0.017,
      ARCH_B + 0.017,
      ARCH_HALF_W + 0.026,
      ARCH_B + 0.026,
      true
    );
    pushGeo(brassMat, outerArchBrass);
    outerArchBrass.dispose();

    // Decorative Sculpted Keystone Brass Medallion at Arch Apex (Y = 3.020 m)
    const keystoneBody = makeKeystoneGeometry(0.088, 0.115, cz, 3.004, 3.081, 0.028, 0.044);
    pushGeo(brassMat, keystoneBody);
    keystoneBody.dispose();
    // Recessed dark-bronze architectural cartouche inside keystone
    const keystoneInset = makeKeystoneGeometry(0.112, 0.1165, cz, 3.016, 3.070, 0.018, 0.030);
    pushGeo(bronzeMat, keystoneInset);
    keystoneInset.dispose();
    // Raised champagne-brass central medallion flute boss
    pushRoundedSpan(brassMat, 0.114, 0.120, 3.024, 3.062, cz - 0.009, cz + 0.009, 0.0022, 2);

    // Concealed Backlit Arch Cove LED Strip tucked behind arch inner lip at X = 0.052 m
    const archLedGeo = makeArchRibbonGeometry(
      0.048,
      0.056,
      cz,
      ARCH_SPRING_Y + 0.006,
      ARCH_HALF_W + 0.004,
      ARCH_B + 0.004,
      ARCH_HALF_W + 0.016,
      ARCH_B + 0.016,
      false
    );
    addLedMesh(`StudyWall_Bay${bay.index + 1}_ArchCoveLED`, archLedGeo);

    // -----------------------------------------------------------------------
    // 5D. Two Floating Sculpted Walnut & Brass-Edged Royal Library Shelves
    //     Lower: Y = 1.560..1.594 (top 1.594), Upper: Y = 2.040..2.074 (top 2.074)
    //     Width: 1.140 m (cz ± 0.570), Depth: X = 0.036..0.245 m
    // -----------------------------------------------------------------------
    const shelfHalfW = 0.570; // 1.140 m total width
    const shelfThickness = 0.034;
    const shelfBackX = 0.036;
    const shelfFrontX = 0.245;

    for (let s = 0; s < STUDY_SHELF_TOP_Y.length; s++) {
      const topY = STUDY_SHELF_TOP_Y[s];
      const botY = topY - shelfThickness;
      const midY = (topY + botY) * 0.5;

      // Chamfered dark walnut shelf body (exact top = topY, exact bottom = botY)
      pushRoundedSpan(
        walnutMat,
        shelfBackX,
        shelfFrontX,
        botY,
        topY,
        cz - shelfHalfW,
        cz + shelfHalfW,
        0.0032,
        3
      );

      // 5 mm brushed champagne-brass inlaid front nose strip + subtle side corner wrap returns
      pushRoundedSpan(
        brassMat,
        shelfFrontX - 0.005,
        shelfFrontX + 0.0018,
        midY - 0.0025,
        midY + 0.0025,
        cz - shelfHalfW + 0.001,
        cz + shelfHalfW - 0.001,
        0.0009,
        2
      );
      for (const side of [-1, 1]) {
        const zEdge = cz + side * shelfHalfW;
        pushRoundedSpan(
          brassMat,
          shelfFrontX - 0.032,
          shelfFrontX + 0.0015,
          midY - 0.0025,
          midY + 0.0025,
          side < 0 ? zEdge - 0.0015 : zEdge - 0.003,
          side < 0 ? zEdge + 0.003 : zEdge + 0.0015,
          0.0008,
          2
        );
      }

      // Recessed dark-bronze under-shelf diffuser channel (X = 0.080..0.110 m)
      const chanHalfW = shelfHalfW - 0.032; // 1.076 m
      pushBoxSpan(bronzeMat, 0.080, 0.110, botY - 0.0035, botY + 0.0005, cz - chanHalfW, cz + chanHalfW);
      // Front & rear slim dark-bronze glare baffle lips
      pushBoxSpan(bronzeMat, 0.080, 0.084, botY - 0.006, botY, cz - chanHalfW, cz + chanHalfW);
      pushBoxSpan(bronzeMat, 0.106, 0.110, botY - 0.006, botY, cz - chanHalfW, cz + chanHalfW);

      // Continuous warm 2700K under-shelf LED strip (mats.warmLedMat)
      addLedMesh(
        `StudyWall_Bay${bay.index + 1}_Shelf${s + 1}_LED`,
        new THREE.BoxGeometry(0.018, 0.0035, chanHalfW * 2 - 0.008),
        0.095,
        botY - 0.0038,
        cz
      );

      // Sculptural curved brushed-brass architectural shelf corbel brackets (left & right ends)
      for (const side of [-1, 1]) {
        const bz = cz + side * (shelfHalfW - 0.044); // Z = cz ± 0.526, cleanly tucked near pilasters
        const corbelGeo = makeCorbelBracketGeometry(shelfBackX, 0.214, botY, 0.112, 0.010, bz);
        pushGeo(brassMat, corbelGeo);
        corbelGeo.dispose();

        // Slim machined brass wall mounting backplate kissing the marble face
        pushRoundedSpan(
          brassMat,
          shelfBackX,
          shelfBackX + 0.005,
          botY - 0.120,
          botY - 0.002,
          bz - 0.011,
          bz + 0.011,
          0.0012,
          2
        );
      }
    }

    // -----------------------------------------------------------------------
    // 5E. Tailored Ivory-Linen & Champagne-Brass Architectural Pinboard Panel
    //     Centered at Z_i, Y = 1.185 m, W = 0.800 m, H = 0.480 m (Y = 0.945..1.425)
    //     Depth: X = 0.036..0.052 m
    // -----------------------------------------------------------------------
    const pbCY = 1.185;
    const pbHalfW = 0.400;
    const pbHalfH = 0.240;
    const pbY0 = pbCY - pbHalfH; // 0.945 m
    const pbY1 = pbCY + pbHalfH; // 1.425 m
    const frameW = 0.014; // 14 mm mitered gallery brass frame

    // Recessed dark-bronze shadow mount backing
    pushBoxSpan(bronzeMat, 0.036, 0.041, pbY0 + 0.008, pbY1 - 0.008, cz - pbHalfW + 0.008, cz + pbHalfW - 0.008);

    // Mitered 45-degree brushed champagne-brass perimeter frame (X = 0.039..0.052)
    const pbBars = [
      // Top bar
      [[-pbHalfW, pbY1], [pbHalfW, pbY1], [pbHalfW - frameW, pbY1 - frameW], [-pbHalfW + frameW, pbY1 - frameW]],
      // Bottom bar
      [[-pbHalfW + frameW, pbY0 + frameW], [pbHalfW - frameW, pbY0 + frameW], [pbHalfW, pbY0], [-pbHalfW, pbY0]],
      // North (-Z) vertical bar
      [[-pbHalfW, pbY0], [-pbHalfW + frameW, pbY0 + frameW], [-pbHalfW + frameW, pbY1 - frameW], [-pbHalfW, pbY1]],
      // South (+Z) vertical bar
      [[pbHalfW - frameW, pbY0 + frameW], [pbHalfW, pbY0], [pbHalfW, pbY1], [pbHalfW - frameW, pbY1 - frameW]],
    ];
    for (const pts of pbBars) {
      const barGeo = makeMiterBarYZ(pts, 0.039, 0.052, cz);
      pushGeo(brassMat, barGeo);
      barGeo.dispose();
    }

    // Crisp hairline inner shadow reveal fillet between brass frame and linen canvas
    pushBoxSpan(
      bronzeMat,
      0.041,
      0.0465,
      pbY0 + frameW - 0.001,
      pbY1 - frameW + 0.001,
      cz - pbHalfW + frameW - 0.001,
      cz + pbHalfW - frameW + 0.001
    );

    // Fine woven Belgian linen quilted pinboard canvas (front at X=0.0510, 1 mm inside brass frame)
    const canvasW = (pbHalfW - frameW - 0.002) * 2; // 0.768 m
    const canvasH = (pbHalfH - frameW - 0.002) * 2; // 0.448 m
    const canvasGeo = new RoundedBoxGeometry(0.008, canvasH, canvasW, 2, 0.0018);
    // Assign exact 0..1 face UVs so the diamond quilting lattice centers cleanly on the panel
    const cPos = canvasGeo.attributes.position;
    const cUv = canvasGeo.attributes.uv;
    for (let i = 0; i < cPos.count; i++) {
      const u = (cPos.getZ(i) + canvasW * 0.5) / canvasW;
      const v = (cPos.getY(i) + canvasH * 0.5) / canvasH;
      cUv.setXY(i, u, v);
    }
    canvasGeo.translate(0.047, pbCY, cz);
    pushGeo(pinboardLinenMat, canvasGeo);
    canvasGeo.dispose();

    // Subtle machined champagne-brass decorative upholstery tacks at key diamond intersections
    const tackCols = [-0.24, 0, 0.24];
    const tackRows = [pbCY - 0.11, pbCY + 0.11];
    for (const dz of tackCols) {
      for (const ty of tackRows) {
        m4.makeTranslation(0.0512, ty, cz + dz);
        pushGeo(brassMat, tackGeo, m4);
      }
    }

    // -----------------------------------------------------------------------
    // 5F. Warm Architectural Grazing PointLights (arch crown + under-shelf)
    // -----------------------------------------------------------------------
    const archLight = new THREE.PointLight(0xffc87a, 0.34, 2.6, 2.0);
    archLight.name = `StudyWall_Bay${bay.index + 1}_ArchGlowLight`;
    archLight.position.set(0.32, 2.68, cz);
    group.add(archLight);
    lights.push(archLight);

    const shelfTaskLight = new THREE.PointLight(0xffcb82, 0.24, 2.1, 2.0);
    shelfTaskLight.name = `StudyWall_Bay${bay.index + 1}_ShelfFillLight`;
    shelfTaskLight.position.set(0.38, 1.42, cz);
    group.add(shelfTaskLight);
    lights.push(shelfTaskLight);
  }
  tackGeo.dispose();

  // =========================================================================
  // 6. MERGE ALL STATIC SUB-MESHES BY MATERIAL (LOW DRAW CALLS)
  // =========================================================================
  const matLabels = new Map([
    [marbleMat, 'StudyWall_BookMatchedMarble'],
    [archPlasterMat, 'StudyWall_ArchSpandrelPlaster'],
    [walnutMat, 'StudyWall_FlutedWalnutAndShelves'],
    [walnutDarkMat, 'StudyWall_WalnutCapitalsAndTrim'],
    [bronzeMat, 'StudyWall_DarkBronzeReveals'],
    [brassMat, 'StudyWall_ChampagneBrassHardware'],
    [pinboardLinenMat, 'StudyWall_BelgianLinenPinboards'],
  ]);

  for (const [mat, geos] of batches) {
    if (!geos.length) continue;
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    merged.computeBoundingBox();
    merged.computeBoundingSphere();

    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = matLabels.get(mat) || 'StudyWall_Batch';
    const isTrimOnly = mat === brassMat || mat === marbleMat || mat === pinboardLinenMat;
    mesh.castShadow = !isTrimOnly;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  return {
    group,
    ledMeshes,
    lights,
    bays: STUDY_BAYS,
    shelfTopY: STUDY_SHELF_TOP_Y,
  };
}
