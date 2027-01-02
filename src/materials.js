import { plaster } from './finishes.js';
import { veneer as walnutPBR, oak as oakPBR } from './scans.js';
import floorContactUrl from './textures/floor-contact.png';
import * as THREE from 'three';
import onyxWaveUrl from './textures/onyx-wave.jpg';
import carvedWalnutUrl from './textures/carved-walnut.jpg';
import gardenViewUrl from './textures/garden-view.jpg';
import linenDrapeUrl from './textures/linen-drape.jpg';
import calacattaMarbleUrl from './textures/calacatta-marble.jpg';
import radialParquetColUrl from './textures/radial-parquet-albedo.jpg';
import radialParquetNrmUrl from './textures/radial-parquet-normal.jpg';
import radialParquetRghUrl from './textures/radial-parquet-rough.jpg';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTex(canvas, rx = 1, ry = 1, isColor = true, maxAniso = 8) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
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

// Compute pixel-accurate tangent-space Normal + Roughness (+ optional HDR Emissive) maps from real photo textures
function derivePBRMaps(img, opts = {}) {
  const {
    maxDim = 512,
    normalStrength = 2.0,
    roughMin = 0.22,
    roughMax = 0.52,
    invertRough = true,
    extractOnyxEmissive = false,
    rx = 1,
    ry = 1,
    maxAniso = 8,
  } = opts;

  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const W = Math.max(64, Math.round(img.width * scale));
  const H = Math.max(64, Math.round(img.height * scale));

  const srcC = makeCanvas(W, H);
  const sCtx = srcC.getContext('2d');
  sCtx.drawImage(img, 0, 0, W, H);
  const src = sCtx.getImageData(0, 0, W, H).data;

  const lum = new Float32Array(W * H);
  for (let i = 0, p = 0; i < lum.length; i++, p += 4) {
    lum[i] = (src[p] * 0.299 + src[p + 1] * 0.587 + src[p + 2] * 0.114) / 255;
  }

  const normC = makeCanvas(W, H);
  const nCtx = normC.getContext('2d');
  const nImg = nCtx.createImageData(W, H);

  const roughC = makeCanvas(W, H);
  const rCtx = roughC.getContext('2d');
  const rImg = rCtx.createImageData(W, H);

  let emisC = null;
  let eCtx = null;
  let eImg = null;
  if (extractOnyxEmissive) {
    emisC = makeCanvas(W, H);
    eCtx = emisC.getContext('2d');
    eImg = eCtx.createImageData(W, H);
  }

  // Wrap at the texture seam once per row/column, outside the Sobel taps.
  // The onyx emission curves depend on luminance alone.
  const emission = extractOnyxEmissive ? new Float32Array(4097*2) : null;
  if (emission) for(let i=0;i<=4096;i++) {
    emission[2*i]=Math.pow(Math.max(0,(i/4096-.64)/.36),2.15);
    emission[2*i+1]=Math.pow(Math.max(0,(i/4096-.44)/.56),2.6);
  }

  for (let y = 0; y < H; y++) {
    const above=(y===0?H-1:y-1)*W, below=(y===H-1?0:y+1)*W, row=y*W;
    for (let x = 0; x < W; x++) {
      const i=row+x, p=i*4;
      const prev=x===0?W-1:x-1, next=x===W-1?0:x+1;
      const tl=lum[above+prev], t=lum[above+x], tr=lum[above+next];
      const l=lum[row+prev], r=lum[row+next];
      const bl=lum[below+prev], b=lum[below+x], br=lum[below+next];

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * normalStrength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * normalStrength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx*dx + dy*dy + dz*dz);

      nImg.data[p] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      nImg.data[p + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      nImg.data[p + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      nImg.data[p + 3] = 255;

      const hVal = invertRough ? 1 - lum[i] : lum[i];
      const rv = Math.round((roughMin + hVal * (roughMax - roughMin)) * 255);
      rImg.data[p] = rv;
      rImg.data[p + 1] = rv;
      rImg.data[p + 2] = rv;
      rImg.data[p + 3] = 255;

      // Precision HDR Onyx Wave Backlight Emissive Extractor:
      // Isolates ONLY the luminous golden-amber wave fissures so veins glow crisply without washing out stone!
      if (eImg) {
        const cr = src[p] / 255;
        const cg = src[p + 1] / 255;
        const cb = src[p + 2] / 255;
        const warmLum = cr * 0.56 + cg * 0.36 + cb * 0.08;
        const warmth = Math.max(0, cr - cb * 0.9);
        const curve = 2*Math.round(warmLum*4096);
        const core = emission[curve];
        const halo = emission[curve+1] * (0.35 + warmth * 0.85);
        eImg.data[p] = Math.min(255, Math.round((core * 1.15 + halo * 0.42) * 255));
        eImg.data[p + 1] = Math.min(255, Math.round((core * 0.84 + halo * 0.24) * 255));
        eImg.data[p + 2] = Math.min(255, Math.round((core * 0.36 + halo * 0.06) * 255));
        eImg.data[p + 3] = 255;
      }
    }
  }

  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  if (eCtx && eImg) eCtx.putImageData(eImg, 0, 0);

  const albedoTex = new THREE.Texture(img);
  albedoTex.wrapS = THREE.RepeatWrapping;
  albedoTex.wrapT = THREE.RepeatWrapping;
  albedoTex.repeat.set(rx, ry);
  albedoTex.colorSpace = THREE.SRGBColorSpace;
  albedoTex.anisotropy = maxAniso;
  albedoTex.needsUpdate = true;

  return {
    map: albedoTex,
    normalMap: finalizeTex(normC, rx, ry, false, maxAniso),
    roughnessMap: finalizeTex(roughC, rx, ry, false, maxAniso),
    emissiveMap: emisC ? finalizeTex(emisC, rx, ry, true, maxAniso) : null,
  };
}

export async function createSuiteMaterials(maxAniso = 8) {
  const [
    onyxImg,
    carvedImg,
    gardenImg,
    linenImg,
    marbleImg,
    floorContact,
    radialColImg,
    radialNrmImg,
    radialRghImg,
  ] = await Promise.all([
    loadImage(onyxWaveUrl),
    loadImage(carvedWalnutUrl),
    loadImage(gardenViewUrl),
    loadImage(linenDrapeUrl),
    loadImage(calacattaMarbleUrl),
    loadImage(floorContactUrl),
    loadImage(radialParquetColUrl),
    loadImage(radialParquetNrmUrl),
    loadImage(radialParquetRghUrl),
  ]);

  // 1. HERO BACKLIT "ONYX WAVE" FEATURE WALL
  // Preserve the mineral detail while compressing the brown bands into honey and ivory.
  const slab=makeCanvas(onyxImg.width,onyxImg.height);
  const stone=slab.getContext('2d');
  stone.drawImage(onyxImg,0,0);
  const pixels=stone.getImageData(0,0,slab.width,slab.height);
  const data=pixels.data;
  for(let i=0;i<data.length;i+=4){
    const lift=1-data[i+1]/255;
    data[i]+=lift*25; data[i+1]+=lift*56; data[i+2]+=lift*65;
  }
  stone.putImageData(pixels,0,0);
  const onyxPBR = derivePBRMaps(slab, {
    maxDim: 2048,
    normalStrength: .45,
    roughMin: 0.38,
    roughMax: 0.56,
    extractOnyxEmissive: true,
    rx: 1,
    ry: 1,
    maxAniso,
  });
  onyxPBR.map.wrapS = onyxPBR.map.wrapT = THREE.ClampToEdgeWrapping;
  onyxPBR.emissiveMap.wrapS = onyxPBR.emissiveMap.wrapT = THREE.ClampToEdgeWrapping;
  onyxPBR.normalMap.wrapS = onyxPBR.normalMap.wrapT = THREE.ClampToEdgeWrapping;
  onyxPBR.roughnessMap.wrapS = onyxPBR.roughnessMap.wrapT = THREE.ClampToEdgeWrapping;

  const onyxWaveMat = new THREE.MeshPhysicalMaterial({
    map: onyxPBR.map,
    color: 0xe7cdba,
    normalMap: onyxPBR.normalMap,
    normalScale: new THREE.Vector2(0.48, 0.48),
    roughnessMap: onyxPBR.roughnessMap,
    roughness: 1.0,
    metalness: 0.02,
    clearcoat: 0.12,
    clearcoatRoughness: 0.46,
    emissive: new THREE.Color(0xffb356),
    emissiveMap: onyxPBR.emissiveMap,
    emissiveIntensity: 1.72,
    envMapIntensity: 0.82,
  });

  // 2. RICH DARK CHOCOLATE WALNUT VENEER (Fluted 3D Reeds, Doors, Built-in Wardrobes)
  const darkWalnutMat = new THREE.MeshStandardMaterial({
    map: walnutPBR.map,
    normalMap: walnutPBR.normalMap,
    normalScale: new THREE.Vector2(0.44, 0.44),
    roughnessMap: walnutPBR.roughnessMap,
    roughness: 0.94,
    metalness: 0.04,
    color: 0xb49b89,
    envMapIntensity: 0.78,
  });

  const wardrobeWoodMat = new THREE.MeshStandardMaterial({
    map: walnutPBR.map,
    normalMap: walnutPBR.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: walnutPBR.roughnessMap,
    roughness: 0.9,
    metalness: 0.05,
    color: 0xb09483,
    envMapIntensity: 0.85,
  });

  // 3. ORNATE CARVED WALNUT VERTICAL RELIEF COLUMNS
  const carvedPBR = derivePBRMaps(carvedImg, {
    maxDim: 640,
    normalStrength: 3.6,
    roughMin: 0.3,
    roughMax: 0.64,
    rx: 1,
    ry: 2.6,
    maxAniso,
  });
  for(const tex of [carvedPBR.map, carvedPBR.normalMap, carvedPBR.roughnessMap]){
    tex.wrapT=THREE.MirroredRepeatWrapping;
    tex.repeat.y=4;
  }
  const carvedWalnutMat = new THREE.MeshStandardMaterial({
    map: carvedPBR.map,
    normalMap: carvedPBR.normalMap,
    normalScale: new THREE.Vector2(0.72, 0.72),
    roughnessMap: carvedPBR.roughnessMap,
    roughness: 1.0,
    metalness: 0.05,
    color: 0xf8dbae,
    envMapIntensity: 0.8,
  });

  // 4. EUROPEAN WARM HONEY-OAK WIDE-PLANK FLOORING + HERRINGBONE + CALACATTA MARBLE

  const herrC = makeCanvas(1024, 1024);
  {
    const ctx = herrC.getContext('2d');
    const r = mulberry32(519);
    ctx.fillStyle = '#503521';
    ctx.fillRect(0, 0, 1024, 1024);
    // Four-to-one strips meet at right angles. Repeat crossing boards at
    // both tile boundaries with identical grain and stain.
    const unit = herrC.width / 16;
    function strip(x, y, vertical) {
      const stain = Math.round(r() * 19 - 9);
      const grain = [];
      for (let j = 0; j < 85; j++) grain.push([r()*unit, r()*7, r()*3, r()]);
      for (const dx of [0, -herrC.width]) for (const dy of [0, -herrC.height]) {
        if (dx && x <= 12 || dy && y <= 12) continue;
        ctx.save();
        ctx.translate(x * unit + dx, y * unit + dy);
        if (vertical) { ctx.translate(unit, 0); ctx.rotate(Math.PI / 2); }
        ctx.fillStyle = `rgb(${122+stain},${85+stain},${56+stain})`;
        ctx.fillRect(1,1,4*unit-2,unit-2);
        ctx.beginPath();
        ctx.rect(1,1,4*unit-2,unit-2);
        ctx.clip();
        for (const [v,phase,bend,tone] of grain) {
          ctx.strokeStyle = tone < .5 ? 'rgba(54,26,9,.16)' : 'rgba(245,191,129,.12)';
          ctx.lineWidth = .4 + tone;
          ctx.beginPath();
          for (let u = 0; u <= 4*unit; u += 8)
            ctx.lineTo(u, v + bend * Math.sin(u/57 + phase) + Math.sin(u/29 + v/31));
          ctx.stroke();
        }
        ctx.restore();
      }
    }
    for (let y = 0; y < 16; y++) for (let x = y % 8; x < 16; x += 8) {
      strip(x, y, false);
      strip((x + 4) % 16, (y + 13) % 16, true);
    }
  }
  const herrPBR = derivePBRMaps(herrC, {
    maxDim: 512,
    normalStrength: 0.85,
    roughMin: 0.26,
    roughMax: 0.46,
    rx: 2.4,
    ry: 3.0,
    maxAniso,
  });

  const marblePBR = derivePBRMaps(marbleImg, {
    maxDim: 640,
    normalStrength: 0.21,
    roughMin: 0.25,
    roughMax: 0.42,
    invertRough: true,
    rx: 2.2,
    ry: 2.8,
    maxAniso,
  });

  const bathMarblePBR = derivePBRMaps(marbleImg, {
    maxDim: 640,
    normalStrength: 0.21,
    roughMin: 0.33,
    roughMax: 0.55,
    rx: 1,
    ry: 1,
    maxAniso,
  });

  const makeFloorTex = (img, isColor) => {
    const tex = new THREE.Texture(img);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    // Exact 1:1 undistorted hexagonal lattice ratio on the 4.52 x 6.12 m bedroom floor (~56 cm per tile).
    tex.repeat.set(2.018, 3.155);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    tex.needsUpdate = true;
    return tex;
  };
  const radialPBR = {
    map: makeFloorTex(radialColImg, true),
    normalMap: makeFloorTex(radialNrmImg, false),
    roughnessMap: makeFloorTex(radialRghImg, false),
  };

  const contact = new THREE.Texture(floorContact);
  contact.needsUpdate = true;
  const bedroomFloorMat = new THREE.MeshStandardMaterial({
    aoMap: contact,
    aoMapIntensity: .8,
    map: radialPBR.map,
    color: 0xffffff,
    normalMap: radialPBR.normalMap,
    normalScale: new THREE.Vector2(0.62, 0.62),
    roughnessMap: radialPBR.roughnessMap,
    roughness: 0.92,
    metalness: 0.04,
    envMapIntensity: 0.96,
  });

  const marbleFloorMat = new THREE.MeshStandardMaterial({
    map: marblePBR.map,
    color: 0xe6ddd2,
    normalMap: marblePBR.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: marblePBR.roughnessMap,
    roughness: 0.72,
    metalness: 0.05,
    envMapIntensity: 1.08,
  });

  const bathWallMat = new THREE.MeshStandardMaterial({
    map: bathMarblePBR.map,
    color: 0xe8e0d5,
    normalMap: bathMarblePBR.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: bathMarblePBR.roughnessMap,
    roughness: 0.76,
    metalness: 0.05,
    envMapIntensity: 0.98,
  });

  // 5. BELGIAN LINEN DRAPES & DELICATE SHEER VOILE (Open framing clear black-mullion window!)
  const linenPBR = derivePBRMaps(linenImg, {
    maxDim: 512,
    normalStrength: 1.4,
    roughMin: 0.8,
    roughMax: 0.96,
    rx: 2.8,
    ry: 6.5,
    maxAniso,
  });

  const drapeCurtainMat = new THREE.MeshPhysicalMaterial({
    map: linenPBR.map,
    color: 0xddd1c0,
    normalMap: linenPBR.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.9,
    metalness: 0.0,
    sheen: 0.5,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(0xfff4e2),
    side: THREE.DoubleSide,
  });

  const sheerCurtainMat = new THREE.MeshPhysicalMaterial({
    map: linenPBR.map,
    color: 0xf4ecdf,
    normalMap: linenPBR.normalMap,
    normalScale: new THREE.Vector2(0.14, 0.14),
    emissiveMap: linenPBR.map,
    emissive: new THREE.Color(0xfff5e8),
    roughness: 0.92,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    sheen: 0.6,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0xfff8eb),
    side: THREE.DoubleSide,
  });

  // 6. SUNLIT GOLDEN-GREEN VILLA GARDEN BACKDROP (Crisp natural daylight without milky washout!)
  const gardenTex = new THREE.Texture(gardenImg);
  gardenTex.colorSpace = THREE.SRGBColorSpace;
  gardenTex.anisotropy = maxAniso;
  gardenTex.needsUpdate = true;
  const gardenMat = new THREE.MeshBasicMaterial({
    map: gardenTex,
    color: new THREE.Color(1.06, 1.04, 0.96),
    side: THREE.DoubleSide,
  });

  // 7. BRUSHED ANTIQUE GOLD & DEEP BRONZE-GOLD ARCHITECTURAL BRASS
  const brushC = makeCanvas(512, 512);
  {
    const ctx = brushC.getContext('2d');
    const r = mulberry32(771);
    ctx.fillStyle = '#3e3e3e';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y++) {
      const v = 101 + Math.floor(r() * 27);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, 512, 1);
    }
  }
  const brassRoughTex = finalizeTex(brushC, 4, 2, false, maxAniso);

  // Rich deep antique bronze-gold for the monumental Chandelier outer rim (fast PBR metallic!)
  const chandelierBrassMat = new THREE.MeshStandardMaterial({
    color: 0xd3964b,
    side: THREE.DoubleSide,
    roughnessMap: brassRoughTex,
    roughness: 0.85,
    metalness: 0.78,
    envMapIntensity: 1.65,
  });

  const chandelierInnerCavityMat = new THREE.MeshStandardMaterial({
    color: 0x472d12,
    roughness: 0.44,
    metalness: 0.84,
    envMapIntensity: 1.05,
  });

  const brushedBrassMat = new THREE.MeshStandardMaterial({
    color: 0xc29248,
    roughnessMap: brassRoughTex,
    roughness: 0.92,
    metalness: 0.94,
    envMapIntensity: 1.45,
  });

  const brightGoldBrassMat = new THREE.MeshStandardMaterial({
    color: 0xd9aa58,
    roughnessMap: brassRoughTex,
    roughness: 0.78,
    metalness: 0.96,
    envMapIntensity: 1.65,
  });

  // Each crystal is only a few pixels wide in the overview. Use broad
  // window reflections instead of point highlights on hundreds of facets.
  const crystalRodMat = new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{lamp:{value:.48}},
    vertexShader:`
      varying vec3 direction;
      varying vec3 facet;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        direction=-p.xyz;
        facet=normalMatrix*normal;
        gl_Position=projectionMatrix*p;
      }
    `,
    fragmentShader:`
      varying vec3 direction;
      varying vec3 facet;
      uniform float lamp;
      void main(){
        vec3 n=normalize(facet), v=normalize(direction);
        vec3 r=normalize(vec3(vec4(reflect(-v,n),0.)*viewMatrix));
        float edge=pow(max(0.,1.-abs(dot(n,v))),3.);
        float sky=smoothstep(.42,.98,-r.z);
        float gold=smoothstep(.2,.95,r.y);
        vec3 c=vec3(.14,.093,.062)+vec3(.70,.49,.29)*(lamp+.55*gold)
              +vec3(.74,.74,.69)*sky+edge*vec3(.36,.3,.24);
        gl_FragColor=vec4(c,.29+.24*edge+.10*sky);
      }
    `,
  });

  const crystalTipMat = new THREE.MeshStandardMaterial({
    color: 0xfff5e0,
    emissive: new THREE.Color(0xffd7a3),
    emissiveIntensity: 1.12,
    roughness: 0.04,
    metalness: 0.25,
    envMapIntensity: 2.9,
  });

  // Crisp HDR warm golden pinpoint micro-bulbs inside the chandelier (triggers delicate sparkle bloom!)
  const chandelierBulbMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.4, 1.7, 0.86),
  });

  const chandelierDiffuserMat = new THREE.MeshStandardMaterial({
    color: 0xd9a85c,
    emissive: new THREE.Color(0xf5a840),
    emissiveIntensity: 0.85,
    roughness: 0.45,
    metalness: 0.35,
  });

  // 9. FROSTED ALABASTER-CRYSTAL BEDSIDE PENDANT SHADE (Rich Warm Honey-Amber Glow!)
  const pendantGlassC = makeCanvas(512, 512);
  const pendantEmisC = makeCanvas(512, 512);
  {
    const ctx = pendantGlassC.getContext('2d');
    const ectx = pendantEmisC.getContext('2d');
    const r = mulberry32(991);

    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0.0, '#b57f42');
    g.addColorStop(0.18, '#e8b974');
    g.addColorStop(0.5, '#ffebd0');
    g.addColorStop(0.82, '#e8b974');
    g.addColorStop(1.0, '#ac763a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);

    const eg = ectx.createLinearGradient(0, 0, 0, 512);
    eg.addColorStop(0.0, '#5a3210');
    eg.addColorStop(0.2, '#e69b3e');
    eg.addColorStop(0.5, '#ffebb8');
    eg.addColorStop(0.8, '#e69b3e');
    eg.addColorStop(1.0, '#522c0d');
    ectx.fillStyle = eg;
    ectx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 1100; i++) {
      const px = r() * 512;
      const py = r() * 512;
      const rad = 2 + r() * 10;
      ctx.fillStyle = r() > 0.45 ? 'rgba(255,244,218,0.22)' : 'rgba(148,92,38,0.18)';
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
      ectx.fillStyle = r() > 0.42 ? 'rgba(255,235,180,0.26)' : 'rgba(110,60,20,0.18)';
      ectx.beginPath();
      ectx.arc(px, py, rad, 0, Math.PI * 2);
      ectx.fill();
    }
  }
  const pendantGlassMat = new THREE.MeshStandardMaterial({
    map: finalizeTex(pendantGlassC, 1, 1, true, maxAniso),
    emissive: new THREE.Color(0xffa438),
    emissiveMap: finalizeTex(pendantEmisC, 1, 1, true, maxAniso),
    emissiveIntensity: 1.92,
    roughness: 0.32,
    metalness: 0.04,
    transparent: true,
    opacity: 0.96,
  });

  // 10. FRESHLY PAINTED WARM BEIGE WALLS & CEILING (Clean Architectural Matte-Eggshell)
  const wallPlasterMat = new THREE.MeshStandardMaterial({
    normalMap: plaster.normalMap,
    normalScale: new THREE.Vector2(0.025, 0.025),
    color: 0xe5d0b1,
    roughness: 0.84,
    metalness: 0.0,
    envMapIntensity: 0.45,
  });

  const warmTaupeTrimMat = new THREE.MeshStandardMaterial({
    color: 0xd0bc9e,
    roughness: 0.72,
    metalness: 0.02,
    envMapIntensity: 0.6,
  });

  const ceilingPlasterMat = new THREE.MeshStandardMaterial({
    ...plaster, normalScale:new THREE.Vector2(.06,.06),
    color: 0xfff8ef,
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.45,
  });

  // Soft Additive Radial Light Glow Halo (for warm pendant wall grazing on fluted walnut!)
  const glowC = makeCanvas(256, 256);
  {
    const ctx = glowC.getContext('2d');
    const g = ctx.createRadialGradient(128, 128, 2, 128, 128, 126);
    g.addColorStop(0.0, 'rgba(255, 206, 128, 0.9)');
    g.addColorStop(0.3, 'rgba(255, 166, 72, 0.44)');
    g.addColorStop(0.65, 'rgba(255, 134, 42, 0.12)');
    g.addColorStop(1.0, 'rgba(255, 120, 30, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }
  const glowTex = new THREE.CanvasTexture(glowC);
  glowTex.colorSpace = THREE.SRGBColorSpace;

  const pendantHaloMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    color: 0xff9e34,
    transparent: true,
    opacity: 0.56,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Calibrated HDR Emissive Architectural Light Strips & Pin-Spots
  const warmCoveGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.45, 1.18, 0.78) });
  const downlightLensMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.8, 1.15) });
  const downlightBaffleMat = new THREE.MeshStandardMaterial({ color: 0x1a1510, roughness: 0.55, metalness: 0.4 });

  const darkBronzeFrame = new THREE.MeshStandardMaterial({
    color: 0x181411,
    roughness: 0.28,
    metalness: 0.82,
    envMapIntensity: 1.2,
  });

  const showerGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f9fc,
    roughness: 0.04,
    metalness: 0.04,
    clearcoat: .23, clearcoatRoughness:.15,
    transparent: true,
    opacity: 0.10,
    depthWrite: false,
  });

  const tintedWardrobeGlass = new THREE.MeshPhysicalMaterial({
    color: 0x453425,
    roughness: 0.08,
    metalness: 0.16,
    clearcoat: 0.9,
    transparent: true,
    opacity: 0.44,
    envMapIntensity: 1.3,
  });

  // Thin glazing becomes reflective at grazing angles without a refraction pass.
  for (const pane of [showerGlassMat,tintedWardrobeGlass]) {
    pane.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>', `
        float edge = pow(1.0 - clamp(dot(normalize(vViewPosition),normal),0.0,1.0),4.0);
        diffuseColor.a = mix(diffuseColor.a,0.76,edge);
        #include <opaque_fragment>
      `);
    };
  }
  const mirrorMat = new THREE.MeshStandardMaterial({
    color: 0xe6e3dd,
    roughness: 0.025,
    metalness: 0.98,
    envMapIntensity: 1.4,
  });

  const ceramicWhite = new THREE.MeshPhysicalMaterial({
    color: 0xf5f1eb,
    roughness: 0.1,
    metalness: 0.02,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
  });

  // =========================================================================
  // LIVE DESIGN CONTROLS (Onyx Tone, Floor Finish, Circuit Power)
  // =========================================================================
  const onyxTones = {
    amber: { emissive: 0xffb356, intensity: 1.12 },
    champagne: { emissive: 0xffd088, intensity: 1.38 },
    sunset: { emissive: 0xeb641a, intensity: 1.88 },
  };
  let activeOnyxTone = 'amber';
  let onyxCircuitOn = true;
  let lastMoodBoost = 1.0;

  function setOnyxTone(key) {
    const t = onyxTones[key];
    if (!t) return;
    activeOnyxTone = key;
    onyxWaveMat.emissive.setHex(t.emissive);
    if (onyxCircuitOn) {
      onyxWaveMat.emissiveIntensity = t.intensity * lastMoodBoost;
    }
  }

  function setOnyxPower(on, moodBoost = 1.0) {
    onyxCircuitOn = on;
    lastMoodBoost = moodBoost;
    const t = onyxTones[activeOnyxTone];
    onyxWaveMat.emissiveIntensity = on ? t.intensity * moodBoost : 0.03;
  }

  function setChandelierEmissive(on, moodBoost = 1.0) {
    crystalRodMat.uniforms.lamp.value = on ? .52 * moodBoost : .01;
    crystalTipMat.emissiveIntensity = on ? 0.41 * moodBoost : 0.01;
    chandelierDiffuserMat.emissiveIntensity = on ? 0.55 * moodBoost : 0.03;
    if (on) chandelierBulbMat.color.setRGB(2.4 * moodBoost, 1.7 * moodBoost, 0.86 * moodBoost);
    else chandelierBulbMat.color.setHex(0x4a3d30);
  }

  function setPendantEmissive(on, moodBoost = 1.0) {
    pendantGlassMat.emissiveIntensity = on ? 1.48 * moodBoost : 0.03;
    pendantHaloMat.opacity = on ? Math.min(0.72, 0.56 * moodBoost) : 0.0;
  }

  function setCoveEmissive(on, moodBoost = 1.0) {
    if (on) {
      warmCoveGlow.color.setRGB(1.45 * moodBoost, 1.18 * moodBoost, 0.78 * moodBoost);
      downlightLensMat.color.setRGB(2.2 * moodBoost, 1.8 * moodBoost, 1.15 * moodBoost);
    } else {
      warmCoveGlow.color.setHex(0x50463b);
      downlightLensMat.color.setHex(0x322b24);
    }
  }

  function setWindowDaylight(daylightFactor, tint) {
    sheerCurtainMat.emissiveIntensity = daylightFactor * 0.32;
    gardenMat.color.fromArray(tint);
  }

  function setFloorFinish(key) {
    if (key === 'parquet') {
      bedroomFloorMat.map = radialPBR.map;
      bedroomFloorMat.color.setHex(0xffffff);
      bedroomFloorMat.normalMap = radialPBR.normalMap;
      bedroomFloorMat.normalScale.set(0.62, 0.62);
      bedroomFloorMat.roughnessMap = radialPBR.roughnessMap;
      bedroomFloorMat.roughness = 0.92;
    } else if (key === 'oak') {
      bedroomFloorMat.map = oakPBR.map;
      bedroomFloorMat.color.setHex(0xdccbb8);
      bedroomFloorMat.normalMap = oakPBR.normalMap;
      bedroomFloorMat.normalScale.set(0.28, 0.28);
      bedroomFloorMat.roughnessMap = oakPBR.roughnessMap;
      bedroomFloorMat.roughness = 0.92;
    } else if (key === 'herringbone') {
      bedroomFloorMat.map = herrPBR.map;
      bedroomFloorMat.color.setHex(0xffffff);
      bedroomFloorMat.normalMap = herrPBR.normalMap;
      bedroomFloorMat.normalScale.set(0.75, 0.75);
      bedroomFloorMat.roughnessMap = herrPBR.roughnessMap;
      bedroomFloorMat.roughness = 0.88;
    } else if (key === 'marble') {
      bedroomFloorMat.map = marblePBR.map;
      bedroomFloorMat.color.setHex(0xe6ddd2);
      bedroomFloorMat.normalMap = marblePBR.normalMap;
      bedroomFloorMat.normalScale.set(0.35, 0.35);
      bedroomFloorMat.roughnessMap = marblePBR.roughnessMap;
      bedroomFloorMat.roughness = 0.72;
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
    chandelierBrassMat,
    chandelierInnerCavityMat,
    brushedBrassMat,
    brightGoldBrassMat,
    crystalRodMat,
    crystalTipMat,
    chandelierBulbMat,
    chandelierDiffuserMat,
    pendantGlassMat,
    pendantHaloMat,
    warmCoveGlow,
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
    gardenMat,
    setOnyxTone,
    setOnyxPower,
    setChandelierEmissive,
    setPendantEmissive,
    setCoveEmissive,
    setWindowDaylight,
    setFloorFinish,
  };
}
