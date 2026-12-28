// Swept AABB collision bounds matching src/kids/layout.js.
import { BED, NIGHTSTANDS, ALCOVE, ARCH_Z0, ARCH_Z1, ARCH_X0, ARCH_X1, SUITE_W, SUITE_D } from './layout.js';

const obstacles = [
  // Main platform bed (seat: true allows explicit approach viewpoint onto bed edge)
  { seat: true, minX: BED.minX - 0.1, maxX: BED.maxX + 0.12, minZ: BED.minZ - 0.12, maxZ: BED.maxZ + 0.12 },
  // South & North floating nightstands
  { minX: NIGHTSTANDS.south.minX - 0.05, maxX: NIGHTSTANDS.south.maxX + 0.14, minZ: NIGHTSTANDS.south.centerZ - NIGHTSTANDS.south.width * 0.5 - 0.1, maxZ: NIGHTSTANDS.south.centerZ + NIGHTSTANDS.south.width * 0.5 + 0.1 },
  { minX: NIGHTSTANDS.north.minX - 0.05, maxX: NIGHTSTANDS.north.maxX + 0.14, minZ: NIGHTSTANDS.north.centerZ - NIGHTSTANDS.north.width * 0.5 - 0.1, maxZ: NIGHTSTANDS.north.centerZ + NIGHTSTANDS.north.width * 0.5 + 0.1 },
  // East window sculptural planters
  { minX: 4.55, maxX: SUITE_W, minZ: 3.72, maxZ: 4.65 },
  { minX: 4.78, maxX: SUITE_W, minZ: 0.25, maxZ: 0.95 },
  // South media console
  { minX: 1.05, maxX: 3.55, minZ: SUITE_D - 0.62, maxZ: SUITE_D },
  // Rounded archway partition left & right wings (clear opening X in [1.62, 4.13] at Z = 3.50)
  { minX: -0.1, maxX: ARCH_X0 + 0.22, minZ: ARCH_Z0 - 0.18, maxZ: ARCH_Z1 + 0.18 },
  { minX: ARCH_X1 - 0.22, maxX: SUITE_W + 0.1, minZ: ARCH_Z0 - 0.18, maxZ: ARCH_Z1 + 0.18 },
  // Alcove built-in 3-bay wardrobes
  { minX: -0.1, maxX: ALCOVE.wardrobe.maxX + 0.24, minZ: ALCOVE.wardrobe.minZ - 0.05, maxZ: ALCOVE.wardrobe.maxZ + 0.05 },
  // Alcove study desk
  { minX: ALCOVE.desk.minX - 0.12, maxX: ALCOVE.desk.maxX + 0.12, minZ: 0, maxZ: ALCOVE.desk.maxZ + 0.22 },
  // Alcove lounge seating & coffee table
  { seat: true, minX: ALCOVE.pouf.x - 0.52, maxX: ALCOVE.pouf.x + 0.52, minZ: ALCOVE.pouf.z - 0.52, maxZ: ALCOVE.pouf.z + 0.52 },
  { seat: true, minX: ALCOVE.armchair.x - 0.48, maxX: ALCOVE.armchair.x + 0.48, minZ: ALCOVE.armchair.z - 0.48, maxZ: ALCOVE.armchair.z + 0.48 },
  { minX: ALCOVE.coffeeTable.x - 0.52, maxX: ALCOVE.coffeeTable.x + 0.52, minZ: ALCOVE.coffeeTable.z - 0.36, maxZ: ALCOVE.coffeeTable.z + 0.36 },
];

const inside = (x, z, overSeats = false) =>
  obstacles.some((b) => !(overSeats && b.seat) && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ);

const inRoom = (x, z, overSeats = false) =>
  x >= 0.35 && x <= SUITE_W - 0.35 && z >= 0.35 && z <= SUITE_D - 0.35 && !inside(x, z, overSeats);

function sweep(start, end, fixed, lo, hi, otherLo, otherHi, overSeats) {
  for (const b of obstacles) {
    if (overSeats && b.seat) continue;
    if (fixed <= b[otherLo] || fixed >= b[otherHi]) continue;
    if (start <= b[lo] && end > b[lo]) end = b[lo];
    if (start >= b[hi] && end < b[hi]) end = b[hi];
  }
  return end;
}

export function constrain(p, previous, overSeats = false) {
  p.x = Math.max(0.35, Math.min(SUITE_W - 0.35, p.x));
  p.z = Math.max(0.35, Math.min(SUITE_D - 0.35, p.z));
  if (previous && inRoom(previous.x, previous.z, overSeats)) {
    p.x = sweep(previous.x, p.x, previous.z, 'minX', 'maxX', 'minZ', 'maxZ', overSeats);
    p.z = sweep(previous.z, p.z, p.x, 'minZ', 'maxZ', 'minX', 'maxX', overSeats);
  } else if (inside(p.x, p.z, overSeats)) {
    let distance = Infinity;
    let xBest = p.x;
    let zBest = p.z;
    const xs = [p.x];
    const zs = [p.z];
    for (const b of obstacles) {
      xs.push(b.minX, b.maxX);
      zs.push(b.minZ, b.maxZ);
    }
    for (const x of xs) {
      for (const z of zs) {
        const d = (x - p.x) ** 2 + (z - p.z) ** 2;
        if (d < distance && inRoom(x, z, overSeats)) {
          distance = d;
          xBest = x;
          zBest = z;
        }
      }
    }
    p.x = xBest;
    p.z = zBest;
  }
}

export function clearWalk(a, b, overSeats = false) {
  if (!inRoom(b.x, b.z, overSeats)) return false;
  return !obstacles.some((box) => {
    if (overSeats && box.seat) return false;
    let from = 0;
    let to = 1;
    for (const [axis, min, max] of [['x', box.minX, box.maxX], ['z', box.minZ, box.maxZ]]) {
      const delta = b[axis] - a[axis];
      if (!delta) {
        if (a[axis] <= min || a[axis] >= max) return false;
      } else {
        const u = (min - a[axis]) / delta;
        const v = (max - a[axis]) / delta;
        from = Math.max(from, Math.min(u, v));
        to = Math.min(to, Math.max(u, v));
      }
    }
    return from < to;
  });
}

export function approachKids(origin, hit, eyeHeight) {
  const delta = hit.clone().sub(origin);
  const len = Math.hypot(delta.x, delta.z) || 1;
  const dx = delta.x / len;
  const dz = delta.z / len;
  const end = hit.clone();
  end.y = eyeHeight;
  // Pull slightly back off vertical walls
  if (hit.y > 0.35 && hit.y < 2.8) {
    end.x -= dx * 0.52;
    end.z -= dz * 0.52;
  }
  constrain(end, origin, false);
  if (!clearWalk(origin, end, false)) return null;
  return { end, label: '' };
}
