import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Each cabinet's local +Z points into the aisle. Only hinges and runners move.
export function buildWardrobes(parent, mats, textile, safeModel) {
  const root = new THREE.Group();
  parent.add(root);
  const cases = [], clothes = [];
  let selected = null, filled = true;
  const wood = mats.wardrobeWoodMat, gold = mats.brushedBrassMat;
  const lining = mats.darkWalnutMat.clone();
  lining.emissive.setHex(0x462916);
  const linen = [0xdac4a4,0x64706d,0x433836,0xab7251,0xeee4d4,0x374453].map(color =>
    new THREE.MeshStandardMaterial({color,roughness:.95,side:THREE.DoubleSide,
      map:textile?.map ?? null, normalMap:textile?.normalMap ?? null,
      normalScale:new THREE.Vector2(.4,.4)}));
  const glass = mats.tintedWardrobeGlass.clone();
  glass.onBeforeCompile=mats.tintedWardrobeGlass.onBeforeCompile;
  glass.opacity = .28;
  glass.envMapIntensity = .36;
  glass.roughness = .32;
  glass.clearcoat = .12;
  glass.clearcoatRoughness = .33;
  glass.depthWrite = false;
  const unit = new THREE.BoxGeometry();
  function group(owner,x=0,y=0,z=0) {
    const node = new THREE.Group();
    node.position.set(x,y,z);
    owner.add(node);
    return node;
  }
  function piece(owner,geo,material,x,y,z) {
    const mesh = new THREE.Mesh(geo,material);
    mesh.position.set(x,y,z);
    owner.add(mesh);
    return mesh;
  }
  function box(owner,material,x,y,z,w,h,d) {
    const mesh = piece(owner,unit,material,x,y,z);
    mesh.scale.set(w,h,d);
    return mesh;
  }
  // One draw per finish per rigid assembly, independent of shelf or garment count.
  function batch(owner) {
    const parts = new Map();
    for(const mesh of [...owner.children]) {
      if(!mesh.isMesh) continue;
      mesh.updateMatrix();
      const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      // Cut the leaves from continuous veneer sheets at the scale of the cabinet.
      // Rotate the grain up the doors and keep the drawers horizontal.
      if(mesh.material===wood || mesh.material===lining) {
        const {uv,position,normal}=geo.attributes;
        const upright=mesh.scale.y>.5;
        const seed=owner.userData.sheet || 0;
        for(let i=0;i<uv.count;i++){
          const u=(Math.abs(normal.getX(i))>.5?position.getZ(i)*mesh.scale.z+mesh.position.z:
            position.getX(i)*mesh.scale.x+mesh.position.x);
          const v=position.getY(i)*mesh.scale.y+mesh.position.y;
          uv.setXY(i,(upright?v:u)/2.95+seed*.077,(upright?-u:v)/1.24+seed*.27);
        }
      }
      if(!parts.has(mesh.material)) parts.set(mesh.material,[]);
      parts.get(mesh.material).push(geo.applyMatrix4(mesh.matrix));
      owner.remove(mesh);
    }
    for(const [material,items] of parts) {
      const mesh=piece(owner,mergeGeometries(items),material,0,0,0);
      mesh.receiveShadow = true;
    }
  }
  function clothing(owner) {
    const node=group(owner);
    clothes.push(node);
    return node;
  }
  function stack(owner,x,base,n,seed) {
    for(let i=0;i<n;i++) {
      const folded=piece(owner,new RoundedBoxGeometry(.235,.061,.33,2,.026),
        linen[(seed+i)%linen.length],x+.005*Math.sin(i),base+.03+i*.06,-.235);
      const ridge=piece(owner,new RoundedBoxGeometry(.21,.012,.045,1,.005),
        folded.material,folded.position.x,base+.042+i*.06,-.087);
      ridge.rotation.y=.048*Math.sin(i+seed);
      folded.rotation.y=.048*Math.sin(i+seed);
    }
  }
  function hangingClothes(owner,width,seed,longHang) {
    const railY=longHang?2.56:2.18;
    const neck=railY-.077;
    const rail=piece(owner,new THREE.CylinderGeometry(.013,.013,width-.03,14),gold,0,railY,-.264);
    rail.rotation.z=Math.PI/2;
    const contents=clothing(owner);
    if(longHang) contents.name='Long garments';
    const count=longHang?5:6;
    for(let i=0;i<count;i++) {
      const x=longHang?(i-2)*.166:width*(i-2.75)*.125;
      const hook=new THREE.CatmullRomCurve3([[0,-.084],[0,-.036],[.019,-.006],[0,.019],[-.021,-.004]]
        .map(([z,y])=>new THREE.Vector3(0,y,z)));
      piece(contents,new THREE.TubeGeometry(hook,12,.003,5,false),gold,x,railY,-.264);
      const length=longHang?[1.52,1.42,1.57,1.46,1.54][i]:.78+.12*Math.sin(i*4+seed);
      // Taper the shoulder and let the hem flare with soft vertical pleats.
      const cloth=linen[(i+seed)%6];
      const fabric=new THREE.PlaneGeometry(1,1,longHang?56:24,longHang?44:18);
      const p=fabric.attributes.position;
      for(let j=0;j<p.count;j++) {
        const a=(p.getX(j)+.5)*Math.PI*2, v=.5-p.getY(j);
        const shoulder=Math.min(1,.22+v*(longHang?11:5.2));
        const flare=longHang?Math.pow(Math.max(0,(v-.24)/.76),.72):0;
        const waist=longHang?Math.exp(-(((v-.24)/.072)**2)):0;
        const ripple=(Math.sin(7*a+.75*v+i)*.008+.004*Math.cos(12*a+2*v+seed))*(.24+v);
        fabric.attributes.uv.setXY(j,a*.31,v*length*2);
        p.setXYZ(j,(.025+.012*v+ripple+.024*flare-.006*waist)*Math.cos(a),-length*v+.012*v*Math.sin(4*a+i),
          (.19+.025*v+ripple+.013*flare-.049*waist)*Math.sin(a)*shoulder);
      }
      fabric.computeVertexNormals();
      piece(contents,fabric,cloth,x,neck,-.264);
      // Follow the folded cloth around the hem with two thin zari borders.
      if(longHang && i%2===0) {
        for(const row of [41,43]){
          const points=[];
          for(let k=0;k<56;k++) points.push(new THREE.Vector3().fromBufferAttribute(p,row*57+k));
          const border=new THREE.CatmullRomCurve3(points,true);
          piece(contents,new THREE.TubeGeometry(border,84,row===41 ? .003 : .007,6,true),gold,x,neck,-.264);
        }
      }
      // Open neck band and hanging sleeves, with a second band at each cuff.
      const collar=piece(contents,new THREE.CylinderGeometry(.042,.054,.042,18,1,true),cloth,x,neck-.01,-.264);
      collar.scale.x=.57;
      for(const side of [-1,1]){
        const drop=longHang?(i%2===0 ? .28 : .56):length*(i%3===1?.36:.76);
        const sleeve=new THREE.CylinderGeometry(.056,.037,drop,12,8,true);
        const pos=sleeve.attributes.position;
        for(let k=0;k<pos.count;k++){
          const t=.5-pos.getY(k)/drop;
          const fold=.004*Math.sin(27*t+i)*t;
          pos.setXYZ(k,pos.getX(k)*.52+fold,pos.getY(k),pos.getZ(k)+side*.056*t);
        }
        sleeve.computeVertexNormals();
        piece(contents,sleeve,cloth,x,neck-.08-drop/2,-.264+side*.145);
        const cuff=piece(contents,new THREE.CylinderGeometry(.039,.039,.032,12),cloth,x,neck-.08-drop,-.264+side*.201);
        cuff.scale.x=.57;
      }
    }
    batch(contents);
  }
  // Stand each case on its wheels with the narrow, handled edge facing the aisle.
  const luggageShelf=.99, linenShelf=1.78;
  function luggage(inside) {
    const trim=new THREE.MeshStandardMaterial({color:0x302923,roughness:.52});
    // Outside measurements in metres include the ribs, handles and wheels.
    function suitcase(x,base,width,height,depth,color) {
      const w=width-.010,h=height-.088,d=depth-.0335;
      const node=clothing(inside);
      node.name='Suitcase';
      node.position.set(x,base,-.045-d/2);
      const shell=new THREE.MeshStandardMaterial({color,metalness:.29,roughness:.38});
      const rounded=(mat,x,y,z,a,b,c,r)=>piece(node,new RoundedBoxGeometry(a,b,c,2,r),mat,x,y,z);
      const mid=.065+h/2;
      for(const side of [-1,1]) {
        rounded(shell,side*w/4,mid,0,w/2-.004,h,d,.038);
        for(let i=-3;i<=3;i++)
          rounded(shell,side*(w/2-.002),mid,i*d*.114,.014,h-.095,.021,.007);
        for(const end of [-1,1]) {
          const axle=side*(w/2-.043),z=end*(d/2-.05);
          rounded(trim,axle,.059,z,.04,.046,.046,.01);
          piece(node,new THREE.CylinderGeometry(.032,.032,.035,16),trim,axle,.032,z).rotation.z=Math.PI/2;
          if(side===1) rounded(gold,-.047,mid+end*.083,d/2+.004,.032,.026,.022,.005);
        }
      }
      rounded(trim,0,mid,0,.038,h-.006,d-.006,.018);
      rounded(trim,-.047,mid,d/2+.022,.024,.176,.023,.01);
      rounded(trim,0,h+.076,0,.034,.024,.17,.01);
      rounded(gold,0,mid+h*.31,d/2,.056,.021,.006,.003);
      for(const side of [-1,1]) rounded(gold,side*.01,mid-.14,d/2,.009,.044,.008,.003);
      batch(node);
    }
    // Large, medium and cabin envelopes based on Away Classic exterior sizes.
    const large=[.318,.737,.521], medium=[.275,.661,.470], cabin=[.232,.559,.366];
    const upper=luggageShelf+.012;
    suitcase(-.365,.138,...large,0x39515a);
    suitcase(.044,.138,...medium,0xd3b28c);
    suitcase(.399,.138,...cabin,0x793e30);
    suitcase(-.366,upper,...medium,0x725744);
    suitcase(.014,upper,...cabin,0x354356);
    suitcase(.379,upper,...cabin,0xcab99c);
  }
  // Built-in matte charcoal steel villa safe filling the full lower compartment.
  // Uses the Blender-modeled GLB when available; falls back to lightweight geometry for Node tests.
  function buildSafe(inside) {
    const safeGroup=group(inside,0,.138,-.055);
    safeGroup.name='Safe';
    safeGroup.userData.safe=true;
    if(safeModel) {
      const clone=safeModel.clone(true);
      clone.traverse(o=>{
        if(o.isMesh){o.receiveShadow=true;o.castShadow=false;}
      });
      const body=clone.getObjectByName('SafeBody');
      const doorPivot=clone.getObjectByName('SafeDoor');
      const items=clone.getObjectByName('SafeItems');
      if(body) safeGroup.add(body);
      if(doorPivot) {
        doorPivot.userData.safe=true;
        safeGroup.add(doorPivot);
      }
      if(items) {
        safeGroup.add(items);
        clothes.push(items);
      }
      return {group:safeGroup,door:doorPivot,amount:0,open:false};
    }
    const sw=.84, sh=.635, sd=.47, t=.034;
    const steel=new THREE.MeshStandardMaterial({color:0x2b2f36,metalness:.66,roughness:.38});
    const baseY=.012;
    box(safeGroup,steel,0,baseY+sh/2,-sd/2,sw,sh,sd);
    const doorPivot=group(safeGroup,sw/2-t/2,baseY,.002);
    doorPivot.userData.safe=true;
    box(doorPivot,steel,-(sw/2-t/2),sh/2,-.016,sw-2*t,sh-2*t,.032);
    return {group:safeGroup,door:doorPivot,amount:0,open:false};
  }
  function cabinet(x,z,width,angle,index) {
    const body=group(root,x,0,z);
    body.rotation.y=angle;
    body.userData.sheet=index;
    const inside=group(body);
    const glazed=index===2 || index===3;
    inside.visible=glazed;
    const luggageBay=index===1;
    const safeBay=index===5;
    const longHang=safeBay || index===6;
    const bay={body,inside,glazed,width,luggageBay,safeBay,longHang,safe:null,doors:[],drawers:[],amount:0,drawer:null,index};
    body.userData.bayIndex=cases.length;
    cases.push(bay);
    const shelf=y=>box(inside,lining,0,y,-.277,width-.035,.024,.524);
    box(body,lining,0,1.46,-.554,width,2.92,.022);
    for(const side of [-1,1]) box(body,wood,side*(width/2-.01),1.46,-.273,.02,2.92,.546);
    box(body,wood,0,.058,-.28,width,.116,.52);
    shelf(.126); shelf(2.90);
    if(!longHang) shelf(2.35);
    for(const y of longHang?[2.865]:[2.32,2.865]) box(body,mats.warmCoveGlow,0,y,-.055,width-.055,.012,.012);
    // Recessed warm diffusers behind the door rails, clear of the runners.
    for(const side of [-1,1]) {
      const x=side*(width/2-.028);
      const extension=longHang ? .54 : 0;
      box(inside,gold,x,1.58+extension/2,-.084,.016,1.49+extension,.014);
      box(inside,mats.warmCoveGlow,x,1.58+extension/2,-.075,.009,1.47+extension,.005);
    }
    const contents=clothing(inside);
    if(!longHang) stack(contents,-.12,2.363,3,index);
    if(luggageBay) {
      // No centre stile or front lip to obstruct rolling cases out of the bay.
      for(const y of [luggageShelf,linenShelf]) {
        shelf(y);
        box(inside,gold,0,y,-.014,width-.044,.006,.002);
        box(inside,mats.warmCoveGlow,0,y-.017,-.054,width-.10,.01,.012);
      }
      luggage(inside);
      stack(contents,-.21,linenShelf+.012,4,index);
      stack(contents,.12,linenShelf+.012,3,index+1);
    } else if(index===3) {
      for(const y of [1.18,1.56,1.94]) shelf(y);
      stack(contents,.1,1.192,4,index);
      stack(contents,-.1,1.572,3,index+1);
    } else hangingClothes(inside,width,index,longHang);
    if(!luggageBay) shelf(.815);
    if(safeBay) {
      box(inside,gold,0,.815,-.014,width-.044,.006,.002);
      box(inside,mats.warmCoveGlow,0,.798,-.065,width-.10,.01,.012);
    }
    batch(contents);
    batch(body);
    batch(inside);
    if(safeBay) bay.safe=buildSafe(inside);
    for(let n=0;n<(luggageBay||safeBay?0:3);n++) {
      const runner=group(inside,0,.151+n*.217,0);
      runner.userData.drawerIndex=n;
      const drawer={runner,amount:0};
      bay.drawers.push(drawer);
      box(runner,wood,0,.105,-.047,width-.057,.207,.026);
      box(runner,gold,0,.115,-.026,.164,.016,.021);
      box(runner,lining,0,.018,-.284,width-.078,.022,.45);
      box(runner,lining,0,.091,-.507,width-.078,.154,.018);
      for(const s of [-1,1]) box(runner,lining,s*(width/2-.046),.09,-.281,.016,.15,.44);
      if(n===2) {
        const folded=clothing(runner);
        stack(folded,-.082,.029,2,index);
        batch(folded);
      }
      batch(runner);
    }
    for(const side of [-1,1]) {
      const hinge=group(body,side*(width/2-.013),0,.014);
      hinge.userData.door=true;
      hinge.userData.sheet=index+side*.39;
      const w=width/2-.016, mid=-side*w/2;

      box(hinge,glazed?glass:wood,mid,1.503,0,w,2.79,.024);
      if(!glazed) {
        // A shallow fielded panel gives the solid doors a recessed border.
        piece(hinge,new RoundedBoxGeometry(w-.072,2.686,.016,2,.006),
          wood,mid,1.503,.019);
      }
      for(const edge of [-1,1]) {
        box(hinge,gold,mid+edge*(w/2-.006),1.503,.014,.012,2.79,.01);
        box(hinge,gold,mid,1.503+edge*1.388,.014,w-.024,.014,.01);
      }
      piece(hinge,new RoundedBoxGeometry(.021,.79,.025,2,.006),gold,-side*(w-.034),1.30,.048);
      for(const y of [.94,1.66]) box(hinge,gold,-side*(w-.034),y,.023,.017,.018,.036);
      batch(hinge);
      bay.doors.push({hinge,side});
    }
  }
  // Leave a closed corner behind the perpendicular runs.
  // Keep the original bay numbers on the remaining doors. Bays 1–2 share a single carcass.
  cabinet(5.37,5.50,1.20,Math.PI,1);
  for(let i=2;i<5;i++) cabinet(5.07+i*.60,5.50,.60,Math.PI,i);
  for(let i=0;i<2;i++) cabinet(7.78,4.0665+i*.939,.939,-Math.PI/2,i+5);
  box(root,wood,8.066,1.46,5.787,.578,2.92,.574);
  batch(root);

  function select(bay) {
    if(selected) {
      selected.drawer=null;
      if(selected.safe) selected.safe.open=false;
    }
    selected=bay;
  }
  function hit(raycaster) {
    const p=raycaster.ray.origin;
    if(p.x<4.28 || p.z<3.52 || p.y>2.98) return null;
    const hit=raycaster.intersectObject(root,true).find(({object})=>{
      for(let node=object;node;node=node.parent) if(!node.visible)return false;
      return true;
    });
    if(!hit || hit.distance>3.65) return null;
    let obj=hit.object, drawer, door=false, safe=false;
    while(obj && obj.userData.bayIndex===undefined) {
      drawer ??= obj.userData.drawerIndex;
      door ||= obj.userData.door;
      safe ||= obj.userData.safe;
      obj=obj.parent;
    }
    if(!obj) return null;
    const bay=cases[obj.userData.bayIndex];
    if(bay===selected && !door && safe && bay.safe && bay.amount===1)
      return {label:bay.safe.open?'Close safe':'Open safe',run:()=>toggleSafe()};
    if(bay===selected && !door && drawer!==undefined && bay.amount===1)
      return {label:bay.drawer===drawer?'Close drawer':'Open drawer',run:()=>toggleDrawer(drawer)};
    if(bay===selected && !door && bay.drawer!==null)
      return {label:'Close drawer',run:()=>{bay.drawer=null}};
    return {label:bay===selected?'Close wardrobe':bay.luggageBay?'Open luggage cabinet':bay.safeBay?'Open safe wardrobe':'Open wardrobe',run:()=>select(bay===selected?null:bay)};
  }
  function toggleDrawer(n) {
    if(selected?.drawers[n]) selected.drawer=selected.drawer===n?null:n;
  }
  function toggleSafe() {
    if(selected?.safe) selected.safe.open=!selected.safe.open;
  }
  function update(dt) {
    let changed=false;
    const approach=(item,open,duration)=>{
      const prev=item.amount;
      item.amount=THREE.MathUtils.clamp(prev+(open?1:-1)*dt/duration,0,1);
      if(prev!==item.amount) changed=true;
      return THREE.MathUtils.smoothstep(item.amount,0,1);
    };
    // Retract drawers and close the safe door before swinging either leaf.
    const switching=cases.some(b=>b!==selected && b.amount>0);
    for(const bay of cases) {
      if(bay!==selected && !bay.amount) continue;
      const extended=bay.drawers.some((d,i)=>i!==bay.drawer && d.amount>0);
      for(const [i,d] of bay.drawers.entries()) {
        d.runner.position.z=.397*approach(d,!extended && bay.drawer===i && bay.amount===1,.32);
      }
      if(bay.safe) {
        const angle=approach(bay.safe,bay.safe.open && bay.amount===1,.42);
        bay.safe.door.rotation.y=angle*Math.PI*.49;
      }
      const open=bay.drawers.some(d=>d.amount>0) || (bay.safe?.amount>0) || (bay===selected && !switching);
      const swing=approach(bay,open,.49);
      bay.inside.visible=bay.glazed || swing>0;
      for(const {hinge,side} of bay.doors) hinge.rotation.y=side*swing*Math.PI/2;
    }
    return changed;
  }
  return {hit,update,toggleDrawer,toggleSafe,close:()=>select(null),
    get active(){return selected},get filled(){return filled},
    toggleClothes(){filled=!filled;for(const c of clothes)c.visible=filled}};
}
