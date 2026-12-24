import {TextureLoader} from 'three';
import {KTX2Loader} from 'three/examples/jsm/loaders/KTX2Loader.js';
import {renderer} from './renderer.js';

const images = new TextureLoader();
const basis = new KTX2Loader()
  .setTranscoderPath(import.meta.env.DECODERS)
  .setWorkerLimit(2)
  .detectSupport(renderer);

export const loader = {
  loadAsync(url) {
    return (url.endsWith('.ktx2') ? basis : images).loadAsync(url);
  },
  dispose() { basis.dispose(); }
};
