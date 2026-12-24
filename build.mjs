import { gzipSync } from 'node:zlib';
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const root = import.meta.dirname;
const outdir = path.join(root, 'public');
const template = fs.readFileSync(path.join(root,'src/template.html'), 'utf8');
const packed = gzipSync(fs.readFileSync(path.join(root,'src/textures/architecture.glb')), {level:9});

function bundle(hosted) {
  const image = hosted ? 'file' : 'dataurl';
  return esbuild.build({
    absWorkingDir: root,
    entryPoints: ['src/main.js'],
    bundle: true, minify: true, format: 'esm', target: ['es2022'],
    outdir, write: false,
    entryNames: 'assets/tour-[hash]', assetNames: 'assets/[name]-[hash]',
    publicPath: hosted ? './' : '',
    define: {'import.meta.env.ROOM_TOUR':'true'},
    loader: {'.jpg':image,'.png':image,'.webp':image,'.hdr':image},
    plugins: [{
      name: 'pack-geometry',
      setup(build) {
        build.onLoad({filter:/architecture[.]glb$/}, () => ({
          contents: packed, loader: hosted ? 'file' : 'binary'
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
const assets = path.join(outdir,'assets');
fs.mkdirSync(assets,{recursive:true});
const links = [];
let entry;
for (const file of hosted.outputFiles) {
  fs.writeFileSync(file.path,file.contents);
  const url = './assets/'+path.basename(file.path);
  if (url.endsWith('.js')) {
    entry = url;
    links.unshift(`<link rel="modulepreload" href="${url}">`);
  } else {
    const attrs = /\.(glb|hdr)$/.test(url) ? 'as="fetch" crossorigin' : 'as="image" crossorigin';
    links.push(`<link rel="preload" ${attrs} href="${url}">`);
  }
}
if (!entry) throw new Error('Missing tour module');
const web = template.replace('</head>',links.join('\n')+'\n</head>')
  .replace('<script type="module">/*__BUNDLE__*/</script>',`<script type="module" src="${entry}" onerror="loadFailed()"></script>`);
fs.writeFileSync(path.join(outdir,'index.html'), web);
const bytes = hosted.outputFiles.reduce((sum,f)=>sum+f.contents.length,Buffer.byteLength(web));
console.log('Offline HTML',Buffer.byteLength(offline),'bytes. Hosted HTML',Buffer.byteLength(web),'bytes. Total hosted',bytes,'bytes.');
