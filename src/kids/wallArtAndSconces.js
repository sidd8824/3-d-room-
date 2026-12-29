import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { WARDROBE } from './layout.js';

/**
 * Generates a delicate soft radial wall-wash halo texture for the gallery picture light.
 */
function createWallWashTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, size, size);
  const grad = ctx.createRadialGradient(size * 0.5, size * 0.5, size * 0.04, size * 0.5, size * 0.5, size * 0.5);
  grad.addColorStop(0.0, 'rgba(255, 214, 152, 0.52)');
  grad.addColorStop(0.28, 'rgba(255, 198, 126, 0.26)');
  grad.addColorStop(0.62, 'rgba(255, 184, 108, 0.08)');
  grad.addColorStop(1.0, 'rgba(255, 178, 98, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates crisp Belgian linen mat board & hand-troweled limewash relief textures
 * for the bespoke framed gallery artwork.
 */
function createGalleryArtTextures() {
  // 1. Fine Belgian linen weave mat texture
  const lSize = 256;
  const lCol = document.createElement('canvas');
  lCol.width = lCol.height = lSize;
  const lc = lCol.getContext('2d');

  const lBump = document.createElement('canvas');
  lBump.width = lBump.height = lSize;
  const lb = lBump.getContext('2d');

  lc.fillStyle = '#e7ded2';
  lc.fillRect(0, 0, lSize, lSize);
  lb.fillStyle = '#808080';
  lb.fillRect(0, 0, lSize, lSize);

  for (let i = 0; i < lSize; i += 2) {
    const shade = ((i * 17) % 11) - 5;
    lc.fillStyle = `rgba(${210 + shade}, ${198 + shade}, ${182 + shade}, 0.28)`;
    lc.fillRect(0, i, lSize, 1);
    lc.fillStyle = `rgba(${238 - shade}, ${229 - shade}, ${217 - shade}, 0.24)`;
    lc.fillRect(i, 0, 1, lSize);

    lb.fillStyle = (i / 2) % 2 === 0 ? 'rgba(185,185,185,0.35)' : 'rgba(90,90,90,0.35)';
    lb.fillRect(0, i, lSize, 1);
    lb.fillStyle = (i / 2) % 2 === 0 ? 'rgba(100,100,100,0.35)' : 'rgba(190,190,190,0.35)';
    lb.fillRect(i, 0, 1, lSize);
  }

  const linenMap = new THREE.CanvasTexture(lCol);
  linenMap.colorSpace = THREE.SRGBColorSpace;
  linenMap.wrapS = linenMap.wrapT = THREE.RepeatWrapping;
  linenMap.repeat.set(3.5, 5.0);
  linenMap.anisotropy = 4;

  const linenBump = new THREE.CanvasTexture(lBump);
  linenBump.wrapS = linenBump.wrapT = THREE.RepeatWrapping;
  linenBump.repeat.set(3.5, 5.0);
  linenBump.anisotropy = 4;

  // 2. Hand-troweled limewash plaster bump texture for sculptural relief slabs
  const pSize = 512;
  const pBump = document.createElement('canvas');
  pBump.width = pBump.height = pSize;
  const pb = pBump.getContext('2d');
  pb.fillStyle = '#808080';
  pb.fillRect(0, 0, pSize, pSize);

  for (let s = 0; s < 380; s++) {
    const x = (Math.sin(s * 91.3) * 0.5 + 0.5) * pSize;
    const y = (Math.cos(s * 47.7) * 0.5 + 0.5) * pSize;
    const rad = 18 + ((s * 29) % 54);
    const val = 112 + ((s * 13) % 34);
    const g = pb.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, `rgba(${val},${val},${val},0.16)`);
    g.addColorStop(1, 'rgba(128,128,128,0)');
    pb.fillStyle = g;
    pb.beginPath();
    pb.arc(x, y, rad, 0, Math.PI * 2);
    pb.fill();
  }
  // Fine mineral plaster trowel arcs
  pb.strokeStyle = 'rgba(154,154,154,0.12)';
  pb.lineWidth = 2;
  for (let a = 0; a < 90; a++) {
    const cx = ((a * 73) % pSize);
    const cy = ((a * 137) % pSize);
    const r = 40 + ((a * 19) % 70);
    const ang0 = ((a * 31) % 360) * Math.PI / 180;
    pb.beginPath();
    pb.arc(cx, cy, r, ang0, ang0 + 0.75);
    pb.stroke();
  }

  const plasterBump = new THREE.CanvasTexture(pBump);
  plasterBump.wrapS = plasterBump.wrapT = THREE.RepeatWrapping;
  plasterBump.repeat.set(1.2, 1.6);
  plasterBump.anisotropy = 4;

  return { linenMap, linenBump, plasterBump };
}

