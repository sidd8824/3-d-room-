import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// A book has one printed face and five cloth faces. Combine repeated opaque
// material slots without mutating the unit box shared with other books.
function groupBoxFaces(mesh) {
  const g = mesh.geometry;
  if (g.type !== 'BoxGeometry') return;
  if (!g.index || mesh.material.some(m => m.transparent)) return;
  const faces = new Map();
  for (const { start, count, materialIndex } of g.groups) {
    const mat = mesh.material[materialIndex];
    if (!mat) return;
    if (!faces.has(mat)) faces.set(mat, []);
    const indices = faces.get(mat);
    for (let i = start; i < start + count; i++) indices.push(g.index.getX(i));
  }
  if (faces.size >= g.groups.length) return;
  const geometry = g.clone();
  geometry.clearGroups();
  const index = [];
  for (const indices of faces.values()) {
    geometry.addGroup(index.length, indices.length, geometry.groups.length);
    index.push(...indices);
  }
  geometry.setIndex(index);
  mesh.geometry = geometry;
  mesh.material = [...faces.keys()];
}

// Only decorative subtrees are eligible. Keep the animated drawers, lamps,
// wardrobe hinges and picking targets in their original hierarchy.
export function batchDecor(root) {
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const groups = new Map();
  root.traverseVisible(mesh => {
    if (!mesh.isMesh || mesh.isInstancedMesh || mesh.children.length) return;
    if (Array.isArray(mesh.material)) return groupBoxFaces(mesh);
    if (mesh.material.transparent) return;
    const g = mesh.geometry;
    if (mesh.matrixWorld.determinant() < 0) return;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const sphere = g.boundingSphere.clone().applyMatrix4(mesh.matrixWorld);
    const key = [mesh.material.id, mesh.castShadow, mesh.receiveShadow, mesh.renderOrder,
      Object.keys(g.attributes).sort().join(','), !!g.index, Math.floor(sphere.center.z / 1.32)].join(':');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(mesh);
  });
  for (const meshes of groups.values()) {
    if (meshes.length < 2) continue;
    const first = meshes[0];
    const parts = meshes.map(m => m.geometry.clone().applyMatrix4(
      new THREE.Matrix4().multiplyMatrices(inverse, m.matrixWorld)));
    const merged = mergeGeometries(parts);
    if (!merged) continue;
    const batch = new THREE.Mesh(merged, first.material);
    batch.castShadow = first.castShadow;
    batch.receiveShadow = first.receiveShadow;
    batch.renderOrder = first.renderOrder;
    root.add(batch);
    for (const m of meshes) m.removeFromParent();
  }
}

// Three evaluates the full physical BRDF even when point-light attenuation
// has already reached zero. Skip that work for the suite's short-range lights.
// Keep the built-in lighting, including shadow sampling, for every lit fragment.
export function optimizeLocalLights(scene) {
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  const start = chunk.indexOf('getPointLightInfo(');
  const end = chunk.indexOf('#pragma unroll_loop_end', start);
  if (start < 0 || end < 0) return;
  const point = chunk.slice(start, end).replace('RE_Direct(', 'if (directLight.visible) RE_Direct(');
  const localLights = chunk.slice(0, start) + point + chunk.slice(end);
  const materials = new Set();
  scene.traverse(object => {
    if (!object.isMesh) return;
    for (const mat of [object.material].flat()) {
      if (mat?.isMeshStandardMaterial) materials.add(mat);
    }
  });
  for (const mat of materials) {
    const compile = mat.onBeforeCompile;
    const key = mat.customProgramCacheKey();
    mat.customProgramCacheKey = () => key + ':local-lights';
    mat.onBeforeCompile = function(shader, renderer) {
      compile.call(this, shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', localLights);
    };
  }
}
