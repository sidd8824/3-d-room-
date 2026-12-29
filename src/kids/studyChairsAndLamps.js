import * as THREE from 'three';

const DESK_ZS = [1.360, 2.680, 4.000];
const DESK_TOP_Y = 0.761;
const CHAIR_MIN_X = 0.46;
const CHAIR_MAX_X = 0.96;

const LAMP_LIGHT_BASE = 0.32;
const ALABASTER_EMISSIVE_BASE = 0.95;
const BULB_EMISSIVE_BASE = 2.2;

/**
 * Curated per-desk organic chair placement and bespoke velvet upholstery palette
 * matching Villa 512 Room 2 (champagne-oatmeal, sage-olive drapes, dove-taupe rug).
 */
const CHAIR_SPECS = [
  {
    name: 'StudyChair_North',
    deskZ: DESK_ZS[0],
    x: 0.72,
    z: DESK_ZS[0] - 0.140, // 1.220 m
    rotY: -Math.PI / 2 - 0.14,
    velvetHex: 0xd8cab6, // Warm Champagne-Oatmeal Velvet
    weltHex: 0xbcae98,
  },
  {
    name: 'StudyChair_Center',
    deskZ: DESK_ZS[1],
    x: 0.75,
    z: DESK_ZS[1] - 0.140, // 2.540 m
    rotY: -Math.PI / 2 + 0.11,
    velvetHex: 0x5e695a, // Muted Sage-Olive Velvet (echoes blackout drapes)
    weltHex: 0x485245,
  },
  {
    name: 'StudyChair_South',
    deskZ: DESK_ZS[2],
    x: 0.71,
    z: DESK_ZS[2] - 0.140, // 3.860 m
    rotY: -Math.PI / 2 - 0.17,
    velvetHex: 0x8c7f72, // Warm Dove-Taupe Velvet (echoes plush rug)
    weltHex: 0x706459,
  },
];

/**
 * Safely creates an HTML canvas when running in a browser environment.
 * Returns null in headless Node environments so unit tests never fail.
 */
function createCanvas(w, h) {
  if (typeof document === 'undefined' || !document.createElement) return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/**
 * Deterministic 2D value noise & FBM for carved alabaster veining and parchment grain.
 */
function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothNoise(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x, y, octaves = 4) {
  let v = 0;
  let amp = 0.5;
  let freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    v += amp * smoothNoise(x * freq, y * freq);
    freq *= 2.03;
    amp *= 0.5;
  }
  return v;
}

/**
 * Generates procedural carved Spanish alabaster maps for the task lamp shade:
 * - milky-ivory stone albedo with soft honey mineral veins
 * - warm vertical translucent core glow emissiveMap
 * - subtle satin mineral roughnessMap
 */
