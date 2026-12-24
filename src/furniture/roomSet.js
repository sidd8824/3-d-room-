import { installBounce } from '../daylight.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FURNITURE_CATALOG, buildSculpturalVanity, buildCurvedVanityStool } from './pieces.js';

// Batch static meshes in local space. Keep the nightstands mirrored via their
// parent transforms so the winding of their triangles stays correct.
function batch(root) {
  root.updateMatrixWorld(true);
  const local = root.matrixWorld.clone().invert();
  const groups = new Map();
  root.traverse(mesh => {
    if (!mesh.isMesh || mesh.material.transparent) return;
    const key = mesh.material.uuid + Boolean(mesh.geometry.index);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(mesh);
  });
  for (const meshes of groups.values()) {
    if (meshes.length < 2) continue;
    const geometries = meshes.map(m => m.geometry.clone().applyMatrix4(
      new THREE.Matrix4().multiplyMatrices(local, m.matrixWorld)));
    const combined = new THREE.Mesh(mergeGeometries(geometries), meshes[0].material);
    combined.castShadow = combined.receiveShadow = true;
    for (const m of meshes) m.removeFromParent();
    root.add(combined);
  }
}

export function furnishRoom(parent, materials, floor, rug) {
  // Thin tinted glass avoids a second scene-wide refraction pass per camera.
  materials.amberGlass = new THREE.MeshStandardMaterial({
    color:0xefbe83, metalness:.36, roughness:.15, transparent:true,
    opacity:.45, depthWrite:false, envMapIntensity:1.5,
  });
  const ensemble = FURNITURE_CATALOG.find(piece => piece.id === '23-bedside-ensemble').build(materials);
  const setBounce = installBounce(ensemble, floor, rug);
  for (const part of ensemble.children) batch(part);
  ensemble.rotation.y = -Math.PI / 2;
  ensemble.position.set(3.15,.017,2.26);
  const vanity = buildSculpturalVanity(materials);
  const stool = buildCurvedVanityStool(materials);
  batch(vanity);
  batch(stool);
  vanity.rotation.y = stool.rotation.y = 0;
  vanity.scale.set(0.85, 0.92, 0.90);
  stool.scale.setScalar(0.92);
  vanity.position.set(5.33, .003, 3.75);
  stool.position.set(5.54, .005, 4.29);
  parent.add(ensemble, vanity, stool);
  vanity.name="suiteVanity";
  return setBounce;
}
