import * as THREE from 'three';

const MARBLE_FACE_X = 0.024;
const PLINTH_H = 0.06;
const SOUTH_WALL_LOCAL_Z = 3.62;
const NORTH_WALL_LOCAL_Z = 9.2;

// Ensure every attribute stays finite and normalized after deformation.
function sanitizeNormals(geometry) {
  const n = geometry.attributes.normal;
  for (let i = 0; i < n.count; i++) {
    const nx = n.getX(i);
    const ny = n.getY(i);
    const nz = n.getZ(i);
    const lenSq = nx * nx + ny * ny + nz * nz;
    if (!Number.isFinite(lenSq) || lenSq < 1e-6) {
      n.setXYZ(i, 1, 0, 0);
    } else {
      const inv = 1 / Math.sqrt(lenSq);
      n.setXYZ(i, nx * inv, ny * inv, nz * inv);
    }
  }
  n.needsUpdate = true;
}

// Smoothly blend the lower (1.53) and upper (0.90) vertical scales across y=1.5
// to remove the slope kink that otherwise creases the upper ripples.
function rippleY(y) {
  const s = THREE.MathUtils.smoothstep(y, 1.25, 1.75);
  const yLow = 2.295 + (y - 1.5) * 1.53;
  const yHigh = 2.295 + (y - 1.5) * 0.90;
  return yLow * (1 - s) + yHigh * s;
}

// The two carved shells and their recessed light channels share the same
// partition in the original elevation. Use it before resizing either part,
// so the fit is independent of Draco's vertex order and UV seams.
function fitProfile(mesh, ripple = false) {
  const geometry = mesh.geometry = mesh.geometry.clone();
  const { position, normal } = geometry.attributes;
  const n = new THREE.Vector3();
  const recess = new THREE.BufferAttribute(new Float32Array(position.count), 1);

  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const bowl = !ripple && z - 0.32 * y < 6.08;
    // Feather the plaster back to the slab below the hollow core. Its
    // deepest point sits only 9 mm forward of the marble face.
    const taper = THREE.MathUtils.smoothstep(y, 1.23, 1.44);
    const sx = ripple ? 0.62 - 0.525 * taper : bowl ? 0.59 : 0.78;
    // Carry the lowest part of the return behind the floating cabinet.
    const tail = !bowl && !ripple && y < 0.88;
    const sy = ripple ? 1.0 : bowl ? 0.56 : tail ? 1.18 : 0.86;
    const sz = ripple ? 0.91 : bowl ? 0.92 : 0.7;
    const shear = ripple ? 0 : bowl ? 0.12 : 0.105;

    recess.setX(i, bowl ? 1 : 0);

    const nx = MARBLE_FACE_X + (x - MARBLE_FACE_X) * sx;
    const ny = ripple
      ? Math.max(PLINTH_H, rippleY(y))
      : bowl
        ? 2.68 + (y - 2.36) * sy
        : 0.42 + 0.88 * 0.86 + (y - 0.88) * sy;
    const nz = ripple
      ? 3.65 + (z - 3.65) * sz
      : bowl
        ? 5.89 + (z - 5.74) * sz + shear * (y - 2.36)
        : 6.12 + (z - 6.7) * sz + shear * (y - 1.32);

    position.setXYZ(i, nx, ny, nz);

    // Inverse transpose keeps Blender's split normals at the rolled edges.
    n.fromBufferAttribute(normal, i);
    if (ripple) {
      // Smooth normals are recomputed after perimeter feathering.
      n.set(n.x / sx, n.y, n.z / sz);
    } else {
      n.set(n.x / sx, (n.y - shear * n.z / sz) / sy, n.z / sz);
    }
    if (n.lengthSq() > 1e-8) n.normalize();
    else n.set(1, 0, 0);
    normal.setXYZ(i, n.x, n.y, n.z);
  }

  if (mesh.name === 'KidsWall_ContourLobes') {
    geometry.setAttribute('recess', recess);
  }
  position.needsUpdate = true;
  normal.needsUpdate = true;
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

