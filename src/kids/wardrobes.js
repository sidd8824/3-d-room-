import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { WARDROBE, CEIL_H } from './layout.js';

// Interactive 3-bay bespoke Italian walk-in wardrobe along the south-left wall.
// Local +X of root faces into the bedroom (-Z in world space), local +Z runs toward D1 (+X in world space).
export function buildKidsWardrobes(parent, mats, textile) {
  const root = new THREE.Group();
  root.name = 'KidsWardrobes';
  // Keep root transform locked to exact room layout coordinates.
  root.rotation.y = Math.PI / 2;
  root.scale.set((WARDROBE.maxZ - WARDROBE.minZ) / 0.60, 1, WARDROBE.maxX / 2.86);
  root.position.set(-0.27 * root.scale.z, 0, WARDROBE.maxZ);
  parent.add(root);

  const cases = [];
  const clothes = [];
  let selected = null;
  let filled = true;

  // --- Cloned & bespoke showroom materials (never mutate shared mats) ---
  const wood = mats.walnutMat.clone();
  wood.roughness = 0.56;
  wood.envMapIntensity = 0.84;

  const reedWood = mats.walnutMat.clone();
  reedWood.color.multiplyScalar(0.90);
  reedWood.roughness = 0.50;
  reedWood.envMapIntensity = 0.90;

  const carcassWood = mats.walnutMat.clone();
  carcassWood.color.lerp(new THREE.Color(0xb69578), 0.18);
  carcassWood.roughness = 0.66;
  carcassWood.envMapIntensity = 0.70;

  const lining = mats.walnutMat.clone();
  lining.color.setHex(0xd2bfa5);
  lining.emissive = new THREE.Color(0x3f2918);
  lining.emissiveIntensity = 0.36;
  lining.roughness = 0.78;
  lining.envMapIntensity = 0.45;

  const gold = mats.champagneChromeMat;
  const brassBright = mats.champagneChromeMat.clone();
  brassBright.roughness = 0.16;
  brassBright.metalness = 0.96;
  brassBright.envMapIntensity = 1.85;

  const bronze = mats.darkBronzeMat.clone();
  bronze.roughness = 0.34;
  bronze.metalness = 0.78;
  bronze.envMapIntensity = 1.10;

  // Use the exact passed warmLedMat so scene.js mood & alcove circuits control it live.
  const glowStrip = mats.warmLedMat;

  const diffuser = new THREE.MeshStandardMaterial({
    color: 0xfff5e4,
    emissive: new THREE.Color(0xffcf88),
    emissiveIntensity: 0.42,
    roughness: 0.32,
    metalness: 0.0,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });

  // Stitched espresso-leather grip accent matching D1 door handle.
  const leatherEspresso = new THREE.MeshPhysicalMaterial({
    color: 0x261912,
    roughness: 0.56,
    metalness: 0.04,
    sheen: 0.16,
    sheenRoughness: 0.74,
    sheenColor: new THREE.Color(0x523728),
    envMapIntensity: 0.52,
  });

  // Matte-tan saddle leather for storage boxes & watch cushions.
  const leatherTan = new THREE.MeshPhysicalMaterial({
    color: 0xa27d58,
    roughness: 0.64,
    metalness: 0.02,
    sheen: 0.22,
    sheenRoughness: 0.74,
    sheenColor: new THREE.Color(0xcba882),
    envMapIntensity: 0.44,
  });

  // Deeper matte saddle-tan lid contrast for storage boxes.
  const leatherTanLid = new THREE.MeshPhysicalMaterial({
    color: 0x916e4b,
    roughness: 0.62,
    metalness: 0.02,
    sheen: 0.20,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(0xbc9873),
    envMapIntensity: 0.46,
  });

  // Soft suede-leather lining for jewelry & watch organizer tray.
  const leatherTray = new THREE.MeshPhysicalMaterial({
    color: 0x6e533d,
    roughness: 0.80,
    metalness: 0.02,
    sheen: 0.30,
    sheenRoughness: 0.82,
    sheenColor: new THREE.Color(0xa68567),
    envMapIntensity: 0.34,
  });

  const leatherVelvetPad = new THREE.MeshPhysicalMaterial({
    color: 0xc8b59f,
    roughness: 0.88,
    metalness: 0.0,
    sheen: 0.36,
    sheenRoughness: 0.86,
    sheenColor: new THREE.Color(0xe6d8c6),
    envMapIntensity: 0.28,
  });

  const hangerWood = mats.walnutMat.clone();
  hangerWood.color.setHex(0x8e694a);
  hangerWood.roughness = 0.48;

  const woodMats = new Set([wood, reedWood, carcassWood, lining, hangerWood]);

  const linen = [0xe8dfd0, 0x7b8882, 0x5c534c, 0xc9b49b, 0x454e55, 0xf2ece2].map((color) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: 0.94,
      side: THREE.DoubleSide,
      map: textile?.map ?? null,
      normalMap: textile?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.35, 0.35),
    })
  );

  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x352e27,
    roughness: 0.12,
    metalness: 0.10,
    transmission: 0.0,
    transparent: true,
    opacity: 0.30,
    clearcoat: 0.72,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.25,
    depthWrite: false,
  });

  const unit = new THREE.BoxGeometry();
  const group = (owner, x = 0, y = 0, z = 0) => {
    const n = new THREE.Group();
    n.position.set(x, y, z);
    owner.add(n);
    return n;
  };
  const piece = (owner, geo, mat, x, y, z, uvOffsetX = 0, uvOffsetY = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (woodMats.has(mat)) {
      m.userData.woodUv = [uvOffsetX, uvOffsetY];
    }
    owner.add(m);
    return m;
  };
  const box = (owner, mat, x, y, z, w, h, d, uvOffsetX = 0, uvOffsetY = 0) => {
    const m = piece(owner, unit, mat, x, y, z, uvOffsetX, uvOffsetY);
    m.scale.set(w, h, d);
    return m;
  };
  const rbox = (owner, mat, x, y, z, w, h, d, r = 0.003, seg = 2, uvOffsetX = 0, uvOffsetY = 0) => {
    const radius = Math.min(r, w * 0.42, h * 0.42, d * 0.42);
    return piece(owner, new RoundedBoxGeometry(w, h, d, seg, radius), mat, x, y, z, uvOffsetX, uvOffsetY);
  };
  const cyl = (owner, mat, x, y, z, rt, rb, h, seg = 16, rx = 0, ry = 0, rz = 0, uvOffsetX = 0, uvOffsetY = 0) => {
    const m = piece(owner, new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, uvOffsetX, uvOffsetY);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    return m;
  };

  // Real-world box-projected wood UVs.
  // walnutPBR grain runs horizontally along texture U, and repeatTex is (1.8, 1.8).
  // Swapping U = posY * alongScale and V = horiz * acrossScale forces grain strictly VERTICAL
  // on all doors, stiles, carcass sides, drawers, fluted slats, and crown/bulkhead faces.
  function applyVerticalWoodUV(geo, offsetX = 0, offsetY = 0, isLining = false) {
    const pos = geo.attributes.position;
    const norm = geo.attributes.normal;
    let uv = geo.attributes.uv;
    if (!uv) {
      uv = new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);
      geo.setAttribute('uv', uv);
    }
    const along = isLining ? 0.34 : 0.38;
    const across = isLining ? 0.72 : 0.84;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      const nx = Math.abs(norm.getX(i));
      const ny = Math.abs(norm.getY(i));
      const nz = Math.abs(norm.getZ(i));
      if (ny > 0.5 && ny >= nx && ny >= nz) {
        // Horizontal shelf / top edge faces: grain runs smoothly lengthwise (along X/Z) with no stretching.
        uv.setXY(i, px * along + offsetY, pz * across + offsetX);
      } else {
        // Vertical faces: grain ALWAYS runs strictly vertically along Y!
        const horiz = nx > nz ? pz : px;
        uv.setXY(i, py * along + offsetY, horiz * across + offsetX);
      }
    }
    uv.needsUpdate = true;
  }

  function normalizeForMerge(rawGeo) {
    const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        g.deleteAttribute(key);
      }
    }
    return g;
  }

  function batch(owner) {
    const parts = new Map();
    for (const mesh of [...owner.children]) {
      if (!mesh.isMesh) continue;
      mesh.updateMatrix();
      const geo = normalizeForMerge(mesh.geometry);
      geo.applyMatrix4(mesh.matrix);
      if (woodMats.has(mesh.material)) {
        const [ox, oy] = mesh.userData.woodUv ?? [0, 0];
        applyVerticalWoodUV(geo, ox, oy, mesh.material === lining);
      }
      if (!parts.has(mesh.material)) parts.set(mesh.material, []);
      parts.get(mesh.material).push(geo);
      owner.remove(mesh);
    }
    for (const [mat, items] of parts) {
      const merged = mergeGeometries(items, false);
      if (!merged) continue;
      const mesh = piece(owner, merged, mat, 0, 0, 0);
      mesh.receiveShadow = mat !== glowStrip && mat !== diffuser;
      mesh.castShadow = mat !== glass && mat !== glowStrip && mat !== diffuser;
    }
  }

  function clothing(owner) {
    const node = group(owner);
    clothes.push(node);
    return node;
  }

  function stack(owner, x, base, n, seed, z = -0.25) {
    for (let i = 0; i < n; i++) {
      const folded = piece(
        owner,
        new RoundedBoxGeometry(0.24, 0.058, 0.34, 2, 0.022),
        linen[(seed + i) % linen.length],
        x + 0.005 * Math.sin(i + seed),
        base + 0.029 + i * 0.059,
        z
      );
      folded.rotation.y = 0.038 * Math.sin(i * 1.4 + seed);
    }
  }

  // Bespoke matte-tan leather storage box with lift-off lid & champagne-brass label pull
  function leatherBox(owner, x, base, z, w, h, d, yaw = 0) {
    const b = group(owner, x, base, z);
    b.rotation.y = yaw;
    const lidH = Math.min(0.042, h * 0.28);
    const bodyH = h - lidH * 0.55;
    rbox(b, leatherTan, 0, bodyH * 0.5, 0, w, bodyH, d, 0.008, 2);
    // Thin dark-bronze shadow seam beneath overhanging lid
    rbox(b, bronze, 0, h - lidH - 0.002, 0, w + 0.003, 0.004, d + 0.003, 0.001, 1);
    // Slightly wider overlapping saddle-tan lid
    rbox(b, leatherTanLid, 0, h - lidH * 0.5, 0, w + 0.008, lidH, d + 0.008, 0.007, 2);
    // Brass corner protection tabs on front bottom corners
    for (const sx of [-1, 1]) {
      rbox(b, brassBright, sx * (w * 0.5 - 0.008), 0.014, d * 0.5 - 0.004, 0.020, 0.022, 0.010, 0.002, 1);
    }
    // Champagne-brass cardholder label plate + sculpted finger pull
    const ly = bodyH * 0.56;
    const fz = d * 0.5 + 0.002;
    rbox(b, brassBright, 0, ly, fz, 0.068, 0.030, 0.005, 0.002, 2);
    rbox(b, leatherVelvetPad, 0, ly + 0.001, fz + 0.002, 0.052, 0.016, 0.002, 0.001, 1);
    rbox(b, brassBright, 0, ly - 0.013, fz + 0.007, 0.038, 0.005, 0.012, 0.002, 1);
    return b;
  }

  // Concealed vertical LED strip in dark-bronze channel with warm alabaster diffuser lens
  function verticalLedChannel(owner, x, centerY, z, height) {
    box(owner, bronze, x, centerY, z - 0.004, 0.016, height + 0.008, 0.010);
    box(owner, glowStrip, x, centerY, z + 0.0005, 0.007, height, 0.004);
    box(owner, diffuser, x, centerY, z + 0.0035, 0.012, height, 0.003);
  }

  // Concealed horizontal under-shelf LED strip with alabaster diffuser lens
  function shelfUnderLed(owner, y, z, width) {
    box(owner, bronze, 0, y - 0.014, z, width, 0.007, 0.015);
    box(owner, glowStrip, 0, y - 0.017, z, width - 0.016, 0.003, 0.007);
    box(owner, diffuser, 0, y - 0.0185, z, width - 0.008, 0.0025, 0.011);
  }

  // Soft suede/leather-lined jewelry & watch organizer tray inside middle open drawer
  function jewelryTray(owner, width, baseFloorY, depth) {
    const trayW = width - 0.088;
    const trayD = Math.min(0.35, depth - 0.06);
    const trayH = 0.044;
    const tz = -0.19;
    const t = 0.010;

    // Suede outer floor pad
    rbox(owner, leatherTray, 0, baseFloorY + 0.006, tz, trayW, 0.012, trayD, 0.003, 1);
    // Outer raised leather rim walls with slim champagne-brass top caps
    for (const sx of [-1, 1]) {
      rbox(owner, leatherTan, sx * (trayW * 0.5 - t * 0.5), baseFloorY + trayH * 0.5, tz, t, trayH, trayD, 0.002, 1);
      rbox(owner, brassBright, sx * (trayW * 0.5 - t * 0.5), baseFloorY + trayH + 0.001, tz, t * 0.6, 0.003, trayD - 0.004, 0.001, 1);
    }
    for (const sz of [-1, 1]) {
      rbox(owner, leatherTan, 0, baseFloorY + trayH * 0.5, tz + sz * (trayD * 0.5 - t * 0.5), trayW, trayH, t, 0.002, 1);
      rbox(owner, brassBright, 0, baseFloorY + trayH + 0.001, tz + sz * (trayD * 0.5 - t * 0.5), trayW - 0.004, 0.003, t * 0.6, 0.001, 1);
    }

    // Two primary vertical section dividers dividing tray into:
    // Left (ring/earring grid), Center (3 watch cushions), Right (sunglasses/chains trough)
    const leftDivX = -trayW * 0.16;
    const rightDivX = trayW * 0.18;
    for (const dx of [leftDivX, rightDivX]) {
      rbox(owner, leatherTan, dx, baseFloorY + trayH * 0.48, tz, 0.008, trayH * 0.92, trayD - t * 1.4, 0.002, 1);
      rbox(owner, brassBright, dx, baseFloorY + trayH - 0.001, tz, 0.005, 0.0025, trayD - t * 1.8, 0.001, 1);
    }

    // Left zone: 2x3 recessed jewelry compartments with suede base cushions
    const leftW = leftDivX - (-trayW * 0.5 + t);
    const leftCx = -trayW * 0.5 + t + leftW * 0.5;
    rbox(owner, leatherTan, leftCx, baseFloorY + trayH * 0.42, tz, 0.007, trayH * 0.78, trayD - t * 1.6, 0.001, 1);
    for (const rz of [-1, 1]) {
      const divZ = tz + rz * (trayD - t * 2) * 0.17;
      rbox(owner, leatherTan, leftCx, baseFloorY + trayH * 0.42, divZ, leftW - 0.006, trayH * 0.78, 0.007, 0.001, 1);
    }
    // Velvet ring roll bars in front-left compartment
    for (let r = 0; r < 3; r++) {
      cyl(
        owner,
        leatherVelvetPad,
        leftCx - leftW * 0.25,
        baseFloorY + 0.017,
        tz + trayD * 0.26 + (r - 1) * 0.022,
        0.009,
        0.009,
        leftW * 0.42,
        10,
        0,
        0,
        Math.PI / 2
      );
    }

    // Center zone: 3 watch slots with rounded matte-tan leather watch cushions
    const midW = rightDivX - leftDivX - 0.008;
    const midCx = (leftDivX + rightDivX) * 0.5;
    for (let w = 0; w < 3; w++) {
      const wx = midCx + (w - 1) * (midW / 3);
      if (w > 0) {
        const subX = midCx + (w - 1.5) * (midW / 3);
        rbox(owner, leatherTan, subX, baseFloorY + trayH * 0.42, tz, 0.006, trayH * 0.78, trayD - t * 1.6, 0.001, 1);
      }
      // Two watch pillows per slot
      for (const pz of [-0.068, 0.068]) {
        rbox(owner, leatherVelvetPad, wx, baseFloorY + 0.025, tz + pz, Math.min(0.052, midW / 3 - 0.018), 0.026, 0.072, 0.011, 2);
        // Subtle watch strap/case silhouette resting on pillow
        rbox(owner, bronze, wx, baseFloorY + 0.039, tz + pz, Math.min(0.036, midW / 3 - 0.026), 0.008, 0.036, 0.004, 2);
        cyl(owner, brassBright, wx, baseFloorY + 0.043, tz + pz, 0.015, 0.015, 0.004, 14);
      }
    }

    // Right zone: long sunglasses & bracelet trough with horizontal divider & suede bed
    const rightW = trayW * 0.5 - t - rightDivX;
    const rightCx = rightDivX + rightW * 0.5;
    rbox(owner, leatherVelvetPad, rightCx, baseFloorY + 0.013, tz, rightW - 0.016, 0.006, trayD - t * 2.6, 0.002, 1);
    rbox(owner, leatherTan, rightCx, baseFloorY + trayH * 0.42, tz, rightW - 0.008, trayH * 0.76, 0.007, 0.001, 1);
    // Tiny sculpted brass necklace bar resting in back trough
    cyl(owner, brassBright, rightCx, baseFloorY + 0.021, tz - 0.065, 0.003, 0.003, rightW * 0.65, 10, 0, 0, Math.PI / 2);
  }

  function hangingClothes(owner, width, seed, longHang) {
    const railY = longHang ? 2.48 : 2.15;
    const neck = railY - 0.075;
    const railZ = -0.27;
    const innerSpan = width + 0.024; // seat flush against carcass inner walls

    // Solid champagne-brass hanging rail + slim dark-bronze anti-noise top strip
    cyl(owner, gold, 0, railY, railZ, 0.0125, 0.0125, innerSpan - 0.008, 16, 0, 0, Math.PI / 2);
    box(owner, bronze, 0, railY + 0.0122, railZ, innerSpan - 0.028, 0.003, 0.006);

    // Warm champagne-brass stepped mounting rosettes at BOTH ends of the closet rod
    for (const sx of [-1, 1]) {
      const rx = sx * (innerSpan * 0.5 - 0.003);
      cyl(owner, brassBright, rx, railY, railZ, 0.026, 0.028, 0.008, 20, 0, 0, Math.PI / 2);
      cyl(owner, gold, rx - sx * 0.008, railY, railZ, 0.018, 0.020, 0.010, 18, 0, 0, Math.PI / 2);
      cyl(owner, bronze, rx - sx * 0.014, railY, railZ, 0.0145, 0.0145, 0.004, 16, 0, 0, Math.PI / 2);
    }

    const contents = clothing(owner);
    const count = longHang ? 5 : 6;
    for (let i = 0; i < count; i++) {
      const x = width * (i - (count - 1) * 0.5) * 0.13;
      const hook = new THREE.CatmullRomCurve3(
        [[0, -0.075], [0, -0.03], [0.018, -0.005], [0, 0.018], [-0.018, -0.004]].map(
          ([z, y]) => new THREE.Vector3(0, y, z)
        )
      );
      piece(contents, new THREE.TubeGeometry(hook, 8, 0.003, 5, false), brassBright, x, railY, railZ);
      // Contoured slim walnut suit hanger bar beneath the brass hook
      rbox(contents, hangerWood, x, neck + 0.010, railZ, 0.016, 0.020, 0.34, 0.006, 1, i * 0.17, 0.08 * i);

      const length = longHang ? 1.28 + 0.08 * Math.sin(i * 2.3 + seed) : 0.72 + 0.1 * Math.sin(i * 3.1 + seed);
      const cloth = linen[(i + seed) % linen.length];
      const fabric = new THREE.PlaneGeometry(1, 1, 14, 12);
      const p = fabric.attributes.position;
      for (let j = 0; j < p.count; j++) {
        const a = (p.getX(j) + 0.5) * Math.PI * 2;
        const v = 0.5 - p.getY(j);
        const shoulder = Math.min(1, 0.25 + v * 6.0);
        const ripple = Math.sin(6 * a + 0.8 * v + i) * 0.008 * (0.25 + v);
        p.setXYZ(
          j,
          (0.024 + 0.012 * v + ripple) * Math.cos(a),
          -length * v,
          (0.18 + 0.022 * v + ripple) * Math.sin(a) * shoulder
        );
      }
      fabric.computeVertexNormals();
      piece(contents, fabric, cloth, x, neck, railZ);
    }
    batch(contents);
  }

  // Sculpted tall vertical champagne-brass bar pull with chamfered standoffs, rounded end caps & espresso-leather grip inlay
  function doorPull(owner, x, centerY, zFront) {
    const pullH = 0.94;
    const gripH = 0.44;
    const barZ = zFront + 0.022; // front edge stays at zFront + 0.030 (well within WARDROBE.minZ bound!)

    // Slim rounded main brass bar
    rbox(owner, gold, x, centerY, barZ, 0.013, pullH, 0.016, 0.0045, 2);

    // Rounded chamfered brass end-caps top & bottom
    for (const sy of [-1, 1]) {
      rbox(owner, brassBright, x, centerY + sy * (pullH * 0.5 + 0.004), barZ, 0.014, 0.010, 0.017, 0.004, 2);
      // Chamfered standoffs + stepped circular door rosettes
      const standY = centerY + sy * (pullH * 0.36);
      cyl(owner, brassBright, x, standY, zFront + 0.003, 0.012, 0.0135, 0.006, 16, Math.PI / 2);
      rbox(owner, gold, x, standY, zFront + 0.012, 0.012, 0.020, 0.018, 0.003, 2);
    }

    // Recessed dark espresso-leather grip inlay matching D1 door handle + brass collar rings
    rbox(owner, leatherEspresso, x, centerY, barZ + 0.001, 0.0145, gripH, 0.014, 0.0035, 2);
    for (const sy of [-1, 1]) {
      rbox(owner, brassBright, x, centerY + sy * (gripH * 0.5 + 0.005), barZ + 0.0005, 0.0155, 0.010, 0.018, 0.002, 2);
    }
  }

  const baySpecs = [
    { id: 'north', centerZ: 0.76, width: 0.92, glass: false, longHang: false, seed: 1 },
    { id: 'center', centerZ: 1.70, width: 0.94, glass: true, longHang: false, seed: 3 },
    { id: 'south', centerZ: 2.64, width: 0.92, glass: false, longHang: true, seed: 5 },
  ];

  const PLINTH_H = 0.080;
  const H = 2.980;
  const D = 0.580;
  const doorH = H - PLINTH_H - 0.010; // 2.890 m (6 mm bottom clearance, 4 mm top clearance)

  for (let idx = 0; idx < baySpecs.length; idx++) {
    const spec = baySpecs[idx];
    const body = group(root, 0.60, 0, spec.centerZ);
    body.rotation.y = Math.PI / 2;
    body.userData.bayIndex = idx;

    const frame = group(body);
    const halfW = spec.width * 0.5;
    const innerW = spec.width - 0.056;
    const shelfD = D - 0.054;
    const shelfZ = -D * 0.5 - 0.004;

    // Carcass sides, top, lower deck above recessed plinth, warm back lining
    box(frame, carcassWood, -halfW + 0.014, PLINTH_H + (H - PLINTH_H) * 0.5, -D * 0.5, 0.028, H - PLINTH_H, D, idx * 0.23, 0.11);
    box(frame, carcassWood, halfW - 0.014, PLINTH_H + (H - PLINTH_H) * 0.5, -D * 0.5, 0.028, H - PLINTH_H, D, idx * 0.23 + 0.41, 0.07);
    box(frame, carcassWood, 0, H - 0.016, -D * 0.5, spec.width, 0.032, D, idx * 0.15, 0.29);
    // Bottom structural deck sitting on top of the recessed dark-bronze toe-kick
    box(frame, carcassWood, 0, PLINTH_H + 0.012, -D * 0.5, spec.width, 0.024, D, idx * 0.19, 0.05);
    // Recessed dark-bronze shadow toe-kick backing inside each bay
    box(frame, bronze, 0, PLINTH_H * 0.5, -D * 0.5 - 0.022, spec.width, PLINTH_H, D - 0.044);
    box(frame, lining, 0, PLINTH_H + (H - PLINTH_H) * 0.5, -D + 0.012, spec.width - 0.040, H - PLINTH_H - 0.024, 0.024, idx * 0.31, 0.17);

    // Concealed vertical LED sensor strips with warm alabaster diffuser inside left & right front stiles
    verticalLedChannel(frame, -halfW + 0.036, H * 0.5 + 0.04, -0.056, H - 0.18);
    verticalLedChannel(frame, halfW - 0.036, H * 0.5 + 0.04, -0.056, H - 0.18);
    // Tiny brass PIR motion-sensor bezel inside top right stile
    cyl(frame, brassBright, halfW - 0.030, H - 0.085, -0.026, 0.006, 0.006, 0.004, 10, 0, 0, Math.PI / 2);

    // Shelves + Hanging contents + Leather storage boxes
    const drawers = [];
    const dressing = clothing(body);
    if (spec.glass) {
      const shelfYs = [1.02, 1.56, 2.12];
      for (const sy of shelfYs) {
        box(frame, lining, 0, sy, shelfZ, innerW, 0.022, shelfD, sy * 0.17, idx * 0.2);
        // Slim champagne-brass front shelf edge nosing
        rbox(frame, brassBright, 0, sy, shelfZ + shelfD * 0.5 + 0.002, innerW, 0.022, 0.006, 0.0015, 1);
        // Warm shelf under-lighting inside the smoked-glass display bay
        shelfUnderLed(frame, sy, shelfZ + shelfD * 0.5 - 0.036, innerW - 0.018);
      }
      stack(dressing, -0.19, 1.031, 4, spec.seed);
      stack(dressing, 0.19, 1.031, 3, spec.seed + 2);
      stack(dressing, -0.20, 1.571, 3, spec.seed + 4);
      leatherBox(dressing, 0.20, 1.571, -0.24, 0.26, 0.15, 0.31, -0.04);
      stack(dressing, -0.19, 2.131, 3, spec.seed + 3);
      leatherBox(dressing, 0.20, 2.131, -0.25, 0.30, 0.18, 0.34, 0.03);
      batch(dressing);
      hangingClothes(body, spec.width - 0.08, spec.seed, false);
    } else if (!spec.longHang) {
      for (const sy of [0.94, 2.28]) {
        box(frame, lining, 0, sy, shelfZ, innerW, 0.022, shelfD, sy * 0.13, idx * 0.18);
        rbox(frame, gold, 0, sy, shelfZ + shelfD * 0.5 + 0.002, innerW, 0.022, 0.005, 0.0015, 1);
      }
      stack(dressing, -0.20, 2.291, 3, spec.seed);
      leatherBox(dressing, 0.17, 2.291, -0.24, 0.34, 0.21, 0.36, -0.02);
      leatherBox(dressing, 0.17, 2.501, -0.24, 0.27, 0.15, 0.30, 0.05);
      batch(dressing);
      hangingClothes(body, spec.width - 0.08, spec.seed, false);
    } else {
      box(frame, lining, 0, 0.72, shelfZ, innerW, 0.022, shelfD, 0.11, idx * 0.24);
      rbox(frame, gold, 0, 0.72, shelfZ + shelfD * 0.5 + 0.002, innerW, 0.022, 0.005, 0.0015, 1);
      // Pair of tan leather knitwear/shoe storage boxes on lower shelf
      leatherBox(dressing, -0.21, 0.731, -0.24, 0.33, 0.19, 0.35, 0.02);
      leatherBox(dressing, 0.21, 0.731, -0.24, 0.31, 0.19, 0.34, -0.03);
      batch(dressing);
      hangingClothes(body, spec.width - 0.08, spec.seed, true);
    }

    batch(frame);

    // 3 interactive lower sliding drawers per bay with beveled fronts & brass hardware
    const drawerBaseY = PLINTH_H + 0.026;
    const drawerH = spec.longHang ? 0.19 : 0.255;
    for (let d = 0; d < 3; d++) {
      const drw = group(body, 0, drawerBaseY + d * (drawerH + 0.014) + drawerH * 0.5, -0.045);
      const dw = spec.width - 0.075;
      const boxD = 0.44;
      const sideH = drawerH * 0.74;
      const floorY = -drawerH * 0.36;

      // Beveled vertical-grain walnut drawer front
      rbox(drw, wood, 0, 0, 0, dw, drawerH, 0.024, 0.003, 2, idx * 0.27 + d * 0.11, d * 0.19);
      // Full drawer box: floor pad, left/right sides, back panel
      box(drw, lining, 0, floorY, -boxD * 0.5, dw - 0.04, 0.018, boxD, d * 0.12, idx * 0.2);
      rbox(drw, leatherVelvetPad, 0, floorY + 0.011, -boxD * 0.5, dw - 0.064, 0.005, boxD - 0.03, 0.002, 1);
      box(drw, lining, -dw * 0.5 + 0.016, -0.012, -boxD * 0.5, 0.018, sideH, boxD, 0.05, d * 0.14);
      box(drw, lining, dw * 0.5 - 0.016, -0.012, -boxD * 0.5, 0.018, sideH, boxD, 0.25, d * 0.14);
      box(drw, lining, 0, -0.012, -boxD + 0.009, dw - 0.04, sideH, 0.018, 0.18, d * 0.16);

      // Refined champagne-brass drawer pull with recessed shadow strip & chamfered standoffs
      rbox(drw, bronze, 0, 0.016, 0.013, 0.184, 0.020, 0.003, 0.001, 1);
      rbox(drw, gold, 0, 0.016, 0.027, 0.168, 0.012, 0.010, 0.003, 2);
      for (const sx of [-1, 1]) {
        rbox(drw, brassBright, sx * 0.064, 0.016, 0.019, 0.010, 0.010, 0.012, 0.002, 1);
        rbox(drw, brassBright, sx * 0.086, 0.016, 0.027, 0.006, 0.013, 0.011, 0.002, 1);
      }

      // Soft leather-lined jewelry & watch organizer tray inside the middle drawer (d === 1)
      if (d === 1) {
        jewelryTray(drw, dw, floorY + 0.010, boxD);
      }

      batch(drw);
      drw.userData = { bayIndex: idx, drawerIndex: d, open: false, progress: 0 };
      drawers.push(drw);
    }

    // Double hinged doors with beveled edges, book-matched vertical walnut grain & bespoke brass/leather pulls
    const leafW = spec.width * 0.5 - 0.006;
    const doors = [];
    for (const side of [-1, 1]) {
      const hinge = group(body, side * (halfW - 0.008), PLINTH_H + 0.006 + doorH * 0.5, 0.006);
      const leaf = group(hinge, -side * (leafW * 0.5), 0, 0);
      if (spec.glass) {
        // Slim champagne-brass aluminum frame + dark-bronze glazing gasket + smoked glass pane
        const t = 0.026;
        rbox(leaf, gold, -leafW * 0.5 + t * 0.5, 0, 0, t, doorH, 0.024, 0.0025, 2);
        rbox(leaf, gold, leafW * 0.5 - t * 0.5, 0, 0, t, doorH, 0.024, 0.0025, 2);
        rbox(leaf, gold, 0, doorH * 0.5 - t * 0.5, 0, leafW, t, 0.024, 0.0025, 2);
        rbox(leaf, gold, 0, -doorH * 0.5 + t * 0.5, 0, leafW, t, 0.024, 0.0025, 2);
        // Inner dark-bronze hairline gasket framing the glass
        const gt = 0.004;
        box(leaf, bronze, -leafW * 0.5 + t + gt * 0.5, 0, 0, gt, doorH - t * 2, 0.012);
        box(leaf, bronze, leafW * 0.5 - t - gt * 0.5, 0, 0, gt, doorH - t * 2, 0.012);
        box(leaf, bronze, 0, doorH * 0.5 - t - gt * 0.5, 0, leafW - t * 2, gt, 0.012);
        box(leaf, bronze, 0, -doorH * 0.5 + t + gt * 0.5, 0, leafW - t * 2, gt, 0.012);
        // Clear dark-smoked glass pane
        box(leaf, glass, 0, 0, 0, leafW - (t + gt) * 2, doorH - (t + gt) * 2, 0.008);
      } else {
        // Beveled vertical-grain Italian walnut door leaf (RoundedBoxGeometry for subtle light-catching reveals)
        const pairOffset = idx * 0.37 + (side < 0 ? 0.0 : 0.14);
        rbox(leaf, wood, 0, 0, 0, leafW, doorH, 0.024, 0.0038, 3, pairOffset, idx * 0.11);
        // Sleek chamfered champagne-brass architectural vertical inlay fillets
        rbox(leaf, brassBright, side * (leafW * 0.5 - 0.022), 0, 0.0125, 0.0055, doorH - 0.09, 0.0035, 0.0015, 2);
        rbox(leaf, brassBright, -side * (leafW * 0.5 - 0.022), 0, 0.0125, 0.0055, doorH - 0.09, 0.0035, 0.0015, 2);
        // Concealed European dark-bronze hinge cups on inner door edge (visible when swung open)
        for (const hy of [-1.06, 0.02, 1.12]) {
          cyl(leaf, bronze, side * (leafW * 0.5 - 0.024), hy, -0.0125, 0.017, 0.017, 0.006, 14, Math.PI / 2);
          rbox(leaf, gold, side * (leafW * 0.5 - 0.010), hy, -0.014, 0.022, 0.016, 0.008, 0.002, 1);
        }
      }

      // Tall sculpted champagne-brass bar pull with chamfered standoffs, rounded end caps & espresso-leather grip inlay
      // On smoked-glass bay, mount directly onto the slim champagne-brass vertical stile (Rimadesio/Poliform style).
      const pullX = spec.glass ? -side * (leafW * 0.5 - 0.013) : -side * (leafW * 0.5 - 0.048);
      doorPull(leaf, pullX, -0.18, 0.012);

      batch(leaf);
      hinge.userData = { door: true, side, bayIndex: idx };
      doors.push(hinge);
    }

    cases.push({
      id: spec.id,
      index: idx,
      body,
      doors,
      drawers,
      width: spec.width,
      open: false,
      progress: 0,
    });
  }

  // --- Shared Architectural Surround, Plinth, Shadow-Gap Bulkhead & 3D Fluted End Panel ---
  const surround = group(root);
  const fullMinZ = 0.270;
  const fullMaxZ = 3.130;
  const fullSpanZ = fullMaxZ - fullMinZ; // 2.860 m (world X = 0 .. WARDROBE.maxX)
  const midZ = (fullMinZ + fullMaxZ) * 0.5; // 1.700

  // 1. Continuous recessed dark-bronze shadow toe-kick plinth (Y = 0 .. 0.080) with slim brushed-brass base inlay strip
  box(surround, bronze, 0.272, 0.040, midZ, 0.544, 0.080, fullSpanZ);
  rbox(surround, brassBright, 0.545, 0.016, midZ, 0.006, 0.014, fullSpanZ, 0.0015, 1);
  // Subtle recessed brass top shadow fillet right below the doors
  rbox(surround, gold, 0.562, 0.079, midZ, 0.008, 0.006, fullSpanZ, 0.001, 1);

  // 2. Dark-bronze hairline shadow-gap mullions between the 3 bays (prevents any seam gap)
  for (const mz of [1.225, 2.175]) {
    box(surround, bronze, 0.310, PLINTH_H + (H - PLINTH_H) * 0.5, mz, 0.564, H - PLINTH_H, 0.012);
  }

  // 3. Left wall vertical-grain scribe filler panel (X = 0 wall, lz = 0.270 .. 0.300)
  rbox(surround, wood, 0.300, PLINTH_H + (H - PLINTH_H) * 0.5, 0.285, 0.600, H - PLINTH_H, 0.030, 0.002, 1, 0.08, 0.22);

  // 4. Right end-panel facing D1 (lz = 3.100 .. 3.130) with 3D vertical fluted walnut slats & brass corner bead!
  // Solid floor-to-ceiling vertical-grain walnut structural backing
  rbox(surround, wood, 0.300, PLINTH_H + (CEIL_H - PLINTH_H) * 0.5, 3.109, 0.600, CEIL_H - PLINTH_H, 0.018, 0.002, 1, 0.42, 0.05);
  // Brass plinth boot grounding the end panel (echoes D1 portal brass plinth boot!)
  rbox(surround, bronze, 0.300, 0.040, 3.112, 0.600, 0.080, 0.024, 0.002, 1);
  rbox(surround, brassBright, 0.300, 0.016, 3.126, 0.600, 0.014, 0.008, 0.0015, 1);
  rbox(surround, gold, 0.300, 0.080, 3.126, 0.600, 0.008, 0.008, 0.0015, 1);

  // 18 tighter sculpted 3D vertical fluted walnut slats along the D1-facing end panel (Y = 0.084 .. 3.136)
  const nSlats = 18;
  const slatStart = 0.024;
  const slatEnd = 0.580;
  const slatStep = (slatEnd - slatStart) / (nSlats - 1);
  const slatH = 3.052;
  const slatCenterY = 0.084 + slatH * 0.5;
  for (let s = 0; s < nSlats; s++) {
    const sx = slatStart + s * slatStep;
    // Alternating subtle grain offset + half-round reed profile for rich specular highlights
    cyl(surround, reedWood, sx, slatCenterY, 3.118, 0.0115, 0.0115, slatH, 10, 0, 0, 0, s * 0.13, s * 0.07);
  }
  // Subtle champagne-brass front corner edge bead framing the fluted panel next to D1
  rbox(surround, brassBright, 0.598, slatCenterY, 3.124, 0.009, slatH + 0.004, 0.012, 0.002, 2);
  // Delicate brass back vertical fillet against south wall
  rbox(surround, gold, 0.005, slatCenterY, 3.124, 0.008, slatH + 0.004, 0.010, 0.0015, 1);

  // 5. Seamless Floor-to-Ceiling Closure Bulkhead (Y = 2.980 .. CEIL_H = 3.300)
  // 5a. Lower 16 mm recessed dark-bronze shadow reveal above doors
  box(surround, bronze, 0.296, 2.988, midZ, 0.592, 0.016, fullSpanZ - 0.004);
  // 5b. Main vertical-grain walnut fascia bulkhead (Y = 2.996 .. 3.136, h = 0.140)
  rbox(surround, wood, 0.302, 3.066, midZ, 0.604, 0.140, fullSpanZ, 0.0025, 2, 0.21, 0.09);
  // 5c. Chamfered champagne-brass bead wrapping front AND right end panel (Y = 3.136 .. 3.148)
  rbox(surround, brassBright, 0.605, 3.142, midZ, 0.010, 0.012, fullSpanZ, 0.0025, 2);
  rbox(surround, brassBright, 0.300, 3.142, fullMaxZ - 0.004, 0.600, 0.012, 0.010, 0.0025, 2);
  // 5d. Upper flush ceiling closure bulkhead (Y = 3.148 .. 3.288, h = 0.140)
  rbox(surround, wood, 0.298, 3.218, midZ, 0.596, 0.140, fullSpanZ - 0.002, 0.002, 2, 0.33, 0.17);
  // 5e. 12 mm recessed dark-bronze shadow-gap reveal right beneath ceiling plaster (Y = 3.288 .. CEIL_H)
  box(surround, bronze, 0.290, CEIL_H - 0.006, midZ, 0.580, 0.012, fullSpanZ - 0.014);

  batch(surround);

  function findBay(obj) {
    let cur = obj;
    while (cur && cur !== root) {
      if (typeof cur.userData?.bayIndex === 'number') return cases[cur.userData.bayIndex];
      cur = cur.parent;
    }
    return null;
  }

  function findDrawer(obj) {
    let cur = obj;
    while (cur && cur !== root) {
      if (typeof cur.userData?.drawerIndex === 'number') return cur;
      cur = cur.parent;
    }
    return null;
  }

  function openBay(bay) {
    for (const c of cases) {
      if (c !== bay) {
        c.open = false;
        c.drawers.forEach((d) => (d.userData.open = false));
      }
    }
    bay.open = true;
    selected = bay;
  }

  function closeAll() {
    for (const c of cases) {
      c.open = false;
      c.drawers.forEach((d) => (d.userData.open = false));
    }
    selected = null;
  }

  return {
    root,
    cases,
    get active() {
      return selected;
    },
    get filled() {
      return filled;
    },
    interact(hitObject) {
      const bay = findBay(hitObject);
      if (!bay) return false;
      const drw = findDrawer(hitObject);
      if (drw && bay.open) {
        drw.userData.open = !drw.userData.open;
        selected = bay;
        return true;
      }
      if (selected === bay && bay.open) {
        bay.open = false;
        bay.drawers.forEach((d) => (d.userData.open = false));
        selected = null;
      } else {
        openBay(bay);
      }
      return true;
    },
    toggleDrawer(drawerIdx) {
      if (!selected) return;
      const drw = selected.drawers[drawerIdx];
      if (drw) drw.userData.open = !drw.userData.open;
    },
    toggleContents() {
      filled = !filled;
      for (const c of clothes) c.visible = filled;
    },
    close: closeAll,
    update(dt) {
      let moving = false;
      const speed = 3.2;
      for (const c of cases) {
        const target = c.open ? 1 : 0;
        if (Math.abs(c.progress - target) > 0.001) {
          c.progress += (target - c.progress) * Math.min(1, dt * speed);
          moving = true;
        } else {
          c.progress = target;
        }
        const e = c.progress * c.progress * (3 - 2 * c.progress);
        for (const h of c.doors) {
          h.rotation.y = h.userData.side * e * 1.48;
        }
        for (const drw of c.drawers) {
          const dtgt = drw.userData.open ? 1 : 0;
          if (Math.abs(drw.userData.progress - dtgt) > 0.001) {
            drw.userData.progress += (dtgt - drw.userData.progress) * Math.min(1, dt * 4.2);
            moving = true;
          } else {
            drw.userData.progress = dtgt;
          }
          const de = drw.userData.progress * drw.userData.progress * (3 - 2 * drw.userData.progress);
          drw.position.z = -0.045 + de * 0.34;
        }
      }
      return moving;
    },
  };
}
