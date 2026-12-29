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
// component across the cove riser with a soft photographic shoulder so warm
// 2700K golden grazing stays rich and seamless with zero nuclear white blowout.
// Use the existing emissive uniform so colour and switches follow live controls.
function lightProfile(material, { ribbon = false, wood = false } = {}) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute vec3 finish; varying vec3 vFinish;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish;');
    shader.fragmentShader = 'varying vec3 vFinish;\n' +
      (wood ? shader.fragmentShader.replace('#include <map_fragment>', `
        #include <map_fragment>
        diffuseColor.rgb = mix(diffuse, diffuseColor.rgb, 0.30);
      `) : shader.fragmentShader).replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        diffuseColor.rgb *= vFinish.x;
        totalEmissiveRadiance *= vFinish.y;
        ${ribbon ? `
          float wash = exp(-abs(vFinish.z) * 7.0);
          vec3 ribGlow = emissive * vec3(1.0, 0.89, 0.68) * (1.35 * wash + 0.32 * wash * wash);
          totalEmissiveRadiance += ribGlow / (1.0 + 0.34 * ribGlow);
          diffuseColor.rgb *= 1.0 - 0.56 * exp(-abs(vFinish.z) * 2.7);
        ` : `
          float rawSpill = max(vFinish.z, 0.0);
          vec3 warmTint = mix(vec3(1.0, 0.89, 0.66), vec3(1.0, 0.83, 0.56), smoothstep(0.10, 0.62, rawSpill));
          vec3 coveGlow = emissive * warmTint * rawSpill;
          // Soft filmic shoulder prevents whiteout clipping in the cove pocket across all moods.
          vec3 shoulderedGlow = coveGlow / (1.0 + 0.42 * max(coveGlow, vec3(0.0)));
          vec3 clampedBase = totalEmissiveRadiance / (1.0 + 0.30 * max(totalEmissiveRadiance, vec3(0.0)));
          totalEmissiveRadiance = clampedBase + shoulderedGlow;
        `}
      `);
  };
  material.customProgramCacheKey = () =>
    ribbon ? 'kids-ribbon-profile-v2' : wood ? 'kids-veneer-v2' : 'kids-cove-profile-v2';
}

// Sculpted museum-grade plaster medallion shader for the inner circular drum:
// subtle radial tonal falloff, whisper-soft concentric plaster recess shadow
// groove near its perimeter bronze ring, and restrained rim-only warmth.
function medallionProfile(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec3 finish; attribute float drumR; varying vec3 vFinish; varying float vDrumR;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvFinish = finish;\nvDrumR = drumR;'
      );
    shader.fragmentShader =
      'varying vec3 vFinish; varying float vDrumR;\n' +
      shader.fragmentShader.replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        if (vDrumR >= 0.0) {
          float r = clamp(vDrumR, 0.0, 1.0);
          // Smooth domed tonal falloff: calm warm-alabaster crown tapering toward stone-plaster edge.
          float radialTone = mix(0.84, 0.72, smoothstep(0.0, 0.96, r) * 0.78 + 0.22 * r * r);
          // Subtle inner lip highlight just inside the perimeter architectural groove.
          float dLip = (r - 0.818) / 0.026;
          float innerLip = exp(-dLip * dLip) * 0.038;
          // Whisper-soft concentric plaster recess shadow groove near the bronze ring.
          float dGroove = (r - 0.872) / 0.030;
          float grooveRaw = exp(-dGroove * dGroove);
          float groove = grooveRaw * 0.165;
          // Soft contact ambient occlusion hugging the inner bronze bezel lip.
          float rimAo = smoothstep(0.915, 1.0, r) * 0.145;
          // Slight warm-stone richness toward the recess and outer bezel.
          vec3 plasterTint = mix(vec3(1.0, 0.992, 0.978), vec3(0.955, 0.928, 0.892), smoothstep(0.45, 1.0, r) * 0.75 + groove * 1.4);
          diffuseColor.rgb *= vFinish.x * plasterTint * (radialTone + innerLip - groove - rimAo);
          // Restrained rim-only indirect warmth; never blows out to a flat white cutout.
          float rimWarmth = smoothstep(0.35, 0.96, r) * (1.0 - 0.52 * grooveRaw);
          vec3 subtleBounce = emissive * vec3(1.0, 0.88, 0.66) * (0.025 + 0.095 * rimWarmth);
          totalEmissiveRadiance = subtleBounce / (1.0 + 0.35 * max(subtleBounce, vec3(0.0)));
        } else {
          // Recessed shadow-gap neck tucked inside the outer drum pocket.
          diffuseColor.rgb *= vFinish.x * vec3(0.94, 0.90, 0.85);
          vec3 neckGlow = emissive * vec3(1.0, 0.86, 0.60) * vFinish.y;
          totalEmissiveRadiance = neckGlow / (1.0 + 0.40 * max(neckGlow, vec3(0.0)));
        }
      `);
  };
  material.customProgramCacheKey = () => 'kids-inner-drum-medallion-v2';
}

