import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SUITE_W, SUITE_D, CEIL_H, WARDROBE, ENTRY, WINDOW } from './layout.js';

/**
 * Luxury villa perimeter architectural trimwork for Villa 512 — Kids' Sculptural Suite.
 *
 * All dimensions are derived directly from layout.js and matched to the exact world
 * bounds of scene.js, entranceDoor.js, wardrobes.js, relief.js, and ceilingDetail.js
 * so every profile seats flush with zero z-fighting, zero floating geometry, and
 * millimeter-clean terminations around openings.
 *
 * @param {THREE.Object3D} parent
 * @param {object} mats - Material dictionary from createKidsMaterials()
 * @returns {{ group: THREE.Group, ledMeshes: THREE.Mesh[] }}
 */
export function buildArchitecturalTrim(parent, mats) {
  const group = new THREE.Group();
  group.name = 'ArchitecturalTrim';
  parent.add(group);

  // Clone shared materials so finish tuning never mutates other modules.
  const skirtingMat = mats.cleanWallMat.clone();
  skirtingMat.color.setHex(0xe2d6c6);
  skirtingMat.roughness = 0.48;
  skirtingMat.metalness = 0.02;
  skirtingMat.envMapIntensity = 0.56;

  const lipPlasterMat = mats.cleanWallMat.clone();
  lipPlasterMat.color.setHex(0xece2d5);
  lipPlasterMat.roughness = 0.72;
  lipPlasterMat.metalness = 0.0;
  lipPlasterMat.envMapIntensity = 0.40;

  const bronzeChannelMat = mats.darkBronzeMat.clone();
  bronzeChannelMat.color.setHex(0x28201a);
  bronzeChannelMat.roughness = 0.34;
  bronzeChannelMat.metalness = 0.80;
  bronzeChannelMat.envMapIntensity = 1.05;

  const brassInlayMat = mats.champagneChromeMat.clone();
  brassInlayMat.color.setHex(0xdec59a);
  brassInlayMat.roughness = 0.22;
  brassInlayMat.metalness = 0.94;
  brassInlayMat.envMapIntensity = 1.65;

  const pilasterWalnutMat = mats.walnutMat.clone();
  pilasterWalnutMat.color.setHex(0xb89372);
  pilasterWalnutMat.roughness = 0.46;
  pilasterWalnutMat.metalness = 0.03;
  pilasterWalnutMat.envMapIntensity = 0.95;

  // Material buckets for clean single-batch merging (minimal draw calls).
  const buckets = new Map();
  const labels = new Map([
    [skirtingMat, 'Trim_SkirtingLacquer'],
    [lipPlasterMat, 'Trim_CeilingPlasterLip'],
    [bronzeChannelMat, 'Trim_DarkBronzeChannels'],
    [brassInlayMat, 'Trim_ChampagneBrassBeads'],
    [pilasterWalnutMat, 'Trim_WalnutPilaster'],
  ]);

  function addRoundedBox(x0, x1, y0, y1, z0, z1, mat, radius = 0.002, segs = 2, uprightUV = false) {
    const w = x1 - x0;
    const h = y1 - y0;
    const d = z1 - z0;
    if (w <= 0.0004 || h <= 0.0004 || d <= 0.0004) return;

    const r = Math.min(radius, w * 0.42, h * 0.42, d * 0.42);
    const geo = new RoundedBoxGeometry(w, h, d, segs, r);
    const g = geo.index ? geo.toNonIndexed() : geo;
    geo.dispose && g !== geo && geo.dispose();

    g.translate((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);

    // Normalize UVs to world metres so wood grain and plaster micro-normals stay consistent.
    const pos = g.attributes.position;
    const nrm = g.attributes.normal;
    const uv = g.attributes.uv;
    if (pos && nrm && uv) {
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i);
        const py = pos.getY(i);
        const pz = pos.getZ(i);
        const nx = Math.abs(nrm.getX(i));
        const ny = Math.abs(nrm.getY(i));
        if (ny > 0.5) {
          uv.setXY(i, px * 0.8, pz * 0.8);
        } else if (nx > 0.5) {
          uv.setXY(i, uprightUV ? py * 0.48 : pz * 0.8, uprightUV ? pz * 0.9 : py * 0.8);
        } else {
          uv.setXY(i, uprightUV ? py * 0.48 : px * 0.8, uprightUV ? px * 0.9 : py * 0.8);
        }
      }
    }

    if (!buckets.has(mat)) buckets.set(mat, []);
    buckets.get(mat).push(g);
  }

  // -------------------------------------------------------------------------
  // Exact architectural coordinates matched to scene.js / GLB transforms
  // -------------------------------------------------------------------------
  const W = SUITE_W; // 4.445
  const D = SUITE_D; // 6.096
  const H = CEIL_H;  // 3.30

  // Royal 3-Kid Study Wall on X = 0 spans Z ∈ [0.640, 4.720] (pilasters & cornice to soffit Y = 3.160)
  const STUDY_NORTH = 0.640;
  const STUDY_SOUTH = 4.720;

  // Window mullions in scene.js are 45 mm wide centered on WINDOW.left / WINDOW.right
  const winLeftOuter = WINDOW.left - 0.0225;
  const winRightOuter = WINDOW.right + 0.0225;
  const winSillFrontZ = 0.045; // Sill bar spans Z = -0.045..0.045, Y = 0..0.08
  const winMullionFrontZ = 0.050; // Mullions span Z = -0.020..0.050

  // Entry door (D1) portal boot in entranceDoor.js (scaled by ENTRY.width / 0.954)
  const doorScale = ENTRY.width / 0.954;
  const doorCenterX = ENTRY.hinge - ENTRY.width * 0.5;
  const d1BootHalfW = 0.611 * doorScale;
  const d1BootLeft = doorCenterX - d1BootHalfW;   // ~3.175 m
  const d1BootRight = doorCenterX + d1BootHalfW;  // ~4.386 m

  // Right feature wall (kids-feature-wall.glb) marble face sits 24 mm inside SUITE_W
  const marbleFaceX = W - 0.024; // 4.421 m

  // Return pilaster framing D1 corner & terminating the right-wall relief
  const pilasterX0 = 4.402;
  const pilasterX1 = W;
  const pilasterZ0 = 5.966;
  const pilasterZ1 = D;

  // North & south vertical feature-wall termination channel coordinates
  const termNorthZ0 = 0.001;
  const termNorthZ1 = 0.022;
  const termSouthZ0 = 5.950;
  const termSouthZ1 = pilasterZ0;

  // Bulkhead perimeter soffit in kids-ceiling.glb sits at Y = 3.160
  const soffitY = 3.160;

  // -------------------------------------------------------------------------
  // 1. FLUSH SHADOW-GAP SKIRTING / BASEBOARDS (110 mm total assembly)
  //    - Y = 0.000..0.092 : beveled satin skirting face (16 mm proud of wall)
  //    - Y = 0.092..0.098 : 6 mm brushed champagne-brass top inlay strip
  //    - Y = 0.098..0.110 : 12 mm recessed dark-bronze shadow reveal channel
  // -------------------------------------------------------------------------
  const SKIRT_H = 0.092;
  const BRASS_Y0 = 0.092;
  const BRASS_Y1 = 0.098;
  const REVEAL_Y0 = 0.098;
  const REVEAL_Y1 = 0.110;
  const SKIRT_D = 0.016;
  const BRASS_D = 0.0145;
  const REVEAL_D = 0.008;

  // Helper: X-aligned skirting along Z wall (dirZ = +1 north wall, -1 south wall)
  function addSkirtingAlongX(x0, x1, wallZ, dirZ) {
    if (x1 - x0 <= 0.004) return;
    const zFace = (depth) =>
      dirZ > 0 ? [wallZ, wallZ + depth] : [wallZ - depth, wallZ];
    const [r0, r1] = zFace(REVEAL_D);
    const [b0, b1] = zFace(BRASS_D);
    const [s0, s1] = zFace(SKIRT_D);
    // Floor contact skirting with crisp top bevel
    addRoundedBox(x0, x1, 0.0, SKIRT_H, s0, s1, skirtingMat, 0.0022, 2);
    // Slim 6 mm champagne-brass crown inlay
    addRoundedBox(x0, x1, BRASS_Y0, BRASS_Y1, b0, b1, brassInlayMat, 0.001, 2);
    // Recessed 12 mm dark-bronze shadow reveal channel
    addRoundedBox(x0, x1, REVEAL_Y0, REVEAL_Y1, r0, r1, bronzeChannelMat, 0.0008, 1);
  }

  // Helper: Z-aligned skirting along X wall (dirX = +1 left wall)
  function addSkirtingAlongZ(z0, z1, wallX, dirX) {
    if (z1 - z0 <= 0.004) return;
    const xFace = (depth) =>
      dirX > 0 ? [wallX, wallX + depth] : [wallX - depth, wallX];
    const [r0, r1] = xFace(REVEAL_D);
    const [b0, b1] = xFace(BRASS_D);
    const [s0, s1] = xFace(SKIRT_D);
    addRoundedBox(s0, s1, 0.0, SKIRT_H, z0, z1, skirtingMat, 0.0022, 2);
    addRoundedBox(b0, b1, BRASS_Y0, BRASS_Y1, z0, z1, brassInlayMat, 0.001, 2);
    addRoundedBox(r0, r1, REVEAL_Y0, REVEAL_Y1, z0, z1, bronzeChannelMat, 0.0008, 1);
  }

  // Left wall (X = 0): stops cleanly at the Royal Study Wall pilasters & wardrobe
  addSkirtingAlongZ(SKIRT_D + 0.0005, STUDY_NORTH, 0.0, +1);
  addSkirtingAlongZ(STUDY_SOUTH, WARDROBE.minZ, 0.0, +1);

  // North wall (Z = 0): stops cleanly at window reveal channels & right-wall termination channel
  addSkirtingAlongX(0.001, winLeftOuter - 0.0102, 0.0, +1);
  addSkirtingAlongX(winRightOuter + 0.0102, pilasterX0 - 0.0005, 0.0, +1);

  // South wall (Z = SUITE_D): stops cleanly at wardrobe side & D1 architrave plinth boot
  addSkirtingAlongX(WARDROBE.maxX + 0.0005, d1BootLeft - 0.0005, D, -1);
  // Crisp recessed dark-bronze shadow plinth connector between D1 boot and return pilaster
  addRoundedBox(d1BootRight + 0.0005, pilasterX0 - 0.0005, 0.0, REVEAL_Y1, D - 0.012, D - 0.0005, bronzeChannelMat, 0.001, 1);
  addRoundedBox(d1BootRight + 0.0005, pilasterX0 - 0.0005, BRASS_Y0, BRASS_Y1, D - 0.015, D - 0.011, brassInlayMat, 0.0008, 1);

  // Right wall (X = SUITE_W): recessed shadow-gap dark-bronze plinth track 8 mm proud of marble face
  // Terminates the sculpted marble & lower ripple terrain cleanly onto the oak floor
  addRoundedBox(marbleFaceX - 0.008, W - 0.0005, 0.0, 0.056, termNorthZ1 + 0.0005, termSouthZ0 - 0.0005, bronzeChannelMat, 0.0015, 2);
  addRoundedBox(marbleFaceX - 0.010, marbleFaceX - 0.0005, 0.056, 0.062, termNorthZ1 + 0.0005, termSouthZ0 - 0.0005, brassInlayMat, 0.001, 2);
  addRoundedBox(marbleFaceX - 0.002, W - 0.0005, 0.062, 0.068, termNorthZ1 + 0.0005, termSouthZ0 - 0.0005, bronzeChannelMat, 0.0006, 1);

  // -------------------------------------------------------------------------
  // 2. FEATURE WALL CRISP TERMINATION BEADS & D1 RETURN PILASTER
  // -------------------------------------------------------------------------
  // North corner vertical recessed dark-bronze + champagne-brass edge channel (full height Y=0..3.30)
  addRoundedBox(pilasterX0, W - 0.0005, 0.0, H, termNorthZ0, termNorthZ1, bronzeChannelMat, 0.0015, 2);
  addRoundedBox(pilasterX0 - 0.002, pilasterX0 + 0.008, 0.0, H, termNorthZ1 - 0.0055, termNorthZ1 + 0.0005, brassInlayMat, 0.001, 2);

  // South corner vertical recessed dark-bronze + champagne-brass edge channel between marble & pilaster
  addRoundedBox(pilasterX0 + 0.003, W - 0.0005, 0.0, H, termSouthZ0, termSouthZ1, bronzeChannelMat, 0.0015, 2);
  addRoundedBox(pilasterX0, pilasterX0 + 0.009, 0.0, H, termSouthZ0 - 0.0005, termSouthZ0 + 0.007, brassInlayMat, 0.001, 2);

  // Slender satin-walnut return pilaster next to D1 architrave (X=4.402..4.445, Z=5.966..6.096, Y=0..3.30)
  // Grounded with a solid champagne-brass plinth boot and subtle vertical brass inlay pinstripe
  addRoundedBox(pilasterX0 - 0.002, pilasterX1 - 0.0005, 0.0, 0.064, pilasterZ0 - 0.002, pilasterZ1 - 0.0005, brassInlayMat, 0.002, 2);
  addRoundedBox(pilasterX0 + 0.002, pilasterX1 - 0.0005, 0.064, 0.072, pilasterZ0 + 0.002, pilasterZ1 - 0.0005, bronzeChannelMat, 0.0008, 1);
  addRoundedBox(pilasterX0, pilasterX1 - 0.0005, 0.072, H, pilasterZ0, pilasterZ1 - 0.0005, pilasterWalnutMat, 0.003, 3, true);
  // Subtle vertical champagne-brass inlay bead along room-facing edge of pilaster
  addRoundedBox(pilasterX0 - 0.0025, pilasterX0 + 0.0015, 0.074, soffitY - 0.036, pilasterZ0 + 0.016, pilasterZ0 + 0.022, brassInlayMat, 0.0008, 1);

  // -------------------------------------------------------------------------
  // 3. PERIMETER CEILING SHADOW-LINE REVEAL (negative detail at bulkhead soffit Y=3.160)
  //    - Y = 3.144..3.159 : recessed dark anodized bronze shadow groove
  //    - Y = 3.141..3.144 : whisper-thin champagne-brass hairline accent
  //    - Y = 3.126..3.141 : chamfered satin plaster lip framing the shadow line
  // -------------------------------------------------------------------------
  const GROOVE_Y0 = soffitY - 0.016; // 3.144
  const GROOVE_Y1 = soffitY - 0.001; // 3.159
  const TRIM_Y0 = soffitY - 0.019;   // 3.141
  const TRIM_Y1 = GROOVE_Y0;         // 3.144
  const LIP_Y0 = soffitY - 0.034;    // 3.126
  const LIP_Y1 = TRIM_Y0;            // 3.141

  function addCeilingRevealAlongX(x0, x1, wallZ, dirZ, lipDepth = 0.012) {
    if (x1 - x0 <= 0.004) return;
    const zSpan = (depth) => (dirZ > 0 ? [wallZ, wallZ + depth] : [wallZ - depth, wallZ]);
    const [g0, g1] = zSpan(Math.max(0.005, lipDepth - 0.005));
    const [t0, t1] = zSpan(Math.max(0.007, lipDepth - 0.002));
    const [l0, l1] = zSpan(lipDepth);
    addRoundedBox(x0, x1, GROOVE_Y0, GROOVE_Y1, g0, g1, bronzeChannelMat, 0.0008, 1);
    addRoundedBox(x0, x1, TRIM_Y0, TRIM_Y1, t0, t1, brassInlayMat, 0.0007, 1);
    addRoundedBox(x0, x1, LIP_Y0, LIP_Y1, l0, l1, lipPlasterMat, 0.0022, 2);
  }

  function addCeilingRevealAlongZ(z0, z1, wallX, dirX, lipDepth = 0.012) {
    if (z1 - z0 <= 0.004) return;
    const xSpan = (depth) => (dirX > 0 ? [wallX, wallX + depth] : [wallX - depth, wallX]);
    const [g0, g1] = xSpan(Math.max(0.005, lipDepth - 0.005));
    const [t0, t1] = xSpan(Math.max(0.007, lipDepth - 0.002));
    const [l0, l1] = xSpan(lipDepth);
    addRoundedBox(g0, g1, GROOVE_Y0, GROOVE_Y1, z0, z1, bronzeChannelMat, 0.0008, 1);
    addRoundedBox(t0, t1, TRIM_Y0, TRIM_Y1, z0, z1, brassInlayMat, 0.0007, 1);
    addRoundedBox(l0, l1, LIP_Y0, LIP_Y1, z0, z1, lipPlasterMat, 0.0022, 2);
  }

  // Left wall (X = 0): runs cleanly to the Royal Study Wall cornice entablature [0.640, 4.720]
  addCeilingRevealAlongZ(0.013, STUDY_NORTH, 0.0, +1);
  addCeilingRevealAlongZ(STUDY_SOUTH, WARDROBE.minZ, 0.0, +1);

  // North wall (Z=0): runs cleanly behind drapery pelmet (pelmet starts at Z=0.065) to mullions
  addCeilingRevealAlongX(0.001, winLeftOuter - 0.0105, 0.0, +1);
  addCeilingRevealAlongX(winRightOuter + 0.0105, pilasterX0 - 0.0005, 0.0, +1);

  // South wall (Z=SUITE_D): runs from wardrobe right edge to return pilaster
  addCeilingRevealAlongX(WARDROBE.maxX + 0.0005, pilasterX0 - 0.0005, D, -1);

  // Right wall (X=marbleFaceX): slimmer 8 mm reveal framing the feature wall marble slabs
  addCeilingRevealAlongZ(termNorthZ1 + 0.0005, termSouthZ0 - 0.0005, marbleFaceX, -1, 0.008);

  // -------------------------------------------------------------------------
  // 4. WINDOW SIDE CORNER CHAMFER REVEALS (X = WINDOW.left / WINDOW.right)
  // -------------------------------------------------------------------------
  const winRevealTopY = soffitY - 0.004; // 3.156, stops cleanly under pelmet / ceiling soffit

  // Left reveal outer edge sits flush at winLeftOuter (0.7567), wrapping into room to Z=0.060
  addRoundedBox(winLeftOuter - 0.010, winLeftOuter + 0.0005, 0.0, winRevealTopY, 0.001, 0.058, bronzeChannelMat, 0.0018, 2);
  addRoundedBox(winLeftOuter - 0.002, winLeftOuter + 0.006, 0.0, winRevealTopY, winMullionFrontZ + 0.001, 0.060, brassInlayMat, 0.0012, 2);
  // Subtle floor-level brass collar shoe where skirting meets left window reveal
  addRoundedBox(winLeftOuter - 0.012, winLeftOuter + 0.002, 0.0, 0.098, 0.0165, 0.058, brassInlayMat, 0.001, 2);

  // Right reveal outer edge sits flush at winRightOuter (3.3307), wrapping into room to Z=0.060
  addRoundedBox(winRightOuter - 0.0005, winRightOuter + 0.010, 0.0, winRevealTopY, 0.001, 0.058, bronzeChannelMat, 0.0018, 2);
  addRoundedBox(winRightOuter - 0.006, winRightOuter + 0.002, 0.0, winRevealTopY, winMullionFrontZ + 0.001, 0.060, brassInlayMat, 0.0012, 2);
  // Subtle floor-level brass collar shoe where skirting meets right window reveal
  addRoundedBox(winRightOuter - 0.002, winRightOuter + 0.012, 0.0, 0.098, 0.0165, 0.058, brassInlayMat, 0.001, 2);

  // -------------------------------------------------------------------------
  // 5. CORNER FLOOR-TO-WALL TRANSITION MOLDING (Window sill to oak floor)
  // -------------------------------------------------------------------------
  // Whisper-thin recessed dark-bronze gasket separating sill bar (Z<=0.045) from brass strip
  addRoundedBox(winLeftOuter - 0.002, winRightOuter + 0.002, 0.0, 0.0035, winSillFrontZ + 0.001, winSillFrontZ + 0.006, bronzeChannelMat, 0.0008, 1);
  // Chamfered brushed champagne-brass transition threshold flush on oak floor planks (Y=0..0.006)
  addRoundedBox(winLeftOuter - 0.002, winRightOuter + 0.002, 0.0, 0.006, winSillFrontZ + 0.0055, winSillFrontZ + 0.029, brassInlayMat, 0.0022, 2);

  // -------------------------------------------------------------------------
  // Merge all geometry per material & configure thin-trim shadow properties
  // -------------------------------------------------------------------------
  for (const [mat, geos] of buckets) {
    if (!geos.length) continue;
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    merged.computeBoundingBox();
    merged.computeBoundingSphere();

    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = labels.get(mat) || 'Trim_Merged';
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  return { group, ledMeshes: [] };
}
