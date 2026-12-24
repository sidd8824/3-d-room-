import * as THREE from 'three';

// Procedural 1024x1024 warm honey-oak chevron plank PBR texture set matching
// the recessed coffer ceiling (6 crisp chevron bands stacked along length Z,
// symmetrical about the room centerline X = 2.25 — rotated 90° to fit the 20ft bedroom).
function createChevronWoodTextures() {
  const size = 1024;
  const colorCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  colorCanvas.width = bumpCanvas.width = roughCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = roughCanvas.height = size;

  const cCtx = colorCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');

  let s = 48271;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  cCtx.fillStyle = '#c89a6a';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#b4b4b4';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#a4a4a4';
  rCtx.fillRect(0, 0, size, size);

  const bands = 6;
  const bandH = size / bands;
  const plankPitch = size / 16; // refined narrow architectural chevron planks

  for (let band = 0; band < bands; band++) {
    const y0 = band * bandH;
    const dir = band % 2 === 0 ? 1 : -1;

    cCtx.save();
    bCtx.save();
    rCtx.save();
    cCtx.beginPath(); cCtx.rect(0, y0, size, bandH); cCtx.clip();
    bCtx.beginPath(); bCtx.rect(0, y0, size, bandH); bCtx.clip();
    rCtx.beginPath(); rCtx.rect(0, y0, size, bandH); rCtx.clip();

    for (let k = -4; k < 22; k++) {
      const px = k * plankPitch;
      const shift = dir * bandH;
      const tone = (rand() - 0.5) * 28;
      const warm = (rand() - 0.5) * 10;
      const r = Math.max(158, Math.min(232, Math.round(204 + tone + warm * 0.4)));
      const g = Math.max(116, Math.min(192, Math.round(158 + tone * 0.86)));
      const b = Math.max(76, Math.min(144, Math.round(108 + tone * 0.65 - warm * 0.3)));

      const drawPlank = (ctx, fill) => {
        ctx.beginPath();
        ctx.moveTo(px, y0);
        ctx.lineTo(px + plankPitch, y0);
        ctx.lineTo(px + plankPitch + shift, y0 + bandH);
        ctx.lineTo(px + shift, y0 + bandH);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
      };

      drawPlank(cCtx, `rgb(${r},${g},${b})`);
      const bv = Math.round(178 + (rand() - 0.5) * 16);
      drawPlank(bCtx, `rgb(${bv},${bv},${bv})`);
      const rv = Math.round(158 + (rand() - 0.5) * 22);
      drawPlank(rCtx, `rgb(${rv},${rv},${rv})`);

      // Fine organic honey-oak wood grain fibers running parallel to the 45° plank direction
      const fiberCount = 18;
      for (let f = 0; f < fiberCount; f++) {
        const u = (f + 0.5 + (rand() - 0.5) * 0.45) / fiberCount;
        const fx0 = px + u * plankPitch;
        const fx1 = fx0 + shift;
        const delta = (rand() - 0.5) * 26;
        const fr = Math.max(122, Math.min(242, Math.round(r + delta)));
        const fg = Math.max(86, Math.min(202, Math.round(g + delta * 0.85)));
        const fb = Math.max(54, Math.min(156, Math.round(b + delta * 0.65)));

        cCtx.strokeStyle = `rgba(${fr},${fg},${fb},0.52)`;
        cCtx.lineWidth = 1.0 + rand() * 2.0;
        cCtx.beginPath();
        cCtx.moveTo(fx0, y0);
        cCtx.bezierCurveTo(
          fx0 + shift * 0.33 + (rand() - 0.5) * 4.5, y0 + bandH * 0.33,
          fx0 + shift * 0.66 + (rand() - 0.5) * 4.5, y0 + bandH * 0.66,
          fx1, y0 + bandH
        );
        cCtx.stroke();

        const bGrain = Math.round(162 + delta * 0.8);
        bCtx.strokeStyle = `rgba(${bGrain},${bGrain},${bGrain},0.32)`;
        bCtx.lineWidth = 1.2;
        bCtx.beginPath();
        bCtx.moveTo(fx0, y0);
        bCtx.lineTo(fx1, y0 + bandH);
        bCtx.stroke();
      }

      // Subtle milled V-bevel seam between adjacent planks (refined, not harsh black)
      cCtx.strokeStyle = 'rgba(104,68,34,0.34)';
      cCtx.lineWidth = 1.3;
      cCtx.beginPath();
      cCtx.moveTo(px, y0);
      cCtx.lineTo(px + shift, y0 + bandH);
      cCtx.stroke();

      bCtx.strokeStyle = 'rgb(88,88,88)';
      bCtx.lineWidth = 1.6;
      bCtx.beginPath();
      bCtx.moveTo(px, y0);
      bCtx.lineTo(px + shift, y0 + bandH);
      bCtx.stroke();

      rCtx.strokeStyle = 'rgb(212,212,212)';
      rCtx.lineWidth = 1.5;
      rCtx.beginPath();
      rCtx.moveTo(px, y0);
      rCtx.lineTo(px + shift, y0 + bandH);
      rCtx.stroke();
    }

    cCtx.restore();
    bCtx.restore();
    rCtx.restore();

    // Subtle miter seam between adjacent chevron columns
    if (band > 0) {
      cCtx.strokeStyle = 'rgba(92,58,28,0.42)';
      cCtx.lineWidth = 1.6;
      cCtx.beginPath();
      cCtx.moveTo(0, y0);
      cCtx.lineTo(size, y0);
      cCtx.stroke();

      bCtx.strokeStyle = 'rgb(76,76,76)';
      bCtx.lineWidth = 2.0;
      bCtx.beginPath();
      bCtx.moveTo(0, y0);
      bCtx.lineTo(size, y0);
      bCtx.stroke();
    }
  }

  // Rich warm golden perimeter cove grazing wash around all 4 edges of the chevron panel
  const edgeGlow = 176;
  const addEdgeWash = (x0, y0, x1, y1, rx, ry, rw, rh) => {
    const grad = cCtx.createLinearGradient(x0, y0, x1, y1);
    grad.addColorStop(0.0, 'rgba(255, 226, 154, 0.78)');
    grad.addColorStop(0.28, 'rgba(255, 208, 128, 0.36)');
    grad.addColorStop(0.65, 'rgba(255, 196, 112, 0.10)');
    grad.addColorStop(1.0, 'rgba(255, 190, 104, 0.0)');
    cCtx.fillStyle = grad;
    cCtx.fillRect(rx, ry, rw, rh);
  };
  addEdgeWash(0, 0, edgeGlow, 0, 0, 0, edgeGlow, size);
  addEdgeWash(size, 0, size - edgeGlow, 0, size - edgeGlow, 0, edgeGlow, size);
  addEdgeWash(0, 0, 0, edgeGlow, 0, 0, size, edgeGlow);
  addEdgeWash(0, size, 0, size - edgeGlow, 0, size - edgeGlow, size, edgeGlow);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = 4;

  return { map, bumpMap, roughnessMap };
}

