import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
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
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12), mat);
  m.position.copy(p1).add(p2).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p2.clone().sub(p1).normalize());
  m.castShadow = true;
  parent.add(m);
  return m;
}

// Sculpted undulating pleated curtain geometry (sheer voile & heavy Belgian linen drapes)
function createPleatedCurtainGeo(width, height, pleatCount, depth, segX = 80, segY = 12) {
  const geo = new THREE.PlaneGeometry(width, height, segX, segY);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = x / width + 0.5; // 0..1
    const v = 0.5 - y / height; // 0 top .. 1 bottom
    const mainPleat = Math.sin(u * Math.PI * 2 * pleatCount) * depth;
    const subFold = Math.sin(u * Math.PI * 4 * pleatCount + 0.85) * depth * 0.24;
    const gravityRelax = 0.64 + 0.36 * v;
    const softSway = Math.sin(v * Math.PI) * 0.015
      + depth*(.12*Math.sin(u*27+v*4)+.09*Math.cos(u*13-v*3));
    pos.setX(i,x*(.92+.08*v)+.012*Math.sin(6*u+3*v));
    pos.setY(i,y+Math.pow(v,12)*.009*Math.cos(u*33));
    pos.setZ(i, (mainPleat + subFold) * gravityRelax + softSway);
  }
  geo.computeVertexNormals();
  return geo;
}