function createAlabasterShadeTextures() {
  const w = 512;
  const h = 512;
  const colCanvas = createCanvas(w, h);
  const emiCanvas = createCanvas(w, h);
  const rghCanvas = createCanvas(w, h);
  if (!colCanvas || !emiCanvas || !rghCanvas) {
    return { map: null, emissiveMap: null, roughnessMap: null };
  }

  const cCtx = colCanvas.getContext('2d');
  const eCtx = emiCanvas.getContext('2d');
  const rCtx = rghCanvas.getContext('2d');

  const cImg = cCtx.createImageData(w, h);
  const eImg = eCtx.createImageData(w, h);
  const rImg = rCtx.createImageData(w, h);

  for (let py = 0; py < h; py++) {
    const v = py / (h - 1);
    // Warm translucent vertical glow strongest near lower-mid bulb core,
    // softly tapering toward the upper brass socket collar and lower shade lip.
    const bulbBand = Math.exp(-Math.pow((v - 0.56) / 0.36, 2));
    const coreFalloff = 0.44 + 0.56 * bulbBand;

    for (let px = 0; px < w; px++) {
      const u = px / w;
      const ang = u * Math.PI * 2;
      const nx = Math.cos(ang) * 1.5 + 4.1;
      const nz = Math.sin(ang) * 1.5 + 2.3;
      const ny = v * 3.8 + 1.4;

      const cloud = fbm(nx + nz * 0.45, ny, 4);
      const warp = fbm(nx * 1.6 - 0.7, ny * 1.4 + nz * 0.4, 3);
      const vein1 = Math.pow(1.0 - Math.abs(Math.sin((ny * 1.3 + warp * 2.2 + cloud) * Math.PI)), 9.0);
      const vein2 = Math.pow(1.0 - Math.abs(Math.sin((ny * 2.7 - warp * 2.9 + nx * 0.8) * Math.PI)), 13.0) * 0.5;
      const veinMix = THREE.MathUtils.clamp(vein1 + vein2, 0, 1);

      const r = 249 - cloud * 13 - veinMix * 38;
      const g = 239 - cloud * 17 - veinMix * 56;
      const b = 220 - cloud * 22 - veinMix * 80;

      const glowMask = coreFalloff * (0.86 + 0.14 * cloud) * (1.0 - veinMix * 0.50);
      const er = THREE.MathUtils.clamp(255 * glowMask, 0, 255);
      const eg = THREE.MathUtils.clamp((210 - veinMix * 34) * glowMask, 0, 255);
      const eb = THREE.MathUtils.clamp((138 - veinMix * 48) * glowMask, 0, 255);

      const rough = THREE.MathUtils.clamp(68 + cloud * 30 + veinMix * 28, 0, 255);

      const idx = (py * w + px) * 4;
      cImg.data[idx] = THREE.MathUtils.clamp(r, 0, 255);
      cImg.data[idx + 1] = THREE.MathUtils.clamp(g, 0, 255);
      cImg.data[idx + 2] = THREE.MathUtils.clamp(b, 0, 255);
      cImg.data[idx + 3] = 255;

      eImg.data[idx] = er;
      eImg.data[idx + 1] = eg;
      eImg.data[idx + 2] = eb;
      eImg.data[idx + 3] = 255;

      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  eCtx.putImageData(eImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 8;

  const emissiveMap = new THREE.CanvasTexture(emiCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.ClampToEdgeWrapping;
  emissiveMap.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(rghCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.anisotropy = 4;

  return { map, emissiveMap, roughnessMap };
}

/**
 * Generates a high-resolution procedural antique celestial / world parchment
 * equirectangular CanvasTexture for the Desk 1 Brass Armillary Globe:
 * aged parchment grain, vintage sepia continents, graticule lines, graduated
 * equator & ecliptic, rhumb lines, and an ornate 16-point compass rose.
 */
function createAntiqueGlobeTexture() {
  const w = 1024;
  const h = 512;
  const canvas = createCanvas(w, h);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');

  // 1. Aged warm parchment ocean base with subtle polar patina
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0.0, '#c9b38c');
  bg.addColorStop(0.14, '#dfcea8');
  bg.addColorStop(0.50, '#eadcc0');
  bg.addColorStop(0.86, '#dfcea8');
  bg.addColorStop(1.0, '#c4ad85');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle mottled antique paper patina
  for (let i = 0; i < 420; i++) {
    const px = hash2(i * 1.7, 3.1) * w;
    const py = hash2(i * 2.3, 9.7) * h;
    const rad = 14 + hash2(i * 4.1, 1.3) * 44;
    const warm = i % 2 === 0 ? 'rgba(146, 114, 72, 0.045)' : 'rgba(255, 246, 226, 0.05)';
    const g = ctx.createRadialGradient(px, py, 0, px, py, rad);
    g.addColorStop(0, warm);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Stylized antique cartography continental landmasses (in lon/lat degrees)
  const lonX = (lon) => ((lon + 180) / 360) * w;
  const latY = (lat) => ((90 - lat) / 180) * h;

  const landmasses = [
    // Europe & Eurasia
    [
      [-10, 36], [-6, 44], [2, 51], [10, 56], [20, 62], [32, 68], [56, 70],
      [88, 72], [122, 68], [148, 60], [140, 44], [124, 34], [114, 22], [102, 12],
      [96, 18], [86, 22], [78, 8], [70, 22], [58, 25], [48, 30], [36, 36],
      [26, 38], [14, 42], [4, 42],
    ],
    // Africa
    [
      [-16, 16], [-12, 28], [-4, 35], [10, 36], [24, 32], [34, 30], [42, 14],
      [50, 10], [42, -4], [38, -18], [28, -32], [18, -34], [12, -18], [8, 4],
      [-4, 6],
    ],
    // North America
    [
      [-164, 64], [-140, 68], [-112, 68], [-82, 62], [-64, 48], [-74, 36],
      [-82, 26], [-96, 22], [-104, 18], [-114, 28], [-124, 40], [-134, 54],
    ],
    // South America
    [
      [-78, 10], [-66, 10], [-50, 2], [-36, -6], [-40, -22], [-56, -38],
      [-68, -54], [-74, -46], [-72, -20], [-80, -4],
    ],
    // Australia / Terra Australis
    [
      [114, -22], [128, -14], [142, -14], [152, -26], [148, -38], [134, -34], [116, -33],
    ],
    // Greenland
    [
      [-52, 64], [-42, 76], [-22, 80], [-20, 70], [-42, 60],
    ],
    // Madagascar & Japan accents
    [[44, -24], [48, -14], [50, -18], [46, -25]],
    [[132, 33], [140, 38], [144, 44], [140, 42], [134, 35]],
  ];

  for (const poly of landmasses) {
    // Soft coastal sea-wash halo
    ctx.beginPath();
    poly.forEach(([lon, lat], idx) => {
      const x = lonX(lon);
      const y = latY(lat);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.strokeStyle = 'rgba(126, 98, 64, 0.16)';
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Warm ochre-parchment continental fill
    ctx.fillStyle = 'rgba(196, 162, 114, 0.56)';
    ctx.fill();

    // Crisp vintage sepia coastline ink
    ctx.strokeStyle = 'rgba(84, 58, 34, 0.72)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  // 3. Rhumb / navigational loxodrome lines radiating from twin compass roses
  const drawCompassRose = (cx, cy, radius) => {
    ctx.save();
    ctx.translate(cx, cy);

    // Radiating rhumb lines across the ocean
    ctx.strokeStyle = 'rgba(110, 82, 52, 0.22)';
    ctx.lineWidth = 0.85;
    for (let i = 0; i < 16; i++) {
      const ang = (i * Math.PI) / 8;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(ang) * radius * 5.2, Math.sin(ang) * radius * 5.2);
      ctx.stroke();
    }

    // Concentric brass-sepia degree rings
    ctx.strokeStyle = 'rgba(88, 60, 34, 0.78)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.82, 0, Math.PI * 2);
    ctx.stroke();

    // 8-point primary & secondary compass star
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const len = i % 2 === 0 ? radius * 1.15 : radius * 0.84;
      const halfW = i % 2 === 0 ? radius * 0.20 : radius * 0.14;
      ctx.save();
      ctx.rotate(ang);

      // Dark sepia half
      ctx.beginPath();
      ctx.moveTo(0, -len);
      ctx.lineTo(halfW, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fillStyle = 'rgba(72, 48, 28, 0.88)';
      ctx.fill();

      // Warm antique gold half
      ctx.beginPath();
      ctx.moveTo(0, -len);
      ctx.lineTo(-halfW, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fillStyle = 'rgba(182, 138, 72, 0.85)';
      ctx.fill();

      ctx.restore();
    }

    // Center gold medallion
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.18, 0, Math.PI * 2);
    ctx.fillStyle = '#c89e56';
    ctx.fill();
    ctx.strokeStyle = '#4e341e';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.restore();
  };

  drawCompassRose(lonX(-35), latY(-16), 24);
  drawCompassRose(lonX(-142), latY(12), 20);
  drawCompassRose(lonX(78), latY(-22), 18);

  // 4. Latitudes & Longitudes graticule (every 15 degrees)
  ctx.strokeStyle = 'rgba(92, 66, 40, 0.34)';
  ctx.lineWidth = 0.9;
  for (let lon = -180; lon <= 180; lon += 15) {
    const x = lonX(lon);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let lat = -75; lat <= 75; lat += 15) {
    const y = latY(lat);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Dashed Tropics of Cancer / Capricorn & Polar Circles
  ctx.save();
  ctx.setLineDash([5, 4]);
  ctx.strokeStyle = 'rgba(128, 72, 42, 0.56)';
  ctx.lineWidth = 1.25;
  for (const lat of [23.5, -23.5, 66.5, -66.5]) {
    const y = latY(lat);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.restore();

  // Graduated Equator band with degree tick marks
  const eqY = latY(0);
  ctx.strokeStyle = 'rgba(74, 48, 26, 0.85)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(0, eqY - 2.5);
  ctx.lineTo(w, eqY - 2.5);
  ctx.moveTo(0, eqY + 2.5);
  ctx.lineTo(w, eqY + 2.5);
  ctx.stroke();
  ctx.lineWidth = 1.0;
  for (let lon = -180; lon < 180; lon += 5) {
    const x = lonX(lon);
    const tick = lon % 15 === 0 ? 4.5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(x, eqY - tick);
    ctx.lineTo(x, eqY + tick);
    ctx.stroke();
  }

  // Sinusoidal Celestial Ecliptic line (±23.5°)
  ctx.strokeStyle = 'rgba(154, 72, 42, 0.72)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let px = 0; px <= w; px += 4) {
    const lonRad = (px / w) * Math.PI * 2;
    const lat = 23.5 * Math.sin(lonRad);
    const y = latY(lat);
    if (px === 0) ctx.moveTo(px, y);
    else ctx.lineTo(px, y);
  }
  ctx.stroke();

  // 5. Subtle cartographic meridian labels & ocean inscriptions
  ctx.fillStyle = 'rgba(78, 52, 28, 0.65)';
  ctx.font = 'italic 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('OCEANUS ATLANTICUS', lonX(-32), latY(26));
  ctx.fillText('MARE PACIFICUM', lonX(-138), latY(-16));
  ctx.fillText('OCEANUS INDICUS', lonX(74), latY(-8));

  ctx.font = '10px Georgia, serif';
  for (let lon = -150; lon <= 150; lon += 30) {
    ctx.fillText(`${Math.abs(lon)}°`, lonX(lon), eqY - 8);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Robustly extracts a named root asset from `studyAsset` whether Blender exported
 * it as a grouped hierarchy (`StudyChair_Root`) or flattened its empty parent into
 * sibling meshes matching `prefix` (`StudyChair_*`).
 */
function extractAssetPart(studyAsset, rootName, prefix) {
  const source = studyAsset?.scene || studyAsset;
  if (!source || typeof source.traverse !== 'function') return null;

  const hasMeshes = (obj) => {
    let found = false;
    obj.traverse((child) => {
      if (child.isMesh) found = true;
    });
    return found;
  };

  // Strategy 1: direct root lookup by exact name
  const direct = typeof source.getObjectByName === 'function' ? source.getObjectByName(rootName) : null;
  if (direct && hasMeshes(direct)) {
    const clone = direct.clone(true);
    // Strip staging offset if Blender separated hero assets along X/Z in the scene
    clone.position.set(0, 0, 0);
    return clone;
  }

  // Strategy 2: collect any nodes/meshes matching the prefix (handles flattened glTF exports)
  source.updateMatrixWorld(true);
  const invSourceWorld = source.matrixWorld.clone().invert();
  const group = new THREE.Group();
  group.name = rootName;

  const matchedMeshes = [];
  source.traverse((obj) => {
    if (!obj.isMesh) return;
    const ownMatch = typeof obj.name === 'string' && obj.name.startsWith(prefix);
    const parentMatch = typeof obj.parent?.name === 'string' && obj.parent.name.startsWith(prefix);
    if (ownMatch || parentMatch) {
      matchedMeshes.push(obj);
    }
  });

  if (matchedMeshes.length === 0) return null;

  const relMat = new THREE.Matrix4();
  for (const mesh of matchedMeshes) {
    const clonedMesh = mesh.clone(false);
    // Preserve semantic parent tag on mesh if GLTFLoader split multi-material primitives
    if (!clonedMesh.name.startsWith(prefix) && mesh.parent?.name?.startsWith(prefix)) {
      clonedMesh.name = `${mesh.parent.name}_${clonedMesh.name}`;
    }
    relMat.multiplyMatrices(invSourceWorld, mesh.matrixWorld);
    relMat.decompose(clonedMesh.position, clonedMesh.quaternion, clonedMesh.scale);
    group.add(clonedMesh);
  }

  return group;
}

/**
 * Helper to create a curved horseshoe barrel shell geometry (watertight) for the
 * fallback sculptural study chair. Front opening faces +Z, backrest centers on -Z.
 */
function createBarrelShellGeometry() {
  const segU = 36;
  const segV = 12;
  const aMax = 0.62 * Math.PI;
  const rxOut = 0.215;
  const rzOut = 0.205;
  const thickness = 0.032;
  const yBot = 0.395;

  const topHeight = (a) => {
    const t = Math.abs(a) / aMax; // 0 at center back, 1 at armrest tips
    const smooth = t * t * (3 - 2 * t);
    return THREE.MathUtils.lerp(0.785, 0.615, smooth);
  };

  const positions = [];
  const uvs = [];
  const indices = [];

  // Ring profile around shell cross-section at angle a:
  // outer bottom -> outer top -> rounded crest -> inner top -> inner bottom
  const profilePoints = (a) => {
    const yTop = topHeight(a);
    const recline = 0.032 * Math.cos(a * 0.8); // gentle ergonomic backrest lean toward -Z
    const sinA = Math.sin(a);
    const cosA = Math.cos(a);
    const pts = [];
    for (let j = 0; j <= segV; j++) {
      const f = j / segV;
      // Outer surface going up
      const y = THREE.MathUtils.lerp(yBot, yTop - 0.014, f);
      const flare = 1.0 + 0.045 * f;
      const rOutX = rxOut * flare;
      const rOutZ = rzOut * flare;
      pts.push([rOutX * sinA, y, -rOutZ * cosA - recline * f]);
    }
    // Rounded top crest (3 points from outer to inner)
    for (let c = 1; c <= 3; c++) {
      const theta = (c / 4) * Math.PI;
      const halfT = thickness * 0.5;
      const radOffset = Math.cos(theta) * halfT;
      const yCap = topHeight(a) - 0.014 + Math.sin(theta) * 0.016;
      const rX = (rxOut * 1.045 - halfT) + radOffset;
      const rZ = (rzOut * 1.045 - halfT) + radOffset;
      pts.push([rX * sinA, yCap, -rZ * cosA - recline]);
    }
    // Inner surface going down
    for (let j = segV; j >= 0; j--) {
      const f = j / segV;
      const y = THREE.MathUtils.lerp(yBot, yTop - 0.014, f);
      const flare = 1.0 + 0.045 * f;
      const rInX = rxOut * flare - thickness;
      const rInZ = rzOut * flare - thickness;
      pts.push([rInX * sinA, y, -rInZ * cosA - recline * f]);
    }
    return pts;
  };

  const ringCount = (segV + 1) * 2 + 3;
  for (let i = 0; i <= segU; i++) {
    const u = i / segU;
    const a = THREE.MathUtils.lerp(-aMax, aMax, u);
    const ring = profilePoints(a);
    for (let k = 0; k < ringCount; k++) {
      const p = ring[k];
      positions.push(p[0], p[1], p[2]);
      uvs.push(u * 2.5, k / (ringCount - 1));
    }
  }

  for (let i = 0; i < segU; i++) {
    for (let k = 0; k < ringCount; k++) {
      const nextK = (k + 1) % ringCount;
      const a = i * ringCount + k;
      const b = (i + 1) * ringCount + k;
      const c = (i + 1) * ringCount + nextK;
      const d = i * ringCount + nextK;
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  // Close the two front armrest end caps cleanly
  const capEnd = (ringIdx, flip) => {
    const base = ringIdx * ringCount;
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let k = 0; k < ringCount; k++) {
      cx += positions[(base + k) * 3];
      cy += positions[(base + k) * 3 + 1];
      cz += positions[(base + k) * 3 + 2];
    }
    const centerIdx = positions.length / 3;
    positions.push(cx / ringCount, cy / ringCount, cz / ringCount);
    uvs.push(0.5, 0.5);
    for (let k = 0; k < ringCount; k++) {
      const nextK = (k + 1) % ringCount;
      if (flip) indices.push(centerIdx, base + nextK, base + k);
      else indices.push(centerIdx, base + k, base + nextK);
    }
  };
  capEnd(0, false);
  capEnd(segU, true);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Super-refined procedural fallback Royal Sculpted Study Chair
 * (used only when `studyAsset` is null or lacks `StudyChair_Root`).
 * Front faces +Z, bottom floor glides rest at exact Y = 0.000.
 */
function buildFallbackChair() {
  const root = new THREE.Group();
  root.name = 'StudyChair_Root';

  const placeholder = new THREE.MeshStandardMaterial();

  // 1. Curved Horseshoe Outer Boucle Shell
  const outerShell = new THREE.Mesh(createBarrelShellGeometry(), placeholder);
  outerShell.name = 'StudyChair_OuterShell';
  root.add(outerShell);

  // 2. Sculpted Vertical Velvet Inner Channel Flutes (9 pillowy lobes)
  const flutesGroup = new THREE.Group();
  flutesGroup.name = 'StudyChair_InnerFlutes';
  const fluteCount = 9;
  const aSpan = 0.50 * Math.PI;
  for (let i = 0; i < fluteCount; i++) {
    const t = i / (fluteCount - 1);
    const a = THREE.MathUtils.lerp(-aSpan, aSpan, t);
    const absNorm = Math.abs(a) / (0.62 * Math.PI);
    const smooth = absNorm * absNorm * (3 - 2 * absNorm);
    const yTop = THREE.MathUtils.lerp(0.758, 0.605, smooth);
    const yBot = 0.438;
    const h = yTop - yBot;

    const fluteGeo = new THREE.CapsuleGeometry(0.025, Math.max(0.05, h - 0.050), 8, 14);
    fluteGeo.scale(1.16, 1.0, 0.72);
    const flute = new THREE.Mesh(fluteGeo, placeholder);
    flute.name = `StudyChair_InnerFlutes_${i + 1}`;
    const rx = 0.172;
    const rz = 0.164;
    flute.position.set(rx * Math.sin(a), yBot + h * 0.5, -rz * Math.cos(a) - 0.010 * Math.cos(a));
    flute.rotation.y = -a;
    flute.rotation.x = -0.07 * Math.cos(a);
    flutesGroup.add(flute);
  }
  root.add(flutesGroup);

  // 3. Plush Crowned Velvet Seat Cushion
  const seatProfile = [
    new THREE.Vector2(0.000, 0.000),
    new THREE.Vector2(0.166, 0.000),
    new THREE.Vector2(0.184, 0.014),
    new THREE.Vector2(0.186, 0.044),
    new THREE.Vector2(0.172, 0.064),
    new THREE.Vector2(0.108, 0.072),
    new THREE.Vector2(0.000, 0.075),
  ];
  const seatGeo = new THREE.LatheGeometry(seatProfile, 36);
  seatGeo.scale(1.02, 1.0, 0.98);
  const seat = new THREE.Mesh(seatGeo, placeholder);
  seat.name = 'StudyChair_SeatCushion';
  seat.position.set(0, 0.388, 0.010);
  root.add(seat);

  // 4. Tailored Piped Welt Seam (seat perimeter + backrest crest rim)
  const weltGroup = new THREE.Group();
  weltGroup.name = 'StudyChair_Welt';

  const seatWeltGeo = new THREE.TorusGeometry(0.177, 0.0042, 10, 48);
  seatWeltGeo.rotateX(Math.PI / 2);
  seatWeltGeo.scale(1.02, 1.0, 0.98);
  const seatWelt = new THREE.Mesh(seatWeltGeo, placeholder);
  seatWelt.name = 'StudyChair_Welt_Seat';
  seatWelt.position.set(0, 0.451, 0.010);
  weltGroup.add(seatWelt);

  const crestPts = [];
  for (let i = 0; i <= 28; i++) {
    const u = i / 28;
    const a = THREE.MathUtils.lerp(-0.61 * Math.PI, 0.61 * Math.PI, u);
    const absNorm = Math.abs(a) / (0.62 * Math.PI);
    const smooth = absNorm * absNorm * (3 - 2 * absNorm);
    const y = THREE.MathUtils.lerp(0.785, 0.616, smooth);
    const recline = 0.032 * Math.cos(a * 0.8);
    crestPts.push(new THREE.Vector3(0.210 * Math.sin(a), y, -0.200 * Math.cos(a) - recline));
  }
  const crestCurve = new THREE.CatmullRomCurve3(crestPts);
  const crestWelt = new THREE.Mesh(new THREE.TubeGeometry(crestCurve, 44, 0.0040, 8, false), placeholder);
  crestWelt.name = 'StudyChair_Welt_Crest';
  weltGroup.add(crestWelt);
  root.add(weltGroup);

  // 5. Brushed Champagne-Brass Splayed Legs, X-Stretcher & Under-Seat Collar
  const frameGroup = new THREE.Group();
  frameGroup.name = 'StudyChair_BrassFrame';

  const glidesGroup = new THREE.Group();
  glidesGroup.name = 'StudyChair_Glides';

  const legCorners = [
    { fx: -0.162, fz: 0.154, tx: -0.132, tz: 0.124 },
    { fx: 0.162, fz: 0.154, tx: 0.132, tz: 0.124 },
    { fx: -0.172, fz: -0.162, tx: -0.136, tz: -0.128 },
    { fx: 0.172, fz: -0.162, tx: 0.136, tz: -0.128 },
  ];

  const addRod = (p0, p1, r0, r1, targetGroup, name) => {
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const len = dir.length();
    const geo = new THREE.CylinderGeometry(r1, r0, len, 14);
    const m = new THREE.Mesh(geo, placeholder);
    m.name = name;
    m.position.copy(p0).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    targetGroup.add(m);
  };

  legCorners.forEach((c, idx) => {
    const bot = new THREE.Vector3(c.fx, 0.008, c.fz);
    const top = new THREE.Vector3(c.tx, 0.392, c.tz);
    addRod(bot, top, 0.0095, 0.0145, frameGroup, `StudyChair_BrassFrame_Leg${idx + 1}`);

    // Architectural floor glide resting flush at Y = 0.000
    const glide = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.012, 0.008, 16), placeholder);
    glide.name = `StudyChair_Glides_${idx + 1}`;
    glide.position.set(c.fx, 0.004, c.fz);
    glidesGroup.add(glide);
  });

  // Diagonal X-stretcher brass bars under seat
  addRod(
    new THREE.Vector3(-0.141, 0.285, 0.133),
    new THREE.Vector3(0.146, 0.285, -0.138),
    0.0068,
    0.0068,
    frameGroup,
    'StudyChair_BrassFrame_Cross1'
  );
  addRod(
    new THREE.Vector3(0.141, 0.285, 0.133),
    new THREE.Vector3(-0.146, 0.285, -0.138),
    0.0068,
    0.0068,
    frameGroup,
    'StudyChair_BrassFrame_Cross2'
  );

  // Under-seat architectural brass oval collar
  const apronGeo = new THREE.TorusGeometry(0.168, 0.008, 10, 40);
  apronGeo.rotateX(Math.PI / 2);
  const apron = new THREE.Mesh(apronGeo, placeholder);
  apron.name = 'StudyChair_BrassFrame_Apron';
  apron.position.set(0, 0.390, 0.002);
  frameGroup.add(apron);

  root.add(frameGroup, glidesGroup);
  return root;
}

/**
 * Generates a vertically fluted open-bottom alabaster bell shade geometry.
 */
function createFlutedAlabasterShadeGeometry() {
  const segU = 72;
  const segV = 18;
  const height = 0.128;
  const rTop = 0.036;
  const rBot = 0.088;
  const flutes = 20;

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let j = 0; j <= segV; j++) {
    const v = j / segV; // 0 = top collar, 1 = bottom rim
    const y = (0.5 - v) * height;
    const bell = Math.pow(v, 0.82);
    const baseR = THREE.MathUtils.lerp(rTop, rBot, bell);
    // Taper flutes smoothly into circular seating bands near top & bottom edges
    const fluteEnv = Math.sin(Math.PI * THREE.MathUtils.clamp((v - 0.06) / 0.88, 0, 1));
    const fluteAmp = 0.0036 * fluteEnv * (0.45 + 0.55 * v);

    for (let i = 0; i <= segU; i++) {
      const u = i / segU;
      const theta = u * Math.PI * 2;
      const r = baseR + fluteAmp * Math.cos(theta * flutes);
      positions.push(r * Math.cos(theta), y, r * Math.sin(theta));
      uvs.push(u, v);
    }
  }

  const stride = segU + 1;
  for (let j = 0; j < segV; j++) {
    for (let i = 0; i < segU; i++) {
      const a = j * stride + i;
      const b = a + 1;
      const c = (j + 1) * stride + i;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Super-refined procedural fallback Royal Brass & Fluted Alabaster Desk Task Lamp.
 * Overhang faces +Z, marble base rests flush at Y = 0.000.
 */
function buildFallbackLamp() {
  const root = new THREE.Group();
  root.name = 'StudyLamp_Root';
  const placeholder = new THREE.MeshStandardMaterial();

  // 1. Stepped Honed Calacatta Marble Plinth
  const baseProfile = [
    new THREE.Vector2(0.000, 0.000),
    new THREE.Vector2(0.068, 0.000),
    new THREE.Vector2(0.068, 0.026),
    new THREE.Vector2(0.063, 0.032),
    new THREE.Vector2(0.000, 0.032),
  ];
  const marbleBase = new THREE.Mesh(new THREE.LatheGeometry(baseProfile, 36), placeholder);
  marbleBase.name = 'StudyLamp_MarbleBase';
  root.add(marbleBase);

  // 2. Sculptural Brushed Champagne-Brass Stem, Swan Arch & Shade Mount
  const brassGroup = new THREE.Group();
  brassGroup.name = 'StudyLamp_BrassBody';

  const collarProfile = [
    new THREE.Vector2(0.000, 0.032),
    new THREE.Vector2(0.034, 0.032),
    new THREE.Vector2(0.030, 0.044),
    new THREE.Vector2(0.018, 0.052),
    new THREE.Vector2(0.013, 0.062),
    new THREE.Vector2(0.000, 0.062),
  ];
  const collar = new THREE.Mesh(new THREE.LatheGeometry(collarProfile, 28), placeholder);
  collar.name = 'StudyLamp_BrassBody_Collar';
  brassGroup.add(collar);

  // Graceful cantilevered brass stem arching toward +Z
  const archCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.056, 0),
    new THREE.Vector3(0, 0.240, 0),
    new THREE.Vector3(0, 0.395, 0.008),
    new THREE.Vector3(0, 0.448, 0.058),
    new THREE.Vector3(0, 0.432, 0.106),
    new THREE.Vector3(0, 0.392, 0.114),
  ]);
  const stem = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 44, 0.0072, 14, false), placeholder);
  stem.name = 'StudyLamp_BrassBody_Stem';
  brassGroup.add(stem);

  // Brass shade cap & stepped finial at overhang apex
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.039, 0.022, 28), placeholder);
  cap.name = 'StudyLamp_BrassBody_Cap';
  cap.position.set(0, 0.386, 0.114);
  brassGroup.add(cap);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.011, 16, 12), placeholder);
  finial.name = 'StudyLamp_BrassBody_Finial';
  finial.position.set(0, 0.402, 0.114);
  brassGroup.add(finial);

  root.add(brassGroup);

  // 3. Fluted Translucent Alabaster Shade
  const shade = new THREE.Mesh(createFlutedAlabasterShadeGeometry(), placeholder);
  shade.name = 'StudyLamp_AlabasterShade';
  shade.position.set(0, 0.320, 0.114);
  root.add(shade);

  // 4. Warm Glowing Bulb Core tucked inside shade
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.024, 18, 14), placeholder);
  bulb.name = 'StudyLamp_BulbCore';
  bulb.scale.set(1.0, 1.18, 1.0);
  bulb.position.set(0, 0.326, 0.114);
  root.add(bulb);

  return root;
}

/**
 * Super-refined procedural fallback Antique Brass Armillary Globe.
 * Bottom rests flush at Y = 0.000.
 */
function buildFallbackGlobe() {
  const root = new THREE.Group();
  root.name = 'StudyGlobe_Root';
  const placeholder = new THREE.MeshStandardMaterial();

  // Marble Plinth
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.022, 32), placeholder);
  base.name = 'StudyGlobe_MarbleBase';
  base.position.set(0, 0.011, 0);
  root.add(base);

  // Brass Pedestal & Armillary Rings
  const brassGroup = new THREE.Group();
  brassGroup.name = 'StudyGlobe_BrassRings';

  const pedProfile = [
    new THREE.Vector2(0.000, 0.022),
    new THREE.Vector2(0.032, 0.022),
    new THREE.Vector2(0.022, 0.034),
    new THREE.Vector2(0.010, 0.048),
    new THREE.Vector2(0.015, 0.064),
    new THREE.Vector2(0.009, 0.084),
    new THREE.Vector2(0.000, 0.084),
  ];
  const pedestal = new THREE.Mesh(new THREE.LatheGeometry(pedProfile, 24), placeholder);
  pedestal.name = 'StudyGlobe_BrassRings_Pedestal';
  brassGroup.add(pedestal);

  const centerY = 0.178;
  const tilt = THREE.MathUtils.degToRad(23.5);

  // Outer calibrated meridian ring
  const meridian = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.0042, 12, 56), placeholder);
  meridian.name = 'StudyGlobe_BrassRings_Meridian';
  meridian.position.set(0, centerY, 0);
  brassGroup.add(meridian);

  // Tilted equatorial & ecliptic armillary bands
  const eqRing = new THREE.Mesh(new THREE.TorusGeometry(0.084, 0.0036, 10, 52), placeholder);
  eqRing.name = 'StudyGlobe_BrassRings_Equator';
  eqRing.position.set(0, centerY, 0);
  eqRing.rotation.set(Math.PI / 2, 0, tilt);
  brassGroup.add(eqRing);

  const eclRing = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.0032, 10, 52), placeholder);
  eclRing.name = 'StudyGlobe_BrassRings_Ecliptic';
  eclRing.position.set(0, centerY, 0);
  eclRing.rotation.set(Math.PI / 2 + 0.36, 0.25, -tilt * 0.7);
  brassGroup.add(eclRing);

  // Polar axis spindle + finial
  const axis = new THREE.Mesh(new THREE.CylinderGeometry(0.0026, 0.0026, 0.205, 12), placeholder);
  axis.name = 'StudyGlobe_BrassRings_Axis';
  axis.position.set(0, centerY, 0);
  axis.rotation.z = tilt;
  brassGroup.add(axis);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 14, 12), placeholder);
  finial.name = 'StudyGlobe_BrassRings_Finial';
  finial.position.set(-Math.sin(tilt) * 0.104, centerY + Math.cos(tilt) * 0.104, 0);
  brassGroup.add(finial);

  root.add(brassGroup);

  // Antique Celestial / World Parchment Sphere
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.070, 48, 32), placeholder);
  sphere.name = 'StudyGlobe_Sphere';
  sphere.position.set(0, centerY, 0);
  sphere.rotation.z = tilt;
  root.add(sphere);

  return root;
}

