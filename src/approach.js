import {Vector3,MathUtils} from 'three';
import {clearWalk,constrain} from './navigation.js';

// Cushion bounds in plan, highest selectable point and seated eye height.
const seats=[
  ['bed',2.01,4.14,1.19,3.35,1.2,1.51],
  ['bench',1.36,1.97,1.47,3.10,.65,1.27],
  ['stool',.76,1.20,4.36,4.96,.61,1.22],
  ['window seat',.62,3.46,.04,.49,1.18,1.29],
];

export function approach(origin,point,eyeHeight) {
  const {x,y,z}=point;
  const seat=seats.find(([,a,b,c,d,h])=>x>=a && x<=b && z>=c && z<=d && y>.09 && y<=h);
  const end=point.clone();
  const direction=new Vector3(x-origin.x,0,z-origin.z);
  if(seat){
    const [name,a,b,c,d,,height]=seat;
    end.set(MathUtils.clamp(x,a+.13,b-.13),height,MathUtils.clamp(z,c+.14,d-.14));
    if(name==='bed') end.x=Math.min(end.x,3.59);
    if(name==='window seat') end.z=.37;
    if(name==='stool') end.set(.985,height,4.658);
    if(!clearWalk(origin,end,true)) return null;
    return {end,label:name,seat:true};
  }
  // Leave breathing room in front of a wall, door or counter. A click
  // on the floor still lands directly on the indicated floor position.
  const wall=y>.075;
  if(wall) {
    if(direction.length()<.49 || y>3.08) return null;
    end.addScaledVector(direction.normalize(),-.48);
  }
  end.y=eyeHeight;
  constrain(end,undefined,true);
  if(!clearWalk(origin,end,true)){
    // Stop just before the first obstruction, never on its opposite side.
    let lo=0,hi=1;
    const test=end.clone();
    for(let i=0;i<13;i++){
      const t=(lo+hi)/2;
      test.lerpVectors(origin,end,t);
      if(clearWalk(origin,test,true)) lo=t;
      else hi=t;
    }
    end.lerp(origin,1-lo);
    constrain(end,undefined,true);
    if(!clearWalk(origin,end,true)) return null;
  }
  if(end.distanceTo(origin)<.09) return null;
  return {end,label:wall?'approach':'walk',seat:!clearWalk(end,end)};
}
