import east from './textures/daylight/east-bounce.jpg';
import south from './textures/daylight/south-bounce.jpg';
import west from './textures/daylight/west-bounce.jpg';
import ceiling from './textures/daylight/ceiling-bounce.jpg';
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

// Cycles receivers use metre-based UVs independent of each repeating finish.
const shellMaps = await Promise.all([ceiling,west,south,east].map(url=>loader.loadAsync(url)));
for(const map of shellMaps) map.channel=1;
export function installShellBounce(suite,roof,westWall,mats) {
  const surfaces=new Map();
  function bind(mesh,index){
    const map=shellMaps[index];
    let variants=surfaces.get(map);
    if(!variants) surfaces.set(map,variants=new Map());
    if(!variants.has(mesh.material)){
      const finish=mesh.material.clone();
      finish.lightMap=map;
      variants.set(mesh.material,finish);
    }
    mesh.material=variants.get(mesh.material);
    mesh.updateMatrix();
    const pos=mesh.geometry.attributes.position;
    const lightUV=new THREE.BufferAttribute(new Float32Array(pos.count*2),2);
    const p=new THREE.Vector3();
    for(let i=0;i<pos.count;i++){
      p.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrix);
      const u=[p.x/4.5,p.z/6.1,p.x/4.5,p.z/4.52][index];
      lightUV.setXY(i,u,index===0?p.z/6.1:p.y/3.25);
    }
    mesh.geometry.setAttribute('uv1',lightUV);
  }
  for(const mesh of roof.children){
    if(mesh.name.startsWith('Ceiling_Ceiling') || mesh.name.startsWith('Window_Ceiling')) bind(mesh,0);
  }
  for(const mesh of suite.children){
    if(mesh.name.startsWith('Feature_Joinery') || mesh.name.startsWith('Feature_Carving')) bind(mesh,3);
    if(mesh.material!==mats.wallPlasterMat) continue;
    if(mesh.position.x===-.1) bind(mesh,1);
    if(mesh.position.z===6.2 && mesh.position.x<4.5) bind(mesh,2);
  }
  for(const mesh of westWall.children) if(mesh.material===mats.wallPlasterMat) bind(mesh,1);
  return daylight=>{
    for(const variants of surfaces.values()) for(const m of variants.values()) {
      m.lightMapIntensity=1.65*daylight;
    }
  };
}
