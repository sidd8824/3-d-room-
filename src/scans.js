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

const loader=new THREE.TextureLoader();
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

export const [cotton,wool,veneer,oak]=await Promise.all([
  surface([cottoncolor,cottonnormal,cottonrough],3,3),
  surface([woolcolor,woolnormal,woolrough],4,1),
  surface([veneercolor,veneernormal,veneerrough],1,1),
  surface([oakcolor,oaknormal,oakrough],2.1,2.85)
]);
