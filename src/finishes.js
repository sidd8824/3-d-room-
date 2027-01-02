import {loader} from './textureLoader.js';
import * as T from 'three';
import {
  upgradeMasterSuiteMaterials,
  upgradeMarbleFloorMaterial,
  createTerryClothMaterial,
  createTurnedWalnutMaterial,
  orientTurnedWoodLatheUVs,
  projectTimberFinish,
  projectStoneSlabUVs,
} from './masterMaterials.js';
// The Met, Birds and Flowers of the Four Seasons, Japan, late 16th century.
// Open Access (CC0), DP284317, cropped and colour graded. https://www.metmuseum.org/art/collection/search/44523
import cranes from './textures/daylight/cranes.jpg';
import landscape from './textures/daylight/ranges.jpg';
import color from './textures/daylight/plaster-color.jpg';
import normal from './textures/daylight/plaster-normal.jpg';
import roughness from './textures/daylight/plaster-rough.jpg';

const [painting,screenArt,map,normalMap,roughnessMap] = await Promise.all(
  [landscape,cranes,color,normal,roughness].map(url=>loader.loadAsync(url)));
screenArt.colorSpace = painting.colorSpace = map.colorSpace = T.SRGBColorSpace;
screenArt.anisotropy = painting.anisotropy = 8;
for (const tex of [map,normalMap,roughnessMap]) {
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.anisotropy = 8;
}
export {
  painting,
  upgradeMasterSuiteMaterials,
  upgradeMarbleFloorMaterial,
  createTerryClothMaterial,
  createTurnedWalnutMaterial,
  projectTimberFinish,
  projectStoneSlabUVs,
};
export const plaster = {map,normalMap,roughnessMap};

// Project continuous plaster or stone across adjacent wall segments, or orient
// millwork timber grain along each member's dominant structural axis at realistic veneer scale.
export function projectFinish(mesh, size, verticalGrain=false) {
  if (verticalGrain) {
    projectTimberFinish(mesh, size);
    return;
  }
  const {position:p, normal:n, uv} = mesh.geometry.attributes;
  for(let i=0;i<p.count;i++) {
    const x = p.getX(i)+mesh.position.x, y = p.getY(i)+mesh.position.y, z = p.getZ(i)+mesh.position.z;
    const u = Math.abs(n.getX(i))>.5 ? z : x;
    const v = Math.abs(n.getY(i))>.5 ? z : y;
    uv.setXY(i,u/size,v/size);
  }
  uv.needsUpdate = true;
}

