// One take = one SmartSpectra SDK instance. Hard stop 34 s after running (the SDK's
// auto LLM insight first fired ~41 s into a session in the spike). No electron/SDK imports
// here so it can be tested with a fake.
import type { ChestSample, PreviewFrame, TakeErrorKind, TakeStatus } from '../shared/ipc';
import { previewFrame } from './preview';

export interface SdkLike {
  on(event: string, cb: (...args: any[]) => void): unknown;
  useCamera(selection: unknown, opts: { width: number; height: number; fps: number }): unknown;
  start(): void;
  stopAsync(): Promise<void>;
  destroy(): Promise<void>;
}

export interface SdkFactory {
  hasCamera(): boolean;
  camera(): unknown;
  create(apiKey: string): SdkLike;
  decode(buf: Uint8Array): ChestSample[];
}

export interface TakeSink {
  status(s: TakeStatus): void;
  sample(s: ChestSample): void;
  validation(code: number): void;
  preview(f: PreviewFrame): void;
  insights(count: number): void;
}

export const SESSION = {
  maxRunningMs: 34_000,
  startTimeoutMs: 30_000,
  previewRunningMs: 7_000,
  previewIntervalMs: 100,
  previewWidth: 160,
  camera: { width: 1280, height: 720, fps: 30 },
} as const;

const RUNNING = 3;

export function errorKindFor(code: unknown): TakeErrorKind {
  switch (Number(code)) {
    case 2: return 'auth';
    case 4: return 'credits';
    case 5:
    case 6: return 'network';
    case 7: return 'camera';
    default: return 'sdk';
  }
}

export class TakeSession {
  private sdk: SdkLike | null = null;
  private teardown: Promise<void> | null = null;
  private startTimer: ReturnType<typeof setTimeout> | null = null;
  private runTimer: ReturnType<typeof setTimeout> | null = null;
  private runningAt: number | null = null;
  private lastValidation: number | null = null;
  private lastPreviewAt = -Infinity;
  private insightCount = 0;
  private starting = false;
  /** Bumped by every stop(): a start() that was waiting on teardown gives up if it changed. */
  private generation = 0;

  constructor(private readonly factory: SdkFactory, private readonly sink: TakeSink, private readonly apiKey: string | null) {}

  get active(): boolean {
    return this.sdk !== null;
  }

  /** True from start() until the SDK teardown has finished. */
  get busy(): boolean {
    return this.sdk !== null || this.teardown !== null || this.starting;
  }

  get insights(): number {
    return this.insightCount;
  }

  /** Opens one SDK session. Waits for a previous session's teardown first. */
  async start(): Promise<boolean> {
    if (this.sdk || this.starting) return false;
    if (this.teardown) {
      const gen = this.generation;
      this.starting = true;
      try {
        await this.teardown;
      } finally {
        this.starting = false;
      }
      if (this.sdk || this.generation !== gen) return false; // stopped while waiting: never open the camera
    }
    if (!this.apiKey) {
      this.sink.status({ phase: 'error', errorKind: 'no-key' });
      return false;
    }
    if (!this.factory.hasCamera()) {
      this.sink.status({ phase: 'error', errorKind: 'camera' });
      return false;
    }
    let sdk: SdkLike;
    try {
      sdk = this.factory.create(this.apiKey);
    } catch (e) {
      const err = e as { code?: unknown; message?: string };
      this.sink.status({ phase: 'error', errorKind: errorKindFor(err.code), detail: this.redact(err.message ?? String(e)) });
      return false;
    }
    this.sdk = sdk;
    this.runningAt = null;
    this.lastValidation = null;
    this.lastPreviewAt = -Infinity;
    this.wire(sdk);
    try {
      sdk.useCamera(this.factory.camera(), { ...SESSION.camera });
      sdk.start();
    } catch (e) {
      // Report now, before start() resolves, so the renderer still has the take open to show it.
      const err = e as { code?: unknown; message?: string };
      this.sink.status({ phase: 'error', errorKind: errorKindFor(err.code), detail: this.redact(err.message ?? String(e)) });
      void this.tearDown();
      return false;
    }
    this.sink.status({ phase: 'opening' });
    this.insightCount = 0; // per take, so the screen never shows the last take's count
    this.sink.insights(0);
    this.startTimer = setTimeout(() => void this.fail('start-timeout'), SESSION.startTimeoutMs);
    return true;
  }

  /** Stop the camera now. Safe to call repeatedly and concurrently. */
  async stop(): Promise<void> {
    this.generation++;
    if (!this.sdk) {
      await this.teardown;
      return;
    }
    await this.tearDown();
    this.sink.status({ phase: 'stopped' });
  }

  private wire(sdk: SdkLike): void {
    const live = () => this.sdk === sdk;
    sdk.on('processingStatus', (status: number) => {
      if (!live() || status !== RUNNING || this.runningAt !== null) return;
      this.runningAt = Date.now();
      this.clearTimers();
      this.sink.status({ phase: 'running' });
      this.runTimer = setTimeout(() => void this.stop(), SESSION.maxRunningMs);
    });
    sdk.on('metrics', (buf: Uint8Array) => {
      if (!live()) return;
      for (const s of this.factory.decode(buf)) this.sink.sample(s);
    });
    sdk.on('validationStatus', (code: number) => {
      if (!live() || code === this.lastValidation) return;
      this.lastValidation = code;
      this.sink.validation(code);
    });
    sdk.on('insight', () => {
      if (!live()) return;
      this.insightCount++;
      this.sink.insights(this.insightCount); // the content is never read or forwarded
    });
    sdk.on('error', (code: number, message: string) => {
      if (live()) void this.fail(errorKindFor(code), this.redact(String(message)));
    });
    sdk.on('videoOutput', (buf: Uint8Array, w: number, h: number, stride: number, fmt: number) => {
      if (!live()) return;
      const now = Date.now();
      if (this.runningAt !== null && now - this.runningAt > SESSION.previewRunningMs) return;
      if (now - this.lastPreviewAt < SESSION.previewIntervalMs) return;
      this.lastPreviewAt = now;
      const frame = previewFrame(buf, w, h, stride, fmt, SESSION.previewWidth);
      if (frame) this.sink.preview(frame);
    });
  }

  /** SDK text is opaque native output: make sure it can never carry the key to the renderer. */
  private redact(message: string): string {
    // Real keys are 40 chars; a short test key would match ordinary words.
    return this.apiKey && this.apiKey.length >= 8 ? message.split(this.apiKey).join('[key]') : message;
  }

  private async fail(kind: TakeErrorKind, detail?: string): Promise<void> {
    if (!this.sdk) return;
    const teardown = this.tearDown(); // the session is dead now: say so before the slow release
    this.sink.status(detail === undefined ? { phase: 'error', errorKind: kind } : { phase: 'error', errorKind: kind, detail });
    await teardown;
  }

  private tearDown(): Promise<void> {
    const sdk = this.sdk;
    if (!sdk) return this.teardown ?? Promise.resolve();
    this.sdk = null;
    this.clearTimers();
    this.teardown = (async () => {
      try {
        await sdk.stopAsync();
      } catch {
        // stopping a session that never ran can throw; destroy() below still releases the camera
      }
      try {
        await sdk.destroy();
      } catch {
        // nothing left to release
      }
    })().finally(() => {
      this.teardown = null;
    });
    return this.teardown;
  }

  private clearTimers(): void {
    if (this.startTimer) clearTimeout(this.startTimer);
    if (this.runTimer) clearTimeout(this.runTimer);
    this.startTimer = null;
    this.runTimer = null;
  }
}
