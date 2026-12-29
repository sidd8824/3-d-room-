import * as THREE from 'three';
import { approachKids } from './navigation.js';
import { EYE_H } from './layout.js';

// Ignore hidden clothes. The nearest visible surface wins,
// so doors and drawers cannot be operated through walls or furniture.
export function pickRoom(world, camera, canvas, event, orbit) {
  const rect = canvas.getBoundingClientRect();
  const ray = new THREE.Raycaster();
  ray.setFromCamera({
    x: 2 * (event.clientX - rect.left) / rect.width - 1,
    y: 1 - 2 * (event.clientY - rect.top) / rect.height,
  }, camera);
  const meshes = [];
  if (!orbit) world.suite.traverseVisible(o => { if (o.isMesh) meshes.push(o); });
  const hit = ray.intersectObjects(orbit ? world.walkableMeshes : meshes, false)[0];
  if (!hit) return null;
  const { object, point } = hit;
  for (let p = object; p; p = p.parent) {
    if (p === world.door) return { door: true };
    if (p === world.wardrobes.root) return { storage: object };
    if (p.userData?.studyLamp) return { studyLamp: true };
    if (p.userData?.isStudyDeskDrawer) return { studyDrawer: object };
  }
  if (object.name === 'Lamp_CeramicBase' || object.name === 'Lamp_GlassShade') return { lamp: true };
  if (orbit) {
    const end = point.clone();
    end.y = EYE_H;
    world.clampWalkPosition(end);
    return { end };
  }
  const goal = approachKids(camera.position, point, EYE_H);
  if (!goal) return null;
  return { ...goal, focus: object.userData.walkable ? null : point };
}

// Move at a continuous speed through corners, easing only at the two ends.
export function walkAnimation(camera, { path, focus, end }) {
  const points = [camera.position.clone(), ...path];
  const lengths = path.map((p, i) => p.distanceTo(points[i]));
  const total = lengths.reduce((a, b) => a + b, 0);
  const initial = camera.quaternion.clone();
  const final = initial.clone();
  if (focus) {
    const dir = focus.clone().sub(end);
    const pitch = THREE.MathUtils.clamp(Math.atan2(dir.y, Math.hypot(dir.x, dir.z)), -1.14, 1.14);
    final.setFromEuler(new THREE.Euler(pitch, Math.atan2(-dir.x, -dir.z), 0, 'YXZ'));
  }
  let elapsed = 0;
  return dt => {
    elapsed += dt;
    const t = Math.min(1, elapsed / (.38 + total / 2.85));
    const progress = t * t * (3 - 2 * t);
    let remaining = total * progress;
    let i = 0;
    while (i < lengths.length - 1 && remaining > lengths[i]) remaining -= lengths[i++];
    camera.position.lerpVectors(points[i], points[i + 1], lengths[i] ? remaining / lengths[i] : 1);
    camera.quaternion.slerpQuaternions(initial, final, progress);
    return t === 1;
  };
}

export function bindStick(el, interrupt) {
  const axis = new THREE.Vector2();
  function move(e) {
    const r = el.getBoundingClientRect();
    axis.set(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2);
    axis.divideScalar(r.width * .32).clampLength(0, 1);
    el.firstElementChild.style.transform = `translate(${axis.x * 28}px,${axis.y * 28}px)`;
  }
  el.onpointerdown = e => {
    interrupt();
    el.setPointerCapture(e.pointerId);
    move(e);
  };
  el.onpointermove = e => { if (el.hasPointerCapture(e.pointerId)) move(e); };
  el.onlostpointercapture = () => {
    axis.set(0, 0);
    el.firstElementChild.style.transform = '';
  };
  addEventListener('blur', el.onlostpointercapture);
  return axis;
}
