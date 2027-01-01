import { freqToMidi } from './musicTheory';

export interface PitchDetectionOptions {
  minFreq?: number;
  maxFreq?: number;
  minRms?: number;
  minClarity?: number;
  mpmCutoff?: number;
}

export interface PitchDetectionResult {
  frequency: number | null;
  midi: number | null;
  clarity: number;
  rms: number;
  voiced: boolean;
}

const DEFAULT_OPTIONS: Required<PitchDetectionOptions> = {
  minFreq: 65, // ~C2
  maxFreq: 1100, // ~C#6
  minRms: 0.0055,
  minClarity: 0.72,
  mpmCutoff: 0.85,
};

export function computeRms(buffer: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < buffer.length; i++) {
    const v = buffer[i];
    sum += v * v;
  }
  return Math.sqrt(sum / Math.max(buffer.length, 1));
}

/**
 * Pure TypeScript McLeod Pitch Method (MPM) using Normalized Square Difference Function (NSDF)
 * with parabolic interpolation for sub-sample frequency precision.
 */
export function detectPitchMPM(
  buffer: Float32Array,
  sampleRate: number,
  options?: PitchDetectionOptions
): PitchDetectionResult {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const n = buffer.length;
  const rms = computeRms(buffer);

  if (n < 64 || rms < opts.minRms) {
    return { frequency: null, midi: null, clarity: 0, rms, voiced: false };
  }

  // Remove DC offset for cleaner NSDF peaks
  let mean = 0;
  for (let i = 0; i < n; i++) mean += buffer[i];
  mean /= n;

  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = buffer[i] - mean;

  const minLag = Math.max(2, Math.floor(sampleRate / opts.maxFreq));
  const maxLag = Math.min(Math.floor(n / 2), Math.ceil(sampleRate / opts.minFreq));
  if (minLag >= maxLag) {
    return { frequency: null, midi: null, clarity: 0, rms, voiced: false };
  }

  // Compute cumulative energy prefix for O(1) m'(tau)
  const prefixSq = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) {
    prefixSq[i + 1] = prefixSq[i] + x[i] * x[i];
  }
  const totalEnergy = prefixSq[n];
  if (totalEnergy <= 1e-12) {
    return { frequency: null, midi: null, clarity: 0, rms, voiced: false };
  }

  const nsdf = new Float32Array(maxLag + 2);
  let passedInitialLobe = false;
  for (let tau = 1; tau <= maxLag + 1; tau++) {
    if (tau >= n - 1) break;
    let acf = 0;
    const limit = n - tau;
    for (let i = 0; i < limit; i++) {
      acf += x[i] * x[i + tau];
    }
    const energyLeft = prefixSq[limit];
    const energyRight = totalEnergy - prefixSq[tau];
    const denom = energyLeft + energyRight;
    const val = denom > 1e-12 ? (2 * acf) / denom : 0;
    nsdf[tau] = val;
    if (!passedInitialLobe && val <= 0) {
      passedInitialLobe = true;
    }
  }

  // Collect positive lobe key maxima strictly AFTER exiting the initial lag-0 lobe
  const peaks: Array<{ tau: number; val: number }> = [];
  let seenZeroAfterLag0 = false;
  let inPositiveLobe = false;
  let bestTau = -1;
  let bestVal = -Infinity;

  for (let tau = 1; tau <= maxLag; tau++) {
    const val = nsdf[tau];
    if (!seenZeroAfterLag0) {
      if (val <= 0) seenZeroAfterLag0 = true;
      continue;
    }
    if (val > 0) {
      if (!inPositiveLobe) {
        inPositiveLobe = true;
        bestTau = tau;
        bestVal = val;
      } else if (val > bestVal) {
        bestTau = tau;
        bestVal = val;
      }
    } else if (inPositiveLobe) {
      if (bestTau >= minLag && bestTau <= maxLag) {
        peaks.push({ tau: bestTau, val: bestVal });
      }
      inPositiveLobe = false;
      bestTau = -1;
      bestVal = -Infinity;
    }
  }
  if (inPositiveLobe && bestTau >= minLag && bestTau <= maxLag) {
    peaks.push({ tau: bestTau, val: bestVal });
  }

  if (peaks.length === 0) {
    return { frequency: null, midi: null, clarity: 0, rms, voiced: false };
  }

  let maxPeakVal = -Infinity;
  for (const p of peaks) {
    if (p.val > maxPeakVal) maxPeakVal = p.val;
  }

  if (maxPeakVal < opts.minClarity) {
    return { frequency: null, midi: null, clarity: Math.max(0, maxPeakVal), rms, voiced: false };
  }

  // Pick the first peak exceeding cutoff * maxPeakVal (prevents sub-harmonic / octave-down errors)
  const threshold = opts.mpmCutoff * maxPeakVal;
  let chosen = peaks[0];
  for (const p of peaks) {
    if (p.val >= threshold) {
      chosen = p;
      break;
    }
  }

  // Parabolic interpolation around chosen.tau for sub-sample precision
  let refinedTau = chosen.tau;
  let refinedClarity = chosen.val;
  if (chosen.tau > minLag && chosen.tau < maxLag) {
    const y0 = nsdf[chosen.tau - 1];
    const y1 = nsdf[chosen.tau];
    const y2 = nsdf[chosen.tau + 1];
    const denom = 2 * (y0 - 2 * y1 + y2);
    if (Math.abs(denom) > 1e-12) {
      const delta = (y0 - y2) / denom;
      if (Math.abs(delta) <= 1) {
        refinedTau = chosen.tau + delta;
        refinedClarity = y1 - 0.25 * (y0 - y2) * delta;
      }
    }
  }

  const frequency = sampleRate / refinedTau;
  if (frequency < opts.minFreq || frequency > opts.maxFreq) {
    return { frequency: null, midi: null, clarity: Math.max(0, refinedClarity), rms, voiced: false };
  }

  return {
    frequency,
    midi: freqToMidi(frequency),
    clarity: Math.min(1, Math.max(0, refinedClarity)),
    rms,
    voiced: true,
  };
}

