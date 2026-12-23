import * as THREE from 'three';

export const CEIL_H = 3.25;
export const EYE_H = 1.58;

// Suite inner coordinates (meters, exact match to CAD):
// Master Bedroom (14'-9" x 20'-0"): X 0.00..4.50, Z 0.00..6.10
// Spine Wall: X 4.50..4.70 (solid Z 0.00..4.50; open archway to Dress Z 4.50..6.10)
// Master Toilet (12'-1" x 11'-0"): X 4.70..8.38, Z 0.00..3.36
// Toilet/Dress Partition: Z 3.36..3.56 (doorway X 5.95..6.85)
// Walk-In Dress (12'-1" x 8'-3"): X 4.70..8.38, Z 3.56..6.10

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

function createSculptedPillowGeo(w, h, d) {
  const geo = new THREE.BoxGeometry(w, h, d, 12, 6, 12);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = x / (w * 0.5);
    const nz = z / (d * 0.5);
    const edge = Math.max(0.18, (1 - nx * nx * 0.72) * (1 - nz * nz * 0.72));
    const puff = 1 + (1 - nx * nx) * (1 - nz * nz) * 0.34;
    pos.setY(i, y * edge * puff + Math.sin(nx * 5 + nz * 3) * 0.006);
    const taper = 1 - Math.abs(nx * nz) * 0.08;
    pos.setX(i, x * taper);
    pos.setZ(i, z * taper);
  }
  geo.computeVertexNormals();
  return geo;
}

