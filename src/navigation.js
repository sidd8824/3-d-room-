// Plan bounds and whether an explicit click can take the camera above the seat.
const furnishings = [
  [1.99,4.34,1.13,3.39,true], [4.01,4.5,.76,3.8,false], [1.39,1.95,1.44,3.10,true],
  [3.55,4.36,.39,1.14,false], [3.55,4.36,3.38,4.12,false],
  [4.72,5.93,3.56,3.96,false], [5.27,5.81,4.11,4.47,true],
];
const obstacles = [
  { minX:4.7,maxX:6.73,minZ:0,maxZ:1.26 },
  { minX:6.70,maxX:6.97,minZ:0,maxZ:1.55 },
  { minX:6.86,maxX:7.8,minZ:1.30,maxZ:1.55 },
  { minX:6.68,maxX:6.98,minZ:2.39,maxZ:3.4 },
  { minX:6.97,maxX:8.4,minZ:2.60,maxZ:3.36 },
  { minX:4.7,maxX:5.54,minZ:2.27,maxZ:3.16 },
  ...furnishings.map(([x,X,z,Z,seat]) => ({seat,minX:x-.09,maxX:X+.09,minZ:z-.09,maxZ:Z+.09})),
  { minX: -.2, maxX: .86, minZ: 1.20, maxZ: 3.32 },
  { minX: 4.23, maxX: 4.94, minZ: -0.2, maxZ: 4.73 },
  { minX: 4.6, maxX: 6.14, minZ: 3.15, maxZ: 3.78 },
  { minX: 6.63, maxX: 8.5, minZ: 3.15, maxZ: 3.78 },
  { minX: 4.53, maxX: 8.4, minZ: 5.28, maxZ: 6.2 },
  { minX: 7.58, maxX: 8.4, minZ: 3.5, maxZ: 5.5 },
  { seat:true, minX: 0.55, maxX: 3.5, minZ: -0.1, maxZ: 0.48 },
];

const inside=(x,z,overSeats=false)=>obstacles.some(b=>!(overSeats && b.seat) && x>b.minX && x<b.maxX && z>b.minZ && z<b.maxZ);
const inRoom=(x,z,overSeats=false)=>x>=.35 && x<=8.05 && z>=.35 && z<=5.75 && !inside(x,z,overSeats);

// Sweep from the last valid camera position. Sliding along the first blocking
// face prevents one cabinet pushing the camera through the adjoining wall.
function sweep(start,end,fixed,lo,hi,otherLo,otherHi,overSeats) {
  for(const b of obstacles) {
    if(overSeats && b.seat) continue;
    if(fixed<=b[otherLo] || fixed>=b[otherHi]) continue;
    if(start<=b[lo] && end>b[lo]) end=b[lo];
    if(start>=b[hi] && end<b[hi]) end=b[hi];
  }
  return end;
}

export function constrain(p,previous,overSeats=false) {
  p.x=Math.max(.35,Math.min(8.05,p.x));
  p.z=Math.max(.35,Math.min(5.75,p.z));
  if(previous && inRoom(previous.x,previous.z,overSeats)){
    p.x=sweep(previous.x,p.x,previous.z,'minX','maxX','minZ','maxZ',overSeats);
    p.z=sweep(previous.z,p.z,p.x,'minZ','maxZ','minX','maxX',overSeats);
  } else if(inside(p.x,p.z,overSeats)) {
    // Recover a stopped preset flight or an open drawer using the nearest
    // point outside the union, never just the last overlapping obstacle.
    let distance=Infinity, xBest, zBest;
    const xs=[p.x], zs=[p.z];
    for(const b of obstacles) {
      xs.push(b.minX,b.maxX);
      zs.push(b.minZ,b.maxZ);
    }
    for(const x of xs) for(const z of zs) {
      const d=(x-p.x)**2+(z-p.z)**2;
      if(d<distance && inRoom(x,z,overSeats)) {distance=d; xBest=x; zBest=z;}
    }
    p.x=xBest;
    p.z=zBest;
  }
}

// Segment against open rectangles. Touching a boundary is allowed, including
// walking away from it, but clicking a floor behind a wall is not.
export function clearWalk(a,b,overSeats=false) {
  if(!inRoom(b.x,b.z,overSeats)) return false;
  return !obstacles.some(box=>{
    if(overSeats && box.seat) return false;
    let from=0,to=1;
    for(const [axis,min,max] of [['x',box.minX,box.maxX],['z',box.minZ,box.maxZ]]) {
      const delta=b[axis]-a[axis];
      if(!delta) {
        if(a[axis]<=min || a[axis]>=max) return false;
      } else {
        const u=(min-a[axis])/delta, v=(max-a[axis])/delta;
        from=Math.max(from,Math.min(u,v));
        to=Math.min(to,Math.max(u,v));
      }
    }
    return from<to;
  });
}
