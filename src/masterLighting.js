import * as THREE from 'three';

const Z_CENTER = 2.26;

/**
 * Physically grounded architectural lighting moods for the Villa 512 Master Suite.
 *
 * Every directional sun vector is geometrically verified against the North
 * panoramic picture window (X: 0.62..3.46, Y: 0.56..2.84, Z: 0) toward the
 * bed target (2.56, 0.99, 2.26) so morning and low golden-hour shafts rake
 * naturally across the rug, bedding, headboard, and onyx wall without leaking
 * past the roof blocker.
 *
 * Color temperature separation pairs cool north sky / twilight bounce against
 * warm 2400K-2900K architectural practicals, scaling IBL environment intensity
 * and exterior garden luminance so evening and night never wash out.
 */
export const MASTER_MOODS = Object.freeze({
  day: Object.freeze({
    sunInt: 3.10,
    sunColor: 0xfff0d6,
    sunPos: Object.freeze([-1.52, 6.03, -5.74]),
    shadowRadius: 3.2,
    winInt: 3.05,
    winColor: 0xddeaff,
    hemiInt: 0.36,
    hemiSky: 0xdce9ff,
    hemiGround: 0x6b4b30,
    ambInt: 0.035,
    ambColor: 0xdbe6f7,
    envInt: 0.40,
    daylight: 0.94,
    bg: 0xebe4da,
    gardenTint: Object.freeze([1.06, 1.04, 0.95]),
    circuits: Object.freeze({
      chandelier: 0.18,
      onyx: 0.42,
      pendants: 0.30,
      coves: 0.22,
      suiteAmbient: 0.62,
    }),
    practicalTint: 0xffffff,
    emissive: Object.freeze({
      chandelier: 0.32,
      onyx: 0.52,
      pendants: 0.36,
      coves: 0.34,
      dressCove: 0.42,
    }),
    warmBulbRgb: Object.freeze([1.05, 0.88, 0.58]),
    contactOpacity: 0.90,
    contactTint: 0x0e0a07,
    bloom: 0.14,
  }),

  golden: Object.freeze({
    sunInt: 2.45,
    sunColor: 0xff9f45,
    sunPos: Object.freeze([-2.55, 3.05, -5.95]),
    shadowRadius: 4.4,
    winInt: 1.45,
    winColor: 0xbcd0f0,
    hemiInt: 0.32,
    hemiSky: 0xb6cae8,
    hemiGround: 0x6e4120,
    ambInt: 0.030,
    ambColor: 0xc8d4ea,
    envInt: 0.26,
    daylight: 0.56,
    bg: 0xd3ba9c,
    gardenTint: Object.freeze([0.92, 0.72, 0.46]),
    circuits: Object.freeze({
      chandelier: 0.78,
      onyx: 1.02,
      pendants: 0.95,
      coves: 0.85,
      suiteAmbient: 0.95,
    }),
    practicalTint: 0xfff3e2,
    emissive: Object.freeze({
      chandelier: 0.78,
      onyx: 0.95,
      pendants: 0.88,
      coves: 0.82,
      dressCove: 0.86,
    }),
    warmBulbRgb: Object.freeze([1.55, 1.12, 0.56]),
    contactOpacity: 0.96,
    contactTint: 0x100a06,
    bloom: 0.28,
  }),

  evening: Object.freeze({
    sunInt: 0.20,
    sunColor: 0x5c7eb8,
    sunPos: Object.freeze([-1.35, 5.20, -5.85]),
    shadowRadius: 6.2,
    winInt: 0.48,
    winColor: 0x4d6fa8,
    hemiInt: 0.19,
    hemiSky: 0x4a618c,
    hemiGround: 0x4a2c16,
    ambInt: 0.024,
    ambColor: 0x56688a,
    envInt: 0.13,
    daylight: 0.09,
    bg: 0x13161e,
    gardenTint: Object.freeze([0.065, 0.102, 0.19]),
    circuits: Object.freeze({
      chandelier: 1.12,
      onyx: 1.42,
      pendants: 1.55,
      coves: 1.32,
      suiteAmbient: 1.15,
    }),
    practicalTint: 0xffe8ca,
    emissive: Object.freeze({
      chandelier: 1.18,
      onyx: 1.26,
      pendants: 1.24,
      coves: 1.22,
      dressCove: 1.16,
    }),
    warmBulbRgb: Object.freeze([2.15, 1.38, 0.58]),
    contactOpacity: 1.06,
    contactTint: 0x09070a,
    bloom: 0.36,
  }),

  night: Object.freeze({
    sunInt: 0.05,
    sunColor: 0x3a5282,
    sunPos: Object.freeze([-1.10, 5.80, -5.60]),
    shadowRadius: 6.8,
    winInt: 0.16,
    winColor: 0x273b63,
    hemiInt: 0.10,
    hemiSky: 0x263554,
    hemiGround: 0x3b200e,
    ambInt: 0.016,
    ambColor: 0x2b3650,
    envInt: 0.065,
    daylight: 0.02,
    bg: 0x080a10,
    gardenTint: Object.freeze([0.008, 0.014, 0.032]),
    circuits: Object.freeze({
      chandelier: 0.48,
      onyx: 1.58,
      pendants: 1.75,
      coves: 1.15,
      suiteAmbient: 0.72,
    }),
    practicalTint: 0xffd9ad,
    emissive: Object.freeze({
      chandelier: 0.62,
      onyx: 1.32,
      pendants: 1.38,
      coves: 0.96,
      dressCove: 0.82,
    }),
    warmBulbRgb: Object.freeze([2.45, 1.48, 0.56]),
    contactOpacity: 1.14,
    contactTint: 0x070609,
    bloom: 0.44,
  }),
});

