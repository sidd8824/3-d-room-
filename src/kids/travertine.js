import * as THREE from 'three';

// Tileable vein-cut limestone, with sparse pores aligned to the bedding planes.
// Generated only when the finish is selected.
export function travertine(anisotropy) {
  const n = 512, pixels = new Uint8Array(n*n*4), grain = new Uint8Array(n*n);
  let seed = 512;
  function random() {
    seed = Math.imul(seed,1664525) + 1013904223 >>> 0;
    return seed / 4294967296;
  }
  for (let y=0; y<n; y++) for (let x=0; x<n; x++) {
    const i = y*n+x, u = x*2*Math.PI/n, v = y*2*Math.PI/n;
    const h = v + .045*Math.sin(u+v) + .016*Math.cos(3*u-2*v);
    const bands = Math.sin(11*h)+.6*Math.cos(37*h)+.3*Math.sin(79*h+u);
    const pit = random() < .016*(1+Math.sin(h*23)) ? random()*55 : 0;
    const tone = 214 + 6*bands + 12*(random()-.5) - pit;
    pixels.set([tone+12,tone-3,tone-25,255],i*4);
    grain[i] = 176 + 8*bands + pit + 16*random();
  }
  function texture(data,format) {
    const t = new THREE.DataTexture(data,n,n,format);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = Math.min(8,anisotropy);
    t.needsUpdate = true;
    return t;
  }
  const map = texture(pixels,THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  return {map,bumpMap:texture(grain,THREE.RedFormat)};
}
