import {
  intervalNameZh,
  midiToJianpu,
  midiToNoteName,
  transposeForRange,
  type VocalRange,
} from '@/audio/musicTheory';
import type { TrainingStage } from '@/audio/acousticAnalyzer';

export interface MelodyNoteSpec {
  offset: number;
  beats: number;
  lyric: string;
}

export interface MelodySong {
  id: string;
  title: string;
  subtitle: string;
  bpm: number;
  difficulty: '入门' | '巩固' | '进阶';
  description: string;
  notes: MelodyNoteSpec[];
}

export const BEGINNER_MELODIES: MelodySong[] = [
  {
    id: 'twinkle',
    title: '小星星（乐句）',
    subtitle: '1 1 5 5 6 6 5 — 五度跳跃入门',
    bpm: 80,
    difficulty: '入门',
    description: '最适合零基础建立 1-5-6 音高框架，节奏方正、起音平稳。',
    notes: [
      { offset: 0, beats: 1.5, lyric: '一' },
      { offset: 0, beats: 1.5, lyric: '闪' },
      { offset: 7, beats: 1.5, lyric: '一' },
      { offset: 7, beats: 1.5, lyric: '闪' },
      { offset: 9, beats: 1.5, lyric: '亮' },
      { offset: 9, beats: 1.5, lyric: '晶' },
      { offset: 7, beats: 2.5, lyric: '晶' },
      { offset: 5, beats: 1.5, lyric: '满' },
      { offset: 5, beats: 1.5, lyric: '天' },
      { offset: 4, beats: 1.5, lyric: '都' },
      { offset: 4, beats: 1.5, lyric: '是' },
      { offset: 2, beats: 1.5, lyric: '小' },
      { offset: 2, beats: 1.5, lyric: '星' },
      { offset: 0, beats: 2.5, lyric: '星' },
    ],
  },
  {
    id: 'ode_to_joy',
    title: '欢乐颂（乐句）',
    subtitle: '3 3 4 5 5 4 3 2 — 级进音准训练',
    bpm: 82,
    difficulty: '入门',
    description: '全程几乎是相邻级进音（二度），最能稳固“台阶式”音高控制。',
    notes: [
      { offset: 4, beats: 1.5, lyric: '欢' },
      { offset: 4, beats: 1.5, lyric: '乐' },
      { offset: 5, beats: 1.5, lyric: '女' },
      { offset: 7, beats: 1.5, lyric: '神' },
      { offset: 7, beats: 1.5, lyric: '圣' },
      { offset: 5, beats: 1.5, lyric: '洁' },
      { offset: 4, beats: 1.5, lyric: '美' },
      { offset: 2, beats: 1.5, lyric: '丽' },
      { offset: 0, beats: 1.5, lyric: '灿' },
      { offset: 0, beats: 1.5, lyric: '烂' },
      { offset: 2, beats: 1.5, lyric: '光' },
      { offset: 4, beats: 1.5, lyric: '芒' },
      { offset: 4, beats: 2.0, lyric: '照' },
      { offset: 2, beats: 1.0, lyric: '大' },
      { offset: 2, beats: 2.5, lyric: '地' },
    ],
  },
  {
    id: 'two_tigers',
    title: '两只老虎（乐句）',
    subtitle: '1 2 3 1 · 3 4 5 — 三度回归练习',
    bpm: 84,
    difficulty: '入门',
    description: '反复强化 1-2-3 回到 1 以及 3-4-5 的稳定收尾，不易跑调。',
    notes: [
      { offset: 0, beats: 1.5, lyric: '两' },
      { offset: 2, beats: 1.5, lyric: '只' },
      { offset: 4, beats: 1.5, lyric: '老' },
      { offset: 0, beats: 1.5, lyric: '虎' },
      { offset: 0, beats: 1.5, lyric: '两' },
      { offset: 2, beats: 1.5, lyric: '只' },
      { offset: 4, beats: 1.5, lyric: '老' },
      { offset: 0, beats: 1.5, lyric: '虎' },
      { offset: 4, beats: 1.5, lyric: '跑' },
      { offset: 5, beats: 1.5, lyric: '得' },
      { offset: 7, beats: 2.5, lyric: '快' },
      { offset: 4, beats: 1.5, lyric: '跑' },
      { offset: 5, beats: 1.5, lyric: '得' },
      { offset: 7, beats: 2.5, lyric: '快' },
    ],
  },
  {
    id: 'jasmine',
    title: '茉莉花（选段）',
    subtitle: '3 3 5 6 1\' 6 5 — 五声音阶实战',
    bpm: 76,
    difficulty: '巩固',
    description: '经典中国五声旋律，衔接 L3 五声音阶练习，培养舒展的连音气息。',
    notes: [
      { offset: 4, beats: 1.5, lyric: '好' },
      { offset: 4, beats: 1.0, lyric: '一' },
      { offset: 7, beats: 1.5, lyric: '朵' },
      { offset: 9, beats: 1.5, lyric: '美' },
      { offset: 12, beats: 1.5, lyric: '丽' },
      { offset: 9, beats: 1.5, lyric: '的' },
      { offset: 7, beats: 2.5, lyric: '茉' },
      { offset: 7, beats: 1.5, lyric: '莉' },
      { offset: 4, beats: 1.5, lyric: '花' },
      { offset: 2, beats: 1.5, lyric: '芬' },
      { offset: 4, beats: 1.5, lyric: '芳' },
      { offset: 7, beats: 1.5, lyric: '美' },
      { offset: 4, beats: 1.5, lyric: '丽' },
      { offset: 2, beats: 2.5, lyric: '满' },
      { offset: 0, beats: 2.5, lyric: '枝' },
    ],
  },
  {
    id: 'farewell',
    title: '送别（选段）',
    subtitle: '5 3 5 1\' 6 1\' 5 — 流行抒情气息练习',
    bpm: 72,
    difficulty: '进阶',
    description: '慢速抒情长音，专攻长音稳定度与中音到高音的平滑连接。',
    notes: [
      { offset: 7, beats: 2.0, lyric: '长' },
      { offset: 4, beats: 1.5, lyric: '亭' },
      { offset: 7, beats: 1.5, lyric: '外' },
      { offset: 12, beats: 2.5, lyric: '古' },
      { offset: 9, beats: 2.0, lyric: '道' },
      { offset: 12, beats: 1.5, lyric: '边' },
      { offset: 7, beats: 3.0, lyric: '芳' },
      { offset: 7, beats: 1.5, lyric: '草' },
      { offset: 0, beats: 1.5, lyric: '碧' },
      { offset: 2, beats: 1.5, lyric: '连' },
      { offset: 4, beats: 1.5, lyric: '天' },
      { offset: 2, beats: 1.5, lyric: '晚' },
      { offset: 0, beats: 3.0, lyric: '风' },
    ],
  },
];

