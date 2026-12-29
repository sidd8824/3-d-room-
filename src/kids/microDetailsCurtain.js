import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WINDOW } from './layout.js';

// Verified Villa 512 Kids Suite north-wall drapery coordinates (metres):
//   WINDOW = { left: 0.779, right: 3.308 } on Z=0 wall (height 0..3.15)
//   Pelmet interior return cheeks sit at X=0.442 (left) and X=3.638 (right)
//   Blackout track (windowDetail.js): zCenter=0.175, trackTopY=3.176, botY=3.154
//   Outer blackout drapes hug X≈0.55..1.10 (left) and X≈2.95..3.52 (right), Z≈0.14..0.28
//   North wall skirting sits proud from Z=0..0.016 up to Y=0.092
const WALL_SKIRT_Z = 0.016;
const TRACK_Y = 3.165;
const TRACK_Z = 0.175;
const TRACK_SPAN_X0 = 0.48;
const TRACK_SPAN_X1 = 3.60;
const PELMET_INNER_LEFT_X = 0.442;
const PELMET_INNER_RIGHT_X = 3.638;

const TIEBACK_POSITIONS = [
  { side: -1, x: 0.62, y: 1.18, z: 0.015 },
  { side: +1, x: 3.48, y: 1.18, z: 0.015 },
];

const RETURN_CLEAT_POSITIONS = [
  { side: -1, x: 0.56, y: 0.08, z: 0.15 },
  { side: +1, x: 3.54, y: 0.08, z: 0.15 },
];

/**
 * Normalizes a BufferGeometry for safe mergeGeometries batching:
 * converts to non-indexed, applies an optional world matrix, and retains
 * strictly position/normal/uv attributes.
 */
function prepForMerge(rawGeo, matrix = null) {
  const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
  if (matrix) g.applyMatrix4(matrix);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const count = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      g.deleteAttribute(key);
    }
  }
  return g;
}

/**
 * Creates a clean material-keyed geometry accumulator that merges each
 * material bucket into a single draw call at the end.
 */
