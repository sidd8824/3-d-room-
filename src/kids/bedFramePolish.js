import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { BED, RUG, SUITE_W } from './layout.js';

// Verified world bounds of Bed_Plinth & Bed_Headboard after dressFurniture() + fitBed():
//   Bed_Plinth:    X [2.413, 4.331], Y [0.000, 0.341], Z [1.585, 3.297]
//                  Bottom undercut tapers inward from 18mm inset at Y=0.060
//                  to 52mm at Y=0.036, 66mm at Y=0.030, and 85mm at Y=0.018.
//                  Foot corners follow a smooth quarter-ellipse (Rx ≈ 0.250, Rz ≈ 0.254).
//   Bed_Headboard: X [4.119, 4.336], Y [0.293, 1.220], Z [1.594, 3.288] (main shoulder Y<=1.075)
//   Feature wall marble face: X = SUITE_W - 0.024 = 4.421
//   Rug top surface: Y = 0.014, X [1.482, 3.257], Z [1.152, 3.717]
const RUG_TOP_Y = 0.014;
const WALL_MARBLE_X = SUITE_W - 0.024;
const CORNER_RX = 0.250;
const CORNER_RZ = 0.254;
const CORNER_SEGS = 24;

/**
 * Generates an ordered polyline tracing the open U-shaped perimeter
 * (north edge -> rounded foot-north corner -> foot edge -> rounded foot-south corner -> south edge)
 * in world (x, z), inset inward from BED outer edges by `inset` metres.
 */
function buildUPathPoints(inset, backX = BED.maxX - 0.004) {
  const minX = BED.minX + inset;
  const minZ = BED.minZ + inset;
  const maxZ = BED.maxZ - inset;
  const rx = Math.max(0.02, CORNER_RX - inset);
  const rz = Math.max(0.02, CORNER_RZ - inset);

  const pts = [];
  // North edge: head (backX) -> foot-north arc start
  pts.push([backX, minZ]);

  // Foot-north quarter-ellipse corner: center (minX + rx, minZ + rz), angle -PI/2 -> PI (via -PI)
  const cxN = minX + rx;
  const czN = minZ + rz;
  for (let i = 0; i <= CORNER_SEGS; i++) {
    const a = -Math.PI * 0.5 - (Math.PI * 0.5 * i) / CORNER_SEGS;
    pts.push([cxN + Math.cos(a) * rx, czN + Math.sin(a) * rz]);
  }

  // Foot-south quarter-ellipse corner: center (minX + rx, maxZ - rz), angle PI -> PI/2
  const cxS = minX + rx;
  const czS = maxZ - rz;
  for (let i = 0; i <= CORNER_SEGS; i++) {
    const a = Math.PI - (Math.PI * 0.5 * i) / CORNER_SEGS;
    pts.push([cxS + Math.cos(a) * rx, czS + Math.sin(a) * rz]);
  }

  // South edge: foot-south arc end -> head (backX)
  pts.push([backX, maxZ]);
  return pts;
}

/**
 * Builds a closed U-shaped vertical ribbon/band geometry in world space
 * spanning Y in [y0, y1] between `outerInset` and `innerInset` with clean
 * flat top/bottom/end caps and crisp outward normals.
 * Optional `bevel` adds a delicate chamfer along the outer top edge.
 */
