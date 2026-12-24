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
  assert.match(file,/-[A-Z0-9]{8}\.[a-z]+$/);
  assert(file===script || js.includes(file),file);
  assert(read('public/'+file).length>0);
}
const model = files.find(f=>f.endsWith('.glb'));
assert.deepEqual(gunzipSync(read('public/'+model)),read('src/textures/architecture.glb'));
console.log('Verified offline bundle,',files.length,'versioned assets and lossless architecture');
