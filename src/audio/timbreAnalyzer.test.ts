import { describe, expect, it } from 'vitest';
import {
  analyzeTimbreFromSpectrum,
  summarizeTimbreSession,
  type TimbreFrame,
} from '@/audio/timbreAnalyzer';

function makeSyntheticSpectrum(
  sampleRate: number,
  nBins: number,
  peaks: Array<{ hz: number; db: number }>,
  noiseFloorDb = -95
): Float32Array {
  const spec = new Float32Array(nBins).fill(noiseFloorDb);
  const binHz = sampleRate / 2 / nBins;
  for (const p of peaks) {
    const idx = Math.round(p.hz / binHz);
    if (idx > 0 && idx < nBins) {
      spec[idx] = p.db;
    }
  }
  return spec;
}

describe('Web Audio FFT Timbre Analyzer', () => {
  const sr = 48000;
  const nBins = 2048;

  it('distinguishes dark/warm voice from bright/sharp voice', () => {
    const warmSpec = makeSyntheticSpectrum(sr, nBins, [
      { hz: 220, db: -12 },
      { hz: 440, db: -18 },
      { hz: 660, db: -26 },
      { hz: 1100, db: -38 },
    ]);
    const brightSpec = makeSyntheticSpectrum(sr, nBins, [
      { hz: 220, db: -26 },
      { hz: 1320, db: -16 },
      { hz: 2640, db: -12 },
      { hz: 3520, db: -14 },
    ]);

    const warm = analyzeTimbreFromSpectrum(warmSpec, sr, 220, 0.92, 57)!;
    const bright = analyzeTimbreFromSpectrum(brightSpec, sr, 220, 0.92, 57)!;

    expect(bright.brightness).toBeGreaterThan(warm.brightness + 25);
    expect(warm.warmth).toBeGreaterThan(bright.warmth + 20);
    expect(bright.presence).toBeGreaterThan(warm.presence);
  });

  it('detects breathy voice (high 4.5-8kHz noise + lower clarity) vs focused voice', () => {
    const focusedSpec = makeSyntheticSpectrum(sr, nBins, [
      { hz: 260, db: -14 },
      { hz: 520, db: -18 },
      { hz: 1040, db: -24 },
    ]);
    const breathySpec = makeSyntheticSpectrum(
      sr,
      nBins,
      [
        { hz: 260, db: -20 },
        { hz: 520, db: -26 },
        { hz: 5200, db: -18 },
        { hz: 6000, db: -18 },
        { hz: 6800, db: -19 },
      ],
      -70
    );

    const focused = analyzeTimbreFromSpectrum(focusedSpec, sr, 260, 0.95, 60)!;
    const breathy = analyzeTimbreFromSpectrum(breathySpec, sr, 260, 0.68, 60)!;

    expect(focused.focus).toBeGreaterThan(breathy.focus + 20);
  });

  it('flags high-note strain when high notes suddenly get sharper and thinner', () => {
    const frames: TimbreFrame[] = [];
    for (let i = 0; i < 12; i++) {
      frames.push({
        spectralCentroidHz: 1100,
        brightness: 40,
        focus: 72,
        warmth: 70,
        presence: 45,
        midi: 52,
      });
    }
    for (let i = 0; i < 8; i++) {
      frames.push({
        spectralCentroidHz: 2600,
        brightness: 82,
        focus: 65,
        warmth: 32,
        presence: 78,
        midi: 62,
      });
    }
    const summary = summarizeTimbreSession(frames);
    expect(summary).toBeDefined();
    expect(summary!.highNoteStrainWarning).toBe(true);
    expect(summary!.label).toContain('偏紧');
  });
});
