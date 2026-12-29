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
    sunInt: 2.65,
    sunCol: 0xfff1d8,
    sunPos: Object.freeze([-1.8, 5.4, -7.2]),
    winInt: 3.85,
    winCol: 0xeef4ff,
    hemiInt: 0.78,
    hemiSky: 0xfff8ee,
    hemiGround: 0x6b523b,
    ambInt: 0.04,
    ambCol: 0xf7f1e8,
    bg: 0xe8e1d7,
    envInt: 0.26,
    boost: 0.80,
    extraScale: 0.55,
    daylight: 1.0,
    exposure: 0.74,
    bloom: 0.045,
    bloomThreshold: 1.55,
  }),
  golden: Object.freeze({
    id: 'golden',
    label: 'Gurgaon Golden Hour',
    sunInt: 2.15,
    sunCol: 0xffac54,
    sunPos: Object.freeze([-3.4, 2.55, -7.8]),
    winInt: 2.10,
    winCol: 0xc8d2eb,
    hemiInt: 0.58,
    hemiSky: 0xc8d2eb,
    hemiGround: 0x6e4728,
    ambInt: 0.035,
    ambCol: 0xeed8be,
    bg: 0xcbb498,
    envInt: 0.20,
    boost: 1.08,
    extraScale: 0.88,
    daylight: 0.62,
    exposure: 0.74,
    bloom: 0.065,
    bloomThreshold: 1.48,
  }),
  evening: Object.freeze({
    id: 'evening',
    label: 'Boutique Hotel Lounge',
    sunInt: 0.22,
    sunCol: 0x6e84b2,
    sunPos: Object.freeze([-2.2, 4.2, -7.6]),
    winInt: 0.62,
    winCol: 0x5a7099,
    hemiInt: 0.28,
    hemiSky: 0x5e7094,
    hemiGround: 0x4d311a,
    ambInt: 0.028,
    ambCol: 0x9ea8c4,
    bg: 0x181920,
    envInt: 0.10,
    boost: 1.18,
    extraScale: 1.05,
    daylight: 0.10,
    exposure: 0.82,
    bloom: 0.085,
    bloomThreshold: 1.42,
  }),
  night: Object.freeze({
    id: 'night',
    label: 'Nocturnal Sanctuary',
    sunInt: 0.06,
    sunCol: 0x3a4d78,
    sunPos: Object.freeze([-1.9, 4.6, -7.4]),
    winInt: 0.24,
    winCol: 0x2d3b5c,
    hemiInt: 0.14,
    hemiSky: 0x303b58,
    hemiGround: 0x3b2210,
    ambInt: 0.018,
    ambCol: 0x404966,
    bg: 0x0b0c12,
    envInt: 0.05,
    boost: 1.12,
    extraScale: 0.95,
    daylight: 0.03,
    exposure: 0.84,
    bloom: 0.10,
    bloomThreshold: 1.38,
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
  let lastSunPos = new THREE.Vector3(NaN, NaN, NaN);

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
      if (renderer?.shadowMap && lastSunPos.distanceToSquared(state.sunPos) > 1e-6) {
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
