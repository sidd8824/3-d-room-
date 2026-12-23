import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { createFurnitureMaterials } from './materials.js';
import { FURNITURE_CATALOG } from './pieces.js';

const container = document.getElementById('viewport');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.96;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf7f5f2);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.65;

const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.05, 60);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI * 0.495;
controls.minDistance = 0.6;
controls.maxDistance = 8.0;

// Clean white studio cyclorama floor with soft contact shadows
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(14, 64),
  new THREE.MeshStandardMaterial({ color: 0xf6f4f0, roughness: 0.72, metalness: 0.02 })
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

// Studio 3-point softbox lighting
const hemi = new THREE.HemisphereLight(0xffffff, 0xe8dfd5, 0.9);
scene.add(hemi);

const keyLight = new THREE.DirectionalLight(0xfffaf2, 2.2);
keyLight.position.set(4.5, 6.5, 5.5);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 20;
keyLight.shadow.camera.left = -3.2;
keyLight.shadow.camera.right = 3.2;
keyLight.shadow.camera.top = 3.2;
keyLight.shadow.camera.bottom = -3.2;
keyLight.shadow.bias = -0.0004;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0xfff1dc, 0.9);
rimLight.position.set(-4.5, 4.0, -3.5);
scene.add(rimLight);

const mats = createFurnitureMaterials();
let currentMesh = null;
let currentItem = null;
let autoSpin = false;

const titleEl = document.getElementById('piece-title');
const subEl = document.getElementById('piece-sub');
const listEl = document.getElementById('piece-list');

function selectPiece(id) {
  const item = FURNITURE_CATALOG.find((x) => x.id === id) || FURNITURE_CATALOG[0];
  currentItem = item;
  if (currentMesh) scene.remove(currentMesh);
  currentMesh = item.build(mats);
  scene.add(currentMesh);

  camera.position.set(...item.camPos);
  controls.target.set(...item.target);
  controls.update();

  titleEl.textContent = item.title;
  subEl.textContent = item.subtitle;
  document.querySelectorAll('.piece-btn').forEach((b) => b.classList.toggle('active', b.dataset.id === item.id));
}

FURNITURE_CATALOG.forEach((item) => {
  const btn = document.createElement('button');
  btn.className = 'piece-btn';
  btn.dataset.id = item.id;
  btn.textContent = item.title;
  btn.addEventListener('click', () => selectPiece(item.id));
  listEl.appendChild(btn);
});

document.getElementById('btn-spin').addEventListener('click', (e) => {
  autoSpin = !autoSpin;
  e.currentTarget.classList.toggle('active', autoSpin);
});

// Download crisp 4K (3840x2160) studio PNG directly from browser!
document.getElementById('btn-4k').addEventListener('click', () => {
  if (!currentItem) return;
  const oldW = window.innerWidth;
  const oldH = window.innerHeight;
  const oldPR = renderer.getPixelRatio();
  renderer.setPixelRatio(1);
  renderer.setSize(3840, 2160, false);
  camera.aspect = 3840 / 2160;
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png');
  renderer.setPixelRatio(oldPR);
  renderer.setSize(oldW, oldH, false);
  camera.aspect = oldW / oldH;
  camera.updateProjectionMatrix();

  const a = document.createElement('a');
  a.download = `${currentItem.id}-4K.png`;
  a.href = url;
  a.click();
});

// Export current individual 3D piece as a .glb file!
document.getElementById('btn-glb').addEventListener('click', () => {
  if (!currentMesh || !currentItem) return;
  const exporter = new GLTFExporter();
  exporter.parse(
    currentMesh,
    (glb) => {
      const blob = new Blob([glb], { type: 'model/gltf-binary' });
      const a = document.createElement('a');
      a.download = `${currentItem.id}.glb`;
      a.href = URL.createObjectURL(blob);
      a.click();
    },
    (err) => console.error(err),
    { binary: true }
  );
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// URL hash support: #piece=01-wave-king-bed&clean (for clean 4K headless studio captures!)
const hash = window.location.hash.replace(/^#/, '');
const parts = new Set(hash.split('&').filter(Boolean));
const pm = hash.match(/piece=([a-z0-9-]+)/i);
selectPiece(pm ? pm[1] : FURNITURE_CATALOG[0].id);
if (parts.has('clean')) {
  document.getElementById('hud').style.display = 'none';
}

function animate() {
  requestAnimationFrame(animate);
  if (autoSpin && currentMesh) currentMesh.rotation.y += 0.005;
  controls.update();
  renderer.render(scene, camera);
}
animate();
