import * as THREE from 'three';
import { KIDS_MOODS } from './lightingDirector.js';

const SUN_TARGET = new THREE.Vector3(3.25, 0.54, 2.7);

function sunDirForMood(moodKey) {
  const pos = KIDS_MOODS[moodKey]?.sunPos || KIDS_MOODS.day.sunPos;
  return new THREE.Vector3(
    SUN_TARGET.x - pos[0],
    SUN_TARGET.y - pos[1],
    SUN_TARGET.z - pos[2]
  ).normalize();
}

// Architectural mood presets: whisper-soft daylight haze in day/golden, off at evening/night.
const MOOD_PRESETS = {
  day: {
    color: 0xfff5e4,
    beamOpacity: 0.014,
    dustOpacity: 0.11,
    dir: sunDirForMood('day'),
  },
  golden: {
    color: 0xffb366,
    beamOpacity: 0.024,
    dustOpacity: 0.17,
    dir: sunDirForMood('golden'),
  },
  evening: {
    color: 0x5c82c9,
    beamOpacity: 0.0,
    dustOpacity: 0.0,
    dir: sunDirForMood('evening'),
  },
  night: {
    color: 0x445880,
    beamOpacity: 0.0,
    dustOpacity: 0.0,
    dir: sunDirForMood('night'),
  },
};

// Three feathered shafts entering cleanly beneath the balcony overhang through the open window bays
// (WINDOW: 0.779..3.308, center mullion ≈ 2.044).
const SHAFT_SPECS = [
  {
    name: 'MorningSunbeam_West',
    origin: new THREE.Vector3(1.26, 2.20, 0.16),
    length: 3.10,
    topRadius: 0.22,
    bottomRadius: 0.48,
    weight: 0.88,
    ribPhase: 0.4,
  },
  {
    name: 'MorningSunbeam_Center',
    origin: new THREE.Vector3(1.74, 2.28, 0.16),
    length: 3.35,
    topRadius: 0.25,
    bottomRadius: 0.56,
    weight: 1.00,
    ribPhase: 1.7,
  },
  {
    name: 'MorningSunbeam_East',
    origin: new THREE.Vector3(2.62, 2.18, 0.16),
    length: 2.95,
    topRadius: 0.23,
    bottomRadius: 0.50,
    weight: 0.82,
    ribPhase: 3.1,
  },
];

const DUST_COUNT = 72;
const DAMP_LAMBDA = 5.5;
const DOWN_AXIS = new THREE.Vector3(0, -1, 0);

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SHAFT_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vLocalPos;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;
    vLocalPos = position;
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const SHAFT_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uBeamDir;
  uniform float uOpacity;
  uniform float uWeight;
  uniform float uTime;
  uniform float uRibPhase;

  varying vec2 vUv;
  varying vec3 vLocalPos;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);

    // Smooth Fresnel silhouette falloff so cone edges melt seamlessly from every angle
    float ndv = abs(dot(N, V));
    float edgeFade = pow(ndv, 2.8);

    // Fade smoothly when looking nearly straight down (dollhouse) or straight down the shaft axis
    float overheadFade = 1.0 - smoothstep(0.56, 0.86, abs(V.y));
    float axisPerp = length(cross(normalize(uBeamDir), V));
    float axisFade = smoothstep(0.18, 0.58, axisPerp);

    // Soft entry feather inside the sheer drapes & graceful dissipation into mid-room air
    // MSAA can extrapolate UVs past the rim. Negative fractional powers produce black pixels.
    float height = clamp(vUv.y, 0.0, 1.0);
    float topFade = 1.0 - smoothstep(0.72, 1.0, height);
    float bottomFade = smoothstep(0.0, 0.45, height);
    float heightAtten = mix(0.22, 1.0, pow(height, 0.85));

    // World-space soft boundary fades so beams never clip sharply on floor or feature wall
    float floorFade = smoothstep(0.18, 0.72, vWorldPos.y);
    float eastWallFade = 1.0 - smoothstep(3.85, 4.35, vWorldPos.x);

    // Whisper-soft drapery modulation (avoids artificial stripe bands)
    float radialLen = max(0.05, length(vLocalPos.xz));
    float across = vLocalPos.x / radialLen;
    float pleatA = sin(across * 6.5 + uRibPhase) * 0.5 + 0.5;
    float pleatB = sin(across * 13.0 - uRibPhase * 0.6 + uTime * 0.05) * 0.5 + 0.5;
    float curtainRibs = mix(0.88, 1.0, pleatA * 0.7 + pleatB * 0.3);

    // Scale by 0.52 to compensate for DoubleSide front+back additive overlap
    float alpha = uOpacity * (uWeight * 0.52)
                * edgeFade * overheadFade * axisFade
                * topFade * bottomFade * heightAtten
                * floorFade * eastWallFade
                * curtainRibs;

    gl_FragColor = vec4(uColor, alpha);
  }
