import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { BED, SUITE_W } from './layout.js';

// Fitted baseline dimensions matching the actual transformed Blender
// Nightstand_Body / Nightstand_Seams / Lamp_CeramicBase geometry after
// dressFurniture() + fitBed(). When live meshes exist inside `suite`,
// exact vertex bounds override these defaults automatically.
const FALLBACK_NIGHTSTANDS = [
  {
    id: 'North',
    side: -1,
    minX: 4.0031,
    maxX: 4.4289,
    minZ: 0.8688,
    maxZ: 1.4357,
    topY: 0.520,
    botY: 0.220,
    curvedOuter: true,
    arcZ: 1.031,
    seamsZ: [1.054, 1.245],
    drawerRangeZ: [1.054, 1.426],
    wallCordX: 4.420,
    lamp: { cx: 4.2001, cz: 1.2169, r: 0.0565 },
  },
  {
    id: 'South',
    side: 1,
    minX: 3.9978,
    maxX: 4.4342,
    minZ: 3.300,
    maxZ: 3.9134,
    topY: 0.520,
    botY: 0.220,
    curvedOuter: false,
    arcZ: null,
    seamsZ: [3.525, 3.717],
    drawerRangeZ: [3.333, 3.903],
    wallCordX: 4.415,
    lamp: { cx: 4.2136, cz: 3.6173, r: 0.0572 },
  },
];

// Bullnosed travertine/Calacatta cap wraps cleanly over the cabinet's
// 0.513..0.520 top bevel (10 mm total thickness, zero z-fighting, topY = 0.526).
const CAP_THICK = 0.010;
const CAP_TOP_Y = 0.526;
const CAP_BOT_Y = CAP_TOP_Y - CAP_THICK;
const CAP_OVERHANG = 0.003;

/**
 * Generates a subtle warm linear travertine/Calacatta bump map so the honed
 * stone top catches low bedside grazing light with fine mineral grain.
 */
