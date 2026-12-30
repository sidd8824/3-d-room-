import assert from 'node:assert/strict';
import * as THREE from 'three';
import { constrain, clearWalk, approachKids } from '../src/kids/navigation.js';
import { buildKidsWardrobes } from '../src/kids/wardrobes.js';
import { BED, WARDROBE, ENTRY, SUITE_W, SUITE_D, EYE_H } from '../src/kids/layout.js';

assert.equal(SUITE_W, 175 * .0254);
assert.equal(SUITE_D, 240 * .0254);
assert(ENTRY.left > WARDROBE.maxX && ENTRY.hinge < SUITE_W);
assert(clearWalk({ x: 3.65, z: 5.67 }, { x: 3.65, z: 4.2 }));
assert(!clearWalk({x:1.2,z:4.4},{x:1.2,z:5.6}));
const bedTest = {x:3.6,z:BED.centerZ};
constrain(bedTest,{x:1.6,z:BED.centerZ});
assert(bedTest.x < BED.minX);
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
console.log('Kids Suite navigation bounds, D1 clearance, and 3-bay interactive wardrobes passed');

// Imported geometry and procedural cloth must stay aligned in both builds.
const { readFile } = await import('node:fs/promises');
const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
const { refineRelief } = await import('../src/kids/relief.js');
const { refineCeiling } = await import('../src/kids/ceilingDetail.js');
const { dressFurniture, fitBed } = await import('../src/kids/styling.js');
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
const bedding = addKidsBedding(furniture, mats);
const fabrics = new Set();
bedding.traverse(mesh => {
  if (!mesh.isMesh) return;
  const { map, normalMap, roughnessMap } = mesh.material;
  assert(map && normalMap && roughnessMap, mesh.name + ' is missing a fabric channel');
  assert.equal(map.colorSpace, THREE.SRGBColorSpace);
  for (const channel of [normalMap, roughnessMap]) {
    assert.equal(channel.colorSpace, THREE.NoColorSpace);
    assert(channel.repeat.equals(map.repeat), mesh.name + ' has misaligned yarn maps');
  }
  fabrics.add(map.source);
});
assert.equal(fabrics.size, 5, 'Expect distinct duvet, throw and three pillow weaves');
dressFurniture(furniture, bedding);
fitBed(furniture);
furniture.updateMatrixWorld(true);
for (const part of [wall, ceiling, furniture, bedding]) {
  part.traverse(mesh => {
    if (!mesh.isMesh) return;
    for (const attr of Object.values(mesh.geometry.attributes)) {
      assert(attr.array.every(Number.isFinite), mesh.name + ' contains invalid geometry');
    }
  });
}
const box = mesh => new THREE.Box3().setFromObject(mesh);
// Only the plinth of the old nightstand trim should remain below the new drawers.
const trim = furniture.getObjectByName('Nightstand_Seams').geometry;
assert(trim.index.count > 0);
assert(trim.index.array.every(i => trim.attributes.position.getY(i) < .225));
const bed = box(furniture.getObjectByName('Bed_Plinth'));
const linens = box(bedding);
for (const axis of ['x','z']) for (const edge of ['min','max']) {
  assert(Math.abs(bed[edge][axis]-BED[edge+axis.toUpperCase()])<.012);
}
const cabinet = box(w.root);
assert(Math.abs(cabinet.max.x-WARDROBE.maxX)<.025);
assert(Math.abs(cabinet.min.z-WARDROBE.minZ)<.07);
assert(linens.min.z > bed.min.z && linens.max.z < bed.max.z, 'Cloth overhang exceeds the bed frame');
const innerRing = box(ceiling.getObjectByName('KidsCeil_InnerMetalRim'));
const outerRing = box(ceiling.getObjectByName('KidsCeil_OuterMetalRim'));
assert(innerRing.min.x > outerRing.min.x && innerRing.max.x < outerRing.max.x);
assert(innerRing.min.z > outerRing.min.z && innerRing.max.z < outerRing.max.z);
console.log('Kids room relief, nested ceiling rings and bedding geometry passed');

// Every preset must be able to reach the window, wardrobe aisle and lobby entrance.
const { walkRoute } = await import('../src/kids/navigation.js');
const { KIDS_VIEWS } = await import('../src/kids/layout.js');
const { pickRoom, walkAnimation } = await import('../src/kids/explore.js');

