// Buoy bell (two-operator FM) and a water bed (filtered pink noise). Final cut only. All synthesised.
import { pinkNoise } from './wind';

export const SFX = { bellS: 12, maxStepS: 0.5, bellHz: 392, bellRatio: 1.41, bellIndex: 3, bellDecayS: 2.6, bellGain: 0.18, waterFromS: 17, waterToS: 20, waterBase: 0.025, waterMax: 0.09, waterHz: 700 } as const;

export function bellDue(prevS: number | null, nowS: number): boolean {
  return prevS !== null && prevS < SFX.bellS && nowS >= SFX.bellS && nowS - prevS <= SFX.maxStepS;
}

export function waterGain(sceneS: number): number {
  const t = Math.min(1, Math.max(0, (sceneS - SFX.waterFromS) / (SFX.waterToS - SFX.waterFromS)));
  return SFX.waterBase + (SFX.waterMax - SFX.waterBase) * t * t * (3 - 2 * t);
}

export class Sfx {
  private readonly waterGainNode: GainNode;
  private readonly noise: AudioBufferSourceNode;
  constructor(private readonly ctx: AudioContext, private readonly dest: AudioNode) {
    const len = Math.floor(ctx.sampleRate * 3);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    buf.copyToChannel(pinkNoise(len, 11), 0);
    this.noise = ctx.createBufferSource();
    this.noise.buffer = buf;
    this.noise.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = SFX.waterHz;
    this.waterGainNode = ctx.createGain();
    this.waterGainNode.gain.value = 0;
    this.noise.connect(lp).connect(this.waterGainNode).connect(dest);
    this.noise.start();
  }
  bell(): void {
    const t = this.ctx.currentTime;
    const car = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const out = this.ctx.createGain();
    car.frequency.value = SFX.bellHz;
    mod.frequency.value = SFX.bellHz * SFX.bellRatio;
    modGain.gain.setValueAtTime(SFX.bellHz * SFX.bellIndex, t);
    modGain.gain.exponentialRampToValueAtTime(1, t + SFX.bellDecayS);
    out.gain.setValueAtTime(SFX.bellGain, t);
    out.gain.exponentialRampToValueAtTime(0.0001, t + SFX.bellDecayS);
    mod.connect(modGain).connect(car.frequency);
    car.connect(out).connect(this.dest);
    car.start(t); mod.start(t);
    car.stop(t + SFX.bellDecayS); mod.stop(t + SFX.bellDecayS);
  }
  water(gain: number): void {
    this.waterGainNode.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.1);
  }
  dispose(): void {
    this.noise.stop();
    this.waterGainNode.disconnect();
  }
}