function createStoneGrainBump() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  let seed = 51207;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Soft banded linear veining + honed micro-pores
  for (let i = 0; i < 42; i++) {
    const y = rand() * size;
    const h = 1.5 + rand() * 5.0;
    const tone = Math.round(112 + rand() * 34);
    ctx.fillStyle = `rgba(${tone},${tone},${tone},0.22)`;
    ctx.fillRect(0, y, size, h);
  }
  for (let i = 0; i < 240; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 4 + rand() * 18;
    const h = 0.7 + rand() * 1.4;
    const dark = rand() > 0.35;
    ctx.fillStyle = dark ? 'rgba(92,92,92,0.16)' : 'rgba(155,155,155,0.14)';
    ctx.fillRect(x, y, w, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 1.5);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates a subtle radial brushed-metal anisotropy bump map for champagne-brass
 * drawer pulls and the machined lamp ring collar.
 */
function createBrushedMetalBump() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  let seed = 8831;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let y = 0; y < size; y++) {
    const v = Math.round(114 + rand() * 28);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, size, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates a subtle braided-fabric diagonal weave texture for the lamp power cord.
 */
function createBraidedCordTextures() {
  const size = 128;
  const col = document.createElement('canvas');
  col.width = col.height = size;
  const cCtx = col.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = bump.height = size;
  const bCtx = bump.getContext('2d');

  cCtx.fillStyle = '#3a3028';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#606060';
  bCtx.fillRect(0, 0, size, size);

  const step = 16;
  for (let y = -size; y < size * 2; y += step) {
    cCtx.strokeStyle = '#53463b';
    cCtx.lineWidth = 4.5;
    cCtx.beginPath();
    cCtx.moveTo(0, y);
    cCtx.lineTo(size, y + size * 0.5);
    cCtx.stroke();

    cCtx.strokeStyle = '#2d251f';
    cCtx.lineWidth = 3.5;
    cCtx.beginPath();
    cCtx.moveTo(0, y + step * 0.5);
    cCtx.lineTo(size, y + step * 0.5 - size * 0.5);
    cCtx.stroke();

    bCtx.strokeStyle = '#d0d0d0';
    bCtx.lineWidth = 4.5;
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(size, y + size * 0.5);
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(16, 2);

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(16, 2);

  return { map, bumpMap };
}

/**
 * Generates a soft feathered rounded-rectangle contact shadow decal texture
 * so floating nightstands ground naturally on the pale oak floor.
 */
function createContactShadowTexture(curvedNorth = false) {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  // Build layered blurred silhouette descending in opacity toward outer edges
  const drawPill = (padX, padY, alpha) => {
    const x0 = padX;
    const x1 = w - padX;
    const y0 = padY;
    const y1 = h - padY;
    const rTop = curvedNorth ? (x1 - x0) * 0.44 : 26;
    const rBot = 24;

    ctx.fillStyle = `rgba(34,24,16,${alpha})`;
    ctx.beginPath();
    ctx.moveTo(x0 + rBot, y1);
    ctx.lineTo(x1 - rBot, y1);
    ctx.quadraticCurveTo(x1, y1, x1, y1 - rBot);
    ctx.lineTo(x1, y0 + rTop);
    if (curvedNorth) {
      ctx.ellipse((x0 + x1) * 0.5, y0 + rTop, (x1 - x0) * 0.5, rTop, 0, 0, Math.PI, true);
    } else {
      ctx.quadraticCurveTo(x1, y0, x1 - rTop, y0);
      ctx.lineTo(x0 + rTop, y0);
      ctx.quadraticCurveTo(x0, y0, x0, y0 + rTop);
    }
    ctx.lineTo(x0, y1 - rBot);
    ctx.quadraticCurveTo(x0, y1, x0 + rBot, y1);
    ctx.closePath();
    ctx.fill();
  };

  ctx.filter = 'blur(22px)';
  drawPill(44, 42, 0.24);
  ctx.filter = 'blur(13px)';
  drawPill(52, 50, 0.26);
  ctx.filter = 'blur(6px)';
  drawPill(62, 58, 0.20);
  ctx.filter = 'none';

  // Ensure edges fade strictly to alpha=0 so the quad boundary never reads
  const fade = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.26, w * 0.5, h * 0.5, w * 0.49);
  fade.addColorStop(0, 'rgba(0,0,0,1)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 2;
  return tex;
}

/**
 * Normalizes planar top/side UVs in world meters so stone veining flows
 * seamlessly across the slab top and bullnosed edges.
 */
function applyWorldStoneUVs(geo, cx, cz) {
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  if (!pos || !nrm || !uv) return;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(nrm.getX(i));
    const ny = Math.abs(nrm.getY(i));
    if (ny > 0.45) {
      uv.setXY(i, (x + cx) * 1.15, (z + cz) * 1.15);
    } else if (nx > 0.5) {
      uv.setXY(i, (z + cz) * 1.15, y * 1.8);
    } else {
      uv.setXY(i, (x + cx) * 1.15, y * 1.8);
    }
  }
  uv.needsUpdate = true;
}

/**
 * Reads live fitted nightstand & lamp coordinates directly from the scene
 * graph so every millimeter matches the rendered Blender GLB even if layout
 * shifts. Falls back cleanly to FALLBACK_NIGHTSTANDS if absent.
 */
function measureNightstands(suite) {
  const specs = FALLBACK_NIGHTSTANDS.map((s) => ({
    ...s,
    seamsZ: [...s.seamsZ],
    drawerRangeZ: [...s.drawerRangeZ],
    lamp: { ...s.lamp },
  }));

  if (!suite) return specs;
  suite.updateMatrixWorld(true);

  const bedPlinth = suite.getObjectByName('Bed_Plinth');
  let bedMaxZ = BED.maxZ;
  if (bedPlinth?.isMesh) {
    const box = new THREE.Box3().setFromObject(bedPlinth);
    if (isFinite(box.max.z)) bedMaxZ = box.max.z;
  }

  const v = new THREE.Vector3();
  const body = suite.getObjectByName('Nightstand_Body');
  if (body?.isMesh && body.geometry?.attributes?.position) {
    const pos = body.geometry.attributes.position;
    const mat = body.matrixWorld;
    const bounds = [
      { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity, minY: Infinity, maxY: -Infinity, count: 0 },
      { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity, minY: Infinity, maxY: -Infinity, count: 0 },
    ];
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mat);
      const b = bounds[v.z < BED.centerZ ? 0 : 1];
      if (v.x < b.minX) b.minX = v.x;
      if (v.x > b.maxX) b.maxX = v.x;
      if (v.z < b.minZ) b.minZ = v.z;
      if (v.z > b.maxZ) b.maxZ = v.z;
      if (v.y < b.minY) b.minY = v.y;
      if (v.y > b.maxY) b.maxY = v.y;
      b.count++;
    }
    for (let i = 0; i < 2; i++) {
      const b = bounds[i];
      if (b.count < 20) continue;
      specs[i].minX = b.minX;
      specs[i].maxX = b.maxX;
      specs[i].maxZ = b.maxZ;
      specs[i].topY = b.maxY;
      specs[i].botY = b.minY;
      if (i === 0) {
        specs[i].minZ = b.minZ;
      } else {
        // Keep the south overlay clear of the upholstered bed plinth.
        specs[i].minZ = Math.max(b.minZ, bedMaxZ + 0.002);
      }
    }
  }

  const lamp = suite.getObjectByName('Lamp_CeramicBase');
  if (lamp?.isMesh && lamp.geometry?.attributes?.position) {
    const pos = lamp.geometry.attributes.position;
    const mat = lamp.matrixWorld;
    const groups = [[], []];
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mat);
      if (v.y < 0.526) {
        groups[v.z < BED.centerZ ? 0 : 1].push([v.x, v.z]);
      }
    }
    for (let i = 0; i < 2; i++) {
      const pts = groups[i];
      if (pts.length < 12) continue;
      let sx = 0;
      let sz = 0;
      for (const [px, pz] of pts) {
        sx += px;
        sz += pz;
      }
      const cx = sx / pts.length;
      const cz = sz / pts.length;
      let maxR = 0;
      for (const [px, pz] of pts) {
        const d = Math.hypot(px - cx, pz - cz);
        if (d > maxR) maxR = d;
      }
      specs[i].lamp = { cx, cz, r: maxR };
    }
  }

  return specs;
}

