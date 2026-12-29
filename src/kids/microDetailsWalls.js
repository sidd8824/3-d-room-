import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SUITE_W, SUITE_D, CEIL_H, WARDROBE, ENTRY, WINDOW } from './layout.js';

/**
 * Bespoke villa drywall plasterwork micro-details for Villa 512 — Kids' Sculptural Suite.
 *
 * Adds subtle architectural depth to the clean painted plaster piers so no wall
 * surface reads as flat CG geometry:
 *   1. Recessed architectural negative-detail plaster reveal grooves (8 mm dark-bronze
 *      shadow inlay channels flanked by whisper-thin chamfered plaster lips seated proud
 *      of the wall face with zero z-fighting).
 *   2. Horizontal datum wainscot shadow bead at Y = 1.05 across ONLY the exposed
 *      south-left gallery bay and the south wardrobe-to-D1 strip, matching the lobby
 *      wainscot datum height.
 *   3. Subtle chamfered plaster return corner beads along the vertical interior corners
 *      so grazing window daylight rolls softly instead of hitting knife-sharp edges.
 *
 * All geometries are merged per material via mergeGeometries for minimal draw calls,
 * with castShadow = false and receiveShadow = true.
 *
 * @param {THREE.Object3D} suite
 * @param {object} mats - Material dictionary from createKidsMaterials()
 * @returns {{ group: THREE.Group }}
 */
