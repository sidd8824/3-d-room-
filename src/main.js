import { filterMetalTrim } from './edgeFiltering.js';
import {renderer} from './renderer.js';
import {loader} from './textureLoader.js';
import {approach} from './approach.js';
import { passage } from './passage.js';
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
    uContrast: { value: 1.015 },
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
      // Restore local textile contrast only where the neighbouring luminance
      // is close. Limit the correction at silhouettes to prevent bright rims.
      vec2 stepUV=1.0/vec2(textureSize(tDiffuse,0));
      vec3 across=texture2D(tDiffuse,vUv+vec2(stepUV.x,0.)).rgb+
                  texture2D(tDiffuse,vUv-vec2(stepUV.x,0.)).rgb;
      vec3 along=texture2D(tDiffuse,vUv+vec2(0.,stepUV.y)).rgb+
                 texture2D(tDiffuse,vUv-vec2(0.,stepUV.y)).rgb;
      vec3 detail=tex.rgb-.25*(across+along);
      float diff=length(detail)/(.08+length(tex.rgb));
      vec3 c=tex.rgb+.24*detail*(1.-smoothstep(.05,.24,diff));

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
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};

const container = document.getElementById('viewport');
loader.dispose?.(); // Static texture imports have finished. Release decoder workers.
// Size once per viewport, never in response to camera motion.
// Draw near opaque surfaces first. This lets the GPU skip fragment shading
// for the walls, cabinet interiors and fittings behind them.
renderer.setOpaqueSort((a,b)=>a.groupOrder-b.groupOrder || a.renderOrder-b.renderOrder ||
  a.z-b.z || a.id-b.id);
const gl = renderer.getContext();
const mobile = matchMedia('(pointer: coarse)').matches;
const budgets=mobile ? {smooth:1450000,high:2150000,ultra:3200000}
                     : {smooth:1950000,high:3000000,ultra:5700000};
let quality='high';
function renderScale(w,h) {
  const scale = Math.min(Math.max(devicePixelRatio,quality==='ultra'?2:quality==='high'?1.35:1),2.25,
    Math.sqrt(budgets[quality]/(w*h)),renderer.capabilities.maxTextureSize/Math.max(w,h));
  return scale;
}
const pixelRatio = renderScale(innerWidth,innerHeight);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
// Static architectural scene: bake shadow map on demand instead of re-rendering 2048x2048 every frame!
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.85;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xebe4da);
const environment = loadVillaEnvironment(renderer);
const materials = createSuiteMaterials(Math.min(16,renderer.capabilities.getMaxAnisotropy()));
scene.environmentRotation.y = Math.PI * 0.65;
scene.environmentIntensity = 0.42;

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

// Single unified render pipeline for BOTH moving and still frames -> ZERO colour/brightness/AO fluctuation!
const n8aoPass = new N8AOPass(scene, camera, window.innerWidth, window.innerHeight);
// The scene is rasterized into the N8AO beauty buffer. Multisampling the
// composer's fullscreen passes would miss the geometry and waste bandwidth.
const supported=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES);
const depthSamples=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,gl.SAMPLES);
n8aoPass.beautyRenderTarget.samples = Array.from(supported||[])
  .filter(n=>n<=4 && depthSamples?.includes(n)).sort((a,b)=>b-a)[0] || 0;
n8aoPass.configuration.gammaCorrection = false;
n8aoPass.autoDetectTransparency = false;
// Short, well-filtered contact shadows keep broad walls free of screen-space noise.
n8aoPass.configuration.aoRadius = 0.17;
n8aoPass.configuration.distanceFalloff = 1.15;
n8aoPass.configuration.intensity = 1.05;
n8aoPass.configuration.color = new THREE.Color(0x2a1b0e);
n8aoPass.configuration.aoSamples = 12;
n8aoPass.configuration.denoiseSamples = 6;
n8aoPass.configuration.denoiseRadius = 8;
n8aoPass.configuration.halfRes = true;
// The short contact radius needs local depth only, not a far-depth pyramid.
n8aoPass.configuration.depthMips = false;

