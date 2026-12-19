import { breathingMetrics, CameraSelection, SmartSpectraLogLevel, SmartSpectraSDK } from '@smartspectra/node-sdk';
import { decodeMetrics } from '@smartspectra/node-sdk/messages';
import type { ChestSample } from '../shared/ipc';
import type { SdkFactory, SdkLike } from './takeSession';

/** Provisional: the combination the spike proved. scripts/probe-chest-only.cjs decides whether chest-only is enough. */
export const REQUESTED_METRICS: number[] = [...breathingMetrics];

const toNumber = (v: unknown): number => (typeof v === 'number' ? v : Number(String(v)));

export function realSdkFactory(): SdkFactory {
  return {
    hasCamera: () => SmartSpectraSDK.availableCameras().length > 0,
    camera: () => {
      const cams = SmartSpectraSDK.availableCameras();
      return cams.length ? CameraSelection.byId(cams[0].id) : CameraSelection.default;
    },
    create: (apiKey: string): SdkLike =>
      new SmartSpectraSDK({
        apiKey,
        requestedMetrics: REQUESTED_METRICS,
        enableTelemetry: false,
        logLevel: SmartSpectraLogLevel.kError,
      }) as unknown as SdkLike,
    decode: (buf: Uint8Array): ChestSample[] => {
      const upper = decodeMetrics(buf).breathing?.upperTrace ?? [];
      return upper
        .map((m) => ({ tMs: toNumber(m.timestamp) / 1000, chest: Number(m.value) }))
        .filter((s) => Number.isFinite(s.tMs) && Number.isFinite(s.chest));
    },
  };
}
