import * as THREE from 'three';
const SOUTH_WALL_LOCAL_Z = 3.62;
const NORTH_WALL_LOCAL_Z = 9.2;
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
function marbleWash(marble, p) {
  const width = 768, height = 448;
  const pixels = new Uint8Array(width * height);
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
    const cx = (p.getZ(i) - 3.6) / 5.6 * width;
    const cy = p.getY(i) / 3.32 * height;
    const strength = THREE.MathUtils.smoothstep(p.getY(i), 0.55, 0.95);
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

// Work in elevation coordinates (u to the right, y up). Each concentric
// course has a rounded nose and a narrow shaded return. Share the seam
// vertices so the normals wrap continuously around each carving.
function carving(courses, segments, profile, closed = true) {
  const xyz = [], uv = [], shade = [], glow = [], indices = [];
  const cols = closed ? segments : segments + 1;
  const rows = courses * 8;
  for (let i = 0; i <= rows + 1; i++) {
    const r = Math.min(1, i / rows);
    const ridge = i > rows ? 0 : [0, 0.74, 0.94, 0.99, 1, 0.99, 0.95, 0.84][i % 8];
    for (let j = 0; j < cols; j++) {
      const [u, y, depth, amplitude, spill] = profile(r, j / segments);
      xyz.push(i > rows ? 0.018 : depth + amplitude * ridge, y, NORTH_WALL_LOCAL_Z - u);
      uv.push(u / 1.6, y / 1.6);
      const ao = 1 - (1 - ridge) * Math.min(0.78, amplitude * 64);
      shade.push(ao, ao ** 1.13, ao ** 1.28);
      glow.push(i > rows ? 0 : spill);
      if (i && j < segments) {
        const a = (i - 1) * cols + j, b = (i - 1) * cols + (j + 1) % cols;
        if (!closed || i > 1) indices.push(a, a + cols, b);
        indices.push(b, a + cols, b + cols);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [key, values, size] of [['position', xyz, 3], ['uv', uv, 2], ['color', shade, 3], ['spill', glow, 1]]) {
    g.setAttribute(key, new THREE.Float32BufferAttribute(values, size));
  }
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

const smooth = THREE.MathUtils.smoothstep;
function comma(r, t) {
  const a = t * 2 * Math.PI;
  const v = r * Math.sin(a);
  const u = 2.11 + (0.62 + 0.42 * v * v) * r * Math.cos(a) - 1.11 * v * v + 0.23 * v;
  const y = 1.71 + 1.24 * v;
  const tail = smooth(y, 0.73, 1.32);
  const roll = smooth(r, 0.966, 1);
  return [u, y, 0.075 + tail * (0.156 - 0.102 * r) - 0.047 * roll,
    0.015 * smooth(r, 0, 0.17), 1.15 * roll + 0.82 * smooth(r, 0.64, 1) * (1 - v)];
}

function bowl(r, t) {
  const a = t * 2 * Math.PI;
  const h = r * Math.cos(a), v = r * Math.sin(a);
  const rim = smooth(r, 0.87, 0.98);
  return [3.24 + 1.12 * h + 0.14 * v, 2.49 + 0.43 * v - 0.32 * h,
    0.085 + 0.086 * r * r + 0.029 * rim - 0.116 * smooth(r, 0.955, 1),
    0.012 * smooth(r, 0, 0.16) * (1 - rim),
    (0.04 + 3.3 * Math.exp(-(((r - 0.925) / 0.030) ** 2))) * (1 - 0.65 * v)];
}

// Nested arches spread out from behind the headboard and sweep up at
// the right. Sink the ends gently into the stone before the last vertex.
function flutes(r, t) {
  const a = Math.PI * (1 - t);
  const h = Math.cos(a), v = Math.sin(a);
  const u = 3.02 + (0.16 + 1.54 * r) * h + 0.18 * v * Math.sin(5 * r);
  const y = 0.64 + (0.22 + 1.98 * r) * v + 1.25 * r ** 2 * Math.max(0, h) ** 4;
  // Terminate each rib in a short rounded nose. Keep the carving proud
  // through the outer course, then turn its edge back into the marble.
  // A radiused corner joins the terminal line to the outside arch.
  const corner = Math.max(0, (r - 0.86) / 0.14);
  const setback = 0.105 * (1 - Math.sqrt(Math.max(0, 1 - corner * corner)));
  const tip = 1 - t - setback;
  const end = smooth(y, 0.80, 1.06) * smooth(u, 1.65, 1.84) * smooth(t, 0, 0.10) * smooth(tip, 0.048, 0.092);
  const shoulder = smooth(r, 0.91, 1);
  const depth = 0.018 + end * (0.032 - 0.014 * shoulder);
  const amplitude = smooth(tip, 0.055, 0.094) * end * (0.012 - 0.002 * shoulder);
  return [u, y, depth, amplitude, 0.24 * end * smooth(y, 1.6, 2.2)];
}

function finish(mat) {
  mat.aoMap = mat.emissiveMap = null;
  mat.vertexColors = true;
  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float spill; varying float vSpill;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSpill = spill;');
    shader.fragmentShader = 'varying float vSpill;\n' +
      shader.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= vSpill;');
  };
}

export function refineRelief(wall, mats) {
  const lobes = wall.getObjectByName('KidsWall_ContourLobes');
  const ripples = wall.getObjectByName('KidsWall_LowerRipples');
  const strips = wall.getObjectByName('KidsWall_LEDStrips');
  lobes.geometry = carving(14, 224, comma);
  const recess = lobes.clone();
  recess.name = 'KidsWall_Recess';
  recess.geometry = carving(21, 224, bowl);
  wall.add(recess);
  ripples.geometry = carving(32, 160, flutes, false);
  finish(mats.contourWallMat);
  finish(mats.lowerRippleMat);

  // Project the outer profiles onto the marble for the concealed LED wash.
  const samples = [];
  for (const profile of [comma, bowl]) {
    for (let i = 0; i < 512; i++) {
      const [u, y] = profile(1, i / 512);
      samples.push(0.04, y, NORTH_WALL_LOCAL_Z - u);
    }
  }
  strips.visible = false;
  const perimeter = new THREE.Float32BufferAttribute(samples, 3);
  marbleWash(wall.getObjectByName('KidsWall_MarbleSlabs'), perimeter);
  addFeatureWallPlinth(wall, mats);
}
