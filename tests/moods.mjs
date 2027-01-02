import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MASTER_MOODS } from '../src/masterLighting.js';
import { KIDS_MOODS, createLightingDirector } from '../src/kids/lightingDirector.js';
import { buildAtmosphere } from '../src/kids/atmosphere.js';

const renderer = { shadowMap: { needsUpdate: false }, toneMappingExposure: 1 };
const sun = new THREE.DirectionalLight();
const director = createLightingDirector({ renderer, sun });
const atmosphere = buildAtmosphere(new THREE.Scene());
const moods = ['day', 'golden', 'evening', 'night'];
for (const presets of [MASTER_MOODS, KIDS_MOODS]) {
  let previous = Infinity;
  for (const key of moods) {
    assert(presets[key].daylight < previous);
    previous = presets[key].daylight;
  }
}
for (const key of [...moods.slice(1), 'day']) {
  renderer.shadowMap.needsUpdate = false;
  director.setMood(key);
  atmosphere.setMood(key);
  atmosphere.group.visible = false; // Dollhouse cutaway must stay clear.
  for (let i = 0; i < 240; i++) {
    director.update(1 / 60);
    atmosphere.update(1 / 60);
  }
  assert.equal(atmosphere.group.visible, false);
  assert.equal(director.update(1 / 60), false);
  assert.equal(renderer.shadowMap.needsUpdate, true);
  assert.deepEqual(sun.position.toArray(), KIDS_MOODS[key].sunPos);
  assert.equal(renderer.toneMappingExposure, KIDS_MOODS[key].exposure);
  assert.equal(atmosphere.group.children[0].visible, ['day','golden'].includes(key));
}
console.log('Mood transitions, shadows, and dollhouse visibility passed');