export interface LessonPrescription {
  id: string;
  title: string;
  stage: TrainingStage;
  goal: string;
  coachingTip: string;
  breathingCue: string;
  songId?: string;
  customOffsets?: number[];
  intervals?: number[];
  holdSec?: number;
  tempoRate?: 0.75 | 1.0;
  transposeOffset?: number;
  estimatedMinutes: number;
  completed?: boolean;
  lastScore?: number;
}

export interface DrillStep {
  id: string;
  label: string;
  jianpu: string;
  lyric?: string;
  targetMidi: number;
  noteName: string;
  holdSec: number;
  durationSec: number;
  referenceRootMidi?: number;
  intervalSemitones?: number;
}

export interface ExecutableDrill {
  prescription: LessonPrescription;
  tonicMidi: number;
  steps: DrillStep[];
  bpm: number;
  tempoRate: 0.75 | 1.0;
  transposeOffset: number;
  mode: 'hold' | 'melody';
}

export const STRUGGLE_OPTIONS = [
  { id: 'cant_find_pitch', label: '听完伴奏找不到起音调' },
  { id: 'sing_flat', label: '唱着唱着越唱越低/跑偏' },
  { id: 'high_strain', label: '高音容易挤卡、喊不上去' },
  { id: 'breath_shaky', label: '声音发抖、长音稳不住' },
  { id: 'jump_miss', label: '音高大跳（高/低跨度）总够不到' },
  { id: 'ktv_goal', label: '零基础想在 KTV 把常见歌唱准' },
] as const;

