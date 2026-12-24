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
  // The hem clears the timber rail. At the foot it falls in longer
  // gathers, with a rounded transition into the mitred side corners.
  const drape=ease(length,.12,.35);
  const fold=sin(12*x+.7*sin(5*x)+4*z)+.42*sin(27*x-3*z);
  const reach = .168*sin(bend)+.17*fall+ripple+.118*cornerEase
    +drape*(.022+.041*nz*nz+.018*nz*fold);
  const loft = ease(z,-.52,-.08);
  const wave = .008*sin(9*x+6*z)+.005*cos(17*z-7*x)+.003*sin(28*x+13*z)
    + .015*puff((x+.52-.28*z)/.09)*puff((z-.83)/.31)
    - .009*puff((x+.42-.28*z)/.07)*puff((z-.88)/.24)
    + .012*puff((z+.1-.16*x)/.045)*puff((x-.48)/.39);
  const crease = .013*puff((z-.73+.14*x+.065*sin(5*x))/.047)
    -.006*puff((z-.79+.14*x+.065*sin(5*x))/.024);
  const gather=(.018*puff((z-.86-.12*x)/.09)-.009*puff((z-.78-.12*x)/.055))
    *puff((x+.35)/.49);
  const compression=ease(z,-.08,.10)*(1-ease(z,.60,.72));
  const y = .666 + loft*(.055+wave+crease+gather) - .168*(1-cos(bend))-fall
    - drape*(.078*nz*nz+.022*nx*nx-.019*nz*fold)*(1-.83*cornerEase)
    + edge*(.009*sin(12*x+13*z)+.004*cos(31*z));
  return new THREE.Vector3(x+nx*(reach-length-.011*compression*drape),y-.005*compression,z+nz*(reach-length));
}

// Baked cloth positions, 87 columns by 37 rows. The trim samples the same edge.
function runnerPoint(u,v) {
  const [x,y,z]=settled[Math.round(v*36)*87+Math.round(u*86)];
  // Follow the extra loft over each rail without flattening the simulated folds.
  const clearance = Math.sign(x)*(23*ease(695-y,0,140)
    +Math.max(0,1078-Math.abs(x))*ease(500-y,0,170));
  return new THREE.Vector3((x+clearance)/1000,y/1000+.004,z/1000);
}

// Soft contact along the four staggered pillow rows, fading at each corner.
function pillowShade({x,z}) {
  const row=(front,halfWidth)=>puff((z-front)/.068)*puff(Math.max(0,abs(x)-halfWidth)/.06);
  return .52*Math.max(row(-.155,.20),row(-.28,.47),row(-.445,.68),row(-.65,.82));
}

function sheet(group,material,point,width,height,hem) {
  const cloth = material.clone();
  cloth.sheen=.16;
  cloth.envMapIntensity=.78;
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
      ? 1-.31*puff((p.z+.38)/.24)*puff(p.x/.91)-pillowShade(p)
         -.23*ease(p.z,-.045,.12)*(1-ease(p.z,.54,.69))-.17*ease(.52-p.y,0,.26)
      : 1-.15*puff((v-.2)/.048)-.1*puff((v-.86)/.046);
    // A pair of woven champagne bands follows the folds across the runner.
    const row=Math.min(Math.round(v*height),Math.round((1-v)*height));
    if(point===runnerPoint && (row===2 || row===4)){
      shading.setXYZ(i,shade*1.82,shade*1.53,shade*1.18);
    } else {
      const tone=point===duvetPoint ? .86 : 1;
      shading.setXYZ(i,shade*tone,shade*tone,shade*tone);
    }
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
  sheet(group,materials.beddingLinen,duvetPoint,144,116,.004);
}

export function addRunner(group, materials) {
  sheet(group,materials.ribbedThrow,runnerPoint,86,36,.007);
}