// Soft golden cove wash texture (opaque-warm base fading cleanly to transparent)
function createCoveWashTexture() {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 128, 0, 0);
  g.addColorStop(0.0, 'rgba(255, 222, 146, 0.96)');
  g.addColorStop(0.18, 'rgba(255, 202, 118, 0.72)');
  g.addColorStop(0.48, 'rgba(255, 188, 102, 0.30)');
  g.addColorStop(0.82, 'rgba(255, 180, 96, 0.07)');
  g.addColorStop(1.0, 'rgba(255, 178, 92, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 16, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Radial soft glow sprite for recessed pinpoint downlights
function createPinpointGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0.0, 'rgba(255, 248, 228, 1.0)');
  g.addColorStop(0.28, 'rgba(255, 232, 184, 0.85)');
  g.addColorStop(0.62, 'rgba(255, 210, 140, 0.25)');
  g.addColorStop(1.0, 'rgba(255, 200, 125, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Custom swept ribbon geometry along a closed 3D infinity curve
// with bold brushed-brass outer frame + lush frosted milky-white opal LED diffuser.
function buildInfinityRibbonGeometries() {
  const segs = 240;
  const halfLen = 0.65;   // 1.30 m total length
  const halfWid = 0.22;   // 0.44 m total width
  const yAmp1 = 0.088;    // dynamic graceful crossover (~17.5 cm vertical separation)
  const yAmp2 = 0.034;

  const curvePoint = (t) => new THREE.Vector3(
    halfLen * Math.cos(t),
    yAmp1 * Math.sin(t) + yAmp2 * Math.cos(2 * t),
    halfWid * Math.sin(2 * t)
  );

  const frames = [];
  const upWorld = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i <= segs; i++) {
    const t = (i / segs) * Math.PI * 2;
    const p = curvePoint(t);
    const dt = 0.001;
    const tangent = curvePoint(t + dt).sub(curvePoint(t - dt)).normalize();
    const side = new THREE.Vector3().crossVectors(upWorld, tangent).normalize();
    const binorm = new THREE.Vector3().crossVectors(tangent, side).normalize();

    const roll = 0.36 * Math.sin(t) - 0.16 * Math.sin(2 * t);
    const cr = Math.cos(roll), sr = Math.sin(roll);
    const n = side.clone().multiplyScalar(cr).addScaledVector(binorm, sr).normalize();
    const b = binorm.clone().multiplyScalar(cr).addScaledVector(side, -sr).normalize();
    frames.push({ t, p, n, b });
  }

  function frameAt(t) {
    const u = (((t / (Math.PI * 2)) % 1) + 1) % 1;
    const idx = Math.round(u * segs) % segs;
    return frames[idx];
  }

  function sweepProfile(profile) {
    const m = profile.length;
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let i = 0; i <= segs; i++) {
      const { p, n, b } = frames[i];
      const u = i / segs;
      for (let j = 0; j < m; j++) {
        const [px, py] = profile[j];
        const vtx = p.clone().addScaledVector(n, px).addScaledVector(b, py);
        positions.push(vtx.x, vtx.y, vtx.z);
        uvs.push(u * 14, j / (m - 1));
      }
    }

    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < m - 1; j++) {
        const a = i * m + j;
        const bIdx = a + 1;
        const c = (i + 1) * m + j;
        const d = c + 1;
        indices.push(a, c, bIdx, bIdx, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  // Bold sculpted brushed-brass structural band (~8.2 cm tall, crisp bevelled edges)
  const brassProfile = [
    [-0.003,  0.036],
    [ 0.005,  0.041],
    [ 0.016,  0.041],
    [ 0.021,  0.034],
    [ 0.021, -0.034],
    [ 0.016, -0.041],
    [ 0.005, -0.041],
    [-0.003, -0.036],
    [-0.003, -0.030],
    [ 0.008, -0.032],
    [ 0.008,  0.032],
    [-0.003,  0.030],
    [-0.003,  0.036],
  ];

  // Lush convex frosted milky-white opal acrylic LED diffuser ribbon (~6.8 cm tall, rounded glow)
  const opalProfile = [
    [ 0.006,  0.033],
    [-0.007,  0.030],
    [-0.018,  0.020],
    [-0.024,  0.000],
    [-0.018, -0.020],
    [-0.007, -0.030],
    [ 0.006, -0.033],
    [ 0.006,  0.033],
  ];

  return {
    brassGeo: sweepProfile(brassProfile),
    opalGeo: sweepProfile(opalProfile),
    frameAt,
  };
}

// Build one complete sculptural Infinity / Möbius-Ribbon chandelier
function createInfinityChandelier(shared, mats, opalMat, cableMat, ceilingY, dropY) {
  const group = new THREE.Group();
  const localDrop = dropY - ceilingY;

  // 1. Flush brushed-brass rectangular ceiling canopy bar
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.024, 0.076), mats.chandelierBrassMat);
  canopy.position.set(0, -0.012, 0);
  canopy.castShadow = true;
  group.add(canopy);

  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.858, 0.006, 0.090), mats.brushedBrassMat);
  trim.position.set(0, -0.003, 0);
  group.add(trim);

  // 2. Infinity ribbon assembly
  const ribbonGroup = new THREE.Group();
  ribbonGroup.position.y = localDrop;
  const brassMesh = new THREE.Mesh(shared.brassGeo, mats.chandelierBrassMat);
  brassMesh.castShadow = true;
  const opalMesh = new THREE.Mesh(shared.opalGeo, opalMat);
  ribbonGroup.add(brassMesh, opalMesh);
  group.add(ribbonGroup);

  // 3. Six fine tensioned steel suspension cables landing flush onto the ribbon's top brass flange
  const anchorPairs = [
    [-0.35, -0.018, Math.PI * 0.78],
    [-0.35,  0.018, Math.PI * 1.22],
    [ 0.00, -0.018, Math.PI * 0.50],
    [ 0.00,  0.018, Math.PI * 1.50],
    [ 0.35, -0.018, Math.PI * 0.22],
    [ 0.35,  0.018, Math.PI * 1.78],
  ];

  const ferruleGeo = new THREE.CylinderGeometry(0.0065, 0.0055, 0.016, 12);
  const crimpGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.012, 10);

  for (const [cx, cz, t] of anchorPairs) {
    const ferrule = new THREE.Mesh(ferruleGeo, mats.brushedBrassMat);
    ferrule.position.set(cx, -0.029, cz);
    group.add(ferrule);

    // Exact upper brass rim point using the ribbon's actual rotated (n, b) frame
    const fr = shared.frameAt(t);
    const rim = fr.p.clone().addScaledVector(fr.n, 0.010).addScaledVector(fr.b, 0.039);
    const pTop = new THREE.Vector3(cx, -0.033, cz);
    const pBot = new THREE.Vector3(rim.x, localDrop + rim.y, rim.z);
    const len = pTop.distanceTo(pBot);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.0014, 0.0014, len, 8), cableMat);
    cable.position.copy(pTop).add(pBot).multiplyScalar(0.5);
    cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pBot.clone().sub(pTop).normalize());
    group.add(cable);

    const crimp = new THREE.Mesh(crimpGeo, mats.brushedBrassMat);
    crimp.position.copy(pBot);
    group.add(crimp);
  }

  return group;
}

