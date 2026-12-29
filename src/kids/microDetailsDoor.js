import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ENTRY, SUITE_D } from './layout.js';

// ---------------------------------------------------------------------------
// Procedural Canvas Textures (Deterministic Brushed Grain & SUITE 02 Plaque)
// ---------------------------------------------------------------------------

function makeSeededRand(seedInit = 51202) {
  let seed = seedInit >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function makeBrushedBumpTexture(seedInit = 51202, vertical = false) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 512, 512);

  const rand = makeSeededRand(seedInit);
  for (let i = 0; i < 512; i++) {
    const shade = 112 + Math.floor((rand() - 0.5) * 38);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    if (vertical) ctx.fillRect(i, 0, 1, 512);
    else ctx.fillRect(0, i, 512, 1);
  }
  for (let i = 0; i < 520; i++) {
    const a = Math.floor(rand() * 512);
    const b = Math.floor(rand() * 512);
    const len = 48 + Math.floor(rand() * 260);
    const alpha = 0.04 + rand() * 0.14;
    ctx.fillStyle = rand() > 0.5
      ? `rgba(255,255,255,${alpha})`
      : `rgba(0,0,0,${alpha})`;
    if (vertical) ctx.fillRect(a, b, 1, len);
    else ctx.fillRect(b, a, len, 1);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function drawTrackedText(ctx, text, cx, cy, tracking, align = 'center') {
  const chars = text.split('');
  let totalW = 0;
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  for (let i = 0; i < widths.length; i++) {
    totalW += widths[i] + (i < widths.length - 1 ? tracking : 0);
  }
  let x = align === 'center' ? cx - totalW * 0.5 : cx;
  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], x, cy);
    x += widths[i] + tracking;
  }
  ctx.textAlign = prevAlign;
}