/**
 * Super-refined procedural fallback Miniature Royal Brass & Walnut Tabletop Telescope.
 * Objective lens aims toward +Z (angled gently upward), tripod feet rest at Y = 0.000.
 */
function buildFallbackTelescope() {
  const root = new THREE.Group();
  root.name = 'StudyTelescope_Root';
  const placeholder = new THREE.MeshStandardMaterial();

  const brassGroup = new THREE.Group();
  brassGroup.name = 'StudyTelescope_BrassParts';

  const hubY = 0.150;
  const legSpread = 0.072;
  for (let i = 0; i < 3; i++) {
    const ang = (i * Math.PI * 2) / 3 + Math.PI / 6;
    const p0 = new THREE.Vector3(Math.cos(ang) * legSpread, 0.003, Math.sin(ang) * legSpread);
    const p1 = new THREE.Vector3(Math.cos(ang) * 0.010, hubY, Math.sin(ang) * 0.010);
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0030, dir.length(), 12), placeholder);
    leg.name = `StudyTelescope_BrassParts_Leg${i + 1}`;
    leg.position.copy(p0).addScaledVector(dir, 0.5);
    leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    brassGroup.add(leg);

    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 10, 8), placeholder);
    foot.name = `StudyTelescope_BrassParts_Foot${i + 1}`;
    foot.position.set(p0.x, 0.0045, p0.z);
    brassGroup.add(foot);
  }

  // Central tripod hub & altitude cradle yoke
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.022, 20), placeholder);
  hub.name = 'StudyTelescope_BrassParts_Hub';
  hub.position.set(0, hubY, 0);
  brassGroup.add(hub);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.007, 0.036, 16), placeholder);
  stem.name = 'StudyTelescope_BrassParts_YokeStem';
  stem.position.set(0, hubY + 0.026, 0);
  brassGroup.add(stem);

  const pivotY = hubY + 0.052;
  const barrelPivot = new THREE.Group();
  barrelPivot.position.set(0, pivotY, 0);
  barrelPivot.rotation.x = -THREE.MathUtils.degToRad(16); // tilt objective (+Z) gracefully skyward!

  // Walnut main optical barrel (cylinder rotated along Z)
  const walnutGeo = new THREE.CylinderGeometry(0.0215, 0.0165, 0.148, 28);
  walnutGeo.rotateX(Math.PI / 2);
  const walnutBarrel = new THREE.Mesh(walnutGeo, placeholder);
  walnutBarrel.name = 'StudyTelescope_WalnutBarrel';
  walnutBarrel.position.set(0, 0, 0.015);
  barrelPivot.add(walnutBarrel);

  // Brass mounting saddle, trim collars, draw-tube & dew-shield
  const brassBarrelGroup = new THREE.Group();
  brassBarrelGroup.name = 'StudyTelescope_BrassParts_Tube';

  const makeZTube = (rFront, rBack, len, zCenter, name) => {
    const g = new THREE.CylinderGeometry(rFront, rBack, len, 24);
    g.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(g, placeholder);
    m.name = name;
    m.position.set(0, 0, zCenter);
    brassBarrelGroup.add(m);
  };

  // Front dew shield (+Z)
  makeZTube(0.0245, 0.0225, 0.052, 0.114, 'StudyTelescope_BrassParts_DewShield');
  // Mid trim rings
  makeZTube(0.0226, 0.0226, 0.010, 0.086, 'StudyTelescope_BrassParts_RingF');
  makeZTube(0.0185, 0.0185, 0.012, -0.058, 'StudyTelescope_BrassParts_RingB');
  // Rear tapered focus draw-tube & eyepiece (-Z)
  makeZTube(0.0135, 0.0120, 0.068, -0.095, 'StudyTelescope_BrassParts_DrawTube');
  makeZTube(0.0145, 0.0105, 0.014, -0.132, 'StudyTelescope_BrassParts_Eyepiece');
  barrelPivot.add(brassBarrelGroup);

  // Recessed Sapphire-Coated Objective Lens (+Z mouth)
  const lensGeo = new THREE.SphereGeometry(0.0218, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.35);
  lensGeo.rotateX(Math.PI / 2);
  const lens = new THREE.Mesh(lensGeo, placeholder);
  lens.name = 'StudyTelescope_Lens';
  lens.position.set(0, 0, 0.118);
  barrelPivot.add(lens);

  root.add(brassGroup, barrelPivot);
  return root;
}

