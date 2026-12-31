import { describe, expect, it } from 'vitest';
import { detectPitchMPM, PitchSmoother } from '@/audio/pitchDetector';
import {
  centsFromTargetMidi,
  computeSafeRange,
  freqToMidi,
  midiToFreq,
  midiToJianpu,
  midiToNoteName,
  transposeForRange,
} from '@/audio/musicTheory';
import { buildAcousticReport, evaluateLiveCoachingCue } from '@/audio/acousticAnalyzer';

function synthSine(freq: number, sampleRate: number, length = 4096, amp = 0.5): Float32Array {
  const buf = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    buf[i] = amp * Math.sin((2 * Math.PI * freq * i) / sampleRate);
  }
  return buf;
}

function synthVoiceHarmonics(freq: number, sampleRate: number, length = 4096): Float32Array {
  const buf = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    // Simulate human vowel with strong 2nd & 3rd harmonics
    buf[i] =
      0.35 * Math.sin(2 * Math.PI * freq * t) +
      0.28 * Math.sin(2 * Math.PI * freq * 2 * t + 0.4) +
      0.18 * Math.sin(2 * Math.PI * freq * 3 * t + 0.9) +
      0.08 * Math.sin(2 * Math.PI * freq * 4 * t);
  }
  return buf;
}

describe('MPM Pitch Detector', () => {
  const sr = 48000;

  it('detects pure sine waves across human vocal range within ±3 cents', () => {
    const testMidis = [40, 48, 55, 60, 69, 76, 81]; // E2 .. A5
    for (const targetMidi of testMidis) {
      const freq = midiToFreq(targetMidi);
      const buf = synthSine(freq, sr, 4096, 0.45);
      const res = detectPitchMPM(buf, sr);
      expect(res.voiced).toBe(true);
      expect(res.midi).not.toBeNull();
      const centsErr = Math.abs(centsFromTargetMidi(res.midi!, targetMidi));
      expect(centsErr).toBeLessThan(3);
      expect(res.clarity).toBeGreaterThan(0.95);
    }
  });

  it('detects fundamental frequency on harmonic-rich vocal waves without octave errors', () => {
    for (const targetMidi of [48, 53, 60, 65]) {
      const freq = midiToFreq(targetMidi);
      const buf = synthVoiceHarmonics(freq, sr, 4096);
      const res = detectPitchMPM(buf, sr);
      expect(res.voiced).toBe(true);
      expect(res.midi).not.toBeNull();
      const centsErr = Math.abs(centsFromTargetMidi(res.midi!, targetMidi));
      expect(centsErr).toBeLessThan(4);
    }
  });

  it('rejects silence and very quiet background noise', () => {
    const silence = new Float32Array(4096);
    expect(detectPitchMPM(silence, sr).voiced).toBe(false);

    const quietNoise = new Float32Array(4096);
    for (let i = 0; i < quietNoise.length; i++) {
      quietNoise[i] = (Math.sin(i * 12.9898) * 43758.5453 % 1) * 0.004;
    }
    expect(detectPitchMPM(quietNoise, sr).voiced).toBe(false);
  });

  it('suppresses single-frame octave jumps in PitchSmoother', () => {
    const smoother = new PitchSmoother(5);
    expect(smoother.push(60)).toBeCloseTo(60, 1);
    expect(smoother.push(60.05)).toBeCloseTo(60.02, 1);
    expect(smoother.push(59.98)).toBeCloseTo(60, 1);
    // Transient harmonic octave spike (+12 semitones) for 2 frames must be suppressed
    const afterSpike1 = smoother.push(72.0);
    const afterSpike2 = smoother.push(71.9);
    expect(Math.abs(afterSpike1! - 60)).toBeLessThan(0.5);
    expect(Math.abs(afterSpike2! - 60)).toBeLessThan(0.5);
    // 3rd consecutive octave frame confirms real octave shift
    const afterSpike3 = smoother.push(72.0);
    expect(afterSpike3).toBeCloseTo(72, 1);
  });
});

describe('Music Theory & Auto-Transposition', () => {
  it('converts MIDI, frequency, note names, and jianpu accurately', () => {
    expect(freqToMidi(440)).toBeCloseTo(69, 4);
    expect(midiToNoteName(60)).toBe('C4');
    expect(midiToNoteName(48)).toBe('C3');
    expect(midiToJianpu(60, 60)).toBe('1');
    expect(midiToJianpu(67, 60)).toBe('5');
    expect(midiToJianpu(72, 60)).toBe("1'");
    expect(midiToJianpu(55, 60)).toBe('5,');
  });

  it('transposes melodies inside user safe vocal range', () => {
    const range = computeSafeRange(45, 62); // A2..D4 -> safe B2(47)..C4(60)
    const melodyOffsets = [0, 2, 4, 7, 9];
    const tonic = transposeForRange(melodyOffsets, range);
    expect(tonic + Math.min(...melodyOffsets)).toBeGreaterThanOrEqual(range.safeLowMidi);
    expect(tonic + Math.max(...melodyOffsets)).toBeLessThanOrEqual(range.safeHighMidi);
  });
});

describe('Acoustic Analyzer & Live Cues', () => {
  it('computes hit rate, flat tendency, jitter, and weak intervals accurately', () => {
    const range = computeSafeRange(48, 64);
    const report = buildAcousticReport({
      stage: 'L2',
      exerciseTitle: '音程测试',
      vocalRange: range,
      attempts: [
        {
          label: '大二度',
          jianpu: '2',
          targetMidi: 54,
          centsSamples: [-5, 2, -8, 4, 0, -3],
          heldSec: 1.2,
          passed: true,
          intervalSemitones: 2,
        },
        {
          label: '纯五度',
          jianpu: '5',
          targetMidi: 59,
          centsSamples: [-42, -38, -50, -35, -45, -40],
          heldSec: 0.4,
          passed: false,
          intervalSemitones: 7,
        },
      ],
    });

    expect(report.overallHitRate).toBe(50);
    expect(report.tendency).toBe('flat');
    expect(report.weakIntervals[0].intervalName).toBe('纯五度');
    expect(report.weakIntervals[0].hitRate).toBe(0);
    expect(report.breathStabilityScore).toBeGreaterThan(80);
  });

  it('emits actionable flat/sharp/hit live cues', () => {
    expect(evaluateLiveCoachingCue([-40, -38, -42, -35, -39, -41]).kind).toBe('flat');
    expect(evaluateLiveCoachingCue([36, 40, 38, 42, 39, 37]).kind).toBe('sharp');
    expect(evaluateLiveCoachingCue([4, -5, 3, -2, 1, 0]).kind).toBe('hit');
  });
});