/**
 * Builds the bullnosed honed travertine / Calacatta stone top cap for a nightstand.
 * Uses an exact D-shaped beveled ExtrudeGeometry for the curved north nightstand
 * and a softly bullnosed RoundedBoxGeometry for the rectangular south nightstand.
 */
function buildStoneTopCap(spec, stoneMat, bronzeShadowMat) {
  const g = new THREE.Group();
  g.name = `Nightstand_StoneCap_${spec.id}`;

  const x0 = spec.minX - CAP_OVERHANG;
  const x1 = Math.min(SUITE_W - 0.003, spec.maxX + 0.002);
  const z0 = spec.curvedOuter ? spec.minZ - CAP_OVERHANG : spec.minZ;
  const z1 = spec.curvedOuter ? spec.maxZ + 0.002 : spec.maxZ + CAP_OVERHANG;
  const w = x1 - x0;
  const d = z1 - z0;
  const cx = (x0 + x1) * 0.5;
  const cz = (z0 + z1) * 0.5;

  if (spec.curvedOuter) {
    const bt = 0.0028;
    const bs = 0.0028;
    const coreH = CAP_THICK - bt * 2;
    const halfW = w * 0.5 - bs;
    const halfD = d * 0.5 - bs;
    const cornerR = 0.005;

    // Shape XY -> world (X, -Z) after rotateX(-PI/2)
    const arcWorldZ = spec.arcZ;
    const arcY = -(arcWorldZ - cz);
    const rz = Math.max(0.06, halfD - arcY);

    const shape = new THREE.Shape();
    shape.moveTo(-halfW + cornerR, -halfD);
    shape.lineTo(halfW - cornerR, -halfD);
    shape.quadraticCurveTo(halfW, -halfD, halfW, -halfD + cornerR);
    shape.lineTo(halfW, arcY);

    const segs = 28;
    for (let i = 1; i <= segs; i++) {
      const theta = (i / segs) * Math.PI;
      shape.lineTo(Math.cos(theta) * halfW, arcY + Math.sin(theta) * rz);
    }

    shape.lineTo(-halfW, -halfD + cornerR);
    shape.quadraticCurveTo(-halfW, -halfD, -halfW + cornerR, -halfD);
    shape.closePath();

    const slabGeo = new THREE.ExtrudeGeometry(shape, {
      depth: coreH,
      bevelEnabled: true,
      bevelThickness: bt,
      bevelSize: bs,
      bevelSegments: 5,
      curveSegments: 24,
    });
    slabGeo.rotateX(-Math.PI * 0.5);
    applyWorldStoneUVs(slabGeo, cx, cz);

    const slab = new THREE.Mesh(slabGeo, stoneMat);
    slab.name = `Nightstand_StoneSlab_${spec.id}`;
    slab.position.set(cx, CAP_BOT_Y + bt, cz);
    slab.castShadow = true;
    slab.receiveShadow = true;
    g.add(slab);

    // Delicate dark-bronze shadow reveal bead tucked under the front stone lip
    const revealLen = spec.maxZ - spec.arcZ + 0.002;
    const reveal = new THREE.Mesh(
      new RoundedBoxGeometry(0.003, 0.0022, revealLen, 1, 0.0005),
      bronzeShadowMat
    );
    reveal.position.set(spec.minX - 0.0008, CAP_BOT_Y - 0.0008, (spec.arcZ + spec.maxZ) * 0.5);
    g.add(reveal);
  } else {
    const slabGeo = new RoundedBoxGeometry(w, CAP_THICK, d, 4, 0.0034);
    applyWorldStoneUVs(slabGeo, cx, cz);

    const slab = new THREE.Mesh(slabGeo, stoneMat);
    slab.name = `Nightstand_StoneSlab_${spec.id}`;
    slab.position.set(cx, (CAP_BOT_Y + CAP_TOP_Y) * 0.5, cz);
    slab.castShadow = true;
    slab.receiveShadow = true;
    g.add(slab);

    // Shadow reveal bead tucked under front and outer south overhang edges
    const frontReveal = new THREE.Mesh(
      new RoundedBoxGeometry(0.003, 0.0022, d - 0.008, 1, 0.0005),
      bronzeShadowMat
    );
    frontReveal.position.set(spec.minX - 0.0008, CAP_BOT_Y - 0.0008, cz);
    g.add(frontReveal);

    const sideReveal = new THREE.Mesh(
      new RoundedBoxGeometry(w - 0.008, 0.0022, 0.003, 1, 0.0005),
      bronzeShadowMat
    );
    sideReveal.position.set(cx, CAP_BOT_Y - 0.0008, spec.maxZ + 0.0008);
    g.add(sideReveal);
  }

  return g;
}