/**
 * Helper to create calibrated cloned PBR materials without ever mutating `mats.*`.
 */
function createStudyMaterials(mats = {}) {
  // 1. Outer Chair Shell: Ivory Boucle (#eae2d6)
  const boucleOuterMat = mats.boucleIvoryMat
    ? mats.boucleIvoryMat.clone()
    : new THREE.MeshPhysicalMaterial({
        roughness: 0.94,
        metalness: 0.0,
        sheen: 0.42,
        sheenRoughness: 0.80,
      });
  boucleOuterMat.color.setHex(0xeae2d6);
  boucleOuterMat.sheen = 0.42;
  boucleOuterMat.sheenRoughness = 0.80;
  boucleOuterMat.sheenColor = new THREE.Color(0xf8f3eb);
  boucleOuterMat.envMapIntensity = 0.36;

  // Fine weave normal map for velvet cushions & tailored welt cords
  const weaveNormalSrc = mats.linenTextiles?.normalMap || mats.boucleIvoryMat?.normalMap || null;
  let velvetNormalMap = null;
  if (weaveNormalSrc) {
    velvetNormalMap = weaveNormalSrc.clone();
    velvetNormalMap.wrapS = velvetNormalMap.wrapT = THREE.RepeatWrapping;
    velvetNormalMap.repeat.set(5.5, 5.5);
    velvetNormalMap.needsUpdate = true;
  }

  const createVelvetSet = (velvetHex, weltHex) => {
    const baseCol = new THREE.Color(velvetHex);
    const sheenCol = baseCol.clone().lerp(new THREE.Color(0xfdf8ef), 0.38);

    const velvetMat = new THREE.MeshPhysicalMaterial({
      color: baseCol,
      normalMap: velvetNormalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughness: 0.86,
      metalness: 0.0,
      sheen: 0.72,
      sheenRoughness: 0.62,
      sheenColor: sheenCol,
      envMapIntensity: 0.42,
    });

    const weltCol = new THREE.Color(weltHex);
    const weltMat = new THREE.MeshPhysicalMaterial({
      color: weltCol,
      normalMap: velvetNormalMap,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughness: 0.82,
      metalness: 0.0,
      sheen: 0.48,
      sheenRoughness: 0.68,
      sheenColor: weltCol.clone().lerp(new THREE.Color(0xf5eee2), 0.28),
      envMapIntensity: 0.38,
    });

    return { velvetMat, weltMat };
  };

  // 2. Brushed Champagne-Brass (#dfc495, metalness 0.94, roughness 0.22, envMapIntensity 1.75)
  const brassMat = mats.champagneChromeMat
    ? mats.champagneChromeMat.clone()
    : new THREE.MeshStandardMaterial();
  brassMat.color.setHex(0xdfc495);
  brassMat.metalness = 0.94;
  brassMat.roughness = 0.22;
  brassMat.envMapIntensity = 1.75;

  // 3. Architectural Dark Bronze / Felt Floor Glides
  const glideMat = mats.darkBronzeMat
    ? mats.darkBronzeMat.clone()
    : new THREE.MeshStandardMaterial();
  glideMat.color.setHex(0x2a231c);
  glideMat.metalness = 0.48;
  glideMat.roughness = 0.44;
  glideMat.envMapIntensity = 0.85;

  // 4. Honed Calacatta Marble Base (strip any baked wall glow/lightmaps from shared clone)
  const marbleSrc = mats.southMarbleMat || mats.marbleWallMat;
  const marbleBaseMat = marbleSrc
    ? marbleSrc.clone()
    : new THREE.MeshPhysicalMaterial({ color: 0xf7f4ef });
  marbleBaseMat.color.setHex(0xf7f4ef);
  marbleBaseMat.emissive?.setHex(0x000000);
  marbleBaseMat.emissiveMap = null;
  marbleBaseMat.emissiveIntensity = 0;
  marbleBaseMat.aoMap = null;
  marbleBaseMat.lightMap = null;
  marbleBaseMat.roughness = 0.20;
  marbleBaseMat.metalness = 0.02;
  if ('clearcoat' in marbleBaseMat) {
    marbleBaseMat.clearcoat = 0.38;
    marbleBaseMat.clearcoatRoughness = 0.18;
  }
  marbleBaseMat.envMapIntensity = 0.92;

  // 5. Translucent Fluted Alabaster Lamp Shade with warm vertical glow emissiveMap
  const alabasterTex = createAlabasterShadeTextures();
  const alabasterMat = new THREE.MeshPhysicalMaterial({
    color: 0xfaf2e4,
    map: alabasterTex.map,
    roughnessMap: alabasterTex.roughnessMap,
    emissive: new THREE.Color(0xffd088),
    emissiveMap: alabasterTex.emissiveMap,
    emissiveIntensity: ALABASTER_EMISSIVE_BASE,
    roughness: 0.30,
    metalness: 0.0,
    clearcoat: 0.35,
    clearcoatRoughness: 0.24,
    envMapIntensity: 0.72,
    side: THREE.DoubleSide,
  });

  // 6. Warm Glowing Lamp Bulb Core
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff5e0,
    emissive: new THREE.Color(0xffcf82),
    emissiveIntensity: BULB_EMISSIVE_BASE,
    roughness: 0.18,
    metalness: 0.0,
  });

  // 7. Antique Armillary Globe Parchment Sphere with satin clearcoat
  const globeTex = createAntiqueGlobeTexture();
  const globeSphereMat = new THREE.MeshPhysicalMaterial({
    color: globeTex ? 0xffffff : 0xe4d4b4,
    map: globeTex,
    roughness: 0.34,
    metalness: 0.02,
    clearcoat: 0.42,
    clearcoatRoughness: 0.22,
    envMapIntensity: 0.82,
  });

  // 8. Telescope Quarter-Sawn Walnut Barrel & Anti-Reflective Optical Lens
  const walnutBarrelMat = mats.walnutMat
    ? mats.walnutMat.clone()
    : new THREE.MeshStandardMaterial({ color: 0x7c583c });
  walnutBarrelMat.color.setHex(0xa87e5a);
  walnutBarrelMat.roughness = 0.38;
  walnutBarrelMat.metalness = 0.04;
  walnutBarrelMat.envMapIntensity = 0.92;

  const lensMat = new THREE.MeshPhysicalMaterial({
    color: 0x16283a,
    metalness: 0.14,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 2.35,
  });

  return {
    boucleOuterMat,
    createVelvetSet,
    brassMat,
    glideMat,
    marbleBaseMat,
    alabasterMat,
    bulbMat,
    globeSphereMat,
    walnutBarrelMat,
    lensMat,
  };
}

