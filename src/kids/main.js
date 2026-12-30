import { filterMetalTrim } from '../edgeFiltering.js';
import { optimizeLocalLights } from './performance.js';
import { approachKids } from './navigation.js';
import { bindStick, pickRoom, walkAnimation } from './explore.js';
import { renderer } from '../renderer.js';
import { loader } from '../textureLoader.js';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { N8AOPass } from 'n8ao';
import villaEnvHdrUrl from '../textures/villa-env.hdr';
import { createKidsMaterials } from './materials.js';
import { buildKidsSuite } from './scene.js';
import { MAP, SUITE_W, SUITE_D, EYE_H } from './layout.js';

async function loadVillaEnvironment(r) {
  const pmrem = new THREE.PMREMGenerator(r);
  pmrem.compileEquirectangularShader();
  const hdrTex = await new RGBELoader().loadAsync(villaEnvHdrUrl);
  hdrTex.mapping = THREE.EquirectangularReflectionMapping;
  const envTex = pmrem.fromEquirectangular(hdrTex).texture;
  hdrTex.dispose();
  pmrem.dispose();
  return envTex;
}

const ArchPhotoGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVignette: { value: 0.52 },
    uContrast: { value: 1.016 },
    uWarmth: { value: 0.01 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uVignette, uContrast, uWarmth;
    varying vec2 vUv;
    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec2 stepUV = 1.0 / vec2(textureSize(tDiffuse, 0));
      vec3 across = texture2D(tDiffuse, vUv + vec2(stepUV.x, 0.0)).rgb +
                    texture2D(tDiffuse, vUv - vec2(stepUV.x, 0.0)).rgb;
      vec3 along  = texture2D(tDiffuse, vUv + vec2(0.0, stepUV.y)).rgb +
                    texture2D(tDiffuse, vUv - vec2(0.0, stepUV.y)).rgb;
      vec3 detail = tex.rgb - 0.25 * (across + along);
      float diff = length(detail) / (0.08 + length(tex.rgb));
      vec3 c = tex.rgb + 0.32 * detail * (1.0 - smoothstep(0.05, 0.24, diff));

      c.r *= (1.0 + uWarmth);
      c.b *= (1.0 - uWarmth * 0.72);
      c = max(vec3(0.0), (c - 0.18) * uContrast + 0.18);
      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(luma), c, 0.91);
      vec2 d = (vUv - 0.5) * vec2(1.25, 1.0);
      c *= mix(1.0 - uVignette, 1.0, 1.0 - smoothstep(0.24, 0.88, dot(d, d)));
      gl_FragColor = vec4(c, tex.a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      // Static fine grain breaks up banding in the warm plaster gradients.
      float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
      gl_FragColor.rgb += (grain - .5) * .011;
    }
  `,
};

const container = document.getElementById('viewport');
loader.dispose?.();

const mobile = matchMedia('(pointer: coarse)').matches;
const budgets = mobile ? { smooth: 1650000, high: 2450000, ultra: 3600000 } : { smooth: 2250000, high: 3800000, ultra: 6400000 };
let quality = 'high';
function renderScale(w, h) {
  return Math.min(Math.max(devicePixelRatio, quality === 'ultra' ? 2 : quality === 'high' ? 1.35 : 1), 2.25,
    Math.sqrt(budgets[quality] / (w * h)), renderer.capabilities.maxTextureSize / Math.max(w, h));
}
const pixelRatio = renderScale(innerWidth, innerHeight);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.74;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xebe4da);
const environment = loadVillaEnvironment(renderer);
const materials = createKidsMaterials(Math.min(16, renderer.capabilities.getMaxAnisotropy()));
scene.environmentRotation.y = Math.PI * 0.25;
scene.environmentIntensity = 0.18;

function roomFov(aspect) {
  return THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(0.72 / aspect)), 64, 106);
}
const camera = new THREE.PerspectiveCamera(roomFov(innerWidth / innerHeight), innerWidth / innerHeight, 0.08, 120);

const renderTarget = new THREE.WebGLRenderTarget(innerWidth * pixelRatio, innerHeight * pixelRatio, { type: THREE.HalfFloatType, samples: 0 });
const composer = new EffectComposer(renderer, renderTarget);
composer.setPixelRatio(pixelRatio);
composer.setSize(innerWidth, innerHeight);

const n8aoPass = new N8AOPass(scene, camera, innerWidth, innerHeight);
// Resolve silhouette coverage before AO and bloom amplify tiny highlights.
const gl = renderer.getContext();
const counts = format => Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES) || []);
const depths = counts(gl.DEPTH_COMPONENT24);
const coverage = Math.max(0, ...counts(gl.RGBA16F).filter(n => n <= 4 && depths.includes(n)));
function updateCoverage() {
  const target = n8aoPass.beautyRenderTarget;
  const samples = quality === 'smooth' ? 0 : coverage;
  if (target.samples === samples) return;
  target.dispose();
  target.samples = samples;
}
updateCoverage();
n8aoPass.configuration.gammaCorrection = false;
n8aoPass.autoDetectTransparency = false;
n8aoPass.configuration.aoRadius = 0.20;
n8aoPass.configuration.distanceFalloff = 1.15;
n8aoPass.configuration.intensity = 1.55;
n8aoPass.configuration.color = new THREE.Color(0x2a1b0e);
n8aoPass.configuration.aoSamples = 12;
n8aoPass.configuration.denoiseSamples = 6;
n8aoPass.configuration.denoiseRadius = 8;
n8aoPass.configuration.halfRes = true;
n8aoPass.configuration.depthMips = false;

const FireflyClampShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    varying vec2 vUv;
    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 c = max(vec3(0.0), tex.rgb);
      float peak = max(c.r, max(c.g, c.b));
      if (peak > 3.6) c *= (3.6 / peak);
      gl_FragColor = vec4(c, tex.a);
    }
  `,
};

const bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.05, 0.24, 1.52);
const gradePass = new ShaderPass(ArchPhotoGradeShader);
composer.addPass(n8aoPass);
composer.addPass(new ShaderPass(FireflyClampShader));
composer.addPass(bloomPass);
bloomPass.setSize(Math.floor(innerWidth * pixelRatio * 0.5), Math.floor(innerHeight * pixelRatio * 0.5));
composer.addPass(gradePass);
composer.addPass(new OutputPass());
composer.addPass(new SMAAPass());

const [env, mats] = await Promise.all([environment, materials]);
scene.environment = env;
const world = buildKidsSuite(scene, mats, {
  renderer,
  bloomPass,
  onMoodBloom(bloomStrength) {
    bloomPass.strength = Math.min(0.11, bloomStrength);
  },
});

filterMetalTrim(scene);
optimizeLocalLights(scene);
document.getElementById('startup')?.remove();

let mode = 'walk';
let activeViewId = 'hero';
let lightingMode = 'day';
let yaw = 0, pitch = 0, targetYaw = 0, targetPitch = 0;
const orbitTarget = new THREE.Vector3(2.8, 0.85, 4.6);
let orbitRadius = 14.5, orbitTheta = 0.72, orbitPhi = 0.78;
let targetOrbitRadius = orbitRadius, targetOrbitTheta = orbitTheta, targetOrbitPhi = orbitPhi;
let transition = null;
let tourRunning = false, tourIndex = 0, tourWaitTimer = 0;
let dirty = true;
const keys = new Set();
const walkVelocity = new THREE.Vector3();
const desiredVelocity = new THREE.Vector3();
let framing = 0;
let pointerMoved = 0, walking = null, scrollSpeed = 0;
function markDirty(shadow = false) {
  dirty = true;
  if (shadow) renderer.shadowMap.needsUpdate = true;
}

function syncAnglesFromLookAt(pos, target) {
  const dir = target.clone().sub(pos).normalize();
  yaw = targetYaw = Math.atan2(-dir.x, -dir.z);
  pitch = targetPitch = Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1));
}

