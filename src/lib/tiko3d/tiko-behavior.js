import { TIKO_DEBUG } from './tiko-debug.js';

export class TikoBehavior {
  constructor(motion) {
    this.motion = motion;
    this.state = 'idle';

    this.profiles = {
      idle: {
        floating: 1.0,
        yaw: 1.0,
        pitch: 1.0,
        roll: 1.0,
        pitchOffset: 0,
        rollOffset: 0
      },

      listening: {
        floating: 0.4,
        yaw: 0.2,
        pitch: 0.2,
        roll: 0.15,
        pitchOffset: 1.5,
        rollOffset: 2.5
      },

      thinking: {
        floating: 0.4,
        yaw: 0.15,
        pitch: 0.15,
        roll: 0.15,
        pitchOffset: -3.0,
        rollOffset: 0
      },

      readyToReply: {
        floating: 0.4,
        yaw: 0.15,
        pitch: 0.15,
        roll: 0.15,
        pitchOffset: 0,
        rollOffset: 0
      },

      speaking: {
        floating: 0.7,
        yaw: 0.5,
        pitch: 0.5,
        roll: 0.4,
        pitchOffset: 0,
        rollOffset: 0
      }
    };
  }

  setState(state) {
    const profile = this.profiles[state];

    if (!profile) return;

    // Do not change posture within the same session.
    if (state === this.state) return;

    const nextProfile = { ...profile };

    if (state === 'listening') {
      const random = Math.random();

      if (random < 0.4) {
        nextProfile.rollOffset = 2.5;
      } else if (random < 0.8) {
        nextProfile.rollOffset = -2.5;
      } else {
        nextProfile.rollOffset = 0;
      }

      TIKO_DEBUG && console.log(
        'Listening posture:',
        nextProfile.rollOffset
      );
    }

    this.state = state;
    this.motion.setProfile(nextProfile);

    TIKO_DEBUG && console.log('Tiko behavior:', state);
  }
}