function makeSuitePlaqueTextures() {
  const W = 1024;
  const H = 1440;

  // Albedo canvas — warm champagne brushed brass with deep engraved bronze serif ink
  const col = document.createElement('canvas');
  col.width = W;
  col.height = H;
  const ctx = col.getContext('2d');

  // Bump canvas — smooth brushed brass plate with genuinely recessed engraved glyphs
  const bmp = document.createElement('canvas');
  bmp.width = W;
  bmp.height = H;
  const btx = bmp.getContext('2d');

  // Soft diagonal metallic sheen gradient across champagne brass face
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0.0, '#e5cf9e');
  grad.addColorStop(0.32, '#dec28d');
  grad.addColorStop(0.55, '#ebd6ab');
  grad.addColorStop(0.82, '#d5b780');
  grad.addColorStop(1.0, '#caa86e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  btx.fillStyle = '#d4d4d4';
  btx.fillRect(0, 0, W, H);

  // Subtle horizontal brushed satin grain lines
  const rand = makeSeededRand(99202);
  for (let y = 0; y < H; y++) {
    const delta = (rand() - 0.5) * 0.055;
    ctx.fillStyle = delta > 0
      ? `rgba(255,249,232,${delta})`
      : `rgba(82,62,36,${-delta})`;
    ctx.fillRect(0, y, W, 1);

    const bShade = 206 + Math.floor((rand() - 0.5) * 20);
    btx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
    btx.fillRect(0, y, W, 1);
  }
  for (let i = 0; i < 650; i++) {
    const y = Math.floor(rand() * H);
    const x = Math.floor(rand() * W);
    const len = 80 + Math.floor(rand() * 440);
    const a = 0.025 + rand() * 0.05;
    ctx.fillStyle = rand() > 0.5 ? `rgba(255,250,235,${a})` : `rgba(60,44,24,${a})`;
    ctx.fillRect(x, y, len, 1);
  }

  // Fine perimeter etched hairline frame & architectural corner ticks
  const pad = 62;
  const inset = 84;
  ctx.strokeStyle = 'rgba(40,30,20,0.68)';
  ctx.lineWidth = 4;
  ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);
  ctx.strokeStyle = 'rgba(255,248,228,0.42)';
  ctx.lineWidth = 2;
  ctx.strokeRect(pad + 3, pad + 3, W - (pad + 3) * 2, H - (pad + 3) * 2);

  ctx.strokeStyle = 'rgba(42,31,20,0.42)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(inset, inset, W - inset * 2, H - inset * 2);

  btx.strokeStyle = '#606060';
  btx.lineWidth = 5;
  btx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);
  btx.lineWidth = 3;
  btx.strokeRect(inset, inset, W - inset * 2, H - inset * 2);

  // Subtle corner square architectural registration marks
  const mark = 16;
  for (const cx of [pad, W - pad]) {
    for (const cy of [pad, H - pad]) {
      ctx.fillStyle = 'rgba(38,28,18,0.82)';
      ctx.fillRect(cx - mark * 0.5, cy - mark * 0.5, mark, mark);
      btx.fillStyle = '#383838';
      btx.fillRect(cx - mark * 0.5, cy - mark * 0.5, mark, mark);
    }
  }

  const cx = W * 0.5;
  ctx.textBaseline = 'middle';
  btx.textBaseline = 'middle';

  // Helper that engraves dark bronze ink with crisp lower specular highlight bevel
  const engrave = (drawFn) => {
    ctx.save();
    ctx.translate(0, 3);
    ctx.fillStyle = 'rgba(255,248,226,0.46)';
    ctx.strokeStyle = 'rgba(255,248,226,0.46)';
    drawFn(ctx);
    ctx.restore();

    ctx.save();
    ctx.fillStyle = '#241b13';
    ctx.strokeStyle = '#241b13';
    drawFn(ctx);
    ctx.restore();

    btx.save();
    btx.fillStyle = '#242424';
    btx.strokeStyle = '#242424';
    drawFn(btx);
    btx.restore();
  };

  // Top header: VILLA 512
  engrave((c2) => {
    c2.font = '500 40px -apple-system, BlinkMacSystemFont, "Helvetica Neue", "Inter", sans-serif';
    drawTrackedText(c2, 'VILLA 512', cx, 240, 20, 'center');
  });

  // Upper horizontal rule with centered diamond ornament
  engrave((c2) => {
    c2.lineWidth = 3.5;
    c2.beginPath();
    c2.moveTo(220, 336);
    c2.lineTo(cx - 26, 336);
    c2.moveTo(cx + 26, 336);
    c2.lineTo(W - 220, 336);
    c2.stroke();
    c2.beginPath();
    c2.moveTo(cx, 323);
    c2.lineTo(cx + 12, 336);
    c2.lineTo(cx, 349);
    c2.lineTo(cx - 12, 336);
    c2.closePath();
    c2.fill();
  });

  // Hero engraved minimalist serif numeral: 02
  engrave((c2) => {
    c2.font = '400 430px "Didot", "Bodoni 72", "Playfair Display", "Baskerville", Georgia, "Times New Roman", serif';
    drawTrackedText(c2, '02', cx, 678, 18, 'center');
  });

  // Lower horizontal architectural rule
  engrave((c2) => {
    c2.lineWidth = 3.5;
    c2.beginPath();
    c2.moveTo(220, 992);
    c2.lineTo(W - 220, 992);
    c2.stroke();
  });

  // Primary suite title: KIDS SUITE
  engrave((c2) => {
    c2.font = '500 58px "Didot", "Bodoni 72", "Baskerville", Georgia, "Times New Roman", serif';
    drawTrackedText(c2, 'KIDS SUITE', cx, 1106, 18, 'center');
  });

  // Minimalist secondary descriptor: SUITE 02
  engrave((c2) => {
    c2.font = '500 32px -apple-system, BlinkMacSystemFont, "Helvetica Neue", "Inter", sans-serif';
    drawTrackedText(c2, 'SUITE 02', cx, 1212, 18, 'center');
  });

  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bmp);
  bumpMap.anisotropy = 8;

  return { map, bumpMap };
}

// ---------------------------------------------------------------------------
// Geometry Helpers
// ---------------------------------------------------------------------------

function makeRoundedBox(w, h, d, r, mat, x, y, z, castShadow = true, receiveShadow = true) {
  const rad = Math.min(r, w * 0.42, h * 0.42, d * 0.42);
  const geo = rad > 0.0002
    ? new RoundedBoxGeometry(w, h, d, 3, rad)
    : new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = castShadow;
  m.receiveShadow = receiveShadow;
  return m;
}

