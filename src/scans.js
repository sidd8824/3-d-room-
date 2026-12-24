import {loader} from './textureLoader.js';
import hidecolor from './textures/daylight/hide-color.jpg';
import hidenormal from './textures/daylight/hide-normal.jpg';
import hiderough from './textures/daylight/hide-rough.jpg';
import bouclecolor from './textures/daylight/boucle-color.jpg';
import bouclenormal from './textures/daylight/boucle-normal.jpg';
import bouclerough from './textures/daylight/boucle-rough.jpg';
import linencolor from './textures/daylight/linen-color.jpg';
import linennormal from './textures/daylight/linen-normal.jpg';
import linenrough from './textures/daylight/linen-rough.jpg';
import * as THREE from 'three';
import cottoncolor from './textures/daylight/cotton-color.jpg';
import cottonnormal from './textures/daylight/cotton-normal.jpg';
import cottonrough from './textures/daylight/cotton-rough.jpg';
import woolcolor from './textures/daylight/wool-color.jpg';
import woolnormal from './textures/daylight/wool-normal.jpg';
import woolrough from './textures/daylight/wool-rough.jpg';
import veneercolor from './textures/daylight/veneer-color.jpg';
import veneernormal from './textures/daylight/veneer-normal.jpg';
import veneerrough from './textures/daylight/veneer-rough.jpg';
import oakcolor from './textures/daylight/oak-color.jpg';
import oaknormal from './textures/daylight/oak-normal.jpg';
import oakrough from './textures/daylight/oak-rough.jpg';

async function surface(urls,u,v){
  const [map,normalMap,roughnessMap]=await Promise.all(urls.map(url=>loader.loadAsync(url)));
  for(const texture of [map,normalMap,roughnessMap]){
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
    texture.repeat.set(u,v);
    texture.anisotropy=8;
  }
  map.colorSpace=THREE.SRGBColorSpace;
  return {map,normalMap,roughnessMap};
}

export const [cotton,wool,veneer,oak,linen,boucle,hide]=await Promise.all([
  surface([cottoncolor,cottonnormal,cottonrough],3,3),
  surface([woolcolor,woolnormal,woolrough],4,1),
  surface([veneercolor,veneernormal,veneerrough],1,1),
  surface([oakcolor,oaknormal,oakrough],2.1,2.85),
  surface([linencolor,linennormal,linenrough],.68,.68),
  surface([bouclecolor,bouclenormal,bouclerough],2.65,2.65),
  surface([hidecolor,hidenormal,hiderough],2,2)
]);
