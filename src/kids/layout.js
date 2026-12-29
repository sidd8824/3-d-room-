// Plan coordinates in metres, origin at the upper left, +Z toward Dining & Lobby.
// Only the interior span is dimensioned. Fit symbols to the drawing's clear
// rectangle (205,159)–(553,651), independently of the red highlight thickness.
export const SUITE_W = 175 * .0254;
export const SUITE_D = 240 * .0254;
export const CEIL_H = 3.30;
export const EYE_H = 1.48;
const x = px => (px - 205) * SUITE_W / 348;
const z = py => (py - 159) * SUITE_D / 492;
export const BED = { minX:x(394), maxX:x(544), minZ:z(287), maxZ:z(425), centerZ:z(356) };
export const RUG = { minX:x(321), maxX:x(460), minZ:z(252), maxZ:z(459) };
export const NIGHTSTANDS = [229,428].map(y => ({minX:x(508), maxX:x(544), minZ:z(y), maxZ:z(y+46)}));
export const WARDROBE = { minX:0, maxX:x(437), minZ:z(602), maxZ:SUITE_D };
export const ENTRY = { left:x(464), hinge:x(538), width:x(538)-x(464), height:2.40 };
export const WINDOW = {left:x(266),right:x(464)};
export const STUDY_DESKS = [1.360, 2.680, 4.000].map((centerZ, i) => ({
  index: i,
  centerZ,
  minX: 0.042,
  maxX: 0.622,
  minZ: centerZ - 0.570,
  maxZ: centerZ + 0.570,
  topY: 0.760,
}));
export const MAP = {x:20, z:16, width:140, depth:140*SUITE_D/SUITE_W};
const view = (id,name,pos,target) => ({id,name,pos,target,mode:'walk',showCeiling:true});
export const KIDS_VIEWS = [
  view('hero','Bedroom from entry',[1.20,1.46,4.91],[2.98,1.44,2.37]),
  view('feature_wall','Contour Wall',[1.10,1.48,2.48],[4.28,1.51,2.48]),
  view('headboard','Headboard relief',[2.98,1.34,0.68],[4.15,1.72,2.63]),
  view('ceiling','Twin-Ring Ceiling',[1.23,1.1,4.69],[2.78,3.14,2.3]),
  view('entry','D1 · Lobby Entry',[2.4,1.47,3.64],[3.73,1.25,6.09]),
  view('overview','Bedroom from window',[1.24,1.53,.72],[2.84,1.26,3.53]),
  view('wardrobes','Wardrobes',[1.51,1.46,3.61],[1.51,1.38,5.7]),
  view('window','Window & Drapes',[1.88,1.48,3.16],[2.05,1.42,0]),
  view('study_wall',"3 Kids' Study Wall",[2.24,1.44,4.58],[0.22,1.22,2.32]),
  view('study_frontal','Study Wall Elevation',[2.16,1.38,2.68],[0.05,1.24,2.68]),
  view('study_detail','Study Desk Close-Up',[1.56,1.18,2.02],[0.26,0.88,1.42]),
  view('bed_detail','Bed & Nightstand',[2.18,1.13,4.18],[3.91,.75,3.05]),
  {id:'dollhouse',name:'Dollhouse 3D',mode:'orbit',pos:[SUITE_W/2-3.4,7.8,SUITE_D/2+4.3],target:[SUITE_W/2,1.05,SUITE_D/2],showCeiling:false},
];