// Half-res HDR bloom (4x faster, identical wide glow)
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(1,1),
  0.24,
  0.54,
  1.12
);
const gradePass = new ShaderPass(ArchPhotoGradeShader);

composer.addPass(n8aoPass);
composer.addPass(bloomPass);
bloomPass.setSize(Math.floor(innerWidth*pixelRatio*.5),Math.floor(innerHeight*pixelRatio*.5));
composer.addPass(gradePass);
// When grading directly to the screen Three applies ACES and sRGB in that
// shader. SMAA requires a separate display-space intermediate on fallback GPUs.
if (!n8aoPass.beautyRenderTarget.samples) {
  composer.addPass(new OutputPass());
  composer.addPass(new SMAAPass());
}

// Load all bespoke photorealistic PBR materials & Sobel normal/roughness/emissive maps
const [env,mats] = await Promise.all([environment,materials]);
scene.environment = env;
const world = buildMasterSuite(scene, mats, (bloomStrength) => {
  bloomPass.strength = bloomStrength * .31;
});

filterMetalTrim(scene);
// --- SURFACE RETICLE ---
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
scene.userData.reticle = reticleGroup;
scene.userData.reflectionVersion = 0;

// --- NAVIGATION STATE ---
let mode = 'walk';
let activeViewId = 'onyx_wall';
let lightingMode = 'day';
let eyeOffset = 0;

const orbitTarget = new THREE.Vector3(4.2, 0.6, 3.05);
let orbitRadius = 12.6;
let orbitTheta = 0;
let orbitPhi = 0.72;
let targetOrbitRadius = orbitRadius;
let targetOrbitTheta = orbitTheta;
let targetOrbitPhi = orbitPhi;

let yaw = 0;
let pitch = 0;
let targetYaw = 0;
let targetPitch = 0;
const walkVel = new THREE.Vector3();
let scrollVel = 0;
let eyeVel = 0;
let transition = null;
let walkGoal = null;
let seated = false;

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
  targetYaw = yaw;
  targetPitch = pitch;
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
let settleAt = 0;
let lastHoverRayMs = 0;
function markDirty(rebakeShadows = false, refreshMirrors = rebakeShadows) {
  needsRender = true;
  if (rebakeShadows) renderer.shadowMap.needsUpdate = true;
  if (refreshMirrors) scene.userData.reflectionVersion++;
}

function goToView(viewId, duration = 1.1) {
  const v = world.views.find((x) => x.id === viewId);
  if (!v) return;
  reticleGroup.visible = false;
  markDirty(mode!==v.mode);
  world.wardrobes.close();
  seated=false;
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

  const path = mode==='walk' && v.mode==='walk' ? passage(startPos,endPos) : null;
  mode = v.mode;
  walkVel.set(0, 0, 0);
  scrollVel = 0;
  eyeVel = 0;
  if (v.mode === 'orbit') {
    orbitTarget.copy(endTarget);
    const diff = endPos.clone().sub(endTarget);
    orbitRadius = diff.length();
    orbitTheta = Math.atan2(diff.x, diff.z);
    orbitPhi = Math.acos(THREE.MathUtils.clamp(diff.y / orbitRadius, -0.95, 0.95));
    targetOrbitRadius = orbitRadius;
    targetOrbitTheta = orbitTheta;
    targetOrbitPhi = orbitPhi;
  } else {
    syncAnglesFromLookAt(endPos, endTarget);
  }

  if (duration <= 0) {
    camera.position.copy(endPos);
    camera.quaternion.copy(endQuat);
    transition = null;
    return;
  }

  if(path) duration=Math.max(duration,Math.min(2.9,path.getLength()/3.1));
  transition = { startPos, endPos, startQuat, endQuat, elapsed: 0, duration, path };
}