/**
 * Builds sleek recessed brushed champagne-brass drawer lip pulls along the front
 * (minX) face, hairline seam inlays, lower base reveal, and vertical dark-bronze
 * corner fillet trim on square exposed cabinet edges.
 */
function buildMillworkHardware(spec, brassMat, bronzeMat) {
  const g = new THREE.Group();
  g.name = `Nightstand_Hardware_${spec.id}`;

  const frontX = spec.minX;
  const seamStartZ = spec.drawerRangeZ[0];
  const seamEndZ = spec.drawerRangeZ[1];

  // Continuous recessed dark-bronze upper finger-grip shadow channel
  const channelLen = seamEndZ - seamStartZ;
  const channelZ = (seamStartZ + seamEndZ) * 0.5;
  const gripChannel = new THREE.Mesh(
    new RoundedBoxGeometry(0.0032, 0.0095, channelLen, 1, 0.0006),
    bronzeMat
  );
  gripChannel.position.set(frontX - 0.0006, 0.506, channelZ);
  gripChannel.receiveShadow = true;
  g.add(gripChannel);

  // Build individual bay spans delimited by Nightstand_Seams verticals
  const edges = [seamStartZ, ...spec.seamsZ.filter((z) => z > seamStartZ + 0.03 && z < seamEndZ - 0.03), seamEndZ];
  for (let i = 0; i < edges.length - 1; i++) {
    const a = edges[i];
    const b = edges[i + 1];
    const bayW = b - a;
    if (bayW < 0.09) continue;

    const pullLen = bayW - 0.038;
    const pullZ = (a + b) * 0.5;

    // Back mounting escutcheon sitting inside the shadow reveal
    const backPlate = new THREE.Mesh(
      new RoundedBoxGeometry(0.0018, 0.0068, pullLen + 0.006, 2, 0.0006),
      bronzeMat
    );
    backPlate.position.set(frontX - 0.0018, 0.5052, pullZ);
    g.add(backPlate);

    // Sculpted brushed champagne-brass J-profile lip pull bar
    const lipBar = new THREE.Mesh(
      new RoundedBoxGeometry(0.0062, 0.0038, pullLen, 3, 0.0011),
      brassMat
    );
    lipBar.position.set(frontX - 0.0044, 0.5022, pullZ);
    lipBar.castShadow = true;
    lipBar.receiveShadow = true;
    g.add(lipBar);

    // Delicate top return flange catching downward bedside lamp specular highlight
    const topLip = new THREE.Mesh(
      new RoundedBoxGeometry(0.0046, 0.0018, pullLen - 0.002, 2, 0.0005),
      brassMat
    );
    topLip.position.set(frontX - 0.0036, 0.5078, pullZ);
    g.add(topLip);

    // Chamfered brass end stops flanking each recessed pull
    for (const dir of [-1, 1]) {
      const cap = new THREE.Mesh(
        new RoundedBoxGeometry(0.0052, 0.0062, 0.0028, 2, 0.0007),
        brassMat
      );
      cap.position.set(frontX - 0.0036, 0.5048, pullZ + dir * (pullLen * 0.5 + 0.001));
      g.add(cap);
    }
  }

  // Hairline brushed champagne-brass vertical seam inlays aligned with Nightstand_Seams
  for (const sz of spec.seamsZ) {
    const inlay = new THREE.Mesh(
      new RoundedBoxGeometry(0.0024, 0.268, 0.0016, 1, 0.0003),
      brassMat
    );
    inlay.position.set(frontX - 0.0011, 0.365, sz);
    g.add(inlay);
  }

  // Subtle lower horizontal brushed champagne-brass reveal line above plinth shadow gap
  const lowerTrim = new THREE.Mesh(
    new RoundedBoxGeometry(0.0032, 0.0028, channelLen, 2, 0.0007),
    brassMat
  );
  lowerTrim.position.set(frontX - 0.0011, spec.botY + 0.011, channelZ);
  g.add(lowerTrim);

  // Subtle vertical dark-bronze corner fillet trim on crisp exposed square vertical corners
  const filletH = spec.topY - spec.botY - 0.012; // [0.226..0.514]
  const filletY = (spec.botY + spec.topY) * 0.5;
  const corners = spec.curvedOuter
    ? [
        [spec.minX - 0.0006, spec.maxZ + 0.0004], // bed-side front corner
        [spec.maxX - 0.0012, spec.maxZ + 0.0004], // bed-side rear corner
        [spec.minX - 0.0006, spec.arcZ], // D-curve tangency bead
      ]
    : [
        [spec.minX - 0.0006, spec.maxZ + 0.0004], // outer south front corner
        [spec.maxX - 0.0012, spec.maxZ + 0.0004], // outer south rear corner
        [spec.minX - 0.0006, spec.drawerRangeZ[0]], // bed-side front corner
      ];

  for (const [cx, cz] of corners) {
    const fillet = new THREE.Mesh(
      new RoundedBoxGeometry(0.0044, filletH, 0.0044, 2, 0.0012),
      bronzeMat
    );
    fillet.position.set(cx, filletY, cz);
    fillet.castShadow = true;
    fillet.receiveShadow = true;
    g.add(fillet);
  }

  return g;
}

