import { projectFinish } from '../finishes.js';
import { batchDecor } from './performance.js';
import { refineRelief } from './relief.js';
import { refineCeiling } from './ceilingDetail.js';
import { dressFurniture, fitBed, shadeFurnishings } from './styling.js';
import { buildArchitecturalTrim } from './architecturalTrim.js';
import { buildStudyWall } from './studyWall.js';
import { buildStudyDesks } from './studyDesks.js';
import { buildStudyChairsAndLamps } from './studyChairsAndLamps.js';
import { buildStudyPropsNorthCenter } from './studyPropsNorthCenter.js';
import { buildStudyPropsSouthLibrary } from './studyPropsSouthLibrary.js';
import { buildStudyMicroDetails } from './studyMicroDetails.js';
import { buildCeilingFixtures } from './ceilingFixtures.js';
import { buildWindowDetail } from './windowDetail.js';
import { buildLobbyHallway } from './lobbyHallway.js';
import { buildBotanicals } from './botanicals.js';
import { buildProps } from './props.js';
import { buildHardware } from './hardware.js';
import { buildBedFramePolish } from './bedFramePolish.js';
import { buildNightstandDetail } from './nightstandDetail.js';
import { buildPlushRug } from './rugCraft.js';
import { buildFloorAO } from './floorDetail.js';
import { buildWallArtAndSconces } from './wallArtAndSconces.js';
import { buildAtmosphere } from './atmosphere.js';
import { createCurtainController } from './curtainControls.js';
import { createLightingDirector } from './lightingDirector.js';
import { buildMicroDetailsBed } from './microDetailsBed.js';
import { buildMicroDetailsCurtain } from './microDetailsCurtain.js';
import { buildMicroDetailsDoor } from './microDetailsDoor.js';
import { buildMicroDetailsFurniture } from './microDetailsFurniture.js';
import { buildMicroDetailsWalls } from './microDetailsWalls.js';
import { buildMicroDetailsGlassAndMetals } from './microDetailsGlassAndMetals.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { BED, ENTRY, WINDOW, NIGHTSTANDS, SUITE_W, SUITE_D, CEIL_H, KIDS_VIEWS } from './layout.js';
import { constrain, clearWalk } from './navigation.js';
import { buildKidsWardrobes } from './wardrobes.js';
import { addKidsBedding } from './bedding.js';
import { buildEntranceDoor } from '../entranceDoor.js';
import wallGlb from './assets/kids-feature-wall.glb';
import ceilGlb from './assets/kids-ceiling.glb';
import furnGlb from './assets/kids-furniture.glb';
import drapeGlb from './assets/kids-drapes.glb';
import studyAssetGlb from './assets/kids-study-assets.glb';

async function loadKidsGlb(assetRef) {
  const gltf = new GLTFLoader();
  if (import.meta.env.HOSTED) {
    const draco = new DRACOLoader();
    draco.setDecoderPath(import.meta.env.DECODERS);
    gltf.setDRACOLoader(draco);
    const res = await fetch(assetRef);
    if (!res.ok) throw new Error('Kids GLB download failed (' + res.status + ')');
    const parsed = await gltf.parseAsync(await res.arrayBuffer(), '');
    draco.dispose();
    return parsed.scene;
  }
  const source = typeof assetRef === 'string' ? await fetch(assetRef) : new Response(assetRef);
  const stream = source.body.pipeThrough(new DecompressionStream('gzip'));
  return (await gltf.parseAsync(await new Response(stream).arrayBuffer(), '')).scene;
}

const [wallAsset, ceilAsset, furnAsset, drapeAsset, studyAsset] = await Promise.all([
  loadKidsGlb(wallGlb),
  loadKidsGlb(ceilGlb),
  loadKidsGlb(furnGlb),
  loadKidsGlb(drapeGlb),
  loadKidsGlb(studyAssetGlb),
]);

function addBox(parent, w, h, d, mat, x, y, z, shadow = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = shadow;
  parent.add(m);
  return m;
}

