import { TIKO_DEBUG } from './tiko-debug.js';

import { TikoPhoneticDiagnostics } from './tiko-phonetic-diagnostics.js';

export class TikoLiveLipSync {
  constructor() {
    this.context = null;
    this.source = null;
    this.analyser = null;

    this.waveform = null;
    this.spectrum = null;

    this.active = false;
    this.lastLog = 0;
    this.phonetics = new TikoPhoneticDiagnostics();

    this.metrics = {
      rms: 0,
      db: -100,
      low: 0,
      mid: 0,
      high: 0
    };
  }

  async prepare() {
    if (!this.context) {
      this.context = new AudioContext();
    }

    const context = this.context;

    if (context.state === 'suspended') {
      await context.resume();
    }

    if (
      this.context !== context ||
      context.state === 'closed'
    ) {
      throw new Error('Tiko audio context was released.');
    }
  }

  async attach(stream) {
    const preparation = this.prepare();
    const context = this.context;

    await preparation;

    if (
      !context ||
      this.context !== context ||
      context.state === 'closed'
    ) return;

    this.detach();

    this.source =
      this.context.createMediaStreamSource(stream);

    this.analyser =
      this.context.createAnalyser();

    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.25;

    this.source.connect(this.analyser);

    this.waveform = new Float32Array(
      this.analyser.fftSize
    );

    this.spectrum = new Float32Array(
      this.analyser.frequencyBinCount
    );

    this.active = true;

    TIKO_DEBUG && console.log(
      'PASS: Tiko live audio analyzer attached',
      this.context.sampleRate
    );
  }

  bandEnergy(minHz, maxHz) {
    const hzPerBin =
      this.context.sampleRate /
      this.analyser.fftSize;

    const start = Math.max(
      0,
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

    return count ? Math.sqrt(sum / count) : 0;
  }

  update(now = performance.now()) {
    if (!this.active || !this.analyser) return;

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

    this.metrics = {
      rms,
      db,
      low: this.bandEnergy(150, 600),
      mid: this.bandEnergy(600, 2500),
      high: this.bandEnergy(2500, 6000)
    };

    if (now - this.lastLog >= 250) {
      this.lastLog = now;

      TIKO_DEBUG && console.log('[Tiko Live Audio]', {
        rms: Number(rms.toFixed(4)),
        db: Number(db.toFixed(1)),
        low: Number(this.metrics.low.toFixed(4)),
        mid: Number(this.metrics.mid.toFixed(4)),
        high: Number(this.metrics.high.toFixed(4))
      });
    }

    this.phonetics.update(
      performance.now(),
      this
    );

    const bands = [
      [80, 300],
      [300, 500],
      [500, 800],
      [800, 1200],
      [1200, 1800],
      [1800, 2800],
      [2800, 4500],
      [4500, 7000]
    ];

    const energies = bands.map(
      ([min, max]) =>
        Math.pow(this.bandEnergy(min, max), 2)
    );

    const total = energies.reduce(
      (sum, value) => sum + value, 0
    );

    this.metrics.nasalRatio =
      total > 0 ? energies[0] / total : 0;

    return this.metrics;
  }

  release() {
    this.detach();

    const context = this.context;
    this.context = null;

    if (context && context.state !== 'closed') {
      context.close().catch(() => {});
    }
  }

  detach() {
    if (this.phonetics.recording) {
      this.phonetics.stop();
    }
    this.active = false;

    if (this.source) {
      this.source.disconnect();
      this.source = null;
    }

    if (this.analyser) {
      this.analyser.disconnect();
      this.analyser = null;
    }

    this.waveform = null;
    this.spectrum = null;

    this.metrics = {
      rms: 0,
      db: -100,
      low: 0,
      mid: 0,
      high: 0
    };
  }
}