function goToView(id, duration = 0.75) {
  const v = world.views.find((x) => x.id === id);
  if (!v) return;
  walking = null;
  marker.visible = false;
  scrollSpeed = 0;
  walkVelocity.set(0, 0, 0);
  document.getElementById('walk-stick').hidden = v.mode === 'orbit';
  activeViewId = v.id;
  const ceilingChanged = mode !== v.mode;
  mode = v.mode;
  world.setCeilingVisible(v.showCeiling !== false);
  const endPos = new THREE.Vector3(...v.pos);
  const endFraming = v.id === 'hero' ? 1 : 0;
  const target = new THREE.Vector3(...v.target);
  const m = new THREE.Matrix4().lookAt(endPos, target, new THREE.Vector3(0, 1, 0));
  const endQuat = new THREE.Quaternion().setFromRotationMatrix(m);
  if (v.mode === 'orbit') {
    const off = endPos.clone().sub(target);
    orbitTarget.copy(target);
    orbitRadius = targetOrbitRadius = off.length();
    orbitTheta = targetOrbitTheta = Math.atan2(off.x, off.z);
    orbitPhi = targetOrbitPhi = Math.acos(THREE.MathUtils.clamp(off.y / orbitRadius, -0.95, 0.95));
  }
  if (duration <= 0) {
    framing = endFraming;
    camera.position.copy(endPos);
    camera.quaternion.copy(endQuat);
    if (v.mode === 'walk') syncAnglesFromLookAt(endPos, target);
    transition = null;
  } else {
    transition = { startPos: camera.position.clone(), endPos, startQuat: camera.quaternion.clone(), endQuat, target, startFraming: framing, endFraming, elapsed: 0, duration };
  }
  updateActiveViewUI();
  markDirty(ceilingChanged);
}
window.__kidsGoInstant = (id) => goToView(id, 0);
window.__kidsWorld = world;

const viewListEl = document.getElementById('view-list');
const storageEl = document.getElementById('storage');
const minimapPanel = document.getElementById('minimap-panel');
const customPanel = document.getElementById('custom-panel');
const toastEl = document.getElementById('toast-pill');
let toastTimer = 0;

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 2000);
}

world.views.forEach((v) => {
  const b = document.createElement('button');
  b.className = 'view-item';
  b.dataset.viewId = v.id;
  b.textContent = v.name;
  b.addEventListener('click', () => { stopTour(); goToView(v.id); });
  viewListEl.appendChild(b);
});

function updateActiveViewUI() {
  document.querySelectorAll('.view-item').forEach((el) => el.classList.toggle('active', el.dataset.viewId === activeViewId));
}
function syncStorageUI() {
  storageEl.hidden = !world.wardrobes.active;
}

document.getElementById('view-list-toggle').onclick = () => {
  const closed = viewListEl.classList.toggle('collapsed');
  document.getElementById('view-list-toggle').setAttribute('aria-expanded', String(!closed));
  document.getElementById('view-list-toggle').classList.toggle('collapsed');
};
document.getElementById('toolbar-collapse').onclick = () => document.getElementById('toolbar').classList.toggle('collapsed');
document.getElementById('btn-help').onclick = () => document.getElementById('help-overlay').classList.toggle('hidden');
document.getElementById('help-close').onclick = () => document.getElementById('help-overlay').classList.add('hidden');
document.getElementById('btn-minimap').onclick = () => { minimapPanel.classList.toggle('hidden'); markDirty(); };
document.getElementById('minimap-close').onclick = () => minimapPanel.classList.add('hidden');
document.getElementById('btn-customizer').onclick = () => customPanel.classList.toggle('hidden');
document.getElementById('custom-close').onclick = () => customPanel.classList.add('hidden');
document.querySelectorAll('.map-pin').forEach((p) => p.addEventListener('click', () => { stopTour(); goToView(p.dataset.view); }));
document.querySelectorAll('[data-drawer]').forEach((b) => b.onclick = () => { world.wardrobes.toggleDrawer(Number(b.dataset.drawer)); markDirty(true); });
document.getElementById('clothes').onclick = () => { world.wardrobes.toggleContents(); document.getElementById('clothes').textContent = world.wardrobes.filled ? 'Hide clothes' : 'Show clothes'; markDirty(); };
document.getElementById('shut').onclick = () => { world.wardrobes.close(); syncStorageUI(); markDirty(true); };

