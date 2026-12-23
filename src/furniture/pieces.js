import * as THREE from 'three';

function makePillowGeo(w, h, d) {
  const geo = new THREE.BoxGeometry(w, h, d, 14, 6, 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = x / (w * 0.5);
    const nz = z / (d * 0.5);
    const edge = Math.max(0.16, (1 - nx * nx * 0.72) * (1 - nz * nz * 0.72));
    const puff = 1 + (1 - nx * nx) * (1 - nz * nz) * 0.38;
    pos.setY(i, y * edge * puff + Math.sin(nx * 5 + nz * 3) * 0.005);
    const taper = 1 - Math.abs(nx * nz) * 0.08;
    pos.setX(i, x * taper);
    pos.setZ(i, z * taper);
  }
  geo.computeVertexNormals();
  return geo;
}

function makeRoundedSlabGeo(w, h, d, r = 0.08) {
  const s = new THREE.Shape();
  const hw = w * 0.5;
  const hd = d * 0.5;
  const rr = Math.min(r, hw * 0.45, hd * 0.45);
  s.moveTo(-hw + rr, -hd);
  s.lineTo(hw - rr, -hd);
  s.quadraticCurveTo(hw, -hd, hw, -hd + rr);
  s.lineTo(hw, hd - rr);
  s.quadraticCurveTo(hw, hd, hw - rr, hd);
  s.lineTo(-hw + rr, hd);
  s.quadraticCurveTo(-hw, hd, -hw, hd - rr);
  s.lineTo(-hw, -hd + rr);
  s.quadraticCurveTo(-hw, -hd, -hw + rr, -hd);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.01, h - 0.04),
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 5,
    curveSegments: 20,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

function addGoldRibbon(parent, pts, radius, mat, closed = false) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed, 'centripetal');
  const geo = new THREE.TubeGeometry(curve, Math.max(48, pts.length * 14), radius, 12, closed);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addFloralVase(parent, mats, x, y, z, scale = 1) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);

  // Ceramic rounded vase
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.055, 0.0),
    new THREE.Vector2(0.088, 0.055),
    new THREE.Vector2(0.075, 0.13),
    new THREE.Vector2(0.042, 0.165),
    new THREE.Vector2(0.048, 0.18),
  ];
  const vase = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), mats.ceramicTaupe);
  vase.castShadow = true;
  g.add(vase);

  // Delicate curved floral branches with white blossoms & sage leaves
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.2;
    const spread = 0.08 + (i % 3) * 0.055;
    const topY = 0.28 + (i % 3) * 0.065;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.15, 0),
      new THREE.Vector3(Math.cos(a) * spread * 0.6, 0.22 + (i % 2) * 0.03, Math.sin(a) * spread * 0.6),
      new THREE.Vector3(Math.cos(a) * spread, topY, Math.sin(a) * spread),
    ]);
    const stem = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.003, 5, false), mats.stemDark);
    g.add(stem);
    for (let k = 0; k < 3; k++) {
      const pt = curve.getPoint(0.55 + k * 0.22);
      const bl = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 6), k === 0 ? mats.leafSage : mats.petalCream);
      bl.position.copy(pt);
      bl.scale.set(1.2, 0.7, 1.0);
      g.add(bl);
    }
  }
  parent.add(g);
  return g;
}

function enableShadows(group) {
  group.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return group;
}

