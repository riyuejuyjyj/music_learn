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

  /**
   * Pedagogical audio demonstrations for absolute beginners:
   * - 'volume_only': same pitch, soft -> loud (teaches volume != pitch)
   * - 'pitch_glide': same gentle volume, low -> high glide (teaches how pitch rises)
   * - 'good': steady accurate target note
   * - 'flat': noticeably flat (-70 cents) so ear connects "flat" to curve below green
   * - 'sharp': noticeably sharp (+70 cents)
   * - 'shaky': unsteady wavering pitch (±45 cents) so ear connects "shaky breath"
   */
  playPedagogyDemo(
    kind: 'volume_only' | 'pitch_glide' | 'good' | 'flat' | 'sharp' | 'shaky',
    baseMidi = 57
  ): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime + 0.02;
    const baseFreq = midiToFreq(baseMidi);
    const dur = 1.6;
    const endTime = now + dur + 0.15;

    const master = ctx.createGain();
    master.connect(ctx.destination);

    const src = ctx.createOscillator();
    src.type = 'sawtooth';

    const fund = ctx.createOscillator();
    fund.type = 'sine';

    if (kind === 'volume_only') {
      src.frequency.setValueAtTime(baseFreq, now);
      fund.frequency.setValueAtTime(baseFreq, now);
      master.gain.setValueAtTime(0.04, now);
      master.gain.linearRampToValueAtTime(0.36, now + dur * 0.8);
      master.gain.exponentialRampToValueAtTime(0.0001, endTime);
    } else if (kind === 'pitch_glide') {
      const highFreq = midiToFreq(baseMidi + 5);
      src.frequency.setValueAtTime(baseFreq, now);
      src.frequency.exponentialRampToValueAtTime(highFreq, now + dur * 0.85);
      fund.frequency.setValueAtTime(baseFreq, now);
      fund.frequency.exponentialRampToValueAtTime(highFreq, now + dur * 0.85);
      master.gain.setValueAtTime(0.0001, now);
      master.gain.linearRampToValueAtTime(0.24, now + 0.08);
      master.gain.setValueAtTime(0.24, now + dur - 0.06);
      master.gain.exponentialRampToValueAtTime(0.0001, endTime);
    } else {
      const shiftSemi = kind === 'flat' ? -0.7 : kind === 'sharp' ? 0.7 : 0;
      const targetFreq = midiToFreq(baseMidi + shiftSemi);
      src.frequency.setValueAtTime(targetFreq, now);
      fund.frequency.setValueAtTime(targetFreq, now);
      master.gain.setValueAtTime(0.0001, now);
      master.gain.linearRampToValueAtTime(0.26, now + 0.08);
      master.gain.setValueAtTime(0.25, now + dur - 0.08);
      master.gain.exponentialRampToValueAtTime(0.0001, endTime);

      if (kind === 'shaky') {
        const wobble = ctx.createOscillator();
        const wobbleGain = ctx.createGain();
        wobble.type = 'sine';
        wobble.frequency.setValueAtTime(4.2, now);
        wobbleGain.gain.setValueAtTime(targetFreq * 0.032, now); // ~±55c obvious wobble
        wobble.connect(wobbleGain);
        wobbleGain.connect(src.frequency);
        wobbleGain.connect(fund.frequency);
        wobble.start(now);
        wobble.stop(endTime + 0.02);
      }
    }

    // Warm 'u' vowel filter so it sounds human and clear
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1600, now);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(360, now);
    bp.Q.setValueAtTime(4.5, now);

    const fGain = ctx.createGain();
    fGain.gain.setValueAtTime(0.45, now);

    src.connect(lp);
    lp.connect(bp);
    bp.connect(master);
    fund.connect(fGain);
    fGain.connect(master);

    src.start(now);
    fund.start(now);
    src.stop(endTime + 0.02);
    fund.stop(endTime + 0.02);
  }
}

export const pianoSynth = new ReferenceSynth();
