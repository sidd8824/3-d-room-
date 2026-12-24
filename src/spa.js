import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {pottedPlant} from './furniture/plant.js';

export function furnishSpa(room,m,f,addBox,strut) {
  const {brushedBrassMat:gold,warmCoveGlow:light,marbleFloorMat:stone,
    darkWalnutMat:wood,darkBronzeFrame:bronze,ceramicWhite:porcelain}=m;
  const box=(mat,x,y,z,w,h,d)=>addBox(room,w,h,d,mat,x,y,z,false);
  const rod=(mat,r,...ends)=>strut(room,...ends,r,mat);
  const mesh=(geo,mat,x,y,z)=>{
    const part=new T.Mesh(geo,mat);
    part.position.set(x,y,z);
    part.receiveShadow=true;
    room.add(part);
    return part;
  };
  // Continuous grain over rounded vertical reeds, with recessed seams.
  function reeds(x,y,z,w,h,count,depth,reverse=false) {
    const geo=new T.PlaneGeometry(w,h,count*10,1);
    const {position:p,uv}=geo.attributes;
    for(let i=0;i<p.count;i++) {
      const a=(i%(count*10+1))%10/10;
      p.setZ(i,depth*Math.sin(Math.PI*a)**.65);
      uv.setXY(i,(p.getY(i)+y)/2.4,(p.getX(i)+x)/1.4);
    }
    geo.computeVertexNormals();
    mesh(geo,wood,x,y,z).rotation.y=reverse?Math.PI:0;
  }
  // Full slab with a semicircular crown. All reveals use the same centre.
  const cx=5.76, spring=1.94;
  reeds(cx,1.545,.044,2.02,3.09,54,.014);
  function arch(radius,z,mat) {
    const outline=new T.Shape();
    outline.moveTo(-radius,0);
    outline.lineTo(radius,0);
    outline.absarc(0,spring,radius,0,Math.PI,false);
    outline.closePath();
    const geo=new T.ShapeGeometry(outline,64);
    const {position:p,uv}=geo.attributes;
    for(let i=0;i<p.count;i++) uv.setXY(i,.5+p.getX(i)/(2*radius),p.getY(i)/(spring+radius));
    mesh(geo,mat,cx,0,z);
  }
  arch(.885,.063,gold);
  arch(.869,.067,light);
  arch(.848,.071,gold);
  arch(.837,.075,m.onyxWaveMat);
  box(stone,cx,1.025,.164,1.73,.055,.203);
  box(gold,cx,1.01,.267,1.73,.007,.005);
  box(light,cx,.992,.226,1.66,.012,.016);
  // Opal glass and brass collars. The diffusers follow the room's lighting switch.
  function lamp(x,y,z,h,r) {
    rod(light,r,x,y-h/2,z,x,y+h/2,z);
    for(const side of [-1,1]){
      const end=y+side*h/2;
      rod(gold,r+.005,x,end-.015,z,x,end+.015,z);
      rod(gold,r+.002,x,end-side*.033,z,x,end-side*.038,z);
    }
    for(let j=0;j<10;j++){
      const a=j*Math.PI/5;
      const u=x+r*Math.sin(a),v=z+r*Math.cos(a);
      rod(gold,.0016,u,y-h/2,v,u,y+h/2,v);
    }
  }
  for(const [x,y,z,h] of [[5.005,2.00,.41,.43],[5.36,2.25,.47,.34],[5.202,2.51,.592,.25]]){
    rod(gold,.052,x,3.215,z,x,3.244,z);
    rod(bronze,.005,x,y+h/2,z,x,3.224,z);
    lamp(x,y,z,h,.052);
  }
  for(const x of [7.17,8.27]){
    rod(gold,.054,x,1.68,3.312,x,1.68,3.268);
    lamp(x,1.68,3.23,.57,.035);
    box(gold,x<7.72?7.052:8.337,1.55,3.309,.012,2.9,.009);
  }
  for(const y of [.515,.721]) reeds(7.72,y,2.717,1.204,.188,52,.007,true);
  box(gold,7.72,.843,2.718,1.275,.009,.008);

  // Walnut bath bridge with raised runners; the underside rests on the lip.
  const tray=5.39;
  for(let i=-2;i<=2;i++) box(wood,tray+i*.049,.612,.72,.045,.030,.897);
  for(const z of [.299,1.141]) box(gold,tray,.63,z,.244,.008,.012);
  function candle(x,y,z,r,h){
    rod(f.ceramicTaupe,r,x,y,z,x,y+h,z);
    rod(gold,r+.001,x,y+h-.009,z,x,y+h-.004,z);
    rod(porcelain,r*.91,x,y+h,z,x,y+h+.002,z);
    rod(bronze,.0018,x,y+h,z,x,y+h+.01,z);
  }
  candle(5.36,.627,.444,.055,.093);
  candle(5.44,.627,.548,.039,.065);
  for(let i=0;i<2;i++){
    const z=.775+i*.142;
    rod(f.upholstery,.069,5.276,.696,z,5.504,.696,z);
    // Spiral seam on the visible end of the rolled terry.
    const spiral=Array.from({length:72},(_,k)=>{
      const a=k*.235,r=.009+.00079*k;
      return new T.Vector3(5.505,.696+r*Math.cos(a),z+r*Math.sin(a));
    });
    mesh(new T.TubeGeometry(new T.CatmullRomCurve3(spiral),72,.002,6),f.accent,0,0,0);
    for(const x of [5.31,5.47]) rod(f.accent,.070,x-.007,.696,z,x+.007,.696,z);
  }
  // Recessed marble surround at the existing shower shelf.
  for(const x of [7.25,7.99]) box(stone,x,1.849,.109,.023,.42,.147);
  box(stone,7.62,2.073,.109,.764,.03,.148);
  box(light,7.62,2.052,.15,.709,.011,.014);
  box(gold,7.62,1.621,.184,.762,.008,.004);
  // Full-height stone pilasters around the wet zone, with slim inlaid edges.
  for(const x of [6.938,8.285]){
    box(stone,x,1.542,.052,.095,3.084,.029);
    box(gold,x+(x<7?.048:-.048),1.542,.062,.008,3.084,.018);
  }
  // Fine champagne inlays frame the towel rail without reducing aisle width.
  for(const z of [1.238,2.202]){
    box(gold,4.743,1.505,z,.012,2.61,.012);
    box(gold,4.742,1.505,z+(z<1.5?.035:-.035),.01,2.54,.005);
  }
  for(const y of [.205,2.805]) box(gold,4.743,y,1.72,.012,.01,.952);
  // Hand shower, wall brackets, adjustable slider and a hanging metal hose.
  const sx=7.091;
  for(const y of [.925,1.986]) rod(gold,.031,sx,y,.036,sx,y,.126);
  rod(gold,.013,sx,.873,.12,sx,2.04,.12);
  rod(gold,.028,sx,1.53,.12,sx,1.53,.196);
  rod(gold,.017,sx,1.405,.195,sx,1.734,.218);
  rod(gold,.062,sx,1.735,.196,sx,1.735,.227);
  rod(bronze,.055,sx,1.735,.227,sx,1.735,.23);
  for(let j=0;j<12;j++){
    const a=j*Math.PI/6;
    const x=sx+.041*Math.sin(a),y=1.735+.041*Math.cos(a);
    rod(gold,.003,x,y,.23,x,y,.233);
  }
  rod(gold,.032,7.305,1.08,.036,7.305,1.08,.14);
  const hose=new T.CatmullRomCurve3([[sx,1.41,.195],[7.08,.78,.212],[7.18,.504,.194],
    [7.301,.637,.17],[7.305,1.08,.136]].map(p=>new T.Vector3(...p)));
  mesh(new T.TubeGeometry(hose,64,.009,10),gold,0,0,0);

  // Soft woven mat, with a double border, kept outside the shower threshold.
  mesh(new RoundedBoxGeometry(1.46,.015,.615,3,.007),f.upholstery,5.77,.008,1.589);
  for(const side of [-1,1]) for(const inset of [.049,.064]){
    box(f.accent,5.77,.016,1.589+side*(.307-inset),1.46-2*inset,.001,.006);
    box(f.accent,5.77+side*(.73-inset),.016,1.589,.006,.001,.614-2*inset);
  }
  const plant=pottedPlant(f);
  plant.position.set(6.42,1.053,.171);
  plant.scale.setScalar(.92);
  // Bake the leaf transforms into one mesh instead of a draw call per leaf.
  const leaves=plant.children.slice(2);
  const parts=leaves.map(leaf=>{
    leaf.updateMatrix();
    const geo=leaf.geometry.clone().applyMatrix4(leaf.matrix);
    const colors=new Float32Array(3*geo.attributes.position.count);
    for(let i=0;i<colors.length;i+=3) leaf.material.color.toArray(colors,i);
    geo.setAttribute('color',new T.BufferAttribute(colors,3));
    return geo;
  });
  plant.remove(...leaves);
  plant.add(new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({
    vertexColors:true,roughness:.48,side:T.DoubleSide
  })));
  room.add(plant);
  // Stone vanity tray, amber reed diffuser and matching lidded jar.
  mesh(new RoundedBoxGeometry(.266,.022,.18,3,.009),stone,7.275,.896,3.03);
  rod(bronze,.048,7.23,.907,3.056,7.23,1.029,3.056);
  rod(gold,.027,7.23,1.029,3.056,7.23,1.061,3.056);
  for(let j=-3;j<=3;j++) rod(wood,.002,7.23,1.05,3.056,7.23+j*.025,1.26-.004*j*j,3.056+.04*Math.sin(j));
  rod(porcelain,.05,7.332,.907,3.017,7.332,.973,3.017);
  rod(gold,.051,7.332,.973,3.017,7.332,.984,3.017);
}
