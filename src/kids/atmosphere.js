import * as THREE from 'three';

// Architectural mood presets: ultra-subtle morning light in day, rich honey amber in golden, off at night.
const MOOD_PRESETS = {
  day: {
    color: 0xfff4dc,
    beamOpacity: 0.042,
    dustOpacity: 0.44,
  },
  golden: {
    color: 0xffb866,
    beamOpacity: 0.068,
    dustOpacity: 0.62,
  },
  evening: {
    color: 0xff9d5c,
    beamOpacity: 0.0,
    dustOpacity: 0.0,
  },
  night: {
    color: 0x445880,
    beamOpacity: 0.0,
    dustOpacity: 0.0,
  },
};

// Shared parallel sun direction aligned from the upper north window (Z≈0.22)
// diagonally across the bedroom air toward the oak floor and bed duvet.
const SUN_DIR = new THREE.Vector3(0.40, -0.58, 0.71).normalize();

// Three feathered shafts entering through the left & right window bays (WINDOW: 0.779..3.308, center mullion ≈ 2.044).
const SHAFT_SPECS = [
  {
    name: 'MorningSunbeam_West',
    origin: new THREE.Vector3(1.14, 2.78, 0.22),
    length: 4.55,
    topRadius: 0.24,
    bottomRadius: 0.62,
    weight: 0.94,
    ribPhase: 0.4,
  },
  {
    name: 'MorningSunbeam_Center',
    origin: new THREE.Vector3(1.72, 2.90, 0.22),
    length: 4.82,
    topRadius: 0.28,
    bottomRadius: 0.74,
    weight: 1.06,
    ribPhase: 1.7,
  },
  {
    name: 'MorningSunbeam_East',
    origin: new THREE.Vector3(2.58, 2.76, 0.22),
    length: 4.28,
    topRadius: 0.25,
    bottomRadius: 0.64,
    weight: 0.86,
    ribPhase: 3.1,
  },
];

const DUST_COUNT = 140;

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

    // Smooth Fresnel silhouette falloff so edges melt seamlessly from every angle
    float ndv = abs(dot(N, V));
    float edgeFade = pow(ndv, 2.35);

    // Fade completely when looking straight down (e.g., dollhouse) or straight down the shaft axis
    float overheadFade = 1.0 - smoothstep(0.60, 0.88, abs(V.y));
    float axisPerp = length(cross(normalize(uBeamDir), V));
    float axisFade = smoothstep(0.16, 0.56, axisPerp);

    // Soft entry feather inside the sheer drapes & graceful dissipation before floor/duvet
    // MSAA can extrapolate UVs past the rim. Negative fractional powers produce black pixels.
    float height = clamp(vUv.y, 0.0, 1.0);
    float topFade = 1.0 - smoothstep(0.80, 1.0, height);
    float bottomFade = smoothstep(0.0, 0.38, vUv.y);
    float heightAtten = mix(0.24, 1.0, pow(height, 0.8));

    // World-space soft boundary fades so beams never clip sharply on floor or feature wall
    float floorFade = smoothstep(0.08, 0.62, vWorldPos.y);
    float eastWallFade = 1.0 - smoothstep(3.98, 4.38, vWorldPos.x);

    // Subtle diverging curtain-fold rib modulation (seam-free cross-section coordinate)
    float radialLen = max(0.05, length(vLocalPos.xz));
    float across = vLocalPos.x / radialLen;
    float pleatA = sin(across * 9.5 + uRibPhase) * 0.5 + 0.5;
    float pleatB = sin(across * 19.0 - uRibPhase * 0.6 + uTime * 0.06) * 0.5 + 0.5;
    float curtainRibs = mix(0.68, 1.0, pleatA * 0.72 + pleatB * 0.28);

    // Imperceptible slow atmospheric breath
    float breath = 0.94 + 0.06 * sin(uTime * 0.32 + vUv.y * 4.2 + uRibPhase);

    // Scale by 0.52 to compensate for DoubleSide front+back additive overlap
    float alpha = uOpacity * (uWeight * 0.52)
                * edgeFade * overheadFade * axisFade
                * topFade * bottomFade * heightAtten
                * floorFade * eastWallFade
                * curtainRibs * breath;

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

    // Gentle sinusoidal buoyancy & lazy horizontal drift inside the sunbeams
    p.x += sin(t * 0.41 + p.y * 1.65) * 0.055;
    p.y += sin(t * 0.27 + p.x * 1.35) * 0.075 + cos(t * 0.16 + aPhase) * 0.025;
    p.z += cos(t * 0.35 + p.x * 1.50) * 0.055;

    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    float dist = max(0.25, -mvPosition.z);
    gl_Position = projectionMatrix * mvPosition;

    float pointPx = (aSize * uPixelRatio * 28.0) / dist;
    gl_PointSize = clamp(pointPx, 1.5, 11.0);

    float nearFade = smoothstep(0.32, 0.92, -mvPosition.z);
    float farFade = 1.0 - smoothstep(4.8, 7.2, -mvPosition.z);
    vTwinkle = 0.56 + 0.44 * sin(uTime * (0.62 + aSpeed * 0.85) + aPhase * 3.17);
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

    // Soft circular bokeh halo with a delicate sunlit speck core
    float halo = 1.0 - smoothstep(0.06, 0.5, r);
    float core = pow(max(0.0, 1.0 - r * 2.0), 2.8);
    float shape = halo * 0.46 + core * 0.54;

    float alpha = uOpacity * vAlpha * vTwinkle * shape;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

