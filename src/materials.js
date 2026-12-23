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

// Smooth value noise for organic backlit Onyx Wave veining
function createNoise2D(seed) {
  const r = mulberry32(seed);
  const size = 64;
  const grid = new Float32Array(size * size);
  for (let i = 0; i < grid.length; i++) grid[i] = r();
  const sample = (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const x0 = ((xi % size) + size) % size;
    const x1 = (x0 + 1) % size;
    const y0 = ((yi % size) + size) % size;
    const y1 = (y0 + 1) % size;
    const n00 = grid[y0 * size + x0];
    const n10 = grid[y0 * size + x1];
    const n01 = grid[y1 * size + x0];
    const n11 = grid[y1 * size + x1];
    return (n00 * (1 - u) + n10 * u) * (1 - v) + (n01 * (1 - u) + n11 * u) * v;
  };
  return (x, y) =>
    sample(x, y) * 0.55 +
    sample(x * 2.07 + 13.1, y * 2.07 + 7.4) * 0.28 +
    sample(x * 4.19 + 29.7, y * 4.19 + 19.3) * 0.17;
}

export function createSuiteMaterials() {
  // =========================================================================
  // 1. HERO BACKLIT "ONYX WAVE" FEATURE WALL (Diffuse + Emissive + Bump + Roughness)
  // Diagonal sweeping translucent amber-honey onyx bands with luminous golden wave veins
  // =========================================================================
  function createOnyxWaveMaps() {
    const W = 1024;
    const H = 1024;
    const diffC = makeCanvas(W, H);
    const emisC = makeCanvas(W, H);
    const bumpC = makeCanvas(W, H);

    const dCtx = diffC.getContext('2d');
    const eCtx = emisC.getContext('2d');
    const bCtx = bumpC.getContext('2d');

    const dImg = dCtx.createImageData(W, H);
    const eImg = eCtx.createImageData(W, H);
    const bImg = bCtx.createImageData(W, H);

    const noiseA = createNoise2D(512);
    const noiseB = createNoise2D(824);

    // Sweeping wave curves running diagonally from upper-left to lower-right
    // matching "Villa 512 / Master bedroom concepts — A Onyx wave"
    const waves = [
      { offset: -0.26, amp1: 0.085, amp2: 0.032, freq1: 2.35, phase: 0.4, width: 0.024, power: 1.0 },
      { offset: -0.04, amp1: 0.105, amp2: 0.038, freq1: 2.15, phase: 1.15, width: 0.028, power: 1.18 },
      { offset: 0.18, amp1: 0.095, amp2: 0.035, freq1: 2.45, phase: 1.9, width: 0.024, power: 0.92 },
      { offset: 0.42, amp1: 0.075, amp2: 0.028, freq1: 2.6, phase: 2.5, width: 0.02, power: 0.72 },
    ];

    for (let y = 0; y < H; y++) {
      const v = y / H; // 0 = top, 1 = bottom
      for (let x = 0; x < W; x++) {
        const u = x / W; // 0 = left (North), 1 = right (South)
        const idx = (y * W + x) * 4;

        // Organic mineral turbulence
        const n1 = noiseA(u * 5.2, v * 4.4);
        const n2 = noiseB(u * 11.5 + n1 * 1.4, v * 10.5 - n1 * 1.1);
        const fine = noiseA(u * 26.0 + n2 * 0.8, v * 24.0);

        // Diagonal coordinate sweeping from upper-left (0,0) toward lower-right (1,1)
        const diag = (v - 0.12) - u * 0.72 + (n1 - 0.5) * 0.16 + (n2 - 0.5) * 0.045;

        // Layered mineral strata bands
        const strata = Math.sin(diag * 21.0 + n1 * 4.2 + n2 * 1.8) * 0.5 + 0.5;
        const softBand = Math.sin(diag * 9.5 + n1 * 2.5) * 0.5 + 0.5;

        // Compute luminous backlit wave fissures & soft translucent halos
        let glowCore = 0;
        let glowHalo = 0;
        let ridgeBump = 0;
        for (let w = 0; w < waves.length; w++) {
          const wv = waves[w];
          const curve =
            wv.offset +
            Math.sin(u * Math.PI * wv.freq1 + wv.phase) * wv.amp1 +
            Math.cos(u * Math.PI * (wv.freq1 * 2.1) - wv.phase * 0.7) * wv.amp2 +
            (n1 - 0.5) * 0.08 +
            (n2 - 0.5) * 0.025;
          const dist = Math.abs((v - 0.52) - (u - 0.45) * 0.78 - curve);
          const core = Math.exp(-(dist * dist) / (wv.width * wv.width * 0.34)) * wv.power;
          const halo = Math.exp(-(dist * dist) / (wv.width * wv.width * 5.8)) * wv.power;
          glowCore = Math.max(glowCore, core);
          glowHalo = Math.max(glowHalo, halo);
          // Slight sculpted stone terrace ridge beside each wave
          const signed = (v - 0.52) - (u - 0.45) * 0.78 - curve;
          ridgeBump += Math.tanh(signed * 28.0) * 0.18;
        }

        // Subtle warm backlighting gradient (slightly brighter toward center & edges behind stone)
        const centerBacklight = 0.48 + 0.52 * Math.exp(-((u - 0.5) * (u - 0.5) * 1.9 + (v - 0.45) * (v - 0.45) * 1.5));
        const translucent = Math.min(1.0, glowHalo * 0.72 + softBand * 0.22 * centerBacklight + (1 - strata) * 0.12);

        // Rich honey-amber / cream-quartz / deep-caramel stone palette
        // Base stone blends warm cream-ivory (#ebd7bc), honey caramel (#c48445), deep umber vein (#7d451e)
        let r = 136 + softBand * 56 + strata * 34 + (fine - 0.5) * 18;
        let g = 86 + softBand * 48 + strata * 32 + (fine - 0.5) * 14;
        let b = 46 + softBand * 34 + strata * 28 + (fine - 0.5) * 10;

        // Add cream alabaster clouds
        const cloud = Math.pow(Math.max(0, n1 * 0.7 + n2 * 0.3 - 0.42) / 0.58, 1.5);
        r = r * (1 - cloud * 0.45) + 244 * (cloud * 0.45);
        g = g * (1 - cloud * 0.45) + 225 * (cloud * 0.45);
        b = b * (1 - cloud * 0.45) + 196 * (cloud * 0.45);

        // Warm backlit amber wash around the luminous waves
        r = Math.min(255, r + glowHalo * 88 + glowCore * 115);
        g = Math.min(255, g + glowHalo * 52 + glowCore * 108);
        b = Math.min(255, b + glowHalo * 12 + glowCore * 76);

        // Subtle dark amber mineral cracks in thick areas
        const darkVein = Math.pow(Math.max(0, 1 - Math.abs(Math.sin(diag * 16 + n2 * 5.2)) * 8), 2) * (1 - glowCore);
        r *= 1 - darkVein * 0.28;
        g *= 1 - darkVein * 0.32;
        b *= 1 - darkVein * 0.35;

        dImg.data[idx] = Math.max(0, Math.min(255, r));
        dImg.data[idx + 1] = Math.max(0, Math.min(255, g));
        dImg.data[idx + 2] = Math.max(0, Math.min(255, b));
        dImg.data[idx + 3] = 255;

        // Emissive map: glowing golden-amber veins + soft warm translucent honey-stone bleed
        const eR = Math.min(255, translucent * 110 + glowHalo * 125 + glowCore * 255);
        const eG = Math.min(255, translucent * 62 + glowHalo * 78 + glowCore * 218);
        const eB = Math.min(255, translucent * 18 + glowHalo * 24 + glowCore * 124);
        eImg.data[idx] = eR;
        eImg.data[idx + 1] = eG;
        eImg.data[idx + 2] = eB;
        eImg.data[idx + 3] = 255;

        // Bump map: terraced organic stone wave contours + subtle mineral grain
        const bv = Math.max(0, Math.min(255, 128 + ridgeBump * 55 + strata * 22 + (fine - 0.5) * 14 - glowCore * 42));
        bImg.data[idx] = bv;
        bImg.data[idx + 1] = bv;
        bImg.data[idx + 2] = bv;
        bImg.data[idx + 3] = 255;
      }
    }

    dCtx.putImageData(dImg, 0, 0);
    eCtx.putImageData(eImg, 0, 0);
    bCtx.putImageData(bImg, 0, 0);

    const diffTex = new THREE.CanvasTexture(diffC);
    diffTex.colorSpace = THREE.SRGBColorSpace;
    diffTex.anisotropy = 8;

    const emisTex = new THREE.CanvasTexture(emisC);
    emisTex.colorSpace = THREE.SRGBColorSpace;
    emisTex.anisotropy = 8;

    const bumpTex = new THREE.CanvasTexture(bumpC);
    bumpTex.anisotropy = 8;

    return { diffTex, emisTex, bumpTex };
  }

  const onyxWaveMaps = createOnyxWaveMaps();

  const onyxWaveMat = new THREE.MeshPhysicalMaterial({
    map: onyxWaveMaps.diffTex,
    emissive: new THREE.Color(0xffb554),
    emissiveMap: onyxWaveMaps.emisTex,
    emissiveIntensity: 0.92,
    bumpMap: onyxWaveMaps.bumpTex,
    bumpScale: 0.016,
    roughness: 0.22,
    metalness: 0.04,
    clearcoat: 0.58,
    clearcoatRoughness: 0.16,
  });

  // =========================================================================
  // 2. RICH DARK WALNUT / TEAK WOOD GRAIN (Fluted Panels, Doors, Wardrobes)
  // =========================================================================
  function createWalnutTex(baseR, baseG, baseB, seed, rx = 1, ry = 1) {
    const c = makeCanvas(512, 1024);
    const b = makeCanvas(512, 1024);
    const ctx = c.getContext('2d');
    const bctx = b.getContext('2d');
    const r = mulberry32(seed);
    ctx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
    ctx.fillRect(0, 0, 512, 1024);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, 512, 1024);

    for (let i = 0; i < 180; i++) {
      const x = r() * 512;
      const w = 1.2 + r() * 4.5;
      const dark = r() > 0.38;
      ctx.fillStyle = dark ? `rgba(26,14,6,${0.12 + r() * 0.22})` : `rgba(170,122,74,${0.08 + r() * 0.14})`;
      ctx.fillRect(x, 0, w, 1024);
      bctx.fillStyle = dark ? 'rgba(40,40,40,0.28)' : 'rgba(205,205,205,0.2)';
      bctx.fillRect(x, 0, w, 1024);
    }
    // Subtle cathedral grain arcs
    for (let k = 0; k < 28; k++) {
      const gx = r() * 512;
      ctx.strokeStyle = 'rgba(28,15,6,0.16)';
      ctx.lineWidth = 1.2 + r() * 1.8;
      ctx.beginPath();
      for (let y = 0; y <= 1024; y += 32) {
        const dx = Math.sin(y * 0.008 + k) * 14;
        if (y === 0) ctx.moveTo(gx + dx, y);
        else ctx.lineTo(gx + dx, y);
      }
      ctx.stroke();
    }
    return {
      map: finalizeTex(c, rx, ry, true),
      bump: finalizeTex(b, rx, ry, false),
    };
  }

  const darkWalnut = createWalnutTex(104, 68, 41, 141, 1, 1);
  const mediumWalnut = createWalnutTex(130, 88, 54, 242, 1.5, 1.5);

  const darkWalnutMat = new THREE.MeshStandardMaterial({
    map: darkWalnut.map,
    bumpMap: darkWalnut.bump,
    bumpScale: 0.012,
    roughness: 0.44,
    metalness: 0.05,
  });

  // Ornate Carved Walnut Vertical Relief Border Strip (flanking outer edges of fluted walnut!)
  const carvedC = makeCanvas(256, 1024);
  const carvedB = makeCanvas(256, 1024);
  {
    const ctx = carvedC.getContext('2d');
    const bctx = carvedB.getContext('2d');
    ctx.fillStyle = '#56361f';
    ctx.fillRect(0, 0, 256, 1024);
    bctx.fillStyle = '#484848';
    bctx.fillRect(0, 0, 256, 1024);

    // Outer recessed wood stile frame
    ctx.strokeStyle = '#7c5230';
    ctx.lineWidth = 14;
    ctx.strokeRect(12, 8, 232, 1008);
    bctx.strokeStyle = '#d8d8d8';
    bctx.lineWidth = 16;
    bctx.strokeRect(12, 8, 232, 1008);

    // Repeating carved palace floral/arabesque scroll medallions vertically
    const step = 128;
    for (let row = 0; row < 8; row++) {
      const cy = row * step + step * 0.5;
      const cx = 128;
      // Diamond & floral scroll
      for (const [targetCtx, strokeCol, fillCol, lw] of [
        [ctx, '#8b6039', '#6e4727', 6],
        [bctx, '#f2f2f2', '#bcbcbc', 8],
      ]) {
        targetCtx.strokeStyle = strokeCol;
        targetCtx.fillStyle = fillCol;
        targetCtx.lineWidth = lw;
        targetCtx.beginPath();
        targetCtx.moveTo(cx, cy - 48);
        targetCtx.quadraticCurveTo(cx + 58, cy, cx, cy + 48);
        targetCtx.quadraticCurveTo(cx - 58, cy, cx, cy - 48);
        targetCtx.fill();
        targetCtx.stroke();

        // Petals / acanthus scrolls
        for (let p = 0; p < 8; p++) {
          const a = (p / 8) * Math.PI * 2;
          targetCtx.beginPath();
          targetCtx.ellipse(cx + Math.cos(a) * 26, cy + Math.sin(a) * 26, 14, 7, a, 0, Math.PI * 2);
          targetCtx.stroke();
        }
        targetCtx.beginPath();
        targetCtx.arc(cx, cy, 11, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
      }
    }
  }
  const carvedWalnutMat = new THREE.MeshStandardMaterial({
    map: finalizeTex(carvedC, 1, 1.5, true),
    bumpMap: finalizeTex(carvedB, 1, 1.5, false),
    bumpScale: 0.032,
    roughness: 0.48,
    metalness: 0.06,
  });

  // =========================================================================
  // 3. FLOORS (Warm Oak Parquet [Default] · Walnut Herringbone · Cream Calacatta Marble)
  // =========================================================================
  function createWoodFloorTex(r0, g0, b0, herringbone = false, seed = 412) {
    const c = makeCanvas(1024, 1024);
    const b = makeCanvas(1024, 1024);
    const ctx = c.getContext('2d');
    const bctx = b.getContext('2d');
    const r = mulberry32(seed);
    ctx.fillStyle = `rgb(${r0},${g0},${b0})`;
    ctx.fillRect(0, 0, 1024, 1024);
    bctx.fillStyle = '#a0a0a0';
    bctx.fillRect(0, 0, 1024, 1024);

    if (herringbone) {
      const cols = 8;
      const rows = 16;
      const cw = 1024 / cols;
      const rh = 1024 / rows;
      for (let col = 0; col < cols; col++) {
        for (let row = 0; row < rows; row++) {
          const v = (r() - 0.5) * 22;
          const x = col * cw;
          const y = row * rh;
          ctx.fillStyle = `rgb(${(r0 + v) | 0},${(g0 + v * 0.8) | 0},${(b0 + v * 0.65) | 0})`;
          ctx.beginPath();
          const slope = col % 2 === 0 ? rh * 0.48 : -rh * 0.48;
          ctx.moveTo(x, y);
          ctx.lineTo(x + cw, y + slope);
          ctx.lineTo(x + cw, y + rh + slope);
          ctx.lineTo(x, y + rh);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(42,26,14,0.34)';
          ctx.lineWidth = 2;
          ctx.stroke();
          bctx.strokeStyle = '#383838';
          bctx.lineWidth = 2;
          bctx.beginPath();
          bctx.moveTo(x, y);
          bctx.lineTo(x + cw, y + slope);
          bctx.lineTo(x + cw, y + rh + slope);
          bctx.lineTo(x, y + rh);
          bctx.closePath();
          bctx.stroke();
        }
      }
      return { map: finalizeTex(c, 2.2, 2.8, true), bump: finalizeTex(b, 2.2, 2.8, false) };
    }

    // Wide luxury warm honey-oak planks
    const rows = 12;
    const ph = 1024 / rows;
    for (let i = 0; i < rows; i++) {
      const y = i * ph;
      const v = (r() - 0.5) * 18;
      ctx.fillStyle = `rgb(${(r0 + v) | 0}, ${(g0 + v * 0.84) | 0}, ${(b0 + v * 0.7) | 0})`;
      ctx.fillRect(0, y, 1024, ph);
      for (let g = 0; g < 22; g++) {
        const gy = y + r() * ph;
        ctx.strokeStyle = r() > 0.5 ? 'rgba(72,48,26,0.13)' : 'rgba(255,246,232,0.09)';
        ctx.lineWidth = 1 + r() * 1.4;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(1024, gy + (r() - 0.5) * 3.5);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(58,38,22,0.34)';
      ctx.fillRect(0, y, 1024, 2);
      bctx.fillStyle = '#3c3c3c';
      bctx.fillRect(0, y, 1024, 2);
      const sx = ((i * 317 + 160) % 840) + 90;
      ctx.fillRect(sx, y, 2, ph);
      bctx.fillRect(sx, y, 2, ph);
    }
    return { map: finalizeTex(c, 2.4, 3.0, true), bump: finalizeTex(b, 2.4, 3.0, false) };
  }

  function createMarbleTex(baseHex, veinA, veinB, seed, rx = 2, ry = 2, tiles = 2) {
    const c = makeCanvas(1024, 1024);
    const ctx = c.getContext('2d');
    const r = mulberry32(seed);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 1024, 1024);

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

    for (let v = 0; v < 26; v++) {
      let vx = r() * 1024;
      let vy = r() * 1024;
      const angle = 0.55 + (r() - 0.5) * 0.45;
      ctx.strokeStyle = v % 3 === 0 ? veinA : veinB;
      ctx.lineWidth = 0.9 + r() * 2.6;
      ctx.beginPath();
      ctx.moveTo(vx, vy);
      for (let s = 0; s < 16; s++) {
        vx += Math.cos(angle + (r() - 0.5) * 0.8) * 65;
        vy += Math.sin(angle + (r() - 0.5) * 0.8) * 65;
        ctx.lineTo(vx, vy);
      }
      ctx.stroke();
    }

    if (tiles > 1) {
      ctx.strokeStyle = 'rgba(145,126,104,0.22)';
      ctx.lineWidth = 2;
      const step = 1024 / tiles;
      for (let i = 1; i < tiles; i++) {
        ctx.beginPath(); ctx.moveTo(i * step, 0); ctx.lineTo(i * step, 1024); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i * step); ctx.lineTo(1024, i * step); ctx.stroke();
      }
    }
    return finalizeTex(c, rx, ry, true);
  }

  const warmOakFloor = createWoodFloorTex(178, 144, 106, false, 412);
  const walnutHerringbone = createWoodFloorTex(134, 96, 64, true, 519);
  const calacattaFloorTex = createMarbleTex('#efe7da', 'rgba(162,126,76,0.44)', 'rgba(196,178,154,0.24)', 101, 2.5, 3.0, 2);
  const bathMarbleWallTex = createMarbleTex('#f1e9dc', 'rgba(156,120,76,0.42)', 'rgba(202,184,160,0.22)', 202, 2.0, 1.5, 2);

  // =========================================================================
  // 4. FROSTED ALABASTER-GLASS PENDANT SHADE TEXTURE (Warm mottled vertical glow)
  // =========================================================================
  const pendantGlassC = makeCanvas(256, 512);
  const pendantEmisC = makeCanvas(256, 512);
  {
    const ctx = pendantGlassC.getContext('2d');
    const ectx = pendantEmisC.getContext('2d');
    const r = mulberry32(991);

    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0.0, '#d8b482');
    g.addColorStop(0.18, '#f5dfb4');
    g.addColorStop(0.5, '#fff4dc');
    g.addColorStop(0.82, '#f5dfb4');
    g.addColorStop(1.0, '#d4ae78');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 512);

    const eg = ectx.createLinearGradient(0, 0, 0, 512);
    eg.addColorStop(0.0, '#784e22');
    eg.addColorStop(0.2, '#e6b164');
    eg.addColorStop(0.5, '#fff1cf');
    eg.addColorStop(0.8, '#e6b164');
    eg.addColorStop(1.0, '#6e461d');
    ectx.fillStyle = eg;
    ectx.fillRect(0, 0, 256, 512);

    // Subtle frosted crystal sparkle mottling
    for (let i = 0; i < 420; i++) {
      const px = r() * 256;
      const py = r() * 512;
      const rad = 2 + r() * 9;
      ctx.fillStyle = r() > 0.5 ? 'rgba(255,252,244,0.22)' : 'rgba(182,132,74,0.12)';
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
      ectx.fillStyle = r() > 0.45 ? 'rgba(255,244,210,0.25)' : 'rgba(140,90,40,0.14)';
      ectx.beginPath();
      ectx.arc(px, py, rad, 0, Math.PI * 2);
      ectx.fill();
    }
  }
  const pendantGlassMat = new THREE.MeshPhysicalMaterial({
    map: finalizeTex(pendantGlassC, 1, 1, true),
    emissive: new THREE.Color(0xffcc7c),
    emissiveMap: finalizeTex(pendantEmisC, 1, 1, true),
    emissiveIntensity: 1.05,
    roughness: 0.34,
    metalness: 0.04,
    transparent: true,
    opacity: 0.94,
  });

  // =========================================================================
  // 5. SUNLIT GOLDEN-GREEN GARDEN BACKDROP (Matching the lush golden-green window view)
  // =========================================================================
  const gardenC = makeCanvas(1024, 512);
  {
    const ctx = gardenC.getContext('2d');
    const r = mulberry32(909);
    const bg = ctx.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0.0, '#e9eed2');
    bg.addColorStop(0.28, '#c5d68a');
    bg.addColorStop(0.62, '#8da84d');
    bg.addColorStop(1.0, '#556e2c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 512);

    // Rich sunlit foliage clusters with golden sunbeams filtering through leaves
    for (let i = 0; i < 160; i++) {
      const fx = r() * 1024;
      const fy = r() * 512;
      const rad = 18 + r() * 54;
      const pick = r();
      if (pick > 0.72) ctx.fillStyle = 'rgba(242, 236, 162, 0.58)';
      else if (pick > 0.35) ctx.fillStyle = 'rgba(136, 168, 66, 0.68)';
      else ctx.fillStyle = 'rgba(78, 108, 40, 0.64)';
      ctx.beginPath();
      ctx.arc(fx, fy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    // Soft sun flares
    for (let s = 0; s < 14; s++) {
      const sx = r() * 1024;
      const sy = 40 + r() * 240;
      const sg = ctx.createRadialGradient(sx, sy, 4, sx, sy, 68);
      sg.addColorStop(0, 'rgba(255, 250, 212, 0.72)');
      sg.addColorStop(1, 'rgba(255, 250, 212, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(sx - 70, sy - 70, 140, 140);
    }
  }
  const gardenMat = new THREE.MeshBasicMaterial({ map: finalizeTex(gardenC, 1, 1, true), side: THREE.DoubleSide });

  // =========================================================================
  // 6. SOFT VENETIAN PLASTER, WOVEN DRAPERY, BOISERIE, METALS & CRYSTALS
  // =========================================================================
  const plasterC = makeCanvas(512, 512);
  {
    const ctx = plasterC.getContext('2d');
    const r = mulberry32(314);
    ctx.fillStyle = '#efe5d6';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 65; i++) {
      const gx = r() * 512;
      const gy = r() * 512;
      const g = ctx.createRadialGradient(gx, gy, 8, gx, gy, 95);
      g.addColorStop(0, r() > 0.5 ? 'rgba(255,250,242,0.18)' : 'rgba(196,178,154,0.12)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 512);
    }
  }
  const plasterTex = finalizeTex(plasterC, 3, 2, true);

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
      side: THREE.DoubleSide,
    });
  }

  // Soft AO strip for floor-wall contact realism
  const aoC = makeCanvas(64, 128);
  {
    const ctx = aoC.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0.0, 'rgba(34, 22, 12, 0.34)');
    g.addColorStop(0.4, 'rgba(34, 22, 12, 0.11)');
    g.addColorStop(1.0, 'rgba(34, 22, 12, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 128);
  }
  const aoStripMat = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(aoC),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Core Suite Materials (Finalized "Villa 512 — A Onyx Wave" Palette)
  const bedroomFloorMat = new THREE.MeshStandardMaterial({
    map: warmOakFloor.map,
    bumpMap: warmOakFloor.bump,
    bumpScale: 0.012,
    roughness: 0.36,
    metalness: 0.04,
  });

  const marbleFloorMat = new THREE.MeshStandardMaterial({
    map: calacattaFloorTex,
    roughness: 0.22,
    metalness: 0.06,
  });

  const wallPlasterMat = new THREE.MeshStandardMaterial({
    map: plasterTex,
    color: 0xf4eadc,
    roughness: 0.82,
    metalness: 0.02,
  });

  const warmTaupeTrimMat = new THREE.MeshStandardMaterial({
    color: 0xdccbb5,
    roughness: 0.72,
    metalness: 0.04,
  });

  const ceilingPlasterMat = new THREE.MeshStandardMaterial({
    color: 0xf6efe4,
    roughness: 0.86,
  });

  const wardrobeWoodMat = new THREE.MeshStandardMaterial({
    map: mediumWalnut.map,
    bumpMap: mediumWalnut.bump,
    bumpScale: 0.01,
    roughness: 0.44,
    metalness: 0.06,
  });

  // Antique Brushed Brass (Chandelier drum rim, pendant rods/caps, wall inlays, bath hardware)
  const brushedBrassMat = new THREE.MeshStandardMaterial({
    color: 0xc89a4e,
    roughness: 0.24,
    metalness: 0.9,
  });

  const brightGoldBrassMat = new THREE.MeshStandardMaterial({
    color: 0xdfb262,
    roughness: 0.2,
    metalness: 0.92,
  });

  // Crystal Wave Chandelier Glass Rods (sparkling warm champagne crystal)
  const crystalRodMat = new THREE.MeshPhysicalMaterial({
    color: 0xfff8eb,
    emissive: new THREE.Color(0xffc978),
    emissiveIntensity: 0.34,
    roughness: 0.08,
    metalness: 0.16,
    transparent: true,
    opacity: 0.88,
    ior: 1.58,
  });

  const crystalTipMat = new THREE.MeshStandardMaterial({
    color: 0xfffaf0,
    emissive: new THREE.Color(0xffe2a8),
    emissiveIntensity: 0.75,
    roughness: 0.05,
    metalness: 0.25,
  });

  const chandelierBulbMat = new THREE.MeshBasicMaterial({
    color: 0xfff3d4,
  });

  const chandelierDiffuserMat = new THREE.MeshStandardMaterial({
    color: 0xffe9bf,
    emissive: new THREE.Color(0xffc970),
    emissiveIntensity: 1.15,
    roughness: 0.4,
  });

  const warmCoveGlow = new THREE.MeshBasicMaterial({ color: 0xffe8bc });
  const onyxEdgeGlowMat = new THREE.MeshBasicMaterial({ color: 0xffc86a });
  const downlightLensMat = new THREE.MeshBasicMaterial({ color: 0xfff2d6 });
  const downlightBaffleMat = new THREE.MeshStandardMaterial({ color: 0x26201a, roughness: 0.5, metalness: 0.4 });

  const darkBronzeFrame = new THREE.MeshStandardMaterial({
    color: 0x221d19,
    roughness: 0.34,
    metalness: 0.76,
  });

  const showerGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xebf5fc,
    roughness: 0.06,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });

  const tintedWardrobeGlass = new THREE.MeshPhysicalMaterial({
    color: 0x5c4836,
    roughness: 0.12,
    metalness: 0.14,
    transparent: true,
    opacity: 0.44,
  });

  const mirrorMat = new THREE.MeshStandardMaterial({ color: 0xe6e4df, roughness: 0.03, metalness: 0.96 });
  const ceramicWhite = new THREE.MeshStandardMaterial({ color: 0xfaf7f2, roughness: 0.14, metalness: 0.04 });
  const bathWallMat = new THREE.MeshStandardMaterial({ map: bathMarbleWallTex, roughness: 0.24, metalness: 0.05 });

  const sheerCurtainMat = new THREE.MeshStandardMaterial({
    color: 0xf9f3e8,
    roughness: 0.92,
    transparent: true,
    opacity: 0.64,
    side: THREE.DoubleSide,
  });

  const drapeCurtainMat = createWovenMat('#dfd3c3', 'rgba(92,76,58,0.14)', 4, 0.92);

  // Live Design Controls: Onyx Tone & Floor Finish
  const onyxTones = {
    amber: { emissive: 0xffb554, edge: 0xffc86a, intensity: 0.92 },
    champagne: { emissive: 0xffe0a6, edge: 0xffe9bc, intensity: 0.78 },
    sunset: { emissive: 0xf27d2e, edge: 0xff9d4a, intensity: 1.02 },
  };
  let activeOnyxTone = 'amber';
  let onyxCircuitOn = true;

  function setOnyxTone(key) {
    const t = onyxTones[key];
    if (!t) return;
    activeOnyxTone = key;
    onyxWaveMat.emissive.setHex(t.emissive);
    onyxEdgeGlowMat.color.setHex(t.edge);
    if (onyxCircuitOn) {
      onyxWaveMat.emissiveIntensity = t.intensity;
    }
  }

  function setOnyxPower(on, moodBoost = 1.0) {
    onyxCircuitOn = on;
    const t = onyxTones[activeOnyxTone];
    onyxWaveMat.emissiveIntensity = on ? t.intensity * moodBoost : 0.04;
    onyxEdgeGlowMat.color.setHex(on ? t.edge : 0x5c4a38);
  }

  function setChandelierEmissive(on, moodBoost = 1.0) {
    crystalRodMat.emissiveIntensity = on ? 0.34 * moodBoost : 0.02;
    crystalTipMat.emissiveIntensity = on ? 0.75 * moodBoost : 0.02;
    chandelierDiffuserMat.emissiveIntensity = on ? 1.15 * moodBoost : 0.05;
    chandelierBulbMat.color.setHex(on ? 0xfff3d4 : 0x6b5c4a);
  }

  function setPendantEmissive(on, moodBoost = 1.0) {
    pendantGlassMat.emissiveIntensity = on ? 1.05 * moodBoost : 0.04;
  }

  function setCoveEmissive(on) {
    warmCoveGlow.color.setHex(on ? 0xffe8bc : 0x6c6052);
    downlightLensMat.color.setHex(on ? 0xfff2d6 : 0x423a32);
  }

  function setFloorFinish(key) {
    if (key === 'oak') {
      bedroomFloorMat.map = warmOakFloor.map;
      bedroomFloorMat.bumpMap = warmOakFloor.bump;
      bedroomFloorMat.bumpScale = 0.012;
      bedroomFloorMat.roughness = 0.36;
    } else if (key === 'herringbone') {
      bedroomFloorMat.map = walnutHerringbone.map;
      bedroomFloorMat.bumpMap = walnutHerringbone.bump;
      bedroomFloorMat.bumpScale = 0.014;
      bedroomFloorMat.roughness = 0.34;
    } else if (key === 'marble') {
      bedroomFloorMat.map = calacattaFloorTex;
      bedroomFloorMat.bumpMap = null;
      bedroomFloorMat.bumpScale = 0;
      bedroomFloorMat.roughness = 0.2;
    }
    bedroomFloorMat.needsUpdate = true;
  }

  return {
    onyxWaveMat,
    darkWalnutMat,
    carvedWalnutMat,
    bedroomFloorMat,
    marbleFloorMat,
    wallPlasterMat,
    warmTaupeTrimMat,
    ceilingPlasterMat,
    wardrobeWoodMat,
    brushedBrassMat,
    brightGoldBrassMat,
    crystalRodMat,
    crystalTipMat,
    chandelierBulbMat,
    chandelierDiffuserMat,
    pendantGlassMat,
    warmCoveGlow,
    onyxEdgeGlowMat,
    downlightLensMat,
    downlightBaffleMat,
    darkBronzeFrame,
    showerGlassMat,
    tintedWardrobeGlass,
    mirrorMat,
    ceramicWhite,
    bathWallMat,
    sheerCurtainMat,
    drapeCurtainMat,
    aoStripMat,
    gardenMat,
    setOnyxTone,
    setOnyxPower,
    setChandelierEmissive,
    setPendantEmissive,
    setCoveEmissive,
    setFloorFinish,
  };
}
