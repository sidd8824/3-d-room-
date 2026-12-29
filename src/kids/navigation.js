import { BED, NIGHTSTANDS, WARDROBE, ENTRY, SUITE_W, SUITE_D } from './layout.js';

const pad = (b, r) => ({minX:b.minX-r,maxX:b.maxX+r,minZ:b.minZ-r,maxZ:b.maxZ+r});
const obstacles = [
  { ...pad(BED,.15), seat:true },
  ...NIGHTSTANDS.map(b => pad(b,.12)),
  { ...pad(WARDROBE,.12), minZ: WARDROBE.minZ - .56 },
  { minX: 0, maxX: 1.06, minZ: 0.62, maxZ: 4.76 },
  // Clearance along the right jamb for the inward opening D1 leaf.
  { minX:ENTRY.hinge-.17,maxX:SUITE_W,minZ:SUITE_D-ENTRY.width-.14,maxZ:SUITE_D },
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

// Route around furniture and through the opening. Corners are inset from the
// walk limits so small floating point errors cannot strand the next step.
const corners = obstacles.flatMap(b =>
  [b.minX - .035, b.maxX + .035].flatMap(x =>
    [b.minZ - .035, b.maxZ + .035].map(z => ({ x, z })))
).filter(p => inRoom(p.x, p.z));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function walkRoute(origin, goal) {
  // If a previous view was outside the current clearances, move to
  // the nearest clear spot before starting a floor-level route.
  const start = origin.clone();
  start.y = goal.y;
  constrain(start);
  const prefix = distance(start, origin) > .001 ? [start] : [];
  if (clearWalk(start, goal)) return [...prefix, goal];
  const nodes = [start, goal, ...corners.map(p => goal.clone().set(p.x, goal.y, p.z))];
  const cost = nodes.map(() => Infinity);
  const previous = [];
  const open = new Set(nodes.keys());
  cost[0] = 0;
  while (open.size) {
    let i;
    for (const j of open) if (i === undefined || cost[j] < cost[i]) i = j;
    if (!Number.isFinite(cost[i])) break;
    if (i === 1) {
      const path = [];
      for (let k = i; k !== 0; k = previous[k]) path.unshift(nodes[k]);
      return prefix.concat(path);
    }
    open.delete(i);
    for (const j of open) {
      const next = cost[i] + distance(nodes[i], nodes[j]);
      if (next >= cost[j] || !clearWalk(nodes[i], nodes[j])) continue;
      cost[j] = next;
      previous[j] = i;
    }
  }
  return null;
}

export function approachKids(origin, hit, eyeHeight) {
  const end = hit.clone();
  end.y = eyeHeight;
  if (hit.y > .04) {
    const delta = origin.clone().sub(hit);
    delta.y = 0;
    end.addScaledVector(delta.normalize(), .72);
  }
  constrain(end);
  const path = walkRoute(origin, end);
  return path && { end, path };
}