// =========================================================================
// PIECE 01: SCULPTURAL WAVE KING BED
// =========================================================================
export function buildWaveKingBed(mats) {
  const g = new THREE.Group();
  g.name = 'Sculptural_Wave_King_Bed';

  // 1. Asymmetrical Sweeping Walnut Headboard Outer Silhouette (X: -1.48..+1.48, Y: 0..1.66)
  const hbShape = new THREE.Shape();
  hbShape.moveTo(-1.26, 0.12);
  hbShape.bezierCurveTo(-1.38, 0.65, -1.56, 1.32, -1.26, 1.6);
  hbShape.bezierCurveTo(-0.88, 1.84, -0.25, 1.56, 0.35, 1.42);
  hbShape.bezierCurveTo(0.88, 1.3, 1.38, 1.56, 1.48, 1.18);
  hbShape.bezierCurveTo(1.56, 0.85, 1.34, 0.42, 1.24, 0.12);
  hbShape.closePath();

  const hbGeo = new THREE.ExtrudeGeometry(hbShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.035,
    bevelSegments: 8,
    curveSegments: 36,
  });
  const hbMesh = new THREE.Mesh(hbGeo, mats.walnut);
  hbMesh.position.set(0, 0, -1.16);
  g.add(hbMesh);

  // Flowing Cream-Leather Upper Wave Cushion across right-center crest
  const upperLeather = new THREE.Shape();
  upperLeather.moveTo(-0.98, 1.56);
  upperLeather.bezierCurveTo(-0.42, 1.66, 0.15, 1.38, 0.72, 1.36);
  upperLeather.bezierCurveTo(1.16, 1.35, 1.42, 1.32, 1.42, 1.08);
  upperLeather.bezierCurveTo(1.12, 1.22, 0.56, 1.15, 0.05, 1.24);
  upperLeather.bezierCurveTo(-0.4, 1.32, -0.78, 1.42, -0.98, 1.56);
  const ulMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(upperLeather, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.015, bevelSegments: 5, curveSegments: 28 }),
    mats.creamLeather
  );
  ulMesh.position.set(0, 0, -1.01);
  g.add(ulMesh);

  // Vertically Channel-Tufted Cream Leather Bolsters on Left Wave (6 sculpted channels!)
  for (let i = 0; i < 6; i++) {
    const x = -0.94 + i * 0.18;
    const topH = 1.52 - i * 0.075 - Math.abs(i - 1.5) * 0.03;
    const h = topH - 0.52;
    const chan = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.088, Math.max(0.35, h - 0.18), 10, 16),
      mats.creamLeather
    );
    chan.scale.set(1.02, 1.0, 0.48);
    chan.position.set(x, 0.52 + h * 0.5, -0.98);
    chan.rotation.z = 0.07 - i * 0.018;
    g.add(chan);
  }

  // Lower Right Flowing Cream-Leather Wave Cushion behind pillows
  const lowRight = new THREE.Shape();
  lowRight.moveTo(0.08, 0.5);
  lowRight.bezierCurveTo(0.42, 0.96, 0.92, 1.04, 1.24, 0.72);
  lowRight.lineTo(1.18, 0.42);
  lowRight.lineTo(0.08, 0.42);
  lowRight.closePath();
  const lrMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(lowRight, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.018, bevelSegments: 5, curveSegments: 24 }),
    mats.creamLeather
  );
  lrMesh.position.set(0, 0, -1.01);
  g.add(lrMesh);

  // Sweeping Brushed-Gold 3D Ribbons tracing the Headboard Waves!
  addGoldRibbon(g, [
    [-1.28, 0.22, -0.99], [-1.36, 0.95, -0.99], [-1.24, 1.58, -0.99],
    [-0.65, 1.66, -0.99], [0.08, 1.44, -0.99], [0.85, 1.38, -0.99],
    [1.42, 1.24, -0.99], [1.34, 0.58, -0.99],
  ], 0.02, mats.brushedGold);
  addGoldRibbon(g, [
    [-1.15, 1.52, -0.96], [-0.45, 1.38, -0.96], [0.28, 1.18, -0.96],
    [0.98, 1.18, -0.96], [1.4, 1.04, -0.96],
  ], 0.017, mats.brushedGold);
  addGoldRibbon(g, [
    [0.05, 0.62, -0.95], [0.58, 0.98, -0.95], [1.22, 0.78, -0.95],
  ], 0.015, mats.brushedGold);

  // 2. Curved Walnut & Cream-Leather Chamfered Platform Base (2.18m W x 2.22m D)
  const baseWalnut = new THREE.Mesh(makeRoundedSlabGeo(2.18, 0.34, 2.18, 0.22), mats.walnut);
  baseWalnut.position.set(0, 0.19, 0.02);
  g.add(baseWalnut);

  // Sculpted cream-leather corner accents + swept gold corner trim on footboard
  const footTrim = new THREE.Mesh(makeRoundedSlabGeo(2.22, 0.06, 2.22, 0.24), mats.creamLeather);
  footTrim.position.set(0, 0.36, 0.02);
  g.add(footTrim);

  addGoldRibbon(g, [
    [-1.08, 0.06, 0.92], [-1.02, 0.34, 1.08], [0, 0.37, 1.12],
    [1.02, 0.34, 1.08], [1.08, 0.06, 0.92],
  ], 0.016, mats.brushedGold);

  // 3. Plush Mattress, Layered Linen Duvet & Ribbed Draped Throw Blanket
  const mattress = new THREE.Mesh(makeRoundedSlabGeo(1.94, 0.3, 2.02, 0.14), mats.beddingLinen);
  mattress.position.set(0, 0.52, -0.02);
  g.add(mattress);

  // Folded ribbed taupe throw blanket cascading gracefully over the left-front side (exact reference detail!)
  const throwTop = new THREE.Mesh(makeRoundedSlabGeo(0.56, 0.05, 1.48, 0.08), mats.ribbedThrow);
  throwTop.position.set(-0.74, 0.68, 0.12);
  g.add(throwTop);
  const throwDrop = new THREE.Mesh(makeRoundedSlabGeo(0.06, 0.42, 1.44, 0.04), mats.ribbedThrow);
  throwDrop.position.set(-1.0, 0.47, 0.12);
  throwDrop.rotation.z = 0.08;
  g.add(throwDrop);

  // Layered Sculpted Pillows (2 King back + 2 Medium cream + 1 Center lumbar + 2 small flankers)
  const pBack = makePillowGeo(0.74, 0.26, 0.46);
  const pMid = makePillowGeo(0.58, 0.24, 0.38);
  const pLumbar = makePillowGeo(0.46, 0.22, 0.22);
  for (const px of [-0.46, 0.46]) {
    const pb = new THREE.Mesh(pBack, mats.beddingLinen);
    pb.position.set(px, 0.78, -0.74);
    pb.rotation.x = 0.32;
    g.add(pb);
  }
  for (const px of [-0.42, 0.42]) {
    const pm = new THREE.Mesh(pMid, mats.creamLeather);
    pm.position.set(px, 0.76, -0.52);
    pm.rotation.x = 0.24;
    g.add(pm);
  }
  const pl = new THREE.Mesh(pLumbar, mats.ribbedThrow);
  pl.position.set(0, 0.74, -0.34);
  pl.rotation.x = 0.14;
  g.add(pl);

  return enableShadows(g);
}

