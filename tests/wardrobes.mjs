import * as T from 'three';
import {buildWardrobes} from '../src/wardrobes.js';
import assert from 'node:assert/strict';
const group=new T.Group(), m=new T.MeshStandardMaterial(), cabinets=buildWardrobes(group,new Proxy({}, {get:()=>m}));
function advance(n=70){for(let i=0;i<n;i++)cabinets.update(1/60);group.updateMatrixWorld(true)}
function click(x,y,z,side){
 const ray=new T.Raycaster(new T.Vector3(side?5.4:x,y,side?z:3.72),new T.Vector3(side?1:0,0,side?0:1));
 const item=cabinets.hit(ray);assert(item);item.run();advance(100);
}
advance();
for(let i=0;i<8;i++){
 const side=i>=5,x=5.07+i*.6,z=3.91+(i-5)*.626;
 click(x,1.55,z,side);
 const bay=cabinets.active;assert.equal(bay.index,i);assert.equal(bay.amount,1);
 for(let n=0;n<3;n++){
   click(x,.25+.217*n,z,side);
   assert.equal(bay.drawer,n);assert.equal(bay.drawers[n].amount,1);
   assert.equal(bay.drawers.filter(d=>d.amount).length,1);
   click(x,.25+.217*n,z,side);assert.equal(bay.drawer,null);
 }
 cabinets.toggleDrawer(2);advance(12);cabinets.close();advance(5);
 assert.equal(bay.amount,1);advance();assert.equal(bay.amount,0);
}
console.log('8 bays and 24 drawers passed raycast, close and sequencing checks');