/**
 * Create a dual-layer procedural contact-shadow alpha texture:
 * a soft wide ambient penumbra layered with a tight, dark core footprint so
 * furniture bases stay anchored even under non-shadow-casting practicals.
 */
function makeContactTexture(shape = 'rect', width = 256, height = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  // Opaque black base is required because Three.js alphaMap samples the green
  // channel (RGB), not canvas alpha; painting white blur over #000 gives a
  // true feathered grayscale mask without un-premultiplication edge artifacts.
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, width, height);

  const drawShape = (insetX, insetY, radius) => {
    const x = width * insetX;
    const y = height * insetY;
    const w = width * (1 - 2 * insetX);
    const h = height * (1 - 2 * insetY);
    ctx.beginPath();
    if (shape === 'ellipse') {
      ctx.ellipse(width * 0.5, height * 0.5, w * 0.5, h * 0.5, 0, 0, Math.PI * 2);
    } else {
      const r = Math.min(w, h) * radius;
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }
    ctx.fill();
  };

  // Wide soft indirect penumbra (>3 sigma margin to edge so alpha hits exact 0 at border)
  ctx.fillStyle = 'rgba(255,255,255,0.44)';
  ctx.filter = `blur(${Math.round(Math.min(width, height) * 0.055)}px)`;
  drawShape(0.18, 0.18, 0.18);

  // Tight grounded contact core right at the furniture base seam
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.filter = `blur(${Math.round(Math.min(width, height) * 0.022)}px)`;
  drawShape(0.22, 0.22, 0.14);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Install physically grounded contact shadows across master bedroom furniture,
 * rug perimeter, window bench, drapery hems, and wave dresser.
 *
 * Uses transparent MeshBasicMaterial decals (ignored automatically by the walk
 * raycaster and static mesh batcher) so direct area/point practicals never
 * wash out contact grounding in evening or night moods.
 */