function createSunbeamShafts(initialColor, initialOpacity) {
  const shaftsGroup = new THREE.Group();
  shaftsGroup.name = 'MorningSunbeamShafts';
  const materials = [];
  const downAxis = new THREE.Vector3(0, -1, 0);
  const orientQuat = new THREE.Quaternion().setFromUnitVectors(downAxis, SUN_DIR);

  for (const spec of SHAFT_SPECS) {
    const geometry = new THREE.CylinderGeometry(
      spec.topRadius,
      spec.bottomRadius,
      spec.length,
      32,
      16,
      true
    );

    const material = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: initialColor.clone() },
        uBeamDir: { value: SUN_DIR.clone() },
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
    mesh.position.copy(spec.origin).addScaledVector(SUN_DIR, spec.length * 0.5);
    mesh.quaternion.copy(orientQuat);
    mesh.renderOrder = 10;
    mesh.castShadow = false;
    mesh.receiveShadow = false;

    shaftsGroup.add(mesh);
    materials.push(material);
  }

  return { shaftsGroup, shaftMaterials: materials };
}

function createDustMotes(initialColor, initialOpacity) {
  const rand = mulberry32(51208);
  const positions = new Float32Array(DUST_COUNT * 3);
  const sizes = new Float32Array(DUST_COUNT);
  const phases = new Float32Array(DUST_COUNT);
  const speeds = new Float32Array(DUST_COUNT);
  const alphas = new Float32Array(DUST_COUNT);

  // Build an orthonormal basis perpendicular to SUN_DIR for volumetric sampling inside the beams
  const refUp = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3().crossVectors(SUN_DIR, refUp).normalize();
  const perp = new THREE.Vector3().crossVectors(side, SUN_DIR).normalize();
  const p = new THREE.Vector3();

  for (let i = 0; i < DUST_COUNT; i++) {
    const spec = SHAFT_SPECS[i % SHAFT_SPECS.length];
    const t = 0.06 + rand() * 0.84;
    const radiusAtT = THREE.MathUtils.lerp(spec.topRadius, spec.bottomRadius, t);
    const radial = Math.sqrt(rand()) * radiusAtT * 1.12;
    const angle = rand() * Math.PI * 2;

    p.copy(spec.origin)
      .addScaledVector(SUN_DIR, spec.length * t)
      .addScaledVector(side, Math.cos(angle) * radial)
      .addScaledVector(perp, Math.sin(angle) * radial);

    // Keep motes cleanly within the interior bedroom air volume
    p.x = THREE.MathUtils.clamp(p.x, 0.35, 4.18);
    p.y = THREE.MathUtils.clamp(p.y, 0.34, 2.98);
    p.z = THREE.MathUtils.clamp(p.z, 0.28, 4.20);

    positions[i * 3] = p.x;
    positions[i * 3 + 1] = p.y;
    positions[i * 3 + 2] = p.z;

    sizes[i] = 0.14 + Math.pow(rand(), 1.8) * 0.22;
    phases[i] = rand() * Math.PI * 2;
    speeds[i] = 0.32 + rand() * 0.48;
    // Gently brighter near upper sunlit zone, fainter near the floor
    alphas[i] = (0.35 + rand() * 0.65) * THREE.MathUtils.lerp(0.55, 1.0, 1.0 - t * 0.65);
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

  let currentBeamOpacity = initialPreset.beamOpacity;
  let targetBeamOpacity = initialPreset.beamOpacity;
  let currentDustOpacity = initialPreset.dustOpacity;
  let targetDustOpacity = initialPreset.dustOpacity;
  let elapsed = 0;

  const { shaftsGroup, shaftMaterials } = createSunbeamShafts(currentColor, currentBeamOpacity);
  const { dustPoints, dustMaterial } = createDustMotes(currentColor, currentDustOpacity);

  group.add(shaftsGroup, dustPoints);
  if (scene) scene.add(group);

  function syncUniforms() {
    for (const mat of shaftMaterials) {
      mat.uniforms.uColor.value.copy(currentColor);
      mat.uniforms.uOpacity.value = currentBeamOpacity;
      mat.uniforms.uTime.value = elapsed;
    }
    dustMaterial.uniforms.uColor.value.copy(currentColor);
    dustMaterial.uniforms.uOpacity.value = currentDustOpacity;
    dustMaterial.uniforms.uTime.value = elapsed;

    const visible = currentBeamOpacity > 0.0004 || currentDustOpacity > 0.0004;
    group.visible = visible;
  }

  function setMood(moodKey) {
    const preset = MOOD_PRESETS[moodKey];
    if (!preset) return;
    targetColor.setHex(preset.color);
    targetBeamOpacity = preset.beamOpacity;
    targetDustOpacity = preset.dustOpacity;
    // Wake the group immediately when fading back up from evening/night
    if (targetBeamOpacity > 0.0 || targetDustOpacity > 0.0) {
      group.visible = true;
    }
  }

  function update(dt = 0.016) {
    const safeDt = Math.min(Math.max(dt || 0, 0), 0.1);
    elapsed += safeDt;

    const blend = 1.0 - Math.exp(-3.4 * safeDt);
    currentColor.lerp(targetColor, blend);
    currentBeamOpacity += (targetBeamOpacity - currentBeamOpacity) * blend;
    currentDustOpacity += (targetDustOpacity - currentDustOpacity) * blend;

    if (targetBeamOpacity === 0 && currentBeamOpacity < 0.0004) currentBeamOpacity = 0;
    if (targetDustOpacity === 0 && currentDustOpacity < 0.0004) currentDustOpacity = 0;

    syncUniforms();
  }

  syncUniforms();

  return { group, setMood, update };
}
