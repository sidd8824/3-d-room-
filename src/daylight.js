import * as THREE from 'three';
import floor from './textures/daylight/floor-bounce.jpg';
import duvet from './textures/daylight/duvet-bounce.jpg';
import runner from './textures/daylight/runner-bounce.jpg';

const loader = new THREE.TextureLoader();
const [ground, linen, wool] = await Promise.all([floor, duvet, runner].map(url => loader.loadAsync(url)));
// Blender imported the glTF textile coordinates with V inverted.
linen.flipY = wool.flipY = false;

export function installBounce(ensemble, floorMaterial, rug) {
  floorMaterial.lightMap = ground;
  rug.lightMap = ground.clone();
  rug.lightMap.repeat.copy(rug.aoMap.repeat);
  rug.lightMap.offset.copy(rug.aoMap.offset);
  const surfaces = [floorMaterial, rug];
  ensemble.traverse(mesh => {
    if (!mesh.isMesh || !mesh.userData.bounce) return;
    mesh.material = mesh.material.clone(); // binding uses its own UVs
    mesh.material.lightMap = mesh.userData.bounce === 'duvet' ? linen : wool;
    surfaces.push(mesh.material);
  });
  return daylight => {
    for (const mat of surfaces) mat.lightMapIntensity = 1.95 * daylight;
  };
}
