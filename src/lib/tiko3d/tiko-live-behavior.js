import { TIKO_DEBUG } from './tiko-debug.js';

export class TikoLiveBehavior {
  constructor(setState) {
    this.setState = setState;
    this.active = false;
    this.state = 'idle';
    this.userSpeaking = false;
    this.thinkingTimer = null;
    this.thinkingDelay = 800;
  }

  clearThinkingTimer() {
    if (this.thinkingTimer !== null) {
      clearTimeout(this.thinkingTimer);
      this.thinkingTimer = null;
    }
  }

  start() {
    if (this.active) return;

    this.clearThinkingTimer();
    this.active = true;
    this.userSpeaking = false;
    this.transition('idle');
  }

  stop() {
    this.clearThinkingTimer();
    this.active = false;
    this.userSpeaking = false;
    this.transition('idle');
  }

  transition(state) {
    this.state = state;
    this.setState(state);

    TIKO_DEBUG && console.log('[Tiko Live Behavior]', state);
  }

  handleEvent(event) {
    if (!this.active) return;

    switch (event.type) {
      case 'input_audio_buffer.speech_started':
        this.clearThinkingTimer();
        this.userSpeaking = true;
        this.transition('listening');
        break;

      case 'input_audio_buffer.speech_stopped':
        this.clearThinkingTimer();
        this.userSpeaking = false;

        this.thinkingTimer = setTimeout(() => {
          this.thinkingTimer = null;

          if (
            this.active &&
            !this.userSpeaking &&
            this.state === 'listening'
          ) {
            this.transition('thinking');
          }
        }, this.thinkingDelay);

        break;

      case 'response.output_item.added':
        if (
          !this.userSpeaking &&
          this.state === 'thinking' &&
          event.item?.type === 'message'
        ) {
          this.transition('readyToReply');
        }
        break;

      case 'output_audio_buffer.started':
        this.clearThinkingTimer();

        if (!this.userSpeaking) {
          this.transition('speaking');
        }
        break;

      case 'output_audio_buffer.stopped':
      case 'output_audio_buffer.cleared':
        if (
          !this.userSpeaking &&
          this.state === 'speaking'
        ) {
          this.transition('idle');
        }
        break;

      case 'error':
        this.clearThinkingTimer();

        if (!this.userSpeaking) {
          this.transition('idle');
        }
        break;
    }
  }
}
