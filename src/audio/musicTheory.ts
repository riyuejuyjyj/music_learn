export interface VocalRange {
  lowMidi: number;
  highMidi: number;
  safeLowMidi: number;
  safeHighMidi: number;
  measuredAt: string;
  /** Distinguish real microphone measurements from default fallback values */
  source?: 'measured' | 'partial' | 'default';
}

export const DEFAULT_VOCAL_RANGE: VocalRange = {
  lowMidi: 48, // C3
  highMidi: 64, // E4
  safeLowMidi: 50, // D3
  safeHighMidi: 62, // D4
  measuredAt: '',
  source: 'default',
};

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

const JIANPU_SCALE = [
  '1',
  '#1',
  '2',
  'b3',
  '3',
  '4',
  '#4',
  '5',
  '#5',
  '6',
  'b7',
  '7',
] as const;

export function freqToMidi(freq: number): number {
  if (!Number.isFinite(freq) || freq <= 0) return NaN;
  return 69 + 12 * Math.log2(freq / 440);
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function midiToNoteName(midi: number): string {
  const rounded = Math.round(midi);
  const noteIdx = ((rounded % 12) + 12) % 12;
  const octave = Math.floor(rounded / 12) - 1;
  return `${NOTE_NAMES[noteIdx]}${octave}`;
}

export function midiToNearestInfo(midi: number): {
  nearestMidi: number;
  noteName: string;
  centsOffset: number;
} {
  const nearestMidi = Math.round(midi);
  const centsOffset = (midi - nearestMidi) * 100;
  return {
    nearestMidi,
    noteName: midiToNoteName(nearestMidi),
    centsOffset,
  };
}

export function centsFromTargetMidi(sungMidi: number, targetMidi: number): number {
  return (sungMidi - targetMidi) * 100;
}

export function midiToJianpu(midi: number, tonicMidi: number): string {
  const diff = Math.round(midi - tonicMidi);
  const octaveShift = Math.floor(diff / 12);
  const degreeIdx = ((diff % 12) + 12) % 12;
  const base = JIANPU_SCALE[degreeIdx];
  if (octaveShift > 0) return `${base}${"'".repeat(Math.min(octaveShift, 2))}`;
  if (octaveShift < 0) return `${base}${','.repeat(Math.min(-octaveShift, 2))}`;
  return base;
}

export function computeSafeRange(
  lowMidi: number,
  highMidi: number,
  source: 'measured' | 'partial' | 'default' = 'measured'
): VocalRange {
  const lo = Math.round(Math.min(lowMidi, highMidi));
  const hi = Math.round(Math.max(lowMidi, highMidi));
  const span = hi - lo;
  const lowMargin = span >= 10 ? 2 : span >= 6 ? 1 : 0;
  const highMargin = span >= 10 ? 2 : span >= 6 ? 1 : 0;
  const safeLowMidi = Math.min(lo + lowMargin, hi);
  const safeHighMidi = Math.max(hi - highMargin, safeLowMidi);
  return {
    lowMidi: lo,
    highMidi: hi,
    safeLowMidi,
    safeHighMidi,
    measuredAt: source === 'default' ? '' : new Date().toISOString(),
    source,
  };
}

/**
 * Given relative semitone offsets (e.g., [0, 2, 4, 7, 9, 12]), choose a tonic MIDI
 * that places the melody center inside the user's comfortable safe vocal range.
 */
export function transposeForRange(
  relativeSemitones: number[],
  range: VocalRange,
  manualTranspose = 0
): number {
  if (relativeSemitones.length === 0) {
    return Math.round((range.safeLowMidi + range.safeHighMidi) / 2) + manualTranspose;
  }
  const minOffset = Math.min(...relativeSemitones);
  const maxOffset = Math.max(...relativeSemitones);
  const melodyCenterOffset = (minOffset + maxOffset) / 2;
  const safeCenter = (range.safeLowMidi + range.safeHighMidi) / 2;
  let tonic = Math.round(safeCenter - melodyCenterOffset);

  // Clamp so notes stay inside safe range whenever span permits
  if (tonic + minOffset < range.safeLowMidi) {
    tonic = range.safeLowMidi - minOffset;
  }
  if (tonic + maxOffset > range.safeHighMidi) {
    const shifted = range.safeHighMidi - maxOffset;
    tonic = Math.max(range.lowMidi - minOffset, shifted);
  }
  return tonic + manualTranspose;
}

export function intervalNameZh(semitones: number): string {
  const abs = Math.abs(Math.round(semitones));
  const map: Record<number, string> = {
    0: '同度',
    1: '小二度',
    2: '大二度',
    3: '小三度',
    4: '大三度',
    5: '纯四度',
    6: '增四度',
    7: '纯五度',
    8: '小六度',
    9: '大六度',
    10: '小七度',
    11: '大七度',
    12: '纯八度',
  };
  return map[abs] ?? `${abs}半音`;
}

export function classifyVoiceTypeZh(range: VocalRange): string {
  const center = (range.lowMidi + range.highMidi) / 2;
  if (center <= 52) return '男低/低中音区';
  if (center <= 57) return '男中/自然中音区';
  if (center <= 62) return '女低/男女通用中音区';
  if (center <= 67) return '女中/清亮中音区';
  return '女高/明亮高音区';
}
