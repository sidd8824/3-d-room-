import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Bespoke Villa 512 heavy luxury entrance door on the South wall (facing -Z into the room).
export function buildEntranceDoor(parent, mats, hinged = false) {
  const root = new THREE.Group();
  root.position.set(0.77, 0, 6.10);
  parent.add(root);

  // Hand-rubbed satin French-polish walnut finish for the raised portal & coffered panels
  const satinWalnut = mats.darkWalnutMat.clone();
  satinWalnut.roughness = 0.46;
  satinWalnut.envMapIntensity = 1.05;

  const coreWood = mats.wardrobeWoodMat.clone();
  coreWood.roughness = 0.52;

  const reedMat = mats.darkWalnutMat.clone();
  reedMat.roughnessMap = null;
  reedMat.roughness = 0.56;

  const brass = mats.brushedBrassMat;
  const brightBrass = mats.brightGoldBrassMat || mats.brushedBrassMat;
  const bronze = mats.darkBronzeFrame;
  const glow = mats.warmCoveGlow;
  const leatherGrip = new THREE.MeshStandardMaterial({
    color: 0x261811,
    roughness: 0.62,
    metalness: 0.06,
  });

  // Warm backlit honey-onyx accent material echoing the Master Bedroom feature wall
  const onyxAccent = mats.onyxWaveMat.clone();
  onyxAccent.emissiveIntensity = Math.max(onyxAccent.emissiveIntensity || 0.7, 0.95);

  const frame = new Map();
  let buckets = frame;
  function addGeo(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, upright = false) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (rx || ry || rz) {
      const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz));
      g.applyMatrix4(m);
    }
    g.translate(x, y, z);
    if ((mat === coreWood || mat === satinWalnut || mat === reedMat) && g.attributes.uv) {
      const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        const u = Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) : p.getX(i);
        const v = Math.abs(n.getY(i)) > 0.5 ? p.getZ(i) : p.getY(i);
        uv.setXY(i, (upright ? v * 0.42 : u * 0.85) + 0.5, (upright ? -u * 0.85 : v * 0.42) + 0.25);
      }
    }
    if (!buckets.has(mat)) buckets.set(mat, []);
    buckets.get(mat).push(g);
  }

  function rbox(w, h, d, r, mat, x, y, z) {
    addGeo(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w * 0.4, h * 0.4, d * 0.4)), mat, x, y, z, 0, 0, 0, h > w);
  }

  function cyl(rt, rb, h, segs, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
    addGeo(new THREE.CylinderGeometry(rt, rb, h, segs), mat, x, y, z, rx, ry, rz, true);
  }

  // -------------------------------------------------------------------------
  // 1. MONUMENTAL STEPPED PORTAL ARCHITRAVE WITH WARM HALO COVE & BRASS PLINTHS
  // Room wall face is local z = 0; -Z projects into the bedroom.
  // -------------------------------------------------------------------------
  for (const sx of [-1, 1]) {
    // Heavy outer walnut portal pillar
    rbox(0.118, 2.49, 0.090, 0.008, satinWalnut, sx * 0.546, 1.245, -0.029);
    // Stepped inner walnut door stop creating deep architectural shadow
    rbox(0.052, 2.42, 0.116, 0.005, coreWood, sx * 0.492, 1.21, -0.004);
    // Dual champagne-brass architectural pinstripe inlays on the portal casing
    rbox(0.009, 2.435, 0.012, 0.002, brightBrass, sx * 0.486, 1.218, -0.070);
    rbox(0.006, 2.38, 0.008, 0.001, brass, sx * 0.585, 1.24, -0.073);
    // Concealed warm architectural LED cove tucked along the outer wall shadow gap
    rbox(0.007, 2.44, 0.008, 0.001, glow, sx * 0.606, 1.24, -0.006);
    // Solid brushed-brass base plinth boots grounding both portal pillars
    rbox(0.126, 0.105, 0.098, 0.005, brass, sx * 0.546, 0.053, -0.032);
    rbox(0.130, 0.014, 0.102, 0.003, brightBrass, sx * 0.546, 0.106, -0.034);
  }
  // Monumental stepped over-door lintel & projecting crown cornice with warm halo
  rbox(1.23, 0.128, 0.096, 0.009, satinWalnut, 0, 2.488, -0.033);
  rbox(1.28, 0.042, 0.118, 0.008, satinWalnut, 0, 2.564, -0.045);
  rbox(1.035, 0.052, 0.116, 0.005, coreWood, 0, 2.418, -0.004);
  rbox(0.982, 0.009, 0.012, 0.002, brightBrass, 0, 2.426, -0.070);
  rbox(1.245, 0.009, 0.012, 0.002, brightBrass, 0, 2.538, -0.086);
  rbox(1.255, 0.007, 0.008, 0.001, glow, 0, 2.586, -0.008);

  // Heavy dark-bronze & brushed champagne-brass floor threshold plate
  rbox(0.98, 0.014, 0.12, 0.003, bronze, 0, 0.007, -0.01);
  rbox(0.94, 0.006, 0.030, 0.002, brightBrass, 0, 0.015, -0.056);

  // -------------------------------------------------------------------------
  // 2. HEAVY COFFERED, FLUTED & ONYX-INLAID LUXURY DOOR LEAF (94 x 238 cm)
  // -------------------------------------------------------------------------
  if (hinged) buckets = new Map();
  rbox(0.954, 2.392, 0.04, 0.002, bronze, 0, 1.196, 0.018);
  rbox(0.936, 2.378, 0.072, 0.005, coreWood, 0, 1.192, 0.018);

  // Thick proud satin-walnut stiles & rails
  const stileW = 0.112;
  for (const sx of [-1, 1]) {
    rbox(stileW, 2.374, 0.026, 0.006, satinWalnut, sx * (0.468 - stileW / 2), 1.192, -0.024);
  }
  rbox(0.72, 0.125, 0.026, 0.006, satinWalnut, 0, 2.316, -0.024);
  rbox(0.72, 0.105, 0.026, 0.006, satinWalnut, 0, 0.675, -0.024);
  rbox(0.72, 0.165, 0.026, 0.006, satinWalnut, 0, 0.088, -0.024);

  // Double-trimmed brushed champagne-brass kickplate along the heavy bottom rail
  rbox(0.916, 0.098, 0.008, 0.002, brass, 0, 0.058, -0.036);
  rbox(0.916, 0.008, 0.011, 0.002, brightBrass, 0, 0.109, -0.038);

  // --- GRAND UPPER PANEL (Y: 0.74 .. 2.24) with 3D Fluted Walnut & Backlit Onyx Band ---
  const upY = 1.49, upH = 1.49, upW = 0.688;
  rbox(upW + 0.024, upH + 0.024, 0.012, 0.002, bronze, 0, upY, -0.020);
  // Double-stepped champagne-brass inner molding frame with sculpted corner bosses
  for (const sx of [-1, 1]) rbox(0.015, upH + 0.016, 0.022, 0.003, brightBrass, sx * (upW / 2), upY, -0.028);
  for (const sy of [-1, 1]) rbox(upW + 0.016, 0.015, 0.022, 0.003, brightBrass, 0, upY + sy * (upH / 2), -0.028);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    rbox(0.038, 0.038, 0.026, 0.004, brass, sx * (upW / 2 - 0.012), upY + sy * (upH / 2 - 0.012), -0.030);
    rbox(0.020, 0.020, 0.029, 0.003, brightBrass, sx * (upW / 2 - 0.012), upY + sy * (upH / 2 - 0.012), -0.031);
  }
  // 17 sculpted 3D vertical fluted walnut reeds inside the upper coffer
  const nReeds = 17;
  const reedSpan = upW - 0.036;
  const reedStep = reedSpan / nReeds;
  for (let i = 0; i < nReeds; i++) {
    const rx = -reedSpan / 2 + (i + 0.5) * reedStep;
    cyl(reedStep * 0.44, reedStep * 0.44, upH - 0.026, 12, reedMat, rx, upY, -0.019);
  }
  // Signature Villa 512 backlit honey-onyx & double-brass architectural inlay band across upper panel
  const bandY = 1.94;
  rbox(upW - 0.016, 0.068, 0.016, 0.003, bronze, 0, bandY, -0.027);
  rbox(upW - 0.024, 0.044, 0.016, 0.002, onyxAccent, 0, bandY, -0.031);
  for (const sy of [-1, 1]) {
    rbox(upW - 0.012, 0.011, 0.022, 0.002, brightBrass, 0, bandY + sy * 0.031, -0.032);
  }

  // --- HEAVY LOWER COFFERED PANEL (Y: 0.18 .. 0.61) with Brass Inlay & Corner Bosses ---
  const loY = 0.395, loH = 0.415, loW = 0.688;
  rbox(loW + 0.024, loH + 0.024, 0.012, 0.002, bronze, 0, loY, -0.020);
  for (const sx of [-1, 1]) rbox(0.015, loH + 0.016, 0.022, 0.003, brightBrass, sx * (loW / 2), loY, -0.028);
  for (const sy of [-1, 1]) rbox(loW + 0.016, 0.015, 0.022, 0.003, brightBrass, 0, loY + sy * (loH / 2), -0.028);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    rbox(0.034, 0.034, 0.025, 0.004, brass, sx * (loW / 2 - 0.010), loY + sy * (loH / 2 - 0.010), -0.030);
  }
  // Raised satin-walnut beveled fielded plaque with fine inner brass pinstripe
  rbox(loW - 0.048, loH - 0.048, 0.024, 0.009, satinWalnut, 0, loY, -0.023);
  rbox(loW - 0.105, loH - 0.105, 0.016, 0.006, coreWood, 0, loY, -0.033);
  for (const sx of [-1, 1]) rbox(0.005, loH - 0.125, 0.006, 0.001, brightBrass, sx * ((loW - 0.125) / 2), loY, -0.040);
  for (const sy of [-1, 1]) rbox(loW - 0.125, 0.005, 0.006, 0.001, brightBrass, 0, loY + sy * ((loH - 0.125) / 2), -0.040);

  // -------------------------------------------------------------------------
  // 3. BESPOKE COUTURE HARDWARE (CHAMPAGNE BRASS + STITCHED LEATHER GRIP)
  // Looking from the bedroom toward +Z: +X is left (lock side), -X is right (hinge side).
  // -------------------------------------------------------------------------
  const lx = 0.408;
  // Double-stepped luxury escutcheon backplate with recessed dark-leather inlay panel
  rbox(0.072, 0.345, 0.008, 0.003, bronze, lx, 1.005, -0.038);
  rbox(0.064, 0.335, 0.013, 0.004, brightBrass, lx, 1.005, -0.042);
  rbox(0.046, 0.312, 0.006, 0.002, leatherGrip, lx, 1.005, -0.047);
  // Four recessed brass corner finials on the escutcheon
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    cyl(0.0045, 0.0045, 0.006, 12, brightBrass, lx + sx * 0.024, 1.005 + sy * 0.154, -0.048, Math.PI / 2);
  }
  // Stepped machined rose collar & solid brass shank neck
  cyl(0.026, 0.028, 0.014, 28, brightBrass, lx, 1.078, -0.054, Math.PI / 2);
  cyl(0.016, 0.017, 0.046, 22, brass, lx, 1.078, -0.077, Math.PI / 2);
  // Sculpted champagne-brass designer lever with stitched espresso-leather grip wrap
  rbox(0.166, 0.028, 0.020, 0.006, brightBrass, lx - 0.070, 1.078, -0.098);
  rbox(0.096, 0.030, 0.022, 0.005, leatherGrip, lx - 0.084, 1.078, -0.098);
  // Brass trim rings flanking the leather grip
  for (const ox of [-0.033, -0.135]) {
    rbox(0.009, 0.032, 0.024, 0.002, brightBrass, lx + ox, 1.078, -0.098);
  }
  rbox(0.018, 0.028, 0.026, 0.005, brightBrass, lx - 0.146, 1.078, -0.092);

  // Heavy mortise brass cylinder lock & luxury thumbturn below lever
  cyl(0.019, 0.021, 0.014, 24, brightBrass, lx, 0.935, -0.053, Math.PI / 2);
  rbox(0.005, 0.020, 0.006, 0.001, bronze, lx, 0.935, -0.059);
  cyl(0.016, 0.018, 0.014, 22, brightBrass, lx, 0.874, -0.053, Math.PI / 2);
  rbox(0.040, 0.012, 0.015, 0.004, brightBrass, lx, 0.874, -0.064);

  // Three heavy exposed machined champagne-brass architectural barrel hinges (-X)
  for (const hy of [0.34, 1.22, 2.10]) {
    cyl(0.013, 0.013, 0.116, 20, brightBrass, -0.466, hy, -0.045);
    for (const end of [-1, 1]) {
      cyl(0.009, 0.013, 0.016, 16, brightBrass, -0.466, hy + end * 0.064, -0.045);
    }
    rbox(0.034, 0.090, 0.009, 0.002, brass, -0.456, hy, -0.037);
  }

  // -------------------------------------------------------------------------
  // 4. LOBBY-FACING REVERSE (+Z) FACE & ACOUSTIC GASKET (ONLY WHEN hinged === true)
  // Leaves Master Bedroom (hinged === false) 100% untouched.
  // Core wood back (+Z) face sits at local z = +0.054 (0.018 + 0.072 / 2).
  // -------------------------------------------------------------------------
  if (hinged) {
    const rubberGasket = new THREE.MeshStandardMaterial({
      color: 0x171412,
      roughness: 0.90,
      metalness: 0.04,
    });

    // Dark rubber acoustic gasket edge band around lock, hinge, top & bottom drop-seal
    for (const sx of [-1, 1]) {
      rbox(0.006, 2.376, 0.012, 0.002, rubberGasket, sx * 0.469, 1.192, 0.042);
      // Secondary acoustic rebate bulb strip near the -Z stop lip
      rbox(0.005, 2.374, 0.008, 0.002, rubberGasket, sx * 0.476, 1.192, 0.006);
    }
    rbox(0.938, 0.006, 0.012, 0.002, rubberGasket, 0, 2.382, 0.042);
    rbox(0.946, 0.005, 0.008, 0.002, rubberGasket, 0, 2.390, 0.006);
    // Recessed automatic acoustic bottom drop-seal bar
    rbox(0.90, 0.008, 0.022, 0.002, rubberGasket, 0, 0.005, 0.018);

    // Matching proud satin-walnut stiles & rails on the +Z lobby-facing face (outer face z = +0.069)
    for (const sx of [-1, 1]) {
      rbox(stileW, 2.374, 0.020, 0.005, satinWalnut, sx * (0.468 - stileW / 2), 1.192, 0.059);
    }
    rbox(0.72, 0.125, 0.020, 0.005, satinWalnut, 0, 2.316, 0.059);
    rbox(0.72, 0.105, 0.020, 0.005, satinWalnut, 0, 0.675, 0.059);
    rbox(0.72, 0.165, 0.020, 0.005, satinWalnut, 0, 0.088, 0.059);

    // Matching double-trimmed brushed champagne-brass kickplate on +Z face
    rbox(0.916, 0.098, 0.008, 0.002, brass, 0, 0.058, 0.070);
    rbox(0.916, 0.008, 0.011, 0.002, brightBrass, 0, 0.109, 0.0715);

    // --- UPPER RAISED PANEL WITH STEPPED BRASS MOLDINGS (+Z face) ---
    rbox(upW + 0.024, upH + 0.024, 0.010, 0.002, bronze, 0, upY, 0.056);
    for (const sx of [-1, 1]) rbox(0.015, upH + 0.016, 0.020, 0.003, brightBrass, sx * (upW / 2), upY, 0.063);
    for (const sy of [-1, 1]) rbox(upW + 0.016, 0.015, 0.020, 0.003, brightBrass, 0, upY + sy * (upH / 2), 0.063);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      rbox(0.036, 0.036, 0.023, 0.004, brass, sx * (upW / 2 - 0.012), upY + sy * (upH / 2 - 0.012), 0.065);
      rbox(0.018, 0.018, 0.026, 0.003, brightBrass, sx * (upW / 2 - 0.012), upY + sy * (upH / 2 - 0.012), 0.067);
    }
    // Raised satin-walnut beveled fielded plaque + recessed shadow groove + inner brass pinstripe
    rbox(upW - 0.044, upH - 0.044, 0.018, 0.008, satinWalnut, 0, upY, 0.060);
    rbox(upW - 0.100, upH - 0.100, 0.010, 0.003, bronze, 0, upY, 0.065);
    rbox(upW - 0.118, upH - 0.118, 0.014, 0.006, coreWood, 0, upY, 0.068);
    for (const sx of [-1, 1]) rbox(0.006, upH - 0.132, 0.006, 0.001, brightBrass, sx * ((upW - 0.132) / 2), upY, 0.075);
    for (const sy of [-1, 1]) rbox(upW - 0.132, 0.006, 0.006, 0.001, brightBrass, 0, upY + sy * ((upH - 0.132) / 2), 0.075);
    // Subtle architectural double-brass horizontal accent band echoing front onyx band
    rbox(upW - 0.136, 0.040, 0.008, 0.002, bronze, 0, bandY, 0.073);
    for (const sy of [-1, 1]) {
      rbox(upW - 0.130, 0.008, 0.010, 0.002, brightBrass, 0, bandY + sy * 0.020, 0.075);
    }

    // --- LOWER RAISED PANEL WITH STEPPED BRASS MOLDINGS (+Z face) ---
    rbox(loW + 0.024, loH + 0.024, 0.010, 0.002, bronze, 0, loY, 0.056);
    for (const sx of [-1, 1]) rbox(0.015, loH + 0.016, 0.020, 0.003, brightBrass, sx * (loW / 2), loY, 0.063);
    for (const sy of [-1, 1]) rbox(loW + 0.016, 0.015, 0.020, 0.003, brightBrass, 0, loY + sy * (loH / 2), 0.063);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      rbox(0.034, 0.034, 0.023, 0.004, brass, sx * (loW / 2 - 0.010), loY + sy * (loH / 2 - 0.010), 0.065);
      rbox(0.016, 0.016, 0.025, 0.003, brightBrass, sx * (loW / 2 - 0.010), loY + sy * (loH / 2 - 0.010), 0.0665);
    }
    rbox(loW - 0.048, loH - 0.048, 0.018, 0.008, satinWalnut, 0, loY, 0.060);
    rbox(loW - 0.105, loH - 0.105, 0.014, 0.006, coreWood, 0, loY, 0.067);
    for (const sx of [-1, 1]) rbox(0.005, loH - 0.125, 0.006, 0.001, brightBrass, sx * ((loW - 0.125) / 2), loY, 0.074);
    for (const sy of [-1, 1]) rbox(loW - 0.125, 0.005, 0.006, 0.001, brightBrass, 0, loY + sy * ((loH - 0.125) / 2), 0.074);

    // --- MATCHING CHAMPAGNE-BRASS + LEATHER HARDWARE (+Z face) ---
    // Double-stepped escutcheon backplate with recessed stitched leather inlay
    rbox(0.072, 0.345, 0.008, 0.003, bronze, lx, 1.005, 0.072);
    rbox(0.064, 0.335, 0.013, 0.004, brightBrass, lx, 1.005, 0.076);
    rbox(0.046, 0.312, 0.006, 0.002, leatherGrip, lx, 1.005, 0.081);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      cyl(0.0045, 0.0045, 0.006, 12, brightBrass, lx + sx * 0.024, 1.005 + sy * 0.154, 0.082, Math.PI / 2);
    }
    // Rose collar & solid brass shank neck
    cyl(0.026, 0.028, 0.014, 28, brightBrass, lx, 1.078, 0.088, Math.PI / 2);
    cyl(0.016, 0.017, 0.046, 22, brass, lx, 1.078, 0.111, Math.PI / 2);
    // Designer lever handle with stitched espresso-leather grip wrap & trim rings
    rbox(0.166, 0.028, 0.020, 0.006, brightBrass, lx - 0.070, 1.078, 0.132);
    rbox(0.096, 0.030, 0.022, 0.005, leatherGrip, lx - 0.084, 1.078, 0.132);
    for (const ox of [-0.033, -0.135]) {
      rbox(0.009, 0.032, 0.024, 0.002, brightBrass, lx + ox, 1.078, 0.132);
    }
    rbox(0.018, 0.028, 0.026, 0.005, brightBrass, lx - 0.146, 1.078, 0.126);

    // Mortise brass cylinder lock & privacy thumbturn on +Z face
    cyl(0.019, 0.021, 0.014, 24, brightBrass, lx, 0.935, 0.087, Math.PI / 2);
    rbox(0.005, 0.020, 0.006, 0.001, bronze, lx, 0.935, 0.093);
    cyl(0.016, 0.018, 0.014, 22, brightBrass, lx, 0.874, 0.087, Math.PI / 2);
    rbox(0.040, 0.012, 0.015, 0.004, brightBrass, lx, 0.874, 0.098);
  }

  function assemble(parts, owner) {
    for (const [mat, geos] of parts) {
      const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
      mesh.castShadow = mesh.receiveShadow = true;
      owner.add(mesh);
    }
  }
  assemble(frame, root);
  if (hinged) {
    const pivot = new THREE.Group();
    pivot.position.set(-.466,0,-.045);
    const leaf = new THREE.Group();
    leaf.position.copy(pivot.position).negate();
    pivot.add(leaf);
    root.add(pivot);
    root.userData.pivot = pivot;
    assemble(buckets, leaf);
  }
  return root;
}
