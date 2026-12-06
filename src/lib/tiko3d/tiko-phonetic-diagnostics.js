import { TIKO_DEBUG } from './tiko-debug.js';

export class TikoPhoneticDiagnostics {

  constructor() {
    this.recording = false;
    this.records = [];
    this.started = 0;
    this.label = '';
  }

  start(label = 'test') {
    this.records = [];
    this.label = label;
    this.started = performance.now();
    this.recording = true;

    TIKO_DEBUG && console.log(
      'PASS: Phonetic recording started:',
      label
    );
  }

  update(now, audio) {

    if (!this.recording) return;
    if (!audio.active || !audio.spectrum) return;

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
        Math.pow(audio.bandEnergy(min, max), 2)
    );

    const total = energies.reduce(
      (sum, value) => sum + value,
      0
    );

    const ratios = energies.map(value =>
      Number(
        (total > 0 ? value / total : 0).toFixed(5)
      )
    );

    const mouth = window.tikoLiveMouth;

    this.records.push({
      ms: Math.round(now - this.started),
      db: Number(audio.metrics.db.toFixed(2)),
      bands: energies.map(
        value => Number(value.toExponential(5))
      ),
      ratios,
      opening: Number(
        (mouth?.opening ?? 0).toFixed(4)
      ),
      shapes: mouth?.shapeWeights?.map(
        value => Number(value.toFixed(4))
      ) ?? []
    });

    if (this.records.length >= 12000) {
      this.stop();
    }
  }

  stop() {
    this.recording = false;

    const speech = this.records.filter(
      row => row.db > -45
    );

    const summary = {
      label: this.label,
      samples: this.records.length,
      speechFrames: speech.length,
      peakDb: this.records.length
        ? Math.max(...this.records.map(row => row.db))
        : null
    };

    TIKO_DEBUG && console.log(
      '[Tiko Phonetic Summary]',
      summary
    );

    return summary;
  }

}
