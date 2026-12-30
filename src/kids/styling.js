import { BED, NIGHTSTANDS } from './layout.js';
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
        // Gently soften the rear top rail into the curved headboard flutes
        // without creating a sharp pinched awning lip.
        if (y > 1.065) {
          x -= 0.045 * THREE.MathUtils.smoothstep(y, 1.065, 1.14);
          y = 1.065 + (y - 1.065) * 0.34;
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
    if (name === 'Nightstand_Seams' && g.index) {
      // Preserve the recessed plinth only. The fitted drawer hardware replaces
      // the original front joints, which otherwise show through the veneer.
      const keep = [];
      const indices = g.index.array;
      for (let i = 0; i < indices.length; i += 3) {
        if (p.getY(indices[i]) < 0.225) keep.push(indices[i], indices[i + 1], indices[i + 2]);
      }
      g.setIndex(keep);
    }
    if (name === 'Planter_Foliage') {
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      part.material.vertexColors = true;
    }
    g.computeBoundingSphere();
    g.computeBoundingBox();
  });
}

// The Blender bed faces +X. Rotate the assembled bed and cloth as one,
// fitting the two tables separately because the source bays differ in width.
export function fitBed(root) {
  const sx = (BED.maxX-BED.minX)/2.52;
  const sz = (BED.maxZ-BED.minZ)/(2.20*.92);
  root.rotation.y = Math.PI;
  root.scale.set(sx,1,sz);
  root.position.set(BED.maxX+.15*sx,0,BED.centerZ+6.35*sz);
  root.traverse(o => {
    if (!/^(Lamp_|Nightstand_)/.test(o.name)) return;
    const g = o.geometry, p = g.attributes.position;
    for (let i=0; i<p.count; i++) {
      const z = p.getZ(i), near = z > 6;
      const n = NIGHTSTANDS[near ? 0 : 1];
      // Actual fitted local Z spans after dressFurniture(): north [7.377..8.043] (mid 7.71, span 0.666),
      // south [4.152..5.430] (mid 4.791, span 1.278). Scaling south by its real span prevents the
      // nightstand corner from overlapping 12.7 cm into the bed plinth & headboard.
      const midZ = near ? 7.71 : 4.791;
      const spanZ = near ? 0.666 : 1.278;
      const target = (n.minZ + n.maxZ) / 2 - (z - midZ) * (n.maxZ - n.minZ) / spanZ;
      p.setZ(i,(root.position.z-target)/sz);
      // Keep the foot seated on the stone while lowering the tulip silhouette.
      if (o.name === 'Lamp_CeramicBase' || o.name === 'Lamp_GlassShade') {
        p.setY(i, 0.52 + (p.getY(i) - 0.52) * (near ? 0.53 : 0.68));
      }
    }
    g.computeBoundingBox();
    g.computeBoundingSphere();
  });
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
    vec2 offset = max(abs(vRoom.xz - vec2(3.37,2.44)) - vec2(.83,.72), vec2(0.));
    float bed = .30 + .70 * smoothstep(.08,.40,length(offset));
    outgoingLight *= bed * (1. - .44 * smoothstep(3.6,5.8,vRoom.z));
  `;
  for (const mat of [mats.floorMat, mats.rugMat]) surfaceLight(mat, floor);
  surfaceLight(mats.mattressMat, `
    vec2 distanceToPillow = max(abs(vRoom.xz - vec2(3.84,2.36)) - vec2(.25,.59), vec2(0.));
    outgoingLight *= .27 + .73 * smoothstep(.01,.19,length(distanceToPillow));
  `);
  const plinth = root.getObjectByName('Bed_Plinth');
  plinth.material = plinth.material.clone();
  surfaceLight(plinth.material, `
    float bounce = smoothstep(.01,.39,vRoom.y);
    float side = 1. - smoothstep(2.40,2.66,vRoom.x);
    outgoingLight *= (.26 + .47 * bounce + .52 * side);
  `);
  surfaceLight(mats.lampCeramicMat, `
    outgoingLight *= vec3(.48,.43,.39);
  `);
  surfaceLight(mats.sheerDrapeMat, `
    float fold = 1. - smoothstep(.08,.21,vRoom.z);
    float lintel = smoothstep(1.94,3.10,vRoom.y);
    float hem = 1. - smoothstep(.01,.18,vRoom.y);
    diffuseColor.a = clamp(.11 + .30 * fold + .46 * lintel + .13 * hem,.12,.86);
    outgoingLight *= (1.30 - .63 * fold) * (1. - .86 * lintel) * (1. - .49 * hem);
  `);
}