function applyMood(k, silent = false) {
  lightingMode = k;
  world.setLightingMode(k);
  markDirty(true);
  document.querySelectorAll('[data-mood]').forEach((b) => b.classList.toggle('active', b.dataset.mood === k));
  if (!silent) showToast(`Lighting: ${k}`);
}
document.querySelectorAll('[data-curtain]').forEach((b) => b.onclick = () => {
  world.curtains.setState(b.dataset.curtain);
  document.querySelectorAll('[data-curtain]').forEach((x) => x.classList.toggle('active', x === b));
  markDirty(true);
  showToast(`Drapes: ${b.dataset.curtain}`);
});
document.getElementById('btn-study-lamps')?.addEventListener('click', (e) => {
  world.toggleStudyLamps();
  e.currentTarget.classList.toggle('active', world.studyLampsOn);
  showToast(world.studyLampsOn ? 'Study Lamps: ON' : 'Study Lamps: OFF');
  markDirty();
});
document.getElementById('btn-door-d1')?.addEventListener('click', () => {
  world.toggleDoor();
  markDirty(true);
  showToast(world.doorOpen ? 'Door D1: Open' : 'Door D1: Closed');
});
document.querySelectorAll('[data-mood]').forEach((b) => b.onclick = () => applyMood(b.dataset.mood));
document.getElementById('btn-lighting').onclick = () => {
  const order = ['day', 'golden', 'evening', 'night'];
  applyMood(order[(order.indexOf(lightingMode) + 1) % order.length]);
};
document.querySelectorAll('[data-circuit]').forEach((b) => b.onclick = () => {
  const on = !b.classList.contains('active');
  b.classList.toggle('active', on);
  world.setCircuit(b.dataset.circuit, on);
  markDirty();
  showToast(`${b.textContent.trim()}: ${on ? 'ON' : 'OFF'}`);
});
document.querySelectorAll('[data-tone]').forEach((b) => b.onclick = () => {
  document.querySelectorAll('[data-tone]').forEach((x) => x.classList.remove('active'));
  b.classList.add('active');
  mats.setBacklightTone(b.dataset.tone);
  world.setLightingMode(lightingMode);
  markDirty();
});
document.querySelectorAll('[data-floor]').forEach((b) => b.onclick = () => {
  document.querySelectorAll('[data-floor]').forEach((x) => x.classList.remove('active'));
  b.classList.add('active');
  mats.setFloorFinish(b.dataset.floor);
  document.getElementById('finish-floor').textContent = b.textContent.trim();
  markDirty();
});
document.querySelectorAll('[data-wall]').forEach((b) => b.onclick = () => {
  document.querySelectorAll('[data-wall]').forEach((x) => x.classList.remove('active'));
  b.classList.add('active');
  mats.setWallFinish(b.dataset.wall);
  document.getElementById('finish-wall').textContent = b.dataset.wall === 'cream' ? 'Carved ivory plaster' : b.textContent.trim();
  markDirty();
});
document.querySelectorAll('[data-quality]').forEach((b) => b.onclick = () => {
  quality = b.dataset.quality;
  updateCoverage();
  document.querySelectorAll('[data-quality]').forEach((x) => x.classList.toggle('active', x === b));
  resizeView();
});