// =========================================================================
// PIECE 02: SCULPTURAL C-LOOP FLOATING NIGHTSTAND & AMBER GLOBE LAMP
// =========================================================================
export function buildLoopNightstandWithLamp(mats, mirror = false) {
  const g = new THREE.Group();
  g.name = mirror ? 'Loop_Nightstand_Lamp_Right' : 'Loop_Nightstand_Lamp_Left';

  // Organic C-Loop Walnut Outer Frame with Sculpted Open Hollow Center
  const outer = new THREE.Shape();
  outer.moveTo(-0.34, 0.24);
  outer.bezierCurveTo(-0.36, 0.48, -0.18, 0.52, 0.18, 0.5);
  outer.bezierCurveTo(0.36, 0.49, 0.38, 0.34, 0.36, 0.22);
  outer.bezierCurveTo(0.34, 0.04, 0.18, 0.0, -0.06, 0.0);
  outer.bezierCurveTo(-0.28, 0.0, -0.34, 0.1, -0.34, 0.24);

  const hole = new THREE.Path();
  hole.moveTo(-0.18, 0.18);
  hole.bezierCurveTo(-0.18, 0.28, 0.18, 0.28, 0.2, 0.18);
  hole.bezierCurveTo(0.22, 0.09, -0.18, 0.09, -0.18, 0.18);
  outer.holes.push(hole);

  const loopGeo = new THREE.ExtrudeGeometry(outer, {
    depth: 0.42,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.022,
    bevelSegments: 6,
    curveSegments: 32,
  });
  loopGeo.translate(0, 0, -0.21);
  const loopMesh = new THREE.Mesh(loopGeo, mats.walnut);
  g.add(loopMesh);

  // Cantilevered Walnut Drawer Box integrated into the top half of the loop
  const drawer = new THREE.Mesh(makeRoundedSlabGeo(0.46, 0.16, 0.44, 0.04), mats.walnut);
  drawer.position.set(0.06, 0.38, 0.02);
  g.add(drawer);
  // Subtle cream-leather top inlay pad
  const topInlay = new THREE.Mesh(makeRoundedSlabGeo(0.56, 0.022, 0.42, 0.08), mats.creamLeather);
  topInlay.position.set(0.02, 0.515, 0);
  g.add(topInlay);

  // Gleaming Brushed-Gold Front Ribbon Edge tracing the C-Loop!
  addGoldRibbon(g, [
    [-0.33, 0.24, 0.235], [-0.26, 0.48, 0.235], [0.18, 0.495, 0.235],
    [0.35, 0.34, 0.235], [0.24, 0.05, 0.235], [-0.14, 0.04, 0.235],
  ], 0.015, mats.brushedGold, true);
  // Gold slim drawer handle bar
  addGoldRibbon(g, [[-0.08, 0.39, 0.255], [0.2, 0.39, 0.255]], 0.008, mats.brushedGold);

  // Smoked-Amber Glass Globe Table Lamp on Brushed-Gold Cylinder Base
  const lampX = 0.04;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.14, 24), mats.brushedGold);
  base.position.set(lampX, 0.59, -0.02);
  g.add(base);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), mats.warmBulb);
  bulb.position.set(lampX, 0.74, -0.02);
  g.add(bulb);
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.145, 32, 24), mats.amberGlass);
  globe.position.set(lampX, 0.76, -0.02);
  g.add(globe);

  // Small floral ceramic vase beside the globe lamp
  addFloralVase(g, mats, -0.18, 0.52, 0.06, 0.78);

  if (mirror) g.scale.x = -1;
  return enableShadows(g);
}

