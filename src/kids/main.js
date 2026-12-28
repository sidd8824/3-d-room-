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
import { SUITE_W, SUITE_D, EYE_H } from './layout.js';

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
      gl_FragColor.rgb += (grain - .5) * .019;
    }
  `,
};

const container = document.getElementById('viewport');
loader.dispose?.();
const gl = renderer.getContext();
const mobile = matchMedia('(pointer: coarse)').matches;
const budgets = mobile ? { smooth: 1450000, high: 2150000, ultra: 3200000 } : { smooth: 1950000, high: 3000000, ultra: 5700000 };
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
const supported = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES);
const depthSamples = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, gl.SAMPLES);
n8aoPass.beautyRenderTarget.samples = Array.from(supported || []).filter((n) => n <= 4 && depthSamples?.includes(n)).sort((a, b) => b - a)[0] || 0;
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

const bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.20, 0.54, 1.12);
const gradePass = new ShaderPass(ArchPhotoGradeShader);
composer.addPass(n8aoPass);
composer.addPass(bloomPass);
bloomPass.setSize(Math.floor(innerWidth * pixelRatio * 0.5), Math.floor(innerHeight * pixelRatio * 0.5));
composer.addPass(gradePass);
if (!n8aoPass.beautyRenderTarget.samples) {
  composer.addPass(new OutputPass());
  composer.addPass(new SMAAPass());
}

const [env, mats] = await Promise.all([environment, materials]);
scene.environment = env;
const world = buildKidsSuite(scene, mats, (bloomStrength) => {
  bloomPass.strength = bloomStrength * 0.42;
});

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
let isDragging = false, lastPointer = { x: 0, y: 0 }, pointerMoved = 0;
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

function markDirty(shadow = false) {
  dirty = true;
  if (shadow) renderer.shadowMap.needsUpdate = true;
}

function syncAnglesFromLookAt(pos, target) {
  const dir = target.clone().sub(pos).normalize();
  yaw = targetYaw = Math.atan2(-dir.x, -dir.z);
  pitch = targetPitch = Math.asin(THREE.MathUtils.clamp(dir.y, -1.25, 1.25));
}

function goToView(id, duration = 0.75) {
  const v = world.views.find((x) => x.id === id);
  if (!v) return;
  activeViewId = v.id;
  mode = v.mode;
  world.setCeilingVisible(v.showCeiling !== false);
  const endPos = new THREE.Vector3(...v.pos);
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
    camera.position.copy(endPos);
    camera.quaternion.copy(endQuat);
    if (v.mode === 'walk') syncAnglesFromLookAt(endPos, target);
    transition = null;
  } else {
    transition = { startPos: camera.position.clone(), endPos, startQuat: camera.quaternion.clone(), endQuat, target, elapsed: 0, duration };
  }
  updateActiveViewUI();
  markDirty(true);
}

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
document.getElementById('btn-minimap').onclick = () => minimapPanel.classList.toggle('hidden');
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
  markDirty();
});
document.querySelectorAll('[data-wall]').forEach((b) => b.onclick = () => {
  document.querySelectorAll('[data-wall]').forEach((x) => x.classList.remove('active'));
  b.classList.add('active');
  mats.setWallFinish(b.dataset.wall);
  markDirty();
});
document.querySelectorAll('[data-quality]').forEach((b) => b.onclick = () => {
  quality = b.dataset.quality;
  document.querySelectorAll('[data-quality]').forEach((x) => x.classList.toggle('active', x === b));
  resizeView();
});

function startTour() {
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

renderer.domElement.addEventListener('pointerdown', (e) => {
  isDragging = true;
  pointerMoved = 0;
  lastPointer = { x: e.clientX, y: e.clientY };
});
addEventListener('pointermove', (e) => {
  if (!isDragging) return;
  const dx = e.clientX - lastPointer.x, dy = e.clientY - lastPointer.y;
  lastPointer = { x: e.clientX, y: e.clientY };
  pointerMoved += Math.hypot(dx, dy);
  if (pointerMoved > 4) stopTour();
  if (mode === 'orbit') {
    targetOrbitTheta -= dx * 0.005;
    targetOrbitPhi = THREE.MathUtils.clamp(targetOrbitPhi - dy * 0.005, 0.18, 1.42);
  } else {
    targetYaw -= dx * 0.0038;
    targetPitch = THREE.MathUtils.clamp(targetPitch - dy * 0.0038, -1.25, 1.25);
  }
  markDirty();
});
addEventListener('pointerup', (e) => {
  if (isDragging && pointerMoved < 6 && e.target === renderer.domElement) {
    const frame = renderer.domElement.getBoundingClientRect();
    ndc.x = ((e.clientX - frame.left) / frame.width) * 2 - 1;
    ndc.y = -((e.clientY - frame.top) / frame.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects([world.wardrobes.root, world.television.mesh, world.television.artMesh], true);
    if (hits.length) {
      const obj = hits[0].object;
      if (obj === world.television.mesh || obj === world.television.artMesh) {
        world.television.toggle();
        showToast(`TV: ${world.television.on ? 'ON' : 'OFF'}`);
        markDirty();
      } else if (world.wardrobes.interact(obj)) {
        syncStorageUI();
        markDirty(true);
      }
    }
  }
  isDragging = false;
});
renderer.domElement.addEventListener('wheel', (e) => {
  if (mode === 'orbit') {
    targetOrbitRadius = THREE.MathUtils.clamp(targetOrbitRadius + e.deltaY * 0.01, 4.5, 22);
  } else {
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    fwd.y = 0; fwd.normalize();
    const prev = camera.position.clone();
    camera.position.addScaledVector(fwd, -e.deltaY * 0.004);
    world.clampWalkPosition(camera.position, prev);
  }
  markDirty();
}, { passive: true });
addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'KeyM') minimapPanel.classList.toggle('hidden');
  if (e.code === 'KeyC') customPanel.classList.toggle('hidden');
  if (e.code === 'KeyH') document.getElementById('help-overlay').classList.toggle('hidden');
  if (e.code === 'Home') goToView('hero');
});
addEventListener('keyup', (e) => keys.delete(e.code));

// Hash routing
const hash = location.hash.replace(/^#/, '');
const vm = hash.match(/view=([a-z_]+)/i);
goToView(vm && world.views.some((v) => v.id === vm[1]) ? vm[1] : 'hero', 0);
const mm = hash.match(/mood=([a-z]+)/i);
if (mm) applyMood(mm[1], true);

const mapDot = document.getElementById('map-cam-dot');
const mapCone = document.getElementById('map-cam-cone');
function updateMinimap() {
  if (minimapPanel.classList.contains('hidden')) return;
  const sx = THREE.MathUtils.clamp((camera.position.x / SUITE_W) * 140 + 20, 22, 158);
  const sy = THREE.MathUtils.clamp((camera.position.z / SUITE_D) * 248 + 16, 18, 262);
  mapDot.setAttribute('cx', sx.toFixed(1));
  mapDot.setAttribute('cy', sy.toFixed(1));
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  const a = Math.atan2(fwd.z, fwd.x);
  const r = 22, sp = 0.45;
  mapCone.setAttribute('points', `${sx},${sy} ${(sx + Math.cos(a - sp) * r).toFixed(1)},${(sy + Math.sin(a - sp) * r).toFixed(1)} ${(sx + Math.cos(a + sp) * r).toFixed(1)},${(sy + Math.sin(a + sp) * r).toFixed(1)}`);
}

const photoPosition = new THREE.Vector3(...world.views.find(v => v.id === 'hero').pos);
let lastMs = performance.now();
function animate(now = performance.now()) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastMs) / 1000, 0.05);
  lastMs = now;
  let moving = world.wardrobes.update(dt);

  if (transition) {
    transition.elapsed += dt;
    const t = Math.min(1, transition.elapsed / transition.duration);
    const e = t * t * t * (t * (t * 6 - 15) + 10);
    camera.position.lerpVectors(transition.startPos, transition.endPos, e);
    camera.quaternion.slerpQuaternions(transition.startQuat, transition.endQuat, e);
    if (t >= 1) {
      if (mode === 'walk') syncAnglesFromLookAt(camera.position, transition.target);
      transition = null;
    }
    moving = true;
  } else if (mode === 'orbit') {
    const k = 1 - Math.exp(-10 * dt);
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
    const k = 1 - Math.exp(-14 * dt);
    if (Math.abs(targetYaw - yaw) > 0.0005 || Math.abs(targetPitch - pitch) > 0.0005) moving = true;
    yaw += (targetYaw - yaw) * k;
    pitch += (targetPitch - pitch) * k;
    camera.quaternion.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));

    const moveZ = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const moveX = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    if (moveX || moveZ) {
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      fwd.y = 0; fwd.normalize();
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
      right.y = 0; right.normalize();
      const prev = camera.position.clone();
      camera.position.addScaledVector(fwd, moveZ * 2.4 * dt).addScaledVector(right, moveX * 2.4 * dt);
      camera.position.y = EYE_H;
      world.clampWalkPosition(camera.position, prev);
      moving = true;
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
    const framing = 1 - THREE.MathUtils.smoothstep(camera.position.distanceTo(photoPosition), 0, 1.6);
    const focal = 420 * THREE.MathUtils.clamp(camera.aspect ** 0.32, 0.85, 1.10);
    const photoFov = THREE.MathUtils.radToDeg(2 * Math.atan(512 / focal));
    camera.fov = THREE.MathUtils.lerp(roomFov(camera.aspect), photoFov, framing);
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8] -= framing * 132 / 1024 / Math.max(0.9, camera.aspect);
    camera.projectionMatrix.elements[9] += framing * 36 / 1024;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    composer.render();
    updateMinimap();
  }
}
animate();