/**
 * Builds the concealed under-nightstand floating warm 2700K LED strip tucked
 * cleanly inside the bottom plinth overhang at Y = 0.214, plus its dark-bronze
 * anodized diffuser channel and soft warm bounce PointLight.
 */
function buildUnderGlow(spec, ledMat, bronzeMat, ledMeshes, lights) {
  const g = new THREE.Group();
  g.name = `Nightstand_UnderLED_${spec.id}`;

  const ledY = 0.214;
  const housingY = 0.2175;
  const insetX = spec.minX + 0.048;
  const endX = spec.maxX - 0.032;

  const stripSegments = [];
  if (spec.curvedOuter) {
    // Wrap gracefully along the exposed front edge and gently follow the outer D-curve
    const frontLen = spec.maxZ - spec.arcZ - 0.025;
    stripSegments.push({
      w: 0.0085,
      d: frontLen,
      x: insetX,
      z: (spec.arcZ + spec.maxZ) * 0.5 + 0.006,
    });
    // Compact rear-outer arc segment via curved TubeGeometry
    const curvePts = [];
    const rx = (endX - insetX) * 0.5;
    const rz = spec.arcZ - spec.minZ - 0.042;
    const arcCx = (insetX + endX) * 0.5;
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI - (i / 12) * Math.PI * 0.72;
      curvePts.push(new THREE.Vector3(arcCx + Math.cos(a) * rx, ledY, spec.arcZ - Math.sin(a) * rz));
    }
    const arcCurve = new THREE.CatmullRomCurve3(curvePts);
    const arcLed = new THREE.Mesh(new THREE.TubeGeometry(arcCurve, 18, 0.0038, 8, false), ledMat);
    arcLed.name = `Nightstand_LED_Arc_${spec.id}`;
    g.add(arcLed);
    ledMeshes.push(arcLed);
  } else {
    const frontLen = spec.maxZ - spec.minZ - 0.070;
    const midZ = (spec.minZ + spec.maxZ) * 0.5;
    stripSegments.push({ w: 0.0085, d: frontLen, x: insetX, z: midZ });
    // Subtle return along the visible outer south edge
    stripSegments.push({
      w: endX - insetX - 0.040,
      d: 0.0085,
      x: (insetX + endX) * 0.5 - 0.020,
      z: spec.maxZ - 0.042,
    });
  }

  for (let i = 0; i < stripSegments.length; i++) {
    const s = stripSegments[i];
    const channel = new THREE.Mesh(
      new THREE.BoxGeometry(s.w + 0.005, 0.0045, s.d + 0.005),
      bronzeMat
    );
    channel.position.set(s.x, housingY, s.z);
    g.add(channel);

    const diffuser = new THREE.Mesh(
      new THREE.BoxGeometry(s.w, 0.0028, s.d),
      ledMat
    );
    diffuser.name = `Nightstand_LED_Strip_${spec.id}_${i}`;
    diffuser.position.set(s.x, ledY, s.z);
    g.add(diffuser);
    ledMeshes.push(diffuser);
  }

  // Soft warm 2700K indirect bounce onto the pale oak floor and lower contour wall
  const bounceLight = new THREE.PointLight(0xffc278, 0.16, 1.4, 2.0);
  bounceLight.name = `Nightstand_BounceLight_${spec.id}`;
  bounceLight.position.set(
    (spec.minX + spec.maxX) * 0.5 - 0.04,
    0.135,
    (spec.minZ + spec.maxZ) * 0.5 + (spec.curvedOuter ? 0.05 : 0.0)
  );
  g.add(bounceLight);
  lights.push(bounceLight);

  return g;
}

