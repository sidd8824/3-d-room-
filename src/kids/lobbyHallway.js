import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ENTRY, SUITE_D, CEIL_H } from './layout.js';

// Luxury Villa 512 lobby hallway reveal beyond D1 (south doorway, Z = 6.096..7.95).
// Built strictly inside backdropGroup so toggling ceiling/backdrop hides it cleanly.
export function buildLobbyHallway(backdropGroup, mats) {
  const group = new THREE.Group();
  group.name = 'KidsLobbyHallway';
  backdropGroup.add(group);

  const ledMeshes = [];
  const lights = [];

  // Interior lobby bounds
  const xMin = 2.30; // west side wall inner face
  const xMax = 5.15; // east side wall inner face
  const wallT = 0.08; // wall slab thickness (outer X = 2.22..5.23)
  const lobbyW = xMax - xMin; // 2.85 m
  const lobbyCX = (xMin + xMax) * 0.5; // 3.725 m

  const zDoor = SUITE_D; // 6.096 (bedroom inside face of south wall)
  const zReturn = SUITE_D + 0.14; // 6.236 (lobby inside face of south wall)
  const zBack = 7.82; // opposite lobby feature wall inner face
  const zOuter = 7.94; // back outer face (within 7.95)
  const clearD = zBack - zReturn; // 1.584 m
  const floorTop = 0.002; // 2mm proud of Y=0 to prevent z-fighting with any subfloor
  const dropY = 3.06; // drop ceiling soffit underside
  const entryCX = (ENTRY.left + ENTRY.hinge) * 0.5; // 3.7808 m

  // -------------------------------------------------------------------------
  // CLONED MATERIALS (never mutate shared mats)
  // -------------------------------------------------------------------------
  const marbleFloorMat = mats.southMarbleMat.clone();
  marbleFloorMat.lightMap = null;
  marbleFloorMat.aoMap = null;
  marbleFloorMat.color = new THREE.Color(0xf8f6f2);
  marbleFloorMat.roughness = 0.22;
  marbleFloorMat.metalness = 0.02;
  marbleFloorMat.clearcoat = 0.34;
  marbleFloorMat.clearcoatRoughness = 0.18;
  marbleFloorMat.envMapIntensity = 0.92;
  if (mats.southMarbleMat.map) {
    const mTex = mats.southMarbleMat.map.clone();
    mTex.wrapS = mTex.wrapT = THREE.RepeatWrapping;
    mTex.repeat.set(2.0, 1.35);
    mTex.needsUpdate = true;
    marbleFloorMat.map = mTex;
  }

  const plasterMat = mats.cleanWallMat.clone();
  plasterMat.color = new THREE.Color(0xefe6d9);
  plasterMat.roughness = 0.84;
  plasterMat.envMapIntensity = 0.36;

  const ceilingMat = mats.cleanWallMat.clone();
  ceilingMat.color = new THREE.Color(0xf3ece2);
  ceilingMat.roughness = 0.88;
  ceilingMat.envMapIntensity = 0.28;

  // Vertical-grained European walnut for wainscoting & baseboard skirting
  const walnutVertMat = mats.walnutMat.clone();
  walnutVertMat.roughness = 0.56;
  walnutVertMat.envMapIntensity = 0.78;
  walnutVertMat.color = new THREE.Color(0xbe9876);

  const walnutReedMat = mats.walnutMat.clone();
  walnutReedMat.roughness = 0.50;
  walnutReedMat.envMapIntensity = 0.84;
  walnutReedMat.color = new THREE.Color(0xc59f7d);

  const brassMat = mats.champagneChromeMat.clone();
  brassMat.color = new THREE.Color(0xdec394);
  brassMat.metalness = 0.94;
  brassMat.roughness = 0.21;
  brassMat.envMapIntensity = 1.65;

  const bronzeMat = mats.darkBronzeMat.clone();
  bronzeMat.color = new THREE.Color(0x2a211a);
  bronzeMat.metalness = 0.82;
  bronzeMat.roughness = 0.30;
  bronzeMat.envMapIntensity = 1.15;

  const gasketMat = new THREE.MeshStandardMaterial({
    color: 0x181513,
    roughness: 0.92,
    metalness: 0.04,
  });

  const sconceAlabasterMat = new THREE.MeshPhysicalMaterial({
    color: 0xfbf3e4,
    emissive: new THREE.Color(0xffcb82),
    emissiveIntensity: 1.55,
    roughness: 0.30,
    metalness: 0.0,
    clearcoat: 0.25,
    clearcoatRoughness: 0.35,
  });

  const coveGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff0d4,
    emissive: new THREE.Color(0xffca7a),
    emissiveIntensity: 1.75,
    roughness: 0.25,
    side: THREE.DoubleSide,
  });

  const downlightLensMat = new THREE.MeshStandardMaterial({
    color: 0xfff6e8,
    emissive: new THREE.Color(0xffd89e),
    emissiveIntensity: 2.35,
    roughness: 0.18,
  });

  // Gallery mat board & cropped sculpted plaster relief art (using mats.screenArtTex)
  const matBoardMat = new THREE.MeshStandardMaterial({
    color: 0xf1ebe2,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.24,
  });

  const artTex = mats.screenArtTex ? mats.screenArtTex.clone() : null;
  if (artTex) {
    artTex.colorSpace = THREE.SRGBColorSpace;
    // Crop center 52% horizontally so landscape plaster wave art stays unstretched in portrait frame
    artTex.repeat.set(0.52, 1.0);
    artTex.offset.set(0.24, 0.0);
    artTex.needsUpdate = true;
  }
  const artCanvasMat = new THREE.MeshStandardMaterial({
    map: artTex,
    color: 0xf5efe6,
    roughness: 0.72,
    metalness: 0.04,
    envMapIntensity: 0.42,
  });

  // Helper to apply clean upright vertical wood grain UVs on boxes & cylinders
  function applyVerticalWoodUV(geo, scaleU = 0.9, scaleV = 0.45) {
    const pos = geo.attributes.position;
    const nrm = geo.attributes.normal;
    const uv = geo.attributes.uv;
    if (!uv) return geo;
    for (let i = 0; i < uv.count; i++) {
      const u = Math.abs(nrm.getX(i)) > 0.5 ? pos.getZ(i) : pos.getX(i);
      const v = Math.abs(nrm.getY(i)) > 0.5 ? pos.getZ(i) : pos.getY(i);
      // Swap axes so texture woodgrain runs vertically along Y
      uv.setXY(i, v * scaleV + 0.5, u * scaleU + 0.5);
    }
    uv.needsUpdate = true;
    return geo;
  }

  function addBox(w, h, d, mat, x, y, z, shadow = true, r = 0) {
    const geo = r > 0
      ? new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w * 0.4, h * 0.4, d * 0.4))
      : new THREE.BoxGeometry(w, h, d);
    if (mat === walnutVertMat || mat === walnutReedMat) {
      applyVerticalWoodUV(geo, 0.95, 0.46);
    }
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    m.receiveShadow = shadow;
    group.add(m);
    return m;
  }

  // -------------------------------------------------------------------------
  // 1. HONED STATUARIO MARBLE FLOOR, BRASS INLAY BORDER & D1 THRESHOLD STRIP
  // -------------------------------------------------------------------------
  const floorDepth = zOuter - zDoor; // 1.844 m
  const floorCenterZ = (zDoor + zOuter) * 0.5;
  addBox(lobbyW + wallT * 2, 0.044, floorDepth, marbleFloorMat, lobbyCX, floorTop - 0.022, floorCenterZ, false);

  // Subtle recessed dark-bronze stone slab divider joints (large-format luxury tiles)
  for (const jz of [6.72, 7.28]) {
    addBox(lobbyW - 0.02, 0.002, 0.004, bronzeMat, lobbyCX, floorTop + 0.0005, jz, false);
  }
  for (const jx of [3.08, 4.48]) {
    addBox(0.004, 0.002, clearD, bronzeMat, jx, floorTop + 0.0005, (zReturn + zBack) * 0.5, false);
  }

  // Crisp inlaid brushed champagne-brass rectangular border frame on the lobby marble
  const bx0 = 2.66, bx1 = 4.90;
  const bz0 = 6.42, bz1 = 7.56;
  const bw = bx1 - bx0, bd = bz1 - bz0;
  const bcx = (bx0 + bx1) * 0.5, bcz = (bz0 + bz1) * 0.5;
  const inlayW = 0.024;
  const inlayY = floorTop + 0.0012;
  // Outer thick champagne-brass band
  for (const sz of [bz0, bz1]) {
    addBox(bw + inlayW, 0.0025, inlayW, brassMat, bcx, inlayY, sz, false);
  }
  for (const sx of [bx0, bx1]) {
    addBox(inlayW, 0.0025, bd + inlayW, brassMat, sx, inlayY, bcz, false);
  }
  // Fine inner hairline pinstripe border (double-key Greek hotel foyer detailing)
  const inset = 0.068;
  for (const sz of [bz0 + inset, bz1 - inset]) {
    addBox(bw - inset * 2 + 0.008, 0.0025, 0.008, brassMat, bcx, inlayY, sz, false);
  }
  for (const sx of [bx0 + inset, bx1 - inset]) {
    addBox(0.008, 0.0025, bd - inset * 2 + 0.008, brassMat, sx, inlayY, bcz, false);
  }

  // Dark-bronze door threshold transition strip (Z = 6.096..6.16, Y = 0.008)
  addBox(ENTRY.width + 0.04, 0.012, 0.064, bronzeMat, entryCX, 0.008, 6.128, true, 0.002);
  // Crisp chamfered brushed champagne-brass transition nosing on the lobby side
  addBox(ENTRY.width + 0.02, 0.006, 0.016, brassMat, entryCX, 0.005, 6.162, false, 0.002);
  // Inner hairline brass accent on threshold top
  addBox(ENTRY.width - 0.02, 0.002, 0.010, brassMat, entryCX, 0.0145, 6.132, false);

  // -------------------------------------------------------------------------
  // 2. WATERTIGHT ENCLOSURE: OPPOSITE FEATURE WALL, SIDE WALLS, SOUTH RETURNS
  // -------------------------------------------------------------------------
  // Opposite lobby wall structural backing (inner face at Z = 7.82)
  addBox(lobbyW + wallT * 2, CEIL_H, zOuter - zBack, plasterMat, lobbyCX, CEIL_H * 0.5, (zBack + zOuter) * 0.5, true);

  // Fluted European walnut wainscoting lower panel (Y = 0..1.05) across entire opposite wall
  const wainH = 1.05;
  addBox(lobbyW, wainH, 0.024, walnutVertMat, lobbyCX, wainH * 0.5, zBack - 0.012, true);
  // Dark bronze bottom recessed toe-kick shadow strip
  addBox(lobbyW, 0.028, 0.028, bronzeMat, lobbyCX, 0.014, zBack - 0.014, false);
  addBox(lobbyW, 0.008, 0.032, brassMat, lobbyCX, 0.032, zBack - 0.016, false);

  // Sculpted 3D vertical fluted walnut reeds along wainscoting (Y = 0.04..1.02)
  const reedCount = 68;
  const reedMargin = 0.06;
  const reedSpan = lobbyW - reedMargin * 2;
  const reedStep = reedSpan / reedCount;
  const reedR = reedStep * 0.42;
  const reedH = 0.96;
  const reedGeo = applyVerticalWoodUV(new THREE.CylinderGeometry(reedR, reedR, reedH, 10), 1.1, 0.45);
  const reedsInst = new THREE.InstancedMesh(reedGeo, walnutReedMat, reedCount);
  reedsInst.castShadow = false;
  reedsInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < reedCount; i++) {
    dummy.position.set(xMin + reedMargin + (i + 0.5) * reedStep, 0.525, zBack - 0.025);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 0.68);
    dummy.updateMatrix();
    reedsInst.setMatrixAt(i, dummy.matrix);
  }
  reedsInst.instanceMatrix.needsUpdate = true;
  group.add(reedsInst);

  // Beveled champagne-brass dado rail capping wainscoting at Y = 1.05
  addBox(lobbyW, 0.014, 0.034, bronzeMat, lobbyCX, wainH - 0.002, zBack - 0.017, true);
  addBox(lobbyW, 0.022, 0.044, brassMat, lobbyCX, wainH + 0.016, zBack - 0.022, true, 0.005);
  addBox(lobbyW, 0.008, 0.030, bronzeMat, lobbyCX, wainH + 0.031, zBack - 0.015, false);

  // Subtle vertical bronze & brass wall reveal pilasters flanking gallery composition on Z=7.82
  for (const px of [2.62, 4.88]) {
    addBox(0.010, dropY - (wainH + 0.035), 0.008, bronzeMat, px, (dropY + wainH + 0.035) * 0.5, zBack - 0.004, false);
  }
  for (const px of [2.36, 5.09]) {
    addBox(0.012, dropY - (wainH + 0.035), 0.010, brassMat, px, (dropY + wainH + 0.035) * 0.5, zBack - 0.005, false);
  }

  // Side lobby walls (inner faces X = 2.30 and X = 5.15)
  for (const side of [-1, 1]) {
    const innerX = side < 0 ? xMin : xMax;
    const wallX = innerX + side * (wallT * 0.5);
    addBox(wallT, CEIL_H, floorDepth, plasterMat, wallX, CEIL_H * 0.5, floorCenterZ, true);

    // Matching walnut baseboard skirting (Y = 0..0.145) with dark-bronze shadow gap & brass inlay cap
    addBox(0.018, 0.132, clearD, walnutVertMat, innerX - side * 0.009, 0.068, (zReturn + zBack) * 0.5, true);
    addBox(0.020, 0.010, clearD, bronzeMat, innerX - side * 0.010, 0.007, (zReturn + zBack) * 0.5, false);
    addBox(0.022, 0.013, clearD, brassMat, innerX - side * 0.011, 0.140, (zReturn + zBack) * 0.5, true, 0.003);

    // Subtle vertical panel reveals along side wall (rhythmic architectural bays)
    for (const rz of [6.56, 7.02, 7.48]) {
      addBox(0.008, dropY - 0.155, 0.010, bronzeMat, innerX - side * 0.003, (dropY + 0.155) * 0.5, rz, false);
    }
    // Delicate vertical champagne-brass architectural pinstripe inset
    addBox(0.006, dropY - 0.34, 0.008, brassMat, innerX - side * 0.004, (dropY + 0.155) * 0.5, 7.25, false);

    // Top ceiling shadow reveal trim
    addBox(0.012, 0.018, clearD, bronzeMat, innerX - side * 0.006, dropY - 0.009, (zReturn + zBack) * 0.5, false);
  }

  // Lobby-side south return walls at Z = 6.096..6.236 so side views never see exterior void
  const retCenterZ = (zDoor + zReturn) * 0.5;
  const westRetW = ENTRY.left - xMin;
  if (westRetW > 0.01) {
    addBox(westRetW, CEIL_H, 0.14, plasterMat, xMin + westRetW * 0.5, CEIL_H * 0.5, retCenterZ, true);
    addBox(westRetW, 0.132, 0.018, walnutVertMat, xMin + westRetW * 0.5, 0.068, zReturn + 0.009, false);
    addBox(westRetW, 0.013, 0.022, brassMat, xMin + westRetW * 0.5, 0.140, zReturn + 0.011, false);
  }
  const eastRetW = xMax - ENTRY.hinge;
  if (eastRetW > 0.01) {
    addBox(eastRetW, CEIL_H, 0.14, plasterMat, ENTRY.hinge + eastRetW * 0.5, CEIL_H * 0.5, retCenterZ, true);
    addBox(eastRetW, 0.132, 0.018, walnutVertMat, ENTRY.hinge + eastRetW * 0.5, 0.068, zReturn + 0.009, false);
    addBox(eastRetW, 0.013, 0.022, brassMat, ENTRY.hinge + eastRetW * 0.5, 0.140, zReturn + 0.011, false);
  }
  // Transom wall above doorway on lobby side
  addBox(ENTRY.width, CEIL_H - ENTRY.height, 0.14, plasterMat, entryCX, (CEIL_H + ENTRY.height) * 0.5, retCenterZ, true);

  // -------------------------------------------------------------------------
  // 3. TALL FRAMED ARCHITECTURAL GALLERY ART PANEL (Z = 7.82)
  // Centered on the D1 axis so head-on and angled reveals both catch relief & frame
  // -------------------------------------------------------------------------
  const artW = 1.24, artH = 1.42;
  const artCX = entryCX; // 3.7808
  const artCY = 1.96; // Y spans 1.25 .. 2.67 (balanced above Y=1.05 dado & below Y=3.06 ceiling)
  const artZ = zBack - 0.010; // recessed shadow gap behind frame

  // Recessed shadow backing board creating floating gallery effect
  addBox(artW - 0.08, artH - 0.08, 0.012, bronzeMat, artCX, artCY, zBack - 0.006, false);

  // Warm museum linen/plaster mat board
  addBox(artW - 0.044, artH - 0.044, 0.018, matBoardMat, artCX, artCY, artZ - 0.012, true);

  // Cropped plaster & gold-leaf relief canvas (mats.screenArtTex)
  const canvasW = artW - 0.24; // 1.00 m
  const canvasH = artH - 0.26; // 1.16 m
  addBox(canvasW, canvasH, 0.012, artCanvasMat, artCX, artCY, artZ - 0.022, true);

  // Subtle stepped relief framing bars inside canvas mat (chamfered brass fillet)
  const filletThick = 0.009;
  for (const sx of [-1, 1]) {
    addBox(filletThick, canvasH + filletThick * 2, 0.016, brassMat, artCX + sx * (canvasW * 0.5 + filletThick * 0.5), artCY, artZ - 0.024, false);
  }
  for (const sy of [-1, 1]) {
    addBox(canvasW + filletThick * 2, filletThick, 0.016, brassMat, artCX, artCY + sy * (canvasH * 0.5 + filletThick * 0.5), artZ - 0.024, false);
  }

  // Outer slim dark-bronze mitered museum frame (depth 42mm)
  const frmT = 0.026;
  const frmD = 0.042;
  const frmZ = zBack - 0.029;
  for (const sx of [-1, 1]) {
    addBox(frmT, artH, frmD, bronzeMat, artCX + sx * (artW * 0.5 - frmT * 0.5), artCY, frmZ, true, 0.003);
  }
  for (const sy of [-1, 1]) {
    addBox(artW - frmT * 2 + 0.004, frmT, frmD, bronzeMat, artCX, artCY + sy * (artH * 0.5 - frmT * 0.5), frmZ, true, 0.003);
  }
  // Delicate brass gallery front lip highlight around dark-bronze frame
  for (const sx of [-1, 1]) {
    addBox(0.005, artH - 0.012, 0.006, brassMat, artCX + sx * (artW * 0.5 - frmT + 0.001), artCY, frmZ - frmD * 0.5 - 0.001, false);
  }
  for (const sy of [-1, 1]) {
    addBox(artW - frmT * 2, 0.005, 0.006, brassMat, artCX, artCY + sy * (artH * 0.5 - frmT + 0.001), frmZ - frmD * 0.5 - 0.001, false);
  }
  // Architectural minimalist brass accent relief bars subtly flanking inner mat corners
  for (const sx of [-1, 1]) {
    addBox(0.005, 0.16, 0.008, brassMat, artCX + sx * (canvasW * 0.5 + 0.052), artCY + canvasH * 0.5 - 0.08, artZ - 0.024, false);
    addBox(0.005, 0.16, 0.008, brassMat, artCX + sx * (canvasW * 0.5 + 0.052), artCY - canvasH * 0.5 + 0.08, artZ - 0.024, false);
  }

  // Tiny brushed-brass gallery nameplate centered just below the frame
  addBox(0.11, 0.018, 0.006, brassMat, artCX, artCY - artH * 0.5 - 0.055, zBack - 0.004, false, 0.001);

  // -------------------------------------------------------------------------
  // 4. TWO SLENDER BRASS ARCHITECTURAL WALL SCONCES (Alabaster Diffusers)
  // -------------------------------------------------------------------------
  for (const sx of [-1, 1]) {
    const scX = artCX + sx * 0.80; // 2.98 m (west) & 4.58 m (east — visible in kids-D1-open.png!)
    const scY = 1.94;
    const scGroup = new THREE.Group();
    scGroup.position.set(scX, scY, zBack);
    group.add(scGroup);

    const sBox = (w, h, d, mat, x, y, z, r = 0.002) => {
      const m = new THREE.Mesh(
        r > 0 ? new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w * 0.4, h * 0.4, d * 0.4)) : new THREE.BoxGeometry(w, h, d),
        mat
      );
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = mat !== sconceAlabasterMat;
      scGroup.add(m);
      return m;
    };

    // Slim dark-bronze shadow backplate + tall brushed champagne-brass mounting spine
    sBox(0.064, 0.42, 0.012, bronzeMat, 0, 0, -0.006, 0.002);
    sBox(0.044, 0.68, 0.014, brassMat, 0, 0, -0.015, 0.003);

    // Upper & lower horizontal stand-off brass arms
    for (const sy of [-1, 1]) {
      sBox(0.022, 0.018, 0.052, brassMat, 0, sy * 0.14, -0.040, 0.003);
      // Machined brass end-cap cups holding the alabaster tube
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.028, 24), brassMat);
      cap.position.set(0, sy * 0.255, -0.064);
      cap.castShadow = cap.receiveShadow = true;
      scGroup.add(cap);
    }

    // Center machined brass collar band
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.0235, 0.0235, 0.036, 24), brassMat);
    collar.position.set(0, 0, -0.064);
    collar.castShadow = collar.receiveShadow = true;
    scGroup.add(collar);

    // Slender frosted alabaster tubular diffusers (upper & lower, collected in ledMeshes)
    for (const sy of [-1, 1]) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.0195, 0.0195, 0.23, 24), sconceAlabasterMat);
      tube.position.set(0, sy * 0.132, -0.064);
      scGroup.add(tube);
      ledMeshes.push(tube);
    }
  }

  // -------------------------------------------------------------------------
  // 5. LOBBY DROP CEILING (Y = 3.06), PERIMETER COVE GLOW & TRIMLESS DOWNLIGHT
  // -------------------------------------------------------------------------
  // Upper structural plenum ceiling slab sealing the lobby roof (Y = 3.24..3.30)
  addBox(lobbyW + wallT * 2, 0.08, floorDepth, ceilingMat, lobbyCX, CEIL_H - 0.02, floorCenterZ, false);

  // Floating central drop ceiling raft (Y = 3.06..3.18), inset 0.14m from walls for warm perimeter cove
  const coveInset = 0.14;
  const raftW = lobbyW - coveInset * 2; // 2.57 m
  const raftD = clearD - coveInset * 2; // 1.304 m
  const raftCZ = (zReturn + zBack) * 0.5;
  addBox(raftW, 0.12, raftD, ceilingMat, lobbyCX, dropY + 0.06, raftCZ, true);
  // Crisp thin dark-bronze shadow trim along raft underside perimeter (2mm proud to avoid z-fighting)
  for (const sz of [raftCZ - raftD * 0.5 + 0.006, raftCZ + raftD * 0.5 - 0.006]) {
    addBox(raftW, 0.010, 0.012, bronzeMat, lobbyCX, dropY + 0.003, sz, false);
  }
  for (const sx of [lobbyCX - raftW * 0.5 + 0.006, lobbyCX + raftW * 0.5 - 0.006]) {
    addBox(0.012, 0.010, raftD, bronzeMat, sx, dropY + 0.003, raftCZ, false);
  }

  // Recessed warm perimeter cove LED glow strips tucked cleanly above raft lip
  const coveY = dropY + 0.128;
  for (const sz of [raftCZ - raftD * 0.5 - 0.028, raftCZ + raftD * 0.5 + 0.028]) {
    const strip = addBox(raftW + 0.056, 0.012, 0.022, coveGlowMat, lobbyCX, coveY, sz, false);
    ledMeshes.push(strip);
  }
  for (const sx of [lobbyCX - raftW * 0.5 - 0.028, lobbyCX + raftW * 0.5 + 0.028]) {
    const strip = addBox(0.022, 0.012, raftD + 0.056, coveGlowMat, sx, coveY, raftCZ, false);
    ledMeshes.push(strip);
  }

  // 1 Glowing trimless recessed lobby downlight aligned with doorway & gallery axis
  const dlX = entryCX;
  const dlZ = 7.02;
  // Hollow matte dark-bronze anti-glare baffle ring seated flush below raft underside
  const dlBaffle = new THREE.Mesh(
    new THREE.RingGeometry(0.039, 0.052, 32),
    bronzeMat
  );
  dlBaffle.rotation.x = Math.PI / 2;
  dlBaffle.position.set(dlX, dropY - 0.001, dlZ);
  group.add(dlBaffle);
  // Subtle champagne-brass razor trim lip
  const dlTrim = new THREE.Mesh(new THREE.TorusGeometry(0.049, 0.0028, 12, 32), brassMat);
  dlTrim.rotation.x = Math.PI / 2;
  dlTrim.position.set(dlX, dropY - 0.002, dlZ);
  group.add(dlTrim);
  // Glowing recessed diffuser disc (clearly visible from below, never occluded by raft box)
  const dlLens = new THREE.Mesh(new THREE.CircleGeometry(0.040, 32), downlightLensMat);
  dlLens.rotation.x = Math.PI / 2;
  dlLens.position.set(dlX, dropY - 0.002, dlZ);
  group.add(dlLens);
  ledMeshes.push(dlLens);

  // Soft warm PointLight illuminating the lobby marble, feature wall & open door back face
  const lobbyLight = new THREE.PointLight(0xffdca8, 2.8, 5.8, 1.75);
  lobbyLight.position.set(entryCX, 2.68, 7.02);
  group.add(lobbyLight);
  lights.push(lobbyLight);

  // -------------------------------------------------------------------------
  // 6. LIGHT-LEAK PERIMETER SEALS AROUND D1 JAMB (Z = 6.096..6.236)
  // Dark-bronze acoustic jamb return liners seated flush inside the wall thickness
  // around ENTRY.left, ENTRY.hinge, and head (Y = 2.40) so zero hairline slit leaks.
  // -------------------------------------------------------------------------
  const jambZ = (zDoor + zReturn) * 0.5; // 6.166
  const jambD = 0.152; // 6.090..6.242 (slight lap seals both wall edges tightly)

  // Left jamb return liner (lock side, ENTRY.left = 3.308)
  addBox(0.018, ENTRY.height + 0.014, jambD, bronzeMat, ENTRY.left + 0.006, (ENTRY.height + 0.014) * 0.5, jambZ, true);
  // Right jamb return liner (hinge side, ENTRY.hinge = 4.253)
  addBox(0.018, ENTRY.height + 0.014, jambD, bronzeMat, ENTRY.hinge - 0.006, (ENTRY.height + 0.014) * 0.5, jambZ, true);
  // Head jamb return liner (bottom face at Y = 2.393 clears the 2.392 door lip by 1mm)
  addBox(ENTRY.width + 0.016, 0.018, jambD, bronzeMat, entryCX, ENTRY.height + 0.002, jambZ, true);

  // Recessed black rubber acoustic stop gasket strips nested inside the dark-bronze jamb liners
  for (const gx of [ENTRY.left + 0.016, ENTRY.hinge - 0.016]) {
    addBox(0.006, ENTRY.height - 0.01, 0.010, gasketMat, gx, ENTRY.height * 0.5, zDoor + 0.058, false);
  }
  addBox(ENTRY.width - 0.032, 0.006, 0.010, gasketMat, entryCX, ENTRY.height - 0.009, zDoor + 0.058, false);

  // Slim lobby-side dark-bronze portal casing framing D1 from inside the hallway (Z = 6.236..6.256)
  for (const side of [-1, 1]) {
    const cx = side < 0 ? ENTRY.left - 0.022 : ENTRY.hinge + 0.022;
    addBox(0.056, ENTRY.height + 0.068, 0.022, bronzeMat, cx, (ENTRY.height + 0.068) * 0.5, zReturn + 0.010, true, 0.003);
    addBox(0.008, ENTRY.height + 0.052, 0.024, brassMat, cx - side * 0.024, (ENTRY.height + 0.052) * 0.5, zReturn + 0.011, false);
    // Solid brass base plinth boot
    addBox(0.062, 0.132, 0.026, brassMat, cx, 0.068, zReturn + 0.012, true, 0.002);
  }
  addBox(ENTRY.width + 0.10, 0.058, 0.022, bronzeMat, entryCX, ENTRY.height + 0.039, zReturn + 0.010, true, 0.003);
  addBox(ENTRY.width + 0.056, 0.008, 0.024, brassMat, entryCX, ENTRY.height + 0.012, zReturn + 0.011, false);

  return { group, ledMeshes, lights };
}
