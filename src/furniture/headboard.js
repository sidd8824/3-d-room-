import * as T from 'three';

// Front elevation traced in reference pixels. Keep the 2.96 m span and
// the bedding datum independent of the perspective of the walkthrough.
const X = x => (x-650)*.00242;
const Y = y => .67+(426-y)*.00249;
const point = ([x,y]) => new T.Vector2(X(x),Y(y));
function path(start,...segments) {
  const line=new T.CurvePath();
  let from=point(start);
  for(const [a,b,c] of segments) {
    const end=point(c);
    line.add(new T.CubicBezierCurve(from,point(a),point(b),end));
    from=end;
  }
  return line;
}

// The three edges deliberately share end points. Their middle stations
// vary in height to create a broad dip and a smaller upturn on the right.
const start=[58,81], end=[1233,357];
const back=path(start,
  [[92,-9],[379,9],[625,109]],
  [[913,226],[1005,63],[1160,112]],
  [[1260,144],[1293,228],end]);
const seam=path(start,
  [[99,-13],[401,28],[628,132]],
  [[898,242],[1033,80],[1171,133]],
  [[1268,170],[1267,261],end]);
const edge=path(start,
  [[97,-14],[383,56],[627,176]],
  [[937,328],[1037,179],[1154,210]],
  [[1227,229],[1256,277],end]);

