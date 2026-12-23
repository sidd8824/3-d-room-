import * as THREE from 'three';
import onyxWaveUrl from './textures/onyx-wave.jpg';
import carvedWalnutUrl from './textures/carved-walnut.jpg';
import walnutWoodUrl from './textures/walnut-wood.jpg';
import oakFloorUrl from './textures/oak-floor.jpg';
import gardenViewUrl from './textures/garden-view.jpg';
import linenDrapeUrl from './textures/linen-drape.jpg';
import calacattaMarbleUrl from './textures/calacatta-marble.jpg';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTex(canvas, rx = 1, ry = 1, isColor = true, maxAniso = 8) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Compute pixel-accurate tangent-space Normal + Roughness (+ optional HDR Emissive) maps from real photo textures
function derivePBRMaps(img, opts = {}) {
  const {
    maxDim = 512,
    normalStrength = 2.0,
    roughMin = 0.22,
    roughMax = 0.52,
    invertRough = true,
    extractOnyxEmissive = false,
    rx = 1,
    ry = 1,
    maxAniso = 8,
  } = opts;

  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const W = Math.max(64, Math.round(img.width * scale));
  const H = Math.max(64, Math.round(img.height * scale));

  const srcC = makeCanvas(W, H);
  const sCtx = srcC.getContext('2d');
  sCtx.drawImage(img, 0, 0, W, H);
  const src = sCtx.getImageData(0, 0, W, H).data;

  const lum = new Float32Array(W * H);
  for (let i = 0, p = 0; i < lum.length; i++, p += 4) {
    lum[i] = (src[p] * 0.299 + src[p + 1] * 0.587 + src[p + 2] * 0.114) / 255;
  }

  const normC = makeCanvas(W, H);
  const nCtx = normC.getContext('2d');
  const nImg = nCtx.createImageData(W, H);

  const roughC = makeCanvas(W, H);
  const rCtx = roughC.getContext('2d');
  const rImg = rCtx.createImageData(W, H);

  let emisC = null;
  let eCtx = null;
  let eImg = null;
  if (extractOnyxEmissive) {
    emisC = makeCanvas(W, H);
    eCtx = emisC.getContext('2d');
    eImg = eCtx.createImageData(W, H);
  }

  const at = (x, y) => lum[((y + H) % H) * W + ((x + W) % W)];

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const p = i * 4;

      const tl = at(x - 1, y - 1);
      const t = at(x, y - 1);
      const tr = at(x + 1, y - 1);
      const l = at(x - 1, y);
      const r = at(x + 1, y);
      const bl = at(x - 1, y + 1);
      const b = at(x, y + 1);
      const br = at(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * normalStrength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * normalStrength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      nImg.data[p] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      nImg.data[p + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      nImg.data[p + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      nImg.data[p + 3] = 255;

      const hVal = invertRough ? 1 - lum[i] : lum[i];
      const rv = Math.round((roughMin + hVal * (roughMax - roughMin)) * 255);
      rImg.data[p] = rv;
      rImg.data[p + 1] = rv;
      rImg.data[p + 2] = rv;
      rImg.data[p + 3] = 255;

      // Precision HDR Onyx Wave Backlight Emissive Extractor:
      // Isolates ONLY the luminous golden-amber wave fissures so veins glow crisply without washing out stone!
      if (eImg) {
        const cr = src[p] / 255;
        const cg = src[p + 1] / 255;
        const cb = src[p + 2] / 255;
        const warmLum = cr * 0.56 + cg * 0.36 + cb * 0.08;
        const warmth = Math.max(0, cr - cb * 0.9);
        const core = Math.pow(Math.max(0, (warmLum - 0.64) / 0.36), 2.15);
        const halo = Math.pow(Math.max(0, (warmLum - 0.44) / 0.56), 2.6) * (0.35 + warmth * 0.85);
        eImg.data[p] = Math.min(255, Math.round((core * 1.15 + halo * 0.42) * 255));
        eImg.data[p + 1] = Math.min(255, Math.round((core * 0.84 + halo * 0.24) * 255));
        eImg.data[p + 2] = Math.min(255, Math.round((core * 0.36 + halo * 0.06) * 255));
        eImg.data[p + 3] = 255;
      }
    }
  }

  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  if (eCtx && eImg) eCtx.putImageData(eImg, 0, 0);

  const albedoTex = new THREE.Texture(img);
  albedoTex.wrapS = THREE.RepeatWrapping;
  albedoTex.wrapT = THREE.RepeatWrapping;
  albedoTex.repeat.set(rx, ry);
  albedoTex.colorSpace = THREE.SRGBColorSpace;
  albedoTex.anisotropy = maxAniso;
  albedoTex.needsUpdate = true;

  return {
    map: albedoTex,
    normalMap: finalizeTex(normC, rx, ry, false, maxAniso),
    roughnessMap: finalizeTex(roughC, rx, ry, false, maxAniso),
    emissiveMap: emisC ? finalizeTex(emisC, rx, ry, true, maxAniso) : null,
  };
}

export async function createSuiteMaterials(maxAniso = 8) {
  const [
    onyxImg,
    carvedImg,
    walnutImg,
    oakImg,
    gardenImg,
    linenImg,
    marbleImg,
  ] = await Promise.all([
    loadImage(onyxWaveUrl),
    loadImage(carvedWalnutUrl),
    loadImage(walnutWoodUrl),
    loadImage(oakFloorUrl),
    loadImage(gardenViewUrl),
    loadImage(linenDrapeUrl),
    loadImage(calacattaMarbleUrl),
  ]);

  // 1. HERO BACKLIT "ONYX WAVE" FEATURE WALL
  // Preserve the mineral detail while compressing the brown bands into honey and ivory.
  const slab=makeCanvas(onyxImg.width,onyxImg.height);
  const stone=slab.getContext('2d');
  stone.drawImage(onyxImg,0,0);
  const pixels=stone.getImageData(0,0,slab.width,slab.height);
  const data=pixels.data;
  for(let i=0;i<data.length;i+=4){
    const lift=1-data[i+1]/255;
    data[i]+=lift*25; data[i+1]+=lift*56; data[i+2]+=lift*65;
  }
  stone.putImageData(pixels,0,0);
  const onyxPBR = derivePBRMaps(slab, {
    maxDim: 1280,
    normalStrength: .45,
    roughMin: 0.38,
    roughMax: 0.56,
    extractOnyxEmissive: true,
    rx: 1,
    ry: 1,
    maxAniso,
  });
  onyxPBR.map.wrapS = onyxPBR.map.wrapT = THREE.ClampToEdgeWrapping;
  onyxPBR.emissiveMap.wrapS = onyxPBR.emissiveMap.wrapT = THREE.ClampToEdgeWrapping;
  onyxPBR.normalMap.wrapS = onyxPBR.normalMap.wrapT = THREE.ClampToEdgeWrapping;
  onyxPBR.roughnessMap.wrapS = onyxPBR.roughnessMap.wrapT = THREE.ClampToEdgeWrapping;

  const onyxWaveMat = new THREE.MeshPhysicalMaterial({
    map: onyxPBR.map,
    color: 0xe7cdba,
    normalMap: onyxPBR.normalMap,
    normalScale: new THREE.Vector2(0.48, 0.48),
    roughnessMap: onyxPBR.roughnessMap,
    roughness: 1.0,
    metalness: 0.02,
    clearcoat: 0.12,
    clearcoatRoughness: 0.46,
    emissive: new THREE.Color(0xffb356),
    emissiveMap: onyxPBR.emissiveMap,
    emissiveIntensity: 1.72,
    envMapIntensity: 0.82,
  });

  // 2. RICH DARK CHOCOLATE WALNUT VENEER (Fluted 3D Reeds, Doors, Built-in Wardrobes)
  const walnutPBR = derivePBRMaps(walnutImg, {
    maxDim: 512,
    normalStrength: 2.0,
    roughMin: 0.26,
    roughMax: 0.48,
    rx: 1,
    ry: 2,
    maxAniso,
  });
  const darkWalnutMat = new THREE.MeshPhysicalMaterial({
    map: walnutPBR.map,
    normalMap: walnutPBR.normalMap,
    normalScale: new THREE.Vector2(0.44, 0.44),
    roughnessMap: walnutPBR.roughnessMap,
    roughness: 1.0,
    metalness: 0.04,
    clearcoat: 0.095,
    clearcoatRoughness: 0.46,
    color: 0xf6d2aa, // Rich deep dark espresso-walnut matching reference photo!
    envMapIntensity: 0.78,
  });

  const wardrobeWoodMat = new THREE.MeshPhysicalMaterial({
    map: walnutPBR.map,
    normalMap: walnutPBR.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: walnutPBR.roughnessMap,
    roughness: 1.0,
    metalness: 0.05,
    clearcoat: 0.26,
    clearcoatRoughness: 0.32,
    color: 0xa48066,
    envMapIntensity: 0.85,
  });

  // 3. ORNATE CARVED WALNUT VERTICAL RELIEF COLUMNS
  const carvedPBR = derivePBRMaps(carvedImg, {
    maxDim: 640,
    normalStrength: 3.6,
    roughMin: 0.3,
    roughMax: 0.64,
    rx: 1,
    ry: 2.6,
    maxAniso,
  });
  for(const tex of [carvedPBR.map, carvedPBR.normalMap, carvedPBR.roughnessMap]){
    tex.wrapT=THREE.MirroredRepeatWrapping;
    tex.repeat.y=4;
  }
  const carvedWalnutMat = new THREE.MeshStandardMaterial({
    map: carvedPBR.map,
    normalMap: carvedPBR.normalMap,
    normalScale: new THREE.Vector2(0.72, 0.72),
    roughnessMap: carvedPBR.roughnessMap,
    roughness: 1.0,
    metalness: 0.05,
    color: 0xf8dbae,
    envMapIntensity: 0.8,
  });

  // 4. EUROPEAN WARM HONEY-OAK WIDE-PLANK FLOORING + HERRINGBONE + CALACATTA MARBLE
  const oakPBR = derivePBRMaps(oakImg, {
    maxDim: 640,
    normalStrength: 1.7,
    roughMin: 0.28,
    roughMax: 0.48,
    rx: 2.2,
    ry: 3.0,
    maxAniso,
  });

  const herrC = makeCanvas(1024, 1024);
  {
    const ctx = herrC.getContext('2d');
    const r = mulberry32(519);
    ctx.fillStyle = '#6d4b30';
    ctx.fillRect(0, 0, 1024, 1024);
    const cols = 8;
    const rows = 16;
    const cw = 1024 / cols;
    const rh = 1024 / rows;
    for (let col = 0; col < cols; col++) {
      for (let row = 0; row < rows; row++) {
        const v = (r() - 0.5) * 22;
        const x = col * cw;
        const y = row * rh;
        ctx.fillStyle = `rgb(${(116 + v) | 0},${(82 + v * 0.8) | 0},${(54 + v * 0.65) | 0})`;
        ctx.beginPath();
        const slope = col % 2 === 0 ? rh * 0.48 : -rh * 0.48;
        ctx.moveTo(x, y);
        ctx.lineTo(x + cw, y + slope);
        ctx.lineTo(x + cw, y + rh + slope);
        ctx.lineTo(x, y + rh);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(28,16,8,0.38)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }
  const herrPBR = derivePBRMaps(herrC, {
    maxDim: 512,
    normalStrength: 1.9,
    roughMin: 0.26,
    roughMax: 0.46,
    rx: 2.4,
    ry: 3.0,
    maxAniso,
  });

  const marblePBR = derivePBRMaps(marbleImg, {
    maxDim: 640,
    normalStrength: 0.85,
    roughMin: 0.12,
    roughMax: 0.24,
    rx: 2.2,
    ry: 2.8,
    maxAniso,
  });

  const bathMarblePBR = derivePBRMaps(marbleImg, {
    maxDim: 640,
    normalStrength: 0.85,
    roughMin: 0.14,
    roughMax: 0.26,
    rx: 1.8,
    ry: 1.4,
    maxAniso,
  });

  const bedroomFloorMat = new THREE.MeshPhysicalMaterial({
    map: oakPBR.map,
    color: 0xdccbb8,
    normalMap: oakPBR.normalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughnessMap: oakPBR.roughnessMap,
    roughness: 1.0,
    metalness: 0.02,
    clearcoat: 0.12,
    clearcoatRoughness: 0.5,
    envMapIntensity: 0.9,
  });

  const marbleFloorMat = new THREE.MeshPhysicalMaterial({
    map: marblePBR.map,
    color: 0xe6ddd2,
    normalMap: marblePBR.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: marblePBR.roughnessMap,
    roughness: 1.0,
    metalness: 0.04,
    clearcoat: 0.68,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.05,
  });

  const bathWallMat = new THREE.MeshPhysicalMaterial({
    map: bathMarblePBR.map,
    color: 0xe8e0d5,
    normalMap: bathMarblePBR.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: bathMarblePBR.roughnessMap,
    roughness: 1.0,
    metalness: 0.04,
    clearcoat: 0.55,
    clearcoatRoughness: 0.16,
    envMapIntensity: 0.95,
  });

  // 5. BELGIAN LINEN DRAPES & DELICATE SHEER VOILE (Open framing clear black-mullion window!)
  const linenPBR = derivePBRMaps(linenImg, {
    maxDim: 512,
    normalStrength: 1.4,
    roughMin: 0.8,
    roughMax: 0.96,
    rx: 2.8,
    ry: 6.5,
    maxAniso,
  });

  const drapeCurtainMat = new THREE.MeshPhysicalMaterial({
    map: linenPBR.map,
    color: 0xddd1c0,
    normalMap: linenPBR.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.9,
    metalness: 0.0,
    sheen: 0.5,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(0xfff4e2),
    side: THREE.DoubleSide,
  });

  const sheerCurtainMat = new THREE.MeshPhysicalMaterial({
    map: linenPBR.map,
    color: 0xf4ecdf,
    roughness: 0.92,
    transparent: true,
    opacity: 0.32,
    sheen: 0.6,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0xfff8eb),
    side: THREE.DoubleSide,
  });

  // 6. SUNLIT GOLDEN-GREEN VILLA GARDEN BACKDROP (Crisp natural daylight without milky washout!)
  const gardenTex = new THREE.Texture(gardenImg);
  gardenTex.colorSpace = THREE.SRGBColorSpace;
  gardenTex.anisotropy = maxAniso;
  gardenTex.needsUpdate = true;
  const gardenMat = new THREE.MeshBasicMaterial({
    map: gardenTex,
    color: new THREE.Color(1.06, 1.04, 0.96),
    side: THREE.DoubleSide,
  });

  // 7. BRUSHED ANTIQUE GOLD & DEEP BRONZE-GOLD ARCHITECTURAL BRASS
  const brushC = makeCanvas(512, 512);
  {
    const ctx = brushC.getContext('2d');
    const r = mulberry32(771);
    ctx.fillStyle = '#3e3e3e';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y++) {
      const v = 42 + Math.floor(r() * 44);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, 512, 1);
    }
  }
  const brassRoughTex = finalizeTex(brushC, 4, 2, false, maxAniso);

  // Rich deep antique bronze-gold for the monumental Chandelier outer rim (high contrast on cream ceiling!)
  const chandelierBrassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd3964b,
    side: THREE.DoubleSide,
    roughnessMap: brassRoughTex,
    roughness: 0.92,
    metalness: 0.78,
    clearcoat: 0.28,
    clearcoatRoughness: 0.2,
    envMapIntensity: 1.65,
  });

  const chandelierInnerCavityMat = new THREE.MeshStandardMaterial({
    color: 0x472d12,
    roughness: 0.44,
    metalness: 0.84,
    envMapIntensity: 1.05,
  });

  const brushedBrassMat = new THREE.MeshPhysicalMaterial({
    color: 0xc29248,
    roughnessMap: brassRoughTex,
    roughness: 1.0,
    metalness: 0.94,
    clearcoat: 0.22,
    clearcoatRoughness: 0.22,
    envMapIntensity: 1.45,
  });

  const brightGoldBrassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9aa58,
    roughnessMap: brassRoughTex,
    roughness: 0.85,
    metalness: 0.96,
    clearcoat: 0.3,
    clearcoatRoughness: 0.21,
    envMapIntensity: 1.65,
  });

  // 8. CRYSTAL WAVE CHANDELIER (Sparkling Champagne-Gold Faceted Glass — NO White-Out!)
  // Uses vertex/instanceColor for natural warm champagne / honey / diamond prism variation!
  const crystalRodMat = new THREE.MeshPhysicalMaterial({
    color: 0xc29268,
    emissive: new THREE.Color(0xffc781),
    emissiveIntensity: 0.34,
    roughness: 0.04,
    metalness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    ior: 1.62,
    envMapIntensity: 2.5,
  });

  const crystalTipMat = new THREE.MeshStandardMaterial({
    color: 0xfff5e0,
    emissive: new THREE.Color(0xffd7a3),
    emissiveIntensity: 1.12,
    roughness: 0.04,
    metalness: 0.25,
    envMapIntensity: 2.9,
  });

  // Crisp HDR warm golden pinpoint micro-bulbs inside the chandelier (triggers delicate sparkle bloom!)
  const chandelierBulbMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.4, 1.7, 0.86),
  });

  const chandelierDiffuserMat = new THREE.MeshStandardMaterial({
    color: 0xd9a85c,
    emissive: new THREE.Color(0xf5a840),
    emissiveIntensity: 0.85,
    roughness: 0.45,
    metalness: 0.35,
  });

  // 9. FROSTED ALABASTER-CRYSTAL BEDSIDE PENDANT SHADE (Rich Warm Honey-Amber Glow!)
  const pendantGlassC = makeCanvas(512, 512);
  const pendantEmisC = makeCanvas(512, 512);
  {
    const ctx = pendantGlassC.getContext('2d');
    const ectx = pendantEmisC.getContext('2d');
    const r = mulberry32(991);

    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0.0, '#b57f42');
    g.addColorStop(0.18, '#e8b974');
    g.addColorStop(0.5, '#ffebd0');
    g.addColorStop(0.82, '#e8b974');
    g.addColorStop(1.0, '#ac763a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);

    const eg = ectx.createLinearGradient(0, 0, 0, 512);
    eg.addColorStop(0.0, '#5a3210');
    eg.addColorStop(0.2, '#e69b3e');
    eg.addColorStop(0.5, '#ffebb8');
    eg.addColorStop(0.8, '#e69b3e');
    eg.addColorStop(1.0, '#522c0d');
    ectx.fillStyle = eg;
    ectx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 1100; i++) {
      const px = r() * 512;
      const py = r() * 512;
      const rad = 2 + r() * 10;
      ctx.fillStyle = r() > 0.45 ? 'rgba(255,244,218,0.22)' : 'rgba(148,92,38,0.18)';
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
      ectx.fillStyle = r() > 0.42 ? 'rgba(255,235,180,0.26)' : 'rgba(110,60,20,0.18)';
      ectx.beginPath();
      ectx.arc(px, py, rad, 0, Math.PI * 2);
      ectx.fill();
    }
  }
  const pendantGlassMat = new THREE.MeshPhysicalMaterial({
    map: finalizeTex(pendantGlassC, 1, 1, true, maxAniso),
    emissive: new THREE.Color(0xffa438),
    emissiveMap: finalizeTex(pendantEmisC, 1, 1, true, maxAniso),
    emissiveIntensity: 1.92,
    roughness: 0.34,
    metalness: 0.04,
    clearcoat: 0.4,
    transparent: true,
    opacity: 0.96,
  });

  // 10. FINE VENETIAN PLASTER WALLS & CEILING (Calibrated Albedo — Never Clips to Pure White!)
  const plasterC = makeCanvas(512, 512);
  const plasterN = makeCanvas(512, 512);
  {
    const ctx = plasterC.getContext('2d');
    const nctx = plasterN.getContext('2d');
    const r = mulberry32(314);
    ctx.fillStyle = '#ddd0be';
    ctx.fillRect(0, 0, 512, 512);
    nctx.fillStyle = 'rgb(128,128,255)';
    nctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 130; i++) {
      const gx = r() * 512;
      const gy = r() * 512;
      const rad = 40 + r() * 90;
      const g = ctx.createRadialGradient(gx, gy, 4, gx, gy, rad);
      g.addColorStop(0, r() > 0.5 ? 'rgba(248,240,228,0.07)' : 'rgba(176,156,132,0.055)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 512);
    }
    for (let i = 0; i < 8000; i++) {
      const px = r() * 512;
      const py = r() * 512;
      const v = 120 + Math.floor(r() * 16);
      nctx.fillStyle = `rgb(${v},${128 + (128 - v)},252)`;
      nctx.fillRect(px, py, 2, 2);
    }
  }
  const wallPlasterMat = new THREE.MeshStandardMaterial({
    map: finalizeTex(plasterC, 1, 1, true, maxAniso),
    normalMap: finalizeTex(plasterN, 4, 3, false, maxAniso),
    normalScale: new THREE.Vector2(0.32, 0.32),
    color: 0xe6dac9,
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.5,
  });

  const warmTaupeTrimMat = new THREE.MeshStandardMaterial({
    color: 0xcab8a2,
    roughness: 0.72,
    metalness: 0.02,
    envMapIntensity: 0.6,
  });

  const ceilingPlasterMat = new THREE.MeshStandardMaterial({
    color: 0xe9dfd0,
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.45,
  });

  // Soft Additive Radial Light Glow Halo (for warm pendant wall grazing on fluted walnut!)
  const glowC = makeCanvas(256, 256);
  {
    const ctx = glowC.getContext('2d');
    const g = ctx.createRadialGradient(128, 128, 2, 128, 128, 126);
    g.addColorStop(0.0, 'rgba(255, 206, 128, 0.9)');
    g.addColorStop(0.3, 'rgba(255, 166, 72, 0.44)');
    g.addColorStop(0.65, 'rgba(255, 134, 42, 0.12)');
    g.addColorStop(1.0, 'rgba(255, 120, 30, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }
  const glowTex = new THREE.CanvasTexture(glowC);
  glowTex.colorSpace = THREE.SRGBColorSpace;

  const pendantHaloMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    color: 0xff9e34,
    transparent: true,
    opacity: 0.56,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Calibrated HDR Emissive Architectural Light Strips & Pin-Spots
  const warmCoveGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.45, 1.18, 0.78) });
  const downlightLensMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.8, 1.15) });
  const downlightBaffleMat = new THREE.MeshStandardMaterial({ color: 0x1a1510, roughness: 0.55, metalness: 0.4 });

  const darkBronzeFrame = new THREE.MeshStandardMaterial({
    color: 0x181411,
    roughness: 0.28,
    metalness: 0.82,
    envMapIntensity: 1.2,
  });

  const showerGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f9fc,
    roughness: 0.04,
    metalness: 0.04,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
  });

  const tintedWardrobeGlass = new THREE.MeshPhysicalMaterial({
    color: 0x453425,
    roughness: 0.08,
    metalness: 0.16,
    clearcoat: 0.9,
    transparent: true,
    opacity: 0.44,
    envMapIntensity: 1.3,
  });

  const mirrorMat = new THREE.MeshStandardMaterial({
    color: 0xe6e3dd,
    roughness: 0.025,
    metalness: 0.98,
    envMapIntensity: 1.4,
  });

  const ceramicWhite = new THREE.MeshPhysicalMaterial({
    color: 0xf5f1eb,
    roughness: 0.1,
    metalness: 0.02,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
  });

  // =========================================================================
  // LIVE DESIGN CONTROLS (Onyx Tone, Floor Finish, Circuit Power)
  // =========================================================================
  const onyxTones = {
    amber: { emissive: 0xffb356, intensity: 1.12 },
    champagne: { emissive: 0xffd088, intensity: 1.38 },
    sunset: { emissive: 0xeb641a, intensity: 1.88 },
  };
  let activeOnyxTone = 'amber';
  let onyxCircuitOn = true;
  let lastMoodBoost = 1.0;

  function setOnyxTone(key) {
    const t = onyxTones[key];
    if (!t) return;
    activeOnyxTone = key;
    onyxWaveMat.emissive.setHex(t.emissive);
    if (onyxCircuitOn) {
      onyxWaveMat.emissiveIntensity = t.intensity * lastMoodBoost;
    }
  }

  function setOnyxPower(on, moodBoost = 1.0) {
    onyxCircuitOn = on;
    lastMoodBoost = moodBoost;
    const t = onyxTones[activeOnyxTone];
    onyxWaveMat.emissiveIntensity = on ? t.intensity * moodBoost : 0.03;
  }

  function setChandelierEmissive(on, moodBoost = 1.0) {
    crystalRodMat.emissiveIntensity = on ? 0.14 * moodBoost : 0.01;
    crystalTipMat.emissiveIntensity = on ? 0.41 * moodBoost : 0.01;
    chandelierDiffuserMat.emissiveIntensity = on ? 0.55 * moodBoost : 0.03;
    if (on) chandelierBulbMat.color.setRGB(2.4 * moodBoost, 1.7 * moodBoost, 0.86 * moodBoost);
    else chandelierBulbMat.color.setHex(0x4a3d30);
  }

  function setPendantEmissive(on, moodBoost = 1.0) {
    pendantGlassMat.emissiveIntensity = on ? 1.48 * moodBoost : 0.03;
    pendantHaloMat.opacity = on ? Math.min(0.72, 0.56 * moodBoost) : 0.0;
  }

  function setCoveEmissive(on, moodBoost = 1.0) {
    if (on) {
      warmCoveGlow.color.setRGB(1.45 * moodBoost, 1.18 * moodBoost, 0.78 * moodBoost);
      downlightLensMat.color.setRGB(2.2 * moodBoost, 1.8 * moodBoost, 1.15 * moodBoost);
    } else {
      warmCoveGlow.color.setHex(0x50463b);
      downlightLensMat.color.setHex(0x322b24);
    }
  }

  function setWindowDaylight(daylightFactor) {
    const lift = 0.2 + daylightFactor * 0.86;
    gardenMat.color.setRGB(lift * 1.03, lift * 1.01, lift * 0.93);
  }

  function setFloorFinish(key) {
    if (key === 'oak') {
      bedroomFloorMat.map = oakPBR.map;
      bedroomFloorMat.color.setHex(0xdccbb8);
      bedroomFloorMat.normalMap = oakPBR.normalMap;
      bedroomFloorMat.normalScale.set(0.28, 0.28);
      bedroomFloorMat.roughnessMap = oakPBR.roughnessMap;
      bedroomFloorMat.clearcoat = 0.12;
      bedroomFloorMat.clearcoatRoughness = 0.5;
    } else if (key === 'herringbone') {
      bedroomFloorMat.map = herrPBR.map;
      bedroomFloorMat.color.setHex(0xffffff);
      bedroomFloorMat.normalMap = herrPBR.normalMap;
      bedroomFloorMat.normalScale.set(0.75, 0.75);
      bedroomFloorMat.roughnessMap = herrPBR.roughnessMap;
      bedroomFloorMat.clearcoat = 0.3;
      bedroomFloorMat.clearcoatRoughness = 0.32;
    } else if (key === 'marble') {
      bedroomFloorMat.map = marblePBR.map;
      bedroomFloorMat.color.setHex(0xe6ddd2);
      bedroomFloorMat.normalMap = marblePBR.normalMap;
      bedroomFloorMat.normalScale.set(0.35, 0.35);
      bedroomFloorMat.roughnessMap = marblePBR.roughnessMap;
      bedroomFloorMat.clearcoat = 0.68;
      bedroomFloorMat.clearcoatRoughness = 0.14;
    }
    bedroomFloorMat.needsUpdate = true;
  }

  return {
    onyxWaveMat,
    darkWalnutMat,
    carvedWalnutMat,
    bedroomFloorMat,
    marbleFloorMat,
    wallPlasterMat,
    warmTaupeTrimMat,
    ceilingPlasterMat,
    wardrobeWoodMat,
    chandelierBrassMat,
    chandelierInnerCavityMat,
    brushedBrassMat,
    brightGoldBrassMat,
    crystalRodMat,
    crystalTipMat,
    chandelierBulbMat,
    chandelierDiffuserMat,
    pendantGlassMat,
    pendantHaloMat,
    warmCoveGlow,
    downlightLensMat,
    downlightBaffleMat,
    darkBronzeFrame,
    showerGlassMat,
    tintedWardrobeGlass,
    mirrorMat,
    ceramicWhite,
    bathWallMat,
    sheerCurtainMat,
    drapeCurtainMat,
    gardenMat,
    setOnyxTone,
    setOnyxPower,
    setChandelierEmissive,
    setPendantEmissive,
    setCoveEmissive,
    setWindowDaylight,
    setFloorFinish,
  };
}
