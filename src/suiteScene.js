import * as THREE from 'three';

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

// Sculpted undulating pleated curtain geometry (sheer voile & heavy linen outer drapes)
function createPleatedCurtainGeo(width, height, pleatCount, depth, segX = 72, segY = 10) {
  const geo = new THREE.PlaneGeometry(width, height, segX, segY);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = (x / width) + 0.5; // 0..1
    const v = 0.5 - (y / height); // 0 top .. 1 bottom
    const mainPleat = Math.sin(u * Math.PI * 2 * pleatCount) * depth;
    const subFold = Math.sin(u * Math.PI * 4 * pleatCount + 0.8) * depth * 0.22;
    const gravityRelax = 0.68 + 0.32 * v;
    const softSway = Math.sin(v * Math.PI) * 0.012;
    pos.setZ(i, (mainPleat + subFold) * gravityRelax + softSway);
  }
  geo.computeVertexNormals();
  return geo;
}

// Subtle 3D organic wave relief for the backlit Onyx Wave stone surface
function createOnyxWavePlaneGeo(width, height) {
  const geo = new THREE.PlaneGeometry(width, height, 56, 48);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = x / width + 0.5;
    const v = 0.5 - y / height;
    const diag = (v - 0.52) - (u - 0.45) * 0.78;
    const relief =
      Math.sin(diag * 15.0 + Math.sin(u * Math.PI * 2.2) * 1.4) * 0.0055 +
      Math.cos(diag * 7.5 + u * 4.0) * 0.003;
    pos.setZ(i, relief);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildMasterSuite(scene, mats) {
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

  // =========================================================================
  // GLOBAL LIGHTING RIG (Warm Sunlit Daylight matching Villa 512 Onyx Wave)
  // =========================================================================
  const hemi = new THREE.HemisphereLight(0xfff7ea, 0xcab8a2, 0.92);
  scene.add(hemi);

  const ambient = new THREE.AmbientLight(0xfff4e4, 0.24);
  scene.add(ambient);

  const sun = new THREE.DirectionalLight(0xfff1d6, 1.85);
  sun.position.set(1.8, 7.6, -6.2);
  sun.target.position.set(3.2, 0.8, 2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 24;
  sun.shadow.camera.left = -6.5;
  sun.shadow.camera.right = 6.5;
  sun.shadow.camera.top = 6.5;
  sun.shadow.camera.bottom = -6.5;
  sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target);

  // =========================================================================
  // ARCHITECTURAL PLINTH & WALKABLE FLOORS
  // =========================================================================
  addBox(suite, 9.2, 0.24, 6.9, new THREE.MeshStandardMaterial({ color: 0xe3d9cc, roughness: 0.92 }), 4.19, -0.14, 3.05, false);

  // 1. Master Bedroom Floor (Clean, unobstructed empty floor ready for custom 3D furniture)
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

  // Subtle brass threshold strip between Bedroom wood & Dress marble at archway
  addBox(suite, 0.06, 0.008, 1.58, mats.brushedBrassMat, 4.55, 0.004, 5.31, false);

  // --- GARDEN VIEW BACKDROPS (hidden in Dollhouse 3D cutaway mode) ---
  const backdropGroup = new THREE.Group();
  const northGarden = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 4.4), mats.gardenMat);
  northGarden.position.set(2.1, 1.85, -1.9);
  backdropGroup.add(northGarden);
  const eastGarden = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 3.8), mats.gardenMat);
  eastGarden.rotation.y = -Math.PI / 2;
  eastGarden.position.set(10.2, 1.8, 1.95);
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

  // Deep Architectural Window Reveal & Built-in Plastered Window Sill Ledge (no cushions/furniture)
  addBox(suite, 2.92, 0.44, 0.38, mats.wallPlasterMat, 2.04, 0.22, 0.19);
  addBox(suite, 2.96, 0.035, 0.42, mats.warmTaupeTrimMat, 2.04, 0.455, 0.2);
  addBox(suite, 2.96, 0.06, 0.04, mats.darkWalnutMat, 2.04, 0.03, 0.38);

  // Crisp Matte-Black / Dark Espresso Steel Mullioned Window Frame (matching reference image!)
  addBox(suite, 2.88, 0.065, 0.11, mats.darkBronzeFrame, 2.04, 0.58, -0.05);
  addBox(suite, 2.88, 0.065, 0.11, mats.darkBronzeFrame, 2.04, 2.82, -0.05);
  addBox(suite, 2.88, 0.045, 0.09, mats.darkBronzeFrame, 2.04, 2.34, -0.05); // Upper horizontal transom
  for (const mx of [0.62, 1.56, 2.52, 3.46]) {
    addBox(suite, 0.055, 2.28, 0.11, mats.darkBronzeFrame, mx, 1.7, -0.05);
  }
  addBox(suite, 2.82, 2.2, 0.018, mats.showerGlassMat, 2.04, 1.7, -0.05, false);

  // Recessed Ceiling Curtain Cove Pelmet + Concealed Warm LED Grazing Strip along North Window Wall
  addBox(suite, 4.44, 0.22, 0.14, mats.ceilingPlasterMat, 2.22, CEIL_H - 0.11, 0.44, false);
  addBox(suite, 4.38, 0.02, 0.035, mats.warmCoveGlow, 2.22, CEIL_H - 0.17, 0.36, false);
  addCircuitLight('coves', 0xffe4b5, 1.25, 4.4, 1.8, 2.04, 2.96, 0.42);

  // Sculpted Pleated Floor-to-Ceiling Sheer Voile & Champagne-Linen Outer Drapes
  const sheerGeo = createPleatedCurtainGeo(2.96, 3.04, 22, 0.022, 88, 10);
  const sheerMesh = new THREE.Mesh(sheerGeo, mats.sheerCurtainMat);
  sheerMesh.position.set(2.04, 1.56, 0.14);
  suite.add(sheerMesh);

  const leftDrapeGeo = createPleatedCurtainGeo(0.72, 3.08, 5.5, 0.058, 42, 12);
  const leftDrape = new THREE.Mesh(leftDrapeGeo, mats.drapeCurtainMat);
  leftDrape.position.set(0.42, 1.54, 0.26);
  leftDrape.castShadow = true;
  leftDrape.receiveShadow = true;
  suite.add(leftDrape);

  const rightDrapeGeo = createPleatedCurtainGeo(0.72, 3.08, 5.5, 0.058, 42, 12);
  const rightDrape = new THREE.Mesh(rightDrapeGeo, mats.drapeCurtainMat);
  rightDrape.position.set(3.68, 1.54, 0.26);
  rightDrape.castShadow = true;
  rightDrape.receiveShadow = true;
  suite.add(rightDrape);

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

  // Dark Walnut Skirting Baseboards along Bedroom Walls
  addBox(suite, 0.025, 0.1, 6.1, mats.darkWalnutMat, 0.012, 0.05, 3.05, false);
  addBox(suite, 3.22, 0.1, 0.025, mats.darkWalnutMat, 2.9, 0.05, 6.088, false);
  addBox(suite, 0.03, 0.1, 4.5, mats.darkWalnutMat, 4.46, 0.05, 2.26, false);

  // Subtle baked-style AO shadow strips along key floor-wall junctions
  function addAO(w, x, z, rotY) {
    const ao = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.32), mats.aoStripMat);
    ao.position.set(x, 0.16, z);
    ao.rotation.y = rotY;
    suite.add(ao);
  }
  addAO(5.9, 0.026, 3.05, Math.PI / 2);
  addAO(4.4, 4.42, 2.26, -Math.PI / 2);
  addAO(3.6, 6.54, 0.04, 0);

  // =========================================================================
  // 1. HERO EAST FEATURE WALL — "A · ONYX WAVE" (Backlit Onyx + 3D Fluted Walnut + Carved Columns)
  // =========================================================================
  const onyxCenterW = 2.74; // Z: 0.89..3.63
  const onyxH = 3.12;       // Y: 0.10..3.22

  // Structural recessed dark backing box behind the translucent onyx
  addBox(suite, 0.04, onyxH, onyxCenterW, mats.darkWalnutMat, 4.48, 1.66, Z_CENTER, false);

  // Sculpted 3D-contoured Backlit Onyx Wave Front Slab
  const onyxFront = new THREE.Mesh(createOnyxWavePlaneGeo(onyxCenterW, onyxH), mats.onyxWaveMat);
  onyxFront.rotation.y = -Math.PI / 2;
  onyxFront.position.set(4.442, 1.66, Z_CENTER);
  onyxFront.receiveShadow = true;
  suite.add(onyxFront);

  // Concealed warm amber backlight glow strips tucked cleanly at vertical Onyx edges
  addBox(suite, 0.025, 3.06, 0.032, mats.onyxEdgeGlowMat, 4.455, 1.66, 0.905, false);
  addBox(suite, 0.025, 3.06, 0.032, mats.onyxEdgeGlowMat, 4.455, 1.66, 3.615, false);
  addBox(suite, 0.025, 0.03, onyxCenterW, mats.onyxEdgeGlowMat, 4.455, 3.2, Z_CENTER, false);

  // Slim brushed antique brass vertical divider trim channels separating Onyx from Fluted Walnut
  addBox(suite, 0.045, 3.14, 0.022, mats.brushedBrassMat, 4.445, 1.67, 0.885);
  addBox(suite, 0.045, 3.14, 0.022, mats.brushedBrassMat, 4.445, 1.67, 3.635);
  addBox(suite, 0.045, 0.022, onyxCenterW + 0.04, mats.brushedBrassMat, 4.445, 3.23, Z_CENTER, false);

  // Warm Onyx Backlight Wall-Wash Point Lights (illuminating nearby floor, ceiling & wood flutes)
  addCircuitLight('onyx', 0xffaa42, 2.35, 5.2, 1.8, 4.05, 1.95, 1.65);
  addCircuitLight('onyx', 0xffb44d, 2.35, 5.2, 1.8, 4.05, 1.45, 2.85);

  // Flanking Dark Walnut Wings (Left: Z 0.02..0.875, Right: Z 3.645..4.50)
  // Real 3D fluted vertical walnut reeds (InstancedMesh) + Ornate Carved Vertical Relief Columns!
  addBox(suite, 0.04, 3.14, 0.86, mats.darkWalnutMat, 4.475, 1.67, 0.445);
  addBox(suite, 0.04, 3.14, 0.86, mats.darkWalnutMat, 4.475, 1.67, 4.075);

  // Ornate Carved Floral Relief Vertical Panels (outer borders of both walnut wings)
  addBox(suite, 0.032, 3.1, 0.2, mats.carvedWalnutMat, 4.452, 1.67, 0.14);
  addBox(suite, 0.032, 3.1, 0.2, mats.carvedWalnutMat, 4.452, 1.67, 4.38);
  // Thin brass vertical pinstripe framing the carved relief panels
  addBox(suite, 0.038, 3.12, 0.014, mats.brushedBrassMat, 4.448, 1.67, 0.25, false);
  addBox(suite, 0.038, 3.12, 0.014, mats.brushedBrassMat, 4.448, 1.67, 4.27, false);

  // Real 3D Fluted Walnut Reeds (20 reeds per wing = 40 crisp vertical 3D flutes!)
  const reedPositions = [];
  for (let z = 0.28; z <= 0.855; z += 0.029) reedPositions.push(z);
  for (let z = 3.665; z <= 4.24; z += 0.029) reedPositions.push(z);
  const reedGeo = new THREE.CylinderGeometry(0.013, 0.013, 3.12, 8);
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
  // 2. TWIN FROSTED-GLASS & ANTIQUE BRASS BEDSIDE HANGING PENDANT LIGHTS
  // Symmetrically suspended in front of the left & right fluted walnut wings
  // =========================================================================
  function buildBedsidePendant(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    // Ceiling brushed-brass stepped rosette
    const rosette = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.032, 24), mats.brushedBrassMat);
    rosette.position.y = CEIL_H - 0.016;
    g.add(rosette);

    // Long slender antique-brass suspension stem
    const stemTop = CEIL_H - 0.03;
    const shadeTop = 2.06;
    const stemLen = stemTop - shadeTop;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, stemLen, 12), mats.brushedBrassMat);
    stem.position.y = shadeTop + stemLen * 0.5;
    g.add(stem);

    // Turned brass upper crown & stepped cap
    const cap1 = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.082, 0.065, 24), mats.brushedBrassMat);
    cap1.position.y = 2.05;
    g.add(cap1);
    const capRing = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.024, 28), mats.brightGoldBrassMat);
    capRing.position.y = 2.01;
    g.add(capRing);

    // Tall frosted alabaster-crystal glowing cylindrical shade (H = 0.56m, R = 0.088m)
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.56, 32), mats.pendantGlassMat);
    shade.position.y = 1.72;
    g.add(shade);

    // Inner warm luminous filament core visible subtly through frosted glass
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.44, 16), mats.warmCoveGlow);
    core.position.y = 1.72;
    g.add(core);

    // Subtle vertical antique-brass architectural cage ribs (4 hairline brass ribs)
    for (let r = 0; r < 4; r++) {
      const a = (r / 4) * Math.PI * 2 + Math.PI / 4;
      const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.57, 6), mats.brushedBrassMat);
      rib.position.set(Math.cos(a) * 0.091, 1.72, Math.sin(a) * 0.091);
      g.add(rib);
    }

    // Stepped antique-brass lower collar & finial drop
    const botRing = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.024, 28), mats.brightGoldBrassMat);
    botRing.position.y = 1.43;
    g.add(botRing);
    const botCap = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.028, 0.055, 24), mats.brushedBrassMat);
    botCap.position.y = 1.39;
    g.add(botCap);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.018, 14, 12), mats.brightGoldBrassMat);
    finial.position.y = 1.35;
    g.add(finial);

    // Warm 2700K point light casting rich vertical grazing light across the walnut flutes behind
    addCircuitLight('pendants', 0xffcc82, 2.35, 4.6, 1.75, x - 0.06, 1.72, z);
    suite.add(g);
  }

  buildBedsidePendant(4.12, 0.56);
  buildBedsidePendant(4.12, 3.96);

  // =========================================================================
  // 3. MONUMENTAL BRASS-RIMMED CASCADING CRYSTAL WAVE CHANDELIER (Ceiling Centerpiece)
  // =========================================================================
  // Master Bedroom Base Structural Ceiling Slab (hidden in Dollhouse 3D cutaway)
  addBox(ceilingGroup, 4.72, 0.18, 6.26, mats.ceilingPlasterMat, 2.26, CEIL_H + 0.08, 3.05, false);
  // Subtle Perimeter Ceiling Shadow-Gap Crown Moulding
  addBox(ceilingGroup, 4.5, 0.09, 0.18, mats.ceilingPlasterMat, 2.25, CEIL_H - 0.045, 6.01, false);
  addBox(ceilingGroup, 0.18, 0.09, 6.1, mats.ceilingPlasterMat, 0.09, CEIL_H - 0.045, 3.05, false);
  addBox(ceilingGroup, 4.2, 0.015, 0.022, mats.warmCoveGlow, 2.25, CEIL_H - 0.06, 5.91, false);
  addBox(ceilingGroup, 0.022, 0.015, 5.6, mats.warmCoveGlow, 0.19, CEIL_H - 0.06, 3.1, false);

  const chandelierGroup = new THREE.Group();
  const CH_X = 2.46;
  const CH_Z = Z_CENTER; // 2.26 — perfectly aligned with the Onyx Wave feature wall!
  const CH_SX = 0.94;
  const CH_SZ = 1.06;
  chandelierGroup.position.set(CH_X, CEIL_H, CH_Z);

  // Thick Sculpted Brushed Antique-Brass Circular/Slight-Oval Drum Rim (LatheGeometry profile)
  const rimPts = [
    new THREE.Vector2(1.22, -0.01),
    new THREE.Vector2(1.36, -0.01),
    new THREE.Vector2(1.385, -0.035),
    new THREE.Vector2(1.385, -0.115),
    new THREE.Vector2(1.355, -0.148),
    new THREE.Vector2(1.26, -0.148),
    new THREE.Vector2(1.23, -0.125),
    new THREE.Vector2(1.23, -0.04),
    new THREE.Vector2(1.22, -0.01),
  ];
  const brassDrumGeo = new THREE.LatheGeometry(rimPts, 72);
  const brassDrum = new THREE.Mesh(brassDrumGeo, mats.brushedBrassMat);
  brassDrum.scale.set(CH_SX, 1, CH_SZ);
  chandelierGroup.add(brassDrum);

  // Fine bright-gold inner accent lip along bottom of brass canopy
  const innerLip = new THREE.Mesh(new THREE.TorusGeometry(1.255, 0.012, 12, 72), mats.brightGoldBrassMat);
  innerLip.rotation.x = Math.PI / 2;
  innerLip.scale.set(CH_SX, CH_SZ, 1);
  innerLip.position.y = -0.135;
  chandelierGroup.add(innerLip);

  // Recessed warm luminous ceiling diffuser disc inside the brass canopy
  const diffuserDisc = new THREE.Mesh(new THREE.CircleGeometry(1.23, 64), mats.chandelierDiffuserMat);
  diffuserDisc.rotation.x = Math.PI / 2;
  diffuserDisc.scale.set(CH_SX, CH_SZ, 1);
  diffuserDisc.position.y = -0.035;
  chandelierGroup.add(diffuserDisc);

  // 760 Sparkling Faceted Crystal Glass Rods in 6 Dense Concentric Undulating Wave Rings (InstancedMesh!)
  const ringSpecs = [
    { r: 1.20, count: 184, phase: 0.25 },
    { r: 1.03, count: 158, phase: 0.55 },
    { r: 0.85, count: 132, phase: 0.9 },
    { r: 0.67, count: 108, phase: 1.3 },
    { r: 0.48, count: 82, phase: 1.75 },
    { r: 0.28, count: 52, phase: 2.2 },
  ];
  const totalRods = ringSpecs.reduce((acc, s) => acc + s.count, 0);

  const rodGeo = new THREE.CylinderGeometry(0.0085, 0.0068, 1.0, 6);
  const rodInst = new THREE.InstancedMesh(rodGeo, mats.crystalRodMat, totalRods);

  const tipGeo = new THREE.OctahedronGeometry(0.0115, 0);
  const tipInst = new THREE.InstancedMesh(tipGeo, mats.crystalTipMat, totalRods);

  let idx = 0;
  for (const spec of ringSpecs) {
    const rNorm = spec.r / 1.20;
    for (let i = 0; i < spec.count; i++) {
      const a = (i / spec.count) * Math.PI * 2 + spec.phase * 0.18;
      // Organic flowing multi-lobe undulating wave silhouette matching the reference chandelier!
      const wavePrimary = Math.sin(a * 3.0 + 0.35 + rNorm * 0.6) * 0.115;
      const waveSecondary = Math.cos(a * 5.0 - rNorm * 2.4) * 0.048;
      const centerSag = (1.0 - rNorm * rNorm) * 0.11;
      const microVar = Math.sin(i * 1.73 + spec.r * 11.0) * 0.016;
      const dropLen = THREE.MathUtils.clamp(0.34 + wavePrimary + waveSecondary + centerSag + microVar, 0.21, 0.56);

      const px = Math.cos(a) * spec.r * CH_SX;
      const pz = Math.sin(a) * spec.r * CH_SZ;
      const topY = -0.04;

      dummy.position.set(px, topY - dropLen * 0.5, pz);
      dummy.rotation.set(0, a, 0);
      dummy.scale.set(1, dropLen, 1);
      dummy.updateMatrix();
      rodInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(px, topY - dropLen - 0.006, pz);
      dummy.rotation.set(0.3, a, 0.2);
      dummy.scale.set(1, 1.35, 1);
      dummy.updateMatrix();
      tipInst.setMatrixAt(idx, dummy.matrix);
      idx++;
    }
  }
  rodInst.instanceMatrix.needsUpdate = true;
  tipInst.instanceMatrix.needsUpdate = true;
  chandelierGroup.add(rodInst, tipInst);

  // 120 Warm Glowing Internal Crystal Fairy-Light Bulbs nestled inside upper chandelier rings
  const bulbCoords = [];
  for (const [br, bc] of [[1.08, 48], [0.76, 38], [0.46, 24], [0.20, 10]]) {
    for (let i = 0; i < bc; i++) {
      const a = (i / bc) * Math.PI * 2 + br;
      bulbCoords.push([Math.cos(a) * br * CH_SX, -0.14 - (i % 3) * 0.035, Math.sin(a) * br * CH_SZ]);
    }
  }
  const bulbInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.015, 8, 8), mats.chandelierBulbMat, bulbCoords.length);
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

  // Balanced Chandelier Warm Architectural Pool Lights
  addCircuitLight('chandelier', 0xffdfa8, 3.6, 10.0, 1.55, CH_X, 2.62, CH_Z, ceilingGroup);
  addCircuitLight('chandelier', 0xffe8c2, 1.45, 7.0, 1.65, CH_X + 0.65, 2.7, CH_Z, ceilingGroup);
  addCircuitLight('chandelier', 0xffe8c2, 1.45, 7.0, 1.65, CH_X - 0.65, 2.7, CH_Z, ceilingGroup);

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

  // Master Bedroom perimeter architectural downlights (matching top-right spotlights in image)
  const bedroomDownlights = [
    [0.65, 0.85], [3.95, 0.65],
    [0.65, 3.95], [3.95, 4.15],
    [0.85, 5.25], [2.25, 5.25], [3.65, 5.25],
  ];
  bedroomDownlights.forEach(([dx, dz]) => addDownlight(dx, dz));
  addCircuitLight('coves', 0xffecd0, 1.65, 7.2, 1.6, 2.25, 2.95, 5.15, ceilingGroup);

  // =========================================================================
  // 5. OPPOSITE (WEST) WALL — 3 LIVE ARCHITECTURAL DESIGN VARIATIONS (No Furniture!)
  // =========================================================================
  const westStyles = {};

  // Variation A (Default): Walnut Fluted Wings, Cream Plaster Gallery & Matching Frosted Sconces
  const westWalnut = new THREE.Group();
  {
    // Center cream plaster framed panel (Z: 1.15..3.37)
    addBox(westWalnut, 0.035, 3.04, 2.22, mats.wallPlasterMat, 0.018, 1.64, Z_CENTER);
    addBox(westWalnut, 0.045, 3.08, 0.02, mats.brushedBrassMat, 0.022, 1.64, 1.14, false);
    addBox(westWalnut, 0.045, 3.08, 0.02, mats.brushedBrassMat, 0.022, 1.64, 3.38, false);
    addBox(westWalnut, 0.03, 3.02, 0.024, mats.warmCoveGlow, 0.02, 1.64, 1.16, false);
    addBox(westWalnut, 0.03, 3.02, 0.024, mats.warmCoveGlow, 0.02, 1.64, 3.36, false);
    // Flanking walnut panels with 3D vertical flutes
    for (const [zStart, zEnd] of [[0.46, 1.12], [3.40, 4.06]]) {
      addBox(westWalnut, 0.032, 3.08, zEnd - zStart, mats.darkWalnutMat, 0.016, 1.64, (zStart + zEnd) * 0.5);
      for (let fz = zStart + 0.03; fz <= zEnd - 0.02; fz += 0.036) {
        const flute = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 3.06, 8), mats.darkWalnutMat);
        flute.position.set(0.034, 1.64, fz);
        westWalnut.add(flute);
      }
      // Tall matching frosted-glass & antique-brass architectural wall sconce
      const sz = (zStart + zEnd) * 0.5;
      addBox(westWalnut, 0.04, 0.06, 0.06, mats.brushedBrassMat, 0.055, 1.98, sz, false);
      addBox(westWalnut, 0.04, 0.06, 0.06, mats.brushedBrassMat, 0.055, 1.38, sz, false);
      const sShade = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.54, 20), mats.pendantGlassMat);
      sShade.position.set(0.09, 1.68, sz);
      westWalnut.add(sShade);
      const sTop = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.02, 20), mats.brightGoldBrassMat);
      sTop.position.set(0.09, 1.96, sz);
      westWalnut.add(sTop);
      const sBot = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.02, 20), mats.brightGoldBrassMat);
      sBot.position.set(0.09, 1.40, sz);
      westWalnut.add(sBot);
    }
    // Clean secondary architectural cream molding bay toward SW entry (Z: 4.35..5.75)
    addBox(westWalnut, 0.024, 0.035, 1.4, mats.warmTaupeTrimMat, 0.012, 2.86, 5.05, false);
    addBox(westWalnut, 0.024, 0.035, 1.4, mats.warmTaupeTrimMat, 0.012, 0.28, 5.05, false);
    addBox(westWalnut, 0.024, 2.6, 0.035, mats.warmTaupeTrimMat, 0.012, 1.57, 4.36, false);
    addBox(westWalnut, 0.024, 2.6, 0.035, mats.warmTaupeTrimMat, 0.012, 1.57, 5.74, false);
  }
  suite.add(westWalnut);
  westStyles.walnut = westWalnut;

  // Variation B: Recessed Backlit Onyx Accent Niche on West Wall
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

  // Variation C: Classic Villa Ivory Boiserie Moulding with Fine Brass Beads
  const westBoiserie = new THREE.Group();
  {
    for (const [zMin, zMax] of [[0.55, 1.62], [1.76, 2.86], [3.00, 4.10], [4.32, 5.68]]) {
      const w = zMax - zMin;
      const cz = (zMin + zMax) * 0.5;
      addBox(westBoiserie, 0.026, 0.036, w, mats.warmTaupeTrimMat, 0.013, 2.86, cz, false);
      addBox(westBoiserie, 0.026, 0.036, w, mats.warmTaupeTrimMat, 0.013, 0.28, cz, false);
      addBox(westBoiserie, 0.026, 2.62, 0.036, mats.warmTaupeTrimMat, 0.013, 1.57, zMin, false);
      addBox(westBoiserie, 0.026, 2.62, 0.036, mats.warmTaupeTrimMat, 0.013, 1.57, zMax, false);
      // Inner brass bead frame
      addBox(westBoiserie, 0.02, 0.014, w - 0.16, mats.brushedBrassMat, 0.014, 2.76, cz, false);
      addBox(westBoiserie, 0.02, 0.014, w - 0.16, mats.brushedBrassMat, 0.014, 0.38, cz, false);
      addBox(westBoiserie, 0.02, 2.4, 0.014, mats.brushedBrassMat, 0.014, 1.57, zMin + 0.08, false);
      addBox(westBoiserie, 0.02, 2.4, 0.014, mats.brushedBrassMat, 0.014, 1.57, zMax - 0.08, false);
    }
  }
  westBoiserie.visible = false;
  suite.add(westBoiserie);
  westStyles.boiserie = westBoiserie;

  addCircuitLight('coves', 0xffdfb0, 1.1, 4.6, 1.8, 0.48, 1.72, Z_CENTER);

  // =========================================================================
  // 6. WALK-IN DRESSING ROOM ("DRESS" 12'-1" x 8'-3": X 4.70..8.38, Z 3.56..6.10)
  // Harmonized Dark Walnut, Smoked Bronze Glass & Brushed Antique Brass Built-In Wardrobes
  // =========================================================================
  // South Wall Run: X 4.76..8.34, Z 5.48..6.08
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
  // East Wall Run: X 7.78..8.36, Z 3.58..5.48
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
  // Full-length recessed brass-framed dressing mirror (fixed architectural wall mirror)
  addBox(suite, 0.78, 2.22, 0.04, mats.brushedBrassMat, 5.32, 1.2, 3.58);
  addBox(suite, 0.7, 2.14, 0.05, mats.mirrorMat, 5.32, 1.2, 3.59, false);

  addCircuitLight('suiteAmbient', 0xffe4bc, 2.5, 6.8, 1.6, 6.3, 2.84, 4.65);

  // =========================================================================
  // 7. MASTER SPA BATHROOM ("TOILET" 12'-1" x 11'-0": X 4.70..8.38, Z 0.00..3.36)
  // Harmonized Warm Calacatta Marble, Backlit Honey Onyx Accent & Antique Brass Fixtures
  // =========================================================================
  // A. Freestanding Sculptural Bathtub (NW Alcove)
  const tub = new THREE.Group();
  tub.position.set(5.76, 0, 0.72);
  const tubOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.4, 0.58, 32), mats.ceramicWhite);
  tubOuter.scale.set(1.82, 1, 0.92);
  tubOuter.position.y = 0.29;
  tubOuter.castShadow = true;
  tubOuter.receiveShadow = true;
  tub.add(tubOuter);
  const tubInner = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.33, 0.52, 28), new THREE.MeshStandardMaterial({ color: 0xede7de, roughness: 0.2 }));
  tubInner.scale.set(1.78, 1, 0.86);
  tubInner.position.y = 0.34;
  tub.add(tubInner);
  addLocalStrut(tub, 0, 0, -0.48, 0, 0.84, -0.48, 0.022, mats.brushedBrassMat);
  addLocalStrut(tub, 0, 0.84, -0.48, 0, 0.82, -0.24, 0.018, mats.brushedBrassMat);
  suite.add(tub);

  // B. Frameless Glass Walk-In Rain Shower (NE Corner)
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
  // Warm glowing recessed shower niche
  addBox(suite, 0.65, 0.02, 0.03, mats.warmCoveGlow, 7.62, 1.62, 0.05, false);

  // C. Wall-Hung WC (West Partition Wall)
  const wc = new THREE.Group();
  wc.position.set(4.74, 0, 2.66);
  const wcBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.34, 20), mats.ceramicWhite);
  wcBowl.scale.set(1.45, 1, 0.92);
  wcBowl.position.set(0.32, 0.36, 0);
  wcBowl.castShadow = true;
  wc.add(wcBowl);
  addBox(wc, 0.34, 0.34, 0.36, mats.ceramicWhite, 0.17, 0.36, 0);
  addBox(wc, 0.02, 0.15, 0.22, mats.brushedBrassMat, 0.01, 1.02, 0, false);
  suite.add(wc);

  // D. Floating Walnut & Marble Vanity with Backlit Honey Onyx Accent Wall (SE Corner)
  const vanity = new THREE.Group();
  vanity.position.set(7.72, 0, 3.02);
  addBox(vanity, 1.24, 0.44, 0.56, mats.darkWalnutMat, 0, 0.62, 0);
  addBox(vanity, 1.28, 0.05, 0.6, mats.marbleFloorMat, 0, 0.86, 0);
  addBox(vanity, 1.2, 0.02, 0.02, mats.brushedBrassMat, 0, 0.74, -0.29, false);
  // Harmonized backlit Onyx feature panel behind vanity mirror!
  const bathOnyx = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 2.9), mats.onyxWaveMat);
  bathOnyx.rotation.y = Math.PI;
  bathOnyx.position.set(0, 1.55, 0.305);
  vanity.add(bathOnyx);
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.14, 24), mats.ceramicWhite);
  basin.scale.set(1.25, 1, 0.88);
  basin.position.set(0, 0.95, -0.02);
  basin.castShadow = true;
  vanity.add(basin);
  addLocalStrut(vanity, 0, 0.88, 0.18, 0, 1.18, 0.18, 0.015, mats.brushedBrassMat);
  addLocalStrut(vanity, 0, 1.16, 0.18, 0, 1.12, 0.04, 0.013, mats.brushedBrassMat);
  const mHalo = new THREE.Mesh(new THREE.CircleGeometry(0.46, 32), mats.warmCoveGlow);
  mHalo.rotation.y = Math.PI;
  mHalo.position.set(0, 1.68, 0.285);
  vanity.add(mHalo);
  const mRim = new THREE.Mesh(new THREE.RingGeometry(0.415, 0.435, 32), mats.brushedBrassMat);
  mRim.rotation.y = Math.PI;
  mRim.position.set(0, 1.68, 0.268);
  vanity.add(mRim);
  const mDisk = new THREE.Mesh(new THREE.CircleGeometry(0.415, 32), mats.mirrorMat);
  mDisk.rotation.y = Math.PI;
  mDisk.position.set(0, 1.68, 0.27);
  vanity.add(mDisk);
  suite.add(vanity);

  addCircuitLight('suiteAmbient', 0xffeccf, 2.65, 7.2, 1.6, 6.5, 2.88, 1.7);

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
  // 8. CAMERA VIEWS (Default opens straight into the iconic "Onyx Wave" Hero View!)
  // =========================================================================
  const views = [
    { id: 'onyx_wall', name: 'Onyx Wave Wall', mode: 'walk', pos: [0.46, 1.48, Z_CENTER], target: [4.45, 1.64, Z_CENTER], showCeiling: true },
    { id: 'chandelier', name: 'Chandelier & Glow', mode: 'walk', pos: [0.68, 1.25, 3.92], target: [2.85, 2.68, Z_CENTER], showCeiling: true },
    { id: 'room_wide', name: 'Empty Room Shell', mode: 'walk', pos: [0.85, EYE_H, 5.45], target: [3.35, 1.45, 1.85], showCeiling: true },
    { id: 'window', name: 'Window & Drapes', mode: 'walk', pos: [2.65, EYE_H, 3.45], target: [1.85, 1.58, 0.05], showCeiling: true },
    { id: 'west_wall', name: 'Opposite Wall', mode: 'walk', pos: [3.85, EYE_H, 2.85], target: [0.08, 1.52, Z_CENTER], showCeiling: true },
    { id: 'dress', name: 'Walk-In Dress', mode: 'walk', pos: [4.35, EYE_H, 5.12], target: [7.2, 1.38, 4.65], showCeiling: true },
    { id: 'bathroom', name: 'Master Spa Bath', mode: 'walk', pos: [6.32, EYE_H, 2.75], target: [5.76, 0.96, 0.72], showCeiling: true },
    { id: 'dollhouse', name: 'Dollhouse 3D', mode: 'orbit', pos: [4.2, 9.8, 11.4], target: [4.2, 0.6, 3.05], showCeiling: false },
  ];

  // Exact CAD Wall & Fixed Architectural Collision AABBs (Bedroom floor is completely open!)
  const obstacles = [
    { minX: 4.32, maxX: 4.88, minZ: -0.2, maxZ: 4.55 }, // Central Spine Wall (open archway Z 4.55..6.10)
    { minX: 4.6, maxX: 5.95, minZ: 3.22, maxZ: 3.7 },   // Toilet/Dress wall West of door
    { minX: 6.85, maxX: 8.5, minZ: 3.22, maxZ: 3.7 },   // Toilet/Dress wall East of door
    { minX: 4.7, maxX: 8.4, minZ: 5.28, maxZ: 6.2 },    // Dress South Built-in Wardrobes
    { minX: 7.58, maxX: 8.4, minZ: 3.5, maxZ: 5.5 },    // Dress East Built-in Wardrobes
    { minX: 0.55, maxX: 3.5, minZ: -0.1, maxZ: 0.48 },  // North Built-in Window Sill Ledge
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
      sunInt: 1.85, sunColor: 0xfff1d6,
      hemiInt: 0.92, hemiColor: 0xfff7ea,
      ambInt: 0.24, bg: 0xebe4da,
      interiorBoost: 1.0, emissiveBoost: 1.0,
    },
    golden: {
      sunInt: 1.25, sunColor: 0xffb86b,
      hemiInt: 0.68, hemiColor: 0xffdfb8,
      ambInt: 0.19, bg: 0xd9c2a5,
      interiorBoost: 1.25, emissiveBoost: 1.15,
    },
    evening: {
      sunInt: 0.26, sunColor: 0xffa060,
      hemiInt: 0.44, hemiColor: 0x8f9ab5,
      ambInt: 0.14, bg: 0x161412,
      interiorBoost: 1.48, emissiveBoost: 1.25,
    },
    night: {
      sunInt: 0.04, sunColor: 0x445880,
      hemiInt: 0.22, hemiColor: 0x485675,
      ambInt: 0.08, bg: 0x0c0a09,
      interiorBoost: 1.65, emissiveBoost: 1.38,
    },
  };

  let currentMood = 'day';

  function syncLighting() {
    const m = lightingMoods[currentMood] || lightingMoods.day;
    sun.intensity = m.sunInt;
    sun.color.setHex(m.sunColor);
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
    mats.setCoveEmissive(circuits.coves.on);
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

  // Initialize finalized Warm Daylight Onyx Wave scene lighting
  syncLighting();

  return {
    views,
    walkableMeshes,
    clampWalkPosition,
    setCeilingVisible,
    setLightingMode,
    setCircuit,
    setWestWallStyle,
  };
}
