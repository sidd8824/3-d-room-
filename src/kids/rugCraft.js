import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RUG } from './layout.js';

const RUG_H = 0.017;
const BEVEL_R = 0.0082;
const BEVEL_SEGS = 4;
const WEAVE_TILE_M = 1.45;
const SHADOW_MARGIN = 0.035;
const SHADOW_Y = 0.0018;

/**
 * Deterministic fast hash for repeatable procedural yarn variation.
 */
function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Clone a Three.js texture wrapper with world-tileable repeat and proper color space.
 * Shares the underlying image/source so no extra GPU decode occurs.
 */
function cloneTiledTexture(tex, isColor) {
  if (!tex) return null;
  const t = tex.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 1);
  t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = Math.max(8, tex.anisotropy || 8);
  t.needsUpdate = true;
  return t;
}

/**
 * Exact 2D rounded-rectangle signed distance field (negative inside, positive outside).
 */
function sdRoundedBox(px, pz, halfW, halfD, r) {
  const qx = Math.abs(px) - (halfW - r);
  const qz = Math.abs(pz) - (halfD - r);
  const outX = Math.max(qx, 0);
  const outZ = Math.max(qz, 0);
  return Math.hypot(outX, outZ) + Math.min(Math.max(qx, qz), 0) - r;
}

/**
 * Arc-length-parameterized closed rounded rectangle in the horizontal XZ plane.
 * Provides C1-continuous analytical tangents so TubeGeometry stays twist-free
 * and produces uniform stitch-wrap UVs around all four sides and corners.
 */
class RoundedRectPath extends THREE.Curve {
  constructor(halfX, halfZ, cornerR, y) {
    super();
    this.halfX = halfX;
    this.halfZ = halfZ;
    this.r = Math.min(cornerR, halfX * 0.9, halfZ * 0.9);
    this.y = y;
    this.hx = halfX - this.r;
    this.hz = halfZ - this.r;
    this.lx = 2 * this.hx;
    this.lz = 2 * this.hz;
    this.la = 0.5 * Math.PI * this.r;
    this.totalLength = 2 * this.lx + 2 * this.lz + 4 * this.la;
    this.arcLengthDivisions = 400;
  }

  getLength() {
    return this.totalLength;
  }

  _eval(t, target, isTangent) {
    let s = ((t % 1) + 1) % 1;
    s *= this.totalLength;

    const { hx, hz, halfX, halfZ, r, y, lx, lz, la } = this;

    // 1. South (+Z) edge heading +X
    if (s < lx) {
      return isTangent
        ? target.set(1, 0, 0)
        : target.set(-hx + s, y, halfZ);
    }
    s -= lx;

    // 2. SE (+X, +Z) corner arc: pi/2 -> 0
    if (s < la) {
      const a = Math.PI * 0.5 - s / r;
      return isTangent
        ? target.set(Math.sin(a), 0, -Math.cos(a))
        : target.set(hx + r * Math.cos(a), y, hz + r * Math.sin(a));
    }
    s -= la;

    // 3. East (+X) edge heading -Z
    if (s < lz) {
      return isTangent
        ? target.set(0, 0, -1)
        : target.set(halfX, y, hz - s);
    }
    s -= lz;

    // 4. NE (+X, -Z) corner arc: 0 -> -pi/2
    if (s < la) {
      const a = -s / r;
      return isTangent
        ? target.set(Math.sin(a), 0, -Math.cos(a))
        : target.set(hx + r * Math.cos(a), y, -hz + r * Math.sin(a));
    }
    s -= la;

    // 5. North (-Z) edge heading -X
    if (s < lx) {
      return isTangent
        ? target.set(-1, 0, 0)
        : target.set(hx - s, y, -halfZ);
    }
    s -= lx;

    // 6. NW (-X, -Z) corner arc: -pi/2 -> -pi
    if (s < la) {
      const a = -Math.PI * 0.5 - s / r;
      return isTangent
        ? target.set(Math.sin(a), 0, -Math.cos(a))
        : target.set(-hx + r * Math.cos(a), y, -hz + r * Math.sin(a));
    }
    s -= la;

    // 7. West (-X) edge heading +Z
    if (s < lz) {
      return isTangent
        ? target.set(0, 0, 1)
        : target.set(-halfX, y, -hz + s);
    }
    s -= lz;

    // 8. SW (-X, +Z) corner arc: pi -> pi/2
    const a = Math.PI - s / r;
    return isTangent
      ? target.set(Math.sin(a), 0, -Math.cos(a))
      : target.set(-hx + r * Math.cos(a), y, hz + r * Math.sin(a));
  }

