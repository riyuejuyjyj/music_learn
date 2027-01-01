import {
  centsFromTargetMidi,
  intervalNameZh,
  midiToNoteName,
  type VocalRange,
} from './musicTheory';
import { summarizeTimbreSession, type TimbreFrame, type TimbreSummary } from './timbreAnalyzer';

export type TrainingStage = 'baseline' | 'L1' | 'L2' | 'L3' | 'L4';

export interface NoteAcousticSummary {
  label: string;
  jianpu: string;
  targetMidi: number;
  targetNote: string;
  sungMeanMidi: number | null;
  avgCents: number;
  medianCents: number;
  hitRate: number; // 0..100
  jitterCents: number;
  heldSec: number;
  voicedFrames: number;
  passed: boolean;
  intervalSemitones?: number;
}

export interface WeakIntervalStat {
  intervalName: string;
  semitones: number;
  avgAbsCents: number;
  hitRate: number;
  attempts: number;
}

export interface AcousticReport {
  id: string;
  timestamp: string;
  stage: TrainingStage;
  exerciseTitle: string;
  prescriptionId?: string;
  overallHitRate: number; // 0..100
  passedNotes: number;
  totalNotes: number;
  meanCentsOffset: number;
  medianCentsOffset: number;
  tendency: 'flat' | 'sharp' | 'balanced';
  pitchJitterCents: number;
  breathStabilityScore: number; // 0..100
  notes: NoteAcousticSummary[];
  weakIntervals: WeakIntervalStat[];
  vocalRange: VocalRange;
  timbre?: TimbreSummary;
}

