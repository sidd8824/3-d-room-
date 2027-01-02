import * as THREE from 'three';

/**
 * Physically balanced architectural-photography lighting presets calibrated
 * for ACES Filmic tone mapping in the Villa 512 Kids Suite.
 *
 * Each directional sun vector is geometrically verified against the North
 * window opening (X: 0.78–3.31 m, Y: 0.08–3.11 m, Z: 0) toward the bed target
 * so daylight and golden-hour beams rake naturally across the oak floor,
 * boucle bedding, and sculpted topographic contour wall.
 */
export const KIDS_MOODS = Object.freeze({
  day: Object.freeze({
    id: 'day',
    label: 'Morning Penthouse',
    sunInt: 2.6,
    sunCol: 0xfff0d6,
    sunPos: Object.freeze([-1.65, 4.95, -7.4]),
    winInt: 2.35,
    winCol: 0xc9ddff,
    hemiInt: 0.64,
    hemiSky: 0xc6dbff,
    hemiGround: 0x70543a,
    ambInt: 0.025,
    ambCol: 0xd0dff7,
    bg: 0xe6e0d7,
    envInt: 0.22,
    boost: 0.46,
    extraScale: 0.46,
    daylight: 1.0,
    exposure: 0.74,
    bloom: 0.022,
    bloomThreshold: 1.72,
  }),
  golden: Object.freeze({
    id: 'golden',
    label: 'Gurgaon Golden Hour',
    sunInt: 2.25,
    sunCol: 0xff9f46,
    sunPos: Object.freeze([-2.75, 2.45, -7.8]),
    winInt: 1.55,
    winCol: 0x9cb8ea,
    hemiInt: 0.48,
    hemiSky: 0x9ab4e6,
    hemiGround: 0x6e4220,
    ambInt: 0.022,
    ambCol: 0xaec2e6,
    bg: 0xc4a482,
    envInt: 0.16,
    boost: 0.88,
    extraScale: 0.84,
    daylight: 0.56,
    exposure: 0.75,
    bloom: 0.036,
    bloomThreshold: 1.62,
  }),
  evening: Object.freeze({
    id: 'evening',
    label: 'Boutique Hotel Lounge',
    sunInt: 0.30,
    sunCol: 0x5c82c9,
    sunPos: Object.freeze([-2.0, 4.3, -7.6]),
    winInt: 0.88,
    winCol: 0x4b72bd,
    hemiInt: 0.25,
    hemiSky: 0x627eaf,
    hemiGround: 0x3b2212,
    ambInt: 0.020,
    ambCol: 0x6b84ba,
    bg: 0x111622,
    envInt: 0.112,
    boost: 1.00,
    extraScale: 0.98,
    daylight: 0.11,
    exposure: 0.84,
    bloom: 0.048,
    bloomThreshold: 1.56,
  }),
  night: Object.freeze({
    id: 'night',
    label: 'Nocturnal Sanctuary',
    sunInt: 0.14,
    sunCol: 0x5272b5,
    sunPos: Object.freeze([-1.8, 4.7, -7.5]),
    winInt: 0.36,
    winCol: 0x3a548f,
    hemiInt: 0.15,
    hemiSky: 0x596987,
    hemiGround: 0x26150a,
    ambInt: 0.012,
    ambCol: 0x3d5285,
    bg: 0x070a12,
    envInt: 0.079,
    boost: 0.92,
    extraScale: 1.02,
    daylight: 0.032,
    exposure: 0.85,
    bloom: 0.052,
    bloomThreshold: 1.54,
  }),
});

const DAMP_LAMBDA = 5.5;
const SCALAR_EPS = 0.0008;
const COLOR_EPS = 0.0015;
const POS_EPS = 0.002;

function normalizeExtraLights(extraLights) {
  if (!extraLights) return [];
  const list = Array.isArray(extraLights) ? extraLights : Object.values(extraLights).flat();
  const entries = [];
  for (const item of list) {
    if (!item) continue;
    if (item.isLight) {
      const base = Number.isFinite(item.userData?.baseIntensity)
        ? item.userData.baseIntensity
        : item.intensity;
      entries.push({ light: item, base, moodScale: item.userData?.moodScale || null });
    } else if (item.light?.isLight) {
      const base = Number.isFinite(item.base)
        ? item.base
        : Number.isFinite(item.light.userData?.baseIntensity)
          ? item.light.userData.baseIntensity
          : item.light.intensity;
      entries.push({ light: item.light, base, moodScale: item.moodScale || null });
    }
  }
  return entries;
}