/**
 * Builds a sculptural brushed champagne-brass gallery picture light crowning
 * GalleryArtMount. Oriented in local XY plane (local Z = 0 sits flush on X = 0 wall,
 * local +Z projects into the room).
 */
function buildBrassPictureLight(materials, washTex, topEdgeY) {
  const { brassMat, brassPolishMat, bronzeMat } = materials;
  const fixture = new THREE.Group();
  fixture.name = 'GalleryArt_BrassPictureLight';

  const plateY = topEdgeY + 0.046; // 46 mm above artwork top bar
  const shadeY = topEdgeY + 0.072; // gracefully crowns artwork
  const shadeZ = 0.136;            // projects cleanly in front of 48 mm shadowbox
  const shadeW = 0.340;
  const shadeR = 0.0112;

  // 1. Soft warm wall-wash gallery grazing halo across upper artwork & bay
  const washMat = new THREE.MeshBasicMaterial({
    map: washTex,
    color: 0xffd28e,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const washPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.72), washMat);
  washPlane.position.set(0, topEdgeY - 0.14, 0.0025);
  washPlane.renderOrder = 2;
  fixture.add(washPlane);

  // 2. Recessed dark-bronze shadow cleat flush on wall (local Z = 0)
  const cleat = new THREE.Mesh(
    new RoundedBoxGeometry(0.122, 0.028, 0.004, 2, 0.0012),
    bronzeMat
  );
  cleat.position.set(0, plateY, 0.002);
  cleat.castShadow = true;
  cleat.receiveShadow = true;
  fixture.add(cleat);

  // 3. Chamfered brushed champagne-brass architectural wall backplate
  const backplate = new THREE.Mesh(
    new RoundedBoxGeometry(0.134, 0.036, 0.008, 3, 0.0022),
    brassMat
  );
  backplate.position.set(0, plateY, 0.008);
  backplate.castShadow = true;
  backplate.receiveShadow = true;
  fixture.add(backplate);

  // Tiny polished brass mounting pins
  const pinGeo = new THREE.CylinderGeometry(0.0024, 0.0028, 0.003, 16);
  pinGeo.rotateX(Math.PI / 2);
  for (const sx of [-0.055, 0.055]) {
    const pin = new THREE.Mesh(pinGeo, brassPolishMat);
    pin.position.set(sx, plateY, 0.0128);
    fixture.add(pin);
  }

  // 4. Twin slender arched swan-neck brass arms & turned escutcheons
  const escGeo = new THREE.CylinderGeometry(0.0085, 0.010, 0.005, 24);
  escGeo.rotateX(Math.PI / 2);
  const collarGeo = new THREE.CylinderGeometry(0.0072, 0.0072, 0.008, 20);
  for (const sx of [-0.042, 0.042]) {
    const esc = new THREE.Mesh(escGeo, brassPolishMat);
    esc.position.set(sx, plateY, 0.0135);
    esc.castShadow = true;
    fixture.add(esc);

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, plateY, 0.014),
      new THREE.Vector3(sx, plateY + 0.028, 0.054),
      new THREE.Vector3(sx, shadeY + 0.014, 0.104),
      new THREE.Vector3(sx, shadeY + 0.004, shadeZ - 0.006),
    ]);
    const arm = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 24, 0.0036, 12, false),
      brassMat
    );
    arm.castShadow = true;
    fixture.add(arm);

    // Knuckle collar meeting tubular shade
    const knuckle = new THREE.Mesh(collarGeo, brassPolishMat);
    knuckle.rotation.x = Math.PI / 2;
    knuckle.position.set(sx, shadeY + 0.003, shadeZ - 0.009);
    fixture.add(knuckle);
  }

  // 5. Horizontal tubular brushed champagne-brass gallery shade aimed down onto relief
  const shadeGroup = new THREE.Group();
  shadeGroup.position.set(0, shadeY, shadeZ);
  fixture.add(shadeGroup);

  // Outer brass reflector cowl covering front (+Z), top (+Y), & upper-back (-Z),
  // leaving the lower-back aperture open to wash the 3D sculpted plaster relief.
  const cowlMat = brassMat.clone();
  cowlMat.side = THREE.DoubleSide;
  const cowlGeo = new THREE.CylinderGeometry(
    shadeR,
    shadeR,
    shadeW,
    36,
    1,
    true,
    -Math.PI * 0.15,
    Math.PI * 1.20
  );
  cowlGeo.rotateZ(Math.PI / 2);
  const cowl = new THREE.Mesh(cowlGeo, cowlMat);
  cowl.castShadow = true;
  cowl.receiveShadow = true;
  shadeGroup.add(cowl);

  // Turned polished brass end caps & finials
  const capGeo = new THREE.CylinderGeometry(shadeR + 0.0008, shadeR + 0.0008, 0.006, 32);
  capGeo.rotateZ(Math.PI / 2);
  const finialGeo = new THREE.SphereGeometry(shadeR * 0.62, 18, 12);
  for (const sx of [-1, 1]) {
    const cap = new THREE.Mesh(capGeo, brassPolishMat);
    cap.position.set(sx * (shadeW * 0.5 + 0.002), 0, 0);
    cap.castShadow = true;
    shadeGroup.add(cap);

    const finial = new THREE.Mesh(finialGeo, brassPolishMat);
    finial.scale.set(0.65, 1, 1);
    finial.position.set(sx * (shadeW * 0.5 + 0.006), 0, 0);
    shadeGroup.add(finial);
  }

  // Warm linear LED diffuser bar tucked cleanly inside the open lower-back aperture
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0xfff4df,
    emissive: new THREE.Color(0xffd28e),
    emissiveIntensity: 1.35,
    roughness: 0.35,
    metalness: 0.0,
  });
  const diffuser = new THREE.Mesh(
    new RoundedBoxGeometry(shadeW - 0.016, 0.0055, 0.011, 2, 0.002),
    ledMat
  );
  diffuser.name = 'GalleryArt_PictureLightLED';
  diffuser.position.set(0, -shadeR * 0.42, -shadeR * 0.12);
  diffuser.rotation.x = 0.22;
  shadeGroup.add(diffuser);

  return { fixture, diffuser };
}

