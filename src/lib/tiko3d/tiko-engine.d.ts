export type TikoMode = 'floating' | 'working';

export interface TikoEngineOptions {
  mode?: TikoMode;
  visible?: boolean;
}

export class TikoEngine {
  constructor(
    container: HTMLElement,
    options?: TikoEngineOptions
  );

  readonly ready: boolean;
  readonly disposed: boolean;

  initialize(): Promise<void>;
  setMode(mode: TikoMode): void;
  setVisible(visible: boolean): void;
  startLiveVoice(): void;
  prepareLiveAudio(): Promise<void>;
  attachLiveAudio(stream: MediaStream): Promise<void>;
  handleLiveEvent(event: {
    type: string;
    item?: { type?: string };
  }): void;
  stopLiveVoice(): void;
  resize(): void;
  hitTest(clientX: number, clientY: number): boolean;
  dispose(): void;
}