// Pick the visible surface, including wall finishes, instead of aiming
// through them at a hidden floor. Ignore decorative halos and contact decals.
const picks=[];
function collect(node) {
  if(!node.visible) return;
  if(node.isMesh && !(node.material.transparent && node.material.isMeshBasicMaterial)) picks.push(node);
  for(const child of node.children) collect(child);
}
function raycastDestination(clientX,clientY) {
  ndc.set(2*clientX/innerWidth-1,1-2*clientY/innerHeight);
  raycaster.setFromCamera(ndc,camera);
  if(mode==='orbit') return raycaster.intersectObjects(world.walkableMeshes,false)[0];
  picks.length=0;
  collect(world.suite);
  const hit=raycaster.intersectObjects(picks,false)[0];
  if(!hit || hit.point.z<-.2 || hit.point.x>8.6) return null;
  if(hit.object===world.television.screen) return hit;
  const goal=approach(camera.position,hit.point,EYE_H+eyeOffset);
  if(!goal) return null;
  hit.goal=goal;
  return hit;
}

const dom = renderer.domElement;
const storage = document.getElementById('storage');
const actions = document.getElementById('storage-actions');
const label = document.getElementById('storage-label');
const clothes = document.getElementById('clothes');
const wardrobes = world.wardrobes;
const drawers = [...actions.querySelectorAll('[data-drawer]')];
const safeBtn = document.getElementById('safe-toggle');
let previousStorageState;
function syncStorage() {
  const p=camera.position;
  const nearby=mode==='walk' && !transition && !tourRunning && p.x>4.65 && p.z>3.55;
  if(!nearby && wardrobes.active) wardrobes.close();
  const bay=wardrobes.active;
  const state=[nearby,activeViewId,bay?.index,bay?.drawer,bay?.safe?.open,wardrobes.filled].join('/');
  if(state===previousStorageState)return;
  previousStorageState=state;
  storage.hidden=!nearby;
  actions.hidden=!bay;
  if(bay) {
    const drawer=bay.drawer!==null;
    const width=Math.round((bay.width-(drawer ? .108 : .04))*100);
    const depth=drawer?44:54;
    label.textContent=bay.luggageBay
      ? 'Luggage · '+width+' × 54 cm · 163 cm high'
      : bay.longHang && !drawer
      ? 'Wardrobe '+(bay.index+1)+' · Long hang (173 cm) · '+(bay.safeBay?'Built-in safe':'3 drawers')
      : (drawer?'Drawer':'Wardrobe '+(bay.index+1))+' · Approx. '+width+' cm wide × '+depth+' cm deep';
  } else label.textContent=activeViewId==='wardrobes'
    ? 'Long hanging · Safe on the left · Drawers on the right'
    : 'Tap a door · Luggage beside the artwork';
  clothes.textContent=wardrobes.filled?'Hide contents':'Show contents';
  safeBtn.hidden=!bay?.safe;
  if(bay?.safe) {
    safeBtn.textContent=bay.safe.open?'Close safe':'Open safe';
    safeBtn.setAttribute('aria-pressed',String(bay.safe.open));
  }
  for(const btn of drawers) {
    btn.hidden=!bay?.drawers[Number(btn.dataset.drawer)];
    btn.setAttribute('aria-pressed',String(bay?.drawer===Number(btn.dataset.drawer)));
  }
}
for(const btn of drawers) btn.onclick=()=>wardrobes.toggleDrawer(Number(btn.dataset.drawer));
safeBtn.onclick=()=>wardrobes.toggleSafe();
clothes.onclick=()=>{wardrobes.toggleClothes();markDirty(false,true)};
document.getElementById('shut').onclick=()=>wardrobes.close();

function storageHit(e) {
  if(mode!=='walk')return null;
  ndc.set(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight);
  raycaster.setFromCamera(ndc,camera);
  return wardrobes.hit(raycaster);
}

function interruptMove() {
  if(transition && mode==='walk') {
    if(camera.position.y>2.4) {
      camera.position.copy(transition.endPos);
      camera.quaternion.copy(transition.endQuat);
    }
    world.clampWalkPosition(camera.position);
    const direction=camera.getWorldDirection(new THREE.Vector3());
    syncAnglesFromLookAt(camera.position,camera.position.clone().add(direction));
    eyeOffset=camera.position.y-EYE_H;
  }
  if(walkGoal) seated=!world.clearWalk(camera.position,camera.position);
  transition=null;
  walkGoal=null;
  walkVel.set(0,0,0);
  scrollVel=0;
}

