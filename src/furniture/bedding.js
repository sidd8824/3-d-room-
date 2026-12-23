import settled from './runner.json';
import * as THREE from 'three';

const { abs, exp, sin, cos, PI } = Math;
const puff = x => exp(-x*x);
const ease = THREE.MathUtils.smoothstep;

// Cross-section of a filled duvet curling around the mattress. Treat the
// two foot corners as one continuous bend so the cloth can fall diagonally.
function duvetPoint(u, v) {
  const x = (u-.5)*2.52, z = -.91+2.145*v;
  const dx = Math.max(abs(x)-.845,0), dz = Math.max(z-.862,0);
  const length = Math.hypot(dx,dz);
  const nx = length ? Math.sign(x)*dx/length : 0;
  const nz = length ? dz/length : 0;
  const bend = Math.min(PI/2,length/.168);
  const fall = Math.max(0,length-.168*PI/2);
  const edge = ease(length,0,.41);
  const pleat = .016*sin(14*z+3*x+sin(9*z))+.009*sin(35*z+5*x)+.005*sin(68*z-3*x);
  const foot = .012*sin(12*x+3*z)+.009*sin(23*x+sin(7*x))+.005*cos(37*x-5*z);
  const corner = sin(14*Math.atan2(dz,dx)+length*7)*.037;
  const ripple = edge*(nx*nx*pleat + nz*nz*foot + abs(nx*nz)*corner*2);
  // Drape past the rounded platform where the side and foot folds meet.
  const cornerEase = ease(length,.25,.43)*abs(nx*nz)*2;
  const reach = .168*sin(bend)+.17*fall+ripple+.128*cornerEase;
  const loft = ease(z,-.52,-.08);
  const wave = .008*sin(9*x+6*z)+.005*cos(17*z-7*x)+.003*sin(28*x+13*z);
  const crease = .013*puff((z-.73+.14*x+.065*sin(5*x))/.047)
    -.006*puff((z-.79+.14*x+.065*sin(5*x))/.024);
  const y = .666 + loft*(.055+wave+crease) - .168*(1-cos(bend))-fall
    + edge*(.009*sin(12*x+13*z)+.004*cos(31*z));
  return new THREE.Vector3(x+nx*(reach-length),y,z+nz*(reach-length));
}

// Baked cloth positions, 87 columns by 37 rows. The trim samples the same edge.
function runnerPoint(u,v) {
  const [x,y,z]=settled[Math.round(v*36)*87+Math.round(u*86)];
  const clearance = Math.sign(x)*Math.max(0,1078-Math.abs(x))*ease(500-y,0,170);
  return new THREE.Vector3((x+clearance)/1000,y/1000+.004,z/1000);
}

function sheet(group,material,point,width,height,hem) {
  const cloth = material.clone();
  cloth.side = THREE.DoubleSide;
  cloth.forceSinglePass = true;
  const geometry = new THREE.PlaneGeometry(1,1,width,height);
  const {position,uv} = geometry.attributes;
  const shading = new THREE.BufferAttribute(new Float32Array(position.count*3),3);
  for(let i=0;i<position.count;i++){
    const u=uv.getX(i), v=1-uv.getY(i);
    const p=point(u,v);
    position.setXYZ(i,p.x,p.y,p.z);
    // Soft occlusion where the pillows compress the linen and the runner overlaps.
    const shade = point===duvetPoint
      ? 1-.32*puff((p.z+.38)/.215)*puff(p.x/.88)
         -.19*ease(p.z,-.045,.12)*(1-ease(p.z,.54,.69))
      : 1-.15*puff((v-.2)/.048)-.1*puff((v-.86)/.046);
    shading.setXYZ(i,shade,shade,shade);
  }
  geometry.setAttribute('color',shading);
  cloth.vertexColors = true;
  geometry.computeVertexNormals();
  const sheetMesh = new THREE.Mesh(geometry,cloth);
  sheetMesh.userData.bounce = point===duvetPoint ? 'duvet' : 'runner';
  group.add(sheetMesh);
  // A rolled binding gives the fabric a visible edge even at eye level.
  const edge=[];
  for(let i=0;i<width;i++) edge.push(point(i/width,0));
  for(let i=0;i<height;i++) edge.push(point(1,i/height));
  for(let i=width;i>0;i--) edge.push(point(i/width,1));
  for(let i=height;i>0;i--) edge.push(point(0,i/height));
  const binding=new THREE.CatmullRomCurve3(edge,true);
  const trim=new THREE.TubeGeometry(binding,edge.length*2,hem,5,true);
  trim.setAttribute('color',new THREE.BufferAttribute(new Float32Array(trim.attributes.position.count*3).fill(.85),3));
  group.add(new THREE.Mesh(trim,cloth));
}

export function addDuvet(group, materials) {
  sheet(group,materials.beddingLinen,duvetPoint,88,72,.005);
}

export function addRunner(group, materials) {
  sheet(group,materials.ribbedThrow,runnerPoint,86,36,.007);
}
