import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SUITE_W, SUITE_D } from './layout.js';

// Exact bulkhead soffit elevations derived from kids-ceiling.glb after refineCeiling().
// ceilingDetail.js flattens the legacy alcove ceiling bay to Y = 3.160 across the entire suite.
const SOFFIT_NORTH_Y = 3.160;
const SOFFIT_SOUTH_Y = 3.160;
const STEP_Z = 4.451;

const soffitY = (z) => (z <= STEP_Z ? SOFFIT_NORTH_Y : SOFFIT_SOUTH_Y);

// 8 trimless architectural anti-glare downlights verified clear of the kidney vault
// cutout, curtain pelmet (Z <= 0.395), and bulkhead step line (Z = 4.451).
const DOWNLIGHT_COORDS = [
  // Media wall grazing trio (marble & fluted walnut)
  { x: 0.62, z: 1.55, label: 'MediaNorth' },
  { x: 0.62, z: 2.44, label: 'MediaCenter' },
  { x: 0.62, z: 3.33, label: 'MediaSouth' },
  // Wardrobe aisle wash pair
  { x: 0.85, z: 4.88, label: 'WardrobeWest' },
  { x: 1.95, z: 4.88, label: 'WardrobeEast' },
  // D1 entry threshold
  { x: 3.68, z: 5.15, label: 'EntryThreshold' },
  // Bedside corner art accents
  { x: 3.45, z: 0.72, label: 'BedsideNorth' },
  { x: 3.45, z: 4.22, label: 'BedsideSouth' },
];

