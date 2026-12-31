import { describe, expect, it } from 'vitest';
import {
  extractJsonActionBlock,
  generateLocalAdaptivePlan,
  sanitizeLessonPlan,
  sanitizePrescription,
} from '@/services/qwenCoach';
import { buildDrillFromPrescription } from '@/data/curriculum';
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
});