`;

const DUST_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aAlpha;

  uniform float uTime;
  uniform float uPixelRatio;

  varying float vAlpha;
  varying float vTwinkle;

  void main() {
    vec3 p = position;
    float t = uTime * aSpeed + aPhase;

    // Gentle sinusoidal buoyancy & lazy horizontal drift inside the sunlit window air
    p.x += sin(t * 0.38 + p.y * 1.55) * 0.045;
    p.y += sin(t * 0.25 + p.x * 1.25) * 0.060 + cos(t * 0.15 + aPhase) * 0.020;
    p.z += cos(t * 0.32 + p.x * 1.40) * 0.045;

    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    float dist = max(0.25, -mvPosition.z);
    gl_Position = projectionMatrix * mvPosition;

    float pointPx = (aSize * uPixelRatio * 16.0) / dist;
    gl_PointSize = clamp(pointPx, 1.0, 4.5);

    float nearFade = smoothstep(0.35, 0.95, -mvPosition.z);
    float farFade = 1.0 - smoothstep(4.2, 6.4, -mvPosition.z);
    vTwinkle = 0.62 + 0.38 * sin(uTime * (0.52 + aSpeed * 0.72) + aPhase * 3.17);
    vAlpha = aAlpha * nearFade * farFade;
  }
`;

const DUST_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;

  varying float vAlpha;
  varying float vTwinkle;

  void main() {
    vec2 cxy = gl_PointCoord - 0.5;
    float r = length(cxy);
    if (r > 0.5) discard;

    // Delicate sub-pixel air speck without synthetic bokeh rings
    float falloff = pow(max(0.0, 1.0 - r * 2.0), 2.4);
    float alpha = uOpacity * vAlpha * vTwinkle * falloff;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

function createSunbeamShafts(initialColor, initialOpacity, initialDir) {
  const shaftsGroup = new THREE.Group();
  shaftsGroup.name = 'MorningSunbeamShafts';
  const shafts = [];
  const orientQuat = new THREE.Quaternion().setFromUnitVectors(DOWN_AXIS, initialDir);

  for (const spec of SHAFT_SPECS) {
    const geometry = new THREE.CylinderGeometry(
      spec.topRadius,
      spec.bottomRadius,
      spec.length,
      28,
      12,
      true
    );

    const material = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: initialColor.clone() },
        uBeamDir: { value: initialDir.clone() },
        uOpacity: { value: initialOpacity },
        uWeight: { value: spec.weight },
        uTime: { value: 0 },
        uRibPhase: { value: spec.ribPhase },
      },
      vertexShader: SHAFT_VERTEX_SHADER,
      fragmentShader: SHAFT_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: true,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = spec.name;
    mesh.position.copy(spec.origin).addScaledVector(initialDir, spec.length * 0.5);
    mesh.quaternion.copy(orientQuat);
    mesh.renderOrder = 10;
    mesh.castShadow = false;
    mesh.receiveShadow = false;

    shaftsGroup.add(mesh);
    shafts.push({ mesh, material, spec });
  }

  return { shaftsGroup, shafts };
}

