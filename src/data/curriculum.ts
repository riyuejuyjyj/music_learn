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
  isCustom?: boolean;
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
    title: '茉莉花（副歌）',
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
    title: '送别（副歌）',
    subtitle: '5 3 5 1\' 6 1\' 5 — 抒情长音气息练习',
    bpm: 72,
    difficulty: '巩固',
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
  {
    id: 'auld_lang_syne',
    title: '友谊地久天长（副歌）',
    subtitle: '5, 1 1 1 3 2 1 2 3 — 经典低音起唱与上行',
    bpm: 74,
    difficulty: '巩固',
    description: '从低音 5, 稳稳切入主音 1，训练低中音衔接与温暖饱满的抒情共鸣。',
    notes: [
      { offset: -5, beats: 1.5, lyric: '怎' },
      { offset: 0, beats: 2.0, lyric: '能' },
      { offset: 0, beats: 1.0, lyric: '忘' },
      { offset: 0, beats: 1.5, lyric: '记' },
      { offset: 4, beats: 1.5, lyric: '旧' },
      { offset: 2, beats: 2.0, lyric: '日' },
      { offset: 0, beats: 1.0, lyric: '朋' },
      { offset: 2, beats: 1.5, lyric: '友' },
      { offset: 4, beats: 1.5, lyric: '心' },
      { offset: 0, beats: 1.5, lyric: '中' },
      { offset: 0, beats: 1.5, lyric: '能' },
      { offset: 4, beats: 1.5, lyric: '不' },
      { offset: 7, beats: 1.5, lyric: '怀' },
      { offset: 9, beats: 3.0, lyric: '想' },
    ],
  },
  {
    id: 'kangding',
    title: '康定情歌（副歌）',
    subtitle: '6 6 6 5 6 1\' 6 — 经典五声节奏副歌',
    bpm: 84,
    difficulty: '巩固',
    description: '明快上口的五声民歌副歌，专攻轻盈咬字与高音 1\' 的轻松点触。',
    notes: [
      { offset: 9, beats: 1.5, lyric: '跑' },
      { offset: 9, beats: 1.5, lyric: '马' },
      { offset: 9, beats: 1.5, lyric: '溜' },
      { offset: 7, beats: 1.0, lyric: '溜' },
      { offset: 9, beats: 1.0, lyric: '的' },
      { offset: 12, beats: 1.5, lyric: '山' },
      { offset: 9, beats: 2.5, lyric: '上' },
      { offset: 9, beats: 1.5, lyric: '一' },
      { offset: 7, beats: 1.5, lyric: '朵' },
      { offset: 4, beats: 1.5, lyric: '溜' },
      { offset: 7, beats: 1.0, lyric: '溜' },
      { offset: 9, beats: 1.0, lyric: '的' },
      { offset: 7, beats: 1.5, lyric: '云' },
      { offset: 4, beats: 2.5, lyric: '哟' },
    ],
  },
  {
    id: 'amazing_grace',
    title: '奇异恩典（副歌）',
    subtitle: '5, 1 3 1 3 2 1 6, 5, — 宽广气息与大跳',
    bpm: 68,
    difficulty: '进阶',
    description: '欧美声乐教学最经典的五声慢板副歌，训练三度/四度大跳不断气。',
    notes: [
      { offset: -5, beats: 1.5, lyric: '奇' },
      { offset: 0, beats: 2.5, lyric: '异' },
      { offset: 4, beats: 1.0, lyric: '恩' },
      { offset: 0, beats: 1.0, lyric: '典' },
      { offset: 4, beats: 2.5, lyric: '何' },
      { offset: 2, beats: 1.5, lyric: '等' },
      { offset: 0, beats: 2.5, lyric: '甘' },
      { offset: -3, beats: 1.5, lyric: '甜' },
      { offset: -5, beats: 2.5, lyric: '我' },
      { offset: -5, beats: 1.5, lyric: '罪' },
      { offset: 0, beats: 2.5, lyric: '已' },
      { offset: 4, beats: 1.0, lyric: '得' },
      { offset: 0, beats: 1.0, lyric: '赦' },
      { offset: 4, beats: 2.5, lyric: '免' },
      { offset: 2, beats: 1.5, lyric: '重' },
      { offset: 7, beats: 3.0, lyric: '生' },
    ],
  },
  {
    id: 'edelweiss',
    title: '雪绒花（副歌）',
    subtitle: '3 5 2\' 1\' 5 4 3 — 华尔兹高音跨越',
    bpm: 74,
    difficulty: '进阶',
    description: '优美三拍子经典副歌，攻克 5→2\' 五度上行轻声高音与柔和落音。',
    notes: [
      { offset: 4, beats: 2.0, lyric: '雪' },
      { offset: 7, beats: 1.5, lyric: '绒' },
      { offset: 14, beats: 2.5, lyric: '花' },
      { offset: 12, beats: 2.0, lyric: '雪' },
      { offset: 7, beats: 1.5, lyric: '绒' },
      { offset: 5, beats: 2.5, lyric: '花' },
      { offset: 4, beats: 1.5, lyric: '每' },
      { offset: 4, beats: 1.5, lyric: '天' },
      { offset: 4, beats: 1.5, lyric: '清' },
      { offset: 5, beats: 1.5, lyric: '晨' },
      { offset: 7, beats: 1.5, lyric: '迎' },
      { offset: 9, beats: 2.0, lyric: '接' },
      { offset: 7, beats: 3.0, lyric: '我' },
    ],
  },
  {
    id: 'pop_ballad_1645',
    title: '流行抒情副歌（1-3-5-6 经典走向）',
    subtitle: '3 5 6 5 3 2 1 · 2 3 5 6 5 — KTV 通用副歌训练',
    bpm: 76,
    difficulty: '进阶',
    description: '融合华语抒情歌最常见的副歌旋律走向与收尾下行，唱稳即可迁移多首 KTV 情歌。',
    notes: [
      { offset: 4, beats: 1.5, lyric: '微' },
      { offset: 7, beats: 1.5, lyric: '风' },
      { offset: 9, beats: 2.0, lyric: '吹' },
      { offset: 7, beats: 1.5, lyric: '过' },
      { offset: 4, beats: 1.5, lyric: '熟' },
      { offset: 2, beats: 1.5, lyric: '悉' },
      { offset: 0, beats: 2.5, lyric: '街' },
      { offset: 2, beats: 1.5, lyric: '口' },
      { offset: 4, beats: 1.5, lyric: '回' },
      { offset: 7, beats: 2.0, lyric: '忆' },
      { offset: 9, beats: 1.5, lyric: '悄' },
      { offset: 7, beats: 2.5, lyric: '悄' },
      { offset: 4, beats: 1.5, lyric: '落' },
      { offset: 2, beats: 1.5, lyric: '心' },
      { offset: 0, beats: 3.0, lyric: '头' },
    ],
  },
];

