import assert from 'node:assert/strict';
import {clearWalk,constrain} from '../src/navigation.js';

function move(p,dx,dz){
  const next={x:p.x+dx,z:p.z+dz};
  constrain(next,p);
  assert.ok(clearWalk(next,next), JSON.stringify({p,next}));
  assert.ok(Math.abs(next.x-p.x)<=Math.abs(dx)+1e-8);
  assert.ok(Math.abs(next.z-p.z)<=Math.abs(dz)+1e-8);
  return next;
}

// Bathroom side of the headboard wall, including the toilet corner.
for(const z of [1.8,2.27,2.66,3.08]) {
  let p={x:6.2,z};
  for(let i=0;i<80;i++) p=move(p,-.18,0);
  assert.ok(p.x>=4.94);
  assert.ok(move(p,.08,0).x>p.x);
  assert.equal(clearWalk(p,{x:1,z}),false);
}
let p={x:3.08,z:4.54};
for(let i=0;i<40;i++)p=move(p,.08,-.08);
assert.ok(p.z>=4.21 && p.x<=4.23);
assert.ok(move(p,-.12,.16).z>p.z);
assert.ok(!clearWalk({x:1,z:2},{x:4.32,z:2}));
assert.ok(clearWalk({x:4,z:4.95},{x:6,z:4.95}));
assert.ok(clearWalk({x:6.32,z:4.49},{x:6.32,z:2.1}));
for(let x=4;x<=5.6;x+=.04) for(let z=1;z<3.5;z+=.05){
  const q={x,z};
  constrain(q);
  assert.ok(clearWalk(q,q));
}
console.log('Bathroom, headboard, retreat, floor clicks, doorways and overlap recovery passed');
