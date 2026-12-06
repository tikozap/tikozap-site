import { TIKO_DEBUG } from './tiko-debug.js';

export class TikoClosureAnalyzer {
  constructor() {
    this.analyser = null;
    this.waveform = null;
    this.spectrum = null;
    this.sampleRate = 0;

    this.recording = false;
    this.records = [];
    this.started = 0;
    this.previousDb = null;
  }

  attach(context, source) {
    this.detach();

    this.sampleRate = context.sampleRate;

    this.analyser = context.createAnalyser();

    this.analyser.fftSize = 512;
    this.analyser.smoothingTimeConstant = 0;

    source.connect(this.analyser);

    this.waveform = new Float32Array(
      this.analyser.fftSize
    );

    this.spectrum = new Float32Array(
      this.analyser.frequencyBinCount
    );

    TIKO_DEBUG && console.log(
      'PASS: Short-window closure analyzer attached'
    );
  }

  bandEnergy(minHz, maxHz) {
    const hzPerBin =
      this.sampleRate / this.analyser.fftSize;

    const start = Math.max(
      1,
      Math.ceil(minHz / hzPerBin)
    );

    const end = Math.min(
      this.spectrum.length - 1,
      Math.floor(maxHz / hzPerBin)
    );

    let sum = 0;
    let count = 0;

    for (let i = start; i <= end; i++) {
      const db = this.spectrum[i];

      if (Number.isFinite(db)) {
        sum += Math.pow(10, db / 10);
      }

      count++;
    }

    return count ? sum / count : 0;
  }

  start() {
    this.records = [];
    this.previousDb = null;
    this.started = performance.now();
    this.recording = true;

    TIKO_DEBUG && console.log('PASS: Closure recording started');
  }

  stop() {
    this.recording = false;

    TIKO_DEBUG && console.log(
      'PASS: Closure recording stopped',
      this.records.length,
      'samples'
    );

    return this.records;
  }

  update(now, normalMetrics) {
    if (!this.recording || !this.analyser) return;

    this.analyser.getFloatTimeDomainData(
      this.waveform
    );

    this.analyser.getFloatFrequencyData(
      this.spectrum
    );

    let sum = 0;

    for (const sample of this.waveform) {
      sum += sample * sample;
    }

    const rms = Math.sqrt(
      sum / this.waveform.length
    );

    const db = 20 * Math.log10(
      Math.max(rms, 0.00001)
    );

    const low = this.bandEnergy(90, 400);
    const mid = this.bandEnergy(400, 2500);
    const high = this.bandEnergy(2500, 6000);

    const total = low + mid + high;

    const deltaDb = this.previousDb === null
      ? 0
      : db - this.previousDb;

    this.previousDb = db;

    this.records.push({
      ms: Math.round(now - this.started),
      db: Number(db.toFixed(2)),
      normalDb: Number(
        (normalMetrics?.db ?? -100).toFixed(2)
      ),
      deltaDb: Number(deltaDb.toFixed(2)),
      low: Number(low.toExponential(4)),
      mid: Number(mid.toExponential(4)),
      high: Number(high.toExponential(4)),
      lowRatio: Number(
        (total ? low / total : 0).toFixed(4)
      ),
      midRatio: Number(
        (total ? mid / total : 0).toFixed(4)
      ),
      highRatio: Number(
        (total ? high / total : 0).toFixed(4)
      )
    });

    if (this.records.length >= 12000) {
      this.stop();
    }
  }

  detach() {
    this.recording = false;

    if (this.analyser) {
      this.analyser.disconnect();
      this.analyser = null;
    }

    this.waveform = null;
    this.spectrum = null;
  }
}
