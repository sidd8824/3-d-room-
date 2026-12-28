import * as THREE from 'three';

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
    const sy = ripple ? (y < 1.5 ? 1.53 : 0.90) : bowl ? 0.56 : tail ? 1.18 : 0.86;
    const sz = ripple ? 0.91 : bowl ? 0.92 : 0.7;
    const shear = ripple ? 0 : bowl ? 0.12 : 0.105;
    recess.setX(i, bowl ? 1 : 0);
    position.setXYZ(i,
      0.024 + (x - 0.024) * sx,
      ripple ? 2.295 + (y - 1.5) * sy : bowl ? 2.68 + (y - 2.36) * sy : 0.42 + 0.88 * 0.86 + (y - 0.88) * sy,
      ripple ? 3.65 + (z - 3.65) * sz : bowl ? 5.89 + (z - 5.74) * sz + shear * (y - 2.36)
        : 6.12 + (z - 6.7) * sz + shear * (y - 1.32)
    );
    // Inverse transpose keeps Blender's split normals at the rolled edges.
    n.fromBufferAttribute(normal, i);
    n.set(n.x / sx, (n.y - shear * n.z / sz) / sy, n.z / sz).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
  if (mesh.name === 'KidsWall_ContourLobes') geometry.setAttribute('recess', recess);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

// Reproject the indirect cove onto the stationary slab joints. Integrating
// along the actual ribbon edges keeps the wash continuous at grazing angles.
function marbleWash(marble, strips) {
  const width = 768, height = 448;
  const pixels = new Uint8Array(width * height);
  const p = strips.geometry.attributes.position;
  const uv = new THREE.BufferAttribute(new Float32Array(marble.geometry.attributes.position.count * 2), 2);
  const slab = marble.geometry.attributes.position;
  for (let i = 0; i < slab.count; i++) uv.setXY(i, (slab.getZ(i) - 3.6) / 5.6, slab.getY(i) / 3.32);
  marble.geometry = marble.geometry.clone();
  marble.geometry.setAttribute('uv1', uv);
  // Tabulate radial falloff once instead of evaluating two exponentials
  // per sample per texel on the startup thread.
  const falloff = new Float32Array(2 * 56 ** 2 + 1);
  for (let r2 = 0; r2 < falloff.length; r2++) {
    falloff[r2] = 255 * (0.72 * Math.exp(-r2 / 112) + 0.28 * Math.exp(-r2 / 950));
  }
  for (let i = 0; i < p.count; i++) {
    if (p.getX(i) > 0.1) continue; // inside the bowl, screened from the marble
    const cx = (p.getZ(i) - 3.6) / 5.6 * width;
    const cy = p.getY(i) / 3.32 * height;
    const upper = THREE.MathUtils.smoothstep(p.getY(i), 1.45, 2.25);
    const shoulder = THREE.MathUtils.smoothstep(p.getZ(i), 6.65, 7.1);
    const strength = (1 - 0.96 * upper * shoulder) * THREE.MathUtils.smoothstep(p.getY(i), 0.6, 0.84);
    for (let y = Math.max(0, Math.ceil(cy - 56)); y < Math.min(height, cy + 56); y++) {
      for (let x = Math.max(0, Math.ceil(cx - 56)); x < Math.min(width, cx + 56); x++) {
        const r2 = (x - cx) ** 2 + (y - cy) ** 2;
        // Encode the penumbra with more precision than linear 8-bit intensity.
        const gain = Math.sqrt(255 * strength * falloff[Math.round(r2)]);
        const k = y * width + x;
        pixels[k] = Math.max(pixels[k], Math.round(gain));
      }
    }
  }
  const map = new THREE.DataTexture(pixels, width, height, THREE.RedFormat);
  map.channel = 1;
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  marble.material.aoMap = null;
  marble.material.emissiveMap = map;
  marble.material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
      `
        float wallHeight = vEmissiveMapUv.y;
        diffuseColor.rgb *= mix(0.72, 0.19, smoothstep(0.34, 0.90, wallHeight));
        float wash = texture2D(emissiveMap, vEmissiveMapUv).r;
        totalEmissiveRadiance *= vec3(5.8,4.8,3.7) * wash * wash;
      `);
  };
}

export function refineRelief(wall, mats) {
  const strips = wall.getObjectByName('KidsWall_LEDStrips');
  fitProfile(wall.getObjectByName('KidsWall_ContourLobes'));
  fitProfile(strips);
  // Isolate the sculptural channels from the ceiling's shared LED circuit.
  // The tail tapers to a narrow return. Hide the emitter itself there
  // and use the reflected wash instead of an exposed pin of light.
  strips.material = strips.material.clone();
  const p = strips.geometry.attributes.position;
  const colors = new THREE.BufferAttribute(new Float32Array(p.count * 3), 3);
  for (let i = 0; i < p.count; i++) {
    const fade = THREE.MathUtils.smoothstep(p.getY(i), 0.74, 1.0);
    colors.setXYZ(i, fade, fade, fade);
  }
  strips.geometry.setAttribute('color', colors);
  strips.material.vertexColors = true;
  strips.onBeforeRender = () => {
    strips.material.color.copy(mats.contourWallMat.emissive)
      .multiplyScalar(3 * mats.contourWallMat.emissiveIntensity);
  };
  fitProfile(wall.getObjectByName('KidsWall_LowerRipples'), true);
  marbleWash(wall.getObjectByName('KidsWall_MarbleSlabs'), strips);

  // The narrow risers are smaller than the Cycles bake texels. Recover
  // their occlusion from the actual face slope, keeping lip highlights.
  mats.contourWallMat.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float recess; varying float vRecess;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRecess = recess;');
    shader.fragmentShader = 'varying float vRecess;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 face = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
      float tread = abs(inverseTransformDirection(face, viewMatrix).x);
      vec3 point = cameraPosition - (vec4(vViewPosition, 0.0) * viewMatrix).xyz;
      float depth = smoothstep(0.032, 0.16, point.x);
      float cove = smoothstep(0.119, 0.14, point.x) * (1.0 - smoothstep(0.14, 0.16, point.x));
      float lip = smoothstep(0.4, 0.92, tread);
      float light = mix(0.04, 0.55, lip) * mix(1.0, 0.18 + depth, vRecess);
      float spill = mix(0.11, 0.035 + 3.5 * cove * (1.0 - smoothstep(2.29, 2.85, point.y)), vRecess);
      light *= mix(1.0, 0.68 + 0.55 * lip, vRecess);
      outgoingLight = (outgoingLight - totalEmissiveRadiance) * light * vec3(0.97,1.09,1.36) + totalEmissiveRadiance * spill;
      #include <opaque_fragment>
    `);
  };
  mats.lowerRippleMat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      outgoingLight *= mix(0.22, 1.0, smoothstep(0.28, 0.95, texture2D(aoMap, vAoMapUv).r));
      #include <opaque_fragment>
    `);
  };
}