// Eliminate stair-stepped sawtooth edges along the bottom and outer silhouette
// of KidsWall_LowerRipples where the Blender grid skirt crosses the flat marble
// plane (x = 0.024). Diffuse a smooth topological feather mask from the border,
// damp ripple peaks before crossing the slab, keep clear of the south D1 corner
// and Y = 0.06 shadow plinth, then recompute smooth vertex normals.
function smoothLowerRipples(mesh) {
  const geometry = mesh.geometry;
  const pos = geometry.attributes.position;
  const index = geometry.index;
  if (!index) return;

  const count = pos.count;
  const idx = index.array;

  // Build vertex adjacency and detect boundary skirt edges (count === 1).
  const edgeCounts = new Map();
  const edgeKey = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`);
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2];
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      const k = edgeKey(u, v);
      edgeCounts.set(k, (edgeCounts.get(k) || 0) + 1);
    }
  }

  const adj = Array.from({ length: count }, () => []);
  const isBoundary = new Uint8Array(count);
  for (const [k, cnt] of edgeCounts) {
    const comma = k.indexOf(',');
    const a = Number(k.slice(0, comma));
    const b = Number(k.slice(comma + 1));
    adj[a].push(b);
    adj[b].push(a);
    if (cnt === 1) {
      isBoundary[a] = 1;
      isBoundary[b] = 1;
    }
  }

  // BFS edge distance from the raw stair-stepped perimeter skirt.
  const dist = new Int32Array(count).fill(-1);
  const queue = [];
  for (let i = 0; i < count; i++) {
    if (isBoundary[i]) {
      dist[i] = 0;
      queue.push(i);
    }
  }
  for (let head = 0; head < queue.length; head++) {
    const u = queue[head];
    const nextD = dist[u] + 1;
    const nbs = adj[u];
    for (let j = 0; j < nbs.length; j++) {
      const v = nbs[j];
      if (dist[v] === -1) {
        dist[v] = nextD;
        queue.push(v);
      }
    }
  }

  // Topological Laplacian diffusion turns the blocky grid border into a
  // silky-smooth multi-ring feathering envelope.
  let mask = new Float32Array(count);
  let nextMask = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    mask[i] = dist[i] <= 0 ? 0 : Math.min(1, (dist[i] - 0.5) / 8.0);
  }
  for (let iter = 0; iter < 20; iter++) {
    for (let i = 0; i < count; i++) {
      if (dist[i] <= 0) { nextMask[i] = 0; continue; }
      if (dist[i] >= 14) { nextMask[i] = 1; continue; }
      const nbs = adj[i];
      if (nbs.length === 0) { nextMask[i] = mask[i]; continue; }
      let sum = 0;
      for (let j = 0; j < nbs.length; j++) sum += mask[nbs[j]];
      nextMask[i] = 0.30 * mask[i] + 0.70 * (sum / nbs.length);
    }
    const tmp = mask; mask = nextMask; nextMask = tmp;
  }

  // Smooth raw relief elevation strongly near the perimeter and subtly inside
  // to polish micro-facets into CNC-milled plaster waves.
  let relief = new Float32Array(count);
  let nextRelief = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    relief[i] = Math.max(0, pos.getX(i) - MARBLE_FACE_X);
  }
  for (let iter = 0; iter < 6; iter++) {
    for (let i = 0; i < count; i++) {
      if (dist[i] <= 0) { nextRelief[i] = 0; continue; }
      const nbs = adj[i];
      if (nbs.length === 0) { nextRelief[i] = relief[i]; continue; }
      const edgeWeight = 1.0 - THREE.MathUtils.smoothstep(mask[i], 0.10, 0.85);
      const blend = 0.65 * edgeWeight + 0.08 * (1.0 - edgeWeight);
      let sum = 0;
      for (let j = 0; j < nbs.length; j++) sum += relief[nbs[j]];
      nextRelief[i] = relief[i] * (1.0 - blend) + (sum / nbs.length) * blend;
    }
    const tmp = relief; relief = nextRelief; nextRelief = tmp;
  }

  // Apply continuous envelope: tuck gently behind the marble plane along the
  // perimeter without stepping forward across coarse boundary triangles, and
  // preserve a crisp alabaster margin beside the plinth & D1 return pilaster.
  for (let i = 0; i < count; i++) {
    const y = Math.max(PLINTH_H, pos.getY(i));
    const z = pos.getZ(i);
    if (dist[i] <= 0) {
      pos.setXYZ(i, 0.018, y, z);
      continue;
    }
    const edgeFade = THREE.MathUtils.smoothstep(mask[i], 0.16, 0.86);
    const bottomFade = THREE.MathUtils.smoothstep(y, 0.08, 0.50);
    const southFade = THREE.MathUtils.smoothstep(z, 3.74, 4.18);
    const m = edgeFade * bottomFade * southFade;
    const base = 0.0238 + 0.0002 * m;
    pos.setXYZ(i, base + relief[i] * m, y, z);
  }

  pos.needsUpdate = true;
  geometry.computeVertexNormals();
  sanitizeNormals(geometry);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

// Precision architectural dark-bronze shadow-gap skirting plinth along the base
// of the feature wall (Y = 0..0.06), matching the window mullions and D1 frame.
function addFeatureWallPlinth(wall, mats) {
  if (wall.getObjectByName('KidsWall_ShadowPlinth')) return;
  const plinthGroup = new THREE.Group();
  plinthGroup.name = 'KidsWall_ShadowPlinth';

  const spanZ = NORTH_WALL_LOCAL_Z - SOUTH_WALL_LOCAL_Z;
  const centerZ = (NORTH_WALL_LOCAL_Z + SOUTH_WALL_LOCAL_Z) * 0.5;

  const bronzeMat = (mats.darkBronzeMat ? mats.darkBronzeMat.clone() : new THREE.MeshStandardMaterial({
    color: 0x332a22,
    metalness: 0.82,
    roughness: 0.30,
  }));

  // Main skirting plinth (sits 3 mm proud of marble face to avoid z-fighting;
  // bottom lifted 0.5 mm off floor plane Y = 0).
  const bodyH = 0.0545;
  const bodyD = 0.027;
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(bodyD, bodyH, spanZ),
    bronzeMat
  );
  body.name = 'KidsWall_ShadowPlinthBody';
  body.position.set(bodyD * 0.5, 0.0005 + bodyH * 0.5, centerZ);
  body.castShadow = false;
  body.receiveShadow = true;

  // Recessed shadow-gap trim rail immediately below Y = 0.060.
  const revealMat = bronzeMat.clone();
  revealMat.color.multiplyScalar(0.55);
  revealMat.roughness = 0.55;
  const revealH = 0.005;
  const revealD = 0.025;
  const reveal = new THREE.Mesh(
    new THREE.BoxGeometry(revealD, revealH, spanZ),
    revealMat
  );
  reveal.name = 'KidsWall_ShadowPlinthReveal';
  reveal.position.set(revealD * 0.5, 0.055 + revealH * 0.5, centerZ);
  reveal.castShadow = false;
  reveal.receiveShadow = true;

  // Subtle champagne-bronze chamfer highlight along the top nose of the plinth.
  const trimMat = (mats.champagneChromeMat ? mats.champagneChromeMat.clone() : bronzeMat.clone());
  trimMat.roughness = 0.28;
  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(0.003, 0.0025, spanZ),
    trimMat
  );
  trim.name = 'KidsWall_ShadowPlinthTrim';
  trim.position.set(0.0258, 0.0552, centerZ);
  trim.castShadow = false;
  trim.receiveShadow = true;

  plinthGroup.add(body, reveal, trim);
  wall.add(plinthGroup);
}

// Reproject the indirect cove onto the stationary slab joints. Integrating
// along the actual ribbon edges keeps the wash continuous at grazing angles.
function marbleWash(marble, strips) {
  const width = 768, height = 448;
  const pixels = new Uint8Array(width * height);
  const p = strips.geometry.attributes.position;
  const uv = new THREE.BufferAttribute(new Float32Array(marble.geometry.attributes.position.count * 2), 2);
  const slab = marble.geometry.attributes.position;
  for (let i = 0; i < slab.count; i++) {
    uv.setXY(
      i,
      THREE.MathUtils.clamp((slab.getZ(i) - 3.6) / 5.6, 0, 1),
      THREE.MathUtils.clamp(slab.getY(i) / 3.32, 0, 1)
    );
  }
  marble.geometry = marble.geometry.clone();
  marble.geometry.setAttribute('uv1', uv);

  // Tabulate radial falloff once instead of evaluating two exponentials
  // per sample per texel on the startup thread.
  const radius = 56;
  const falloff = new Float32Array(2 * radius * radius + 1);
  for (let r2 = 0; r2 < falloff.length; r2++) {
    falloff[r2] = 255 * (0.68 * Math.exp(-r2 / 140) + 0.32 * Math.exp(-r2 / 1280));
  }
  const maxR2 = falloff.length - 1;

  for (let i = 0; i < p.count; i++) {
    if (p.getX(i) > 0.1) continue; // inside the bowl, screened from the marble
    const cx = (p.getZ(i) - 3.6) / 5.6 * width;
    const cy = p.getY(i) / 3.32 * height;
    const upper = THREE.MathUtils.smoothstep(p.getY(i), 1.45, 2.25);
    const shoulder = THREE.MathUtils.smoothstep(p.getZ(i), 6.65, 7.1);
    const strength = (1 - 0.94 * upper * shoulder) * THREE.MathUtils.smoothstep(p.getY(i), 0.6, 0.84);
    for (let y = Math.max(0, Math.ceil(cy - radius)); y < Math.min(height, cy + radius); y++) {
      for (let x = Math.max(0, Math.ceil(cx - radius)); x < Math.min(width, cx + radius); x++) {
        const r2 = Math.min(maxR2, Math.round((x - cx) ** 2 + (y - cy) ** 2));
        // Encode the penumbra with more precision than linear 8-bit intensity.
        const gain = Math.sqrt(255 * strength * falloff[r2]);
        const k = y * width + x;
        pixels[k] = Math.max(pixels[k], Math.round(gain));
      }
    }
  }

  const map = new THREE.DataTexture(pixels, width, height, THREE.RedFormat);
  map.channel = 1;
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;

  marble.material.aoMap = null;
  marble.material.emissiveMap = map;
  marble.material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
      `
        float wallHeight = vEmissiveMapUv.y;
        // Keep the alabaster Calacatta marble bright and veined up to the
        // ceiling instead of crushing the upper corner to near-black.
        diffuseColor.rgb *= mix(0.90, 0.56, smoothstep(0.45, 0.95, wallHeight));
        float wash = texture2D(emissiveMap, vEmissiveMapUv).r;
        totalEmissiveRadiance *= vec3(4.2, 3.35, 2.35) * wash * wash;
      `);
  };
}

export function refineRelief(wall, mats) {
  const strips = wall.getObjectByName('KidsWall_LEDStrips');
  const lobes = wall.getObjectByName('KidsWall_ContourLobes');
  const ripples = wall.getObjectByName('KidsWall_LowerRipples');
  const marble = wall.getObjectByName('KidsWall_MarbleSlabs');

  fitProfile(lobes);
  fitProfile(strips);

  // Isolate the sculptural channels from the ceiling's shared LED circuit,
  // tuck the emitter slightly deeper into the undercut so zero neon pixels
  // peek past the sculpted lips, and fade out the narrow lower tail.
  strips.material = strips.material.clone();
  const p = strips.geometry.attributes.position;
  const colors = new THREE.BufferAttribute(new Float32Array(p.count * 3), 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const tuckX = x > 0.1 ? x - 0.003 : Math.max(0.0255, x - 0.0035);
    p.setX(i, tuckX);
    const fade = THREE.MathUtils.smoothstep(y, 0.78, 1.08);
    colors.setXYZ(i, fade, fade, fade);
  }
  p.needsUpdate = true;
  strips.geometry.setAttribute('color', colors);
  strips.geometry.computeBoundingBox();
  strips.geometry.computeBoundingSphere();
  strips.material.vertexColors = true;
  strips.castShadow = false;
  strips.receiveShadow = false;
  strips.onBeforeRender = () => {
    strips.material.color.copy(mats.contourWallMat.emissive)
      .multiplyScalar(2.2 * mats.contourWallMat.emissiveIntensity);
  };

  fitProfile(ripples, true);
  smoothLowerRipples(ripples);
  addFeatureWallPlinth(wall, mats);
  marbleWash(marble, strips);

  // Use smooth inverse-transpose vertex normals (vTread) instead of flat
  // dFdx/dFdy screen derivatives so CNC contour risers read as silky machined
  // matte-lacquered limestone layers without gritty black bands or faceting.
  mats.contourWallMat.onBeforeCompile = shader => {
    shader.vertexShader = `
      attribute float recess;
      varying float vRecess;
      varying float vTread;
      varying vec3 vLocalPos;
    ` + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vRecess = recess;
      vTread = clamp(abs(normal.x), 0.0, 1.0);
      vLocalPos = position;
    `);
    shader.fragmentShader = `
      varying float vRecess;
      varying float vTread;
      varying vec3 vLocalPos;
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
      float depth = smoothstep(0.032, 0.16, vLocalPos.x);
      float cove = smoothstep(0.116, 0.138, vLocalPos.x) * (1.0 - smoothstep(0.142, 0.162, vLocalPos.x));
      float lip = smoothstep(0.28, 0.88, vTread);
      float light = mix(0.28, 0.86, lip) * mix(1.0, 0.34 + 0.82 * depth, vRecess);
      float spill = mix(0.14, 0.045 + 2.6 * cove * (1.0 - smoothstep(2.26, 2.86, vLocalPos.y)), vRecess);
      light *= mix(1.0, 0.78 + 0.36 * lip, vRecess);
      outgoingLight = (outgoingLight - totalEmissiveRadiance) * light * vec3(0.98, 1.03, 1.12) + totalEmissiveRadiance * spill;
      #include <opaque_fragment>
    `);
  };

  // Gently soften ambient occlusion contrast on the carved lower ripples so
  // valleys hold sculptural shadow without harsh dark striping.
  mats.lowerRippleMat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      outgoingLight *= mix(0.62, 1.0, smoothstep(0.18, 0.90, texture2D(aoMap, vAoMapUv).r));
      #include <opaque_fragment>
    `);
  };
}
