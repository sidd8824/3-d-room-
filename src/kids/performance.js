import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Only decorative subtrees are eligible. Keep the animated drawers, lamps,
// wardrobe hinges and picking targets in their original hierarchy.
export function batchDecor(root) {
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const groups = new Map();
  root.traverseVisible(mesh => {
    if (!mesh.isMesh || mesh.isInstancedMesh || mesh.children.length ||
        Array.isArray(mesh.material) || mesh.material.transparent) return;
    const g = mesh.geometry;
    if (mesh.matrixWorld.determinant() < 0) return;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const sphere = g.boundingSphere.clone().applyMatrix4(mesh.matrixWorld);
    const fine = sphere.radius < .055;
    const key = [mesh.material.id, mesh.castShadow, mesh.receiveShadow, mesh.renderOrder,
      Object.keys(g.attributes).sort().join(','), !!g.index, fine, Math.floor(sphere.center.z / 1.32)].join(':');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(mesh);
  });
  for (const meshes of groups.values()) {
    if (meshes.length < 3) continue;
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

// Keep one reusable HDR buffer so movement never resizes the full composer.
// The same photographic grade is applied to both paths.
export function motionRenderer(renderer, scene, camera, grade, mobile) {
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  const size = new THREE.Vector2();
  const budgets = mobile ? { smooth: 280000, high: 360000, ultra: 760000 }
    : { smooth: 320000, high: 540000, ultra: 1350000 };
  // Keep tiny fittings available to raycasts and stills. Skip submitting
  // their geometry during motion unless the camera is inspecting them.
  const details = [];
  scene.updateMatrixWorld(true);
  scene.traverseVisible(mesh => {
    if (!mesh.isMesh || mesh.isInstancedMesh || mesh.isSkinnedMesh) return;
    const g = mesh.geometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const radius = g.boundingSphere.radius * mesh.matrixWorld.getMaxScaleOnAxis();
    if (radius < .095) details.push({ mesh, radius, center: g.boundingSphere.center.clone() });
  });
  const center = new THREE.Vector3();
  const hidden = [];
  return quality => {
    renderer.getSize(size);
    const scale = Math.min(1, Math.sqrt(budgets[quality] / (size.x * size.y)));
    target.setSize(Math.max(1, Math.round(size.x * scale)), Math.max(1, Math.round(size.y * scale)));
    hidden.length = 0;
    for (const item of details) {
      const { mesh, radius } = item;
      if (!mesh.visible) continue;
      center.copy(item.center).applyMatrix4(mesh.matrixWorld);
      if (center.distanceToSquared(camera.position) > Math.max(.55, radius * 26) ** 2) {
        hidden.push(mesh);
        mesh.visible = false;
      }
    }
    renderer.setRenderTarget(target);
    try {
      renderer.render(scene, camera);
    } finally {
      for (const mesh of hidden) mesh.visible = true;
      renderer.setRenderTarget(null);
    }
    const previous = grade.renderToScreen;
    grade.renderToScreen = true;
    grade.render(renderer, null, target);
    grade.renderToScreen = previous;
  };
}
