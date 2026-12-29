import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { NIGHTSTANDS, SUITE_D, SUITE_W } from './layout.js';

// ---------------------------------------------------------------------------
// Procedural High-Resolution Canvas Textures (Brushed Brass, Keypad, OLED, USB)
// ---------------------------------------------------------------------------

function makeBrushedMetalBumpTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 512, 512);

  // Deterministic pseudo-random horizontal anodized/brushed hairline grain
  let seed = 51207;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let y = 0; y < 512; y++) {
    const shade = 114 + Math.floor((rand() - 0.5) * 34);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(0, y, 512, 1);
  }
  for (let i = 0; i < 420; i++) {
    const y = Math.floor(rand() * 512);
    const x = Math.floor(rand() * 512);
    const w = 60 + Math.floor(rand() * 240);
    const a = 0.05 + rand() * 0.14;
    ctx.fillStyle = rand() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
    ctx.fillRect(x, y, w, 1);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function makeKeypadLabelTexture(label, active = false) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 208;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);

  // Hairline engraved top/bottom micro-chamfer accent (subtle sheen feel)
  ctx.strokeStyle = 'rgba(255,246,225,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(28, 12);
  ctx.lineTo(c.width - 28, 12);
  ctx.stroke();

  // Crisp architectural etched typography (Palladiom style, wide letter-spacing)
  ctx.font = '500 54px -apple-system, BlinkMacSystemFont, "Helvetica Neue", "Inter", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const chars = label.split('');
  const tracking = 15;
  let totalW = 0;
  for (let i = 0; i < chars.length; i++) {
    totalW += ctx.measureText(chars[i]).width + (i < chars.length - 1 ? tracking : 0);
  }

  // Right-of-pinhole optical centering
  const startX = 278 - totalW * 0.5;
  const cy = c.height * 0.52;

  // Etched bright highlight micro-bevel underneath text
  ctx.fillStyle = 'rgba(255,245,224,0.34)';
  let x = startX;
  for (const ch of chars) {
    ctx.fillText(ch, x, cy + 2);
    x += ctx.measureText(ch).width + tracking;
  }

  // Dark laser-etched bronze/obsidian glyph core (warmer crisp contrast if active)
  ctx.fillStyle = active ? 'rgba(38,26,14,0.92)' : 'rgba(42,33,24,0.84)';
  x = startX;
  for (const ch of chars) {
    ctx.fillText(ch, x, cy);
    x += ctx.measureText(ch).width + tracking;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeThermostatOledTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Velvety deep obsidian glass panel with subtle warm vignette
  const bg = ctx.createRadialGradient(256, 232, 30, 256, 256, 300);
  bg.addColorStop(0, '#171310');
  bg.addColorStop(0.55, '#0c0a09');
  bg.addColorStop(1, '#060504');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle recessed inner hairline border
  ctx.strokeStyle = 'rgba(220,194,150,0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, 472, 472);

  const cx = 256;
  const cy = 248;
  const r = 166;
  const startA = Math.PI * 0.78;
  const endA = Math.PI * 2.22;
  const valueFrac = 0.44; // ~22°C on 16..30°C range
  const activeA = startA + (endA - startA) * valueFrac;

  // Background comfort arc gauge
  ctx.lineCap = 'round';
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(255,244,228,0.16)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, startA, endA);
  ctx.stroke();

  // Subtle radial tick marks around the arc
  const ticks = 28;
  for (let i = 0; i <= ticks; i++) {
    const t = i / ticks;
    const a = startA + (endA - startA) * t;
    const major = i % 7 === 0;
    const r0 = r - (major ? 19 : 13);
    const r1 = r - 7;
    ctx.strokeStyle = t <= valueFrac
      ? (major ? 'rgba(255,204,126,0.72)' : 'rgba(255,204,126,0.34)')
      : 'rgba(255,244,228,0.14)';
    ctx.lineWidth = major ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }

  // Soft glowing amber-champagne active arc
  ctx.save();
  ctx.shadowColor = 'rgba(255,190,96,0.65)';
  ctx.shadowBlur = 14;
  const arcGrad = ctx.createLinearGradient(cx - r, cy + r * 0.5, cx + r, cy - r * 0.5);
  arcGrad.addColorStop(0, '#ffd48a');
  arcGrad.addColorStop(1, '#fff3dc');
  ctx.strokeStyle = arcGrad;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, r, startA, activeA);
  ctx.stroke();
  ctx.restore();

  // Crisp endpoint glowing bead
  const bx = cx + Math.cos(activeA) * r;
  const by = cy + Math.sin(activeA) * r;
  ctx.save();
  ctx.shadowColor = 'rgba(255,210,130,0.9)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#fff9ee';
  ctx.beginPath();
  ctx.arc(bx, by, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Tiny "SUITE 02" hairline header
  ctx.font = '500 20px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
  ctx.fillStyle = 'rgba(220,194,150,0.62)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VILLA  512  ·  AUTO', cx, 152);

  // Main temperature readout: 22°C
  ctx.font = '300 132px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
  ctx.fillStyle = '#fff7ea';
  ctx.fillText('22', cx - 18, cy - 2);

  ctx.font = '300 48px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
  ctx.fillStyle = 'rgba(255,232,196,0.88)';
  ctx.textAlign = 'left';
  ctx.fillText('°C', cx + 56, cy - 34);

  // Tiny subtle comfort mode label
  ctx.textAlign = 'center';
  ctx.font = '500 21px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
  ctx.fillStyle = 'rgba(255,204,132,0.80)';
  ctx.fillText('COOL  ·  46% RH', cx, cy + 78);

  // Tiny minimalist 3-blade fan icon at bottom center
  const fy = 408;
  ctx.save();
  ctx.translate(cx, fy);
  ctx.fillStyle = 'rgba(255,244,226,0.72)';
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / 3 - 0.35);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(14, -6, 17, -18);
    ctx.quadraticCurveTo(6, -24, 0, -10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#0c0a09';
  ctx.beginPath();
  ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,204,132,0.9)';
  ctx.beginPath();
  ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Touch capacitive minus / plus glyphs
  ctx.strokeStyle = 'rgba(255,242,222,0.58)';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  // Minus
  ctx.beginPath();
  ctx.moveTo(118, fy);
  ctx.lineTo(142, fy);
  ctx.stroke();
  // Plus
  ctx.beginPath();
  ctx.moveTo(370, fy);
  ctx.lineTo(394, fy);
  ctx.moveTo(382, fy - 12);
  ctx.lineTo(382, fy + 12);
  ctx.stroke();

  // Subtle curved cover-glass diagonal specular whisper
  const glass = ctx.createLinearGradient(0, 0, 320, 320);
  glass.addColorStop(0, 'rgba(255,255,255,0.055)');
  glass.addColorStop(0.45, 'rgba(255,255,255,0.015)');
  glass.addColorStop(0.46, 'rgba(255,255,255,0)');
  ctx.fillStyle = glass;
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeDimmerIconTexture(kind) {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 384;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);

  const cx = c.width * 0.5;
  ctx.strokeStyle = 'rgba(42,32,22,0.78)';
  ctx.fillStyle = 'rgba(42,32,22,0.78)';
  ctx.lineCap = 'round';

  // Top + / bottom - micro dimmer dots
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - 10, 62);
  ctx.lineTo(cx + 10, 62);
  ctx.moveTo(cx, 52);
  ctx.lineTo(cx, 72);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - 10, 322);
  ctx.lineTo(cx + 10, 322);
  ctx.stroke();

  if (kind === 'sun') {
    // Minimal architectural sun / main ambient glyph
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(cx, 192, 13, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 20, 192 + Math.sin(a) * 20);
      ctx.lineTo(cx + Math.cos(a) * 27, 192 + Math.sin(a) * 27);
      ctx.stroke();
    }
  } else {
    // Minimal architectural crescent / bedside reading glyph
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(cx + 2, 192, 16, 0.35 * Math.PI, 1.65 * Math.PI, false);
    ctx.arc(cx + 10, 187, 13, 1.48 * Math.PI, 0.52 * Math.PI, true);
    ctx.closePath();
    ctx.stroke();
  }

  ctx.font = '600 18px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(kind === 'sun' ? 'COVE' : 'LAMP', cx, 250);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeUsbLabelTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 384;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);

  ctx.fillStyle = 'rgba(42,32,22,0.82)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 22px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
  ctx.fillText('USB-C', 128, 72);
  ctx.font = '500 18px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
  ctx.fillStyle = 'rgba(42,32,22,0.68)';
  ctx.fillText('PD 65W', 128, 308);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// ---------------------------------------------------------------------------
