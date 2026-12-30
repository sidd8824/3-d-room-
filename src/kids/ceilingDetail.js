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

function drumSpan(x, z) {
  const dx = x - 2.92, dz = z - 5.55;
  const radius = Math.hypot(dx, dz);
  if (radius <= 0.82) return 0;
  const u = dx / radius, v = dz / radius;
  const a = (u / 1.46) ** 2 + (v / 1.84) ** 2;
  const b = u * 0.30 / 1.46 ** 2 - v * 0.63 / 1.84 ** 2;
  const c = (0.30 / 1.46) ** 2 + (0.63 / 1.84) ** 2 - 1;
  const edge = (Math.sqrt(b * b - a * c) - b) / a;
  return clamp((radius - 0.82) / (edge - 0.82), 0, 1);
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
// component across the cove riser and pale oak vault with natural warm-ivory
// core desaturation and a soft photographic shoulder so 2700K golden grazing
// reads luminous and velvety with zero whiteout clipping or orange muddiness.
// For the ceiling wood, synthesize seamless continuous pale European oak
// veneer (free of flooring plank butt-joints) plus silky concentric veneer
// contours inside the outer bronze ring.
function lightProfile(material, { ribbon = false, wood = false } = {}) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      (wood
        ? 'attribute vec3 finish; attribute vec2 woodContour; varying vec3 vFinish; varying vec2 vWoodContour; varying vec3 vCeilPos;\n'
        : 'attribute vec3 finish; varying vec3 vFinish;\n') +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        wood
          ? '#include <begin_vertex>\nvFinish = finish;\nvWoodContour = woodContour;\nvCeilPos = position;'
          : '#include <begin_vertex>\nvFinish = finish;'
      );

    let frag = (wood
      ? `varying vec3 vFinish; varying vec2 vWoodContour; varying vec3 vCeilPos;
float oakHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
float oakNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(oakHash(i), oakHash(i + vec2(1.0, 0.0)), f.x),
    mix(oakHash(i + vec2(0.0, 1.0)), oakHash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
`
      : 'varying vec3 vFinish;\n') + shader.fragmentShader;

    if (wood) {
      frag = frag
        .replace('#include <map_fragment>', `
          #include <map_fragment>
          // Seamless continuous quarter-sawn / crown-cut pale European oak veneer
          // running across the vaulted soffit (no rectangular flooring plank seams).
          vec2 wp = vec2(vCeilPos.x, vCeilPos.z);
          float warp = (oakNoise(wp * vec2(0.55, 1.15)) - 0.5) * 0.24
                     + (oakNoise(wp * vec2(1.35, 2.80) + 4.1) - 0.5) * 0.07;
          float across = wp.y + warp + 0.055 * sin(wp.x * 1.15 + wp.y * 0.45);
          // Anti-alias fine veneer fibers at grazing ceiling angles.
          float aaMed = 1.0 - smoothstep(0.18, 0.72, fwidth(across * 22.0));
          float aaFine = 1.0 - smoothstep(0.16, 0.65, fwidth(across * 54.0));
          float cathedral = 0.5 + 0.5 * sin(across * 10.5 + oakNoise(wp * vec2(0.75, 2.4)) * 2.2);
          float grainMed = oakNoise(vec2(wp.x * 1.6, across * 24.0)) * aaMed + 0.5 * (1.0 - aaMed);
          float grainFine = (0.5 + 0.5 * sin(across * 58.0 + oakNoise(vec2(wp.x * 3.8, across * 16.0)) * 3.4)) * aaFine + 0.5 * (1.0 - aaFine);
          float macroTone = oakNoise(wp * vec2(0.42, 0.65) + 11.3);
          float fiber = cathedral * 0.34 + grainMed * 0.42 + grainFine * 0.24;
          vec3 oakWarm = mix(vec3(0.855, 0.802, 0.736), vec3(1.065, 1.035, 0.992), smoothstep(0.16, 0.84, fiber));
          oakWarm *= mix(0.955, 1.045, macroTone);
          // On the inner vaulted oak plane between the two bronze rings, add subtle
          // silky concentric contour ripples and crisp contact AO at both bezels.
          if (vWoodContour.x >= 0.0) {
            float span = clamp(vWoodContour.x, 0.0, 1.0);
            float stepVal = vWoodContour.y;
            float ringWave = sin(span * 25.1327 + stepVal * 3.14159);
            float contourShade = 1.0 + 0.036 * ringWave - 0.055 * stepVal;
            float innerBezelAo = (1.0 - smoothstep(0.0, 0.115, span)) * 0.165;
            float outerBezelAo = smoothstep(0.875, 1.0, span) * 0.175;
            oakWarm *= clamp(contourShade - innerBezelAo - outerBezelAo, 0.68, 1.08);
          }
          diffuseColor.rgb *= oakWarm;
        `)
        .replace('#include <roughnessmap_fragment>', `
          #include <roughnessmap_fragment>
          float oakSheen = oakNoise(vec2(vCeilPos.x * 2.2, vCeilPos.z * 26.0));
          roughnessFactor = clamp(roughnessFactor + (0.5 - oakSheen) * 0.10, 0.46, 0.76);
        `);
    }

    frag = frag.replace('#include <emissivemap_fragment>', `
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
        float emPeak = max(emissive.r, max(emissive.g, emissive.b));
        // Natural warm-ivory 2700K core desaturation at high cove radiance while
        // preserving rich honey-gold warmth in the feathered plaster/oak falloff.
        float coreLift = smoothstep(0.28, 1.25, rawSpill);
        vec3 warmBody = mix(emissive, vec3(emPeak) * vec3(1.0, 0.84, 0.58), 0.18);
        vec3 ivoryCore = mix(emissive, vec3(emPeak) * vec3(1.0, 0.91, 0.73), 0.48);
        vec3 coveGlow = mix(warmBody, ivoryCore, coreLift) * rawSpill;
        // Soft filmic shoulder keeps the cove ribbon luminous without flat whiteout.
        vec3 shoulderedGlow = coveGlow / (1.0 + 0.24 * max(coveGlow, vec3(0.0)));
        vec3 clampedBase = totalEmissiveRadiance / (1.0 + 0.28 * max(totalEmissiveRadiance, vec3(0.0)));
        totalEmissiveRadiance = clampedBase + shoulderedGlow;
      `}
    `);

    shader.fragmentShader = frag;
  };
  material.customProgramCacheKey = () =>
    ribbon ? 'kids-ribbon-profile-v3' : wood ? 'kids-veneer-v3' : 'kids-cove-profile-v3';
  material.needsUpdate = true;
}

// Deep burnished architectural bronze shader for the nested ceiling rings:
// dark oil-rubbed bronze recesses, warm champagne-bronze beveled crowns,
// fine circumferential satin brushing, and live cove-grazing metallic glint.
function bronzeRingProfile(material, coveUniforms) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCoveColor = coveUniforms.uCoveColor;
    shader.uniforms.uCovePower = coveUniforms.uCovePower;
    shader.vertexShader =
      'attribute vec3 finish; varying vec3 vFinish; varying vec3 vRimPos;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvFinish = finish;\nvRimPos = position;'
      );
    shader.fragmentShader =
      'uniform vec3 uCoveColor; uniform float uCovePower; varying vec3 vFinish; varying vec3 vRimPos;\n' +
      shader.fragmentShader
        .replace('#include <map_fragment>', `
          #include <map_fragment>
          // Seamless circumferential micro-brushing aligned along the ring profile.
          float radialKey = vRimPos.y * 190.0 + length(vRimPos.xz) * 42.0;
          float aaBrush = 1.0 - smoothstep(0.18, 0.70, fwidth(radialKey));
          float brush = sin(radialKey) * 0.5 * aaBrush;
          // Deepen recessed creases toward smoked espresso-bronze while keeping
          // rounded crowns warm burnished architectural bronze.
          float patina = clamp(vFinish.x, 0.45, 1.15);
          vec3 bronzeTone = mix(vec3(0.54, 0.46, 0.39), vec3(1.10, 1.03, 0.93), smoothstep(0.52, 1.08, patina));
          diffuseColor.rgb *= bronzeTone * (1.0 + 0.04 * brush);
        `)
        .replace('#include <roughnessmap_fragment>', `
          #include <roughnessmap_fragment>
          float brushR = sin(vRimPos.y * 190.0 + length(vRimPos.xz) * 42.0);
          float aaR = 1.0 - smoothstep(0.18, 0.70, fwidth(vRimPos.y * 190.0));
          roughnessFactor = clamp(
            roughnessFactor + (1.0 - clamp(vFinish.x, 0.45, 1.05)) * 0.11 + brushR * 0.025 * aaR,
            0.14,
            0.36
          );
        `)
        .replace('#include <emissivemap_fragment>', `
          #include <emissivemap_fragment>
          // Live warm cove-light grazing reflection on the burnished bronze bevels.
          float ndotv = clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0);
          float rimFresnel = pow(1.0 - ndotv, 2.7);
          float coveVis = clamp(vFinish.y, 0.0, 1.0);
          float covePeak = max(uCoveColor.r, max(uCoveColor.g, uCoveColor.b));
          vec3 champagneSpec = mix(uCoveColor, vec3(covePeak) * vec3(1.0, 0.87, 0.64), 0.38);
          float glintAmt = (0.04 + 0.24 * rimFresnel) * coveVis * min(uCovePower, 1.65);
          vec3 bronzeGlint = champagneSpec * glintAmt;
          totalEmissiveRadiance += bronzeGlint / (1.0 + 0.38 * max(bronzeGlint, vec3(0.0)));
        `);
  };
  material.customProgramCacheKey = () => 'kids-bronze-rim-v1';
  material.needsUpdate = true;
}

// Sculpted museum-grade plaster medallion shader for the inner circular drum:
// calm matte warm-alabaster tonal crown, delicate perimeter reveal, and tight
// contact AO hugging the dark burnished bronze bezel.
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
          // Smooth, calm warm-alabaster crown tapering gently toward the bronze collar.
          float radialTone = mix(0.92, 0.82, smoothstep(0.0, 0.96, r) * 0.72 + 0.28 * r * r);
          // Whisper-fine architectural reveal just inside the perimeter bronze ring.
          float dGroove = (r - 0.892) / 0.026;
          float grooveRaw = exp(-dGroove * dGroove);
          float groove = grooveRaw * 0.036;
          // Crisp contact ambient occlusion hugging the inner bronze bezel lip.
          float rimAo = smoothstep(0.875, 1.0, r) * 0.165;
          vec3 plasterTint = mix(vec3(1.0, 0.994, 0.984), vec3(0.962, 0.936, 0.902), smoothstep(0.48, 1.0, r) * 0.68 + rimAo * 0.9);
          diffuseColor.rgb *= vFinish.x * plasterTint * (radialTone - groove - rimAo);
          // Restrained rim-only indirect warmth; calm matte plaster never blows out.
          float rimWarmth = smoothstep(0.42, 0.96, r) * (1.0 - 0.35 * grooveRaw);
          float emPeak = max(emissive.r, max(emissive.g, emissive.b));
          vec3 warmBounceTint = mix(emissive, vec3(emPeak) * vec3(1.0, 0.90, 0.72), 0.32);
          vec3 subtleBounce = warmBounceTint * (0.028 + 0.105 * rimWarmth);
          totalEmissiveRadiance = subtleBounce / (1.0 + 0.32 * max(subtleBounce, vec3(0.0)));
        } else {
          // Recessed shadow-gap neck tucked inside the outer drum pocket.
          diffuseColor.rgb *= vFinish.x * vec3(0.94, 0.90, 0.85);
          vec3 neckGlow = emissive * vec3(1.0, 0.88, 0.64) * vFinish.y;
          totalEmissiveRadiance = neckGlow / (1.0 + 0.36 * max(neckGlow, vec3(0.0)));
        }
      `);
  };
  material.customProgramCacheKey = () => 'kids-inner-drum-medallion-v3';
  material.needsUpdate = true;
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
  // Deep burnished architectural bronze rings: dark smoked bronze recesses with
  // satin-burnished warm champagne-bronze highlights matching Suite-reference.png.
  chromeMirrorRimMat.color.setHex(0x8a6a47);
  chromeMirrorRimMat.roughness = 0.21;
  chromeMirrorRimMat.metalness = 0.94;
  chromeMirrorRimMat.envMapIntensity = 2.15;
  const bronzeCoveUniforms = {
    uCoveColor: { value: ceilingPlasterMat.emissive.clone() },
    uCovePower: { value: ceilingPlasterMat.emissiveIntensity },
  };
  // Detach the wide-plank flooring texture and bevel normal so the continuous
  // pale European oak ceiling veneer has zero plank butt-joints or stale AO.
  ceilingWoodMat.map = null;
  ceilingWoodMat.normalMap = null;
  ceilingWoodMat.aoMap = null;
  ceilingWoodMat.color.setHex(0xdfd0bc);
  ceilingWoodMat.roughness = 0.60;
  ceilingWoodMat.envMapIntensity = 0.52;
  // Drop stale baked ceiling AO map so the flattened legacy alcove bay and main
  // north soffit render as ONE seamless monolithic hand-skimmed ceiling (live N8AO handles occlusion).
  ceilingPlasterMat.aoMap = null;
  ceilingPlasterMat.color.setHex(0xf5efe7);
  ceilingPlasterMat.roughness = 0.88;
  ceilingPlasterMat.envMapIntensity = 0.24;
  // Calm sculpted warm-alabaster plaster medallion framed by the inner bronze collar.
  innerDrumMat.aoMap = null;
  innerDrumMat.color.setHex(0xf2ece3);
  innerDrumMat.roughness = 0.88;
  innerDrumMat.envMapIntensity = 0.20;

  lightProfile(ceilingPlasterMat);
  lightProfile(ceilingWoodMat, { wood: true });
  lightProfile(alcoveRibbonMat, { ribbon: true });
  bronzeRingProfile(chromeMirrorRimMat, bronzeCoveUniforms);
  medallionProfile(innerDrumMat);

  root.traverse(mesh => {
    if (!mesh.isMesh || mesh.name === 'KidsCeil_RoofBlocker') return;
    const inner = mesh.name.includes('Inner');
    const drum = inner || mesh.name.includes('Outer');
    const ribbon = mesh.name.startsWith('KidsAlcove');
    const isRim = mesh.material === chromeMirrorRimMat;
    const isWood = mesh.material === ceilingWoodMat;
    const geo = mesh.geometry = mesh.geometry.clone();
    // Make the ceiling bulkhead one continuous Y=3.16 plane across the entire suite.
    if (mesh.name === 'KidsCeil_Bulkhead') flattenBulkheadSoffit(geo);
    const { position, normal } = geo.attributes;
    const finish = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3);
    const isInnerDrum = mesh.name === 'KidsCeil_InnerDrum';
    const drumR = isInnerDrum ? new THREE.BufferAttribute(new Float32Array(position.count), 1) : null;
    const woodContour = isWood ? new THREE.BufferAttribute(new Float32Array(position.count * 2), 2) : null;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      const nx = normal.getX(i), ny = normal.getY(i), nz = normal.getZ(i);
      let shade = 1, bounce = 1, spill = 0;
      if (drum) {
        const [px, pz] = drumPlan(x, z, inner);
        // Ease the 9 mm CNC ledges to shallow reveals so the warm veneer
        // flows between the rings without hard black grooves.
        const lip = Math.hypot((x - 2.62) / 1.46, (z - 6.18) / 1.84);
        const veneer = !inner && mesh.name === 'KidsCeil_OuterDrum' && lip < 0.996 && y < 3.19;
        position.setXYZ(i, px, veneer ? 3.153 + (y - 3.148) * 0.05 : y, pz);
        const step = clamp((y - 3.148) / 0.036, 0, 1);
        if (isRim) {
          const cx = inner ? 2.92 : 2.62;
          const cz = inner ? 5.55 : 6.18;
          const rx = x - cx, rz = z - cz;
          const rl = Math.hypot(rx, rz) || 1;
          const outward = (rx * nx + rz * nz) / rl;
          const crown = clamp(-ny, 0, 1);
          const upward = clamp(ny, 0, 1);
          const outerFace = clamp(outward, 0, 1);
          const innerCrease = clamp(-outward, 0, 1);
          // Burnished outer bevels and crowns; deep smoked bronze in recessed collars.
          shade = clamp(0.62 + 0.34 * crown + 0.24 * outerFace - 0.16 * innerCrease + 0.10 * upward, 0.50, 1.12);
          bounce = clamp(0.20 + 0.52 * outerFace + 0.34 * upward + 0.16 * crown - 0.18 * innerCrease, 0.10, 1.0);
          spill = 0;
        } else if (inner) {
          if (isInnerDrum) {
            const r = Math.hypot(x - 2.92, z - 5.55);
            drumR.setX(i, ny < -0.8 ? clamp(r / 0.764, 0, 1) : -1);
          }
          shade = ny < -0.8 ? 1.0 : 0.48;
          bounce = ny < -0.8 ? 0.0 : 0.16;
          spill = 0;
        } else if (veneer) {
          if (woodContour) woodContour.setXY(i, drumSpan(x, z), step);
          shade = 0.94 - 0.10 * step;
          bounce = 0.06;
          spill = 0.045 + 0.04 * lip;
        } else {
          if (woodContour) woodContour.setXY(i, -1, 0);
          const yT = smoothstep(y, 3.18, 3.40);
          shade = 0.48 + 0.16 * yT;
          bounce = 0.12;
          spill = 0.05 + 0.24 * yT * yT;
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
        const bevel = Math.abs(nx);
        shade = (0.56 + 0.36 * front) * (1 - 0.83 * bevel);
        bounce = 0.29 - 0.23 * front;
      } else {
        const [px, pz] = covePlan(x, z);
        position.setXYZ(i, px, y, pz);
        if (mesh.name === 'KidsCeil_Bulkhead') {
          const lip = (z > 3.66 && y > 3.161) ? smoothstep(y, 3.161, 3.172) : 0;
          const riser = (z > 3.66 && y > 3.166) ? smoothstep(y, 3.166, 3.204) : 0;
          const h = clamp((y - 3.204) / 0.196, 0, 1);
          const pocket = Math.exp(-h * 1.65);
          const core = Math.exp(-h * 6.5);
          shade = 0.84 - 0.04 * riser * (1 - h);
          // Luminous warm 2700K cove core feathering smoothly up into the oak vault.
          bounce = 0.24 * riser * (0.30 + 0.70 * pocket);
          spill = 0.02 + 0.14 * lip * (1 - riser) + riser * (0.56 * core + 0.58 * pocket + 0.18 * (1 - h * 0.5));
        } else {
          // Pale oak vault terraces pick up lush warm golden-cream cove grazing
          // along the perimeter, tapering smoothly into the shaded oak center.
          const vaultT = clamp((y - 3.376) / 0.024, 0, 1);
          if (woodContour) woodContour.setXY(i, -1, vaultT);
          shade = 0.78 + 0.11 * vaultT;
          bounce = 0.08 * vaultT;
          spill = 0.08 + 0.68 * Math.pow(vaultT, 1.55);
        }
      }
      // Centre the rings above the bed while keeping the perimeter fixed.
      if (!ribbon) {
        const zFit = position.getZ(i);
        position.setZ(i, zFit - 1.10 * smoothstep(zFit, 0, 3.68) * (1 - smoothstep(zFit, 8.94, 9.2)));
      }
      // Project the plaster in metres, independent of the warped cove atlas.
      // The separate UV1 channel still carries the baked light.
      if (mesh.name === 'KidsCeil_Bulkhead' && geo.attributes.uv) {
        geo.attributes.uv.setXY(i, position.getX(i)*.794/2.4, position.getZ(i)*.663/2.4);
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
          const c = mats.warmLedMat.color;
          const peak = Math.max(c.r, c.g, c.b);
          // Lift the concealed LED filament slightly toward warm 2700K ivory-gold.
          mesh.material.color.setRGB(
            (c.r * 0.72 + peak * 0.28) * 0.78,
            (c.g * 0.72 + peak * 0.91 * 0.28) * 0.78,
            (c.b * 0.72 + peak * 0.74 * 0.28) * 0.78
          );
        } else {
          mesh.material.color.setHex(0x4a4036);
        }
      };
    } else if (isRim) {
      geo.setAttribute('finish', finish);
      mesh.onBeforeRender = () => {
        bronzeCoveUniforms.uCoveColor.value.copy(ceilingPlasterMat.emissive);
        bronzeCoveUniforms.uCovePower.value = ceilingPlasterMat.emissiveIntensity;
      };
    } else {
      geo.setAttribute('finish', finish);
      if (drumR) geo.setAttribute('drumR', drumR);
      if (woodContour) geo.setAttribute('woodContour', woodContour);
    }
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
  });
}
