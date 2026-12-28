import * as THREE from 'three';
import { loader } from '../textureLoader.js';
import { oak as oakPBR, veneer as walnutPBR, boucle as bouclePBR, linen as linenPBR, wool as woolPBR, cotton as cottonPBR } from '../scans.js';
import { plaster } from '../finishes.js';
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

  // Crisp cool alabaster-white Statuario/Calacatta marble
  const marbleMap = repeatTex(marbleRaw, 1.0, 1.0, true, maxAniso);

  // Pale honey-blond wide-plank European oak flooring (wide planks running North-South)
  const blondOakCol = repeatTex(kidsOakColRaw, 2.8, 4.6, true, maxAniso);
  const blondOakNrm = repeatTex(kidsOakNrmRaw, 2.8, 4.6, false, maxAniso);
  const blondOakRgh = repeatTex(kidsOakRghRaw, 2.8, 4.6, false, maxAniso);

  // Pale blond oak for ceiling vault (slightly larger soft grain scale)
  const ceilOakCol = repeatTex(kidsOakColRaw, 1.8, 2.2, true, maxAniso);
  const ceilOakNrm = repeatTex(kidsOakNrmRaw, 1.8, 2.2, false, maxAniso);

  // Alternate floor & architectural walnut scans
  const walnutCol = repeatTex(walnutPBR.map, 1.8, 1.8, true, maxAniso);
  const walnutNrm = repeatTex(walnutPBR.normalMap, 1.8, 1.8, false, maxAniso);
  const walnutRgh = repeatTex(walnutPBR.roughnessMap, 1.8, 1.8, false, maxAniso);

  const parquetCol = repeatTex(radialColRaw, 2.4, 3.9, true, maxAniso);
  const parquetNrm = repeatTex(radialNrmRaw, 2.4, 3.9, false, maxAniso);
  const parquetRgh = repeatTex(radialRghRaw, 2.4, 3.9, false, maxAniso);

  // Fine tactile textile normal/roughness scans (matching Master Bedroom's photographic upholstery!)
  const boucleNrmFine = repeatTex(bouclePBR.normalMap, 8.5, 8.5, false, maxAniso);
  const boucleRghFine = repeatTex(bouclePBR.roughnessMap, 8.5, 8.5, false, maxAniso);
  const cottonCol = repeatTex(cottonPBR.map, 3.5, 3.5, true, maxAniso);
  const cottonNrm = repeatTex(cottonPBR.normalMap, 3.5, 3.5, false, maxAniso);
  const cottonRgh = repeatTex(cottonPBR.roughnessMap, 3.5, 3.5, false, maxAniso);
  const woolCol = repeatTex(woolPBR.map, 5.0, 2.2, true, maxAniso);
  const woolNrm = repeatTex(woolPBR.normalMap, 5.0, 2.2, false, maxAniso);
  const woolRgh = repeatTex(woolPBR.roughnessMap, 5.0, 2.2, false, maxAniso);
  const linenCol = repeatTex(linenPBR.map, 3.2, 3.2, true, maxAniso);
  const linenNrm = repeatTex(linenPBR.normalMap, 3.2, 3.2, false, maxAniso);
  const linenRgh = repeatTex(linenPBR.roughnessMap, 3.2, 3.2, false, maxAniso);

  // 1. PALE HONEY-BLOND EUROPEAN OAK FLOOR (with Cycles GI Bounce + Velvety Contact AO on UV1!)
  const floorMat = new THREE.MeshStandardMaterial({
    map: blondOakCol,
    normalMap: blondOakNrm,
    normalScale: new THREE.Vector2(0.38, 0.38),
    roughnessMap: blondOakRgh,
    roughness: 0.92,
    metalness: 0.0,
    color: 0xf4eadc,
    lightMap: floorBounceMap,
    lightMapIntensity: 1.35,
    aoMap: floorAoMap,
    aoMapIntensity: 0.88,
    envMapIntensity: 0.62,
  });

  // 2. HERO SCULPTED TOPOGRAPHIC CONTOUR WALL (Rich warm architectural relief contrast + golden LED glow)
  const contourWallMat = new THREE.MeshStandardMaterial({
    color: 0xd0bca0,
    normalMap: plaster.normalMap,
    normalScale: new THREE.Vector2(0.08, 0.08),
    roughness: 0.80,
    metalness: 0.0,
    aoMap: wallAoMap,
    aoMapIntensity: 1.25,
    emissive: new THREE.Color(0xffbe66),
    emissiveMap: wallGlowMap,
    emissiveIntensity: 0.92,
    envMapIntensity: 0.32,
    side: THREE.DoubleSide,
  });

  // Continuous CNC-carved lower plaster topographic ripple terrain
  const lowerRippleMat = new THREE.MeshStandardMaterial({
    color: 0xe6dfd6,
    normalMap: plaster.normalMap,
    normalScale: new THREE.Vector2(0.06, 0.06),
    roughness: 0.85,
    metalness: 0.0,
    aoMap: wallAoMap,
    aoMapIntensity: 1.15,
    emissive: new THREE.Color(0xffc672),
    emissiveMap: wallGlowMap,
    emissiveIntensity: 0.72,
    envMapIntensity: 0.30,
    side: THREE.DoubleSide,
  });

  // Crisp cool alabaster-white Statuario/Calacatta marble slabs catching warm golden grazing light
  const marbleWallMat = new THREE.MeshPhysicalMaterial({
    map: marbleMap,
    color: 0xfaf8f5,
    roughness: 0.24,
    metalness: 0.02,
    clearcoat: 0.26,
    clearcoatRoughness: 0.24,
    aoMap: wallAoMap,
    aoMapIntensity: 0.55,
    emissive: new THREE.Color(0xffca7a),
    emissiveMap: wallGlowMap,
    emissiveIntensity: 1.15,
    envMapIntensity: 0.78,
  });

  // Clean architectural matte warm-cream South media & entry wall (with Cycles GI bounce)
  const cleanWallMat = new THREE.MeshStandardMaterial({
    color: 0xe9ded0,
    normalMap: plaster.normalMap,
    normalScale: new THREE.Vector2(0.025, 0.025),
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
    roughness: 0.24,
    metalness: 0.02,
    clearcoat: 0.24,
    clearcoatRoughness: 0.26,
    lightMap: southBounceMap,
    lightMapIntensity: 1.15,
    envMapIntensity: 0.75,
  });

  // Warm refined architectural walnut (Archway & Alcove North fluted wall)
  const walnutMat = new THREE.MeshStandardMaterial({
    map: walnutCol,
    normalMap: walnutNrm,
    normalScale: new THREE.Vector2(0.38, 0.38),
    roughnessMap: walnutRgh,
    roughness: 0.76,
    metalness: 0.03,
    color: 0xc29e7d,
    envMapIntensity: 0.62,
  });

  // 3. TWIN-RING SCULPTURAL CEILING & ALCOVE S-RIBBONS (64 spp Cycles Cove & AO on UV1)
  const ceilingPlasterMat = new THREE.MeshStandardMaterial({
    color: 0xf4eee6,
    normalMap: plaster.normalMap,
    normalScale: new THREE.Vector2(0.04, 0.04),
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
    normalScale: new THREE.Vector2(0.24, 0.24),
    roughness: 0.68,
    metalness: 0.0,
    color: 0xf4e8d4,
    aoMap: ceilAoMap,
    aoMapIntensity: 0.72,
    emissive: new THREE.Color(0xffd690),
    emissiveMap: ceilCoveMap,
    emissiveIntensity: 1.12,
    envMapIntensity: 0.42,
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
  const chromeMirrorRimMat = new THREE.MeshStandardMaterial({
    color: 0xd9c5a6,
    metalness: 0.98,
    roughness: 0.08,
    envMapIntensity: 2.25,
  });

  // Brushed champagne-gold architectural metal (wardrobe frames, brass desk lamp, hardware)
  const champagneChromeMat = new THREE.MeshStandardMaterial({
    color: 0xdcc296,
    metalness: 0.92,
    roughness: 0.24,
    envMapIntensity: 1.55,
  });

  const darkBronzeMat = new THREE.MeshStandardMaterial({
    color: 0x332a22,
    metalness: 0.82,
    roughness: 0.30,
    envMapIntensity: 1.25,
  });

  const warmLedMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.6, 1.88, 0.96),
    side: THREE.DoubleSide,
  });

  // 4. PHOTOREALISTIC UPHOLSTERY & CLOTH BEDDING (MeshPhysicalMaterial with fabric sheen!)
  const boucleIvoryMat = new THREE.MeshPhysicalMaterial({
    normalMap: boucleNrmFine,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughnessMap: boucleRghFine,
    roughness: 0.96,
    color: 0xe6ddd1,
    sheen: 0.38,
    sheenRoughness: 0.84,
    sheenColor: new THREE.Color(0xf7f1e8),
    envMapIntensity: 0.34,
  });

  // Slightly deeper tailored piped welt seam cord
  const weltMat = new THREE.MeshPhysicalMaterial({
    normalMap: boucleNrmFine,
    normalScale: new THREE.Vector2(0.22, 0.22),
    roughness: 0.86,
    color: 0xd2c6b6,
    sheen: 0.22,
    sheenRoughness: 0.82,
    sheenColor: new THREE.Color(0xe6dccd),
    envMapIntensity: 0.32,
  });

  const mattressMat = new THREE.MeshPhysicalMaterial({
    map: cottonCol,
    normalMap: cottonNrm,
    normalScale: new THREE.Vector2(0.36, 0.36),
    roughnessMap: cottonRgh,
    roughness: 0.96,
    color: 0xf4eee4,
    sheen: 0.22,
    sheenRoughness: 0.88,
    sheenColor: new THREE.Color(0xfffaf0),
    envMapIntensity: 0.36,
  });

  const duvetMat = new THREE.MeshPhysicalMaterial({
    map: cottonCol,
    normalMap: cottonNrm,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: cottonRgh,
    roughness: 0.98,
    color: 0xf3ece2,
    sheen: 0.24,
    sheenRoughness: 0.86,
    sheenColor: new THREE.Color(0xfff9ee),
    envMapIntensity: 0.42,
  });

  const throwCharcoalMat = new THREE.MeshPhysicalMaterial({
    map: woolCol,
    normalMap: woolNrm,
    normalScale: new THREE.Vector2(0.68, 0.68),
    roughnessMap: woolRgh,
    roughness: 0.98,
    color: 0x6b6761,
    sheen: 0.34,
    sheenRoughness: 0.84,
    sheenColor: new THREE.Color(0x98938b),
    envMapIntensity: 0.44,
    side: THREE.DoubleSide,
  });

  const pillowTaupeMat = new THREE.MeshPhysicalMaterial({
    map: linenCol,
    normalMap: linenNrm,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: linenRgh,
    roughness: 0.96,
    color: 0xbba892,
    sheen: 0.28,
    sheenRoughness: 0.86,
    sheenColor: new THREE.Color(0xdccbb8),
    envMapIntensity: 0.42,
  });

  const pillowMidMat = new THREE.MeshPhysicalMaterial({
    map: linenCol,
    normalMap: linenNrm,
    normalScale: new THREE.Vector2(0.38, 0.38),
    roughnessMap: linenRgh,
    roughness: 0.96,
    color: 0xd8ccbc,
    sheen: 0.26,
    sheenRoughness: 0.86,
    sheenColor: new THREE.Color(0xf0e7da),
    envMapIntensity: 0.42,
  });

  const pillowCreamMat = new THREE.MeshPhysicalMaterial({
    normalMap: boucleNrmFine,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: boucleRghFine,
    roughness: 0.96,
    color: 0xe9e1d5,
    sheen: 0.32,
    sheenRoughness: 0.84,
    sheenColor: new THREE.Color(0xf8f3eb),
    envMapIntensity: 0.40,
  });

  // 5. LACQUER, CERAMIC TULIP LAMPS, GLASS TABLE & BOTANICALS
  const nightstandLacquerMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6dcd0,
    roughness: 0.36,
    metalness: 0.02,
    clearcoat: 0.28,
    clearcoatRoughness: 0.28,
    envMapIntensity: 0.62,
  });

  // Rich satin glazed dark-espresso stoneware tulip cup matching furn_lamp_closeup.png
  const lampCeramicMat = new THREE.MeshPhysicalMaterial({
    color: 0x625448,
    roughness: 0.26,
    metalness: 0.06,
    clearcoat: 0.52,
    clearcoatRoughness: 0.20,
    envMapIntensity: 0.95,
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
    color: 0xfffaf2,
    roughness: 0.90,
    transparent: true,
    opacity: 0.52,
    emissive: new THREE.Color(0xfff5e6),
    emissiveIntensity: 0.38,
    sheen: 0.25,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const oliveDrapeMat = new THREE.MeshPhysicalMaterial({
    map: woolCol,
    normalMap: woolNrm,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: woolRgh,
    color: 0x454e42,
    roughness: 0.94,
    sheen: 0.42,
    sheenRoughness: 0.76,
    sheenColor: new THREE.Color(0x6d7868),
    envMapIntensity: 0.52,
    side: THREE.DoubleSide,
  });

  const acrylicTableMat = new THREE.MeshPhysicalMaterial({
    color: 0xdde5e2,
    roughness: 0.05,
    metalness: 0.05,
    transparent: true,
    opacity: 0.34,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.85,
  });

  const stonewareMat = new THREE.MeshStandardMaterial({
    color: 0xd9cdc0,
    normalMap: plaster.normalMap,
    normalScale: new THREE.Vector2(0.08, 0.08),
    roughness: 0.80,
    metalness: 0.0,
    envMapIntensity: 0.38,
  });

  const soilMat = new THREE.MeshStandardMaterial({
    color: 0x31251b,
    roughness: 0.98,
  });

  const trunkMat = new THREE.MeshStandardMaterial({
    map: walnutCol,
    normalMap: walnutNrm,
    color: 0x7a624b,
    roughness: 0.88,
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

  // Hand-loomed slate-taupe wool rug (with Cycles GI Bounce + Floor Contact AO on UV1!)
  const rugMat = new THREE.MeshPhysicalMaterial({
    map: rugTex,
    normalMap: rugNrmTex,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.96,
    color: 0xd4d0ca,
    sheen: 0.24,
    sheenRoughness: 0.88,
    sheenColor: new THREE.Color(0xeae6e0),
    lightMap: floorBounceMap,
    lightMapIntensity: 1.35,
    aoMap: floorAoMap,
    aoMapIntensity: 0.88,
    envMapIntensity: 0.36,
  });

  const booksMat = new THREE.MeshStandardMaterial({
    color: 0xc9bca8,
    roughness: 0.68,
    envMapIntensity: 0.45,
  });

  const smokedGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x26211c,
    roughness: 0.12,
    metalness: 0.06,
    transparent: true,
    opacity: 0.38,
    clearcoat: 0.72,
    envMapIntensity: 1.25,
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
        floorMat.roughnessMap = blondOakRgh;
        floorMat.color.setHex(0xf4eadc);
        floorMat.roughness = 0.92;
      } else if (kind === 'parquet') {
        floorMat.map = parquetCol;
        floorMat.normalMap = parquetNrm;
        floorMat.roughnessMap = parquetRgh;
        floorMat.color.setHex(0xc8b29b);
        floorMat.roughness = 0.62;
      } else if (kind === 'walnut') {
        floorMat.map = walnutCol;
        floorMat.normalMap = walnutNrm;
        floorMat.roughnessMap = walnutRgh;
        floorMat.color.setHex(0xb09076);
        floorMat.roughness = 0.68;
      } else if (kind === 'marble') {
        floorMat.map = marbleMap;
        floorMat.normalMap = null;
        floorMat.roughnessMap = null;
        floorMat.color.setHex(0xf6f3ee);
        floorMat.roughness = 0.24;
      }
      floorMat.needsUpdate = true;
    },
    setWallFinish(kind) {
      if (kind === 'cream') {
        contourWallMat.map = null;
        contourWallMat.color.setHex(0xe3d3be);
      } else if (kind === 'walnut') {
        contourWallMat.map = ceilOakCol;
        contourWallMat.color.setHex(0xc8a986);
      } else if (kind === 'travertine') {
        contourWallMat.map = marbleMap;
        contourWallMat.color.setHex(0xe6dac9);
      }
      contourWallMat.needsUpdate = true;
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
      cityBackdropMat.color.setScalar(Math.min(1.12, Math.max(0.16, factor * 1.06)));
      sheerDrapeMat.emissiveIntensity = 0.38 * factor;
      floorMat.lightMapIntensity = 1.42 * factor;
      rugMat.lightMapIntensity = 1.42 * factor;
      southWallMat.lightMapIntensity = 1.25 * factor;
      southMarbleMat.lightMapIntensity = 1.15 * factor;
    },
  };
}
