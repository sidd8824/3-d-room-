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
for(let i=0;i<7;i++){
 const side=i>=5,x=5.07+i*.6,z=4.0665+(i-5)*.939;
 click(x,1.55,z,side);
 const bay=cabinets.active;assert.equal(bay.index,i);assert.equal(bay.amount,1);
 assert.equal(bay.luggageBay,i===6);
 if(bay.luggageBay){
   assert.equal(bay.glazed,false);
   assert.equal(bay.drawers.length,0);
   cabinets.toggleDrawer(1);assert.equal(bay.drawer,null);
   const cases=bay.inside.children.filter(c=>c.name==='Suitcase');
   assert.equal(cases.length,6);
   const bounds=cases.map(c=>new T.Box3().setFromObject(c,true));
   // Check against the cabinet back, open hinges, side lights and shelf undersides.
   const tier=(bottom,top)=>new T.Box3(new T.Vector3(7.78,bottom,z-.433),new T.Vector3(8.323,top,z+.433));
   const lower=tier(.1379,.968), upper=tier(1.0019,1.758);
   for(const space of [lower,upper]) assert.equal(bounds.filter(b=>space.containsBox(b)).length,3);
   for(const [j,b] of bounds.entries()) {
     for(const other of bounds.slice(j+1)) assert(!b.intersectsBox(other));
     for(const {hinge} of bay.doors) assert(!b.intersectsBox(new T.Box3().setFromObject(hinge,true)));
   }
   cabinets.toggleClothes();assert(cases.every(c=>!c.visible));
   cabinets.toggleClothes();assert(cases.every(c=>c.visible));
   click(x,.52,z,side);assert.equal(cabinets.active,null);assert.equal(bay.inside.visible,false);
   continue;
 }
 for(let n=0;n<3;n++){
   click(x,.25+.217*n,z,side);
   assert.equal(bay.drawer,n);assert.equal(bay.drawers[n].amount,1);
   assert.equal(bay.drawers.filter(d=>d.amount).length,1);
   click(x,.25+.217*n,z,side);assert.equal(bay.drawer,null);
 }
 cabinets.toggleDrawer(2);advance(12);cabinets.close();advance(5);
 assert.equal(bay.amount,1);advance();assert.equal(bay.amount,0);
}
console.log('7 bays, 6 suitcases and 18 drawers passed raycast, close and sequencing checks');
