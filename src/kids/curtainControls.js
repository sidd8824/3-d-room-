import { WINDOW } from './layout.js';

const MODES = ['open', 'semi', 'closed'];
const OPEN_TARGETS = {
  open: 1.0,
  semi: 0.45,
  closed: 0.0,
};

const EPSILON = 0.0005;
const NORMAL_DELTA_THRESHOLD = 0.0005;
const DAMP_RATE = 5.6;
const SEAM_OVERLAP = 0.004; // 4 mm past center per panel -> zero center daylight gap
const MAX_HEM_LAG = 0.03;   // subtle weighted-hem inertia while gliding

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function applyMat4X(m, x, y, z) {
  return m[0] * x + m[4] * y + m[8] * z + m[12];
}
function applyMat4Y(m, x, y, z) {
  return m[1] * x + m[5] * y + m[9] * z + m[13];
}
function applyMat4Z(m, x, y, z) {
  return m[2] * x + m[6] * y + m[10] * z + m[14];
}

function collectActiveVertices(geometry, vertexCount) {
  const index = geometry.index;
  if (!index) {
    const all = new Uint32Array(vertexCount);
    for (let i = 0; i < vertexCount; i++) all[i] = i;
    return all;
  }
  const seen = new Uint8Array(vertexCount);
  const arr = index.array;
  const list = [];
  for (let i = 0; i < arr.length; i++) {
    const vi = arr[i];
    if (!seen[vi]) {
      seen[vi] = 1;
      list.push(vi);
    }
  }
  return Uint32Array.from(list);
}

function buildPanelData(entries, sideSign, windowCenter) {
  // sideSign: +1 for LEFT panel (extends toward +X), -1 for RIGHT panel (extends toward -X)
  const count = entries.length;
  if (count === 0) return null;

  let anchorX = sideSign > 0 ? Infinity : -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let sumZ = 0;

  for (let i = 0; i < count; i++) {
    const e = entries[i];
    if (sideSign > 0 ? e.wx < anchorX : e.wx > anchorX) anchorX = e.wx;
    if (e.wy < minY) minY = e.wy;
    if (e.wy > maxY) maxY = e.wy;
    sumZ += e.wz;
  }

  const heightSpan = Math.max(maxY - minY, 1e-4);
  const meanZ = sumZ / count;
  const band = Math.min(0.18, heightSpan * 0.1);

  let innerTopX = sideSign > 0 ? -Infinity : Infinity;
  let innerBotX = sideSign > 0 ? -Infinity : Infinity;
  let innerFallbackX = sideSign > 0 ? -Infinity : Infinity;

  for (let i = 0; i < count; i++) {
    const e = entries[i];
    if (sideSign > 0 ? e.wx > innerFallbackX : e.wx < innerFallbackX) {
      innerFallbackX = e.wx;
    }
    if (e.wy >= maxY - band) {
      if (sideSign > 0 ? e.wx > innerTopX : e.wx < innerTopX) innerTopX = e.wx;
    }
    if (e.wy <= minY + band) {
      if (sideSign > 0 ? e.wx > innerBotX : e.wx < innerBotX) innerBotX = e.wx;
    }
  }

  if (!Number.isFinite(innerTopX)) innerTopX = innerFallbackX;
  if (!Number.isFinite(innerBotX)) innerBotX = innerFallbackX;

  const spanTop = Math.max(Math.abs(innerTopX - anchorX), 1e-4);
  const spanBot = Math.max(Math.abs(innerBotX - anchorX), 1e-4);
  const seamTargetX = windowCenter + sideSign * SEAM_OVERLAP;
  const closedSpan = Math.max(Math.abs(seamTargetX - anchorX), 1e-4);

  const indices = new Uint32Array(count);
  const baseWX = new Float32Array(count);
  const baseWY = new Float32Array(count);
  const baseWZ = new Float32Array(count);
  const uNorm = new Float32Array(count);
  const yNorm = new Float32Array(count);
  const closedRatio = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const e = entries[i];
    const yn = clamp((e.wy - minY) / heightSpan, 0, 1);
    const spanAtY = spanBot + (spanTop - spanBot) * yn;
    indices[i] = e.vi;
    baseWX[i] = e.wx;
    baseWY[i] = e.wy;
    baseWZ[i] = e.wz;
    yNorm[i] = yn;
    uNorm[i] = clamp(Math.abs(e.wx - anchorX) / spanAtY, 0, 1);
    closedRatio[i] = closedSpan / spanAtY;
  }

  return {
    count,
    sideSign,
    anchorX,
    meanZ,
    indices,
    baseWX,
    baseWY,
    baseWZ,
    uNorm,
    yNorm,
    closedRatio,
  };
}