// =========================================================================
// PIECE 03: SCULPTURAL RIBBON FOOT-OF-BED BENCH / OTTOMAN
// =========================================================================
export function buildRibbonBench(mats) {
  const g = new THREE.Group();
  g.name = 'Sculptural_Ribbon_Bench';

  // Open Organic Oval Walnut Loop Base (1.58m W x 0.46m H x 0.50m D)
  const s = new THREE.Shape();
  s.moveTo(-0.78, 0.22);
  s.bezierCurveTo(-0.78, 0.44, -0.42, 0.44, 0.0, 0.44);
  s.bezierCurveTo(0.42, 0.44, 0.78, 0.44, 0.78, 0.22);
  s.bezierCurveTo(0.78, 0.02, 0.46, 0.0, 0.0, 0.0);
  s.bezierCurveTo(-0.46, 0.0, -0.78, 0.02, -0.78, 0.22);

  const h = new THREE.Path();
  h.moveTo(-0.56, 0.2);
  h.bezierCurveTo(-0.54, 0.32, 0.54, 0.32, 0.56, 0.2);
  h.bezierCurveTo(0.56, 0.09, -0.56, 0.09, -0.56, 0.2);
  s.holes.push(h);

  const benchGeo = new THREE.ExtrudeGeometry(s, {
    depth: 0.46,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.028,
    bevelSegments: 7,
    curveSegments: 36,
  });
  benchGeo.translate(0, 0, -0.23);
  g.add(new THREE.Mesh(benchGeo, mats.walnut));

  // Curved Cream-Leather Upholstered Top Seat Cushion (smooth rounded oval pad hugging bench)
  const seat = new THREE.Mesh(makeRoundedSlabGeo(1.26, 0.085, 0.44, 0.18), mats.creamLeather);
  seat.position.set(0, 0.475, 0);
  g.add(seat);

  // Continuous Front & Back Brushed-Gold Ribbon Trim
  for (const rz of [0.255, -0.255]) {
    addGoldRibbon(g, [
      [-0.76, 0.22, rz], [-0.56, 0.44, rz], [0, 0.46, rz], [0.56, 0.44, rz],
      [0.76, 0.22, rz], [0.54, 0.03, rz], [0, 0.025, rz], [-0.54, 0.03, rz],
    ], 0.015, mats.brushedGold, true);
  }

  return enableShadows(g);
}