function dampColor(current, target, lambda, dt) {
  const tr = THREE.MathUtils.damp(current.r, target.r, lambda, dt);
  const tg = THREE.MathUtils.damp(current.g, target.g, lambda, dt);
  const tb = THREE.MathUtils.damp(current.b, target.b, lambda, dt);
  current.setRGB(tr, tg, tb);
  return (
    Math.abs(target.r - tr) > COLOR_EPS ||
    Math.abs(target.g - tg) > COLOR_EPS ||
    Math.abs(target.b - tb) > COLOR_EPS
  );
}

function makeTargets(preset) {
  return {
    sunInt: preset.sunInt,
    sunCol: new THREE.Color(preset.sunCol),
    sunPos: new THREE.Vector3(preset.sunPos[0], preset.sunPos[1], preset.sunPos[2]),
    winInt: preset.winInt,
    winCol: new THREE.Color(preset.winCol),
    hemiInt: preset.hemiInt,
    hemiSky: new THREE.Color(preset.hemiSky),
    hemiGround: new THREE.Color(preset.hemiGround),
    ambInt: preset.ambInt,
    ambCol: new THREE.Color(preset.ambCol),
    bg: new THREE.Color(preset.bg),
    envInt: preset.envInt,
    boost: preset.boost,
    extraScale: preset.extraScale,
    daylight: preset.daylight,
    exposure: preset.exposure,
    bloom: preset.bloom,
    bloomThreshold: preset.bloomThreshold,
  };
}

function copyState(dst, src) {
  dst.sunInt = src.sunInt;
  dst.sunCol.copy(src.sunCol);
  dst.sunPos.copy(src.sunPos);
  dst.winInt = src.winInt;
  dst.winCol.copy(src.winCol);
  dst.hemiInt = src.hemiInt;
  dst.hemiSky.copy(src.hemiSky);
  dst.hemiGround.copy(src.hemiGround);
  dst.ambInt = src.ambInt;
  dst.ambCol.copy(src.ambCol);
  dst.bg.copy(src.bg);
  dst.envInt = src.envInt;
  dst.boost = src.boost;
  dst.extraScale = src.extraScale;
  dst.daylight = src.daylight;
  dst.exposure = src.exposure;
  dst.bloom = src.bloom;
  dst.bloomThreshold = src.bloomThreshold;
}

const SCALAR_KEYS = [
  'sunInt',
  'winInt',
  'hemiInt',
  'ambInt',
  'envInt',
  'boost',
  'extraScale',
  'daylight',
  'exposure',
  'bloom',
  'bloomThreshold',
];

const COLOR_KEYS = [
  'sunCol',
  'winCol',
  'hemiSky',
  'hemiGround',
  'ambCol',
  'bg',
];

