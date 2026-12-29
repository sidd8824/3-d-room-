import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { ROOMS } from './src/roomsManifest.js';

const root = import.meta.dirname;
const outdir = path.join(root, 'public');
const hubTemplate = fs.readFileSync(path.join(root, 'src/hub.html'), 'utf8');
const masterTemplate = fs.readFileSync(path.join(root, 'src/template.html'), 'utf8');
const kidsTemplate = fs.readFileSync(path.join(root, 'src/kids/template.html'), 'utf8');

const packed = gzipSync(fs.readFileSync(path.join(root, 'src/textures/architecture.glb')), { level: 9 });
const packedSafe = gzipSync(fs.readFileSync(path.join(root, 'src/textures/safe.glb')), { level: 9 });
const packedCeiling = gzipSync(fs.readFileSync(path.join(root, 'src/textures/wave-ceiling.glb')), { level: 9 });
const packedFittings = gzipSync(fs.readFileSync(path.join(root, 'src/textures/suite-fittings.glb')), { level: 9 });

const packedDir = path.join(root, 'src/textures/packed');
const compressed = gzipSync(fs.readFileSync(path.join(packedDir, 'architecture.glb')), { level: 9 });

const kidsAssets = path.join(root, 'src/kids/assets');
const kidsPackedDir = path.join(kidsAssets, 'packed');
const kidsGlbNames = [
  'kids-feature-wall.glb',
  'kids-ceiling.glb',
  'kids-furniture.glb',
  'kids-drapes.glb',
  'kids-study-assets.glb',
];
const kidsRawGlbs = Object.fromEntries(
  kidsGlbNames.map((n) => [
    n,
    gzipSync(fs.readFileSync(path.join(kidsAssets, n)), { level: 9 }),
  ])
);
const kidsDracoGlbs = Object.fromEntries(
  kidsGlbNames.map((n) => [
    n,
    fs.readFileSync(path.join(kidsPackedDir, n)),
  ])
);

const decoders = [
  'basis/basis_transcoder.js',
  'basis/basis_transcoder.wasm',
  'draco/gltf/draco_wasm_wrapper.js',
  'draco/gltf/draco_decoder.wasm',
  'draco/gltf/draco_decoder.js',
].map((name) => [path.basename(name), fs.readFileSync(path.join(root, 'node_modules/three/examples/jsm/libs', name))]);

const version = createHash('sha256').update(Buffer.concat(decoders.map(([, data]) => data))).digest('hex').slice(0, 12);
const decoderRel = `assets/codecs-${version}/`;
fs.mkdirSync(path.join(outdir, decoderRel), { recursive: true });
for (const [name, data] of decoders) fs.writeFileSync(path.join(outdir, decoderRel, name), data);

function bundleRoom({ entryPoint, hosted, publicPath, decoderPath }) {
  const image = hosted ? 'file' : 'dataurl';
  return esbuild.build({
    absWorkingDir: root,
    entryPoints: [entryPoint],
    bundle: true,
    minify: true,
    format: 'esm',
    target: ['es2022'],
    outdir,
    write: false,
    entryNames: 'assets/tour-[hash]',
    assetNames: 'assets/[name]-[hash]',
    publicPath: hosted ? publicPath : '',
    define: {
      'import.meta.env.ROOM_TOUR': 'true',
      'import.meta.env.HOSTED': String(hosted),
      'import.meta.env.DECODERS': JSON.stringify(decoderPath),
    },
    loader: { '.ktx2': 'file', '.jpg': image, '.png': image, '.webp': image, '.hdr': image },
    plugins: [
      {
        name: 'pack-geometry',
        setup(build) {
          if (hosted) {
            build.onResolve({ filter: /textureLoader[.]js$/ }, () => ({
              path: path.join(root, 'src/hostedTextures.js'),
            }));
            build.onResolve({ filter: /(?:-color|Rug|ranges)[.]jpg$/ }, ({ path: file }) => {
              const candidate = path.join(packedDir, path.basename(file, '.jpg') + '.ktx2');
              if (fs.existsSync(candidate)) return { path: candidate };
              return undefined;
            });
          }
          build.onLoad({ filter: /architecture[.]glb$/ }, () => ({
            contents: hosted ? compressed : packed,
            loader: hosted ? 'file' : 'binary',
          }));
          build.onLoad({ filter: /safe[.]glb$/ }, () => ({
            contents: packedSafe,
            loader: hosted ? 'file' : 'binary',
          }));
          build.onLoad({ filter: /wave-ceiling[.]glb$/ }, () => ({
            contents: packedCeiling,
            loader: hosted ? 'file' : 'binary',
          }));
          build.onLoad({ filter: /suite-fittings[.]glb$/ }, () => ({
            contents: packedFittings,
            loader: hosted ? 'file' : 'binary',
          }));
          build.onLoad({ filter: /kids-(?:feature-wall|ceiling|furniture|drapes|study-assets)[.]glb$/ }, ({ path: p }) => {
            const name = path.basename(p);
            return {
              contents: hosted ? kidsDracoGlbs[name] : kidsRawGlbs[name],
              loader: hosted ? 'file' : 'binary',
            };
          });
        },
      },
    ],
  });
}