/**
 * Classifies a mesh inside an extracted or fallback hierarchy by inspecting both
 * its own name and its immediate parent's name (handles GLTFLoader primitive splits).
 */
function meshMatches(mesh, keyword) {
  const n = (mesh.name || '').toLowerCase();
  const p = (mesh.parent?.name || '').toLowerCase();
  const key = keyword.toLowerCase();
  return n.includes(key) || p.includes(key);
}

/**
 * Anchors an inner object so its chosen anchor node's X/Z center sits at local (0, 0)
 * and the full object's lowest vertex sits at local Y = 0.
 */
function normalizeLocalPivot(inner, anchorKeyword = null) {
  inner.updateMatrixWorld(true);
  const fullBox = new THREE.Box3().setFromObject(inner);
  if (fullBox.isEmpty()) return;

  let anchorCenter = fullBox.getCenter(new THREE.Vector3());
  if (anchorKeyword) {
    const anchorBox = new THREE.Box3();
    inner.traverse((obj) => {
      if (obj.isMesh && meshMatches(obj, anchorKeyword)) {
        anchorBox.expandByObject(obj);
      }
    });
    if (!anchorBox.isEmpty()) {
      anchorCenter = anchorBox.getCenter(new THREE.Vector3());
    }
  }

  inner.position.set(-anchorCenter.x, -fullBox.min.y, -anchorCenter.z);
  inner.updateMatrixWorld(true);
}