export function createLightingDirector({
  scene,
  sun,
  winArea,
  hemi,
  ambient,
  extraLights,
  bloomPass,
  renderer,
  mats,
  onMoodChange,
} = {}) {
  const moodTargets = Object.fromEntries(
    Object.entries(KIDS_MOODS).map(([key, preset]) => [key, makeTargets(preset)])
  );
  const extras = normalizeExtraLights(extraLights);

  let currentKey = 'day';
  let target = moodTargets.day;
  const state = makeTargets(KIDS_MOODS.day);
  let transitioning = false;
  const lastSunPos = new THREE.Vector3();

  const snapshot = {
    key: currentKey,
    preset: KIDS_MOODS.day,
    boost: state.boost,
    extraScale: state.extraScale,
    daylight: state.daylight,
    exposure: state.exposure,
    bloom: state.bloom,
    bloomThreshold: state.bloomThreshold,
    envInt: state.envInt,
    bg: state.bg,
    transitioning: false,
  };

  function refreshSnapshot() {
    snapshot.key = currentKey;
    snapshot.preset = KIDS_MOODS[currentKey];
    snapshot.boost = state.boost;
    snapshot.extraScale = state.extraScale;
    snapshot.daylight = state.daylight;
    snapshot.exposure = state.exposure;
    snapshot.bloom = state.bloom;
    snapshot.bloomThreshold = state.bloomThreshold;
    snapshot.envInt = state.envInt;
    snapshot.bg = state.bg;
    snapshot.transitioning = transitioning;
    return snapshot;
  }

  function apply() {
    if (sun) {
      sun.intensity = state.sunInt;
      sun.color.copy(state.sunCol);
      sun.position.copy(state.sunPos);
      if (!transitioning && renderer?.shadowMap && lastSunPos.distanceToSquared(state.sunPos) > 1e-6) {
        renderer.shadowMap.needsUpdate = true;
        lastSunPos.copy(state.sunPos);
      }
    }

    if (winArea) {
      winArea.intensity = state.winInt;
      winArea.color.copy(state.winCol);
    }

    if (hemi) {
      hemi.intensity = state.hemiInt;
      hemi.color.copy(state.hemiSky);
      hemi.groundColor.copy(state.hemiGround);
    }

    if (ambient) {
      ambient.intensity = state.ambInt;
      ambient.color.copy(state.ambCol);
    }

    if (scene) {
      if (scene.background?.isColor) {
        scene.background.copy(state.bg);
      } else {
        scene.background = state.bg.clone();
      }
      if ('environmentIntensity' in scene) {
        scene.environmentIntensity = state.envInt;
      }
    }

    if (renderer && 'toneMappingExposure' in renderer) {
      renderer.toneMappingExposure = state.exposure;
    }

    if (bloomPass) {
      bloomPass.strength = state.bloom;
      if ('threshold' in bloomPass) {
        bloomPass.threshold = state.bloomThreshold;
      }
    }

    for (let i = 0; i < extras.length; i++) {
      const entry = extras[i];
      const override = entry.moodScale ? entry.moodScale[currentKey] : undefined;
      const mult = Number.isFinite(override) ? override : state.extraScale;
      entry.light.intensity = entry.light.visible ? entry.base * mult : 0;
    }

    mats?.setDaylight?.(state.daylight);
    onMoodChange?.(currentKey, refreshSnapshot());
  }

  function setMood(key, instant = false) {
    const next = moodTargets[key];
    if (!next) return false;
    currentKey = key;
    target = next;
    if (instant) {
      copyState(state, target);
      transitioning = false;
      apply();
    } else {
      transitioning = true;
      onMoodChange?.(currentKey, refreshSnapshot());
    }
    return true;
  }

  function update(dt) {
    if (!transitioning) return false;
    const step = Math.min(Math.max(dt || 0, 0), 0.1);
    if (step <= 0) return true;

    let active = false;

    for (let i = 0; i < SCALAR_KEYS.length; i++) {
      const k = SCALAR_KEYS[i];
      const v = THREE.MathUtils.damp(state[k], target[k], DAMP_LAMBDA, step);
      state[k] = v;
      if (Math.abs(target[k] - v) > SCALAR_EPS) active = true;
    }

    for (let i = 0; i < COLOR_KEYS.length; i++) {
      const k = COLOR_KEYS[i];
      if (dampColor(state[k], target[k], DAMP_LAMBDA, step)) active = true;
    }

    state.sunPos.set(
      THREE.MathUtils.damp(state.sunPos.x, target.sunPos.x, DAMP_LAMBDA, step),
      THREE.MathUtils.damp(state.sunPos.y, target.sunPos.y, DAMP_LAMBDA, step),
      THREE.MathUtils.damp(state.sunPos.z, target.sunPos.z, DAMP_LAMBDA, step)
    );
    if (state.sunPos.distanceTo(target.sunPos) > POS_EPS) active = true;

    if (!active) {
      copyState(state, target);
      transitioning = false;
    }

    apply();
    return true;
  }

  // Apply initial calibrated Morning Penthouse preset immediately.
  apply();

  return {
    get current() {
      return currentKey;
    },
    setMood,
    update,
    apply,
  };
}