export function detailWalls(suite, ceiling, walnut, mats, box) {
  // Apply Master Suite wood, marble, upholstery, physical roughness & UV-scale upgrades first
  // so subsequent architectural trim & static draw-call batching share identical material references.
  upgradeMasterSuiteMaterials(mats, { suite, ceiling, walnut });

  const {brushedBrassMat:gold, warmTaupeTrimMat:trim, darkWalnutMat:wood,
    warmCoveGlow:light, wallPlasterMat:plaster, darkBronzeFrame:bronze} = mats;
  // Frames in wall-local coordinates. Butt joints end at the rail, with no
  // overlapping front faces even when viewed nearly parallel to the wall.
  function frame(parent,west,c,y,face,w,h,t,d,mat) {
    function bar(u,v,a,b) {
      if (west) box(parent,d,b,a,mat,face,v,u,false);
      else box(parent,a,b,d,mat,u,v,face,false);
    }
    for (const sign of [-1,1]) {
      bar(c,y+sign*(h-t)/2,w,t);
      bar(c+sign*(w-t)/2,y,t,h-2*t);
    }
  }
  // Stepped plaster reveal, champagne fillet and a single linen artwork.
  frame(suite,false,2.9,1.55,6.084,2.67,2.61,.054,.034,trim);
  frame(suite,false,2.9,1.55,6.067,2.61,2.55,.019,.018,plaster);
  frame(suite,false,2.9,1.55,6.089,2.44,2.38,.009,.023,gold);
  box(suite,1.98,1.17,.046,wood,2.9,1.57,6.074);
  frame(suite,false,2.9,1.57,6.049,1.96,1.15,.016,.026,gold);
  // Extend the print just under the inner lip, leaving no exposed backing.
  const printW=1.936, printH=1.124;
  const art = new T.Mesh(new T.PlaneGeometry(printW,printH),
    new T.MeshPhysicalMaterial({
      map:screenArt,roughness:.88,metalness:0,envMapIntensity:.24,
      sheen:.18,sheenRoughness:.72,sheenColor:new T.Color(0xfff4df),
      normalMap,normalScale:new T.Vector2(.07,.07),
    }));
  art.name='Birds and Flowers of the Four Seasons';
  art.position.set(2.9,1.57,6.039);
  art.rotation.y=Math.PI;
  suite.add(art);
  box(suite,.84,.032,.046,gold,2.9,2.27,5.962);
  box(suite,.804,.008,.029,light,2.9,2.25,5.962,false);
  for(const x of [2.63,3.17]) box(suite,.018,.016,.13,gold,x,2.27,6.033);
  // Dresser and vanity recesses.
  frame(walnut,true,2.26,1.63,.042,2.02,2.73,.039,.026,trim);
  frame(walnut,true,2.26,1.63,.046,1.92,2.63,.009,.012,gold);
  frame(walnut,true,5.05,1.57,.012,1.41,2.61,.042,.026,trim);
  frame(walnut,true,5.05,1.57,.01,1.27,2.47,.009,.018,gold);
  // Dressing-room vanity surround, passage jambs and recessed pelmets.
  frame(suite,false,5.32,1.49,3.574,1.07,2.76,.034,.037,trim);
  for(const x of [5.982,6.838]) {
    box(suite,.052,2.355,.252,wood,x,1.1775,3.46);
    box(suite,.012,2.355,.012,gold,x,1.1775,3.591,false);
  }
  box(ceiling,3.02,.16,.59,wood,6.27,3.005,5.79,false);
  box(ceiling,2.99,.018,.026,light,6.27,2.93,5.485,false);
  box(ceiling,.59,.16,1.92,wood,8.065,3.005,4.53,false);
  box(ceiling,.026,.018,1.88,light,7.755,2.93,4.54,false);
  // Stone slab joints, shower perimeter channels and a floating bath shelf.
  for(const x of [4.86,6.66,6.825,7.239,8.03]) box(suite,.006,3.06,.005,trim,x,1.53,.037,false);
  for(const z of [1.38,2.05,3.21]) box(suite,.005,3.07,.006,trim,4.737,1.535,z,false);
  // Two folded spa towels on a wall-mounted rail with plush looped cotton terry pile.
  for(const z of [1.41,2.03]) box(suite,.104,.028,.028,gold,4.787,1.29,z);
  box(suite,.024,.024,.648,gold,4.838,1.29,1.72);
  for(const [z,len,tint] of [[1.58,.523,0xe6d5bd],[1.863,.431,0xfff8ec]]){
    const terry=createTerryClothMaterial(mats.drapeCurtainMat, tint);
    const cloth=new T.PlaneGeometry(1,1,32,48);
    const {position,uv}=cloth.attributes;
    const shade=[];
    for(let i=0;i<position.count;i++){
      const u=position.getX(i),v=.5-position.getY(i);
      const t=T.MathUtils.clamp((v-.38)/.16,0,1)*Math.PI;
      const hang=Math.max(0,.38-v,v-.54)*len/.46;
      const pleat=Math.sin(22*u+v)+.42*Math.cos(35*u-3*v);
      position.setXYZ(i,4.838-.026*Math.cos(t)+hang*.022*pleat,
        1.29+.026*Math.sin(t)-hang+.009*hang*pleat,z+u*(.245+.036*hang));
      uv.setXY(i,u*.58,v*1.9);
      const band=(v>.87&&v<.92)||(v>.94&&v<.96);
      const c=(band?.68:1)*(.92+.06*pleat);
      shade.push(c,c,c);
    }
    cloth.setAttribute('color',new T.Float32BufferAttribute(shade,3));
    cloth.computeVertexNormals();
    suite.add(new T.Mesh(cloth,terry));
  }
  for(const y of [.054,2.372]) {
    box(suite,.032,.028,1.368,gold,6.85,y,.718);
    box(suite,.794,.028,.032,gold,7.265,y,1.42);
  }
  box(suite,.028,2.346,.033,gold,7.676,1.213,1.42);
  box(suite,.026,.42,.038,gold,7.58,1.15,1.48);
  for(const y of [.96,1.34]) box(suite,.018,.018,.065,gold,7.58,y,1.45);
  // Grouped turned-walnut, ceramic and dark-bronze apothecary bottles with brass collars and caps.
  const turnedWood = createTurnedWalnutMaterial(wood);
  let bottleIdx = 0;
  for (const [x,y,z,h,body] of [[5.12,1.053,.176,.19,turnedWood],[5.23,1.053,.185,.15,mats.ceramicWhite],
    [5.33,1.053,.174,.12,bronze],[7.83,1.64,.11,.21,turnedWood],[7.94,1.64,.11,.17,mats.ceramicWhite],[8.16,.886,2.99,.17,turnedWood],[8.05,.886,3.05,.12,mats.ceramicWhite]]) {
    const profile=[[0,0],[.033,0],[.038,.003],[.039,.009],[.039,h-.018],
      [.037,h-.011],[.03,h-.005],[.017,h],[.015,h+.01],[0,h+.01]];
    const latheGeo = new T.LatheGeometry(profile.map(([r,v])=>new T.Vector2(r,v)),32);
    if (body === turnedWood) orientTurnedWoodLatheUVs(latheGeo, h, 0.039, ++bottleIdx);
    const bottle=new T.Mesh(latheGeo,body);
    bottle.position.set(x,y,z);
    suite.add(bottle);
    for(const [r,height,offset,finish] of [[.017,.017,h,gold],[.021,.02,h+.017,bronze],
      [.0395,.003,h*.24,gold],[.0395,.002,h*.69,gold]]) {
      const m=new T.Mesh(new T.CylinderGeometry(r,r,height,32),finish);
      m.position.set(x,y+offset+height/2,z);
      suite.add(m);
    }
  }
}

