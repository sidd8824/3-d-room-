import * as esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';

const root = path.resolve(import.meta.dirname);
const outHtml = path.join(root, 'furniture-studio.html');

const result = await esbuild.build({
  entryPoints: [path.join(root, 'src/furniture/studioMain.js')],
  bundle: true,
  loader: { '.jpg': 'dataurl' },
  minify: true,
  format: 'esm',
  write: false,
  target: ['es2022'],
});

const js = result.outputFiles[0].text;
const tpl = fs.readFileSync(path.join(root, 'src/furniture/studioTemplate.html'), 'utf8');
const finalHtml = tpl.replace('/*__BUNDLE__*/', () => js);

fs.writeFileSync(outHtml, finalHtml, 'utf8');
console.log(`Built ${outHtml} (${(finalHtml.length / 1024).toFixed(1)} KB)`);
fs.writeFileSync(path.join(root,'wave-dresser.html'),finalHtml.replace('<body>','<body data-dresser>'),'utf8');
