export interface TimbreFrame {
  spectralCentroidHz: number;
  brightness: number; // 0..100 (low=dark/muffled, mid=warm, high=bright/sharp)
  focus: number; // 0..100 (low=breathy/airy, high=solid/closed)
  warmth: number; // 0..100 (low=thin/pinched, high=full/rich)
  presence: number; // 0..100 (2k-4kHz vocal projection)
  midi: number;
}

export interface TimbreSummary {
  sampleCount: number;
  avgCentroidHz: number;
  brightness: number;
  focus: number;
  warmth: number;
  presence: number;
  label: string;
  tip: string;
  highNoteStrainWarning: boolean;
}

function clampScore(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)));
}

/**
 * Analyze a single voiced frame's FFT dB spectrum (from AnalyserNode.getFloatFrequencyData)
 * into intuitive, beginner-friendly vocal timbre dimensions.
 */
export function analyzeTimbreFromSpectrum(
  dbSpectrum: Float32Array,
  sampleRate: number,
  fundamentalHz: number,
  clarity: number,
  midi: number
): TimbreFrame | null {
  const nBins = dbSpectrum.length;
  if (nBins < 32 || !Number.isFinite(fundamentalHz) || fundamentalHz < 60) {
    return null;
  }

  const nyquist = sampleRate / 2;
  const binHz = nyquist / nBins;

  let weightedFreqSum = 0;
  let magSum = 0;
  let lowWarmEnergy = 0; // 80 - 750 Hz (chest warmth / fundamental + lower harmonics)
  let midEnergy = 0; // 750 - 2000 Hz (vowel core)
  let presenceEnergy = 0; // 2000 - 4000 Hz (singer's formant / clarity)
  let breathNoiseEnergy = 0; // 4500 - 8000 Hz (air/breath noise)
  let sharpUpperEnergy = 0; // 2600 - 5500 Hz (pinched/bright edge)

  const maxFreqScan = Math.min(nyquist, 8000);
  const startBin = Math.max(1, Math.floor(75 / binHz));
  const endBin = Math.min(nBins - 1, Math.ceil(maxFreqScan / binHz));

  for (let i = startBin; i <= endBin; i++) {
    const db = dbSpectrum[i];
    if (!Number.isFinite(db) || db < -105) continue;
    // Convert dB to linear amplitude
    const mag = Math.pow(10, db / 20);
    const freq = i * binHz;

    if (freq <= 6000) {
      weightedFreqSum += freq * mag;
      magSum += mag;
    }

    const power = mag * mag;
    if (freq <= 750) {
      lowWarmEnergy += power;
    } else if (freq <= 2000) {
      midEnergy += power;
    } else if (freq <= 4000) {
      presenceEnergy += power;
    }

    if (freq >= 2600 && freq <= 5500) {
      sharpUpperEnergy += power;
    }
    if (freq >= 4500 && freq <= 8000) {
      breathNoiseEnergy += power;
    }
  }

  if (magSum <= 1e-12) return null;

  const totalVoiceEnergy = lowWarmEnergy + midEnergy + presenceEnergy + breathNoiseEnergy + 1e-15;
  const spectralCentroidHz = weightedFreqSum / magSum;

  // Brightness: 500Hz -> ~10, 1500Hz -> ~52, 2800Hz+ -> ~92
  const brightness = clampScore(((spectralCentroidHz - 450) / 2450) * 100);

  // Warmth: ratio of low-mid body energy vs sharp upper-mid glare
  const lowRatio = lowWarmEnergy / totalVoiceEnergy;
  const sharpRatio = sharpUpperEnergy / totalVoiceEnergy;
  const warmth = clampScore(lowRatio * 108 - sharpRatio * 55 + 14);

  // Presence: 2k-4kHz vocal ring/projection (square-root compressed for perceptual linearity)
  const presenceRatio = presenceEnergy / totalVoiceEnergy;
  const presence = clampScore(Math.sqrt(Math.max(0, presenceRatio)) * 145);

  // Focus / solidity (inverse of breathiness): combines harmonic clarity + low high-freq noise ratio
  const breathRatio = breathNoiseEnergy / totalVoiceEnergy;
  const harmonicQuality = Math.max(0, Math.min(1, (clarity - 0.55) / 0.42));
  const noisePenalty = Math.min(1, Math.sqrt(Math.max(0, breathRatio)) * 2.2);
  const focus = clampScore(harmonicQuality * 78 + (1 - noisePenalty) * 28);

  return {
    spectralCentroidHz: Math.round(spectralCentroidHz),
    brightness,
    focus,
    warmth,
    presence,
    midi,
  };
}

