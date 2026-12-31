import { midiToFreq } from './musicTheory';

export interface SequenceEvent {
  midi: number;
  durationSec: number;
  gapSec?: number;
}

class PianoSynth {
  private ctx: AudioContext | null = null;
  private activeTimers: number[] = [];

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  unlock(): void {
    this.ensureContext();
  }

  stopSequence(): void {
    for (const id of this.activeTimers) {
      window.clearTimeout(id);
    }
    this.activeTimers = [];
  }

  /**
   * Warm electric/acoustic piano tone using harmonic partials + gentle lowpass + ADSR.
   */
  playNote(midi: number, durationSec = 1.2, volume = 0.28): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime + 0.01;
    const freq = midiToFreq(midi);

    const master = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(freq * 6, 3600), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(freq * 2.1, 450), now + durationSec);

    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(volume, now + 0.02);
    master.gain.exponentialRampToValueAtTime(volume * 0.55, now + Math.min(0.22, durationSec * 0.4));
    master.gain.exponentialRampToValueAtTime(0.0001, now + durationSec + 0.12);

    filter.connect(master);
    master.connect(ctx.destination);

    const partials: Array<{ ratio: number; amp: number; type: OscillatorType }> = [
      { ratio: 1, amp: 1.0, type: 'triangle' },
      { ratio: 2, amp: 0.34, type: 'sine' },
      { ratio: 3, amp: 0.14, type: 'sine' },
      { ratio: 4, amp: 0.05, type: 'sine' },
    ];

    for (const p of partials) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = p.type;
      osc.frequency.setValueAtTime(freq * p.ratio, now);
      g.gain.setValueAtTime(p.amp, now);
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      osc.stop(now + durationSec + 0.16);
    }
  }

  playSequence(
    events: SequenceEvent[],
    onNoteIndex?: (idx: number) => void,
    onDone?: () => void
  ): void {
    this.stopSequence();
    let elapsedMs = 0;
    events.forEach((ev, idx) => {
      const timer = window.setTimeout(() => {
        onNoteIndex?.(idx);
        this.playNote(ev.midi, Math.max(0.25, ev.durationSec * 0.92), 0.26);
      }, elapsedMs);
      this.activeTimers.push(timer);
      elapsedMs += Math.round((ev.durationSec + (ev.gapSec ?? 0.06)) * 1000);
    });
    const endTimer = window.setTimeout(() => {
      onDone?.();
    }, elapsedMs + 80);
    this.activeTimers.push(endTimer);
  }

  playMetronomeClick(accent = false): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime + 0.005;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(accent ? 1280 : 880, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(accent ? 0.16 : 0.1, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  playSuccessChime(): void {
    const ctx = this.ensureContext();
    const notes = [67, 71, 74]; // G4 B4 D5 soft triad
    notes.forEach((m, i) => {
      const t = window.setTimeout(() => {
        if (ctx.state === 'suspended') void ctx.resume();
        this.playNote(m, 0.55, 0.14);
      }, i * 75);
      this.activeTimers.push(t);
    });
  }
}

export const pianoSynth = new PianoSynth();