// Analytic ray-cone parallax shader: renders a crisp 45 mm deep stepped matte-black
// anti-glare baffle, brushed champagne-brass inner reflector collar, and recessed
// warm 2700K frosted COB LED lens with genuine perspective cutoff on an un-punched soffit.
const BAFFLE_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldCenter;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldCenter = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const BAFFLE_FRAG = /* glsl */ `
  uniform vec3 uLedColor;
  uniform float uLedPower;
  varying vec3 vWorldPos;
  varying vec3 vWorldCenter;

  void main() {
    const float R0 = 0.0269;   // opening radius (m)
    const float R1 = 0.0172;   // recessed COB plane radius (m)
    const float H  = 0.0450;   // recessed optical depth (m)
    const float K  = (R1 - R0) / H;

    vec2 p0 = vWorldPos.xz - vWorldCenter.xz;
    vec3 dir = normalize(vWorldPos - cameraPosition);
    // Guard grazing angles so the ray projects smoothly upward into the housing.
    vec2 s = dir.xz / max(dir.y, 0.09);

    float A = dot(s, s) - K * K;
    float B = dot(p0, s) - R0 * K;
    float C = dot(p0, p0) - R0 * R0;

    float tHit;
    if (abs(A) < 1e-6) {
      tHit = -C / (2.0 * max(B, 1e-6));
    } else {
      float disc = max(B * B - A * C, 0.0);
      float t1 = (-B + sqrt(disc)) / A;
      float t2 = (-B - sqrt(disc)) / A;
      // Pick the smallest non-negative intersection along the upward ray.
      if (t1 >= 0.0 && t2 >= 0.0) tHit = min(t1, t2);
      else tHit = max(t1, t2);
    }
    if (tHit < 0.0) tHit = H + 1.0;

    vec3 ledRad = uLedColor * max(uLedPower, 0.0);
    float ledNorm = clamp(uLedPower, 0.0, 3.0);

    vec3 col;
    if (tHit >= H) {
      // Hit recessed frosted warm 2700K COB emitter disc.
      vec2 pLed = p0 + s * H;
      float rNorm = clamp(length(pLed) / R1, 0.0, 1.0);
      float core = 1.0 - 0.30 * rNorm * rNorm;
      float rimSoft = smoothstep(1.0, 0.78, rNorm);
      // Faint warm amber off-state frosted glass tint when circuit is switched off.
      vec3 offLens = vec3(0.11, 0.095, 0.08);
      col = offLens * (0.65 + 0.35 * core) + ledRad * (0.85 * core * rimSoft + 0.22 * core);
    } else {
      // Hit 45 mm deep conical baffle wall.
      float u = clamp(tHit / H, 0.0, 1.0);
      vec2 pWall = p0 + s * tHit;
      float rWall = max(length(pWall), 1e-5);
      vec2 nXZ = -pWall / rWall;
      float viewSpec = pow(max(dot(nXZ, -normalize(dir.xz + vec2(1e-5))), 0.0), 4.0);

      // Anti-glare stepped micro-grooves (6 rings along the upper 74% of the cone).
      float groovePhase = u * 6.0 * 6.2831853;
      float groove = 0.5 + 0.5 * sin(groovePhase);
      float stepEdge = smoothstep(0.32, 0.68, groove);
      float darkBase = mix(0.011, 0.028, stepEdge);

      // Warm grazing bounce inside the deep black cone from the recessed COB.
      float bounce = pow(u, 2.35) * (0.14 + 0.10 * stepEdge) * ledNorm;
      vec3 baffleCol = vec3(darkBase) + uLedColor * bounce * 0.42;

      // Brushed champagne-brass micro inner reflector collar (u in 0.74..0.94).
      float brassMask = smoothstep(0.72, 0.77, u) * (1.0 - smoothstep(0.92, 0.96, u));
      float brushed = 0.90 + 0.10 * sin(atan(pWall.y, pWall.x) * 32.0);
      vec3 brassBase = vec3(0.58, 0.47, 0.31) * brushed;
      float brassSheen = (0.16 + 0.55 * viewSpec + 0.95 * pow(u, 1.6) * ledNorm);
      vec3 brassCol = brassBase * (0.14 + 0.55 * brassSheen) + uLedColor * (0.28 * brassSheen * ledNorm);

      col = mix(baffleCol, brassCol, brassMask);

      // Subtle anti-aliased inner shadow right at the rim lip.
      col *= smoothstep(0.0, 0.045, u) * 0.78 + 0.22;
    }

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function createLatheRing(points, segments = 48) {
  // Reverse CW profile order so outward/bottom-facing normals point into the room (-Y, +R on outer lip, -R on inner bore).
  const pts = [...points].reverse().map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  return geo;
}

function buildDownlight(spec, shared) {
  const g = new THREE.Group();
  g.name = `KidsDownlight_${spec.label}`;
  const sy = soffitY(spec.z);
  g.position.set(spec.x, sy, spec.z);

  // 1. Trimless plaster-flush outer beveled collar (88 mm Ø outer).
  // Tucks 2 mm above soffit line and feathers cleanly to -2.2 mm below.
  const outerRim = new THREE.Mesh(shared.outerRimGeo, shared.plasterTrimMat);
  outerRim.receiveShadow = true;
  outerRim.castShadow = false;
  g.add(outerRim);

  // 2. Hairline dark shadow-reveal groove separating plaster rim from inner trim.
  const groove = new THREE.Mesh(shared.grooveGeo, shared.baffleBlackMat);
  groove.receiveShadow = false;
  groove.castShadow = false;
  g.add(groove);

  // 3. Stepped brushed champagne-brass micro collar ring catching room light.
  const brassCollar = new THREE.Mesh(shared.brassCollarGeo, shared.champagneMat);
  brassCollar.receiveShadow = false;
  brassCollar.castShadow = false;
  g.add(brassCollar);

  // 4. Matte-black chamfered anti-glare inner aperture lip.
  const innerLip = new THREE.Mesh(shared.innerLipGeo, shared.baffleBlackMat);
  innerLip.receiveShadow = false;
  innerLip.castShadow = false;
  g.add(innerLip);

  // 5. Recessed frosted COB LED handle (placed 1.6 mm behind parallax aperture;
  // zero z-fighting with bulkhead or aperture, exposed in ledMeshes for control).
  const ledMat = shared.cobLedBaseMat.clone();
  const ledDisc = new THREE.Mesh(shared.ledDiscGeo, ledMat);
  ledDisc.name = `KidsDownlightLED_${spec.label}`;
  ledDisc.rotation.x = Math.PI / 2;
  ledDisc.position.y = -0.0020;
  g.add(ledDisc);

  // 6. Analytic 45 mm deep anti-glare parallax aperture disc facing -Y.
  const baffleMat = new THREE.ShaderMaterial({
    vertexShader: BAFFLE_VERT,
    fragmentShader: BAFFLE_FRAG,
    uniforms: {
      uLedColor: { value: new THREE.Color(0xffd185) },
      uLedPower: { value: 2.35 },
    },
    toneMapped: true,
  });
  const aperture = new THREE.Mesh(shared.apertureGeo, baffleMat);
  aperture.name = `KidsDownlightBaffle_${spec.label}`;
  aperture.rotation.x = Math.PI / 2;
  aperture.position.y = -0.0036;
  aperture.onBeforeRender = () => {
    baffleMat.uniforms.uLedColor.value.copy(ledMat.emissive);
    baffleMat.uniforms.uLedPower.value = ledDisc.visible ? ledMat.emissiveIntensity : 0.0;
  };
  g.add(aperture);

  return { group: g, ledMesh: ledDisc };
}

function buildLinearSupplyDiffuser(shared) {
  // Double-slot linear HVAC diffuser parallel to window: Z = 0.54, X = [0.95..3.15].
  const len = 2.20;
  const xMin = 0.95;
  const xMax = 3.15;
  const cx = (xMin + xMax) * 0.5;
  const cz = 0.54;
  const sy = soffitY(cz); // 3.160

  const g = new THREE.Group();
  g.name = 'KidsLinearSupplyDiffuser';
  g.position.set(cx, sy, cz);

  const outerD = 0.106;      // total Z width (0.487..0.593, clear of drape pelmet 0.395)
  const flangeW = 0.018;     // outer bronze border flange width
  const dividerW = 0.018;    // central bridge divider width
  const slotW = (outerD - flangeW * 2 - dividerW) * 0.5; // 0.026 m per slot
  const endCapW = 0.022;
  const innerLen = len - endCapW * 2;
  const drop = 0.0052;       // bevelled architectural trim projection below soffit
  const frameH = 0.0082;     // tucks 3 mm cleanly into bulkhead plaster
  const frameY = 0.0030 - frameH * 0.5; // top = +0.0030, bottom = -0.0052

  // Deep matte-black plenum void backing tucked clearly below soffit (above vane clearance).
  const plenum = new THREE.Mesh(
    new THREE.BoxGeometry(innerLen + 0.004, 0.0012, outerD - flangeW * 1.4),
    shared.plenumVoidMat
  );
  plenum.position.y = -0.0008;
  g.add(plenum);

  // Perimeter beveled matte anodized dark-bronze flange rails.
  const railGeo = new RoundedBoxGeometry(len, frameH, flangeW, 2, 0.0018);
  for (const sign of [-1, 1]) {
    const rail = new THREE.Mesh(railGeo, shared.bronzeMat);
    rail.position.set(0, frameY, sign * (outerD * 0.5 - flangeW * 0.5));
    rail.receiveShadow = true;
    g.add(rail);
  }

  // End-cap mitered return flanges.
  const endGeo = new RoundedBoxGeometry(endCapW, frameH, outerD, 2, 0.0018);
  for (const sign of [-1, 1]) {
    const cap = new THREE.Mesh(endGeo, shared.bronzeMat);
    cap.position.set(sign * (len * 0.5 - endCapW * 0.5), frameY, 0);
    cap.receiveShadow = true;
    g.add(cap);
  }

  // Center bridge divider bar (recessed 0.4 mm slightly above outer flange for shadow crispness).
  const centerBridge = new THREE.Mesh(
    new RoundedBoxGeometry(innerLen + 0.002, frameH - 0.0004, dividerW, 2, 0.0015),
    shared.bronzeMat
  );
  centerBridge.position.set(0, frameY + 0.0002, 0);
  centerBridge.receiveShadow = true;
  g.add(centerBridge);

  // Micro-mullion expansion joint ties every ~0.54 m along the slot.
  const tieGeo = new THREE.BoxGeometry(0.005, 0.0026, outerD - flangeW * 1.5);
  for (const tx of [-0.54, 0, 0.54]) {
    const tie = new THREE.Mesh(tieGeo, shared.bronzeMat);
    tie.position.set(tx, -0.0033, 0);
    g.add(tie);
  }

  // Twin staggered tilted anodized aluminum deflection vanes recessed inside each slot.
  const vaneGeo = new THREE.BoxGeometry(innerLen - 0.004, 0.0014, 0.0068);
  const slotOffsets = [-(dividerW * 0.5 + slotW * 0.5), dividerW * 0.5 + slotW * 0.5];
  slotOffsets.forEach((slotZ, idx) => {
    const sign = idx === 0 ? 1 : -1;
    // Outer vane tilted gently inward into the suite; inner vane counter-angled, both clear of soffit/flange bottom.
    const vaneA = new THREE.Mesh(vaneGeo, shared.vaneAlumMat);
    vaneA.position.set(0, -0.0031, slotZ - 0.0056 * sign);
    vaneA.rotation.x = 0.44 * sign;
    g.add(vaneA);

    const vaneB = new THREE.Mesh(vaneGeo, shared.vaneAlumMat);
    vaneB.position.set(0, -0.0033, slotZ + 0.0056 * sign);
    vaneB.rotation.x = -0.34 * sign;
    g.add(vaneB);
  });

  // Subtle recessed inner anodized edge lip framing the black slot cleanly.
  const lipGeo = new THREE.BoxGeometry(innerLen, 0.0020, 0.0022);
  for (const slotZ of slotOffsets) {
    for (const s of [-1, 1]) {
      const lip = new THREE.Mesh(lipGeo, shared.champagneAccentMat);
      lip.position.set(0, -drop + 0.0014, slotZ + s * (slotW * 0.5 - 0.0005));
      g.add(lip);
    }
  }

  return g;
}

function buildReturnAirGrille(shared) {
  // Discreet architectural return air slot grille near D1 / wardrobe soffit:
  // Z = 5.15, X = [2.42..3.22], sits flush on SOUTH soffit (Y = 3.240).
  const len = 0.80;
  const cx = (2.42 + 3.22) * 0.5;
  const cz = 5.15;
  const sy = soffitY(cz); // 3.240

  const g = new THREE.Group();
  g.name = 'KidsReturnAirGrille';
  g.position.set(cx, sy, cz);

  const outerD = 0.104;
  const border = 0.015;
  const innerLen = len - border * 2;
  const innerD = outerD - border * 2;
  const frameH = 0.0072;
  const frameY = 0.0030 - frameH * 0.5; // top = +0.0030, bottom = -0.0042

  // Matte-black plenum void backing tucked cleanly above louver blades.
  const plenum = new THREE.Mesh(
    new THREE.BoxGeometry(innerLen + 0.004, 0.0012, innerD + 0.004),
    shared.plenumVoidMat
  );
  plenum.position.y = -0.0006;
  g.add(plenum);

  // Outer matte anodized dark-bronze perimeter frame.
  const longRailGeo = new RoundedBoxGeometry(len, frameH, border, 2, 0.0015);
  for (const s of [-1, 1]) {
    const rail = new THREE.Mesh(longRailGeo, shared.bronzeMat);
    rail.position.set(0, frameY, s * (outerD * 0.5 - border * 0.5));
    rail.receiveShadow = true;
    g.add(rail);
  }
  const sideRailGeo = new RoundedBoxGeometry(border, frameH, outerD, 2, 0.0015);
  for (const s of [-1, 1]) {
    const rail = new THREE.Mesh(sideRailGeo, shared.bronzeMat);
    rail.position.set(s * (len * 0.5 - border * 0.5), frameY, 0);
    rail.receiveShadow = true;
    g.add(rail);
  }

  // 5 parallel tilted micro-louver blades recessed inside the bezel frame.
  const bladeCount = 5;
  const bladeGeo = new THREE.BoxGeometry(innerLen - 0.002, 0.0014, 0.0066);
  for (let i = 0; i < bladeCount; i++) {
    const t = (i + 0.5) / bladeCount - 0.5;
    const blade = new THREE.Mesh(bladeGeo, shared.vaneAlumMat);
    blade.position.set(0, -0.0027, t * (innerD - 0.010));
    blade.rotation.x = 0.36; // tilted so sightlines from -Z look onto blade face
    g.add(blade);
  }

  // 2 slim structural cross-ties behind blades.
  const tieGeo = new THREE.BoxGeometry(0.0045, 0.0022, innerD);
  for (const tx of [-0.18, 0.18]) {
    const tie = new THREE.Mesh(tieGeo, shared.bronzeMat);
    tie.position.set(tx, -0.0024, 0);
    g.add(tie);
  }

  return g;
}

function buildMicroSensor(shared) {
  // Minimalist recessed round smoke / occupancy micro-sensor (56 mm Ø)
  // at X = 2.45, Z = 4.65 on the SOUTH soffit (Y = 3.240).
  const cz = 4.65;
  const sy = soffitY(cz); // 3.240

  const g = new THREE.Group();
  g.name = 'KidsCeilingMicroSensor';
  g.position.set(2.45, sy, cz);

  // Outer matte off-white stepped bezel ring (radius 28 mm).
  const outerGeo = createLatheRing([
    [0.0178, 0.0025],
    [0.0280, 0.0025],
    [0.0280, -0.0026],
    [0.0258, -0.0046],
    [0.0190, -0.0046],
    [0.0178, -0.0034],
    [0.0178, -0.0012],
  ], 40);
  const outer = new THREE.Mesh(outerGeo, shared.sensorBodyMat);
  outer.receiveShadow = true;
  g.add(outer);

  // Hairline dark shadow groove ring separating outer bezel from center cap.
  const groove = new THREE.Mesh(
    createLatheRing([
      [0.0168, -0.0012],
      [0.0182, -0.0012],
      [0.0182, -0.0030],
      [0.0168, -0.0030],
    ], 36),
    shared.plenumVoidMat
  );
  g.add(groove);

  // Slightly domed matte off-white micro center disc (Fresnel cap).
  const capGeo = createLatheRing([
    [0.0086, -0.0020],
    [0.0168, -0.0020],
    [0.0168, -0.0042],
    [0.0145, -0.0052],
    [0.0094, -0.0055],
    [0.0086, -0.0040],
  ], 36);
  const cap = new THREE.Mesh(capGeo, shared.sensorBodyMat);
  g.add(cap);

  // Recessed dark smoke/IR optic ring + glossy lens dome.
  const opticRim = new THREE.Mesh(
    createLatheRing([
      [0.0068, -0.0022],
      [0.0088, -0.0022],
      [0.0088, -0.0046],
      [0.0068, -0.0046],
    ], 32),
    shared.baffleBlackMat
  );
  g.add(opticRim);

  const opticLens = new THREE.Mesh(
    new THREE.SphereGeometry(0.0070, 24, 12, 0, Math.PI * 2, Math.PI * 0.58, Math.PI * 0.42),
    shared.sensorOpticMat
  );
  opticLens.scale.set(1, 0.38, 1);
  opticLens.position.y = -0.0026;
  g.add(opticLens);

  // Hairline discreet pinhole status LED (subtle sage-emerald glow).
  const led = new THREE.Mesh(new THREE.CircleGeometry(0.0012, 16), shared.sensorLedMat);
  led.rotation.x = Math.PI / 2;
  led.position.set(0.0128, -0.0054, 0.0022);
  g.add(led);

  return g;
}

function buildPerimeterTrimClosures(shared) {
  // Architectural dark-bronze recessed shadow-gap closures:
  // 1) Along X = SUITE_W (bed feature wall junction), tucked cleanly behind protruding
  //    sculptural relief lobes (which begin at X <= 4.284..4.422 in Z = 2.49..3.55).
  // 2) Crisp 80 mm bulkhead step corner bead along Z = 4.451 (north/south soffit junction).
  const g = new THREE.Group();
  g.name = 'KidsCeilingPerimeterTrim';

  const trimW = 0.026; // X = [4.419..4.445]
  const trimX = SUITE_W - trimW * 0.5;
  const trimH = 0.0085;

  // North bed wall top closure (Z = 0.000..4.451 at Y = 3.160).
  const northLen = STEP_Z;
  const northTrim = new THREE.Mesh(
    new RoundedBoxGeometry(trimW, trimH, northLen, 2, 0.0012),
    shared.bronzeMat
  );
  northTrim.position.set(trimX, SOFFIT_NORTH_Y - trimH * 0.5 + 0.0025, northLen * 0.5);
  northTrim.receiveShadow = true;
  g.add(northTrim);

  // South right wall top closure (Z = 4.451..6.096 at Y = 3.240).
  const southLen = SUITE_D - STEP_Z;
  const southTrim = new THREE.Mesh(
    new RoundedBoxGeometry(trimW, trimH, southLen, 2, 0.0012),
    shared.bronzeMat
  );
  southTrim.position.set(trimX, SOFFIT_SOUTH_Y - trimH * 0.5 + 0.0025, STEP_Z + southLen * 0.5);
  southTrim.receiveShadow = true;
  g.add(southTrim);

  // Ceiling is now flattened continuously at Y = 3.160 across the entire suite — skip legacy step beads.
  return g;
}

export function buildCeilingFixtures(ceilingGroup, mats) {
  const group = new THREE.Group();
  group.name = 'KidsCeilingFixtures';

  // Clone / build isolated materials so shared mats are never mutated.
  const plasterTrimMat = mats.ceilingPlasterMat.clone();
  plasterTrimMat.emissiveMap = null;
  plasterTrimMat.aoMap = null;
  plasterTrimMat.emissiveIntensity = 0;
  plasterTrimMat.color.setHex(0xf1ebe2);
  plasterTrimMat.roughness = 0.86;
  plasterTrimMat.metalness = 0.0;
  plasterTrimMat.envMapIntensity = 0.30;

  const bronzeMat = mats.darkBronzeMat.clone();
  bronzeMat.color.setHex(0x26201a);
  bronzeMat.roughness = 0.32;
  bronzeMat.metalness = 0.84;
  bronzeMat.envMapIntensity = 1.25;

  const champagneMat = mats.champagneChromeMat.clone();
  champagneMat.color.setHex(0xd9be90);
  champagneMat.roughness = 0.22;
  champagneMat.metalness = 0.94;
  champagneMat.envMapIntensity = 1.65;

  const champagneAccentMat = mats.champagneChromeMat.clone();
  champagneAccentMat.color.setHex(0x9b8668);
  champagneAccentMat.roughness = 0.38;
  champagneAccentMat.metalness = 0.82;
  champagneAccentMat.envMapIntensity = 1.15;

  const vaneAlumMat = new THREE.MeshStandardMaterial({
    color: 0x4c4640,
    roughness: 0.34,
    metalness: 0.82,
    envMapIntensity: 1.15,
  });

  const baffleBlackMat = new THREE.MeshStandardMaterial({
    color: 0x101012,
    roughness: 0.94,
    metalness: 0.08,
    envMapIntensity: 0.16,
  });

  const plenumVoidMat = new THREE.MeshStandardMaterial({
    color: 0x070708,
    roughness: 0.98,
    metalness: 0.0,
    envMapIntensity: 0.0,
  });

  const cobLedBaseMat = new THREE.MeshStandardMaterial({
    color: 0xfff6e6,
    emissive: new THREE.Color(0xffd185),
    emissiveIntensity: 2.35,
    roughness: 0.24,
    metalness: 0.0,
  });

  const sensorBodyMat = new THREE.MeshStandardMaterial({
    color: 0xede8e0,
    roughness: 0.72,
    metalness: 0.0,
    envMapIntensity: 0.35,
  });

  const sensorOpticMat = new THREE.MeshPhysicalMaterial({
    color: 0x141216,
    roughness: 0.09,
    metalness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.4,
  });

  const sensorLedMat = new THREE.MeshStandardMaterial({
    color: 0x2e3b32,
    emissive: new THREE.Color(0x6ad996),
    emissiveIntensity: 0.72,
    roughness: 0.3,
  });

  // Shared geometries across the 8 trimless downlights.
  const shared = {
    plasterTrimMat,
    bronzeMat,
    champagneMat,
    champagneAccentMat,
    vaneAlumMat,
    baffleBlackMat,
    plenumVoidMat,
    cobLedBaseMat,
    sensorBodyMat,
    sensorOpticMat,
    sensorLedMat,
    outerRimGeo: createLatheRing([
      [0.0326, 0.0020],
      [0.0440, 0.0020],
      [0.0440, -0.0008],
      [0.0422, -0.0022],
      [0.0342, -0.0022],
      [0.0326, -0.0012],
    ], 48),
    grooveGeo: createLatheRing([
      [0.0308, 0.0005],
      [0.0330, 0.0005],
      [0.0330, -0.0020],
      [0.0308, -0.0020],
    ], 44),
    brassCollarGeo: createLatheRing([
      [0.0273, 0.0002],
      [0.0310, 0.0002],
      [0.0310, -0.0036],
      [0.0300, -0.0044],
      [0.0282, -0.0044],
      [0.0273, -0.0032],
    ], 44),
    innerLipGeo: createLatheRing([
      [0.0265, 0.0004],
      [0.0276, 0.0004],
      [0.0276, -0.0040],
      [0.0270, -0.0048],
      [0.0265, -0.0040],
    ], 44),
    apertureGeo: new THREE.CircleGeometry(0.0269, 44),
    ledDiscGeo: new THREE.CircleGeometry(0.0172, 32),
  };

  // 1. Eight trimless anti-glare recessed LED downlights.
  const ledMeshes = [];
  for (const spec of DOWNLIGHT_COORDS) {
    const { group: dl, ledMesh } = buildDownlight(spec, shared);
    group.add(dl);
    ledMeshes.push(ledMesh);
  }

  // 2. Three soft downward architectural wash PointLights (fast WebGL light budget).
  const washSpecs = [
    { name: 'KidsWash_MediaWall', x: 0.62, y: SOFFIT_NORTH_Y - 0.26, z: 2.44, color: 0xffe0b2, intensity: 0.55, distance: 3.8 },
    { name: 'KidsWash_Wardrobe',  x: 1.40, y: SOFFIT_SOUTH_Y - 0.26, z: 4.88, color: 0xffdfa8, intensity: 0.50, distance: 3.6 },
    { name: 'KidsWash_EntryD1',   x: 3.68, y: SOFFIT_SOUTH_Y - 0.26, z: 5.15, color: 0xffdfb0, intensity: 0.48, distance: 3.4 },
  ];
  const lights = washSpecs.map((w) => {
    const pt = new THREE.PointLight(w.color, w.intensity, w.distance, 2);
    pt.name = w.name;
    pt.position.set(w.x, w.y, w.z);
    group.add(pt);
    return pt;
  });

  // 3. Double-slot linear HVAC supply diffuser along window soffit.
  group.add(buildLinearSupplyDiffuser(shared));

  // 4. Discreet architectural return air slot grille near D1 / wardrobe soffit.
  group.add(buildReturnAirGrille(shared));

  // 5. Minimalist recessed round smoke/occupancy micro-sensor.
  group.add(buildMicroSensor(shared));

  // 6. Perimeter shadow-gap edge trim & bulkhead step closure bead.
  group.add(buildPerimeterTrimClosures(shared));

  ceilingGroup.add(group);
  return { group, ledMeshes, lights };
}
