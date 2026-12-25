import assert from 'node:assert/strict';
import * as T from 'three';
import {fitCeilings} from '../src/suiteCeilings.js';
import {buildWardrobes} from '../src/wardrobes.js';

const ceiling=new T.Group(),room=new T.Group();
const materials=new Proxy({}, {get:(obj,key)=>obj[key]??=new T.MeshStandardMaterial()});
fitCeilings(ceiling,materials);
buildWardrobes(room,materials);
const flight=new T.Box3(),point=new T.Vector3();
for(const part of ceiling.children){
  const p=part.geometry.attributes.position;
  for(let i=0;i<p.count;i++){
    point.fromBufferAttribute(p,i);
    if(point.z>3.56 && point.y<3.07) flight.expandByPoint(point);
  }
}
assert(!flight.isEmpty() && flight.min.y>2.5);
let clearance=Infinity,count=0;
room.traverse(hinge=>{
  if(!hinge.userData.door)return;
  count++;
  const direction=Math.sign(hinge.position.x);
  for(let angle=0;angle<=90;angle++){
    hinge.rotation.y=direction*angle*Math.PI/180;
    hinge.updateWorldMatrix(true,true);
    const bounds=new T.Box3().setFromObject(hinge,true);
    clearance=Math.min(clearance,Math.max(bounds.min.z-flight.max.z,bounds.min.x-flight.max.x));
  }
});
assert.equal(count,12);
assert(clearance>.12);
console.log('Butterfly bounds',flight,'minimum wardrobe gap',clearance);
