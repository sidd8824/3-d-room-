import {mountTelevision} from './television.js';
import {installShellBounce} from './daylight.js';
import {constrain, clearWalk} from './navigation.js';
import {detailWalls, projectFinish, vessel, groundFixtures} from './finishes.js';
import { buildWardrobes } from './wardrobes.js';
import { furnishRoom } from './furniture/roomSet.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { installArchitecture } from './architecture.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { createFurnitureMaterials } from './furniture/materials.js';
import { buildWaveDresserWithMirror } from './furniture/pieces.js';
import { pottedPlant } from './furniture/plant.js';
import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';

export const CEIL_H = 3.25;
export const EYE_H = 1.54;

// Exact CAD Master Suite Coordinates (meters):
// Master Bedroom (14'-9" x 20'-0"): X 0.00..4.50, Z 0.00..6.10
// Spine Wall: X 4.50..4.70 (solid Z 0.00..4.52; open archway to Dress Z 4.52..6.10)
// Master Toilet (12'-1" x 11'-0"): X 4.70..8.38, Z 0.00..3.36
// Toilet/Dress Partition: Z 3.36..3.56 (doorway X 5.95..6.85)
// Walk-In Dress (12'-1" x 8'-3"): X 4.70..8.38, Z 3.56..6.10

const Z_CENTER = 2.26; // Exact centerline of the 4.52m solid East Onyx Wave wall

function addBox(parent, w, h, d, mat, x, y, z, shadow = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  if (shadow) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }
  parent.add(mesh);
  return mesh;
}

function addLocalStrut(parent, x1, y1, z1, x2, y2, z2, r, mat) {
  const p1 = new THREE.Vector3(x1, y1, z1);
  const p2 = new THREE.Vector3(x2, y2, z2);
  const len = p1.distanceTo(p2);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 32), mat);
  m.position.copy(p1).add(p2).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p2.clone().sub(p1).normalize());
  m.castShadow = true;
  parent.add(m);
  return m;
}

