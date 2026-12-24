import { addDuvet, addRunner } from './bedding.js';
import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Keep the standalone product studio at full tessellation.
const tour = import.meta.env?.ROOM_TOUR === true;

const pillowFabrics=new WeakMap();

// Two gently pinched cloth panels meet at a sewn perimeter.
function pillow(g,mat,w,h,d,x,y,z,lean,tilt){
  const group=new THREE.Group();
  group.position.set(x,y,z);
  group.rotation.set(-lean,0,tilt);
  const edge=[];
  const phase=x*17+z*11;
  group.rotation.y=.054*Math.sin(phase);
  // The lower edge sits in the duvet, shading both the piping and the cloth.
  const fabric=pillowFabrics.get(mat) || mat.clone();
  fabric.vertexColors=true;
  pillowFabrics.set(mat,fabric);
  function contact(geo) {
    const p=geo.attributes.position;
    const shades=new THREE.BufferAttribute(new Float32Array(3*p.count),3);
    for(let i=0;i<p.count;i++){
      const height=p.getY(i)+y;
      const light=.42+.58*THREE.MathUtils.smoothstep(height,.68,.85);
      shades.setXYZ(i,light,light,light);
    }
    geo.setAttribute('color',shades);
    return new THREE.Mesh(geo,fabric);
  }
  for(const side of [-1,1]){
    const geo=new THREE.PlaneGeometry(2,2,tour?60:80,tour?38:52);
    const p=geo.attributes.position;
    for(let i=0;i<p.count;i++){
      // Concentrate vertices at the curved return into the seam.
      const u=Math.sin(p.getX(i)*Math.PI/2),v=Math.sin(p.getY(i)*Math.PI/2);
      const a=1-u*u,b=1-v*v;
      const gauss=t=>Math.exp(-t*t);
      const radius=h*(.118+.023*Math.sin(phase+u+v));
      const cx=Math.max(0,1-(1-Math.abs(u))*w/(2*radius));
      const cy=Math.max(0,1-(1-Math.abs(v))*h/(2*radius));
      const corner=radius*(1-Math.SQRT1_2)*cx*cx*cy*cy;
      const dip=(.103+.033*Math.sin(phase))*gauss((u-.22*Math.cos(phase))/.28);
      const px=u*w*.5*(1-.031*b+.012*Math.sin(7*v+phase)*b)-Math.sign(u)*corner;
      const py=v*h*.5*(1+.02*a-dip*Math.max(0,v))-
        Math.sign(v)*corner+.016*h*Math.sin(6*u+phase)+.006*h*Math.cos(12*u-phase);
      // Broad loft, short diagonal tension creases and a relaxed seam.
      const fill=Math.pow(a*b,.46)*(1+.08*(1-a*b));
      const fold=(t)=>.36*gauss((t-.10)/.09)-gauss(t/.058);
      const tension=fold(v-.31+.14*Math.sin(phase+u)-.45*a)
        +.72*fold(v+.37+.1*Math.cos(phase)-.28*a);
      const crease=fold(u-.56+.08*Math.sin(phase)+.22*b)
        +.76*fold(u+.62+.08*Math.cos(phase)-.27*b);
      const loft=.52+.032*Math.sin(4*u+phase+v)+.014*Math.cos(7*v-3*u+phase)
        +.135*tension*Math.exp(-a*1.85)+.122*crease*Math.exp(-b*1.9)
        -.055*gauss((u-.22*Math.cos(phase)+.09*b)/.085)*Math.max(0,v)
        +.045*Math.sin(16*u+phase+v*3)*Math.max(0,-v);
      const seam=.009*Math.sin(4*u+phase+v)+.004*Math.cos(6*v+phase);
      const depth=d*fill*loft;
      // Include the turned sides in the UVs so the weave wraps around the edge.
      geo.attributes.uv.setXY(i,2*px+.5+phase*.36+u*d*.38*(1-Math.sqrt(a)),
        2*py+.5+v*d*.38*(1-Math.sqrt(b)));
      p.setXYZ(i,px,py,seam+side*depth);
    }
    if(side<0) {
      const idx=geo.index.array;
      for(let i=0;i<idx.length;i+=3)[idx[i],idx[i+1]]=[idx[i+1],idx[i]];
    } else {
      const {widthSegments:w,heightSegments:h}=geo.parameters;
      for(let i=0;i<w;i++)edge.push(new THREE.Vector3().fromBufferAttribute(p,i));
      for(let i=0;i<h;i++)edge.push(new THREE.Vector3().fromBufferAttribute(p,(w+1)*i+w));
      for(let i=w;i>0;i--)edge.push(new THREE.Vector3().fromBufferAttribute(p,(w+1)*h+i));
      for(let i=h;i>0;i--)edge.push(new THREE.Vector3().fromBufferAttribute(p,(w+1)*i));
    }
    geo.computeVertexNormals();
    group.add(contact(geo));
  }
  group.add(contact(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge,true),tour?192:280,.0024,6,true)));
  g.add(group);
}

