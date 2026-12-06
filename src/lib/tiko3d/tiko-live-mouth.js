import { TIKO_DEBUG } from './tiko-debug.js';

const OPEN_DB = -44;
const CLOSE_DB = -48;
const FULL_DB = -15;

const MAX_OPEN = 0.80;
const ATTACK = 0.035;
const RELEASE = 0.065;

const SHAPE_SMOOTHING = 0.045;

const SHAPES = [
  'Mouth_A',
  'Mouth_O',
  'Mouth_E',
  'Mouth_U',
  'Mouth_F'
];

const clamp = (v, min = 0, max = 1) =>
  Math.max(min, Math.min(max, v));

export class TikoLiveMouth {
  constructor(mouthMeshes) {
    this.mouthMeshes = mouthMeshes;

    this.active = false;
    this.speechDetected = false;
    this.opening = 0;
    this.lastUpdate = null;

    this.shapeWeights = [1, 0, 0, 0, 0];
  }

  start(now = performance.now()) {
    if (this.active) return;

    this.active = true;
    this.speechDetected = false;
    this.opening = 0;
    this.lastUpdate = now;

    this.shapeWeights = [1, 0, 0, 0, 0];

    TIKO_DEBUG && console.log('[Tiko Live Mouth] Started');
  }

  stop() {
    if (!this.active) return;

    this.active = false;
    this.speechDetected = false;
    this.opening = 0;
    this.lastUpdate = null;

    TIKO_DEBUG && console.log('[Tiko Live Mouth] Stopped');
  }

  estimateShapes(metrics) {
    const low = metrics?.low ?? 0;
    const mid = metrics?.mid ?? 0;
    const high = metrics?.high ?? 0;

    const total = low + mid + high;

    if (total < 0.00001) {
      return [1, 0, 0, 0, 0];
    }

    const l = low / total;
    const m = mid / total;
    const h = high / total;

    const intensity = clamp(
      ((metrics?.db ?? -100) - CLOSE_DB) /
      (FULL_DB - CLOSE_DB)
    );

    const a =
      0.25 + 0.85 * intensity * (1 - h);

    const o =
      1.8 * clamp((l - 0.45) / 0.55) *
      (0.5 + 0.5 * intensity);

    const e =
      1.8 * clamp((m - 0.25) / 0.75);

    const u =
      1.4 * clamp((l - 0.55) / 0.45) *
      (1 - intensity);

    const f =
      2.2 * clamp((h - 0.15) / 0.85);

    const scores = [a, o, e, u, f];

    const sum = scores.reduce(
      (total, value) => total + value,
      0
    );

    return scores.map(value => value / sum);
  }

  update(metrics, now = performance.now()) {
    if (!this.active) return;

    const dt = Math.max(
      0,
      Math.min(
        0.1,
        (now - this.lastUpdate) / 1000
      )
    );

    this.lastUpdate = now;

    const db = metrics?.db ?? -100;

    if (this.speechDetected) {
      if (db <= CLOSE_DB) {
        this.speechDetected = false;
      }
    } else if (db >= OPEN_DB) {
      this.speechDetected = true;
    }

    let target = 0;

    if (this.speechDetected) {
      const normalized = clamp(
        (db - CLOSE_DB) /
        (FULL_DB - CLOSE_DB)
      );

      target =
        MAX_OPEN * Math.pow(normalized, 0.7);
    }

    const timeConstant =
      target > this.opening
        ? ATTACK
        : RELEASE;

    const blend =
      1 - Math.exp(-dt / timeConstant);

    this.opening +=
      (target - this.opening) * blend;

    if (this.opening < 0.005) {
      this.opening = 0;
    }

    // Adaptive articulation.
    // Preserve the approved opening envelope.

    if (this.speechDetected) {
      const desired = this.estimateShapes(metrics);

      const shapeBlend =
        1 - Math.exp(-dt / SHAPE_SMOOTHING);

      for (let i = 0; i < SHAPES.length; i++) {
        this.shapeWeights[i] +=
          (desired[i] - this.shapeWeights[i]) *
          shapeBlend;
      }
    }

    this.applyPose();
  }

  applyPose() {
    for (const mesh of this.mouthMeshes) {
      const dict = mesh.morphTargetDictionary;
      const weights = mesh.morphTargetInfluences;

      const closedIndex = dict['Mouth_M_New'];

      if (closedIndex === undefined) continue;

      weights.fill(0);

      let applied = 0;

      for (let i = 0; i < SHAPES.length; i++) {
        const index = dict[SHAPES[i]];

        if (index === undefined) continue;

        const weight =
          this.opening * this.shapeWeights[i];

        weights[index] = weight;

        applied += weight;
      }

      weights[closedIndex] =
        clamp(1 - applied);
    }
  }
}
