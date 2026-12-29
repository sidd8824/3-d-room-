import * as THREE from 'three';
import {
  SUITE_W,
  SUITE_D,
  BED,
  NIGHTSTANDS,
  WARDROBE,
  ENTRY,
  WINDOW,
  RUG,
  STUDY_DESKS,
} from './layout.js';

const TEX_W = 1024;
const TEX_H = 1408;
// Warm umber-sepia contact shadow tint matching the honey-oak floor bounce.
const SHADOW_R = 32;
const SHADOW_G = 22;
const SHADOW_B = 14;
const FLOOR_AO_Y = 0.0014;

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Signed Euclidean distance from point (px, pz) to an axis-aligned rectangle.
 * Negative inside the rectangle, zero on the boundary, positive outside.
 */
function signedDistRect(px, pz, minX, maxX, minZ, maxZ) {
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const dx = Math.abs(px - cx) - (maxX - minX) * 0.5;
  const dz = Math.abs(pz - cz) - (maxZ - minZ) * 0.5;
  const ox = dx > 0 ? dx : 0;
  const oz = dz > 0 ? dz : 0;
  return Math.hypot(ox, oz) + Math.min(Math.max(dx, dz), 0);
}

/**
 * Unsigned Euclidean distance outside an axis-aligned rectangle (0 inside).
 */
function outsideDistRect(px, pz, minX, maxX, minZ, maxZ) {
  const dx = px < minX ? minX - px : px > maxX ? px - maxX : 0;
  const dz = pz < minZ ? minZ - pz : pz > maxZ ? pz - maxZ : 0;
  return Math.hypot(dx, dz);
}

/**
 * Physically consistent occlusion combination (transmittance multiplication).
 * Avoids harsh clamping and enriches overlapping crevices/corners smoothly.
 */
function combineAO(a, b) {
  return 1 - (1 - a) * (1 - b);
}

/**
 * Interleaved gradient noise (Jimenez 2014) in [0, 1) to eliminate 8-bit
 * alpha banding across long smooth floor shadow gradients.
 */
function interleavedGradientNoise(px, py) {
  const dot = 0.06711056 * px + 0.00583715 * py;
  const f = 52.9829189 * (dot - Math.floor(dot));
  return f - Math.floor(f);
}

/**
 * Builds the high-resolution procedural ambient occlusion DataTexture (1024x1408)
 * tailored to the exact Villa 512 Kids Suite floor plan.
 */