// Build a luxury minimalist 3-blade brushed-brass & sculpted solid-walnut ceiling fan
function createLuxuryCeilingFan(mats) {
  const group = new THREE.Group();
  const brass = mats.chandelierBrassMat;
  const trimBrass = mats.brushedBrassMat;

  // Deep warm satin walnut material for the sculpted solid-wood fan blades
  const bladeWood = mats.darkWalnutMat.clone();
  bladeWood.color.setHex(0x8e6244);
  bladeWood.roughness = 0.56;
  bladeWood.metalness = 0.03;
  bladeWood.envMapIntensity = 0.38;

  const canopyProfile = [
    [0.072, 0.0], [0.072, -0.008], [0.062, -0.016],
    [0.054, -0.044], [0.042, -0.054], [0.018, -0.056],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const canopy = new THREE.Mesh(new THREE.LatheGeometry(canopyProfile, 36), brass);
  canopy.castShadow = true;
  group.add(canopy);

  const rodLen = 0.34;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, rodLen, 24), brass);
  rod.position.y = -0.05 - rodLen * 0.5;
  rod.castShadow = true;
  group.add(rod);

  const coupler = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.044, 0.045, 28), trimBrass);
  coupler.position.y = -0.375;
  group.add(coupler);

  const rotor = new THREE.Group();
  rotor.name = 'CeilingFanRotor';
  rotor.position.y = -0.43;
  rotor.rotation.y = Math.PI / 6;

  const hubProfile = [
    [0.044,  0.044], [0.092,  0.040], [0.098,  0.032],
    [0.098,  0.018], [0.093,  0.015], [0.093,  0.008],
    [0.098,  0.005], [0.098, -0.028], [0.090, -0.038],
    [0.058, -0.046], [0.001, -0.048],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const hub = new THREE.Mesh(new THREE.LatheGeometry(hubProfile, 48), brass);
  hub.castShadow = true;
  rotor.add(hub);

  const ventRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.095, 0.008, 40),
    mats.darkBronzeFrame
  );
  ventRing.position.y = 0.0115;
  rotor.add(ventRing);

  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0.08, -0.024);
  bladeShape.bezierCurveTo(0.18, -0.032, 0.34, -0.082, 0.49, -0.068);
  bladeShape.bezierCurveTo(0.565, -0.060, 0.595, -0.022, 0.588, 0.016);
  bladeShape.bezierCurveTo(0.580, 0.056, 0.520, 0.072, 0.415, 0.064);
  bladeShape.bezierCurveTo(0.285, 0.054, 0.165, 0.034, 0.08, 0.024);
  bladeShape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.011,
    bevelEnabled: true,
    bevelThickness: 0.0045,
    bevelSize: 0.005,
    bevelSegments: 4,
    curveSegments: 32,
  });
  bladeGeo.rotateX(Math.PI / 2);
  bladeGeo.translate(0, 0.0055, 0);

  const pos = bladeGeo.attributes.position;
  const uv = bladeGeo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) * 1.4, pos.getZ(i) * 3.2 + 0.5);
  }

  const yokeGeo = new THREE.BoxGeometry(0.09, 0.014, 0.052);
  const rivetGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.018, 12);

  for (let i = 0; i < 3; i++) {
    const arm = new THREE.Group();
    arm.rotation.y = (i * Math.PI * 2) / 3;

    const bladeHolder = new THREE.Group();
    bladeHolder.rotation.x = 0.19;

    const blade = new THREE.Mesh(bladeGeo, bladeWood);
    blade.castShadow = true;
    blade.receiveShadow = true;
    bladeHolder.add(blade);

    const yoke = new THREE.Mesh(yokeGeo, trimBrass);
    yoke.position.set(0.115, -0.002, 0);
    bladeHolder.add(yoke);

    for (const rz of [-0.014, 0.014]) {
      const rivet = new THREE.Mesh(rivetGeo, mats.brightGoldBrassMat);
      rivet.position.set(0.142, -0.002, rz);
      bladeHolder.add(rivet);
    }

    arm.add(bladeHolder);
    rotor.add(arm);
  }

  group.add(rotor);
  return { fanGroup: group, fanRotor: rotor };
}

