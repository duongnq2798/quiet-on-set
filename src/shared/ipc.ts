// The only shapes that cross the main ↔ renderer boundary. Nothing else does.

export const CH = {
  hasKey: 'app:has-key',
  start: 'take:start',
  stop: 'take:stop',
  status: 'take:status',
  sample: 'take:sample',
  validation: 'take:validation',
  preview: 'take:preview',
  insights: 'take:insights',
} as const;

export type TakePhase = 'opening' | 'running' | 'stopped' | 'error';
export type TakeErrorKind = 'no-key' | 'auth' | 'credits' | 'network' | 'camera' | 'start-timeout' | 'sdk';

export interface TakeStatus {
  phase: TakePhase;
  errorKind?: TakeErrorKind;
  detail?: string;
}

/** One chest-trace sample. tMs is the SDK timestamp converted to milliseconds. */
export interface ChestSample {
  tMs: number;
  chest: number;
}

export interface PreviewFrame {
  w: number;
  h: number;
  rgba: Uint8Array;
}

export interface QosBridge {
  hasKey(): Promise<boolean>;
  /** Resolves false when a take is already active or could not start. */
  startTake(): Promise<boolean>;
  stopTake(): Promise<void>;
  onStatus(cb: (s: TakeStatus) => void): () => void;
  onSample(cb: (s: ChestSample) => void): () => void;
  onValidation(cb: (code: number) => void): () => void;
  onPreview(cb: (f: PreviewFrame) => void): () => void;
  onInsights(cb: (count: number) => void): () => void;
}