const JIANPU_DEGREE_TO_SEMITONE: Record<string, number> = {
  '1': 0,
  '2': 2,
  '3': 4,
  '4': 5,
  '5': 7,
  '6': 9,
  '7': 11,
};

/**
 * Parse a user-provided jianpu chorus string (e.g. "5, 1 2 3 5 - 6 1'") and optional lyrics
 * into MelodyNoteSpec[] so any song chorus can be sung with 60fps radar & auto-transposition.
 */
export function parseJianpuChorus(
  jianpuText: string,
  lyricsText = ''
): MelodyNoteSpec[] {
  const cleanedTokens = jianpuText
    .replace(/[|｜/\\，。、；;]/g, ' ')
    .replace(/’/g, "'")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const lyricChars = lyricsText
    .replace(/[\s，。！？、,.!?;；：:()（）【】《》\-—]/g, '')
    .split('');

  const notes: MelodyNoteSpec[] = [];
  let lyricIdx = 0;

  for (const token of cleanedTokens) {
    if (token === '-' || token === '—') {
      if (notes.length > 0) {
        notes[notes.length - 1].beats = Math.min(4.5, notes[notes.length - 1].beats + 1.0);
      }
      continue;
    }
    if (token === '0') continue;

    // Optional explicit beat suffix like "5:2" or "1':1.5"
    const [notePart, beatPart] = token.split(':');
    const m = /^([#b♯♭]?)([1-7])(['’,，]*)$/.exec(notePart);
    if (!m) continue;

    const acc = m[1];
    const deg = m[2];
    const marks = m[3];

    let offset = JIANPU_DEGREE_TO_SEMITONE[deg];
    if (acc === '#' || acc === '♯') offset += 1;
    if (acc === 'b' || acc === '♭') offset -= 1;

    for (const ch of marks) {
      if (ch === "'" || ch === '’') offset += 12;
      if (ch === ',' || ch === '，') offset -= 12;
    }

    const parsedBeat = beatPart ? Number(beatPart) : 1.5;
    const beats = Number.isFinite(parsedBeat) && parsedBeat >= 0.5 && parsedBeat <= 4.5
      ? parsedBeat
      : 1.5;

    const lyric = lyricChars[lyricIdx] ?? deg;
    lyricIdx++;
    notes.push({ offset, beats, lyric });
  }

  return notes.slice(0, 48);
}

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
  { id: 'no_idea', label: '我完全不知道自己哪里唱得不好，只知道唱得难听' },
  { id: 'cant_find_pitch', label: '听完伴奏找不到起音调' },
  { id: 'sing_flat', label: '唱着唱着越唱越低/跑偏' },
  { id: 'high_strain', label: '高音容易挤卡、喊不上去' },
  { id: 'breath_shaky', label: '声音发抖、长音稳不住' },
  { id: 'jump_miss', label: '音高大跳（高/低跨度）总够不到' },
  { id: 'ktv_goal', label: '零基础想在 KTV 把常见歌唱准' },
] as const;

export type StruggleId = (typeof STRUGGLE_OPTIONS)[number]['id'];

export function struggleToLabel(idOrLabel: string): string {
  const found = STRUGGLE_OPTIONS.find((o) => o.id === idOrLabel || o.label === idOrLabel);
  return found ? found.label : idOrLabel;
}

export function normalizeStruggleIds(values: string[]): string[] {
  const out: string[] = [];
  for (const v of values) {
    const found = STRUGGLE_OPTIONS.find((o) => o.id === v || o.label === v);
    const id = found ? found.id : v;
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

export type L0LessonId = 'L0-1' | 'L0-2' | 'L0-3' | 'L0-4' | 'L0-5' | 'L0-6';

export interface L0LessonMeta {
  id: L0LessonId;
  shortStep: string;
  title: string;
  subtitle: string;
  needsMic: boolean;
  minutes: number;
}

export const L0_LESSONS: L0LessonMeta[] = [
  {
    id: 'L0-1',
    shortStep: '听一听声音的高低',
    title: 'L0-1 认识声音的高低',
    subtitle: '不用开麦！先练耳朵分辨两个声音哪个更高、哪个更低',
    needsMic: false,
    minutes: 2,
  },
  {
    id: 'L0-2',
    shortStep: '分清音高和音量',
    title: 'L0-2 区分「音高」和「音量」+ 正反示范',
    subtitle: '不用开麦！听懂为什么“喊大声 ≠ 唱得高”，并听懂偏高/偏低/发抖长什么样',
    needsMic: false,
    minutes: 2,
  },
  {
    id: 'L0-3',
    shortStep: '轻松发出自己的声音',
    title: 'L0-3 认识自己的声音',
    subtitle: '从平时说话过渡到轻声「嗯——」，不判错、零压力',
    needsMic: true,
    minutes: 1,
  },
  {
    id: 'L0-4',
    shortStep: '让声音像电梯一样升降',
    title: 'L0-4 声音滑动控制',
    subtitle: '像坐电梯一样主动把声音慢慢滑高、滑低，学会控制嗓子升降',
    needsMic: true,
    minutes: 2,
  },
  {
    id: 'L0-5',
    shortStep: '试着模仿老师的声音',
    title: 'L0-5 模仿一个音（录音对比）',
    subtitle: '听老师唱「呜——」→ 模仿 → 交替回放老师与你的录音，一听就懂怎么调',
    needsMic: true,
    minutes: 2,
  },
  {
    id: 'L0-6',
    shortStep: '让声音保持稳定',
    title: 'L0-6 短暂稳住一个音',
    subtitle: '轻松稳住 1 秒钟，顺利毕业进入正式单音与歌曲训练！',
    needsMic: true,
    minutes: 2,
  },
];

export function buildDrillFromPrescription(
  prescription: LessonPrescription,
  vocalRange: VocalRange,
  override?: { transposeOffset?: number; tempoRate?: 0.75 | 1.0 },
  customSongs: MelodySong[] = []
): ExecutableDrill {
  const transposeOffset = override?.transposeOffset ?? prescription.transposeOffset ?? 0;
  const tempoRate = override?.tempoRate ?? prescription.tempoRate ?? 1.0;

  if (prescription.stage === 'L4') {
    const allSongs = [...customSongs, ...BEGINNER_MELODIES];
    const song =
      allSongs.find((s) => s.id === prescription.songId) ?? BEGINNER_MELODIES[0];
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
    breathingCue: '手掌放在肚脐上方，轻发「嘶」，感受手下慢慢回落。换口气，再轻唱「呜」。',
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
    breathingCue: '换到高音时保持下巴放松，试着让前后两个音一样轻。',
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
    breathingCue: '换音时轻声连着唱，听听中间有没有突然变响或断开。',
    customOffsets: [0, 2, 4, 7, 9, 7, 4, 2, 0],
    holdSec: 1.0,
    tempoRate: 1.0,
    estimatedMinutes: 5,
  },
};