export function buildKidsSuite(scene, mats, opts = {}) {
  const onMoodBloom = typeof opts === 'function' ? opts : opts.onMoodBloom;
  const renderer = typeof opts === 'object' ? opts.renderer : undefined;
  const bloomPass = typeof opts === 'object' ? opts.bloomPass : undefined;

  RectAreaLightUniformsLib.init();

  const suite = new THREE.Group();
  const ceilingGroup = new THREE.Group();
  const backdropGroup = new THREE.Group();
  scene.add(suite, ceilingGroup, backdropGroup);

  const walkableMeshes = [];

  const circuits = {
    ceiling: { on: true, lights: [], base: [] },
    relief: { on: true, lights: [], base: [] },
    lamps: { on: true, lights: [], base: [] },
    alcove: { on: true, lights: [], base: [] },
  };
  function addPt(key, color, intensity, distance, decay, x, y, z, parent = suite) {
    const l = new THREE.PointLight(color, intensity, distance, decay);
    l.position.set(x, y, z);
    parent.add(l);
    circuits[key].lights.push(l);
    circuits[key].base.push(intensity);
    return l;
  }
  function registerLights(key, lights) {
    for (const l of lights || []) {
      if (!l || !l.isLight) continue;
      circuits[key].lights.push(l);
      circuits[key].base.push(l.intensity);
    }
  }

  // Physically calibrated architectural lighting rig driven by lightingDirector.js
  const hemi = new THREE.HemisphereLight(0xfff5e6, 0x5c4632, 0.78);
  const ambient = new THREE.AmbientLight(0xffeed6, 0.04);
  const sun = new THREE.DirectionalLight(0xfff1d8, 2.65);
  sun.position.set(-1.8, 5.4, -7.2);
  sun.target.position.set(3.25, 0.54, 2.7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 4.5;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 24;
  sun.shadow.camera.left = -7.5;
  sun.shadow.camera.right = 7.5;
  sun.shadow.camera.top = 7.5;
  sun.shadow.camera.bottom = -7.5;
  sun.shadow.bias = -0.00045;
  sun.shadow.normalBias = 0.018;
  scene.add(hemi, ambient, sun, sun.target);

  const windowCenter = (WINDOW.left + WINDOW.right) / 2;
  const mainWinArea = new THREE.RectAreaLight(0xeef4ff, 3.85, WINDOW.right - WINDOW.left, 2.95);
  mainWinArea.position.set(windowCenter, 1.62, 0.24);
  mainWinArea.lookAt(windowCenter, 1.62, SUITE_D);
  suite.add(mainWinArea);

  addPt('ceiling', 0xffe2b8, 0.62, 7.2, 1.85, 2.45, 2.68, 2.68, ceilingGroup);
  addPt('relief', 0xffc268, 0.26, 4.2, 2.0, SUITE_W - 0.48, 2.0, BED.centerZ);
  for (const n of NIGHTSTANDS) {
    addPt('lamps', 0xffb85a, 0.22, 3.6, 2.0, (n.minX + n.maxX) / 2, 0.88, (n.minZ + n.maxZ) / 2);
  }
  addPt('alcove', 0xffd292, 0.68, 4.8, 1.85, 1.65, 2.53, 4.76);

  // Clear legacy baked shadows belonging to the old 2-room floor plan
  for (const mat of [mats.floorMat, mats.rugMat, mats.southMarbleMat, mats.southWallMat]) {
    mat.lightMap = mat.aoMap = null;
  }

  // Structural architectural plinth & walkable pale honey-blond oak floor
  addBox(
    suite,
    SUITE_W + 0.6,
    0.22,
    SUITE_D + 0.6,
    new THREE.MeshStandardMaterial({ color: 0xddd1c1, roughness: 0.92 }),
    SUITE_W * 0.5,
    -0.13,
    SUITE_D * 0.5,
    false
  );
  const floor = addBox(suite, SUITE_W, 0.04, SUITE_D, mats.floorMat, SUITE_W * 0.5, -0.02, SUITE_D * 0.5, true);
  floor.castShadow = false;
  floor.userData.walkable = true;
  walkableMeshes.push(floor);

  // 14'7" x 20'0" high-resolution procedural contact AO decal layer
  buildFloorAO(suite);

  // Plush hand-knotted charcoal-taupe wool-and-silk rug with serged binding & contact skirt
  const rug = buildPlushRug(suite, mats);
  rug.mesh.userData.walkable = true;
  walkableMeshes.push(rug.mesh);

  // Clear interior architectural enclosure walls (measured to exact inside faces)
  const W = SUITE_W, D = SUITE_D, H = CEIL_H;
  const wall = (a, b, z) => addBox(suite, b - a, H, 0.14, mats.cleanWallMat, (a + b) / 2, H / 2, z);
  // Extend side walls by wall thickness at both ends so all 4 exterior Dollhouse corners miter cleanly.
  for (const x of [-0.07, W + 0.07]) addBox(suite, 0.14, H, D + 0.28, mats.cleanWallMat, x, H / 2, D / 2);
  wall(0, WINDOW.left, -0.07);
  wall(WINDOW.right, W, -0.07);
  wall(0, ENTRY.left, D + 0.07);
  wall(ENTRY.hinge, W, D + 0.07);
  addBox(suite, ENTRY.width, H - ENTRY.height, 0.14, mats.cleanWallMat, ENTRY.hinge - ENTRY.width / 2, (H + ENTRY.height) / 2, D + 0.07);
  // Subtle header closure above window opening
  addBox(suite, WINDOW.right - WINDOW.left, 0.18, 0.14, mats.cleanWallMat, windowCenter, 3.23, -0.07);

  // Maintain the same grain size across piers, jambs and narrow lintels.
  for (const mesh of suite.children) {
    if (mesh.material === mats.cleanWallMat) projectFinish(mesh, 2.4);
  }

  // Photorealistic Gurgaon morning penthouse skyline behind the exterior balcony
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(20, 8.8), mats.cityBackdropMat);
  backdrop.position.set(windowCenter, 2.35, -4.6);
  backdropGroup.add(backdrop);

  // Hero sculpted topographic feature wall (right wall X = SUITE_W)
  const wallRoot = wallAsset.clone(true);
  const wallMatMap = {
    KidsWall_MarbleSlabs: mats.marbleWallMat,
    KidsWall_ContourLobes: mats.contourWallMat,
    KidsWall_LowerRipples: mats.lowerRippleMat,
    KidsWall_LEDStrips: mats.warmLedMat,
  };
  wallRoot.traverse((o) => {
    if (!o.isMesh) return;
    o.visible = !!wallMatMap[o.name];
    if (!o.visible) return;
    o.material = wallMatMap[o.name];
    o.receiveShadow = true;
    o.castShadow = o.name === 'KidsWall_ContourLobes';
  });
  refineRelief(wallRoot, mats);
  wallRoot.rotation.y = Math.PI;
  wallRoot.scale.z = D / (9.2 - 3.62);
  wallRoot.position.set(W, 0, 9.2 * wallRoot.scale.z);
  suite.add(wallRoot);

  // Seamless twin-ring organic ceiling bulkhead & contoured blond-oak vault
  const ceilRoot = ceilAsset.clone(true);
  const ceilMatMap = {
    KidsCeil_Bulkhead: mats.ceilingPlasterMat,
    KidsCeil_WoodVault: mats.ceilingWoodMat,
    KidsCeil_OuterDrum: mats.ceilingWoodMat,
    KidsCeil_OuterMetalRim: mats.chromeMirrorRimMat,
    KidsCeil_InnerDrum: mats.innerDrumMat,
    KidsCeil_InnerMetalRim: mats.chromeMirrorRimMat,
    KidsCeil_LED: mats.warmLedMat,
    KidsAlcove_Ribbons: mats.alcoveRibbonMat,
    KidsAlcove_RibbonLED: mats.warmLedMat,
    KidsCeil_RoofBlocker: mats.cleanWallMat,
  };
  ceilRoot.traverse((o) => {
    if (!o.isMesh) return;
    if (ceilMatMap[o.name]) o.material = ceilMatMap[o.name];
    o.castShadow = o.name === 'KidsCeil_RoofBlocker';
    o.receiveShadow = o.name !== 'KidsCeil_LED' && o.name !== 'KidsAlcove_RibbonLED' && o.name !== 'KidsCeil_RoofBlocker';
  });
  refineCeiling(ceilRoot, mats);
  ceilRoot.traverse((o) => { if (o.name.startsWith('KidsAlcove_')) o.visible = false; });
  ceilRoot.rotation.y = Math.PI;
  ceilRoot.scale.set(W / 5.6, 1, D / 9.2);
  ceilRoot.position.set(W, 0, D);
  ceilingGroup.add(ceilRoot);

  // Hero Blender platform bed, nightstands & ceramic tulip lamps
  const furnRoot = furnAsset.clone(true);
  const furnMatMap = {
    Bed_Plinth: mats.boucleIvoryMat,
    Bed_Welt: mats.weltMat,
    Bed_Headboard: mats.boucleIvoryMat,
    Bed_Mattress: mats.mattressMat,
    Nightstand_Body: mats.nightstandLacquerMat,
    Nightstand_Seams: mats.darkBronzeMat,
    Lamp_CeramicBase: mats.lampCeramicMat,
    Lamp_GlassShade: mats.lampGlassEmissiveMat,
    Lamp_AccentBowl: mats.lampCeramicMat,
  };
  furnRoot.traverse((o) => {
    if (!o.isMesh) return;
    o.visible = !!furnMatMap[o.name];
    if (!o.visible) return;
    o.material = furnMatMap[o.name];
    o.castShadow = o.name !== 'Lamp_GlassShade';
    o.receiveShadow = true;
  });
  const bedding = addKidsBedding(furnRoot, mats);
  dressFurniture(furnRoot, bedding);
  shadeFurnishings(mats, furnRoot);
  fitBed(furnRoot);
  suite.add(furnRoot);

  // Ripple-fold sheer ivory & olive-charcoal velvet blackout drapes
  const drapeRoot = drapeAsset.clone(true);
  drapeRoot.traverse((o) => {
    if (!o.isMesh) return;
    const g = (o.geometry = o.geometry.clone());
    const idx = g.index.array, p = g.attributes.position;
    const keep = [];
    for (let i = 0; i < idx.length; i += 3) {
      if (p.getZ(idx[i]) > 3.5) keep.push(idx[i], idx[i + 1], idx[i + 2]);
    }
    g.setIndex(keep);
    if (o.name === 'Drapes_Sheer') {
      o.material = mats.sheerDrapeMat;
      o.castShadow = false;
      o.receiveShadow = false;
    } else if (o.name === 'Drapes_Pelmet') {
      o.visible = false; // replaced by recessed plaster curtain pelmet pocket in windowDetail.js
    } else {
      o.material = mats.oliveDrapeMat;
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  drapeRoot.rotation.y = Math.PI / 2;
  drapeRoot.scale.z = (WINDOW.right - WINDOW.left + 0.76) / 5.48;
  drapeRoot.position.set(windowCenter - 6.39 * drapeRoot.scale.z, 0, 5.6);
  suite.add(drapeRoot);

  // Interactive horizontal drapery controller (open / semi / closed)
  const curtains = createCurtainController(drapeRoot);

  // Flush shadow-gap skirting, brass top reveals & feature-wall termination beads
  buildArchitecturalTrim(suite, mats);

  // Royal 3-Kid Arched Palace-Library Study Wall, 3 Separate Desks, Sculpted Chairs, Lamps & Curation (NO LCD)
  const studyWall = buildStudyWall(suite, mats);
  registerLights('relief', studyWall.lights);

  const studyDesks = buildStudyDesks(suite, mats);

  const studyChairsAndLamps = buildStudyChairsAndLamps(suite, studyAsset, mats);
  registerLights('lamps', studyChairsAndLamps.lights);

  const decor = new THREE.Group();
  suite.add(decor);
  buildStudyPropsNorthCenter(decor, mats);
  buildStudyPropsSouthLibrary(decor, mats);
  buildStudyMicroDetails(decor, mats);

  // Recessed curtain pelmet pocket, slimline aluminum slider & luxury exterior balcony
  const windowDetail = buildWindowDetail(suite, backdropGroup, mats);
  registerLights('ceiling', windowDetail.lights);

  // Trimless anti-glare ceiling downlights, linear HVAC slot diffuser & return grille
  const ceilFixtures = buildCeilingFixtures(ceilingGroup, mats);
  registerLights('ceiling', ceilFixtures.lights);

  // Bespoke villa D1 entrance door (hinged inward, coffered & fluted on BOTH sides)
  const doorMount = new THREE.Group();
  doorMount.scale.x = -ENTRY.width / 0.954;
  doorMount.position.set(ENTRY.hinge - ENTRY.width / 2 - 0.77 * doorMount.scale.x, 0, D - 6.10);
  suite.add(doorMount);
  const door = buildEntranceDoor(doorMount, {
    darkWalnutMat: mats.walnutMat,
    wardrobeWoodMat: mats.walnutMat,
    brushedBrassMat: mats.champagneChromeMat,
    brightGoldBrassMat: mats.champagneChromeMat,
    darkBronzeFrame: mats.darkBronzeMat,
    warmCoveGlow: mats.warmLedMat,
    onyxWaveMat: mats.southMarbleMat,
  }, true);

  // Luxury villa lobby hallway reveal behind D1 (marble, wainscoting, art, sconces & jamb seals)
  const lobby = buildLobbyHallway(backdropGroup, mats);
  registerLights('alcove', lobby.lights);

  // Floor-to-ceiling 3-bay interactive Italian wardrobe millwork
  const wardrobeLED = mats.warmLedMat.clone();
  const wardrobes = buildKidsWardrobes(suite, { ...mats, warmLedMat: wardrobeLED }, mats.linenTextiles);

  // Curated high-poly botanicals (ficus topiary, arched tropical plant) & tailored bouclé pouf
  buildBotanicals(suite, furnAsset, mats);

  // Minotti-grade bed plinth bronze reveal, floating under-bed LED glow & headboard shoulder trim
  const bedPolish = buildBedFramePolish(suite, mats);
  registerLights('lamps', bedPolish.lights);

  // Honed Calacatta nightstand top caps, brass lip pulls, under-cabinet LED glow & lamp collars
  const nightstands = buildNightstandDetail(suite, mats);
  registerLights('lamps', nightstands.lights);

  // Architectural Digest nightstand styling props grounded precisely on nightstandTopY
  const props = buildProps(decor, mats, {
    nightstandTopY: nightstands.topY,
  });
  registerLights('lamps', props.flameLights);

  // Lutron Palladiom keypad, OLED thermostat, bedside dimmers/USB-C & magnetic doorstop
  buildHardware(decor, mats);

  // Sculptural fluted alabaster & brass wall sconces + 3D framed plaster relief gallery art
  const wallArt = buildWallArtAndSconces(suite, mats);
  registerLights('lamps', wallArt.lights);

  // Ultra-fine couture micro-detailing pass
  buildMicroDetailsBed(decor, mats);
  buildMicroDetailsCurtain(decor, mats);
  buildMicroDetailsDoor(suite, backdropGroup, mats);
  buildMicroDetailsFurniture(decor, mats);
  buildMicroDetailsWalls(decor, mats);
  buildMicroDetailsGlassAndMetals(decor, ceilingGroup, mats);

  for (const group of [decor, studyWall.group, nightstands.group, wallArt.group,
    ceilFixtures.group, lobby.group, bedPolish.group]) batchDecor(group);

  // Dollhouse 3D architectural maquette cutaway caps & soft studio floor shadow
  const cutawayGroup = new THREE.Group();
  cutawayGroup.name = 'DollhouseCutawayCaps';
  cutawayGroup.visible = false;
  scene.add(cutawayGroup);
  const capMat = new THREE.MeshStandardMaterial({ color: 0xe3dbd0, roughness: 0.88, metalness: 0.0 });
  const capWoodMat = new THREE.MeshStandardMaterial({ color: 0x5c4230, roughness: 0.62, metalness: 0.05 });
  const addCap = (w, d, mat, x, z, y = H + 0.004) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.012, d), mat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    cutawayGroup.add(m);
  };
  // Clean mitered wall top caps around all 4 perimeter walls
  addCap(0.142, D + 0.282, capMat, -0.07, D / 2);
  addCap(0.142, D + 0.282, capMat, W + 0.07, D / 2);
  addCap(W, 0.142, capMat, W / 2, -0.07);
  addCap(W, 0.142, capMat, W / 2, D + 0.07);
  // Replace dark top faces of floor-to-ceiling wardrobe & study cornice with finished architectural caps
  addCap(2.966, 0.658, capWoodMat, 2.966 / 2, 5.439 + 0.658 / 2, H + 0.003);
  addCap(0.36, 4.08, capWoodMat, 0.18, 0.64 + 4.08 / 2, H + 0.003);
  // Soft studio shadow catcher grounding the floating cutaway plinth
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 256;
  shadowCanvas.height = 352;
  const sCtx = shadowCanvas.getContext('2d');
  const sGrad = sCtx.createRadialGradient(128, 176, 42, 128, 176, 152);
  sGrad.addColorStop(0, 'rgba(34, 24, 16, 0.28)');
  sGrad.addColorStop(0.55, 'rgba(34, 24, 16, 0.12)');
  sGrad.addColorStop(1, 'rgba(34, 24, 16, 0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 256, 352);
  const plinthShadowTex = new THREE.CanvasTexture(shadowCanvas);
  const plinthShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(W + 3.4, D + 3.6),
    new THREE.MeshBasicMaterial({ map: plinthShadowTex, transparent: true, depthWrite: false })
  );
  plinthShadow.rotation.x = -Math.PI / 2;
  plinthShadow.position.set(W / 2, -0.25, D / 2);
  cutawayGroup.add(plinthShadow);
  const pelmetObj = windowDetail.group?.getObjectByName?.('CurtainPelmetPocket');

  // Soft volumetric morning sunbeam shafts & lazily drifting sunlit dust motes
  const atmosphere = buildAtmosphere(scene);

  // Collect extra accent lights that respond gracefully to mood cross-fades
  const allAccentLights = [
    ...(studyWall.lights || []),
    ...(studyChairsAndLamps.lights || []),
    ...(ceilFixtures.lights || []),
    ...(lobby.lights || []),
    ...(bedPolish.lights || []),
    ...(nightstands.lights || []),
    ...(wallArt.lights || []),
  ];

  // Collect non-shared LED meshes (ceiling fixtures, window pelmet, sconces, etc.) to dim with circuits
  const moodBoostRef = { value: 1.0 };

  let open = false;
  let studyLampsOn = true;
  let currentMood = 'day';

  function syncEmissiveCircuits(boost = moodBoostRef.value) {
    moodBoostRef.value = boost;
    for (const [k, c] of Object.entries(circuits)) {
      c.lights.forEach((l, i) => {
        l.intensity = c.on ? c.base[i] * boost : 0;
      });
    }
    mats.syncEmissives(
      {
        ceiling: circuits.ceiling.on,
        relief: circuits.relief.on,
        lamps: circuits.lamps.on,
        alcove: circuits.alcove.on,
      },
      boost
    );
    wardrobeLED.color
      .copy(mats.alcoveRibbonMat.emissive)
      .multiplyScalar(circuits.alcove.on ? 2.2 * boost : 0);
    studyChairsAndLamps.setLampsOn?.(studyLampsOn && circuits.lamps.on, boost);
  }

  // Smooth physically calibrated architectural lighting mood director
  const lightingDirector = createLightingDirector({
    scene,
    sun,
    winArea: mainWinArea,
    hemi,
    ambient,
    extraLights: allAccentLights,
    bloomPass,
    renderer,
    mats,
    onMoodChange(moodKey, snap) {
      currentMood = moodKey;
      syncEmissiveCircuits(snap.boost);
      onMoodBloom?.(snap.bloom);
    },
  });
  atmosphere.setMood('day');
  lightingDirector.setMood('day', true);
  syncEmissiveCircuits(1.0);

  return {
    door,
    curtains,
    atmosphere,
    lightingDirector,
    toggleDoor() {
      open = !open;
    },
    get doorOpen() {
      return open;
    },
    updateDoor(dt) {
      const pivot = door.userData.pivot;
      const angle = open ? Math.PI / 2 : 0;
      if (Math.abs(pivot.rotation.y - angle) < 0.001) return false;
      pivot.rotation.y = THREE.MathUtils.damp(pivot.rotation.y, angle, 6, dt);
      return true;
    },
    views: KIDS_VIEWS,
    suite,
    wardrobes,
    studyDesks,
    studyChairsAndLamps,
    toggleStudyLamps() {
      studyLampsOn = !studyLampsOn;
      syncEmissiveCircuits(moodBoostRef.value);
    },
    get studyLampsOn() {
      return studyLampsOn;
    },
    walkableMeshes,
    clampWalkPosition(pos, previous, overSeats = false) {
      constrain(pos, previous, overSeats);
    },
    clearWalk,
    setCeilingVisible(v) {
      ceilingGroup.visible = v;
      backdropGroup.visible = v;
      cutawayGroup.visible = !v;
      if (pelmetObj) pelmetObj.visible = v;
      atmosphere.group.visible = v && (currentMood === 'day' || currentMood === 'golden');
    },
    setLightingMode(k, instant = false) {
      currentMood = k;
      lightingDirector.setMood(k, instant);
      atmosphere.setMood(k);
    },
    setCircuit(k, on) {
      if (circuits[k]) {
        circuits[k].on = on;
        syncEmissiveCircuits(moodBoostRef.value);
      }
    },
  };
}