import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

function upholster(group,seat) {
  const {x:rx,y:ry,z:rz}=seat.scale;
  const {position:p,uv}=seat.geometry.attributes;
  const curve=t=>Math.sign(t)*Math.pow(Math.abs(t),.68);
  for(let i=0;i<p.count;i++){
    const x=curve(p.getX(i)), z=curve(p.getZ(i));
    const y=curve(p.getY(i));
    p.setXYZ(i,x,y-.055*y*(1-x*x)*(1-z*z),z);
    uv.setXY(i,2*rx*x+.5,2*(rz*z+.08*ry*y)+.5);
  }
  seat.geometry.computeVertexNormals();
  const rim=Array.from({length:96},(_,i)=>{
    const a=i*Math.PI/48;
    return new THREE.Vector3(rx*curve(Math.cos(a)),0,rz*curve(Math.sin(a)));
  });
  const seam=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim,true),112,.004,6,true),seat.material);
  seam.position.copy(seat.position);
  seam.rotation.copy(seat.rotation);
  group.add(seat,seam);
}

function makeRoundedSlabGeo(w, h, d, r = 0.08) {
  return new RoundedBoxGeometry(w, h, d, tour?4:8, Math.min(h/2, r));
}

function addGoldRibbon(parent, pts, radius, mat, closed = false) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed, 'centripetal');
  const geo = new THREE.TubeGeometry(curve, Math.max(48, pts.length * (pts.length>32?2:14)), radius, 12, closed);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addFloralVase(parent, mats, x, y, z, scale = 1) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);

  // Ceramic rounded vase
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.055, 0.0),
    new THREE.Vector2(0.088, 0.055),
    new THREE.Vector2(0.075, 0.13),
    new THREE.Vector2(0.042, 0.165),
    new THREE.Vector2(0.048, 0.18),
  ];
  const vase=new THREE.Mesh(new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(48),64),mats.ceramicTaupe);
  g.add(vase);
  const stems=[],leaves=[],petals=[];
  const bud=new THREE.SphereGeometry(1,tour?5:8,tour?3:6);
  for(let i=0;i<23;i++){
    const a=i*2.39996,r=.055+.2*((i*17)%23)/23;
    const base=new THREE.Vector3(.014*Math.cos(a),.145,.014*Math.sin(a));
    const end=new THREE.Vector3(r*Math.cos(a),.57-.74*r+.049*Math.sin(6*a),.66*r*Math.sin(a));
    const curve=new THREE.QuadraticBezierCurve3(base,base.clone().lerp(end,.5).add(new THREE.Vector3(0,.044,0)),end);
    stems.push(new THREE.TubeGeometry(curve,12,.00165,5,false));
    for(let k=0;k<9;k++){
      const t=.39+k*.074,pt=curve.getPoint(t),angle=k*2.4+a;
      const tip=pt.clone().add(new THREE.Vector3(.026*Math.cos(angle),.03,.026*Math.sin(angle)));
      stems.push(new THREE.TubeGeometry(new THREE.LineCurve3(pt,tip),2,.00085,4,false));
      const leaf=bud.clone().scale(.006,.025,.002).rotateZ(-.75).rotateY(-angle);
      leaves.push(leaf.translate(...pt.lerp(tip,.55).toArray()));
      if(k>3) for(let j=0;j<5;j++){
        const b=j*1.257+k;
        petals.push(bud.clone().scale(.0045,.006,.003).rotateZ(.6).rotateY(b).translate(tip.x+.004*Math.cos(b),tip.y+.002*Math.sin(j),tip.z+.004*Math.sin(b)));
      }
    }
  }
  for(const [items,mat] of [[stems,mats.stemDark],[leaves,mats.leafSage],[petals,mats.petalCream]])g.add(new THREE.Mesh(mergeGeometries(items),mat));
  parent.add(g);
  return g;
}

