import {WebGLRenderer} from 'three';

// Use the tour's actual GPU capabilities when selecting a Basis target.
export const renderer = new WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance',
});
