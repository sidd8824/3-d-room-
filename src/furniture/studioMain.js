import {pottedPlant} from './plant.js';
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
renderer.toneMappingExposure = 0.75;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf7f5f2);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.65;

const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.002, 150);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI * 0.495;
controls.minDistance = 0.6;
controls.maxDistance = 8.0;

// Clean white studio cyclorama floor with soft contact shadows
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(100, 64),
  new THREE.ShadowMaterial({opacity:0.055})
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
keyLight.shadow.radius=6;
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

// Cache a low-angle contact shadow from the underside of each model.
// Only recompute when the user changes pieces.
const contact=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({
  transparent:true,depthWrite:false,color:0x311c0f
}));
contact.rotation.x=-Math.PI/2;
scene.add(contact);
function groundShadow(mesh,box){
  const size=box.getSize(new THREE.Vector3());
  const center=box.getCenter(new THREE.Vector3());
  const span=Math.max(size.x,size.z)*1.45;
  const camera=new THREE.OrthographicCamera(-span/2,span/2,span/2,-span/2,.001,span*.21);
  camera.position.set(center.x,box.min.y-.002,center.z);
  camera.up.set(0,0,1);
  camera.lookAt(center);
  const rt=new THREE.WebGLRenderTarget(384,384);
  const shadowScene=new THREE.Scene();
  shadowScene.background=new THREE.Color(0);
  shadowScene.overrideMaterial=new THREE.MeshDepthMaterial({side:THREE.DoubleSide});
  shadowScene.add(mesh);
  renderer.setRenderTarget(rt);
  renderer.render(shadowScene,camera);
  renderer.setRenderTarget(null);
  scene.add(mesh);
  const pixels=new Uint8Array(384*384*4);
  renderer.readRenderTargetPixels(rt,0,0,384,384,pixels);
  rt.dispose();
  shadowScene.overrideMaterial.dispose();
  const src=document.createElement('canvas');
  src.width=src.height=384;
  const img=new ImageData(384,384);
  for(let i=0;i<pixels.length;i+=4){
    img.data[i+3]=255*Math.pow(pixels[i]/255,3);
  }
  src.getContext('2d').putImageData(img,0,0);
  const canvas=src.cloneNode(),ctx=canvas.getContext('2d');
  for(const [blur,opacity] of [[2,.53],[10,.34],[20,.23]]){
    ctx.filter='blur('+blur+'px)';
    ctx.globalAlpha=opacity;
    ctx.drawImage(src,0,0);
  }
  contact.material.map?.dispose();
  contact.material.map=new THREE.CanvasTexture(canvas);
  contact.material.needsUpdate=true;
  contact.position.set(center.x,box.min.y-.0005,center.z);
  contact.scale.set(span,span,1);
  contact.rotation.order='YXZ';
  contact.rotation.y=0;
  contact.userData.origin=contact.position.clone();
}

const plantBtn=document.createElement('button');
plantBtn.className='act-btn secondary';
plantBtn.textContent='Add plant';
document.querySelector('.actions').prepend(plantBtn);
const decor=pottedPlant(mats);
plantBtn.onclick=()=>{
  if(decor.parent)decor.removeFromParent();
  else currentMesh.add(decor);
  plantBtn.textContent=decor.parent?'Remove plant':'Add plant';
};

function selectPiece(id) {
  decor.removeFromParent();
  plantBtn.textContent='Add plant';
  plantBtn.hidden=id!=='04-wave-dresser-mirror';
  const item = FURNITURE_CATALOG.find((x) => x.id === id) || FURNITURE_CATALOG[0];
  currentItem = item;
  if (currentMesh) {
    scene.remove(currentMesh);
    currentMesh.traverse(o=>o.geometry?.dispose());
  }
  currentMesh = item.build(mats);
  scene.add(currentMesh);

  const bounds=new THREE.Box3().setFromObject(currentMesh,true);
  groundShadow(currentMesh,bounds);
  floor.position.y=bounds.min.y-.001;
  const size=bounds.getSize(new THREE.Vector3());
  const scale=Math.max(size.x,size.y,size.z);
  camera.near=scale*.035;
  camera.updateProjectionMatrix();
  controls.minDistance=scale*.28;
  controls.maxDistance=scale*6;
  controls.enableDamping=false;
  controls.update();
  controls.enableDamping=true;
  if(item.camPos){
    camera.position.set(...item.camPos);
    controls.target.set(...item.target);
  } else {
    bounds.getCenter(controls.target);
    const direction=new THREE.Vector3(-.31,.24,1).normalize();
    const distance=Math.max(size.y+size.z*.24,(size.x+size.z*.31)/Math.min(camera.aspect,16/9))*1.81+size.z*.46;
    camera.position.copy(controls.target).addScaledVector(direction,distance);
  }
  if(standalone){
    controls.maxDistance=30;
    camera.position.sub(controls.target).multiplyScalar(Math.max(1,1.02/camera.aspect)).add(controls.target);
  } else if(item.camPos && camera.aspect<1.35) {
    camera.position.sub(controls.target).multiplyScalar(1.35/camera.aspect).add(controls.target);
  }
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
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    },
    (err) => console.error(err),
    { binary: true }
  );
});

window.addEventListener('resize', () => {
  if(standalone){
    const ratio=Math.max(1,1.02*window.innerHeight/window.innerWidth)/Math.max(1,1.02/camera.aspect);
    camera.position.sub(controls.target).multiplyScalar(ratio).add(controls.target);
  }
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// URL hash support: #piece=01-wave-king-bed&clean (for clean 4K headless studio captures!)
const hash = window.location.hash.replace(/^#/, '');
const parts = new Set(hash.split('&').filter(Boolean));
const pm = hash.match(/piece=([a-z0-9-]+)/i);
const standalone=document.body.hasAttribute('data-dresser');
if(standalone){
  document.getElementById('piece-list').remove();
  document.querySelector('.kicker').textContent='WALNUT   /   04';
  renderer.setClearColor(0x1c1d1f);
  scene.background=new THREE.Color(0x212225);
  controls.maxPolarAngle=Math.PI*.91;
  mats.mirrorGlass.roughness=.29;
  mats.mirrorGlass.metalness=.56;
  floor.material.opacity=.35;
}
selectPiece(standalone?'04-wave-dresser-mirror':pm ? pm[1] : '23-bedside-ensemble');
if(standalone){
  titleEl.textContent='Wave dresser';
  subEl.textContent='Walnut, ivory and brushed brass';
}
if (parts.has('clean')) {
  document.getElementById('hud').style.display = 'none';
}

function animate() {
  requestAnimationFrame(animate);
  if (autoSpin && currentMesh) {
    currentMesh.rotation.y+=.005;
    contact.rotation.y=currentMesh.rotation.y;
    contact.position.copy(contact.userData.origin).applyAxisAngle(new THREE.Vector3(0,1,0),currentMesh.rotation.y);
  }
  controls.update();
  if(standalone) floor.visible=contact.visible=camera.position.y>0;
  renderer.render(scene, camera);
}
animate();
