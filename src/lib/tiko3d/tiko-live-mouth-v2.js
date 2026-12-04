import { TikoLiveMouth } from './tiko-live-mouth.js';

const NASAL_ENTER = 0.94;
const NASAL_EXIT = 0.85;
const NASAL_HOLD = 60;

export class TikoLiveMouthV2 extends TikoLiveMouth {

  constructor(mouthMeshes) {
    super(mouthMeshes);
    this.nasalSince = null;
    this.nasalClosed = false;
  }

  start(now = performance.now()) {
    if (this.active) return;
    this.nasalSince = null;
    this.nasalClosed = false;
    super.start(now);
  }

  stop() {
    this.nasalSince = null;
    this.nasalClosed = false;
    super.stop();
  }

  estimateShapes(metrics) {
    const ratio = metrics?.nasalRatio ?? 0;
    const low = metrics?.low ?? 0;
    const mid = metrics?.mid ?? 0;
    const high = metrics?.high ?? 0;

    const totalEnergy = low + mid + high;
    const highRatio = totalEnergy > 0
      ? high / totalEnergy
      : 0;

    // Experimental rounded-vowel selection.
    if (
      ratio >= 0.55 &&
      ratio <= 0.80 &&
      highRatio < 0.08
    ) {
      return [0.05, 0.90, 0.02, 0.03, 0];
    }

    const scores = super.estimateShapes(metrics);

    const sharpened = scores.map(
      value => Math.pow(value, 4)
    );

    const total = sharpened.reduce(
      (sum, value) => sum + value, 0
    );

    if (total <= 0) return [1, 0, 0, 0, 0];

    return sharpened.map(value => value / total);
  }

  update(metrics, now = performance.now()) {
    if (!this.active) return;

    const ratio = metrics?.nasalRatio ?? 0;
    const db = metrics?.db ?? -100;

    if (db < -44) {
      this.nasalSince = null;
      this.nasalClosed = false;

    } else if (this.nasalClosed) {

      if (ratio < NASAL_EXIT) {
        this.nasalClosed = false;
        this.nasalSince = null;
      }

    } else if (ratio >= NASAL_ENTER) {

      if (this.nasalSince === null) {
        this.nasalSince = now;
      }

      if (now - this.nasalSince >= NASAL_HOLD) {
        this.nasalClosed = true;
      }

    } else {
      this.nasalSince = null;
    }

    if (this.nasalClosed) {
      this.opening = 0;
      this.lastUpdate = now;
      this.applyPose();
      return;
    }

    // Rapid closure during brief low-energy intervals.
    if (db <= -46) {
      this.opening = 0;
      this.speechDetected = false;
      this.lastUpdate = now;
      this.applyPose();
      return;
    }

    // Select the detected shape immediately
    // when a new audible speech segment begins.
    if (!this.speechDetected && db >= -44) {
      this.shapeWeights = this.estimateShapes(metrics);
    }

    super.update(metrics, now);
  }

}