/**
 * Builds the machined brushed champagne-brass collar ring around the ceramic
 * lamp base and a braided fabric power cord curving naturally over the rear
 * travertine edge, behind the floating cabinet, and into a low wall escutcheon.
 */
function buildLampCollarAndCord(spec, brassMat, bronzeMat, cordMat) {
  const g = new THREE.Group();
  g.name = `Nightstand_LampDetail_${spec.id}`;

  const { cx, cz, r } = spec.lamp;
  const rInner = Math.max(0.050, r - 0.002);

  // Machined stepped chamfered brass collar ring seated flush at CAP_TOP_Y (0.526)
  const collarProfile = [
    new THREE.Vector2(rInner - 0.003, 0.0),
    new THREE.Vector2(rInner + 0.0082, 0.0),
    new THREE.Vector2(rInner + 0.0082, 0.0014),
    new THREE.Vector2(rInner + 0.0066, 0.0032),
    new THREE.Vector2(rInner + 0.0044, 0.0038),
    new THREE.Vector2(rInner + 0.0034, 0.0056),
    new THREE.Vector2(rInner + 0.0024, 0.0062),
    new THREE.Vector2(rInner - 0.0012, 0.0058),
    new THREE.Vector2(rInner - 0.0018, 0.0005),
  ];
  const collarGeo = new THREE.LatheGeometry(collarProfile, 48);
  const collar = new THREE.Mesh(collarGeo, brassMat);
  collar.name = `Nightstand_LampCollar_${spec.id}`;
  collar.position.set(cx, CAP_TOP_Y, cz);
  collar.castShadow = true;
  collar.receiveShadow = true;
  g.add(collar);

  // Tiny machined brass strain-relief barrel at rear of the lamp collar
  const exitAngle = spec.side * 0.24; // slight organic turn away from bed
  const exitDirX = Math.cos(exitAngle);
  const exitDirZ = Math.sin(exitAngle);
  const exitX = cx + exitDirX * (rInner + 0.0065);
  const exitZ = cz + exitDirZ * (rInner + 0.0065);

  const grommetGeo = new THREE.CylinderGeometry(0.0038, 0.0046, 0.011, 14);
  grommetGeo.rotateZ(Math.PI * 0.5);
  const grommet = new THREE.Mesh(grommetGeo, brassMat);
  grommet.position.set(exitX + exitDirX * 0.003, CAP_TOP_Y + 0.0034, exitZ + exitDirZ * 0.003);
  grommet.rotation.y = -exitAngle;
  g.add(grommet);

  // Recessed dark-bronze + brushed-brass cable pass-through escutcheon at rear of stone cap
  const passX = Math.min(SUITE_W - 0.024, spec.maxX - 0.020);
  const passZ = cz + spec.side * 0.052;
  const escOuter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0085, 0.0092, 0.0022, 20),
    brassMat
  );
  escOuter.position.set(passX, CAP_TOP_Y + 0.0008, passZ);
  g.add(escOuter);
  const escInner = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0048, 0.0048, 0.0026, 16),
    bronzeMat
  );
  escInner.position.set(passX, CAP_TOP_Y + 0.0009, passZ);
  g.add(escInner);

  // Naturally curving braided fabric power cord:
  // exits collar -> grazes across travertine top -> dips through rear grommet
  // -> drops gently behind floating cabinet -> terminates at low wall escutcheon
  const cordR = 0.0022;
  const topCordY = CAP_TOP_Y + cordR + 0.0002;
  const dropX = spec.wallCordX;
  const dropZ = passZ + spec.side * 0.018;
  const wallTermX = spec.wallCordX - 0.004;
  const wallTermY = 0.145;
  const wallTermZ = passZ + spec.side * 0.042;

  const cordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(exitX + exitDirX * 0.007, CAP_TOP_Y + 0.0032, exitZ + exitDirZ * 0.007),
    new THREE.Vector3(exitX + 0.042, topCordY, exitZ + spec.side * 0.026),
    new THREE.Vector3((exitX + passX) * 0.5 + 0.024, topCordY, passZ - spec.side * 0.016),
    new THREE.Vector3(passX, CAP_TOP_Y + 0.0012, passZ),
    new THREE.Vector3(dropX, 0.44, passZ + spec.side * 0.006),
    new THREE.Vector3(dropX, 0.255, dropZ),
    new THREE.Vector3(dropX - 0.008, 0.185, dropZ + spec.side * 0.012),
    new THREE.Vector3(wallTermX - 0.006, 0.152, wallTermZ - spec.side * 0.008),
    new THREE.Vector3(wallTermX, wallTermY, wallTermZ),
  ]);
  const cordGeo = new THREE.TubeGeometry(cordCurve, 44, cordR, 10, false);
  const cord = new THREE.Mesh(cordGeo, cordMat);
  cord.name = `Nightstand_PowerCord_${spec.id}`;
  cord.castShadow = true;
  cord.receiveShadow = true;
  g.add(cord);

  // Tiny low-profile wall cord-exit escutcheon & flat angled plug near baseboard
  const wallPlate = new THREE.Mesh(
    new RoundedBoxGeometry(0.0055, 0.026, 0.026, 2, 0.0018),
    bronzeMat
  );
  wallPlate.position.set(wallTermX, wallTermY, wallTermZ);
  g.add(wallPlate);

  const wallRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0062, 0.0068, 0.004, 18),
    brassMat
  );
  wallRing.rotation.z = Math.PI * 0.5;
  wallRing.position.set(wallTermX - 0.0028, wallTermY, wallTermZ);
  g.add(wallRing);

  return g;
}