function makeExtrudedProfile(pointsYZ, xStart, xEnd, mat, castShadow = false, receiveShadow = true) {
  // Extrudes a 2D (z, y) cross-section along +X from xStart to xEnd
  const shape = new THREE.Shape();
  shape.moveTo(pointsYZ[0][0], pointsYZ[0][1]);
  for (let i = 1; i < pointsYZ.length; i++) {
    shape.lineTo(pointsYZ[i][0], pointsYZ[i][1]);
  }
  shape.closePath();

  const len = xEnd - xStart;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: len,
    bevelEnabled: false,
    curveSegments: 1,
  });
  // ExtrudeGeometry spans local Z: [0, len], X: zCoord, Y: yCoord
  // Rotate -PI/2 around Y so local +Z becomes +X, and local +X becomes +Z
  geo.rotateY(-Math.PI / 2);
  geo.translate(xEnd, 0, 0);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  return mesh;
}

function addCountersunkScrew(parent, x, y, z, axis, dir, brassMat, slotMat, radius = 0.0034) {
  const screw = new THREE.Group();
  screw.position.set(x, y, z);
  if (axis === 'x') screw.rotation.z = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
  else if (axis === 'z') screw.rotation.x = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
  else if (dir < 0) screw.rotation.x = Math.PI;

  const head = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius * 0.72, 0.0014, 16),
    brassMat
  );
  head.position.y = 0.0005;
  head.castShadow = false;
  head.receiveShadow = true;
  screw.add(head);

  // Subtle recessed dark screw slot across head
  const slot = new THREE.Mesh(
    new THREE.BoxGeometry(radius * 1.48, 0.0010, radius * 0.24),
    slotMat
  );
  slot.position.y = 0.00105;
  slot.rotation.y = 0.36;
  screw.add(slot);

  parent.add(screw);
}

// ---------------------------------------------------------------------------
// Main Builder
// ---------------------------------------------------------------------------

/**
 * Ultra-crisp architectural door, threshold, strike plate, overhead closer,
 * and lobby-side suite plaque micro-details for D1 (Villa 512 Kids Suite).
 *
 * @param {THREE.Object3D} suite
 * @param {THREE.Object3D} backdropGroup
 * @param {object} mats
 * @returns {{ group: THREE.Group }}
 */
