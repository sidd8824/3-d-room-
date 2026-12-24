import {loader} from './textureLoader.js';
import {linen,boucle} from './scans.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';
import rugUrl from './textures/Rug.jpg';
import geometry from './textures/architecture.glb';

// Stream the web asset through the same decoder as the embedded offline bytes.
async function loadGeometry() {
  const source = typeof geometry === 'string' ? await fetch(geometry) : new Response(geometry);
  if (!source.ok) throw new Error('Architecture download failed ('+source.status+')');
  const stream = source.body.pipeThrough(new DecompressionStream('gzip'));
  const gltf = new GLTFLoader();
  let decoder;
  if (import.meta.env.HOSTED) {
    const {DRACOLoader} = await import('three/examples/jsm/loaders/DRACOLoader.js');
    decoder = new DRACOLoader().setDecoderPath(import.meta.env.DECODERS).setWorkerLimit(2);
    gltf.setDRACOLoader(decoder);
  }
  try {
    return await gltf.parseAsync(await new Response(stream).arrayBuffer(), '');
  } finally {
    decoder?.dispose();
  }
}
const [{scene}, rugMap] = await Promise.all([
  loadGeometry(),
  loader.loadAsync(rugUrl),
]);
rugMap.colorSpace = THREE.SRGBColorSpace;
rugMap.anisotropy = 4;

for (const mesh of scene.children) {
  const key = mesh.name.replace(/[0-9]+$/, '').split('_')[1];
  mesh.userData.finish = key;
  // Convert glTF top-left UVs to match our Three.js texture loader.
  const uv = mesh.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setY(i, (1 - uv.getY(i)) / (key === 'Carving' ? 4 : 1));
  }
}

export function installArchitecture(suite, ceiling, mats) {
  const seat = mats.drapeCurtainMat.clone();
  Object.assign(seat,linen);
  seat.normalScale.set(.42,.42);
  seat.color.setHex(0xf7e5d2);
  const cushion = seat.clone();
  Object.assign(cushion,boucle);
  cushion.color.setHex(0xb39575);
  const rugAO = mats.bedroomFloorMat.aoMap.clone();
  rugAO.repeat.set(3.36/4.52,3.45/6.12);
  rugAO.offset.set(.91/4.52,(6.11-2.26-1.725)/6.12);
  rugAO.needsUpdate = true;
  const finishes = {
    Rug: new THREE.MeshStandardMaterial({map:rugMap,roughness:.96,aoMap:rugAO}),
    Cotton: seat, Suede: cushion,
    Seat: seat, Piping: mats.warmTaupeTrimMat, Bronze: mats.darkBronzeFrame,
    Shadow: mats.darkBronzeFrame, Stone: mats.onyxWaveMat, Joinery: mats.darkWalnutMat,
    Carving: mats.carvedWalnutMat, Satin: mats.chandelierBrassMat, Gold: mats.brushedBrassMat,
    Inlay: mats.brightGoldBrassMat, Lamp: mats.pendantGlassMat, Crystal: mats.crystalRodMat,
    Glow: mats.chandelierBulbMat, Diffuser: mats.chandelierDiffuserMat, Ceiling: mats.ceilingPlasterMat,
    Linear: mats.warmCoveGlow, Linen: mats.drapeCurtainMat, Sheer: mats.sheerCurtainMat,
  };
  for (const mesh of scene.children) {
    const part = mesh.name.split('_')[0];
    if (part === 'Chandelier' || part === 'Ceiling') continue;
    const key = mesh.userData.finish;
    mesh.material = finishes[key];
    if (!mesh.material) throw new Error('Missing finish for ' + mesh.name);
    mesh.castShadow = !mesh.material.transparent && !['Glow','Linear','Crystal','Lamp','Satin','Gold','Stone','Joinery','Carving'].includes(key);
    mesh.receiveShadow = true;
    const parent = ['Chandelier','Ceiling'].includes(part) ? ceiling : suite;
    parent.add(mesh.clone());
  }
  return finishes.Rug;
}