// Subtle 3D sculpted stone depth matching the diagonal Onyx Wave contours
function createOnyxWavePlaneGeo(width, height) {
  const geo = new THREE.PlaneGeometry(width, height, 64, 52);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = x / width + 0.5;
    const v = 0.5 - y / height;
    const diag = (v - 0.5) - (u - 0.48) * 0.72;
    const relief =
      Math.sin(diag * 14.0 + Math.sin(u * Math.PI * 2.1) * 1.35) * 0.0045 +
      Math.cos(diag * 7.2 + u * 3.8) * 0.0025;
    pos.setZ(i, relief*.3);
    // Centre the luminous vein over the future headboard.
    geo.attributes.uv.setY(i,1-v-.124*Math.sin(v*Math.PI));
  }
  geo.computeVertexNormals();
  return geo;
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
  sun.position.set(7.0, 5.55, -5.8);
  sun.target.position.set(1.2, 0.4, 2.7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 10;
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
  // Diffuse shading at wall-floor junctions remains stable as the viewer moves.
  const edgeCanvas=document.createElement('canvas');
  edgeCanvas.width=512; edgeCanvas.height=640;
  const edgeCtx=edgeCanvas.getContext('2d');
  const gradient=edgeCtx.createImageData(512,640);
  for(let y=0;y<640;y++)for(let x=0;x<512;x++){
    const dx=Math.min(x,511-x)*4.52/512;
    const dz=Math.min(y,639-y)*6.12/640;
    const d=Math.min(dx,dz);
    const v=255*(1-.42*Math.exp(-d*23)-.23*Math.exp(-d*3.6));
    const k=(y*512+x)*4;
    gradient.data[k]=gradient.data[k+1]=gradient.data[k+2]=v;
    gradient.data[k+3]=255;
  }
  edgeCtx.putImageData(gradient,0,0);
  mats.bedroomFloorMat.aoMap=new THREE.CanvasTexture(edgeCanvas);
  const bedFloor = addBox(suite, 4.52, 0.04, 6.12, mats.bedroomFloorMat, 2.25, -0.02, 3.05);
  bedFloor.userData.walkable = true;
  bedFloor.userData.room = 'bedroom';
  walkableMeshes.push(bedFloor);

  // 2. Walk-In Dressing Floor (Calacatta Cream-Gold Marble)
  const dressFloor = addBox(suite, 3.9, 0.04, 2.56, mats.marbleFloorMat, 6.44, -0.02, 4.83);
  dressFloor.userData.walkable = true;
  dressFloor.userData.room = 'dress';
  walkableMeshes.push(dressFloor);

  // 3. Master Bathroom Floor (Calacatta Cream-Gold Marble)
  const bathFloor = addBox(suite, 3.7, 0.04, 3.58, mats.marbleFloorMat, 6.54, -0.02, 1.78);
  bathFloor.userData.walkable = true;
  bathFloor.userData.room = 'bathroom';
  walkableMeshes.push(bathFloor);

  // Brushed brass floor inlay threshold strip at Bedroom -> Dress archway
  addBox(suite, 0.06, 0.008, 1.58, mats.brushedBrassMat, 4.55, 0.004, 5.31, false);

  // --- GARDEN VIEW BACKDROPS (hidden in Dollhouse 3D cutaway mode) ---
  const backdropGroup = new THREE.Group();
  const northGarden = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 4.1), mats.gardenMat);
  northGarden.position.set(2.05, 1.82, -1.65);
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
  addBox(suite, 7.35, CEIL_H, T, mats.wallPlasterMat, 4.88, CEIL_H * 0.5, 6.2);
  addBox(suite, 1.0, CEIL_H - 2.42, T, mats.wallPlasterMat, 0.77, 2.42 + (CEIL_H - 2.42) * 0.5, 6.2);

  // South-West Entrance Door (Dark Walnut with vertical brass inlay & architectural lever)
  addBox(suite, 0.97, 2.4, 0.07, mats.darkWalnutMat, 0.77, 1.2, 6.13);
  addBox(suite, 1.08, 0.06, 0.14, mats.darkWalnutMat, 0.77, 2.43, 6.12);
  addBox(suite, 0.06, 2.46, 0.14, mats.darkWalnutMat, 0.26, 1.23, 6.12);
  addBox(suite, 0.06, 2.46, 0.14, mats.darkWalnutMat, 1.28, 1.23, 6.12);
  addBox(suite, 0.018, 2.34, 0.02, mats.brushedBrassMat, 0.52, 1.2, 6.09, false);
  addBox(suite, 0.018, 2.34, 0.02, mats.brushedBrassMat, 1.02, 1.2, 6.09, false);
  addBox(suite, 0.032, 0.32, 0.055, mats.brushedBrassMat, 1.15, 1.08, 6.07);

  // South Bedroom Architectural Wall Panel Moulding (X: 1.55..4.25)
  addBox(suite, 2.7, 0.035, 0.025, mats.warmTaupeTrimMat, 2.9, 2.86, 6.085, false);
  addBox(suite, 2.7, 0.035, 0.025, mats.warmTaupeTrimMat, 2.9, 0.24, 6.085, false);
  addBox(suite, 0.035, 2.64, 0.025, mats.warmTaupeTrimMat, 1.56, 1.55, 6.085, false);
  addBox(suite, 0.035, 2.64, 0.025, mats.warmTaupeTrimMat, 4.24, 1.55, 6.085, false);
  addBox(suite, 2.52, 0.016, 0.018, mats.brushedBrassMat, 2.9, 2.77, 6.088, false);
  addBox(suite, 2.52, 0.016, 0.018, mats.brushedBrassMat, 2.9, 0.33, 6.088, false);

  // NORTH OUTER WALL (Z = -0.10, X: 0..8.38) with Large Panoramic Picture Window (X: 0.62..3.46, Y: 0.56..2.84)
  addBox(suite, 0.72, CEIL_H, T, mats.wallPlasterMat, 0.26, CEIL_H * 0.5, -0.1);
  addBox(suite, 2.86, 0.56, T, mats.wallPlasterMat, 2.04, 0.28, -0.1);
  addBox(suite, 2.86, CEIL_H - 2.84, T, mats.wallPlasterMat, 2.04, 2.84 + (CEIL_H - 2.84) * 0.5, -0.1);
  addBox(suite, 5.12, CEIL_H, T, mats.wallPlasterMat, 6.02, CEIL_H * 0.5, -0.1);

  // Deep Architectural Window Reveal & Built-in Plastered Window Sill Bay (clean, no loose furniture)
  addBox(suite, 2.92, 0.44, 0.38, mats.wallPlasterMat, 2.04, 0.22, 0.19);
  addBox(suite, 2.96, 0.035, 0.445, mats.warmTaupeTrimMat, 2.04, 0.455, 0.212);
  addBox(suite, 2.96, 0.06, 0.04, mats.darkWalnutMat, 2.04, 0.03, 0.38);

  // Flush window-seat joinery with separate fronts, shadow reveals and a linen seat.
  const reveal = new THREE.MeshStandardMaterial({color:0x503523,roughness:.78});
  addBox(suite,2.88,.409,.036,reveal,2.04,.236,.396);
  for(let i=0;i<4;i++) {
    addBox(suite,.709,.38,.028,mats.warmTaupeTrimMat,.964+i*.7175,.244,.411);
  }
  const seatMat = mats.drapeCurtainMat.clone();
  seatMat.color.setHex(0xf7e5d2);
  for (const x of [1.313,2.767]) {
    const seat = new THREE.Mesh(new RoundedBoxGeometry(1.45,.09,.42,6,.022),seatMat);
    seat.position.set(x,.516,.216);
    seat.castShadow=seat.receiveShadow=true;
    suite.add(seat);
  }

  // Crisp Matte-Black Steel Mullioned Window Frame (2 tall casements + transom matching reference!)
  addBox(suite, 2.88, 0.072, 0.12, mats.darkBronzeFrame, 2.04, 0.58, -0.05);
  addBox(suite, 2.88, 0.072, 0.12, mats.darkBronzeFrame, 2.04, 2.82, -0.05);
  addBox(suite, 2.88, 0.05, 0.095, mats.darkBronzeFrame, 2.04, 2.34, -0.05);
  for (const mx of [0.62, 1.56, 2.52, 3.46]) {
    addBox(suite, 0.052, 2.28, 0.12, mats.darkBronzeFrame, mx, 1.7, -0.05);
  }
  addBox(suite, 2.82, 2.2, 0.016, mats.showerGlassMat, 2.04, 1.7, -0.05, false);

  // Refined Recessed Curtain Cove Pelmet (stops cleanly before carved walnut corner!)
  addBox(suite, 4.18, 0.16, 0.12, mats.ceilingPlasterMat, 2.1, CEIL_H - 0.08, 0.38, false);
  addBox(suite, 4.08, 0.018, 0.028, mats.warmCoveGlow, 2.1, CEIL_H - 0.13, 0.31, false);
  addCircuitLight('coves', 0xffe2b0, 0.72, 4.0, 2.0, 2.04, 2.98, 0.38);

  // Pleated Belgian Linen Drapes & Sheer Panels emerging seamlessly from inside ceiling cove!
  const leftSheer = new THREE.Mesh(createPleatedCurtainGeo(0.44, 2.67, 4.5, 0.025, 96, 18), mats.sheerCurtainMat);
  leftSheer.position.set(0.81, 1.90, 0.14);
  suite.add(leftSheer);
  const rightSheer = new THREE.Mesh(createPleatedCurtainGeo(0.44, 2.67, 4.5, 0.025, 96, 18), mats.sheerCurtainMat);
  rightSheer.position.set(3.30, 1.90, 0.14);
  suite.add(rightSheer);

  const leftDrape = new THREE.Mesh(createPleatedCurtainGeo(0.67, 3.22, 5.5, 0.056, 128, 36), mats.drapeCurtainMat);
  leftDrape.position.set(0.29, 1.61, 0.24);
  leftDrape.castShadow = true;
  leftDrape.receiveShadow = true;
  suite.add(leftDrape);

  const rightDrape = new THREE.Mesh(createPleatedCurtainGeo(0.68, 3.22, 5.5, 0.054, 128, 36), mats.drapeCurtainMat);
  rightDrape.position.set(3.82, 1.61, 0.24);
  rightDrape.castShadow = true;
  rightDrape.receiveShadow = true;
  suite.add(rightDrape);
  for(const curtain of [leftDrape,rightDrape,leftSheer,rightSheer])curtain.receiveShadow=true;

  // EAST OUTER WALL (X = 8.48, Z: 0..6.10) with Bathroom Window (Z: 1.55..2.35, Y: 1.10..2.55)
  addBox(suite, T, CEIL_H, 1.75, mats.wallPlasterMat, 8.48, CEIL_H * 0.5, 0.68);
  addBox(suite, T, 1.1, 0.85, mats.wallPlasterMat, 8.48, 0.55, 1.95);
  addBox(suite, T, CEIL_H - 2.55, 0.85, mats.wallPlasterMat, 8.48, 2.55 + (CEIL_H - 2.55) * 0.5, 1.95);
  addBox(suite, T, CEIL_H, 3.95, mats.wallPlasterMat, 8.48, CEIL_H * 0.5, 4.32);
  addBox(suite, 0.1, 0.05, 0.84, mats.darkBronzeFrame, 8.42, 1.12, 1.95);
  addBox(suite, 0.1, 0.05, 0.84, mats.darkBronzeFrame, 8.42, 2.53, 1.95);
  addBox(suite, 0.02, 1.4, 0.8, mats.showerGlassMat, 8.42, 1.82, 1.95, false);

  // CENTRAL SPINE WALL (X = 4.60, solid Z 0.00..4.52; OPEN WALK-THROUGH ARCHWAY Z 4.52..6.10)
  addBox(suite, T, CEIL_H, 4.52, mats.wallPlasterMat, 4.6, CEIL_H * 0.5, 2.26);
  addBox(suite, T, CEIL_H - 2.52, 1.62, mats.wallPlasterMat, 4.6, 2.52 + (CEIL_H - 2.52) * 0.5, 5.31);
  // Dark Walnut & Brushed Antique Brass Architectural Portal Casing into Walk-In Dress
  addBox(suite, 0.24, 0.08, 1.62, mats.darkWalnutMat, 4.6, 2.5, 5.31);
  addBox(suite, 0.24, 2.5, 0.07, mats.darkWalnutMat, 4.6, 1.25, 4.535);
  addBox(suite, 0.24, 2.5, 0.07, mats.darkWalnutMat, 4.6, 1.25, 6.07);
  addBox(suite, 0.255, 0.022, 1.56, mats.brushedBrassMat, 4.6, 2.465, 5.31, false);
  addBox(suite, 0.255, 2.46, 0.02, mats.brushedBrassMat, 4.6, 1.23, 4.57, false);

  // TOILET / DRESS PARTITION WALL (Z = 3.46, X: 4.70..8.38) with Doorway at X: 5.95..6.85
  addBox(suite, 1.28, CEIL_H, T, mats.wallPlasterMat, 5.34, CEIL_H * 0.5, 3.46);
  addBox(suite, 1.56, CEIL_H, T, mats.wallPlasterMat, 7.62, CEIL_H * 0.5, 3.46);
  addBox(suite, 0.94, CEIL_H - 2.38, T, mats.wallPlasterMat, 6.4, 2.38 + (CEIL_H - 2.38) * 0.5, 3.46);
  addBox(suite, 0.05, 2.34, 0.86, mats.darkWalnutMat, 6.82, 1.17, 2.95);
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
  // 1. HERO EAST FEATURE WALL — "A · ONYX WAVE" (Real Backlit Photo Onyx + 3D Fluted Walnut + Carved Columns)
  // =========================================================================
  const onyxCenterW = 2.74; // Z: 0.89..3.63
  const onyxH = 3.12;       // Y: 0.10..3.22

  addBox(suite, 0.04, onyxH, onyxCenterW, mats.darkWalnutMat, 4.48, 1.66, Z_CENTER, false);

  // Sculpted 3D-contoured Backlit Onyx Wave Front Slab (cleanly recessed, zero z-fighting edge bars!)
  const onyxFront = new THREE.Mesh(createOnyxWavePlaneGeo(onyxCenterW, onyxH), mats.onyxWaveMat);
  onyxFront.rotation.y = -Math.PI / 2;
  onyxFront.position.set(4.442, 1.66, Z_CENTER);
  onyxFront.receiveShadow = true;
  suite.add(onyxFront);

  // Crisp brushed antique-brass framing channels separating Onyx from Fluted Walnut
  addBox(suite, 0.055, 3.14, 0.02, mats.brushedBrassMat, 4.442, 1.67, 0.885);
  addBox(suite, 0.055, 3.14, 0.02, mats.brushedBrassMat, 4.442, 1.67, 3.635);
  addBox(suite, 0.055, 0.02, onyxCenterW + 0.04, mats.brushedBrassMat, 4.442, 3.23, Z_CENTER, false);

  // Calibrated RectAreaLight across the Onyx Wave wall casting warm amber bounce without blowing out opposite wall!
  addAreaLight('onyx', 0xffc385, 0.72, 2.66, 2.95, 4.38, 1.66, Z_CENTER, new THREE.Vector3(1.5, 1.66, Z_CENTER));
  addCircuitLight('onyx', 0xffcf93, 0.21, 4.5, 2.0, 3.98, 1.95, 1.65);
  addCircuitLight('onyx', 0xffcf93, 0.21, 4.5, 2.0, 3.98, 1.45, 2.85);

  // Flanking Dark Walnut Wings (Left: Z 0.02..0.875, Right: Z 3.645..4.50)
  addBox(suite, 0.04, 3.14, 0.86, mats.darkWalnutMat, 4.475, 1.67, 0.445);
  addBox(suite, 0.04, 3.14, 0.86, mats.darkWalnutMat, 4.475, 1.67, 4.075);

  // Ornate Carved Botanical Relief Vertical Panels (outer borders of both walnut wings)
  addBox(suite, 0.032, 3.1, 0.21, mats.carvedWalnutMat, 4.452, 1.67, 0.14);
  addBox(suite, 0.032, 3.1, 0.21, mats.carvedWalnutMat, 4.452, 1.67, 4.38);
  addBox(suite, 0.038, 3.12, 0.014, mats.brushedBrassMat, 4.448, 1.67, 0.255, false);
  addBox(suite, 0.038, 3.12, 0.014, mats.brushedBrassMat, 4.448, 1.67, 4.265, false);

  // Rounded walnut reeds in a single draw call.
  const reedPositions = [];
  for (let z = 0.28; z <= 0.858; z += 0.037) reedPositions.push(z);
  for (let z = 3.662; z <= 4.24; z += 0.037) reedPositions.push(z);
  const reedGeo = new THREE.CylinderGeometry(0.017, 0.017, 3.12, 16);
  const reedInst = new THREE.InstancedMesh(reedGeo, mats.darkWalnutMat, reedPositions.length);
  reedInst.castShadow = true;
  reedInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  reedPositions.forEach((rz, i) => {
    dummy.position.set(4.448, 1.67, rz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(0.85, 1, 1);
    dummy.updateMatrix();
    reedInst.setMatrixAt(i, dummy.matrix);
  });
  reedInst.instanceMatrix.needsUpdate = true;
  suite.add(reedInst);

  // =========================================================================
  // 2. TWIN FROSTED ALABASTER-CRYSTAL & ANTIQUE BRASS BEDSIDE PENDANT LIGHTS
  // With soft volumetric wall-grazing light halos hugging the walnut flutes!
  // =========================================================================
  function buildBedsidePendant(x, z) {
    const g = new THREE.Group();
    g.position.set(x, .075, z);

    const rosette = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.032, 24), mats.brushedBrassMat);
    rosette.position.y = CEIL_H - 0.091;
    g.add(rosette);

    const stemTop = CEIL_H - 0.105;
    const shadeTop = 2.06;
    const stemLen = stemTop - shadeTop;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, stemLen, 12), mats.brushedBrassMat);
    stem.position.y = shadeTop + stemLen * 0.5;
    g.add(stem);

    const cap1 = new THREE.Mesh(new THREE.CylinderGeometry(0.081, 0.082, 0.065, 24), mats.brushedBrassMat);
    cap1.position.y = 2.05;
    g.add(cap1);
    const capRing = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.024, 28), mats.brightGoldBrassMat);
    capRing.position.y = 2.01;
    g.add(capRing);

    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.56, 36), mats.pendantGlassMat);
    shade.position.y = 1.72;
    g.add(shade);

    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.44, 16), mats.warmCoveGlow);
    core.position.y = 1.72;
    g.add(core);

    for (let r = 0; r < 4; r++) {
      const a = (r / 4) * Math.PI * 2 + Math.PI / 4;
      const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0032, 0.57, 6), mats.brushedBrassMat);
      rib.position.set(Math.cos(a) * 0.091, 1.72, Math.sin(a) * 0.091);
      g.add(rib);
    }

    const botRing = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.024, 28), mats.brightGoldBrassMat);
    botRing.position.y = 1.43;
    g.add(botRing);
    const botCap = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.081, 0.055, 24), mats.brushedBrassMat);
    botCap.position.y = 1.39;
    g.add(botCap);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.018, 14, 12), mats.brightGoldBrassMat);
    finial.position.y = 1.35;
    g.add(finial);

    // Volumetric warm amber grazing halo softly washing the fluted walnut panel behind the pendant!
    const wallWash = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 1.55), mats.pendantHaloMat);
    wallWash.rotation.y = -Math.PI / 2;
    wallWash.position.set(4.425 - x, 1.74, 0);
    g.add(wallWash);

    addCircuitLight('pendants', 0xffc880, 0.48, 3.6, 2.0, x - 0.04, 1.795, z);
    suite.add(g);
  }

  buildBedsidePendant(4.12, 0.56);
  buildBedsidePendant(4.12, 3.96);

  // =========================================================================
  // 3. MONUMENTAL BRASS-RIMMED CRYSTAL WAVE CHANDELIER (Ceiling Centerpiece)
  // =========================================================================
  addBox(ceilingGroup, 4.72, 0.18, 6.26, mats.ceilingPlasterMat, 2.26, CEIL_H + 0.08, 3.05, false);
  addBox(ceilingGroup, 4.5, 0.09, 0.18, mats.ceilingPlasterMat, 2.25, CEIL_H - 0.045, 6.01, false);
  addBox(ceilingGroup, 0.18, 0.09, 6.1, mats.ceilingPlasterMat, 0.09, CEIL_H - 0.045, 3.05, false);
  addBox(ceilingGroup, 4.2, 0.015, 0.022, mats.warmCoveGlow, 2.25, CEIL_H - 0.06, 5.91, false);
  addBox(ceilingGroup, 0.022, 0.015, 5.6, mats.warmCoveGlow, 0.19, CEIL_H - 0.06, 3.1, false);

  const chandelierGroup = new THREE.Group();
  const CH_X = 3.32;
  const CH_Z = Z_CENTER;
  const CH_SX = 0.364;
  const CH_SZ = 0.81;
  chandelierGroup.position.set(CH_X, CEIL_H, CH_Z);

  // Bold Sculpted Antique Bronze-Gold Circular/Oval Drum Canopy (matches reference thick curved gold collar!)
  const rimPts = [
    new THREE.Vector2(1.22, -0.006),
    new THREE.Vector2(1.42, -0.006),
    new THREE.Vector2(1.455, -0.032),
    new THREE.Vector2(1.462, -0.095),
    new THREE.Vector2(1.445, -0.155),
    new THREE.Vector2(1.405, -0.178),
    new THREE.Vector2(1.27, -0.178),
    new THREE.Vector2(1.24, -0.145),
    new THREE.Vector2(1.24, -0.045),
    new THREE.Vector2(1.22, -0.006),
  ];
  const brassDrum = new THREE.Mesh(new THREE.LatheGeometry(rimPts, 96), mats.chandelierBrassMat);
  brassDrum.scale.set(CH_SX, .65, CH_SZ);
  chandelierGroup.add(brassDrum);
  const canopy = new THREE.Mesh(new THREE.CylinderGeometry(1.44,1.44,.035,112), mats.chandelierBrassMat);
  canopy.scale.set(CH_SX,1,CH_SZ);
  canopy.position.y=-.025;
  chandelierGroup.add(canopy);

  const innerLip = new THREE.Mesh(new THREE.TorusGeometry(1.275, 0.015, 12, 96), mats.brightGoldBrassMat);
  innerLip.rotation.x = Math.PI / 2;
  innerLip.scale.set(CH_SX, CH_SZ, 1);
  innerLip.position.y = -0.109;
  chandelierGroup.add(innerLip);

  // Warm dark-bronze inner ceiling cavity + glowing golden ring so crystals sparkle with rich contrast!
  const cavityDisc = new THREE.Mesh(new THREE.CircleGeometry(1.25, 72), mats.chandelierInnerCavityMat);
  cavityDisc.rotation.x = Math.PI / 2;
  cavityDisc.scale.set(CH_SX, CH_SZ, 1);
  cavityDisc.position.y = -0.035;
  chandelierGroup.add(cavityDisc);

  const diffuserRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 1.18, 72), mats.chandelierDiffuserMat);
  diffuserRing.rotation.x = Math.PI / 2;
  diffuserRing.scale.set(CH_SX, CH_SZ, 1);
  diffuserRing.position.y = -0.044;
  chandelierGroup.add(diffuserRing);

  // Multi-Tinted Champagne/Honey/Diamond Faceted Crystal Prisms in 7 Sweeping Wave Curtains!
  const ringSpecs = [
    { r: 1.24, count: 164, phase: 0.2 },
    { r: 1.09, count: 142, phase: 0.45 },
    { r: 0.93, count: 122, phase: 0.78 },
    { r: 0.77, count: 104, phase: 1.15 },
    { r: 0.61, count: 82, phase: 1.52 },
    { r: 0.44, count: 56, phase: 1.92 },
    { r: 0.26, count: 32, phase: 2.35 },
  ];
  const totalRods = ringSpecs.reduce((acc, s) => acc + s.count, 0);

  const rodGeo = new THREE.CylinderGeometry(0.0108, 0.0103, 1.0, 8);
  const rodInst = new THREE.InstancedMesh(rodGeo, mats.crystalRodMat, totalRods);

  const tipGeo = new THREE.OctahedronGeometry(0.008, 0);
  const tipInst = new THREE.InstancedMesh(tipGeo, mats.crystalTipMat, totalRods);

  const rodColor = new THREE.Color();
  const palette = [0xfff6e8, 0xffe2b4, 0xffd28c, 0xfffaf2, 0xf2c682];

  let idx = 0;
  for (const spec of ringSpecs) {
    const rNorm = spec.r / 1.24;
    for (let i = 0; i < spec.count; i++) {
      const a = (i / spec.count) * Math.PI * 2 + spec.phase * 0.14;
      // A continuous sinusoidal edge across the front with deeper inset rows.
      const across = Math.sin(a)*rNorm;
      const wave = .068*Math.sin(across*6.8 - .25 + spec.phase*.4);
      const sag = .06*(1-rNorm*rNorm);
      const dropLen = .41 + wave + sag + .006*Math.cos(i*2.17);

      const px = Math.cos(a) * spec.r * CH_SX;
      const pz = Math.sin(a) * spec.r * CH_SZ;
      const topY = -0.048;

      dummy.position.set(px, topY - dropLen * 0.5, pz);
      dummy.rotation.set(0, a, 0);
      dummy.scale.set(1, dropLen, 1);
      dummy.updateMatrix();
      rodInst.setMatrixAt(idx, dummy.matrix);

      // Individual crystal tint variation so rods shimmer like real cut crystal instead of uniform white!
      rodColor.setHex(palette[(i * 7 + Math.round(spec.r * 31)) % palette.length]);
      rodInst.setColorAt(idx, rodColor);

      dummy.position.set(px, topY - dropLen - 0.005, pz);
      dummy.rotation.set(0.35, a, 0.2);
      dummy.scale.set(1, 1.38, 1);
      dummy.updateMatrix();
      tipInst.setMatrixAt(idx, dummy.matrix);
      idx++;
    }
  }
  rodInst.instanceMatrix.needsUpdate = true;
  if (rodInst.instanceColor) rodInst.instanceColor.needsUpdate = true;
  tipInst.instanceMatrix.needsUpdate = true;
  chandelierGroup.add(rodInst, tipInst);

  // 164 Crisp Golden Internal Pinpoint Fairy-Light Bulbs peeking between crystal tiers!
  const bulbCoords = [];
  for (const [br, bc] of [[1.12, 60], [0.84, 48], [0.56, 36], [0.28, 20]]) {
    for (let i = 0; i < bc; i++) {
      const a = (i / bc) * Math.PI * 2 + br;
      bulbCoords.push([Math.cos(a) * br * CH_SX, -0.16 - (i % 4) * 0.036, Math.sin(a) * br * CH_SZ]);
    }
  }
  const bulbInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.012, 8, 8), mats.chandelierBulbMat, bulbCoords.length);
  bulbCoords.forEach(([bx, by, bz], bi) => {
    dummy.position.set(bx, by, bz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bulbInst.setMatrixAt(bi, dummy.matrix);
  });
  bulbInst.instanceMatrix.needsUpdate = true;
  chandelierGroup.add(bulbInst);

  ceilingGroup.add(chandelierGroup);

  // Calibrated Overhead Physical RectAreaLight + Warm Chandelier Pool Lights (inverse-square falloff!)
  addAreaLight('chandelier', 0xffdfb2, 2.1, .85, 1.72, CH_X, 3.12, CH_Z, new THREE.Vector3(CH_X, 0.0, CH_Z), ceilingGroup);
  addCircuitLight('chandelier', 0xffdfb8, .45, 9.5, 2.0, CH_X, 2.28, CH_Z, ceilingGroup);
  addCircuitLight('chandelier', 0xffe5c6, 0.18, 6.5, 2.0, CH_X + 0.62, 2.38, CH_Z, ceilingGroup);
  addCircuitLight('chandelier', 0xffe5c6, 0.18, 6.5, 2.0, CH_X - 0.62, 2.38, CH_Z, ceilingGroup);

  // =========================================================================
  // 4. RECESSED ARCHITECTURAL PIN-SPOT CEILING DOWNLIGHTS (Brushed Brass Trim + Dark Baffle)
  // =========================================================================
  function addDownlight(x, z, parent = ceilingGroup) {
    const trim = new THREE.Mesh(new THREE.RingGeometry(0.038, 0.056, 20), mats.brushedBrassMat);
    trim.rotation.x = Math.PI / 2;
    trim.position.set(x, CEIL_H - 0.012, z);
    parent.add(trim);
    const baffle = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.03, 18), mats.downlightBaffleMat);
    baffle.position.set(x, CEIL_H - 0.002, z);
    parent.add(baffle);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.028, 16), mats.downlightLensMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(x, CEIL_H - 0.005, z);
    parent.add(lens);
  }

  const bedroomDownlights = [
    [0.65, 0.85], [3.95, 0.65],
    [0.65, 3.95], [3.95, 4.15],
    [0.85, 5.25], [2.25, 5.25], [3.65, 5.25],
  ];
  bedroomDownlights.forEach(([dx, dz]) => addDownlight(dx, dz));
  addCircuitLight('coves', 0xffecd0, 0.85, 6.2, 2.0, 2.25, 2.95, 5.15, ceilingGroup);

  // =========================================================================
  // 5. West wall finishes and dresser
  // =========================================================================
  // Centre the dresser between the west sconces. The back clears all three wall finishes.
  const furniture = createFurnitureMaterials();
  furniture.walnut.roughness=.43;
  furniture.walnut.envMapIntensity=.55;
  const dresser = buildWaveDresserWithMirror(furniture);
  dresser.rotation.y = Math.PI / 2;
  dresser.position.set(.37, 0, Z_CENTER);
  const plant = pottedPlant(furniture);
  dresser.add(plant);
  suite.add(dresser);

  // The front pane reflects the actual bedroom and its current lighting.
  const frame = dresser.getObjectByName('mirror');
  const glass = frame.children.find(m => m.material === furniture.mirrorGlass && m.position.z > -.208);
  const reflection = new Reflector(glass.geometry, {
    color: 0x888684, textureWidth: 1536, textureHeight: 1024, multisample: 2, clipBias: .001
  });
  reflection.position.copy(glass.position);
  reflection.scale.copy(glass.scale);
  frame.remove(glass);
  frame.add(reflection);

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
  {
    addBox(westWalnut, 0.035, 3.04, 2.22, mats.wallPlasterMat, 0.018, 1.64, Z_CENTER);
    addBox(westWalnut, 0.045, 3.08, 0.02, mats.brushedBrassMat, 0.022, 1.64, 1.14, false);
    addBox(westWalnut, 0.045, 3.08, 0.02, mats.brushedBrassMat, 0.022, 1.64, 3.38, false);
    addBox(westWalnut, 0.03, 3.02, 0.024, mats.warmCoveGlow, 0.02, 1.64, 1.16, false);
    addBox(westWalnut, 0.03, 3.02, 0.024, mats.warmCoveGlow, 0.02, 1.64, 3.36, false);
    for (const [zStart, zEnd] of [[0.46, 1.12], [3.4, 4.06]]) {
      addBox(westWalnut, 0.032, 3.08, zEnd - zStart, mats.darkWalnutMat, 0.016, 1.64, (zStart + zEnd) * 0.5);
      for (let fz = zStart + 0.03; fz <= zEnd - 0.02; fz += 0.036) {
        const flute = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 3.06, 8), mats.darkWalnutMat);
        flute.position.set(0.034, 1.64, fz);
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
    addBox(westWalnut, 0.024, 0.035, 1.4, mats.warmTaupeTrimMat, 0.012, 2.86, 5.05, false);
    addBox(westWalnut, 0.024, 0.035, 1.4, mats.warmTaupeTrimMat, 0.012, 0.28, 5.05, false);
    addBox(westWalnut, 0.024, 2.6, 0.035, mats.warmTaupeTrimMat, 0.012, 1.57, 4.36, false);
    addBox(westWalnut, 0.024, 2.6, 0.035, mats.warmTaupeTrimMat, 0.012, 1.57, 5.74, false);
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
    addBox(westOnyx, 0.055, 2.6, 0.025, mats.brushedBrassMat, 0.032, 1.64, Z_CENTER - 0.87, false);
    addBox(westOnyx, 0.055, 2.6, 0.025, mats.brushedBrassMat, 0.032, 1.64, Z_CENTER + 0.87, false);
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
      addBox(westBoiserie, 0.026, 2.62, 0.036, mats.warmTaupeTrimMat, 0.013, 1.57, zMin, false);
      addBox(westBoiserie, 0.026, 2.62, 0.036, mats.warmTaupeTrimMat, 0.013, 1.57, zMax, false);
      addBox(westBoiserie, 0.02, 0.014, w - 0.16, mats.brushedBrassMat, 0.014, 2.76, cz, false);
      addBox(westBoiserie, 0.02, 0.014, w - 0.16, mats.brushedBrassMat, 0.014, 0.38, cz, false);
      addBox(westBoiserie, 0.02, 2.4, 0.014, mats.brushedBrassMat, 0.014, 1.57, zMin + 0.08, false);
      addBox(westBoiserie, 0.02, 2.4, 0.014, mats.brushedBrassMat, 0.014, 1.57, zMax - 0.08, false);
    }
  }
  westBoiserie.visible = false;
  suite.add(westBoiserie);
  westStyles.boiserie = westBoiserie;

  addCircuitLight('coves', 0xffdfb0, 0.12, 4.6, 1.8, 0.48, 1.72, Z_CENTER);

  // =========================================================================
  // 6. WALK-IN DRESSING ROOM ("DRESS" 12'-1" x 8'-3": X 4.70..8.38, Z 3.56..6.10)
  // =========================================================================
  addBox(suite, 3.58, 2.92, 0.58, mats.wardrobeWoodMat, 6.55, 1.46, 5.79);
  for (let bay = 0; bay < 5; bay++) {
    const bx = 5.12 + bay * 0.7;
    addBox(suite, 0.022, 2.88, 0.04, mats.brushedBrassMat, bx - 0.34, 1.46, 5.49, false);
    addBox(suite, 0.018, 0.92, 0.04, mats.brushedBrassMat, bx + 0.26, 1.32, 5.48, false);
    if (bay === 1 || bay === 2 || bay === 3) {
      addBox(suite, 0.62, 2.72, 0.02, mats.tintedWardrobeGlass, bx, 1.44, 5.49, false);
      for (const sy of [0.65, 1.28, 1.98, 2.6]) {
        addBox(suite, 0.58, 0.018, 0.02, mats.warmCoveGlow, bx, sy, 5.51, false);
      }
    }
  }
  addBox(suite, 0.58, 2.92, 1.9, mats.wardrobeWoodMat, 8.07, 1.46, 4.53);
  for (let bay = 0; bay < 3; bay++) {
    const bz = 3.92 + bay * 0.62;
    addBox(suite, 0.04, 2.88, 0.022, mats.brushedBrassMat, 7.77, 1.46, bz - 0.3, false);
    addBox(suite, 0.04, 0.92, 0.018, mats.brushedBrassMat, 7.76, 1.32, bz + 0.22, false);
    if (bay === 1) {
      addBox(suite, 0.02, 2.72, 0.56, mats.tintedWardrobeGlass, 7.77, 1.44, bz, false);
      for (const sy of [0.85, 1.68, 2.48]) {
        addBox(suite, 0.02, 0.018, 0.52, mats.warmCoveGlow, 7.79, sy, bz, false);
      }
    }
  }
  addBox(suite, 0.78, 2.22, 0.04, mats.brushedBrassMat, 5.32, 1.2, 3.58);
  addBox(suite, 0.7, 2.14, 0.05, mats.mirrorMat, 5.32, 1.2, 3.59, false);

  addCircuitLight('suiteAmbient', 0xffe4bc, 2.4, 6.8, 1.6, 6.3, 2.84, 4.65);

  // =========================================================================
  // 7. MASTER SPA BATHROOM ("TOILET" 12'-1" x 11'-0": X 4.70..8.38, Z 0.00..3.36)
  // =========================================================================
  const tub = new THREE.Group();
  tub.position.set(5.76, 0, 0.72);
  const tubOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.4, 0.58, 36), mats.ceramicWhite);
  tubOuter.scale.set(1.82, 1, 0.92);
  tubOuter.position.y = 0.29;
  tubOuter.castShadow = true;
  tubOuter.receiveShadow = true;
  tub.add(tubOuter);
  const tubInner = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.33, 0.52, 32), new THREE.MeshStandardMaterial({ color: 0xede7de, roughness: 0.18 }));
  tubInner.scale.set(1.78, 1, 0.86);
  tubInner.position.y = 0.34;
  tub.add(tubInner);
  addLocalStrut(tub, 0, 0, -0.48, 0, 0.84, -0.48, 0.022, mats.brushedBrassMat);
  addLocalStrut(tub, 0, 0.84, -0.48, 0, 0.82, -0.24, 0.018, mats.brushedBrassMat);
  suite.add(tub);

  addBox(suite, 1.52, 0.04, 0.08, mats.marbleFloorMat, 7.6, 0.02, 1.42);
  addBox(suite, 0.08, 0.04, 1.42, mats.marbleFloorMat, 6.85, 0.02, 0.72);
  addBox(suite, 0.28, 0.01, 0.28, mats.brushedBrassMat, 7.62, 0.008, 0.72, false);
  addBox(suite, 0.025, 2.38, 1.4, mats.showerGlassMat, 6.85, 1.2, 0.72, false);
  addBox(suite, 0.82, 2.38, 0.025, mats.showerGlassMat, 7.26, 1.2, 1.42, false);
  addBox(suite, 0.035, 2.4, 0.035, mats.brushedBrassMat, 6.85, 1.2, 1.42);
  addLocalStrut(suite, 7.62, 3.05, 0.72, 7.62, 2.52, 0.72, 0.016, mats.brushedBrassMat);
  const rainHead = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.025, 24), mats.brushedBrassMat);
  rainHead.position.set(7.62, 2.5, 0.72);
  suite.add(rainHead);
  addBox(suite, 0.12, 0.26, 0.04, mats.brushedBrassMat, 7.62, 1.18, 0.05);
  addBox(suite, 0.65, 0.02, 0.03, mats.warmCoveGlow, 7.62, 1.62, 0.05, false);

  const wc = new THREE.Group();
  wc.position.set(4.74, 0, 2.66);
  const wcBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.34, 24), mats.ceramicWhite);
  wcBowl.scale.set(1.45, 1, 0.92);
  wcBowl.position.set(0.32, 0.36, 0);
  wcBowl.castShadow = true;
  wc.add(wcBowl);
  addBox(wc, 0.34, 0.34, 0.36, mats.ceramicWhite, 0.17, 0.36, 0);
  addBox(wc, 0.02, 0.15, 0.22, mats.brushedBrassMat, 0.01, 1.02, 0, false);
  suite.add(wc);

  const vanity = new THREE.Group();
  vanity.position.set(7.72, 0, 3.02);
  addBox(vanity, 1.24, 0.44, 0.56, mats.darkWalnutMat, 0, 0.62, 0);
  addBox(vanity, 1.28, 0.05, 0.6, mats.marbleFloorMat, 0, 0.86, 0);
  addBox(vanity, 1.2, 0.02, 0.02, mats.brushedBrassMat, 0, 0.74, -0.29, false);
  const bathOnyx = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 2.9), mats.onyxWaveMat);
  bathOnyx.rotation.y = Math.PI;
  bathOnyx.position.set(0, 1.55, 0.305);
  vanity.add(bathOnyx);
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.14, 28), mats.ceramicWhite);
  basin.scale.set(1.25, 1, 0.88);
  basin.position.set(0, 0.95, -0.02);
  basin.castShadow = true;
  vanity.add(basin);
  addLocalStrut(vanity, 0, 0.88, 0.18, 0, 1.18, 0.18, 0.015, mats.brushedBrassMat);
  addLocalStrut(vanity, 0, 1.16, 0.18, 0, 1.12, 0.04, 0.013, mats.brushedBrassMat);
  const mHalo = new THREE.Mesh(new THREE.CircleGeometry(0.46, 36), mats.warmCoveGlow);
  mHalo.rotation.y = Math.PI;
  mHalo.position.set(0, 1.68, 0.285);
  vanity.add(mHalo);
  const mRim = new THREE.Mesh(new THREE.RingGeometry(0.415, 0.435, 36), mats.brushedBrassMat);
  mRim.rotation.y = Math.PI;
  mRim.position.set(0, 1.68, 0.268);
  vanity.add(mRim);
  const mDisk = new THREE.Mesh(new THREE.CircleGeometry(0.415, 36), mats.mirrorMat);
  mDisk.rotation.y = Math.PI;
  mDisk.position.set(0, 1.68, 0.27);
  vanity.add(mDisk);
  suite.add(vanity);

  addCircuitLight('suiteAmbient', 0xffeccf, 2.55, 7.2, 1.6, 6.5, 2.88, 1.7);

  // Dress & Bath Ceilings + Coves + Downlights
  addBox(ceilingGroup, 3.85, 0.18, 6.26, mats.ceilingPlasterMat, 6.55, CEIL_H + 0.08, 3.05, false);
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
    { id: 'onyx_wall', name: 'Onyx Wave Wall', mode: 'walk', pos: [0.86, 1.845, Z_CENTER-.19], target: [4.45, 2.128, Z_CENTER-.19], showCeiling: true },
    { id: 'chandelier', name: 'Chandelier & Glow', mode: 'walk', pos: [1.38, 1.47, 3.57], target: [3.32, 2.88, Z_CENTER], showCeiling: true },
    { id: 'room_wide', name: 'Bedroom Overview', mode: 'walk', pos: [0.75, 1.45, 5.69], target: [3.35, 1.53, 1.85], showCeiling: true },
    { id: 'window', name: 'Window & Drapes', mode: 'walk', pos: [2.65, EYE_H, 3.45], target: [1.85, 1.58, 0.05], showCeiling: true },
    { id: 'west_wall', name: 'Opposite Wall', mode: 'walk', pos: [3.45, 1.38, 3.61], target: [0.29, 1.18, Z_CENTER], showCeiling: true },
    { id: 'dress', name: 'Walk-In Dress', mode: 'walk', pos: [4.35, EYE_H, 5.12], target: [7.2, 1.38, 4.65], showCeiling: true },
    { id: 'bathroom', name: 'Master Spa Bath', mode: 'walk', pos: [6.32, EYE_H, 2.75], target: [5.76, 0.96, 0.72], showCeiling: true },
    { id: 'dollhouse', name: 'Dollhouse 3D', mode: 'orbit', pos: [4.2, 9.8, 11.4], target: [4.2, 0.6, 3.05], showCeiling: false },
    { id: 'dresser', name: 'Wave Dresser', mode: 'walk', pos: [2.43, 1.24, 3.20], target: [.36, .85, Z_CENTER], showCeiling: true },
  ];

  // Exact CAD Wall & Fixed Architectural Collision AABBs
  const obstacles = [
    { minX: -.2, maxX: .86, minZ: Z_CENTER-1.06, maxZ: Z_CENTER+1.06 },
    { minX: 4.32, maxX: 4.88, minZ: -0.2, maxZ: 4.55 },
    { minX: 4.6, maxX: 5.95, minZ: 3.22, maxZ: 3.7 },
    { minX: 6.85, maxX: 8.5, minZ: 3.22, maxZ: 3.7 },
    { minX: 4.7, maxX: 8.4, minZ: 5.28, maxZ: 6.2 },
    { minX: 7.58, maxX: 8.4, minZ: 3.5, maxZ: 5.5 },
    { minX: 0.55, maxX: 3.5, minZ: -0.1, maxZ: 0.48 },
  ];

  function clampWalkPosition(pos) {
    pos.x = THREE.MathUtils.clamp(pos.x, 0.35, 8.05);
    pos.z = THREE.MathUtils.clamp(pos.z, 0.35, 5.75);
    for (const b of obstacles) {
      if (pos.x > b.minX && pos.x < b.maxX && pos.z > b.minZ && pos.z < b.maxZ) {
        const dL = Math.abs(pos.x - b.minX);
        const dR = Math.abs(b.maxX - pos.x);
        const dB = Math.abs(pos.z - b.minZ);
        const dF = Math.abs(b.maxZ - pos.z);
        const m = Math.min(dL, dR, dB, dF);
        if (m === dL) pos.x = b.minX;
        else if (m === dR) pos.x = b.maxX;
        else if (m === dB) pos.z = b.minZ;
        else pos.z = b.maxZ;
      }
    }
  }

  // =========================================================================
  // 9. LIVE LIGHTING MOODS, CIRCUIT TOGGLES & ARCHITECTURAL DESIGN CONTROLS
  // =========================================================================
  const lightingMoods = {
    day: {
      sunInt: 1.68, sunColor: 0xfff1d9,
      winInt: 2.8, winColor: 0xf7f9ff, daylight: 1.0,
      hemiInt: 0.48, hemiColor: 0xfff4e2,
      ambInt: 0.06, bg: 0xebe4da,
      interiorBoost: 1.0, emissiveBoost: 1.0, bloom: 0.28,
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
    mats.setPendantEmissive(circuits.pendants.on, m.emissiveBoost);
    mats.setCoveEmissive(circuits.coves.on, m.emissiveBoost);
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

  syncLighting();

  return {
    views,
    walkableMeshes,
    clampWalkPosition,
    setCeilingVisible,
    setLightingMode,
    setCircuit,
    setWestWallStyle,
    plant,
    dresserBounds: new THREE.Box3(new THREE.Vector3(.06,0,1.36),new THREE.Vector3(.68,.62,3.16)),
  };
}
