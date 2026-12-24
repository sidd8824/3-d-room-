import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {painting} from './finishes.js';

// 65 inch, 16:9. Local +Z faces the bed. The rear plate sits inside the
// plaster so the mounting rails meet each of the three west wall finishes.
export function mountTelevision(parent, mirror, center) {
  const tv=new T.Group();
  tv.name='Wall-mounted LCD';
  tv.rotation.y=Math.PI/2;
  tv.position.set(.133,1.842,center);
  parent.add(tv);
  const metal=new T.MeshStandardMaterial({color:0x38393b,metalness:.76,roughness:.31});
  const polymer=new T.MeshStandardMaterial({color:0x131415,roughness:.58});
  const trim=new T.MeshStandardMaterial({color:0x606264,metalness:.87,roughness:.28});
  const parts=new Map();
  function block(mat,w,h,d,x,y,z,r=.002) {
    const geo=new RoundedBoxGeometry(w,h,d,2,r).translate(x,y,z);
    if(!parts.has(mat)) parts.set(mat,[]);
    parts.get(mat).push(geo);
  }
  block(polymer,.56,.25,.052,0,0,-.108);
  for(const x of [-.2,.2]) block(metal,.038,.38,.038,x,0,-.066);
  block(polymer,1.07,.44,.037,0,-.115,-.032,.012);
  block(metal,1.457,.829,.019,0,-.003,-.0105,.006);
  block(polymer,1.451,.822,.003,0,-.001,-.001,.001);
  block(trim,1.443,.006,.004,0,-.413,.0005,.001);
  block(polymer,.055,.008,.014,.61,-.420,-.006);
  for(const [mat,geos] of parts) {
    const mesh=new T.Mesh(mergeGeometries(geos),mat);
    mesh.castShadow=mesh.receiveShadow=true;
    tv.add(mesh);
  }
  const status=new T.Mesh(new T.SphereGeometry(.00165,12,8),
    new T.MeshBasicMaterial({color:new T.Color(2,.035,.008)}));
  status.position.set(.622,-.42,.001);
  tv.add(status);

  const screen=mirror(new T.PlaneGeometry(1.439,.80944),'bed');
  screen.position.z=.001;
  const mat=screen.material;
  mat.uniforms.picture={value:painting};
  mat.uniforms.power={value:0};
  mat.vertexShader=`
    uniform mat4 textureMatrix;
    varying vec4 projected;
    varying vec2 panelUV;
    varying vec3 eye;
    void main(){
      projected=textureMatrix*vec4(position,1.);
      eye=cameraPosition-(modelMatrix*vec4(position,1.)).xyz;
      panelUV=uv;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`;
  mat.fragmentShader=`
    uniform sampler2D tDiffuse, picture;
    uniform float power;
    varying vec4 projected;
    varying vec2 panelUV;
    varying vec3 eye;
    void main(){
      float grazing=1.-abs(normalize(eye).x);
      float reflection=.043+.40*pow(grazing,4.);
      vec3 room=texture2DProj(tDiffuse,projected).rgb;
      vec3 glass=vec3(.008,.010,.013)+room*reflection*vec3(.90,.96,1.);
      vec2 edge=min(panelUV,1.-panelUV);
      float falloff=.89+.11*smoothstep(0.,.034,min(edge.x,edge.y));
      vec3 lcd=texture2D(picture,panelUV).rgb*1.24*falloff;
      gl_FragColor=vec4(glass+lcd*power,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  tv.add(screen);
  return {
    screen,
    get on(){return mat.uniforms.power.value===1;},
    toggle(){
      mat.uniforms.power.value=this.on?0:1;
      status.visible=!this.on;
    }
  };
}
