// Single source of truth for Room 2 — Kids' Sculptural Suite CAD dimensions,
// zone coordinates, architectural openings, and camera presets (meters).
// Coordinate system: +X East, +Y Up, +Z South (-Z North).

export const SUITE_W = 5.60;
export const SUITE_D = 9.20;
export const CEIL_H = 3.30;
export const EYE_H = 1.48;

export const ARCH_Z0 = 3.38;
export const ARCH_Z1 = 3.62;
export const ARCH_ZC = (ARCH_Z0 + ARCH_Z1) * 0.5;
export const ARCH_X0 = 0.84;
export const ARCH_X1 = 4.35;
export const ARCH_TOP_Y = 3.08;
export const ARCH_RADIUS = 0.68;

export const BED = {
  centerZ: 6.35,
  headboardX: 0.16,
  minX: 0.14,
  maxX: 2.66,
  minZ: 5.26,
  maxZ: 7.44,
  seatY: 0.44,
};

export const NIGHTSTANDS = {
  south: { minX: 0.02, maxX: 0.58, centerZ: 7.71, width: 0.67, depth: 0.54, minY: 0.22, maxY: 0.54 },
  north: { minX: 0.02, maxX: 0.58, centerZ: 4.72, width: 0.92, depth: 0.54, minY: 0.22, maxY: 0.54 },
};

export const RUG = {
  minX: 0.22,
  maxX: 3.26,
  minZ: 4.55,
  maxZ: 7.49,
};

export const WINDOWS = {
  main: { x: SUITE_W, z0: 3.95, z1: 8.75, y0: 0.04, y1: 3.22 },
  alcove: { x: SUITE_W, z0: 0.35, z1: 3.10, y0: 0.04, y1: 3.22 },
};

export const SOUTH_WALL = {
  z: SUITE_D,
  mediaCenterX: 2.30,
  doorCenterX: 4.72,
  doorWidth: 0.95,
  doorHeight: 2.38,
};

export const ALCOVE = {
  wardrobe: { minX: 0.00, maxX: 0.60, minZ: 0.28, maxZ: 3.12 },
  desk: { minX: 1.65, maxX: 3.65, minZ: 0.04, maxZ: 0.54, topY: 0.72 },
  mirror: { x: 2.60, y: 1.42, z: 0.06, radius: 0.56 },
  pouf: { x: 1.92, z: 1.95, radius: 0.45, height: 0.44 },
  armchair: { x: 3.55, z: 1.55 },
  coffeeTable: { x: 2.75, z: 2.08 },
};

export const KIDS_VIEWS = [
  { id: 'hero', name: 'Hero Overview', mode: 'walk', pos: [1.83, 1.48, 9.04], target: [1.83, 1.48, 4.10], showCeiling: true },
  { id: 'feature_wall', name: 'Contour Wall', mode: 'walk', pos: [4.38, 1.48, 6.45], target: [0.16, 1.55, 6.28], showCeiling: true },
  { id: 'ceiling', name: 'Twin-Ring Ceiling', mode: 'walk', pos: [3.65, 1.15, 8.55], target: [2.52, 3.12, 5.75], showCeiling: true },
  { id: 'archway', name: 'Rounded Archway', mode: 'walk', pos: [2.95, 1.48, 6.18], target: [2.85, 1.50, 1.15], showCeiling: true },
  { id: 'alcove_lounge', name: 'Lounge & Study', mode: 'walk', pos: [4.45, 1.44, 3.05], target: [2.55, 1.38, 0.35], showCeiling: true },
  { id: 'wardrobes', name: 'Kids Wardrobes', mode: 'walk', pos: [2.95, 1.46, 1.85], target: [0.25, 1.38, 1.72], showCeiling: true },
  { id: 'window', name: 'Window & Drapes', mode: 'walk', pos: [1.45, 1.48, 7.65], target: [5.52, 1.42, 6.20], showCeiling: true },
  { id: 'media_wall', name: 'Media & Entry', mode: 'walk', pos: [2.75, 1.48, 4.15], target: [2.95, 1.38, 9.15], showCeiling: true },
  { id: 'bed_detail', name: 'Bed & Nightstand', mode: 'walk', pos: [2.85, 1.08, 8.58], target: [0.65, 0.62, 6.90], showCeiling: true },
  { id: 'dollhouse', name: 'Dollhouse 3D', mode: 'orbit', pos: [11.6, 10.6, 12.6], target: [2.80, 0.85, 4.60], showCeiling: false },
];