function createFloorAOTexture() {
  const data = new Uint8Array(TEX_W * TEX_H * 4);

  const W = SUITE_W;
  const D = SUITE_D;

  // Royal 3-Kid Study Wall geometry (West wall X = 0):
  // 4 full-height fluted walnut pilasters, 3 separate study desks, 3 royal study chairs
  const studyPilasterZs = [0.700, 2.020, 3.340, 4.660];
  const studyPilasterHalfZ = 0.060;
  const studyPilasterDepthX = 0.115;

  const studyChairs = [
    { cx: 0.72, cz: 1.22 },
    { cx: 0.75, cz: 2.54 },
    { cx: 0.71, cz: 3.86 },
  ];
  const chairFootOffsets = [
    [-0.185, -0.185],
    [0.185, -0.185],
    [-0.185, 0.185],
    [0.185, 0.185],
  ];

  // Entry door (D1) architrave jamb plinth boots (architecturalTrim.js coords)
  const doorScale = ENTRY.width / 0.954;
  const doorCenterX = ENTRY.hinge - ENTRY.width * 0.5;
  const d1BootLeft = doorCenterX - 0.611 * doorScale;
  const d1BootRight = doorCenterX + 0.611 * doorScale;

  // Blackout curtain hem zone centers (left & right sides of WINDOW, Z = 0.05..0.30)
  const leftCurtainCX = WINDOW.left - 0.19;
  const rightCurtainCX = WINDOW.right + 0.19;
  const curtainCZ = 0.175;
  const curtainRX = 0.31;
  const curtainRZ = 0.145;

  // Bright window doorway floor strip bounds (kept free of darkening)
  const winSafeLeft = WINDOW.left + 0.06;
  const winSafeRight = WINDOW.right - 0.06;

  // Precompute room corner coordinates for subtle corner crevice enrichment
  const corners = [
    [0, 0],
    [W, 0],
    [0, D],
    [W, D],
  ];

  // Precompute wall band helper (~35 cm soft exponential crevice falloff, peak ~0.26)
  const wallFalloff = (d) => 0.20 * Math.exp(-d / 0.125) + 0.065 * Math.exp(-d / 0.34);

  for (let py = 0; py < TEX_H; py++) {
    // With texture.flipY = true, row py = 0 maps to worldZ = 0 (North / window wall)
    // and row py = TEX_H - 1 maps to worldZ = SUITE_D (South / wardrobe & D1 wall).
    const z = ((py + 0.5) / TEX_H) * D;
    const dNorth = z;
    const dSouth = D - z;

    const northBandBase = wallFalloff(dNorth);
    const southBandBase = wallFalloff(dSouth);

    // Subtle vertical drape zone mask (Z = 0.05..0.30 soft envelope)
    const zNearWindow = z < 0.68;

    // Doorway sunlight strip Z taper
    const winStripZ = z < 0.52 ? 1 - smoothstep(0.18, 0.52, z) : 0;

    for (let px = 0; px < TEX_W; px++) {
      const x = ((px + 0.5) / TEX_W) * W;
      const dLeft = x;
      const dRight = W - x;

      // ---------------------------------------------------------------------
      // 1. Perimeter wall crevice AO (~35 cm wide, rich inside all 4 corners)
      // ---------------------------------------------------------------------
      let ao = 0;

      ao = combineAO(ao, wallFalloff(dLeft));
      ao = combineAO(ao, wallFalloff(dRight));

      // Fade north-wall crevice cleanly out across the open bright window doorway
      const winOpenMask =
        smoothstep(WINDOW.left - 0.07, WINDOW.left + 0.05, x) *
        (1 - smoothstep(WINDOW.right - 0.05, WINDOW.right + 0.07, x));
      ao = combineAO(ao, northBandBase * (1 - winOpenMask));

      // Fade south-wall crevice cleanly across the open D1 lobby doorway threshold
      const d1OpenMask =
        smoothstep(ENTRY.left - 0.02, ENTRY.left + 0.06, x) *
        (1 - smoothstep(ENTRY.hinge - 0.06, ENTRY.hinge + 0.02, x));
      ao = combineAO(ao, southBandBase * (1 - 0.88 * d1OpenMask));

      // Extra soft corner pocket richness at all 4 interior room corners
      if (dLeft < 0.72 || dRight < 0.72) {
        if (dNorth < 0.72 || dSouth < 0.72) {
          for (let c = 0; c < 4; c++) {
            const r = Math.hypot(x - corners[c][0], z - corners[c][1]);
            if (r < 0.75) {
              ao = combineAO(ao, 0.095 * Math.exp(-r / 0.25));
            }
          }
        }
      }

      // ---------------------------------------------------------------------
      // 2. Bed footprint contact & under-bed occlusion + nightstand lobes
      // ---------------------------------------------------------------------
      const bedSD = signedDistRect(x, z, BED.minX, BED.maxX, BED.minZ, BED.maxZ);
      if (bedSD <= 0) {
        // Depth inward from bed edge (0 at perimeter, rising smoothly inside)
        const depthIn = -bedSD;
        const innerFill = 0.28 + 0.24 * smoothstep(0.0, 0.22, depthIn);
        // Slightly deeper toward the headboard (+X wall)
        const headBias = 0.065 * smoothstep(BED.minX, BED.maxX, x);
        ao = combineAO(ao, innerFill + headBias * smoothstep(0.0, 0.14, depthIn));
      } else if (bedSD < 0.72) {
        const bedEdge =
          0.26 * Math.exp(-bedSD / 0.048) +
          0.16 * Math.exp(-bedSD / 0.21);
        ao = combineAO(ao, bedEdge);
      }

      // Nightstands: soft pillowy offset away from the north window light
      for (let i = 0; i < NIGHTSTANDS.length; i++) {
        const ns = NIGHTSTANDS[i];
        const sx = x + 0.022;
        const sz = z - 0.020;
        const nsSD = signedDistRect(
          sx,
          sz,
          ns.minX - 0.015,
          ns.maxX + 0.015,
          ns.minZ - 0.015,
          ns.maxZ + 0.015
        );
        if (nsSD <= 0) {
          const depthIn = -nsSD;
          ao = combineAO(ao, 0.24 + 0.17 * smoothstep(0.0, 0.14, depthIn));
        } else if (nsSD < 0.42) {
          ao = combineAO(
            ao,
            0.21 * Math.exp(-nsSD / 0.055) + 0.095 * Math.exp(-nsSD / 0.165)
          );
        }
      }

      // ---------------------------------------------------------------------
      // 3. 3-Kid Royal Study Wall Contact AO (4 pilasters, 3 separate desks, 3 chairs)
      // ---------------------------------------------------------------------
      if (x < 1.32 && z > 0.35 && z < 5.05) {
        // 3a. 4 vertical fluted walnut pilasters (Z = 0.700, 2.020, 3.340, 4.660 ± 0.060, X ∈ [0, 0.115])
        if (x < 0.36) {
          for (let p = 0; p < studyPilasterZs.length; p++) {
            const pz = studyPilasterZs[p];
            if (Math.abs(z - pz) > 0.30) continue;
            const dPil = outsideDistRect(
              x,
              z,
              0,
              studyPilasterDepthX,
              pz - studyPilasterHalfZ,
              pz + studyPilasterHalfZ
            );
            if (dPil === 0) {
              ao = combineAO(ao, 0.34);
            } else if (dPil < 0.24) {
              ao = combineAO(
                ao,
                0.26 * Math.exp(-dPil / 0.032) + 0.085 * Math.exp(-dPil / 0.095)
              );
            }
          }
        }

        // 3b. 3 separate royal study desks (Z_i ∈ [1.360, 2.680, 4.000], width 1.14 m, 18 cm air gaps)
        if (x < 0.86) {
          for (let d = 0; d < STUDY_DESKS.length; d++) {
            const desk = STUDY_DESKS[d];
            const cz = desk.centerZ;
            // Strict Z cull keeps the 18 cm inter-desk air gaps bright & crisp
            if (z < desk.minZ - 0.14 || z > desk.maxZ + 0.14) continue;

            // Soft diffused under-desk shadow envelope (lightest under airy knee-well)
            const deskD = outsideDistRect(x, z, desk.minX, desk.maxX, desk.minZ, desk.maxZ);
            if (deskD === 0) {
              // Subtle depth gradient: slightly darker toward back wall, airier near front edge
              const backBias = 1 - 0.42 * smoothstep(desk.minX + 0.03, desk.maxX, x);
              const sideFeather = smoothstep(
                0.0,
                0.065,
                Math.min(z - desk.minZ, desk.maxZ - z)
              );
              const kneeWellAO = (0.085 + 0.075 * backBias) * (0.62 + 0.38 * sideFeather);
              ao = combineAO(ao, kneeWellAO);
            } else if (deskD < 0.14) {
              // Tight side/front spill so 18 cm gaps stay noticeably brighter
              ao = combineAO(ao, 0.085 * Math.exp(-deskD / 0.036));
            }

            // Right-side 2-drawer fluted pedestal (Z ∈ [Z_i + 0.24, Z_i + 0.555], X ∈ [0.065, 0.595])
            const pedMinZ = cz + 0.24;
            const pedMaxZ = cz + 0.555;
            const pedMinX = 0.065;
            const pedMaxX = 0.595;
            const pedSD = signedDistRect(x, z, pedMinX, pedMaxX, pedMinZ, pedMaxZ);
            if (pedSD <= 0) {
              const depthIn = -pedSD;
              const pedFill = 0.26 + 0.13 * smoothstep(0.0, 0.09, depthIn);
              ao = combineAO(ao, pedFill);
            } else if (pedSD < 0.13) {
              ao = combineAO(
                ao,
                0.19 * Math.exp(-pedSD / 0.028) + 0.055 * Math.exp(-pedSD / 0.075)
              );
            }

            // Crisp dark contact pools beneath the 4 pedestal saber feet
            if (z > cz + 0.20 && z < cz + 0.58) {
              const pedFootXs = [0.105, 0.555];
              const pedFootZs = [cz + 0.275, cz + 0.520];
              for (let fx = 0; fx < 2; fx++) {
                for (let fz = 0; fz < 2; fz++) {
                  const rFoot = Math.hypot(x - pedFootXs[fx], z - pedFootZs[fz]);
                  if (rFoot < 0.075) {
                    const g = rFoot / 0.021;
                    ao = combineAO(ao, 0.29 * Math.exp(-g * g));
                  }
                }
              }
            }

            // Crisp dark contact pools beneath the 2 left fluted legs (Z_i - 0.515, X = 0.105 & 0.545)
            const leftLegZ = cz - 0.515;
            if (Math.abs(z - leftLegZ) < 0.09) {
              const rLegBack = Math.hypot(x - 0.105, z - leftLegZ);
              if (rLegBack < 0.085) {
                const g = rLegBack / 0.024;
                ao = combineAO(
                  ao,
                  0.32 * Math.exp(-g * g) + 0.085 * Math.exp(-rLegBack / 0.042)
                );
              }
              const rLegFront = Math.hypot(x - 0.545, z - leftLegZ);
              if (rLegFront < 0.085) {
                const g = rLegFront / 0.024;
                ao = combineAO(
                  ao,
                  0.32 * Math.exp(-g * g) + 0.085 * Math.exp(-rLegFront / 0.042)
                );
              }
            }
          }
        }

        // 3c. 3 sculpted royal study chairs (soft radial bounce shadow + 4 brass saber feet dots)
        if (x > 0.22 && x < 1.28) {
          for (let c = 0; c < studyChairs.length; c++) {
            const ch = studyChairs[c];
            const dx = x - ch.cx;
            const dz = z - ch.cz;
            const rChair = Math.hypot(dx, dz);
            if (rChair > 0.50) continue;

            // Soft radial under-seat bounce shadow (r ≈ 0.26 m, peak opacity ~0.18)
            const nr = rChair / 0.26;
            ao = combineAO(ao, 0.18 * Math.exp(-nr * nr * 1.15));

            // 4 crisp tiny contact shadow dots right under the 4 brass saber feet
            for (let f = 0; f < chairFootOffsets.length; f++) {
              const fx = ch.cx + chairFootOffsets[f][0];
              const fz = ch.cz + chairFootOffsets[f][1];
              const rFoot = Math.hypot(x - fx, z - fz);
              if (rFoot < 0.065) {
                const g = rFoot / 0.020;
                ao = combineAO(ao, 0.29 * Math.exp(-g * g));
              }
            }
          }
        }
      }

      // ---------------------------------------------------------------------
      // 4. Wardrobe toe-kick plinth (Z = 5.489, X = 0..2.963)
      // ---------------------------------------------------------------------
      if (z > 4.78 && x < 3.55) {
        const wD = signedDistRect(x, z, WARDROBE.minX, WARDROBE.maxX, WARDROBE.minZ, D);
        if (wD <= 0) {
          const depthIn = -wD;
          // Deep recessed toe-kick darkness peaking smoothly around ~0.55–0.58
          const kickAO = 0.34 + 0.22 * smoothstep(0.0, 0.09, depthIn);
          ao = combineAO(ao, kickAO);
        } else if (wD < 0.68) {
          const frontSide =
            0.29 * Math.exp(-wD / 0.052) +
            0.135 * Math.exp(-wD / 0.21);
          ao = combineAO(ao, frontSide);
        }
      }

      // ---------------------------------------------------------------------
      // 5. Blackout curtain hem zones (Z = 0.05..0.30, left & right of WINDOW)
      // ---------------------------------------------------------------------
      if (zNearWindow) {
        // Left blackout drape stack
        if (x < WINDOW.left + 0.14) {
          const ex = (x - leftCurtainCX) / curtainRX;
          const ez = (z - curtainCZ) / curtainRZ;
          const er = Math.hypot(ex, ez);
          if (er < 1.8) {
            const pleat = 0.88 + 0.12 * Math.sin((x - leftCurtainCX) * 44.0);
            const fade = Math.exp(-er * er * 1.45);
            const doorClip = 1 - smoothstep(WINDOW.left - 0.04, WINDOW.left + 0.06, x);
            ao = combineAO(ao, 0.22 * fade * pleat * doorClip);
          }
        }
        // Right blackout drape stack
        if (x > WINDOW.right - 0.14) {
          const ex = (x - rightCurtainCX) / curtainRX;
          const ez = (z - curtainCZ) / curtainRZ;
          const er = Math.hypot(ex, ez);
          if (er < 1.8) {
            const pleat = 0.88 + 0.12 * Math.sin((x - rightCurtainCX) * 44.0);
            const fade = Math.exp(-er * er * 1.45);
            const doorClip = smoothstep(WINDOW.right - 0.06, WINDOW.right + 0.04, x);
            ao = combineAO(ao, 0.22 * fade * pleat * doorClip);
          }
        }
      }

      // ---------------------------------------------------------------------
      // 6. Subtle corner grounding near D1 architrave jambs & return pilaster
      // ---------------------------------------------------------------------
      if (z > D - 0.65 && x > d1BootLeft - 0.45) {
        const leftJambD = outsideDistRect(x, z, d1BootLeft, ENTRY.left + 0.01, D - 0.085, D);
        if (leftJambD < 0.34) {
          ao = combineAO(ao, 0.22 * Math.exp(-leftJambD / 0.075));
        }
        const rightJambD = outsideDistRect(x, z, ENTRY.hinge - 0.01, Math.min(W, d1BootRight + 0.05), D - 0.125, D);
        if (rightJambD < 0.38) {
          ao = combineAO(ao, 0.24 * Math.exp(-rightJambD / 0.08));
        }
      }

      // ---------------------------------------------------------------------
      // 7. Whisper-soft contact line right outside the 14 mm thick rug border
      // ---------------------------------------------------------------------
      const rugD = outsideDistRect(x, z, RUG.minX, RUG.maxX, RUG.minZ, RUG.maxZ);
      if (rugD > 0 && rugD < 0.12) {
        ao = combineAO(ao, 0.065 * Math.exp(-rugD / 0.032));
      }

      // Keep the sunlit window doorway floor strip crisp and completely undarkened
      if (winStripZ > 0 && x > winSafeLeft - 0.08 && x < winSafeRight + 0.08) {
        const wx =
          smoothstep(winSafeLeft - 0.08, winSafeLeft + 0.04, x) *
          (1 - smoothstep(winSafeRight - 0.04, winSafeRight + 0.08, x));
        ao *= 1 - wx * winStripZ;
      }

      // Gentle photographic ceiling (~0.58 peak under bed/wardrobe, never muddy black)
      const finalAO = ao > 0.60 ? 0.60 : ao;

      // Subtle high-frequency dither (±0.62 LSB) to eliminate 8-bit alpha banding
      const dither = (interleavedGradientNoise(px, py) - 0.5) * 1.24;
      let alpha = Math.round(finalAO * 255 + dither);
      if (alpha < 0) alpha = 0;
      else if (alpha > 255) alpha = 255;

      const idx = (py * TEX_W + px) * 4;
      data[idx] = SHADOW_R;
      data[idx + 1] = SHADOW_G;
      data[idx + 2] = SHADOW_B;
      data[idx + 3] = alpha;
    }
  }

  const texture = new THREE.DataTexture(data, TEX_W, TEX_H, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = true;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;

  return texture;
}

/**
 * Creates a crisp procedural 1024x1408 ambient occlusion overlay plane seated
 * right above the honey-oak floor (Y = 0.0014) for Villa 512 Kids Suite.
 *
 * @param {THREE.Object3D} [suite] - Optional suite root group to attach to.
 * @returns {{ group: THREE.Group, texture: THREE.DataTexture }}
 */
export function buildFloorAO(suite) {
  const group = new THREE.Group();
  group.name = 'KidsFloorAO';

  const texture = createFloorAOTexture();

  const geo = new THREE.PlaneGeometry(SUITE_W, SUITE_D);
  geo.rotateX(-Math.PI / 2);

  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
    blending: THREE.NormalBlending,
  });

  const plane = new THREE.Mesh(geo, mat);
  plane.name = 'KidsFloorAO_Plane';
  plane.position.set(SUITE_W * 0.5, FLOOR_AO_Y, SUITE_D * 0.5);
  plane.castShadow = false;
  plane.receiveShadow = false;
  plane.renderOrder = 1;

  group.add(plane);
  if (suite) suite.add(group);

  return { group, texture };
}