function startTour() {
  interrupt();
  tourRunning = true;
  document.getElementById('btn-tour').classList.add('active');
  document.getElementById('tour-banner').classList.remove('hidden');
  tourIndex = Math.max(0, world.views.findIndex((v) => v.id === activeViewId));
  tourWaitTimer = 0.5;
}
function stopTour() {
  tourRunning = false;
  document.getElementById('btn-tour').classList.remove('active');
  document.getElementById('tour-banner').classList.add('hidden');
}
document.getElementById('btn-tour').onclick = () => (tourRunning ? stopTour() : startTour());
// A square, live camera view retains the reference composition on any display.
const frameButton = document.getElementById('btn-frame');
let squareFrame = false;
frameButton.onclick = () => {
  squareFrame = !squareFrame;
  frameButton.classList.toggle('active', squareFrame);
  frameButton.setAttribute('aria-pressed', String(squareFrame));
  if (squareFrame) {
    stopTour();
    goToView('hero', 0);
  }
  resizeView();
};
document.getElementById('btn-screenshot').onclick = () => {
  composer.render();
  const a = document.createElement('a');
  a.download = `villa-512-kids-${activeViewId}.png`;
  a.href = renderer.domElement.toDataURL('image/png');
  a.click();
};
document.getElementById('btn-fullscreen').onclick = () => {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  else document.exitFullscreen?.().catch(() => {});
};

function resizeView() {
  const edge = Math.min(innerWidth, innerHeight);
  const w = squareFrame ? edge : innerWidth, h = squareFrame ? edge : innerHeight;
  const pr = renderScale(w, h);
  camera.aspect = w / h;
  camera.fov = roomFov(camera.aspect);
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h);
  composer.setPixelRatio(pr);
  composer.setSize(w, h);
  bloomPass.setSize(Math.max(1, Math.floor(w * pr * 0.5)), Math.max(1, Math.floor(h * pr * 0.5)));
  markDirty();
}
addEventListener('resize', resizeView);

const canvas = renderer.domElement;
const touches = new Map();
const walkingKeys = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight']);
const walkSpeed = new THREE.Vector2();
const axis = bindStick(document.getElementById('walk-stick'), interrupt);
const marker = new THREE.Mesh(new THREE.RingGeometry(.10,.125,40),
  new THREE.MeshBasicMaterial({ color: 0xffdc91, transparent: true, opacity: .86, depthWrite: false }));
marker.rotation.x = -Math.PI / 2;
marker.visible = false;
scene.add(marker);

function interrupt() {
  stopTour();
  scrollSpeed = 0;
  walkVelocity.set(0, 0, 0);
  if (walking || transition) {
    // Never leave a free camera above the roof during a Dollhouse transfer.
    if (transition && (mode === 'orbit' || camera.position.y > 3.05)) {
      camera.position.copy(transition.endPos);
      camera.quaternion.copy(transition.endQuat);
    }
    if (mode === 'orbit') {
      const off = camera.position.clone().sub(orbitTarget);
      orbitRadius = targetOrbitRadius = off.length();
      orbitTheta = targetOrbitTheta = Math.atan2(off.x, off.z);
      orbitPhi = targetOrbitPhi = Math.acos(off.y / orbitRadius);
    } else {
      syncAnglesFromLookAt(camera.position, camera.getWorldDirection(new THREE.Vector3()).add(camera.position));
    }
    walking = transition = null;
    marker.visible = false;
    markDirty();
  }
}

function visit(hit) {
  if (!hit) return;
  if (hit.door) {
    world.toggleDoor();
  } else if (hit.studyLamp) {
    world.toggleStudyLamps();
    document.getElementById('btn-study-lamps')?.classList.toggle('active', world.studyLampsOn);
    showToast(world.studyLampsOn ? 'Study Lamps: ON' : 'Study Lamps: OFF');
  } else if (hit.studyDrawer) {
    world.studyDesks.interact(hit.studyDrawer);
    showToast('Study desk drawer toggled');
  } else if (hit.storage) {
    world.wardrobes.interact(hit.storage);
    syncStorageUI();
  } else if (hit.lamp) {
    document.querySelector('[data-circuit="lamps"]').click();
  } else if (mode === 'orbit') {
    mode = 'walk';
    world.setCeilingVisible(true);
    const target = new THREE.Vector3(3.32, EYE_H, 2.44);
    const endQuat = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().lookAt(hit.end, target, camera.up));
    transition = { startPos: camera.position.clone(), endPos: hit.end, startQuat: camera.quaternion.clone(),
      endQuat, target, startFraming: framing, endFraming: 0, elapsed: 0, duration: 1.05 };
    document.getElementById('walk-stick').hidden = false;
  } else {
    targetPitch = pitch;
    targetYaw = yaw;
    walking = walkAnimation(camera, hit);
    marker.position.set(hit.end.x, .024, hit.end.z);
    marker.visible = true;
  }
  markDirty(!!hit.storage || !!hit.studyDrawer || !!transition);
}