// =========================================================================
// PIECE 04: SCULPTURAL WAVE DRESSER & ASYMMETRIC MIRROR
// =========================================================================
export function buildWaveDresserWithMirror(mats) {
  const g = new THREE.Group();
  g.name = 'Sculptural_Wave_Dresser_Mirror';

  // 1. Sculpted Organic Walnut Credenza Body (1.72m W x 0.76m H x 0.50m D)
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-0.74, 0.06);
  bodyShape.bezierCurveTo(-0.92, 0.22, -0.94, 0.64, -0.76, 0.76);
  bodyShape.lineTo(0.76, 0.76);
  bodyShape.bezierCurveTo(0.94, 0.64, 0.92, 0.22, 0.74, 0.06);
  bodyShape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 0.46,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.028,
    bevelSegments: 6,
    curveSegments: 28,
  });
  bodyGeo.translate(0, 0, -0.23);
  g.add(new THREE.Mesh(bodyGeo, mats.walnut));

  // Sweeping Cream-Leather Lower-Left Diagonal Drawer Facade (exact signature motif!)
  const lFront = new THREE.Shape();
  lFront.moveTo(-0.72, 0.09);
  lFront.bezierCurveTo(-0.84, 0.24, -0.84, 0.56, -0.72, 0.66);
  lFront.bezierCurveTo(-0.22, 0.54, 0.28, 0.36, 0.66, 0.12);
  lFront.closePath();
  const lfMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(lFront, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 4, curveSegments: 24 }),
    mats.creamLeather
  );
  lfMesh.position.set(0, 0, 0.235);
  g.add(lfMesh);

  // Cream-Leather Top Cap
  const topCap = new THREE.Mesh(makeRoundedSlabGeo(1.56, 0.035, 0.46, 0.12), mats.creamLeather);
  topCap.position.set(0, 0.785, 0);
  g.add(topCap);

  // Diagonal Sweeping Brushed-Gold Ribbons across Dresser Face + Base Plinth
  addGoldRibbon(g, [
    [-0.78, 0.68, 0.268], [-0.25, 0.55, 0.268], [0.28, 0.38, 0.268], [0.76, 0.12, 0.268],
  ], 0.016, mats.brushedGold);
  addGoldRibbon(g, [
    [-0.76, 0.11, 0.262], [0.0, 0.09, 0.262], [0.76, 0.11, 0.262],
  ], 0.015, mats.brushedGold);
  addGoldRibbon(g, [
    [-0.82, 0.74, 0.245], [0.0, 0.76, 0.245], [0.82, 0.74, 0.245],
  ], 0.014, mats.brushedGold);
  // Subtle recessed gold plinth feet
  for (const fx of [-0.58, 0.58]) {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.07, 16), mats.brushedGold);
    foot.position.set(fx, 0.035, 0);
    g.add(foot);
  }

  // 2. Tilted Asymmetric Organic Wave Mirror above Dresser (high left -> low tapered right!)
  const mirOuter = new THREE.Shape();
  mirOuter.moveTo(-0.74, 0.94);
  mirOuter.bezierCurveTo(-0.84, 1.24, -0.78, 1.66, -0.46, 1.66);
  mirOuter.bezierCurveTo(0.02, 1.65, 0.52, 1.54, 0.76, 1.38);
  mirOuter.bezierCurveTo(0.88, 1.28, 0.86, 1.0, 0.66, 0.94);
  mirOuter.closePath();

  const mirFrame = new THREE.Mesh(
    new THREE.ExtrudeGeometry(mirOuter, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 5, curveSegments: 32 }),
    mats.walnut
  );
  mirFrame.position.set(0, 0, -0.16);
  g.add(mirFrame);

  // Inner reflective mirror plane scaled cleanly inside the walnut shell
  const mirGlass = new THREE.Mesh(new THREE.ShapeGeometry(mirOuter, 32), mats.mirrorGlass);
  mirGlass.scale.set(0.91, 0.86, 1);
  mirGlass.position.set(0.01, 0.17, -0.068);
  g.add(mirGlass);

  // Brushed-gold mirror bezel ribbon
  addGoldRibbon(g, [
    [-0.72, 0.96, -0.065], [-0.74, 1.48, -0.065], [-0.42, 1.63, -0.065],
    [0.24, 1.54, -0.065], [0.74, 1.34, -0.065], [0.68, 0.96, -0.065],
  ], 0.014, mats.brushedGold, true);

  // Styling: floral vase on left + stacked luxury art books on right
  addFloralVase(g, mats, -0.58, 0.8, 0.04, 1.05);
  const b1 = new THREE.Mesh(makeRoundedSlabGeo(0.28, 0.032, 0.22, 0.02), mats.creamLeather);
  b1.position.set(0.45, 0.82, 0.05);
  g.add(b1);
  const b2 = new THREE.Mesh(makeRoundedSlabGeo(0.24, 0.028, 0.19, 0.02), mats.ribbedThrow);
  b2.position.set(0.46, 0.85, 0.04);
  b2.rotation.y = 0.12;
  g.add(b2);

  return enableShadows(g);
}

