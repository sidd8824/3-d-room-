import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { N8AOPass } from 'n8ao';
import villaEnvHdrUrl from './textures/villa-env.hdr';
import { createSuiteMaterials } from './materials.js';
import { buildMasterSuite, EYE_H } from './suiteScene.js';

// Load Real Camera-Captured Poly Haven CC0 Interior Sunlit Room HDRI (lebombo_1k.hdr)
async function loadVillaEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const hdrTex = await new RGBELoader().loadAsync(villaEnvHdrUrl);
  hdrTex.mapping = THREE.EquirectangularReflectionMapping;
  const envTex = pmrem.fromEquirectangular(hdrTex).texture;
  hdrTex.dispose();
  pmrem.dispose();
  return envTex;
}

// Architectural Interior Photography Post-Grading Shader (subtle lens vignette + filmic clarity)
const ArchPhotoGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVignette: { value: 0.22 },
    uContrast: { value: 1.012 },
    uWarmth: { value: 0.01 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uVignette;
    uniform float uContrast;
    uniform float uWarmth;
    varying vec2 vUv;
    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 c = tex.rgb;

      // Subtle warm golden-hour color harmony in midtones/highlights
      c.r *= (1.0 + uWarmth);
      c.b *= (1.0 - uWarmth * 0.75);

      // Gentle photographic micro-contrast curve (applied in linear space gently)
      c = max(vec3(0.0), (c - 0.18) * uContrast + 0.18);
      float luma = dot(c, vec3(.2126,.7152,.0722));
      c = mix(vec3(luma), c, .91);

      // Subtle architectural wide-angle lens vignette
      vec2 d = (vUv - 0.5) * vec2(1.25, 1.0);
      float vig = 1.0 - smoothstep(0.24, 0.86, dot(d, d));
      c *= mix(1.0 - uVignette, 1.0, vig);

      gl_FragColor = vec4(c, tex.a);
    }
  `,
};

const container = document.getElementById('viewport');
const renderer = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance',
});
// Limit memory for the full-quality still frame.
const pixelRatio = Math.min(window.devicePixelRatio, 1.5, Math.sqrt(2600000 / (innerWidth * innerHeight)));
renderer.setPixelRatio(pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
// Static architectural scene: bake shadow map on demand instead of re-rendering 2048x2048 every frame!
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.89;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xebe4da);
scene.environment = await loadVillaEnvironment(renderer);
scene.environmentRotation.y = Math.PI * 0.65;
scene.environmentIntensity = 0.62;

// Preserve enough horizontal field of view to see both pendants on a phone.
function roomFov(aspect) {
  return THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2*Math.atan(.595/aspect)),64,106);
}
const aspect=window.innerWidth/window.innerHeight;
const camera = new THREE.PerspectiveCamera(roomFov(aspect), aspect, 0.08, 120);

// --- HDR HALF-FLOAT MSAA COMPOSER + N8AO GLOBAL OCCLUSION + CRISP UNREAL BLOOM + FILMIC GRADING ---
const renderTarget = new THREE.WebGLRenderTarget(
  window.innerWidth * pixelRatio,
  window.innerHeight * pixelRatio,
  { type: THREE.HalfFloatType, samples: 0 }
);
const composer = new EffectComposer(renderer, renderTarget);
composer.setPixelRatio(pixelRatio);
composer.setSize(window.innerWidth, window.innerHeight);

// N8AO renders scene colour and depth. Half-res + bilateral denoise is ~8x faster with crisp edges!
const n8aoPass = new N8AOPass(scene, camera, window.innerWidth, window.innerHeight);
n8aoPass.configuration.gammaCorrection = false;
n8aoPass.configuration.aoRadius = 0.42;
n8aoPass.configuration.distanceFalloff = 1.15;
n8aoPass.configuration.intensity = 2.05;
n8aoPass.configuration.color = new THREE.Color(0x2a1b0e);
n8aoPass.configuration.aoSamples = 8;
n8aoPass.configuration.denoiseSamples = 4;
n8aoPass.configuration.denoiseRadius = 6;
n8aoPass.configuration.halfRes = true;

// Bloom is a soft Gaussian glow: running at half resolution looks identical and is 4x faster!
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(Math.max(1, Math.floor(window.innerWidth * 0.5)), Math.max(1, Math.floor(window.innerHeight * 0.5))),
  0.24,
  0.54,
  1.12
);
const gradePass = new ShaderPass(ArchPhotoGradeShader);
const outputPass = new OutputPass();

composer.addPass(n8aoPass);
composer.addPass(bloomPass);
composer.addPass(gradePass);
composer.addPass(new SMAAPass());
composer.addPass(outputPass);

// Keep the display buffer fixed. Render movement to one smaller HDR buffer
// and run the full still-image pipeline once the camera settles.
const motionTarget = new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType});
function resizeMotionTarget() {
  const scale = Math.min(window.devicePixelRatio, 1, Math.sqrt(920000/(innerWidth*innerHeight)));
  motionTarget.setSize(Math.round(innerWidth*scale),Math.round(innerHeight*scale));
}
resizeMotionTarget();
function renderMotion() {
  renderer.setRenderTarget(motionTarget);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  outputPass.renderToScreen = true;
  outputPass.render(renderer, null, motionTarget);
}

// Load all bespoke photorealistic PBR materials & Sobel normal/roughness/emissive maps
const maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());
const mats = await createSuiteMaterials(maxAniso);
const world = buildMasterSuite(scene, mats, (bloomStrength) => {
  bloomPass.strength = bloomStrength * .31;
});

// --- CLICK-TO-WALK FLOOR RETICLE ---
const reticleGroup = new THREE.Group();
const outerRing = new THREE.Mesh(
  new THREE.RingGeometry(0.14, 0.19, 32),
  new THREE.MeshBasicMaterial({ color: 0xd4af37, side: THREE.DoubleSide, transparent: true, opacity: 0.92, depthTest: false })
);
outerRing.rotation.x = -Math.PI / 2;
const innerDot = new THREE.Mesh(
  new THREE.CircleGeometry(0.05, 24),
  new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthTest: false })
);
innerDot.rotation.x = -Math.PI / 2;
reticleGroup.add(outerRing, innerDot);
reticleGroup.visible = false;
reticleGroup.renderOrder = 999;
scene.add(reticleGroup);

// --- NAVIGATION STATE ---
let mode = 'walk';
let activeViewId = 'onyx_wall';
let lightingMode = 'day';
let eyeOffset = 0;

const orbitTarget = new THREE.Vector3(4.2, 0.6, 3.05);
let orbitRadius = 12.6;
let orbitTheta = 0;
let orbitPhi = 0.72;

let yaw = 0;
let pitch = 0;
let transition = null;
let walkGoal = null;

let tourRunning = false;
let tourIndex = 0;
let tourWaitTimer = 0;

const keys = new Set();
let isDragging = false;
let lastPointer = { x: 0, y: 0 };
let pointerMoved = 0;
let pinchStartDist = 0;

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

function syncAnglesFromLookAt(pos, target) {
  const dir = target.clone().sub(pos).normalize();
  yaw = Math.atan2(-dir.x, -dir.z);
  pitch = Math.asin(THREE.MathUtils.clamp(dir.y, -1.15, 1.15));
}

function applyWalkRotation() {
  camera.quaternion.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
}

function applyOrbitCamera() {
  orbitPhi = THREE.MathUtils.clamp(orbitPhi, 0.22, Math.PI * 0.46);
  orbitRadius = THREE.MathUtils.clamp(orbitRadius, 6.5, 22);
  const sinPhi = Math.sin(orbitPhi);
  camera.position.set(
    orbitTarget.x + orbitRadius * sinPhi * Math.sin(orbitTheta),
    orbitTarget.y + orbitRadius * Math.cos(orbitPhi),
    orbitTarget.z + orbitRadius * sinPhi * Math.cos(orbitTheta)
  );
  camera.lookAt(orbitTarget);
}

let needsRender = true;
let lastHoverRayMs = 0;
function markDirty(rebakeShadows = false) {
  needsRender = true;
  if (rebakeShadows) renderer.shadowMap.needsUpdate = true;
}

function goToView(viewId, duration = 1.1) {
  const v = world.views.find((x) => x.id === viewId);
  if (!v) return;
  reticleGroup.visible = false;
  markDirty();
  activeViewId = v.id;
  walkGoal = null;
  eyeOffset = v.mode === "walk" ? v.pos[1] - EYE_H : 0;
  updateActiveViewUI();
  world.setCeilingVisible(v.showCeiling);

  const startPos = camera.position.clone();
  const startQuat = camera.quaternion.clone();
  const endPos = new THREE.Vector3(...v.pos);
  const endTarget = new THREE.Vector3(...v.target);
  if(v.id==='room_wide' && camera.aspect<.9) endTarget.set(3.55,1.1,1.82);
  if(v.id==='onyx_wall' && camera.aspect<.9){
    endPos.set(.87,1.65,2.26);
    endTarget.set(4.45,1.64,2.26);
    eyeOffset=endPos.y-EYE_H;
  }
  if(v.id==='dresser' && camera.aspect<1.1){
    endPos.set(Math.min(4.05,.45+1.1/(camera.aspect*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)))),1.28,2.63);
  }

  const tmpCam = camera.clone();
  tmpCam.position.copy(endPos);
  tmpCam.lookAt(endTarget);
  const endQuat = tmpCam.quaternion.clone();

  mode = v.mode;
  if (v.mode === 'orbit') {
    orbitTarget.copy(endTarget);
    const diff = endPos.clone().sub(endTarget);
    orbitRadius = diff.length();
    orbitTheta = Math.atan2(diff.x, diff.z);
    orbitPhi = Math.acos(THREE.MathUtils.clamp(diff.y / orbitRadius, -0.95, 0.95));
  } else {
    syncAnglesFromLookAt(endPos, endTarget);
  }

  if (duration <= 0) {
    camera.position.copy(endPos);
    camera.quaternion.copy(endQuat);
    transition = null;
    return;
  }

  transition = { startPos, endPos, startQuat, endQuat, elapsed: 0, duration };
}

function raycastFloor(clientX, clientY) {
  ndc.x = (clientX / window.innerWidth) * 2 - 1;
  ndc.y = -(clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(world.walkableMeshes, false);
  if(mode==='walk' && hits.length){
    const point = new THREE.Vector3();
    for (const bounds of world.furnitureBounds) {
      if (raycaster.ray.intersectBox(bounds,point) && camera.position.distanceTo(point)<hits[0].distance) return null;
    }
  }
  if (!hits.length) return null;
  if (hits[0].face && hits[0].face.normal.y < 0.5) return null;
  return hits[0];
}

const dom = renderer.domElement;

dom.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 && e.button !== 2) return;
  stopTour();
  if(transition && mode==='walk'){
    const direction=camera.getWorldDirection(new THREE.Vector3());
    syncAnglesFromLookAt(camera.position,camera.position.clone().add(direction));
    eyeOffset=camera.position.y-EYE_H;
  }
  transition = null;
  walkGoal = null;
  isDragging = true;
  pointerMoved = 0;
  lastPointer = { x: e.clientX, y: e.clientY };
  dom.setPointerCapture(e.pointerId);
});

dom.addEventListener('pointermove', (e) => {
  if (isDragging) {
    const dx = e.clientX - lastPointer.x;
    const dy = e.clientY - lastPointer.y;
    pointerMoved += Math.hypot(dx, dy);
    lastPointer = { x: e.clientX, y: e.clientY };

    if (mode === 'orbit') {
      orbitTheta -= dx * 0.0055;
      orbitPhi -= dy * 0.0045;
      applyOrbitCamera();
    } else {
      yaw -= dx * 0.0034;
      pitch = THREE.MathUtils.clamp(pitch - dy * 0.003, -1.15, 1.15);
      applyWalkRotation();
    }
    reticleGroup.visible = false;
    markDirty();
    return;
  }

  const nowMs = performance.now();
  if (nowMs - lastHoverRayMs < 32) return;
  lastHoverRayMs = nowMs;

  const hit = raycastFloor(e.clientX, e.clientY);
  if (hit) {
    reticleGroup.position.set(hit.point.x, 0.025, hit.point.z);
    reticleGroup.visible = true;
    dom.style.cursor = 'pointer';
    markDirty();
  } else {
    if (reticleGroup.visible) markDirty();
    reticleGroup.visible = false;
    dom.style.cursor = mode === 'orbit' ? 'grab' : 'default';
  }
});

dom.addEventListener('pointercancel', () => { isDragging = false; markDirty(); });
window.addEventListener('blur', () => { isDragging = false; keys.clear(); markDirty(); });

dom.addEventListener('pointerup', (e) => {
  if (!isDragging) return;
  isDragging = false;
  try { dom.releasePointerCapture(e.pointerId); } catch {}

  if (pointerMoved < 6) {
    const hit = raycastFloor(e.clientX, e.clientY);
    if (hit) {
      const targetPos = new THREE.Vector3(hit.point.x, EYE_H + eyeOffset, hit.point.z);
      world.clampWalkPosition(targetPos);

      if (mode === 'orbit') {
        mode = 'walk';
        world.setCeilingVisible(true);
        const lookAt = new THREE.Vector3(hit.point.x > 4.6 ? 6.6 : 4.2, EYE_H, hit.point.z > 3.5 ? 4.8 : 2.26);
        syncAnglesFromLookAt(targetPos, lookAt);
        const tmpCam = camera.clone();
        tmpCam.position.copy(targetPos);
        tmpCam.lookAt(lookAt);
        transition = {
          startPos: camera.position.clone(),
          endPos: targetPos,
          startQuat: camera.quaternion.clone(),
          endQuat: tmpCam.quaternion.clone(),
          elapsed: 0,
          duration: 1.05,
        };
      } else {
        walkGoal = {
          start: camera.position.clone(),
          end: targetPos,
          elapsed: 0,
          duration: THREE.MathUtils.clamp(camera.position.distanceTo(targetPos) / 1.65, 0.32, 3.5),
        };
      }
    }
  }
});

dom.addEventListener('wheel', (e) => {
  e.preventDefault();
  stopTour();
  transition = null;
  walkGoal = null;
  if (mode === 'orbit') {
    orbitRadius += e.deltaY * 0.012;
    applyOrbitCamera();
  } else {
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    fwd.y = 0;
    if (fwd.lengthSq() > 0.001) fwd.normalize();
    camera.position.addScaledVector(fwd, -e.deltaY * 0.0035);
    world.clampWalkPosition(camera.position);
  }
  motionUntil = performance.now()+130;
  markDirty();
}, { passive: false });

dom.addEventListener('touchstart', (e) => {
  if (e.touches.length === 2) {
    pinchStartDist = Math.hypot(
      e.touches[0].clientX - e.touches[1].clientX,
      e.touches[0].clientY - e.touches[1].clientY
    );
  }
}, { passive: true });

dom.addEventListener('touchmove', (e) => {
  if (e.touches.length === 2 && mode === 'orbit') {
    const dist = Math.hypot(
      e.touches[0].clientX - e.touches[1].clientX,
      e.touches[0].clientY - e.touches[1].clientY
    );
    orbitRadius -= (dist - pinchStartDist) * 0.04;
    pinchStartDist = dist;
    applyOrbitCamera();
    markDirty();
  }
}, { passive: true });

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  keys.add(k);
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (k === 'h' || k === '?') toggleHelp();
  if (k === 'm') toggleMinimap();
  if (k === 'c') toggleCustomizer();
  if (k === 'f') toggleFullscreen();
  if (k === 'p') takeScreenshot();
  if (k === 'escape') closeHelp();
  if (/^[0-9]$/.test(k)) {
    const idx = k === '0' ? 9 : Number(k) - 1;
    if (world.views[idx]) {
      stopTour();
      goToView(world.views[idx].id);
    }
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

// =========================================================================
// UI BINDINGS
// =========================================================================
const viewListEl = document.getElementById('view-list');
const viewToggleBtn = document.getElementById('view-list-toggle');
const toolbarEl = document.getElementById('toolbar');
const toolbarCollapseBtn = document.getElementById('toolbar-collapse');
const helpOverlay = document.getElementById('help-overlay');
const helpCloseBtn = document.getElementById('help-close');
const helpBtn = document.getElementById('btn-help');
const minimapBtn = document.getElementById('btn-minimap');
const minimapPanel = document.getElementById('minimap-panel');
const minimapCloseBtn = document.getElementById('minimap-close');
const customBtn = document.getElementById('btn-customizer');
const customPanel = document.getElementById('custom-panel');
const customCloseBtn = document.getElementById('custom-close');
const tourBtn = document.getElementById('btn-tour');
const lightingBtn = document.getElementById('btn-lighting');
const screenshotBtn = document.getElementById('btn-screenshot');
const fullscreenBtn = document.getElementById('btn-fullscreen');
const tourBanner = document.getElementById('tour-banner');
const toastEl = document.getElementById('toast-pill');

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 2200);
}

world.views.forEach((v) => {
  const btn = document.createElement('button');
  btn.className = 'view-item';
  btn.dataset.viewId = v.id;
  btn.textContent = v.name;
  btn.addEventListener('click', () => {
    stopTour();
    goToView(v.id);
  });
  viewListEl.appendChild(btn);
});

function updateActiveViewUI() {
  document.querySelectorAll('.view-item').forEach((el) => {
    el.classList.toggle('active', el.dataset.viewId === activeViewId);
  });
}

viewToggleBtn.addEventListener('click', () => {
  viewListEl.classList.toggle('collapsed');
  viewToggleBtn.classList.toggle('collapsed');
});

toolbarCollapseBtn.addEventListener('click', () => toolbarEl.classList.toggle('collapsed'));

function toggleHelp() { helpOverlay.classList.toggle('hidden'); }
function closeHelp() { helpOverlay.classList.add('hidden'); }
helpBtn.addEventListener('click', toggleHelp);
helpCloseBtn.addEventListener('click', closeHelp);
helpOverlay.addEventListener('click', (e) => { if (e.target === helpOverlay) closeHelp(); });

function toggleMinimap() {
  minimapPanel.classList.toggle('hidden');
  minimapBtn.classList.toggle('active', !minimapPanel.classList.contains('hidden'));
}
minimapBtn.addEventListener('click', toggleMinimap);
minimapCloseBtn.addEventListener('click', toggleMinimap);

document.querySelectorAll('.map-pin').forEach((pin) => {
  pin.addEventListener('click', () => {
    stopTour();
    goToView(pin.dataset.view);
  });
});

function toggleCustomizer() {
  customPanel.classList.toggle('hidden');
  customBtn.classList.toggle('active', !customPanel.classList.contains('hidden'));
}
customBtn.addEventListener('click', toggleCustomizer);
customCloseBtn.addEventListener('click', toggleCustomizer);

// Lighting Mood Selector
function applyMood(moodKey, silent = false) {
  lightingMode = moodKey;
  world.setLightingMode(moodKey);
  markDirty(true);
  document.querySelectorAll('[data-mood]').forEach((b) => {
    b.classList.toggle('active', b.dataset.mood === moodKey);
  });
  lightingBtn.classList.toggle('active', moodKey === 'evening' || moodKey === 'night');
  if (!silent) {
    const label = document.querySelector(`[data-mood="${moodKey}"]`)?.textContent.trim() || moodKey;
    showToast(`Lighting: ${label}`);
  }
}
document.querySelectorAll('[data-mood]').forEach((btn) => {
  btn.addEventListener('click', () => applyMood(btn.dataset.mood));
});

const moodCycle = ['day', 'golden', 'evening', 'night'];
lightingBtn.addEventListener('click', () => {
  const next = moodCycle[(moodCycle.indexOf(lightingMode) + 1) % moodCycle.length];
  applyMood(next);
});

// Individual Light Circuit Toggles
document.querySelectorAll('[data-circuit]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const isNowOn = !btn.classList.contains('active');
    btn.classList.toggle('active', isNowOn);
    world.setCircuit(btn.dataset.circuit, isNowOn);
    markDirty();
    showToast(`${btn.textContent.trim()}: ${isNowOn ? 'ON' : 'OFF'}`);
  });
});

// Onyx Backlight Warmth Tone
document.querySelectorAll('[data-onyx]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-onyx]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    mats.setOnyxTone(btn.dataset.onyx);
    markDirty();
    showToast(`Onyx Glow: ${btn.textContent.trim()}`);
  });
});

// Bedroom Floor Finish Selector
document.querySelectorAll('[data-floor]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-floor]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    mats.setFloorFinish(btn.dataset.floor);
    markDirty();
    showToast(`Floor: ${btn.textContent.trim()}`);
  });
});

// Opposite (West) Architectural Wall Design Selector
document.querySelectorAll('[data-west]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-west]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    world.setWestWallStyle(btn.dataset.west);
    markDirty(true);
    showToast(`Opposite Wall: ${btn.textContent.trim()}`);
  });
});

// Auto-Tour
function startTour() {
  tourRunning = true;
  tourBtn.classList.add('active');
  tourBanner.classList.remove('hidden');
  tourIndex = Math.max(0, world.views.findIndex((v) => v.id === activeViewId));
  tourWaitTimer = 0.25;
}
function stopTour() {
  tourRunning = false;
  tourBtn.classList.remove('active');
  tourBanner.classList.add('hidden');
}
tourBtn.addEventListener('click', () => (tourRunning ? stopTour() : startTour()));

function takeScreenshot() {
  scene.userData.moving = false;
  composer.render();
  const a = document.createElement('a');
  a.download = `villa-512-onyx-wave-${activeViewId}.png`;
  a.href = renderer.domElement.toDataURL('image/png');
  a.click();
}
screenshotBtn.addEventListener('click', takeScreenshot);

function toggleFullscreen() {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  else document.exitFullscreen?.().catch(() => {});
}
fullscreenBtn.addEventListener('click', toggleFullscreen);

const mapCamDot = document.getElementById('map-cam-dot');
const mapCamCone = document.getElementById('map-cam-cone');

function updateMinimapMarker() {
  if (minimapPanel.classList.contains('hidden')) return;
  const sx = THREE.MathUtils.clamp((camera.position.x / 8.38) * 224 + 18, 16, 244);
  const sy = THREE.MathUtils.clamp((camera.position.z / 6.1) * 164 + 18, 16, 184);
  mapCamDot.setAttribute('cx', sx.toFixed(1));
  mapCamDot.setAttribute('cy', sy.toFixed(1));

  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  const angle = Math.atan2(fwd.z, fwd.x);
  const r = 24;
  const sp = 0.45;
  mapCamCone.setAttribute(
    'points',
    `${sx.toFixed(1)},${sy.toFixed(1)} ${(sx + Math.cos(angle - sp) * r).toFixed(1)},${(sy + Math.sin(angle - sp) * r).toFixed(1)} ${(sx + Math.cos(angle + sp) * r).toFixed(1)},${(sy + Math.sin(angle + sp) * r).toFixed(1)}`
  );
}

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const pr = Math.min(window.devicePixelRatio, 1.5, Math.sqrt(2600000 / (w * h)));
  const reframe = ['dresser','onyx_wall','room_wide'].includes(activeViewId) && (camera.aspect<.9)!==(w/h<.9);
  camera.aspect = w / h;
  camera.fov=roomFov(camera.aspect);
  if(reframe) goToView(activeViewId,0);
  camera.updateProjectionMatrix();
  resizeMotionTarget();
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h);
  composer.setPixelRatio(pr);
  composer.setSize(w, h);
  bloomPass.setSize(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
  markDirty();
});

// Open on the complete bed setting unless a view is requested.
goToView('room_wide', 0);
document.getElementById('dresser-plant').onchange = e => {
  world.plant.visible = e.target.checked;
  markDirty(true);
};
if(window.innerWidth < 720) {viewListEl.classList.add('collapsed');viewToggleBtn.classList.add('collapsed');}
const hash = window.location.hash.replace(/^#/, '');
const parts = new Set(hash.split('&').filter(Boolean));
const vm = hash.match(/view=([a-z_]+)/i);
if (vm && world.views.some((v) => v.id === vm[1])) goToView(vm[1], 0);
const mm = hash.match(/mood=([a-z]+)/i);
if (mm) applyMood(mm[1], true);
if (parts.has('evening')) applyMood('evening', true);
const om = hash.match(/onyx=([a-z]+)/i);
if (om) mats.setOnyxTone(om[1]);
const fm = hash.match(/floor=([a-z]+)/i);
if (fm) mats.setFloorFinish(fm[1]);
const wm = hash.match(/west=([a-z]+)/i);
if (wm) world.setWestWallStyle(wm[1]);
if (!parts.has('help')) closeHelp();
if (parts.has('autoplay')) startTour();

// --- ANIMATION LOOP ---
let lastMs = performance.now();
let motionUntil = 0;

function ease(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function animate(now = performance.now()) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastMs) / 1000, 0.05);
  lastMs = now;


  let moving = Boolean(transition || walkGoal || (tourRunning && mode === 'orbit') ||
    (isDragging && (needsRender || scene.userData.moving)) || now < motionUntil);

  if (transition) {
    transition.elapsed += dt;
    const t = Math.min(1, transition.elapsed / transition.duration);
    const e = ease(t);
    camera.position.lerpVectors(transition.startPos, transition.endPos, e);
    camera.quaternion.slerpQuaternions(transition.startQuat, transition.endQuat, e);
    if (t >= 1) {
      transition = null;
      if (mode === 'walk') {
        const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
        syncAnglesFromLookAt(camera.position, camera.position.clone().add(fwd));
      }
    }
  } else if (walkGoal) {
    walkGoal.elapsed += dt;
    const t = Math.min(1, walkGoal.elapsed / walkGoal.duration);
    camera.position.lerpVectors(walkGoal.start, walkGoal.end, ease(t));
    world.clampWalkPosition(camera.position);
    if (t >= 1) walkGoal = null;
  } else if (mode === 'walk') {
    const speed = 1.55 * dt;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    fwd.y = 0;
    if (fwd.lengthSq() > 0.0001) fwd.normalize();
    const right = new THREE.Vector3().crossVectors(fwd, THREE.Object3D.DEFAULT_UP).normalize();

    let moved = false;
    if (keys.has('w') || keys.has('arrowup')) { camera.position.addScaledVector(fwd, speed); moved = true; }
    if (keys.has('s') || keys.has('arrowdown')) { camera.position.addScaledVector(fwd, -speed); moved = true; }
    if (keys.has('d') || keys.has('arrowright')) { camera.position.addScaledVector(right, speed); moved = true; }
    if (keys.has('a') || keys.has('arrowleft')) { camera.position.addScaledVector(right, -speed); moved = true; }
    if (keys.has('e')) { eyeOffset = THREE.MathUtils.clamp(eyeOffset + 1.0 * dt, -0.45, 0.55); moved = true; }
    if (keys.has('q')) { eyeOffset = THREE.MathUtils.clamp(eyeOffset - 1.0 * dt, -0.45, 0.55); moved = true; }
    if (moved) {
      stopTour();
      camera.position.y = EYE_H + eyeOffset;
      world.clampWalkPosition(camera.position);
      moving = true;
    }
  } else if (mode === 'orbit' && !isDragging && tourRunning) {
    orbitTheta += dt * 0.25;
    applyOrbitCamera();
  }

  if (tourRunning && !transition) {
    tourWaitTimer -= dt;
    if (tourWaitTimer <= 0) {
      tourIndex = (tourIndex + 1) % world.views.length;
      goToView(world.views[tourIndex].id, 1.6);
      tourWaitTimer = 4.2;
    }
  }

  if (needsRender || moving || scene.userData.moving) {
    scene.userData.moving = moving;
    needsRender = false;
    updateMinimapMarker();
    if (moving) renderMotion();
    else composer.render();
  }
}

animate();