function createDustMotes(initialColor, initialOpacity, initialDir) {
  const rand = mulberry32(51208);
  const positions = new Float32Array(DUST_COUNT * 3);
  const sizes = new Float32Array(DUST_COUNT);
  const phases = new Float32Array(DUST_COUNT);
  const speeds = new Float32Array(DUST_COUNT);
  const alphas = new Float32Array(DUST_COUNT);

  const refUp = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3().crossVectors(initialDir, refUp).normalize();
  const perp = new THREE.Vector3().crossVectors(side, initialDir).normalize();
  const p = new THREE.Vector3();

  for (let i = 0; i < DUST_COUNT; i++) {
    const spec = SHAFT_SPECS[i % SHAFT_SPECS.length];
    const t = 0.06 + rand() * 0.68;
    const radiusAtT = THREE.MathUtils.lerp(spec.topRadius, spec.bottomRadius, t);
    const radial = Math.sqrt(rand()) * radiusAtT * 1.05;
    const angle = rand() * Math.PI * 2;

    p.copy(spec.origin)
      .addScaledVector(initialDir, spec.length * t)
      .addScaledVector(side, Math.cos(angle) * radial)
      .addScaledVector(perp, Math.sin(angle) * radial);

    p.x = THREE.MathUtils.clamp(p.x, 0.55, 3.85);
    p.y = THREE.MathUtils.clamp(p.y, 0.45, 2.65);
    p.z = THREE.MathUtils.clamp(p.z, 0.24, 3.60);

    positions[i * 3] = p.x;
    positions[i * 3 + 1] = p.y;
    positions[i * 3 + 2] = p.z;

    sizes[i] = 0.08 + Math.pow(rand(), 2.0) * 0.12;
    phases[i] = rand() * Math.PI * 2;
    speeds[i] = 0.26 + rand() * 0.40;
    alphas[i] = (0.30 + rand() * 0.55) * THREE.MathUtils.lerp(0.45, 1.0, 1.0 - t * 0.65);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geometry.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));

  const pixelRatio = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: initialColor.clone() },
      uOpacity: { value: initialOpacity },
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
    },
    vertexShader: DUST_VERTEX_SHADER,
    fragmentShader: DUST_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: true,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'SunlitDustMotes';
  points.frustumCulled = false;
  points.renderOrder = 11;

  return { dustPoints: points, dustMaterial: material };
}

export function buildAtmosphere(scene) {
  const group = new THREE.Group();
  group.name = 'KidsAtmosphere';

  const initialPreset = MOOD_PRESETS.day;
  const currentColor = new THREE.Color(initialPreset.color);
  const targetColor = new THREE.Color(initialPreset.color);
  const currentDir = initialPreset.dir.clone();
  const targetDir = initialPreset.dir.clone();
  const orientQuat = new THREE.Quaternion();

  let currentBeamOpacity = initialPreset.beamOpacity;
  let targetBeamOpacity = initialPreset.beamOpacity;
  let currentDustOpacity = initialPreset.dustOpacity;
  let targetDustOpacity = initialPreset.dustOpacity;
  let elapsed = 0;

  const { shaftsGroup, shafts } = createSunbeamShafts(currentColor, currentBeamOpacity, currentDir);
  const { dustPoints, dustMaterial } = createDustMotes(currentColor, currentDustOpacity, currentDir);

  group.add(shaftsGroup, dustPoints);
  if (scene) scene.add(group);

  function syncUniforms() {
    orientQuat.setFromUnitVectors(DOWN_AXIS, currentDir);
    for (let i = 0; i < shafts.length; i++) {
      const { mesh, material, spec } = shafts[i];
      mesh.position.copy(spec.origin).addScaledVector(currentDir, spec.length * 0.5);
      mesh.quaternion.copy(orientQuat);
      material.uniforms.uColor.value.copy(currentColor);
      material.uniforms.uBeamDir.value.copy(currentDir);
      material.uniforms.uOpacity.value = currentBeamOpacity;
      material.uniforms.uTime.value = elapsed;
    }
    dustMaterial.uniforms.uColor.value.copy(currentColor);
    dustMaterial.uniforms.uOpacity.value = currentDustOpacity;
    dustMaterial.uniforms.uTime.value = elapsed;

    shaftsGroup.visible = dustPoints.visible = currentBeamOpacity > 0.0003 || currentDustOpacity > 0.0003;
  }

  function setMood(moodKey) {
    const preset = MOOD_PRESETS[moodKey];
    if (!preset) return;
    targetColor.setHex(preset.color);
    targetBeamOpacity = preset.beamOpacity;
    targetDustOpacity = preset.dustOpacity;
    targetDir.copy(preset.dir);

  }

  function update(dt = 0.016) {
    const safeDt = Math.min(Math.max(dt || 0, 0), 0.1);
    elapsed += safeDt;

    const blend = 1.0 - Math.exp(-DAMP_LAMBDA * safeDt);
    currentColor.lerp(targetColor, blend);
    currentDir.lerp(targetDir, blend).normalize();
    currentBeamOpacity += (targetBeamOpacity - currentBeamOpacity) * blend;
    currentDustOpacity += (targetDustOpacity - currentDustOpacity) * blend;

    if (targetBeamOpacity === 0 && currentBeamOpacity < 0.0003) currentBeamOpacity = 0;
    if (targetDustOpacity === 0 && currentDustOpacity < 0.0003) currentDustOpacity = 0;

    syncUniforms();
  }

  syncUniforms();

  return { group, setMood, update };
}
