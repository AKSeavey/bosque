export class BosqueAudio {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public play(kind: 'plant' | 'water' | 'clear' | 'error' | 'inspect' | 'milestone' | 'bird'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    if (kind === 'plant') {
      const notes = [392, 440, 523.25, 587.33];
      const freq = notes[Math.floor(Math.random() * notes.length)];
      this.tone(ctx, freq, 'triangle', now, 0.16, 0.08);
      this.tone(ctx, freq * 1.5, 'sine', now + 0.04, 0.14, 0.04);
    } else if (kind === 'water') {
      this.tone(ctx, 261.63, 'sine', now, 0.25, 0.07);
      this.tone(ctx, 329.63, 'sine', now + 0.08, 0.28, 0.06);
      this.tone(ctx, 392.0, 'sine', now + 0.16, 0.35, 0.05);
    } else if (kind === 'clear') {
      this.tone(ctx, 310, 'triangle', now, 0.1, 0.06);
      this.tone(ctx, 240, 'triangle', now + 0.05, 0.11, 0.05);
    } else if (kind === 'error') {
      this.tone(ctx, 195, 'sine', now, 0.12, 0.06);
    } else if (kind === 'inspect') {
      this.tone(ctx, 520, 'sine', now, 0.07, 0.035);
    } else if (kind === 'bird') {
      this.tone(ctx, 1180, 'sine', now, 0.08, 0.025);
      this.tone(ctx, 1480, 'sine', now + 0.09, 0.1, 0.025);
    } else if (kind === 'milestone') {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
        this.tone(ctx, f, 'triangle', now + idx * 0.09, 0.28, 0.065);
      });
    }
  }

  private tone(
    ctx: AudioContext,
    freq: number,
    type: OscillatorType,
    start: number,
    duration: number,
    gainPeak: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }
}