export function classifyTimbreZh(metrics: {
  brightness: number;
  focus: number;
  warmth: number;
  presence: number;
  highNoteStrainWarning?: boolean;
}): { label: string; tip: string } {
  if (metrics.highNoteStrainWarning) {
    return {
      label: '高音略偏紧/发尖',
      tip: '高音区明亮度突增且厚度下降，说明喉咙略微收紧。唱高音前做“轻叹气沉肩”，给口腔多留一点垂直空间。',
    };
  }
  if (metrics.focus < 45) {
    return {
      label: '轻柔气声/略虚',
      tip: '声音里气流声偏多、声带闭合偏松。可以试试轻声哼鸣“m~”或柔和气泡音，把声音集中到门牙后方。',
    };
  }
  if (metrics.brightness < 34) {
    return {
      label: '温暖偏闷/靠后',
      tip: '声音很有厚度但略微靠后发闷。试着微微露齿微笑、提一点颧肌，把声音往前上方送到鼻梁位置，音色会立刻通透！',
    };
  }
  if (metrics.brightness > 76 && metrics.warmth < 44) {
    return {
      label: '清亮偏尖/单薄',
      tip: '声音明亮有穿透力，但低频厚度略少。下巴放松别抬高，把元音稍微往“含半口温水”的圆润感靠一点，会更有磁性。',
    };
  }
  if (metrics.warmth >= 55 && metrics.focus >= 62 && metrics.brightness >= 38 && metrics.brightness <= 72) {
    return {
      label: '温润扎实 · 平衡耐听',
      tip: '明亮度、厚度与声带闭合非常均衡！保持这种放松且靠前的发声状态，继续巩固长音气息即可。',
    };
  }
  return {
    label: '自然清亮型',
    tip: '整体音色自然清晰，可根据曲风微调：想要更温暖就放松下巴叹气唱，想要更通透就微笑提颧肌。',
  };
}

export class TimbreSmoother {
  private current: TimbreFrame | null = null;
  private readonly alpha: number;

  constructor(alpha = 0.22) {
    this.alpha = alpha;
  }

  reset(): void {
    this.current = null;
  }

  push(frame: TimbreFrame | null): TimbreFrame | null {
    if (!frame) return this.current;
    if (!this.current) {
      this.current = { ...frame };
      return this.current;
    }
    const a = this.alpha;
    this.current = {
      spectralCentroidHz: Math.round(this.current.spectralCentroidHz * (1 - a) + frame.spectralCentroidHz * a),
      brightness: Math.round(this.current.brightness * (1 - a) + frame.brightness * a),
      focus: Math.round(this.current.focus * (1 - a) + frame.focus * a),
      warmth: Math.round(this.current.warmth * (1 - a) + frame.warmth * a),
      presence: Math.round(this.current.presence * (1 - a) + frame.presence * a),
      midi: frame.midi,
    };
    return this.current;
  }
}

export function summarizeTimbreSession(frames: TimbreFrame[]): TimbreSummary | undefined {
  if (frames.length < 5) return undefined;

  const avg = (fn: (f: TimbreFrame) => number) =>
    Math.round(frames.reduce((s, f) => s + fn(f), 0) / frames.length);

  const avgCentroidHz = avg((f) => f.spectralCentroidHz);
  const brightness = avg((f) => f.brightness);
  const focus = avg((f) => f.focus);
  const warmth = avg((f) => f.warmth);
  const presence = avg((f) => f.presence);

  // Detect high-note strain: compare top 25% pitch frames vs bottom 50% pitch frames
  let highNoteStrainWarning = false;
  if (frames.length >= 16) {
    const byMidi = [...frames].sort((a, b) => a.midi - b.midi);
    const span = byMidi[byMidi.length - 1].midi - byMidi[0].midi;
    if (span >= 4) {
      const lowHalf = byMidi.slice(0, Math.floor(byMidi.length * 0.5));
      const highQuarter = byMidi.slice(Math.floor(byMidi.length * 0.75));
      const lowBright = lowHalf.reduce((s, f) => s + f.brightness, 0) / lowHalf.length;
      const highBright = highQuarter.reduce((s, f) => s + f.brightness, 0) / highQuarter.length;
      const lowWarmth = lowHalf.reduce((s, f) => s + f.warmth, 0) / lowHalf.length;
      const highWarmth = highQuarter.reduce((s, f) => s + f.warmth, 0) / highQuarter.length;
      if (highBright - lowBright >= 18 && lowWarmth - highWarmth >= 14 && highBright >= 68) {
        highNoteStrainWarning = true;
      }
    }
  }

  const { label, tip } = classifyTimbreZh({
    brightness,
    focus,
    warmth,
    presence,
    highNoteStrainWarning,
  });

  return {
    sampleCount: frames.length,
    avgCentroidHz,
    brightness,
    focus,
    warmth,
    presence,
    label,
    tip,
    highNoteStrainWarning,
  };
}
