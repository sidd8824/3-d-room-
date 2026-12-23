import * as THREE from 'three';

export function pottedPlant(mats){
  const plant=new THREE.Group();
  plant.name='Optional plant';
  plant.position.set(-.514,.618,.011);
  const pot=new THREE.LatheGeometry([[0,0],[.058,0],[.064,.005],[.074,.106],[.074,.113],[.072,.115],[.067,.115],[.067,.104],[0,.104]].map(p=>new THREE.Vector2(...p)),64);
  plant.add(new THREE.Mesh(pot,mats.ceramicTaupe));
  const soil=new THREE.Mesh(new THREE.CylinderGeometry(.066,.064,.005,48),new THREE.MeshStandardMaterial({color:0x33261a}));
  soil.position.y=.105;
  plant.add(soil);
  for(let i=0;i<18;i++){
    const theta=i*2.4;
    const geo=new THREE.PlaneGeometry(1,1,12,24);
    const pos=geo.attributes.position;
    const reach=.156-.006*i;
    for(let j=0;j<pos.count;j++){
      const u=pos.getX(j)*2,t=pos.getY(j)+.5;
      const w=.029*Math.pow(Math.sin(Math.PI*t),.83);
      const height=.106+(.14+i*.006)*t+reach*Math.sin(Math.PI*t)*.6-.72*reach*t*t;
      pos.setXYZ(j,u*w,height+w*u*u*.27,.016+reach*t**1.35);
    }
    geo.computeVertexNormals();
    const leaf=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:[0x476638,0x667d41,0x395632,0x869650][i%4],roughness:.44,side:THREE.DoubleSide}));
    leaf.rotation.y=theta;
    plant.add(leaf);
  }
  plant.traverse(o=>o.castShadow=o.receiveShadow=true);
  return plant;
}
