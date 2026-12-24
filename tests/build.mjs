// Run after npm run build. Check the same assets used by the deployed tour.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';

const read = path => readFileSync(new URL('../'+path,import.meta.url));
const offline = read('index.html').toString();
const web = read('public/index.html').toString();
assert(!offline.includes('./assets/'), 'Offline tour depends on web assets');
assert(!offline.includes('/*__BUNDLE__*/'));
const files = [...web.matchAll(/<link rel="(?:modulepreload|preload)"[^>]+href="\.\/(assets\/[^"]+)"/g)].map(m=>m[1]);
assert.equal(files.length,new Set(files).size);
const script = files.find(f=>f.endsWith('.js'));
assert(script && web.includes('src="./'+script+'"'));
const js = read('public/'+script).toString();
for(const file of files) {
  assert.match(file,/-[A-Z0-9]{8}\.[a-z0-9]+$/);
  assert(file===script || js.includes(file),file);
  assert(read('public/'+file).length>0);
}
const model = files.find(f=>f.includes('/architecture-') && f.endsWith('.glb'));
const packed = gunzipSync(read('public/'+model));
assert.deepEqual(packed,read('src/textures/packed/architecture.glb'));
const json=buf=>JSON.parse(buf.toString('utf8',20,20+buf.readUInt32LE(12)));
const gltf=json(packed);
assert(gltf.extensionsRequired.includes('KHR_draco_mesh_compression'));
const original=json(read('src/textures/architecture.glb'));
assert.deepEqual(gltf.nodes.map(n=>n.name),original.nodes.map(n=>n.name));
for(const m of gltf.meshes) for(const p of m.primitives) {
  assert(p.extensions.KHR_draco_mesh_compression);
  assert(p.attributes.TEXCOORD_0!==undefined);
}
const textures=files.filter(f=>f.endsWith('.ktx2'));
assert.equal(textures.length,10);
for(const name of textures){
  const ktx=read('public/'+name);
  assert.equal(ktx.subarray(0,12).toString('hex'),'ab4b5458203230bb0d0a1a0a');
  assert(ktx.readUInt32LE(40)>1,'Missing mip levels in '+name);
}
const decoder=js.match(/assets\/codecs-[0-9a-f]+\//)[0];
for(const file of ['draco_decoder.wasm','draco_wasm_wrapper.js','draco_decoder.js','basis_transcoder.js','basis_transcoder.wasm']){
  assert(read('public/'+decoder+file).length>0);
}
console.log('Verified offline bundle, Draco geometry, KTX2 textures and local decoders');
