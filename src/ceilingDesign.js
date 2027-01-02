import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loader } from './textureLoader.js';
import { plaster } from './finishes.js';
import ceilingGlb from './textures/wave-ceiling.glb';
import coveUrl from './textures/daylight/wave-ceiling-cove.jpg';
import aoUrl from './textures/daylight/wave-ceiling-ao.jpg';

// Stream the gzipped Blender 4.5 wave ceiling GLB + Cycles-baked 1024x1024 cove & AO maps
async function loadWaveCeiling() {
  const source = typeof ceilingGlb === 'string' ? await fetch(ceilingGlb) : new Response(ceilingGlb);
  if (!source.ok) throw new Error('Wave ceiling download failed (' + source.status + ')');
  const stream = source.body.pipeThrough(new DecompressionStream('gzip'));
  const gltf = new GLTFLoader();
  return (await gltf.parseAsync(await new Response(stream).arrayBuffer(), '')).scene;
}

const [ceilingAsset, coveMap, aoMap] = await Promise.all([
  loadWaveCeiling(),
  loader.loadAsync(coveUrl),
  loader.loadAsync(aoUrl),
]);

// Blender glTF exports top-left UV1 coordinates (matching daylight.js).
coveMap.flipY = aoMap.flipY = false;
coveMap.colorSpace = THREE.SRGBColorSpace;
coveMap.channel = 1;
aoMap.channel = 1;
coveMap.anisotropy = aoMap.anisotropy = 4;

// Install the Blender-modeled, Cycles-baked 3D sculptural multi-layered wave false ceiling.
// Zero runtime texture synthesis, single draw call per finish, zero coplanar z-fighting.
export function installCustomBedroomCeiling(ceilingGroup, mats, addBox, addDownlight, addCircuitLight) {
  const root = ceilingAsset.clone(true);
  root.name = 'SculpturalWaveCeiling';

  // Tactile scanned Poly Haven White Plaster 02 (color + normal + roughness on UV0)
  // paired with Cycles path-traced 2700K indirect cove lighting & crevice AO on UV1!
  const plasterMat = new THREE.MeshStandardMaterial({
    color: 0xf4ece1,
    map: plaster.map,
    normalMap: plaster.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: plaster.roughnessMap,
    roughness: 0.90,
    metalness: 0.0,
    aoMap,
    aoMapIntensity: 0.94,
    emissive: new THREE.Color(0xffdfa6),
    emissiveMap: coveMap,
    emissiveIntensity: 1.35,
    envMapIntensity: 0.22,
  });

  // Precision chamfered brushed antique satin-brass edge fascia & pendant rosettes
  const brassMat = mats.chandelierBrassMat.clone();
  brassMat.color.setHex(0xd6a054);
  brassMat.roughness = 0.30;
  brassMat.metalness = 0.88;
  brassMat.envMapIntensity = 1.65;

  // Concealed 2700K warm golden LED cove channel strips
  const ledMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.4, 1.72, 0.86),
  });

  const materialsByName = {
    WaveCeiling_Plaster: plasterMat,
    WaveCeiling_Brass: brassMat,
    WaveCeiling_Bronze: mats.darkBronzeFrame,
    WaveCeiling_LED: ledMat,
    WaveCeiling_Lens: mats.downlightLensMat,
    Ceiling_RoofBlocker: mats.ceilingPlasterMat,
  };

  root.traverse((obj) => {
    if (!obj.isMesh) return;
    const mat = materialsByName[obj.name];
    if (mat) obj.material = mat;
    // Only the lightweight 30-poly outer roof cap casts directional sun shadow;
    // decorative sculpted soffits skip shadow-pass cost for smooth 60 FPS!
    const isBlocker = obj.name === 'Ceiling_RoofBlocker';
    obj.castShadow = isBlocker;
    obj.receiveShadow = !isBlocker && obj.name !== 'WaveCeiling_LED' && obj.name !== 'WaveCeiling_Lens';
  });

  ceilingGroup.add(root);

  // Restore exact original 2-light ceiling shader budget, lowered cleanly to avoid ceiling hotspots
  addCircuitLight('chandelier', 0xffe4bc, 1.15, 10.5, 1.85, 2.35, 2.42, 2.85, ceilingGroup);
  addCircuitLight('coves', 0xffd292, 0.72, 7.8, 1.9, 2.15, 2.55, 3.35, ceilingGroup);

  let chandelierOn = true;
  let coveOn = true;
  let chandelierBoost = 1.0;
  let coveBoost = 1.0;

  function syncCeilingGlow() {
    const active = chandelierOn || coveOn;
    const activeBoost = chandelierOn && coveOn
      ? coveBoost * 0.72 + chandelierBoost * 0.28
      : coveOn
        ? coveBoost * 0.72
        : chandelierBoost * 0.52;
    const scale = active ? Math.max(0.22, activeBoost) : 0.0;
    plasterMat.emissiveIntensity = 1.32 * scale;
    if (active) {
      ledMat.color.setRGB(2.35 * scale, 1.66 * scale, 0.80 * scale);
    } else {
      ledMat.color.setHex(0x50463b);
    }
  }

  return {
    setChandelierVisual(on, moodBoost = 1.0) {
      chandelierOn = on;
      chandelierBoost = moodBoost;
      syncCeilingGlow();
    },
    setCoveVisual(on, moodBoost = 1.0) {
      coveOn = on;
      coveBoost = moodBoost;
      syncCeilingGlow();
    },
  };
}
