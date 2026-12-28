import { refineRelief } from './relief.js';
import { refineCeiling } from './ceilingDetail.js';
import { dressFurniture, grazeWood, shadeFurnishings } from './styling.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { ARCH_X0, ARCH_X1, SUITE_W, SUITE_D, CEIL_H, RUG, WINDOWS, SOUTH_WALL, ALCOVE, KIDS_VIEWS } from './layout.js';
import { constrain, clearWalk } from './navigation.js';
import { buildKidsWardrobes } from './wardrobes.js';
import { addKidsBedding } from './bedding.js';
import { buildEntranceDoor } from '../entranceDoor.js';
import wallGlb from './assets/kids-feature-wall.glb';
import ceilGlb from './assets/kids-ceiling.glb';
import furnGlb from './assets/kids-furniture.glb';
import drapeGlb from './assets/kids-drapes.glb';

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

const [wallAsset, ceilAsset, furnAsset, drapeAsset] = await Promise.all([
  loadKidsGlb(wallGlb),
  loadKidsGlb(ceilGlb),
  loadKidsGlb(furnGlb),
  loadKidsGlb(drapeGlb),
]);

function addBox(parent, w, h, d, mat, x, y, z, shadow = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = shadow;
  parent.add(m);
  return m;
}

// Assign planar world UV1 coordinates for Cycles GI & contact AO maps
function bindFloorUV1(mesh) {
  mesh.updateMatrix();
  const pos = mesh.geometry.attributes.position;
  const uv1 = new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrix);
    uv1.setXY(i, THREE.MathUtils.clamp(p.x / SUITE_W, 0, 1), THREE.MathUtils.clamp(p.z / SUITE_D, 0, 1));
  }
  mesh.geometry.setAttribute('uv1', uv1);
}

function bindSouthUV1(mesh) {
  mesh.updateMatrix();
  const pos = mesh.geometry.attributes.position;
  const uv1 = new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrix);
    uv1.setXY(i, THREE.MathUtils.clamp(p.x / SUITE_W, 0, 1), THREE.MathUtils.clamp(p.y / CEIL_H, 0, 1));
  }
  mesh.geometry.setAttribute('uv1', uv1);
}

function buildSouthTv(parent, screenArtTex, reflectionTargets) {
  const tv = new THREE.Group();
  tv.name = 'KidsWallTV';
  tv.position.set(SOUTH_WALL.mediaCenterX, 1.44, SOUTH_WALL.z - 0.055);
  tv.rotation.y = Math.PI;
  parent.add(tv);

  const bezel = new THREE.Mesh(
    new THREE.BoxGeometry(1.28, 0.74, 0.028),
    new THREE.MeshStandardMaterial({ color: 0x151517, roughness: 0.42, metalness: 0.62 })
  );
  bezel.castShadow = true;
  tv.add(bezel);

  const status = new THREE.Mesh(
    new THREE.SphereGeometry(0.0045, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xff3b2f })
  );
  status.position.set(0.54, -0.355, 0.017);
  tv.add(status);

  const screenGeo = new THREE.PlaneGeometry(1.24, 0.70);
  const mirror = new Reflector(screenGeo, {
    textureWidth: 512,
    textureHeight: 288,
    color: 0x26282c,
  });
  mirror.position.z = 0.016;
  const mat = mirror.material;
  mat.fragmentShader = `
    uniform sampler2D tDiffuse;
    varying vec4 vUv;
    void main(){
      vec3 room = texture2DProj(tDiffuse, vUv).rgb;
      vec3 standby = vec3(0.010, 0.012, 0.015) + room * 0.22;
      gl_FragColor = vec4(standby, 1.0);
    }`;
  const artPlane = new THREE.Mesh(screenGeo, new THREE.MeshBasicMaterial({ map: screenArtTex }));
  artPlane.position.z = 0.018;
  artPlane.visible = false;
  tv.add(mirror, artPlane);
  reflectionTargets.push(mirror);

  return {
    mesh: mirror,
    artMesh: artPlane,
    get on() {
      return artPlane.visible;
    },
    toggle() {
      artPlane.visible = !artPlane.visible;
      status.visible = !artPlane.visible;
    },
  };
}