const sections = new WeakMap();
function section(group, name) {
  const entries = sections.get(group) || [];
  entries.push({start: group.children.length, name});
  sections.set(group, entries);
}
function enableShadows(group) {
  const entries = sections.get(group) || [];
  const children = group.children.slice();
  entries.forEach(({start,name}, i)=>{
    const part=new THREE.Group();
    part.name=name;
    part.add(...children.slice(start,entries[i+1]?.start));
    group.add(part);
  });
  group.traverse((o) => {
    if (o.isMesh) {
      if(o.material.name==='walnut'){
        const {position:p,uv}=o.geometry.attributes;
        for(let i=0;i<p.count;i++){
          const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
          uv.setXY(i,.51*x+.32*z+.47,.62*y+.14*z+.06*x+.026*Math.sin(4*x+2*y));
        }
      }
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return group;
}

// =========================================================================
// PIECE 01: SCULPTURAL WAVE KING BED
// =========================================================================
export function buildWaveKingBed(mats) {
  const g = new THREE.Group();
  g.name = 'Sculptural_Wave_King_Bed';

  section(g, 'headboard');
  // 1. Asymmetrical Sweeping Walnut Headboard Outer Silhouette (X: -1.48..+1.48, Y: 0..1.66)
  const hbShape = new THREE.Shape();
  hbShape.moveTo(-1.26, 0.045);
  hbShape.bezierCurveTo(-1.38, 0.65, -1.56, 1.32, -1.26, 1.6);
  hbShape.bezierCurveTo(-0.88, 1.84, -0.25, 1.56, 0.35, 1.42);
  hbShape.bezierCurveTo(0.88, 1.3, 1.38, 1.56, 1.48, 1.18);
  hbShape.bezierCurveTo(1.56, 0.85, 1.34, 0.42, 1.24, 0.045);
  hbShape.closePath();

  const hbGeo = new THREE.ExtrudeGeometry(hbShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.035,
    bevelSegments: 8,
    curveSegments: 36,
  });
  const hbMesh = new THREE.Mesh(hbGeo, mats.walnut);
  hbMesh.position.set(0, 0, -1.16);
  g.add(hbMesh);

  // Sweep the crown and the padded flutes along cubic profiles.
  const profile=(a,b,c,d)=>new THREE.CubicBezierCurve(...[a,b,c,d].map(p=>new THREE.Vector2(...p)));
  function panel(left,right,z,puff,mat) {
    const geo=new THREE.PlaneGeometry(1,1,tour?26:56,tour?22:42);
    const pos=geo.attributes.position;
    for(let i=0;i<pos.count;i++){
      const u=pos.getX(i)+.5,v=pos.getY(i)+.5;
      const p=left.getPoint(v).lerp(right.getPoint(v),u);
      const fullness=Math.pow(Math.sin(Math.PI*u)*Math.sin(Math.PI*v),.44);
      geo.attributes.uv.setXY(i,p.x,p.y);
      pos.setXYZ(i,p.x,p.y,z+fullness*puff);
    }
    geo.computeVertexNormals();
    const fabric=mat.clone();fabric.side=THREE.DoubleSide;
    g.add(new THREE.Mesh(geo,fabric));
  }
  const curves=[];
  for(let k=0;k<=4;k++){
    curves.push(profile([-.78+k*.206,.41],[-.62+k*.20,1.03],[-.84+k*.245,1.54-k*.085],[-1.228+.204*k,1.60-.044*k-.008*k*k]));
    if(k)panel(curves[k-1],curves[k],-.978,.096,mats.creamLeather);
  }
  const crest=[[-1.27,1.59],[-.97,1.723],[-.42,1.654],[.36,1.466],[1.16,1.444],[1.405,1.28],[1.45,1.05]];
  const lip=[[-1.27,1.59],[-.97,1.61],[-.42,1.454],[.36,1.207],[1.16,1.225],[1.375,1.17],[1.45,1.05]];
  const spline=pts=>new THREE.CatmullRomCurve3(pts.map(([x,y])=>new THREE.Vector3(x,y,0)));
  panel(spline(lip),spline(crest),-.969,.095,mats.creamLeather);
  addGoldRibbon(g,lip.map(([x,y])=>[x,y,-.962]),.014,mats.brushedGold);
  panel(profile([.01,.45],[.25,.91],[.99,1.12],[1.17,.5]),profile([.01,.45],[.32,.44],[.85,.45],[1.17,.5]),-.975,.12,mats.creamLeather);
  panel(profile([-1.25,.41],[-1.31,.94],[-1.47,1.37],[-1.31,1.54]),profile([-.98,.41],[-.98,1.05],[-1.42,1.33],[-1.31,1.54]),-.977,.057,mats.creamLeather);

  section(g, 'platform');
  const baseWalnut=new THREE.Mesh(makeRoundedSlabGeo(2.10,.35,2.18,.128),mats.walnut);
  baseWalnut.position.set(0,.18,.02);
  g.add(baseWalnut);
  const rim=new THREE.Mesh(makeRoundedSlabGeo(2.014,.056,2.09,.03),mats.creamLeather);
  rim.position.set(0,.344,.02);
  g.add(rim);
  addGoldRibbon(g,[[-1.007,.06,1.062],[-.97,.215,1.10],[-.82,.295,1.09],[0,.321,1.068],[.82,.295,1.09],[.97,.215,1.1],[1.007,.06,1.062]],.009,mats.brushedGold);

  section(g, 'mattress');
  const mattress = new THREE.Mesh(makeRoundedSlabGeo(1.94,.275,2.02,.088),mats.beddingLinen);
  mattress.position.set(0,.505,-.02);
  g.add(mattress);
  addDuvet(g,mats);

  section(g, 'throw');
  addRunner(g,mats);

  section(g, 'pillows');
  // Layered Sculpted Pillows (2 King back + 2 Medium cream + 1 Center lumbar + 2 small flankers)
  for(const side of [-1,1]){
    pillow(g,mats.beddingLinen,.89,.49,.27,.444*side,.884,-.735,.29,side*.025);
    pillow(g,mats.upholstery,.708,.345,.208,.372*side,.823,-.516,.23,side*.028);
    pillow(g,mats.accent,.407,.234,.163,.315*side,.79,-.345,.17,side*.022);
  }
  pillow(g,mats.ribbedThrow,.49,.212,.155,0,.79,-.219,.14,-.018);

  return enableShadows(g);
}

// =========================================================================
// PIECE 02: SCULPTURAL C-LOOP FLOATING NIGHTSTAND & AMBER GLOBE LAMP
// =========================================================================
export function buildLoopNightstandWithLamp(mats, mirror = false) {
  const g = new THREE.Group();
  g.name = mirror ? 'Loop_Nightstand_Lamp_Right' : 'Loop_Nightstand_Lamp_Left';

  section(g, 'nightstand');
  // Organic C-Loop Walnut Outer Frame with Sculpted Open Hollow Center
  const outer = new THREE.Shape();
  outer.moveTo(.29,.498);
  outer.lineTo(-.12,.498);
  outer.bezierCurveTo(-.46,.498,-.42,.01,-.115,.01);
  outer.bezierCurveTo(.04,.01,.225,.005,.257,.099);
  outer.bezierCurveTo(.035,.045,-.239,.089,-.239,.268);
  outer.bezierCurveTo(-.239,.374,-.186,.424,-.105,.424);
  outer.lineTo(.29,.424);
  outer.closePath();

  const loopGeo = new THREE.ExtrudeGeometry(outer, {
    depth: 0.42,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.022,
    bevelSegments: 6,
    curveSegments: 32,
  });
  loopGeo.translate(0, 0, -0.21);
  const loopMesh = new THREE.Mesh(loopGeo, mats.walnut);
  g.add(loopMesh);

  // Cantilevered Walnut Drawer Box integrated into the top half of the loop
  const drawer = new THREE.Mesh(makeRoundedSlabGeo(0.50, 0.203, 0.46, 0.08), mats.walnut);
  drawer.position.set(0.069, 0.373, 0.018);
  g.add(drawer);
  // Subtle cream-leather top inlay pad
  const topInlay = new THREE.Mesh(makeRoundedSlabGeo(0.51, 0.022, 0.42, 0.08), mats.creamLeather);
  topInlay.position.set(0.02, 0.515, 0);
  g.add(topInlay);

  addGoldRibbon(g, [
    [.286,.489,.24],[-.119,.489,.24],[-.259,.378,.24],[-.252,.193,.24],
    [-.128,.097,.24],[.07,.069,.24],[.243,.097,.24]
  ], .011, mats.brushedGold);

  section(g, 'lamp');
  // Smoked-Amber Glass Globe Table Lamp on Brushed-Gold Cylinder Base
  const lampX = 0.082;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.14, 24), mats.brushedGold);
  base.position.set(lampX, 0.59, -0.02);
  g.add(base);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), mats.warmBulb);
  bulb.position.set(lampX, 0.74, -0.02);
  g.add(bulb);
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.133, tour?32:72, tour?20:48), mats.amberGlass);
  globe.position.set(lampX, 0.768, -0.02);
  g.add(globe);

  section(g, 'flowers');
  // Small floral ceramic vase beside the globe lamp
  addFloralVase(g, mats, -0.18, 0.52, 0.06, 0.67);

  if (mirror) g.scale.x = -1;
  return enableShadows(g);
}