export interface RawNoteAttempt {
  label: string;
  jianpu: string;
  targetMidi: number;
  centsSamples: number[];
  heldSec: number;
  passed: boolean;
  intervalSemitones?: number;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function stdDev(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

export function clampCentsForStats(cents: number): number {
  // Ignore extreme >400c background/breath artifacts when computing averages
  return Math.max(-400, Math.min(400, cents));
}

export function buildAcousticReport(params: {
  stage: TrainingStage;
  exerciseTitle: string;
  prescriptionId?: string;
  attempts: RawNoteAttempt[];
  vocalRange: VocalRange;
  toleranceCents?: number;
  timbreFrames?: TimbreFrame[];
}): AcousticReport {
  const tolerance = params.toleranceCents ?? 25;
  const allCents: number[] = [];
  const noteSummaries: NoteAcousticSummary[] = [];
  const intervalMap = new Map<number, { absSum: number; hits: number; frames: number; count: number }>();

  for (const att of params.attempts) {
    const valid = att.centsSamples
      .filter((c) => Number.isFinite(c) && Math.abs(c) <= 450)
      .map(clampCentsForStats);

    const voicedFrames = valid.length;
    const hitFrames = valid.filter((c) => Math.abs(c) <= tolerance).length;
    const hitRate = voicedFrames > 0 ? Math.round((hitFrames / voicedFrames) * 100) : 0;
    const avgCents = voicedFrames > 0 ? Math.round(valid.reduce((a, b) => a + b, 0) / voicedFrames) : 0;
    const medCents = voicedFrames > 0 ? Math.round(median(valid)) : 0;
    const jitter = voicedFrames >= 2 ? Math.round(stdDev(valid)) : 0;

    allCents.push(...valid);

    noteSummaries.push({
      label: att.label,
      jianpu: att.jianpu,
      targetMidi: att.targetMidi,
      targetNote: midiToNoteName(att.targetMidi),
      sungMeanMidi: voicedFrames > 0 ? Number((att.targetMidi + avgCents / 100).toFixed(2)) : null,
      avgCents,
      medianCents: medCents,
      hitRate,
      jitterCents: jitter,
      heldSec: Number(att.heldSec.toFixed(2)),
      voicedFrames,
      passed: att.passed,
      intervalSemitones: att.intervalSemitones,
    });

    if (att.intervalSemitones !== undefined && att.intervalSemitones !== 0 && voicedFrames > 0) {
      const key = Math.abs(att.intervalSemitones);
      const cur = intervalMap.get(key) ?? { absSum: 0, hits: 0, frames: 0, count: 0 };
      cur.absSum += valid.reduce((a, b) => a + Math.abs(b), 0);
      cur.hits += hitFrames;
      cur.frames += voicedFrames;
      cur.count += 1;
      intervalMap.set(key, cur);
    }
  }

  const totalVoiced = allCents.length;
  const totalHits = allCents.filter((c) => Math.abs(c) <= tolerance).length;
  const overallHitRate = totalVoiced > 0 ? Math.round((totalHits / totalVoiced) * 100) : 0;
  const meanCentsOffset = totalVoiced > 0 ? Math.round(allCents.reduce((a, b) => a + b, 0) / totalVoiced) : 0;
  const medianCentsOffset = totalVoiced > 0 ? Math.round(median(allCents)) : 0;

  let tendency: 'flat' | 'sharp' | 'balanced' = 'balanced';
  if (medianCentsOffset <= -15) tendency = 'flat';
  else if (medianCentsOffset >= 15) tendency = 'sharp';

  const jitters = noteSummaries.filter((n) => n.voicedFrames >= 4).map((n) => n.jitterCents);
  const pitchJitterCents = jitters.length > 0
    ? Math.round(jitters.reduce((a, b) => a + b, 0) / jitters.length)
    : 0;

  // Legacy field name, measures pitch stability only: 100 at <= 10c jitter, drops linearly toward 20 at >= 65c jitter
  const breathStabilityScore =
    totalVoiced === 0
      ? 0
      : Math.max(15, Math.min(100, Math.round(100 - Math.max(0, pitchJitterCents - 10) * 1.45)));

  const weakIntervals: WeakIntervalStat[] = [...intervalMap.entries()]
    .map(([semitones, stat]) => ({
      intervalName: intervalNameZh(semitones),
      semitones,
      avgAbsCents: Math.round(stat.absSum / Math.max(1, stat.frames)),
      hitRate: Math.round((stat.hits / Math.max(1, stat.frames)) * 100),
      attempts: stat.count,
    }))
    .sort((a, b) => a.hitRate - b.hitRate || b.avgAbsCents - a.avgAbsCents);

  return {
    id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    stage: params.stage,
    exerciseTitle: params.exerciseTitle,
    prescriptionId: params.prescriptionId,
    overallHitRate,
    passedNotes: noteSummaries.filter((n) => n.passed).length,
    totalNotes: noteSummaries.length,
    meanCentsOffset,
    medianCentsOffset,
    tendency,
    pitchJitterCents,
    breathStabilityScore,
    notes: noteSummaries,
    weakIntervals,
    vocalRange: params.vocalRange,
    timbre: params.timbreFrames ? summarizeTimbreSession(params.timbreFrames) : undefined,
  };
}

export function evaluateLiveCoachingCue(recentCents: number[], tolerance = 25): {
  kind: 'idle' | 'hit' | 'flat' | 'sharp' | 'shaky';
  text: string;
} {
  if (recentCents.length < 6) {
    return { kind: 'idle', text: '深吸一口气，放松肩膀，听清参考音后轻声跟唱' };
  }
  const med = median(recentCents);
  const jitter = stdDev(recentCents);

  if (Math.abs(med) <= tolerance && jitter <= 26) {
    return { kind: 'hit', text: '就是这个音！用同样的轻声继续唱 ✓' };
  }
  if (jitter > 36) {
    return { kind: 'shaky', text: '音高有点晃，试着把声音放轻，慢慢呼气' };
  }
  if (med < -tolerance) {
    return { kind: 'flat', text: '音偏低了 ↑：眉心微抬、微微露齿微笑，把声音往前上方轻抛一点' };
  }
  if (med > tolerance) {
    return { kind: 'sharp', text: '音偏高了 ↓：肩膀沉下来、喉咙别紧绷，像轻轻叹气一样把音落回绿带' };
  }
  return { kind: 'hit', text: '非常接近目标音了，再微调稳住 1 秒 ✓' };
}

export { centsFromTargetMidi };