// A full-width contact shadow sits just above the wood. Click through it
// and keep the original heading and pitch throughout the move.
{
  const suite = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(5, 7), new THREE.MeshStandardMaterial());
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(2.2, 0, 3);
  floor.userData.walkable = true;
  const shadow = floor.clone();
  shadow.userData = {};
  shadow.material = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  shadow.position.y = .0014;
  suite.add(floor, shadow);
  suite.updateMatrixWorld(true);
  const camera = new THREE.PerspectiveCamera(70, 1, .08, 120);
  camera.position.set(1.45, EYE_H, 4.4);
  camera.lookAt(1.55, 0, 2.6);
  camera.updateMatrixWorld(true);
  const view = camera.quaternion.clone();
  const canvas = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }) };
  const goal = pickRoom({ suite, wardrobes: w }, camera, canvas, { clientX: 50, clientY: 50 }, false);
  assert(goal.end.distanceTo(new THREE.Vector3(1.55, EYE_H, 2.6)) < 1e-6);
  const glide = walkAnimation(camera, goal);
  for (let i = 0; i < 100; i++) {
    const done = glide(.02);
    assert(camera.quaternion.equals(view), 'Click-to-walk changed gaze');
    if (done) break;
  }
  assert(camera.position.distanceTo(goal.end) < 1e-6);
}
for (const view of KIDS_VIEWS.filter(v => v.mode === 'walk')) {
  const start = new THREE.Vector3(...view.pos);
  assert(clearWalk(start,start),view.id);
  for (const end of [new THREE.Vector3(1.12, EYE_H, 4.73), new THREE.Vector3(2.8, EYE_H, 1.02),
    new THREE.Vector3(3.74, EYE_H, 5.58)]) {
    const path = walkRoute(start, end);
    assert(path?.length, view.id);
    let prev = start;
    for (const next of path) {
      assert(clearWalk(prev, next), view.id);
      prev = next;
    }
    const camera = new THREE.PerspectiveCamera();
    camera.position.copy(start);
    const move = walkAnimation(camera, { path, end });
    for (let i = 0; i < 500 && !move(.02); i++);
    assert(camera.position.distanceTo(end) < 1e-5, view.id);
  }
}
console.log('Floor click gaze and all preset routes to wardrobe, window and D1 passed');

// Static batching must preserve world placement and material boundaries.
const { batchDecor } = await import('../src/kids/performance.js');
const decor = new THREE.Group();
decor.position.set(1, 0, 2);
const brass = new THREE.MeshStandardMaterial();
const glass = new THREE.MeshStandardMaterial({ transparent: true });
for (let i = 0; i < 4; i++) {
  const mount = new THREE.Group();
  mount.position.x = i * .2;
  mount.add(new THREE.Mesh(new THREE.BoxGeometry(.15,.15,.15), i === 3 ? glass : brass));
  decor.add(mount);
}
const before = box(decor);
batchDecor(decor);
const draws = [];
decor.traverseVisible(m => { if (m.isMesh) draws.push(m); });
assert.equal(draws.length, 2);
assert(draws.some(m => m.material === glass));
assert(box(decor).min.distanceTo(before.min) < 1e-5);
assert(box(decor).max.distanceTo(before.max) < 1e-5);
console.log('Static decor batching preserves placement and transparency');

// Printed book faces keep their own UVs and the source box stays reusable.
const sharedBox = new THREE.BoxGeometry();
const cover = new THREE.MeshStandardMaterial();
const book = new THREE.Mesh(sharedBox, [brass, brass, cover, brass, brass, brass]);
const shelf = new THREE.Group();
shelf.add(book);
batchDecor(shelf);
assert.equal(sharedBox.groups.length, 6);
assert.equal(book.geometry.groups.length, 2);
assert.equal(book.geometry.index.count, 36);
const printed = book.geometry.groups.find(g => book.material[g.materialIndex] === cover);
assert.deepEqual([...book.geometry.index.array.slice(printed.start, printed.start + printed.count)],
  [...sharedBox.index.array.slice(12, 18)]);

// Lighting optimization must retain the existing finish and its shader cache key.
const { optimizeLocalLights } = await import('../src/kids/performance.js');
cover.customProgramCacheKey = () => 'custom-finish';
cover.onBeforeCompile = shader => { shader.fragmentShader += '\n// custom finish'; };
optimizeLocalLights(shelf);
const shader = { fragmentShader: '#include <lights_fragment_begin>' };
cover.onBeforeCompile(shader);
assert.match(shader.fragmentShader, /if \(directLight.visible\) RE_Direct/);
assert.match(shader.fragmentShader, /custom finish/);
assert.match(cover.customProgramCacheKey(), /custom-finish/);
console.log('Book materials and local-light shader integration passed');
