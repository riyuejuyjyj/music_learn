import { midiToFreq } from './musicTheory';

export type ReferenceTimbre = 'voice_u' | 'voice_a' | 'piano';

export const REFERENCE_TIMBRE_LABELS: Record<ReferenceTimbre, string> = {
  voice_u: '人声「呜 u」',
  voice_a: '人声「啊 a」',
  piano: '柔和钢琴',
};

export interface SequenceEvent {
  midi: number;
  durationSec: number;
  gapSec?: number;
}

interface FormantSpec {
  freq: number;
  q: number;
  gain: number;
}

const VOWEL_FORMANTS: Record<'voice_u' | 'voice_a', {
  formants: FormantSpec[];
  glottalCutoff: number;
  fundamentalMix: number;
  gainScale: number;
}> = {
  voice_u: {
    formants: [
      { freq: 320, q: 5.5, gain: 1.0 },
      { freq: 820, q: 7.0, gain: 0.42 },
      { freq: 2450, q: 10.0, gain: 0.1 },
    ],
    glottalCutoff: 2400,
    fundamentalMix: 0.28,
    gainScale: 1.35,
  },
  voice_a: {
    formants: [
      { freq: 720, q: 5.5, gain: 1.0 },
      { freq: 1160, q: 6.5, gain: 0.65 },
      { freq: 2550, q: 9.5, gain: 0.2 },
    ],
    glottalCutoff: 3800,
    fundamentalMix: 0.2,
    gainScale: 1.2,
  },
};

class ReferenceSynth {
  private ctx: AudioContext | null = null;
  private activeTimers: number[] = [];
  private timbre: ReferenceTimbre = 'voice_u';

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  setTimbre(t: ReferenceTimbre): void {
    this.timbre = t;
  }

  getTimbre(): ReferenceTimbre {
    return this.timbre;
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

  private playVowelVoice(
    ctx: AudioContext,
    freq: number,
    durationSec: number,
    volume: number,
    vowel: 'voice_u' | 'voice_a'
  ): void {
    const now = ctx.currentTime + 0.01;
    const spec = VOWEL_FORMANTS[vowel];
    const endTime = now + durationSec + 0.16;

    const master = ctx.createGain();
    const peakVol = Math.min(0.45, volume * spec.gainScale);
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(peakVol, now + 0.075);
    master.gain.setValueAtTime(peakVol * 0.94, now + Math.max(0.09, durationSec - 0.04));
    master.gain.exponentialRampToValueAtTime(0.0001, endTime);
    master.connect(ctx.destination);

    // Glottal pulse approximation: slightly lowpassed sawtooth
    const source = ctx.createOscillator();
    source.type = 'sawtooth';
    source.frequency.setValueAtTime(freq, now);

    // Gentle natural vocal vibrato (starts softly after 0.25s)
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(5.1, now);
    const vibHz = freq * 0.0032; // ~5.5 cents subtle vibrato
    lfoGain.gain.setValueAtTime(0, now);
    lfoGain.gain.linearRampToValueAtTime(vibHz, now + Math.min(0.35, durationSec * 0.5));
    lfo.connect(lfoGain);
    lfoGain.connect(source.frequency);

    const preFilter = ctx.createBiquadFilter();
    preFilter.type = 'lowpass';
    preFilter.frequency.setValueAtTime(spec.glottalCutoff, now);
    source.connect(preFilter);

    // Parallel 3-bandpass vocal tract formant bank
    for (const f of spec.formants) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      // Gently lift F1 slightly for higher notes so high female/head tones remain natural
      const adaptiveF = f.freq < 500 ? Math.max(f.freq, freq * 1.05) : f.freq;
      bp.frequency.setValueAtTime(adaptiveF, now);
      bp.Q.setValueAtTime(f.q, now);

      const fg = ctx.createGain();
      fg.gain.setValueAtTime(f.gain, now);
      preFilter.connect(bp);
      bp.connect(fg);
      fg.connect(master);
    }

    // Soft fundamental sine anchor so beginners hear crystal-clear pitch center
    const fund = ctx.createOscillator();
    const fundGain = ctx.createGain();
    fund.type = 'sine';
    fund.frequency.setValueAtTime(freq, now);
    lfoGain.connect(fund.frequency);
    fundGain.gain.setValueAtTime(spec.fundamentalMix, now);
    fund.connect(fundGain);
    fundGain.connect(master);

    source.start(now);
    fund.start(now);
    lfo.start(now);
    source.stop(endTime + 0.02);
    fund.stop(endTime + 0.02);
    lfo.stop(endTime + 0.02);
  }

  private playPiano(ctx: AudioContext, freq: number, durationSec: number, volume: number): void {
    const now = ctx.currentTime + 0.01;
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

  playNote(
    midi: number,
    durationSec = 1.2,
    volume = 0.28,
    timbreOverride?: ReferenceTimbre
  ): void {
    const ctx = this.ensureContext();
    const freq = midiToFreq(midi);
    const mode = timbreOverride ?? this.timbre;

    if (mode === 'piano') {
      this.playPiano(ctx, freq, durationSec, volume);
    } else {
      this.playVowelVoice(ctx, freq, durationSec, volume, mode);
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
    const notes = [67, 71, 74];
    notes.forEach((m, i) => {
      const t = window.setTimeout(() => {
        if (ctx.state === 'suspended') void ctx.resume();
        this.playPiano(ctx, midiToFreq(m), 0.55, 0.14);
      }, i * 75);
      this.activeTimers.push(t);
    });
  }
}

export const pianoSynth = new ReferenceSynth();