// =========================================================================
// PIECE 05: SCULPTURAL VERTICAL TEARDROP VANITY & FLOATING DESK
// =========================================================================
export function buildSculpturalVanity(mats) {
  const g = new THREE.Group();
  g.name = 'Sculptural_Teardrop_Vanity';

  // 1. Tall Sweeping Walnut Teardrop Pedestal & Full-Length Mirror (X: -0.45, Y: 0..1.76)
  const pod = new THREE.Shape();
  pod.moveTo(-0.22, 0.0);
  pod.bezierCurveTo(-0.32, 0.42, -0.26, 1.18, -0.08, 1.66);
  pod.bezierCurveTo(0.02, 1.84, 0.22, 1.78, 0.25, 1.44);
  pod.bezierCurveTo(0.28, 1.04, 0.16, 0.56, 0.24, 0.0);
  pod.closePath();

  const podGeo = new THREE.ExtrudeGeometry(pod, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.03,
    bevelSegments: 6,
    curveSegments: 32,
  });
  podGeo.translate(-0.36, 0, -0.14);
  g.add(new THREE.Mesh(podGeo, mats.walnut));

  // Inner Vertical Oval Mirror inside upper teardrop
  const ovalMirror = new THREE.Mesh(new THREE.CircleGeometry(0.19, 32), mats.mirrorGlass);
  ovalMirror.scale.set(0.86, 2.75, 1);
  ovalMirror.position.set(-0.32, 1.12, 0.14);
  g.add(ovalMirror);

  // Sweeping Brushed-Gold Ribbon wrapping from pedestal floor around the teardrop mirror!
  addGoldRibbon(g, [
    [-0.14, 0.08, 0.145], [-0.46, 0.46, 0.145], [-0.51, 1.12, 0.145],
    [-0.36, 1.72, 0.145], [-0.14, 1.42, 0.145], [-0.16, 0.78, 0.145],
  ], 0.016, mats.brushedGold);

  // 2. Cantilevered Curved Walnut & Cream-Leather Floating Vanity Desk (extending right)
  const desk = new THREE.Mesh(makeRoundedSlabGeo(0.92, 0.14, 0.42, 0.12), mats.walnut);
  desk.position.set(0.24, 0.74, 0.02);
  g.add(desk);
  const deskTop = new THREE.Mesh(makeRoundedSlabGeo(0.88, 0.022, 0.38, 0.1), mats.creamLeather);
  deskTop.position.set(0.24, 0.815, 0.02);
  g.add(deskTop);
  addGoldRibbon(g, [
    [-0.2, 0.74, 0.235], [0.24, 0.74, 0.245], [0.68, 0.74, 0.22],
  ], 0.012, mats.brushedGold);

  // Vanity Tabletop Styling: Floral vase + golden perfume bottles + ceramic dish
  addFloralVase(g, mats, 0.04, 0.82, -0.02, 0.92);
  for (const [bx, bh, br] of [[0.28, 0.12, 0.028], [0.36, 0.095, 0.024], [0.43, 0.08, 0.022]]) {
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(br * 0.85, br, bh, 16), mats.brushedGold);
    bottle.position.set(bx, 0.825 + bh * 0.5, 0.06);
    g.add(bottle);
  }
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.032, 20), mats.ceramicTaupe);
  dish.position.set(0.55, 0.84, 0.04);
  g.add(dish);

  return enableShadows(g);
}