/**
 * Adds bespoke Italian bedside millwork detail to both floating nightstands:
 * 1. Bullnosed honed travertine / Calacatta stone overlay top cap (topY = 0.526)
 * 2. Recessed brushed champagne-brass drawer lip pulls & dark-bronze corner fillets
 * 3. Concealed under-cabinet floating warm 2700K LED strips + bounce PointLights
 * 4. Soft grounded ambient contact shadow decals on the oak floor (Y = 0.002)
 * 5. Machined brass lamp base collar rings + naturally curving braided power cords
 *
 * @param {THREE.Object3D} suite
 * @param {object} mats - Material dictionary from createKidsMaterials()
 * @returns {{ group: THREE.Group, ledMeshes: THREE.Mesh[], lights: THREE.PointLight[], topY: number }}
 */
export function buildNightstandDetail(suite, mats) {
  const group = new THREE.Group();
  group.name = 'KidsNightstandDetail';
  suite.add(group);

  const ledMeshes = [];
  const lights = [];

  // Shared cloned materials — never mutate caller's shared material instances
  const stoneBump = createStoneGrainBump();
  const stoneMat = (mats?.southMarbleMat ? mats.southMarbleMat.clone() : new THREE.MeshPhysicalMaterial());
  stoneMat.lightMap = null;
  stoneMat.aoMap = null;
  stoneMat.color = new THREE.Color(0xf4ede2);
  stoneMat.roughness = 0.34;
  stoneMat.metalness = 0.02;
  stoneMat.clearcoat = 0.28;
  stoneMat.clearcoatRoughness = 0.24;
  stoneMat.bumpMap = stoneBump;
  stoneMat.bumpScale = 0.00055;
  stoneMat.envMapIntensity = 0.72;
  stoneMat.needsUpdate = true;

  const metalBump = createBrushedMetalBump();
  const brassMat = (mats?.champagneChromeMat ? mats.champagneChromeMat.clone() : new THREE.MeshStandardMaterial());
  brassMat.color = new THREE.Color(0xdcc296);
  brassMat.metalness = 0.94;
  brassMat.roughness = 0.22;
  brassMat.bumpMap = metalBump;
  brassMat.bumpScale = 0.00018;
  brassMat.envMapIntensity = 1.72;
  brassMat.needsUpdate = true;

  const bronzeMat = (mats?.darkBronzeMat ? mats.darkBronzeMat.clone() : new THREE.MeshStandardMaterial());
  bronzeMat.color = new THREE.Color(0x2a211b);
  bronzeMat.metalness = 0.84;
  bronzeMat.roughness = 0.28;
  bronzeMat.envMapIntensity = 1.25;
  bronzeMat.needsUpdate = true;

  const ledMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.15, 1.48, 0.70), // Warm 2700K indirect cove tone
    side: THREE.DoubleSide,
  });

  const cordTex = createBraidedCordTextures();
  const cordMat = new THREE.MeshStandardMaterial({
    map: cordTex.map,
    bumpMap: cordTex.bumpMap,
    bumpScale: 0.0009,
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.02,
    envMapIntensity: 0.35,
  });

  const specs = measureNightstands(suite);

  for (const spec of specs) {
    // 1. Honed travertine / Calacatta stone overlay top cap
    group.add(buildStoneTopCap(spec, stoneMat, bronzeMat));

    // 2. Recessed brushed champagne-brass drawer lip pulls & vertical bronze corner fillets
    group.add(buildMillworkHardware(spec, brassMat, bronzeMat));

    // 3. Concealed under-cabinet floating warm 2700K LED strip + bounce PointLight
    group.add(buildUnderGlow(spec, ledMat, bronzeMat, ledMeshes, lights));

    // 4. Soft grounded ambient contact shadow decal on the oak floor (Y = 0.002)
    const shadowTex = createContactShadowTexture(spec.curvedOuter);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const padW = (spec.maxX - spec.minX) + 0.32;
    const padD = (spec.maxZ - spec.minZ) + 0.32;
    const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(padW, padD), shadowMat);
    shadowPlane.name = `Nightstand_ContactShadow_${spec.id}`;
    shadowPlane.rotation.x = -Math.PI * 0.5;
    shadowPlane.position.set(
      (spec.minX + spec.maxX) * 0.5 - 0.02,
      0.002,
      (spec.minZ + spec.maxZ) * 0.5
    );
    group.add(shadowPlane);

    // 5. Machined brass lamp base collar ring + braided fabric power cord
    group.add(buildLampCollarAndCord(spec, brassMat, bronzeMat, cordMat));
  }

  return {
    group,
    ledMeshes,
    lights,
    topY: CAP_TOP_Y,
  };
}
