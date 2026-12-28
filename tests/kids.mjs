import assert from 'node:assert/strict';
import * as THREE from 'three';
import { constrain, clearWalk, approachKids } from '../src/kids/navigation.js';
import { buildKidsWardrobes } from '../src/kids/wardrobes.js';
import { ARCH_ZC, SUITE_W, SUITE_D, EYE_H } from '../src/kids/layout.js';

// 1. Archway walk-through transit works cleanly along X=2.85
assert.ok(clearWalk({ x: 2.85, z: 4.5 }, { x: 2.85, z: 2.5 }), 'Should walk straight through rounded archway');
// Archway left wing blocks transit
assert.equal(clearWalk({ x: 0.9, z: 4.5 }, { x: 0.9, z: 2.5 }), false, 'Arch left wing must block walk');
// Bed blocks walk when not overSeats
const bedTest = { x: 1.4, z: 6.35 };
constrain(bedTest, { x: 3.5, z: 6.35 }, false);
assert.ok(bedTest.x >= 2.75, 'Bed front edge must block walk');
// Explicit approach stops safely off walls
const wallHit = approachKids(new THREE.Vector3(2.8, EYE_H, 5.0), new THREE.Vector3(2.8, 1.5, SUITE_D - 0.05), EYE_H);
assert.ok(wallHit && wallHit.end.z < SUITE_D - 0.35);

// 2. Interactive 3-bay Kids' Wardrobes open/close & drawer controls
const parent = new THREE.Group();
const mats = new Proxy({}, {
  get: (o, k) => {
    if (k === 'walnutMat') return (o[k] ??= new THREE.MeshStandardMaterial());
    if (k === 'champagneChromeMat') return (o[k] ??= new THREE.MeshStandardMaterial());
    if (k === 'warmLedMat') return (o[k] ??= new THREE.MeshBasicMaterial());
    return (o[k] ??= new THREE.MeshStandardMaterial());
  },
});
const w = buildKidsWardrobes(parent, mats, null);
assert.equal(w.cases.length, 3, 'Expected 3 interactive wardrobe bays');
let targetMesh;
w.cases[0].doors[0].traverse((o) => { if (o.isMesh && !targetMesh) targetMesh = o; });
assert.ok(targetMesh && w.interact(targetMesh));
assert.equal(w.active, w.cases[0]);
for (let i = 0; i < 40; i++) w.update(0.05);
assert.ok(Math.abs(w.cases[0].doors[0].rotation.y) > 1.2, 'Door should swing open');
w.toggleDrawer(1);
for (let i = 0; i < 40; i++) w.update(0.05);
assert.ok(w.cases[0].drawers[1].position.z > 0.2, 'Drawer should slide open');
w.close();
for (let i = 0; i < 40; i++) w.update(0.05);
assert.ok(Math.abs(w.cases[0].doors[0].rotation.y) < 0.05, 'Door should close cleanly');
console.log('Kids Suite navigation bounds, archway transit, and 3-bay interactive wardrobes passed');

// Imported geometry and procedural cloth must stay aligned in both builds.
const { readFile } = await import('node:fs/promises');
const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
const { refineRelief } = await import('../src/kids/relief.js');
const { refineCeiling } = await import('../src/kids/ceilingDetail.js');
const { dressFurniture } = await import('../src/kids/styling.js');
const { addKidsBedding } = await import('../src/kids/bedding.js');
async function loadRoomPart(name) {
  const bytes = await readFile(new URL('../src/kids/assets/kids-' + name + '.glb', import.meta.url));
  return (await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')).scene;
}
const wall = await loadRoomPart('feature-wall');
const ceiling = await loadRoomPart('ceiling');
const furniture = await loadRoomPart('furniture');
refineRelief(wall, mats);
refineCeiling(ceiling, mats);
const bedding = addKidsBedding(parent, mats);
dressFurniture(furniture, bedding);
for (const part of [wall, ceiling, furniture, bedding]) {
  part.traverse(mesh => {
    if (!mesh.isMesh) return;
    for (const attr of Object.values(mesh.geometry.attributes)) {
      assert(attr.array.every(Number.isFinite), mesh.name + ' contains invalid geometry');
    }
  });
}
const box = mesh => new THREE.Box3().setFromObject(mesh);
const bed = box(furniture.getObjectByName('Bed_Plinth'));
const linens = box(bedding);
assert(linens.min.z > bed.min.z && linens.max.z < bed.max.z, 'Cloth overhang exceeds the bed frame');
const innerRing = box(ceiling.getObjectByName('KidsCeil_InnerMetalRim'));
const outerRing = box(ceiling.getObjectByName('KidsCeil_OuterMetalRim'));
assert(innerRing.min.x > outerRing.min.x && innerRing.max.x < outerRing.max.x);
assert(innerRing.min.z > outerRing.min.z && innerRing.max.z < outerRing.max.z);
console.log('Kids room relief, nested ceiling rings and bedding geometry passed');
