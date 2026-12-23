import {passage} from '../src/passage.js';
import {Vector3} from 'three';
import assert from 'node:assert/strict';
const points=[[.87,2.26],[3.12,5.51],[1.02,5.74],[6.32,3.72],[5.36,4.54],[6.18,3.04],[7.08,1.69]].map(([x,z])=>new Vector3(x,1.46,z));
let count=0;
for(const a of points) for(const b of points){
  const path=passage(a,b);
  if(!path) continue;
  count++;
  assert(path.getPoint(0).distanceTo(a)<1e-6);
  assert(path.getPoint(1).distanceTo(b)<1e-6);
  for(let i=0;i<=200;i++){
    const {x,z}=path.getPoint(i/200);
    if(Math.abs(x-4.6)<.22) assert(z>4.62 && z<5.25);
    if(x>4.7 && Math.abs(z-3.46)<.21) assert(x>6.1 && x<6.68);
  }
}
assert.equal(count,32);
console.log(count,'inter-room camera routes passed');
