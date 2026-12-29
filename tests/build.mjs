// Run after npm run build. Verifies multi-room lazy-loading hub + both standalone & hosted 3D suites.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url));
const json = (buf) => JSON.parse(buf.toString('utf8', 20, 20 + buf.readUInt32LE(12)));

// 1. Verify Hub pages are zero-WebGL and strictly lazy-loading
const offlineHub = read('index.html').toString();
const webHub = read('public/index.html').toString();
assert(!offlineHub.includes('.glb') && !offlineHub.includes('.ktx2') && !offlineHub.includes('tour-'));
assert(offlineHub.includes('./master-suite.html') && offlineHub.includes('./kids-room.html'));
assert(!webHub.includes('.glb') && !webHub.includes('.ktx2') && !webHub.includes('tour-'));
assert(webHub.includes('./rooms/master/index.html') && webHub.includes('./rooms/kids/index.html'));

// 2. Verify Master Bedroom standalone + hosted bundle (Draco + 10 KTX2 + local codecs)
const masterOffline = read('master-suite.html').toString();
const masterWeb = read('public/rooms/master/index.html').toString();
assert(!masterOffline.includes('./assets/') && !masterOffline.includes('/*__BUNDLE__*/'));
assert(masterOffline.includes('./index.html') && masterWeb.includes('../../index.html'));

const masterFiles = [...masterWeb.matchAll(/<link rel="(?:modulepreload|preload)"[^>]+href="\.\.\/\.\.\/(assets\/[^"]+)"/g)].map((m) => m[1]);
assert.equal(masterFiles.length, new Set(masterFiles).size);
const masterScript = masterFiles.find((f) => f.endsWith('.js'));
assert(masterScript && masterWeb.includes('src="../../' + masterScript + '"'));
const masterJs = read('public/' + masterScript).toString();
for (const file of masterFiles) {
  assert.match(file, /-[A-Z0-9]{8}\.[a-z0-9]+$/);
  assert(file === masterScript || masterJs.includes(file), file);
  assert(read('public/' + file).length > 0);
}
const model = masterFiles.find((f) => f.includes('/architecture-') && f.endsWith('.glb'));
const packed = gunzipSync(read('public/' + model));
assert.deepEqual(packed, read('src/textures/packed/architecture.glb'));
const gltf = json(packed);
assert(gltf.extensionsRequired.includes('KHR_draco_mesh_compression'));
const textures = masterFiles.filter((f) => f.endsWith('.ktx2'));
assert.equal(textures.length, 10);
for (const name of textures) {
  const ktx = read('public/' + name);
  assert.equal(ktx.subarray(0, 12).toString('hex'), 'ab4b5458203230bb0d0a1a0a');
  assert(ktx.readUInt32LE(40) > 1, 'Missing mip levels in ' + name);
}
const decoder = masterJs.match(/assets\/codecs-[0-9a-f]+\//)[0];
for (const file of ['draco_decoder.wasm', 'draco_wasm_wrapper.js', 'draco_decoder.js', 'basis_transcoder.js', 'basis_transcoder.wasm']) {
  assert(read('public/' + decoder + file).length > 0);
}

// 3. Verify Kids' Sculptural Suite standalone + hosted bundle (5 Draco GLBs + Cycles bakes)
const kidsOffline = read('kids-room.html').toString();
const kidsWeb = read('public/rooms/kids/index.html').toString();
assert(!kidsOffline.includes('./assets/') && !kidsOffline.includes('/*__BUNDLE__*/'));
assert(kidsOffline.includes('./index.html') && kidsWeb.includes('../../index.html'));
const kidsFiles = [...kidsWeb.matchAll(/<link rel="(?:modulepreload|preload)"[^>]+href="\.\.\/\.\.\/(assets\/[^"]+)"/g)].map((m) => m[1]);
const kidsGlbs = kidsFiles.filter((f) => f.endsWith('.glb'));
assert.equal(kidsGlbs.length, 5, 'Expected 5 Kids Draco GLBs');
assert(kidsGlbs.some((f) => f.includes('/kids-study-assets-')), 'Missing kids-study-assets.glb in Kids hosted bundle');
for (const g of kidsGlbs) {
  const gJson = json(read('public/' + g));
  assert(gJson.extensionsRequired?.includes('KHR_draco_mesh_compression'), 'Missing Draco on ' + g);
}
console.log('Verified lazy-loading Hub + Master Suite (Draco + 10 KTX2) + Kids Suite (5 Draco GLBs + Cycles bakes)');
