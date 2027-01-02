import * as THREE from 'three';

// Dedicated Master Suite physical material & UV-scale realism upgrades.
// Focuses on open-pore satin walnut & wood grain alignment, vein-aware Calacatta
// marble differential roughness & undistorted slab scale, tailored Belgian linen /
// boucle / aniline hide micro-sheen & weave density, and subtle dielectric roughness.

const upgradedMats = new WeakSet();
const upgradedRoots = new WeakSet();
const projectedGeos = new WeakSet();
const geoOwners = new WeakMap();
const marbleMapCache = new WeakMap();
const roughRemapCache = new WeakMap();
const textureVariants = new WeakMap();

let cachedRugPile = null;
let cachedTerryPile = null;

function canDrawImage(img) {
  if (typeof document === 'undefined' || !img) return false;
  const w = img.naturalWidth || img.videoWidth || img.width;
  const h = img.naturalHeight || img.videoHeight || img.height;
  if (!w || !h) return false;
  if (typeof HTMLImageElement !== 'undefined' && img instanceof HTMLImageElement) return true;
  if (typeof HTMLCanvasElement !== 'undefined' && img instanceof HTMLCanvasElement) return true;
  if (typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap) return true;
  return typeof img.getContext === 'function';
}

function cloneTex(tex, rx, ry, aniso = 8, ox = 0, oy = 0) {
  if (!tex) return null;
  // Reuse the same transform when a client revisits a swatch.
  let variants = textureVariants.get(tex);
  if (!variants) textureVariants.set(tex, variants = new Map());
  const key = [rx, ry, aniso, ox, oy].join(',');
  if (variants.has(key)) return variants.get(key);
  const copy = tex.clone();
  copy.wrapS = THREE.RepeatWrapping;
  copy.wrapT = THREE.RepeatWrapping;
  copy.repeat.set(rx, ry);
  copy.offset.set(ox, oy);
  copy.anisotropy = Math.max(copy.anisotropy || 1, aniso);
  variants.set(key, copy);
  return copy;
}

function ensureUniqueGeometry(mesh) {
  const geo = mesh.geometry;
  if (!geo) return null;
  const owner = geoOwners.get(geo);
  if (owner && owner !== mesh) {
    mesh.geometry = geo.clone();
  }
  geoOwners.set(mesh.geometry, mesh);
  return mesh.geometry;
}

