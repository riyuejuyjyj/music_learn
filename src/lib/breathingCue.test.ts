import { describe, expect, it } from 'vitest';
import { clarifyBreathingCue } from './breathingCue';

describe('clarifyBreathingCue', () => {
  it.each([
    '跳音瞬间喉咙保持放松，小腹轻轻托气。',
    '吸气不抬肩，保持小腹微撑稳住 1.5 秒。',
    '吸气至腰腹自然扩张，匀速轻柔吐气。',
    '手放小腹，吐气时保持小腹微微向内兜住，音量小一点反而更稳。',
  ])('replaces an abstract cue with a tactile exercise: %s', (cue) => {
    const result = clarifyBreathingCue(cue);
    expect(result).not.toMatch(/托气|微撑|腰腹自然扩张|兜住/);
    expect(result).toMatch(/手|掌/);
    expect(result).toMatch(/腹|肚|肋/);
    expect(result).toMatch(/吸气|呼气|吐气|嘶/);
    expect(clarifyBreathingCue(result)).toBe(result);
  });

  it.each([
    '手掌轻放肚脐上方，吸气时感受手掌轻轻向外移动。',
    '手掌轻放小腹，吐气时感受手掌慢慢回落。',
    '在乐句空隙自然换气。',
  ])('preserves an actionable cue: %s', (cue) => {
    expect(clarifyBreathingCue(cue)).toBe(cue);
  });
});
