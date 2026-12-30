import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WINDOW, CEIL_H } from './layout.js';

const { clamp } = THREE.MathUtils;

/**
 * Extrude a closed 2D cross-section defined in world (z, y) coordinates along
 * world +X from xStart to xEnd. Because rotateY(+π/2) maps (lx, ly, lz) to
 * (lz, ly, -lx), passing (-z, y) into THREE.Shape lands directly at (x, y, z).
 */
function extrudeProfileX(shapeFn, xStart, xEnd, bevel = null) {
  const shape = new THREE.Shape();
  const s = (z, y) => [-z, y];
  shapeFn(shape, s);
  const depth = xEnd - xStart;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: !!bevel,
    bevelThickness: bevel?.thickness ?? 0,
    bevelSize: bevel?.size ?? 0,
    bevelSegments: bevel?.segments ?? 2,
    curveSegments: 14,
  });
  geo.rotateY(Math.PI / 2);
  geo.translate(xStart, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Deterministic pseudo-random helper so pavers and foliage tufts are crisp and
 * reproducible across reloads.
 */
function seededRng(seed = 512) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Generate procedural honed pale sandstone / travertine outdoor paver PBR maps
 * with crisp 4 mm drainage joints (zero flat single-color boxes, zero assets).
 */
function createTravertinePaverMaps() {
  if (typeof document === 'undefined') return null;
  const size = 1024;
  const cols = 4;
  const rows = 4;
  const cellW = size / cols;
  const cellH = size / rows;
  // 2.4 m tile patch -> 4x4 slabs of 0.60 m -> 4 mm joint = ~6.8 px at 1024px
  const jointPx = Math.max(4, Math.round((0.004 / 2.4) * size * 2));
  const halfJ = jointPx * 0.5;

  const colCanvas = document.createElement('canvas');
  const nrmCanvas = document.createElement('canvas');
  const rghCanvas = document.createElement('canvas');
  colCanvas.width = nrmCanvas.width = rghCanvas.width = size;
  colCanvas.height = nrmCanvas.height = rghCanvas.height = size;

  const colCtx = colCanvas.getContext('2d');
  const nrmCtx = nrmCanvas.getContext('2d');
  const rghCtx = rghCanvas.getContext('2d');

  // Deep recessed joint base
  colCtx.fillStyle = '#8b8276';
  colCtx.fillRect(0, 0, size, size);
  nrmCtx.fillStyle = 'rgb(128,128,255)';
  nrmCtx.fillRect(0, 0, size, size);
  rghCtx.fillStyle = 'rgb(242,242,242)';
  rghCtx.fillRect(0, 0, size, size);

  const rand = seededRng(51202);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x0 = c * cellW + halfJ;
      const y0 = r * cellH + halfJ;
      const w = cellW - jointPx;
      const h = cellH - jointPx;

      // Subtle slab-to-slab warm sandstone/travertine tonal variation
      const base = 212 + (rand() - 0.5) * 14;
      const rr = Math.round(base + 8 + (rand() - 0.5) * 4);
      const gg = Math.round(base + 1 + (rand() - 0.5) * 4);
      const bb = Math.round(base - 11 + (rand() - 0.5) * 5);
      colCtx.fillStyle = `rgb(${rr},${gg},${bb})`;
      colCtx.fillRect(x0, y0, w, h);

      // Subtle honed stone roughness per slab
      const rVal = Math.round(186 + (rand() - 0.5) * 18);
      rghCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      rghCtx.fillRect(x0, y0, w, h);

      // Soft sedimentary travertine strata veins along X
      colCtx.save();
      colCtx.beginPath();
      colCtx.rect(x0, y0, w, h);
      colCtx.clip();

      const veinCount = 14 + Math.floor(rand() * 10);
      for (let v = 0; v < veinCount; v++) {
        const vy = y0 + rand() * h;
        const alpha = 0.04 + rand() * 0.08;
        const lighter = rand() > 0.45;
        colCtx.fillStyle = lighter
          ? `rgba(245,239,228,${alpha.toFixed(3)})`
          : `rgba(155,142,126,${(alpha * 0.85).toFixed(3)})`;
        const vh = 2 + rand() * 9;
        colCtx.fillRect(x0, vy, w, vh);

        // Matching micro-pores in roughness
        rghCtx.fillStyle = lighter ? 'rgba(170,170,170,0.18)' : 'rgba(222,222,222,0.22)';
        rghCtx.fillRect(x0, vy, w, Math.max(1.5, vh * 0.6));
      }

      // Fine natural mineral speckles / travertine pores
      const poreCount = 65;
      for (let p = 0; p < poreCount; p++) {
        const px = x0 + rand() * w;
        const py = y0 + rand() * h;
        const pw = 2 + rand() * 12;
        const ph = 1 + rand() * 2.2;
        colCtx.fillStyle = `rgba(142,130,114,${(0.05 + rand() * 0.08).toFixed(3)})`;
        colCtx.fillRect(px, py, pw, ph);
        nrmCtx.fillStyle = `rgba(128,116,250,0.35)`;
        nrmCtx.fillRect(px, py, pw, ph);
      }

      // Delicate rectified edge highlight on top-left and shadow on bottom-right
      colCtx.fillStyle = 'rgba(255,250,242,0.18)';
      colCtx.fillRect(x0, y0, w, 2);
      colCtx.fillRect(x0, y0, 2, h);
      colCtx.fillStyle = 'rgba(92,84,74,0.16)';
      colCtx.fillRect(x0, y0 + h - 2, w, 2);
      colCtx.fillRect(x0 + w - 2, y0, 2, h);

      // Normal map beveled chamfer around the 4 mm drainage joint
      const bW = 3;
      nrmCtx.fillStyle = 'rgb(128,96,245)'; // top slope
      nrmCtx.fillRect(x0, y0, w, bW);
      nrmCtx.fillStyle = 'rgb(128,160,245)'; // bottom slope
      nrmCtx.fillRect(x0, y0 + h - bW, w, bW);
      nrmCtx.fillStyle = 'rgb(96,128,245)'; // left slope
      nrmCtx.fillRect(x0, y0, bW, h);
      nrmCtx.fillStyle = 'rgb(160,128,245)'; // right slope
      nrmCtx.fillRect(x0 + w - bW, y0, bW, h);

      colCtx.restore();
    }
  }

  const configure = (canvas, isColor) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    // Balcony is 5.20 m x 1.69 m -> crisp ~0.60 m square pavers
    tex.repeat.set(5.2 / 2.4, 1.69 / 2.4);
    tex.anisotropy = 8;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: configure(colCanvas, true),
    normalMap: configure(nrmCanvas, false),
    roughnessMap: configure(rghCanvas, false),
  };
}

/**
 * Create a curved tapered botanical leaf / blade BufferGeometry anchored at origin.
 */
