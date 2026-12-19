// Wind = looped pink noise → highpass → lowpass(cutoff from wind) → gain(power curve). All synthesised.

export const WIND_AUDIO = { gainMax: 0.5, cutoffMin: 400, cutoffMax: 2400, highpassHz: 150, rampS: 0.03, noiseSeconds: 4 } as const;

const unit = (w: number) => Math.min(1, Math.max(0, w / 1.2));

export function windGain(w: number): number {
  const x = unit(w);
  return WIND_AUDIO.gainMax * x * x;
}

export function windCutoff(w: number): number {
  return WIND_AUDIO.cutoffMin * Math.pow(WIND_AUDIO.cutoffMax / WIND_AUDIO.cutoffMin, unit(w));
}

/** Paul Kellet's economy pink filter over a seeded LCG white noise, normalised to ±1. */
export function pinkNoise(length: number, seed = 1): Float32Array<ArrayBuffer> {
  const out = new Float32Array(length);
  let s = seed >>> 0 || 1;
  let b0 = 0, b1 = 0, b2 = 0;
  let peak = 0;
  for (let i = 0; i < length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const white = s / 2147483648 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    const v = b0 + b1 + b2 + white * 0.1848;
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  if (peak > 0) for (let i = 0; i < length; i++) out[i] /= peak;
  return out;
}

export class WindVoice {
  private readonly source: AudioBufferSourceNode;
  private readonly lowpass: BiquadFilterNode;
  private readonly gain: GainNode;

  constructor(private readonly ctx: AudioContext, dest: AudioNode) {
    const len = Math.floor(ctx.sampleRate * WIND_AUDIO.noiseSeconds);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    buffer.copyToChannel(pinkNoise(len, 7), 0);
    this.source = ctx.createBufferSource();
    this.source.buffer = buffer;
    this.source.loop = true;
    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = WIND_AUDIO.highpassHz;
    this.lowpass = ctx.createBiquadFilter();
    this.lowpass.type = 'lowpass';
    this.lowpass.frequency.value = WIND_AUDIO.cutoffMin;
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    this.source.connect(highpass).connect(this.lowpass).connect(this.gain).connect(dest);
    this.source.start();
  }

  set(wind: number): void {
    const t = this.ctx.currentTime;
    this.gain.gain.setTargetAtTime(windGain(wind), t, WIND_AUDIO.rampS);
    this.lowpass.frequency.setTargetAtTime(windCutoff(wind), t, WIND_AUDIO.rampS);
  }

  dispose(): void {
    this.source.stop();
    this.gain.disconnect();
  }
}