export function installMasterContactShadows(suite, rugMaterial, dresser, plant) {
  const rectMap = makeContactTexture('rect', 256, 256);
  const ovalMap = makeContactTexture('ellipse', 256, 256);

  const rugMesh = suite.children.find(m => m.isMesh && m.material === rugMaterial);
  let rugTopY = 0.017;
  if (rugMesh) {
    rugMesh.updateMatrixWorld(true);
    rugTopY = THREE.MathUtils.clamp(new THREE.Box3().setFromObject(rugMesh).max.y, 0.008, 0.04);
  }
  const rugShadowY = rugTopY + 0.0018;
  const floorShadowY = 0.0022;

  const entries = [];

  function addDecal(parent, map, w, d, x, y, z, baseOpacity, rotX = -Math.PI / 2) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0x0e0a07,
      alphaMap: map,
      transparent: true,
      opacity: baseOpacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    mesh.rotation.x = rotX;
    mesh.position.set(x, y, z);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    parent.add(mesh);
    entries.push({ mat, baseOpacity });
    return mesh;
  }

  // 1. King Bed platform contact shadow on the cream rug (clipped cleanly inside rug X<=4.26)
  addDecal(suite, rectMap, 2.42, 2.46, 3.05, rugShadowY, Z_CENTER, 0.56);

  // 2. Sculptural Ribbon foot-of-bed bench contact shadow on the rug
  addDecal(suite, ovalMap, 0.84, 1.92, 1.666, rugShadowY, 2.282, 0.54);

  // 3. Paired C-Loop nightstands: inner contact on rug + outer curved heel on parquet floor
  //    Splitting rug vs floor avoids any floating overhang off the 17 mm rug border.
  for (const [zRug, zFloor] of [[0.84, 0.68], [3.68, 3.84]]) {
    addDecal(suite, rectMap, 0.78, 0.58, 3.83, rugShadowY, zRug, 0.50);
    addDecal(suite, ovalMap, 0.78, 0.56, 3.83, floorShadowY, zFloor, 0.46);
  }

  // 4. Subtle 17 mm rug perimeter ambient occlusion shadow on the oak/parquet floor
  addDecal(suite, rectMap, 3.52, 3.60, 2.59, 0.0016, Z_CENTER, 0.24);

  // 5. North window seat / bench toe-kick shadow strip on the parquet floor
  addDecal(suite, rectMap, 3.08, 0.36, 2.02, floorShadowY, 0.42, 0.46);

  // 6. North Belgian linen drapery hem pools on the parquet floor
  addDecal(suite, ovalMap, 0.72, 0.46, 0.42, floorShadowY, 0.22, 0.40);
  addDecal(suite, ovalMap, 0.72, 0.46, 3.64, floorShadowY, 0.22, 0.40);

  // 7. Wave Dresser floor plinth, recessed wall back-shadow, and tabletop plant pot
  if (dresser) {
    addDecal(dresser, rectMap, 2.02, 0.84, 0, 0.003, 0, 0.58);
    addDecal(dresser, rectMap, 2.16, 0.88, 0, 0.35, -0.30, 0.36, 0);
  }
  if (plant) {
    addDecal(plant, ovalMap, 0.24, 0.24, 0, 0.0015, 0, 0.54);
  }

  return (opacityScale = 1.0, tintHex = 0x0e0a07) => {
    for (const { mat, baseOpacity } of entries) {
      mat.opacity = Math.min(0.86, baseOpacity * opacityScale);
      mat.color.setHex(tintHex);
    }
  };
}

/**
 * Master suite lighting director coordinating sun geometry, cool sky vs warm
 * practical color separation, IBL reflection scaling, exterior garden dusk
 * response, and contact shadow anchoring across all 4 moods.
 */
