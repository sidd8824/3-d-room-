import {createHash} from 'node:crypto';
import { gzipSync } from 'node:zlib';
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const root = import.meta.dirname;
const outdir = path.join(root, 'public');
const template = fs.readFileSync(path.join(root,'src/template.html'), 'utf8');
const packed = gzipSync(fs.readFileSync(path.join(root,'src/textures/architecture.glb')), {level:9});
const packedSafe = gzipSync(fs.readFileSync(path.join(root,'src/textures/safe.glb')), {level:9});
const packedCeiling = gzipSync(fs.readFileSync(path.join(root,'src/textures/wave-ceiling.glb')), {level:9});
const packedFittings = gzipSync(fs.readFileSync(path.join(root,'src/textures/suite-fittings.glb')), {level:9});

const packedDir = path.join(root,'src/textures/packed');
const compressed = gzipSync(fs.readFileSync(path.join(packedDir,'architecture.glb')),{level:9});
const decoders = ['basis/basis_transcoder.js','basis/basis_transcoder.wasm',
  'draco/gltf/draco_wasm_wrapper.js','draco/gltf/draco_decoder.wasm','draco/gltf/draco_decoder.js']
  .map(name=>[path.basename(name),fs.readFileSync(path.join(root,'node_modules/three/examples/jsm/libs',name))]);
const version = createHash('sha256').update(Buffer.concat(decoders.map(([,data])=>data))).digest('hex').slice(0,12);
const decoderPath = './assets/codecs-'+version+'/';

function bundle(hosted) {
  const image = hosted ? 'file' : 'dataurl';
  return esbuild.build({
    absWorkingDir: root,
    entryPoints: ['src/main.js'],
    bundle: true, minify: true, format: 'esm', target: ['es2022'],
    outdir, write: false,
    entryNames: 'assets/tour-[hash]', assetNames: 'assets/[name]-[hash]',
    publicPath: hosted ? './' : '',
    define: {'import.meta.env.ROOM_TOUR':'true','import.meta.env.HOSTED':String(hosted),
      'import.meta.env.DECODERS':JSON.stringify(decoderPath)},
    loader: {'.ktx2':'file','.jpg':image,'.png':image,'.webp':image,'.hdr':image},
    plugins: [{
      name: 'pack-geometry',
      setup(build) {
        if (hosted) {
          build.onResolve({filter:/textureLoader[.]js$/},()=>({path:path.join(root,'src/hostedTextures.js')}));
          build.onResolve({filter:/(?:-color|Rug|ranges)[.]jpg$/},({path:file})=>({
            path:path.join(packedDir,path.basename(file,'.jpg')+'.ktx2')
          }));
        }
        build.onLoad({filter:/architecture[.]glb$/}, () => ({
          contents: hosted ? compressed : packed, loader: hosted ? 'file' : 'binary'
        }));
        build.onLoad({filter:/safe[.]glb$/}, () => ({
          contents: packedSafe, loader: hosted ? 'file' : 'binary'
        }));
        build.onLoad({filter:/wave-ceiling[.]glb$/}, () => ({
          contents: packedCeiling, loader: hosted ? 'file' : 'binary'
        }));
        build.onLoad({filter:/suite-fittings[.]glb$/}, () => ({
          contents: packedFittings, loader: hosted ? 'file' : 'binary'
        }));
      }
    }]
  });
}

// Preserve the portable tour. Only the hosted copy needs a network connection.
const standalone = await bundle(false);
const offline = template.replace('/*__BUNDLE__*/', () => standalone.outputFiles[0].text);
fs.writeFileSync(path.join(root,'index.html'), offline);

const hosted = await bundle(true);
fs.mkdirSync(path.join(outdir,decoderPath),{recursive:true});
for(const [name,data] of decoders) fs.writeFileSync(path.join(outdir,decoderPath,name),data);
const links = [];
let entry;
for (const file of hosted.outputFiles) {
  fs.writeFileSync(file.path,file.contents);
  const url = './assets/'+path.basename(file.path);
  if (url.endsWith('.js')) {
    entry = url;
    links.unshift(`<link rel="modulepreload" href="${url}">`);
  } else {
    const attrs = /\.(glb|hdr|ktx2)$/.test(url) ? 'as="fetch" crossorigin' : 'as="image" crossorigin';
    links.push(`<link rel="preload" ${attrs} href="${url}">`);
  }
}
if (!entry) throw new Error('Missing tour module');
const web = template.replace('</head>',links.join('\n')+'\n</head>')
  .replace('<script type="module">/*__BUNDLE__*/</script>',`<script type="module" src="${entry}" onerror="loadFailed()"></script>`);
fs.writeFileSync(path.join(outdir,'index.html'), web);
// The JS-only Draco fallback is fetched only on browsers without WebAssembly.
const decoderBytes=decoders.filter(([name])=>name!=='draco_decoder.js').reduce((n,[,data])=>n+data.length,0);
const bytes = decoderBytes + hosted.outputFiles.reduce((sum,f)=>sum+f.contents.length,Buffer.byteLength(web));
console.log('Offline HTML',Buffer.byteLength(offline),'bytes. Hosted HTML',Buffer.byteLength(web),'bytes. Total hosted',bytes,'bytes.');