/**
 * Creates a smooth horizontal drapery controller for `Drapes_Outer` inside `drapeRoot`.
 * Splits the active geometry into anchored LEFT and RIGHT panels in world space so
 * `drapeRoot` rotation/scaling are handled cleanly, then damps vertices inward toward
 * the window center seam with gentle pleat relaxation and subtle weighted-hem inertia.
 *
 * @param {import('three').Object3D} drapeRoot
 * @returns {{ readonly state: 'open'|'semi'|'closed', setState(mode: string): void, toggle(): string, update(dt: number): boolean }}
 */
export function createCurtainController(drapeRoot) {
  let currentMode = 'open';
  let targetOpen = OPEN_TARGETS.open;
  let openAmount = OPEN_TARGETS.open;
  let lastNormalOpen = OPEN_TARGETS.open;
  let hemLag = 0;

  let outerMesh = null;
  if (drapeRoot) {
    drapeRoot.traverse((obj) => {
      if (obj.isMesh && obj.name === 'Drapes_Outer') {
        outerMesh = obj;
      }
    });
  }

  if (!outerMesh || !outerMesh.geometry || !outerMesh.geometry.attributes?.position) {
    return {
      get state() {
        return currentMode;
      },
      setState(mode) {
        if (Object.prototype.hasOwnProperty.call(OPEN_TARGETS, mode)) {
          currentMode = mode;
          targetOpen = OPEN_TARGETS[mode];
          openAmount = targetOpen;
        }
      },
      toggle() {
        const next = MODES[(MODES.indexOf(currentMode) + 1) % MODES.length];
        this.setState(next);
        return currentMode;
      },
      update() {
        return false;
      },
    };
  }

  // Clone geometry so we never mutate shared GLB buffers
  const geometry = outerMesh.geometry.clone();
  outerMesh.geometry = geometry;

  const posAttr = geometry.attributes.position;
  const posArray = posAttr.array;
  const basePositions = new Float32Array(posArray);
  const normAttr = geometry.attributes.normal;
  const baseNormals = normAttr ? new Float32Array(normAttr.array) : null;

  drapeRoot.updateMatrixWorld(true);
  const worldMat = outerMesh.matrixWorld.clone();
  const invWorldMat = worldMat.clone().invert();
  const wm = worldMat.elements;
  const im = invWorldMat.elements;

  const windowCenter = (WINDOW.left + WINDOW.right) * 0.5;
  const activeVerts = collectActiveVertices(geometry, posAttr.count);
  const leftEntries = [];
  const rightEntries = [];

  for (let i = 0; i < activeVerts.length; i++) {
    const vi = activeVerts[i];
    const i3 = vi * 3;
    const lx = basePositions[i3];
    const ly = basePositions[i3 + 1];
    const lz = basePositions[i3 + 2];
    const wx = applyMat4X(wm, lx, ly, lz);
    const wy = applyMat4Y(wm, lx, ly, lz);
    const wz = applyMat4Z(wm, lx, ly, lz);
    const entry = { vi, wx, wy, wz };
    if (wx < windowCenter) {
      leftEntries.push(entry);
    } else {
      rightEntries.push(entry);
    }
  }

  const panels = [
    buildPanelData(leftEntries, +1, windowCenter),
    buildPanelData(rightEntries, -1, windowCenter),
  ].filter(Boolean);

  function deformPanel(panel, draw, lag) {
    const {
      count,
      sideSign,
      anchorX,
      meanZ,
      indices,
      baseWX,
      baseWY,
      baseWZ,
      uNorm,
      yNorm,
      closedRatio,
    } = panel;

    for (let i = 0; i < count; i++) {
      const u = uNorm[i];
      const yn = yNorm[i];
      const wx0 = baseWX[i];
      const wy0 = baseWY[i];
      const wz0 = baseWZ[i];

      // Stretch panel horizontally from its fixed outer wall anchor toward center seam
      const stretch = 1 + (closedRatio[i] - 1) * draw;
      let wx = anchorX + (wx0 - anchorX) * stretch;

      // Subtle weighted-hem drag while the curtain is actively gliding (zero at rest)
      if (lag !== 0) {
        wx -= sideSign * lag * u * (1 - yn);
      }

      // Gently relax pleat depth as folded cloth stretches wide across the window
      const pleatScale = 1 - draw * (0.14 + 0.14 * u);
      const wz = meanZ + (wz0 - meanZ) * pleatScale;

      const i3 = indices[i] * 3;
      posArray[i3] = applyMat4X(im, wx, wy0, wz);
      posArray[i3 + 1] = applyMat4Y(im, wx, wy0, wz);
      posArray[i3 + 2] = applyMat4Z(im, wx, wy0, wz);
    }
  }

  function applyDeformation(open, lag, recomputeNormals) {
    const isExactRestOpen = open >= 1.0 && Math.abs(lag) < 1e-5;
    if (isExactRestOpen) {
      posArray.set(basePositions);
      posAttr.needsUpdate = true;
      if (baseNormals && normAttr && recomputeNormals) {
        normAttr.array.set(baseNormals);
        normAttr.needsUpdate = true;
        lastNormalOpen = open;
      }
      return;
    }

    const draw = 1 - open;
    for (let p = 0; p < panels.length; p++) {
      deformPanel(panels[p], draw, lag);
    }
    posAttr.needsUpdate = true;

    if (recomputeNormals) {
      geometry.computeVertexNormals();
      lastNormalOpen = open;
    }
  }

  function setState(mode) {
    if (!Object.prototype.hasOwnProperty.call(OPEN_TARGETS, mode)) return;
    currentMode = mode;
    targetOpen = OPEN_TARGETS[mode];
  }

  function toggle() {
    const idx = MODES.indexOf(currentMode);
    const next = MODES[(idx + 1) % MODES.length];
    setState(next);
    return currentMode;
  }

  function update(dt) {
    const diff = targetOpen - openAmount;
    const absDiff = Math.abs(diff);
    const hasLag = Math.abs(hemLag) > 0.0005;

    if (absDiff <= EPSILON && !hasLag) {
      if (openAmount !== targetOpen || hemLag !== 0) {
        openAmount = targetOpen;
        hemLag = 0;
        applyDeformation(openAmount, 0, true);
        return true;
      }
      return false;
    }

    const clampedDt = clamp(typeof dt === 'number' && Number.isFinite(dt) ? dt : 0, 0, 0.1);
    if (clampedDt <= 0) {
      return true;
    }

    const prevOpen = openAmount;
    const alpha = 1 - Math.exp(-clampedDt * DAMP_RATE);
    openAmount += diff * alpha;

    if (Math.abs(targetOpen - openAmount) <= EPSILON) {
      openAmount = targetOpen;
    }

    // Track velocity for subtle bottom-hem inertia; damp smoothly back to zero at rest
    const drawVelocity = (prevOpen - openAmount) / clampedDt;
    const targetLag = absDiff <= EPSILON ? 0 : clamp(drawVelocity * 0.018, -MAX_HEM_LAG, MAX_HEM_LAG);
    const lagAlpha = 1 - Math.exp(-clampedDt * 12);
    hemLag += (targetLag - hemLag) * lagAlpha;
    if (openAmount === targetOpen && Math.abs(hemLag) <= 0.0005) {
      hemLag = 0;
    }

    const settled = openAmount === targetOpen && hemLag === 0;
    const normalDelta = Math.abs(openAmount - lastNormalOpen);
    const recomputeNormals = settled || normalDelta >= NORMAL_DELTA_THRESHOLD;

    applyDeformation(openAmount, hemLag, recomputeNormals);
    return true;
  }

  return {
    get state() {
      return currentMode;
    },
    setState,
    toggle,
    update,
  };
}
