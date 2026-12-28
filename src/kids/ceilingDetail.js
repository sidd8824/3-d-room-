import * as THREE from 'three';

const { clamp, smoothstep } = THREE.MathUtils;

// Map the existing eccentric reveal and its mouldings together. The wood between
// the two lips is interpolated along rays from the inset's centre, keeping each
// bevel seated even where the two circles almost meet.
function drumPlan(x, z, inner) {
  const dx = x - 2.92, dz = z - 5.55;
  const diskX = 2.10 + dx * 0.71;
  const diskZ = 6.59 + dz * 0.76;
  const radius = Math.hypot(dx, dz);
  if (inner || radius <= 0.82) return [diskX, diskZ];
  const u = dx / radius, v = dz / radius;
  const a = (u / 1.46) ** 2 + (v / 1.84) ** 2;
  const b = u * 0.30 / 1.46 ** 2 - v * 0.63 / 1.84 ** 2;
  const c = (0.30 / 1.46) ** 2 + (0.63 / 1.84) ** 2 - 1;
  const edge = (Math.sqrt(b * b - a * c) - b) / a;
  const t = clamp((radius - 0.82) / (edge - 0.82), 0, 1);
  const shellX = 1.73 + (x - 2.62) * 0.71 - (z - 6.18) * 0.158;
  const shellZ = 6.74 + (z - 6.18) * 0.50;
  if (t >= 1) return [shellX, shellZ];
  const lipX = 2.10 + u * 0.82 * 0.71;
  const lipZ = 6.59 + v * 0.82 * 0.76;
  const rimX = shellX + (edge - radius) * (0.71 * u - 0.158 * v);
  const rimZ = shellZ + (edge - radius) * 0.50 * v;
  return [lipX + (rimX - lipX) * t, lipZ + (rimZ - lipZ) * t];
}

// Keep the outer soffit fixed to all four walls while bringing the light well
// over the bed. Apply the same warp to the recessed LED and the vault.
function covePlan(x, z) {
  if (z <= 3.66) return [x, z];
  const weight = smoothstep(z, 3.66, 3.71) * (1 - smoothstep(z, 8.88, 9.20));
  const side = smoothstep(x, 0, 0.52) * (1 - smoothstep(x, 5.36, 5.60));
  return [
    x + weight * side * (-0.045 - x * 0.391),
    z + weight * (8.85 - z) * 0.226,
  ];
}

