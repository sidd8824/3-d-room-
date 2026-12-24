import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import safeData from './textures/safe.glb';

async function loadSafe() {
  const source = typeof safeData === 'string' ? await fetch(safeData) : new Response(safeData);
  if (!source.ok) throw new Error('Safe download failed (' + source.status + ')');
  const stream = source.body.pipeThrough(new DecompressionStream('gzip'));
  const gltf = new GLTFLoader();
  return (await gltf.parseAsync(await new Response(stream).arrayBuffer(), '')).scene;
}

export const safeScene = await loadSafe();