export function buildHeadboard(group,mats) {
  const front=-.985;
  const leather=mats.creamLeather.clone();
  leather.vertexColors=true;
  leather.side=T.DoubleSide;
  leather.roughness=.76;
  const brass=mats.brushedGold.clone();
  brass.roughness=.26;
  brass.metalness=.44;
  brass.color.setHex(0xffdb99);
  const timber=mats.walnut.clone();
  timber.roughness=.54;
  timber.color.setHex(0xa67a60);
  function add(geo,mat,name){
    const mesh=new T.Mesh(geo,mat);
    mesh.name=name;
    group.add(mesh);
  }

  // The front of the timber is continuous under the padded fan. Its top
  // and the brass inlay sample the same path, including both rolled ends.
  const body=new T.Shape(edge.getSpacedPoints(184));
  function curve(a,b,c) {
    const [p,q,r]=[a,b,c].map(point);
    body.bezierCurveTo(p.x,p.y,q.x,q.y,r.x,r.y);
  }
  curve([1210,465],[1170,556],[1162,664]);
  body.lineTo(X(139),Y(664));
  curve([139,505],[113,364],[64,212]);
  curve([46,156],[35,114],start);
  body.closePath();
  const wood=new T.ExtrudeGeometry(body,{depth:.146,bevelSize:.013,bevelThickness:.014,
    bevelSegments:10,curveSegments:48});
  wood.translate(0,0,front-.16);
  add(wood,timber,'Sculpted walnut back');

  // Roll the crown into the timber at both ends. Keep the depth
  // continuous at the joins so there are no exposed extrusion caps.
  const turn=t=>T.MathUtils.smoothstep(Math.min(t,1-t),0,.087);
  const crownZ=(t,z)=>T.MathUtils.lerp(front+.003,z,turn(t));
  const coreEdge=t=>{
    const q=edge.getPoint(t);
    const d=edge.getTangent(t);
    return q.addScaledVector(new T.Vector2(d.y,-d.x),.027*turn(t));
  };

  // Each padded channel is a closed oval section, with a softer front,
  // a flatter return and a slight darkening at the tucked leather seams.
  function pad(name,a,b,z,loft,steps,shade=1,crown=false) {
    const rings=44;
    const geo=new T.PlaneGeometry(1,1,steps,rings);
    const {position:p,uv}=geo.attributes;
    const colors=new T.BufferAttribute(new Float32Array(3*p.count),3);
    for(let i=0;i<=steps;i++){
      const t=.5-.5*Math.cos(Math.PI*i/steps);
      const l=a(t),r=b(t);
      const length=l.distanceTo(r);
      const fullness=crown ? .24+.76*T.MathUtils.smoothstep(Math.min(t,1-t),0,.047)
                           : Math.min(1,Math.sqrt(t*(1-t))*5);
      const depth=Math.min(loft,length*.66)*fullness;
      // Bury the final few millimetres inside the rounded walnut shoulder.
      const tuck=crown ? T.MathUtils.smoothstep(t,.983,1) : 0;
      const center=(crown ? crownZ(t,z) : z)-.016*tuck;
      for(let j=0;j<=rings;j++){
        const angle=j*Math.PI*2/rings;
        const v=.5-.5*Math.cos(angle),bulge=Math.sin(angle);
        const x=T.MathUtils.lerp(l.x,r.x,v),y=T.MathUtils.lerp(l.y,r.y,v);
        const index=i+j*(steps+1);
        const h=bulge<0 ? bulge*.56 : Math.pow(bulge,.79);
        p.setXYZ(index,x-.017*tuck,y,center+h*depth);
        uv.setXY(index,x*.84+.52,y*.84+.27);
        // Occlusion deepens in the narrow folds and fades over the rounded face.
        const light=shade*(.46+.54*Math.pow(Math.abs(bulge),.48));
        colors.setXYZ(index,light,light,light);
      }
    }
    geo.setAttribute('color',colors);
    geo.computeVertexNormals();
    add(geo,leather,name);
  }
  // A recessed oval cushion bridges the seam and laps behind the wood.
  const returnEdge=t=>{
    const q=back.getPoint(t);
    return q.lerp(coreEdge(t),.095*turn(t));
  };
  pad('Leather return',returnEdge,coreEdge,front-.074,.053,204,.94,true);
  const tuckedSeam=t=>{
    const p=seam.getPoint(t);
    const d=seam.getTangent(t);
    p.addScaledVector(new T.Vector2(d.y,-d.x),.021*turn(t));
    return p;
  };
  pad('Rear rolled bolster',t=>back.getPoint(t),tuckedSeam,front-.031,.045,208,.99,true);
  pad('Wave cushion',t=>seam.getPoint(t),t=>edge.getPoint(t),front-.004,.079,232,1,true);

  // A fine hide welt follows the channel edge, sinking into the end folds.
  const welt=mats.creamLeather.clone();
  welt.color.setHex(0xd9b994);
  welt.roughness=.7;
  function piping(name,curve,z,radius,steps) {
    const points=Array.from({length:steps+1},(_,i)=>{
      const t=i/steps;
      const q=curve.getPoint(t);
      return new T.Vector3(q.x,q.y,z-.013*(1-turn(t)));
    });
    add(new T.TubeGeometry(new T.CatmullRomCurve3(points),steps,radius,8),welt,name);
  }
  piping('Crown seam',seam,front+.001,.0036,232);

  // Swept elliptical metal sections, with recessed tips instead of cut tube ends.
  function inlay(name,line,depth,radius,steps=128,offset=0) {
    const geo=new T.PlaneGeometry(1,1,steps,12);
    const p=geo.attributes.position;
    for(let i=0;i<=steps;i++) {
      const t=i/steps,c=line.getPoint(t),d=line.getTangent(t);
      const taper=T.MathUtils.smoothstep(Math.min(t,1-t),0,.034);
      const r=radius(t)*taper;
      for(let j=0;j<=12;j++){
        const angle=j*Math.PI/6,side=r*(Math.cos(angle)-offset);
        p.setXYZ(i+j*(steps+1),c.x-d.y*side,c.y+d.x*side,
          depth+.61*r*Math.sin(angle)-.011*(1-taper));
      }
    }
    geo.computeVertexNormals();
    add(geo,brass,name);
  }
  // Bias the wide ribbon into the wood so the overhanging cushion
  // rolls over its upper lip without hiding the polished face.
  const crownWidth=t=>.004+.017*Math.exp(-(((t-.79)/.16)**2));
  inlay('Crown ribbon',edge,front+.006,crownWidth,300,.55);
  inlay('Diagonal inlay',path([453,104],[[652,207],[851,316],[1068,341]]),front+.003,()=>.0038);
  const sweep=path([72,60],[[8,120],[230,260],[230,476]]);
  inlay('Left return',sweep,front+.004,()=>.007);
  const wing=path([72,60],[[15,119],[188,228],[137,476]]);
  pad('Left welt',t=>wing.getPoint(t),t=>sweep.getPoint(t),front+.001,.041,72);

  // The four flutes spring from the same seam. Shared rails keep the
  // grooves narrow as the upholstery flares behind the sleeping pillows.
  const rails=[
    [.044,[240,41],[369,205],[296,450]],
    [.103,[319,46],[411,172],[386,450]],
    [.167,[378,62],[489,156],[459,450]],
    [.225,[438,76],[549,140],[521,450]],
    [.307,[542,140],[658,206],[608,450]]
  ].map(([t,a,b,c])=>new T.CubicBezierCurve(edge.getPoint(t),point(a),point(b),point(c)));
  for(let k=0;k<4;k++) pad('Fan '+(k+1),t=>rails[k].getPoint(t),t=>rails[k+1].getPoint(t),front+.002,.073,64);
  for(let k=1;k<4;k++) piping('Channel welt '+k,rails[k],front+.006,.003,72);
  const bolster=path([673,432],[[736,258],[1176,206],[1140,456]]);
  pad('Lumbar return',t=>bolster.getPoint(t),t=>point([673+467*t,432+24*t]),front+.001,.084,84);
}