dom.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 && e.button !== 2) return;
  stopTour();
  interruptMove();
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

    // Shapespark-style damped look inertia: accumulate into target angles for silky motion
    if (mode === 'orbit') {
      targetOrbitTheta -= dx * 0.0055;
      targetOrbitPhi = THREE.MathUtils.clamp(targetOrbitPhi - dy * 0.0045, 0.22, Math.PI * 0.46);
    } else {
      targetYaw -= dx * 0.0034;
      targetPitch = THREE.MathUtils.clamp(targetPitch - dy * 0.003, -1.15, 1.15);
    }
    reticleGroup.visible = false;
    markDirty();
    return;
  }

  // Skip floor raycasting while camera is actively gliding
  if (transition || walkGoal || scene.userData.moving) return;

  const nowMs = performance.now();
  if (nowMs - lastHoverRayMs < 40) return;
  lastHoverRayMs = nowMs;

  const item=storageHit(e);
  dom.title=item?.label || '';
  if(item){
    if(reticleGroup.visible)markDirty();
    reticleGroup.visible=false;
    dom.style.cursor='pointer';
    return;
  }
  const hit = raycastDestination(e.clientX, e.clientY);
  if(hit?.object===world.television.screen){
    dom.title=world.television.on?'Turn TV off':'Turn TV on';
    dom.style.cursor='pointer';
    if(reticleGroup.visible) markDirty();
    reticleGroup.visible=false;
    return;
  }
  if (hit) {
    const normal=hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    reticleGroup.position.copy(hit.point).addScaledVector(normal,.012);
    reticleGroup.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP,normal);
    reticleGroup.scale.setScalar(THREE.MathUtils.clamp(hit.distance*.14,.20,.86));
    dom.title=hit.goal?.seat && !['walk','approach'].includes(hit.goal.label) ? 'View from the '+hit.goal.label : '';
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
    const item=storageHit(e);
    if(item){
      item.run();
      reticleGroup.visible=false;
      world.clampWalkPosition(camera.position);
      markDirty();
      return;
    }
    const hit = raycastDestination(e.clientX, e.clientY);
    if (hit) {
      reticleGroup.visible=false;
      if(hit.object===world.television.screen){
        world.television.toggle();
        markDirty(false,true);
        return;
      }
      const targetPos=hit.goal?.end ?? new THREE.Vector3(hit.point.x,EYE_H+eyeOffset,hit.point.z);

      if (mode === 'orbit') {
        world.clampWalkPosition(targetPos);
        mode = 'walk';
        world.setCeilingVisible(true);
        markDirty(true);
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
        // Maintain heading, gently raising a downward gaze for a seated view.
        const pitchEnd=hit.goal.label==='bed' ? -.43 : hit.goal.seat ? -.15 : pitch;
        // The vanity stool faces the mirror. Turn along the shortest arc.
        const angle=Math.atan2(targetPos.x-5.02,targetPos.z-3.87)-yaw;
        const turn=hit.goal.label==='stool' ? Math.atan2(Math.sin(angle),Math.cos(angle)) : 0;
        const distance=camera.position.distanceTo(targetPos);
        seated=hit.goal.seat || seated;
        targetPitch=pitch;
        targetYaw=yaw;
        walkGoal = {
          start: camera.position.clone(),
          end: targetPos,
          seated:hit.goal.seat, pitchStart:pitch, pitchEnd, yawStart:yaw, turn,
          elapsed: 0,
          duration: THREE.MathUtils.clamp(.36+distance*.37,.42,2.35),
        };
      }
    }
  }
});

