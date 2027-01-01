import { describe, expect, it } from 'vitest';
import {
  extractJsonActionBlock,
  generateLocalAdaptivePlan,
  sanitizeLessonPlan,
  sanitizePrescription,
} from '@/services/qwenCoach';
import {
  BEGINNER_MELODIES,
  buildDrillFromPrescription,
  L0_LESSONS,
  normalizeStruggleIds,
  parseJianpuChorus,
} from '@/data/curriculum';
import { DEFAULT_VOCAL_RANGE } from '@/audio/musicTheory';

describe('AI Coach Prescription Parser & Fallback', () => {
  it('extracts fenced JSON prescription cleanly from Markdown reply', () => {
    const reply = `你今天进步很大！\n\n\`\`\`json\n{"nextDrill":{"title":"五度纠偏","stage":"L2","goal":"唱准纯五度","coachingTip":"微笑提气","breathingCue":"小腹托住","intervals":[2,7],"holdSec":1.4,"estimatedMinutes":3}}\n\`\`\``;
    const { cleanText, parsedJson } = extractJsonActionBlock(reply);
    expect(cleanText).toBe('你今天进步很大！');
    expect(parsedJson).not.toBeNull();
    const rx = sanitizePrescription(parsedJson!.nextDrill);
    expect(rx?.stage).toBe('L2');
    expect(rx?.intervals).toEqual([2, 7]);
    expect(rx?.holdSec).toBe(1.4);
  });

  it('builds executable drills from AI lesson plans and local fallback plans', () => {
    const localPlan = generateLocalAdaptivePlan({
      onboardingCompleted: true,
      struggles: ['sing_flat', 'jump_miss'],
      goalNote: '想唱好送别',
      vocalRange: DEFAULT_VOCAL_RANGE,
    });
    expect(localPlan.lessons.length).toBe(4);
    for (const lesson of localPlan.lessons) {
      const drill = buildDrillFromPrescription(lesson, DEFAULT_VOCAL_RANGE);
      expect(drill.steps.length).toBeGreaterThan(0);
    }

    const sanitized = sanitizeLessonPlan({
      stageTitle: '测试阶段',
      coachGreeting: '欢迎回来',
      weeklyFocus: '稳音',
      lessons: [{ title: '单音', stage: 'L1', customOffsets: [0, 2, 4] }],
    });
    expect(sanitized?.lessons[0].stage).toBe('L1');
  });

  it('parses custom jianpu chorus notation and builds all L4 songbook drills', () => {
    const parsed = parseJianpuChorus("5, 1 3 5 - b7 1'", '奇异恩典甘甜');
    expect(parsed.length).toBe(6);
    expect(parsed[0]).toEqual({ offset: -5, beats: 1.5, lyric: '奇' });
    expect(parsed[3]).toEqual({ offset: 7, beats: 2.5, lyric: '典' });
    expect(parsed[4].offset).toBe(10); // b7
    expect(parsed[5].offset).toBe(12); // 1'

    expect(BEGINNER_MELODIES.length).toBe(10);
    for (const song of BEGINNER_MELODIES) {
      const drill = buildDrillFromPrescription(
        {
          id: `t_${song.id}`,
          title: song.title,
          stage: 'L4',
          goal: song.description,
          coachingTip: '',
          breathingCue: '',
          songId: song.id,
          estimatedMinutes: 3,
        },
        DEFAULT_VOCAL_RANGE
      );
      expect(drill.steps.length).toBe(song.notes.length);
    }
  });

  it('normalizes Chinese and English struggle IDs so local adaptive plan respects user choices', () => {
    expect(L0_LESSONS.length).toBe(6);
    const normalized = normalizeStruggleIds([
      '唱着唱着越唱越低/跑偏',
      'no_idea',
      'sing_flat',
    ]);
    expect(normalized).toEqual(['sing_flat', 'no_idea']);

    const flatPlan = generateLocalAdaptivePlan({
      onboardingCompleted: true,
      struggles: ['唱着唱着越唱越低/跑偏'],
      goalNote: '',
      vocalRange: DEFAULT_VOCAL_RANGE,
    });
    expect(flatPlan.lessons[0].coachingTip).toContain('颧肌');
    expect(flatPlan.coachGreeting).toContain('通用中音');
  });
});
