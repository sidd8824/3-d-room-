import veneer from './walnut.jpg';
import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function toTex(canvas, rx = 1, ry = 1, srgb = true) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

const grain=await new THREE.TextureLoader().loadAsync(veneer);
grain.colorSpace=THREE.SRGBColorSpace;
grain.wrapS=grain.wrapT=THREE.RepeatWrapping;
grain.anisotropy=8;

// Vary thread thickness and fibre colour without introducing a uniform grid.
function weave(canvas,seed) {
  const ctx=canvas.getContext('2d');
  const {width:w,height:h}=canvas;
  const pixels=ctx.getImageData(0,0,w,h);
  const random=mulberry32(seed);
  const warp=Array.from({length:w},()=>6*(random()-.5));
  for(let y=0;y<h;y++){
    const weft=7*(random()-.5);
    for(let x=0;x<w;x++){
      const tone=weft+warp[x]+(random()-.5)*19;
      const i=4*(y*w+x);
      for(let k=0;k<3;k++)pixels.data[i+k]+=tone;
    }
  }
  ctx.putImageData(pixels,0,0);
}

export function createFurnitureMaterials() {
  // Poly Haven, Black Walnut Veneer 02 (CC0), photographed by the Poly Haven team.
  const walnut = new THREE.MeshStandardMaterial({
    map: grain, color:0x693f32, roughness:.35, metalness:0,
  });

  // 2. Soft Cream / Champagne Nappa Leather (fine pebbled sheen)
  const lCol = makeCanvas(512, 512);
  const lBmp = makeCanvas(512, 512);
  {
    const ctx = lCol.getContext('2d');
    const bctx = lBmp.getContext('2d');
    const r = mulberry32(4141);
    ctx.fillStyle = '#d7c6b0';
    ctx.fillRect(0, 0, 512, 512);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 6000; i++) {
      const x = r() * 512;
      const y = r() * 512;
      const v = 200 + Math.floor(r() * 24);
      ctx.fillStyle = `rgba(${v}, ${v - 14}, ${v - 30}, 0.3)`;
      ctx.fillRect(x, y, 2.5, 2.5);
      const bv = 105 + Math.floor(r() * 50);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x, y, 2, 2);
    }
  }
  const creamLeather = new THREE.MeshStandardMaterial({
    color:0xe7d8cc, map: toTex(lCol, 3, 3, true),
    bumpMap: toTex(lBmp, 3, 3, false),
    bumpScale: 0.008,
    roughness: 0.56,
    metalness: 0.03,
  });

  // 3. Soft Champagne Linen Bedding & Taupe Ribbed Throw
  const linCol = makeCanvas(512, 512);
  {
    const ctx = linCol.getContext('2d');
    ctx.fillStyle = '#f1eade';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 512; i += 4) {
      ctx.fillStyle = i % 8 === 0 ? 'rgba(130,112,92,0.09)' : 'rgba(255,252,248,0.08)';
      ctx.fillRect(0, i, 512, 2);
      ctx.fillRect(i, 0, 2, 512);
    }
  }
  weave(linCol,512);
  const beddingLinen = new THREE.MeshStandardMaterial({
    map: toTex(linCol, 5, 5, true),
    bumpMap: toTex(linCol, 5, 5, false),
    bumpScale: 0.002,
    roughness: 0.88,
  });

  const throwCol = makeCanvas(512, 512);
  {
    const ctx = throwCol.getContext('2d');
    ctx.fillStyle = '#b69a80';
    ctx.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 8) {
      ctx.fillStyle = 'rgba(92,76,60,0.16)';
      ctx.fillRect(x, 0, 3, 512);
      ctx.fillStyle = 'rgba(255,250,242,0.14)';
      ctx.fillRect(x + 3, 0, 2, 512);
    }
  }
  weave(throwCol,591);
  const ribbedThrow = new THREE.MeshStandardMaterial({
    map: toTex(throwCol, 4, 4, true),
    bumpMap: toTex(throwCol, 4, 4, false),
    bumpScale: 0.002,
    roughness: 0.92,
  });

  // 4. Brushed Champagne Gold Metallic Ribbon Trim (hero accent on every piece!)
  const brushedGold = new THREE.MeshStandardMaterial({
    color: 0xddb989,
    roughness: 0.22,
    metalness: 0.9,
  });

  // 5. Smoked Amber Glass Globe Lamp Shade + Warm Inner Core
  const amberGlass = new THREE.MeshPhysicalMaterial({
    color: 0xd9a76a,
    roughness: 0.08,
    metalness: 0.08,
    transmission: 0.72,
    transparent: true,
    opacity: 0.78,
    ior: 1.5,
  });
  const warmBulb = new THREE.MeshBasicMaterial({ color: 0xfff3d4 });

  // 6. Silvered Luxury Mirror Glass (with subtle gradient studio reflection texture)
  const mirC = makeCanvas(512, 512);
  {
    const ctx = mirC.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 512, 512);
    g.addColorStop(0.0, '#c8c3ba');
    g.addColorStop(0.32, '#f5f2ec');
    g.addColorStop(0.55, '#d7d1c6');
    g.addColorStop(0.78, '#fbfaf7');
    g.addColorStop(1.0, '#beb8ae');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
    // Subtle vertical architectural reflection bars
    for (let x = 40; x < 480; x += 64) {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(x, 0, 18, 512);
    }
  }
  const mirrorGlass = new THREE.MeshStandardMaterial({
    map: toTex(mirC, 1, 1, true),
    roughness: 0.04,
    metalness: 0.94,
  });

  // 7. Ceramic Vase & Botanical Floral Sprigs
  const ceramicTaupe = new THREE.MeshStandardMaterial({ color: 0xc8bba8, roughness: 0.28, metalness: 0.06 });
  const stemDark = new THREE.MeshStandardMaterial({ color: 0x4b4236, roughness: 0.88 });
  const petalCream = new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.75 });
  const leafSage = new THREE.MeshStandardMaterial({ color: 0x737d62, roughness: 0.82 });

  const all = {
    walnut,
    creamLeather,
    beddingLinen,
    ribbedThrow,
    brushedGold,
    amberGlass,
    warmBulb,
    mirrorGlass,
    ceramicTaupe,
    stemDark,
    petalCream,
    leafSage,
  };
  for(const [name,m] of Object.entries(all)) m.name=name;
  return all;
}