dom.addEventListener('wheel', (e) => {
  e.preventDefault();
  stopTour();
  if(transition || walkGoal) interruptMove();
  if (mode === 'orbit') {
    targetOrbitRadius = THREE.MathUtils.clamp(targetOrbitRadius + e.deltaY * 0.012, 6.5, 22);
  } else {
    scrollVel = THREE.MathUtils.clamp(scrollVel - e.deltaY * 0.018, -4.5, 4.5);
  }
  motionUntil = performance.now() + 140;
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
    targetOrbitRadius = THREE.MathUtils.clamp(targetOrbitRadius - (dist - pinchStartDist) * 0.04, 6.5, 22);
    pinchStartDist = dist;
    motionUntil = performance.now() + 140;
    markDirty();
  }
}, { passive: true });

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  keys.add(k);
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if(k==='home') {e.preventDefault();stopTour();goToView('room_wide',0);}
  if (k === 'h' || k === '?') toggleHelp();
  if (k === 'm') toggleMinimap();
  if (k === 'c') toggleCustomizer();
  if (k === 'f') toggleFullscreen();
  if (k === 'p') takeScreenshot();
  if (k === 'escape') { closeHelp(); wardrobes.close(); }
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
    markDirty(false,true);
    showToast(`${btn.textContent.trim()}: ${isNowOn ? 'ON' : 'OFF'}`);
  });
});

// Onyx Backlight Warmth Tone
document.querySelectorAll('[data-onyx]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-onyx]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    mats.setOnyxTone(btn.dataset.onyx);
    markDirty(false,true);
    showToast(`Onyx Glow: ${btn.textContent.trim()}`);
  });
});

