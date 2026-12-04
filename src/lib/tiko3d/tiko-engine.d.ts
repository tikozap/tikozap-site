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
  resize(): void;
  hitTest(clientX: number, clientY: number): boolean;
  dispose(): void;
}