  getPoint(t, optionalTarget = new THREE.Vector3()) {
    return this._eval(t, optionalTarget, false);
  }

  getTangent(t, optionalTarget = new THREE.Vector3()) {
    return this._eval(t, optionalTarget, true).normalize();
  }
}

/**
 * Re-project RoundedBoxGeometry UVs into continuous world-metre coordinates
 * with arc-length expansion over the pillowed bevels so wool weave wraps
 * seamlessly across top, shoulders, and vertical perimeter with zero stretching.
 */
function applyWorldBevelUVs(geo, width, depth, height, bevelR, tileMeters) {
  const pos = geo.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  const innerHX = width * 0.5 - bevelR;
  const innerHZ = depth * 0.5 - bevelR;
  const innerHY = height * 0.5 - bevelR;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    const ex = Math.max(Math.abs(x) - innerHX, 0);
    const ez = Math.max(Math.abs(z) - innerHZ, 0);
    const elen = Math.hypot(ex, ez);

    let ux = x;
    let uz = z;

    if (elen > 1e-6) {
      const dyTop = Math.max(y - innerHY, 0);
      const dyBot = Math.max(-innerHY - y, 0);
      let arcExcess = 0;

      if (y >= innerHY) {
        // Upper pillowed shoulder: follow circular arc length from the top flat edge
        const theta = Math.atan2(elen, dyTop);
        arcExcess = Math.max(0, bevelR * theta - elen);
      } else if (y <= -innerHY) {
        // Lower tucked shoulder: continue down the vertical span + bottom arc
        const theta = Math.atan2(elen, dyBot);
        const sideSpan = Math.max(0, 2 * innerHY);
        arcExcess = Math.max(0, bevelR * (Math.PI - theta) + sideSpan - elen);
      } else {
        // Vertical perimeter band
        arcExcess = Math.max(0, bevelR * Math.PI * 0.5 + (innerHY - y) - elen);
      }

      const scale = arcExcess / elen;
      ux += Math.sign(x) * ex * scale;
      uz += Math.sign(z) * ez * scale;
    }

    uv[i * 2] = (ux + width * 0.5) / tileMeters;
    uv[i * 2 + 1] = (uz + depth * 0.5) / tileMeters;
  }

  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/**
 * Procedural tileable overlock/serged wool yarn binding textures (albedo, normal, roughness).
 * Each UV tile represents ~160 mm along the rug edge with tightly pitched diagonal yarn wraps.
 */