export function buildMicroDetailsWalls(suite, mats) {
  const group = new THREE.Group();
  group.name = 'KidsMicroDetailsWalls';

  // Clone shared materials so micro-detail finish tuning never mutates other modules.
  const plasterLipMat = mats.cleanWallMat.clone();
  plasterLipMat.color.setHex(0xeee4d7);
  plasterLipMat.roughness = 0.72;
  plasterLipMat.metalness = 0.0;
  plasterLipMat.envMapIntensity = 0.44;

  const cornerBeadMat = mats.cleanWallMat.clone();
  cornerBeadMat.color.setHex(0xf0e7db);
  cornerBeadMat.roughness = 0.58;
  cornerBeadMat.metalness = 0.0;
  cornerBeadMat.envMapIntensity = 0.50;

  const bronzeGrooveMat = mats.darkBronzeMat.clone();
  bronzeGrooveMat.color.setHex(0x261e18);
  bronzeGrooveMat.roughness = 0.34;
  bronzeGrooveMat.metalness = 0.80;
  bronzeGrooveMat.envMapIntensity = 1.05;

  const brassHairlineMat = mats.champagneChromeMat.clone();
  brassHairlineMat.color.setHex(0xdec59a);
  brassHairlineMat.roughness = 0.22;
  brassHairlineMat.metalness = 0.94;
  brassHairlineMat.envMapIntensity = 1.65;

  const buckets = new Map();
  const labels = new Map([
    [plasterLipMat, 'WallMicro_PlasterLips'],
    [cornerBeadMat, 'WallMicro_CornerBeads'],
    [bronzeGrooveMat, 'WallMicro_BronzeRevealChannels'],
    [brassHairlineMat, 'WallMicro_BrassDatumHairlines'],
  ]);

  function pushGeo(geo, mat) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();

    // Ensure strictly consistent attributes across every bucket before mergeGeometries.
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        g.deleteAttribute(key);
      }
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const count = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }

    if (!buckets.has(mat)) buckets.set(mat, []);
    buckets.get(mat).push(g);
  }

  function applyWorldUVs(g) {
    const pos = g.attributes.position;
    const nrm = g.attributes.normal;
    const uv = g.attributes.uv;
    if (!pos || !nrm || !uv) return;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      const nx = Math.abs(nrm.getX(i));
      const ny = Math.abs(nrm.getY(i));
      if (ny > 0.5) {
        uv.setXY(i, px * 0.85, pz * 0.85);
      } else if (nx > 0.5) {
        uv.setXY(i, pz * 0.85, py * 0.85);
      } else {
        uv.setXY(i, px * 0.85, py * 0.85);
      }
    }
  }

  function addBox(x0, x1, y0, y1, z0, z1, mat, radius = 0.0012, segs = 2) {
    const w = x1 - x0;
    const h = y1 - y0;
    const d = z1 - z0;
    if (w <= 0.0003 || h <= 0.0003 || d <= 0.0003) return;
    const r = Math.min(radius, w * 0.44, h * 0.44, d * 0.44);
    const geo = new RoundedBoxGeometry(w, h, d, segs, r);
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    g.translate((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
    applyWorldUVs(g);
    pushGeo(g, mat);
  }

  // -------------------------------------------------------------------------
  // Exact derived room & trim clearance coordinates
  // -------------------------------------------------------------------------
  const W = SUITE_W; // 4.445
  const D = SUITE_D; // 6.096

  // Skirting reveal top = 0.110; ceiling bulkhead plaster lip bottom = 3.126 (soffit 3.160)
  const Y_BOT = 0.111;
  const Y_TOP = Math.min(CEIL_H - 0.175, 3.125); // 3.125

  // Royal 3-Kid Study Wall outer bounds on left wall (X = 0)
  const STUDY_NORTH = 0.640;
  const STUDY_SOUTH = 4.720;

  // Window reveal channel outer edges on north wall (Z = 0)
  const winLeftRevealOuter = WINDOW.left - 0.0325;   // ≈ 0.747
  const winRightRevealOuter = WINDOW.right + 0.0325; // ≈ 3.341

  // D1 entry portal boot left edge on south wall (Z = SUITE_D)
  const doorScale = ENTRY.width / 0.954;
  const doorCenterX = ENTRY.hinge - ENTRY.width * 0.5;
  const d1BootLeft = doorCenterX - 0.611 * doorScale; // ≈ 3.175

  // Right feature wall bronze termination channel inner X edge
  const rightCornerX = 4.402;

  // Negative-detail reveal profile dimensions (back embedded 0.8 mm behind wall face
  // for watertight contact with zero grazing light leak and zero z-fighting).
  const EMBED = 0.0008;
  const BRONZE_PROUD = 0.0018; // 1.8 mm proud shadow inlay
  const LIP_PROUD = 0.0032;    // 3.2 mm proud chamfered plaster stop lip
  const CHAN_HALF = 0.004;     // 8 mm wide dark-bronze shadow channel
  const LIP_W = 0.0055;        // 5.5 mm wide chamfered plaster lip on each side
  const LIP_OUTER = CHAN_HALF + LIP_W; // 9.5 mm half-width total

  // Horizontal wainscot shadow bead profile centered on Y = 1.05
  const WAIN_Y = 1.050;
  const WAIN_CHAN_Y0 = WAIN_Y - 0.004; // 1.046
  const WAIN_CHAN_Y1 = WAIN_Y + 0.004; // 1.054
  const WAIN_BRASS_Y0 = WAIN_CHAN_Y0 - 0.002; // 1.044 (2 mm hairline catching light)
  const WAIN_BRASS_Y1 = WAIN_CHAN_Y0;         // 1.046
  const WAIN_TOP_LIP_Y0 = WAIN_CHAN_Y1;       // 1.054
  const WAIN_TOP_LIP_Y1 = WAIN_CHAN_Y1 + 0.006; // 1.060
  const WAIN_BOT_LIP_Y0 = WAIN_BRASS_Y0 - 0.006; // 1.038
  const WAIN_BOT_LIP_Y1 = WAIN_BRASS_Y0;         // 1.044
  const BRASS_PROUD = 0.0025;

  // Helper: X-aligned wall reveal on left wall (X = 0, inward normal +X)
  function addVerticalRevealLeftWall(zc, y0 = Y_BOT, y1 = Y_TOP) {
    addBox(-EMBED, BRONZE_PROUD, y0, y1, zc - CHAN_HALF, zc + CHAN_HALF, bronzeGrooveMat, 0.0006, 1);
    addBox(-EMBED, LIP_PROUD, y0, y1, zc - LIP_OUTER, zc - CHAN_HALF, plasterLipMat, 0.0012, 2);
    addBox(-EMBED, LIP_PROUD, y0, y1, zc + CHAN_HALF, zc + LIP_OUTER, plasterLipMat, 0.0012, 2);
  }

  // Helper: Z-aligned wall reveal on north (wallZ=0, dir=+1) or south (wallZ=D, dir=-1)
  function addVerticalRevealZWall(xc, wallZ, dirZ, y0 = Y_BOT, y1 = Y_TOP) {
    const zSpan = (proud) => (dirZ > 0 ? [wallZ - EMBED, wallZ + proud] : [wallZ - proud, wallZ + EMBED]);
    const [bz0, bz1] = zSpan(BRONZE_PROUD);
    const [lz0, lz1] = zSpan(LIP_PROUD);
    addBox(xc - CHAN_HALF, xc + CHAN_HALF, y0, y1, bz0, bz1, bronzeGrooveMat, 0.0006, 1);
    addBox(xc - LIP_OUTER, xc - CHAN_HALF, y0, y1, lz0, lz1, plasterLipMat, 0.0012, 2);
    addBox(xc + CHAN_HALF, xc + LIP_OUTER, y0, y1, lz0, lz1, plasterLipMat, 0.0012, 2);
  }

  // Helper: Horizontal wainscot datum bead on left wall (X = 0, inward normal +X)
  function addWainscotLeftWall(z0, z1) {
    if (z1 - z0 <= 0.004) return;
    addBox(-EMBED, BRONZE_PROUD, WAIN_CHAN_Y0, WAIN_CHAN_Y1, z0, z1, bronzeGrooveMat, 0.0006, 1);
    addBox(-EMBED, BRASS_PROUD, WAIN_BRASS_Y0, WAIN_BRASS_Y1, z0, z1, brassHairlineMat, 0.0005, 1);
    addBox(-EMBED, LIP_PROUD, WAIN_TOP_LIP_Y0, WAIN_TOP_LIP_Y1, z0, z1, plasterLipMat, 0.0013, 2);
    addBox(-EMBED, LIP_PROUD, WAIN_BOT_LIP_Y0, WAIN_BOT_LIP_Y1, z0, z1, plasterLipMat, 0.0013, 2);
  }

  // Helper: Horizontal wainscot datum bead on south wall (Z = D, inward normal -Z)
  function addWainscotSouthWall(x0, x1) {
    if (x1 - x0 <= 0.004) return;
    addBox(x0, x1, WAIN_CHAN_Y0, WAIN_CHAN_Y1, D - BRONZE_PROUD, D + EMBED, bronzeGrooveMat, 0.0006, 1);
    addBox(x0, x1, WAIN_BRASS_Y0, WAIN_BRASS_Y1, D - BRASS_PROUD, D + EMBED, brassHairlineMat, 0.0005, 1);
    addBox(x0, x1, WAIN_TOP_LIP_Y0, WAIN_TOP_LIP_Y1, D - LIP_PROUD, D + EMBED, plasterLipMat, 0.0013, 2);
    addBox(x0, x1, WAIN_BOT_LIP_Y0, WAIN_BOT_LIP_Y1, D - LIP_PROUD, D + EMBED, plasterLipMat, 0.0013, 2);
  }

  // -------------------------------------------------------------------------
  // 1. VERTICAL ARCHITECTURAL NEGATIVE-DETAIL PLASTER REVEAL GROOVES
  // -------------------------------------------------------------------------

  // Left wall — North pier (open plaster Z ∈ [0.00, 0.640])
  // Subtle reveal grooves cleanly clear of the NW corner bead and Study Wall North pilaster (0.640).
  const leftNorthReveals = [0.140, 0.560];
  for (const zc of leftNorthReveals) {
    if (zc + LIP_OUTER < STUDY_NORTH) addVerticalRevealLeftWall(zc);
  }

  // Left wall — South-left gallery bay (open plaster Z ∈ [4.720, 5.489], width 769 mm)
  // Vertical reveals at Z = 4.765 & 5.435 sit strictly inside [4.720, 5.489],
  // symmetrically framing the gallery art centered at Z ≈ 5.105.
  const leftSouthReveals = [4.765, 5.435];
  for (const zc of leftSouthReveals) {
    if (zc - LIP_OUTER > STUDY_SOUTH && zc + LIP_OUTER < WARDROBE.minZ) {
      addVerticalRevealLeftWall(zc);
    }
  }

  // North wall — West pier (open plaster X = 0.04..0.76)
  // Mirrors left-wall NW corner offset (0.140) and frames window reveal with ~102 mm margin.
  const northWestReveals = [0.140, Math.min(0.635, winLeftRevealOuter - 0.095)];
  for (const xc of northWestReveals) {
    addVerticalRevealZWall(xc, 0.0, +1);
  }

  // North wall — East pier (open plaster X = 3.33..4.40)
  // Symmetric 102 mm window/corner margins plus serene center datum splitting wide pier evenly.
  const northEastStart = Math.max(3.452, winRightRevealOuter + 0.095);
  const northEastEnd = rightCornerX - 0.110;
  const northEastReveals = [northEastStart, (northEastStart + northEastEnd) * 0.5, northEastEnd];
  for (const xc of northEastReveals) {
    addVerticalRevealZWall(xc, 0.0, +1);
  }

  // South wall — Wardrobe-to-D1 strip (open plaster X = 2.97..3.30, D1 boot starts ≈ 3.175)
  // Placed at X = 3.015 cleanly between Wardrobe (2.963) and Lutron keypad/thermostat (3.086..3.174).
  const southRevealX = 3.015;
  if (southRevealX - LIP_OUTER > WARDROBE.maxX && southRevealX + LIP_OUTER < 3.080) {
    addVerticalRevealZWall(southRevealX, D, -1);
  }

  // -------------------------------------------------------------------------
  // 2. HORIZONTAL DATUM WAINSCOT SHADOW BEAD AT Y = 1.05
  //    Segmented strictly between vertical reveal outer lips -> zero coplanar overlap!
  // -------------------------------------------------------------------------

  // Exposed south-left gallery bay (Z ∈ [4.765 + LIP_OUTER, 5.435 - LIP_OUTER]; sits cleanly below GalleryArtMount)
  addWainscotLeftWall(4.765 + LIP_OUTER, 5.435 - LIP_OUTER);

  // Exposed south wardrobe-to-D1 strip (X = 2.97..3.30 clamped 1 mm shy of D1 boot ≈ 3.175;
  // passes 120 mm cleanly beneath Lutron keypad bottom at Y = 1.170)
  const southWainEndX = Math.min(3.30, d1BootLeft - 0.0014);
  addWainscotSouthWall(2.970, southRevealX - LIP_OUTER);
  addWainscotSouthWall(southRevealX + LIP_OUTER, southWainEndX);

  // -------------------------------------------------------------------------
  // 3. SUBTLE CHAMFERED PLASTER WALL RETURN CORNER BEADS
  //    Softens vertical 90° room junctions with smooth curved-chamfer normals.
  // -------------------------------------------------------------------------
  function addCornerBead(cornerX, cornerZ, dirX, dirZ, y0 = Y_BOT - 0.0005, y1 = Y_TOP + 0.0005, leg = 0.010, segs = 4) {
    const positions = [];
    const normals = [];
    const uvs = [];

    // Concave subtle architectural plaster fillet curve rolling tangent into both wall planes.
    // Embed endpoints 0.6 mm into each wall plane so corners stay watertight from any angle.
    const pts = [];
    const nrms = [];
    const inward = new THREE.Vector3(dirX, 0, dirZ).normalize();
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const u = leg * (1 - t); // offset along X wall normal
      const v = leg * t;       // offset along Z wall normal
      // Gentle 45°-chamfered arc (not deep cove) that catches delicate grazing highlights
      const pinch = Math.sin(t * Math.PI) * leg * 0.14;
      const px = cornerX + dirX * (u - pinch);
      const pz = cornerZ + dirZ * (v - pinch);
      pts.push([px, pz]);

      // Smooth blended normal from Z-wall normal toward X-wall normal
      const angle = t * Math.PI * 0.5;
      const nx = Math.sin(angle) * dirX;
      const nz = Math.cos(angle) * dirZ;
      const n = new THREE.Vector3(nx, 0, nz).normalize();
      nrms.push(n);
    }

    // Add tiny back-tucked edge flanges (-0.6 mm) into both walls for zero hairline leak
    const flange = [
      [cornerX + dirX * leg, cornerZ - dirZ * 0.0006],
      ...pts,
      [cornerX - dirX * 0.0006, cornerZ + dirZ * leg],
    ];
    const flangeNrms = [
      new THREE.Vector3(0, 0, dirZ),
      ...nrms,
      new THREE.Vector3(dirX, 0, 0),
    ];

    const h = y1 - y0;
    const totalLen = (flange.length - 1);

    function emitTri(a, b, c, na, nb, nc, ua, ub, uc) {
      const ab = new THREE.Vector3().subVectors(b, a);
      const ac = new THREE.Vector3().subVectors(c, a);
      const faceN = ab.cross(ac);
      if (faceN.dot(inward) >= 0) {
        positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
        normals.push(na.x, na.y, na.z, nb.x, nb.y, nb.z, nc.x, nc.y, nc.z);
        uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
      } else {
        positions.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
        normals.push(na.x, na.y, na.z, nc.x, nc.y, nc.z, nb.x, nb.y, nb.z);
        uvs.push(ua[0], ua[1], uc[0], uc[1], ub[0], ub[1]);
      }
    }

    for (let i = 0; i < flange.length - 1; i++) {
      const [x0, z0] = flange[i];
      const [x1, z1] = flange[i + 1];
      const n0 = flangeNrms[i];
      const n1 = flangeNrms[i + 1];
      const u0 = (i / totalLen) * leg * 1.6;
      const u1 = ((i + 1) / totalLen) * leg * 1.6;
      const v0 = 0;
      const v1 = h * 0.85;

      const a = new THREE.Vector3(x0, y0, z0);
      const b = new THREE.Vector3(x1, y0, z1);
      const c = new THREE.Vector3(x1, y1, z1);
      const d = new THREE.Vector3(x0, y1, z0);

      emitTri(a, b, c, n0, n1, n1, [u0, v0], [u1, v0], [u1, v1]);
      emitTri(a, c, d, n0, n1, n0, [u0, v0], [u1, v1], [u0, v1]);
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    pushGeo(g, cornerBeadMat);
  }

  // North-West inside corner (X = 0, Z = 0)
  addCornerBead(0.0, 0.0, +1, +1);
  // Left wall meeting Wardrobe north return face (X = 0, Z ≈ 5.488)
  addCornerBead(0.0, WARDROBE.minZ, +1, -1);
  // North-East inside corner flush against right feature-wall termination channel
  // (room envelope corner X = SUITE_W, Z = 0; bronze termination channel occupies X = 4.402..4.445)
  addCornerBead(Math.min(W, rightCornerX), 0.0, -1, +1);

  // -------------------------------------------------------------------------
  // Merge all geometry per material with thin-trim shadow hygiene
  // -------------------------------------------------------------------------
  for (const [mat, geos] of buckets) {
    if (!geos.length) continue;
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    merged.computeBoundingBox();
    merged.computeBoundingSphere();

    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = labels.get(mat) || 'WallMicro_Merged';
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  if (suite && typeof suite.add === 'function') {
    suite.add(group);
  }

  return { group };
}