/**
 * Builds a single right-handed 45-degree mitered frame bar in the XY plane
 * extruded along +Z (so rotating the parent group by +PI/2 around Y maps
 * +Z outward from the left wall into +X cleanly with zero winding flip).
 */
function makeMiterBarXY(points, depthZ) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: depthZ,
    bevelEnabled: true,
    bevelThickness: 0.0012,
    bevelSize: 0.0010,
    bevelSegments: 2,
  });
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a bespoke museum-grade framed 3D sculpted plaster relief artwork.
 * Oriented in local XY plane facing +Z (parent rotated Y = +PI/2 to sit flush on X = 0 wall).
 */
function buildSculpturalReliefArt(materials, artTextures) {
  const { bronzeMat, brassMat, brassPolishMat } = materials;
  const art = new THREE.Group();
  art.name = 'SculpturalPlasterReliefArt';

  // Exact balanced dimensions: 0.62 m wide × 0.90 m tall
  // Centered at Z = 4.916 (26.3 cm crisp breathing room to BOTH South sconce and Wardrobe!)
  const W = 0.620;
  const H = 0.900;
  const hw = W * 0.5;
  const hh = H * 0.5;
  const frameFace = 0.018;   // slim 18 mm architectural gallery frame face
  const frameDepth = 0.040;  // deep museum shadowbox (X = 0.008..0.048)
  const cleatDepth = 0.008;  // recessed floating French cleat rail (X = 0.000..0.008)
  const iw = W - frameFace * 2;
  const ih = H - frameFace * 2;
  const hiw = iw * 0.5;
  const hih = ih * 0.5;

  // Inner mat border width around the sculpted plaster field
  const matBorder = 0.042;
  const pw = iw - matBorder * 2; // plaster artwork aperture width (~0.500 m)
  const ph = ih - matBorder * 2; // plaster artwork aperture height (~0.780 m)
  const hpw = pw * 0.5;
  const hph = ph * 0.5;

  // 1. Recessed floating French cleat backing panel (grounds cleanly on wall at Z=0)
  const backing = new THREE.Mesh(
    new THREE.BoxGeometry(W - 0.036, H - 0.036, cleatDepth),
    bronzeMat
  );
  backing.position.set(0, 0, cleatDepth * 0.5);
  backing.castShadow = true;
  backing.receiveShadow = true;
  art.add(backing);

  // 2. Slim mitered dark-bronze gallery frame bars (4 true 45-degree miters)
  const topBar = new THREE.Mesh(
    makeMiterBarXY([[-hw, hh], [hw, hh], [hiw, hih], [-hiw, hih]], frameDepth - 0.002),
    bronzeMat
  );
  const botBar = new THREE.Mesh(
    makeMiterBarXY([[-hw, -hh], [-hiw, -hih], [hiw, -hih], [hw, -hh]], frameDepth - 0.002),
    bronzeMat
  );
  const leftBar = new THREE.Mesh(
    makeMiterBarXY([[-hw, -hh], [-hw, hh], [-hiw, hih], [-hiw, -hih]], frameDepth - 0.002),
    bronzeMat
  );
  const rightBar = new THREE.Mesh(
    makeMiterBarXY([[hw, -hh], [hiw, -hih], [hiw, hih], [hw, hh]], frameDepth - 0.002),
    bronzeMat
  );
  for (const bar of [topBar, botBar, leftBar, rightBar]) {
    bar.position.z = cleatDepth;
    bar.castShadow = true;
    bar.receiveShadow = true;
    art.add(bar);
  }

  // 3. Hairline champagne-brass inner gallery fillet liner
  const linerT = 0.0032;
  const linerD = 0.013;
  const linerZ = cleatDepth + 0.014;
  const lTop = new THREE.Mesh(new THREE.BoxGeometry(iw, linerT, linerD), brassMat);
  lTop.position.set(0, hih - linerT * 0.5, linerZ + linerD * 0.5);
  const lBot = new THREE.Mesh(new THREE.BoxGeometry(iw, linerT, linerD), brassMat);
  lBot.position.set(0, -hih + linerT * 0.5, linerZ + linerD * 0.5);
  const lLeft = new THREE.Mesh(new THREE.BoxGeometry(linerT, ih - linerT * 2, linerD), brassMat);
  lLeft.position.set(-hiw + linerT * 0.5, 0, linerZ + linerD * 0.5);
  const lRight = new THREE.Mesh(new THREE.BoxGeometry(linerT, ih - linerT * 2, linerD), brassMat);
  lRight.position.set(hiw - linerT * 0.5, 0, linerZ + linerD * 0.5);
  art.add(lTop, lBot, lLeft, lRight);

  // 4. Recessed Belgian linen mat board with clean window aperture
  const matMat = new THREE.MeshPhysicalMaterial({
    color: 0xeae1d5,
    map: artTextures.linenMap,
    bumpMap: artTextures.linenBump,
    bumpScale: 0.0014,
    roughness: 0.94,
    metalness: 0.0,
    sheen: 0.24,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color(0xf7f2ea),
    envMapIntensity: 0.28,
  });

  const matShape = new THREE.Shape();
  matShape.moveTo(-hiw, -hih);
  matShape.lineTo(hiw, -hih);
  matShape.lineTo(hiw, hih);
  matShape.lineTo(-hiw, hih);
  matShape.closePath();

  const matHole = new THREE.Path();
  matHole.moveTo(-hpw, -hph);
  matHole.lineTo(hpw, -hph);
  matHole.lineTo(hpw, hph);
  matHole.lineTo(-hpw, hph);
  matHole.closePath();
  matShape.holes.push(matHole);

  const matBoard = new THREE.Mesh(
    new THREE.ExtrudeGeometry(matShape, {
      depth: 0.0045,
      bevelEnabled: true,
      bevelThickness: 0.0012,
      bevelSize: 0.0012,
      bevelSegments: 2,
    }),
    matMat
  );
  matBoard.position.z = cleatDepth + 0.009;
  matBoard.castShadow = true;
  matBoard.receiveShadow = true;
  art.add(matBoard);

  // Whisper-minimal gallery brass edition bar plaque on lower-right linen mat
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.0055, 0.0012), brassPolishMat);
  plaque.position.set(hpw - 0.014, -hph - 0.020, cleatDepth + 0.0155);
  art.add(plaque);

  // 5. Hand-troweled limewash plaster relief materials (warm ivory, travertine, taupe)
  const makePlasterMat = (hex, rough = 0.86, bumpScale = 0.0018) =>
    new THREE.MeshStandardMaterial({
      color: hex,
      bumpMap: artTextures.plasterBump,
      bumpScale,
      roughness: rough,
      metalness: 0.0,
      envMapIntensity: 0.28,
    });

  const plasterFieldMat = makePlasterMat(0xece4d8, 0.90, 0.0022);
  const plasterIvoryMat = makePlasterMat(0xf4eee6, 0.84, 0.0016);
  const plasterTravMat = makePlasterMat(0xd9cab6, 0.86, 0.0020);
  const plasterTaupeMat = makePlasterMat(0xc3b099, 0.88, 0.0022);
  const reliefBaseZ = cleatDepth + 0.010; // sits flush behind linen mat bevel (0.0135 front)

  // Base textured limewash backing panel
  const canvasBase = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.008, ph + 0.008, 0.004), plasterFieldMat);
  canvasBase.position.z = reliefBaseZ - 0.001;
  canvasBase.receiveShadow = true;
  art.add(canvasBase);

  const layerFrontZ = reliefBaseZ + 0.001;

  // Relief Layer A: sweeping lower-left warm travertine organic arch monolith
  const archAShape = new THREE.Shape();
  archAShape.moveTo(-hpw, -hph);
  archAShape.lineTo(0.055, -hph);
  archAShape.bezierCurveTo(0.062, -0.09, -0.025, 0.165, -hpw, 0.195);
  archAShape.closePath();
  const archA = new THREE.Mesh(
    new THREE.ExtrudeGeometry(archAShape, {
      depth: 0.0075,
      bevelEnabled: true,
      bevelThickness: 0.0016,
      bevelSize: 0.0018,
      bevelSegments: 3,
      curveSegments: 40,
    }),
    plasterTravMat
  );
  archA.position.z = layerFrontZ;
  archA.castShadow = true;
  archA.receiveShadow = true;
  art.add(archA);

  // Relief Layer B: upper-right warm taupe sweeping crescent wave slab
  const archBShape = new THREE.Shape();
  archBShape.moveTo(-0.08, hph);
  archBShape.lineTo(hpw, hph);
  archBShape.lineTo(hpw, -0.045);
  archBShape.bezierCurveTo(0.075, -0.02, -0.075, 0.145, -0.08, hph);
  archBShape.closePath();
  const archB = new THREE.Mesh(
    new THREE.ExtrudeGeometry(archBShape, {
      depth: 0.009,
      bevelEnabled: true,
      bevelThickness: 0.0018,
      bevelSize: 0.002,
      bevelSegments: 3,
      curveSegments: 40,
    }),
    plasterTaupeMat
  );
  archB.position.z = layerFrontZ + 0.001;
  archB.castShadow = true;
  archB.receiveShadow = true;
  art.add(archB);

  // Relief Layer C: sculpted parallel vertical rounded plaster wave bars (lower-right rhythm)
  const barCount = 8;
  const barGap = 0.011;
  const barW = 0.0155;
  const startX = -0.006;
  for (let i = 0; i < barCount; i++) {
    const t = i / (barCount - 1);
    const barH = 0.255 + Math.sin(t * Math.PI * 0.92 + 0.25) * 0.125;
    const barDepth = 0.006 + (i % 3 === 0 ? 0.0045 : i % 2 === 0 ? 0.0025 : 0.0012);
    const xPos = startX + i * (barW + barGap);
    if (xPos + barW * 0.5 > hpw - 0.008) continue;

    const rBarGeo = new RoundedBoxGeometry(barW, barH, barDepth, 3, 0.0048);
    const rBar = new THREE.Mesh(
      rBarGeo,
      i % 2 === 0 ? plasterIvoryMat : plasterTravMat
    );
    rBar.position.set(xPos, -hph + barH * 0.5 + 0.006, layerFrontZ + barDepth * 0.5 + 0.003);
    rBar.castShadow = true;
    rBar.receiveShadow = true;
    art.add(rBar);
  }

  // Relief Layer D: hero sculptural ivory quarter-disc / organic wave arch floating center-left
  const discShape = new THREE.Shape();
  discShape.absarc(-0.070, 0.085, 0.148, 0, Math.PI * 2, false);
  const discGeo = new THREE.ExtrudeGeometry(discShape, {
    depth: 0.0115,
    bevelEnabled: true,
    bevelThickness: 0.0024,
    bevelSize: 0.0024,
    bevelSegments: 4,
    curveSegments: 56,
  });
  const heroDisc = new THREE.Mesh(discGeo, plasterIvoryMat);
  heroDisc.position.z = layerFrontZ + 0.005;
  heroDisc.castShadow = true;
  heroDisc.receiveShadow = true;
  art.add(heroDisc);

  // Subtle carved concentric inner groove ring carved onto hero ivory disc via elevated crescent
  const ringShape = new THREE.Shape();
  ringShape.absarc(-0.070, 0.085, 0.112, Math.PI * 0.12, Math.PI * 1.18, false);
  ringShape.absarc(-0.070, 0.085, 0.098, Math.PI * 1.18, Math.PI * 0.12, true);
  ringShape.closePath();
  const ridgeArc = new THREE.Mesh(
    new THREE.ExtrudeGeometry(ringShape, {
      depth: 0.0042,
      bevelEnabled: true,
      bevelThickness: 0.0009,
      bevelSize: 0.0009,
      bevelSegments: 2,
      curveSegments: 48,
    }),
    plasterTravMat
  );
  ridgeArc.position.z = layerFrontZ + 0.0165;
  ridgeArc.castShadow = true;
  ridgeArc.receiveShadow = true;
  art.add(ridgeArc);

  // Relief Layer E: tiny champagne-gold leaf accent bar & slender floating horizon tick
  const goldLeafBar = new THREE.Mesh(
    new RoundedBoxGeometry(0.185, 0.0052, 0.0038, 2, 0.0011),
    brassPolishMat
  );
  goldLeafBar.position.set(0.032, 0.068, layerFrontZ + 0.0195);
  goldLeafBar.castShadow = true;
  art.add(goldLeafBar);

  const goldVerticalStem = new THREE.Mesh(
    new RoundedBoxGeometry(0.0038, 0.215, 0.0034, 2, 0.0009),
    brassPolishMat
  );
  goldVerticalStem.position.set(-0.070, 0.085, layerFrontZ + 0.0198);
  goldVerticalStem.castShadow = true;
  art.add(goldVerticalStem);

  // 6. Anti-reflective low-iron museum glass pane + hairline inner specular edge highlight
  const glassZ = cleatDepth + frameDepth - 0.0055; // X ≈ 0.0425 (well clear of relief front X ≈ 0.0406)
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.055,
    roughness: 0.04,
    metalness: 0.02,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 0.9,
    envMapIntensity: 1.85,
    depthWrite: false,
  });
  const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(iw - 0.002, ih - 0.002), glassMat);
  glassPane.position.z = glassZ;
  glassPane.renderOrder = 3;
  art.add(glassPane);

  // Subtle vertical museum-glass angled specular glint highlight line along upper corner
  const glintMat = new THREE.MeshBasicMaterial({
    color: 0xfffaf0,
    transparent: true,
    opacity: 0.065,
    depthWrite: false,
  });
  const glint = new THREE.Mesh(new THREE.PlaneGeometry(0.018, ih * 0.92), glintMat);
  glint.position.set(-hiw * 0.42, 0.02, glassZ + 0.0004);
  glint.rotation.z = -0.18;
  glint.renderOrder = 4;
  art.add(glint);

  return art;
}