// =========================================================================
// PIECE 06: SCULPTURAL CURVED VANITY STOOL
// =========================================================================
export function buildCurvedVanityStool(mats) {
  const g = new THREE.Group();
  g.name = 'Sculptural_Curved_Vanity_Stool';

  // Sweeping Organic C/S-Curved Walnut Shell with Sculpted Hollow Opening
  const s = new THREE.Shape();
  s.moveTo(-0.24, 0.42);
  s.bezierCurveTo(-0.26, 0.24, -0.18, 0.02, 0.04, 0.0);
  s.bezierCurveTo(0.22, 0.0, 0.28, 0.14, 0.26, 0.34);
  s.bezierCurveTo(0.24, 0.44, 0.12, 0.48, -0.04, 0.46);
  s.closePath();

  const cut = new THREE.Path();
  cut.moveTo(-0.14, 0.16);
  cut.bezierCurveTo(-0.12, 0.28, 0.08, 0.26, 0.1, 0.12);
  cut.bezierCurveTo(0.1, 0.06, -0.14, 0.06, -0.14, 0.16);
  s.holes.push(cut);

  const shellGeo = new THREE.ExtrudeGeometry(s, {
    depth: 0.38,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.022,
    bevelSegments: 6,
    curveSegments: 28,
  });
  shellGeo.translate(0, 0, -0.19);
  g.add(new THREE.Mesh(shellGeo, mats.walnut));

  // Plush Rounded Cream-Leather Cushion Top hugging curved walnut stool
  const cush = new THREE.Mesh(makeRoundedSlabGeo(0.42, 0.085, 0.36, 0.14), mats.creamLeather);
  cush.position.set(0.01, 0.48, 0);
  g.add(cush);

  // Brushed-Gold Ribbon Trim
  for (const rz of [0.215, -0.215]) {
    addGoldRibbon(g, [
      [-0.22, 0.42, rz], [-0.18, 0.14, rz], [0.06, 0.025, rz], [0.24, 0.22, rz], [0.16, 0.44, rz],
    ], 0.013, mats.brushedGold);
  }

  return enableShadows(g);
}

export const FURNITURE_CATALOG = [
  {
    id: '01-wave-king-bed',
    title: '01 · Sculptural Wave King Bed',
    subtitle: 'Figured Walnut · Channel-Tufted Cream Leather · Brushed-Gold Ribbon Trim',
    build: (mats) => buildWaveKingBed(mats),
    camPos: [0.0, 1.55, 3.65],
    target: [0.0, 0.72, -0.15],
  },
  {
    id: '02-loop-nightstand-lamp',
    title: '02 · Sculptural C-Loop Nightstand & Amber Globe Lamp',
    subtitle: 'Cantilevered Walnut Loop · Brushed Gold · Smoked-Amber Glass Globe',
    build: (mats) => buildLoopNightstandWithLamp(mats, false),
    camPos: [0.38, 0.65, 1.68],
    target: [-0.02, 0.44, 0.0],
  },
  {
    id: '03-ribbon-bench',
    title: '03 · Sculptural Ribbon Foot-of-Bed Bench',
    subtitle: 'Open Walnut Oval Loop · Brushed-Gold Piping · Curved Cream Leather Seat',
    build: (mats) => buildRibbonBench(mats),
    camPos: [0.68, 0.76, 1.98],
    target: [0.0, 0.26, 0.0],
  },
  {
    id: '04-wave-dresser-mirror',
    title: '04 · Sculptural Wave Dresser & Asymmetric Mirror',
    subtitle: 'Diagonal Walnut & Cream-Leather Drawers · Brushed Gold · Wave Wall Mirror',
    build: (mats) => buildWaveDresserWithMirror(mats),
    camPos: [0.15, 1.25, 2.95],
    target: [0.0, 0.85, 0.0],
  },
  {
    id: '05-sculptural-vanity',
    title: '05 · Sculptural Teardrop Vanity & Floating Desk',
    subtitle: 'Full-Length Walnut Teardrop Mirror · Cantilevered Drawer Desk · Gold Accents',
    build: (mats) => buildSculpturalVanity(mats),
    camPos: [0.46, 1.12, 3.12],
    target: [0.02, 0.88, 0.0],
  },
  {
    id: '06-curved-vanity-stool',
    title: '06 · Sculptural Curved Vanity Stool',
    subtitle: 'Curved Walnut Ribbon Base · Brushed-Gold Edge · Plush Cream Leather Cushion',
    build: (mats) => buildCurvedVanityStool(mats),
    camPos: [0.62, 0.58, 1.18],
    target: [0.0, 0.26, 0.0],
  },
];