// =========================================================================
// PIECE 03: SCULPTURAL RIBBON FOOT-OF-BED BENCH / OTTOMAN
// =========================================================================
export function buildRibbonBench(mats) {
  const g = new THREE.Group();
  g.name = 'Sculptural_Ribbon_Bench';

  // Open Organic Oval Walnut Loop Base (1.58m W x 0.46m H x 0.50m D)
  const s = new THREE.Shape();
  s.moveTo(-0.78, 0.22);
  s.bezierCurveTo(-0.78, 0.44, -0.42, 0.44, 0.0, 0.44);
  s.bezierCurveTo(0.42, 0.44, 0.78, 0.44, 0.78, 0.22);
  s.bezierCurveTo(0.78, 0.02, 0.46, 0.0, 0.0, 0.0);
  s.bezierCurveTo(-0.46, 0.0, -0.78, 0.02, -0.78, 0.22);

  const h = new THREE.Path();
  h.moveTo(-.582,.124);
  h.bezierCurveTo(-.58,.225,.21,.338,.47,.31);
  h.bezierCurveTo(.687,.287,.682,.051,.5,.05);
  h.bezierCurveTo(-.11,.029,-.594,.027,-.582,.124);
  s.holes.push(h);

  const benchGeo = new THREE.ExtrudeGeometry(s, {
    depth: 0.46,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.028,
    bevelSegments: 7,
    curveSegments: 36,
  });
  benchGeo.translate(0, 0, -0.23);
  g.add(new THREE.Mesh(benchGeo, mats.walnut));

  // Upholstered seat with a piped edge.
  const seat=new THREE.Mesh(new THREE.SphereGeometry(1,80,40),mats.upholstery);
  seat.scale.set(.77,.143,.26);
  seat.position.y=.415;seat.rotation.z=.046;
  upholster(g,seat);
  for(const z of [.258,-.258]) addGoldRibbon(g,h.getSpacedPoints(96).slice(0,-1).map(p=>[p.x,p.y,z]),.012,mats.brushedGold,true);

  addGoldRibbon(g,[[-.642,.046,.25],[-.685,.148,.257],[-.572,.282,.257],[-.206,.39,.257],[.426,.424,.257],[.693,.357,.25]],.008,mats.brushedGold);
  return enableShadows(g);
}

