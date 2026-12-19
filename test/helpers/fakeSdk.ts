import { EventEmitter } from 'node:events';
import type { ChestSample } from '../../src/shared/ipc';
import type { SdkFactory, SdkLike } from '../../src/main/takeSession';

export class FakeSdk extends EventEmitter implements SdkLike {
  started = 0;
  stopCalls = 0;
  destroyCalls = 0;
  startError: (Error & { code?: number }) | null = null;
  stopError: Error | null = null;
  useCamera(): this {
    return this;
  }
  start(): void {
    if (this.startError) throw this.startError;
    this.started++;
  }
  async stopAsync(): Promise<void> {
    this.stopCalls++;
    if (this.stopError) throw this.stopError;
  }
  async destroy(): Promise<void> {
    this.destroyCalls++;
  }
}

export function fakeFactory(opts: { hasCamera?: boolean; startError?: Error & { code?: number } } = {}) {
  const made: FakeSdk[] = [];
  const factory: SdkFactory = {
    hasCamera: () => opts.hasCamera ?? true,
    camera: () => ({ kind: 'default' }),
    create: () => {
      const sdk = new FakeSdk();
      sdk.startError = opts.startError ?? null;
      made.push(sdk);
      return sdk;
    },
    // The fake encodes samples as JSON so tests can emit them.
    decode: (buf) => JSON.parse(Buffer.from(buf).toString('utf8')) as ChestSample[],
  };
  return { factory, made };
}

export const metricsBuf = (samples: ChestSample[]) => Buffer.from(JSON.stringify(samples));
