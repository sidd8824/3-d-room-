import {cotton,wool,veneer,linen,boucle,hide} from '../scans.js';
import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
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
  // Poly Haven, Black Walnut Veneer 02 (CC0), photographed by the Poly Haven team.
  const walnut = new THREE.MeshStandardMaterial({
    ...veneer, color:0x966d57, normalScale:new THREE.Vector2(.32,.32), roughness:.83, metalness:0,
  });

  const creamLeather = new THREE.MeshStandardMaterial({
    ...hide,color:0xf4dfc4,normalScale:new THREE.Vector2(.34,.34),roughness:.92,
  });

  function textile(scan,color,strength,sheen) {
    return new THREE.MeshPhysicalMaterial({
      ...scan,color,normalScale:new THREE.Vector2(strength,strength),
      roughness:1,sheen,sheenRoughness:.86,sheenColor:new THREE.Color(color),
    });
  }
  const upholstery=textile(linen,0xffebd6,.48,.32);
  const accent=textile(boucle,0xcbb194,.66,.38);
  const beddingLinen=textile(cotton,0xfff9ec,.48,.24);
  const ribbedThrow=textile(wool,0x938272,.72,.34);

  // 4. Brushed Champagne Gold Metallic Ribbon Trim (hero accent on every piece!)
  const brushedGold = new THREE.MeshStandardMaterial({
    color: 0xddb989,
    roughness: 0.32,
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
    upholstery, accent,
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