export function buildDrillFromPrescription(
  prescription: LessonPrescription,
  vocalRange: VocalRange,
  override?: { transposeOffset?: number; tempoRate?: 0.75 | 1.0 }
): ExecutableDrill {
  const transposeOffset = override?.transposeOffset ?? prescription.transposeOffset ?? 0;
  const tempoRate = override?.tempoRate ?? prescription.tempoRate ?? 1.0;

  if (prescription.stage === 'L4') {
    const song =
      BEGINNER_MELODIES.find((s) => s.id === prescription.songId) ?? BEGINNER_MELODIES[0];
    const offsets = song.notes.map((n) => n.offset);
    const tonicMidi = transposeForRange(offsets, vocalRange, transposeOffset);
    const secPerBeat = 60 / song.bpm / tempoRate;
    const steps: DrillStep[] = song.notes.map((n, idx) => {
      const targetMidi = tonicMidi + n.offset;
      const prevMidi = idx > 0 ? tonicMidi + song.notes[idx - 1].offset : targetMidi;
      return {
        id: `${song.id}_${idx}`,
        label: `${n.lyric} (${midiToJianpu(targetMidi, tonicMidi)})`,
        jianpu: midiToJianpu(targetMidi, tonicMidi),
        lyric: n.lyric,
        targetMidi,
        noteName: midiToNoteName(targetMidi),
        holdSec: Math.min(0.85, Math.max(0.45, n.beats * secPerBeat * 0.55)),
        durationSec: n.beats * secPerBeat,
        intervalSemitones: idx > 0 ? targetMidi - prevMidi : 0,
      };
    });
    return {
      prescription: { ...prescription, songId: song.id },
      tonicMidi,
      steps,
      bpm: Math.round(song.bpm * tempoRate),
      tempoRate,
      transposeOffset,
      mode: 'melody',
    };
  }

  if (prescription.stage === 'baseline') {
    const offsets = [0, 4, 7];
    const tonicMidi = transposeForRange(offsets, vocalRange, transposeOffset);
    const labels = ['摸底 1：舒适单音', '摸底 2：大三度上行', '摸底 3：纯五度跳跃'];
    const steps: DrillStep[] = offsets.map((off, idx) => {
      const targetMidi = tonicMidi + off;
      return {
        id: `base_${idx}`,
        label: labels[idx],
        jianpu: midiToJianpu(targetMidi, tonicMidi),
        targetMidi,
        noteName: midiToNoteName(targetMidi),
        holdSec: 1.3,
        durationSec: 2.2,
        referenceRootMidi: idx > 0 ? tonicMidi : undefined,
        intervalSemitones: off,
      };
    });
    return {
      prescription,
      tonicMidi,
      steps,
      bpm: 72,
      tempoRate: 1.0,
      transposeOffset,
      mode: 'hold',
    };
  }

  if (prescription.stage === 'L2') {
    const intervals =
      prescription.intervals && prescription.intervals.length > 0
        ? prescription.intervals
        : [2, 3, 4, 7];
    const maxOff = Math.max(...intervals, 7);
    const tonicMidi = transposeForRange([0, maxOff], vocalRange, transposeOffset);
    const holdSec = prescription.holdSec ?? 1.2;
    const steps: DrillStep[] = [];
    intervals.forEach((semi, idx) => {
      const targetMidi = tonicMidi + semi;
      steps.push({
        id: `l2_${idx}_root`,
        label: `${intervalNameZh(semi)} · 基准音`,
        jianpu: '1',
        targetMidi: tonicMidi,
        noteName: midiToNoteName(tonicMidi),
        holdSec: 0.9,
        durationSec: 1.4,
        intervalSemitones: 0,
      });
      steps.push({
        id: `l2_${idx}_target`,
        label: `${intervalNameZh(semi)} · 目标音`,
        jianpu: midiToJianpu(targetMidi, tonicMidi),
        targetMidi,
        noteName: midiToNoteName(targetMidi),
        holdSec,
        durationSec: 1.8,
        referenceRootMidi: tonicMidi,
        intervalSemitones: semi,
      });
    });
    return {
      prescription,
      tonicMidi,
      steps,
      bpm: 76,
      tempoRate,
      transposeOffset,
      mode: 'hold',
    };
  }

  if (prescription.stage === 'L3') {
    const offsets =
      prescription.customOffsets && prescription.customOffsets.length > 0
        ? prescription.customOffsets
        : [0, 2, 4, 7, 9, 7, 4, 2, 0];
    const tonicMidi = transposeForRange(offsets, vocalRange, transposeOffset);
    const holdSec = prescription.holdSec ?? 1.0;
    const steps: DrillStep[] = offsets.map((off, idx) => {
      const targetMidi = tonicMidi + off;
      const prevOff = idx > 0 ? offsets[idx - 1] : off;
      const jp = midiToJianpu(targetMidi, tonicMidi);
      return {
        id: `l3_${idx}`,
        label: `五声音阶 · ${jp}`,
        jianpu: jp,
        targetMidi,
        noteName: midiToNoteName(targetMidi),
        holdSec,
        durationSec: 1.5,
        intervalSemitones: off - prevOff,
      };
    });
    return {
      prescription,
      tonicMidi,
      steps,
      bpm: 80,
      tempoRate,
      transposeOffset,
      mode: 'hold',
    };
  }

  const offsets =
    prescription.customOffsets && prescription.customOffsets.length > 0
      ? prescription.customOffsets
      : [0, 2, 4, 5, 7];
  const tonicMidi = transposeForRange(offsets, vocalRange, transposeOffset);
  const holdSec = prescription.holdSec ?? 1.5;
  const steps: DrillStep[] = offsets.map((off, idx) => {
    const targetMidi = tonicMidi + off;
    const jp = midiToJianpu(targetMidi, tonicMidi);
    return {
      id: `l1_${idx}`,
      label: `单音定准 #${idx + 1} (${jp})`,
      jianpu: jp,
      targetMidi,
      noteName: midiToNoteName(targetMidi),
      holdSec,
      durationSec: 2.0,
      intervalSemitones: idx > 0 ? off - offsets[idx - 1] : 0,
    };
  });
  return {
    prescription,
    tonicMidi,
    steps,
    bpm: 72,
    tempoRate,
    transposeOffset,
    mode: 'hold',
  };
}

