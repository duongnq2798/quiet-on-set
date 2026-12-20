// Two wind voices for A/B. Only the slot on air is heard; a switch settles in about 30 ms.
import { WindVoice } from './wind';

export const MIX = { switchTauS: 0.01 } as const;

export class AbMixer {
  private readonly voiceA: WindVoice;
  private readonly voiceB: WindVoice;
  private readonly gainA: GainNode;
  private readonly gainB: GainNode;

  constructor(private readonly ctx: AudioContext, dest: AudioNode) {
    this.gainA = ctx.createGain();
    this.gainB = ctx.createGain();
    this.gainA.gain.value = 0;
    this.gainB.gain.value = 1;
    this.gainA.connect(dest);
    this.gainB.connect(dest);
    this.voiceA = new WindVoice(ctx, this.gainA);
    this.voiceB = new WindVoice(ctx, this.gainB);
  }

  set(windA: number, windB: number): void {
    this.voiceA.set(windA);
    this.voiceB.set(windB);
  }

  onAir(slot: 'a' | 'b'): void {
    const now = this.ctx.currentTime;
    this.gainA.gain.setTargetAtTime(slot === 'a' ? 1 : 0, now, MIX.switchTauS);
    this.gainB.gain.setTargetAtTime(slot === 'b' ? 1 : 0, now, MIX.switchTauS);
  }

  silence(): void {
    this.set(0, 0);
  }

  dispose(): void {
    this.voiceA.dispose();
    this.voiceB.dispose();
    this.gainA.disconnect();
    this.gainB.disconnect();
  }
}
