import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loader } from './textureLoader.js';
import { plaster } from './finishes.js';
import fittingsGlb from './textures/suite-fittings.glb';
import dressCoveUrl from './textures/daylight/dress-ceiling-cove.jpg';
import dressAoUrl from './textures/daylight/dress-ceiling-ao.jpg';

async function loadSuiteFittings() {
  const source = typeof fittingsGlb === 'string' ? await fetch(fittingsGlb) : new Response(fittingsGlb);
  if (!source.ok) throw new Error('Suite fittings download failed (' + source.status + ')');
  const stream = source.body.pipeThrough(new DecompressionStream('gzip'));
  const gltf = new GLTFLoader();
  return (await gltf.parseAsync(await new Response(stream).arrayBuffer(), '')).scene;
}

const [fittingsAsset, dressCoveMap, dressAoMap] = await Promise.all([
  loadSuiteFittings(),
  loader.loadAsync(dressCoveUrl),
  loader.loadAsync(dressAoUrl),
]);

dressCoveMap.flipY = dressAoMap.flipY = false;
dressCoveMap.colorSpace = T.SRGBColorSpace;
dressCoveMap.channel = 1;
dressAoMap.channel = 1;
dressCoveMap.anisotropy = dressAoMap.anisotropy = 4;

// All dimensions in metres. Spa bathroom ceiling stays procedural;
// Walk-In Dressing 3-tier brass-cove coffer + 36-butterfly chandelier and
// Master Bedroom sculpted walnut airfoil ceiling fan load from Blender 4.5 GLB.
export function fitCeilings(parent, m) {
  const gold = m.brushedBrassMat, plasterMat = m.ceilingPlasterMat;
  const batches = new Map();
  function put(g, mat, x, y, z) {
    if (g.index) g = g.toNonIndexed();
    g.translate(x, y, z);
    if (!batches.has(mat)) batches.set(mat, []);
    batches.get(mat).push(g);
  }
  function drum(x, z, y, r, h, mat, base = r) {
    put(new T.CylinderGeometry(r, base, h, 36), mat, x, y, z);
  }
  function panel(x, z, w, d, r, y, h, mat, border = 0) {
    function outline(offset) {
      const a = w / 2 - offset, b = d / 2 - offset, c = Math.max(.002, r - offset);
      const p = new T.Shape();
      p.moveTo(-a + c, -b);
      p.lineTo(a - c, -b); p.quadraticCurveTo(a, -b, a, -b + c);
      p.lineTo(a, b - c); p.quadraticCurveTo(a, b, a - c, b);
      p.lineTo(-a + c, b); p.quadraticCurveTo(-a, b, -a, b - c);
      p.lineTo(-a, -b + c); p.quadraticCurveTo(-a, -b, -a + c, -b);
      return p;
    }
    const shape = outline(0);
    if (border) shape.holes.push(outline(border));
    const bevel = Math.min(.002, h / 4);
    const g = new T.ExtrudeGeometry(shape, { depth: h, bevelSegments: 2, bevelSize: bevel, bevelThickness: bevel, curveSegments: r > .1 ? 12 : 2 });
    put(g.rotateX(-Math.PI / 2), mat, x, y, z);
  }
  function tray(x, z, w, d, r) {
    const layer = (inset, y, h, mat, band) => panel(x, z, w - 2 * inset, d - 2 * inset, Math.max(.009, r - inset), y, h, mat, band);
    layer(0, 3.09, .156, plasterMat, .201);
    layer(.14, 3.085, .008, gold, .012);
    layer(.2, 3.113, .132, gold, .015);
    layer(.215, 3.129, .114, m.warmCoveGlow, .055);
    layer(.27, 3.127, .116, plasterMat);
    layer(.275, 3.119, .012, gold, .022);
    layer(.331, 3.121, .009, gold, .008);
    layer(.35, 3.103, .026, plasterMat);
    layer(.365, 3.098, .007, gold, .009);
    for (const sign of [-1, 1]) for (const side of [-1, 1]) {
      const u = x + sign * (w / 2 - r - .15), v = z + side * (d / 2 - .083);
      drum(u, v, 3.086, .052, .009, gold, .049);
      drum(u, v, 3.081, .042, .008, m.downlightBaffleMat);
      drum(u, v, 3.076, .03, .004, m.downlightLensMat);
    }
  }
  function surround(x, z, w, d, r) {
    const a = w / 2, b = d / 2;
    const s = new T.Shape();
    s.moveTo(-a, -b); s.lineTo(a, -b); s.lineTo(a, b); s.lineTo(-a, b); s.closePath();
    const hole = new T.Path();
    const u = a - .025, v = b - .025, c = r - .025;
    hole.moveTo(-u + c, -v); hole.lineTo(u - c, -v); hole.quadraticCurveTo(u, -v, u, -v + c);
    hole.lineTo(u, v - c); hole.quadraticCurveTo(u, v, u - c, v);
    hole.lineTo(-u + c, v); hole.quadraticCurveTo(-u, v, -u, v - c);
    hole.lineTo(-u, -v + c); hole.quadraticCurveTo(-u, -v, -u + c, -v);
    s.holes.push(hole);
    put(new T.ExtrudeGeometry(s, { depth: .14, bevelEnabled: false }).rotateX(-Math.PI / 2), plasterMat, x, 3.106, z);
  }

  // Master Spa Bathroom ceiling (preserved intact)
  surround(6.54, 1.68, 3.68, 3.36, .92);
  tray(6.54, 1.68, 3.68, 3.36, .92);
  panel(6.54, 1.68, 2.18, 1.78, .88, 3.096, .012, gold, .014);
  panel(6.54, 1.68, 2.08, 1.68, .83, 3.082, .026, m.warmCoveGlow);
  panel(6.54, 1.68, 1.97, 1.57, .775, 3.048, .038, plasterMat);
  panel(6.54, 1.68, 1.98, 1.58, .78, 3.044, .027, gold, .018);

  for (const [material, parts] of batches) {
    const mesh = new T.Mesh(mergeGeometries(parts), material);
    mesh.name = 'Spa ceiling fittings';
    parent.add(mesh);
  }

  // =========================================================================
  // BLENDER 4.5 CYCLES-BAKED WALK-IN DRESSING COFFER, BUTTERFLY CHANDELIER & BEDROOM FAN
  // =========================================================================
  const fittings = fittingsAsset.clone(true);
  fittings.name = 'BlenderSuiteFittings';

  // Tactile scanned Poly Haven White Plaster 02 (UV0) + Cycles 128-sample cove & AO (UV1)
  const dressPlasterMat = new T.MeshStandardMaterial({
    color: 0xf6eee2,
    map: plaster.map,
    normalMap: plaster.normalMap,
    normalScale: new T.Vector2(0.42, 0.42),
    roughnessMap: plaster.roughnessMap,
    roughness: 0.90,
    metalness: 0.0,
    aoMap: dressAoMap,
    aoMapIntensity: 0.80,
    emissive: new T.Color(0xffdfa6),
    emissiveMap: dressCoveMap,
    emissiveIntensity: 1.38,
    envMapIntensity: 0.24,
  });

  const dressBrassMat = m.chandelierBrassMat.clone();
  dressBrassMat.color.setHex(0xdba75a);
  dressBrassMat.roughness = 0.28;
  dressBrassMat.metalness = 0.88;
  dressBrassMat.envMapIntensity = 1.65;

  const butterflyGoldMat = m.chandelierBrassMat.clone();
  butterflyGoldMat.color.setHex(0xe8bc6b);
  butterflyGoldMat.roughness = 0.20;
  butterflyGoldMat.metalness = 0.92;
  butterflyGoldMat.envMapIntensity = 1.90;

  const butterflyCrystalMat = new T.MeshStandardMaterial({
    color: 0xfff3dd,
    emissive: new T.Color(0xffcd80),
    emissiveIntensity: 1.25,
    roughness: 0.22,
    metalness: 0.04,
    envMapIntensity: 1.10,
    side: T.DoubleSide,
  });

  const wireMat = new T.MeshStandardMaterial({
    color: 0x8a7961,
    roughness: 0.34,
    metalness: 0.85,
  });

  const dressLedMat = new T.MeshBasicMaterial({
    color: new T.Color(2.4, 1.72, 0.86),
  });

  // Hand-rubbed matte-satin American black walnut for sculpted airfoil blades & motor barrel
  // (low envMapIntensity + 0.72 roughness prevents cool sky glare on grazing blade undersides!)
  const fanWalnutMat = m.darkWalnutMat.clone();
  fanWalnutMat.roughnessMap = null;
  fanWalnutMat.color.setHex(0x6c4228);
  fanWalnutMat.roughness = 0.78;
  fanWalnutMat.metalness = 0.02;
  fanWalnutMat.envMapIntensity = 0.28;

  const fanBrassMat = m.chandelierBrassMat.clone();
  fanBrassMat.color.setHex(0xdca75c);
  fanBrassMat.roughness = 0.26;
  fanBrassMat.metalness = 0.90;
  fanBrassMat.envMapIntensity = 1.65;

  const materialMap = {
    DressCeiling_Plaster: dressPlasterMat,
    DressCeiling_Brass: dressBrassMat,
    DressButterfly_Gold: butterflyGoldMat,
    DressCeiling_Bronze: m.darkBronzeFrame,
    DressButterfly_Wires: wireMat,
    DressCeiling_LED: dressLedMat,
    DressCeiling_Lens: m.downlightLensMat,
    DressButterfly_Crystal: butterflyCrystalMat,
    BedroomFan_Walnut: fanWalnutMat,
    BedroomFan_Brass: fanBrassMat,
    BedroomFan_Bronze: m.darkBronzeFrame,
  };

  fittings.traverse((obj) => {
    if (!obj.isMesh) return;
    const mat = materialMap[obj.name];
    if (mat) obj.material = mat;
    obj.castShadow = false;
    obj.receiveShadow = obj.name === 'DressCeiling_Plaster' || obj.name === 'BedroomFan_Walnut';
  });

  parent.add(fittings);

  return {
    syncGlow(covesOn, chandelierOn, moodBoost = 1.0) {
      const cScale = covesOn ? Math.max(0.28, moodBoost) : 0.0;
      const bScale = (chandelierOn || covesOn) ? Math.max(0.32, moodBoost) : 0.0;
      dressPlasterMat.emissiveIntensity = 1.35 * cScale;
      if (covesOn) dressLedMat.color.setRGB(2.35 * cScale, 1.66 * cScale, 0.80 * cScale);
      else dressLedMat.color.setHex(0x50463b);
      butterflyCrystalMat.emissiveIntensity = 1.22 * bScale;
      butterflyCrystalMat.color.setHex((chandelierOn || covesOn) ? 0xfff3dd : 0xd8d0c4);
    },
  };
}