function createDrapedSheetGeo(w, h, d, overhang = 0.08) {
  const geo = new THREE.BoxGeometry(w, h, d, 18, 4, 18);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nz = z / (d * 0.5);
    const drop = Math.pow(Math.max(0, Math.abs(nz) - 0.82) / 0.18, 2) * overhang;
    const ripple = (Math.sin(z * 7.2 + x * 3.1) * 0.008 + Math.cos(x * 5.8) * 0.005) * (y > 0 ? 1 : 0.3);
    pos.setY(i, y - drop + ripple);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildMasterSuite(scene, mats) {
  const walkableMeshes = [];
  const interactiveMeshes = [];
  const ceilingGroup = new THREE.Group(); // Toggled off cleanly in Dollhouse 3D Plan view!
  scene.add(ceilingGroup);

  const suite = new THREE.Group();
  scene.add(suite);

  const lights = {
    sun: null,
    hemi: null,
    ambient: null,
    interior: [],
    baseIntensities: [],
  };

  function addRoomLight(color, intensity, distance, decay, x, y, z, parent = suite) {
    const l = new THREE.PointLight(color, intensity, distance, decay);
    l.position.set(x, y, z);
    parent.add(l);
    lights.interior.push(l);
    lights.baseIntensities.push(intensity);
    return l;
  }

  // --- LIGHTING RIG (Bright, luminous luxury villa daylight + warm 2700K architectural pools) ---
  const hemi = new THREE.HemisphereLight(0xfffaf2, 0xd8cec0, 1.08);
  scene.add(hemi);
  lights.hemi = hemi;

  const ambient = new THREE.AmbientLight(0xfff8ef, 0.32);
  scene.add(ambient);
  lights.ambient = ambient;

  const sun = new THREE.DirectionalLight(0xfff5e4, 1.95);
  sun.position.set(2.5, 9.5, -5.5);
  sun.target.position.set(3.5, 0.5, 3.0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 26;
  sun.shadow.camera.left = -7;
  sun.shadow.camera.right = 7;
  sun.shadow.camera.top = 7;
  sun.shadow.camera.bottom = -7;
  sun.shadow.bias = -0.0006;
  scene.add(sun, sun.target);
  lights.sun = sun;

  // --- ARCHITECTURAL BASE PLINTH & FLOORS (Walkable!) ---
  // Clean matte architectural surround beneath suite for Dollhouse view
  addBox(suite, 9.2, 0.24, 6.9, new THREE.MeshStandardMaterial({ color: 0xe6dfd5, roughness: 0.9 }), 4.19, -0.14, 3.05, false);

  // 1. Master Bedroom Floor (14'-9" x 20'-0": X 0..4.50, Z 0..6.10)
  const bedFloor = addBox(suite, 4.52, 0.04, 6.12, mats.bedroomFloorMat, 2.25, -0.02, 3.05);
  bedFloor.userData.walkable = true;
  bedFloor.userData.room = 'bedroom';
  walkableMeshes.push(bedFloor);

  // 2. Walk-In Dressing Floor (12'-1" x 8'-3": X 4.50..8.38, Z 3.56..6.10)
  const dressFloor = addBox(suite, 3.9, 0.04, 2.56, mats.marbleFloorMat, 6.44, -0.02, 4.83);
  dressFloor.userData.walkable = true;
  dressFloor.userData.room = 'dress';
  walkableMeshes.push(dressFloor);

  // 3. Master Bathroom Floor (12'-1" x 11'-0": X 4.70..8.38, Z 0.00..3.56)
  const bathFloor = addBox(suite, 3.7, 0.04, 3.58, mats.marbleFloorMat, 6.54, -0.02, 1.78);
  bathFloor.userData.walkable = true;
  bathFloor.userData.room = 'bathroom';
  walkableMeshes.push(bathFloor);

  // --- GARDEN VIEW BACKDROPS (hidden in Dollhouse 3D cutaway mode!) ---
  const backdropGroup = new THREE.Group();
  const northGarden = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 4.2), mats.gardenMat);
  northGarden.position.set(2.3, 1.9, -2.2);
  backdropGroup.add(northGarden);
  const eastGarden = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 3.8), mats.gardenMat);
  eastGarden.rotation.y = -Math.PI / 2;
  eastGarden.position.set(10.4, 1.8, 1.95);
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
  addBox(suite, 1.0, CEIL_H - 2.38, T, mats.wallPlasterMat, 0.77, 2.38 + (CEIL_H - 2.38) * 0.5, 6.2);
  // Luxury South-West Entrance Door (closed/slightly framed with brass lever)
  addBox(suite, 0.97, 2.36, 0.07, mats.wardrobeWoodMat, 0.77, 1.18, 6.13);
  addBox(suite, 1.04, 0.06, 0.12, mats.brushedBrassMat, 0.77, 2.38, 6.13);
  addBox(suite, 0.04, 0.18, 0.06, mats.brushedBrassMat, 1.14, 1.06, 6.08);

  // NORTH OUTER WALL (Z = -0.10, X: 0..8.38) with Large Bedroom Picture Window (X: 1.05..3.45, Y: 0.65..2.80)
  addBox(suite, 1.25, CEIL_H, T, mats.wallPlasterMat, 0.43, CEIL_H * 0.5, -0.1);
  addBox(suite, 2.4, 0.65, T, mats.wallPlasterMat, 2.25, 0.325, -0.1);
  addBox(suite, 2.4, CEIL_H - 2.8, T, mats.wallPlasterMat, 2.25, 2.8 + (CEIL_H - 2.8) * 0.5, -0.1);
  addBox(suite, 5.15, CEIL_H, T, mats.wallPlasterMat, 6.02, CEIL_H * 0.5, -0.1);
  // North Window Bronze Frame, Glass & Floor-to-Ceiling Luxury Curtains
  addBox(suite, 2.44, 0.06, 0.1, mats.darkBronzeFrame, 2.25, 0.67, -0.06);
  addBox(suite, 2.44, 0.06, 0.1, mats.darkBronzeFrame, 2.25, 2.78, -0.06);
  addBox(suite, 0.06, 2.15, 0.1, mats.darkBronzeFrame, 1.05, 1.72, -0.06);
  addBox(suite, 0.06, 2.15, 0.1, mats.darkBronzeFrame, 2.25, 1.72, -0.06);
  addBox(suite, 0.06, 2.15, 0.1, mats.darkBronzeFrame, 3.45, 1.72, -0.06);
  addBox(suite, 2.38, 2.08, 0.02, mats.showerGlassMat, 2.25, 1.72, -0.06, false);
  // Floor-to-ceiling sheer & champagne drapes framing the North window
  addBox(suite, 2.55, 2.95, 0.03, mats.sheerCurtainMat, 2.25, 1.48, 0.08, false);
  for (const cx of [0.85, 3.65]) {
    for (let fold = -2; fold <= 2; fold++) {
      const fMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 2.98, 10), mats.drapeCurtainMat);
      fMesh.position.set(cx + fold * 0.085, 1.49, 0.12 + (fold % 2) * 0.02);
      fMesh.castShadow = true;
      suite.add(fMesh);
    }
  }

  // EAST OUTER WALL (X = 8.48, Z: 0..6.10) with Bathroom Window (Z: 1.55..2.35, Y: 1.10..2.55)
  addBox(suite, T, CEIL_H, 1.75, mats.wallPlasterMat, 8.48, CEIL_H * 0.5, 0.68);
  addBox(suite, T, 1.1, 0.85, mats.wallPlasterMat, 8.48, 0.55, 1.95);
  addBox(suite, T, CEIL_H - 2.55, 0.85, mats.wallPlasterMat, 8.48, 2.55 + (CEIL_H - 2.55) * 0.5, 1.95);
  addBox(suite, T, CEIL_H, 3.95, mats.wallPlasterMat, 8.48, CEIL_H * 0.5, 4.32);
  // East Bathroom Window Frame & Glass
  addBox(suite, 0.1, 0.05, 0.84, mats.darkBronzeFrame, 8.42, 1.12, 1.95);
  addBox(suite, 0.1, 0.05, 0.84, mats.darkBronzeFrame, 8.42, 2.53, 1.95);
  addBox(suite, 0.02, 1.4, 0.8, mats.showerGlassMat, 8.42, 1.82, 1.95, false);

  // CENTRAL SPINE WALL (X = 4.60, solid Z 0.00..4.52; OPEN WALK-THROUGH ARCHWAY Z 4.52..6.10!)
  addBox(suite, T, CEIL_H, 4.52, mats.wallPlasterMat, 4.6, CEIL_H * 0.5, 2.26);
  // Overhead brass-trimmed architectural portal header above the Bedroom->Dress open archway!
  addBox(suite, T, CEIL_H - 2.48, 1.62, mats.wallPlasterMat, 4.6, 2.48 + (CEIL_H - 2.48) * 0.5, 5.31);
  addBox(suite, 0.24, 0.05, 1.6, mats.brushedBrassMat, 4.6, 2.48, 5.31);
  addBox(suite, 0.24, 2.48, 0.05, mats.brushedBrassMat, 4.6, 1.24, 4.53);

  // TOILET / DRESS PARTITION WALL (Z = 3.46, X: 4.70..8.38) with Doorway at X: 5.95..6.85
  addBox(suite, 1.28, CEIL_H, T, mats.wallPlasterMat, 5.34, CEIL_H * 0.5, 3.46);
  addBox(suite, 1.56, CEIL_H, T, mats.wallPlasterMat, 7.62, CEIL_H * 0.5, 3.46);
  addBox(suite, 0.94, CEIL_H - 2.38, T, mats.wallPlasterMat, 6.4, 2.38 + (CEIL_H - 2.38) * 0.5, 3.46);
  // Open Bathroom Door swung inward toward NE (exact CAD door swing!)
  addBox(suite, 0.05, 2.34, 0.86, mats.wardrobeWoodMat, 6.82, 1.17, 2.95);
  addBox(suite, 0.96, 0.05, 0.24, mats.brushedBrassMat, 6.4, 2.38, 3.46);

  // Marble cladding lining all interior Bathroom walls
  addBox(suite, 0.03, CEIL_H, 3.36, mats.bathWallMat, 4.72, CEIL_H * 0.5, 1.68);
  addBox(suite, 3.68, CEIL_H, 0.03, mats.bathWallMat, 6.54, CEIL_H * 0.5, 0.02);
  addBox(suite, 0.03, CEIL_H, 1.54, mats.bathWallMat, 8.36, CEIL_H * 0.5, 0.77);
  addBox(suite, 0.03, CEIL_H, 1.05, mats.bathWallMat, 8.36, CEIL_H * 0.5, 2.84);
  addBox(suite, 1.26, CEIL_H, 0.03, mats.bathWallMat, 5.33, CEIL_H * 0.5, 3.34);
  addBox(suite, 1.54, CEIL_H, 0.03, mats.bathWallMat, 7.61, CEIL_H * 0.5, 3.34);

  // Subtle baked-style AO shadow strips along key floor-wall junctions
  function addAO(w, x, z, rotY) {
    const ao = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.34), mats.aoStripMat);
    ao.position.set(x, 0.17, z);
    ao.rotation.y = rotY;
    suite.add(ao);
  }
  addAO(4.4, 0.02, 3.05, Math.PI / 2);
  addAO(4.3, 4.48, 2.25, -Math.PI / 2);
  addAO(3.6, 6.54, 0.04, 0);

  // =========================================================================
  // 1. MASTER BEDROOM FURNITURE (14'-9" x 20'-0")
  // =========================================================================
  // Theme-reactive East Headboard Feature Wall (X = 4.48, Z: 0.45..4.35)
  addBox(suite, 0.06, 2.95, 3.85, mats.featureWallMat, 4.47, 1.48, 2.55);
  // Brushed-brass vertical trim channels + concealed warm wall-wash strips
  for (const bz of [0.62, 1.48, 3.62, 4.42]) {
    addBox(suite, 0.08, 2.95, 0.035, mats.brushedBrassMat, 4.46, 1.48, bz);
  }
  addBox(suite, 0.04, 2.85, 0.03, mats.warmCoveGlow, 4.45, 1.48, 1.53, false);
  addBox(suite, 0.04, 2.85, 0.03, mats.warmCoveGlow, 4.45, 1.48, 3.57, false);

  // Grand Champagne Silk-Wool Area Rug under King Bed
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.85), mats.luxuryRug);
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(2.95, 0.008, 2.55);
  rug.receiveShadow = true;
  suite.add(rug);

  // Luxury King Bed against East Wall (Headboard at X=4.44, facing West!)
  const bed = new THREE.Group();
  bed.position.set(3.38, 0, 2.55);
  // Tall tufted upholstered headboard
  addBox(bed, 0.14, 1.38, 2.18, mats.accentVelvetMat, 0.98, 0.72, 0);
  addBox(bed, 0.06, 1.42, 2.24, mats.brushedBrassMat, 1.04, 0.72, 0);
  // Upholstered low platform frame
  addBox(bed, 2.12, 0.28, 2.04, mats.accentVelvetMat, -0.02, 0.14, 0);
  // Sculpted plump white linen duvet mattress
  const duvet = new THREE.Mesh(createDrapedSheetGeo(1.98, 0.28, 1.94, 0.07), mats.bedLinenMat);
  duvet.position.set(-0.04, 0.38, 0);
  duvet.castShadow = true;
  duvet.receiveShadow = true;
  bed.add(duvet);
  // Folded draped theme-accent velvet throw blanket at foot of bed (West end)
  const throwBlanket = new THREE.Mesh(createDrapedSheetGeo(0.68, 0.065, 2.02, 0.14), mats.accentVelvetMat);
  throwBlanket.position.set(-0.62, 0.54, 0);
  throwBlanket.castShadow = true;
  throwBlanket.receiveShadow = true;
  bed.add(throwBlanket);

  // Sculpted plush pillows (2 king sleeping pillows + 2 accent velvet cushions + 1 lumbar)
  const kingPilGeo = createSculptedPillowGeo(0.46, 0.24, 0.76);
  const accPilGeo = createSculptedPillowGeo(0.22, 0.34, 0.44);
  for (const pz of [-0.46, 0.46]) {
    const kp = new THREE.Mesh(kingPilGeo, mats.bedLinenMat);
    kp.position.set(0.68, 0.59, pz);
    kp.rotation.z = -0.26;
    kp.castShadow = true;
    bed.add(kp);
  }
  for (const pz of [-0.36, 0.36]) {
    const ap = new THREE.Mesh(accPilGeo, mats.accentVelvetMat);
    ap.position.set(0.44, 0.62, pz);
    ap.rotation.z = -0.22;
    ap.castShadow = true;
    bed.add(ap);
  }
  // Upholstered luxury bedroom bench at foot of King Bed
  addBox(bed, 0.46, 0.42, 1.48, mats.accentVelvetMat, -1.48, 0.23, 0);
  addBox(bed, 0.48, 0.04, 1.5, mats.brushedBrassMat, -1.48, 0.03, 0);
  suite.add(bed);

  // Two Symmetrical Bedside Nightstands + Sculpted Brass & Linen Table Lamps (exact CAD positions!)
  for (const nz of [1.14, 3.96]) {
    addBox(suite, 0.52, 0.46, 0.58, mats.wardrobeWoodMat, 4.18, 0.28, nz);
    addBox(suite, 0.54, 0.03, 0.6, mats.marbleFloorMat, 4.18, 0.52, nz);
    addBox(suite, 0.03, 0.02, 0.22, mats.brushedBrassMat, 3.91, 0.38, nz, false);
    // Lamp base & warm glowing linen shade
    const lBase = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.22, 16), mats.brushedBrassMat);
    lBase.position.set(4.18, 0.64, nz);
    suite.add(lBase);
    const lShade = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.22, 18), mats.warmCoveGlow);
    lShade.position.set(4.18, 0.84, nz);
    suite.add(lShade);
    addRoomLight(0xffe2b5, 1.4, 4.2, 1.8, 3.95, 0.92, nz);
  }

  // WEST WALL — Luxury TV Feature Wall, Floating Marble Console & Reading Nook
  addBox(suite, 0.05, 2.95, 2.85, mats.featureWallMat, 0.03, 1.48, 2.55);
  addBox(suite, 0.07, 2.95, 0.035, mats.brushedBrassMat, 0.04, 1.48, 1.12);
  addBox(suite, 0.07, 2.95, 0.035, mats.brushedBrassMat, 0.04, 1.48, 3.98);
  // Floating media console
  addBox(suite, 0.44, 0.36, 2.45, mats.wardrobeWoodMat, 0.24, 0.46, 2.55);
  addBox(suite, 0.46, 0.035, 2.48, mats.marbleFloorMat, 0.24, 0.65, 2.55);
  // Wall-mounted 65" Art TV
  addBox(suite, 0.05, 0.92, 1.58, mats.darkBronzeFrame, 0.08, 1.52, 2.55);
  const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.84), mats.tvMat);
  tvScreen.rotation.y = Math.PI / 2;
  tvScreen.position.set(0.11, 1.52, 2.55);
  suite.add(tvScreen);
  // Vertical brass wall sconces flanking TV
  for (const sz of [1.38, 3.72]) {
    addBox(suite, 0.04, 0.62, 0.04, mats.warmCoveGlow, 0.08, 1.55, sz, false);
  }

  // North-West Window Reading Armchair & Round Brass Side Table
  const chair = new THREE.Group();
  chair.position.set(0.75, 0, 0.78);
  chair.rotation.y = 0.72;
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 0.26, 20), mats.accentVelvetMat);
  seat.position.y = 0.28;
  seat.castShadow = true;
  chair.add(seat);
  const back = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.42, 20, 1, true, -Math.PI * 0.65, Math.PI * 1.3), mats.accentVelvetMat);
  back.position.y = 0.56;
  chair.add(back);
  const cBase = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.06, 20), mats.brushedBrassMat);
  cBase.position.y = 0.04;
  chair.add(cBase);
  suite.add(chair);
  // Side table
  const stTop = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 20), mats.marbleFloorMat);
  stTop.position.set(1.42, 0.52, 0.65);
  suite.add(stTop);
  const stLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.08, 0.52, 14), mats.brushedBrassMat);
  stLeg.position.set(1.42, 0.26, 0.65);
  suite.add(stLeg);

  // =========================================================================
  // 2. WALK-IN DRESSING ROOM ("DRESS" 12'-1" x 8'-3": X 4.70..8.38, Z 3.56..6.10)
  // =========================================================================
  // L-Shaped Full-Height Luxury Illuminated Wardrobes (EXACT hatched CAD layout!)
  // South Wall Run: X 4.76..8.34, Z 5.48..6.08
  addBox(suite, 3.58, 2.86, 0.58, mats.wardrobeWoodMat, 6.55, 1.43, 5.79);
  // Illuminated bronze-tinted glass showcase bays along South wardrobe
  for (let bay = 0; bay < 5; bay++) {
    const bx = 5.12 + bay * 0.7;
    // Vertical brass frame dividers & long luxury vertical pulls
    addBox(suite, 0.025, 2.82, 0.04, mats.brushedBrassMat, bx - 0.34, 1.43, 5.49, false);
    addBox(suite, 0.02, 0.85, 0.04, mats.brushedBrassMat, bx + 0.26, 1.32, 5.48, false);
    if (bay === 1 || bay === 2 || bay === 3) {
      // Glowing interior glass display bay with warm shelf strips
      addBox(suite, 0.62, 2.66, 0.02, mats.tintedWardrobeGlass, bx, 1.42, 5.49, false);
      for (const sy of [0.65, 1.25, 1.95, 2.55]) {
        addBox(suite, 0.58, 0.02, 0.02, mats.warmCoveGlow, bx, sy, 5.51, false);
      }
    }
  }
  // East Wall Run: X 7.78..8.36, Z 3.58..5.48
  addBox(suite, 0.58, 2.86, 1.9, mats.wardrobeWoodMat, 8.07, 1.43, 4.53);
  for (let bay = 0; bay < 3; bay++) {
    const bz = 3.92 + bay * 0.62;
    addBox(suite, 0.04, 2.82, 0.025, mats.brushedBrassMat, 7.77, 1.43, bz - 0.3, false);
    addBox(suite, 0.04, 0.85, 0.02, mats.brushedBrassMat, 7.76, 1.32, bz + 0.22, false);
    if (bay === 1) {
      addBox(suite, 0.02, 2.66, 0.56, mats.tintedWardrobeGlass, 7.77, 1.42, bz, false);
      for (const sy of [0.85, 1.65, 2.45]) {
        addBox(suite, 0.02, 0.02, 0.52, mats.warmCoveGlow, 7.79, sy, bz, false);
      }
    }
  }

  // Center Velvet Dressing Ottoman & Full-Length Brass Mirror
  const ott = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.42, 24), mats.accentVelvetMat);
  ott.position.set(6.25, 0.24, 4.65);
  ott.castShadow = true;
  suite.add(ott);
  const ottRim = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.49, 0.06, 24), mats.brushedBrassMat);
  ottRim.position.set(6.25, 0.03, 4.65);
  suite.add(ottRim);

  // Full-length brass mirror on Dress North wall left of Bathroom door (X = 5.32, Z = 3.58)
  addBox(suite, 0.78, 2.15, 0.04, mats.brushedBrassMat, 5.32, 1.18, 3.58);
  addBox(suite, 0.7, 2.07, 0.05, mats.mirrorMat, 5.32, 1.18, 3.59, false);

  addRoomLight(0xffe8c4, 2.6, 6.8, 1.6, 6.3, 2.82, 4.65);

  // =========================================================================
  // 3. MASTER SPA BATHROOM ("TOILET" 12'-1" x 11'-0": X 4.70..8.38, Z 0.00..3.36)
  // =========================================================================
  // A. FREESTANDING SCULPTURAL BATHTUB — North-West Alcove (exact CAD oval: X 4.88..6.62, Z 0.26..1.16!)
  const tub = new THREE.Group();
  tub.position.set(5.76, 0, 0.72);
  const tubOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.4, 0.58, 32), mats.ceramicWhite);
  tubOuter.scale.set(1.82, 1, 0.92);
  tubOuter.position.y = 0.29;
  tubOuter.castShadow = true;
  tubOuter.receiveShadow = true;
  tub.add(tubOuter);
  const tubInner = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.33, 0.52, 28), new THREE.MeshStandardMaterial({ color: 0xedeae4, roughness: 0.2 }));
  tubInner.scale.set(1.78, 1, 0.86);
  tubInner.position.y = 0.34;
  tub.add(tubInner);
  // Floor-mounted brushed-brass sculptural tub filler faucet
  addLocalStrut(tub, 0, 0, -0.48, 0, 0.84, -0.48, 0.022, mats.brushedBrassMat);
  addLocalStrut(tub, 0, 0.84, -0.48, 0, 0.82, -0.24, 0.018, mats.brushedBrassMat);
  // Teak bath caddy tray across tub with glowing spa candle
  addBox(tub, 0.24, 0.025, 0.82, mats.wardrobeWoodMat, 0.2, 0.6, 0);
  const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.1, 12), mats.warmCoveGlow);
  candle.position.set(0.2, 0.66, 0.15);
  tub.add(candle);
  suite.add(tub);

  // B. FRAMELESS GLASS WALK-IN RAIN SHOWER — North-East Corner (exact CAD box: X 6.85..8.36, Z 0.02..1.42!)
  // Low marble shower curb & dark brass floor drain
  addBox(suite, 1.52, 0.04, 0.08, mats.marbleFloorMat, 7.6, 0.02, 1.42);
  addBox(suite, 0.08, 0.04, 1.42, mats.marbleFloorMat, 6.85, 0.02, 0.72);
  addBox(suite, 0.28, 0.01, 0.28, mats.brushedBrassMat, 7.62, 0.008, 0.72, false);
  // Frameless glass shower screen separating Tub (West) and Main Bath (South)
  addBox(suite, 0.025, 2.38, 1.4, mats.showerGlassMat, 6.85, 1.2, 0.72, false);
  addBox(suite, 0.82, 2.38, 0.025, mats.showerGlassMat, 7.26, 1.2, 1.42, false);
  addBox(suite, 0.035, 2.4, 0.035, mats.brushedBrassMat, 6.85, 1.2, 1.42);
  // Brushed-brass rain shower ceiling head & wall mixer
  addLocalStrut(suite, 7.62, 3.05, 0.72, 7.62, 2.52, 0.72, 0.016, mats.brushedBrassMat);
  const rainHead = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.025, 24), mats.brushedBrassMat);
  rainHead.position.set(7.62, 2.5, 0.72);
  suite.add(rainHead);
  addBox(suite, 0.12, 0.26, 0.04, mats.brushedBrassMat, 7.62, 1.18, 0.05);

  // C. WALL-HUNG LUXURY WC / TOILET — West Partition Wall (exact red CAD icon: X = 4.74, Z = 2.66!)
  const wc = new THREE.Group();
  wc.position.set(4.74, 0, 2.66);
  const wcBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.34, 20), mats.ceramicWhite);
  wcBowl.scale.set(1.45, 1, 0.92);
  wcBowl.position.set(0.32, 0.36, 0);
  wcBowl.castShadow = true;
  wc.add(wcBowl);
  addBox(wc, 0.34, 0.34, 0.36, mats.ceramicWhite, 0.17, 0.36, 0);
  addBox(wc, 0.02, 0.15, 0.22, mats.brushedBrassMat, 0.01, 1.02, 0, false); // Brass flush plate
  suite.add(wc);

  // D. FLOATING MARBLE VANITY, VESSEL BASIN & BACKLIT MIRROR — South-East Corner (exact red CAD icon: X 7.12..8.34, Z 2.42..3.32!)
  const vanity = new THREE.Group();
  vanity.position.set(7.72, 0, 3.02);
  addBox(vanity, 1.24, 0.44, 0.56, mats.wardrobeWoodMat, 0, 0.62, 0);
  addBox(vanity, 1.28, 0.05, 0.6, mats.marbleFloorMat, 0, 0.86, 0);
  addBox(vanity, 1.2, 0.02, 0.02, mats.brushedBrassMat, 0, 0.74, -0.29, false);
  // Sculpted white ceramic vessel basin & tall brushed-brass mixer faucet
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.14, 24), mats.ceramicWhite);
  basin.scale.set(1.25, 1, 0.88);
  basin.position.set(0, 0.95, -0.02);
  basin.castShadow = true;
  vanity.add(basin);
  addLocalStrut(vanity, 0, 0.88, 0.18, 0, 1.18, 0.18, 0.015, mats.brushedBrassMat);
  addLocalStrut(vanity, 0, 1.16, 0.18, 0, 1.12, 0.04, 0.013, mats.brushedBrassMat);
  // Backlit floating pill/round vanity mirror on South bathroom wall (Z = 3.31)
  const mHalo = new THREE.Mesh(new THREE.CircleGeometry(0.46, 32), mats.warmCoveGlow);
  mHalo.rotation.y = Math.PI;
  mHalo.position.set(0, 1.68, 0.295);
  vanity.add(mHalo);
  const mDisk = new THREE.Mesh(new THREE.CircleGeometry(0.42, 32), mats.mirrorMat);
  mDisk.rotation.y = Math.PI;
  mDisk.position.set(0, 1.68, 0.28);
  vanity.add(mDisk);
  suite.add(vanity);

  addRoomLight(0xfff1dc, 2.8, 7.2, 1.6, 6.5, 2.88, 1.7);

  // =========================================================================
  // 4. CEILINGS & LIVE-SWAPPABLE FALSE CEILING STYLES (Hidden in Dollhouse Mode!)
  // =========================================================================
  // Base roof slab above Dress & Bathroom
  addBox(ceilingGroup, 3.85, 0.18, 6.26, mats.ceilingPlasterMat, 6.55, CEIL_H + 0.08, 3.05, false);
  // Subtle recessed cove drop in Dress & Bathroom
  addBox(ceilingGroup, 3.68, 0.16, 0.32, mats.ceilingPlasterMat, 6.54, CEIL_H - 0.08, 0.16, false);
  addBox(ceilingGroup, 3.68, 0.16, 0.32, mats.ceilingPlasterMat, 6.54, CEIL_H - 0.08, 3.2, false);
  addBox(ceilingGroup, 3.68, 0.16, 0.32, mats.ceilingPlasterMat, 6.54, CEIL_H - 0.08, 3.72, false);
  addBox(ceilingGroup, 3.68, 0.16, 0.32, mats.ceilingPlasterMat, 6.54, CEIL_H - 0.08, 5.94, false);
  addBox(ceilingGroup, 3.2, 0.02, 0.03, mats.warmCoveGlow, 6.54, CEIL_H - 0.04, 0.33, false);
  addBox(ceilingGroup, 3.2, 0.02, 0.03, mats.warmCoveGlow, 6.54, CEIL_H - 0.04, 3.03, false);

  // Master Bedroom Base Structural Slab
  addBox(ceilingGroup, 4.72, 0.18, 6.26, mats.ceilingPlasterMat, 2.26, CEIL_H + 0.08, 3.05, false);

  // --- 4 LIVE FALSE CEILING PRESETS FOR MASTER BEDROOM ---
  const ceilingStyles = {};

  // Style 1: Oval Brushed-Brass Recessed Ceiling & Cascading Crystal Wave Chandelier
  const cOval = new THREE.Group();
  {
    // Outer dropped gypsum surround
    addBox(cOval, 4.5, 0.22, 1.35, mats.ceilingPlasterMat, 2.25, CEIL_H - 0.11, 0.67, false);
    addBox(cOval, 4.5, 0.22, 1.65, mats.ceilingPlasterMat, 2.25, CEIL_H - 0.11, 5.27, false);
    addBox(cOval, 0.72, 0.22, 3.1, mats.ceilingPlasterMat, 0.36, CEIL_H - 0.11, 2.85, false);
    addBox(cOval, 0.72, 0.22, 3.1, mats.ceilingPlasterMat, 4.14, CEIL_H - 0.11, 2.85, false);
    // Oval brushed-brass recessed rim + glowing golden cove halo
    const ovalRim = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.085, 16, 48), mats.brushedBrassMat);
    ovalRim.rotation.x = Math.PI / 2;
    ovalRim.scale.set(1.12, 1.35, 1);
    ovalRim.position.set(2.25, CEIL_H - 0.16, 2.7);
    cOval.add(ovalRim);
    const ovalHalo = new THREE.Mesh(new THREE.TorusGeometry(1.24, 0.028, 12, 48), mats.warmCoveGlow);
    ovalHalo.rotation.x = Math.PI / 2;
    ovalHalo.scale.set(1.12, 1.35, 1);
    ovalHalo.position.set(2.25, CEIL_H - 0.12, 2.7);
    cOval.add(ovalHalo);
    // Brushed-gold domed inner recess disc
    const goldDisc = new THREE.Mesh(new THREE.CircleGeometry(1.26, 44), mats.brushedBrassMat);
    goldDisc.rotation.x = Math.PI / 2;
    goldDisc.scale.set(1.12, 1.35, 1);
    goldDisc.position.set(2.25, CEIL_H - 0.02, 2.7);
    cOval.add(goldDisc);
    // Cascading Crystal Wave Chandelier!
    for (let ring = 0; ring < 2; ring++) {
      const count = ring === 0 ? 28 : 16;
      const rx = ring === 0 ? 0.68 : 0.38;
      const rz = ring === 0 ? 0.96 : 0.56;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const dropLen = 0.28 + Math.sin(a * 3 + ring) * 0.1 + (ring === 1 ? 0.12 : 0);
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.008, dropLen, 6), mats.crystalMat);
        rod.position.set(2.25 + Math.cos(a) * rx, CEIL_H - 0.18 - dropLen * 0.5, 2.7 + Math.sin(a) * rz);
        cOval.add(rod);
      }
    }
    const brassBand = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.024, 10, 36), mats.brushedBrassMat);
    brassBand.rotation.x = Math.PI / 2;
    brassBand.scale.set(1, 1.38, 1);
    brassBand.position.set(2.25, CEIL_H - 0.24, 2.7);
    cOval.add(brassBand);
  }
  ceilingGroup.add(cOval);
  ceilingStyles.oval = cOval;

  // Style 2: Champagne-Beige Stepped Tray Ceiling with Warm Indirect Cove & Drum Pendant
  const cTray = new THREE.Group();
  {
    addBox(cTray, 4.5, 0.24, 0.68, mats.ceilingPlasterMat, 2.25, CEIL_H - 0.12, 0.34, false);
    addBox(cTray, 4.5, 0.24, 0.68, mats.ceilingPlasterMat, 2.25, CEIL_H - 0.12, 5.76, false);
    addBox(cTray, 0.68, 0.24, 4.74, mats.ceilingPlasterMat, 0.34, CEIL_H - 0.12, 3.05, false);
    addBox(cTray, 0.68, 0.24, 4.74, mats.ceilingPlasterMat, 4.16, CEIL_H - 0.12, 3.05, false);
    // Warm golden perimeter cove LED strips
    addBox(cTray, 3.16, 0.025, 0.03, mats.warmCoveGlow, 2.25, CEIL_H - 0.1, 0.7, false);
    addBox(cTray, 3.16, 0.025, 0.03, mats.warmCoveGlow, 2.25, CEIL_H - 0.1, 5.4, false);
    addBox(cTray, 0.03, 0.025, 4.7, mats.warmCoveGlow, 0.7, CEIL_H - 0.1, 3.05, false);
    addBox(cTray, 0.03, 0.025, 4.7, mats.warmCoveGlow, 3.8, CEIL_H - 0.1, 3.05, false);
    // Sculpted modern champagne-fabric & brass drum pendant chandelier
    addLocalStrut(cTray, 2.25, CEIL_H, 2.65, 2.25, CEIL_H - 0.56, 2.65, 0.01, mats.brushedBrassMat);
    const drum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.46, 0.24, 28, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xe8dcc8, roughness: 0.7, side: THREE.DoubleSide })
    );
    drum.position.set(2.25, CEIL_H - 0.62, 2.65);
    cTray.add(drum);
    const drumBrass = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.015, 10, 32), mats.brushedBrassMat);
    drumBrass.rotation.x = Math.PI / 2;
    drumBrass.position.set(2.25, CEIL_H - 0.74, 2.65);
    cTray.add(drumBrass);
    const diffuser = new THREE.Mesh(new THREE.CircleGeometry(0.44, 28), mats.warmCoveGlow);
    diffuser.rotation.x = Math.PI / 2;
    diffuser.position.set(2.25, CEIL_H - 0.68, 2.65);
    cTray.add(diffuser);
  }
  cTray.visible = false;
  ceilingGroup.add(cTray);
  ceilingStyles.tray = cTray;

  // Style 3: Royal Versailles Coffered Gold Ceiling & Multi-Tiered Crystal Chandelier
  const cVers = new THREE.Group();
  {
    for (const cx of [0.22, 2.25, 4.28]) {
      addBox(cVers, 0.24, 0.2, 6.1, mats.ceilingPlasterMat, cx, CEIL_H - 0.1, 3.05, false);
      addBox(cVers, 0.26, 0.025, 6.08, mats.brushedBrassMat, cx, CEIL_H - 0.2, 3.05, false);
    }
    for (const cz of [0.22, 2.05, 4.05, 5.88]) {
      addBox(cVers, 4.5, 0.2, 0.24, mats.ceilingPlasterMat, 2.25, CEIL_H - 0.1, cz, false);
      addBox(cVers, 4.48, 0.025, 0.26, mats.brushedBrassMat, 2.25, CEIL_H - 0.2, cz, false);
    }
    // Tiered Palace Crystal Chandelier
    addLocalStrut(cVers, 2.25, CEIL_H, 2.65, 2.25, CEIL_H - 0.85, 2.65, 0.018, mats.brushedBrassMat);
    for (const [rad, yOff] of [[0.52, -0.52], [0.34, -0.72], [0.16, -0.88]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.018, 10, 32), mats.brushedBrassMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(2.25, CEIL_H + yOff, 2.65);
      cVers.add(ring);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const drop = new THREE.Mesh(new THREE.OctahedronGeometry(0.032), mats.crystalMat);
        drop.position.set(2.25 + Math.cos(a) * rad, CEIL_H + yOff - 0.06, 2.65 + Math.sin(a) * rad);
        cVers.add(drop);
      }
    }
  }
  cVers.visible = false;
  ceilingGroup.add(cVers);
  ceilingStyles.versailles = cVers;

  // Style 4: Deep Recessed Starry-Sky Galaxy Ceiling with Dual Linear Warm LED Coves
  const cStar = new THREE.Group();
  {
    addBox(cStar, 4.5, 0.26, 0.82, mats.ceilingPlasterMat, 2.25, CEIL_H - 0.13, 0.41, false);
    addBox(cStar, 4.5, 0.26, 0.82, mats.ceilingPlasterMat, 2.25, CEIL_H - 0.13, 5.69, false);
    addBox(cStar, 0.72, 0.26, 4.46, mats.ceilingPlasterMat, 0.36, CEIL_H - 0.13, 3.05, false);
    addBox(cStar, 0.72, 0.26, 4.46, mats.ceilingPlasterMat, 4.14, CEIL_H - 0.13, 3.05, false);
    // Glowing recessed galaxy panel
    const starPlane = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 4.46), mats.starryCeilingMat);
    starPlane.rotation.x = Math.PI / 2;
    starPlane.position.set(2.25, CEIL_H - 0.02, 3.05);
    cStar.add(starPlane);
    // Crisp golden perimeter LED cove
    addBox(cStar, 3.1, 0.025, 0.03, mats.warmCoveGlow, 2.25, CEIL_H - 0.22, 0.84, false);
    addBox(cStar, 3.1, 0.025, 0.03, mats.warmCoveGlow, 2.25, CEIL_H - 0.22, 5.26, false);
    addBox(cStar, 0.03, 0.025, 4.42, mats.warmCoveGlow, 0.74, CEIL_H - 0.22, 3.05, false);
    addBox(cStar, 0.03, 0.025, 4.42, mats.warmCoveGlow, 3.76, CEIL_H - 0.22, 3.05, false);
  }
  cStar.visible = false;
  ceilingGroup.add(cStar);
  ceilingStyles.starry = cStar;

  // Main Bedroom Warm Architectural Chandelier & Ambient Pool Lights
  addRoomLight(0xffe9c8, 3.4, 9.5, 1.5, 2.25, 2.55, 2.7);
  addRoomLight(0xfff1dc, 1.8, 7.5, 1.6, 2.1, 2.65, 5.1);

  // =========================================================================
  // 7 NAMED CAMERA VIEWS (Dollhouse 3D Floor Plan + 6 Interior Room Views!)
  // =========================================================================
  const views = [
    { id: 'dollhouse', name: 'Dollhouse 3D', mode: 'orbit', pos: [4.2, 9.8, 11.4], target: [4.2, 0.6, 3.05], showCeiling: false },
    { id: 'bedroom', name: 'Master Bedroom', mode: 'walk', pos: [0.95, EYE_H, 5.25], target: [3.45, 1.15, 2.35], showCeiling: true },
    { id: 'bed_wall', name: 'King Bed & Ceiling', mode: 'walk', pos: [0.75, EYE_H, 2.55], target: [4.1, 1.55, 2.55], showCeiling: true },
    { id: 'tv_lounge', name: 'TV & Window Nook', mode: 'walk', pos: [3.65, EYE_H, 4.55], target: [0.45, 1.25, 1.85], showCeiling: true },
    { id: 'dress', name: 'Walk-In Dress', mode: 'walk', pos: [4.35, EYE_H, 5.12], target: [7.2, 1.35, 4.65], showCeiling: true },
    { id: 'bathroom', name: 'Master Bath & Tub', mode: 'walk', pos: [6.4, EYE_H, 2.75], target: [5.76, 0.92, 0.72], showCeiling: true },
    { id: 'vanity', name: 'Vanity & Shower', mode: 'walk', pos: [5.95, EYE_H, 1.55], target: [7.68, 1.25, 2.65], showCeiling: true },
  ];

  // Exact CAD Wall & Fixture Collision AABBs
  const obstacles = [
    { minX: 4.32, maxX: 4.88, minZ: -0.2, maxZ: 4.55 }, // Central Spine Wall (open Z 4.55..6.10!)
    { minX: 4.6, maxX: 5.95, minZ: 3.22, maxZ: 3.7 }, // Toilet/Dress wall West of door
    { minX: 6.85, maxX: 8.5, minZ: 3.22, maxZ: 3.7 }, // Toilet/Dress wall East of door
    { minX: 4.7, maxX: 8.4, minZ: 5.28, maxZ: 6.2 }, // Dress South Wardrobes
    { minX: 7.58, maxX: 8.4, minZ: 3.5, maxZ: 5.5 }, // Dress East Wardrobes
    { minX: 2.25, maxX: 4.5, minZ: 1.45, maxZ: 3.65 }, // King Bed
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

  function setCeilingStyle(styleKey) {
    Object.entries(ceilingStyles).forEach(([k, grp]) => {
      grp.visible = k === styleKey;
    });
  }

  function setCeilingVisible(v) {
    ceilingGroup.visible = v;
    backdropGroup.visible = v;
  }

  function setLightingMode(mode) {
    if (mode === 'evening') {
      sun.intensity = 0.35;
      sun.color.setHex(0xffb478);
      hemi.intensity = 0.55;
      hemi.color.setHex(0x8899bb);
      ambient.intensity = 0.18;
      scene.background = new THREE.Color(0x161920);
      lights.interior.forEach((l, i) => { l.intensity = lights.baseIntensities[i] * 1.45; });
    } else {
      sun.intensity = 1.95;
      sun.color.setHex(0xfff5e4);
      hemi.intensity = 1.08;
      hemi.color.setHex(0xfffaf2);
      ambient.intensity = 0.32;
      scene.background = new THREE.Color(0xebe6de);
      lights.interior.forEach((l, i) => { l.intensity = lights.baseIntensities[i]; });
    }
  }

  return {
    views,
    walkableMeshes,
    interactiveMeshes,
    clampWalkPosition,
    setCeilingStyle,
    setCeilingVisible,
    setLightingMode,
  };
}