// =========================================================================
// PIECE 04: SCULPTURAL WAVE DRESSER & ASYMMETRIC MIRROR
// =========================================================================
export function buildWaveDresserWithMirror(mats) {
  const g=new THREE.Group();
  g.name='Wave vanity';
  const wood=mats.walnut.clone();
  wood.color.setHex(0x684333);
  function place(geo,mat,x,y,z){
    const mesh=new THREE.Mesh(geo,mat);
    mesh.position.set(x,y,z);
    g.add(mesh);
    return mesh;
  }
  function solid(shape,depth,round,z,mat) {
    return place(new THREE.ExtrudeGeometry(shape,{
      depth,bevelThickness:round,bevelSize:round,bevelSegments:12,curveSegments:64
    }),mat,0,0,z);
  }
  section(g,'dresser');
  // The cabinet is 560 mm deep. Both long faces carry the same inlay.
  const body=new THREE.Shape();
  body.moveTo(-.678,.069);
  body.bezierCurveTo(-.84,.168,-.895,.407,-.813,.555);
  body.quadraticCurveTo(-.8,.573,-.759,.573);
  body.lineTo(.759,.573);
  body.quadraticCurveTo(.8,.573,.813,.555);
  body.bezierCurveTo(.895,.407,.84,.168,.678,.069);
  body.bezierCurveTo(.45,.086,-.45,.086,-.678,.069);
  solid(body,.47,.045,-.235,wood);

  const wave=new THREE.Shape();
  wave.moveTo(-.811,.558);
  wave.bezierCurveTo(-.515,.435,.224,.545,.66,.064);
  wave.bezierCurveTo(.472,.136,-.399,.091,-.542,.11);
  wave.bezierCurveTo(-.802,.122,-.91,.373,-.811,.558);
  const seamMat=new THREE.MeshStandardMaterial({color:0x251408,roughness:.66});
  for(const side of [1,-1]){
    const inlay=solid(wave,.009,.004,.277,mats.creamLeather);
    inlay.position.z*=side;
    inlay.rotation.y=side<0?Math.PI:0;
    const p=wave.getPoints(60).slice(0,-1).map(v=>[v.x*side,v.y,.289*side]);
    addGoldRibbon(g,p,.0048,mats.brushedGold,true);
    const cross=wave.curves[0].getPoints(1000).find(v=>v.y<=.342).x;
    addGoldRibbon(g,[[-.842*side,.342,.29*side],[cross*side,.342,.29*side]],.0027,seamMat);
    addGoldRibbon(g,[[cross*side,.342,.281*side],[.846*side,.342,.281*side]],.0027,seamMat);
    // Tapered brass blade with a rounded crown, flush at each tip.
    const blade=new THREE.Shape();
    blade.moveTo(-.176,.476);
    blade.bezierCurveTo(.11,.516,.565,.558,.783,.565);
    blade.quadraticCurveTo(.794,.562,.779,.554);
    blade.bezierCurveTo(.465,.531,.014,.482,-.176,.476);
    const pull=solid(blade,.01,.0018,.279,mats.brushedGold);
    pull.rotation.y=side<0?Math.PI:0;
    pull.position.z*=side;
    const foot=place(new THREE.CapsuleGeometry(.067,.38,10,32),mats.brushedGold,.657*side,.022,0);
    foot.rotation.x=Math.PI/2;
    foot.scale.z=.33;
    const flare=new THREE.Shape();
    flare.moveTo(-.815,.274);
    flare.bezierCurveTo(-.746,.1,-.562,.112,-.444,.108);
    flare.bezierCurveTo(-.579,.105,-.619,.083,-.643,.01);
    flare.lineTo(-.687,.01);
    flare.bezierCurveTo(-.713,.095,-.806,.159,-.815,.274);
    const heel=solid(flare,.036,.004,.25,mats.brushedGold);
    heel.position.z*=side;
    heel.rotation.y=side<0?Math.PI:0;
  }

  section(g,'mirror');
  // The frame sits 27 mm from the rear, leaving 443 mm in front.
  const rear=-.208;
  for(const x of [-.447,.447]){
    place(makeRoundedSlabGeo(.078,.121,.046,.005),wood,x,.666,rear);
  }
  const frame=new THREE.Shape();
  frame.moveTo(-.486,.697);
  frame.bezierCurveTo(-.642,.697,-.745,.811,-.745,.978);
  frame.bezierCurveTo(-.745,1.091,-.68,1.151,-.487,1.14);
  frame.bezierCurveTo(-.185,1.119,.196,1.088,.429,1.062);
  frame.bezierCurveTo(.63,1.04,.742,.943,.742,.812);
  frame.bezierCurveTo(.742,.738,.694,.696,.584,.696);
  frame.closePath();
  solid(frame,.054,.018,rear-.027,wood);
  for(const side of [-1,1]){
    const pane=place(new THREE.ShapeGeometry(frame,72),mats.mirrorGlass,0,.091,rear+side*.0458);
    pane.scale.set(.949,.9,1);

    pane.material.side=THREE.DoubleSide;
    const trim=frame.getPoints(48).slice(0,-1).map(v=>[v.x*.949,v.y*.9+.091,rear+side*.046]);
    addGoldRibbon(g,trim,.006,mats.brushedGold,true);
  }
  return enableShadows(g);
}

