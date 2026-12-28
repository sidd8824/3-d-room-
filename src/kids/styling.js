import * as THREE from 'three';

// Blender exports the two bedsides and all the planters batched by finish.
// Keep the batches intact when adjusting individual arrangements.
export function dressFurniture(root, bedding) {
  const fitBed = (part) => {
    part.scale.z = 0.92;
    part.position.z = 6.35 * (1 - part.scale.z);
  };
  fitBed(bedding);
  root.traverse(part => {
    if (!part.isMesh) return;
    const name = part.name;
    if (name.startsWith('Bed_')) fitBed(part);
    const bedside = /^(Nightstand_|Lamp_)/.test(name);
    const plant = name.startsWith('Planter_');
    const upholstery = name === 'Bed_Headboard' || name === 'Bed_Welt';
    if (!bedside && !plant && !upholstery) return;
    const g = part.geometry = part.geometry.clone();
    const p = g.attributes.position;
    const colors = name === 'Planter_Foliage' ? new Float32Array(p.count * 3).fill(1) : null;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (upholstery) {
        // Recess the continuous rail behind the ten individually upholstered flutes.
        if (y > 1.075) {
          x -= 0.10 * THREE.MathUtils.smoothstep(y, 1.075, 1.14);
          y = 1.075 + (y - 1.075) * 0.20;
        }
      } else if (bedside && z > 6) {
        z = 7.71 + (z - 8.04) * 0.68;
        if (name.startsWith('Lamp_')) {
          z = 7.63 + (p.getZ(i) - 8.04) * 0.66;
          x = .31 + (x - .30) * .87;
          y += (y - 0.52) * 0.29;
        }
      } else if (plant && z > 7) {
        z -= 0.99;
        y = 0.52 + (y - 0.52) * 1.10;
      } else if (plant && x > 3 && z > 3) {
        x = 4.18 + (x - 4.82) * 0.83;
        z += 0.56;
        y *= 1.04;
        if (name === 'Planter_Foliage') {
          const shade = 0.36 + 0.46 * y + 0.13 * Math.sin(x * 82 + z * 17);
          colors.set([shade, shade * 0.94, shade * 0.66], 3 * i);
        }
      }
      p.setXYZ(i, x, y, z);
    }
    if (name === 'Planter_Foliage') {
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      part.material.vertexColors = true;
    }
    g.computeBoundingSphere();
    g.computeBoundingBox();
  });
}

// Warm reflected light below the recessed cornice. Use the actual trim circuit
// as the light source so the gradient follows the selected mood and LED tone.
export function grazeWood(mesh, led) {
  const mat = mesh.material = mesh.material.clone();
  mat.onBeforeCompile = shader => {
    shader.uniforms.cornice = { value: led.color };
    shader.vertexShader = 'varying vec3 vRoom;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vRoom = (modelMatrix * vec4(position, 1.)).xyz;');
    shader.fragmentShader = 'varying vec3 vRoom; uniform vec3 cornice;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
      float gap = max(0., 3.15 - vRoom.y);
      float edge = min(abs(vRoom.x - 0.04), abs(vRoom.x - 5.56));
      float strip = exp(-gap * 10.) + 0.29 * exp(-gap * 3.6) + 0.5 * exp(-edge * 9.);
      float grain = 0.93 + 0.07 * sin(vRoom.x * 325.0);
      outgoingLight = grain * (outgoingLight * 0.68 + cornice * vec3(.56,.39,.23) * strip);
      #include <opaque_fragment>`);
  };
}

// Local contact falloff for large soft sources that the solar shadow map
// cannot represent. Evaluate on each surface, independent of camera angle.
function surfaceLight(material, body) {
  material.customProgramCacheKey = () => body;
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vRoom;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vRoom = (modelMatrix * vec4(position, 1.)).xyz;');
    shader.fragmentShader = 'varying vec3 vRoom;\n' + shader.fragmentShader.replace('#include <opaque_fragment>',
      body + '\n#include <opaque_fragment>');
  };
}

export function shadeFurnishings(mats, root) {
  const floor = `
    vec2 offset = max(abs(vRoom.xz - vec2(1.41,6.35)) - vec2(1.12,.88), vec2(0.));
    float d = max(0.,length(offset)-.12);
    float bed = .34 + .66 * smoothstep(.0,.27,d);
    float jamb = 1. - smoothstep(7.12,8.48,vRoom.z + (5.6-vRoom.x)*.065);
    float shade = .33 + .67 * jamb;
    // Soft shadows where the ceramic pots meet the boards.
    float fig = length(vRoom.xz - vec2(4.18,4.81));
    float palm = length(vRoom.xz - vec2(4.29,5.34));
    shade *= .26 + .74 * smoothstep(.10,.31,min(fig,palm));
    outgoingLight *= shade * bed;
  `;
  for (const mat of [mats.floorMat, mats.rugMat]) surfaceLight(mat, floor);
  surfaceLight(mats.mattressMat, `
    vec2 distanceToPillow = max(abs(vRoom.xz - vec2(.80,6.44)) - vec2(.32,.69), vec2(0.));
    outgoingLight *= .27 + .73 * smoothstep(.01,.19,length(distanceToPillow));
  `);
  const plinth = root.getObjectByName('Bed_Plinth');
  plinth.material = plinth.material.clone();
  surfaceLight(plinth.material, `
    float bounce = smoothstep(.01,.39,vRoom.y);
    float side = smoothstep(2.4,2.68,vRoom.x);
    outgoingLight *= (.26 + .47 * bounce + .52 * side);
  `);
  surfaceLight(mats.lampCeramicMat, `
    outgoingLight *= vec3(.15,.14,.13);
  `);
  surfaceLight(mats.nightstandLacquerMat, `
    if (vRoom.z > 7.2 && vRoom.x < .62) {
      float face = smoothstep(.503,.52,vRoom.y);
      float pool = 1. - smoothstep(.04,.18,length(vRoom.xz - vec2(.308,7.63)));
      float panel = smoothstep(7.57,7.91,vRoom.z);
      outgoingLight *= mix(.43 - .35 * panel, 1. - .79 * pool, face);
    }
  `);
  surfaceLight(mats.sheerDrapeMat, `
    float fold = smoothstep(5.39,5.52,vRoom.x);
    float lintel = smoothstep(1.94,3.10,vRoom.y);
    float hem = 1. - smoothstep(.01,.18,vRoom.y);
    diffuseColor.a = clamp(.13 + .44 * fold + .53 * lintel + .14 * hem,.15,.92);
    outgoingLight *= (1.15 - .72 * fold) * (1. - .86 * lintel) * (1. - .49 * hem);
  `);
}
