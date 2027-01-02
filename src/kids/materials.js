import { travertine } from './travertine.js';
import * as THREE from 'three';
import { loader } from '../textureLoader.js';
import { oak as oakPBR, veneer as walnutPBR, boucle as bouclePBR, linen as linenPBR, wool as woolPBR, cotton as cottonPBR } from '../scans.js';
import { plaster } from '../finishes.js';
import walnutPhotoUrl from '../textures/walnut-wood.jpg';
import radialColUrl from '../textures/radial-parquet-albedo.jpg';
import radialNrmUrl from '../textures/radial-parquet-normal.jpg';
import radialRghUrl from '../textures/radial-parquet-rough.jpg';
import kidsMarbleUrl from './assets/kids-marble.jpg';
import kidsOakColUrl from './assets/kids-oak-albedo.jpg';
import kidsOakNrmUrl from './assets/kids-oak-normal.jpg';
import kidsOakRghUrl from './assets/kids-oak-rough.jpg';
import cityViewUrl from './assets/city-garden-view.jpg';
import kidsRugUrl from './assets/kids-rug.jpg';
import kidsRugNrmUrl from './assets/kids-rug-normal.jpg';
import kidsScreenArtUrl from './assets/kids-screen-art.jpg';
import wallGlowUrl from './assets/kids-wall-glow.jpg';
import wallAoUrl from './assets/kids-wall-ao.jpg';
import ceilCoveUrl from './assets/kids-ceiling-cove.jpg';
import ceilAoUrl from './assets/kids-ceiling-ao.jpg';
import floorBounceUrl from './assets/kids-floor-bounce.jpg';
import floorAoUrl from './assets/kids-floor-ao.jpg';
import southBounceUrl from './assets/kids-south-bounce.jpg';

function repeatTex(tex, rx, ry, srgb = false, aniso = 8) {
  const t = tex.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}