function buildBooks(mats){
  const g=new THREE.Group();
  const b1 = new THREE.Mesh(makeRoundedSlabGeo(0.28, 0.032, 0.22, 0.002), mats.creamLeather);
  b1.position.set(0.45, 0.82, 0.05);
  g.add(b1);
  const b2 = new THREE.Mesh(makeRoundedSlabGeo(0.24, 0.028, 0.19, 0.002), mats.ribbedThrow);
  b2.position.set(0.46, 0.85, 0.04);
  b2.rotation.y = 0.12;
  g.add(b2);
  for(const [b,w,h,d] of [[b1,.279,.025,.219],[b2,.239,.021,.189]]){
    const pages=new THREE.Mesh(makeRoundedSlabGeo(w,h,d,.001),mats.beddingLinen);
    pages.position.copy(b.position);pages.position.z+=.001;pages.rotation.copy(b.rotation);g.add(pages);
  }

  return g;
}

// PIECE 05: SCULPTURAL VERTICAL TEARDROP VANITY & FLOATING DESK
// =========================================================================
export function buildSculpturalVanity(mats) {
  const g = new THREE.Group();
  g.name = 'Sculptural_Teardrop_Vanity';

  section(g, 'vanity-mirror');
  // 1. Tall Sweeping Walnut Teardrop Pedestal & Full-Length Mirror (X: -0.45, Y: 0..1.76)
  const pod = new THREE.Shape();
  pod.moveTo(-.228,.025);
  pod.bezierCurveTo(-.32,.28,-.208,1.18,-.113,1.498);
  pod.bezierCurveTo(-.045,1.796,.28,1.8,.286,1.493);
  pod.bezierCurveTo(.313,1.066,.078,.644,.021,.524);
  pod.bezierCurveTo(.07,.409,.264,.354,.287,.239);
  pod.lineTo(.283,.025);
  pod.closePath();

  const podGeo = new THREE.ExtrudeGeometry(pod, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.03,
    bevelSegments: 6,
    curveSegments: 32,
  });
  podGeo.translate(-0.36, 0, -0.14);
  g.add(new THREE.Mesh(podGeo, mats.walnut));

  const glass=new THREE.Shape();
  glass.moveTo(-.353,.546);
  glass.bezierCurveTo(-.518,.699,-.505,1.269,-.431,1.505);
  glass.bezierCurveTo(-.350,1.744,-.116,1.727,-.115,1.462);
  glass.bezierCurveTo(-.101,1.128,-.211,.832,-.353,.546);
  const face=new THREE.Mesh(new THREE.ShapeGeometry(glass,56),mats.mirrorGlass);
  face.position.z=.137;g.add(face);
  addGoldRibbon(g,glass.getSpacedPoints(84).slice(0,-1).map(v=>[v.x,v.y,.137]),.009,mats.brushedGold,true);
  addGoldRibbon(g,[[-.082,.171,.132],[-.143,.309,.139],[-.363,.495,.139],[-.48,.688,.137],[-.496,1.22,.137],[-.411,1.615,.132]],.013,mats.brushedGold);

  section(g, 'desk');
  // 2. Cantilevered Curved Walnut & Cream-Leather Floating Vanity Desk (extending right)
  const desk = new THREE.Mesh(makeRoundedSlabGeo(0.92, 0.14, 0.42, 0.12), mats.walnut);
  desk.position.set(0.24, 0.74, 0.02);
  g.add(desk);
  const deskTop = new THREE.Mesh(makeRoundedSlabGeo(0.88, 0.022, 0.38, 0.1), mats.creamLeather);
  deskTop.position.set(0.24, 0.815, 0.02);
  g.add(deskTop);
  addGoldRibbon(g, [
    [-.175,.689,.228],[.165,.757,.23],[.595,.805,.202],
  ], 0.006, mats.brushedGold);

  // Vanity Tabletop Styling: Floral vase + golden perfume bottles + ceramic dish
  section(g, 'flowers');
  addFloralVase(g, mats, 0.04, 0.82, -0.02, 0.92);
  section(g, 'perfumes');
  for (const [bx, bh, br] of [[0.28, 0.12, 0.028], [0.36, 0.095, 0.024], [0.43, 0.08, 0.022]]) {
    const bottle = new THREE.Mesh(makeRoundedSlabGeo(br*2,bh*.76,br*1.6,.008), mats.amberGlass);
    bottle.position.set(bx, 0.826 + bh * 0.38, 0.06);
    g.add(bottle);
    const cap=new THREE.Mesh(new THREE.CylinderGeometry(br*.55,br*.55,bh*.24,36),mats.brushedGold);
    cap.position.set(bx,.826+bh*.88,.06);g.add(cap);
  }
  section(g, 'dish');
  const dish = new THREE.Mesh(new THREE.LatheGeometry([[0,0],[.042,0],[.054,.006],[.065,.026],[.068,.04],[.064,.041],[.059,.027],[.05,.014],[.037,.009],[0,.009]].map(([x,y])=>new THREE.Vector2(x,y-.016)),64), mats.ceramicTaupe);
  dish.position.set(0.55, 0.84, 0.04);
  g.add(dish);

  return enableShadows(g);
}