export function buildMasterSuite(scene, mats, onMoodBloom) {
  RectAreaLightUniformsLib.init();

  const walkableMeshes = [];
  const ceilingGroup = new THREE.Group();
  scene.add(ceilingGroup);

  const suite = new THREE.Group();
  scene.add(suite);

  // Tracked lighting circuits for live Lighting Studio control
  const circuits = {
    chandelier: { on: true, lights: [], base: [] },
    onyx: { on: true, lights: [], base: [] },
    pendants: { on: true, lights: [], base: [] },
    coves: { on: true, lights: [], base: [] },
    suiteAmbient: { lights: [], base: [] },
  };

  function addCircuitLight(circuitKey, color, intensity, distance, decay, x, y, z, parent = suite) {
    const l = new THREE.PointLight(color, intensity, distance, decay);
    l.position.set(x, y, z);
    parent.add(l);
    circuits[circuitKey].lights.push(l);
    circuits[circuitKey].base.push(intensity);
    return l;
  }

  function addAreaLight(circuitKey, color, intensity, w, h, x, y, z, lookAtVec, parent = suite) {
    const l = new THREE.RectAreaLight(color, intensity, w, h);
    l.position.set(x, y, z);
    l.lookAt(lookAtVec);
    parent.add(l);
    if (circuitKey && circuits[circuitKey]) {
      circuits[circuitKey].lights.push(l);
      circuits[circuitKey].base.push(intensity);
    }
    return l;
  }

  // =========================================================================
  // GLOBAL ARCHITECTURAL LIGHTING RIG (Physically Balanced Daylight + RectAreaLights)
  // =========================================================================
  const hemi = new THREE.HemisphereLight(0xfff4e2, 0x5c4228, 0.34);
  scene.add(hemi);

  const ambient = new THREE.AmbientLight(0xffeed6, 0.06);
  scene.add(ambient);

  // Soft morning sunlight streaming diagonally through North black-framed window
  const sun = new THREE.DirectionalLight(0xffe9c6, 1.5);
  sun.position.set(-1.52, 6.03, -5.74);
  sun.target.position.set(2.56, .99, 2.26);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 5;
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 22;
  sun.shadow.camera.left = -5.5;
  sun.shadow.camera.right = 5.5;
  sun.shadow.camera.top = 5.5;
  sun.shadow.camera.bottom = -5.5;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.015;
  scene.add(sun, sun.target);

  // Physical North Window Daylight Area Light (calibrated so West plaster never clips white!)
  const windowAreaLight = new THREE.RectAreaLight(0xfff5e4, 1.65, 2.8, 2.2);
  windowAreaLight.position.set(2.04, 1.72, 0.06);
  windowAreaLight.lookAt(2.15, 1.35, 3.2);
  suite.add(windowAreaLight);

  // =========================================================================
  // ARCHITECTURAL PLINTH & WALKABLE FLOORS
  // =========================================================================
  addBox(suite, 9.2, 0.24, 6.9, new THREE.MeshStandardMaterial({ color: 0xe3d8ca, roughness: 0.92 }), 4.19, -0.14, 3.05, false);

  // 1. Master Bedroom Floor
  const bedFloor = addBox(suite, 4.52, 0.04, 6.12, mats.bedroomFloorMat, 2.25, -0.02, 3.05);
  bedFloor.userData.walkable = true;
  bedFloor.userData.room = 'bedroom';
  walkableMeshes.push(bedFloor);

  // 2. Walk-In Dressing Floor (Calacatta Cream-Gold Marble)
  const dressFloor = addBox(suite, 3.88, 0.04, 2.54, mats.marbleFloorMat, 6.45, -0.02, 4.83);
  dressFloor.userData.walkable = true;
  dressFloor.userData.room = 'dress';
  walkableMeshes.push(dressFloor);

  // 3. Master Bathroom Floor (Calacatta Cream-Gold Marble)
  const bathFloor = addBox(suite, 3.7, 0.04, 3.56, mats.marbleFloorMat, 6.54, -0.02, 1.78);
  bathFloor.userData.walkable = true;
  bathFloor.userData.room = 'bathroom';
  walkableMeshes.push(bathFloor);
  groundFixtures(bathFloor,true);
  groundFixtures(dressFloor,false);

  // Brushed brass floor inlay threshold strip at Bedroom -> Dress archway
  addBox(suite, 0.06, 0.008, 1.58, mats.brushedBrassMat, 4.55, 0.004, 5.31, false);

  // --- GARDEN VIEW BACKDROPS (hidden in Dollhouse 3D cutaway mode) ---
  const backdropGroup = new THREE.Group();
  const northGarden = new THREE.Mesh(new THREE.PlaneGeometry(18, 10.1), mats.gardenMat);
  northGarden.position.set(2.2, 1.07, -4.65);
  backdropGroup.add(northGarden);
  const eastGarden = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 3.8), mats.gardenMat);
  eastGarden.rotation.y = -Math.PI / 2;
  eastGarden.position.set(10.0, 1.8, 1.95);
  backdropGroup.add(eastGarden);
  suite.add(backdropGroup);

  // =========================================================================
  // STRUCTURAL WALLS (EXACT CAD FOOTPRINT)
  // =========================================================================
  const T = 0.2;

  // WEST OUTER WALL (X = -0.10, Z: 0..6.10)
  addBox(suite, T, CEIL_H, 6.3, mats.wallPlasterMat, -0.1, CEIL_H * 0.5, 3.05);

  // SOUTH OUTER WALL (Z = 6.20, X: 0..8.38) with SW Bedroom Entrance Door (X: 0.28..1.25)
  addBox(suite, 0.4, CEIL_H, T, mats.wallPlasterMat, 0.1, CEIL_H * 0.5, 6.2);
  addBox(suite, 3.295, CEIL_H, T, mats.wallPlasterMat, 2.8525, CEIL_H * 0.5, 6.2);
  addBox(suite, 4.055, CEIL_H, T, mats.wallPlasterMat, 6.5275, CEIL_H * 0.5, 6.2);
  addBox(suite, 0.905, CEIL_H - 2.42, T, mats.wallPlasterMat, 0.7525, 2.42 + (CEIL_H - 2.42) * 0.5, 6.2);

  // South-West Entrance Door (Dark Walnut with vertical brass inlay & architectural lever)
  addBox(suite, 0.97, 2.4, 0.07, mats.darkWalnutMat, 0.77, 1.2, 6.13);
  addBox(suite, 1.08, 0.06, 0.14, mats.darkWalnutMat, 0.77, 2.43, 6.12);
  addBox(suite, 0.06, 2.40, 0.14, mats.darkWalnutMat, 0.26, 1.2, 6.12);
  addBox(suite, 0.06, 2.40, 0.14, mats.darkWalnutMat, 1.28, 1.2, 6.12);
  addBox(suite, 0.018, 2.34, 0.02, mats.brushedBrassMat, 0.52, 1.2, 6.09, false);
  addBox(suite, 0.018, 2.34, 0.02, mats.brushedBrassMat, 1.02, 1.2, 6.09, false);
  // Solid edge lippings, a rebated door leaf and projecting lever hardware.
  for(const x of [.326,1.18]) addBox(suite,.013,2.34,.014,mats.darkBronzeFrame,x,1.20,6.09,false);
  for(const y of [.207,2.193]) addBox(suite,.481,.011,.013,mats.brushedBrassMat,.77,y,6.09,false);
  for(const y of [.914,1.058]) addLocalStrut(suite,1.106,y,6.096,1.106,y,6.072,.034,mats.brushedBrassMat);
  addLocalStrut(suite,1.106,1.058,6.073,1.106,1.058,6.019,.014,mats.brushedBrassMat);
  addLocalStrut(suite,1.118,1.058,6.019,.974,1.058,6.019,.012,mats.brushedBrassMat);
  addBox(suite,.006,.019,.006,mats.darkBronzeFrame,1.106,.914,6.07,false);

  // NORTH OUTER WALL (Z = -0.10, X: 0..8.38) with Large Panoramic Picture Window (X: 0.62..3.46, Y: 0.56..2.84)
  addBox(suite, 0.71, CEIL_H, T, mats.wallPlasterMat, 0.255, CEIL_H * 0.5, -0.1);
  addBox(suite, 2.86, 0.56, T, mats.wallPlasterMat, 2.04, 0.28, -0.1);
  addBox(suite, 2.86, CEIL_H - 2.84, T, mats.wallPlasterMat, 2.04, 2.84 + (CEIL_H - 2.84) * 0.5, -0.1);
  addBox(suite, 5.11, CEIL_H, T, mats.wallPlasterMat, 6.025, CEIL_H * 0.5, -0.1);

  const rug = installArchitecture(suite, ceilingGroup, mats);
  addBox(suite, 2.82, 2.2, 0.016, mats.showerGlassMat, 2.04, 1.7, -0.05, false);

  // EAST OUTER WALL (X = 8.48, Z: 0..6.10) with Bathroom Window (Z: 1.55..2.35, Y: 1.10..2.55)
  addBox(suite, T, CEIL_H, 1.75, mats.wallPlasterMat, 8.48, CEIL_H * 0.5, 0.68);
  addBox(suite, T, 1.1, 0.85, mats.wallPlasterMat, 8.48, 0.55, 1.95);
  addBox(suite, T, CEIL_H - 2.55, 0.85, mats.wallPlasterMat, 8.48, 2.55 + (CEIL_H - 2.55) * 0.5, 1.95);
  addBox(suite, T, CEIL_H, 3.95, mats.wallPlasterMat, 8.48, CEIL_H * 0.5, 4.32);
  // Return the stone into the opening, leaving the daylight aperture clear.
  for(const y of [.55,2.90]) addBox(suite,.03,y<1?1.10:.70,.775,mats.bathWallMat,8.36,y,1.9275);
  for(const z of [1.565,2.335]) addBox(suite,.122,1.45,.043,mats.darkBronzeFrame,8.4,1.825,z);
  for(const y of [1.125,2.525]) addBox(suite,.122,.05,.727,mats.darkBronzeFrame,8.4,y,1.95);
  addBox(suite,.184,.036,.844,mats.marbleFloorMat,8.368,1.092,1.95);
  addBox(suite,.009,.009,.844,mats.brushedBrassMat,8.275,1.08,1.95,false);
  addBox(suite,.012,1.35,.727,mats.showerGlassMat,8.42,1.825,1.95,false);

  // CENTRAL SPINE WALL (X = 4.60, solid Z 0.00..4.52; OPEN WALK-THROUGH ARCHWAY Z 4.52..6.10)
  addBox(suite, T, CEIL_H, 4.52, mats.wallPlasterMat, 4.6, CEIL_H * 0.5, 2.26);
  addBox(suite, T, CEIL_H - 2.52, 1.62, mats.wallPlasterMat, 4.6, 2.52 + (CEIL_H - 2.52) * 0.5, 5.31);
  // Close the reveal between the carved panel and the opening. Carry the
  // walnut through the jamb with narrow brass strips on both arrises.
  addBox(suite,.099,3.235,.048,mats.darkWalnutMat,4.4395,1.6175,4.496);
  addBox(suite,.009,3.23,.006,mats.brushedBrassMat,4.387,1.615,4.505,false);
  addBox(suite,.34,.08,1.58,mats.darkWalnutMat,4.56,2.5,5.31);
  for(const [z,sign] of [[4.549,1],[6.071,-1]]) {
    addBox(suite,.34,2.46,.058,mats.darkWalnutMat,4.56,1.23,z);
    for(const x of [4.395,4.725]){
      addBox(suite,.017,2.46,.008,mats.brushedBrassMat,x,1.23,z+sign*.032,false);
    }
  }
  for(const x of [4.395,4.725]) addBox(suite,.017,.009,1.448,mats.brushedBrassMat,x,2.456,5.31,false);

  // TOILET / DRESS PARTITION WALL (Z = 3.46, X: 4.70..8.38) with Doorway at X: 5.95..6.85
  addBox(suite, 1.28, CEIL_H, T, mats.wallPlasterMat, 5.34, CEIL_H * 0.5, 3.46);
  addBox(suite, 1.56, CEIL_H, T, mats.wallPlasterMat, 7.62, CEIL_H * 0.5, 3.46);
  addBox(suite, 0.86, CEIL_H - 2.38, T, mats.wallPlasterMat, 6.41, 2.38 + (CEIL_H - 2.38) * 0.5, 3.46);
  addBox(suite, .05, 2.34, .81, mats.darkWalnutMat, 6.82, 1.17, 2.925);
  // Anchor the open bathroom door to its jamb and mount the pulls clear of the leaf.
  for(const y of [.25,1.16,2.09])
    addLocalStrut(suite,6.818,y-.056,3.334,6.818,y+.056,3.334,.014,mats.brushedBrassMat);
  for(const side of [-1,1]){
    const x=6.82+side*.075;
    for(const y of [.91,1.2])
      addLocalStrut(suite,6.82+side*.025,y,2.607,x,y,2.607,.008,mats.brushedBrassMat);
    addLocalStrut(suite,x,.87,2.607,x,1.24,2.607,.011,mats.brushedBrassMat);
  }
  addBox(suite, 0.96, 0.05, 0.24, mats.brushedBrassMat, 6.4, 2.38, 3.46);

  // Marble cladding lining all interior Bathroom walls
  addBox(suite, 0.03, CEIL_H, 3.36, mats.bathWallMat, 4.72, CEIL_H * 0.5, 1.68);
  addBox(suite, 3.68, CEIL_H, 0.03, mats.bathWallMat, 6.54, CEIL_H * 0.5, 0.02);
  addBox(suite, 0.03, CEIL_H, 1.54, mats.bathWallMat, 8.36, CEIL_H * 0.5, 0.77);
  addBox(suite, 0.03, CEIL_H, 1.05, mats.bathWallMat, 8.36, CEIL_H * 0.5, 2.84);
  addBox(suite, 1.26, CEIL_H, 0.03, mats.bathWallMat, 5.33, CEIL_H * 0.5, 3.34);
  addBox(suite, 1.54, CEIL_H, 0.03, mats.bathWallMat, 7.61, CEIL_H * 0.5, 3.34);

  // Dark Walnut Skirting Baseboards along Bedroom Walls (N8AO handles true smooth corner occlusion!)
  addBox(suite, 0.025, 0.1, 6.1, mats.darkWalnutMat, 0.012, 0.05, 3.05, false);
  addBox(suite, 3.22, 0.1, 0.025, mats.darkWalnutMat, 2.9, 0.05, 6.088, false);
  addBox(suite, 0.03, 0.1, 4.5, mats.darkWalnutMat, 4.46, 0.05, 2.26, false);

  // =========================================================================
  addAreaLight('onyx', 0xffc385, 0.72, 2.66, 2.95, 4.38, 1.66, Z_CENTER, new THREE.Vector3(1.5, 1.66, Z_CENTER));
  addCircuitLight('onyx', 0xffcf93, 0.38, 5.0, 1.9, 3.98, 1.72, Z_CENTER);
  for (const z of [.56, 3.96]) {
    addCircuitLight('pendants', 0xffc880, .48, 3.6, 2, 4.056, 1.795, z);
  }
  const CH_X = 3.3, CH_Z = Z_CENTER;
  // Replaced redundant 3rd RectAreaLight with balanced central Chandelier PointLight (-33% LTC shader cost per pixel!)
  addCircuitLight('chandelier', 0xffdfb8, 1.55, 10.5, 1.8, CH_X, 2.52, CH_Z, ceilingGroup);

  function addDownlight(x, z, parent = ceilingGroup) {
    const trim = new THREE.Mesh(new THREE.RingGeometry(0.038, 0.056, 20), mats.brushedBrassMat);
    trim.rotation.x = Math.PI / 2;
    trim.position.set(x, CEIL_H - 0.012, z);
    parent.add(trim);
    const baffle = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.03, 32), mats.downlightBaffleMat);
    baffle.position.set(x, CEIL_H - 0.002, z);
    parent.add(baffle);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.028, 16), mats.downlightLensMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(x, CEIL_H - 0.018, z);
    parent.add(lens);
  }

  addCircuitLight('coves', 0xffecd0, 0.85, 6.2, 2.0, 2.25, 2.95, 5.15, ceilingGroup);

  // =========================================================================
  // 5. West wall finishes and dresser
  // =========================================================================
  // Centre the dresser between the west sconces. The back clears all three wall finishes.
  const furniture = createFurnitureMaterials();
  furniture.walnut.roughness=.84;
  furniture.walnut.envMapIntensity=.55;
  const setBounce = furnishRoom(suite, furniture, mats.bedroomFloorMat, rug);
  const dresser = buildWaveDresserWithMirror(furniture);
  dresser.rotation.y = Math.PI / 2;
  dresser.position.set(.37, 0, Z_CENTER);
  const plant = pottedPlant(furniture);
  dresser.add(plant);
  suite.add(dresser);

  // Fit the reflection camera to the visible glass. This keeps the small
  // bedroom mirrors sharp without drawing the whole suite into each texture.
  let reflecting=false;
  function mirror(geometry,room) {
    const bedroom=room==='bed';
    geometry.computeBoundingBox();
    const bounds=geometry.boundingBox;
    const wide=bounds.max.x-bounds.min.x>bounds.max.y-bounds.min.y;
    const panel=new Reflector(geometry,{
      color:0x888684, textureWidth:bedroom?(wide?896:448):896,
      textureHeight:bedroom?(wide?448:896):640, multisample:0, clipBias:.001
    });
    const draw=panel.onBeforeRender.bind(panel);
    const localToClip=new THREE.Matrix4();
    const point=new THREE.Vector4();
    const view=new THREE.PerspectiveCamera();
    const crop=new THREE.Matrix4();
    const target=panel.getRenderTarget();
    // A planar reflection depends on eye position, not gaze direction.
    // Reuse only complete captures. Clipped views, steps and edits redraw.
    const eye=new THREE.Vector3();
    let complete=false, version=-1;
    function fitMirror(cam) {
      complete=false;
      target.scissorTest=false;
      localToClip.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse).multiply(panel.matrixWorld);
      let left=1,right=-1,bottom=1,top=-1;
      for(const corner of [bounds.min,bounds.max]){
        for(const y of [bounds.min.y,bounds.max.y]){
          point.set(corner.x,y,0,1).applyMatrix4(localToClip);
          // A plane crossing the eye needs the full frustum.
          if(point.w<=0) return cam;
          const x=-point.x/point.w, v=point.y/point.w;
          left=Math.min(left,x); right=Math.max(right,x);
          bottom=Math.min(bottom,v); top=Math.max(top,v);
        }
      }
      if(left>=1 || right<=-1 || bottom>=1 || top<=-1) return null;
      complete=left>=-1.5 && right<=1.5 && bottom>=-1.5 && top<=1.5;
      if(!complete) {
        left=Math.max(-1,left); right=Math.min(1,right);
        bottom=Math.max(-1,bottom); top=Math.min(1,top);
      }
      // Reflector reverses horizontal coordinates. Pad the crop for filtering
      // and limit magnification for distant mirrors.
      const w=Math.max(.32,right-left+.025), h=Math.max(.32,top-bottom+.025);
      // At the edge of the screen a sliver of mirror can be only a few
      // pixels across. Skip shading the unused margins, keeping a filter guard.
      const dx=Math.max(0,Math.floor(target.width*(1-(right-left)/w)/2)-3);
      const dy=Math.max(0,Math.floor(target.height*(1-(top-bottom)/h)/2)-3);
      target.scissor.set(dx,dy,target.width-2*dx,target.height-2*dy);
      target.scissorTest=true;
      crop.set(2/w,0,0,-(right+left)/w, 0,2/h,0,-(top+bottom)/h, 0,0,1,0, 0,0,0,1);
      view.matrixWorld.copy(cam.matrixWorld);
      view.far=cam.far;
      view.near=cam.near;
      view.projectionMatrix.multiplyMatrices(crop,cam.projectionMatrix);
      return view;
    }
    panel.onBeforeRender=(renderer,scn,cam)=>{
      if(reflecting || scn.overrideMaterial) return;
      const {x,z}=cam.position;
      if(bedroom ? x>4.95 : x<4.25 || (room==='bath'?z>3.65:z<3.38)) return;
      if(complete && version===scn.userData.reflectionVersion && eye.equals(cam.position)) return;
      const source=bedroom ? fitMirror(cam) : cam;
      if(!source) return;
      reflecting=true;
      const pointer=scn.userData.reticle;
      const visible=pointer.visible;
      pointer.visible=false;
      try {
        draw(renderer,scn,source);
        eye.copy(cam.position);
        version=scn.userData.reflectionVersion;
      } finally {
        pointer.visible=visible;
        reflecting=false;
      }
    };
    return panel;
  }
  const television=mountTelevision(suite,mirror,Z_CENTER);
  const frame = dresser.getObjectByName('mirror');
  const glass = frame.children.find(m => m.material === furniture.mirrorGlass && m.position.z > -.208);
  const reflection=mirror(glass.geometry,'bed');
  reflection.position.copy(glass.position);
  reflection.scale.copy(glass.scale);
  frame.remove(glass);
  frame.add(reflection);
  const vanityFrame=suite.getObjectByName('suiteVanity');
  const face=vanityFrame.getObjectByProperty('material',furniture.mirrorGlass);
  if(face){
    const panel=mirror(face.geometry,'bed');
    panel.position.copy(face.position);
    face.parent.add(panel);
    face.removeFromParent();
  }

  // A soft contact shadow below the recessed plinth.
  const shade = document.createElement('canvas');
  shade.width = 512; shade.height = 192;
  const ctx = shade.getContext('2d');
  ctx.filter = 'blur(17px)';
  ctx.fillStyle = 'rgba(0,0,0,.62)';
  ctx.fillRect(62,40,388,112);
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(2.04,.86),
    new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(shade),transparent:true,depthWrite:false}));
  contact.rotation.x = -Math.PI/2;
  contact.position.y = .003;
  dresser.add(contact);
  const potShade = contact.clone();
  potShade.scale.set(.11,.22,1);
  potShade.position.set(0,.001,0);
  plant.add(potShade);
  const wallShade = contact.clone();
  wallShade.rotation.x=0;
  wallShade.scale.set(1.08,1.04,1);
  wallShade.position.set(0,.35,-.30);
  dresser.add(wallShade);

  const westStyles = {};

  const westWalnut = new THREE.Group();
  // Use a satin finish on narrow reeds so grazing highlights stay continuous.
  const backing=new THREE.MeshStandardMaterial({color:0x321e14,roughness:.94});
  const reed=mats.darkWalnutMat.clone();
  reed.roughnessMap=null;
  reed.roughness=.61;
  reed.normalMap=null;
  reed.envMapIntensity=.36;
  {
    addBox(westWalnut, 0.035, 3.04, 2.22, mats.wallPlasterMat, 0.018, 1.64, Z_CENTER);
    addBox(westWalnut, 0.045, 3.08, 0.02, mats.brushedBrassMat, 0.022, 1.64, 1.14, false);
    addBox(westWalnut, 0.045, 3.08, 0.02, mats.brushedBrassMat, 0.022, 1.64, 3.38, false);
    addBox(westWalnut, 0.03, 3.02, 0.024, mats.warmCoveGlow, 0.029, 1.64, 1.16, false);
    addBox(westWalnut, 0.03, 3.02, 0.024, mats.warmCoveGlow, 0.029, 1.64, 3.36, false);
    for (const [zStart, zEnd] of [[0.46, 1.12], [3.4, 4.06]]) {
      addBox(westWalnut, 0.032, 3.08, zEnd - zStart, backing, 0.016, 1.64, (zStart + zEnd) * 0.5);
      // Cap the exposed ends of both slatted panels at the plaster return.
      for(const z of [zStart-.004,zEnd+.004]){
        addBox(westWalnut,.045,3.08,.008,reed,.0225,1.64,z,false);
        addBox(westWalnut,.006,3.08,.008,mats.brushedBrassMat,.045,1.64,z,false);
      }
      for (let fz = zStart + 0.03; fz <= zEnd - 0.02; fz += 0.033) {
        const flute = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 3.06, 24), reed);
        flute.position.set(0.032, 1.64, fz);
        const uv=flute.geometry.attributes.uv;
        for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getY(i),fz+.085*uv.getX(i));
        westWalnut.add(flute);
      }
      const sz = (zStart + zEnd) * 0.5;
      addBox(westWalnut, 0.04, 0.06, 0.06, mats.brushedBrassMat, 0.055, 1.98, sz, false);
      addBox(westWalnut, 0.04, 0.06, 0.06, mats.brushedBrassMat, 0.055, 1.38, sz, false);
      const sShade = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.54, 24), mats.pendantGlassMat);
      sShade.position.set(0.09, 1.68, sz);
      westWalnut.add(sShade);
      const sTop = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.02, 24), mats.brightGoldBrassMat);
      sTop.position.set(0.09, 1.96, sz);
      westWalnut.add(sTop);
      const sBot = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.02, 24), mats.brightGoldBrassMat);
      sBot.position.set(0.09, 1.4, sz);
      westWalnut.add(sBot);
      const sWash = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.25), mats.pendantHaloMat);
      sWash.rotation.y = Math.PI / 2;
      sWash.position.set(0.052, 1.68, sz);
      westWalnut.add(sWash);
    }
  }
  suite.add(westWalnut);
  westStyles.walnut = westWalnut;

  const westOnyx = new THREE.Group();
  {
    addBox(westOnyx, 0.04, 3.08, 3.4, mats.darkWalnutMat, 0.02, 1.64, Z_CENTER);
    const wOnyxPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 2.55), mats.onyxWaveMat);
    wOnyxPlane.rotation.y = Math.PI / 2;
    wOnyxPlane.position.set(0.045, 1.64, Z_CENTER);
    westOnyx.add(wOnyxPlane);
    addBox(westOnyx, 0.055, 2.555, 0.025, mats.brushedBrassMat, 0.032, 1.64, Z_CENTER - 0.87, false);
    addBox(westOnyx, 0.055, 2.555, 0.025, mats.brushedBrassMat, 0.032, 1.64, Z_CENTER + 0.87, false);
    addBox(westOnyx, 0.055, 0.025, 1.76, mats.brushedBrassMat, 0.032, 2.93, Z_CENTER, false);
    addBox(westOnyx, 0.055, 0.025, 1.76, mats.brushedBrassMat, 0.032, 0.35, Z_CENTER, false);
  }
  westOnyx.visible = false;
  suite.add(westOnyx);
  westStyles.onyx = westOnyx;

  const westBoiserie = new THREE.Group();
  {
    for (const [zMin, zMax] of [[0.55, 1.62], [1.76, 2.86], [3.0, 4.1], [4.32, 5.68]]) {
      const w = zMax - zMin;
      const cz = (zMin + zMax) * 0.5;
      addBox(westBoiserie, 0.026, 0.036, w, mats.warmTaupeTrimMat, 0.013, 2.86, cz, false);
      addBox(westBoiserie, 0.026, 0.036, w, mats.warmTaupeTrimMat, 0.013, 0.28, cz, false);
      addBox(westBoiserie, 0.026, 2.544, 0.036, mats.warmTaupeTrimMat, 0.013, 1.57, zMin, false);
      addBox(westBoiserie, 0.026, 2.544, 0.036, mats.warmTaupeTrimMat, 0.013, 1.57, zMax, false);
      addBox(westBoiserie, 0.02, 0.014, w - 0.16, mats.brushedBrassMat, 0.014, 2.76, cz, false);
      addBox(westBoiserie, 0.02, 0.014, w - 0.16, mats.brushedBrassMat, 0.014, 0.38, cz, false);
      addBox(westBoiserie, 0.02, 2.366, 0.014, mats.brushedBrassMat, 0.014, 1.57, zMin + 0.08, false);
      addBox(westBoiserie, 0.02, 2.366, 0.014, mats.brushedBrassMat, 0.014, 1.57, zMax - 0.08, false);
    }
  }
  westBoiserie.visible = false;
  suite.add(westBoiserie);
  westStyles.boiserie = westBoiserie;

  addCircuitLight('coves', 0xffdfb0, 0.12, 4.6, 1.8, 0.48, 1.72, Z_CENTER);

  // =========================================================================
  // 6. WALK-IN DRESSING ROOM ("DRESS" 12'-1" x 8'-3": X 4.70..8.38, Z 3.56..6.10)
  // =========================================================================
  const wardrobes = buildWardrobes(suite, mats, furniture.upholstery);
  addBox(suite, 0.78, 2.22, 0.04, mats.brushedBrassMat, 5.32, 1.2, 3.58);
  const fullLength=mirror(new THREE.PlaneGeometry(.725,2.165),'dress');
  fullLength.position.set(5.32,1.2,3.604);
  suite.add(fullLength);

  addAreaLight('suiteAmbient',0xffedd8,3.6,2.5,1.25,6.3,3.05,4.58,new THREE.Vector3(6.3,0,4.58));

  // =========================================================================
  // 7. MASTER SPA BATHROOM ("TOILET" 12'-1" x 11'-0": X 4.70..8.38, Z 0.00..3.36)
  // =========================================================================
  const tub = new THREE.Group();
  tub.position.set(5.76, 0, 0.72);
  vessel(tub,mats,.86,.43,.595,.003,.083);
  // Freestanding mixer with a swept neck, aerator, foot and lever.
  const brass=mats.brushedBrassMat;
  const neck=new THREE.CatmullRomCurve3([[0,-.48],[.72,-.48],[.82,-.46],[.858,-.40],[.858,-.31],[.817,-.25],[.785,-.25]]
    .map(([y,z])=>new THREE.Vector3(0,y,z)),false,'centripetal');
  tub.add(new THREE.Mesh(new THREE.TubeGeometry(neck,64,.018,24),brass));
  addLocalStrut(tub,0,0,-.48,0,.024,-.48,.063,brass);
  addLocalStrut(tub,0,.024,-.48,0,.707,-.48,.025,brass);
  addLocalStrut(tub,0,.797,-.25,0,.775,-.25,.021,brass);
  addLocalStrut(tub,0,.776,-.25,0,.774,-.25,.016,mats.darkBronzeFrame);
  addLocalStrut(tub,0,.691,-.48,.056,.691,-.48,.029,brass);
  addLocalStrut(tub,.052,.69,-.48,.052,.78,-.468,.006,brass);
  suite.add(tub);

  addBox(suite, 1.52, 0.04, 0.08, mats.marbleFloorMat, 7.6, 0.02, 1.42);
  addBox(suite, 0.08, 0.04, 1.36, mats.marbleFloorMat, 6.85, 0.02, 0.70);
  addBox(suite, 0.32, 0.004, 0.068, mats.brushedBrassMat, 7.62, 0.002, 0.72, false);
  addBox(suite, .012, 2.32, 1.365, mats.showerGlassMat, 6.85, 1.2, .718, false);
  addBox(suite, 0.82, 2.32, 0.012, mats.showerGlassMat, 7.26, 1.2, 1.42, false);
  addBox(suite, 0.035, 2.346, 0.035, mats.brushedBrassMat, 6.85, 1.213, 1.42);
  addLocalStrut(suite, 7.62, 3.245, 0.72, 7.62, 2.51, 0.72, 0.016, mats.brushedBrassMat);
  const rainHead = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.025, 56), mats.brushedBrassMat);
  rainHead.position.set(7.62, 2.5, 0.72);
  suite.add(rainHead);
  for(const [count,r] of [[8,.041],[16,.094],[24,.148]]) {
    for(let i=0;i<count;i++){
      const a=2*Math.PI*i/count;
      const nozzle=new THREE.Mesh(new THREE.CylinderGeometry(.004,.003,.006,8),mats.darkBronzeFrame);
      nozzle.position.set(7.62+r*Math.cos(a),2.486,.72+r*Math.sin(a));
      suite.add(nozzle);
    }
  }
  for (const x of [7.62,7.76]) {
    addLocalStrut(suite,x,1.17,.06,x,1.17,.12,.042,mats.brushedBrassMat);
    addBox(suite,.014,.079,.015,mats.darkBronzeFrame,x,1.197,.124,false);
  }
  for(let i=-2;i<=2;i++) addBox(suite,.244,.002,.004,mats.darkBronzeFrame,7.62,.0045,.72+i*.011,false);
  addBox(suite, 0.268, 0.136, 0.04, mats.brushedBrassMat, 7.69, 1.18, 0.05);
  addBox(suite,.76,.038,.148,mats.marbleFloorMat,7.62,1.62,.109);
  addBox(suite,.69,.009,.012,mats.warmCoveGlow,7.62,1.596,.162,false);

  const wc = new THREE.Group();
  wc.position.set(4.74, 0, 2.66);
  for (const [y,r,h,finish] of [[.313,.196,.236,mats.ceramicWhite],[.439,.197,.014,mats.warmTaupeTrimMat],[.461,.203,.031,mats.ceramicWhite]]) {
    const part=new THREE.Mesh(new THREE.CylinderGeometry(r,h>.1?.132:r,h,48),finish);
    part.position.set(.324,y,0);
    part.scale.x=1.48;
    wc.add(part);
  }
  addBox(wc,.309,.206,.35,mats.ceramicWhite,.153,.31,0);
  addBox(wc, 0.02, 0.15, 0.22, mats.brushedBrassMat, 0.01, 1.02, 0, false);
  for(const [z,r] of [[-.042,.037],[.044,.026]]){
    addLocalStrut(wc,.019,1.02,z,.024,1.02,z,r+.003,mats.darkBronzeFrame);
    addLocalStrut(wc,.024,1.02,z,.029,1.02,z,r,brass);
  }
  suite.add(wc);

  const vanity = new THREE.Group();
  vanity.position.set(7.72, 0, 3.02);
  addBox(vanity, 1.24, 0.44, 0.56, mats.darkWalnutMat, 0, 0.62, 0);
  addBox(vanity, 1.28, 0.05, 0.6, mats.marbleFloorMat, 0, 0.86, 0);
  for(const y of [.515,.721]) {
    addBox(vanity,1.212,.197,.023,mats.wardrobeWoodMat,0,y,-.29);
    addBox(vanity,.52,.014,.029,mats.brushedBrassMat,0,y+.062,-.314,false);
  }
  addBox(vanity,1.19,.012,.018,mats.warmCoveGlow,0,.399,-.24,false);
  const bathOnyx = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 2.9), mats.onyxWaveMat);
  bathOnyx.rotation.y = Math.PI;
  // Sit 10 mm in front of the marble face (world Z 3.325), behind the mirror halo.
  bathOnyx.position.set(0, 1.55, 0.295);
  vanity.add(bathOnyx);
  vessel(vanity,mats,.294,.193,.145,.886,.025);
  addLocalStrut(vanity, 0, 0.88, 0.18, 0, 1.18, 0.18, 0.015, mats.brushedBrassMat);
  addLocalStrut(vanity, 0, 1.16, 0.18, 0, 1.12, 0.04, 0.013, mats.brushedBrassMat);
  addLocalStrut(vanity,0,.883,.18,0,.901,.18,.034,brass);
  addLocalStrut(vanity,0,1.12,.04,0,1.098,.04,.014,brass);
  addLocalStrut(vanity,0,1.19,.18,0,1.19,.102,.007,brass);
  const mHalo = new THREE.Mesh(new THREE.CircleGeometry(0.46, 96), mats.warmCoveGlow);
  mHalo.rotation.y = Math.PI;
  mHalo.position.set(0, 1.68, 0.285);
  vanity.add(mHalo);
  const mRim = new THREE.Mesh(new THREE.RingGeometry(0.415, 0.435, 96), mats.brushedBrassMat);
  mRim.rotation.y = Math.PI;
  mRim.position.set(0, 1.68, 0.268);
  vanity.add(mRim);
  const mDisk = mirror(new THREE.CircleGeometry(.415,96),'bath');
  mDisk.rotation.y = Math.PI;
  mDisk.position.set(0, 1.68, 0.27);
  vanity.add(mDisk);
  suite.add(vanity);

  addCircuitLight('suiteAmbient', 0xfff4e4, 3.25, 7.2, 1.6, 6.5, 2.88, 1.7);

  // Dress & Bath Ceilings + Coves + Downlights
  // The roof must cast a shadow to block sunlight above the partition.
  const roof=addBox(ceilingGroup,3.85,.18,6.26,mats.ceilingPlasterMat,6.55,CEIL_H+.08,3.05);
  roof.receiveShadow=false;
  addBox(ceilingGroup, 3.68, 0.16, 0.32, mats.ceilingPlasterMat, 6.54, CEIL_H - 0.08, 0.16, false);
  addBox(ceilingGroup, 3.68, 0.16, 0.32, mats.ceilingPlasterMat, 6.54, CEIL_H - 0.08, 3.2, false);
  addBox(ceilingGroup, 3.68, 0.16, 0.32, mats.ceilingPlasterMat, 6.54, CEIL_H - 0.08, 3.72, false);
  addBox(ceilingGroup, 3.68, 0.16, 0.32, mats.ceilingPlasterMat, 6.54, CEIL_H - 0.08, 5.94, false);
  addBox(ceilingGroup, 3.2, 0.02, 0.03, mats.warmCoveGlow, 6.54, CEIL_H - 0.04, 0.33, false);
  addBox(ceilingGroup, 3.2, 0.02, 0.03, mats.warmCoveGlow, 6.54, CEIL_H - 0.04, 3.03, false);
  addDownlight(5.65, 4.55);
  addDownlight(7.05, 4.55);
  addDownlight(5.75, 1.75);
  addDownlight(7.55, 2.35);

  // =========================================================================
  // 8. CAMERA VIEWS (Default opens straight into the iconic "Onyx Wave" Hero Photo Angle!)
  // =========================================================================
  const views = [
    { id: 'onyx_wall', name: 'Onyx Wave Wall', mode: 'walk', pos: [.87,1.34,2.26], target: [4.45,1.24,2.26], showCeiling: true },
    { id: 'chandelier', name: 'Chandelier & Glow', mode: 'walk', pos: [1.38, 1.47, 3.57], target: [3.32, 2.88, Z_CENTER], showCeiling: true },
    { id: 'room_wide', name: 'Bedroom Overview', mode: 'walk', pos: [1.02, 1.42, 5.74], target: [3.20, 1.36, 1.79], showCeiling: true },
    { id: 'window', name: 'Window & Drapes', mode: 'walk', pos: [1.94, EYE_H, 3.68], target: [1.85, 1.58, 0.05], showCeiling: true },
    { id: 'west_wall', name: 'Opposite Wall', mode: 'walk', pos: [3.36, 1.38, 3.61], target: [0.29, 1.18, Z_CENTER], showCeiling: true },
    { id: 'dress', name: 'Walk-In Dress', mode: 'walk', pos: [6.32, 1.46, 3.72], target: [6.32, 1.07, 5.78], showCeiling: true },
    { id: 'bathroom', name: 'Master Spa Bath', mode: 'walk', pos: [6.18, EYE_H, 3.04], target: [6.17, 1.19, 0.72], showCeiling: true },
    { id: 'dollhouse', name: 'Dollhouse 3D', mode: 'orbit', pos: [4.2, 9.8, 11.4], target: [4.2, 0.6, 3.05], showCeiling: false },
    { id: 'dresser', name: 'Wave Dresser', mode: 'walk', pos: [2.18, 1.37, 3.65], target: [.30, 1.17, Z_CENTER], showCeiling: true },
    { id: 'vanity', name: 'Vanity & Stool', mode: 'walk', pos: [3.12,1.26,5.51], target: [.43,.84,4.88], showCeiling: true },
    { id: 'wardrobes', name: 'Side Wardrobes', mode: 'walk', pos: [5.36,1.46,4.54], target: [7.78,1.39,4.54], showCeiling: true },
    { id:'entry', name:'Entrance Wall', mode:'walk', pos:[2.8,1.46,3.66], target:[2.55,1.49,6.1], showCeiling:true },
    { id:'basin', name:'Spa Vanity', mode:'walk', pos:[7.08,1.49,1.69], target:[7.73,1.34,3.28], showCeiling:true },
  ];

  // Exact CAD Wall & Fixed Architectural Collision AABBs
  function clampWalkPosition(pos,previous,overSeats=false) {
    constrain(pos,previous,overSeats);
    const bay=wardrobes.active;
    if(bay && pos.x>4.65 && pos.z>3.55) {
      if(bay.index<5 && Math.abs(pos.x-bay.body.position.x)<.46) pos.z=Math.min(pos.z,4.96);
      if(bay.index>=5 && Math.abs(pos.z-bay.body.position.z)<.46) pos.x=Math.min(pos.x,7.24);
      constrain(pos);
    }
  }

  // =========================================================================
  // 9. LIVE LIGHTING MOODS, CIRCUIT TOGGLES & ARCHITECTURAL DESIGN CONTROLS
  // =========================================================================
  const lightingMoods = {
    day: {
      sunInt: 3.25, sunColor: 0xfff2de,
      winInt: 2.85, winColor: 0xeaf3ff, daylight: 1.0,
      hemiInt: 0.4, hemiColor: 0xf3f7ff,
      ambInt: 0.06, bg: 0xebe4da,
      interiorBoost: 0.42, emissiveBoost: 0.58, bloom: 0.17,
    },
    golden: {
      sunInt: 1.15, sunColor: 0xffb05c,
      winInt: 1.25, winColor: 0xffd096, daylight: 0.72,
      hemiInt: 0.36, hemiColor: 0xffd8ac,
      ambInt: 0.06, bg: 0xd9c2a5,
      interiorBoost: 1.25, emissiveBoost: 1.12, bloom: 0.3,
    },
    evening: {
      sunInt: 0.18, sunColor: 0xff9854,
      winInt: 0.32, winColor: 0x7a92ba, daylight: 0.2,
      hemiInt: 0.24, hemiColor: 0x8d9bb8,
      ambInt: 0.05, bg: 0x161412,
      interiorBoost: 1.45, emissiveBoost: 1.24, bloom: 0.36,
    },
    night: {
      sunInt: 0.02, sunColor: 0x445880,
      winInt: 0.08, winColor: 0x3b4d70, daylight: 0.04,
      hemiInt: 0.12, hemiColor: 0x455372,
      ambInt: 0.03, bg: 0x0b0908,
      interiorBoost: 1.65, emissiveBoost: 1.38, bloom: 0.42,
    },
  };

  let currentMood = 'day';

  function syncLighting() {
    const m = lightingMoods[currentMood] || lightingMoods.day;
    sun.intensity = m.sunInt;
    sun.color.setHex(m.sunColor);
    windowAreaLight.intensity = m.winInt;
    windowAreaLight.color.setHex(m.winColor);
    hemi.intensity = m.hemiInt;
    hemi.color.setHex(m.hemiColor);
    ambient.intensity = m.ambInt;
    scene.background = new THREE.Color(m.bg);

    for (const key of ['chandelier', 'onyx', 'pendants', 'coves']) {
      const c = circuits[key];
      c.lights.forEach((l, i) => {
        l.intensity = c.on ? c.base[i] * m.interiorBoost : 0;
      });
    }
    circuits.suiteAmbient.lights.forEach((l, i) => {
      l.intensity = circuits.suiteAmbient.base[i] * m.interiorBoost;
    });

    mats.setChandelierEmissive(circuits.chandelier.on, m.emissiveBoost);
    mats.setOnyxPower(circuits.onyx.on, m.emissiveBoost);
    furniture.warmBulb.color.setHex(circuits.pendants.on ? 0xffe4a9 : 0x655344);
    mats.setPendantEmissive(circuits.pendants.on, m.emissiveBoost);
    mats.setCoveEmissive(circuits.coves.on, m.emissiveBoost);
    setBounce(m.daylight);
    setShellBounce(m.daylight);
    mats.setWindowDaylight(m.daylight);

    if (onMoodBloom) onMoodBloom(m.bloom);
  }

  function setLightingMode(modeKey) {
    if (!lightingMoods[modeKey]) return;
    currentMood = modeKey;
    syncLighting();
  }

  function setCircuit(circuitKey, isOn) {
    if (!circuits[circuitKey]) return;
    circuits[circuitKey].on = isOn;
    syncLighting();
  }

  function setWestWallStyle(styleKey) {
    Object.entries(westStyles).forEach(([k, grp]) => {
      grp.visible = k === styleKey;
    });
  }

  function setCeilingVisible(v) {
    ceilingGroup.visible = v;
    backdropGroup.visible = v;
  }

  detailWalls(suite,ceilingGroup,westWalnut,mats,addBox);
  for(const group of [suite,ceilingGroup,...Object.values(westStyles)]) {
    for(const mesh of group.children) {
      if(mesh.geometry?.type!=='BoxGeometry') continue;
      if(mesh.material===mats.wallPlasterMat || mesh.material===mats.ceilingPlasterMat) projectFinish(mesh,1.52);
      if(mesh.material===mats.bathWallMat) projectFinish(mesh,2.38);
      if(mesh.material===mats.darkWalnutMat) projectFinish(mesh,2.4,true);
    }
  }

  const setShellBounce=installShellBounce(suite,ceilingGroup,westWalnut,mats);

  // Batch fixed joinery within each visibility group without touching click targets.
  for (const group of [suite, ceilingGroup, ...Object.values(westStyles)]) {
    const batches = new Map();
    for (const obj of group.children) {
      if (!obj.geometry?.isBufferGeometry || (obj.geometry.type !== 'BoxGeometry' && obj.geometry.type !== 'CylinderGeometry') ||
          obj.material.transparent || obj.userData.walkable || obj.children.length) continue;
      const key = obj.material.uuid + obj.castShadow + obj.receiveShadow;
      if (!batches.has(key)) batches.set(key, []);
      batches.get(key).push(obj);
    }
    for (const items of batches.values()) {
      if (items.length < 3) continue;
      const geometry = mergeGeometries(items.map(m => {
        m.updateMatrix();
        return m.geometry.clone().applyMatrix4(m.matrix);
      }));
      const merged = new THREE.Mesh(geometry, items[0].material);
      merged.castShadow = items[0].castShadow;
      merged.receiveShadow = items[0].receiveShadow;
      group.remove(...items);
      group.add(merged);
    }
  }
  // Freeze static world matrices so Three.js doesn't recompute hundreds of unchanged transforms every frame
  suite.updateMatrixWorld(true);
  ceilingGroup.updateMatrixWorld(true);
  for (const rootGrp of [suite, ceilingGroup]) {
    rootGrp.traverse((obj) => {
      if (obj.isMesh && obj !== reflection) {
        obj.matrixAutoUpdate = false;
      }
    });
  }
  syncLighting();

  return {
    views,
    television,
    wardrobes,
    walkableMeshes,
    suite,
    clampWalkPosition,
    clearWalk,
    setCeilingVisible,
    setLightingMode,
    setCircuit,
    setWestWallStyle,
    plant,
  };
}