// Bedroom Floor Finish Selector
document.querySelectorAll('[data-floor]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-floor]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    mats.setFloorFinish(btn.dataset.floor);
    markDirty(false,true);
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

function resizeView() {
  scene.userData.reflectionVersion++;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const pr = renderScale(w,h);
  const reframe = ['dresser','onyx_wall','room_wide'].includes(activeViewId) && (camera.aspect<.9)!==(w/h<.9);
  camera.aspect = w / h;
  camera.fov=roomFov(camera.aspect);
  if(reframe) goToView(activeViewId,0);
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h);
  composer.setPixelRatio(pr);
  composer.setSize(w, h);
  bloomPass.setSize(Math.max(1, Math.floor(w * pr * 0.5)), Math.max(1, Math.floor(h * pr * 0.5)));
  markDirty();
}
window.addEventListener('resize',resizeView);
const qualityButtons=document.querySelectorAll('[data-quality]');
for(const button of qualityButtons) button.addEventListener('click',()=>{
  quality=button.dataset.quality;
  for(const option of qualityButtons){
    option.classList.toggle('active',button===option);
    option.setAttribute('aria-pressed',String(button===option));
  }
  resizeView();
  showToast(renderer.domElement.width+' × '+renderer.domElement.height+' pixels');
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

// Quintic smootherstep for Shapespark-like silky view & walk glides
function ease(t) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _inputDir = new THREE.Vector3();
const previousPosition = new THREE.Vector3();

function animate(now = performance.now()) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastMs) / 1000, 0.05);
  lastMs = now;

  const lookDamp = 1 - Math.exp(-16 * dt);
  const moveDamp = 1 - Math.exp(-11 * dt);
  let moving = Boolean(transition || walkGoal || (tourRunning && mode === 'orbit') || now < motionUntil);

  if (transition) {
    transition.elapsed += dt;
    const t = Math.min(1, transition.elapsed / transition.duration);
    const e = ease(t);
    if(transition.path) transition.path.getPoint(e,camera.position);
    else camera.position.lerpVectors(transition.startPos, transition.endPos, e);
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
    const glide=t*t*(3-2*t);
    camera.position.lerpVectors(walkGoal.start,walkGoal.end,glide);
    world.clampWalkPosition(camera.position,undefined,true);
    yaw=targetYaw=walkGoal.yawStart+walkGoal.turn*glide;
    pitch=targetPitch=THREE.MathUtils.lerp(walkGoal.pitchStart,walkGoal.pitchEnd,glide);
    applyWalkRotation();
    if(t>=1) {seated=walkGoal.seated; walkGoal=null;}
  } else if (mode === 'walk') {
    // Silky damped mouse/touch look inertia
    const dyaw = targetYaw - yaw;
    const dpitch = targetPitch - pitch;
    if (Math.abs(dyaw) > 1e-4 || Math.abs(dpitch) > 1e-4) {
      yaw += dyaw * lookDamp;
      pitch += dpitch * lookDamp;
      applyWalkRotation();
      moving = true;
    }

    // Silky damped WASD & scroll glide acceleration/deceleration
    _fwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
    _fwd.y = 0;
    if (_fwd.lengthSq() > 0.0001) _fwd.normalize();
    _right.crossVectors(_fwd, THREE.Object3D.DEFAULT_UP).normalize();

    _inputDir.set(0, 0, 0);
    if (keys.has('w') || keys.has('arrowup')) _inputDir.add(_fwd);
    if (keys.has('s') || keys.has('arrowdown')) _inputDir.sub(_fwd);
    if (keys.has('d') || keys.has('arrowright')) _inputDir.add(_right);
    if (keys.has('a') || keys.has('arrowleft')) _inputDir.sub(_right);
    if (_inputDir.lengthSq() > 0.0001) {
      _inputDir.normalize().multiplyScalar(1.75);
      stopTour();
    }
    if (Math.abs(scrollVel) > 0.01) {
      _inputDir.addScaledVector(_fwd, scrollVel);
      scrollVel *= Math.exp(-9 * dt);
    } else {
      scrollVel = 0;
    }

    walkVel.lerp(_inputDir, moveDamp);
    const targetEyeVel = (keys.has('e') ? 1.0 : 0) - (keys.has('q') ? 1.0 : 0);
    eyeVel += (targetEyeVel - eyeVel) * moveDamp;

    if (walkVel.lengthSq() > 1e-5 || Math.abs(eyeVel) > 1e-3) {
      previousPosition.copy(camera.position);
      camera.position.addScaledVector(walkVel, dt);
      if (Math.abs(eyeVel) > 1e-3) {
        eyeOffset = THREE.MathUtils.clamp(eyeOffset + eyeVel * dt, -0.45, 0.55);
        camera.position.y = EYE_H + eyeOffset;
      }
      world.clampWalkPosition(camera.position,previousPosition,seated);
      if(seated && world.clearWalk(camera.position,camera.position)) seated=false;
      moving = true;
    }
    if(!seated && Math.abs(camera.position.y-EYE_H-eyeOffset)>.001) {
      camera.position.y=THREE.MathUtils.lerp(camera.position.y,EYE_H+eyeOffset,moveDamp);
      moving=true;
    }
  } else if (mode === 'orbit') {
    if (!isDragging && tourRunning) targetOrbitTheta += dt * 0.25;
    const dT = targetOrbitTheta - orbitTheta;
    const dP = targetOrbitPhi - orbitPhi;
    const dR = targetOrbitRadius - orbitRadius;
    if (Math.abs(dT) > 1e-4 || Math.abs(dP) > 1e-4 || Math.abs(dR) > 1e-3) {
      orbitTheta += dT * lookDamp;
      orbitPhi += dP * lookDamp;
      orbitRadius += dR * lookDamp;
      applyOrbitCamera();
      moving = true;
    }
  }

  if (tourRunning && !transition) {
    tourWaitTimer -= dt;
    if (tourWaitTimer <= 0) {
      tourIndex = (tourIndex + 1) % world.views.length;
      goToView(world.views[tourIndex].id, 1.6);
      tourWaitTimer = 4.2;
    }
  }

  syncStorage();
  if(wardrobes.update(dt)) {
    moving=true;
    scene.userData.reflectionVersion++;
  }

  // Single unified pipeline: ZERO colour/brightness/AO/bloom fluctuation between moving & still!
  if (moving) {
    scene.userData.moving = true;
    settleAt = now + 140;
    needsRender = false;
    updateMinimapMarker();
    composer.render();
  } else if (settleAt > 0 && now >= settleAt) {
    settleAt = 0;
    scene.userData.moving = false;
    needsRender = false;
    updateMinimapMarker();
    composer.render();
  } else if (needsRender) {
    scene.userData.moving = false;
    needsRender = false;
    updateMinimapMarker();
    composer.render();
  }
}

animate();
document.getElementById('startup').remove();
