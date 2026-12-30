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

  // Crisp cool alabaster-white Statuario/Calacatta marble
  const marbleMap = repeatTex(marbleRaw, 1.0, 1.0, true, maxAniso);

  // Pale honey-blond wide-plank European oak flooring (wide planks running North-South)
  // Ten boards and two lengths per tile give 21 cm by 1.52 m planks.
  const blondOakCol = repeatTex(kidsOakColRaw, 2.1, 2.0, true, maxAniso);
  const blondOakNrm = repeatTex(kidsOakNrmRaw, 2.1, 2.0, false, maxAniso);
  const blondOakRgh = repeatTex(kidsOakRghRaw, 2.1, 2.0, false, maxAniso);

  // Continuous veneer scan keeps flooring joints out of the ceiling.
  const ceilOakCol = repeatTex(oakPBR.map, 1.1, 1.1, true, maxAniso);
  const ceilOakNrm = repeatTex(oakPBR.normalMap, 1.1, 1.1, false, maxAniso);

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
  const floorMat = new THREE.MeshStandardMaterial({
    map: blondOakCol,
    normalMap: blondOakNrm,
    normalScale: new THREE.Vector2(0.33, 0.33),
    roughnessMap: blondOakRgh,
    roughness: 0.95,
    metalness: 0.0,
    color: 0xf7ebda,
    envMapIntensity: 0.68,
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
    normalScale: new THREE.Vector2(0.23, 0.23),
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
    color: 0xfff9ef,
    map: chalk,
    roughnessMap: chalkRoughness,
    normalMap: chalkNormal,
    normalScale: new THREE.Vector2(0.18, 0.18),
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
    color: 0xfff7e9,
    roughness: 0.39,
    metalness: 0,
    clearcoat: 0.13,
    clearcoatRoughness: 0.34,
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
    roughness: 0.24,
    metalness: 0.02,
    clearcoat: 0.24,
    clearcoatRoughness: 0.26,
    lightMap: southBounceMap,
    lightMapIntensity: 1.15,
    envMapIntensity: 0.75,
  });

  // Warm refined architectural walnut — straight-grain quarter-sawn European dark walnut
  const walnutMat = new THREE.MeshStandardMaterial({
    map: walnutCol,
    normalMap: walnutNrm,
    normalScale: new THREE.Vector2(0.34, 0.34),
    roughnessMap: walnutRgh,
    roughness: 0.62,
    metalness: 0.02,
    color: 0xc29e7d,
    envMapIntensity: 0.72,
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
    map: boucleCol,
    normalMap: boucleNrmFine,
    normalScale: new THREE.Vector2(0.38, 0.38),
    roughnessMap: boucleRghFine,
    roughness: 0.96,
    color: 0xfff6e6,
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
    color: 0xaf9478,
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
    color: 0xd4c5ae,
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
    map: cottonCol,
    color: 0xfff7e9,
    sheen: 0.32,
    sheenRoughness: 0.84,
    sheenColor: new THREE.Color(0xf8f3eb),
    envMapIntensity: 0.40,
  });

  // 5. LACQUER, CERAMIC TULIP LAMPS, GLASS TABLE & BOTANICALS
  // Limed veneer under a satin clear coat, with pores running along the grain.
  const nightstandLacquerMat = new THREE.MeshPhysicalMaterial({
    color: 0xf6e6ce,
    normalMap: repeatTex(oakPBR.normalMap, 1, 1, false, maxAniso),
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughnessMap: repeatTex(oakPBR.roughnessMap, 1, 1, false, maxAniso),
    roughness: 0.91,
    clearcoat: 0.18,
    clearcoatRoughness: 0.39,
    envMapIntensity: 0.52,
  });

  const lampCeramicMat = new THREE.MeshPhysicalMaterial({
    color: 0x543928,
    normalMap: chalkNormal,
    normalScale: new THREE.Vector2(0.16, 0.16),
    roughnessMap: chalkRoughness,
    roughness: 0.46,
    clearcoat: 0.32,
    clearcoatRoughness: 0.32,
    envMapIntensity: 0.72,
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
    normalScale: new THREE.Vector2(0.14, 0.14),
    color: 0xfffaf2,
    roughness: 0.90,
    transparent: true,
    opacity: 0.32,
    emissive: new THREE.Color(0xfff5e6),
    emissiveIntensity: 0.38,
    sheen: 0.25,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const oliveDrapeMat = new THREE.MeshPhysicalMaterial({
    map: woolCol,
    normalMap: woolNrm,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: woolRgh,
    color: 0x494842,
    roughness: 0.99,
    sheen: 0.22,
    sheenRoughness: 0.88,
    sheenColor: new THREE.Color(0x827868),
    envMapIntensity: 0.30,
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
    map: chalk,
    roughnessMap: chalkRoughness,
    normalMap: chalkNormal,
    normalScale: new THREE.Vector2(0.26, 0.26),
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

  // Hand-knotted charcoal-taupe wool-and-silk luxury rug
  const rugMat = new THREE.MeshPhysicalMaterial({
    map: rugTex,
    normalMap: rugNrmTex,
    normalScale: new THREE.Vector2(0.82, 0.82),
    roughness: 0.98,
    color: 0xd3d6dc,
    sheen: 0.44,
    sheenRoughness: 0.74,
    sheenColor: new THREE.Color(0xe6e0d6),
    envMapIntensity: 0.38,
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
        floorMat.color.setHex(0xf7ebda);
        floorMat.roughness = 0.95;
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
      if (kind === 'travertine') limestone ??= travertine(maxAniso);
      for (const mat of [contourWallMat, lowerRippleMat]) {
        const ivory = mat === contourWallMat;
        mat.bumpMap = null;
        if (kind === 'walnut') {
          mat.map = ceilOakCol;
          mat.normalMap = ceilOakNrm;
          mat.roughnessMap = oakPBR.roughnessMap;
          mat.normalScale.setScalar(.20);
          mat.color.setHex(0xe3c9a6);
          mat.roughness = .65;
        } else if (kind === 'travertine') {
          mat.map = limestone.map;
          mat.normalMap = null;
          mat.bumpMap = limestone.bumpMap;
          mat.bumpScale = .008;
          mat.roughnessMap = chalkRoughness;
          mat.roughness = .74;
          mat.color.setHex(0xfffaf2);
        } else {
          mat.map = chalk;
          mat.normalMap = chalkNormal;
          mat.normalScale.setScalar(ivory ? .23 : .18);
          mat.roughnessMap = chalkRoughness;
          mat.roughness = ivory ? .80 : .85;
          mat.color.setHex(ivory ? 0xf3e1c8 : 0xfff9ef);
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
      cityBackdropMat.color.setScalar(Math.max(0.035, factor * 1.18));
      sheerDrapeMat.emissiveIntensity = 0.82 * factor;
    },
  };
}