// Revolve a continuous section from the foot, over the lip and into the bowl.
export function vessel(parent, mats, width, depth, height, bottom, thickness) {
  if (mats.ceramicWhite?.isMeshPhysicalMaterial) {
    mats.ceramicWhite.metalness = 0.0;
    mats.ceramicWhite.ior = 1.52;
    mats.ceramicWhite.roughness = 0.13;
    mats.ceramicWhite.clearcoat = 0.92;
    mats.ceramicWhite.clearcoatRoughness = 0.065;
  }
  const profile = [[.001,0],[.73,0],[.77,.008],[.8,.03],[.835,.085],[.934,.56],
    [.991,.91],[1,.965],[.998,.986],[.99,.998],[.975,1],[.952,.993],[.944,.97],
    [.93,.91],[.83,.56],[.738,.17],[.704,.113],[.65,.075],[.56,.055],[.36,.045],[.001,.035]];
  const points = profile.map(([r,y],i)=>new T.Vector2(r,
    i<11 ? y*height : thickness+y*(height-thickness)));
  const bowl = new T.Mesh(new T.LatheGeometry(points,96),mats.ceramicWhite);
  bowl.position.y=bottom;
  bowl.scale.set(width,1,depth);
  bowl.castShadow=bowl.receiveShadow=true;
  parent.add(bowl);
  const plug=new T.Mesh(new T.CylinderGeometry(.038,.039,.007,36),mats.brushedBrassMat);
  plug.position.y=bottom+thickness+.038*(height-thickness)+.003;
  parent.add(plug);
}

// Soft local occlusion under the fixtures and along the recessed cabinet feet,
// paired with isotropic 1.48m Calacatta marble slab scale & physical stone clearcoat.
export function groundFixtures(floor, isBath) {
  const canvas=document.createElement('canvas');
  canvas.width=512;
  canvas.height=448;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff';
  ctx.fillRect(0,0,512,448);
  const {width,depth}=floor.geometry.parameters;
  ctx.scale(512/width,448/depth);
  ctx.translate(width/2-floor.position.x,depth/2-floor.position.z);
  ctx.fillStyle='#181818';
  function shade(blur,opacity) {
    ctx.filter='blur('+blur+'px)';
    ctx.globalAlpha=opacity;
    if(isBath) {
      ctx.beginPath();
      ctx.ellipse(5.76,.72,.69,.35,0,0,Math.PI*2);
      ctx.fill();
      ctx.fillRect(7.12,2.79,1.2,.61);
      ctx.fillRect(4.69,2.49,.53,.34);
      ctx.fillRect(6.81,0,.08,1.46);
      ctx.fillRect(6.85,1.38,1.5,.08);
    } else {
      ctx.fillRect(4.77,5.49,3.6,.65);
      ctx.fillRect(7.78,3.59,.65,1.95);
      ctx.fillRect(4.74,3.58,.56,.34);
      ctx.fillRect(5.30,4.13,.48,.32);
    }
  }
  shade(18,.65);
  shade(4,.77);
  floor.material=floor.material.clone();
  floor.material.aoMap=new T.CanvasTexture(canvas);
  upgradeMarbleFloorMaterial(floor, isBath);
}