function makeDataTex(data, size, srgb = false, aniso = 8) {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = aniso;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Remap existing greyscale roughness or albedo maps once into calibrated physical roughness curves.
function remapRoughnessMap(tex, cacheKey, maxDim, mapFn) {
  if (!tex) return null;
  const keyObj = tex.source || tex;
  let bucket = roughRemapCache.get(keyObj);
  if (!bucket) roughRemapCache.set(keyObj, (bucket = new Map()));
  if (bucket.has(cacheKey)) return bucket.get(cacheKey);

  const img = tex.image;
  if (!canDrawImage(img)) return tex;

  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(64, Math.round(srcW * scale));
  const h = Math.max(64, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  for (let i = 0; i < d.length; i += 4) {
    const lum = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255;
    const r = THREE.MathUtils.clamp(mapFn(lum, d[i] / 255, d[i + 1] / 255, d[i + 2] / 255), 0.04, 1.0);
    const byte = Math.round(r * 255);
    d[i] = byte;
    d[i + 1] = byte;
    d[i + 2] = byte;
    d[i + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);

  const out = new THREE.CanvasTexture(canvas);
  out.wrapS = tex.wrapS;
  out.wrapT = tex.wrapT;
  out.repeat.copy(tex.repeat);
  out.offset.copy(tex.offset);
  out.anisotropy = Math.max(tex.anisotropy || 4, 8);
  out.needsUpdate = true;
  bucket.set(cacheKey, out);
  return out;
}

// Extract 1024x1024 vein-aware tangent normal + differential calcite/mineral roughness from Calacatta marble.
function getCalacattaVeinMaps(albedoTex, aniso = 8) {
  if (!albedoTex) return null;
  const keyObj = albedoTex.source || albedoTex;
  if (marbleMapCache.has(keyObj)) return marbleMapCache.get(keyObj);

  const img = albedoTex.image;
  if (!canDrawImage(img)) return null;

  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const scale = Math.min(1, 1024 / Math.max(srcW, srcH));
  const W = Math.max(128, Math.round(srcW * scale));
  const H = Math.max(128, Math.round(srcH * scale));

  const srcC = document.createElement('canvas');
  srcC.width = W;
  srcC.height = H;
  const sCtx = srcC.getContext('2d');
  sCtx.drawImage(img, 0, 0, W, H);
  const src = sCtx.getImageData(0, 0, W, H).data;

  const n = W * H;
  const heightField = new Float32Array(n);
  const veinMask = new Float32Array(n);

  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const r = src[p] / 255;
    const g = src[p + 1] / 255;
    const b = src[p + 2] / 255;
    const lum = r * 0.299 + g * 0.587 + b * 0.114;
    // Detect golden-ochre & taupe mineral breccia veins against the warm ivory calcite matrix
    const ochre = Math.max(0, (r - b) * 0.88 + (g - b) * 0.32 - 0.065);
    const density = Math.max(0, 0.86 - lum);
    const vein = THREE.MathUtils.clamp(density * 1.45 + ochre * 1.35, 0, 1);
    veinMask[i] = vein;
    // Mineral veins sit microscopically recessed along natural crystalline cleavage lines
    heightField[i] = lum * 0.68 - vein * 0.32;
  }

  const normData = new Uint8Array(n * 4);
  const polData = new Uint8Array(n * 4);
  const honData = new Uint8Array(n * 4);
  const strength = 0.68;

  for (let y = 0; y < H; y++) {
    const above = (y === 0 ? H - 1 : y - 1) * W;
    const below = (y === H - 1 ? 0 : y + 1) * W;
    const row = y * W;
    for (let x = 0; x < W; x++) {
      const i = row + x;
      const p = i * 4;
      const prev = x === 0 ? W - 1 : x - 1;
      const next = x === W - 1 ? 0 : x + 1;

      const tl = heightField[above + prev], t = heightField[above + x], tr = heightField[above + next];
      const l = heightField[row + prev], r = heightField[row + next];
      const bl = heightField[below + prev], b = heightField[below + x], br = heightField[below + next];

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);

      normData[p] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      normData[p + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      normData[p + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      normData[p + 3] = 255;

      const vein = veinMask[i];
      const edgeMicro = Math.min(1, Math.hypot(dx, dy) * 0.85);
      // Semi-polished floor & vanity slabs: crisp calcite crystal flats (0.16-0.22) with tactile mineral veins (0.29-0.41)
      const polR = THREE.MathUtils.clamp(0.165 + vein * 0.21 + edgeMicro * 0.05, 0.15, 0.43);
      // Satin-honed bathroom wall slabs: velvety spa stone matrix (0.29-0.35) with matte mineral veins (0.43-0.54)
      const honR = THREE.MathUtils.clamp(0.295 + vein * 0.20 + edgeMicro * 0.05, 0.28, 0.55);

      const pb = Math.round(polR * 255);
      const hb = Math.round(honR * 255);
      polData[p] = polData[p + 1] = polData[p + 2] = pb;
      polData[p + 3] = 255;
      honData[p] = honData[p + 1] = honData[p + 2] = hb;
      honData[p + 3] = 255;
    }
  }

  const makeFromArray = (arr) => {
    const tex = new THREE.DataTexture(arr, W, H, THREE.RGBAFormat);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = aniso;
    tex.flipY = albedoTex.flipY;
    tex.needsUpdate = true;
    return tex;
  };

  const result = {
    normalMap: makeFromArray(normData),
    polishedRoughMap: makeFromArray(polData),
    honedRoughMap: makeFromArray(honData),
  };
  marbleMapCache.set(keyObj, result);
  return result;
}

// Tileable 256x256 hand-knotted wool & bamboo-silk area rug micro-pile maps (~4 mm knot gauge).
function getRugPileMaps(aniso = 8) {
  if (cachedRugPile) return cachedRugPile;
  const N = 256;
  const h = new Float32Array(N * N);
  const rough = new Uint8Array(N * N * 4);
  const norm = new Uint8Array(N * N * 4);
  let seed = 31907;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let y = 0; y < N; y++) {
    const v = (y / N) * Math.PI * 2;
    for (let x = 0; x < N; x++) {
      const u = (x / N) * Math.PI * 2;
      const knotU = Math.sin(u * 32 + 0.35 * Math.sin(v * 6));
      const knotV = Math.sin(v * 40 + 0.3 * Math.cos(u * 5));
      const nap = 0.28 * Math.sin(u * 5 - v * 3) + 0.18 * Math.cos(u * 11 + v * 7);
      const fuzz = (rand() - 0.5) * 0.42;
      const tuft = 0.5 + 0.24 * knotU * knotV + 0.16 * nap + fuzz * 0.3;
      h[y * N + x] = tuft;
      // Alternating matte wool knots (0.91) and lustrous bamboo-silk tufts (0.72)
      const rVal = THREE.MathUtils.clamp(0.84 - 0.11 * nap + (0.5 - tuft) * 0.18 + fuzz * 0.07, 0.68, 0.96);
      const rb = Math.round(rVal * 255);
      const p = (y * N + x) * 4;
      rough[p] = rough[p + 1] = rough[p + 2] = rb;
      rough[p + 3] = 255;
    }
  }

  for (let y = 0; y < N; y++) {
    const ym = ((y - 1 + N) % N) * N;
    const yp = ((y + 1) % N) * N;
    const row = y * N;
    for (let x = 0; x < N; x++) {
      const xm = (x - 1 + N) % N;
      const xp = (x + 1) % N;
      const dx = (h[row + xp] - h[row + xm]) * 1.15;
      const dy = (h[yp + x] - h[ym + x]) * 1.15;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const p = (row + x) * 4;
      norm[p] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      norm[p + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      norm[p + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      norm[p + 3] = 255;
    }
  }

  cachedRugPile = {
    normalMap: makeDataTex(norm, N, false, aniso),
    roughnessMap: makeDataTex(rough, N, false, aniso),
  };
  return cachedRugPile;
}

// Tileable 256x256 plush looped hotel-spa cotton terrycloth maps for folded rail towels.
function getTerryPileMaps(aniso = 8) {
  if (cachedTerryPile) return cachedTerryPile;
  const N = 256;
  const h = new Float32Array(N * N);
  const rough = new Uint8Array(N * N * 4);
  const norm = new Uint8Array(N * N * 4);
  let seed = 88421;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let y = 0; y < N; y++) {
    const v = (y / N) * Math.PI * 2;
    for (let x = 0; x < N; x++) {
      const u = (x / N) * Math.PI * 2;
      const wale = Math.cos(u * 48 + 0.45 * Math.sin(v * 24));
      const loop = Math.sin(v * 64 + 0.55 * Math.cos(u * 32));
      const jitter = (rand() - 0.5) * 0.55;
      const pile = 0.5 + 0.28 * wale + 0.24 * loop + jitter * 0.34;
      h[y * N + x] = pile;
      const rVal = THREE.MathUtils.clamp(0.89 - 0.08 * pile + jitter * 0.06, 0.78, 0.98);
      const rb = Math.round(rVal * 255);
      const p = (y * N + x) * 4;
      rough[p] = rough[p + 1] = rough[p + 2] = rb;
      rough[p + 3] = 255;
    }
  }

  for (let y = 0; y < N; y++) {
    const ym = ((y - 1 + N) % N) * N;
    const yp = ((y + 1) % N) * N;
    const row = y * N;
    for (let x = 0; x < N; x++) {
      const xm = (x - 1 + N) % N;
      const xp = (x + 1) % N;
      const dx = (h[row + xp] - h[row + xm]) * 1.45;
      const dy = (h[yp + x] - h[ym + x]) * 1.45;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const p = (row + x) * 4;
      norm[p] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      norm[p + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      norm[p + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      norm[p + 3] = 255;
    }
  }

  cachedTerryPile = {
    normalMap: makeDataTex(norm, N, false, aniso),
    roughnessMap: makeDataTex(rough, N, false, aniso),
  };
  return cachedTerryPile;
}

export function createTerryClothMaterial(baseMat, tint) {
  const pile = getTerryPileMaps();
  const baseColor = new THREE.Color(tint);
  const sheenTint = baseColor.clone().lerp(new THREE.Color(0xfffaf0), 0.55);
  return new THREE.MeshPhysicalMaterial({
    map: baseMat?.map ? cloneTex(baseMat.map, 3.2, 3.2, 8) : null,
    color: baseColor,
    normalMap: cloneTex(pile.normalMap, 4.5, 5.5, 8),
    normalScale: new THREE.Vector2(0.68, 0.68),
    roughnessMap: cloneTex(pile.roughnessMap, 4.5, 5.5, 8),
    roughness: 0.94,
    metalness: 0.0,
    sheen: 0.56,
    sheenRoughness: 0.64,
    sheenColor: sheenTint,
    envMapIntensity: 0.42,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
}

const turnedWalnutCache = new WeakMap();
export function createTurnedWalnutMaterial(baseWoodMat) {
  if (!baseWoodMat) return baseWoodMat;
  if (turnedWalnutCache.has(baseWoodMat)) return turnedWalnutCache.get(baseWoodMat);
  const openPoreRough = remapRoughnessMap(
    baseWoodMat.roughnessMap,
    'walnut-open-pore',
    512,
    (v) => 0.36 + 0.46 * Math.pow(v, 0.85)
  );
  const mat = new THREE.MeshPhysicalMaterial({
    map: baseWoodMat.map,
    normalMap: baseWoodMat.normalMap,
    normalScale: new THREE.Vector2(0.46, 0.46),
    roughnessMap: openPoreRough || baseWoodMat.roughnessMap,
    roughness: 0.76,
    metalness: 0.0,
    ior: 1.52,
    clearcoat: 0.24,
    clearcoatRoughness: 0.34,
    color: new THREE.Color(0x9f8370),
    envMapIntensity: 0.86,
  });
  turnedWalnutCache.set(baseWoodMat, mat);
  return mat;
}

// Orient turned LatheGeometry apothecary wood vessels so walnut grain runs vertically along the vessel body.
export function orientTurnedWoodLatheUVs(geometry, height, radius = 0.039, seed = 0) {
  const uv = geometry?.attributes?.uv;
  if (!uv) return;
  const circ = Math.PI * 2 * radius;
  const offU = (seed * 0.37) % 1;
  const offV = (seed * 0.61) % 1;
  for (let i = 0; i < uv.count; i++) {
    const phiNorm = uv.getX(i);
    const yNorm = uv.getY(i);
    // veneer-color.jpg grain runs along +U -> map vertical height to U at realistic ~0.48m scale
    uv.setXY(i, (yNorm * height) / 0.48 + offU, (phiNorm * circ) / 0.34 + offV);
  }
  uv.needsUpdate = true;
}

function meshParentOffset(mesh) {
  let ox = mesh.position.x;
  let oy = mesh.position.y;
  let oz = mesh.position.z;
  const p = mesh.parent;
  if (p && p.isObject3D && !p.isScene) {
    ox += p.position.x;
    oy += p.position.y;
    oz += p.position.z;
  }
  return { ox, oy, oz };
}

function measureLocalExtents(geometry) {
  const params = geometry.parameters;
  if (params && typeof params.width === 'number' && typeof params.height === 'number') {
    return {
      w: params.width,
      h: params.height,
      d: typeof params.depth === 'number' ? params.depth : 0.04,
    };
  }
  geometry.computeBoundingBox();
  const bb = geometry.boundingBox;
  return {
    w: bb.max.x - bb.min.x,
    h: bb.max.y - bb.min.y,
    d: bb.max.z - bb.min.z,
  };
}

// Orient architectural millwork timber grain along each member's structural span at realistic veneer scale.
export function projectTimberFinish(mesh, size = 2.4) {
  const geo = ensureUniqueGeometry(mesh);
  if (!geo?.attributes?.position || !geo?.attributes?.normal || !geo?.attributes?.uv) return;
  if (projectedGeos.has(geo)) return;
  const { position: p, normal: n, uv } = geo.attributes;
  const { ox, oy, oz } = meshParentOffset(mesh);
  const sx = mesh.scale.x || 1;
  const sy = mesh.scale.y || 1;
  const sz = mesh.scale.z || 1;
  const ext = measureLocalExtents(geo);
  const w = ext.w * Math.abs(sx);
  const h = ext.h * Math.abs(sy);
  const d = ext.d * Math.abs(sz);

  // Determine structural board axis: upright stiles/jambs/doors vs horizontal X or Z rails/skirting/pelmets
  const maxHoriz = Math.max(w, d);
  const axis = h >= maxHoriz * 0.85 ? 'y' : w >= d ? 'x' : 'z';

  // Quarter-cut / crown-cut American walnut veneer leaf proportions (~1.34m along grain x ~0.86m across grain)
  const alongScale = size * 0.56;
  const acrossScale = size * 0.36;
  const phaseU = (ox * 0.29 + oy * 0.43 + oz * 0.61) % 1;
  const phaseV = (ox * 0.53 + oy * 0.19 + oz * 0.37) % 1;

  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) * sx + ox;
    const y = p.getY(i) * sy + oy;
    const z = p.getZ(i) * sz + oz;
    const ax = Math.abs(n.getX(i));
    const ay = Math.abs(n.getY(i));

    let along;
    let across;
    if (axis === 'y') {
      along = ay > 0.5 ? (w >= d ? x : z) : y;
      across = ay > 0.5 ? (w >= d ? z : x) : ax > 0.5 ? -z : x;
    } else if (axis === 'x') {
      along = ax > 0.5 ? z : x;
      across = ay > 0.5 ? z : y;
    } else {
      along = ax > 0.5 || ay > 0.5 ? z : x;
      across = ay > 0.5 ? x : y;
    }
    uv.setXY(i, along / alongScale + phaseU, across / acrossScale + phaseV);
  }
  uv.needsUpdate = true;
  projectedGeos.add(geo);
}

// Project continuous 1:1 metre-scale Calacatta marble slab UVs onto 3D countertops, sills, shelves, curbs & pilasters.
export function projectStoneSlabUVs(mesh, slabSize = 1.38) {
  const geo = ensureUniqueGeometry(mesh);
  if (!geo?.attributes?.position || !geo?.attributes?.normal || !geo?.attributes?.uv) return;
  if (projectedGeos.has(geo)) return;
  const { position: p, normal: n, uv } = geo.attributes;
  const { ox, oy, oz } = meshParentOffset(mesh);
  const sx = mesh.scale.x || 1;
  const sy = mesh.scale.y || 1;
  const sz = mesh.scale.z || 1;
  const phaseU = (ox * 0.17 + oz * 0.23) % 1;
  const phaseV = (oy * 0.19 + oz * 0.31) % 1;

  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) * sx + ox;
    const y = p.getY(i) * sy + oy;
    const z = p.getZ(i) * sz + oz;
    const ax = Math.abs(n.getX(i));
    const ay = Math.abs(n.getY(i));
    // Wrap veins continuously over horizontal top slabs down onto front (-Z/+Z) & side (-X/+X) bullnoses/lips
    const u = ax > 0.55 ? z + y * 0.35 : x;
    const v = ay > 0.55 ? z : y + z * 0.25;
    uv.setXY(i, u / slabSize + phaseU, v / slabSize + phaseV);
  }
  uv.needsUpdate = true;
  projectedGeos.add(geo);
}

// Project tangent-aligned crown-cut walnut UVs onto curved 3D sculptural bedroom & dressing furniture.
function projectSculpturalWalnutUVs(mesh, alongScale = 0.98, acrossScale = 0.66) {
  const geo = ensureUniqueGeometry(mesh);
  if (!geo?.attributes?.position || !geo?.attributes?.normal || !geo?.attributes?.uv) return;
  if (projectedGeos.has(geo)) return;
  const { position: p, normal: n, uv } = geo.attributes;

  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const ax = Math.abs(n.getX(i));
    const ay = Math.abs(n.getY(i));

    let along;
    let across;
    if (ax > 0.68) {
      along = z + 0.14 * y;
      across = y;
    } else if (ay > 0.58) {
      along = x + 0.08 * z;
      across = z;
    } else {
      along = x + 0.12 * z;
      across = y + 0.16 * z;
    }
    const cathedral = 0.016 * Math.sin(3.2 * x + 1.9 * y);
    uv.setXY(i, along / alongScale + 0.47, across / acrossScale + cathedral + 0.24);
  }
  uv.needsUpdate = true;
  projectedGeos.add(geo);
}

// Project continuous bullnose-wrapped upholstery UVs onto straight 2.86m window bench cushions & spa woven mat.
function projectWovenCushionUVs(mesh, repeatUnitMeters, topY = 0.57) {
  const geo = ensureUniqueGeometry(mesh);
  if (!geo?.attributes?.position || !geo?.attributes?.normal || !geo?.attributes?.uv) return;
  if (projectedGeos.has(geo)) return;
  const { position: p, normal: n, uv } = geo.attributes;
  const { ox, oy, oz } = meshParentOffset(mesh);

  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + ox;
    const y = p.getY(i) + oy;
    const z = p.getZ(i) + oz;
    const ax = Math.abs(n.getX(i));
    // Continuous arc s = z + (topY - y) wraps seamlessly from top seat over rounded front edge down apron
    const u = ax > 0.62 ? z + (topY - y) * 0.5 : x;
    const v = z + Math.max(0, topY - y);
    uv.setXY(i, u / repeatUnitMeters, v / repeatUnitMeters);
  }
  uv.needsUpdate = true;
  projectedGeos.add(geo);
}

// Upgrade Walk-In Dressing (3.88x2.54m) and Spa Bathroom (3.70x3.56m) Calacatta floors in groundFixtures.
export function upgradeMarbleFloorMaterial(floor, isBath = false) {
  if (!floor?.material || !floor?.geometry?.parameters) return;
  const base = floor.material;
  const { width = 3.7, depth = 3.56 } = floor.geometry.parameters;
  // Eliminate 2:1 anisotropic stretching by matching exact ~1.48m square large-format Calacatta slabs
  const slabMeters = 1.48;
  const rx = width / slabMeters;
  const ry = depth / slabMeters;
  const ox = isBath ? 0.37 : 0.11;
  const oy = isBath ? 0.23 : 0.07;
  const aniso = base.map?.anisotropy || 8;
  const veinMaps = getCalacattaVeinMaps(base.map, aniso);

  const phys = new THREE.MeshPhysicalMaterial({
    map: cloneTex(base.map, rx, ry, aniso, ox, oy),
    color: base.color.clone(),
    normalMap: cloneTex(veinMaps?.normalMap || base.normalMap, rx, ry, aniso, ox, oy),
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: cloneTex(veinMaps?.polishedRoughMap || base.roughnessMap, rx, ry, aniso, ox, oy),
    roughness: isBath ? 0.90 : 0.84,
    metalness: 0.0,
    ior: 1.486,
    clearcoat: isBath ? 0.26 : 0.34,
    clearcoatRoughness: isBath ? 0.24 : 0.17,
    aoMap: base.aoMap || null,
    aoMapIntensity: base.aoMapIntensity ?? 1.0,
    envMapIntensity: isBath ? 1.02 : 1.08,
  });
  floor.material = phys;
}

function warmSheenColor(hexOrColor, lift = 0.45) {
  return new THREE.Color(hexOrColor).lerp(new THREE.Color(0xfff7ea), lift);
}

export function upgradeMasterSuiteMaterials(mats, roots = {}) {
  if (!mats) return;
  const aniso = mats.bedroomFloorMat?.map?.anisotropy || mats.darkWalnutMat?.map?.anisotropy || 8;

  // ---------------------------------------------------------------------------
  // 1. CORE SUITE MATERIAL UPGRADES (IDEMPOTENT ON `mats`)
  // ---------------------------------------------------------------------------
  const prevDarkWalnut = mats.darkWalnutMat;
  const prevWardrobeWood = mats.wardrobeWoodMat;
  const prevCarvedWalnut = mats.carvedWalnutMat;
  const prevBathWall = mats.bathWallMat;
  const prevMarbleFloor = mats.marbleFloorMat;

  const openPoreWalnutRough = remapRoughnessMap(
    prevDarkWalnut?.roughnessMap,
    'walnut-open-pore',
    512,
    (v) => 0.38 + 0.47 * Math.pow(v, 0.84)
  );
  const veinMaps = getCalacattaVeinMaps(prevMarbleFloor?.map, aniso);

  if (!upgradedMats.has(mats)) {
    upgradedMats.add(mats);

    // A. Open-pore hand-rubbed satin American Black Walnut architectural millwork
    if (prevDarkWalnut) {
      const upgradedWalnut = new THREE.MeshPhysicalMaterial({
        map: prevDarkWalnut.map,
        normalMap: prevDarkWalnut.normalMap,
        normalScale: new THREE.Vector2(0.52, 0.52),
        roughnessMap: openPoreWalnutRough || prevDarkWalnut.roughnessMap,
        roughness: 0.86,
        metalness: 0.0,
        ior: 1.52,
        clearcoat: 0.16,
        clearcoatRoughness: 0.44,
        color: prevDarkWalnut.color.clone(),
        envMapIntensity: 0.82,
      });
      mats.darkWalnutMat = upgradedWalnut;
    }

    if (prevWardrobeWood) {
      const upgradedWardrobe = new THREE.MeshPhysicalMaterial({
        map: prevWardrobeWood.map,
        normalMap: prevWardrobeWood.normalMap,
        normalScale: new THREE.Vector2(0.60, 0.60),
        roughnessMap: openPoreWalnutRough || prevWardrobeWood.roughnessMap,
        roughness: 0.82,
        metalness: 0.0,
        ior: 1.52,
        clearcoat: 0.18,
        clearcoatRoughness: 0.40,
        color: prevWardrobeWood.color.clone(),
        envMapIntensity: 0.86,
      });
      mats.wardrobeWoodMat = upgradedWardrobe;
    }

    if (prevCarvedWalnut) {
      const carvedRough = remapRoughnessMap(
        prevCarvedWalnut.roughnessMap,
        'carved-walnut-wax',
        640,
        (v) => 0.36 + 0.52 * Math.pow(v, 0.9)
      );
      if (carvedRough && carvedRough !== prevCarvedWalnut.roughnessMap) {
        carvedRough.wrapT = THREE.MirroredRepeatWrapping;
        carvedRough.repeat.copy(prevCarvedWalnut.map.repeat);
      }
      mats.carvedWalnutMat = new THREE.MeshPhysicalMaterial({
        map: prevCarvedWalnut.map,
        normalMap: prevCarvedWalnut.normalMap,
        normalScale: new THREE.Vector2(0.82, 0.82),
        roughnessMap: carvedRough || prevCarvedWalnut.roughnessMap,
        roughness: 0.86,
        metalness: 0.0,
        ior: 1.52,
        clearcoat: 0.14,
        clearcoatRoughness: 0.46,
        color: prevCarvedWalnut.color.clone(),
        envMapIntensity: 0.82,
      });
    }

    // B. Vein-aware Calacatta marble floors, honed spa wall slabs & polished translucent Onyx
    if (prevMarbleFloor) {
      const rx = prevMarbleFloor.map?.repeat.x || 2.2;
      const ry = prevMarbleFloor.map?.repeat.y || 2.8;
      if (veinMaps) {
        prevMarbleFloor.normalMap = cloneTex(veinMaps.normalMap, rx, ry, aniso);
        prevMarbleFloor.roughnessMap = cloneTex(veinMaps.polishedRoughMap, rx, ry, aniso);
      }
      prevMarbleFloor.normalScale.set(0.42, 0.42);
      prevMarbleFloor.roughness = 0.84;
      prevMarbleFloor.metalness = 0.0;
      prevMarbleFloor.envMapIntensity = 1.04;
      prevMarbleFloor.needsUpdate = true;
    }

    if (prevBathWall) {
      mats.bathWallMat = new THREE.MeshPhysicalMaterial({
        map: prevBathWall.map,
        color: prevBathWall.color.clone(),
        normalMap: veinMaps ? cloneTex(veinMaps.normalMap, 1, 1, aniso) : prevBathWall.normalMap,
        normalScale: new THREE.Vector2(0.44, 0.44),
        roughnessMap: veinMaps ? cloneTex(veinMaps.honedRoughMap, 1, 1, aniso) : prevBathWall.roughnessMap,
        roughness: 0.88,
        metalness: 0.0,
        ior: 1.486,
        clearcoat: 0.14,
        clearcoatRoughness: 0.38,
        envMapIntensity: 0.92,
      });
    }

    if (mats.onyxWaveMat?.isMeshPhysicalMaterial) {
      mats.onyxWaveMat.metalness = 0.0;
      mats.onyxWaveMat.ior = 1.50;
      mats.onyxWaveMat.clearcoat = 0.22;
      mats.onyxWaveMat.clearcoatRoughness = 0.28;
    }

    // C. Radial marquetry bedroom floor + live floor switcher hook (parquet / oak / herringbone / marble)
    if (mats.bedroomFloorMat) {
      const bf = mats.bedroomFloorMat;
      const parquetRough = remapRoughnessMap(
        bf.roughnessMap,
        'parquet-marquetry',
        1024,
        (v) => 0.34 + 0.58 * Math.pow(v, 1.08)
      );
      if (parquetRough) bf.roughnessMap = parquetRough;
      bf.metalness = 0.0;
      bf.roughness = 0.84;
      bf.normalScale.set(0.68, 0.68);
      bf.envMapIntensity = 0.88;
      bf.needsUpdate = true;

      if (typeof mats.setFloorFinish === 'function') {
        const baseSetFloorFinish = mats.setFloorFinish;
        mats.setFloorFinish = (key) => {
          baseSetFloorFinish(key);
          bf.metalness = 0.0;
          if (key === 'parquet') {
            if (parquetRough) bf.roughnessMap = parquetRough;
            bf.roughness = 0.84;
            bf.normalScale.set(0.68, 0.68);
            bf.envMapIntensity = 0.88;
          } else if (key === 'oak') {
            // Calibrate wide-plank European oak to ~1.45m plank scale on the 4.52 x 6.12m bedroom floor
            const oakRough = remapRoughnessMap(
              bf.roughnessMap,
              'oak-open-pore',
              512,
              (v) => 0.40 + 0.46 * Math.pow(v, 0.86)
            );
            bf.map = cloneTex(bf.map, 3.12, 4.22, aniso);
            bf.normalMap = cloneTex(bf.normalMap, 3.12, 4.22, aniso);
            bf.roughnessMap = cloneTex(oakRough || bf.roughnessMap, 3.12, 4.22, aniso);
            bf.normalScale.set(0.52, 0.52);
            bf.roughness = 0.80;
            bf.envMapIntensity = 0.86;
          } else if (key === 'herringbone') {
            bf.map = cloneTex(bf.map, 3.15, 4.25, aniso);
            bf.normalMap = cloneTex(bf.normalMap, 3.15, 4.25, aniso);
            bf.roughnessMap = cloneTex(bf.roughnessMap, 3.15, 4.25, aniso);
            bf.normalScale.set(0.66, 0.66);
            bf.roughness = 0.78;
            bf.envMapIntensity = 0.88;
          } else if (key === 'marble') {
            // Isotropic ~1.48m Calacatta slabs across 4.52 x 6.12m bedroom floor
            const rx = 4.52 / 1.48;
            const ry = 6.12 / 1.48;
            bf.map = cloneTex(bf.map, rx, ry, aniso);
            bf.normalMap = cloneTex(veinMaps?.normalMap || bf.normalMap, rx, ry, aniso);
            bf.roughnessMap = cloneTex(veinMaps?.polishedRoughMap || bf.roughnessMap, rx, ry, aniso);
            bf.normalScale.set(0.42, 0.42);
            bf.roughness = 0.82;
            bf.envMapIntensity = 1.04;
          }
          bf.needsUpdate = true;
        };
      }
    }

    // D. Belgian linen drapes & sheer voile: isotropic pleat weave scale + grazing fiber sheen
    if (mats.drapeCurtainMat) {
      const dm = mats.drapeCurtainMat;
      const drapeRough = remapRoughnessMap(
        dm.map,
        'drape-linen-rough',
        512,
        (v) => 0.94 - v * 0.16
      );
      dm.map = cloneTex(dm.map, 5.6, 3.6, aniso);
      dm.normalMap = cloneTex(dm.normalMap, 5.6, 3.6, aniso);
      if (drapeRough) dm.roughnessMap = cloneTex(drapeRough, 5.6, 3.6, aniso);
      dm.normalScale.set(0.92, 0.92);
      dm.roughness = 0.90;
      dm.metalness = 0.0;
      dm.sheen = 0.58;
      dm.sheenRoughness = 0.60;
      dm.envMapIntensity = 0.46;
      dm.needsUpdate = true;
    }

    if (mats.sheerCurtainMat) {
      const sm = mats.sheerCurtainMat;
      sm.map = cloneTex(sm.map, 6.2, 4.0, aniso);
      sm.emissiveMap = sm.map;
      if (mats.drapeCurtainMat?.normalMap) {
        sm.normalMap = cloneTex(mats.drapeCurtainMat.normalMap, 6.2, 4.0, aniso);
        sm.normalScale = new THREE.Vector2(0.22, 0.22);
      }
      sm.sheen = 0.68;
      sm.sheenRoughness = 0.56;
      sm.needsUpdate = true;
    }

    // E. Subtle dielectric micro-roughness on architectural lime plaster, satin mouldings & vitreous porcelain
    if (mats.wallPlasterMat) {
      const plasterRough = remapRoughnessMap(
        mats.ceilingPlasterMat?.roughnessMap,
        'wall-lime-plaster',
        512,
        (v) => 0.81 + 0.10 * v
      );
      if (plasterRough) mats.wallPlasterMat.roughnessMap = plasterRough;
      mats.wallPlasterMat.normalScale.set(0.038, 0.038);
      mats.wallPlasterMat.roughness = 0.86;
      mats.wallPlasterMat.metalness = 0.0;
      mats.wallPlasterMat.needsUpdate = true;
    }

    if (mats.warmTaupeTrimMat) {
      if (mats.wallPlasterMat?.normalMap) {
        mats.warmTaupeTrimMat.normalMap = mats.wallPlasterMat.normalMap;
        mats.warmTaupeTrimMat.normalScale = new THREE.Vector2(0.016, 0.016);
      }
      mats.warmTaupeTrimMat.roughness = 0.65;
      mats.warmTaupeTrimMat.metalness = 0.0;
      mats.warmTaupeTrimMat.envMapIntensity = 0.58;
      mats.warmTaupeTrimMat.needsUpdate = true;
    }

    if (mats.ceramicWhite?.isMeshPhysicalMaterial) {
      mats.ceramicWhite.metalness = 0.0;
      mats.ceramicWhite.ior = 1.52;
      mats.ceramicWhite.roughness = 0.13;
      mats.ceramicWhite.clearcoat = 0.92;
      mats.ceramicWhite.clearcoatRoughness = 0.065;
    }
  }

  // ---------------------------------------------------------------------------
  // 2. SCENE-GRAPH TRAVERSAL FOR FURNITURE, MARBLE SLABS, MILLWORK & UPHOLSTERY
  // ---------------------------------------------------------------------------
  const { suite, ceiling, walnut } = roots;
  const groups = [suite, ceiling, walnut].filter(Boolean);
  if (!groups.length) return;

  // Pooled 1:1 metre-projected architectural Calacatta slab material (preserves static draw-call batching!)
  const archMarbleSlabMat = prevMarbleFloor
    ? new THREE.MeshPhysicalMaterial({
        map: cloneTex(prevMarbleFloor.map, 1, 1, aniso),
        color: prevMarbleFloor.color.clone(),
        normalMap: cloneTex(veinMaps?.normalMap || prevMarbleFloor.normalMap, 1, 1, aniso),
        normalScale: new THREE.Vector2(0.42, 0.42),
        roughnessMap: cloneTex(veinMaps?.polishedRoughMap || prevMarbleFloor.roughnessMap, 1, 1, aniso),
        roughness: 0.84,
        metalness: 0.0,
        ior: 1.486,
        clearcoat: 0.32,
        clearcoatRoughness: 0.19,
        envMapIntensity: 1.06,
      })
    : null;

  const veneerSource = mats.darkWalnutMat?.map?.source || prevDarkWalnut?.map?.source || null;
  const swappedMaterials = new WeakMap();
  if (prevDarkWalnut && mats.darkWalnutMat !== prevDarkWalnut) {
    swappedMaterials.set(prevDarkWalnut, mats.darkWalnutMat);
  }
  if (prevWardrobeWood && mats.wardrobeWoodMat !== prevWardrobeWood) {
    swappedMaterials.set(prevWardrobeWood, mats.wardrobeWoodMat);
  }
  if (prevCarvedWalnut && mats.carvedWalnutMat !== prevCarvedWalnut) {
    swappedMaterials.set(prevCarvedWalnut, mats.carvedWalnutMat);
  }
  if (prevBathWall && mats.bathWallMat !== prevBathWall) {
    swappedMaterials.set(prevBathWall, mats.bathWallMat);
  }

  const touchedMaterials = new WeakSet();

  function upgradeWalnutClone(mat, meshName) {
    if (swappedMaterials.has(mat)) return swappedMaterials.get(mat);
    // Preserve BedroomFan_Walnut low-glare matte-satin tuning so underside blades never catch sky glare
    if (meshName === 'BedroomFan_Walnut') {
      mat.roughnessMap = openPoreWalnutRough || mat.roughnessMap;
      mat.roughness = 0.78;
      mat.metalness = 0.0;
      mat.envMapIntensity = Math.min(mat.envMapIntensity ?? 0.28, 0.28);
      swappedMaterials.set(mat, mat);
      return mat;
    }
    const isReed = !mat.normalMap && !mat.roughnessMap;
    const isFrenchPolish = mat.roughness <= 0.55;
    const hasLiningGlow = mat.emissive && (mat.emissive.r > 0 || mat.emissive.g > 0 || mat.emissive.b > 0);
    const upgraded = new THREE.MeshPhysicalMaterial({
      name: mat.name,
      map: mat.map,
      normalMap: isReed ? null : mat.normalMap || mats.darkWalnutMat?.normalMap || null,
      normalScale: new THREE.Vector2(isFrenchPolish ? 0.42 : 0.48, isFrenchPolish ? 0.42 : 0.48),
      roughnessMap: isReed ? null : openPoreWalnutRough || mat.roughnessMap || null,
      roughness: isReed ? 0.56 : isFrenchPolish ? 0.62 : 0.78,
      metalness: 0.0,
      ior: 1.52,
      clearcoat: isReed ? 0.14 : isFrenchPolish ? 0.28 : hasLiningGlow ? 0.08 : 0.18,
      clearcoatRoughness: isFrenchPolish ? 0.28 : 0.40,
      color: mat.color.clone(),
      emissive: hasLiningGlow ? mat.emissive.clone() : new THREE.Color(0x000000),
      emissiveIntensity: mat.emissiveIntensity ?? 1.0,
      envMapIntensity: isReed ? 0.42 : isFrenchPolish ? 0.96 : 0.68,
    });
    swappedMaterials.set(mat, upgraded);
    return upgraded;
  }

  function upgradeCreamLeather(mat) {
    if (swappedMaterials.has(mat)) return swappedMaterials.get(mat);
    const hideRough = remapRoughnessMap(
      mat.roughnessMap,
      'hide-pebble',
      512,
      (v) => 0.42 + 0.38 * Math.pow(v, 0.88)
    );
    const isHeadboardPad = Boolean(mat.vertexColors);
    const rx = isHeadboardPad ? 3.2 : 3.6;
    const upgraded = new THREE.MeshPhysicalMaterial({
      name: mat.name,
      map: cloneTex(mat.map, rx, rx, aniso),
      normalMap: cloneTex(mat.normalMap, rx, rx, aniso),
      normalScale: new THREE.Vector2(isHeadboardPad ? 0.34 : 0.44, isHeadboardPad ? 0.34 : 0.44),
      roughnessMap: cloneTex(hideRough || mat.roughnessMap, rx, rx, aniso),
      roughness: isHeadboardPad ? 0.84 : 0.80,
      metalness: 0.0,
      ior: 1.49,
      clearcoat: 0.08,
      clearcoatRoughness: 0.54,
      sheen: 0.25,
      sheenRoughness: 0.58,
      sheenColor: warmSheenColor(mat.color, 0.42),
      color: mat.color.clone(),
      vertexColors: Boolean(mat.vertexColors),
      side: mat.side,
      envMapIntensity: 0.56,
    });
    swappedMaterials.set(mat, upgraded);
    return upgraded;
  }

  function refineTextileInPlace(mat, rx, ry, opts) {
    if (touchedMaterials.has(mat)) return;
    touchedMaterials.add(mat);
    if (mat.map) mat.map = cloneTex(mat.map, rx, ry, aniso);
    if (mat.normalMap) mat.normalMap = cloneTex(mat.normalMap, rx, ry, aniso);
    if (mat.roughnessMap) mat.roughnessMap = cloneTex(mat.roughnessMap, rx, ry, aniso);
    if (mat.normalScale && opts.normal) mat.normalScale.set(opts.normal, opts.normal);
    mat.roughness = opts.roughness;
    mat.metalness = 0.0;
    if (mat.isMeshPhysicalMaterial) {
      mat.sheen = opts.sheen;
      mat.sheenRoughness = opts.sheenRoughness;
      mat.sheenColor = warmSheenColor(mat.color, opts.sheenLift ?? 0.45);
    }
    mat.envMapIntensity = opts.envMapIntensity;
    mat.needsUpdate = true;
  }

  // Detect raw `linen` maps from furniture upholstery so wardrobe garment materials can also be upgraded.
  let rawLinenSource = null;
  let rawLinenRoughMap = null;
  for (const root of groups) {
    root.traverse((obj) => {
      if (!rawLinenSource && obj.isMesh && obj.material?.name === 'upholstery' && obj.material.map?.source) {
        rawLinenSource = obj.material.map.source;
        rawLinenRoughMap = obj.material.roughnessMap || null;
      }
    });
  }

  for (const root of groups) {
    if (upgradedRoots.has(root)) continue;
    upgradedRoots.add(root);

    root.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      let mat = obj.material;

      // 1. Direct swapped architectural materials (darkWalnutMat, wardrobeWoodMat, carvedWalnutMat, bathWallMat)
      if (swappedMaterials.has(mat)) {
        obj.material = mat = swappedMaterials.get(mat);
      }

      // 2. Architectural 3D Calacatta marble slabs (countertops, window sill, curbs, pilasters, floating bath shelf, vanity tray)
      if (
        archMarbleSlabMat &&
        (mat === prevMarbleFloor || mat === mats.marbleFloorMat) &&
        !obj.userData.walkable
      ) {
        obj.material = mat = archMarbleSlabMat;
        projectStoneSlabUVs(obj, 1.38);
        return;
      }

      // 3. Nested architectural millwork boxes missed by top-level suite.children loop (spa vanity cabinet & drawers)
      // plus spa fluted walnut reed planes (aligning their 2.4mx1.4m UVs to matching 1.34m x 0.86m walnut veneer scale).
      if (mat === mats.darkWalnutMat || mat === mats.wardrobeWoodMat) {
        if (obj.geometry?.type === 'BoxGeometry' && obj.parent !== suite && obj.parent !== ceiling) {
          projectTimberFinish(obj, 2.4);
        } else if (obj.geometry?.type === 'PlaneGeometry') {
          const geo = ensureUniqueGeometry(obj);
          if (geo?.attributes?.uv && !projectedGeos.has(geo)) {
            const uv = geo.attributes.uv;
            for (let i = 0; i < uv.count; i++) {
              uv.setXY(i, uv.getX(i) * (2.4 / 1.344), uv.getY(i) * (1.4 / 0.864));
            }
            uv.needsUpdate = true;
            projectedGeos.add(geo);
          }
        }
      }

      // 4. Sculptural bedroom & dressing furniture walnut + cloned walnut finishes (entrance door, west reeds, fan, wardrobe lining)
      if (
        mat !== mats.darkWalnutMat &&
        mat !== mats.wardrobeWoodMat &&
        (mat.name === 'walnut' || (veneerSource && mat.map?.source === veneerSource))
      ) {
        const isSculpturalFurniture = mat.name === 'walnut';
        obj.material = mat = upgradeWalnutClone(mat, obj.name);
        if (isSculpturalFurniture) {
          projectSculpturalWalnutUVs(obj, 0.98, 0.66);
        }
        return;
      }

      // 5. Supple full-grain aniline cream leather (headboard channels & welts, bed rim, nightstands, wave dresser, vanity desk)
      if (mat.name === 'creamLeather') {
        obj.material = upgradeCreamLeather(mat);
        return;
      }

      // 6. Tailored Belgian upholstery linen (ribbon bench, curved vanity stool, medium euro shams, spa bath mat & rolled towels)
      if (mat.name === 'upholstery') {
        refineTextileInPlace(mat, 2.35, 2.35, {
          normal: 0.62,
          roughness: 0.90,
          sheen: 0.48,
          sheenRoughness: 0.58,
          sheenLift: 0.45,
          envMapIntensity: 0.46,
        });
        // Fix 2.4:1 stretched UVs on the 1.46 x 0.615m Spa Woven Bath Mat (RoundedBoxGeometry at y ~ 0.008)
        if (obj.geometry?.type === 'RoundedBoxGeometry' && Math.abs(obj.position.x - 5.77) < 0.05) {
          projectWovenCushionUVs(obj, 0.47, 0.024);
        }
        return;
      }

      // 7. Knotted glen-plaid wool-alpaca boucle (accent pillows, spa towel & bath mat borders)
      // Fix 1024x1269 aspect squish via 2.75 x 2.22 repeat ratio
      if (mat.name === 'accent') {
        refineTextileInPlace(mat, 2.75, 2.22, {
          normal: 0.82,
          roughness: 0.94,
          sheen: 0.62,
          sheenRoughness: 0.66,
          sheenLift: 0.42,
          envMapIntensity: 0.44,
        });
        return;
      }

      // 8. Combed cotton sateen bedding (duvet, mattress, king sleeping pillows) - mutated in-place to preserve lightMap!
      if (mat.name === 'beddingLinen') {
        const isDuvetOrMattress = obj.userData.bounce === 'duvet' || !mat.vertexColors;
        const rep = isDuvetOrMattress ? 4.6 : 2.35;
        refineTextileInPlace(mat, rep, rep, {
          normal: 0.52,
          roughness: 0.84,
          sheen: 0.38,
          sheenRoughness: 0.52,
          sheenLift: 0.5,
          envMapIntensity: 0.50,
        });
        return;
      }

      // 9. Chunky ribbed merino wool throw (bed runner & center lumbar cushion) - mutated in-place to preserve lightMap!
      if (mat.name === 'ribbedThrow') {
        const isRunner = obj.userData.bounce === 'runner';
        refineTextileInPlace(mat, isRunner ? 5.4 : 2.8, isRunner ? 1.45 : 1.35, {
          normal: 0.86,
          roughness: 0.92,
          sheen: 0.56,
          sheenRoughness: 0.64,
          sheenLift: 0.40,
          envMapIntensity: 0.44,
        });
        return;
      }

      // 10. Panoramic North Window Bench upholstery (`Window_Seat*`, `WindowPillows_Cotton`) & boucle bolster (`WindowPillows_Suede`)
      if (obj.name.startsWith('Window_Seat') || obj.name === 'WindowPillows_Cotton') {
        refineTextileInPlace(mat, 2.2, 2.2, {
          normal: 0.60,
          roughness: 0.90,
          sheen: 0.48,
          sheenRoughness: 0.58,
          sheenLift: 0.45,
          envMapIntensity: 0.46,
        });
        if (obj.name.startsWith('Window_Seat')) {
          projectWovenCushionUVs(obj, 0.48, 0.57);
        }
        return;
      }

      if (obj.name === 'WindowPillows_Suede') {
        refineTextileInPlace(mat, 2.45, 1.98, {
          normal: 0.82,
          roughness: 0.94,
          sheen: 0.62,
          sheenRoughness: 0.66,
          sheenLift: 0.42,
          envMapIntensity: 0.44,
        });
        return;
      }

      // 11. Hand-knotted wool & bamboo-silk bedroom area rug (`Bed_Rug`) - mutated in-place to preserve lightMap & aoMap!
      if (obj.name === 'Bed_Rug') {
        if (!touchedMaterials.has(mat)) {
          touchedMaterials.add(mat);
          const pile = getRugPileMaps(aniso);
          mat.normalMap = cloneTex(pile.normalMap, 26, 27, aniso);
          mat.normalScale = new THREE.Vector2(0.36, 0.36);
          mat.roughnessMap = cloneTex(pile.roughnessMap, 26, 27, aniso);
          mat.roughness = 0.90;
          mat.metalness = 0.0;
          mat.envMapIntensity = 0.48;
          mat.needsUpdate = true;
        }
        return;
      }

      // 12. Wardrobe folded & hanging tailored garments (rescale from coarse 0.68x0.68 linen to fine 2.8x2.8 weave + soft fiber sheen)
      if (rawLinenSource && mat.map?.source === rawLinenSource && !touchedMaterials.has(mat)) {
        if (!mat.isMeshPhysicalMaterial) {
          let garmentPhys = swappedMaterials.get(mat);
          if (!garmentPhys) {
            garmentPhys = new THREE.MeshPhysicalMaterial({
              color: mat.color.clone(),
              map: cloneTex(mat.map, 2.8, 2.8, aniso),
              normalMap: cloneTex(mat.normalMap, 2.8, 2.8, aniso),
              normalScale: new THREE.Vector2(0.52, 0.52),
              roughnessMap: rawLinenRoughMap ? cloneTex(rawLinenRoughMap, 2.8, 2.8, aniso) : null,
              roughness: 0.90,
              metalness: 0.0,
              sheen: 0.42,
              sheenRoughness: 0.60,
              sheenColor: warmSheenColor(mat.color, 0.38),
              side: mat.side,
              envMapIntensity: 0.46,
            });
            swappedMaterials.set(mat, garmentPhys);
            touchedMaterials.add(garmentPhys);
          }
          obj.material = garmentPhys;
        } else {
          refineTextileInPlace(mat, 2.8, 2.8, {
            normal: 0.52,
            roughness: 0.90,
            sheen: 0.42,
            sheenRoughness: 0.60,
            sheenLift: 0.38,
            envMapIntensity: 0.46,
          });
        }
      }
    });
  }
}
