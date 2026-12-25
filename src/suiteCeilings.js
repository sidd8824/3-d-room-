import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// All dimensions in metres. Batch fixed fittings by finish, keeping the
// original material references so switches also control the new fixtures.
export function fitCeilings(parent, m) {
  const gold=m.brushedBrassMat, plaster=m.ceilingPlasterMat;
  const batches=new Map();
  function put(g,mat,x,y,z) {
    if(g.index) g=g.toNonIndexed();
    g.translate(x,y,z);
    if(!batches.has(mat)) batches.set(mat,[]);
    batches.get(mat).push(g);
  }
  function drum(x,z,y,r,h,mat,base=r) {
    put(new T.CylinderGeometry(r,base,h,36),mat,x,y,z);
  }
  function panel(x,z,w,d,r,y,h,mat,border=0) {
    function outline(offset) {
      const a=w/2-offset,b=d/2-offset,c=Math.max(.002,r-offset);
      const p=new T.Shape();
      p.moveTo(-a+c,-b);
      p.lineTo(a-c,-b); p.quadraticCurveTo(a,-b,a,-b+c);
      p.lineTo(a,b-c); p.quadraticCurveTo(a,b,a-c,b);
      p.lineTo(-a+c,b); p.quadraticCurveTo(-a,b,-a,b-c);
      p.lineTo(-a,-b+c); p.quadraticCurveTo(-a,-b,-a+c,-b);
      return p;
    }
    const shape=outline(0);
    if(border) shape.holes.push(outline(border));
    const bevel=Math.min(.002,h/4);
    const g=new T.ExtrudeGeometry(shape,{depth:h,bevelSegments:2,bevelSize:bevel,bevelThickness:bevel,curveSegments:r>.1?12:2});
    put(g.rotateX(-Math.PI/2),mat,x,y,z);
  }
  function tray(x,z,w,d,r) {
    // Dropped perimeter, inset light channel and floating centre.
    const layer=(inset,y,h,mat,band)=>panel(x,z,w-2*inset,d-2*inset,Math.max(.009,r-inset),y,h,mat,band);
    layer(0,3.09,.156,plaster,.201);
    layer(.14,3.085,.008,gold,.012);
    layer(.2,3.113,.132,gold,.015);
    layer(.215,3.129,.114,m.warmCoveGlow,.055);
    layer(.27,3.127,.116,plaster);
    layer(.275,3.119,.012,gold,.022);
    layer(.331,3.121,.009,gold,.008);
    layer(.35,3.103,.026,plaster);
    layer(.365,3.098,.007,gold,.009);
    for(const sign of [-1,1]) for(const side of [-1,1]) {
      const u=x+sign*(w/2-r-.15),v=z+side*(d/2-.083);
      drum(u,v,3.086,.052,.009,gold,.049);
      drum(u,v,3.081,.042,.008,m.downlightBaffleMat);
      drum(u,v,3.076,.03,.004,m.downlightLensMat);
    }
  }
  // Extend the plaster to the walls and over the wardrobe crowns.
  function surround(x,z,w,d,r) {
    // Fill outside the rounded tray using a rectangular sheet with a cutout.
    const a=w/2,b=d/2;
    const s=new T.Shape();
    s.moveTo(-a,-b); s.lineTo(a,-b); s.lineTo(a,b); s.lineTo(-a,b); s.closePath();
    const hole=new T.Path();
    const u=a-.025,v=b-.025,c=r-.025;
    hole.moveTo(-u+c,-v); hole.lineTo(u-c,-v); hole.quadraticCurveTo(u,-v,u,-v+c);
    hole.lineTo(u,v-c); hole.quadraticCurveTo(u,v,u-c,v);
    hole.lineTo(-u+c,v); hole.quadraticCurveTo(-u,v,-u,v-c);
    hole.lineTo(-u,-v+c); hole.quadraticCurveTo(-u,-v,-u+c,-v);
    s.holes.push(hole);
    put(new T.ExtrudeGeometry(s,{depth:.14,bevelEnabled:false}).rotateX(-Math.PI/2),plaster,x,3.106,z);
  }
  surround(6.54,1.68,3.68,3.36,.92);
  tray(6.54,1.68,3.68,3.36,.92);
  // A shallow halo over the bath aisle, clear of the rain head and pendants.
  panel(6.54,1.68,2.18,1.78,.88,3.096,.012,gold,.014);
  panel(6.54,1.68,2.08,1.68,.83,3.082,.026,m.warmCoveGlow);
  panel(6.54,1.68,1.97,1.57,.775,3.048,.038,plaster);
  panel(6.54,1.68,1.98,1.58,.78,3.044,.027,gold,.018);
  tray(6.24,4.52,2.96,1.92,.025);
  put(new T.BoxGeometry(.64,.15,2.54),plaster,8.04,3.17,4.83);
  put(new T.BoxGeometry(3.02,.15,.62),plaster,6.21,3.17,5.79);
  put(new T.BoxGeometry(.06,.15,1.92),plaster,4.73,3.17,4.52);

  // Two staggered flights, each wing has a raised cloisonné rim and veins.
  const contours=[
    [[0,0],[.018,.034],[.056,.055],[.069,.054],[.064,.026],[.045,.007],[0,0]],
    [[0,0],[.044,.004],[.05,-.015],[.037,-.041],[.021,-.038],[0,0]]
  ];
  for(let i=0;i<15;i++) {
    const x=6.24+(i-7)*.096,z=4.43+(i%2?.115:-.105)+.035*Math.sin(i*4);
    const y=2.67+.205*(.5+.5*Math.cos(i*2.41));
    drum(x,z,3.092,.018,.018,gold,.015);
    drum(x,z,(3.084+y)/2,.002,3.084-y,gold);
    const rotation=new T.Matrix4().makeRotationFromEuler(new T.Euler(
      1.02+.36*Math.sin(i*3.6),-.58+.76*Math.sin(i*1.75),.6*Math.cos(i*1.62)));
    const place=(g,mat)=>put(g.applyMatrix4(rotation),mat,x,y,z);
    place(new T.SphereGeometry(.005,10,8).scale(1,5,1),gold);
    for(const side of [-1,1]) for(const outline of contours) {
      const vertices=outline.map(([u,v])=>new T.Vector2(side*u,v));
      const fold=side*(.32+.18*Math.sin(i));
      const insert=new T.ExtrudeGeometry(new T.Shape(vertices),{depth:.003,bevelSize:.0006,bevelThickness:.0006,bevelSegments:1});
      place(insert.translate(0,0,-.0015).rotateY(fold),i%4===1?gold:m.chandelierBulbMat);
      function wire(points,r) {
        const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(p.x,p.y,0)));
        place(new T.TubeGeometry(path,points.length*3,r,6,false).rotateY(fold),gold);
      }
      wire(vertices,.004);
      for(const tip of vertices.slice(2,4)) wire([vertices[0],tip],.0032);
    }
  }

  // Wave B has its underside at 3.35. Keep the blade sweep below all waves.
  const fx=2.52,fz=2.26;
  const hub=(y,r,h,mat,b)=>drum(fx,fz,y,r,h,mat,b);
  hub(3.316,.107,.075,gold,.066);
  hub(3.185,.016,.2,gold);
  hub(3.075,.073,.06,gold,.121);
  hub(3.017,.122,.058,m.darkWalnutMat);
  hub(2.982,.12,.014,gold,.109);
  hub(2.96,.108,.032,m.darkWalnutMat,.075);
  hub(2.94,.055,.01,gold,.047);
  for(let i=0;i<3;i++) {
    const blade=new T.Shape();
    blade.moveTo(.085,-.034);
    blade.bezierCurveTo(.23,-.082,.46,-.086,.665,.032);
    blade.bezierCurveTo(.72,.076,.66,.144,.58,.134);
    blade.bezierCurveTo(.34,.116,.3,.034,.085,.04);
    blade.closePath();
    const g=new T.ExtrudeGeometry(blade,{depth:.012,bevelSize:.005,bevelThickness:.005,bevelSegments:3,curveSegments:24});
    g.rotateX(-Math.PI/2);
    const p=g.attributes.position;
    for(let j=0;j<p.count;j++){
      const u=p.getX(j),v=p.getZ(j);
      p.setY(j,p.getY(j)+v*(.36-.34*u)+.06*u*u);
    }
    g.computeVertexNormals();
    put(g.rotateY(i*2*Math.PI/3+.38),m.darkWalnutMat,fx,3.01,fz);
  }
  for(const [material,parts] of batches) {
    const mesh=new T.Mesh(mergeGeometries(parts),material);
    mesh.name='Suite ceiling fittings';
    parent.add(mesh);
  }
}
