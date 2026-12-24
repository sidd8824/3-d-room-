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
for(let i=1;i<7;i++){
 const side=i>=5,x=i===1?5.37:5.07+i*.6,z=4.0665+(i-5)*.939;
 click(x,1.55,z,side);
 const bay=cabinets.active;assert.equal(bay.index,i);assert.equal(bay.amount,1);
 assert.equal(bay.luggageBay,i===1);
 assert.equal(bay.longHang,i>=5);
 assert.equal(bay.safeBay,i===5);
 if(bay.longHang){
   assert.equal(bay.glazed,false);
   const garments=bay.inside.getObjectByName('Long garments');
   const hanging=new T.Box3().setFromObject(garments,true);
   assert(hanging.min.y>.827 && hanging.min.y<1);
   assert(hanging.max.y>2.55 && hanging.max.y<2.888);
   cabinets.toggleClothes();assert(!garments.visible);
   const across=new T.Raycaster(new T.Vector3(7.5,2.35,z),new T.Vector3(1,0,0));
   assert(!across.intersectObject(bay.inside,true).some(hit=>hit.object.parent===bay.inside && hit.distance<.79));
   cabinets.toggleClothes();assert(garments.visible);
 }
 if(bay.safeBay){
   assert.equal(bay.drawers.length,0);
   assert(bay.safe);
   cabinets.toggleDrawer(1);assert.equal(bay.drawer,null);
   const safeBox=new T.Box3().setFromObject(bay.safe.group,true);
   const clear=new T.Box3(new T.Vector3(7.78,.1379,z-.433),new T.Vector3(8.323,.803,z+.433));
   assert(clear.containsBox(safeBox));
   click(x,.42,z,side);
   assert.equal(bay.safe.open,true);assert.equal(bay.safe.amount,1);
   cabinets.close();advance(5);
   assert.equal(bay.amount,1);advance();
   assert.equal(bay.safe.amount,0);assert.equal(bay.amount,0);assert.equal(bay.inside.visible,false);
   continue;
 }
 if(bay.luggageBay){
   assert.equal(bay.glazed,false);
   assert.equal(bay.drawers.length,0);
   cabinets.toggleDrawer(1);assert.equal(bay.drawer,null);
   const cases=bay.inside.children.filter(c=>c.name==='Suitcase');
   assert.equal(cases.length,3);
   const bounds=cases.map(c=>new T.Box3().setFromObject(c,true));
   // Check against the cabinet back, open hinges, side lights and shelf undersides.
   assert.equal(bay.width,1.2);
   const lower=new T.Box3(new T.Vector3(x-.563,.1379,5.5),new T.Vector3(x+.563,.968,6.043));
   assert(bounds.every(b=>lower.containsBox(b)));
   // A vertical ray should reach the linen shelf without hitting a divider.
   const up=new T.Raycaster(new T.Vector3(x,.92,5.76),new T.Vector3(0,1,0));
   const first=up.intersectObject(bay.inside,true)[0];
   assert(Math.abs(first.point.y-1.768)<.001);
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
console.log('6 bays, 3 suitcases, 2 long rails, 1 safe and 12 drawers passed raycast, close and sequencing checks');