/**
 * Instantiates, materials, grounds, and lights the 3 bespoke Royal Study Chairs,
 * 3 Brass & Fluted Alabaster Desk Task Lamps, and Blender Hero Desk Sculptures
 * (Antique Armillary Globe on Desk 1 & Tabletop Telescope on Desk 3).
 *
 * @param {THREE.Object3D} parent - Suite group to attach the study ensemble to
 * @param {THREE.Object3D|null} studyAsset - Loaded `kids-study-assets.glb` scene (optional)
 * @param {object} mats - Shared material registry from `createKidsMaterials()`
 * @returns {{ group: THREE.Group, chairs: THREE.Group[], lamps: THREE.Group[], lampMeshes: THREE.Mesh[], lights: THREE.PointLight[], setLampsOn: Function }}
 */
export function buildStudyChairsAndLamps(parent, studyAsset, mats = {}) {
  const group = new THREE.Group();
  group.name = 'KidsStudyChairsAndLamps';
  if (parent) parent.add(group);

  const studyMats = createStudyMaterials(mats);

  // Extract templates from Blender GLB (with graceful procedural fallbacks)
  const chairTemplate = extractAssetPart(studyAsset, 'StudyChair_Root', 'StudyChair_') || buildFallbackChair();
  const lampTemplate = extractAssetPart(studyAsset, 'StudyLamp_Root', 'StudyLamp_') || buildFallbackLamp();
  const globeTemplate = extractAssetPart(studyAsset, 'StudyGlobe_Root', 'StudyGlobe_') || (!studyAsset ? buildFallbackGlobe() : null);
  const telescopeTemplate = extractAssetPart(studyAsset, 'StudyTelescope_Root', 'StudyTelescope_') || (!studyAsset ? buildFallbackTelescope() : null);

  const chairs = [];
  const lamps = [];
  const lampMeshes = [];
  const lights = [];

  // =========================================================================
  // 1. THREE BESPOKE ROYAL SCULPTED STUDY CHAIRS
  // =========================================================================
  // Precompute a single shared chair scale (if needed) so all 3 chairs keep
  // identical physical height & proportions while fitting inside X ∈ [0.46, 0.96]
  let sharedChairSxz = 1.0;
  let sharedChairSy = 1.0;
  {
    const probe = new THREE.Group();
    const probeInner = chairTemplate.clone(true);
    normalizeLocalPivot(probeInner);
    probe.add(probeInner);
    let worstSpanX = 0;
    for (const spec of CHAIR_SPECS) {
      probe.rotation.y = spec.rotY;
      probe.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(probe);
      worstSpanX = Math.max(worstSpanX, b.max.x - b.min.x);
    }
    const maxAllowedSpanX = CHAIR_MAX_X - CHAIR_MIN_X - 0.004; // 0.496 m
    if (worstSpanX > maxAllowedSpanX && worstSpanX > 0.01) {
      sharedChairSxz = maxAllowedSpanX / worstSpanX;
      sharedChairSy = Math.max(0.90, sharedChairSxz);
    }
  }

  CHAIR_SPECS.forEach((spec) => {
    const { velvetMat, weltMat } = studyMats.createVelvetSet(spec.velvetHex, spec.weltHex);

    const chairRoot = new THREE.Group();
    chairRoot.name = spec.name;

    const inner = chairTemplate.clone(true);
    inner.traverse((obj) => {
      if (!obj.isMesh) return;
      if (meshMatches(obj, 'OuterShell')) {
        obj.material = studyMats.boucleOuterMat;
      } else if (meshMatches(obj, 'InnerFlutes') || meshMatches(obj, 'SeatCushion')) {
        obj.material = velvetMat;
      } else if (meshMatches(obj, 'Welt')) {
        obj.material = weltMat;
      } else if (meshMatches(obj, 'Glides')) {
        obj.material = studyMats.glideMat;
      } else if (meshMatches(obj, 'BrassFrame') || meshMatches(obj, 'Brass')) {
        obj.material = studyMats.brassMat;
      } else {
        obj.material = studyMats.boucleOuterMat;
      }
      obj.castShadow = true;
      obj.receiveShadow = true;
    });

    normalizeLocalPivot(inner);
    chairRoot.add(inner);

    // Orient (+Z front -> -X facing desk at X=0) with subtle organic turn
    chairRoot.position.set(spec.x, 0, spec.z);
    chairRoot.rotation.y = spec.rotY;
    chairRoot.scale.set(sharedChairSxz, sharedChairSy, sharedChairSxz);
    chairRoot.updateMatrixWorld(true);

    // Clamp cleanly inside X ∈ [0.46, 0.96] (tucked under X = 0.622 desk apron,
    // well clear of navigation boundary maxX = 1.06 m)
    let worldBox = new THREE.Box3().setFromObject(chairRoot);
    if (worldBox.min.x < CHAIR_MIN_X) {
      chairRoot.position.x += CHAIR_MIN_X - worldBox.min.x;
    } else if (worldBox.max.x > CHAIR_MAX_X) {
      chairRoot.position.x -= worldBox.max.x - CHAIR_MAX_X;
    }

    // Exact Box3 floor grounding: floor glides rest at Y = 0.000 m
    chairRoot.updateMatrixWorld(true);
    worldBox = new THREE.Box3().setFromObject(chairRoot);
    chairRoot.position.y -= worldBox.min.y;
    chairRoot.updateMatrixWorld(true);

    group.add(chairRoot);
    chairs.push(chairRoot);
  });

  // =========================================================================
  // 2. THREE BESPOKE ROYAL BRASS & FLUTED ALABASTER DESK TASK LAMPS + LIGHTS
  // =========================================================================
  DESK_ZS.forEach((deskZ, idx) => {
    const lampRoot = new THREE.Group();
    lampRoot.name = `StudyLamp_Desk${idx + 1}`;
    lampRoot.userData.studyLamp = true;
    lampRoot.userData.studyLampIndex = idx;

    const inner = lampTemplate.clone(true);
    inner.traverse((obj) => {
      if (!obj.isMesh) return;
      if (meshMatches(obj, 'MarbleBase') || meshMatches(obj, 'Marble')) {
        obj.material = studyMats.marbleBaseMat;
        obj.castShadow = true;
        obj.receiveShadow = true;
      } else if (meshMatches(obj, 'AlabasterShade') || meshMatches(obj, 'Shade')) {
        obj.material = studyMats.alabasterMat;
        obj.castShadow = false;
        obj.receiveShadow = true;
      } else if (meshMatches(obj, 'BulbCore') || meshMatches(obj, 'Bulb')) {
        obj.material = studyMats.bulbMat;
        obj.castShadow = false;
        obj.receiveShadow = false;
      } else {
        obj.material = studyMats.brassMat;
        obj.castShadow = true;
        obj.receiveShadow = true;
      }

      // Interactive raycast tagging for click-to-toggle support
      obj.userData.studyLamp = true;
      obj.userData.studyLampIndex = idx;
      lampMeshes.push(obj);
    });

    // Anchor X/Z pivot to the marble plinth so the overhanging shade extends freely toward +Z
    normalizeLocalPivot(inner, 'MarbleBase');
    lampRoot.add(inner);

    // Place on back-left corner of desk, angled diagonally (+X, +Z) over leather blotter
    lampRoot.position.set(0.175, DESK_TOP_Y, deskZ - 0.405);
    lampRoot.rotation.y = Math.PI * 0.28;
    lampRoot.updateMatrixWorld(true);

    // Exact Box3 grounding flush onto desktop Y = 0.761 m + West wall clearance guard
    const worldBox = new THREE.Box3().setFromObject(lampRoot);
    if (!worldBox.isEmpty()) {
      lampRoot.position.y += DESK_TOP_Y - worldBox.min.y;
      if (worldBox.min.x < 0.055) {
        lampRoot.position.x += 0.055 - worldBox.min.x;
      }
      lampRoot.updateMatrixWorld(true);
    }

    group.add(lampRoot);
    lamps.push(lampRoot);

    // Warm 2700K focused task pool light positioned directly below the alabaster shade bulb
    const light = new THREE.PointLight(0xffc97a, LAMP_LIGHT_BASE, 1.85, 2.0);
    light.name = `StudyLampLight_Desk${idx + 1}`;
    light.position.set(0.23, 1.07, deskZ - 0.34);
    light.userData.baseIntensity = LAMP_LIGHT_BASE;
    group.add(light);
    lights.push(light);
  });

  // =========================================================================
  // 3. BLENDER HERO DESK SCULPTURES (ARMILLARY GLOBE & TABLETOP TELESCOPE)
  // =========================================================================
  if (globeTemplate) {
    const globeRoot = new THREE.Group();
    globeRoot.name = 'StudyGlobe_Desk1';

    const inner = globeTemplate.clone(true);
    inner.traverse((obj) => {
      if (!obj.isMesh) return;
      if (meshMatches(obj, 'MarbleBase') || meshMatches(obj, 'Marble')) {
        obj.material = studyMats.marbleBaseMat;
      } else if (meshMatches(obj, 'Sphere') || meshMatches(obj, 'Globe')) {
        obj.material = studyMats.globeSphereMat;
      } else {
        obj.material = studyMats.brassMat;
      }
      obj.castShadow = true;
      obj.receiveShadow = true;
    });

    normalizeLocalPivot(inner, 'MarbleBase');
    globeRoot.add(inner);

    // Seated flush at Y = 0.761 m on Desk 1 (North), gently angled toward room
    globeRoot.position.set(0.220, DESK_TOP_Y, DESK_ZS[0] + 0.385); // Z = 1.745 m
    globeRoot.rotation.y = Math.PI * 0.34;
    globeRoot.updateMatrixWorld(true);

    const worldBox = new THREE.Box3().setFromObject(globeRoot);
    if (!worldBox.isEmpty()) {
      globeRoot.position.y += DESK_TOP_Y - worldBox.min.y;
      if (worldBox.min.x < 0.060) {
        globeRoot.position.x += 0.060 - worldBox.min.x;
      }
      globeRoot.updateMatrixWorld(true);
    }

    group.add(globeRoot);
  }

  if (telescopeTemplate) {
    const telescopeRoot = new THREE.Group();
    telescopeRoot.name = 'StudyTelescope_Desk3';

    const inner = telescopeTemplate.clone(true);
    inner.traverse((obj) => {
      if (!obj.isMesh) return;
      if (meshMatches(obj, 'WalnutBarrel') || meshMatches(obj, 'Walnut') || meshMatches(obj, 'Barrel')) {
        obj.material = studyMats.walnutBarrelMat;
      } else if (meshMatches(obj, 'Lens') || meshMatches(obj, 'Glass')) {
        obj.material = studyMats.lensMat;
      } else {
        obj.material = studyMats.brassMat;
      }
      obj.castShadow = true;
      obj.receiveShadow = true;
    });

    normalizeLocalPivot(inner);
    telescopeRoot.add(inner);

    // Seated flush at Y = 0.761 m on Desk 3 (South), aimed gracefully toward sunlit north window
    telescopeRoot.position.set(0.245, DESK_TOP_Y, DESK_ZS[2] + 0.375); // Z = 4.375 m
    telescopeRoot.rotation.y = Math.PI - 0.38;
    telescopeRoot.updateMatrixWorld(true);

    const worldBox = new THREE.Box3().setFromObject(telescopeRoot);
    if (!worldBox.isEmpty()) {
      telescopeRoot.position.y += DESK_TOP_Y - worldBox.min.y;
      if (worldBox.min.x < 0.060) {
        telescopeRoot.position.x += 0.060 - worldBox.min.x;
      }
      telescopeRoot.updateMatrixWorld(true);
    }

    group.add(telescopeRoot);
  }

  // =========================================================================
  // 4. INTERACTIVE STUDY LAMP TOGGLE & MOOD BOOST SYNC
  // =========================================================================
  let lampsOn = true;
  let currentBoost = 1.0;

  function setLampsOn(on, boost) {
    if (typeof on === 'boolean') lampsOn = on;
    if (typeof boost === 'number' && Number.isFinite(boost)) {
      currentBoost = Math.max(0, boost);
    }

    const scale = lampsOn ? currentBoost : 0;
    for (const light of lights) {
      light.intensity = (light.userData.baseIntensity ?? LAMP_LIGHT_BASE) * scale;
    }
    studyMats.alabasterMat.emissiveIntensity = ALABASTER_EMISSIVE_BASE * scale;
    studyMats.bulbMat.emissiveIntensity = BULB_EMISSIVE_BASE * scale;
    studyMats.bulbMat.color.setHex(lampsOn ? 0xfff5e0 : 0xc8bfb2);
  }

  setLampsOn(true, 1.0);

  return {
    group,
    chairs,
    lamps,
    lampMeshes,
    lights,
    setLampsOn,
  };
}
