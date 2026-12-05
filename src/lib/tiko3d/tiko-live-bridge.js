import { TikoLiveLipSync } from './tiko-live-lipsync.js';
import { TikoLiveMouthV2 } from './tiko-live-mouth-v2.js';
import { TikoLiveBehavior } from './tiko-live-behavior.js';

export class TikoLiveBridge {
  constructor(engine) {
    this.engine = engine;

    this.active = false;
    this.disposed = false;

    this.audio = new TikoLiveLipSync();

    this.mouth = new TikoLiveMouthV2(
      engine.mouthMeshes
    );

    this.behavior = new TikoLiveBehavior(
      state => this.setBehavior(state)
    );

    this.mouthTransition = null;
    this.resumeBlinkAfterThinking = false;

    this.audioGeneration = 0;
    this.audioQueue = Promise.resolve();
  }

  start() {
    if (this.disposed || this.active) return;

    this.active = true;

    this.behavior.start();

    this.engine.blink.enable();

    this.transitionMouth('Idle_Smile');
  }

  prepareAudio() {
    if (this.disposed) return Promise.resolve();

    return this.audio.prepare();
  }

  attachAudio(stream) {
    if (this.disposed || !this.active || !stream) {
      return Promise.resolve();
    }

    const generation = ++this.audioGeneration;

    const valid = () =>
      !this.disposed &&
      this.active &&
      generation === this.audioGeneration;

    const task = async () => {
      if (!valid()) return;

      try {
        await this.audio.attach(stream);
      } finally {
        if (!valid()) {
          this.audio.detach();
        }
      }
    };

    const pending = this.audioQueue.then(task);

    this.audioQueue = pending.catch(() => {});

    return pending;
  }

  handleEvent(event) {
    if (!this.active || this.disposed) return;

    this.behavior.handleEvent(event);
  }

  transitionMouth(name) {
    this.mouthTransition = {
      started: performance.now(),
      duration: 180,
      name,
      poses: this.engine.mouthMeshes.map(mesh =>
        Array.from(mesh.morphTargetInfluences)
      )
    };
  }

  updateMouthTransition(now) {
    const transition = this.mouthTransition;

    if (!transition) return;

    const t = Math.max(0, Math.min(
      1,
      (now - transition.started) /
        transition.duration
    ));

    const blend = t * t * (3 - 2 * t);

    this.engine.mouthMeshes.forEach(
      (mesh, meshIndex) => {
        const target =
          mesh.morphTargetDictionary[
            transition.name
          ];

        const initial =
          transition.poses[meshIndex];

        if (target === undefined || !initial) {
          return;
        }

        for (
          let i = 0;
          i < mesh.morphTargetInfluences.length;
          i++
        ) {
          const end = i === target ? 1 : 0;

          mesh.morphTargetInfluences[i] =
            initial[i] * (1 - blend) +
            end * blend;
        }
      }
    );

    if (t >= 1) {
      this.mouthTransition = null;
    }
  }

  setBehavior(state) {
    if (this.disposed) return;

    const engine = this.engine;

    const previous = engine.behavior.state;

    if (
      state === 'readyToReply' &&
      previous !== 'thinking'
    ) return;

    if (state !== previous) {
      if (state === 'thinking') {
        if (previous !== 'readyToReply') {
          this.resumeBlinkAfterThinking =
            engine.blink.autoEnabled;
        }

        engine.blink.disable();

        this.transitionMouth('Mouth_M_New');

      } else if (state === 'readyToReply') {
        engine.blink.disable();

        this.transitionMouth('Mouth_M_New');

        engine.blink.blinkOnce();

      } else if (state === 'speaking') {
        this.mouthTransition = null;

        if (!engine.blink.singleBlink) {
          engine.blink.enable();
        }

        this.transitionMouth('Mouth_M_New');

      } else {
        this.transitionMouth('Idle_Smile');

        if (
          previous === 'thinking' ||
          previous === 'readyToReply'
        ) {
          engine.blink.disable();

          if (this.resumeBlinkAfterThinking) {
            engine.blink.enable();
          }
        }
      }
    }

    engine.behavior.setState(state);

    if (!engine.motion.enabled) {
      engine.motion.enable();
    }
  }

  update(now) {
    if (this.disposed) return;

    if (
      this.active &&
      this.engine.behavior.state === 'speaking' &&
      this.audio.active
    ) {
      this.mouthTransition = null;

      if (!this.mouth.active) {
        this.mouth.start(now);
      }

      const metrics = this.audio.update(now);

      this.mouth.update(metrics, now);

    } else {
      this.mouth.stop();

      if (this.active) {
        this.audio.update(now);
      }

      this.updateMouthTransition(now);
    }
  }

  afterBlink(now) {
    if (
      this.active &&
      this.engine.behavior.state === 'speaking' &&
      !this.engine.blink.singleBlink &&
      !this.engine.blink.autoEnabled
    ) {
      this.engine.blink.enable(now);
    }
  }

  stop({ immediate = false } = {}) {
    if (this.disposed) return;

    this.active = false;
    this.audioGeneration++;

    this.behavior.stop();

    this.audio.detach();
    this.mouth.stop();

    this.engine.blink.enable();

    if (immediate) {
      this.mouthTransition = null;
      this.engine.setPose('Idle_Smile');
    } else {
      this.transitionMouth('Idle_Smile');
    }
  }

  dispose() {
    if (this.disposed) return;

    this.stop({ immediate: true });

    this.disposed = true;

    this.audioQueue.finally(() => {
      this.audio.detach();

      const context = this.audio.context;

      this.audio.context = null;

      if (context && context.state !== 'closed') {
        context.close().catch(() => {});
      }
    });
  }
}
