import { gzipSync } from 'node:zlib';
import * as esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';

const root = path.resolve(import.meta.dirname);
const outRoot = path.join(root, 'index.html');
const outPublicDir = path.join(root, 'public');
const outPublic = path.join(outPublicDir, 'index.html');

const result = await esbuild.build({
  entryPoints: [path.join(root, 'src/main.js')],
  bundle: true,
  define: { 'import.meta.env.ROOM_TOUR': 'true' },
  plugins: [{
    name: 'pack-geometry',
    setup(build) {
      build.onLoad({filter: /architecture[.]glb$/}, ({path}) => ({
        contents: gzipSync(fs.readFileSync(path), {level: 9}), loader: 'binary',
      }));
    },
  }],
  loader: { '.glb': 'binary', '.jpg': 'dataurl', '.png': 'dataurl', '.webp': 'dataurl', '.hdr': 'dataurl' },
  minify: true,
  format: 'esm',
  write: false,
  target: ['es2022'],
});

const js = result.outputFiles[0].text;
const template = fs.readFileSync(path.join(root, 'src/template.html'), 'utf8');
const finalHtml = template.replace('/*__BUNDLE__*/', () => js);

fs.mkdirSync(outPublicDir, { recursive: true });
fs.writeFileSync(outRoot, finalHtml, 'utf8');
fs.writeFileSync(outPublic, finalHtml, 'utf8');
console.log(`Built ${outPublic} and ${outRoot} (${(finalHtml.length / 1024).toFixed(1)} KB)`);