document.getElementById('minimap-svg').addEventListener('click', e => {
  if (e.target.closest('.map-pin')) return;
  const local = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM().inverse());
  const point = new THREE.Vector3((local.x - MAP.x) * SUITE_W / MAP.width, 0, (local.y - MAP.z) * SUITE_D / MAP.depth);
  if (point.x < 0 || point.x > SUITE_W || point.z < 0 || point.z > SUITE_D) return;
  interrupt();
  if (mode === 'orbit') {
    point.y = EYE_H;
    world.clampWalkPosition(point);
    visit({ end: point });
  } else {
    visit(approachKids(camera.position, point, EYE_H));
  }
  if (mobile) minimapPanel.classList.add('hidden');
});

const span = () => {
  const [a,b] = touches.values();
  return Math.hypot(a.x - b.x, a.y - b.y);
};
canvas.onpointerdown = e => {
  if (e.button !== 0) return;
  interrupt();
  canvas.setPointerCapture(e.pointerId);
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  pointerMoved = touches.size > 1 ? Infinity : 0;
};
canvas.onpointermove = e => {
  const last = touches.get(e.pointerId);
  if (!last) return;
  const before = touches.size === 2 ? span() : 0;
  const dx = e.clientX - last.x, dy = e.clientY - last.y;
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  pointerMoved += Math.hypot(dx, dy);
  if (touches.size === 2) {
    zoom((before - span()) * 3);
  } else if (mode === 'orbit') {
    targetOrbitTheta -= dx * .0055;
    targetOrbitPhi = THREE.MathUtils.clamp(targetOrbitPhi - dy * .0045, .22, Math.PI * .46);
  } else {
    targetYaw -= dx * .0034;
    targetPitch = THREE.MathUtils.clamp(targetPitch - dy * .003, -1.15, 1.15);
  }
  markDirty();
};
canvas.onpointerup = e => {
  if (touches.delete(e.pointerId) && pointerMoved < 6) visit(pickRoom(world, camera, canvas, e, mode === 'orbit'));
};
canvas.onlostpointercapture = e => touches.delete(e.pointerId);
addEventListener('blur', () => { keys.clear(); touches.clear(); scrollSpeed = 0; walkVelocity.set(0, 0, 0); });

function zoom(delta) {
  if (walking || transition || tourRunning) interrupt();
  if (mode === 'orbit') targetOrbitRadius = THREE.MathUtils.clamp(targetOrbitRadius + delta * .012, 4.2, 18);
  else scrollSpeed = THREE.MathUtils.clamp(scrollSpeed - delta * .018, -4.5, 4.5);
  markDirty();
}
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  zoom(e.deltaY * (e.deltaMode === 1 ? 16 : 1));
}, { passive: false });

addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (walkingKeys.has(e.code)) {
    e.preventDefault();
    if (walking || transition || tourRunning) interrupt();
    keys.add(e.code);
    return;
  }
  if (e.repeat) return;
  const actions = { KeyM:'btn-minimap', KeyC:'btn-customizer', KeyH:'btn-help', KeyP:'btn-screenshot', KeyF:'btn-fullscreen' };
  if (actions[e.code]) document.getElementById(actions[e.code]).click();
  if (e.key === '?') document.getElementById('btn-help').click();
  if (e.key === 'Escape') {
    interrupt();
    document.getElementById('help-overlay').classList.add('hidden');
    customPanel.classList.add('hidden');
    minimapPanel.classList.add('hidden');
    document.getElementById('shut').click();
    world.studyDesks?.closeAll();
  }
  if (e.code === 'Home' || /^[0-9]$/.test(e.key)) {
    e.preventDefault();
    stopTour();
    const view = e.code === 'Home' ? world.views[0] : world.views[(Number(e.key) + 9) % 10];
    goToView(view.id);
  }
});
addEventListener('keyup', e => keys.delete(e.code));

// Hash routing
const hash = location.hash.replace(/^#/, '');
const vm = hash.match(/view=([a-z_]+)/i);
goToView(vm && world.views.some((v) => v.id === vm[1]) ? vm[1] : 'hero', 0);
const mm = hash.match(/mood=([a-z]+)/i);
if (mm) applyMood(mm[1], true);
if (!vm) {
  const hint = document.getElementById('walk-hint');
  hint.textContent = mobile ? 'Tap to walk · Drag to look · Use the stick to move' : 'Click to walk · Drag to look · WASD to move';
  hint.hidden = false;
  const hide = () => { hint.hidden = true; };
  addEventListener('pointerdown', hide, { once: true });
  addEventListener('keydown', hide, { once: true });
  setTimeout(hide, 5500);
}

const mapDot = document.getElementById('map-cam-dot');
const mapCone = document.getElementById('map-cam-cone');
function updateMinimap() {
  if (minimapPanel.classList.contains('hidden')) return;
  const sx = THREE.MathUtils.clamp((camera.position.x / SUITE_W) * MAP.width + MAP.x, 22, 158);
  const sy = THREE.MathUtils.clamp((camera.position.z / SUITE_D) * MAP.depth + MAP.z, 18, MAP.depth + MAP.z - 2);
  mapDot.setAttribute('cx', sx.toFixed(1));
  mapDot.setAttribute('cy', sy.toFixed(1));
  const fwd = forward.set(0, 0, -1).applyQuaternion(camera.quaternion);
  const a = Math.atan2(fwd.z, fwd.x);
  const r = 22, sp = 0.45;
  mapCone.setAttribute('points', `${sx},${sy} ${(sx + Math.cos(a - sp) * r).toFixed(1)},${(sy + Math.sin(a - sp) * r).toFixed(1)} ${(sx + Math.cos(a + sp) * r).toFixed(1)},${(sy + Math.sin(a + sp) * r).toFixed(1)}`);
}

const look = new THREE.Euler(0, 0, 0, 'YXZ');
const forward = new THREE.Vector3(), right = new THREE.Vector3(), previousPosition = new THREE.Vector3();
let lastShadow = 0, pendingShadow = false;
let lastMs = performance.now();
function animate(now = performance.now()) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastMs) / 1000, 0.05);
  lastMs = now;
  let moving = world.wardrobes.update(dt);
  if (world.studyDesks?.update(dt)) moving = true;
  if (world.updateDoor(dt)) moving = true;
  if (world.curtains.update(dt)) moving = true;
  if (world.lightingDirector.update(dt)) moving = true;
  if (world.atmosphere.update(dt)) moving = true;

  // Only moving objects and light changes invalidate the cached shadow map.
  // Flush the last update even if the camera keeps moving.
  if (moving) pendingShadow = true;
  if (pendingShadow && (!moving || now - lastShadow > 140)) {
    dirty = true;
    pendingShadow = false;
    renderer.shadowMap.needsUpdate = true;
    lastShadow = now;
  }
  if (walking) {
    if (walking(dt)) interrupt();
    moving = true;
  } else if (transition) {
    transition.elapsed += dt;
    const t = Math.min(1, transition.elapsed / transition.duration);
    const e = t * t * t * (t * (t * 6 - 15) + 10);
    framing = THREE.MathUtils.lerp(transition.startFraming, transition.endFraming, e);
    camera.position.lerpVectors(transition.startPos, transition.endPos, e);
    camera.quaternion.slerpQuaternions(transition.startQuat, transition.endQuat, e);
    if (t >= 1) {
      if (mode === 'walk') syncAnglesFromLookAt(camera.position, transition.target);
      transition = null;
    }
    moving = true;
  } else if (mode === 'orbit') {
    const k = 1 - Math.exp(-16 * dt);
    if (Math.abs(targetOrbitRadius - orbitRadius) > 0.005 || Math.abs(targetOrbitTheta - orbitTheta) > 0.001 || Math.abs(targetOrbitPhi - orbitPhi) > 0.001) moving = true;
    orbitRadius += (targetOrbitRadius - orbitRadius) * k;
    orbitTheta += (targetOrbitTheta - orbitTheta) * k;
    orbitPhi += (targetOrbitPhi - orbitPhi) * k;
    camera.position.set(
      orbitTarget.x + orbitRadius * Math.sin(orbitPhi) * Math.sin(orbitTheta),
      orbitTarget.y + orbitRadius * Math.cos(orbitPhi),
      orbitTarget.z + orbitRadius * Math.sin(orbitPhi) * Math.cos(orbitTheta)
    );
    camera.lookAt(orbitTarget);
  } else {
    const k = 1 - Math.exp(-16 * dt);
    if (Math.abs(targetYaw - yaw) > 0.0001 || Math.abs(targetPitch - pitch) > 0.0001) moving = true;
    yaw += (targetYaw - yaw) * k;
    pitch += (targetPitch - pitch) * k;
    camera.quaternion.setFromEuler(look.set(pitch, yaw, 0));

    const moveZ = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const moveX = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    // Ease into and out of motion in world space, including after key release.
    walkSpeed.set(moveX + axis.x, moveZ - axis.y).clampLength(0, 1).multiplyScalar(1.75);
    walkSpeed.y += scrollSpeed;
    scrollSpeed *= Math.exp(-9 * dt);
    if (Math.abs(scrollSpeed) < .01) scrollSpeed = 0;
    forward.set(0, 0, -1).applyQuaternion(camera.quaternion);
    forward.y = 0;
    forward.normalize();
    right.crossVectors(forward, camera.up);
    desiredVelocity.copy(forward).multiplyScalar(walkSpeed.y).addScaledVector(right, walkSpeed.x);
    walkVelocity.lerp(desiredVelocity, 1 - Math.exp(-11 * dt));
    if (walkVelocity.lengthSq() > 1e-5) {
      previousPosition.copy(camera.position);
      camera.position.addScaledVector(walkVelocity, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, EYE_H, 11, dt);
      world.clampWalkPosition(camera.position, previousPosition);
      if (!camera.position.equals(previousPosition)) moving = true;
    }
  }

  if (tourRunning && !transition) {
    tourWaitTimer -= dt;
    if (tourWaitTimer <= 0) {
      tourIndex = (tourIndex + 1) % (world.views.length - 1);
      goToView(world.views[tourIndex].id, 1.4);
      tourWaitTimer = 3.2;
    }
  }

  if (dirty || moving) {
    dirty = false;
    // Shift the lens for a level architectural photograph with parallel verticals.
    // Only preset transitions change the lens. Walking keeps the horizon fixed.
    const focal = 495 * THREE.MathUtils.clamp(camera.aspect ** 0.32, 0.85, 1.10);
    const photoFov = THREE.MathUtils.radToDeg(2 * Math.atan(512 / focal));
    camera.fov = THREE.MathUtils.lerp(roomFov(camera.aspect), photoFov, framing);
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8] -= framing * 28 / 1024 / Math.max(0.9, camera.aspect);
    camera.projectionMatrix.elements[9] += framing * 36 / 1024;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    // Resolution, lighting and edge smoothing stay fixed until resize or a quality change.
    composer.render();
    updateMinimap();
  }
}
animate();
