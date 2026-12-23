import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTex(canvas, rx = 1, ry = 1, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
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

export function createSuiteMaterials() {
  // 1. Italian Calacatta Gold / Botticino Luxury Marble (Bedroom, Dress & Bath)
  function createMarbleTex(baseHex, veinA, veinB, seed, rx = 2, ry = 2, tiles = 2) {
    const c = makeCanvas(1024, 1024);
    const ctx = c.getContext('2d');
    const r = mulberry32(seed);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 1024, 1024);

    // Soft cloudy mineral variations
    for (let i = 0; i < 42; i++) {
      const gx = r() * 1024;
      const gy = r() * 1024;
      const rad = 110 + r() * 210;
      const g = ctx.createRadialGradient(gx, gy, 10, gx, gy, rad);
      g.addColorStop(0, veinB);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 1024, 1024);
    }

    // Organic flowing marble veins
    for (let v = 0; v < 26; v++) {
      let vx = r() * 1024;
      let vy = r() * 1024;
      const angle = 0.55 + (r() - 0.5) * 0.45;
      ctx.strokeStyle = v % 3 === 0 ? veinA : veinB;
      ctx.lineWidth = 0.8 + r() * 2.8;
      ctx.beginPath();
      ctx.moveTo(vx, vy);
      for (let s = 0; s < 16; s++) {
        vx += Math.cos(angle + (r() - 0.5) * 0.8) * 65;
        vy += Math.sin(angle + (r() - 0.5) * 0.8) * 65;
        ctx.lineTo(vx, vy);
      }
      ctx.stroke();
    }

    // Subtle book-matched large-format slab grout lines
    if (tiles > 1) {
      ctx.strokeStyle = 'rgba(155,142,126,0.22)';
      ctx.lineWidth = 2;
      const step = 1024 / tiles;
      for (let i = 1; i < tiles; i++) {
        ctx.beginPath(); ctx.moveTo(i * step, 0); ctx.lineTo(i * step, 1024); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i * step); ctx.lineTo(1024, i * step); ctx.stroke();
      }
    }
    return finalizeTex(c, rx, ry, true);
  }

  const calacattaFloorTex = createMarbleTex('#eee7dc', 'rgba(154,124,78,0.46)', 'rgba(182,168,148,0.22)', 101, 2.5, 3.0, 2);
  const bathMarbleWallTex = createMarbleTex('#f0eae0', 'rgba(148,120,82,0.44)', 'rgba(195,180,160,0.2)', 202, 2.0, 1.5, 2);
  const honeyOnyxTex = createMarbleTex('#f2dfc0', 'rgba(204,142,58,0.52)', 'rgba(235,196,125,0.32)', 303, 1.0, 1.0, 1);

  // 2. Warm Herringbone Oak / Walnut Parquet Floor (Master Bedroom)
  const woodFloorC = makeCanvas(1024, 1024);
  const woodFloorB = makeCanvas(1024, 1024);
  {
    const ctx = woodFloorC.getContext('2d');
    const bctx = woodFloorB.getContext('2d');
    const r = mulberry32(412);
    ctx.fillStyle = '#c8aa86';
    ctx.fillRect(0, 0, 1024, 1024);
    bctx.fillStyle = '#a0a0a0';
    bctx.fillRect(0, 0, 1024, 1024);
    const rows = 14;
    const ph = 1024 / rows;
    for (let i = 0; i < rows; i++) {
      const y = i * ph;
      const v = (r() - 0.5) * 20;
      ctx.fillStyle = `rgb(${(194 + v) | 0}, ${(164 + v * 0.85) | 0}, ${(128 + v * 0.72) | 0})`;
      ctx.fillRect(0, y, 1024, ph);
      for (let g = 0; g < 20; g++) {
        const gy = y + r() * ph;
        ctx.strokeStyle = r() > 0.5 ? 'rgba(92,66,40,0.12)' : 'rgba(255,248,236,0.1)';
        ctx.lineWidth = 1 + r() * 1.5;
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(1024, gy + (r() - 0.5) * 4); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(78,56,36,0.38)';
      ctx.fillRect(0, y, 1024, 2);
      bctx.fillStyle = '#383838';
      bctx.fillRect(0, y, 1024, 2);
      const sx = ((i * 293 + 140) % 860) + 80;
      ctx.fillRect(sx, y, 2, ph);
      bctx.fillRect(sx, y, 2, ph);
    }
  }
  const warmOakFloorTex = finalizeTex(woodFloorC, 2.5, 3.2, true);
  const warmOakFloorBump = finalizeTex(woodFloorB, 2.5, 3.2, false);

  // 3. Fluted Architectural Champagne-Beige Wall Panels
  const fluteC = makeCanvas(512, 512);
  const fluteB = makeCanvas(512, 512);
  {
    const ctx = fluteC.getContext('2d');
    const bctx = fluteB.getContext('2d');
    const slats = 16;
    const sw = 512 / slats;
    for (let i = 0; i < slats; i++) {
      const g = ctx.createLinearGradient(i * sw, 0, (i + 1) * sw, 0);
      g.addColorStop(0.0, '#cfc2b0');
      g.addColorStop(0.25, '#e8dfd2');
      g.addColorStop(0.75, '#e2d7c8');
      g.addColorStop(1.0, '#b9aa96');
      ctx.fillStyle = g;
      ctx.fillRect(i * sw, 0, sw, 512);

      const bg = bctx.createLinearGradient(i * sw, 0, (i + 1) * sw, 0);
      bg.addColorStop(0.0, '#303030');
      bg.addColorStop(0.5, '#f0f0f0');
      bg.addColorStop(1.0, '#303030');
      bctx.fillStyle = bg;
      bctx.fillRect(i * sw, 0, sw, 512);
    }
  }
  const flutedChampagneTex = finalizeTex(fluteC, 2.5, 1, true);
  const flutedChampagneBump = finalizeTex(fluteB, 2.5, 1, false);

  // 4. Sculpted Lotus Heritage Relief Feature Wall (for Heritage Ivory theme!)
  const lotusC = makeCanvas(1024, 768);
  const lotusB = makeCanvas(1024, 768);
  {
    const ctx = lotusC.getContext('2d');
    const bctx = lotusB.getContext('2d');
    ctx.fillStyle = '#efe7da';
    ctx.fillRect(0, 0, 1024, 768);
    bctx.fillStyle = '#707070';
    bctx.fillRect(0, 0, 1024, 768);

    // Subtle Mughal scalloped arch border
    ctx.strokeStyle = 'rgba(176,144,96,0.45)';
    ctx.lineWidth = 8;
    ctx.strokeRect(42, 42, 940, 684);
    bctx.strokeStyle = '#d0d0d0';
    bctx.lineWidth = 10;
    bctx.strokeRect(42, 42, 940, 684);

    // Sculpted radiating lotus petals
    const cx = 512;
    const cy = 430;
    for (let ring = 0; ring < 3; ring++) {
      const petals = ring === 0 ? 9 : ring === 1 ? 7 : 5;
      const rad = 240 - ring * 55;
      for (let p = 0; p < petals; p++) {
        const a = -Math.PI + ((p + 0.5) / petals) * Math.PI;
        ctx.save();
        bctx.save();
        ctx.translate(cx, cy);
        bctx.translate(cx, cy);
        ctx.rotate(a + Math.PI * 0.5);
        bctx.rotate(a + Math.PI * 0.5);

        const pg = ctx.createLinearGradient(-45, -rad, 45, 0);
        pg.addColorStop(0, '#f8f3ea');
        pg.addColorStop(0.55, '#e5d8c3');
        pg.addColorStop(1, '#cfc0a8');
        ctx.fillStyle = pg;
        ctx.strokeStyle = 'rgba(148,124,94,0.42)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(-55, -rad * 0.55, 0, -rad);
        ctx.quadraticCurveTo(55, -rad * 0.55, 0, 0);
        ctx.fill();
        ctx.stroke();

        bctx.fillStyle = ring === 2 ? '#ffffff' : ring === 1 ? '#d8d8d8' : '#b2b2b2';
        bctx.beginPath();
        bctx.moveTo(0, 0);
        bctx.quadraticCurveTo(-55, -rad * 0.55, 0, -rad);
        bctx.quadraticCurveTo(55, -rad * 0.55, 0, 0);
        bctx.fill();
        ctx.restore();
        bctx.restore();
      }
    }
  }
  const lotusReliefTex = finalizeTex(lotusC, 1, 1, true);
  const lotusReliefBump = finalizeTex(lotusB, 1, 1, false);

  // 5. French Versailles Boiserie Wall Moulding Panel Texture
  const boisC = makeCanvas(1024, 768);
  const boisB = makeCanvas(1024, 768);
  {
    const ctx = boisC.getContext('2d');
    const bctx = boisB.getContext('2d');
    ctx.fillStyle = '#f5f1ea';
    ctx.fillRect(0, 0, 1024, 768);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, 1024, 768);
    const frames = [
      [48, 56, 260, 640],
      [340, 56, 344, 640],
      [716, 56, 260, 640],
    ];
    for (const [fx, fy, fw, fh] of frames) {
      ctx.strokeStyle = '#d2b47c';
      ctx.lineWidth = 6;
      ctx.strokeRect(fx, fy, fw, fh);
      ctx.strokeStyle = 'rgba(180,164,142,0.55)';
      ctx.lineWidth = 3;
      ctx.strokeRect(fx + 14, fy + 14, fw - 28, fh - 28);
      bctx.strokeStyle = '#f5f5f5';
      bctx.lineWidth = 10;
      bctx.strokeRect(fx, fy, fw, fh);
      bctx.strokeRect(fx + 14, fy + 14, fw - 28, fh - 28);
    }
  }
  const versaillesBoiserieTex = finalizeTex(boisC, 1, 1, true);
  const versaillesBoiserieBump = finalizeTex(boisB, 1, 1, false);

  // 6. Luxury Champagne Silk-Wool Area Rug
  const rugC = makeCanvas(1024, 1024);
  {
    const ctx = rugC.getContext('2d');
    const r = mulberry32(606);
    ctx.fillStyle = '#e7dfd3';
    ctx.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 36; i++) {
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(182,158,122,0.22)' : 'rgba(255,252,246,0.32)';
      ctx.lineWidth = 6 + r() * 14;
      ctx.beginPath();
      const y = r() * 1024;
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(320, y + (r() - 0.5) * 180, 680, y + (r() - 0.5) * 180, 1024, y + (r() - 0.5) * 120);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(176,146,98,0.42)';
    ctx.lineWidth = 14;
    ctx.strokeRect(28, 28, 968, 968);
    for (let i = 0; i < 22000; i++) {
      ctx.fillStyle = r() > 0.5 ? 'rgba(255,250,242,0.08)' : 'rgba(110,94,76,0.06)';
      ctx.fillRect(r() * 1024, r() * 1024, 3, 2);
    }
  }
  const luxuryRug = new THREE.MeshStandardMaterial({
    map: finalizeTex(rugC, 1, 1, true),
    roughness: 0.94,
  });

  // 7. Starry Night Galaxy Recessed Ceiling Texture (optional live ceiling preset!)
  const starC = makeCanvas(1024, 1024);
  {
    const ctx = starC.getContext('2d');
    const r = mulberry32(707);
    const g = ctx.createRadialGradient(512, 512, 20, 512, 512, 540);
    g.addColorStop(0, '#2a223a');
    g.addColorStop(0.35, '#121524');
    g.addColorStop(1, '#070910');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1024, 1024);
    // Subtle spiral galaxy swirl
    for (let arm = 0; arm < 2; arm++) {
      for (let i = 0; i < 240; i++) {
        const t = i / 240;
        const a = arm * Math.PI + t * Math.PI * 3.4;
        const rad = t * 320;
        const sx = 512 + Math.cos(a) * rad + (r() - 0.5) * 38;
        const sy = 512 + Math.sin(a) * rad + (r() - 0.5) * 38;
        ctx.fillStyle = `rgba(255, 224, 170, ${(1 - t * 0.7) * (0.25 + r() * 0.7)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, 0.8 + r() * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (let s = 0; s < 500; s++) {
      ctx.fillStyle = `rgba(255,250,240,${0.25 + r() * 0.75})`;
      ctx.beginPath();
      ctx.arc(r() * 1024, r() * 1024, 0.6 + r() * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const starryCeilingMat = new THREE.MeshBasicMaterial({ map: finalizeTex(starC, 1, 1, true) });

  // 8. Woven Linen, Velvet & Wardrobe Fluted Glass
  function createWovenMat(baseHex, lineRgba, scale = 5, roughness = 0.9) {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 256; i += 4) {
      ctx.fillStyle = i % 8 === 0 ? lineRgba : 'rgba(255,255,255,0.05)';
      ctx.fillRect(0, i, 256, 2);
      ctx.fillRect(i, 0, 2, 256);
    }
    return new THREE.MeshStandardMaterial({
      map: finalizeTex(c, scale, scale, true),
      bumpMap: finalizeTex(c, scale, scale, false),
      bumpScale: 0.012,
      roughness,
    });
  }

  // 9. Baked-Style Corner AO Strip
  const aoC = makeCanvas(64, 128);
  {
    const ctx = aoC.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0.0, 'rgba(32, 24, 16, 0.34)');
    g.addColorStop(0.38, 'rgba(32, 24, 16, 0.12)');
    g.addColorStop(1.0, 'rgba(32, 24, 16, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 128);
  }
  const aoStripMat = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(aoC),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // 10. Animated Luxury TV Ambient Art Canvas
  const tvCanvas = makeCanvas(512, 288);
  const tvTex = new THREE.CanvasTexture(tvCanvas);
  tvTex.colorSpace = THREE.SRGBColorSpace;
  function updateTV(t) {
    const ctx = tvCanvas.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 512, 288);
    g.addColorStop(0, '#f3e9d8');
    g.addColorStop(0.5, '#dcc6a4');
    g.addColorStop(1, '#c5a474');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 288);
    // Flowing golden fluid art ribbons
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      for (let x = 0; x <= 512; x += 16) {
        const y = 70 + i * 32 + Math.sin(x * 0.012 + t * 0.6 + i * 1.1) * 24;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,250,240,0.48)' : 'rgba(164,124,62,0.34)';
      ctx.lineWidth = 14;
      ctx.stroke();
    }
    tvTex.needsUpdate = true;
  }
  updateTV(0);

  // 11. Bright Garden View Backdrop Texture (outside North & East windows)
  const gardenC = makeCanvas(1024, 512);
  {
    const ctx = gardenC.getContext('2d');
    const r = mulberry32(909);
    const sky = ctx.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0, '#7ab8eb');
    sky.addColorStop(0.52, '#d8ecfb');
    sky.addColorStop(0.62, '#a7c798');
    sky.addColorStop(1, '#6a8f5e');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 1024, 512);
    // Soft sunlit garden foliage silhouettes
    for (let i = 0; i < 45; i++) {
      const fx = r() * 1024;
      const fy = 260 + r() * 160;
      const rad = 28 + r() * 68;
      ctx.fillStyle = r() > 0.4 ? 'rgba(92, 134, 78, 0.72)' : 'rgba(132, 170, 104, 0.65)';
      ctx.beginPath();
      ctx.arc(fx, fy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const gardenMat = new THREE.MeshBasicMaterial({ map: finalizeTex(gardenC, 1, 1, true), side: THREE.DoubleSide });

  // Live themeable core materials
  const bedroomFloorMat = new THREE.MeshStandardMaterial({
    map: warmOakFloorTex,
    bumpMap: warmOakFloorBump,
    bumpScale: 0.012,
    roughness: 0.38,
    metalness: 0.04,
  });
  const marbleFloorMat = new THREE.MeshStandardMaterial({
    map: calacattaFloorTex,
    roughness: 0.22,
    metalness: 0.06,
  });
  const wallPlasterMat = new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.84, metalness: 0.02 });
  const featureWallMat = new THREE.MeshStandardMaterial({
    map: flutedChampagneTex,
    bumpMap: flutedChampagneBump,
    bumpScale: 0.024,
    roughness: 0.56,
    metalness: 0.06,
  });
  const ceilingPlasterMat = new THREE.MeshStandardMaterial({ color: 0xfaf7f2, roughness: 0.88 });
  const accentVelvetMat = createWovenMat('#b89b78', 'rgba(72,54,36,0.14)', 5, 0.88);
  const bedLinenMat = createWovenMat('#f5f1ea', 'rgba(140,128,112,0.1)', 6, 0.9);
  const wardrobeWoodMat = new THREE.MeshStandardMaterial({ color: 0xdccbb5, roughness: 0.48, metalness: 0.06 });
  const brushedBrassMat = new THREE.MeshStandardMaterial({ color: 0xd4b270, roughness: 0.24, metalness: 0.88 });
  const chromeFixtureMat = new THREE.MeshStandardMaterial({ color: 0xdbe2e8, roughness: 0.16, metalness: 0.92 });
  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: 0xfffbf0,
    roughness: 0.06,
    metalness: 0.1,
    transmission: 0.85,
    transparent: true,
    opacity: 0.82,
    ior: 1.6,
  });
  const showerGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6f4ff,
    roughness: 0.06,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const tintedWardrobeGlass = new THREE.MeshPhysicalMaterial({
    color: 0x7d6c5a,
    roughness: 0.12,
    metalness: 0.12,
    transparent: true,
    opacity: 0.42,
  });
  const mirrorMat = new THREE.MeshStandardMaterial({ color: 0xe2e8ee, roughness: 0.03, metalness: 0.97 });
  const ceramicWhite = new THREE.MeshStandardMaterial({ color: 0xfafaf8, roughness: 0.14, metalness: 0.04 });
  const bathWallMat = new THREE.MeshStandardMaterial({ map: bathMarbleWallTex, roughness: 0.26, metalness: 0.05 });
  const warmCoveGlow = new THREE.MeshBasicMaterial({ color: 0xfff0d0 });
  const darkBronzeFrame = new THREE.MeshStandardMaterial({ color: 0x3b3129, roughness: 0.36, metalness: 0.72 });
  const sheerCurtainMat = new THREE.MeshStandardMaterial({
    color: 0xf8f4ec,
    roughness: 0.92,
    transparent: true,
    opacity: 0.68,
    side: THREE.DoubleSide,
  });
  const drapeCurtainMat = createWovenMat('#cabba8', 'rgba(85,72,56,0.14)', 4, 0.92);

  // Theme Presets (4 bright, ultra-luxury Villa 512 directions!)
  const themeTextures = {
    champagne: {
      wallHex: 0xf4efe6,
      featureMap: flutedChampagneTex,
      featureBump: flutedChampagneBump,
      featureEmissive: 0x000000,
      featureEmissiveInt: 0,
      floorMap: warmOakFloorTex,
      accentHex: 0xb89b78,
      wardrobeHex: 0xdccbb5,
      brassHex: 0xd4b270,
    },
    heritage: {
      wallHex: 0xf3eadc,
      featureMap: lotusReliefTex,
      featureBump: lotusReliefBump,
      featureEmissive: 0x000000,
      featureEmissiveInt: 0,
      floorMap: warmOakFloorTex,
      accentHex: 0x7d2934, // Royal Burgundy velvet accent!
      wardrobeHex: 0x9b7454, // Warm heritage teakwood!
      brassHex: 0xc99c52, // Antique brass!
    },
    versailles: {
      wallHex: 0xf8f5ef,
      featureMap: versaillesBoiserieTex,
      featureBump: versaillesBoiserieBump,
      featureEmissive: 0x000000,
      featureEmissiveInt: 0,
      floorMap: calacattaFloorTex, // Full Calacatta Gold marble palace floor!
      accentHex: 0xcfb998, // Champagne pearl silk!
      wardrobeHex: 0xefeae0, // Ivory gilded cabinetry!
      brassHex: 0xe3bf68, // 24k Gold leaf!
    },
    onyx: {
      wallHex: 0xf6f0e4,
      featureMap: honeyOnyxTex,
      featureBump: null,
      featureEmissive: 0xd99b43, // Warm luminous backlit honey-onyx glow!
      featureEmissiveInt: 0.28,
      floorMap: calacattaFloorTex,
      accentHex: 0xbfa074,
      wardrobeHex: 0xd8c3a5,
      brassHex: 0xdcb464,
    },
  };

  function applyTheme(key) {
    const t = themeTextures[key];
    if (!t) return;
    wallPlasterMat.color.setHex(t.wallHex);
    featureWallMat.map = t.featureMap;
    featureWallMat.bumpMap = t.featureBump;
    featureWallMat.bumpScale = t.featureBump ? 0.028 : 0;
    featureWallMat.emissive.setHex(t.featureEmissive);
    featureWallMat.emissiveIntensity = t.featureEmissiveInt;
    featureWallMat.needsUpdate = true;

    bedroomFloorMat.map = t.floorMap;
    bedroomFloorMat.roughness = t.floorMap === calacattaFloorTex ? 0.22 : 0.38;
    bedroomFloorMat.needsUpdate = true;

    accentVelvetMat.color.setHex(t.accentHex);
    wardrobeWoodMat.color.setHex(t.wardrobeHex);
    brushedBrassMat.color.setHex(t.brassHex);
  }

  return {
    bedroomFloorMat,
    marbleFloorMat,
    wallPlasterMat,
    featureWallMat,
    ceilingPlasterMat,
    accentVelvetMat,
    bedLinenMat,
    wardrobeWoodMat,
    brushedBrassMat,
    chromeFixtureMat,
    crystalMat,
    showerGlassMat,
    tintedWardrobeGlass,
    mirrorMat,
    ceramicWhite,
    bathWallMat,
    warmCoveGlow,
    darkBronzeFrame,
    sheerCurtainMat,
    drapeCurtainMat,
    luxuryRug,
    starryCeilingMat,
    aoStripMat,
    gardenMat,
    tvMat: new THREE.MeshBasicMaterial({ map: tvTex }),
    updateTV,
    applyTheme,
  };
}