function writeHostedRoom(roomId, template, result, assetPrefix = '../../assets/') {
  const roomDir = path.join(outdir, 'rooms', roomId);
  fs.mkdirSync(roomDir, { recursive: true });
  const links = [];
  let entry;
  for (const file of result.outputFiles) {
    fs.mkdirSync(path.dirname(file.path), { recursive: true });
    fs.writeFileSync(file.path, file.contents);
    const url = assetPrefix + path.basename(file.path);
    if (url.endsWith('.js')) {
      entry = url;
      links.unshift(`<link rel="modulepreload" href="${url}">`);
    } else {
      const attrs = /\.(glb|hdr|ktx2)$/.test(url) ? 'as="fetch" crossorigin' : 'as="image" crossorigin';
      links.push(`<link rel="preload" ${attrs} href="${url}">`);
    }
  }
  if (!entry) throw new Error(`Missing tour module for ${roomId}`);
  const html = template
    .replace('__HUB_URL__', '../../index.html')
    .replace('</head>', links.join('\n') + '\n</head>')
    .replace('<script type="module">/*__BUNDLE__*/</script>', `<script type="module" src="${entry}" onerror="loadFailed()"></script>`);
  fs.writeFileSync(path.join(roomDir, 'index.html'), html);
  return { html, bytes: result.outputFiles.reduce((s, f) => s + f.contents.length, Buffer.byteLength(html)) };
}

function renderHub(hosted) {
  const cards = ROOMS.map((r) => {
    const href = hosted ? r.hostedHref : r.offlineHref;
    const thumbFile = path.join(root, `src/hub-thumb-${r.thumb}.jpg`);
    let imgTag = '';
    if (fs.existsSync(thumbFile)) {
      if (hosted) {
        const buf = fs.readFileSync(thumbFile);
        const h = createHash('sha256').update(buf).digest('hex').slice(0, 8).toUpperCase();
        const name = `hub-${r.thumb}-${h}.jpg`;
        fs.mkdirSync(path.join(outdir, 'assets'), { recursive: true });
        fs.writeFileSync(path.join(outdir, 'assets', name), buf);
        imgTag = `<img src="./assets/${name}" alt="${r.title}" loading="lazy"/>`;
      } else {
        const b64 = fs.readFileSync(thumbFile).toString('base64');
        imgTag = `<img src="data:image/jpeg;base64,${b64}" alt="${r.title}"/>`;
      }
    }
    const tags = r.features.map((t) => `<span class="tag">${t}</span>`).join('');
    return `
      <a class="card" href="${href}" data-room="${r.id}">
        <div class="thumb">
          ${imgTag}
          <span class="room-num">ROOM ${r.number}</span>
          <span class="dim-badge">${r.dimensions} · ${r.area}</span>
        </div>
        <div class="body">
          <h2>${r.title}</h2>
          <p>${r.subtitle}</p>
          <div class="tags">${tags}</div>
          <div class="cta"><span>Enter 3D Suite</span><span>&rarr;</span></div>
        </div>
      </a>`;
  }).join('\n');
  return hubTemplate.replace('<!--__ROOM_CARDS__-->', cards);
}

// 1. Offline standalone single-file tours + lightweight offline Hub
const masterOffline = await bundleRoom({
  entryPoint: 'src/main.js',
  hosted: false,
  publicPath: '',
  decoderPath: '',
});
fs.writeFileSync(
  path.join(root, 'master-suite.html'),
  masterTemplate.replace('__HUB_URL__', './index.html').replace('/*__BUNDLE__*/', () => masterOffline.outputFiles[0].text)
);

const kidsOffline = await bundleRoom({
  entryPoint: 'src/kids/main.js',
  hosted: false,
  publicPath: '',
  decoderPath: '',
});
fs.writeFileSync(
  path.join(root, 'kids-room.html'),
  kidsTemplate.replace('__HUB_URL__', './index.html').replace('/*__BUNDLE__*/', () => kidsOffline.outputFiles[0].text)
);
fs.writeFileSync(path.join(root, 'index.html'), renderHub(false));

// 2. Hosted lazy-loading multi-room web build (public/)
const masterHosted = await bundleRoom({
  entryPoint: 'src/main.js',
  hosted: true,
  publicPath: '../../',
  decoderPath: `../../${decoderRel}`,
});
const mInfo = writeHostedRoom('master', masterTemplate, masterHosted);

const kidsHosted = await bundleRoom({
  entryPoint: 'src/kids/main.js',
  hosted: true,
  publicPath: '../../',
  decoderPath: `../../${decoderRel}`,
});
const kInfo = writeHostedRoom('kids', kidsTemplate, kidsHosted);

const webHub = renderHub(true);
fs.writeFileSync(path.join(outdir, 'index.html'), webHub);

console.log(
  `Hub offline ${Buffer.byteLength(renderHub(false))}B | hosted ${Buffer.byteLength(webHub)}B\n` +
  `Master hosted ${(mInfo.bytes / 1e6).toFixed(2)}MB | Kids hosted ${(kInfo.bytes / 1e6).toFixed(2)}MB`
);
