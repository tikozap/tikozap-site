export type TikoMode = 'floating' | 'working';

export interface TikoEngineOptions {
  mode?: TikoMode;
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
  resize(): void;
  hitTest(clientX: number, clientY: number): boolean;
  dispose(): void;
}