// Flatten the legacy alcove ceiling bay (Y=3.24) down onto the main bulkhead
// soffit plane (Y=3.16), drop the hidden archway step wall, and clear the old
// S-ribbon AO blotch so the ceiling spans seamlessly edge-to-edge across the suite.
function flattenBulkheadSoffit(geo) {
  const pos = geo.attributes.position;
  const uv1 = geo.attributes.uv1;
  const idx = geo.index;
  if (!idx) return;

  const isAlcoveVert = new Uint8Array(pos.count);
  const keepIndices = [];

  for (let t = 0; t < idx.count; t += 3) {
    const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2);
    const ya = pos.getY(a), yb = pos.getY(b), yc = pos.getY(c);
    const minY = Math.min(ya, yb, yc);
    const maxY = Math.max(ya, yb, yc);
    // Drop the legacy vertical archway transition step (Y=3.16 -> Y=3.24 at Z=3.58).
    if (minY < 3.162 && maxY > 3.238) continue;

    if (Math.abs(minY - 3.24) < 0.002 && Math.abs(maxY - 3.24) < 0.002) {
      // Skip any triangle lying entirely inside the overlapping north strip (z >= 3.58).
      if (Math.min(pos.getZ(a), pos.getZ(b), pos.getZ(c)) >= 3.579) continue;
      isAlcoveVert[a] = 1;
      isAlcoveVert[b] = 1;
      isAlcoveVert[c] = 1;
    }
    keepIndices.push(a, b, c);
  }

  for (let i = 0; i < pos.count; i++) {
    if (!isAlcoveVert[i]) continue;
    pos.setY(i, 3.160);
    if (pos.getZ(i) > 3.580) pos.setZ(i, 3.580);
    // Sample a clean pure-white AO texel (center of inner drum island) instead of
    // the baked legacy alcove S-ribbon shadow.
    if (uv1) uv1.setXY(i, 0.035, 0.210);
  }

  geo.setIndex(keepIndices);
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
  // Mirror-polished warm champagne-chrome rings for both Daylight and Night glints.
  chromeMirrorRimMat.color.setHex(0xd8c3a5);
  chromeMirrorRimMat.roughness = 0.08;
  chromeMirrorRimMat.metalness = 0.96;
  chromeMirrorRimMat.envMapIntensity = 1.85;
  // The flooring scan has large plank joins. Use its grain at low contrast
  // across the continuous veneer, with no tiled bevel normal on the fascia.
  ceilingWoodMat.normalMap = null;
  // The baked occlusion silhouette belongs to the old, larger drum. Use
  // screen-space contact shading at the new collar instead.
  ceilingWoodMat.aoMap = null;
  ceilingWoodMat.color.setHex(0xe3d9ce);
  // Drop stale baked ceiling AO map so the flattened legacy alcove bay and main
  // north soffit render as ONE seamless monolithic hand-skimmed ceiling (live N8AO handles occlusion).
  ceilingPlasterMat.aoMap = null;
  // Calm sculpted plaster medallion (radial tonal falloff + perimeter recess groove).
  innerDrumMat.aoMap = null;
  innerDrumMat.roughness = 0.86;
  innerDrumMat.envMapIntensity = 0.22;

  lightProfile(ceilingPlasterMat);
  lightProfile(ceilingWoodMat, { wood: true });
  lightProfile(alcoveRibbonMat, { ribbon: true });
  medallionProfile(innerDrumMat);

  root.traverse(mesh => {
    if (!mesh.isMesh || mesh.name === 'KidsCeil_RoofBlocker') return;
    const inner = mesh.name.includes('Inner');
    const drum = inner || mesh.name.includes('Outer');
    const ribbon = mesh.name.startsWith('KidsAlcove');
    const geo = mesh.geometry = mesh.geometry.clone();
    // Make the ceiling bulkhead one continuous Y=3.16 plane across the entire suite.
    if (mesh.name === 'KidsCeil_Bulkhead') flattenBulkheadSoffit(geo);
    const { position, normal } = geo.attributes;
    const finish = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3);
    const isInnerDrum = mesh.name === 'KidsCeil_InnerDrum';
    const drumR = isInnerDrum ? new THREE.BufferAttribute(new Float32Array(position.count), 1) : null;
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
        if (inner) {
          if (isInnerDrum) {
            const r = Math.hypot(x - 2.92, z - 5.55);
            drumR.setX(i, ny < -0.8 ? clamp(r / 0.764, 0, 1) : -1);
          }
          shade = ny < -0.8 ? 1.0 : 0.44;
          bounce = ny < -0.8 ? 0.0 : 0.14;
          spill = 0;
        } else if (veneer) {
          shade = 0.98 - 0.28 * step;
          bounce = 0.10;
          spill = 0.015;
        } else {
          shade = 0.38;
          bounce = 0.14;
          spill = 0.075 * smoothstep(y, 3.20, 3.40);
        }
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
          const riser = (z > 3.66 && y > 3.166) ? smoothstep(y, 3.166, 3.208) : 0;
          const h = clamp((y - 3.204) / 0.196, 0, 1);
          const pocket = Math.exp(-h * 2.4);
          shade = 0.74 - 0.06 * riser * (1 - h);
          // Smooth golden cove pocket glow without whiteout clipping; zero on flat soffit.
          bounce = 0.20 * riser * (0.35 + 0.65 * pocket);
          spill = 0.015 + riser * (0.58 * pocket + 0.12 * (1 - h));
        } else {
          // Rising oak veneer terraces smoothly pick up warm 2700K cove grazing.
          const vaultT = clamp((y - 3.376) / 0.024, 0, 1);
          shade = 0.66 + 0.08 * vaultT;
          bounce = 0;
          spill = 0.055 + 0.28 * vaultT * vaultT;
        }
      }
      // Centre the rings above the bed while keeping the perimeter fixed.
      if (!ribbon) {
        const zFit = position.getZ(i);
        position.setZ(i, zFit - 1.10 * smoothstep(zFit, 0, 3.68) * (1 - smoothstep(zFit, 8.94, 9.2)));
      }
      finish.setXYZ(i, shade, bounce, spill);
    }
    if (mesh.material === mats.warmLedMat) {
      // The shared strip colour follows the brightest active circuit. Gate
      // each concealed strip separately so it switches off with its own cove.
      const circuit = ribbon ? alcoveRibbonMat : ceilingPlasterMat;
      mesh.material = mats.warmLedMat.clone();
      mesh.onBeforeRender = () => {
        if (circuit.emissiveIntensity > 0) {
          mesh.material.color.copy(mats.warmLedMat.color).multiplyScalar(0.82);
        } else {
          mesh.material.color.setHex(0x4a4036);
        }
      };
    } else if (mesh.material !== chromeMirrorRimMat) {
      geo.setAttribute('finish', finish);
      if (drumR) geo.setAttribute('drumR', drumR);
    }
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
  });
}
