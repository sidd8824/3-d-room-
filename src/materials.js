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
    invertRough = true, // darker crevices = rougher, brighter ridges = smoother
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

  // Luminance height buffer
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

      // 3x3 Sobel normal derivation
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

      // Physically plausible micro-roughness map
      const hVal = invertRough ? 1 - lum[i] : lum[i];
      const rv = Math.round((roughMin + hVal * (roughMax - roughMin)) * 255);
      rImg.data[p] = rv;
      rImg.data[p + 1] = rv;
      rImg.data[p + 2] = rv;
      rImg.data[p + 3] = 255;

      // Dedicated HDR Onyx Wave Backlight Emissive Extractor:
      // Isolates the glowing golden-amber translucent veins & soft warm glow halo around them!
      if (eImg) {
        const cr = src[p] / 255;
        const cg = src[p + 1] / 255;
        const cb = src[p + 2] / 255;
        // Warm golden luminance emphasizes bright honey/amber veins over darker caramel stone
        const warmLum = cr * 0.58 + cg * 0.34 + cb * 0.08;
        const warmth = Math.max(0, cr - cb * 0.85);
        // Bright glowing fissure core (above 0.70) + soft translucent stone transmission
        const core = Math.pow(Math.max(0, (warmLum - 0.54) / 0.46), 1.9);
        const halo = Math.pow(Math.max(0, (warmLum - 0.34) / 0.66), 2.2) * (0.45 + warmth * 0.9);
        const eR = Math.min(255, Math.round((core * 1.15 + halo * 0.52) * 255));
        const eG = Math.min(255, Math.round((core * 0.88 + halo * 0.31) * 255));
        const eB = Math.min(255, Math.round((core * 0.44 + halo * 0.09) * 255));
        eImg.data[p] = eR;
        eImg.data[p + 1] = eG;
        eImg.data[p + 2] = eB;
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
  // Load all 7 bespoke photorealistic architectural textures in parallel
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

  // 1. HERO BACKLIT "ONYX WAVE" FEATURE WALL (Photorealistic Albedo + Derived HDR Emissive + Normal + Roughness)
  const onyxPBR = derivePBRMaps(onyxImg, {
    maxDim: 768,
    normalStrength: 1.5,
    roughMin: 0.1,
    roughMax: 0.28,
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
    normalMap: onyxPBR.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: onyxPBR.roughnessMap,
    roughness: 1.0,
    metalness: 0.03,
    clearcoat: 0.85,
    clearcoatRoughness: 0.11,
    emissive: new THREE.Color(0xffb85c),
    emissiveMap: onyxPBR.emissiveMap,
    emissiveIntensity: 1.48,
    envMapIntensity: 1.25,
  });

  // 2. RICH DARK WALNUT VENEER (Fluted 3D Reeds, Doors, Built-in Wardrobes)
  const walnutPBR = derivePBRMaps(walnutImg, {
    maxDim: 512,
    normalStrength: 1.8,
    roughMin: 0.28,
    roughMax: 0.48,
    rx: 1,
    ry: 2,
    maxAniso,
  });
  const darkWalnutMat = new THREE.MeshPhysicalMaterial({
    map: walnutPBR.map,
    normalMap: walnutPBR.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: walnutPBR.roughnessMap,
    roughness: 1.0,
    metalness: 0.04,
    clearcoat: 0.24,
    clearcoatRoughness: 0.36,
    color: 0xdccbc0,
    envMapIntensity: 1.0,
  });

  const wardrobeWoodMat = new THREE.MeshPhysicalMaterial({
    map: walnutPBR.map,
    normalMap: walnutPBR.normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughnessMap: walnutPBR.roughnessMap,
    roughness: 1.0,
    metalness: 0.05,
    clearcoat: 0.28,
    clearcoatRoughness: 0.32,
    color: 0xeddcd0,
    envMapIntensity: 1.05,
  });

  // 3. ORNATE CARVED WALNUT VERTICAL RELIEF COLUMNS (Strong Real Relief Normal Map!)
  const carvedPBR = derivePBRMaps(carvedImg, {
    maxDim: 640,
    normalStrength: 3.4,
    roughMin: 0.3,
    roughMax: 0.62,
    rx: 1,
    ry: 2.6,
    maxAniso,
  });
  const carvedWalnutMat = new THREE.MeshStandardMaterial({
    map: carvedPBR.map,
    normalMap: carvedPBR.normalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: carvedPBR.roughnessMap,
    roughness: 1.0,
    metalness: 0.05,
    color: 0xdac8ba,
    envMapIntensity: 0.95,
  });

  // 4. EUROPEAN WARM HONEY-OAK WIDE-PLANK FLOORING + WALNUT HERRINGBONE + CALACATTA MARBLE
  const oakPBR = derivePBRMaps(oakImg, {
    maxDim: 640,
    normalStrength: 1.7,
    roughMin: 0.26,
    roughMax: 0.46,
    rx: 2.2,
    ry: 3.0,
    maxAniso,
  });

  // Derived darker walnut herringbone variation canvas for the floor switcher
  const herrC = makeCanvas(1024, 1024);
  {
    const ctx = herrC.getContext('2d');
    const r = mulberry32(519);
    ctx.fillStyle = '#735035';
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
        ctx.fillStyle = `rgb(${(122 + v) | 0},${(86 + v * 0.8) | 0},${(56 + v * 0.65) | 0})`;
        ctx.beginPath();
        const slope = col % 2 === 0 ? rh * 0.48 : -rh * 0.48;
        ctx.moveTo(x, y);
        ctx.lineTo(x + cw, y + slope);
        ctx.lineTo(x + cw, y + rh + slope);
        ctx.lineTo(x, y + rh);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(32,18,8,0.36)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }
  const herrPBR = derivePBRMaps(herrC, {
    maxDim: 512,
    normalStrength: 1.9,
    roughMin: 0.24,
    roughMax: 0.44,
    rx: 2.4,
    ry: 3.0,
    maxAniso,
  });

  const marblePBR = derivePBRMaps(marbleImg, {
    maxDim: 640,
    normalStrength: 0.85,
    roughMin: 0.1,
    roughMax: 0.22,
    rx: 2.2,
    ry: 2.8,
    maxAniso,
  });

  const bathMarblePBR = derivePBRMaps(marbleImg, {
    maxDim: 640,
    normalStrength: 0.85,
    roughMin: 0.12,
    roughMax: 0.24,
    rx: 1.8,
    ry: 1.4,
    maxAniso,
  });

  const bedroomFloorMat = new THREE.MeshPhysicalMaterial({
    map: oakPBR.map,
    normalMap: oakPBR.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: oakPBR.roughnessMap,
    roughness: 1.0,
    metalness: 0.03,
    clearcoat: 0.28,
    clearcoatRoughness: 0.34,
    envMapIntensity: 1.1,
  });

  const marbleFloorMat = new THREE.MeshPhysicalMaterial({
    map: marblePBR.map,
    normalMap: marblePBR.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: marblePBR.roughnessMap,
    roughness: 1.0,
    metalness: 0.04,
    clearcoat: 0.72,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.25,
  });

  const bathWallMat = new THREE.MeshPhysicalMaterial({
    map: bathMarblePBR.map,
    normalMap: bathMarblePBR.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: bathMarblePBR.roughnessMap,
    roughness: 1.0,
    metalness: 0.04,
    clearcoat: 0.6,
    clearcoatRoughness: 0.15,
    envMapIntensity: 1.15,
  });

  // 5. BELGIAN LINEN DRAPES & TRANSLUCENT SHEER VOILE (with Physical Fabric Sheen!)
  const linenPBR = derivePBRMaps(linenImg, {
    maxDim: 512,
    normalStrength: 1.4,
    roughMin: 0.78,
    roughMax: 0.96,
    rx: 2.8,
    ry: 6.5,
    maxAniso,
  });

  const drapeCurtainMat = new THREE.MeshPhysicalMaterial({
    map: linenPBR.map,
    normalMap: linenPBR.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.88,
    metalness: 0.0,
    sheen: 0.58,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(0xfff4e4),
    side: THREE.DoubleSide,
  });

  const sheerCurtainMat = new THREE.MeshPhysicalMaterial({
    map: linenPBR.map,
    color: 0xfff8ee,
    emissive: new THREE.Color(0xffefcf),
    emissiveIntensity: 0.16, // Subsurface sunlit daylight glow passing through sheer voile!
    roughness: 0.9,
    transparent: true,
    opacity: 0.54,
    sheen: 0.75,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color(0xffffff),
    side: THREE.DoubleSide,
  });

  // 6. SUNLIT GOLDEN-GREEN VILLA GARDEN BACKDROP (HDR Daylight Lift for natural window bloom!)
  const gardenTex = new THREE.Texture(gardenImg);
  gardenTex.colorSpace = THREE.SRGBColorSpace;
  gardenTex.anisotropy = maxAniso;
  gardenTex.needsUpdate = true;
  const gardenMat = new THREE.MeshBasicMaterial({
    map: gardenTex,
    color: new THREE.Color(1.28, 1.24, 1.14), // Subtle HDR sunlit window brilliance!
    side: THREE.DoubleSide,
  });

  // 7. BRUSHED ANTIQUE GOLD / ARCHITECTURAL BRASS (Micro-brushed anisotropic roughness!)
  const brushC = makeCanvas(512, 512);
  {
    const ctx = brushC.getContext('2d');
    const r = mulberry32(771);
    ctx.fillStyle = '#424242';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y++) {
      const v = 46 + Math.floor(r() * 44);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, 512, 1);
    }
  }
  const brassRoughTex = finalizeTex(brushC, 4, 2, false, maxAniso);

  const brushedBrassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd0a254,
    roughnessMap: brassRoughTex,
    roughness: 1.0,
    metalness: 0.94,
    clearcoat: 0.25,
    clearcoatRoughness: 0.2,
    envMapIntensity: 1.65,
  });

  const brightGoldBrassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe8bc6c,
    roughnessMap: brassRoughTex,
    roughness: 0.85,
    metalness: 0.96,
    clearcoat: 0.35,
    clearcoatRoughness: 0.15,
    envMapIntensity: 1.85,
  });

  // 8. CRYSTAL WAVE CHANDELIER MATERIALS (HDR Sparkling Crystal + Internal Warm Filaments)
  const crystalRodMat = new THREE.MeshPhysicalMaterial({
    color: 0xfffaf0,
    emissive: new THREE.Color(0xffcd78),
    emissiveIntensity: 0.62,
    roughness: 0.04,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.86,
    ior: 1.62,
    envMapIntensity: 2.3,
  });

  const crystalTipMat = new THREE.MeshStandardMaterial({
    color: 0xfffdf6,
    emissive: new THREE.Color(0xffe09c),
    emissiveIntensity: 1.55, // Triggers subtle jewel-like HDR bloom on crystal tips!
    roughness: 0.04,
    metalness: 0.25,
    envMapIntensity: 2.4,
  });

  // HDR values > 1.0 trigger realistic soft UnrealBloom sparkle inside chandelier canopy!
  const chandelierBulbMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.4, 2.0, 1.35),
  });

  const chandelierDiffuserMat = new THREE.MeshStandardMaterial({
    color: 0xffe8b8,
    emissive: new THREE.Color(0xffc96e),
    emissiveIntensity: 1.75,
    roughness: 0.35,
  });

  // 9. FROSTED ALABASTER-CRYSTAL BEDSIDE PENDANT SHADE (Rich Mottled HDR Glow)
  const pendantGlassC = makeCanvas(512, 512);
  const pendantEmisC = makeCanvas(512, 512);
  {
    const ctx = pendantGlassC.getContext('2d');
    const ectx = pendantEmisC.getContext('2d');
    const r = mulberry32(991);

    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0.0, '#cfa670');
    g.addColorStop(0.16, '#f6dfb2');
    g.addColorStop(0.5, '#fff6e0');
    g.addColorStop(0.84, '#f6dfb2');
    g.addColorStop(1.0, '#c89e68');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);

    const eg = ectx.createLinearGradient(0, 0, 0, 512);
    eg.addColorStop(0.0, '#623c18');
    eg.addColorStop(0.18, '#e8ae58');
    eg.addColorStop(0.5, '#fff5d8');
    eg.addColorStop(0.82, '#e8ae58');
    eg.addColorStop(1.0, '#5a3614');
    ectx.fillStyle = eg;
    ectx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 950; i++) {
      const px = r() * 512;
      const py = r() * 512;
      const rad = 2 + r() * 11;
      ctx.fillStyle = r() > 0.45 ? 'rgba(255,252,244,0.22)' : 'rgba(176,124,64,0.14)';
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
      ectx.fillStyle = r() > 0.42 ? 'rgba(255,246,216,0.26)' : 'rgba(130,82,34,0.15)';
      ectx.beginPath();
      ectx.arc(px, py, rad, 0, Math.PI * 2);
      ectx.fill();
    }
  }
  const pendantGlassMat = new THREE.MeshPhysicalMaterial({
    map: finalizeTex(pendantGlassC, 1, 1, true, maxAniso),
    emissive: new THREE.Color(0xffcc78),
    emissiveMap: finalizeTex(pendantEmisC, 1, 1, true, maxAniso),
    emissiveIntensity: 1.78, // Smooth warm HDR glow through frosted alabaster-crystal!
    roughness: 0.3,
    metalness: 0.04,
    clearcoat: 0.45,
    transparent: true,
    opacity: 0.95,
  });

  // 10. FINE VENETIAN PLASTER WALLS & CEILING + SOFT ARCHITECTURAL AO + VOLUMETRIC GLOWS
  const plasterC = makeCanvas(512, 512);
  const plasterN = makeCanvas(512, 512);
  {
    const ctx = plasterC.getContext('2d');
    const nctx = plasterN.getContext('2d');
    const r = mulberry32(314);
    ctx.fillStyle = '#efe5d6';
    ctx.fillRect(0, 0, 512, 512);
    nctx.fillStyle = 'rgb(128,128,255)';
    nctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 120; i++) {
      const gx = r() * 512;
      const gy = r() * 512;
      const rad = 40 + r() * 90;
      const g = ctx.createRadialGradient(gx, gy, 4, gx, gy, rad);
      g.addColorStop(0, r() > 0.5 ? 'rgba(255,250,242,0.14)' : 'rgba(194,174,148,0.11)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 512);
    }
    // Fine plaster micro-grain
    for (let i = 0; i < 8000; i++) {
      const px = r() * 512;
      const py = r() * 512;
      const v = 120 + Math.floor(r() * 16);
      nctx.fillStyle = `rgb(${v},${128 + (128 - v)},252)`;
      nctx.fillRect(px, py, 2, 2);
    }
  }
  const wallPlasterMat = new THREE.MeshStandardMaterial({
    map: finalizeTex(plasterC, 3, 2, true, maxAniso),
    normalMap: finalizeTex(plasterN, 4, 3, false, maxAniso),
    normalScale: new THREE.Vector2(0.28, 0.28),
    color: 0xf4eadc,
    roughness: 0.84,
    metalness: 0.01,
    envMapIntensity: 0.72,
  });

  const warmTaupeTrimMat = new THREE.MeshStandardMaterial({
    color: 0xdccbb4,
    roughness: 0.68,
    metalness: 0.03,
    envMapIntensity: 0.8,
  });

  const ceilingPlasterMat = new THREE.MeshStandardMaterial({
    color: 0xf6efe3,
    roughness: 0.88,
    envMapIntensity: 0.7,
  });

  // Soft Architectural Corner AO Strip
  const aoC = makeCanvas(64, 128);
  {
    const ctx = aoC.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0.0, 'rgba(26, 16, 8, 0.42)');
    g.addColorStop(0.32, 'rgba(26, 16, 8, 0.16)');
    g.addColorStop(0.7, 'rgba(26, 16, 8, 0.04)');
    g.addColorStop(1.0, 'rgba(26, 16, 8, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 128);
  }
  const aoStripMat = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(aoC),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Soft Additive Radial Light Glow Halo (for pendant wall grazing, chandelier aura & window glow!)
  const glowC = makeCanvas(256, 256);
  {
    const ctx = glowC.getContext('2d');
    const g = ctx.createRadialGradient(128, 128, 2, 128, 128, 126);
    g.addColorStop(0.0, 'rgba(255, 224, 162, 0.95)');
    g.addColorStop(0.28, 'rgba(255, 188, 96, 0.48)');
    g.addColorStop(0.65, 'rgba(255, 154, 58, 0.12)');
    g.addColorStop(1.0, 'rgba(255, 140, 40, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }
  const glowTex = new THREE.CanvasTexture(glowC);
  glowTex.colorSpace = THREE.SRGBColorSpace;

  const pendantHaloMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    color: 0xffc872,
    transparent: true,
    opacity: 0.44,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const sunbeamHaloMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    color: 0xfff0cc,
    transparent: true,
    opacity: 0.18,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // HDR Emissive Architectural Light Strips & Spots
  const warmCoveGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.75, 1.48, 1.05) });
  const onyxEdgeGlowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.1, 1.38, 0.56) });
  const downlightLensMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.05, 1.45) });
  const downlightBaffleMat = new THREE.MeshStandardMaterial({ color: 0x1e1914, roughness: 0.55, metalness: 0.4 });

  const darkBronzeFrame = new THREE.MeshStandardMaterial({
    color: 0x1e1915,
    roughness: 0.3,
    metalness: 0.8,
    envMapIntensity: 1.3,
  });

  const showerGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xf0f7fc,
    roughness: 0.05,
    metalness: 0.05,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  });

  const tintedWardrobeGlass = new THREE.MeshPhysicalMaterial({
    color: 0x4e3c2c,
    roughness: 0.08,
    metalness: 0.16,
    clearcoat: 0.9,
    transparent: true,
    opacity: 0.42,
    envMapIntensity: 1.4,
  });

  const mirrorMat = new THREE.MeshStandardMaterial({
    color: 0xebe8e2,
    roughness: 0.025,
    metalness: 0.98,
    envMapIntensity: 1.5,
  });

  const ceramicWhite = new THREE.MeshPhysicalMaterial({
    color: 0xfbf8f3,
    roughness: 0.1,
    metalness: 0.02,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
  });

  // =========================================================================
  // LIVE DESIGN CONTROLS (Onyx Backlight Tone, Floor Finish, Circuit Power)
  // =========================================================================
  const onyxTones = {
    amber: { emissive: 0xffb85c, edge: [2.1, 1.38, 0.56], intensity: 1.48 },
    champagne: { emissive: 0xffe2aa, edge: [1.9, 1.62, 1.08], intensity: 1.25 },
    sunset: { emissive: 0xf27928, edge: [2.2, 1.05, 0.34], intensity: 1.62 },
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
      onyxEdgeGlowMat.color.setRGB(...t.edge);
    }
  }

  function setOnyxPower(on, moodBoost = 1.0) {
    onyxCircuitOn = on;
    lastMoodBoost = moodBoost;
    const t = onyxTones[activeOnyxTone];
    onyxWaveMat.emissiveIntensity = on ? t.intensity * moodBoost : 0.04;
    if (on) onyxEdgeGlowMat.color.setRGB(t.edge[0] * moodBoost, t.edge[1] * moodBoost, t.edge[2] * moodBoost);
    else onyxEdgeGlowMat.color.setHex(0x4c3d2e);
  }

  function setChandelierEmissive(on, moodBoost = 1.0) {
    crystalRodMat.emissiveIntensity = on ? 0.62 * moodBoost : 0.02;
    crystalTipMat.emissiveIntensity = on ? 1.55 * moodBoost : 0.02;
    chandelierDiffuserMat.emissiveIntensity = on ? 1.75 * moodBoost : 0.04;
    if (on) chandelierBulbMat.color.setRGB(2.4 * moodBoost, 2.0 * moodBoost, 1.35 * moodBoost);
    else chandelierBulbMat.color.setHex(0x5a4c3e);
  }

  function setPendantEmissive(on, moodBoost = 1.0) {
    pendantGlassMat.emissiveIntensity = on ? 1.78 * moodBoost : 0.04;
    pendantHaloMat.opacity = on ? Math.min(0.62, 0.44 * moodBoost) : 0.0;
  }

  function setCoveEmissive(on, moodBoost = 1.0) {
    if (on) {
      warmCoveGlow.color.setRGB(1.75 * moodBoost, 1.48 * moodBoost, 1.05 * moodBoost);
      downlightLensMat.color.setRGB(2.4 * moodBoost, 2.05 * moodBoost, 1.45 * moodBoost);
    } else {
      warmCoveGlow.color.setHex(0x5c5246);
      downlightLensMat.color.setHex(0x3a322a);
    }
  }

  function setWindowDaylight(daylightFactor) {
    // Adjust exterior sunlit garden brightness, sheer glow & sunbeam haze by time of day
    const lift = 0.25 + daylightFactor * 1.03;
    gardenMat.color.setRGB(lift * 1.02, lift * 0.99, lift * 0.91);
    sheerCurtainMat.emissiveIntensity = 0.02 + daylightFactor * 0.18;
    sunbeamHaloMat.opacity = daylightFactor * 0.18;
  }

  function setFloorFinish(key) {
    if (key === 'oak') {
      bedroomFloorMat.map = oakPBR.map;
      bedroomFloorMat.normalMap = oakPBR.normalMap;
      bedroomFloorMat.normalScale.set(0.65, 0.65);
      bedroomFloorMat.roughnessMap = oakPBR.roughnessMap;
      bedroomFloorMat.clearcoat = 0.28;
      bedroomFloorMat.clearcoatRoughness = 0.34;
    } else if (key === 'herringbone') {
      bedroomFloorMat.map = herrPBR.map;
      bedroomFloorMat.normalMap = herrPBR.normalMap;
      bedroomFloorMat.normalScale.set(0.75, 0.75);
      bedroomFloorMat.roughnessMap = herrPBR.roughnessMap;
      bedroomFloorMat.clearcoat = 0.34;
      bedroomFloorMat.clearcoatRoughness = 0.3;
    } else if (key === 'marble') {
      bedroomFloorMat.map = marblePBR.map;
      bedroomFloorMat.normalMap = marblePBR.normalMap;
      bedroomFloorMat.normalScale.set(0.35, 0.35);
      bedroomFloorMat.roughnessMap = marblePBR.roughnessMap;
      bedroomFloorMat.clearcoat = 0.72;
      bedroomFloorMat.clearcoatRoughness = 0.12;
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
    brushedBrassMat,
    brightGoldBrassMat,
    crystalRodMat,
    crystalTipMat,
    chandelierBulbMat,
    chandelierDiffuserMat,
    pendantGlassMat,
    pendantHaloMat,
    sunbeamHaloMat,
    warmCoveGlow,
    onyxEdgeGlowMat,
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
    aoStripMat,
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