// Smooth, low-contrast roughness map derived once from marble albedo luminance:
// pure calcite stays sleeker while mineral veins read subtly more matte/honed.
function buildMarbleRoughnessMap(sourceTex, minRough, maxRough, aniso) {
  try {
    const img = sourceTex?.image;
    if (!img || !img.width || !img.height) return null;
    const small = 64;
    const size = 256;
    const tmp = document.createElement('canvas');
    tmp.width = tmp.height = small;
    const tctx = tmp.getContext('2d', { willReadFrequently: true });
    if (!tctx) return null;
    tctx.drawImage(img, 0, 0, small, small);

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    // Band-limit veins via smooth 64->256 upscale to prevent grazing shimmer.
    ctx.drawImage(tmp, 0, 0, size, size);

    const imgData = ctx.getImageData(0, 0, size, size);
    const d = imgData.data;
    let maxLuma = 0;
    for (let i = 0; i < d.length; i += 4) {
      const l = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
      if (l > maxLuma) maxLuma = l;
    }
    const hi = Math.max(0.75, maxLuma * 0.98);
    const span = maxRough - minRough;
    for (let i = 0; i < d.length; i += 4) {
      const luma = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
      const vein = Math.min(1, Math.max(0, (hi - luma) / 0.38));
      const r = Math.round((minRough + vein * vein * span) * 255);
      d[i] = d[i + 1] = d[i + 2] = r;
      d[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1.0, 1.0);
    tex.colorSpace = THREE.NoColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = Math.min(8, aniso);
    tex.needsUpdate = true;
    return tex;
  } catch {
    return null;
  }
}

export async function createKidsMaterials(maxAniso = 8) {
  const [
    marbleRaw,
    kidsOakColRaw,
    kidsOakNrmRaw,
    kidsOakRghRaw,
    radialColRaw,
    radialNrmRaw,
    radialRghRaw,
    cityTex,
    rugTex,
    rugNrmTex,
    screenArtTex,
    wallGlowMap,
    wallAoMap,
    ceilCoveMap,
    ceilAoMap,
    floorBounceMap,
    floorAoMap,
    southBounceMap,
    walnutPhotoRaw,
  ] = await Promise.all([
    loader.loadAsync(kidsMarbleUrl),
    loader.loadAsync(kidsOakColUrl),
    loader.loadAsync(kidsOakNrmUrl),
    loader.loadAsync(kidsOakRghUrl),
    loader.loadAsync(radialColUrl),
    loader.loadAsync(radialNrmUrl),
    loader.loadAsync(radialRghUrl),
    loader.loadAsync(cityViewUrl),
    loader.loadAsync(kidsRugUrl),
    loader.loadAsync(kidsRugNrmUrl),
    loader.loadAsync(kidsScreenArtUrl),
    loader.loadAsync(wallGlowUrl),
    loader.loadAsync(wallAoUrl),
    loader.loadAsync(ceilCoveUrl),
    loader.loadAsync(ceilAoUrl),
    loader.loadAsync(floorBounceUrl),
    loader.loadAsync(floorAoUrl),
    loader.loadAsync(southBounceUrl),
    loader.loadAsync(walnutPhotoUrl),
  ]);

  // Blender glTF exports top-left UV1 coordinates for wall & ceiling bakes
  for (const b of [wallGlowMap, wallAoMap, ceilCoveMap, ceilAoMap]) {
    b.flipY = false;
    b.channel = 1;
    b.anisotropy = 4;
  }
  wallGlowMap.colorSpace = ceilCoveMap.colorSpace = THREE.SRGBColorSpace;

  // Full-suite planar GI maps use Three.js bottom-left UV1 (flipY = true)
  for (const g of [floorBounceMap, floorAoMap, southBounceMap]) {
    g.flipY = true;
    g.channel = 1;
    g.anisotropy = 4;
  }
  floorBounceMap.colorSpace = southBounceMap.colorSpace = THREE.SRGBColorSpace;

  cityTex.colorSpace = THREE.SRGBColorSpace;
  rugTex.colorSpace = THREE.SRGBColorSpace;
  rugTex.anisotropy = rugNrmTex.anisotropy = maxAniso;
  screenArtTex.colorSpace = THREE.SRGBColorSpace;
  marbleRaw.colorSpace = THREE.SRGBColorSpace;
  kidsOakColRaw.colorSpace = THREE.SRGBColorSpace;
  radialColRaw.colorSpace = THREE.SRGBColorSpace;

  // Crisp cool alabaster-white Statuario/Calacatta marble with smooth vein-driven roughness
  const marbleMap = repeatTex(marbleRaw, 1.0, 1.0, true, maxAniso);
  const marbleWallRgh = buildMarbleRoughnessMap(marbleRaw, 0.30, 0.46, maxAniso);
  const marblePolishRgh = buildMarbleRoughnessMap(marbleRaw, 0.17, 0.31, maxAniso);

  // Pale honey-blond wide-plank European oak flooring (wide planks running North-South)
  // Ten boards and two lengths per tile give 21 cm by 1.52 m planks.
  const blondOakCol = repeatTex(kidsOakColRaw, 2.1, 2.0, true, maxAniso);
  const blondOakNrm = repeatTex(kidsOakNrmRaw, 2.1, 2.0, false, maxAniso);
  const blondOakRgh = repeatTex(kidsOakRghRaw, 2.1, 2.0, false, maxAniso);

  // Continuous veneer scan keeps flooring joints out of the ceiling.
  const ceilOakCol = repeatTex(oakPBR.map, 1.1, 1.1, true, maxAniso);
  const ceilOakNrm = repeatTex(oakPBR.normalMap, 1.1, 1.1, false, maxAniso);
  const ceilOakRgh = repeatTex(oakPBR.roughnessMap, 1.1, 1.1, false, maxAniso);

  // Straight-grain quarter-sawn European dark walnut photo texture
  walnutPhotoRaw.colorSpace = THREE.SRGBColorSpace;
  const walnutCol = repeatTex(walnutPhotoRaw, 1.0, 1.0, true, maxAniso);
  const walnutNrm = repeatTex(walnutPBR.normalMap, 1.8, 1.8, false, maxAniso);
  const walnutRgh = repeatTex(walnutPBR.roughnessMap, 1.8, 1.8, false, maxAniso);

  const parquetCol = repeatTex(radialColRaw, 2.4, 3.9, true, maxAniso);
  const parquetNrm = repeatTex(radialNrmRaw, 2.4, 3.9, false, maxAniso);
  const parquetRgh = repeatTex(radialRghRaw, 2.4, 3.9, false, maxAniso);

  // Fine tactile textile normal/roughness scans (matching Master Bedroom's photographic upholstery!)
  // The furniture export uses metre-scale UVs. Keep the loop pattern visible
  // without introducing a second, mismatched scale in the normal map.
  const boucleCol = repeatTex(cottonPBR.map, 5, 5, true, maxAniso);
  const boucleNrmFine = repeatTex(bouclePBR.normalMap, 5, 5, false, maxAniso);
  const boucleRghFine = repeatTex(bouclePBR.roughnessMap, 5, 5, false, maxAniso);
  const cottonCol = repeatTex(cottonPBR.map, 3.5, 3.5, true, maxAniso);
  const cottonNrm = repeatTex(cottonPBR.normalMap, 3.5, 3.5, false, maxAniso);
  const cottonRgh = repeatTex(cottonPBR.roughnessMap, 3.5, 3.5, false, maxAniso);
  const woolCol = repeatTex(woolPBR.map, 5.0, 2.2, true, maxAniso);
  const woolNrm = repeatTex(woolPBR.normalMap, 5.0, 2.2, false, maxAniso);
  const woolRgh = repeatTex(woolPBR.roughnessMap, 5.0, 2.2, false, maxAniso);
  const linenCol = repeatTex(linenPBR.map, 3.2, 3.2, true, maxAniso);
  const linenNrm = repeatTex(linenPBR.normalMap, 3.2, 3.2, false, maxAniso);
  const linenRgh = repeatTex(linenPBR.roughnessMap, 3.2, 3.2, false, maxAniso);

  // Floor & rugs use exact 14'7"x20'0" procedural contact AO from floorDetail.js + live N8AO
  // Subtle oiled clearcoat lets grazing morning/golden light trace planks naturally.
  const floorMat = new THREE.MeshPhysicalMaterial({
    map: blondOakCol,
    normalMap: blondOakNrm,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughnessMap: blondOakRgh,
    roughness: 0.90,
    metalness: 0.0,
    color: 0xf7ebda,
    ior: 1.50,
    specularIntensity: 0.62,
    clearcoat: 0.12,
    clearcoatRoughness: 0.42,
    envMapIntensity: 0.78,
  });

  // 2. HERO SCULPTED TOPOGRAPHIC CONTOUR WALL (Rich warm architectural relief contrast + golden LED glow)
  let limestone;
  const chalk = repeatTex(plaster.map, 2, 2, true, maxAniso);
  const chalkNormal = repeatTex(plaster.normalMap, 2, 2, false, maxAniso);
  const chalkRoughness = repeatTex(plaster.roughnessMap, 2, 2, false, maxAniso);
  const contourWallMat = new THREE.MeshStandardMaterial({
    color: 0xf3e1c8,
    map: chalk,
    roughnessMap: chalkRoughness,
    normalMap: chalkNormal,
    normalScale: new THREE.Vector2(0.21, 0.21),
    roughness: 0.82,
    metalness: 0.0,
    aoMap: wallAoMap,
    aoMapIntensity: 1.25,
    emissive: new THREE.Color(0xffbe66),
    emissiveMap: wallGlowMap,
    emissiveIntensity: 0.92,
    envMapIntensity: 0.34,
    side: THREE.DoubleSide,
  });

  // Continuous CNC-carved lower plaster topographic ripple terrain
  const lowerRippleMat = new THREE.MeshStandardMaterial({
    color: 0xfff9ef,
    map: chalk,
    roughnessMap: chalkRoughness,
    normalMap: chalkNormal,
    normalScale: new THREE.Vector2(0.17, 0.17),
    roughness: 0.86,
    metalness: 0.0,
    aoMap: wallAoMap,
    aoMapIntensity: 1.15,
    emissive: new THREE.Color(0xffc672),
    emissiveMap: wallGlowMap,
    emissiveIntensity: 0.72,
    envMapIntensity: 0.32,
    side: THREE.DoubleSide,
  });

  // Crisp cool alabaster-white Statuario/Calacatta marble slabs catching warm golden grazing light
  const marbleWallMat = new THREE.MeshPhysicalMaterial({
    map: marbleMap,
    color: 0xfff7e9,
    roughnessMap: marbleWallRgh,
    roughness: marbleWallRgh ? 1.0 : 0.38,
    metalness: 0.0,
    ior: 1.54,
    specularIntensity: 0.85,
    clearcoat: 0.22,
    clearcoatRoughness: 0.28,
    aoMap: wallAoMap,
    aoMapIntensity: 0.55,
    emissive: new THREE.Color(0xffca7a),
    emissiveMap: wallGlowMap,
    emissiveIntensity: 1.15,
    envMapIntensity: 0.86,
  });

  // Clean architectural matte warm-cream South media & entry wall (with Cycles GI bounce)
  const cleanWallMat = new THREE.MeshStandardMaterial({
    color: 0xe9ded0,
    map: chalk, roughnessMap: chalkRoughness,
    normalMap: chalkNormal,
    normalScale: new THREE.Vector2(.14, .14),
    roughness: 0.86,
    metalness: 0.0,
    envMapIntensity: 0.38,
  });

  const southWallMat = cleanWallMat.clone();
  southWallMat.lightMap = southBounceMap;
  southWallMat.lightMapIntensity = 1.25;

  const southMarbleMat = new THREE.MeshPhysicalMaterial({
    map: marbleMap,
    color: 0xf8f6f2,
    roughnessMap: marblePolishRgh,
    roughness: marblePolishRgh ? 1.0 : 0.22,
    metalness: 0.0,
    ior: 1.55,
    specularIntensity: 0.90,
    clearcoat: 0.38,
    clearcoatRoughness: 0.19,
    lightMap: southBounceMap,
    lightMapIntensity: 1.15,
    envMapIntensity: 0.92,
  });

  // Warm refined architectural walnut — straight-grain quarter-sawn European dark walnut
  // Hand-rubbed satin clearcoat over open-pore veneer responds cleanly to raking light.
  const walnutMat = new THREE.MeshPhysicalMaterial({
    map: walnutCol,
    normalMap: walnutNrm,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughnessMap: walnutRgh,
    roughness: 0.66,
    metalness: 0.0,
    color: 0xc29e7d,
    ior: 1.51,
    specularIntensity: 0.72,
    clearcoat: 0.22,
    clearcoatRoughness: 0.32,
    envMapIntensity: 0.80,
  });

  // 3. TWIN-RING SCULPTURAL CEILING & ALCOVE S-RIBBONS (64 spp Cycles Cove & AO on UV1)
  const ceilingPlasterMat = new THREE.MeshStandardMaterial({
    color: 0xf4eee6,
    map: chalk, roughnessMap: chalkRoughness,
    normalMap: chalkNormal,
    normalScale: new THREE.Vector2(.105, .105),
    roughness: 0.88,
    metalness: 0.0,
    aoMap: ceilAoMap,
    aoMapIntensity: 0.88,
    emissive: new THREE.Color(0xffd796),
    emissiveMap: ceilCoveMap,
    emissiveIntensity: 1.48,
    envMapIntensity: 0.24,
  });

  // Calm matte nested inner drum (no glowing face, crisp subtle AO)
  const innerDrumMat = new THREE.MeshStandardMaterial({
    color: 0xeee7dd,
    normalMap: plaster.normalMap,
    normalScale: new THREE.Vector2(0.03, 0.03),
    roughness: 0.90,
    metalness: 0.0,
    aoMap: ceilAoMap,
    aoMapIntensity: 0.85,
    emissive: new THREE.Color(0xffd796),
    emissiveMap: ceilCoveMap,
    emissiveIntensity: 0.45,
    envMapIntensity: 0.26,
  });

  // Pale contoured blond-oak ceiling vault & outer oval underside
  const ceilingWoodMat = new THREE.MeshStandardMaterial({
    map: ceilOakCol,
    normalMap: ceilOakNrm,
    normalScale: new THREE.Vector2(0.20, 0.20),
    roughnessMap: ceilOakRgh,
    roughness: 0.86,
    metalness: 0.0,
    color: 0xf4e8d4,
    aoMap: ceilAoMap,
    aoMapIntensity: 0.72,
    emissive: new THREE.Color(0xffd690),
    emissiveMap: ceilCoveMap,
    emissiveIntensity: 1.12,
    envMapIntensity: 0.46,
  });

  // Iconic multi-tiered sculpted alcove S-ribbon plaster
  const alcoveRibbonMat = new THREE.MeshStandardMaterial({
    color: 0xf5f0e8,
    normalMap: plaster.normalMap,
    normalScale: new THREE.Vector2(0.04, 0.04),
    roughness: 0.84,
    metalness: 0.0,
    aoMap: ceilAoMap,
    aoMapIntensity: 0.85,
    emissive: new THREE.Color(0xffd288),
    emissiveMap: ceilCoveMap,
    emissiveIntensity: 1.38,
    envMapIntensity: 0.28,
    side: THREE.DoubleSide,
  });

  // Razor-sharp mirror-polished dark-tinted champagne-chrome rings for nested ceiling drums
  const chromeMirrorRimBaseEnv = 2.35;
  const chromeMirrorRimMat = new THREE.MeshStandardMaterial({
    color: 0xd9c5a6,
    metalness: 1.0,
    roughness: 0.07,
    envMapIntensity: chromeMirrorRimBaseEnv,
  });

  // Brushed champagne-brass architectural metal (wardrobe frames, brass desk lamp, hardware)
  const champagneChromeBaseEnv = 1.75;
  const champagneChromeMat = new THREE.MeshStandardMaterial({
    color: 0xdec090,
    metalness: 0.97,
    roughness: 0.22,
    envMapIntensity: champagneChromeBaseEnv,
  });

  // Oil-rubbed architectural dark bronze (warm oxide undertones stay readable in dim moods)
  const darkBronzeBaseEnv = 1.38;
  const darkBronzeMat = new THREE.MeshStandardMaterial({
    color: 0x382d23,
    metalness: 0.88,
    roughness: 0.28,
    envMapIntensity: darkBronzeBaseEnv,
  });

  const warmLedMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.6, 1.88, 0.96),
    side: THREE.DoubleSide,
  });

  // 4. PHOTOREALISTIC UPHOLSTERY & CLOTH BEDDING (MeshPhysicalMaterial with fabric sheen!)
  const boucleIvoryMat = new THREE.MeshPhysicalMaterial({
    map: boucleCol,
    normalMap: boucleNrmFine,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: boucleRghFine,
    roughness: 0.96,
    color: 0xfff6e6,
    specularIntensity: 0.42,
    sheen: 0.56,
    sheenRoughness: 0.74,
    sheenColor: new THREE.Color(0xfff6ea),
    envMapIntensity: 0.38,
  });

  // Slightly deeper tailored piped welt seam cord
  const weltMat = new THREE.MeshPhysicalMaterial({
    normalMap: boucleNrmFine,
    normalScale: new THREE.Vector2(0.20, 0.20),
    roughnessMap: boucleRghFine,
    roughness: 0.96,
    color: 0xd2c6b6,
    specularIntensity: 0.44,
    sheen: 0.30,
    sheenRoughness: 0.76,
    sheenColor: new THREE.Color(0xe6dccd),
    envMapIntensity: 0.34,
  });

  const mattressMat = new THREE.MeshPhysicalMaterial({
    map: cottonCol,
    normalMap: cottonNrm,
    normalScale: new THREE.Vector2(0.34, 0.34),
    roughnessMap: cottonRgh,
    roughness: 0.96,
    color: 0xf4eee4,
    specularIntensity: 0.42,
    sheen: 0.32,
    sheenRoughness: 0.82,
    sheenColor: new THREE.Color(0xfffaf0),
    envMapIntensity: 0.38,
  });

  const duvetMat = new THREE.MeshPhysicalMaterial({
    map: cottonCol,
    normalMap: cottonNrm,
    normalScale: new THREE.Vector2(0.36, 0.36),
    roughnessMap: cottonRgh,
    roughness: 0.96,
    color: 0xf3ece2,
    specularIntensity: 0.40,
    sheen: 0.38,
    sheenRoughness: 0.76,
    sheenColor: new THREE.Color(0xfff9ee),
    envMapIntensity: 0.42,
  });

  const throwCharcoalMat = new THREE.MeshPhysicalMaterial({
    map: woolCol,
    normalMap: woolNrm,
    normalScale: new THREE.Vector2(0.56, 0.56),
    roughnessMap: woolRgh,
    roughness: 0.98,
    color: 0x6b6761,
    specularIntensity: 0.36,
    sheen: 0.48,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(0xa69f95),
    envMapIntensity: 0.44,
    side: THREE.DoubleSide,
  });

  const pillowTaupeMat = new THREE.MeshPhysicalMaterial({
    map: linenCol,
    normalMap: linenNrm,
    normalScale: new THREE.Vector2(0.36, 0.36),
    roughnessMap: linenRgh,
    roughness: 0.96,
    color: 0xaf9478,
    specularIntensity: 0.38,
    sheen: 0.40,
    sheenRoughness: 0.74,
    sheenColor: new THREE.Color(0xdccbb8),
    envMapIntensity: 0.42,
  });

  const pillowMidMat = new THREE.MeshPhysicalMaterial({
    map: linenCol,
    normalMap: linenNrm,
    normalScale: new THREE.Vector2(0.34, 0.34),
    roughnessMap: linenRgh,
    roughness: 0.96,
    color: 0xd4c5ae,
    specularIntensity: 0.38,
    sheen: 0.38,
    sheenRoughness: 0.74,
    sheenColor: new THREE.Color(0xf0e7da),
    envMapIntensity: 0.42,
  });

  const pillowCreamMat = new THREE.MeshPhysicalMaterial({
    normalMap: boucleNrmFine,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughnessMap: boucleRghFine,
    roughness: 0.96,
    map: cottonCol,
    color: 0xfff7e9,
    specularIntensity: 0.38,
    sheen: 0.46,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(0xf8f3eb),
    envMapIntensity: 0.40,
  });

  // 5. LACQUER, CERAMIC TULIP LAMPS, GLASS TABLE & BOTANICALS
  // Limed veneer under a satin clear coat, with pores running along the grain.
  const nightstandLacquerMat = new THREE.MeshPhysicalMaterial({
    color: 0xf6e6ce,
    normalMap: repeatTex(oakPBR.normalMap, 1, 1, false, maxAniso),
    normalScale: new THREE.Vector2(0.22, 0.22),
    roughnessMap: repeatTex(oakPBR.roughnessMap, 1, 1, false, maxAniso),
    roughness: 0.86,
    metalness: 0.0,
    ior: 1.52,
    specularIntensity: 0.74,
    clearcoat: 0.30,
    clearcoatRoughness: 0.27,
    envMapIntensity: 0.66,
  });

  const lampCeramicMat = new THREE.MeshPhysicalMaterial({
    color: 0x543928,
    normalMap: chalkNormal,
    normalScale: new THREE.Vector2(0.12, 0.12),
    roughnessMap: chalkRoughness,
    roughness: 0.42,
    metalness: 0.0,
    ior: 1.54,
    specularIntensity: 0.86,
    clearcoat: 0.48,
    clearcoatRoughness: 0.22,
    envMapIntensity: 0.82,
  });

  const lampGlassEmissiveMat = new THREE.MeshStandardMaterial({
    color: 0xfff3de,
    emissive: new THREE.Color(0xffcb7d),
    emissiveIntensity: 2.15,
    roughness: 0.22,
  });

  // Tailored double-layer sheer & deep charcoal-sage velvet drapes
  const sheerDrapeMat = new THREE.MeshPhysicalMaterial({
    map: linenCol,
    normalMap: linenNrm,
    normalScale: new THREE.Vector2(0.12, 0.12),
    color: 0xfffaf2,
    roughness: 0.92,
    specularIntensity: 0.30,
    transparent: true,
    opacity: 0.32,
    emissive: new THREE.Color(0xfff3e0),
    emissiveIntensity: 0.38,
    sheen: 0.45,
    sheenRoughness: 0.78,
    sheenColor: new THREE.Color(0xfff8ec),
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const oliveDrapeMat = new THREE.MeshPhysicalMaterial({
    map: woolCol,
    normalMap: woolNrm,
    normalScale: new THREE.Vector2(0.36, 0.36),
    roughnessMap: woolRgh,
    color: 0x494842,
    roughness: 0.99,
    specularIntensity: 0.35,
    sheen: 0.58,
    sheenRoughness: 0.68,
    sheenColor: new THREE.Color(0x9a907e),
    envMapIntensity: 0.34,
    side: THREE.DoubleSide,
  });

  const acrylicTableMat = new THREE.MeshPhysicalMaterial({
    color: 0xdde5e2,
    roughness: 0.05,
    metalness: 0.0,
    ior: 1.49,
    specularIntensity: 0.95,
    transparent: true,
    opacity: 0.34,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.85,
  });

  const stonewareMat = new THREE.MeshStandardMaterial({
    color: 0xd9cdc0,
    map: chalk,
    roughnessMap: chalkRoughness,
    normalMap: chalkNormal,
    normalScale: new THREE.Vector2(0.22, 0.22),
    roughness: 0.78,
    metalness: 0.0,
    envMapIntensity: 0.44,
  });

  const soilMat = new THREE.MeshStandardMaterial({
    color: 0x31251b,
    roughness: 0.98,
  });

  const trunkMat = new THREE.MeshStandardMaterial({
    map: walnutCol,
    normalMap: walnutNrm,
    normalScale: new THREE.Vector2(0.35, 0.35),
    color: 0x7a624b,
    roughness: 0.90,
    metalness: 0.0,
    envMapIntensity: 0.32,
  });

  const foliageMat = new THREE.MeshPhysicalMaterial({
    color: 0x4a693d,
    roughness: 0.58,
    metalness: 0.0,
    sheen: 0.16,
    sheenRoughness: 0.70,
    sheenColor: new THREE.Color(0x769464),
    envMapIntensity: 0.45,
    side: THREE.DoubleSide,
  });

  const floralsMat = new THREE.MeshPhysicalMaterial({
    color: 0xf2e6e0,
    roughness: 0.82,
    sheen: 0.25,
    sheenColor: new THREE.Color(0xfff5f0),
    side: THREE.DoubleSide,
  });

  // Hand-knotted charcoal-taupe wool-and-silk luxury rug
  const rugMat = new THREE.MeshPhysicalMaterial({
    map: rugTex,
    normalMap: rugNrmTex,
    normalScale: new THREE.Vector2(0.62, 0.62),
    roughness: 0.96,
    color: 0xd3d6dc,
    specularIntensity: 0.42,
    sheen: 0.54,
    sheenRoughness: 0.66,
    sheenColor: new THREE.Color(0xede7dc),
    envMapIntensity: 0.38,
  });

  const booksMat = new THREE.MeshStandardMaterial({
    color: 0xc9bca8,
    roughness: 0.68,
    envMapIntensity: 0.45,
  });

  const smokedGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x26211c,
    roughness: 0.10,
    metalness: 0.0,
    ior: 1.52,
    specularIntensity: 0.95,
    transparent: true,
    opacity: 0.38,
    clearcoat: 0.82,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.38,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const cityBackdropMat = new THREE.MeshBasicMaterial({
    map: cityTex,
    color: 0xffffff,
  });

  const tones = {
    gold: new THREE.Color(0xffc978),
    champagne: new THREE.Color(0xffe3b5),
    amber: new THREE.Color(0xff9b40),
  };
  let activeTone = tones.gold;

  return {
    floorMat,
    contourWallMat,
    lowerRippleMat,
    marbleWallMat,
    cleanWallMat,
    southWallMat,
    southMarbleMat,
    walnutMat,
    ceilingPlasterMat,
    innerDrumMat,
    ceilingWoodMat,
    alcoveRibbonMat,
    chromeMirrorRimMat,
    champagneChromeMat,
    darkBronzeMat,
    warmLedMat,
    boucleIvoryMat,
    weltMat,
    mattressMat,
    duvetMat,
    throwCharcoalMat,
    pillowTaupeMat,
    pillowMidMat,
    pillowCreamMat,
    nightstandLacquerMat,
    lampCeramicMat,
    lampGlassEmissiveMat,
    sheerDrapeMat,
    oliveDrapeMat,
    acrylicTableMat,
    stonewareMat,
    soilMat,
    trunkMat,
    foliageMat,
    floralsMat,
    rugMat,
    booksMat,
    smokedGlassMat,
    cityBackdropMat,
    screenArtTex,
    linenTextiles: { map: linenCol, normalMap: linenNrm },
    setFloorFinish(kind) {
      if (kind === 'oak') {
        floorMat.map = blondOakCol;
        floorMat.normalMap = blondOakNrm;
        floorMat.normalScale.set(0.28, 0.28);
        floorMat.roughnessMap = blondOakRgh;
        floorMat.color.setHex(0xf7ebda);
        floorMat.roughness = 0.90;
        floorMat.ior = 1.50;
        floorMat.specularIntensity = 0.62;
        floorMat.clearcoat = 0.12;
        floorMat.clearcoatRoughness = 0.42;
        floorMat.envMapIntensity = 0.78;
      } else if (kind === 'parquet') {
        floorMat.map = parquetCol;
        floorMat.normalMap = parquetNrm;
        floorMat.normalScale.set(0.26, 0.26);
        floorMat.roughnessMap = parquetRgh;
        floorMat.color.setHex(0xcab49d);
        floorMat.roughness = 0.62;
        floorMat.ior = 1.52;
        floorMat.specularIntensity = 0.78;
        floorMat.clearcoat = 0.28;
        floorMat.clearcoatRoughness = 0.28;
        floorMat.envMapIntensity = 0.88;
      } else if (kind === 'walnut') {
        floorMat.map = walnutCol;
        floorMat.normalMap = walnutNrm;
        floorMat.normalScale.set(0.28, 0.28);
        floorMat.roughnessMap = walnutRgh;
        floorMat.color.setHex(0xb5957a);
        floorMat.roughness = 0.66;
        floorMat.ior = 1.52;
        floorMat.specularIntensity = 0.74;
        floorMat.clearcoat = 0.22;
        floorMat.clearcoatRoughness = 0.32;
        floorMat.envMapIntensity = 0.84;
      } else if (kind === 'marble') {
        floorMat.map = marbleMap;
        floorMat.normalMap = null;
        floorMat.normalScale.set(0.0, 0.0);
        floorMat.roughnessMap = marblePolishRgh;
        floorMat.color.setHex(0xf6f3ee);
        floorMat.roughness = marblePolishRgh ? 1.0 : 0.21;
        floorMat.ior = 1.55;
        floorMat.specularIntensity = 0.90;
        floorMat.clearcoat = 0.48;
        floorMat.clearcoatRoughness = 0.16;
        floorMat.envMapIntensity = 0.98;
      }
      floorMat.needsUpdate = true;
    },
    setWallFinish(kind) {
      if (kind === 'travertine') limestone ??= travertine(maxAniso);
      for (const mat of [contourWallMat, lowerRippleMat]) {
        const ivory = mat === contourWallMat;
        mat.bumpMap = null;
        if (kind === 'walnut') {
          mat.map = ceilOakCol;
          mat.normalMap = ceilOakNrm;
          mat.roughnessMap = ceilOakRgh;
          mat.normalScale.setScalar(0.19);
          mat.color.setHex(0xe3c9a6);
          mat.roughness = 0.68;
          mat.envMapIntensity = ivory ? 0.56 : 0.52;
        } else if (kind === 'travertine') {
          mat.map = limestone.map;
          mat.normalMap = null;
          mat.bumpMap = limestone.bumpMap;
          mat.bumpScale = 0.0055;
          mat.roughnessMap = chalkRoughness;
          mat.roughness = 0.72;
          mat.color.setHex(0xfffaf2);
          mat.envMapIntensity = ivory ? 0.48 : 0.44;
        } else {
          mat.map = chalk;
          mat.normalMap = chalkNormal;
          mat.normalScale.setScalar(ivory ? 0.21 : 0.17);
          mat.roughnessMap = chalkRoughness;
          mat.roughness = ivory ? 0.82 : 0.86;
          mat.color.setHex(ivory ? 0xf3e1c8 : 0xfff9ef);
          mat.envMapIntensity = ivory ? 0.34 : 0.32;
        }
        mat.needsUpdate = true;
      }
    },
    setBacklightTone(toneKey) {
      activeTone = tones[toneKey] || tones.gold;
      contourWallMat.emissive.copy(activeTone);
      lowerRippleMat.emissive.copy(activeTone);
      marbleWallMat.emissive.copy(activeTone);
      ceilingPlasterMat.emissive.copy(activeTone);
      innerDrumMat.emissive.copy(activeTone);
      ceilingWoodMat.emissive.copy(activeTone);
      alcoveRibbonMat.emissive.copy(activeTone);
    },
    syncEmissives(circuits, boost) {
      const reliefScale = circuits.relief ? boost : 0;
      const ceilScale = circuits.ceiling ? boost : 0;
      const alcoveScale = circuits.alcove ? boost : 0;
      const lampScale = circuits.lamps ? boost : 0;

      contourWallMat.emissiveIntensity = 0.92 * reliefScale;
      lowerRippleMat.emissiveIntensity = 0.72 * reliefScale;
      marbleWallMat.emissiveIntensity = 1.05 * reliefScale;
      ceilingPlasterMat.emissiveIntensity = 1.38 * ceilScale;
      innerDrumMat.emissiveIntensity = 0.32 * ceilScale;
      ceilingWoodMat.emissiveIntensity = 0.95 * ceilScale;
      alcoveRibbonMat.emissiveIntensity = 1.25 * alcoveScale;
      lampGlassEmissiveMat.emissiveIntensity = 2.15 * lampScale;
      const ledPower = Math.max(ceilScale, reliefScale, alcoveScale);
      if (ledPower > 0.01) {
        warmLedMat.color.setRGB(
          activeTone.r * 2.6 * ledPower,
          activeTone.g * 2.25 * ledPower,
          activeTone.b * 1.85 * ledPower
        );
      } else {
        warmLedMat.color.setHex(0x4a4036);
      }
    },
    setDaylight(factor) {
      const f = THREE.MathUtils.clamp(factor, 0, 1);
      cityBackdropMat.color.setScalar(Math.max(0.035, f * 1.18));
      sheerDrapeMat.emissiveIntensity = 0.78 * f;
      // Gently compensate conductor reflection energy as scene.environmentIntensity drops
      // in evening/night moods so brushed brass, chrome rims, and bronze stay readable.
      const metalLift = 1.0 + (1.0 - f) * 0.42;
      chromeMirrorRimMat.envMapIntensity = chromeMirrorRimBaseEnv * metalLift;
      champagneChromeMat.envMapIntensity = champagneChromeBaseEnv * metalLift;
      darkBronzeMat.envMapIntensity = darkBronzeBaseEnv * metalLift;
    },
  };
}
