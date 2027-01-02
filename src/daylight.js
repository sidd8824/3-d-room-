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
  floorMaterial.aoMapIntensity = 0.94;
  rug.lightMap = ground.clone();
  rug.lightMap.repeat.copy(rug.aoMap.repeat);
  rug.lightMap.offset.copy(rug.aoMap.offset);
  rug.aoMapIntensity = 1.0;
  // Weight diffuse bounce by surface reflectance so cream textiles hold crisp fold
  // modeling and furniture contact occlusion stays anchored on the rug.
  const surfaces = [
    { mat: floorMaterial, weight: 1.72 },
    { mat: rug, weight: 1.46 },
  ];
  ensemble.traverse(mesh => {
    if (!mesh.isMesh || !mesh.userData.bounce) return;
    mesh.material = mesh.material.clone(); // binding uses its own UVs
    const isDuvet = mesh.userData.bounce === 'duvet';
    mesh.material.lightMap = isDuvet ? linen : wool;
    surfaces.push({ mat: mesh.material, weight: isDuvet ? 1.54 : 1.72 });
  });
  return daylight => {
    for (const { mat, weight } of surfaces) mat.lightMapIntensity = weight * daylight;
  };
}

// Cycles receivers use metre-based UVs independent of each repeating finish.
const shellMaps = await Promise.all([ceiling,west,south,east].map(url=>loader.loadAsync(url)));
const shellWeights = [1.38, 1.56, 1.26, 1.46]; // ceiling, west, south (deepest falloff), east feature wall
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
    shellMaps.forEach((map, index) => {
      const variants = surfaces.get(map);
      if (!variants) return;
      const intensity = shellWeights[index] * daylight;
      for (const m of variants.values()) m.lightMapIntensity = intensity;
    });
  };
}