// The baked atlas has clipped LED highlights. Reintroduce a linear HDR
// component across the cove riser. Use the existing emissive uniform so the
// colour and the switch still follow the live lighting controls.
function lightProfile(material, ribbon = false) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute vec3 finish; varying vec3 vFinish;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish;');
    shader.fragmentShader = 'varying vec3 vFinish;\n' +
      shader.fragmentShader.replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        diffuseColor.rgb *= vFinish.x;
        totalEmissiveRadiance *= vFinish.y;
        ${ribbon ? `
          float wash = exp(-abs(vFinish.z) * 7.0);
          totalEmissiveRadiance += emissive * (1.9 * wash + 0.48 * wash * wash);
          diffuseColor.rgb *= 1.0 - 0.56 * exp(-abs(vFinish.z) * 2.7);
        ` : `
          totalEmissiveRadiance += emissive * vec3(1.0, 1.07, 1.33) * vFinish.z;
        `}
      `);
  };
  material.customProgramCacheKey = () => ribbon ? 'kids-ribbon-profile' : 'kids-cove-profile';
}

// Unroll the two slotted strips onto the generator's 120 cross sections,
// including the quarter-round transition from the ceiling to the back wall.
function section(y, z) {
  const t = y < 2.72 ? 0.58 + (2.72 - y) * 0.42 / 2.69 :
    z > 0.54 ? (3.16 - z) * 0.44 / 2.62 :
    0.44 + Math.atan2(0.54 - z, y - 2.72) * 0.28 / Math.PI;
  return clamp(Math.round(t * 120), 0, 120);
}

function ribbonDepth(y, z) {
  return y < 2.72 ? z - 0.02 : z > 0.54 ? 3.24 - y :
    0.52 - Math.hypot(y - 2.72, z - 0.54);
}

function ribbonEdge(root) {
  const p = root.getObjectByName('KidsAlcove_Ribbons').geometry.attributes.position;
  const edge = new Float32Array(121);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), z = p.getZ(i);
    if (ribbonDepth(y, z) < 0.126) continue;
    const row = section(y, z);
    edge[row] = Math.max(edge[row], p.getX(i));
  }
  return edge;
}

export function refineCeiling(root, mats) {
  const edge = ribbonEdge(root);
  const { ceilingPlasterMat, ceilingWoodMat, innerDrumMat, alcoveRibbonMat, chromeMirrorRimMat } = mats;
  chromeMirrorRimMat.color.setHex(0xc3b8ab);
  chromeMirrorRimMat.envMapIntensity = 1.25;
  chromeMirrorRimMat.roughness = 0.048;
  // The flooring scan has large plank joins. Use its grain at low contrast
  // across the continuous veneer, with no tiled bevel normal on the fascia.
  ceilingWoodMat.normalMap = null;
  // The baked occlusion silhouette belongs to the old, larger drum. Use
  // screen-space contact shading at the new collar instead.
  ceilingWoodMat.aoMap = null;
  ceilingWoodMat.color.setHex(0xe3d9ce);
  for (const mat of [ceilingPlasterMat, ceilingWoodMat, innerDrumMat]) lightProfile(mat);
  lightProfile(alcoveRibbonMat, true);
  const profile = ceilingWoodMat.onBeforeCompile;
  ceilingWoodMat.onBeforeCompile = shader => {
    profile(shader);
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      diffuseColor.rgb = mix(diffuse, diffuseColor.rgb, 0.20);
    `);
  };
  ceilingWoodMat.customProgramCacheKey = () => 'kids-veneer';
  root.traverse(mesh => {
    if (!mesh.isMesh || mesh.name === 'KidsCeil_RoofBlocker') return;
    const inner = mesh.name.includes('Inner');
    const drum = inner || mesh.name.includes('Outer');
    const ribbon = mesh.name.startsWith('KidsAlcove');
    const geo = mesh.geometry = mesh.geometry.clone();
    const { position, normal } = geo.attributes;
    const finish = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3);
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      const ny = normal.getY(i);
      let shade = 1, bounce = 1, spill = 0;
      if (drum) {
        const [px, pz] = drumPlan(x, z, inner);
        // Ease the 9 mm CNC ledges to shallow reveals so the warm veneer
        // flows between the rings without hard black grooves.
        const lip = Math.hypot((x - 2.62) / 1.46, (z - 6.18) / 1.84);
        const veneer = !inner && mesh.name === 'KidsCeil_OuterDrum' && lip < 0.996 && y < 3.19;
        position.setXYZ(i, px, veneer ? 3.153 + (y - 3.148) * 0.05 : y, pz);
        const step = clamp((y - 3.148) / 0.036, 0, 1);
        shade = inner ? (ny < -0.8 ? 0.94 : 0.55) :
          veneer ? 1.06 - 0.36 * step : 0.34;
        bounce = inner ? 0.20 : 0.23;
      } else if (ribbon) {
        // Differentiate the two overlapping coves on the wall and along the
        // quarter-circle joining the wall to the ceiling.
        const depth = ribbonDepth(y, z);
        const row = section(y, z);
        const sweep = smoothstep(y, 2.06, 2.76);
        const offset = sweep * (0.47 + 0.22 * Math.sin(z * 3.1 + 1.12));
        position.setXYZ(i, x - offset, y, z + 0.32 * smoothstep(z, 2.68, 3.16));
        if (depth < 0.082 && edge[row]) spill = x - edge[row];
        else spill = 2.0;
        const front = smoothstep(depth, 0.079, 0.125);
        const bevel = Math.abs(normal.getX(i));
        shade = (0.56 + 0.36 * front) * (1 - 0.83 * bevel);
        bounce = 0.29 - 0.23 * front;
      } else {
        const [px, pz] = covePlan(x, z);
        position.setXYZ(i, px, y, pz);
        if (mesh.name === 'KidsCeil_Bulkhead') {
          const riser = z > 3.66 ? smoothstep(y, 3.165, 3.205) : 0;
          shade = 0.68;
          bounce = 0.36 + 0.48 * riser;
          spill = riser * (1.55 - 1.29 * smoothstep(y, 3.22, 3.40));
        } else {
          // The atlas is black where the original drum was attached. The
          // five rising veneer terraces now determine distance to the cove.
          shade = 0.64;
          bounce = 0;
          spill = 0.135 + 0.30 * smoothstep(y, 3.376, 3.40);
        }
      }
      finish.setXYZ(i, shade, bounce, spill);
    }
    if (mesh.material === mats.warmLedMat) {
      // The shared strip colour follows the brightest active circuit. Gate
      // each concealed strip separately so it switches off with its own cove.
      const circuit = ribbon ? alcoveRibbonMat : ceilingPlasterMat;
      mesh.material = mats.warmLedMat.clone();
      mesh.onBeforeRender = () => {
        if (circuit.emissiveIntensity > 0) mesh.material.color.copy(mats.warmLedMat.color);
        else mesh.material.color.setHex(0x4a4036);
      };
    } else if (mesh.material !== chromeMirrorRimMat) {
      geo.setAttribute('finish', finish);
    }
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
  });
}