export function buildMicroDetailsDoor(suite, backdropGroup, mats = {}) {
  const group = new THREE.Group();
  group.name = 'MicroDetailsDoor';
  if (suite) suite.add(group);

  const brushedH = makeBrushedBumpTexture(51202, false);
  const brushedV = makeBrushedBumpTexture(51209, true);

  // Cloned architectural metals — never mutate shared mats
  const baseBrass = mats.champagneChromeMat
    ? mats.champagneChromeMat.clone()
    : new THREE.MeshStandardMaterial({ color: 0xdcc296, metalness: 0.94, roughness: 0.22 });
  baseBrass.color.setHex(0xe0c596);
  baseBrass.metalness = 0.94;
  baseBrass.roughness = 0.22;
  baseBrass.bumpMap = brushedH;
  baseBrass.bumpScale = 0.00045;
  baseBrass.envMapIntensity = 1.68;

  const brassVertMat = baseBrass.clone();
  brassVertMat.bumpMap = brushedV;
  brassVertMat.roughness = 0.20;
  brassVertMat.envMapIntensity = 1.78;

  const brassBrightMat = baseBrass.clone();
  brassBrightMat.color.setHex(0xead4aa);
  brassBrightMat.metalness = 0.96;
  brassBrightMat.roughness = 0.14;
  brassBrightMat.envMapIntensity = 1.95;

  const bronzeMat = mats.darkBronzeMat
    ? mats.darkBronzeMat.clone()
    : new THREE.MeshStandardMaterial({ color: 0x2a211a, metalness: 0.84, roughness: 0.30 });
  bronzeMat.color.setHex(0x271f18);
  bronzeMat.metalness = 0.84;
  bronzeMat.roughness = 0.29;
  bronzeMat.bumpMap = brushedH;
  bronzeMat.bumpScale = 0.00035;
  bronzeMat.envMapIntensity = 1.18;

  const gasketMat = new THREE.MeshStandardMaterial({
    color: 0x151312,
    roughness: 0.91,
    metalness: 0.04,
    envMapIntensity: 0.22,
  });

  const cavityMat = new THREE.MeshStandardMaterial({
    color: 0x0d0b0a,
    roughness: 0.96,
    metalness: 0.12,
  });

  const d1Left = ENTRY.left;       // ~3.308 m
  const d1Right = ENTRY.hinge;     // ~4.253 m
  const d1W = ENTRY.width;         // ~0.945 m
  const d1H = ENTRY.height;        // 2.40 m
  const d1CX = (d1Left + d1Right) * 0.5;
  const zWall = SUITE_D;           // 6.096 m

  // =========================================================================
  // 1. MACHINED BRUSHED-BRASS & DARK-BRONZE FLUSH FLOOR TRANSITION THRESHOLD
  //    X = 3.308..4.253, Z = 6.085..6.225, Y = 0..0.008
  //    castShadow: false, receiveShadow: true
  // =========================================================================
  const threshold = new THREE.Group();
  threshold.name = 'D1_FloorTransitionThreshold';
  group.add(threshold);

  // Full-width extruded dark-bronze chamfered saddle profile bridging oak → marble
  const saddleProfile = [
    [6.085, 0.000],
    [6.225, 0.000],
    [6.225, 0.0024],
    [6.211, 0.0076],
    [6.098, 0.0076],
    [6.085, 0.0020],
  ];
  const saddleMesh = makeExtrudedProfile(saddleProfile, d1Left, d1Right, bronzeMat, false, true);
  threshold.add(saddleMesh);

  // Oak-side low-angle brushed champagne-brass chamfered divider nose strip
  const oakNoseProfile = [
    [6.082, 0.000],
    [6.095, 0.000],
    [6.095, 0.0068],
    [6.089, 0.0052],
    [6.082, 0.0014],
  ];
  threshold.add(makeExtrudedProfile(oakNoseProfile, d1Left + 0.002, d1Right - 0.002, baseBrass, false, true));

  // Lobby honed-marble-side brushed champagne-brass beveled transition nosing
  const marbleNoseProfile = [
    [6.208, 0.000],
    [6.227, 0.000],
    [6.227, 0.0026],
    [6.214, 0.0080],
    [6.208, 0.0080],
  ];
  threshold.add(makeExtrudedProfile(marbleNoseProfile, d1Left + 0.002, d1Right - 0.002, brassBrightMat, false, true));

  // Top flat machined brushed-brass inlay deck bridging under the lobby reveal (Z = 6.170..6.208)
  const deck = makeRoundedBox(
    d1W - 0.008, 0.0012, 0.036, 0.0004,
    baseBrass, d1CX, 0.0077, 6.189, false, true
  );
  threshold.add(deck);

  // Three delicate machined anti-slip brushed-brass traction ribs (0.6mm crisp ridges)
  for (const rz of [6.176, 6.189, 6.202]) {
    const rib = makeExtrudedProfile(
      [
        [rz - 0.0024, 0.0078],
        [rz + 0.0024, 0.0078],
        [rz + 0.0014, 0.0086],
        [rz - 0.0014, 0.0086],
      ],
      d1Left + 0.014,
      d1Right - 0.014,
      brassBrightMat,
      false,
      true
    );
    threshold.add(rib);
  }

  // Dark-bronze miter end-return trim caps sealing left & right jamb transitions cleanly
  for (const ex of [d1Left + 0.004, d1Right - 0.004]) {
    threshold.add(
      makeRoundedBox(0.008, 0.0080, 0.140, 0.001, bronzeMat, ex, 0.0040, 6.155, false, true)
    );
  }

  // Eight tiny countersunk brushed-brass mounting screws flush along the visible lobby deck
  for (const sx of [d1Left + 0.09, d1CX - 0.15, d1CX + 0.15, d1Right - 0.09]) {
    addCountersunkScrew(threshold, sx, 0.0082, 6.1825, 'y', 1, brassBrightMat, cavityMat, 0.0026);
    addCountersunkScrew(threshold, sx, 0.0082, 6.1955, 'y', 1, brassBrightMat, cavityMat, 0.0026);
  }

  // =========================================================================
  // 2. RECESSED BRUSHED-BRASS MORTISE STRIKE PLATE & ACOUSTIC FRAME GASKET
  //    Left D1 jamb: X = 3.310, Y = 0.90..1.14, Z = 6.096..6.17
  // =========================================================================
  const jambHardware = new THREE.Group();
  jambHardware.name = 'D1_MortiseStrikeAndGasket';
  group.add(jambHardware);

  // Solid dark-bronze recessed mortise sleeve anchored flush at X = 3.308 (extends to 3.3245
  // so it seats cleanly whether or not lobbyHallway's 18mm jamb liner is present).
  const strikeCY = 1.020;
  const strikeH = 0.240; // Y = 0.900 .. 1.140
  const strikeZ0 = 6.103;
  const strikeZ1 = 6.151;
  const strikeD = strikeZ1 - strikeZ0; // 0.048 m
  const strikeCZ = (strikeZ0 + strikeZ1) * 0.5; // 6.127 m
  const jambFaceX = d1Left + 0.0165; // ~3.3247 m (0.5mm proud of bronze liner inner face)

  // Deep machined bronze housing backing connecting wall opening X = 3.308 to jamb face
  jambHardware.add(
    makeRoundedBox(0.0168, strikeH + 0.008, strikeD + 0.008, 0.001, bronzeMat, d1Left + 0.0084, strikeCY, strikeCZ, true, true)
  );

  // Vertical brushed champagne-brass strike faceplate built as clean perimeter frame around
  // two genuinely recessed mortise cavities (latch @ Y = 1.078, deadbolt @ Y = 0.935)
  const plateX = jambFaceX + 0.0013; // outer face at ~3.3273
  const plateT = 0.0026;

  // Helper placing faceplate segments in (Y, Z)
  const addPlateSeg = (y0, y1, z0, z1, mat = brassVertMat) => {
    const h = y1 - y0;
    const d = z1 - z0;
    if (h <= 0.0005 || d <= 0.0005) return;
    jambHardware.add(
      makeRoundedBox(plateT, h, d, 0.0008, mat, plateX, (y0 + y1) * 0.5, (z0 + z1) * 0.5, false, true)
    );
  };

  const latchY0 = 1.060, latchY1 = 1.096;   // centered at lever latch Y = 1.078
  const boltY0 = 0.920, boltY1 = 0.950;     // centered at mortise cylinder lock Y = 0.935
  const cutZ0 = 6.114, cutZ1 = 6.140;       // 26mm deep rectangular cutout

  // Solid horizontal faceplate rails separating top, mid bridge, and bottom margins
  addPlateSeg(1.096, 1.140, strikeZ0, strikeZ1); // top margin
  addPlateSeg(0.950, 1.060, strikeZ0, strikeZ1); // center bridge
  addPlateSeg(0.900, 0.920, strikeZ0, strikeZ1); // bottom margin
  // Side stiles flanking upper latch cutout
  addPlateSeg(latchY0, latchY1, strikeZ0, cutZ0);
  addPlateSeg(latchY0, latchY1, cutZ1, strikeZ1);
  // Side stiles flanking lower deadbolt cutout
  addPlateSeg(boltY0, boltY1, strikeZ0, cutZ0);
  addPlateSeg(boltY0, boltY1, cutZ1, strikeZ1);

  // Subtle chamfered brass inner liner rims & deep matte-black recessed dust boxes
  for (const [cy0, cy1] of [[latchY0, latchY1], [boltY0, boltY1]]) {
    const ch = cy1 - cy0;
    const cd = cutZ1 - cutZ0;
    const cy = (cy0 + cy1) * 0.5;
    const cz = (cutZ0 + cutZ1) * 0.5;
    // Recessed obsidian dust box cavity
    jambHardware.add(
      makeRoundedBox(0.0022, ch - 0.002, cd - 0.002, 0.0004, cavityMat, jambFaceX + 0.0002, cy, cz, false, false)
    );
    // Tiny inner brass pocket collar highlights (top & bottom edges)
    jambHardware.add(
      makeRoundedBox(0.0032, 0.0014, cd, 0.0003, brassBrightMat, plateX - 0.0002, cy0 + 0.0006, cz, false, true)
    );
    jambHardware.add(
      makeRoundedBox(0.0032, 0.0014, cd, 0.0003, brassBrightMat, plateX - 0.0002, cy1 - 0.0006, cz, false, true)
    );
  }

  // Curved brushed-brass flared strike lip guiding the spring latch along -Z edge
  const lipTongue = makeRoundedBox(
    0.0024, 0.088, 0.015, 0.0009,
    brassBrightMat, plateX + 0.0026, 1.078, strikeZ0 - 0.006, false, true
  );
  lipTongue.rotation.y = 0.24; // gently flares outward toward room side (-Z)
  jambHardware.add(lipTongue);

  // Four countersunk brass mounting screws + two mid stabilization screws
  for (const sy of [0.910, 1.130]) {
    addCountersunkScrew(jambHardware, plateX + plateT * 0.5, sy, 6.115, 'x', 1, brassBrightMat, cavityMat, 0.0028);
    addCountersunkScrew(jambHardware, plateX + plateT * 0.5, sy, 6.139, 'x', 1, brassBrightMat, cavityMat, 0.0028);
  }
  addCountersunkScrew(jambHardware, plateX + plateT * 0.5, 1.005, 6.127, 'x', 1, brassBrightMat, cavityMat, 0.0024);

  // Recessed brushed-brass smart magnetic door-contact sensor flush near upper left jamb
  const sensorRim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0075, 0.0075, 0.003, 20),
    brassBrightMat
  );
  sensorRim.rotation.z = Math.PI / 2;
  sensorRim.position.set(plateX - 0.0005, 2.16, 6.127);
  jambHardware.add(sensorRim);
  const sensorCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0044, 0.0044, 0.0034, 16),
    cavityMat
  );
  sensorCore.rotation.z = Math.PI / 2;
  sensorCore.position.set(plateX - 0.0003, 2.16, 6.127);
  jambHardware.add(sensorCore);

  // Continuous EPDM black acoustic perimeter frame gasket inside left, right & head jambs
  // Nested right along Z = 6.158..6.170 with double compression fin silhouette
  const addVerticalGasket = (xFace, dirX) => {
    const h = d1H - 0.016;
    const cy = d1H * 0.5;
    // Carrier aluminum/dark-bronze channel
    jambHardware.add(
      makeRoundedBox(0.005, h, 0.012, 0.001, bronzeMat, xFace + dirX * 0.0015, cy, 6.163, false, true)
    );
    // Primary compressible acoustic bulb seal
    const bulb = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0034, 0.0034, h, 12),
      gasketMat
    );
    bulb.position.set(xFace + dirX * 0.0052, cy, 6.161);
    bulb.scale.set(0.85, 1, 1.15);
    jambHardware.add(bulb);
    // Secondary fine dust/sound lip fin
    jambHardware.add(
      makeRoundedBox(0.0045, h, 0.0022, 0.0006, gasketMat, xFace + dirX * 0.0048, cy, 6.1675, false, false)
    );
  };

  addVerticalGasket(jambFaceX - 0.001, +1);
  addVerticalGasket(d1Right - 0.0155, -1);

  // Head lintel acoustic gasket joining left & right seals cleanly
  const headGasketW = (d1Right - 0.0155) - (jambFaceX - 0.001) - 0.006;
  jambHardware.add(
    makeRoundedBox(headGasketW, 0.005, 0.012, 0.001, bronzeMat, d1CX, d1H - 0.009, 6.163, false, true)
  );
  const headBulb = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0034, 0.0034, headGasketW, 12),
    gasketMat
  );
  headBulb.rotation.z = Math.PI / 2;
  headBulb.position.set(d1CX, d1H - 0.0125, 6.161);
  headBulb.scale.set(0.85, 1, 1.15);
  jambHardware.add(headBulb);

  // Fine brushed-brass vertical edge reveal bead just inside left jamb leading edge
  jambHardware.add(
    makeRoundedBox(0.0022, d1H - 0.02, 0.0045, 0.0005, baseBrass, jambFaceX + 0.0004, d1H * 0.5, zWall + 0.003, false, true)
  );

  // =========================================================================
  // 3. HEAVY BRUSHED-BRASS HYDRAULIC CONCEALED OVERHEAD DOOR CLOSER CHANNEL
  //    Upper inner lintel of D1 jamb: Y = 2.388, Z = 6.096..6.18
  //    Spans right half from hinge side (~X = 3.74 .. 4.236)
  // =========================================================================
  const closer = new THREE.Group();
  closer.name = 'D1_OverheadDoorCloserChannel';
  group.add(closer);

  const clX0 = 3.742;
  const clX1 = d1Right - 0.018; // ~4.235 m (clears right jamb liner cleanly)
  const clLen = clX1 - clX0;    // ~0.493 m
  const clCX = (clX0 + clX1) * 0.5;
  const clY = 2.388;
  const clCZ = 6.138;           // spans Z = 6.104..6.172 (inside 6.096..6.18)

  // Upper dark-bronze recessed shadow bezel flush under head lintel
  closer.add(
    makeRoundedBox(clLen + 0.008, 0.006, 0.068, 0.001, bronzeMat, clCX, clY + 0.004, clCZ, false, true)
  );

  // Heavy brushed champagne-brass main U-channel side rails framing a hollow dark track slot
  const railD = 0.017;
  const railH = 0.012;
  closer.add(
    makeRoundedBox(clLen, railH, railD, 0.0018, baseBrass, clCX, clY, clCZ - 0.0225, true, true)
  );
  closer.add(
    makeRoundedBox(clLen, railH, railD, 0.0018, baseBrass, clCX, clY, clCZ + 0.0225, true, true)
  );
  // Deep recessed dark anodized track bed visible from underneath looking up
  closer.add(
    makeRoundedBox(clLen - 0.016, 0.004, 0.028, 0.0005, cavityMat, clCX, clY + 0.0045, clCZ, false, false)
  );
  // Machined inner polished-brass guide ribs lining the slide slot
  for (const sz of [-0.013, 0.013]) {
    closer.add(
      makeRoundedBox(clLen - 0.014, 0.003, 0.003, 0.0004, brassBrightMat, clCX, clY - 0.0035, clCZ + sz, false, true)
    );
  }

  // Solid machined brushed-brass end caps with countersunk mounting fasteners
  for (const ex of [clX0 + 0.008, clX1 - 0.008]) {
    closer.add(
      makeRoundedBox(0.016, railH, 0.062, 0.0018, brassBrightMat, ex, clY, clCZ, false, true)
    );
    addCountersunkScrew(closer, ex, clY - railH * 0.5, clCZ - 0.019, 'y', -1, baseBrass, cavityMat, 0.0028);
    addCountersunkScrew(closer, ex, clY - railH * 0.5, clCZ + 0.019, 'y', -1, baseBrass, cavityMat, 0.0028);
  }

  // Two recessed brass hydraulic damping adjustment valve screws near hinge side
  for (const vx of [clX1 - 0.036, clX1 - 0.056]) {
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0045, 0.0045, 0.0022, 14),
      bronzeMat
    );
    collar.position.set(vx, clY - railH * 0.5 + 0.0002, clCZ - 0.0225);
    closer.add(collar);
    addCountersunkScrew(closer, vx, clY - railH * 0.5 - 0.0002, clCZ - 0.0225, 'y', -1, brassBrightMat, cavityMat, 0.0030);
  }

  // Sliding brushed-brass cam roller carriage block nestled inside the left-center of track
  const carX = 3.865;
  closer.add(
    makeRoundedBox(0.052, 0.010, 0.024, 0.002, bronzeMat, carX, clY - 0.002, clCZ, false, true)
  );
  const carPin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0068, 0.0068, 0.014, 18),
    brassBrightMat
  );
  carPin.position.set(carX, clY - 0.007, clCZ);
  closer.add(carPin);

  // Heavy cylindrical hinge-side hydraulic cam spindle & pivot knuckle
  const spindleX = clX1 - 0.042; // ~4.193 m (right over D1 hinge side)
  const spindleCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.015, 0.006, 22),
    bronzeMat
  );
  spindleCollar.position.set(spindleX, clY - 0.005, clCZ);
  closer.add(spindleCollar);
  const spindleCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.011, 0.012, 22),
    brassBrightMat
  );
  spindleCap.position.set(spindleX, clY - 0.011, clCZ);
  closer.add(spindleCap);

  // Heavy flat tapered brushed-brass hydraulic closer arm linking spindle to cam carriage
  const armLen = spindleX - carX;
  const armCX = (spindleX + carX) * 0.5;
  const arm = makeRoundedBox(
    armLen + 0.012, 0.0065, 0.018, 0.0018,
    brassBrightMat, armCX, clY - 0.0115, clCZ, true, true
  );
  closer.add(arm);

  // Fine recessed dark-bronze center relief groove milled along top/bottom of hydraulic arm
  closer.add(
    makeRoundedBox(armLen - 0.048, 0.0015, 0.005, 0.0004, bronzeMat, armCX, clY - 0.0148, clCZ, false, false)
  );

  // Underside locking cap washers on both pivots
  for (const px of [carX, spindleX]) {
    const washer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0055, 0.0055, 0.0025, 16),
      bronzeMat
    );
    washer.position.set(px, clY - 0.0155, clCZ);
    closer.add(washer);
  }

  // =========================================================================
  // 4. ARCHITECTURAL SUITE NUMBER PLAQUE ("SUITE 02" / "KIDS SUITE")
  //    Mounted cleanly on lobby-side wall outside D1:
  //    X = 3.12, Y = 1.62, Z = 6.245, facing +Z into lobby
  // =========================================================================
  const plaqueGroup = new THREE.Group();
  plaqueGroup.name = 'D1_SuiteNumberPlaque';
  plaqueGroup.position.set(3.12, 1.62, 6.245);
  (backdropGroup || group).add(plaqueGroup);
  group.userData.plaqueGroup = plaqueGroup;

  // Lobby wall inner face in lobbyHallway.js sits at Z = 6.236 → local z = -0.009
  const backW = 0.156;
  const backH = 0.214;
  const backD = 0.008;
  // Slim chamfered dark-bronze mounting plate seated flush against wall (local Z = -0.009 .. -0.001)
  plaqueGroup.add(
    makeRoundedBox(backW, backH, backD, 0.0024, bronzeMat, 0, 0, -0.005, true, true)
  );
  // Crisp hairline brass reveal step framing the dark-bronze shadow backing
  plaqueGroup.add(
    makeRoundedBox(backW - 0.006, backH - 0.006, 0.0016, 0.0012, baseBrass, 0, 0, -0.0005, false, true)
  );

  // Four tiny concealed machined edge standoffs creating a crisp floating shadow gap
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const standoff = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0038, 0.0038, 0.011, 16),
        brassBrightMat
      );
      standoff.rotation.x = Math.PI / 2;
      standoff.position.set(sx * 0.056, sy * 0.084, 0.0045);
      standoff.castShadow = true;
      standoff.receiveShadow = true;
      plaqueGroup.add(standoff);
    }
  }

  // Brushed champagne-brass floating front plaque body (chamfered rounded slab)
  const faceW = 0.144;
  const faceH = 0.202;
  const faceD = 0.0048;
  const faceZ = 0.0102; // front plane sits at world Z = 6.2576
  plaqueGroup.add(
    makeRoundedBox(faceW, faceH, faceD, 0.0018, brassBrightMat, 0, 0, faceZ, true, true)
  );

  // Subtle recessed dark-bronze perimeter edge collar behind floating face for luxury crispness
  plaqueGroup.add(
    makeRoundedBox(faceW - 0.004, faceH - 0.004, 0.0020, 0.0010, bronzeMat, 0, 0, faceZ - 0.0024, false, true)
  );

  // High-res CanvasTexture minimalist engraved serif numeral "02" / "KIDS SUITE"
  const { map: plaqueMap, bumpMap: plaqueBump } = makeSuitePlaqueTextures();
  const plaqueFaceMat = new THREE.MeshStandardMaterial({
    map: plaqueMap,
    bumpMap: plaqueBump,
    bumpScale: 0.0012,
    metalness: 0.86,
    roughness: 0.26,
    envMapIntensity: 1.55,
  });

  const facePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(faceW - 0.003, faceH - 0.003),
    plaqueFaceMat
  );
  // Facing +Z directly into the lobby hallway
  facePlane.position.set(0, 0, faceZ + faceD * 0.5 + 0.0002);
  facePlane.castShadow = false;
  facePlane.receiveShadow = true;
  plaqueGroup.add(facePlane);

  return { group };
}
