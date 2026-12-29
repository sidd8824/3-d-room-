import { NodeIO } from '@gltf-transform/core';
import { KHRDracoMeshCompression } from '@gltf-transform/extensions';
import draco from 'draco3dgltf';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const assets = path.resolve(import.meta.dirname, '../../src/kids/assets');
const output = path.join(assets, 'packed');
mkdirSync(output, { recursive: true });

const io = new NodeIO().registerExtensions([KHRDracoMeshCompression]).registerDependencies({
  'draco3d.encoder': await draco.createEncoderModule(),
});

for (const name of [
  'kids-feature-wall.glb',
  'kids-ceiling.glb',
  'kids-furniture.glb',
  'kids-drapes.glb',
  'kids-study-assets.glb',
]) {
  const doc = await io.read(path.join(assets, name));
  doc.createExtension(KHRDracoMeshCompression).setRequired(true).setEncoderOptions({
    encodeSpeed: 4,
    decodeSpeed: 6,
    quantizationBits: { POSITION: 16, NORMAL: 12, TEX_COORD: 16 },
  });
  await io.write(path.join(output, name), doc);
  console.log('Draco-compressed', name);
}