// =========================================================================
// PIECE 06: SCULPTURAL CURVED VANITY STOOL
// =========================================================================
export function buildCurvedVanityStool(mats) {
  const g = new THREE.Group();
  g.name = 'Sculptural_Curved_Vanity_Stool';

  const s=new THREE.Shape();
  s.moveTo(-.26,.36);
  s.bezierCurveTo(-.30,.51,.23,.51,.25,.28);
  s.bezierCurveTo(.28,.04,.20,.02,.14,.02);
  s.lineTo(-.14,.02);
  s.bezierCurveTo(-.19,.03,-.15,.23,-.105,.28);
  s.bezierCurveTo(-.14,.32,-.245,.30,-.26,.36);
  const body=new THREE.ExtrudeGeometry(s,{depth:.34,bevelSize:.018,bevelThickness:.024,bevelSegments:10,curveSegments:48});
  body.translate(0,0,-.17);
  g.add(new THREE.Mesh(body,mats.walnut));
  const pad=new THREE.Mesh(new THREE.SphereGeometry(1,64,40),mats.upholstery);
  pad.scale.set(.266,.134,.175);pad.rotation.z=-.12;
  pad.position.set(-.004,.407,0);
  upholster(g,pad);
  for(const z of [.194,-.194]){
    addGoldRibbon(g,[[-.24,.403,z],[-.066,.369,z],[.106,.252,z],[.12,.098,z],[.067,.024,z],[-.126,.021,z]],.009,mats.brushedGold);
  }

  return enableShadows(g);
}