export function buildKidsSuite(scene, mats, onMoodBloom) {
  RectAreaLightUniformsLib.init();

  const suite = new THREE.Group();
  const ceilingGroup = new THREE.Group();
  const backdropGroup = new THREE.Group();
  scene.add(suite, ceilingGroup, backdropGroup);

  const walkableMeshes = [];
  const reflectionTargets = [];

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

  // Physically calibrated architectural lighting rig (matching Master Bedroom's rich photographic contrast!)
  const hemi = new THREE.HemisphereLight(0xfff5e6, 0x5c4632, 0.36);
  const ambient = new THREE.AmbientLight(0xffeed6, 0.06);
  const sun = new THREE.DirectionalLight(0xffecc9, 2.35);
  sun.position.set(11.8, 4.78, 3.55);
  sun.target.position.set(1.5, 0.8, 6.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 5.0;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 24;
  sun.shadow.camera.left = -7.5;
  sun.shadow.camera.right = 7.5;
  sun.shadow.camera.top = 7.5;
  sun.shadow.camera.bottom = -7.5;
  sun.shadow.bias = -0.00045;
  sun.shadow.normalBias = 0.018;
  scene.add(hemi, ambient, sun, sun.target);

  // A recessed window header and mullions cut the sun into bands across the floor.
  const header = addBox(suite, 0.42, 0.28, 4.95, mats.darkBronzeMat, SUITE_W + 0.22, 3.14, 6.35);
  header.receiveShadow = false;
  // Physical East Window Daylight Area Lights (Main bedroom + Alcove)
  const mainWinArea = new THREE.RectAreaLight(0xf3f7ff, 1.85, 4.7, 2.9);
  mainWinArea.position.set(SUITE_W - 0.14, 1.62, 6.35);
  mainWinArea.lookAt(1.4, 1.30, 6.35);
  suite.add(mainWinArea);

  const alcoveWinArea = new THREE.RectAreaLight(0xfff5e4, 1.35, 2.6, 2.8);
  alcoveWinArea.position.set(SUITE_W - 0.14, 1.62, 1.72);
  alcoveWinArea.lookAt(1.8, 1.35, 1.72);
  suite.add(alcoveWinArea);

  // Switchable architectural circuit lights
  addPt('ceiling', 0xffe2b8, 0.34, 10.5, 1.85, 2.75, 2.15, 6.15, ceilingGroup);
  addPt('relief', 0xffc268, 0.15, 5.8, 2.0, 0.65, 2.05, 6.45);
  addPt('lamps', 0xffb85a, 0.18, 3.6, 2.0, 0.34, 0.84, 7.63);
  addPt('lamps', 0xffb85a, 0.18, 3.6, 2.0, 0.34, 0.88, 4.80);
  addPt('alcove', 0xffd292, 0.25, 8.2, 1.85, 2.75, 2.60, 1.65);
  addPt('alcove', 0xffc470, 0.32, 4.4, 1.95, 3.55, 1.75, 0.45);

  // Structural architectural plinth & walkable pale honey-blond oak floor with Cycles GI + Contact AO
  addBox(suite, SUITE_W + 0.6, 0.22, SUITE_D + 0.6, new THREE.MeshStandardMaterial({ color: 0xddd1c1, roughness: 0.92 }), SUITE_W * 0.5, -0.13, SUITE_D * 0.5, false);
  const floor = addBox(suite, SUITE_W, 0.04, SUITE_D, mats.floorMat, SUITE_W * 0.5, -0.02, SUITE_D * 0.5, true);
  floor.castShadow = false;
  bindFloorUV1(floor);
  floor.userData.walkable = true;
  walkableMeshes.push(floor);

  // Textured slate-taupe hand-loomed rugs with beveled feel & Cycles GI + Contact AO
  const mainRug = addBox(suite, RUG.maxX - RUG.minX, 0.014, RUG.maxZ - RUG.minZ, mats.rugMat, (RUG.minX + RUG.maxX) * 0.5, 0.007, (RUG.minZ + RUG.maxZ) * 0.5, false);
  mainRug.receiveShadow = true;
  bindFloorUV1(mainRug);
  mainRug.userData.walkable = true;
  walkableMeshes.push(mainRug);

  const alcoveRug = addBox(suite, 2.95, 0.014, 2.25, mats.rugMat, 2.82, 0.007, 1.85, false);
  alcoveRug.receiveShadow = true;
  bindFloorUV1(alcoveRug);
  alcoveRug.userData.walkable = true;
  walkableMeshes.push(alcoveRug);

  // Perimeter structural enclosure
  const T = 0.18;
  addBox(suite, T, CEIL_H + 0.06, SUITE_D + T, mats.cleanWallMat, -T * 0.5, (CEIL_H + 0.06) * 0.5, SUITE_D * 0.5);

  // North Alcove warm fluted walnut back wall
  addBox(suite, SUITE_W + T, CEIL_H + 0.08, T, mats.walnutMat, SUITE_W * 0.5, (CEIL_H + 0.08) * 0.5, -T * 0.5);
  for (let x = 0.62; x < SUITE_W - 0.12; x += 0.072) {
    addBox(suite, 0.034, CEIL_H + 0.05, 0.020, mats.walnutMat, x, (CEIL_H + 0.05) * 0.5, 0.010, false);
  }

  // South Media & Entry wall with Cycles GI bounce
  const southWall = addBox(suite, SUITE_W + T, CEIL_H + 0.06, T, mats.southWallMat, SUITE_W * 0.5, (CEIL_H + 0.06) * 0.5, SUITE_D + T * 0.5);
  bindSouthUV1(southWall);
  const southMarble = addBox(suite, 2.65, CEIL_H - 0.04, 0.026, mats.southMarbleMat, SOUTH_WALL.mediaCenterX, CEIL_H * 0.5, SUITE_D - 0.013, false);
  bindSouthUV1(southMarble);
  for (const fx of [0.96, 3.64]) {
    addBox(suite, 0.014, CEIL_H - 0.04, 0.034, mats.champagneChromeMat, fx, CEIL_H * 0.5, SUITE_D - 0.017, false);
  }
  addBox(suite, SUITE_W, 0.085, 0.016, mats.walnutMat, SUITE_W * 0.5, 0.0425, SUITE_D - 0.008, false);

  // East Window Wall solid piers & slim architectural dark-bronze panoramic mullions
  addBox(suite, T, CEIL_H, 0.35, mats.cleanWallMat, SUITE_W + T * 0.5, CEIL_H * 0.5, 0.175);
  addBox(suite, T, CEIL_H, 0.85, mats.cleanWallMat, SUITE_W + T * 0.5, CEIL_H * 0.5, 3.525);
  addBox(suite, T, CEIL_H, 0.45, mats.cleanWallMat, SUITE_W + T * 0.5, CEIL_H * 0.5, 8.975);
  for (const win of [WINDOWS.main, WINDOWS.alcove]) {
    addBox(suite, 0.075, 0.055, win.z1 - win.z0, mats.darkBronzeMat, SUITE_W - 0.02, win.y0, (win.z0 + win.z1) * 0.5, false);
    addBox(suite, 0.075, 0.075, win.z1 - win.z0, mats.darkBronzeMat, SUITE_W - 0.02, win.y1, (win.z0 + win.z1) * 0.5, false);
    for (const mz of [win.z0, (win.z0 + win.z1) * 0.5, win.z1]) {
      addBox(suite, 0.07, win.y1 - win.y0, 0.05, mats.darkBronzeMat, SUITE_W - 0.02, (win.y0 + win.y1) * 0.5, mz, true);
    }
  }

  // Cycles-rendered airy city skyline & feathery balcony palms backdrop (hidden in Dollhouse mode)
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(17.5, 8.6), mats.cityBackdropMat);
  backdrop.rotation.y = -Math.PI / 2;
  backdrop.position.set(SUITE_W + 4.4, 2.15, SUITE_D * 0.5);
  backdropGroup.add(backdrop);

  // Dark smoked-obsidian circular wall mirror in Alcove (subtle dark bronze trim + refined soft halo)
  const mirrorRim = new THREE.Mesh(
    new THREE.TorusGeometry(ALCOVE.mirror.radius, 0.016, 16, 72),
    mats.darkBronzeMat
  );
  mirrorRim.position.set(ALCOVE.mirror.x, ALCOVE.mirror.y, 0.052);
  suite.add(mirrorRim);

  const mirrorHalo = new THREE.Mesh(
    new THREE.RingGeometry(ALCOVE.mirror.radius - 0.008, ALCOVE.mirror.radius + 0.022, 72),
    mats.warmLedMat.clone()
  );
  mirrorHalo.position.set(ALCOVE.mirror.x, ALCOVE.mirror.y, 0.038);
  suite.add(mirrorHalo);

  const alcoveMirror = new Reflector(new THREE.CircleGeometry(ALCOVE.mirror.radius - 0.012, 72), {
    textureWidth: 512,
    textureHeight: 512,
    color: 0x161310,
  });
  alcoveMirror.position.set(ALCOVE.mirror.x, ALCOVE.mirror.y, 0.055);
  alcoveMirror.material.fragmentShader = alcoveMirror.material.fragmentShader.replace(
    'blendOverlay( base.rgb, color )', 'vec3(.018,.012,.009) + min(base.rgb, vec3(1.5)) * .042'
  );
  suite.add(alcoveMirror);
  reflectionTargets.push(alcoveMirror);

  // Install Blender Feature Wall & Rounded Archway GLB (96,492 tris)
  const wallRoot = wallAsset.clone(true);
  const archLed = mats.warmLedMat.clone();
  const wallMatMap = {
    KidsWall_MarbleSlabs: mats.marbleWallMat,
    KidsWall_ContourLobes: mats.contourWallMat,
    KidsWall_LowerRipples: mats.lowerRippleMat,
    KidsWall_LEDStrips: mats.warmLedMat,
    KidsArch_TimberWall: mats.walnutMat,
    KidsArch_BronzeTrim: mats.darkBronzeMat,
    KidsArch_LED: archLed,
    KidsArch_GlassFrame: mats.smokedGlassMat,
  };
  wallRoot.traverse((o) => {
    if (!o.isMesh) return;
    if (wallMatMap[o.name]) o.material = wallMatMap[o.name];
    if (o.name.startsWith('KidsArch_')) {
      // Remap the original 1.40 m pier and arch while retaining the far jamb.
      const originalPier = 1.40;
      const geo = o.geometry = o.geometry.clone();
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        p.setX(i, x < originalPier ? x * ARCH_X0 / originalPier : x - (originalPier - ARCH_X0) * Math.max(0, (ARCH_X1 - x) / (ARCH_X1 - originalPier)));
      }
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
    }
    if (o.name === 'KidsArch_TimberWall') grazeWood(o, archLed);
    o.receiveShadow = true;
    o.castShadow = o.name === 'KidsWall_ContourLobes' || o.name === 'KidsArch_TimberWall';
  });
  refineRelief(wallRoot, mats);
  // The backing sits proud of the kerfs to cap the divider at the soffit.
  const cap = addBox(wallRoot, 5.54, 0.065, 0.016, mats.walnutMat, 2.80, 3.139, 3.64, false);
  grazeWood(cap, archLed);
  suite.add(wallRoot);

  // Install Blender Twin-Ring Ceiling & Multi-Tier Alcove S-Ribbons GLB (34,410 tris)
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
  ceilingGroup.add(ceilRoot);

  // Install Blender Hero Furniture, Tulip Lamps & Botanicals GLB (159,564 tris)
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
    Alcove_Pouf: mats.boucleIvoryMat,
    Alcove_PoufWelt: mats.weltMat,
    Alcove_Armchair: mats.boucleIvoryMat,
    Alcove_ChairLegs: mats.darkBronzeMat,
    Alcove_GlassTable: mats.acrylicTableMat,
    Alcove_Books: mats.booksMat,
    Alcove_Desk: mats.nightstandLacquerMat,
    Alcove_DeskBrass: mats.champagneChromeMat,
    South_MediaConsole: mats.nightstandLacquerMat,
    South_Decor: mats.stonewareMat,
    Planter_Ceramic: mats.stonewareMat,
    Planter_Soil: mats.soilMat,
    Planter_Trunks: mats.trunkMat,
    Planter_Foliage: mats.foliageMat,
    Planter_Florals: mats.floralsMat,
  };
  furnRoot.traverse((o) => {
    if (!o.isMesh) return;
    if (furnMatMap[o.name]) o.material = furnMatMap[o.name];
    o.castShadow = o.name !== 'Alcove_GlassTable' && o.name !== 'Lamp_GlassShade';
    o.receiveShadow = true;
  });
  suite.add(furnRoot);

  // Install High-Resolution Cloth Bedding, Pinched Pillows & Rumpled Throw
  dressFurniture(furnRoot, addKidsBedding(suite, mats));

  shadeFurnishings(mats, furnRoot);

  // Install Blender Tailored Velvet & Double-Layer Sheer Drapes + Pelmet (56,904 tris)
  const drapeRoot = drapeAsset.clone(true);
  drapeRoot.traverse((o) => {
    if (!o.isMesh) return;
    if (o.name === 'Drapes_Sheer') {
      o.material = mats.sheerDrapeMat;
      o.castShadow = false;
      o.receiveShadow = false;
    } else if (o.name === 'Drapes_Pelmet') {
      o.material = mats.darkBronzeMat;
      o.castShadow = false;
      o.receiveShadow = true;
    } else {
      o.material = mats.oliveDrapeMat;
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  suite.add(drapeRoot);

  // Interactive South wall TV & luxury entrance door
  const television = buildSouthTv(suite, mats.screenArtTex, reflectionTargets);
  const doorMount = new THREE.Group();
  doorMount.position.set(SOUTH_WALL.doorCenterX - 0.77, 0, SOUTH_WALL.z - 6.10);
  suite.add(doorMount);
  buildEntranceDoor(doorMount, {
    darkWalnutMat: mats.walnutMat,
    wardrobeWoodMat: mats.walnutMat,
    brushedBrassMat: mats.champagneChromeMat,
    brightGoldBrassMat: mats.champagneChromeMat,
    darkBronzeFrame: mats.darkBronzeMat,
    warmCoveGlow: mats.warmLedMat,
    onyxWaveMat: mats.marbleWallMat,
  });

  // Interactive 3-bay Kids' Wardrobes in Alcove West wall
  const wardrobes = buildKidsWardrobes(suite, mats, mats.linenTextiles);

  // Lighting mood presets
  const moods = {
    day: { sunInt: 3.05, sunCol: 0xfffbf4, winInt: 1.48, alcWin: 1.75, hemiInt: 0.095, ambInt: 0.02, bg: 0xebe4da, boost: 0.88, daylight: 1.0, bloom: 0.22 },
    golden: { sunInt: 1.35, sunCol: 0xffac52, winInt: 0.95, alcWin: 0.70, hemiInt: 0.26, ambInt: 0.04, bg: 0xd9c2a5, boost: 1.18, daylight: 0.65, bloom: 0.28 },
    evening: { sunInt: 0.12, sunCol: 0xff8c42, winInt: 0.14, alcWin: 0.10, hemiInt: 0.14, ambInt: 0.03, bg: 0x161412, boost: 1.22, daylight: 0.12, bloom: 0.34 },
    night: { sunInt: 0.02, sunCol: 0x445880, winInt: 0.04, alcWin: 0.03, hemiInt: 0.08, ambInt: 0.02, bg: 0x0b0908, boost: 1.35, daylight: 0.04, bloom: 0.38 },
  };
  let currentMood = 'day';

  function syncLighting() {
    const m = moods[currentMood] || moods.day;
    sun.intensity = m.sunInt;
    sun.color.setHex(m.sunCol);
    mainWinArea.intensity = m.winInt;
    alcoveWinArea.intensity = m.alcWin;
    hemi.intensity = m.hemiInt;
    ambient.intensity = m.ambInt;
    scene.background = new THREE.Color(m.bg);
    for (const [k, c] of Object.entries(circuits)) {
      c.lights.forEach((l, i) => {
        l.intensity = c.on ? c.base[i] * m.boost : 0;
      });
    }
    mats.syncEmissives(
      {
        ceiling: circuits.ceiling.on,
        relief: circuits.relief.on,
        lamps: circuits.lamps.on,
        alcove: circuits.alcove.on,
      },
      m.boost
    );
    archLed.color.copy(mats.alcoveRibbonMat.emissive).multiplyScalar(circuits.alcove.on ? m.boost * 2.4 : 0);
    mirrorHalo.material.color.copy(archLed.color);
    mats.setDaylight(m.daylight);
    onMoodBloom?.(m.bloom);
  }
  syncLighting();

  return {
    views: KIDS_VIEWS,
    suite,
    wardrobes,
    television,
    walkableMeshes,
    clampWalkPosition(pos, previous, overSeats = false) {
      constrain(pos, previous, overSeats);
    },
    clearWalk,
    setCeilingVisible(v) {
      ceilingGroup.visible = v;
      backdropGroup.visible = v;
    },
    setLightingMode(k) {
      if (moods[k]) {
        currentMood = k;
        syncLighting();
      }
    },
    setCircuit(k, on) {
      if (circuits[k]) {
        circuits[k].on = on;
        syncLighting();
      }
    },
  };
}
