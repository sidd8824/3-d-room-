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

export function createFurnitureMaterials() {
  // 1. Rich Italian Figured Walnut Wood (deep satin brown with flowing dark grain)
  const wCol = makeCanvas(1024, 1024);
  const wBmp = makeCanvas(1024, 1024);
  {
    const ctx = wCol.getContext('2d');
    const bctx = wBmp.getContext('2d');
    const r = mulberry32(7331);
    const baseG = ctx.createLinearGradient(0, 0, 1024, 1024);
    baseG.addColorStop(0, '#5a3a26');
    baseG.addColorStop(0.5, '#68442d');
    baseG.addColorStop(1, '#4d3120');
    ctx.fillStyle = baseG;
    ctx.fillRect(0, 0, 1024, 1024);
    bctx.fillStyle = '#888888';
    bctx.fillRect(0, 0, 1024, 1024);

    for (let i = 0; i < 180; i++) {
      const y = (i / 180) * 1024;
      const amp = 12 + r() * 28;
      const dark = r() > 0.35;
      ctx.strokeStyle = dark
        ? `rgba(28, 15, 8, ${0.12 + r() * 0.24})`
        : `rgba(155, 110, 72, ${0.08 + r() * 0.14})`;
      ctx.lineWidth = 1.2 + r() * 4.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(320, y + amp, 700, y - amp, 1024, y + (r() - 0.5) * 12);
      ctx.stroke();

      bctx.strokeStyle = dark ? 'rgba(60,60,60,0.3)' : 'rgba(180,180,180,0.22)';
      bctx.lineWidth = 1.5;
      bctx.beginPath();
      bctx.moveTo(0, y);
      bctx.bezierCurveTo(320, y + amp, 700, y - amp, 1024, y);
      bctx.stroke();
    }
  }
  const walnut = new THREE.MeshStandardMaterial({
    map: toTex(wCol, 1.4, 1.4, true),
    bumpMap: toTex(wBmp, 1.4, 1.4, false),
    bumpScale: 0.012,
    roughness: 0.34,
    metalness: 0.06,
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
    map: toTex(lCol, 3, 3, true),
    bumpMap: toTex(lBmp, 3, 3, false),
    bumpScale: 0.008,
    roughness: 0.56,
    metalness: 0.03,
  });

  // 3. Soft Champagne Linen Bedding & Taupe Ribbed Throw
  const linCol = makeCanvas(512, 512);
  {
    const ctx = linCol.getContext('2d');
    ctx.fillStyle = '#ede5d9';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 512; i += 4) {
      ctx.fillStyle = i % 8 === 0 ? 'rgba(130,112,92,0.09)' : 'rgba(255,252,248,0.08)';
      ctx.fillRect(0, i, 512, 2);
      ctx.fillRect(i, 0, 2, 512);
    }
  }
  const beddingLinen = new THREE.MeshStandardMaterial({
    map: toTex(linCol, 5, 5, true),
    bumpMap: toTex(linCol, 5, 5, false),
    bumpScale: 0.01,
    roughness: 0.88,
  });

  const throwCol = makeCanvas(512, 512);
  {
    const ctx = throwCol.getContext('2d');
    ctx.fillStyle = '#cfc0ac';
    ctx.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 8) {
      ctx.fillStyle = 'rgba(92,76,60,0.16)';
      ctx.fillRect(x, 0, 3, 512);
      ctx.fillStyle = 'rgba(255,250,242,0.14)';
      ctx.fillRect(x + 3, 0, 2, 512);
    }
  }
  const ribbedThrow = new THREE.MeshStandardMaterial({
    map: toTex(throwCol, 4, 4, true),
    bumpMap: toTex(throwCol, 4, 4, false),
    bumpScale: 0.018,
    roughness: 0.92,
  });

  // 4. Brushed Champagne Gold Metallic Ribbon Trim (hero accent on every piece!)
  const brushedGold = new THREE.MeshStandardMaterial({
    color: 0xd9bb7c,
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

  return {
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
}