export const FURNITURE_CATALOG = [
  {
    id: '01-wave-king-bed',
    title: '01 · Sculptural Wave King Bed',
    subtitle: 'Figured Walnut · Channel-Tufted Cream Leather · Brushed-Gold Ribbon Trim',
    build: (mats) => buildWaveKingBed(mats),
    camPos: [-1.32, 1.42, 4.05],
    target: [0.0, 0.72, -0.15],
  },
  {
    id: '02-loop-nightstand-lamp',
    title: '02 · Sculptural C-Loop Nightstand & Amber Globe Lamp',
    subtitle: 'Cantilevered Walnut Loop · Brushed Gold · Smoked-Amber Glass Globe',
    build: (mats) => buildLoopNightstandWithLamp(mats, false),
    camPos: [0.38, 0.65, 1.68],
    target: [-0.02, 0.44, 0.0],
  },
  {
    id: '03-ribbon-bench',
    title: '03 · Sculptural Ribbon Foot-of-Bed Bench',
    subtitle: 'Open Walnut Oval Loop · Brushed-Gold Piping · Curved Cream Leather Seat',
    build: (mats) => buildRibbonBench(mats),
    camPos: [-0.62, 0.54, 1.86],
    target: [0.0, 0.26, 0.0],
  },
  {
    id: '04-wave-dresser-mirror',
    title: '04 · Sculptural Wave Dresser & Asymmetric Mirror',
    subtitle: 'Diagonal Walnut & Cream-Leather Drawers · Brushed Gold · Wave Wall Mirror',
    build: (mats) => buildWaveDresserWithMirror(mats),
    camPos: [1.52, 1.58, 2.48],
    target: [0.0, 0.57, 0.0],
  },
  {
    id: '05-sculptural-vanity',
    title: '05 · Sculptural Teardrop Vanity & Floating Desk',
    subtitle: 'Full-Length Walnut Teardrop Mirror · Cantilevered Drawer Desk · Gold Accents',
    build: (mats) => buildSculpturalVanity(mats),
    camPos: [0.46, 1.12, 3.12],
    target: [0.02, 0.88, 0.0],
  },
  {
    id: '06-curved-vanity-stool',
    title: '06 · Sculptural Curved Vanity Stool',
    subtitle: 'Curved Walnut Ribbon Base · Brushed-Gold Edge · Plush Cream Leather Cushion',
    build: (mats) => buildCurvedVanityStool(mats),
    camPos: [-0.54, 0.49, 1.04],
    target: [0.0, 0.26, 0.0],
  },
];

// Standalone assets retain metre units. Set the pivot at the bottom centre.
const parts = [
  [2,'nightstand','Left nightstand'],[2,'nightstand','Right nightstand',true],
  [2,'lamp','Amber globe lamp'],[4,'dresser','Wave dresser'],[4,'mirror','Wall mirror'],
  [5,'vanity-mirror','Standing vanity mirror'],[5,'desk','Floating vanity desk'],
  [1,'headboard','Upholstered headboard'],[1,'platform','Bed platform'],
  [1,'mattress','Mattress'],[1,'throw','Ribbed throw'],[1,'pillows','Pillow set'],
  [2,'flowers','Flowers and vase'],[4,'books','Stacked books'],[5,'perfumes','Perfume bottles'],[5,'dish','Ceramic dish']
];
parts.forEach(([source,key,label,flip],i)=>{
  const number=String(i+7).padStart(2,'0');
  FURNITURE_CATALOG.push({
    id:number+'-'+label.toLowerCase().replaceAll(' ','-'), title:number+' · '+label,
    subtitle:'Individual model · '+FURNITURE_CATALOG[source-1].title.split(' · ')[1],
    build(mats){
      const assembly=FURNITURE_CATALOG[source-1].build(mats);
      const part=key==='books'?buildBooks(mats):assembly.getObjectByName(key);
      part.removeFromParent();
      assembly.traverse(o=>o.geometry?.dispose());
      if(flip) part.scale.x=-1;
      const box=new THREE.Box3().setFromObject(part,true);
      const center=box.getCenter(new THREE.Vector3());
      part.position.set(-center.x,-box.min.y,-center.z);
      return new THREE.Group().add(part);
    }
  });
});

FURNITURE_CATALOG.push({
  id:'23-bedside-ensemble', title:'23 · Complete bed setting',
  subtitle:'King bed · Paired nightstands and lamps · Ribbon bench',
  camPos:[-1.15,1.36,5.35],target:[0,.77,.04],
  build(mats){
    const set=new THREE.Group();
    set.add(buildWaveKingBed(mats));
    for(const side of [-1,1]){
      const table=buildLoopNightstandWithLamp(mats,side>0);
      if(side>0) table.remove(table.getObjectByName('flowers'));
      table.position.set(side*1.484,.012,-.681);
      set.add(table);
    }
    const bench=buildRibbonBench(mats);
    bench.position.set(.022,.025,1.484);
    set.add(bench);
    return set;
  }
});
