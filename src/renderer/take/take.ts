// A take is only the wind envelope (30 points per second) and where the gate was closed. RAM only.

export const TAKE = { fps: 30, durationS: 20, frames: 600 } as const;

export interface Take {
  id: number;
  label: string;
  source: 'live' | 'sample';
  wind: Float32Array;
  gated: Uint8Array;
}

export function createTake(id: number, label: string, source: 'live' | 'sample'): Take {
  return { id, label, source, wind: new Float32Array(TAKE.frames), gated: new Uint8Array(TAKE.frames) };
}

export function frameIndex(tS: number): number {
  return Math.min(TAKE.frames - 1, Math.max(0, Math.floor(tS * TAKE.fps)));
}

export function windAt(take: Take, tS: number): number {
  const x = Math.min(TAKE.frames - 1, Math.max(0, tS * TAKE.fps));
  const i = Math.floor(x);
  const j = Math.min(TAKE.frames - 1, i + 1);
  return take.wind[i] + (take.wind[j] - take.wind[i]) * (x - i);
}

export function gatedAt(take: Take, tS: number): boolean {
  return take.gated[frameIndex(tS)] === 1;
}