// Install the complete replicated false ceiling (stepped double-cove ivory plaster,
// 14 glowing pinpoint downlights, recessed chevron oak coffer, two 90°-rotated
// collinear infinity-ribbon chandeliers, and a center luxury walnut-and-brass fan).
export function installCustomBedroomCeiling(ceilingGroup, mats, addBox, addDownlight, addCircuitLight) {
  const root = new THREE.Group();
  root.name = 'CustomChevronCeiling';
  ceilingGroup.add(root);

  const plaster = mats.ceilingPlasterMat;
  const trim = mats.warmTaupeTrimMat;

  // Dedicated luminous golden 2700K cove strip material (glows crisply in both Day & Evening!)
  const coveLedMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.4, 1.72, 0.88),
  });

  // Soft warm additive wash planes for both vertical riser walls and horizontal cove spill
  const washTex = createCoveWashTexture();
  const coveWashMat = new THREE.MeshBasicMaterial({
    map: washTex,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Subtle warm golden recessed plaster riser material (simulates rich indirect cove bounce)
  const warmRiserMat = plaster.clone();
  warmRiserMat.color.setHex(0xffefd6);
  warmRiserMat.emissive.setHex(0xffb454);
  warmRiserMat.emissiveIntensity = 0.24;

  const pinGlowMat = new THREE.MeshBasicMaterial({
    map: createPinpointGlowTexture(),
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const Y0 = 3.22;
  const Y1 = 3.36;
  const Y2 = 3.50;

  function addRectRing(xMin, xMax, zMin, zMax, ixMin, ixMax, izMin, izMax, yBot, height, mat, shadow = true) {
    const yc = yBot + height * 0.5;
    const totalW = xMax - xMin;
    const midD = izMax - izMin;
    addBox(root, totalW, height, izMin - zMin, mat, (xMin + xMax) * 0.5, yc, (zMin + izMin) * 0.5, shadow);
    addBox(root, totalW, height, zMax - izMax, mat, (xMin + xMax) * 0.5, yc, (izMax + zMax) * 0.5, shadow);
    addBox(root, ixMin - xMin, height, midD, mat, (xMin + ixMin) * 0.5, yc, (izMin + izMax) * 0.5, shadow);
    addBox(root, xMax - ixMax, height, midD, mat, (ixMax + xMax) * 0.5, yc, (izMin + izMax) * 0.5, shadow);
  }

  function addCovePerimeter(x0, x1, z0, z1, yLipTop, yCeilingAbove) {
    const w = x1 - x0;
    const d = z1 - z0;
    const cx = (x0 + x1) * 0.5;
    const cz = (z0 + z1) * 0.5;
    const riserH = yCeilingAbove - yLipTop;

    // 4 luminous continuous golden LED strips tucked visibly inside the recessed trough
    const yStrip = yLipTop + 0.012;
    addBox(root, w, 0.020, 0.022, coveLedMat, cx, yStrip, z0 + 0.020, false);
    addBox(root, w, 0.020, 0.022, coveLedMat, cx, yStrip, z1 - 0.020, false);
    addBox(root, 0.022, 0.020, d, coveLedMat, x0 + 0.020, yStrip, cz, false);
    addBox(root, 0.022, 0.020, d, coveLedMat, x1 - 0.020, yStrip, cz, false);

    // Upward golden wash grazing the 4 inner riser walls
    const wy = yLipTop + riserH * 0.5;
    const addVertWash = (pw, px, pz, ry) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, riserH), coveWashMat);
      m.position.set(px, wy, pz);
      m.rotation.y = ry;
      root.add(m);
    };
    addVertWash(w, cx, z0 + 0.005, 0);
    addVertWash(w, cx, z1 - 0.005, Math.PI);
    addVertWash(d, x0 + 0.005, cz, Math.PI / 2);
    addVertWash(d, x1 - 0.005, cz, -Math.PI / 2);

    // Horizontal golden spill grazing the underside of the ceiling plane just above the cove!
    const spill = 0.20;
    const hy = yCeilingAbove - 0.003;
    const addHorizWash = (pw, ph, px, pz, rz) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), coveWashMat);
      m.position.set(px, hy, pz);
      m.rotation.x = Math.PI / 2;
      m.rotation.z = rz;
      root.add(m);
    };
    addHorizWash(w, spill, cx, z0 + spill * 0.5, Math.PI);
    addHorizWash(w, spill, cx, z1 - spill * 0.5, 0);
    addHorizWash(d, spill, x0 + spill * 0.5, cz, Math.PI / 2);
    addHorizWash(d, spill, x1 - spill * 0.5, cz, -Math.PI / 2);
  }

  // =========================================================================
  // 1. OUTER PERIMETER SOFFIT + STEPPED WALL CROWN MOLDING + PINPOINT DOWNLIGHTS
  // =========================================================================
  const T1_X0 = 0.56, T1_X1 = 3.94;
  const T1_Z0 = 0.58, T1_Z1 = 5.52;

  addRectRing(0.0, 4.50, 0.0, 6.10, T1_X0, T1_X1, T1_Z0, T1_Z1, Y0, 0.055, plaster, true);

  // Crisp architectural crown molding along perimeter walls
  addBox(root, 0.045, 0.024, 6.10, plaster, 0.022, Y0 - 0.012, 3.05, false);
  addBox(root, 0.022, 0.016, 6.10, trim,    0.011, Y0 - 0.030, 3.05, false);
  addBox(root, 4.50,  0.024, 0.045, plaster, 2.25, Y0 - 0.012, 6.078, false);
  addBox(root, 4.50,  0.016, 0.022, trim,    2.25, Y0 - 0.030, 6.089, false);
  addBox(root, 0.045, 0.024, 1.60, plaster, 4.478, Y0 - 0.012, 5.30, false);

  // Tier 1 cove lip + warm indirect-lit riser wall going up from Y0 to Y1
  addRectRing(T1_X0 - 0.045, T1_X1 + 0.045, T1_Z0 - 0.045, T1_Z1 + 0.045,
              T1_X0 - 0.008, T1_X1 + 0.008, T1_Z0 - 0.008, T1_Z1 + 0.008, Y0 + 0.055, 0.024, plaster, false);
  addRectRing(T1_X0 - 0.13, T1_X1 + 0.13, T1_Z0 - 0.13, T1_Z1 + 0.13,
              T1_X0 - 0.075, T1_X1 + 0.075, T1_Z0 - 0.075, T1_Z1 + 0.075, Y0 + 0.055, Y1 - Y0 - 0.055, warmRiserMat, false);

  addCovePerimeter(T1_X0 - 0.07, T1_X1 + 0.07, T1_Z0 - 0.07, T1_Z1 + 0.07, Y0 + 0.055, Y1);

  // 14 luminous frameless recessed warm-white pinpoint LED downlights around perimeter soffit
  const downlightCoords = [
    [0.28, 0.90], [0.28, 2.33], [0.28, 3.77], [0.28, 5.20],
    [4.22, 0.90], [4.22, 2.33], [4.22, 3.77], [4.22, 5.20],
    [1.25, 0.51], [2.25, 0.51], [3.25, 0.51],
    [1.25, 5.81], [2.25, 5.81], [3.25, 5.81],
  ];
  for (const [dx, dz] of downlightCoords) {
    const trimRing = new THREE.Mesh(new THREE.RingGeometry(0.022, 0.032, 20), trim);
    trimRing.rotation.x = Math.PI / 2;
    trimRing.position.set(dx, Y0 - 0.001, dz);
    root.add(trimRing);
    // Bright warm LED lens cleanly visible from oblique angles
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.022, 18), mats.downlightLensMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(dx, Y0 - 0.0015, dz);
    root.add(lens);
    // Soft pinpoint halo glow disc
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.11), pinGlowMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.set(dx, Y0 - 0.003, dz);
    root.add(halo);
  }

  for (const pz of [0.56, 3.96]) {
    const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.016, 28), mats.chandelierBrassMat);
    rose.position.set(4.096, Y0 - 0.006, pz);
    root.add(rose);
  }

  // =========================================================================
  // 2. TIER 2 STEPPED PLASTER CORNICE + INNER COVE LIGHTING
  // =========================================================================
  const T2_X0 = 0.78, T2_X1 = 3.72;
  const T2_Z0 = 0.80, T2_Z1 = 5.30;

  addRectRing(T1_X0 - 0.13, T1_X1 + 0.13, T1_Z0 - 0.13, T1_Z1 + 0.13,
              T2_X0, T2_X1, T2_Z0, T2_Z1, Y1, 0.045, plaster, false);

  // Double stepped architectural cornice molding beads along Tier 2 inner perimeter
  addRectRing(T2_X0 - 0.05, T2_X1 + 0.05, T2_Z0 - 0.05, T2_Z1 + 0.05,
              T2_X0 - 0.02, T2_X1 + 0.02, T2_Z0 - 0.02, T2_Z1 + 0.02, Y1 - 0.014, 0.014, trim, false);
  addRectRing(T2_X0 - 0.025, T2_X1 + 0.025, T2_Z0 - 0.025, T2_Z1 + 0.025,
              T2_X0, T2_X1, T2_Z0, T2_Z1, Y1 - 0.026, 0.012, plaster, false);

  // Tier 2 cove lip + warm indirect-lit riser wall up to chevron wood ceiling (Y1..Y2)
  addRectRing(T2_X0 - 0.045, T2_X1 + 0.045, T2_Z0 - 0.045, T2_Z1 + 0.045,
              T2_X0 - 0.008, T2_X1 + 0.008, T2_Z0 - 0.008, T2_Z1 + 0.008, Y1 + 0.045, 0.022, plaster, false);
  addRectRing(T2_X0 - 0.12, T2_X1 + 0.12, T2_Z0 - 0.12, T2_Z1 + 0.12,
              T2_X0 - 0.075, T2_X1 + 0.075, T2_Z0 - 0.075, T2_Z1 + 0.075, Y1 + 0.045, Y2 - Y1 - 0.045, warmRiserMat, false);

  addCovePerimeter(T2_X0 - 0.07, T2_X1 + 0.07, T2_Z0 - 0.07, T2_Z1 + 0.07, Y1 + 0.045, Y2);

  // =========================================================================
  // 3. CENTRAL RECESSED HONEY-OAK CHEVRON WOOD CEILING + WATERTIGHT ROOF CAP
  // =========================================================================
  const chevronTex = createChevronWoodTextures();
  const chevronWoodMat = new THREE.MeshStandardMaterial({
    map: chevronTex.map,
    bumpMap: chevronTex.bumpMap,
    bumpScale: 0.003,
    roughnessMap: chevronTex.roughnessMap,
    roughness: 0.64,
    metalness: 0.02,
    envMapIntensity: 0.45,
  });

  const woodW = (T2_X1 - T2_X0) + 0.16;
  const woodD = (T2_Z1 - T2_Z0) + 0.16;
  const chevronPlane = new THREE.Mesh(new THREE.PlaneGeometry(woodW, woodD), chevronWoodMat);
  chevronPlane.rotation.x = Math.PI / 2;
  chevronPlane.position.set(2.25, Y2, 3.05);
  chevronPlane.receiveShadow = true;
  root.add(chevronPlane);

  const roofCap = addBox(root, 4.54, 0.12, 6.14, plaster, 2.25, Y2 + 0.07, 3.05, true);
  roofCap.receiveShadow = false;
  addBox(root, 0.10, Y2 - Y0 + 0.12, 6.14, plaster, -0.05, (Y0 + Y2 + 0.12) * 0.5, 3.05, true);
  addBox(root, 0.10, Y2 - Y0 + 0.12, 6.14, plaster,  4.55, (Y0 + Y2 + 0.12) * 0.5, 3.05, true);
  addBox(root, 4.54, Y2 - Y0 + 0.12, 0.10, plaster,  2.25, (Y0 + Y2 + 0.12) * 0.5, -0.05, true);
  addBox(root, 4.54, Y2 - Y0 + 0.12, 0.10, plaster,  2.25, (Y0 + Y2 + 0.12) * 0.5,  6.15, true);

  // =========================================================================
  // 4. TWO 90°-ROTATED COLLINEAR INFINITY CHANDELIERS + CENTER CEILING FAN
  // =========================================================================
  const opalMat = new THREE.MeshStandardMaterial({
    color: 0xfffaf0,
    emissive: new THREE.Color(0xffe8c2),
    emissiveIntensity: 1.55,
    roughness: 0.24,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const cableMat = new THREE.MeshStandardMaterial({
    color: 0x6b6052,
    roughness: 0.35,
    metalness: 0.85,
  });

  const sharedRibbon = buildInfinityRibbonGeometries();
  const DROP_Y = 2.93;

  for (const cz of [1.54, 4.56]) {
    const ch = createInfinityChandelier(sharedRibbon, mats, opalMat, cableMat, Y2, DROP_Y);
    ch.position.set(2.25, Y2, cz);
    ch.rotation.y = Math.PI / 2;
    root.add(ch);
  }

  const { fanGroup, fanRotor } = createLuxuryCeilingFan(mats);
  fanGroup.position.set(2.25, Y2, 3.05);
  root.add(fanGroup);

  // =========================================================================
  // 5. BALANCED ARCHITECTURAL LIGHTING
  // =========================================================================
  addCircuitLight('chandelier', 0xffe4be, 1.05, 8.8, 1.8, 2.25, 2.74, 1.54, root);
  addCircuitLight('chandelier', 0xffe4be, 1.05, 8.8, 1.8, 2.25, 2.74, 4.56, root);
  addCircuitLight('coves', 0xffd89c, 0.65, 6.5, 2.0, 2.25, 3.18, 1.85, root);
  addCircuitLight('coves', 0xffd89c, 0.65, 6.5, 2.0, 2.25, 3.18, 4.25, root);

  return {
    fanRotor,
    setChandelierVisual(on, moodBoost = 1.0) {
      opalMat.emissiveIntensity = on ? 1.55 * moodBoost : 0.04;
      opalMat.color.setHex(on ? 0xfffaf0 : 0xd9d2c5);
    },
    setCoveVisual(on, moodBoost = 1.0) {
      if (on) {
        coveLedMat.color.setRGB(2.4 * Math.max(0.85, moodBoost), 1.72 * Math.max(0.85, moodBoost), 0.88 * Math.max(0.85, moodBoost));
        coveWashMat.opacity = Math.min(0.92, 0.78 * Math.max(0.85, moodBoost));
        warmRiserMat.emissiveIntensity = 0.24 * Math.max(0.85, moodBoost);
        pinGlowMat.opacity = Math.min(0.98, 0.92 * Math.max(0.85, moodBoost));
      } else {
        coveLedMat.color.setHex(0x50463b);
        coveWashMat.opacity = 0.0;
        warmRiserMat.emissiveIntensity = 0.0;
        pinGlowMat.opacity = 0.0;
      }
    },
  };
}