function createBatcher() {
  const buckets = new Map();
  const tempMat = new THREE.Matrix4();
  const tempQuat = new THREE.Quaternion();
  const tempScale = new THREE.Vector3(1, 1, 1);
  const tempPos = new THREE.Vector3();
  const tempEuler = new THREE.Euler();

  function add(bucketName, rawGeo, opts = null) {
    let list = buckets.get(bucketName);
    if (!list) {
      list = [];
      buckets.set(bucketName, list);
    }
    let matrix = null;
    if (opts) {
      tempPos.set(opts.x ?? 0, opts.y ?? 0, opts.z ?? 0);
      tempEuler.set(opts.rx ?? 0, opts.ry ?? 0, opts.rz ?? 0, 'YXZ');
      tempQuat.setFromEuler(tempEuler);
      const s = opts.scale;
      if (typeof s === 'number') {
        tempScale.set(s, s, s);
      } else if (s) {
        tempScale.set(s[0], s[1], s[2]);
      } else {
        tempScale.set(1, 1, 1);
      }
      tempMat.compose(tempPos, tempQuat, tempScale);
      matrix = tempMat;
    }
    list.push(prepForMerge(rawGeo, matrix));
  }

  function flush(group, materialMap) {
    for (const [bucketName, geos] of buckets.entries()) {
      if (!geos.length) continue;
      const mat = materialMap[bucketName];
      if (!mat) {
        for (const g of geos) g.dispose();
        continue;
      }
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!merged) continue;
      merged.computeBoundingSphere();
      merged.computeBoundingBox();

      const mesh = new THREE.Mesh(merged, mat);
      mesh.name = `CurtainMicro_${bucketName}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    buckets.clear();
  }

  return { add, flush };
}

/**
 * Builds the turned stepped wall rosette profile (LatheGeometry oriented along +Z).
 * Rear base meets Z = -0.015 (world Z = 0.000, flush on north plaster wall) and
 * face steps outward around Z = +0.008 (world Z = 0.023).
 */
function createRosetteBrassGeo() {
  const pts = [
    new THREE.Vector2(0.0001, -0.010),
    new THREE.Vector2(0.0335, -0.010),
    new THREE.Vector2(0.0335, -0.003),
    new THREE.Vector2(0.0315, -0.0005), // crisp outer chamfer
    new THREE.Vector2(0.0295, 0.0005),  // first raised rim step
    new THREE.Vector2(0.0285, 0.0025),
    new THREE.Vector2(0.0225, 0.0028),  // concave architectural step land
    new THREE.Vector2(0.0200, 0.0042),  // inner stepped lip
    new THREE.Vector2(0.0185, 0.0072),
    new THREE.Vector2(0.0160, 0.0085),  // center collar bezel
    new THREE.Vector2(0.0110, 0.0090),
    new THREE.Vector2(0.0092, 0.0112),  // socket shoulder for offset arm
    new THREE.Vector2(0.0001, 0.0112),
  ];
  const geo = new THREE.LatheGeometry(pts, 40);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Slim dark-bronze shadow-gap wall backing ring seated flush against the north
 * wall (world Z = 0.000..0.006) behind the brushed champagne-brass rosette.
 */
function createRosetteEscutcheonGeo() {
  const pts = [
    new THREE.Vector2(0.0310, -0.015),
    new THREE.Vector2(0.0365, -0.015),
    new THREE.Vector2(0.0362, -0.0102),
    new THREE.Vector2(0.0342, -0.0092),
    new THREE.Vector2(0.0310, -0.0092),
  ];
  const geo = new THREE.LatheGeometry(pts, 40);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Turned chamfered magnetic disc face centered at local Z=0 (placed at the
 * front tip of the tieback offset arm, facing +Z).
 */
function createMagneticDiscGeo() {
  const pts = [
    new THREE.Vector2(0.0001, -0.010),
    new THREE.Vector2(0.0068, -0.010),
    new THREE.Vector2(0.0125, -0.0082), // smooth rear flare
    new THREE.Vector2(0.0238, -0.0042),
    new THREE.Vector2(0.0262, -0.0018), // crisp rear bevel
    new THREE.Vector2(0.0262, 0.0046),  // machined rim cylinder
    new THREE.Vector2(0.0234, 0.0076),  // chamfered front face lip
    new THREE.Vector2(0.0196, 0.0076),
    new THREE.Vector2(0.0188, 0.0062),  // recessed perimeter channel for dark ring
    new THREE.Vector2(0.0168, 0.0062),
    new THREE.Vector2(0.0162, 0.0070),  // subtle domed brushed center plate
    new THREE.Vector2(0.0080, 0.0078),
    new THREE.Vector2(0.0001, 0.0080),
  ];
  const geo = new THREE.LatheGeometry(pts, 40);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Turned dark-bronze end-cap finial profile oriented along local +X
 * (mirror via ry=Math.PI for the left track end).
 * Spans local x = [0..0.036] -> covers track end cleanly inside pelmet cheek.
 */
function createTrackFinialBronzeGeo() {
  const pts = [
    new THREE.Vector2(0.0001, 0.000),
    new THREE.Vector2(0.0198, 0.000),   // wraps over rail outer flange cleanly
    new THREE.Vector2(0.0198, 0.0085),
    new THREE.Vector2(0.0172, 0.0110),  // stepped shoulder taper
    new THREE.Vector2(0.0102, 0.0135),  // sleek turned waist neck
    new THREE.Vector2(0.0094, 0.0185),
    new THREE.Vector2(0.0156, 0.0218),  // flare into architectural drum finial
    new THREE.Vector2(0.0168, 0.0235),
    new THREE.Vector2(0.0168, 0.0315),
    new THREE.Vector2(0.0144, 0.0345),  // crisp chamfered face
    new THREE.Vector2(0.0001, 0.0352),
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.rotateZ(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * True tiny 3D S-hook glider carrier hanging from the bottom slot of the
 * blackout track (local Y = 0 sits at the glider eyelet center Y = 3.151).
 */
function createSHookGeo() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0000, 0.0005, -0.0036), // upper hook tip behind eyelet
    new THREE.Vector3(0.0000, 0.0038, -0.0018),
    new THREE.Vector3(0.0000, 0.0042, 0.0022),  // top loop arc over eyelet
    new THREE.Vector3(0.0000, -0.0002, 0.0034),
    new THREE.Vector3(0.0000, -0.0068, 0.0008), // diagonal S-waist
    new THREE.Vector3(0.0000, -0.0132, -0.0026),
    new THREE.Vector3(0.0000, -0.0196, -0.0036), // lower drape hook bend
    new THREE.Vector3(0.0000, -0.0234, -0.0006),
    new THREE.Vector3(0.0000, -0.0218, 0.0032),  // curled tip holding heading tape
    new THREE.Vector3(0.0000, -0.0182, 0.0038),
  ]);
  const geo = new THREE.TubeGeometry(curve, 18, 0.00095, 6, false);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted weighted vertical spool/dumbbell pin for the lower return cleat,
 * oriented along world +Y centered at local Y=0 (total height 72 mm).
 */
function createReturnCleatPinGeo() {
  const pts = [
    new THREE.Vector2(0.0001, -0.036),
    new THREE.Vector2(0.0110, -0.036),  // flat weighted base chamfer
    new THREE.Vector2(0.0148, -0.032),
    new THREE.Vector2(0.0150, -0.022),  // solid weighted lower barrel
    new THREE.Vector2(0.0124, -0.014),
    new THREE.Vector2(0.0086, -0.006),  // turned waist channel catching drape edge
    new THREE.Vector2(0.0086, 0.006),
    new THREE.Vector2(0.0122, 0.014),
    new THREE.Vector2(0.0138, 0.021),   // flared upper retainer collar
    new THREE.Vector2(0.0138, 0.029),
    new THREE.Vector2(0.0108, 0.0335),  // domed chamfered brass crown
    new THREE.Vector2(0.0045, 0.0355),
    new THREE.Vector2(0.0001, 0.0360),
  ];
  const geo = new THREE.LatheGeometry(pts, 32);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build couture drapery tailoring micro-details for the Villa 512 Kids Suite:
 *  1. Brushed champagne-brass magnetic tieback holdback medallions (north wall piers)
 *  2. Sleek dark-bronze track end-cap finials & hanging S-hook glider carriers
 *  3. Brushed-brass weighted return cleats (lower window jamb corners)
 *
 * All geometry is cleanly batched by material via mergeGeometries.
 *
 * @param {import('three').Object3D} _suite
 * @param {object} mats
 * @returns {{ group: THREE.Group }}
 */
export function buildMicroDetailsCurtain(_suite, mats = {}) {
  const group = new THREE.Group();
  group.name = 'CurtainMicroDetails';

  // Derive dedicated cloned materials so shared suite materials are never mutated
  const champagneBrassMat = mats.champagneChromeMat
    ? mats.champagneChromeMat.clone()
    : new THREE.MeshStandardMaterial({ color: 0xdcc296, metalness: 0.92, roughness: 0.24 });
  champagneBrassMat.name = 'MicroCurtain_ChampagneBrass';
  champagneBrassMat.color.setHex(0xdcc092);
  champagneBrassMat.metalness = 0.93;
  champagneBrassMat.roughness = 0.23;
  champagneBrassMat.envMapIntensity = 1.62;

  const satinBrassMat = mats.champagneChromeMat
    ? mats.champagneChromeMat.clone()
    : new THREE.MeshStandardMaterial({ color: 0xc2a16b, metalness: 0.88, roughness: 0.34 });
  satinBrassMat.name = 'MicroCurtain_SatinBrass';
  satinBrassMat.color.setHex(0xc4a46f);
  satinBrassMat.metalness = 0.88;
  satinBrassMat.roughness = 0.33;
  satinBrassMat.envMapIntensity = 1.42;

  const darkBronzeMat = mats.darkBronzeMat
    ? mats.darkBronzeMat.clone()
    : new THREE.MeshStandardMaterial({ color: 0x2c241d, metalness: 0.86, roughness: 0.27 });
  darkBronzeMat.name = 'MicroCurtain_DarkBronze';
  darkBronzeMat.color.setHex(0x2a221c);
  darkBronzeMat.metalness = 0.86;
  darkBronzeMat.roughness = 0.27;
  darkBronzeMat.envMapIntensity = 1.38;

  const batcher = createBatcher();
  const tempGeos = [];
  const track = (g) => {
    tempGeos.push(g);
    return g;
  };

  // Sanity guard referencing WINDOW constants
  const windowCenterX = (WINDOW.left + WINDOW.right) * 0.5;

  // ===========================================================================
  // 1. BRUSHED CHAMPAGNE-BRASS MAGNETIC TIEBACK HOLDBACK MEDALLIONS
  //    Left pier:  X = 0.62, Y = 1.18, Z = 0.015 (facing +Z)
  //    Right pier: X = 3.48, Y = 1.18, Z = 0.015 (facing +Z)
  // ===========================================================================
  const rosetteBrassGeo = track(createRosetteBrassGeo());
  const rosetteEscutcheonGeo = track(createRosetteEscutcheonGeo());
  const armLen = 0.114; // extends rosette shoulder (Z≈0.024) cleanly to disc face (Z≈0.138)
  const armGeo = track(new THREE.CylinderGeometry(0.0062, 0.0066, armLen, 20));
  armGeo.rotateX(Math.PI / 2);
  const armCollarGeo = track(new THREE.CylinderGeometry(0.0088, 0.0088, 0.0065, 22));
  armCollarGeo.rotateX(Math.PI / 2);
  const discGeo = track(createMagneticDiscGeo());
  const discShadowRingGeo = track(new THREE.TorusGeometry(0.0178, 0.0011, 10, 32));
  const discCenterDotGeo = track(new THREE.CylinderGeometry(0.0022, 0.0022, 0.0012, 14));
  discCenterDotGeo.rotateX(Math.PI / 2);
  const screwGeo = track(new THREE.CylinderGeometry(0.0024, 0.0019, 0.0022, 12));
  screwGeo.rotateX(Math.PI / 2);

  for (const tb of TIEBACK_POSITIONS) {
    const { x, y, z } = tb;
    // Wall backing escutcheon (flush with Z=0 north wall) + stepped brass rosette
    batcher.add('darkBronze', rosetteEscutcheonGeo, { x, y, z });
    batcher.add('champagneBrass', rosetteBrassGeo, { x, y, z });

    // Dual countersunk brass fasteners flanking the outer rosette step
    for (const dx of [-0.0256, 0.0256]) {
      batcher.add('satinBrass', screwGeo, { x: x + dx, y, z: z + 0.0028 });
    }

    // Slim cylindrical offset arm + rear & front turned collar rings
    const armStartZ = z + 0.008;
    const armCenterZ = armStartZ + armLen * 0.5;
    batcher.add('champagneBrass', armGeo, { x, y, z: armCenterZ });
    batcher.add('satinBrass', armCollarGeo, { x, y, z: armStartZ + 0.0055 });
    batcher.add('satinBrass', armCollarGeo, { x, y, z: armStartZ + armLen - 0.012 });

    // Chamfered magnetic disc face at front tip (Z ≈ 0.137..0.145)
    const discZ = armStartZ + armLen;
    batcher.add('champagneBrass', discGeo, { x, y, z: discZ });
    batcher.add('darkBronze', discShadowRingGeo, { x, y, z: discZ + 0.0068 });
    batcher.add('satinBrass', discCenterDotGeo, { x, y, z: discZ + 0.0078 });
  }

  // ===========================================================================
  // 2. SLEEK DARK-BRONZE CURTAIN TRACK END-CAP FINIALS & S-HOOK GLIDER CARRIERS
  //    Aligned cleanly on blackout track line: Y = 3.165, Z = 0.175
  //    Carriers span X = 0.48..3.60, spaced ~9 cm apart
  // ===========================================================================
  const finialGeo = track(createTrackFinialBronzeGeo());
  const finialRingGeo = track(new THREE.TorusGeometry(0.0168, 0.0014, 10, 28));
  finialRingGeo.rotateY(Math.PI / 2);
  const finialCapInsetGeo = track(new THREE.CylinderGeometry(0.0086, 0.0086, 0.002, 20));
  finialCapInsetGeo.rotateZ(Math.PI / 2);

  // Left end finial: sits from X=0.480 outward to X=0.445 (3 mm clear of pelmet cheek at 0.442)
  const leftFinialAnchorX = Math.max(PELMET_INNER_LEFT_X + 0.038, TRACK_SPAN_X0);
  batcher.add('darkBronze', finialGeo, { x: leftFinialAnchorX, y: TRACK_Y, z: TRACK_Z, ry: Math.PI });
  batcher.add('champagneBrass', finialRingGeo, { x: leftFinialAnchorX - 0.0245, y: TRACK_Y, z: TRACK_Z });
  batcher.add('champagneBrass', finialCapInsetGeo, { x: leftFinialAnchorX - 0.0348, y: TRACK_Y, z: TRACK_Z });

  // Right end finial: sits from X=3.600 outward to X=3.635 (3 mm clear of pelmet cheek at 3.638)
  const rightFinialAnchorX = Math.min(PELMET_INNER_RIGHT_X - 0.038, TRACK_SPAN_X1);
  batcher.add('darkBronze', finialGeo, { x: rightFinialAnchorX, y: TRACK_Y, z: TRACK_Z, ry: 0 });
  batcher.add('champagneBrass', finialRingGeo, { x: rightFinialAnchorX + 0.0245, y: TRACK_Y, z: TRACK_Z });
  batcher.add('champagneBrass', finialCapInsetGeo, { x: rightFinialAnchorX + 0.0348, y: TRACK_Y, z: TRACK_Z });

  // Tiny hanging S-hook glider carriers spaced ~9 cm apart across X = 0.48..3.60
  const carrierCount = Math.round((TRACK_SPAN_X1 - TRACK_SPAN_X0) / 0.09) + 1; // 36 carriers (~8.9 cm spacing)
  const gliderBodyGeo = track(new RoundedBoxGeometry(0.0082, 0.0078, 0.0076, 1, 0.0014));
  const gliderWheelGeo = track(new THREE.CylinderGeometry(0.0028, 0.0028, 0.0094, 10));
  gliderWheelGeo.rotateX(Math.PI / 2);
  const gliderStemGeo = track(new THREE.CylinderGeometry(0.0013, 0.0013, 0.0095, 8));
  const gliderEyeGeo = track(new THREE.TorusGeometry(0.0034, 0.00095, 6, 12));
  gliderEyeGeo.rotateY(Math.PI / 2);
  const sHookGeo = track(createSHookGeo());

  for (let i = 0; i < carrierCount; i++) {
    const t = i / (carrierCount - 1);
    const cx = THREE.MathUtils.lerp(TRACK_SPAN_X0, TRACK_SPAN_X1, t);
    // Subtle natural sway toward the center seam side, strongest near stacks
    const sideBias = cx < windowCenterX ? 1 : -1;
    const microRoll = Math.sin(i * 1.7) * 0.035 + sideBias * 0.015;

    // Carrier saddle & tiny axle wheel tucked right inside the track C-channel
    batcher.add('darkBronze', gliderBodyGeo, { x: cx, y: TRACK_Y - 0.003, z: TRACK_Z });
    batcher.add('satinBrass', gliderWheelGeo, { x: cx, y: TRACK_Y - 0.0012, z: TRACK_Z });
    // Slim stem + eyelet just below the rail lip (rail botY ≈ 3.154)
    batcher.add('darkBronze', gliderStemGeo, { x: cx, y: TRACK_Y - 0.0098, z: TRACK_Z });
    batcher.add('champagneBrass', gliderEyeGeo, { x: cx, y: TRACK_Y - 0.0145, z: TRACK_Z });
    // Tiny hanging 3D S-hook catching the curtain heading line
    batcher.add('darkBronze', sHookGeo, {
      x: cx,
      y: TRACK_Y - 0.0148,
      z: TRACK_Z,
      rz: microRoll,
      ry: (i % 2 === 0 ? 1 : -1) * 0.08,
    });
  }

  // ===========================================================================
  // 3. BRUSHED-BRASS WEIGHTED RETURN CLEATS
  //    Lower window jamb corners: X = 0.56 & X = 3.54, Y = 0.08, Z = 0.15
  //    Flush rear mounting plate sits against north-wall skirting at Z = 0.016
  // ===========================================================================
  const cleatPlateGeo = track(new RoundedBoxGeometry(0.028, 0.056, 0.008, 2, 0.0018));
  const cleatStemLen = 0.15 - WALL_SKIRT_Z - 0.004;
  const cleatStemGeo = track(new RoundedBoxGeometry(0.010, 0.011, cleatStemLen, 2, 0.0016));
  const cleatCollarGeo = track(new THREE.CylinderGeometry(0.0092, 0.0092, 0.006, 20));
  cleatCollarGeo.rotateX(Math.PI / 2);
  const cleatPinGeo = track(createReturnCleatPinGeo());
  const cleatWaistRingGeo = track(new THREE.TorusGeometry(0.0089, 0.0012, 8, 24));
  cleatWaistRingGeo.rotateX(Math.PI / 2);
  const cleatKeeperGeo = track(new RoundedBoxGeometry(0.024, 0.009, 0.008, 2, 0.0016));
  const cleatKeeperTipGeo = track(new THREE.CylinderGeometry(0.0062, 0.0062, 0.014, 16));
  const cleatScrewGeo = track(new THREE.CylinderGeometry(0.0022, 0.0017, 0.002, 12));
  cleatScrewGeo.rotateX(Math.PI / 2);

  for (const rc of RETURN_CLEAT_POSITIONS) {
    const { side, x, y, z } = rc;
    // Wall backplate flush with skirting face (slightly overlapping Z=0.014..0.022)
    batcher.add('champagneBrass', cleatPlateGeo, { x, y, z: WALL_SKIRT_Z + 0.002 });
    // Dual dark-bronze countersunk anchor screws
    batcher.add('darkBronze', cleatScrewGeo, { x, y: y + 0.0185, z: WALL_SKIRT_Z + 0.0056 });
    batcher.add('darkBronze', cleatScrewGeo, { x, y: y - 0.0185, z: WALL_SKIRT_Z + 0.0056 });

    // Slim horizontal offset bar anchoring the weighted return cleat to the wall
    batcher.add('champagneBrass', cleatStemGeo, {
      x,
      y,
      z: WALL_SKIRT_Z + 0.004 + cleatStemLen * 0.5,
    });
    batcher.add('satinBrass', cleatCollarGeo, { x, y, z: WALL_SKIRT_Z + 0.009 });
    batcher.add('satinBrass', cleatCollarGeo, { x, y, z: z - 0.014 });

    // Weighted turned spool pin at (x, y=0.08, z=0.15)
    batcher.add('champagneBrass', cleatPinGeo, { x, y, z });
    batcher.add('darkBronze', cleatWaistRingGeo, { x, y, z });

    // Outer-edge return keeper arm hugging blackout hem flush toward the wall pier
    const keeperX = x + side * 0.018;
    batcher.add('champagneBrass', cleatKeeperGeo, { x: keeperX, y, z });
    batcher.add('satinBrass', cleatKeeperTipGeo, { x: x + side * 0.028, y, z });
  }

  // Merge all batches by material -> 3 draw calls total
  batcher.flush(group, {
    champagneBrass: champagneBrassMat,
    satinBrass: satinBrassMat,
    darkBronze: darkBronzeMat,
  });

  // Dispose temporary source templates
  for (const g of tempGeos) g.dispose();

  return { group };
}
