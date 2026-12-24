import {Vector3} from 'three';
import assert from 'node:assert/strict';
import {approach} from '../src/approach.js';
import {clearWalk,constrain} from '../src/navigation.js';

const v=(x,z,y=1.42)=>new Vector3(x,y,z);
for(const [name,origin,hit] of [
  ['bed',v(.87,2.26),v(3.3,2.26,.72)],
  ['bench',v(1,5.74),v(1.67,2.78,.52)],
  ['stool',v(6.45,5.08),v(5.54,4.29,.50)],
  ['window seat',v(1.94,3.68),v(2,.25,.54)],
]){
  const dest=approach(origin,hit,1.42);
  assert.equal(dest.label,name);
  assert(dest.seat && dest.end.y>1.1 && dest.end.y<1.6);
  assert.ok(clearWalk(origin,dest.end,true));
  const retreat=origin.clone();
  constrain(retreat,dest.end,true);
  assert(retreat.distanceTo(origin)<.001);
}
const wall=approach(v(2.8,3.66),v(2.8,6.1),1.42);
assert(Math.abs(wall.end.z-5.62)<1e-6);
assert.equal(approach(v(4.94,2.08),v(4.73,2.08),1.42),null);
assert.equal(approach(v(6,2.1),v(3,2.3,.72),1.42),null);
assert(approach(v(6,2.1),v(3,2.3),1.42).end.x>=4.94);
console.log('Wall clearance, four furniture viewpoints, retreat and wall blocking passed');
