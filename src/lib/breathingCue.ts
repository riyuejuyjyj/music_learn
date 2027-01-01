// Migrate only known legacy hints at display time. Leave saved lessons intact.
const oldCues = new Set([
  '吸气至腰腹自然扩张，匀速轻柔吐气。',
  '手放小腹，吐气时保持小腹微微向内兜住，音量小一点反而更稳。',
  '向上跨度大时，小腹稍微多给一点点气息托力，喉咙依然松弛。',
  '跳音瞬间喉咙保持放松，小腹轻轻托气。',
  '吸气不抬肩，保持小腹微撑稳住 1.5 秒。',
  '吸气到腰腹微微鼓起，呼气像吹蜡烛火苗一样匀速稳定。',
  '向上跳音程时别仰头抬下巴，保持喉咙放松、小腹轻轻加一点托力。',
  '小腹托住',
]);

export const BREATHING_HINT = '手掌轻放肚脐上方。吸气时感受手掌微微向外，轻声发「嘶」时让它慢慢回落。';

export function clarifyBreathingCue(cue: string): string {
  return oldCues.has(cue.trim()) ? BREATHING_HINT : cue;
}
