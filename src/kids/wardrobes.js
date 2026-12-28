import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ALCOVE } from './layout.js';

// Interactive 3-bay built-in Kids' Wardrobe along the Alcove West wall (X in [0, 0.60], Z in [0.28, 3.12]).
// Local +Z faces into the alcove (+X in world space).
export function buildKidsWardrobes(parent, mats, textile) {
  const root = new THREE.Group();
  root.name = 'KidsWardrobes';
  parent.add(root);

  const cases = [];
  const clothes = [];
  let selected = null;
  let filled = true;

  const wood = mats.walnutMat;
  const lining = mats.walnutMat.clone();
  lining.color.setHex(0xcab59c);
  lining.emissive = new THREE.Color(0x3a2414);
  lining.emissiveIntensity = 0.35;
  const gold = mats.champagneChromeMat;
  const glowStrip = mats.warmLedMat;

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
    color: 0x3b352f,
    roughness: 0.16,
    metalness: 0.08,
    transmission: 0.0,
    transparent: true,
    opacity: 0.32,
    clearcoat: 0.55,
    clearcoatRoughness: 0.18,
    envMapIntensity: 0.85,
    depthWrite: false,
  });

  const unit = new THREE.BoxGeometry();
  const group = (owner, x = 0, y = 0, z = 0) => {
    const n = new THREE.Group();
    n.position.set(x, y, z);
    owner.add(n);
    return n;
  };
  const piece = (owner, geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    owner.add(m);
    return m;
  };
  const box = (owner, mat, x, y, z, w, h, d) => {
    const m = piece(owner, unit, mat, x, y, z);
    m.scale.set(w, h, d);
    return m;
  };

  function batch(owner) {
    const parts = new Map();
    for (const mesh of [...owner.children]) {
      if (!mesh.isMesh) continue;
      mesh.updateMatrix();
      const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      if (!parts.has(mesh.material)) parts.set(mesh.material, []);
      parts.get(mesh.material).push(geo.applyMatrix4(mesh.matrix));
      owner.remove(mesh);
    }
    for (const [mat, items] of parts) {
      const mesh = piece(owner, mergeGeometries(items), mat, 0, 0, 0);
      mesh.receiveShadow = true;
      mesh.castShadow = mat !== glass && mat !== glowStrip;
    }
  }

  function clothing(owner) {
    const node = group(owner);
    clothes.push(node);
    return node;
  }

  function stack(owner, x, base, n, seed) {
    for (let i = 0; i < n; i++) {
      const folded = piece(
        owner,
        new RoundedBoxGeometry(0.24, 0.06, 0.34, 2, 0.022),
        linen[(seed + i) % linen.length],
        x + 0.005 * Math.sin(i),
        base + 0.03 + i * 0.061,
        -0.25
      );
      folded.rotation.y = 0.04 * Math.sin(i + seed);
    }
  }

  function hangingClothes(owner, width, seed, longHang) {
    const railY = longHang ? 2.48 : 2.15;
    const neck = railY - 0.075;
    const rail = piece(owner, new THREE.CylinderGeometry(0.012, 0.012, width - 0.04, 14), gold, 0, railY, -0.27);
    rail.rotation.z = Math.PI / 2;
    const contents = clothing(owner);
    const count = longHang ? 5 : 6;
    for (let i = 0; i < count; i++) {
      const x = width * (i - (count - 1) * 0.5) * 0.13;
      const hook = new THREE.CatmullRomCurve3(
        [[0, -0.075], [0, -0.03], [0.018, -0.005], [0, 0.018], [-0.018, -0.004]].map(
          ([z, y]) => new THREE.Vector3(0, y, z)
        )
      );
      piece(contents, new THREE.TubeGeometry(hook, 10, 0.003, 5, false), gold, x, railY, -0.27);
      const length = longHang ? 1.28 + 0.08 * Math.sin(i * 2.3 + seed) : 0.72 + 0.1 * Math.sin(i * 3.1 + seed);
      const cloth = linen[(i + seed) % linen.length];
      const fabric = new THREE.PlaneGeometry(1, 1, 18, 16);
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
      piece(contents, fabric, cloth, x, neck, -0.27);
    }
  }

  const baySpecs = [
    { id: 'north', centerZ: 0.76, width: 0.92, glass: false, longHang: false, seed: 1 },
    { id: 'center', centerZ: 1.70, width: 0.94, glass: true, longHang: false, seed: 3 },
    { id: 'south', centerZ: 2.64, width: 0.92, glass: false, longHang: true, seed: 5 },
  ];

  const H = 2.98;
  const D = 0.58;
  const doorH = H - 0.09;

  for (let idx = 0; idx < baySpecs.length; idx++) {
    const spec = baySpecs[idx];
    const body = group(root, ALCOVE.wardrobe.maxX, 0, spec.centerZ);
    body.rotation.y = Math.PI / 2;
    body.userData.bayIndex = idx;

    const frame = group(body);
    const halfW = spec.width * 0.5;
    // Carcass sides, top, bottom plinth, back lining
    box(frame, wood, -halfW + 0.014, H * 0.5, -D * 0.5, 0.028, H, D);
    box(frame, wood, halfW - 0.014, H * 0.5, -D * 0.5, 0.028, H, D);
    box(frame, wood, 0, H - 0.016, -D * 0.5, spec.width, 0.032, D);
    box(frame, wood, 0, 0.04, -D * 0.5, spec.width, 0.08, D);
    box(frame, lining, 0, H * 0.5, -D + 0.012, spec.width - 0.04, H - 0.08, 0.024);

    // Interior warm LED strips tucked inside left & right front stiles
    box(frame, glowStrip, -halfW + 0.035, H * 0.5 + 0.04, -0.055, 0.012, H - 0.16, 0.012);
    box(frame, glowStrip, halfW - 0.035, H * 0.5 + 0.04, -0.055, 0.012, H - 0.16, 0.012);

    // Shelves + Hanging contents
    const drawers = [];
    if (spec.glass) {
      box(frame, lining, 0, 1.02, -D * 0.5, spec.width - 0.05, 0.022, D - 0.05);
      box(frame, lining, 0, 1.56, -D * 0.5, spec.width - 0.05, 0.022, D - 0.05);
      box(frame, lining, 0, 2.12, -D * 0.5, spec.width - 0.05, 0.022, D - 0.05);
      const folded = clothing(body);
      stack(folded, -0.18, 1.032, 4, spec.seed);
      stack(folded, 0.18, 1.032, 3, spec.seed + 2);
      stack(folded, -0.16, 1.572, 3, spec.seed + 4);
      stack(folded, 0.17, 1.572, 4, spec.seed + 1);
      stack(folded, 0, 2.132, 3, spec.seed + 3);
      batch(folded);
      hangingClothes(body, spec.width - 0.08, spec.seed, false);
    } else if (!spec.longHang) {
      box(frame, lining, 0, 0.94, -D * 0.5, spec.width - 0.05, 0.022, D - 0.05);
      box(frame, lining, 0, 2.28, -D * 0.5, spec.width - 0.05, 0.022, D - 0.05);
      const folded = clothing(body);
      stack(folded, -0.18, 2.292, 3, spec.seed);
      stack(folded, 0.18, 2.292, 2, spec.seed + 3);
      batch(folded);
      hangingClothes(body, spec.width - 0.08, spec.seed, false);
    } else {
      box(frame, lining, 0, 0.72, -D * 0.5, spec.width - 0.05, 0.022, D - 0.05);
      hangingClothes(body, spec.width - 0.08, spec.seed, true);
    }

    batch(frame);

    // 3 interactive lower sliding drawers per solid bay (and 3 display drawers in glass bay)
    const drawerBaseY = 0.10;
    const drawerH = spec.longHang ? 0.19 : 0.255;
    for (let d = 0; d < 3; d++) {
      const drw = group(body, 0, drawerBaseY + d * (drawerH + 0.014) + drawerH * 0.5, -0.045);
      const dw = spec.width - 0.075;
      box(drw, wood, 0, 0, 0, dw, drawerH, 0.024);
      box(drw, lining, 0, -drawerH * 0.35, -0.22, dw - 0.04, 0.02, 0.44);
      box(drw, lining, -dw * 0.5 + 0.015, -0.01, -0.22, 0.02, drawerH * 0.7, 0.44);
      box(drw, lining, dw * 0.5 - 0.015, -0.01, -0.22, 0.02, drawerH * 0.7, 0.44);
      box(drw, gold, 0, 0.015, 0.024, 0.16, 0.014, 0.022);
      batch(drw);
      drw.userData = { bayIndex: idx, drawerIndex: d, open: false, progress: 0 };
      drawers.push(drw);
    }

    // Double hinged doors
    const leafW = spec.width * 0.5 - 0.008;
    const doors = [];
    for (const side of [-1, 1]) {
      const hinge = group(body, side * (halfW - 0.01), 0.08 + doorH * 0.5, 0.006);
      const leaf = group(hinge, -side * (leafW * 0.5), 0, 0);
      if (spec.glass) {
        // Slim champagne-brass aluminum frame + smoked glass pane
        const t = 0.028;
        box(leaf, gold, -leafW * 0.5 + t * 0.5, 0, 0, t, doorH, 0.024);
        box(leaf, gold, leafW * 0.5 - t * 0.5, 0, 0, t, doorH, 0.024);
        box(leaf, gold, 0, doorH * 0.5 - t * 0.5, 0, leafW, t, 0.024);
        box(leaf, gold, 0, -doorH * 0.5 + t * 0.5, 0, leafW, t, 0.024);
        box(leaf, glass, 0, 0, 0, leafW - t * 2, doorH - t * 2, 0.008);
      } else {
        box(leaf, wood, 0, 0, 0, leafW, doorH, 0.024);
        // Slim recessed brass edge fillet
        box(leaf, gold, side * (leafW * 0.5 - 0.024), 0, 0.014, 0.009, doorH - 0.08, 0.006);
        box(leaf, gold, -side * (leafW * 0.5 - 0.024), 0, 0.014, 0.009, doorH - 0.08, 0.006);
      }
      // Tall vertical sculpted brass bar pull
      box(leaf, gold, -side * (leafW * 0.5 - 0.048), -0.18, 0.036, 0.014, 0.92, 0.014);
      box(leaf, gold, -side * (leafW * 0.5 - 0.048), 0.22, 0.02, 0.014, 0.018, 0.03);
      box(leaf, gold, -side * (leafW * 0.5 - 0.048), -0.58, 0.02, 0.014, 0.018, 0.03);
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

  // Top crown bulkhead cap & cornice trim
  const crown = group(root, ALCOVE.wardrobe.maxX - 0.29, 3.06, 1.70);
  box(crown, wood, 0, 0, 0, 0.60, 0.16, 2.86);
  box(crown, gold, 0.30, -0.075, 0, 0.014, 0.016, 2.86);
  batch(crown);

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