function createBladeGeometry(length, width, arch, twist = 0, segments = 7) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const w = width * Math.sin(Math.PI * Math.pow(t, 0.72)) * (1 - 0.12 * t);
    const y = length * (t - 0.22 * arch * t * t);
    const z = length * arch * t * t * 0.72;
    const angle = twist * t;
    const cs = Math.cos(angle);
    const sn = Math.sin(angle);
    // Subtle V-fold ridge across blade width for crisp specular grazing
    const ridge = w * 0.14;

    const addV = (lx, ly, lz, u) => {
      positions.push(lx * cs - lz * sn, ly, lx * sn + lz * cs);
      uvs.push(u, t);
    };
    addV(-w * 0.5, y, z + ridge, 0);
    addV(0, y, z - ridge * 0.5, 0.5);
    addV(w * 0.5, y, z + ridge, 1);

    if (i < segments) {
      const a = i * 3;
      const b = (i + 1) * 3;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
      indices.push(a + 1, a + 2, b + 1, a + 2, b + 2, b + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Create a curved sculptural broadleaf (olive/ficus/philodendron tuft leaf).
 */
function createLeafGeometry(length = 0.085, width = 0.036, cup = 0.008) {
  return createBladeGeometry(length, width, 0.34, cup * 4, 5);
}

/**
 * Build architectural C-channel curtain track extruded along X with tiny top
 * hanger rods, end-cap stoppers, and instanced glider runner clips.
 */
function buildCurtainTrackAssembly({
  name,
  xStart,
  xEnd,
  zCenter,
  trackTopY,
  ceilingY,
  bronzeMat,
  brushedBronzeMat,
  runnerMat,
  runnerCount,
  clusterBias = true,
}) {
  const trackGroup = new THREE.Group();
  trackGroup.name = name;

  const h = 0.022;
  const botY = trackTopY - h;
  const halfOuter = 0.013;
  const halfFlange = 0.019;
  const wallT = 0.0032;
  const slotHalf = 0.0042;

  // Recessed C-channel extrusion with top mounting flange and bottom lipped slot
  const railGeo = extrudeProfileX((shape, s) => {
    shape.moveTo(...s(zCenter - halfFlange, trackTopY));
    shape.lineTo(...s(zCenter + halfFlange, trackTopY));
    shape.lineTo(...s(zCenter + halfFlange, trackTopY - 0.004));
    shape.lineTo(...s(zCenter + halfOuter, trackTopY - 0.004));
    shape.lineTo(...s(zCenter + halfOuter, botY));
    shape.lineTo(...s(zCenter + slotHalf, botY));
    shape.lineTo(...s(zCenter + slotHalf, botY + 0.004));
    shape.lineTo(...s(zCenter + halfOuter - wallT, botY + 0.004));
    shape.lineTo(...s(zCenter + halfOuter - wallT, trackTopY - 0.004));
    shape.lineTo(...s(zCenter - halfOuter + wallT, trackTopY - 0.004));
    shape.lineTo(...s(zCenter - halfOuter + wallT, botY + 0.004));
    shape.lineTo(...s(zCenter - slotHalf, botY + 0.004));
    shape.lineTo(...s(zCenter - slotHalf, botY));
    shape.lineTo(...s(zCenter - halfOuter, botY));
    shape.lineTo(...s(zCenter - halfOuter, trackTopY - 0.004));
    shape.lineTo(...s(zCenter - halfFlange, trackTopY - 0.004));
    shape.closePath();
  }, xStart, xEnd);

  const rail = new THREE.Mesh(railGeo, bronzeMat);
  rail.castShadow = false;
  rail.receiveShadow = true;
  trackGroup.add(rail);

  // Subtle dark-satin inner back shadow strip inside slot for crisp recess depth
  const slotBackdrop = new THREE.Mesh(
    new THREE.BoxGeometry(xEnd - xStart - 0.008, 0.003, slotHalf * 1.9),
    runnerMat
  );
  slotBackdrop.position.set((xStart + xEnd) * 0.5, botY + 0.0155, zCenter);
  trackGroup.add(slotBackdrop);

  // End-cap stoppers (machined bevel blocks capping both track ends)
  const capGeo = new RoundedBoxGeometry(0.012, h + 0.003, halfFlange * 2.04, 2, 0.002);
  for (const cx of [xStart - 0.004, xEnd + 0.004]) {
    const cap = new THREE.Mesh(capGeo, brushedBronzeMat);
    cap.position.set(cx, botY + h * 0.5, zCenter);
    cap.receiveShadow = true;
    trackGroup.add(cap);
  }

  // Concealed ceiling mounting brackets/stems grounding the track to the pocket soffit
  const hangerH = Math.max(0.005, ceilingY - trackTopY);
  const bracketCount = 7;
  const bracketGeo = new THREE.BoxGeometry(0.022, hangerH, 0.032);
  const flangeGeo = new THREE.BoxGeometry(0.034, 0.004, 0.044);
  const brackets = new THREE.InstancedMesh(bracketGeo, bronzeMat, bracketCount);
  const flanges = new THREE.InstancedMesh(flangeGeo, bronzeMat, bracketCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < bracketCount; i++) {
    const t = i / (bracketCount - 1);
    const x = THREE.MathUtils.lerp(xStart + 0.14, xEnd - 0.14, t);
    dummy.position.set(x, trackTopY + hangerH * 0.5, zCenter);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    brackets.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, ceilingY - 0.002, zCenter);
    dummy.updateMatrix();
    flanges.setMatrixAt(i, dummy.matrix);
  }
  brackets.instanceMatrix.needsUpdate = true;
  flanges.instanceMatrix.needsUpdate = true;
  trackGroup.add(brackets, flanges);

  // Tiny gliding runner clips + eyelet hooks spaced along the rail
  const bodyGeo = new RoundedBoxGeometry(0.011, 0.009, 0.007, 1, 0.0015);
  const stemGeo = new THREE.CylinderGeometry(0.0016, 0.0016, 0.011, 8);
  const eyeGeo = new THREE.TorusGeometry(0.0038, 0.0011, 6, 12);
  eyeGeo.rotateY(Math.PI / 2);

  const xs = [];
  if (clusterBias) {
    const stackEach = Math.floor(runnerCount * 0.34);
    const midCount = runnerCount - stackEach * 2;
    for (let i = 0; i < stackEach; i++) {
      xs.push(THREE.MathUtils.lerp(xStart + 0.04, xStart + 0.56, i / Math.max(1, stackEach - 1)));
    }
    for (let i = 0; i < midCount; i++) {
      xs.push(THREE.MathUtils.lerp(xStart + 0.68, xEnd - 0.68, (i + 0.5) / Math.max(1, midCount)));
    }
    for (let i = 0; i < stackEach; i++) {
      xs.push(THREE.MathUtils.lerp(xEnd - 0.56, xEnd - 0.04, i / Math.max(1, stackEach - 1)));
    }
  } else {
    for (let i = 0; i < runnerCount; i++) {
      xs.push(THREE.MathUtils.lerp(xStart + 0.05, xEnd - 0.05, i / Math.max(1, runnerCount - 1)));
    }
  }

  const runnersBody = new THREE.InstancedMesh(bodyGeo, runnerMat, xs.length);
  const runnersStem = new THREE.InstancedMesh(stemGeo, brushedBronzeMat, xs.length);
  const runnersEye = new THREE.InstancedMesh(eyeGeo, brushedBronzeMat, xs.length);

  for (let i = 0; i < xs.length; i++) {
    const rx = xs[i];
    dummy.position.set(rx, botY + 0.007, zCenter);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    runnersBody.setMatrixAt(i, dummy.matrix);

    dummy.position.set(rx, botY - 0.002, zCenter);
    dummy.updateMatrix();
    runnersStem.setMatrixAt(i, dummy.matrix);

    dummy.position.set(rx, botY - 0.009, zCenter);
    dummy.updateMatrix();
    runnersEye.setMatrixAt(i, dummy.matrix);
  }
  runnersBody.instanceMatrix.needsUpdate = true;
  runnersStem.instanceMatrix.needsUpdate = true;
  runnersEye.instanceMatrix.needsUpdate = true;
  trackGroup.add(runnersBody, runnersStem, runnersEye);

  return { group: trackGroup, rail, runners: { body: runnersBody, stem: runnersStem, eye: runnersEye, count: xs.length } };
}

/**
 * Build the sculpted luxury penthouse window detail (pelmet pocket, tracks,
 * concealed cove LED, thermal-break sliding window system, marble threshold,
 * low-iron glass) and exterior cantilevered balcony.
 *
 * @param {THREE.Group} suite - Main interior suite group
 * @param {THREE.Group} backdropGroup - Exterior/backdrop group (hidden in Dollhouse mode)
 * @param {object} mats - Shared materials dictionary from src/kids/materials.js
 * @returns {{ group: THREE.Group, ledMeshes: THREE.Mesh[], tracks: object }}
 */
export function buildWindowDetail(suite, backdropGroup, mats) {
  const WIN_L = WINDOW.left;
  const WIN_R = WINDOW.right;
  const WIN_W = WIN_R - WIN_L;
  const WIN_C = (WIN_L + WIN_R) * 0.5;
  const H = CEIL_H;

  // Hide legacy clunky dark-bronze GLB pelmet bar if already attached to suite
  suite.traverse((o) => {
    if (o.isMesh && o.name === 'Drapes_Pelmet') o.visible = false;
  });

  const group = new THREE.Group();
  group.name = 'WindowDetail';
  suite.add(group);

  const balconyGroup = new THREE.Group();
  balconyGroup.name = 'PenthouseBalcony';
  backdropGroup.add(balconyGroup);

  const ledMeshes = [];

  // Cloned/dedicated PBR materials (never mutate shared mats!)
  const plasterMat = mats.cleanWallMat.clone();
  plasterMat.color.setHex(0xf1ebe2);
  plasterMat.roughness = 0.88;
  plasterMat.envMapIntensity = 0.34;
  plasterMat.lightMap = null;
  plasterMat.aoMap = null;

  const pocketShadowMat = plasterMat.clone();
  pocketShadowMat.color.setHex(0xdcd3c5);
  pocketShadowMat.roughness = 0.93;

  const bronzeMat = mats.darkBronzeMat.clone();
  bronzeMat.color.setHex(0x2b241e);
  bronzeMat.metalness = 0.85;
  bronzeMat.roughness = 0.28;
  bronzeMat.envMapIntensity = 1.32;

  const brushedBronzeMat = mats.darkBronzeMat.clone();
  brushedBronzeMat.color.setHex(0x41352a);
  brushedBronzeMat.metalness = 0.88;
  brushedBronzeMat.roughness = 0.21;
  brushedBronzeMat.envMapIntensity = 1.52;

  const polyamideMat = new THREE.MeshStandardMaterial({
    color: 0x171514,
    roughness: 0.78,
    metalness: 0.08,
    envMapIntensity: 0.28,
  });

  const gasketMat = new THREE.MeshStandardMaterial({
    color: 0x141415,
    roughness: 0.72,
    metalness: 0.04,
    envMapIntensity: 0.22,
  });

  const runnerMat = new THREE.MeshStandardMaterial({
    color: 0x221e1a,
    roughness: 0.56,
    metalness: 0.28,
  });

  const stainlessMat = new THREE.MeshStandardMaterial({
    color: 0xc9cdd1,
    metalness: 0.92,
    roughness: 0.26,
    envMapIntensity: 1.45,
  });

  const marbleSillMat = mats.southMarbleMat.clone();
  marbleSillMat.lightMap = null;
  marbleSillMat.aoMap = null;
  marbleSillMat.emissive.setHex(0x000000);
  marbleSillMat.emissiveIntensity = 0;
  marbleSillMat.color.setHex(0xf9f7f3);
  marbleSillMat.roughness = 0.20;
  marbleSillMat.clearcoat = 0.34;
  marbleSillMat.clearcoatRoughness = 0.22;
  marbleSillMat.envMapIntensity = 0.88;

  const windowGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xecf5f8,
    transparent: true,
    opacity: 0.06,
    roughness: 0.04,
    metalness: 0.04,
    reflectivity: 0.9,
    ior: 1.52,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.4,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const balustradeGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9e8ec,
    transparent: true,
    opacity: 0.14,
    roughness: 0.05,
    metalness: 0.03,
    reflectivity: 0.92,
    ior: 1.52,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.55,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const glassEdgeMat = new THREE.MeshPhysicalMaterial({
    color: 0x9abdb7,
    transparent: true,
    opacity: 0.38,
    roughness: 0.08,
    metalness: 0.05,
    depthWrite: false,
  });

  const coveLedMat = mats.warmLedMat.clone();
  const downlightLedMat = mats.warmLedMat.clone();

  // ===========================================================================
  // 1. FLUSH RECESSED ARCHITECTURAL CURTAIN PELMET POCKET
  //    X = [0.42..3.66], Y = [3.03..3.30], Z = [0.22..0.28] (fascia)
  // ===========================================================================
  const pelmetGroup = new THREE.Group();
  pelmetGroup.name = 'CurtainPelmetPocket';
  group.add(pelmetGroup);

  const pelX0 = 0.42;
  const pelX1 = 3.66;
  const pelW = pelX1 - pelX0;
  const pelC = (pelX0 + pelX1) * 0.5;
  const pocketCeilY = 3.278;

  // Sculpted chamfered plaster fascia curving cleanly down inside into a real cove pocket
  // Front Z = 0.415 fully conceals the wave-fold blackout drape crest (max Z ≈ 0.391) inside the pocket!
  const fasciaGeo = extrudeProfileX((shape, s) => {
    shape.moveTo(...s(0.415, H));
    shape.lineTo(...s(0.415, 3.046));
    // Soft architectural curved/chamfered bottom lip (radius ~16 mm)
    shape.quadraticCurveTo(...s(0.415, 3.03), ...s(0.397, 3.03));
    shape.lineTo(...s(0.380, 3.03));
    shape.quadraticCurveTo(...s(0.362, 3.03), ...s(0.362, 3.048));
    // Curves upward cleanly inside to form the recessed cove pocket wall
    shape.lineTo(...s(0.362, 3.165));
    shape.quadraticCurveTo(...s(0.362, 3.192), ...s(0.374, 3.218));
    shape.lineTo(...s(0.374, pocketCeilY));
    shape.lineTo(...s(0.415, H));
    shape.closePath();
  }, pelX0, pelX1);

  const fascia = new THREE.Mesh(fasciaGeo, plasterMat);
  fascia.name = 'PelmetPlasterFascia';
  fascia.castShadow = false;
  fascia.receiveShadow = true;
  pelmetGroup.add(fascia);

  // Subtle top ceiling shadow-gap reveal bead along the front pelmet junction
  const revealTrim = new THREE.Mesh(
    new THREE.BoxGeometry(pelW, 0.006, 0.006),
    bronzeMat
  );
  revealTrim.position.set(pelC, H - 0.003, 0.416);
  pelmetGroup.add(revealTrim);

  // Tiny recessed anodized bronze drip/corner bead at lower interior cove lip
  const coveLipTrim = new THREE.Mesh(
    new THREE.BoxGeometry(pelW - 0.036, 0.006, 0.008),
    brushedBronzeMat
  );
  coveLipTrim.position.set(pelC, 3.162, 0.361);
  pelmetGroup.add(coveLipTrim);

  // Recessed interior pocket soffit lid sealing Y = [3.278..3.30] above curtain tracks
  const pocketSoffit = new THREE.Mesh(
    new THREE.BoxGeometry(pelW - 0.036, H - pocketCeilY, 0.376),
    pocketShadowMat
  );
  pocketSoffit.position.set(pelC, (pocketCeilY + H) * 0.5, 0.190);
  pocketSoffit.receiveShadow = true;
  pelmetGroup.add(pocketSoffit);

  // Left & right closed plaster side return cheeks sealing the pelmet from oblique angles
  const endCapShape = (shape, s) => {
    shape.moveTo(...s(0.002, H));
    shape.lineTo(...s(0.415, H));
    shape.lineTo(...s(0.415, 3.046));
    shape.quadraticCurveTo(...s(0.415, 3.03), ...s(0.397, 3.03));
    shape.lineTo(...s(0.370, 3.03));
    shape.lineTo(...s(0.002, 3.03));
    shape.closePath();
  };
  for (const [ex0, ex1] of [
    [pelX0, pelX0 + 0.022],
    [pelX1 - 0.022, pelX1],
  ]) {
    const endWall = new THREE.Mesh(extrudeProfileX(endCapShape, ex0, ex1), plasterMat);
    endWall.castShadow = false;
    endWall.receiveShadow = true;
    pelmetGroup.add(endWall);
  }

  // Subtle recessed interior plaster back closure strip (Y = 3.155..3.285, Z = 0.003..0.022)
  const pocketBackTrim = new THREE.Mesh(
    new THREE.BoxGeometry(pelW - 0.044, 0.128, 0.018),
    pocketShadowMat
  );
  pocketBackTrim.position.set(pelC, 3.216, 0.012);
  pelmetGroup.add(pocketBackTrim);

  // Double recessed brushed dark-bronze aluminum curtain tracks (Y = 3.165)
  const trackX0 = pelX0 + 0.045;
  const trackX1 = pelX1 - 0.045;
  const sheerTrack = buildCurtainTrackAssembly({
    name: 'SheerCurtainTrack',
    xStart: trackX0,
    xEnd: trackX1,
    zCenter: 0.08,
    trackTopY: 3.176,
    ceilingY: pocketCeilY,
    bronzeMat,
    brushedBronzeMat,
    runnerMat,
    runnerCount: 34,
    clusterBias: false,
  });
  const blackoutTrack = buildCurtainTrackAssembly({
    name: 'BlackoutCurtainTrack',
    xStart: trackX0,
    xEnd: trackX1,
    zCenter: 0.175,
    trackTopY: 3.176,
    ceilingY: pocketCeilY,
    bronzeMat,
    brushedBronzeMat,
    runnerMat,
    runnerCount: 28,
    clusterBias: true,
  });
  pelmetGroup.add(sheerTrack.group, blackoutTrack.group);

  // Concealed warm grazing cove LED ribbon tucked inside pocket (Y = 3.18, Z = 0.215)
  const ledLen = pelW - 0.10;
  const coveRig = new THREE.Group();
  coveRig.name = 'PelmetCoveLED';
  coveRig.position.set(pelC, 3.18, 0.215);
  // Tilt slightly downward & inward toward the ripple-fold sheer curtains
  coveRig.rotation.x = THREE.MathUtils.degToRad(14);
  pelmetGroup.add(coveRig);

  const ledHousing = new THREE.Mesh(
    new RoundedBoxGeometry(ledLen + 0.008, 0.013, 0.018, 2, 0.002),
    bronzeMat
  );
  coveRig.add(ledHousing);

  const coveLedMesh = new THREE.Mesh(
    new RoundedBoxGeometry(ledLen, 0.008, 0.011, 2, 0.002),
    coveLedMat
  );
  coveLedMesh.name = 'PelmetCoveLED_Ribbon';
  coveLedMesh.position.set(0, -0.004, -0.003);
  coveRig.add(coveLedMesh);
  ledMeshes.push(coveLedMesh);

  // ===========================================================================
  // 2. FLOOR-TO-CEILING SLIMLINE THERMAL-BREAK ALUMINUM SLIDING WINDOW SYSTEM
  //    X = [0.779..3.308], Y = [0..3.15], Z ≈ 0
  // ===========================================================================
  const winGroup = new THREE.Group();
  winGroup.name = 'SlidingWindowSystem';
  group.add(winGroup);

  // 2a. Flush recessed dark-bronze floor sliding track (Y = 0..0.032, Z = -0.05..0.04)
  const floorTrackGroup = new THREE.Group();
  floorTrackGroup.name = 'FloorSlidingTrack';
  winGroup.add(floorTrackGroup);

  const sillTrackGeo = extrudeProfileX((shape, s) => {
    shape.moveTo(...s(-0.05, 0));
    shape.lineTo(...s(0.04, 0));
    shape.lineTo(...s(0.04, 0.025));
    shape.lineTo(...s(0.032, 0.028));
    // Inner track channel & guide rail at Z = +0.014
    shape.lineTo(...s(0.024, 0.010));
    shape.lineTo(...s(0.018, 0.010));
    shape.lineTo(...s(0.017, 0.031));
    shape.lineTo(...s(0.011, 0.031));
    shape.lineTo(...s(0.010, 0.010));
    // Center thermal-break divider shoulder
    shape.lineTo(...s(-0.001, 0.010));
    shape.lineTo(...s(-0.002, 0.024));
    shape.lineTo(...s(-0.010, 0.024));
    shape.lineTo(...s(-0.011, 0.010));
    // Outer track channel & guide rail at Z = -0.026
    shape.lineTo(...s(-0.022, 0.010));
    shape.lineTo(...s(-0.023, 0.031));
    shape.lineTo(...s(-0.029, 0.031));
    shape.lineTo(...s(-0.030, 0.010));
    // Outer drainage trough & stepped weathering lip
    shape.lineTo(...s(-0.044, 0.008));
    shape.lineTo(...s(-0.045, 0.020));
    shape.lineTo(...s(-0.05, 0.020));
    shape.closePath();
  }, WIN_L, WIN_R);

  const floorTrackMesh = new THREE.Mesh(sillTrackGeo, bronzeMat);
  floorTrackMesh.castShadow = false;
  floorTrackMesh.receiveShadow = true;
  floorTrackGroup.add(floorTrackMesh);

  // Polyamide thermal-break isolator center strip (crisp matte dark detail)
  const thermalBreakStrip = new THREE.Mesh(
    new THREE.BoxGeometry(WIN_W - 0.01, 0.002, 0.007),
    polyamideMat
  );
  thermalBreakStrip.position.set(WIN_C, 0.0245, -0.006);
  floorTrackGroup.add(thermalBreakStrip);

  // Brushed stainless steel rail caps for crisp specular roller sheen
  for (const rz of [-0.026, 0.014]) {
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0028, 0.0028, WIN_W - 0.02, 8),
      stainlessMat
    );
    cap.rotation.z = Math.PI / 2;
    cap.position.set(WIN_C, 0.0305, rz);
    floorTrackGroup.add(cap);
  }

  // Stainless drainage slot escutcheon plates along exterior channel (Z = -0.037)
  const slotCount = 10;
  const drainPlateGeo = new THREE.BoxGeometry(0.056, 0.0022, 0.010);
  const drainThroatGeo = new THREE.BoxGeometry(0.040, 0.0028, 0.0038);
  const drainPlates = new THREE.InstancedMesh(drainPlateGeo, stainlessMat, slotCount);
  const drainThroats = new THREE.InstancedMesh(drainThroatGeo, polyamideMat, slotCount);
  const tmp = new THREE.Object3D();
  for (let i = 0; i < slotCount; i++) {
    const dx = THREE.MathUtils.lerp(WIN_L + 0.16, WIN_R - 0.16, i / (slotCount - 1));
    tmp.position.set(dx, 0.0092, -0.037);
    tmp.rotation.set(0, 0, 0);
    tmp.scale.set(1, 1, 1);
    tmp.updateMatrix();
    drainPlates.setMatrixAt(i, tmp.matrix);
    tmp.position.set(dx, 0.0098, -0.037);
    tmp.updateMatrix();
    drainThroats.setMatrixAt(i, tmp.matrix);
  }
  drainPlates.instanceMatrix.needsUpdate = true;
  drainThroats.instanceMatrix.needsUpdate = true;
  floorTrackGroup.add(drainPlates, drainThroats);

  // 2b. Honed Calacatta marble window threshold sill strip (Y = 0..0.022, Z = 0.04..0.15)
  const sillGeo = new RoundedBoxGeometry(WIN_W + 0.03, 0.022, 0.11, 3, 0.0035);
  const marbleSill = new THREE.Mesh(sillGeo, marbleSillMat);
  marbleSill.name = 'CalacattaThresholdSill';
  marbleSill.position.set(WIN_C, 0.011, 0.095);
  marbleSill.castShadow = false;
  marbleSill.receiveShadow = true;
  winGroup.add(marbleSill);

  // Hairline bronze movement-joint & oak floor transition beads
  const innerJointTrim = new THREE.Mesh(
    new THREE.BoxGeometry(WIN_W + 0.03, 0.005, 0.003),
    brushedBronzeMat
  );
  innerJointTrim.position.set(WIN_C, 0.0205, 0.0405);
  winGroup.add(innerJointTrim);

  const floorTransitionStrip = new THREE.Mesh(
    new RoundedBoxGeometry(WIN_W + 0.034, 0.0045, 0.008, 2, 0.0012),
    brushedBronzeMat
  );
  floorTransitionStrip.position.set(WIN_C, 0.0022, 0.152);
  floorTransitionStrip.receiveShadow = true;
  winGroup.add(floorTransitionStrip);

  // 2c. Thermal-break top header track (Y = 3.10..3.155, Z = -0.056..0.050)
  const headerGeo = extrudeProfileX((shape, s) => {
    shape.moveTo(...s(-0.056, 3.155));
    shape.lineTo(...s(0.050, 3.155));
    shape.lineTo(...s(0.050, 3.102));
    shape.lineTo(...s(0.036, 3.102));
    shape.lineTo(...s(0.036, 3.132));
    shape.lineTo(...s(-0.003, 3.132));
    shape.lineTo(...s(-0.003, 3.112));
    shape.lineTo(...s(-0.012, 3.112));
    shape.lineTo(...s(-0.012, 3.132));
    shape.lineTo(...s(-0.044, 3.132));
    shape.lineTo(...s(-0.044, 3.102));
    shape.lineTo(...s(-0.056, 3.102));
    shape.closePath();
  }, WIN_L, WIN_R);
  const headerMesh = new THREE.Mesh(headerGeo, bronzeMat);
  headerMesh.name = 'WindowHeaderTrack';
  headerMesh.castShadow = true;
  headerMesh.receiveShadow = true;
  winGroup.add(headerMesh);

  // 2d. Outer Jamb Mullions (left & right stepped thermal-break jambs)
  const sashBotY = 0.028;
  const sashTopY = 3.118;
  const sashH = sashTopY - sashBotY;
  const sashCenterY = (sashBotY + sashTopY) * 0.5;
  const jambW = 0.052;

  const buildJamb = (xOuter, inwardSign, label) => {
    const jGroup = new THREE.Group();
    jGroup.name = label;
    const xCenter = xOuter + inwardSign * (jambW * 0.5);

    const outerFrame = new THREE.Mesh(
      new RoundedBoxGeometry(jambW, sashH + 0.016, 0.106, 2, 0.003),
      bronzeMat
    );
    outerFrame.position.set(xCenter, sashCenterY, -0.003);
    outerFrame.castShadow = true;
    outerFrame.receiveShadow = true;
    jGroup.add(outerFrame);

    // Subtle brushed-bronze architectural interior face bead
    const faceBead = new THREE.Mesh(
      new THREE.BoxGeometry(0.014, sashH, 0.006),
      brushedBronzeMat
    );
    faceBead.position.set(xOuter + inwardSign * (jambW - 0.009), sashCenterY, 0.051);
    jGroup.add(faceBead);

    // Thermal-break polyamide center strip visible along outer return
    const tbStrip = new THREE.Mesh(
      new THREE.BoxGeometry(jambW - 0.008, sashH, 0.008),
      polyamideMat
    );
    tbStrip.position.set(xOuter + inwardSign * (jambW * 0.5), sashCenterY, -0.006);
    jGroup.add(tbStrip);

    // Interior plaster-side shadow reveal trim framing jamb to north wall
    const wallTrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.012, H, 0.018),
      bronzeMat
    );
    wallTrim.position.set(xOuter - inwardSign * 0.003, H * 0.5, 0.009);
    jGroup.add(wallTrim);

    return jGroup;
  };

  winGroup.add(buildJamb(WIN_L, 1, 'Mullion_LeftJamb'));
  winGroup.add(buildJamb(WIN_R, -1, 'Mullion_RightJamb'));

  // 2e. Dual Staggered Sliding Sashes + Central Interlock Stile
  const buildSlidingLeaf = ({ name, x0, x1, zPlane, isActive }) => {
    const leaf = new THREE.Group();
    leaf.name = name;
    const lw = x1 - x0;
    const lc = (x0 + x1) * 0.5;
    const stileW = 0.036;
    const railH = 0.044;
    const frameD = 0.036;

    // Top & bottom horizontal slimline sash rails
    for (const ry of [sashBotY + railH * 0.5, sashTopY - railH * 0.5]) {
      const rail = new THREE.Mesh(
        new RoundedBoxGeometry(lw, railH, frameD, 2, 0.0025),
        bronzeMat
      );
      rail.position.set(lc, ry, zPlane);
      rail.castShadow = true;
      rail.receiveShadow = true;
      leaf.add(rail);
    }

    // Outer meeting stile seated inside jamb
    const outerStileX = isActive ? x1 - stileW * 0.5 : x0 + stileW * 0.5;
    const outerStile = new THREE.Mesh(
      new RoundedBoxGeometry(stileW, sashH - railH * 1.4, frameD, 2, 0.0025),
      bronzeMat
    );
    outerStile.position.set(outerStileX, sashCenterY, zPlane);
    outerStile.castShadow = true;
    outerStile.receiveShadow = true;
    leaf.add(outerStile);

    // Center interlock vertical stile (stepped thermal-break slimline profile)
    const lockW = 0.042;
    const lockX = isActive ? x0 + lockW * 0.5 : x1 - lockW * 0.5;
    const lockStile = new THREE.Mesh(
      new RoundedBoxGeometry(lockW, sashH, frameD + 0.006, 2, 0.0025),
      bronzeMat
    );
    lockStile.position.set(lockX, sashCenterY, zPlane + (isActive ? 0.002 : -0.002));
    lockStile.castShadow = true;
    lockStile.receiveShadow = true;
    leaf.add(lockStile);

    // Subtle matte-black EPDM interlock weatherseal & stepped inner fin
    const weatherSeal = new THREE.Mesh(
      new THREE.BoxGeometry(0.008, sashH - 0.01, 0.014),
      gasketMat
    );
    weatherSeal.position.set(
      isActive ? x0 + 0.003 : x1 - 0.003,
      sashCenterY,
      zPlane + (isActive ? -0.016 : 0.016)
    );
    leaf.add(weatherSeal);

    // Crisp satin-bronze chamfered interlock accent face strip
    const accentFin = new THREE.Mesh(
      new THREE.BoxGeometry(0.008, sashH - 0.008, 0.005),
      brushedBronzeMat
    );
    accentFin.position.set(
      isActive ? x0 + 0.007 : x1 - 0.007,
      sashCenterY,
      zPlane + (isActive ? frameD * 0.5 + 0.004 : -frameD * 0.5 - 0.004)
    );
    leaf.add(accentFin);

    // Ultra-subtle low-iron glass reflection pane + black perimeter EPDM gaskets
    const gX0 = isActive ? x0 + lockW - 0.004 : x0 + stileW - 0.004;
    const gX1 = isActive ? x1 - stileW + 0.004 : x1 - lockW + 0.004;
    const gW = Math.max(0.1, gX1 - gX0);
    const gH = sashH - railH * 2 + 0.008;
    const gC = (gX0 + gX1) * 0.5;

    const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(gW, gH), windowGlassMat);
    glassPane.name = `${name}_Glass`;
    glassPane.position.set(gC, sashCenterY, zPlane);
    glassPane.castShadow = false;
    glassPane.receiveShadow = false;
    glassPane.renderOrder = 2;
    leaf.add(glassPane);

    // Perimeter EPDM glazing gaskets (6 mm hairline dark framing around glass)
    const gTop = new THREE.Mesh(new THREE.BoxGeometry(gW, 0.006, 0.012), gasketMat);
    gTop.position.set(gC, sashCenterY + gH * 0.5 - 0.003, zPlane);
    const gBot = gTop.clone();
    gBot.position.y = sashCenterY - gH * 0.5 + 0.003;
    const gLeft = new THREE.Mesh(new THREE.BoxGeometry(0.006, gH, 0.012), gasketMat);
    gLeft.position.set(gX0 + 0.003, sashCenterY, zPlane);
    const gRight = gLeft.clone();
    gRight.position.x = gX1 - 0.003;
    leaf.add(gTop, gBot, gLeft, gRight);

    return leaf;
  };

  // Left leaf on outer track (Z = -0.026); right active sliding leaf on inner track (Z = +0.014)
  const leftLeaf = buildSlidingLeaf({
    name: 'SlidingLeaf_Left',
    x0: WIN_L + 0.032,
    x1: WIN_C + 0.020,
    zPlane: -0.026,
    isActive: false,
  });
  const rightLeaf = buildSlidingLeaf({
    name: 'SlidingLeaf_RightActive',
    x0: WIN_C - 0.022,
    x1: WIN_R - 0.032,
    zPlane: 0.014,
    isActive: true,
  });
  winGroup.add(leftLeaf, rightLeaf);

  // 2f. Sleek brushed-bronze architectural vertical pull handle + discreet flush latch
  //     on the right sliding leaf (X ≈ 2.02, Y = 0.95..1.42, Z = 0.03..0.072)
  const handleGroup = new THREE.Group();
  handleGroup.name = 'SlidingPullHandle';
  const hX = Math.max(WIN_C - 0.012, 2.02); // ~2.022 cleanly centered on active interlock stile
  const hY0 = 0.95;
  const hY1 = 1.42;
  const hLen = hY1 - hY0;
  const hCY = (hY0 + hY1) * 0.5;
  const hBaseZ = 0.032; // seated cleanly on inner stile face (0.014 + 0.018)
  const hGripZ = 0.068;

  // Sculptural slender vertical bar pull (chamfered rounded bar)
  const pullBar = new THREE.Mesh(
    new RoundedBoxGeometry(0.017, hLen, 0.013, 3, 0.004),
    brushedBronzeMat
  );
  pullBar.position.set(hX, hCY, hGripZ);
  pullBar.castShadow = true;
  pullBar.receiveShadow = true;
  handleGroup.add(pullBar);

  // Top & bottom tapered standoffs with crisp circular escutcheon collar rings
  const standoffGeo = new THREE.CylinderGeometry(0.006, 0.0085, hGripZ - hBaseZ - 0.002, 16);
  standoffGeo.rotateX(Math.PI / 2);
  const collarGeo = new THREE.CylinderGeometry(0.0125, 0.0135, 0.005, 16);
  collarGeo.rotateX(Math.PI / 2);

  for (const sy of [hY0 + 0.045, hY1 - 0.045]) {
    const standoff = new THREE.Mesh(standoffGeo, brushedBronzeMat);
    standoff.position.set(hX, sy, (hBaseZ + hGripZ) * 0.5);
    handleGroup.add(standoff);

    const collar = new THREE.Mesh(collarGeo, bronzeMat);
    collar.position.set(hX, sy, hBaseZ + 0.002);
    handleGroup.add(collar);
  }

  // Subtle matching minimalist recessed exterior finger pull on back of active leaf
  const extPull = new THREE.Mesh(
    new RoundedBoxGeometry(0.015, 0.34, 0.010, 2, 0.003),
    brushedBronzeMat
  );
  extPull.position.set(hX, hCY, -0.020);
  handleGroup.add(extPull);

  // Discreet flush recessed latch / thumb-turn lock below pull handle
  const latchPlate = new THREE.Mesh(
    new RoundedBoxGeometry(0.022, 0.072, 0.0045, 2, 0.0015),
    brushedBronzeMat
  );
  latchPlate.position.set(hX, 0.875, hBaseZ + 0.002);
  handleGroup.add(latchPlate);

  const latchRecess = new THREE.Mesh(
    new THREE.BoxGeometry(0.009, 0.044, 0.0025),
    polyamideMat
  );
  latchRecess.position.set(hX, 0.875, hBaseZ + 0.004);
  handleGroup.add(latchRecess);

  const latchToggle = new THREE.Mesh(
    new RoundedBoxGeometry(0.006, 0.016, 0.007, 1, 0.0012),
    stainlessMat
  );
  latchToggle.position.set(hX, 0.882, hBaseZ + 0.0065);
  handleGroup.add(latchToggle);

  winGroup.add(handleGroup);

  // ===========================================================================
  // 3. REAL EXTERIOR LUXURY PENTHOUSE BALCONY (in backdropGroup)
  //    X = [-0.40..4.80], Z = [-1.75..-0.06]
  // ===========================================================================
  const bX0 = -0.4;
  const bX1 = 4.8;
  const bW = bX1 - bX0;
  const bC = (bX0 + bX1) * 0.5;
  const bZ0 = -1.75;
  const bZ1 = -0.06;
  const bD = bZ1 - bZ0;
  const bCZ = (bZ0 + bZ1) * 0.5;

  const travMaps = createTravertinePaverMaps();
  const travertineMat = new THREE.MeshStandardMaterial({
    color: 0xe6dfd4,
    map: travMaps?.map ?? null,
    normalMap: travMaps?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: travMaps?.roughnessMap ?? null,
    roughness: 0.90,
    metalness: 0.0,
    envMapIntensity: 0.36,
  });

  const exteriorPlasterMat = mats.cleanWallMat.clone();
  exteriorPlasterMat.color.setHex(0xd8d0c4);
  exteriorPlasterMat.roughness = 0.91;
  exteriorPlasterMat.normalScale.setScalar(.30);
  exteriorPlasterMat.envMapIntensity = 0.30;
  exteriorPlasterMat.lightMap = null;
  exteriorPlasterMat.aoMap = null;

  const planterMat = new THREE.MeshStandardMaterial({
    color: 0x2c2c2e,
    normalMap: exteriorPlasterMat.normalMap,
    normalScale: new THREE.Vector2(.28,.28),
    roughnessMap: exteriorPlasterMat.roughnessMap,
    roughness: 0.84,
    metalness: 0.05,
    envMapIntensity: 0.34,
  });

  const soilMat = mats.soilMat.clone();
  const trunkMat = mats.trunkMat.clone();
  const foliageDarkMat = mats.foliageMat.clone();
  foliageDarkMat.color.setHex(0x314b29);
  foliageDarkMat.roughness = 0.62;
  const foliageMidMat = mats.foliageMat.clone();
  foliageMidMat.color.setHex(0x4b6e3c);
  foliageMidMat.roughness = 0.54;
  const foliageLightMat = mats.foliageMat.clone();
  foliageLightMat.color.setHex(0x6d8e4e);
  foliageLightMat.roughness = 0.50;

  // 3a. Honed travertine/sandstone terrace deck pavers (top flush at Y = -0.02)
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(bW, 0.03, bD),
    travertineMat
  );
  deck.name = 'BalconyTravertineDeck';
  deck.position.set(bC, -0.035, bCZ);
  deck.receiveShadow = true;
  deck.castShadow = false;
  balconyGroup.add(deck);

  // Structural balcony concrete slab below pavers + dark-bronze drip-edge flashing
  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(bW + 0.02, 0.20, bD + 0.02),
    exteriorPlasterMat
  );
  slab.position.set(bC, -0.15, bCZ);
  slab.receiveShadow = true;
  balconyGroup.add(slab);

  const frontFascia = new THREE.Mesh(
    new RoundedBoxGeometry(bW + 0.04, 0.058, 0.024, 2, 0.004),
    bronzeMat
  );
  frontFascia.position.set(bC, -0.038, bZ0 - 0.006);
  balconyGroup.add(frontFascia);

  // Linear slotted trench drain right outside sliding threshold (Z = -0.088)
  const drainTrough = new THREE.Mesh(
    new THREE.BoxGeometry(WIN_W + 0.40, 0.006, 0.042),
    polyamideMat
  );
  drainTrough.position.set(WIN_C, -0.0205, -0.088);
  balconyGroup.add(drainTrough);

  const grateSlats = 36;
  const slatGeo = new THREE.BoxGeometry(0.006, 0.005, 0.038);
  const slats = new THREE.InstancedMesh(slatGeo, brushedBronzeMat, grateSlats);
  for (let i = 0; i < grateSlats; i++) {
    tmp.position.set(
      THREE.MathUtils.lerp(WIN_L - 0.16, WIN_R + 0.16, i / (grateSlats - 1)),
      -0.0175,
      -0.088
    );
    tmp.rotation.set(0, 0, 0);
    tmp.scale.set(1, 1, 1);
    tmp.updateMatrix();
    slats.setMatrixAt(i, tmp.matrix);
  }
  slats.instanceMatrix.needsUpdate = true;
  balconyGroup.add(slats);

  // 3b. Side return privacy walls framing balcony (eliminates empty void at oblique angles)
  for (const [wx, label, sign] of [
    [bX0 + 0.09, 'BalconyWall_Left', 1],
    [bX1 - 0.09, 'BalconyWall_Right', -1],
  ]) {
    const pWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 3.60, bD + 0.02),
      exteriorPlasterMat
    );
    pWall.name = label;
    pWall.position.set(wx, 1.56, bCZ);
    pWall.castShadow = true;
    pWall.receiveShadow = true;
    balconyGroup.add(pWall);

    // Subtle dark-bronze skirting shadow strip anchoring privacy wall to deck
    const skirt = new THREE.Mesh(
      new THREE.BoxGeometry(0.014, 0.045, bD),
      bronzeMat
    );
    skirt.position.set(wx + sign * 0.092, 0.002, bCZ);
    balconyGroup.add(skirt);

    // Crisp bronze architectural corner edge bead along front exterior edge
    const edgeBead = new THREE.Mesh(
      new THREE.BoxGeometry(0.018, 3.60, 0.018),
      bronzeMat
    );
    edgeBead.position.set(wx + sign * 0.086, 1.56, bZ0 + 0.004);
    balconyGroup.add(edgeBead);
  }

  // Close the tiny exterior return gap flanking the suite north walls (Z = -0.14..0)
  for (const [rx, rw] of [
    [-0.20, 0.39],
    [4.625, 0.35],
  ]) {
    const cornerBack = new THREE.Mesh(
      new THREE.BoxGeometry(rw, H + 0.25, 0.14),
      exteriorPlasterMat
    );
    cornerBack.position.set(rx, H * 0.5, -0.072);
    balconyGroup.add(cornerBack);
  }

  // 3c. Frameless tempered glass balustrade railing (Z = -1.68, Y = 0..1.08)
  const balGroup = new THREE.Group();
  balGroup.name = 'GlassBalustrade';
  balconyGroup.add(balGroup);

  const railZ = -1.68;
  const railX0 = bX0 + 0.18;
  const railX1 = bX1 - 0.18;
  const railSpan = railX1 - railX0;
  const railC = (railX0 + railX1) * 0.5;

  // Heavy extruded brushed dark-bronze base shoe channel clamping the glass
  const shoeGeo = extrudeProfileX((shape, s) => {
    shape.moveTo(...s(railZ - 0.036, -0.02));
    shape.lineTo(...s(railZ + 0.036, -0.02));
    shape.lineTo(...s(railZ + 0.036, 0.105));
    shape.lineTo(...s(railZ + 0.028, 0.116));
    shape.lineTo(...s(railZ + 0.010, 0.116));
    shape.lineTo(...s(railZ + 0.010, 0.055));
    shape.lineTo(...s(railZ - 0.010, 0.055));
    shape.lineTo(...s(railZ - 0.010, 0.116));
    shape.lineTo(...s(railZ - 0.028, 0.116));
    shape.lineTo(...s(railZ - 0.036, 0.105));
    shape.closePath();
  }, railX0, railX1);
  const baseShoe = new THREE.Mesh(shoeGeo, bronzeMat);
  baseShoe.castShadow = true;
  baseShoe.receiveShadow = true;
  balGroup.add(baseShoe);

  // Dark EPDM rubber wedge gasket lining both sides of the base shoe slot
  for (const gz of [railZ - 0.0085, railZ + 0.0085]) {
    const gStrip = new THREE.Mesh(
      new THREE.BoxGeometry(railSpan - 0.01, 0.014, 0.004),
      gasketMat
    );
    gStrip.position.set(railC, 0.113, gz);
    balGroup.add(gStrip);
  }

  // Vertical architectural patch spigots gripping the lower glass face
  const spigotCount = 5;
  const spigotBodyGeo = new RoundedBoxGeometry(0.068, 0.195, 0.052, 2, 0.005);
  const spigotFlangeGeo = new RoundedBoxGeometry(0.098, 0.014, 0.092, 2, 0.003);
  const boltGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.058, 12);
  boltGeo.rotateX(Math.PI / 2);

  for (let i = 0; i < spigotCount; i++) {
    const sx = THREE.MathUtils.lerp(railX0 + 0.30, railX1 - 0.30, i / (spigotCount - 1));
    const sp = new THREE.Group();
    sp.position.set(sx, 0, railZ);

    const flange = new THREE.Mesh(spigotFlangeGeo, brushedBronzeMat);
    flange.position.y = -0.013;
    const body = new THREE.Mesh(spigotBodyGeo, brushedBronzeMat);
    body.position.y = 0.088;
    body.castShadow = true;

    for (const bx of [-0.018, 0.018]) {
      const bolt = new THREE.Mesh(boltGeo, stainlessMat);
      bolt.position.set(bx, 0.155, 0);
      sp.add(bolt);
    }

    sp.add(flange, body);
    balGroup.add(sp);
  }

  // 4 frameless tempered glass panels with crisp 10 mm vertical expansion joints
  const panelCount = 4;
  const jointGap = 0.010;
  const panelW = (railSpan - jointGap * (panelCount - 1)) / panelCount;
  const glassY0 = 0.065;
  const glassY1 = 1.062;
  const glassH = glassY1 - glassY0;
  const glassCY = (glassY0 + glassY1) * 0.5;

  for (let i = 0; i < panelCount; i++) {
    const px = railX0 + panelW * 0.5 + i * (panelW + jointGap);
    const pane = new THREE.Mesh(
      new THREE.BoxGeometry(panelW, glassH, 0.012),
      balustradeGlassMat
    );
    pane.position.set(px, glassCY, railZ);
    pane.castShadow = false;
    pane.receiveShadow = false;
    pane.renderOrder = 3;
    balGroup.add(pane);

    // Subtle sea-green polished tempered glass edge highlight on exposed joints
    for (const ex of [px - panelW * 0.5 + 0.0006, px + panelW * 0.5 - 0.0006]) {
      const edge = new THREE.Mesh(
        new THREE.BoxGeometry(0.0014, glassH, 0.0125),
        glassEdgeMat
      );
      edge.position.set(ex, glassCY, railZ);
      edge.renderOrder = 3;
      balGroup.add(edge);
    }
  }

  // Slim curved brushed dark-bronze top cap handrail gripping the top glass edge
  // Remember s(z, y) = [-z, y], so railZ - 0.024 maps to angle 0 and railZ + 0.024 maps to angle π.
  const capRailGeo = extrudeProfileX((shape, s) => {
    shape.moveTo(...s(railZ - 0.024, 1.048));
    shape.lineTo(...s(railZ - 0.024, 1.068));
    shape.absarc(...s(railZ, 1.068), 0.024, 0, Math.PI, false);
    shape.lineTo(...s(railZ + 0.024, 1.048));
    shape.lineTo(...s(railZ + 0.010, 1.048));
    shape.lineTo(...s(railZ + 0.010, 1.064));
    shape.lineTo(...s(railZ - 0.010, 1.064));
    shape.lineTo(...s(railZ - 0.010, 1.048));
    shape.closePath();
  }, railX0, railX1);
  const topCapRail = new THREE.Mesh(capRailGeo, brushedBronzeMat);
  topCapRail.castShadow = true;
  topCapRail.receiveShadow = true;
  balGroup.add(topCapRail);

  // Handrail wall-return anchor flanges on both privacy walls
  const flangeEndGeo = new RoundedBoxGeometry(0.016, 0.068, 0.068, 2, 0.004);
  for (const fx of [railX0 + 0.006, railX1 - 0.006]) {
    const endFlange = new THREE.Mesh(flangeEndGeo, bronzeMat);
    endFlange.position.set(fx, 1.068, railZ);
    balGroup.add(endFlange);
  }

  // 3d. Subtle exterior overhang soffit (Y = 3.22, Z = -0.06..-1.65) + 2 warm downlights
  const soffit = new THREE.Mesh(
    new THREE.BoxGeometry(bW, 0.18, 1.59),
    exteriorPlasterMat
  );
  soffit.name = 'BalconyOverhangSoffit';
  soffit.position.set(bC, 3.31, -0.855);
  soffit.castShadow = true;
  soffit.receiveShadow = true;
  balconyGroup.add(soffit);

  const soffitLip = new THREE.Mesh(
    new RoundedBoxGeometry(bW + 0.01, 0.042, 0.022, 2, 0.004),
    bronzeMat
  );
  soffitLip.position.set(bC, 3.235, -1.655);
  balconyGroup.add(soffitLip);

  // 2 recessed architectural warm exterior downlights mounted flush beneath soffit (Y = 3.22)
  const bezelGeo = new THREE.CylinderGeometry(0.050, 0.052, 0.012, 24);
  const innerRingGeo = new THREE.TorusGeometry(0.036, 0.010, 10, 24);
  innerRingGeo.rotateX(Math.PI / 2);
  const baffleGeo = new THREE.CylinderGeometry(0.031, 0.033, 0.010, 24);
  const lensGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.005, 20);

  for (const [idx, lx] of [1.24, 2.85].entries()) {
    const dl = new THREE.Group();
    dl.name = `BalconyDownlight_${idx + 1}`;
    dl.position.set(lx, 3.22, -0.88);

    const bezel = new THREE.Mesh(bezelGeo, bronzeMat);
    bezel.position.y = -0.005;
    const innerRing = new THREE.Mesh(innerRingGeo, brushedBronzeMat);
    innerRing.position.y = -0.011;
    const baffle = new THREE.Mesh(baffleGeo, polyamideMat);
    baffle.position.y = -0.008;
    const lens = new THREE.Mesh(lensGeo, downlightLedMat);
    lens.name = `BalconyDownlightLED_${idx + 1}`;
    lens.position.y = -0.0135;
    dl.add(bezel, innerRing, baffle, lens);
    balconyGroup.add(dl);
    ledMeshes.push(lens);
  }

  // 3e. Low matte-charcoal planter trough along far balcony corner + lush foliage tufts
  const planterGroup = new THREE.Group();
  planterGroup.name = 'BalconyPlanterTrough';
  const ptW = 1.44;
  const ptD = 0.42;
  const ptH = 0.42;
  const ptX = 3.74; // spans [3.02..4.46], framing right window view beautifully
  const ptZ = -1.16; // spans [-1.37..-0.95], keeping generous clearance behind balustrade (-1.68)
  planterGroup.position.set(ptX, -0.02, ptZ);
  balconyGroup.add(planterGroup);

  // Recessed shadow-gap plinth base grounding planter cleanly onto pavers
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(ptW - 0.08, 0.038, ptD - 0.08),
    polyamideMat
  );
  plinth.position.y = 0.019;
  planterGroup.add(plinth);

  // Outer beveled planter walls around a genuine recessed soil cavity
  const wallT = 0.048;
  const bodyY0 = 0.036;
  const bodyH = ptH - bodyY0;
  const bodyCY = bodyY0 + bodyH * 0.5;

  const frontWall = new THREE.Mesh(new RoundedBoxGeometry(ptW, bodyH, wallT, 2, 0.008), planterMat);
  frontWall.position.set(0, bodyCY, ptD * 0.5 - wallT * 0.5);
  const backWall = frontWall.clone();
  backWall.position.z = -ptD * 0.5 + wallT * 0.5;
  const leftWall = new THREE.Mesh(new RoundedBoxGeometry(wallT, bodyH, ptD - wallT * 1.4, 2, 0.008), planterMat);
  leftWall.position.set(-ptW * 0.5 + wallT * 0.5, bodyCY, 0);
  const rightWall = leftWall.clone();
  rightWall.position.x = ptW * 0.5 - wallT * 0.5;
  const innerFloor = new THREE.Mesh(
    new THREE.BoxGeometry(ptW - wallT * 1.6, 0.03, ptD - wallT * 1.6),
    planterMat
  );
  innerFloor.position.y = bodyY0 + 0.015;
  for (const w of [frontWall, backWall, leftWall, rightWall]) {
    w.castShadow = true;
    w.receiveShadow = true;
  }
  planterGroup.add(frontWall, backWall, leftWall, rightWall, innerFloor);

  // Dark rich soil bed + subtle pale river pebbles
  const soil = new THREE.Mesh(
    new THREE.BoxGeometry(ptW - wallT * 1.9, 0.04, ptD - wallT * 1.9),
    soilMat
  );
  soil.position.y = ptH - 0.075;
  soil.receiveShadow = true;
  planterGroup.add(soil);

  const rand = seededRng(2026);
  const pebbleGeo = new THREE.DodecahedronGeometry(0.018, 1);
  const pebbleMat = new THREE.MeshStandardMaterial({ color: 0xa9a196, roughness: 0.88 });
  const pebbles = new THREE.InstancedMesh(pebbleGeo, pebbleMat, 28);
  for (let i = 0; i < 28; i++) {
    tmp.position.set(
      (rand() - 0.5) * (ptW - wallT * 3.0),
      ptH - 0.053,
      (rand() - 0.5) * (ptD - wallT * 3.0)
    );
    tmp.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    const sx = 0.7 + rand() * 0.8;
    const sz = 0.7 + rand() * 0.8;
    tmp.scale.set(sx, 0.42 + rand() * 0.25, sz);
    tmp.updateMatrix();
    pebbles.setMatrixAt(i, tmp.matrix);
  }
  pebbles.instanceMatrix.needsUpdate = true;
  planterGroup.add(pebbles);

  // Lush ornamental foliage: sculptural multi-stem shrub + arching grasses + trailing leaves
  const soilTopY = ptH - 0.055;
  const bladeGeos = [];
  const leafDarkGeos = [];
  const leafMidGeos = [];
  const leafLightGeos = [];

  const pushGeo = (list, geo, matrix) => {
    const g = geo.clone();
    g.applyMatrix4(matrix);
    list.push(g);
  };

  // Sculptural multi-stem olive/ficus-style shrub anchored near right-center of trough
  const stemSeeds = [
    [
      new THREE.Vector3(0.28, soilTopY - 0.02, -0.02),
      new THREE.Vector3(0.24, soilTopY + 0.24, 0.02),
      new THREE.Vector3(0.14, soilTopY + 0.54, 0.04),
      new THREE.Vector3(0.06, soilTopY + 0.78, 0.02),
    ],
    [
      new THREE.Vector3(0.32, soilTopY - 0.02, 0.03),
      new THREE.Vector3(0.40, soilTopY + 0.22, -0.01),
      new THREE.Vector3(0.46, soilTopY + 0.48, -0.04),
      new THREE.Vector3(0.50, soilTopY + 0.68, -0.02),
    ],
    [
      new THREE.Vector3(0.24, soilTopY - 0.02, -0.05),
      new THREE.Vector3(0.16, soilTopY + 0.18, -0.06),
      new THREE.Vector3(0.02, soilTopY + 0.40, -0.04),
    ],
  ];

  const baseLeafGeo = createLeafGeometry(0.105, 0.044, 0.01);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const sc = new THREE.Vector3();

  for (const pts of stemSeeds) {
    const curve = new THREE.CatmullRomCurve3(pts);
    const branchGeo = new THREE.TubeGeometry(curve, 14, 0.011, 7, false);
    const pos = branchGeo.attributes.position;
    // Taper trunk gently upward
    const pVec = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      pVec.fromBufferAttribute(pos, i);
      const t = clamp((pVec.y - soilTopY) / 0.8, 0, 1);
      const cPt = curve.getPoint(t);
      const taper = THREE.MathUtils.lerp(1.25, 0.45, t);
      pVec.sub(cPt).multiplyScalar(taper).add(cPt);
      pos.setXYZ(i, pVec.x, pVec.y, pVec.z);
    }
    branchGeo.computeVertexNormals();
    const branch = new THREE.Mesh(branchGeo, trunkMat);
    branch.castShadow = true;
    branch.receiveShadow = true;
    planterGroup.add(branch);

    // Leaf clusters fanning out organically around upper half of each branch
    const clusterNodes = [0.58, 0.78, 0.96];
    for (const ct of clusterNodes) {
      const origin = curve.getPoint(ct);
      const leafCount = 15 + Math.floor(rand() * 8);
      for (let li = 0; li < leafCount; li++) {
        const yaw = rand() * Math.PI * 2;
        const pitch = 0.25 + rand() * 0.95;
        e.set(pitch, yaw, (rand() - 0.5) * 0.5, 'YXZ');
        q.setFromEuler(e);
        const sVal = 0.78 + rand() * 0.62;
        sc.set(sVal, sVal, sVal);
        const offset = new THREE.Vector3(
          (rand() - 0.5) * 0.10,
          (rand() - 0.35) * 0.09,
          (rand() - 0.5) * 0.10
        ).add(origin);
        m.compose(offset, q, sc);
        const bucket = li % 3 === 0 ? leafDarkGeos : li % 3 === 1 ? leafMidGeos : leafLightGeos;
        pushGeo(bucket, baseLeafGeo, m);
      }
    }
  }

  // Lush arching ornamental grass tufts across left and middle of trough
  const baseBladeGeo = createBladeGeometry(0.46, 0.028, 0.42, 0.18, 6);
  const tuftCenters = [
    [-0.46, -0.02, 1.05],
    [-0.22, 0.04, 1.18],
    [0.02, -0.05, 0.92],
    [0.48, 0.06, 0.82],
  ];
  for (const [tx, tz, scaleMul] of tuftCenters) {
    const blades = 24;
    for (let bi = 0; bi < blades; bi++) {
      const yaw = (bi / blades) * Math.PI * 2 + (rand() - 0.5) * 0.28;
      const tilt = 0.10 + rand() * 0.42;
      e.set(tilt, yaw, (rand() - 0.5) * 0.25, 'YXZ');
      q.setFromEuler(e);
      const lenS = scaleMul * (0.68 + rand() * 0.58);
      sc.set(0.85 + rand() * 0.45, lenS, 0.85 + rand() * 0.45);
      const posV = new THREE.Vector3(
        tx + (rand() - 0.5) * 0.08,
        soilTopY - 0.015,
        tz + (rand() - 0.5) * 0.08
      );
      m.compose(posV, q, sc);
      pushGeo(bi % 3 === 0 ? leafDarkGeos : bladeGeos, baseBladeGeo, m);
    }
  }

  // Broad ground-hugging leaves spilling subtly over the matte-charcoal front rim
  const spillGeo = createLeafGeometry(0.14, 0.068, 0.02);
  for (let si = 0; si < 26; si++) {
    const sx = THREE.MathUtils.lerp(-ptW * 0.42, ptW * 0.42, rand());
    const sz = ptD * 0.16 + rand() * 0.18;
    const yaw = (rand() - 0.5) * 1.4;
    const pitch = 1.15 + rand() * 0.48;
    e.set(pitch, yaw, (rand() - 0.5) * 0.4, 'YXZ');
    q.setFromEuler(e);
    const sVal = 0.82 + rand() * 0.52;
    sc.set(sVal, sVal, sVal);
    m.compose(new THREE.Vector3(sx, soilTopY + 0.025 + rand() * 0.06, sz), q, sc);
    pushGeo(si % 2 === 0 ? leafDarkGeos : leafMidGeos, spillGeo, m);
  }

  const addMergedFoliage = (geos, mat, name) => {
    if (!geos.length) return;
    const merged = mergeGeometries(geos, false);
    if (!merged) return;
    merged.computeVertexNormals();
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    planterGroup.add(mesh);
  };

  addMergedFoliage(bladeGeos, foliageMidMat, 'PlanterGrass_Mid');
  addMergedFoliage(leafDarkGeos, foliageDarkMat, 'PlanterFoliage_Dark');
  addMergedFoliage(leafMidGeos, foliageMidMat, 'PlanterFoliage_Mid');
  addMergedFoliage(leafLightGeos, foliageLightMat, 'PlanterFoliage_Light');

  return {
    group,
    ledMeshes,
    tracks: {
      sheer: sheerTrack.group,
      blackout: blackoutTrack.group,
      floor: floorTrackGroup,
      runners: {
        sheer: sheerTrack.runners,
        blackout: blackoutTrack.runners,
      },
    },
  };
}