export function createMasterLightingController({
  scene,
  sun,
  windowAreaLight,
  hemi,
  ambient,
  circuits,
  mats,
  furniture,
  customCeiling,
  suiteFittings,
  setBounce,
  setShellBounce,
  setContactShadow,
  onMoodBloom,
}) {
  let currentMood = 'day';
  const tintColor = new THREE.Color();

  function sync() {
    const m = MASTER_MOODS[currentMood] || MASTER_MOODS.day;

    // 1. Directional sun / twilight / moonlight key + verified window vector
    sun.intensity = m.sunInt;
    sun.color.setHex(m.sunColor);
    sun.position.set(m.sunPos[0], m.sunPos[1], m.sunPos[2]);
    sun.shadow.radius = m.shadowRadius;
    sun.updateMatrixWorld();

    // 2. North panoramic window skylight area light (cool sky fill)
    windowAreaLight.intensity = m.winInt;
    windowAreaLight.color.setHex(m.winColor);

    // 3. Hemisphere sky-to-floor bounce (cool sky above, warm walnut/oak below)
    hemi.intensity = m.hemiInt;
    hemi.color.setHex(m.hemiSky);
    hemi.groundColor.setHex(m.hemiGround);

    // 4. Shadow floor ambient & HDRI environment reflection intensity
    ambient.intensity = m.ambInt;
    ambient.color.setHex(m.ambColor);
    if (scene.background?.isColor) {
      scene.background.setHex(m.bg);
    } else {
      scene.background = new THREE.Color(m.bg);
    }
    scene.environmentIntensity = m.envInt;

    // 5. Warm practical circuits with per-circuit mood weights + warm-dim Kelvin shift
    tintColor.setHex(m.practicalTint);
    for (const key of ['chandelier', 'onyx', 'pendants', 'coves']) {
      const c = circuits[key];
      const scale = m.circuits[key] ?? 1.0;
      c.lights.forEach((l, i) => {
        l.intensity = c.on ? c.base[i] * scale : 0;
        if (c.baseColor?.[i]) {
          l.color.copy(c.baseColor[i]).multiply(tintColor);
        }
      });
    }
    circuits.suiteAmbient.lights.forEach((l, i) => {
      l.intensity = circuits.suiteAmbient.base[i] * m.circuits.suiteAmbient;
      if (circuits.suiteAmbient.baseColor?.[i]) {
        l.color.copy(circuits.suiteAmbient.baseColor[i]).multiply(tintColor);
      }
    });

    // 6. Emissive fixtures calibrated per circuit so daytime stays natural & night stays intimate
    mats.setChandelierEmissive(circuits.chandelier.on, m.emissive.chandelier);
    customCeiling.setChandelierVisual(circuits.chandelier.on, m.emissive.chandelier);
    mats.setOnyxPower(circuits.onyx.on, m.emissive.onyx);

    if (circuits.pendants.on) {
      furniture.warmBulb.color.setRGB(m.warmBulbRgb[0], m.warmBulbRgb[1], m.warmBulbRgb[2]);
    } else {
      furniture.warmBulb.color.setHex(0x5e4d3e);
    }
    mats.setPendantEmissive(circuits.pendants.on, m.emissive.pendants);

    mats.setCoveEmissive(circuits.coves.on, m.emissive.coves);
    customCeiling.setCoveVisual(circuits.coves.on, m.emissive.coves);
    suiteFittings.syncGlow(circuits.coves.on, circuits.chandelier.on, m.emissive.dressCove);

    // 7. Cycles indirect daylight bounce & exterior garden twilight tint
    setBounce(m.daylight);
    setShellBounce(m.daylight);
    mats.setWindowDaylight(m.daylight, m.gardenTint);

    // 8. Grounded contact shadows & bloom strength
    setContactShadow?.(m.contactOpacity, m.contactTint);
    onMoodBloom?.(m.bloom);
  }

  function setMood(modeKey) {
    if (!MASTER_MOODS[modeKey]) return;
    currentMood = modeKey;
    sync();
  }

  function setCircuit(circuitKey, isOn) {
    if (!circuits[circuitKey]) return;
    circuits[circuitKey].on = isOn;
    sync();
  }

  return {
    sync,
    setMood,
    setCircuit,
    getMood: () => currentMood,
  };
}