/**
 * Real-time pitch smoother with median filtering and octave-jump suppression.
 * Designed for 60fps vocal feedback so harmonic glitches never spike the pitch radar.
 */
export class PitchSmoother {
  private window: number[] = [];
  private smoothedMidi: number | null = null;
  private unvoicedStreak = 0;
  private pendingOctaveJump: number[] = [];
  private readonly windowSize: number;

  constructor(windowSize = 5) {
    this.windowSize = windowSize;
  }

  reset(): void {
    this.window = [];
    this.smoothedMidi = null;
    this.unvoicedStreak = 0;
    this.pendingOctaveJump = [];
  }

  push(rawMidi: number | null): number | null {
    if (rawMidi === null || !Number.isFinite(rawMidi)) {
      this.unvoicedStreak++;
      this.pendingOctaveJump = [];
      if (this.unvoicedStreak >= 4) {
        this.window = [];
        this.smoothedMidi = null;
      }
      return this.unvoicedStreak >= 3 ? null : this.smoothedMidi;
    }

    this.unvoicedStreak = 0;

    // Octave-jump suppression (~12st or ~24st sudden jump requires 3 consecutive confirmations)
    if (this.smoothedMidi !== null) {
      const diff = Math.abs(rawMidi - this.smoothedMidi);
      const isOctaveGlitch =
        Math.abs(diff - 12) < 1.35 || Math.abs(diff - 24) < 1.6;
      if (isOctaveGlitch) {
        this.pendingOctaveJump.push(rawMidi);
        if (this.pendingOctaveJump.length < 3) {
          return this.smoothedMidi;
        }
        // Confirmed genuine octave shift
        this.window = [...this.pendingOctaveJump];
        this.pendingOctaveJump = [];
        this.smoothedMidi = rawMidi;
        return this.smoothedMidi;
      } else {
        this.pendingOctaveJump = [];
      }
    }

    this.window.push(rawMidi);
    if (this.window.length > this.windowSize) {
      this.window.shift();
    }

    const sorted = [...this.window].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];

    if (this.smoothedMidi === null) {
      this.smoothedMidi = median;
    } else {
      const delta = Math.abs(median - this.smoothedMidi);
      // Responsive snap on intentional note transitions, silky smooth on sustained notes
      const alpha = delta > 1.8 ? 0.78 : 0.42;
      this.smoothedMidi = this.smoothedMidi * (1 - alpha) + median * alpha;
    }
    return this.smoothedMidi;
  }
}