/**
 * Builds the bespoke framed 3D sculpted plaster relief gallery artwork with
 * crowning sculptural brass picture light in the South-Left open plaster bay
 * (Z ∈ [4.720, 5.489]) of Villa 512 — Kids' Sculptural Suite.
 *
 * @param {THREE.Object3D} suite
 * @param {object} mats
 * @returns {{ group: THREE.Group, ledMeshes: THREE.Mesh[], lights: THREE.Light[] }}
 */
export function buildWallArtAndSconces(suite, mats) {
  const group = new THREE.Group();
  group.name = 'KidsWallArtAndSconces';

  const ledMeshes = [];
  const lights = [];

  // Cloned & calibrated materials (never mutate shared mats)
  const brassMat = mats.champagneChromeMat.clone();
  brassMat.color.setHex(0xdec291);
  brassMat.metalness = 0.92;
  brassMat.roughness = 0.24;
  brassMat.envMapIntensity = 1.65;

  const brassPolishMat = mats.champagneChromeMat.clone();
  brassPolishMat.color.setHex(0xe8cfa2);
  brassPolishMat.metalness = 0.96;
  brassPolishMat.roughness = 0.14;
  brassPolishMat.envMapIntensity = 2.05;

  const bronzeMat = mats.darkBronzeMat.clone();
  bronzeMat.color.setHex(0x28201a);
  bronzeMat.metalness = 0.80;
  bronzeMat.roughness = 0.34;
  bronzeMat.envMapIntensity = 1.05;

  const washTex = createWallWashTexture();
  const artTextures = createGalleryArtTextures();
  const sharedMats = { brassMat, brassPolishMat, bronzeMat };

  // -------------------------------------------------------------------------
  // Bespoke Framed 3D Sculptural Plaster Relief Gallery Art Piece
  // Centered cleanly inside the South-Left open plaster bay Z ∈ [4.720, 5.489]
  // between the Royal Study Wall South pilaster (4.720) and Wardrobe (5.489).
  // Scaled to ~0.52 m wide × 0.86 m tall (~124 mm breathing room on both sides).
  // -------------------------------------------------------------------------
  const STUDY_SOUTH = 4.720;
  const artCenterZ = (STUDY_SOUTH + WARDROBE.minZ) * 0.5; // ≈ 5.105 m
  const artCenterY = 1.62;
  const artScaleW = 0.84;
  const artScaleH = 0.86 / 0.90;

  const artMount = new THREE.Group();
  artMount.name = 'GalleryArtMount';
  artMount.position.set(0.0, artCenterY, artCenterZ);
  artMount.rotation.y = Math.PI / 2; // local +Z faces +X into room with right-handed winding

  const reliefArt = buildSculpturalReliefArt(sharedMats, artTextures);
  reliefArt.scale.set(artScaleW, artScaleH, 1.0);
  artMount.add(reliefArt);

  // Sculptural Brushed Champagne-Brass Picture Light crowning the artwork
  const artHalfH = 0.900 * artScaleH * 0.5; // 0.430 m
  const { fixture: picLight, diffuser: picDiffuser } = buildBrassPictureLight(
    sharedMats,
    washTex,
    artHalfH
  );
  artMount.add(picLight);
  ledMeshes.push(picDiffuser);
  group.add(artMount);

  // Soft warm gallery accent PointLight illuminating the plaster relief & south bay
  const galleryLight = new THREE.PointLight(0xffd28e, 0.16, 1.6, 2);
  galleryLight.position.set(0.155, artCenterY + artHalfH + 0.045, artCenterZ);
  group.add(galleryLight);
  lights.push(galleryLight);

  if (suite && typeof suite.add === 'function') {
    suite.add(group);
  }

  return { group, ledMeshes, lights };
}