function buildUStripGeometry(outerInset, innerInset, y0, y1, bevel = 0, backX = BED.maxX - 0.004) {
  const outer = buildUPathPoints(outerInset, backX);
  const inner = buildUPathPoints(innerInset, backX);

  const positions = [];
  const uvs = [];
  const pushQuad = (a, b, c, d, u0 = 0, v0 = 0, u1 = 1, v1 = 1) => {
    positions.push(
      a[0], a[1], a[2],
      b[0], b[1], b[2],
      c[0], c[1], c[2],
      a[0], a[1], a[2],
      c[0], c[1], c[2],
      d[0], d[1], d[2],
    );
    uvs.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  };

  // Compute cumulative arc length along outer curve for clean metallic brushed UVs
  const arc = [0];
  for (let i = 1; i < outer.length; i++) {
    arc.push(arc[i - 1] + Math.hypot(outer[i][0] - outer[i - 1][0], outer[i][1] - outer[i - 1][1]));
  }
  const h = y1 - y0;
  const hasBevel = bevel > 0.0002 && bevel < h * 0.45 && bevel < (innerInset - outerInset) * 0.45;
  const outerTop = hasBevel ? buildUPathPoints(outerInset + bevel, backX) : outer;
  const yBevel = hasBevel ? y1 - bevel : y1;

  for (let i = 0; i < outer.length - 1; i++) {
    const u0 = arc[i];
    const u1 = arc[i + 1];

    const o0 = outer[i];
    const o1 = outer[i + 1];
    const ot0 = outerTop[i];
    const ot1 = outerTop[i + 1];
    const n0 = inner[i];
    const n1 = inner[i + 1];

    // Outer face (normal points outward from bed; outer runs CCW in (x, -z), so check order)
    pushQuad(
      [o0[0], y0, o0[1]],
      [o1[0], y0, o1[1]],
      [o1[0], yBevel, o1[1]],
      [o0[0], yBevel, o0[1]],
      u0, 0, u1, yBevel - y0,
    );

    // Optional delicate outer top chamfer bevel
    if (hasBevel) {
      pushQuad(
        [o0[0], yBevel, o0[1]],
        [o1[0], yBevel, o1[1]],
        [ot1[0], y1, ot1[1]],
        [ot0[0], y1, ot0[1]],
        u0, 0, u1, bevel,
      );
    }

    // Top face
    pushQuad(
      [ot0[0], y1, ot0[1]],
      [ot1[0], y1, ot1[1]],
      [n1[0], y1, n1[1]],
      [n0[0], y1, n0[1]],
      u0, 0, u1, innerInset - outerInset,
    );

    // Inner face (normal points inward toward bed center)
    pushQuad(
      [n1[0], y0, n1[1]],
      [n0[0], y0, n0[1]],
      [n0[0], y1, n0[1]],
      [n1[0], y1, n1[1]],
      u1, 0, u0, h,
    );

    // Bottom face
    pushQuad(
      [o1[0], y0, o1[1]],
      [o0[0], y0, o0[1]],
      [n0[0], y0, n0[1]],
      [n1[0], y0, n1[1]],
      u1, 0, u0, innerInset - outerInset,
    );
  }

  // North rear end cap (i = 0)
  {
    const o = outer[0];
    const ot = outerTop[0];
    const n = inner[0];
    pushQuad(
      [n[0], y0, n[1]],
      [o[0], y0, o[1]],
      [o[0], yBevel, o[1]],
      [n[0], yBevel, n[1]],
    );
    if (hasBevel) {
      pushQuad(
        [n[0], yBevel, n[1]],
        [o[0], yBevel, o[1]],
        [ot[0], y1, ot[1]],
        [n[0], y1, n[1]],
      );
    }
  }

  // South rear end cap (last index)
  {
    const last = outer.length - 1;
    const o = outer[last];
    const ot = outerTop[last];
    const n = inner[last];
    pushQuad(
      [o[0], y0, o[1]],
      [n[0], y0, n[1]],
      [n[0], yBevel, n[1]],
      [o[0], yBevel, o[1]],
    );
    if (hasBevel) {
      pushQuad(
        [o[0], yBevel, o[1]],
        [n[0], yBevel, n[1]],
        [n[0], y1, n[1]],
        [ot[0], y1, ot[1]],
      );
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Generates a high-resolution soft rounded-rectangle SDF ambient contact shadow
 * texture matching the bed's rounded foot corners and squared wall-meeting back.
 */
function createBedContactShadowTexture(bounds, marginFoot, marginSide, marginBack) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const data = img.data;

  const spanX = bounds.maxX - bounds.minX;
  const spanZ = bounds.maxZ - bounds.minZ;

  // Inner bed plinth body box in world space (slightly inset to match rounded lower skirt)
  const bxMin = BED.minX + 0.032;
  const bxMax = BED.maxX + 0.04;
  const bzMin = BED.minZ + 0.032;
  const bzMax = BED.maxZ - 0.032;
  const rx = CORNER_RX - 0.032;
  const rz = CORNER_RZ - 0.032;

  // Rich warm dark-taupe AO tone (matches oak floor & slate-taupe rug without muddy black)
  const rCol = 42;
  const gCol = 33;
  const bCol = 25;

  const smooth = (edge0, edge1, x) => {
    const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  };

  for (let py = 0; py < size; py++) {
    // Canvas y=0 corresponds to UV v=1 (world minZ when plane rotated -PI/2 around X)
    const v = 1 - (py + 0.5) / size;
    const wz = bounds.maxZ - v * spanZ;

    for (let px = 0; px < size; px++) {
      const u = (px + 0.5) / size;
      const wx = bounds.minX + u * spanX;

      // Signed distance to the rounded-foot / squared-back bed footprint
      let sdf;
      if (wx < bxMin + rx && (wz < bzMin + rz || wz > bzMax - rz)) {
        const cx = bxMin + rx;
        const cz = wz < bzMin + rz ? bzMin + rz : bzMax - rz;
        // Scale elliptical radius softly into approximate Euclidean metres
        const dx = (wx - cx) / rx;
        const dz = (wz - cz) / rz;
        const norm = Math.hypot(dx, dz);
        const avgR = 0.5 * (rx + rz);
        sdf = (norm - 1) * avgR;
      } else {
        const dx = Math.max(bxMin - wx, wx - bxMax);
        const dz = Math.max(bzMin - wz, wz - bzMax);
        const out = Math.hypot(Math.max(dx, 0), Math.max(dz, 0));
        const inside = Math.min(Math.max(dx, dz), 0);
        sdf = out + inside;
      }

      // Dual-stage ambient contact shadow:
      //   1. Tight rich contact occlusion directly under the plinth & recessed lip
      //   2. Broad feathered floating-bed penumbra across marginFoot / marginSide
      const tight = 1 - smooth(-0.045, 0.055, sdf);
      const soft = 1 - smooth(-0.02, Math.max(marginFoot, marginSide) * 0.92, sdf);

      // Gentle radial falloff to guarantee strict 0 alpha at outer canvas edges
      const edgeFade =
        smooth(0, marginFoot * 0.25, wx - bounds.minX) *
        smooth(0, marginSide * 0.25, wz - bounds.minZ) *
        smooth(0, marginSide * 0.25, bounds.maxZ - wz);
      const backFade = marginBack > 0.005 ? 1 - 0.15 * smooth(bxMax - 0.02, bounds.maxX, wx) : 1;

      const alpha = THREE.MathUtils.clamp((0.40 * tight + 0.24 * soft) * edgeFade * backFade, 0, 0.62);

      const idx = (py * size + px) * 4;
      data[idx] = rCol;
      data[idx + 1] = gCol;
      data[idx + 2] = bCol;
      data[idx + 3] = Math.round(alpha * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Adds luxury Minotti-grade floating plinth detailing, concealed 2700K under-bed
 * perimeter LED cove illumination, photographic dark-taupe contact AO skirts,
 * and brushed champagne-brass headboard shoulder shadow reveals.
 *
 * @param {THREE.Object3D} suite
 * @param {object} mats - Material dictionary from createKidsMaterials()
 * @returns {{ group: THREE.Group, ledMeshes: THREE.Mesh[], lights: THREE.PointLight[] }}
 */
export function buildBedFramePolish(suite, mats) {
  const group = new THREE.Group();
  group.name = 'BedFramePolish';
  if (suite) suite.add(group);

  const ledMeshes = [];
  const lights = [];

  // Cloned architectural metal finishes (never mutate shared materials)
  const champagneBrassMat = (mats?.champagneChromeMat
    ? mats.champagneChromeMat.clone()
    : new THREE.MeshStandardMaterial({ color: 0xdcc296, metalness: 0.92, roughness: 0.24 }));
  champagneBrassMat.color.setHex(0xdfc69a);
  champagneBrassMat.metalness = 0.94;
  champagneBrassMat.roughness = 0.20;
  champagneBrassMat.envMapIntensity = 1.72;

  const darkBronzeMat = (mats?.darkBronzeMat
    ? mats.darkBronzeMat.clone()
    : new THREE.MeshStandardMaterial({ color: 0x2c231c, metalness: 0.80, roughness: 0.34 }));
  darkBronzeMat.color.setHex(0x282019);
  darkBronzeMat.metalness = 0.82;
  darkBronzeMat.roughness = 0.32;
  darkBronzeMat.envMapIntensity = 1.05;

  // Share mats.warmLedMat so scene lighting moods (Day/Golden/Evening/Night) sync automatically.
  const ledMat = mats?.warmLedMat || new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.4, 1.72, 0.88),
    side: THREE.DoubleSide,
  });

  // -------------------------------------------------------------------------
  // 1. RECESSED BRUSHED CHAMPAGNE-BRONZE FLOATING PLINTH BASE SHADOW TRIM
  //    Y = 0.000..0.022, inset 45mm under outer bed edges along foot (minX),
  //    north (minZ), and south (maxZ), curving smoothly at both foot corners.
  // -------------------------------------------------------------------------
  const plinthTrimGeo = buildUStripGeometry(0.045, 0.057, 0.000, 0.022, 0.0018);
  const plinthTrimMesh = new THREE.Mesh(plinthTrimGeo, champagneBrassMat);
  plinthTrimMesh.name = 'BedPolish_PlinthBronzeTrim';
  plinthTrimMesh.castShadow = false;
  plinthTrimMesh.receiveShadow = true;
  group.add(plinthTrimMesh);

  // Recessed dark-bronze backing reveal channel tucked right behind the brass trim
  const backingGeo = buildUStripGeometry(0.057, 0.072, 0.000, 0.027, 0.001);
  const backingMesh = new THREE.Mesh(backingGeo, darkBronzeMat);
  backingMesh.name = 'BedPolish_PlinthShadowGasket';
  backingMesh.castShadow = false;
  backingMesh.receiveShadow = true;
  group.add(backingMesh);

  // -------------------------------------------------------------------------
  // 2. CONCEALED WARM 2700K UNDER-BED FLOATING LED PERIMETER COVE RIBBON
  //    Tucked beneath the recessed plinth lip (centered at Y = 0.024, inset ~49mm)
  //    + 2 ultra-soft warm floor-wash PointLights beneath the bed sides.
  // -------------------------------------------------------------------------
  const ledGeo = buildUStripGeometry(0.0485, 0.0565, 0.0222, 0.0262, 0);
  const ledRibbon = new THREE.Mesh(ledGeo, ledMat);
  ledRibbon.name = 'BedPolish_UnderBedLED';
  ledRibbon.castShadow = false;
  ledRibbon.receiveShadow = false;
  group.add(ledRibbon);
  ledMeshes.push(ledRibbon);

  // Ultra-soft warm 2700K floor-wash point lights placed just outside the lower
  // plinth overhang so both the oak floor and slate-taupe rug edge receive
  // smooth boutique-hotel floating warmth without clipping the plinth body.
  const washPositions = [
    { name: 'BedPolish_FloorWash_North', x: 3.16, y: 0.065, z: BED.minZ - 0.028 },
    { name: 'BedPolish_FloorWash_South', x: 3.16, y: 0.065, z: BED.maxZ + 0.028 },
  ];
  for (const cfg of washPositions) {
    const pt = new THREE.PointLight(0xffc878, 0.22, 2.1, 2);
    pt.name = cfg.name;
    pt.position.set(cfg.x, cfg.y, cfg.z);
    pt.castShadow = false;
    pt.userData = { baseIntensity: 0.22, circuit: 'bed' };
    group.add(pt);
    lights.push(pt);
  }

  // -------------------------------------------------------------------------
  // 3. SOFT GROUNDED DARK-TAUPE AMBIENT CONTACT SHADOW SKIRT
  //    Primary skirt at Y = 0.0025 over the oak floor + seamless matched rug-top
  //    layer at Y = 0.0155 cropped strictly to RUG.maxX so the foot resting on
  //    the rug has identical crisp contact AO with zero seam or double-darkening.
  // -------------------------------------------------------------------------
  const marginFoot = 0.26;
  const marginSide = 0.25;
  const marginBack = 0.04;
  const skirtBounds = {
    minX: BED.minX - marginFoot,
    maxX: BED.maxX + marginBack,
    minZ: BED.minZ - marginSide,
    maxZ: BED.maxZ + marginSide,
  };
  const skirtW = skirtBounds.maxX - skirtBounds.minX;
  const skirtD = skirtBounds.maxZ - skirtBounds.minZ;
  const shadowTex = createBedContactShadowTexture(skirtBounds, marginFoot, marginSide, marginBack);

  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });

  // Floor-level contact shadow skirt (Y = 0.0025)
  const floorShadowGeo = new THREE.PlaneGeometry(skirtW, skirtD);
  floorShadowGeo.rotateX(-Math.PI * 0.5);
  const floorShadow = new THREE.Mesh(floorShadowGeo, shadowMat);
  floorShadow.name = 'BedPolish_ContactShadow_Floor';
  floorShadow.position.set(
    (skirtBounds.minX + skirtBounds.maxX) * 0.5,
    0.0025,
    (skirtBounds.minZ + skirtBounds.maxZ) * 0.5,
  );
  floorShadow.renderOrder = 1;
  group.add(floorShadow);

  // Seamless rug-top contact shadow overlay (Y = RUG_TOP_Y + 0.0015 = 0.0155)
  if (RUG.maxX > skirtBounds.minX && RUG.maxX < skirtBounds.maxX) {
    const rugShadowW = RUG.maxX - skirtBounds.minX;
    const uSplit = rugShadowW / skirtW;
    const rugShadowGeo = new THREE.PlaneGeometry(rugShadowW, skirtD);
    rugShadowGeo.rotateX(-Math.PI * 0.5);
    const uvAttr = rugShadowGeo.attributes.uv;
    for (let i = 0; i < uvAttr.count; i++) {
      uvAttr.setX(i, uvAttr.getX(i) * uSplit);
    }
    uvAttr.needsUpdate = true;

    const rugShadow = new THREE.Mesh(rugShadowGeo, shadowMat);
    rugShadow.name = 'BedPolish_ContactShadow_Rug';
    rugShadow.position.set(
      skirtBounds.minX + rugShadowW * 0.5,
      RUG_TOP_Y + 0.0015,
      (skirtBounds.minZ + skirtBounds.maxZ) * 0.5,
    );
    rugShadow.renderOrder = 2;
    group.add(rugShadow);
  }

  // -------------------------------------------------------------------------
  // 4. BRUSHED CHAMPAGNE-BRASS VERTICAL HEADBOARD CORNER SHOULDER ACCENTS
  //    Slender shadow-reveal blades wrapping both north & south headboard
  //    shoulders where the headboard meets the right feature wall (X ≈ 4.421).
  // -------------------------------------------------------------------------
  const shoulderBackX = WALL_MARBLE_X + 0.001; // tuck cleanly into feature wall face
  const bladeFrontX = BED.maxX - 0.008;        // X ≈ 4.322, meeting headboard rear edge
  const bladeW = shoulderBackX - bladeFrontX;
  const bladeCX = (shoulderBackX + bladeFrontX) * 0.5;
  const bladeY0 = 0.022;                       // seats cleanly on plinth trim top plane
  const bladeY1 = 1.108;                       // terminates neatly inside headboard top curve
  const bladeH = bladeY1 - bladeY0;
  const bladeCY = (bladeY0 + bladeY1) * 0.5;

  const bladeGeo = new RoundedBoxGeometry(bladeW, bladeH, 0.0055, 2, 0.0014);
  const gasketGeo = new RoundedBoxGeometry(bladeW - 0.006, bladeH + 0.006, 0.004, 1, 0.0008);
  const beadGeo = new RoundedBoxGeometry(0.036, 0.78, 0.0042, 2, 0.0016);
  const capGeo = new RoundedBoxGeometry(0.036, 0.0045, 0.009, 2, 0.0016);

  const sides = [
    { label: 'North', sign: -1, edgeZ: BED.minZ },
    { label: 'South', sign: 1, edgeZ: BED.maxZ },
  ];

  for (const s of sides) {
    // Primary vertical brushed champagne-brass wall-reveal blade
    const blade = new THREE.Mesh(bladeGeo, champagneBrassMat);
    blade.name = `BedPolish_HeadboardReveal_${s.label}`;
    blade.position.set(bladeCX, bladeCY, s.edgeZ - s.sign * 0.0005);
    blade.castShadow = false;
    blade.receiveShadow = true;
    group.add(blade);

    // Whisper-thin dark-bronze recessed shadow groove tucked behind the brass blade
    const gasket = new THREE.Mesh(gasketGeo, darkBronzeMat);
    gasket.name = `BedPolish_HeadboardGasket_${s.label}`;
    gasket.position.set(bladeCX + 0.004, bladeCY + 0.002, s.edgeZ - s.sign * 0.0052);
    gasket.castShadow = false;
    gasket.receiveShadow = true;
    group.add(gasket);

    // Forward-wrapping brushed champagne-brass corner shoulder bead (Y = 0.300..1.080)
    const bead = new THREE.Mesh(beadGeo, champagneBrassMat);
    bead.name = `BedPolish_HeadboardShoulderBead_${s.label}`;
    bead.position.set(BED.maxX - 0.015, 0.690, s.edgeZ + s.sign * 0.0008);
    bead.castShadow = false;
    bead.receiveShadow = true;
    group.add(bead);

    // Delicate top return cap sealing the shoulder bead into the headboard rail curve
    const cap = new THREE.Mesh(capGeo, champagneBrassMat);
    cap.name = `BedPolish_HeadboardShoulderCap_${s.label}`;
    cap.position.set(BED.maxX - 0.015, 1.080, s.edgeZ - s.sign * 0.0018);
    cap.castShadow = false;
    cap.receiveShadow = true;
    group.add(cap);
  }

  return { group, ledMeshes, lights };
}