function createSergedBindingTextures(repeatU) {
  if (typeof document === 'undefined') return null;

  const w = 512;
  const h = 128;
  const wraps = 34; // ~4.7 mm per overlock yarn loop

  const heightField = new Float32Array(w * h);
  const colCanvas = document.createElement('canvas');
  colCanvas.width = w;
  colCanvas.height = h;
  const colCtx = colCanvas.getContext('2d');
  const colImg = colCtx.createImageData(w, h);

  const rghCanvas = document.createElement('canvas');
  rghCanvas.width = w;
  rghCanvas.height = h;
  const rghCtx = rghCanvas.getContext('2d');
  const rghImg = rghCtx.createImageData(w, h);

  for (let py = 0; py < h; py++) {
    const v = py / h;
    for (let px = 0; px < w; px++) {
      const u = px / w;

      // Diagonal overlock yarn twist + subtle secondary plied wool strand
      const wrapPhase = (u * wraps + v * 2.0) * Math.PI * 2;
      const plyPhase = (u * wraps * 3.0 - v * 5.0) * Math.PI * 2;
      const cord = 0.5 + 0.5 * Math.cos(wrapPhase);
      const roundedCord = Math.pow(cord, 0.58);
      const ply = 0.5 + 0.5 * Math.cos(plyPhase);

      // Subtle loop-to-loop yarn color variation & fuzzy wool micro-grain
      const loopIdx = Math.floor((u * wraps + v * 2.0 + wraps * 4) % wraps);
      const loopVar = (hash2(loopIdx, 17.3) - 0.5) * 0.14;
      const fiber = (hash2(px * 0.73, py * 1.19) - 0.5) * 0.11;

      const hVal = Math.max(0, Math.min(1, roundedCord * 0.78 + ply * 0.14 + fiber * 0.12 + 0.08));
      heightField[py * w + px] = hVal;

      // Warm deep charcoal-taupe matte wool palette (framed darker than rug body)
      const shade = 0.72 + 0.42 * roundedCord + 0.08 * ply + loopVar + fiber * 0.55;
      const r = Math.max(0, Math.min(255, Math.round(92 * shade)));
      const g = Math.max(0, Math.min(255, Math.round(85 * shade)));
      const b = Math.max(0, Math.min(255, Math.round(79 * shade)));

      const i = (py * w + px) * 4;
      colImg.data[i] = r;
      colImg.data[i + 1] = g;
      colImg.data[i + 2] = b;
      colImg.data[i + 3] = 255;

      // Deeper roughness inside stitch valleys, soft matte wool on loop crowns
      const rgh = Math.max(226, Math.min(255, Math.round(252 - roundedCord * 22 + fiber * 10)));
      rghImg.data[i] = rgh;
      rghImg.data[i + 1] = rgh;
      rghImg.data[i + 2] = rgh;
      rghImg.data[i + 3] = 255;
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  rghCtx.putImageData(rghImg, 0, 0);

  // Convert height field into a seamless tangent-space normal map
  const nrmCanvas = document.createElement('canvas');
  nrmCanvas.width = w;
  nrmCanvas.height = h;
  const nrmCtx = nrmCanvas.getContext('2d');
  const nrmImg = nrmCtx.createImageData(w, h);
  const strength = 2.8;

  for (let py = 0; py < h; py++) {
    const y0 = (py - 1 + h) % h;
    const y1 = (py + 1) % h;
    for (let px = 0; px < w; px++) {
      const x0 = (px - 1 + w) % w;
      const x1 = (px + 1) % w;
      const dx = (heightField[py * w + x1] - heightField[py * w + x0]) * strength;
      const dy = (heightField[y1 * w + px] - heightField[y0 * w + px]) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);

      const i = (py * w + px) * 4;
      nrmImg.data[i] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      nrmImg.data[i + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      nrmImg.data[i + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      nrmImg.data[i + 3] = 255;
    }
  }
  nrmCtx.putImageData(nrmImg, 0, 0);

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatU, 1);
  map.anisotropy = 8;

  const normalMap = new THREE.CanvasTexture(nrmCanvas);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(repeatU, 1);
  normalMap.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(rghCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatU, 1);
  roughnessMap.anisotropy = 4;

  return { map, normalMap, roughnessMap };
}

/**
 * Procedural feathered ambient-occlusion contact shadow skirt computed from an exact
 * rounded-rectangle SDF so all four corners blend cleanly without double-alpha overlap.
 */
function createContactShadowTexture(rugW, rugD, margin, cornerR) {
  if (typeof document === 'undefined') return null;

  const skirtW = rugW + margin * 2;
  const skirtD = rugD + margin * 2;
  const cw = 512;
  const ch = Math.max(256, Math.round(cw * (skirtD / skirtW)));

  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(cw, ch);

  const halfRugW = rugW * 0.5;
  const halfRugD = rugD * 0.5;
  const peakAlpha = 0.42;

  for (let py = 0; py < ch; py++) {
    const z = ((py + 0.5) / ch - 0.5) * skirtD;
    for (let px = 0; px < cw; px++) {
      const x = ((px + 0.5) / cw - 0.5) * skirtW;
      const d = sdRoundedBox(x, z, halfRugW, halfRugD, cornerR);

      let a = 0;
      if (d <= 0) {
        // Dense velvety occlusion directly beneath the tucked bevel lip, fading deep inside
        const insideT = Math.min(1, Math.max(0, (-d - 0.025) / 0.065));
        a = peakAlpha * (1 - insideT * insideT * (3 - 2 * insideT));
      } else if (d < margin) {
        // Soft natural bounce-light falloff out to exactly 35 mm past the rug edge
        const u = d / margin;
        const penumbra = Math.pow(1 - u, 2.35);
        const lipBoost = 0.72 + 0.28 * Math.exp(-u * 6.5);
        a = peakAlpha * penumbra * lipBoost;
      }

      const i = (py * cw + px) * 4;
      // Warm deep espresso-charcoal shadow tone suited for honey-blond oak
      img.data[i] = 28;
      img.data[i + 1] = 22;
      img.data[i + 2] = 16;
      img.data[i + 3] = Math.round(a * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Build the plush hand-knotted luxury area rug for Villa 512 Kids' Suite.
 * Replaces the hard flat rectangle with a softly pillowed bevelled wool body,
 * tailored overlock/serged perimeter woven edge binding, subtle dark-slate
 * recessed top-stitch welt, and feathered 35 mm floor contact shadow skirt.
 *
 * @param {THREE.Object3D} [suite] - Parent group to attach the rug assembly to
 * @param {object} mats - Material dictionary from createKidsMaterials()
 * @returns {{ group: THREE.Group, mesh: THREE.Mesh }}
 */
export function buildPlushRug(suite, mats) {
  const rugW = RUG.maxX - RUG.minX;
  const rugD = RUG.maxZ - RUG.minZ;
  const cx = (RUG.minX + RUG.maxX) * 0.5;
  const cz = (RUG.minZ + RUG.maxZ) * 0.5;

  const group = new THREE.Group();
  group.name = 'PlushAreaRug';
  group.position.set(cx, 0, cz);

  // -------------------------------------------------------------------------
  // 1. Main plush pillowed rug body (RoundedBoxGeometry, top flush at Y=0.017)
  // -------------------------------------------------------------------------
  const bodyGeo = new RoundedBoxGeometry(rugW, RUG_H, rugD, BEVEL_SEGS, BEVEL_R);
  applyWorldBevelUVs(bodyGeo, rugW, rugD, RUG_H, BEVEL_R, WEAVE_TILE_M);

  const rugBodyMat = mats.rugMat.clone();
  rugBodyMat.map = cloneTiledTexture(mats.rugMat.map, true);
  rugBodyMat.normalMap = cloneTiledTexture(mats.rugMat.normalMap, false);
  rugBodyMat.normalScale = new THREE.Vector2(0.95, 0.95);
  rugBodyMat.roughness = 0.98;
  rugBodyMat.metalness = 0.0;
  rugBodyMat.sheen = 0.48;
  rugBodyMat.sheenRoughness = 0.72;
  rugBodyMat.sheenColor = new THREE.Color(0xe6dfd6);
  rugBodyMat.envMapIntensity = 0.34;
  // Ensure stale suite-wide light/AO maps never darken UV1-less bevelled mesh
  rugBodyMat.lightMap = null;
  rugBodyMat.aoMap = null;
  rugBodyMat.needsUpdate = true;

  const mesh = new THREE.Mesh(bodyGeo, rugBodyMat);
  mesh.name = 'PlushRug_Body';
  mesh.position.y = RUG_H * 0.5;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.userData.walkable = true;
  group.add(mesh);

  // -------------------------------------------------------------------------
  // 2. Tailored overlock/serged perimeter woven edge binding trim
  //    Centerline follows the exact 3D spherical bevel contour at Y = 0.0119
  //    (spans Y ≈ 0.0088 .. 0.0150, snugly hugging all 4 sides & corners).
  // -------------------------------------------------------------------------
  const innerHY = RUG_H * 0.5 - BEVEL_R;
  const innerHX = rugW * 0.5 - BEVEL_R;
  const innerHZ = rugD * 0.5 - BEVEL_R;

  const bindY = 0.0119;
  const bindTubeR = 0.0031;
  const bindDy = bindY - (RUG_H * 0.5 + innerHY);
  const bindCornerR = Math.sqrt(Math.max(0, BEVEL_R * BEVEL_R - bindDy * bindDy)) + 0.0002;
  const bindPath = new RoundedRectPath(
    innerHX + bindCornerR,
    innerHZ + bindCornerR,
    bindCornerR,
    bindY
  );
  const bindGeo = new THREE.TubeGeometry(bindPath, 240, bindTubeR, 14, true);

  const bindRepeatU = Math.max(24, Math.round(bindPath.getLength() / 0.16));
  const bindTex = createSergedBindingTextures(bindRepeatU);
  const bindMat = new THREE.MeshPhysicalMaterial({
    color: bindTex?.map ? 0xffffff : 0x5c554f,
    map: bindTex?.map || null,
    normalMap: bindTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: bindTex?.roughnessMap || null,
    roughness: 0.96,
    metalness: 0.0,
    sheen: 0.36,
    sheenRoughness: 0.78,
    sheenColor: new THREE.Color(0x9a9188),
    envMapIntensity: 0.28,
  });

  const bindingMesh = new THREE.Mesh(bindGeo, bindMat);
  bindingMesh.name = 'PlushRug_SergedBinding';
  bindingMesh.castShadow = false;
  bindingMesh.receiveShadow = true;
  group.add(bindingMesh);

  // Subtle dark-slate recessed top-stitch welt along the upper bevel crease
  const weltY = 0.0157;
  const weltTubeR = 0.0011;
  const weltDy = weltY - (RUG_H * 0.5 + innerHY);
  const weltCornerR = Math.max(0.0024, Math.sqrt(Math.max(0, BEVEL_R * BEVEL_R - weltDy * weltDy)));
  const weltPath = new RoundedRectPath(
    innerHX + weltCornerR,
    innerHZ + weltCornerR,
    weltCornerR,
    weltY
  );
  const weltGeo = new THREE.TubeGeometry(weltPath, 220, weltTubeR, 10, true);
  const weltMat = new THREE.MeshPhysicalMaterial({
    color: 0x393836,
    roughness: 0.94,
    metalness: 0.0,
    sheen: 0.24,
    sheenRoughness: 0.82,
    sheenColor: new THREE.Color(0x646260),
    envMapIntensity: 0.24,
  });

  const weltMesh = new THREE.Mesh(weltGeo, weltMat);
  weltMesh.name = 'PlushRug_StitchWelt';
  weltMesh.castShadow = false;
  weltMesh.receiveShadow = true;
  group.add(weltMesh);

  // -------------------------------------------------------------------------
  // 3. Delicate feathered contact shadow skirt (+35 mm outward at Y = 0.0018)
  // -------------------------------------------------------------------------
  const skirtTex = createContactShadowTexture(rugW, rugD, SHADOW_MARGIN, BEVEL_R);
  const skirtGeo = new THREE.PlaneGeometry(rugW + SHADOW_MARGIN * 2, rugD + SHADOW_MARGIN * 2);
  skirtGeo.rotateX(-Math.PI * 0.5);

  const skirtMat = new THREE.MeshBasicMaterial({
    map: skirtTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  skirtMesh.name = 'PlushRug_ContactShadow';
  skirtMesh.position.y = SHADOW_Y;
  skirtMesh.castShadow = false;
  skirtMesh.receiveShadow = false;
  group.add(skirtMesh);

  if (suite?.add) {
    suite.add(group);
  }

  return { group, mesh };
}