export const FREE_PRESCRIPTIONS: Record<'L1' | 'L2' | 'L3', LessonPrescription> = {
  L1: {
    id: 'free_l1',
    title: 'L1 单音模唱 · 1.5秒稳音定准',
    stage: 'L1',
    goal: '听清钢琴标准音，用轻柔平稳的声音命中绿色音准带并稳住 1.5 秒。',
    coachingTip: '起音前先在心里默唱一遍音高，再用轻声“嗯(m)”或“呜(u)”滑入目标音。',
    breathingCue: '吸气到腰腹微微鼓起，呼气像吹蜡烛火苗一样匀速稳定。',
    customOffsets: [0, 2, 4, 5, 7],
    holdSec: 1.5,
    tempoRate: 1.0,
    estimatedMinutes: 4,
  },
  L2: {
    id: 'free_l2',
    title: 'L2 音程爬坡 · 二度/三度/五度',
    stage: 'L2',
    goal: '建立相对音高距离感，精准唱准大二度、小三度、大三度与纯五度。',
    coachingTip: '先稳住基准音 1，再在脑中听见第二个音的“台阶高度”，一步到位别拖泥带水。',
    breathingCue: '向上跳音程时别仰头抬下巴，保持喉咙放松、小腹轻轻加一点托力。',
    intervals: [2, 3, 4, 7],
    holdSec: 1.2,
    tempoRate: 1.0,
    estimatedMinutes: 5,
  },
  L3: {
    id: 'free_l3',
    title: 'L3 五声音阶 · 1-2-3-5-6 上下行',
    stage: 'L3',
    goal: '连贯唱准中国音乐最常用的五声音阶上下行，打通音阶肌肉记忆。',
    coachingTip: '上行时保持轻盈微笑感，下行回到 1 时不要泄气垮音。',
    breathingCue: '连贯换音时喉头不动，气息像一条平滑的丝带不断流。',
    customOffsets: [0, 2, 4, 7, 9, 7, 4, 2, 0],
    holdSec: 1.0,
    tempoRate: 1.0,
    estimatedMinutes: 5,
  },
};