// Geometry & Wall-Seating Helpers
// ---------------------------------------------------------------------------

function makeBox(w, h, d, r, mat, x = 0, y = 0, z = 0, cast = true, receive = true) {
  const rad = Math.min(r, w * 0.45, h * 0.45, d * 0.45);
  const geo = rad > 0.0002
    ? new RoundedBoxGeometry(w, h, d, 3, rad)
    : new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

function probeRightWallRangeX(suite, centerZ, centerY, halfZ, halfY, fallbackX) {
  const targets = [];
  if (suite) {
    suite.traverse((o) => {
      if (
        o.isMesh &&
        (o.name === 'KidsWall_MarbleSlabs' ||
          o.name === 'KidsWall_ContourLobes' ||
          o.name === 'KidsWall_LowerRipples')
      ) {
        targets.push(o);
      }
    });
  }
  if (!targets.length) return { frontX: fallbackX, backX: SUITE_W };

  suite.updateMatrixWorld(true);
  const raycaster = new THREE.Raycaster();
  const dir = new THREE.Vector3(1, 0, 0);
  const origin = new THREE.Vector3();
  let frontX = Infinity;
  let backX = -Infinity;

  for (const dz of [-halfZ, -halfZ * 0.5, 0, halfZ * 0.5, halfZ]) {
    for (const dy of [-halfY, 0, halfY]) {
      origin.set(3.4, centerY + dy, centerZ + dz);
      raycaster.set(origin, dir);
      const hits = raycaster.intersectObjects(targets, false);
      if (hits.length) {
        const hx = hits[0].point.x;
        if (hx < frontX) frontX = hx;
        if (hx > backX) backX = hx;
      }
    }
  }

  if (!Number.isFinite(frontX)) return { frontX: fallbackX, backX: SUITE_W };
  return { frontX, backX: Math.min(SUITE_W, Math.max(backX + 0.004, frontX + 0.006)) };
}

// ---------------------------------------------------------------------------
// Public Builder: buildHardware(suite, mats) -> { group, ledMeshes }
// ---------------------------------------------------------------------------

export function buildHardware(suite, mats) {
  const group = new THREE.Group();
  group.name = 'KidsArchitecturalHardware';
  const ledMeshes = [];

  // Shared brushed micro-grain texture
  const brushedBump = makeBrushedMetalBumpTexture();

  // Cloned architectural hardware materials (never mutating shared mats.*)
  const brassFrameMat = mats.champagneChromeMat.clone();
  brassFrameMat.color.setHex(0xdcc296);
  brassFrameMat.metalness = 0.94;
  brassFrameMat.roughness = 0.25;
  brassFrameMat.bumpMap = brushedBump;
  brassFrameMat.bumpScale = 0.00035;
  brassFrameMat.envMapIntensity = 1.65;

  const brassButtonMat = mats.champagneChromeMat.clone();
  brassButtonMat.color.setHex(0xe5d0ac);
  brassButtonMat.metalness = 0.92;
  brassButtonMat.roughness = 0.28;
  brassButtonMat.bumpMap = brushedBump;
  brassButtonMat.bumpScale = 0.00028;
  brassButtonMat.envMapIntensity = 1.50;

  const brassBevelMat = mats.champagneChromeMat.clone();
  brassBevelMat.color.setHex(0xedd9b8);
  brassBevelMat.metalness = 0.97;
  brassBevelMat.roughness = 0.14;
  brassBevelMat.envMapIntensity = 1.95;

  const bronzeMat = mats.darkBronzeMat.clone();
  bronzeMat.color.setHex(0x2b231c);
  bronzeMat.metalness = 0.80;
  bronzeMat.roughness = 0.34;
  bronzeMat.envMapIntensity = 1.15;

  const shadowCavityMat = new THREE.MeshStandardMaterial({
    color: 0x100d0a,
    roughness: 0.92,
    metalness: 0.08,
  });

  const socketShutterMat = new THREE.MeshStandardMaterial({
    color: 0x181512,
    roughness: 0.52,
    metalness: 0.16,
    envMapIntensity: 0.55,
  });

  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x1c1917,
    roughness: 0.88,
    metalness: 0.03,
  });

  const usbGoldMat = new THREE.MeshStandardMaterial({
    color: 0xd1a458,
    metalness: 0.95,
    roughness: 0.24,
  });

  const ledAmberMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.65, 1.02, 0.34),
  });

  const ledActiveMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.45, 1.58, 0.52),
  });

  const oledTex = makeThermostatOledTexture();
  const oledGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b0908,
    emissive: 0xffffff,
    emissiveMap: oledTex,
    emissiveIntensity: 1.05,
    roughness: 0.06,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.15,
  });

  const addLedPinhole = (parent, x, y, z, r = 0.00075, active = false) => {
    const bezel = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 1.65, r * 1.65, 0.0012, 16),
      shadowCavityMat
    );
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(x, y, z);
    parent.add(bezel);

    const led = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, 0.0015, 14),
      active ? ledActiveMat : ledAmberMat
    );
    led.rotation.x = Math.PI / 2;
    led.position.set(x, y, z + 0.0003);
    led.name = active ? 'HardwareLED_Active' : 'HardwareLED';
    parent.add(led);
    ledMeshes.push(led);
    return led;
  };

  // Shared helper for crisp etched decals with polygonOffset (zero z-fighting)
  const addDecal = (parent, w, h, tex, x, y, z) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  // Shared helper for building a recessed Indian/Universal 3-pin socket cavity
  const buildUniversalSocket = (parent, cx, cy, zFace) => {
    // Stepped bronze trim bezel around outlet face
    parent.add(makeBox(0.056, 0.064, 0.0032, 0.0025, bronzeMat, cx, cy, zFace - 0.0005, false, true));
    // Satin obsidian shutter insert
    parent.add(makeBox(0.049, 0.057, 0.0026, 0.0018, socketShutterMat, cx, cy, zFace + 0.0004, false, true));
    // Subtle circular molded socket well rim
    const wellRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.0175, 0.0012, 10, 32),
      bronzeMat
    );
    wellRim.position.set(cx, cy - 0.004, zFace + 0.0018);
    parent.add(wellRim);

    // Top earth pin aperture (Indian Type D/M round earth)
    const earth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0038, 0.0038, 0.002, 18),
      shadowCavityMat
    );
    earth.rotation.x = Math.PI / 2;
    earth.position.set(cx, cy + 0.0085, zFace + 0.0013);
    parent.add(earth);

    // Bottom universal L/N apertures (accepts Indian round + Euro + US flat prongs)
    for (const sx of [-1, 1]) {
      const slot = makeBox(0.0072, 0.0032, 0.002, 0.001, shadowCavityMat, cx + sx * 0.0096, cy - 0.0085, zFace + 0.0013, false, false);
      slot.rotation.z = sx * 0.16;
      parent.add(slot);

      const roundPin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0027, 0.0027, 0.0022, 14),
        shadowCavityMat
      );
      roundPin.rotation.x = Math.PI / 2;
      roundPin.position.set(cx + sx * 0.0098, cy - 0.0085, zFace + 0.0013);
      parent.add(roundPin);
    }

    // Subtle safety shutter micro-line at top of socket housing
    parent.add(makeBox(0.018, 0.0035, 0.0024, 0.0008, brassFrameMat, cx, cy + 0.0225, zFace + 0.0016, false, false));
  };

  // Shared helper for a recessed USB-C port with metal tongue & gold contact strip
  const buildUsbCPort = (parent, cx, cy, zFace) => {
    const rim = makeBox(0.0132, 0.0062, 0.0024, 0.0028, brassBevelMat, cx, cy, zFace + 0.0004, false, false);
    const cavity = makeBox(0.0102, 0.0036, 0.0026, 0.0016, shadowCavityMat, cx, cy, zFace + 0.0008, false, false);
    const tongue = makeBox(0.0070, 0.0008, 0.0022, 0.0002, usbGoldMat, cx, cy, zFace + 0.0012, false, false);
    parent.add(rim, cavity, tongue);
  };

  // -------------------------------------------------------------------------
  // 1. MASTER LUTRON PALLADIOM-STYLE 4-GANG SCENE KEYPAD (D1 South Wall)
  //    Back seated on SUITE_D (6.096), front sits near Z = 6.082, facing -Z
  //    X = 3.13 clears D1 portal pillar (3.1804) by 6.4 mm & wardrobe (2.963)
  // -------------------------------------------------------------------------
  const keypad = new THREE.Group();
  keypad.name = 'Hardware_D1_PalladiomKeypad';
  keypad.position.set(3.070, 1.24, SUITE_D);
  keypad.rotation.y = Math.PI; // local +Z -> world -Z (into room)
  group.add(keypad);

  const kpW = 0.088, kpH = 0.140, kpD = 0.009;
  // Recessed shadow-gap mounting collar grounding flush to Z = 6.096 wall
  keypad.add(makeBox(kpW - 0.005, kpH - 0.005, 0.005, 0.0015, bronzeMat, 0, 0, 0.0025));
  // Beveled outer brushed champagne-brass wall frame (88 × 140 × 9 mm, reaching Z = 6.082)
  keypad.add(makeBox(kpW, kpH, kpD, 0.0018, brassFrameMat, 0, 0, 0.005 + kpD * 0.5));
  // Subtle machined inner chamfer lip framing the button well
  keypad.add(makeBox(kpW - 0.010, kpH - 0.010, 0.002, 0.0008, brassBevelMat, 0, 0, 0.0128, false, true));
  // Dark recessed inner cavity behind piano buttons (creates real 1.5 mm shadow gaps)
  const wellW = 0.076, wellH = 0.128;
  keypad.add(makeBox(wellW, wellH, 0.003, 0.0006, shadowCavityMat, 0, 0, 0.0126, false, false));

  const labels = ['ALL', 'DAY', 'RELAX', 'NIGHT'];
  const gap = 0.0015;
  const btnW = wellW - gap * 2;
  const btnH = (wellH - gap * (labels.length + 1)) / labels.length;
  const btnD = 0.0044;

  labels.forEach((label, idx) => {
    const isActive = label === 'DAY';
    const by = wellH * 0.5 - gap - btnH * 0.5 - idx * (btnH + gap);
    const btnGroup = new THREE.Group();
    btnGroup.position.set(0, by, 0.0138);
    btnGroup.rotation.x = -0.014; // whisper-subtle tactile piano tilt
    keypad.add(btnGroup);

    const btn = makeBox(btnW, btnH, btnD, 0.0011, brassButtonMat, 0, 0, 0, true, true);
    btnGroup.add(btn);

    const tex = makeKeypadLabelTexture(label, isActive);
    addDecal(btnGroup, btnW - 0.004, btnH - 0.003, tex, 0, 0, btnD * 0.5 + 0.00022);
    addLedPinhole(btnGroup, -btnW * 0.34, 0, btnD * 0.5 + 0.00005, isActive ? 0.00095 : 0.00072, isActive);
  });

  // -------------------------------------------------------------------------
  // 2. DIGITAL SMART THERMOSTAT / AC TOUCH CONTROLLER (Above D1 Keypad)
  //    Back seated on SUITE_D (6.096), X = 3.13, Y = 1.44, facing -Z
  // -------------------------------------------------------------------------
  const thermo = new THREE.Group();
  thermo.name = 'Hardware_D1_SmartThermostat';
  thermo.position.set(3.070, 1.44, SUITE_D);
  thermo.rotation.y = Math.PI;
  group.add(thermo);

  const thW = 0.088, thH = 0.088, thD = 0.010;
  // Shadow-gap wall mount collar flush to Z = 6.096
  thermo.add(makeBox(thW - 0.006, thH - 0.006, 0.0048, 0.003, shadowCavityMat, 0, 0, 0.0024));
  // Slim anodized matte dark-bronze rounded bezel
  thermo.add(makeBox(thW, thH, thD, 0.0042, bronzeMat, 0, 0, 0.0042 + thD * 0.5));
  // Hairline brushed champagne-brass inner frame fillet
  thermo.add(makeBox(thW - 0.0065, thH - 0.0065, 0.0018, 0.0032, brassBevelMat, 0, 0, 0.0138, false, true));
  // Slight recessed OLED glass panel
  const oledPanel = new THREE.Mesh(
    new RoundedBoxGeometry(thW - 0.010, thH - 0.010, 0.0022, 3, 0.0024),
    shadowCavityMat
  );
  oledPanel.position.set(0, 0, 0.0135);
  thermo.add(oledPanel);

  const oledFace = new THREE.Mesh(
    new THREE.PlaneGeometry(thW - 0.0115, thH - 0.0115),
    oledGlassMat
  );
  oledFace.position.set(0, 0, 0.0148);
  thermo.add(oledFace);

  // Subtle amber status dot tucked into bottom hairline bevel of thermostat bezel
  addLedPinhole(thermo, 0, -thH * 0.455, 0.0147, 0.00055, false);

  // -------------------------------------------------------------------------
  // 3. TWIN BEDSIDE SMART DIMMER + UNIVERSAL POWER + USB-C PLATES
  //    Ray-probed against the right feature wall & lower plaster ripples!
  // -------------------------------------------------------------------------
  const lampIconTex = makeDimmerIconTexture('moon');
  const coveIconTex = makeDimmerIconTexture('sun');
  const usbLabelTex = makeUsbLabelTexture();

  const buildBedsidePlate = (name, centerZ, fallbackX) => {
    const bpW = 0.210, bpH = 0.086, bpD = 0.009;
    const centerY = 0.72;
    const { frontX, backX } = probeRightWallRangeX(suite, centerZ, centerY, bpW * 0.48, bpH * 0.48, fallbackX);

    const plate = new THREE.Group();
    plate.name = name;
    // Anchor group origin at frontX (room-most wall protrusion) facing -X
    plate.position.set(frontX, centerY, centerZ);
    plate.rotation.y = -Math.PI / 2; // local +Z -> world -X, local +X -> world +Z (readable L->R)
    group.add(plate);

    // Thin chamfered dark-bronze mounting collar seated cleanly behind the frame
    const collarDepth = Math.min(0.016, Math.max(0.006, backX - frontX + 0.004));
    plate.add(makeBox(bpW - 0.005, bpH - 0.005, collarDepth, 0.0018, bronzeMat, 0, 0, -collarDepth * 0.5 + 0.002));

    // Outer beveled brushed champagne-brass horizontal trim frame
    plate.add(makeBox(bpW, bpH, bpD, 0.0018, brassFrameMat, 0, 0, 0.0015 + bpD * 0.5));
    // Inner polished chamfer lip
    plate.add(makeBox(bpW - 0.011, bpH - 0.011, 0.0018, 0.0009, brassBevelMat, 0, 0, 0.0098, false, true));
    // Shadow-gap backing well
    plate.add(makeBox(bpW - 0.015, bpH - 0.015, 0.0026, 0.0006, shadowCavityMat, 0, 0, 0.0095, false, false));

    const zFace = 0.0108;

    // Module A (Left): 2-Gang Smart Rocker Dimmers (LAMP / COVE)
    const modX1 = -0.062;
    for (let i = 0; i < 2; i++) {
      const rx = modX1 + (i === 0 ? -0.0155 : 0.0155);
      const rw = 0.029, rh = 0.068, rd = 0.0044;
      const rockerGroup = new THREE.Group();
      rockerGroup.position.set(rx, 0, zFace + 0.0014);
      rockerGroup.rotation.x = i === 0 ? -0.016 : 0.012;
      plate.add(rockerGroup);

      const rocker = makeBox(rw, rh, rd, 0.0011, brassButtonMat, 0, 0, 0, true, true);
      rockerGroup.add(rocker);
      addDecal(rockerGroup, rw - 0.003, rh - 0.004, i === 0 ? lampIconTex : coveIconTex, 0, 0, rd * 0.5 + 0.00022);
      addLedPinhole(rockerGroup, 0, rh * 0.34, rd * 0.5 + 0.00005, 0.00068, i === 0);
    }

    // Hairline vertical machined bronze divider bars separating modules
    plate.add(makeBox(0.0022, 0.069, 0.0035, 0.0004, bronzeMat, -0.029, 0, zFace + 0.0008, false, false));
    plate.add(makeBox(0.0022, 0.069, 0.0035, 0.0004, bronzeMat, 0.041, 0, zFace + 0.0008, false, false));

    // Module B (Center): Indian / Universal 3-Pin Power Socket
    buildUniversalSocket(plate, 0.006, 0, zFace + 0.001);

    // Module C (Right): Dual Fast-Charge USB-C Ports (65W PD)
    const usbX = 0.070;
    plate.add(makeBox(0.050, 0.068, 0.0034, 0.0012, brassButtonMat, usbX, 0, zFace + 0.0009, false, true));
    addDecal(plate, 0.044, 0.064, usbLabelTex, usbX, 0, zFace + 0.0028);
    buildUsbCPort(plate, usbX, 0.0075, zFace + 0.0023);
    buildUsbCPort(plate, usbX, -0.0075, zFace + 0.0023);
    addLedPinhole(plate, usbX + 0.017, 0.024, zFace + 0.0028, 0.00058, false);
  };

  const northZ = (NIGHTSTANDS[0].minZ + NIGHTSTANDS[0].maxZ) * 0.5;
  const southZ = (NIGHTSTANDS[1].minZ + NIGHTSTANDS[1].maxZ) * 0.5;
  buildBedsidePlate('Hardware_BedsidePlate_North', northZ, 4.421);
  buildBedsidePlate('Hardware_BedsidePlate_South', southZ, 4.385);

  // -------------------------------------------------------------------------
  // 4. HEAVY BRUSHED CHAMPAGNE-BRASS MAGNETIC FLOOR DOORSTOP + RUBBER DOME
  //    Verified D1 90°-open bottom lock edge: X ∈ [4.144, 4.234], Z = 5.117
  //    Mounted flush on oak floor (Y = 0..0.042) at (X = 4.189, Z = 5.094)
  //    Rubber dome bumper extends along +Z to kiss Z = 5.117 (zero clip!)
  // -------------------------------------------------------------------------
  const doorstop = new THREE.Group();
  doorstop.name = 'Hardware_D1_MagneticFloorDoorstop';
  doorstop.position.set(4.189, 0, 5.094);
  group.add(doorstop);

  // Lathe-turned sculpted heavy champagne-brass dome profile (0..42 mm high)
  const lathePts = [
    new THREE.Vector2(0.000, 0.0000),
    new THREE.Vector2(0.0245, 0.0000),
    new THREE.Vector2(0.0245, 0.0026),
    new THREE.Vector2(0.0222, 0.0054), // chamfered plinth skirt
    new THREE.Vector2(0.0196, 0.0054), // recessed shadow groove
    new THREE.Vector2(0.0196, 0.0072),
    new THREE.Vector2(0.0185, 0.0090),
    new THREE.Vector2(0.0168, 0.0260), // subtle tapered CNC tower
    new THREE.Vector2(0.0156, 0.0368),
    new THREE.Vector2(0.0128, 0.0402), // crowned top chamfer
    new THREE.Vector2(0.0080, 0.0418),
    new THREE.Vector2(0.0000, 0.0420),
  ];
  const dsBody = new THREE.Mesh(new THREE.LatheGeometry(lathePts, 48), brassFrameMat);
  dsBody.castShadow = true;
  dsBody.receiveShadow = true;
  doorstop.add(dsBody);

  // Polished chamfer collar ring at plinth step
  const dsRing = new THREE.Mesh(new THREE.TorusGeometry(0.0192, 0.0010, 10, 40), brassBevelMat);
  dsRing.rotation.x = Math.PI / 2;
  dsRing.position.y = 0.0068;
  doorstop.add(dsRing);

  // Subtle top machined concentric cap recess
  const dsCap = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0075, 0.0010, 24), brassBevelMat);
  dsCap.position.y = 0.0415;
  doorstop.add(dsCap);

  // Two tiny countersunk Torx floor-mounting fastener dimples on the base flange
  for (const sx of [-1, 1]) {
    const screw = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0021, 0.0016, 0.0014, 12),
      bronzeMat
    );
    screw.position.set(sx * 0.0208, 0.0042, 0);
    doorstop.add(screw);
  }

  // Forward magnetic catch sleeve & cushioned dark EPDM rubber stop dome facing +Z (door edge at Z = 5.117)
  const sleeve = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0098, 0.0108, 0.0085, 28),
    brassBevelMat
  );
  sleeve.rotation.x = Math.PI / 2;
  sleeve.position.set(0, 0.022, 0.0145);
  sleeve.castShadow = true;
  doorstop.add(sleeve);

  const magFace = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0076, 0.0076, 0.0014, 24),
    bronzeMat
  );
  magFace.rotation.x = Math.PI / 2;
  magFace.position.set(0, 0.022, 0.0188);
  doorstop.add(magFace);

  // Cushioned dark matte EPDM rubber dome buffer reaching local +0.0228 -> world Z = 5.1168 (0.2 mm off door!)
  const rubberDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.0078, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55),
    rubberMat
  );
  rubberDome.rotation.x = Math.PI / 2;
  rubberDome.scale.set(1, 0.52, 1);
  rubberDome.position.set(0, 0.022, 0.0188);
  rubberDome.castShadow = true;
  doorstop.add(rubberDome);

  // Ultra-thin dark acoustic EPDM floor gasket grounding the brass flange on oak
  const gasket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0258, 0.0262, 0.0009, 48),
    rubberMat
  );
  gasket.position.y = 0.00045;
  gasket.receiveShadow = true;
  doorstop.add(gasket);

  if (suite) suite.add(group);
  return { group, ledMeshes };
}
