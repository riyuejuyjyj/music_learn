import type { AcousticReport, TrainingStage } from '@/audio/acousticAnalyzer';
import { classifyVoiceTypeZh, midiToNoteName } from '@/audio/musicTheory';
import {
  BEGINNER_MELODIES,
  normalizeStruggleIds,
  struggleToLabel,
  type LessonPrescription,
} from '@/data/curriculum';
import type {
  AppSettings,
  CoachChatMessage,
  LessonPlan,
  PracticeRecord,
  UserProfile,
} from '@/services/storage';
import { BREATHING_HINT } from '@/lib/breathingCue';

export interface ConnectionCheckResult {
  ok: boolean;
  status: 'ok' | 'auth_error' | 'no_key' | 'offline';
  message: string;
  latencyMs?: number;
}

export interface StreamCallbacks {
  onContentDelta?: (fullContent: string) => void;
  onReasoningDelta?: (fullReasoning: string) => void;
}

export interface CoachReplyParsed {
  displayMarkdown: string;
  reasoning: string;
  nextDrill?: LessonPrescription;
  updatedPlan?: LessonPlan;
}

const VALID_STAGES: TrainingStage[] = ['L1', 'L2', 'L3', 'L4'];

function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

function getRootOriginUrl(apiBaseUrl: string): string {
  const norm = normalizeBaseUrl(apiBaseUrl);
  return norm.endsWith('/v1') ? norm.slice(0, -3) : norm;
}

export const OFFLINE_VPN_HINT =
  '本地练歌与规则助教完全可用；AI 私人声乐教练需连接校园网或 EasyConnect VPN 后使用。';

export async function testLlmConnection(settings: AppSettings): Promise<ConnectionCheckResult> {
  const baseUrl = normalizeBaseUrl(settings.apiBaseUrl);
  if (!baseUrl || baseUrl.includes('your-llm-endpoint')) {
    return {
      ok: false,
      status: 'offline',
      message: '请先填写有效的 AI 模型 API 地址。' + OFFLINE_VPN_HINT,
    };
  }

  const start = performance.now();
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8000);

  try {
    const root = getRootOriginUrl(baseUrl);
    const healthResp = await fetch(`${root}/health`, {
      method: 'GET',
      signal: controller.signal,
    });
    const latencyMs = Math.round(performance.now() - start);

    if (!settings.apiKey.trim()) {
      return {
        ok: false,
        status: 'no_key',
        latencyMs,
        message: `网关已连通（${latencyMs}ms），但尚未填写 API Key，请在上方填入后再保存。`,
      };
    }

    const modelsResp = await fetch(`${baseUrl}/models`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${settings.apiKey.trim()}`,
      },
      signal: controller.signal,
    });

    if (modelsResp.status === 401 || modelsResp.status === 403) {
      return {
        ok: false,
        status: 'auth_error',
        latencyMs,
        message: '网关已连通，但 API Key 鉴权失败（401），请核对密钥是否正确。',
      };
    }

    if (healthResp.ok || modelsResp.ok) {
      return {
        ok: true,
        status: 'ok',
        latencyMs,
        message: `连接成功！已接入 ${settings.model}（延迟 ${latencyMs}ms），AI 私人声乐导师已就位。`,
      };
    }

    return {
      ok: false,
      status: 'offline',
      latencyMs,
      message: `服务器返回异常状态 HTTP ${modelsResp.status}。${OFFLINE_VPN_HINT}`,
    };
  } catch {
    return {
      ok: false,
      status: 'offline',
      message: `无法连接到 AI 服务端。${OFFLINE_VPN_HINT}`,
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export function extractJsonActionBlock(rawText: string): {
  cleanText: string;
  parsedJson: Record<string, unknown> | null;
} {
  const regex = /```(?:json)?\s*([\s\S]*?)```/gi;
  let match: RegExpExecArray | null;
  let lastParsed: Record<string, unknown> | null = null;
  let lastFullMatch = '';

  while ((match = regex.exec(rawText)) !== null) {
    const candidate = match[1].trim();
    if (!candidate.startsWith('{')) continue;
    try {
      const obj = JSON.parse(candidate) as Record<string, unknown>;
      if (obj && typeof obj === 'object') {
        lastParsed = obj;
        lastFullMatch = match[0];
      }
    } catch {
      // Ignore partial or invalid JSON while streaming
    }
  }

  const cleanText = lastFullMatch
    ? rawText.replace(lastFullMatch, '').trim()
    : rawText.trim();

  return { cleanText, parsedJson: lastParsed };
}

export function sanitizePrescription(raw: unknown, idx = 0): LessonPrescription | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const stageRaw = String(r.stage ?? 'L1').toUpperCase() as TrainingStage;
  const stage: TrainingStage = VALID_STAGES.includes(stageRaw) ? stageRaw : 'L1';

  const title =
    typeof r.title === 'string' && r.title.trim() ? r.title.trim() : `${stage} 定制训练 #${idx + 1}`;
  const goal =
    typeof r.goal === 'string' && r.goal.trim() ? r.goal.trim() : '听清示范音，稳定进入绿色音准带。';
  const coachingTip =
    typeof r.coachingTip === 'string' && r.coachingTip.trim()
      ? r.coachingTip.trim()
      : '放松肩膀与下巴，先听清再轻声跟唱。';
  const breathingCue =
    typeof r.breathingCue === 'string' && r.breathingCue.trim()
      ? r.breathingCue.trim()
      : BREATHING_HINT;

  const validSongIds = new Set(BEGINNER_MELODIES.map((m) => m.id));
  const songId =
    typeof r.songId === 'string' && validSongIds.has(r.songId)
      ? r.songId
      : stage === 'L4'
      ? BEGINNER_MELODIES[0].id
      : undefined;

  const customOffsets = Array.isArray(r.customOffsets)
    ? r.customOffsets
        .map((v) => Math.round(Number(v)))
        .filter((v) => Number.isFinite(v) && v >= -5 && v <= 14)
        .slice(0, 12)
    : undefined;

  const intervals = Array.isArray(r.intervals)
    ? r.intervals
        .map((v) => Math.round(Number(v)))
        .filter((v) => Number.isFinite(v) && v >= 1 && v <= 12)
        .slice(0, 6)
    : undefined;

  const holdSecNum = Number(r.holdSec);
  const holdSec =
    Number.isFinite(holdSecNum) && holdSecNum >= 0.7 && holdSecNum <= 2.5
      ? Number(holdSecNum.toFixed(1))
      : stage === 'L1'
      ? 1.5
      : 1.1;

  const tempoRate: 0.75 | 1.0 = Number(r.tempoRate) <= 0.85 ? 0.75 : 1.0;
  const transposeNum = Number(r.transposeOffset);
  const transposeOffset =
    Number.isFinite(transposeNum) && Math.abs(transposeNum) <= 6 ? Math.round(transposeNum) : 0;

  const minsNum = Number(r.estimatedMinutes);
  const estimatedMinutes =
    Number.isFinite(minsNum) && minsNum >= 1 && minsNum <= 15 ? Math.round(minsNum) : 4;

  return {
    id: `rx_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
    title,
    stage,
    goal,
    coachingTip,
    breathingCue,
    songId,
    customOffsets: customOffsets && customOffsets.length >= 2 ? customOffsets : undefined,
    intervals: intervals && intervals.length >= 1 ? intervals : undefined,
    holdSec,
    tempoRate,
    transposeOffset,
    estimatedMinutes,
    completed: false,
  };
}

export function sanitizeLessonPlan(raw: unknown, source: 'ai' | 'local' = 'ai'): LessonPlan | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const lessonsRaw = Array.isArray(r.lessons) ? r.lessons : [];
  const lessons = lessonsRaw
    .map((item, idx) => sanitizePrescription(item, idx))
    .filter((item): item is LessonPrescription => item !== null)
    .slice(0, 5);

  if (lessons.length === 0) return null;

  return {
    id: `plan_${Date.now()}`,
    createdAt: new Date().toISOString(),
    source,
    stageTitle:
      typeof r.stageTitle === 'string' && r.stageTitle.trim()
        ? r.stageTitle.trim()
        : '零基础音准筑基阶段',
    coachGreeting:
      typeof r.coachGreeting === 'string' && r.coachGreeting.trim()
        ? r.coachGreeting.trim()
        : '我已分析完你的音域与发声基线，今天跟着这套为你量身排好的私教课一步步练就行！',
    weeklyFocus:
      typeof r.weeklyFocus === 'string' && r.weeklyFocus.trim()
        ? r.weeklyFocus.trim()
        : '稳住舒适区单音基准，消除习惯性偏音与音高晃动。',
    lessons,
  };
}

export function generateLocalAdaptivePlan(
  profile: UserProfile,
  latestReport?: AcousticReport
): LessonPlan {
  const range = profile.vocalRange;
  const report = latestReport ?? profile.baselineReport;
  const struggleIds = normalizeStruggleIds(profile.struggles);
  const isFlat = report?.tendency === 'flat' || struggleIds.includes('sing_flat');
  const isSharp = report?.tendency === 'sharp' || struggleIds.includes('high_strain');
  const isShaky = (report?.pitchJitterCents ?? 0) > 28 || struggleIds.includes('breath_shaky');
  const isPureBeginner = struggleIds.includes('no_idea') || struggleIds.includes('cant_find_pitch');
  const weakInterval = report?.weakIntervals?.[0];

  const rangeDesc =
    range.source === 'measured'
      ? `你的实测舒适音区在 ${midiToNoteName(range.safeLowMidi)}–${midiToNoteName(range.safeHighMidi)}（${classifyVoiceTypeZh(range)}），所有示范已自动调到最省力的高度。`
      : '目前先用最温和的通用中音起步（随时可以补测你的个人音域）。';

  const greetingParts: string[] = [rangeDesc];
  if (isPureBeginner && !report) {
    greetingParts.push('没关系，什么乐理都不用懂！今天只学会一件事：听清一个声音，用自己的声音轻松找到它。');
  } else if (isFlat) {
    greetingParts.push('检测到轻微偏低倾向，今天重点用「轻声提颧肌 + 阶梯定音」帮你把音高稳稳托起来。');
  } else if (isSharp) {
    greetingParts.push('检测到轻微偏高/发紧倾向，今天先用「叹气放松降喉」找回松弛准确的中心音。');
  } else if (isShaky) {
    greetingParts.push('音高方向很好，今天先用轻柔慢吐气把长音练稳，不急着唱难歌。');
  } else {
    greetingParts.push('你具备很好的入门潜质，今天从最简单的单音找到手感，稳住后再进阶！');
  }

  const l1Tip = isFlat
    ? '唱前轻轻微笑抬起颧肌，想象声音从眉心往前上方轻轻抛出，避免下巴发沉导致音偏低。'
    : isSharp
    ? '吸气后像轻轻叹气一样出声，肩膀彻底放松，用 60% 轻柔音量贴着绿带走。'
    : '先听完钢琴音，在心里默唱 1 秒再用轻声“嗯(m)”或“呜(u)”平稳进入绿色达标带。';

  const targetIntervals = weakInterval
    ? [2, Math.max(3, Math.min(7, weakInterval.semitones)), 7]
    : [2, 4, 7];

  const songChoice =
    report && report.overallHitRate >= 72 ? 'jasmine' : isFlat ? 'ode_to_joy' : 'twinkle';
  const songMeta = BEGINNER_MELODIES.find((s) => s.id === songChoice) ?? BEGINNER_MELODIES[0];

  return {
    id: `plan_local_${Date.now()}`,
    createdAt: new Date().toISOString(),
    source: 'local',
    stageTitle:
      report && report.overallHitRate >= 75
        ? '音准进阶 · 音程与乐句巩固期'
        : '零基础筑基 · 听辨与稳音启蒙期',
    coachGreeting: greetingParts.join(' '),
    weeklyFocus: weakInterval
      ? `攻克薄弱音程「${weakInterval.intervalName}」并提升长音稳定度`
      : isFlat
      ? '修正偏低倾向，养成“听清再开口”的音高锁定习惯'
      : '建立舒适中音区 1-2-3-5-6 稳定音高记忆',
    lessons: [
      {
        id: `local_l1_${Date.now()}`,
        title: '第 1 节：舒适区单音开声与稳音（L1）',
        stage: 'L1',
        goal: '在最省力的 4 个中音上分别命中 ±25 音分绿带并稳住 1.5 秒。',
        coachingTip: l1Tip,
        breathingCue: isShaky
          ? BREATHING_HINT
          : '轻吸一口气，肩膀放松。像轻声说话一样发「呜」，试着保持 1.5 秒。',
        customOffsets: [0, 2, 4, 5],
        holdSec: 1.5,
        tempoRate: 1.0,
        transposeOffset: 0,
        estimatedMinutes: 3,
        completed: false,
      },
      {
        id: `local_l2_${Date.now()}`,
        title: weakInterval
          ? `第 2 节：${weakInterval.intervalName}专项爬坡（L2）`
          : '第 2 节：二度/三度/五度音程爬坡（L2）',
        stage: 'L2',
        goal: '听辨基准音到目标音的“台阶高度”，解决大跳够不到或冲过头。',
        coachingTip: '先唱稳基准音 1，跳往高音时头别往上仰，用脑中想象音高位置一步到位。',
        breathingCue: '换到高音时，保持刚才的音量，不用突然加大气流。',
        intervals: targetIntervals,
        holdSec: 1.2,
        tempoRate: 1.0,
        transposeOffset: 0,
        estimatedMinutes: 4,
        completed: false,
      },
      {
        id: `local_l3_${Date.now()}`,
        title: '第 3 节：五声音阶 1-2-3-5-6 流畅爬坡（L3）',
        stage: 'L3',
        goal: '连续上下行唱准五声音阶，形成流行歌最常用的核心音阶记忆。',
        coachingTip: '上行轻盈、下行不垮气；每换一个音就像踩稳一级楼梯。',
        breathingCue: '每组开始前轻吸气。气不够就停下来换气，先试着连唱两个音。',
        customOffsets: [0, 2, 4, 7, 9, 7, 4, 2, 0],
        holdSec: 1.0,
        tempoRate: 1.0,
        transposeOffset: 0,
        estimatedMinutes: 4,
        completed: false,
      },
      {
        id: `local_l4_${Date.now()}`,
        title: `第 4 节：0.75x 慢速实战《${songMeta.title}》（L4）`,
        stage: 'L4',
        goal: `用适合你音域的专属调性与 0.75x 慢速，完整跟唱《${songMeta.title}》。`,
        coachingTip: '先点“听一遍示范旋律”，再跟着节拍器与实时绿带轻声跟唱。',
        breathingCue: '在乐句空隙自然换气，长音尾音保持笑肌微提防止下滑。',
        songId: songMeta.id,
        tempoRate: 0.75,
        transposeOffset: 0,
        estimatedMinutes: 4,
        completed: false,
      },
    ],
  };
}

export function generateLocalPostDrillFeedback(report: AcousticReport): CoachReplyParsed {
  const lines: string[] = [];
  if (report.overallHitRate >= 80) {
    lines.push(`### 做得太棒了！本轮音准命中率高达 **${report.overallHitRate}%**`);
    lines.push(
      `你的音高锁定已经非常稳定（平均偏差 ${report.meanCentsOffset > 0 ? '+' : ''}${report.meanCentsOffset} 音分，音高稳定度 ${report.breathStabilityScore}/100）。`
    );
  } else if (report.overallHitRate >= 55) {
    lines.push(`### 很有进步！本轮音准命中率 **${report.overallHitRate}%**`);
    lines.push(`大部分音已经非常接近绿带了，接下来我们只需微调一个关键习惯就能突破 80%！`);
  } else {
    lines.push(`### 很好的热身起步！本轮命中率 **${report.overallHitRate}%**`);
    lines.push(`零基础刚开始建立“耳朵→大脑→声带”的连接最需要耐心，数据已经帮我们精准定位到突破口：`);
  }

  lines.push('\n#### 1. 声学体检诊断');
  if (report.tendency === 'flat') {
    lines.push(
      `- **核心倾向**：中位偏差为 **${report.medianCentsOffset} 音分（习惯性偏低）**。这通常是新手发声位置偏靠后、喉头略沉导致的。`
    );
  } else if (report.tendency === 'sharp') {
    lines.push(
      `- **核心倾向**：中位偏差为 **+${report.medianCentsOffset} 音分（略微偏高/发紧）**。可能是急于够音导致嗓子稍微用力过猛。`
    );
  } else {
    lines.push(
      `- **核心倾向**：整体音高中心平衡（中位偏差 ${report.medianCentsOffset} 音分），没有明显系统性跑偏。`
    );
  }
  lines.push(
    `- **音高稳定**：音高抖动标准差 **±${report.pitchJitterCents} 音分**（稳定度 ${report.breathStabilityScore}/100）。`
  );
  if (report.weakIntervals.length > 0) {
    const w = report.weakIntervals[0];
    lines.push(
      `- **薄弱音程**：**${w.intervalName}**（平均绝对偏差 ${w.avgAbsCents} 音分，命中率 ${w.hitRate}%）。`
    );
  }
  if (report.timbre) {
    lines.push(
      `- **音色画像**：**${report.timbre.label}**（明亮度 ${report.timbre.brightness} / 扎实度 ${report.timbre.focus} / 厚度 ${report.timbre.warmth}）。${report.timbre.tip}`
    );
  }

  lines.push('\n#### 2. 立刻可做的纠偏动作');
  if (report.tendency === 'flat') {
    lines.push(
      '- **「微笑哼鸣找高位置」**：闭嘴轻轻微笑，发 `m~` 哼鸣，感受嘴唇和鼻梁微微酥麻，保持这个靠前的位置再开口唱目标音。'
    );
  } else if (report.tendency === 'sharp') {
    lines.push(
      '- **「叹气降喉松弛法」**：深吸一口气，肩膀彻底沉下去，像舒服地长叹一声“唉~”一样轻轻落下声音，别刻意大声喊。'
    );
  } else {
    lines.push(
      '- **先嘶后呜**：手掌轻放肚脐上方，轻轻发「嘶」，感受手掌慢慢回落。换口气再唱「呜」，听声音能不能一样连贯。'
    );
  }

  lines.push(
    '\n> 当前为本地规则助教即时复盘。连接校园网 / EasyConnect VPN 并在「设置」填入 API Key 后，即可由 Qwen4 AI 私人声乐导师为你深度定制更细致的教学处方。'
  );

  const nextDrill: LessonPrescription =
    report.weakIntervals.length > 0 && report.weakIntervals[0].hitRate < 70
      ? {
          id: `local_next_${Date.now()}`,
          title: `专项纠偏：${report.weakIntervals[0].intervalName}精准跨越（L2）`,
          stage: 'L2',
          goal: `针对刚才误差较大的${report.weakIntervals[0].intervalName}做 3 组集中强化。`,
          coachingTip: '先听完示范双音，在脑子里把第二个音“点亮”后再开口。',
          breathingCue: '轻吸气，换音时让音量保持一样轻。',
          intervals: [2, report.weakIntervals[0].semitones, report.weakIntervals[0].semitones],
          holdSec: 1.2,
          tempoRate: 1.0,
          estimatedMinutes: 3,
        }
      : report.overallHitRate < 65
      ? {
          id: `local_next_${Date.now()}`,
          title: '稳音巩固：舒适中音 3 音定准（L1）',
          stage: 'L1',
          goal: '先用更集中的 3 个舒适音找回 80% 以上的命中手感。',
          coachingTip: '放轻音量至平时说话的 70%，专注把曲线稳稳压进翡翠绿带。',
          breathingCue: '轻吸气，肩膀放松，试着把「呜」轻轻唱满 1.5 秒。',
          customOffsets: [0, 2, 4],
          holdSec: 1.5,
          tempoRate: 1.0,
          estimatedMinutes: 3,
        }
      : {
          id: `local_next_${Date.now()}`,
          title: '实战升级：0.75x 慢速跟唱《欢乐颂》（L4）',
          stage: 'L4',
          goal: '把刚才稳定的单音手感迁移到真实旋律中！',
          coachingTip: '跟着节拍器与绿带走，像说话一样自然连贯。',
          breathingCue: '每 4 个音自然轻换一口气，尾音不垮。',
          songId: 'ode_to_joy',
          tempoRate: 0.75,
          estimatedMinutes: 4,
        };

  return {
    displayMarkdown: lines.join('\n'),
    reasoning: '',
    nextDrill,
  };
}

const SYSTEM_PROMPT = `你是一位极具耐心、温暖专业、擅长教「五音不全/零基础成人从零学唱歌」的中文私人声乐导师。
你的学生不会传原始音频给你——你读取的是前端 Web Audio 测得的「结构化声学体检数据 JSON」（包含真实舒适音域、各音符目标音高 vs 实唱音高、±25 音分命中率、平均/中位音分偏差、偏高/偏低倾向、稳音抖动标准差 jitterCents、音高稳定度、薄弱音程，以及实时 FFT 音色特征 timbre：明亮度 brightness、扎实度/气声 focus、厚度 warmth、穿透力 presence 与高音挤卡预警 highNoteStrainWarning）。

教学铁律：
1. 不要堆砌晦涩乐理术语，所有建议必须转化成零基础一听就能照做的「具体身体感觉和动作」（如：轻微笑提颧肌提升明亮度、像叹气一样沉肩消除高音偏尖挤卡、闭嘴轻哼 m 改善偏闷靠后、轻气泡音减少漏气发虚、轻声发「嘶」感受放在肚脐上方的手掌慢慢回落）。呼吸指导要给出手放哪里、做什么、怎么自查。避免要求用力收腹、憋气或刻意鼓肚。音高稳定度仅反映音高波动，无法判断呼吸动作或腹部用力。
2. 先真心肯定具体进步，再只抓 1~2 个最核心的问题，绝不打击零基础新手自信。
3. 你是主动带练的私人教练，不是被动百科：每次必须根据学生的真实数据，直接替他决定「下一步具体练什么」，并按约定的 JSON 格式给出可直接运行在 App 里的训练处方。
4. 可用的训练阶段（stage）与参数规范：
   - "L1": 单音模唱稳音（customOffsets 为相对主音的半音数组如 [0,2,4,5]，holdSec 建议 1.2~1.8）
   - "L2": 音程爬坡（intervals 为半音跨度数组，仅从 2=大二度, 3=小三度, 4=大三度, 5=纯四度, 7=纯五度 中选 2~4 个）
   - "L3": 五声音阶上下行（customOffsets 如 [0,2,4,7,9,7,4,2,0]，holdSec 建议 0.9~1.2）
   - "L4": 简谱短乐句/副歌实战（songId 必须从 "twinkle"小星星 / "ode_to_joy"欢乐颂 / "two_tigers"两只老虎 / "jasmine"茉莉花副歌 / "farewell"送别副歌 / "auld_lang_syne"友谊地久天长副歌 / "kangding"康定情歌副歌 / "amazing_grace"奇异恩典副歌 / "edelweiss"雪绒花副歌 / "pop_ballad_1645"流行抒情副歌 中选；tempoRate 选 0.75 或 1.0；transposeOffset 为 -4~+4 整数）`;

async function callQwenStream(
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  settings: AppSettings,
  callbacks?: StreamCallbacks,
  maxTokens = 2048
): Promise<{ content: string; reasoning: string }> {
  const baseUrl = normalizeBaseUrl(settings.apiBaseUrl);
  if (!settings.apiKey.trim()) {
    throw new Error('NO_API_KEY');
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 90000);

  try {
    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: settings.model || 'Qwen4-35B-A3B',
        messages,
        temperature: 0.65,
        max_tokens: maxTokens,
        stream: true,
      }),
      signal: controller.signal,
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      throw new Error(`HTTP_${resp.status}:${errText.slice(0, 160)}`);
    }

    const reader = resp.body?.getReader();
    if (!reader) {
      const json = (await resp.json()) as {
        choices?: Array<{ message?: { content?: string; reasoning_content?: string } }>;
      };
      const content = json.choices?.[0]?.message?.content ?? '';
      const reasoning = json.choices?.[0]?.message?.reasoning_content ?? '';
      callbacks?.onReasoningDelta?.(reasoning);
      callbacks?.onContentDelta?.(content);
      return { content, reasoning };
    }

    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let content = '';
    let reasoning = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          const parsed = JSON.parse(payload) as {
            choices?: Array<{ delta?: { content?: string; reasoning_content?: string } }>;
          };
          const delta = parsed.choices?.[0]?.delta;
          if (!delta) continue;
          if (delta.reasoning_content) {
            reasoning += delta.reasoning_content;
            callbacks?.onReasoningDelta?.(reasoning);
          }
          if (delta.content) {
            content += delta.content;
            callbacks?.onContentDelta?.(content);
          }
        } catch {
          // Ignore partial SSE chunk
        }
      }
    }

    return { content, reasoning };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

function summarizeReportForPrompt(report: AcousticReport): Record<string, unknown> {
  return {
    stage: report.stage,
    exerciseTitle: report.exerciseTitle,
    overallHitRate: `${report.overallHitRate}%`,
    passedNotes: `${report.passedNotes}/${report.totalNotes}`,
    meanCentsOffset: report.meanCentsOffset,
    medianCentsOffset: report.medianCentsOffset,
    tendency: report.tendency,
    pitchJitterCents: report.pitchJitterCents,
    pitchStabilityScore: report.breathStabilityScore,
    vocalRange: {
      real: `${midiToNoteName(report.vocalRange.lowMidi)}-${midiToNoteName(report.vocalRange.highMidi)}`,
      safe: `${midiToNoteName(report.vocalRange.safeLowMidi)}-${midiToNoteName(report.vocalRange.safeHighMidi)}`,
    },
    weakIntervals: report.weakIntervals,
    timbre: report.timbre
      ? {
          label: report.timbre.label,
          brightness: report.timbre.brightness,
          focus: report.timbre.focus,
          warmth: report.timbre.warmth,
          presence: report.timbre.presence,
          avgCentroidHz: report.timbre.avgCentroidHz,
          highNoteStrainWarning: report.timbre.highNoteStrainWarning,
        }
      : undefined,
    notes: report.notes.map((n) => ({
      label: n.label,
      jianpu: n.jianpu,
      target: n.targetNote,
      avgCents: n.avgCents,
      hitRate: `${n.hitRate}%`,
      jitter: n.jitterCents,
      passed: n.passed,
    })),
  };
}

export async function generatePersonalizedPlanWithAI(
  profile: UserProfile,
  baselineReport: AcousticReport | undefined,
  settings: AppSettings,
  callbacks?: StreamCallbacks
): Promise<{ plan: LessonPlan; aiNote: string; usedFallback: boolean }> {
  if (!settings.apiKey.trim()) {
    const plan = generateLocalAdaptivePlan(profile, baselineReport);
    return { plan, aiNote: plan.coachGreeting, usedFallback: true };
  }

  const prompt = `学生刚完成了「入学声音体检」，请你作为他的私人声乐导师，为他量身定制一套「今日 15 分钟零基础私教课表」（3~4 节循序渐进的微关卡）。

【学生档案】
- 自述困扰：${profile.struggles.length > 0 ? profile.struggles.map(struggleToLabel).join('、') : '零基础入门想把歌唱准'}
- 想唱的歌/目标：${profile.goalNote || '先把常见流行歌唱准不跑调'}
- 音域状态：${profile.vocalRange.source === 'measured' ? `实测 ${midiToNoteName(profile.vocalRange.lowMidi)} ~ ${midiToNoteName(profile.vocalRange.highMidi)}（安全舒适区：${midiToNoteName(profile.vocalRange.safeLowMidi)} ~ ${midiToNoteName(profile.vocalRange.safeHighMidi)}，${classifyVoiceTypeZh(profile.vocalRange)}）` : '尚未完成音域实测（暂用温和默认中音起步，请勿假装这是实测结果）'}
- 基线试唱声学体检 JSON：
${baselineReport ? JSON.stringify(summarizeReportForPrompt(baselineReport), null, 2) : '（暂未进行基线试唱，按零基础温和起步安排）'}

请先用 2~3 句温暖鼓励的中文直接对学生说话（点出他的音域优势与今天主攻方向），然后在回复末尾输出一个 \`\`\`json 代码块，严格遵循如下 schema：
\`\`\`json
{
  "stageTitle": "例如：零基础筑基 · 克服偏低与稳音启蒙",
  "coachGreeting": "2句温暖具体的今日私教寄语",
  "weeklyFocus": "本周最核心的 1 个突破目标",
  "lessons": [
    {
      "title": "第 1 节：...",
      "stage": "L1",
      "goal": "这一节的具体目标",
      "coachingTip": "练前大白话发声技巧",
      "breathingCue": "具体呼吸/身体动作",
      "customOffsets": [0, 2, 4, 5],
      "holdSec": 1.5,
      "tempoRate": 1.0,
      "transposeOffset": 0,
      "estimatedMinutes": 3
    }
  ]
}
\`\`\``;

  try {
    const { content } = await callQwenStream(
      [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: prompt },
      ],
      settings,
      callbacks,
      2200
    );
    const { cleanText, parsedJson } = extractJsonActionBlock(content);
    const plan = sanitizeLessonPlan(parsedJson, 'ai');
    if (plan) {
      return { plan, aiNote: cleanText || plan.coachGreeting, usedFallback: false };
    }
    const fallback = generateLocalAdaptivePlan(profile, baselineReport);
    if (cleanText) fallback.coachGreeting = cleanText;
    return { plan: fallback, aiNote: cleanText || fallback.coachGreeting, usedFallback: false };
  } catch {
    const fallback = generateLocalAdaptivePlan(profile, baselineReport);
    return { plan: fallback, aiNote: fallback.coachGreeting, usedFallback: true };
  }
}

export async function diagnoseReportWithAI(
  report: AcousticReport,
  profile: UserProfile,
  history: PracticeRecord[],
  settings: AppSettings,
  callbacks?: StreamCallbacks
): Promise<CoachReplyParsed & { usedFallback: boolean }> {
  if (!settings.apiKey.trim()) {
    return { ...generateLocalPostDrillFeedback(report), usedFallback: true };
  }

  const recentTrend = history.slice(0, 4).map((h) => ({
    exercise: h.report.exerciseTitle,
    hitRate: `${h.report.overallHitRate}%`,
    medianCents: h.report.medianCentsOffset,
    jitter: h.report.pitchJitterCents,
  }));

  const prompt = `学生刚刚完成了一轮练习，请像面对面私人声乐老师一样验收他的作业！

【学生本次声学体检报告 JSON】
${JSON.stringify(summarizeReportForPrompt(report), null, 2)}

【近期历史表现（供对比进步）】
${JSON.stringify(recentTrend)}

【学生自述困扰】${profile.struggles.map(struggleToLabel).join('、') || '零基础入门'}

请按以下结构输出通俗易懂的中文指导（Markdown 格式，简洁有力，控制在 350 字以内）：
1. **本轮亮点与总评**（结合具体数据夸奖真实进步或稳住的音）
2. **核心问题诊断**（只抓 1~2 个最关键毛病，比如偏低/偏高/音高晃动/某个具体音程）
3. **立刻照做的身体纠偏动作**（给出 1~2 个具体发声或呼吸练习动作）
4. **下一轮私教安排**（简述为什么下一节要练这个）

最后必须在回复末尾附上一个 \`\`\`json 代码块，包含下一轮可直接一键开练的定制处方：
\`\`\`json
{
  "nextDrill": {
    "title": "针对性定制练习标题",
    "stage": "L1 | L2 | L3 | L4",
    "goal": "目标说明",
    "coachingTip": "练前大白话提示",
    "breathingCue": "呼吸/发声口诀",
    "customOffsets": [0, 2, 4, 5],
    "intervals": [2, 4, 7],
    "songId": "twinkle",
    "holdSec": 1.5,
    "tempoRate": 0.75,
    "transposeOffset": 0,
    "estimatedMinutes": 3
  }
}
\`\`\`
（注：按所选 stage 填写对应字段即可，L4 填 songId，L2 填 intervals，L1/L3 填 customOffsets。）`;

  try {
    const { content, reasoning } = await callQwenStream(
      [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: prompt },
      ],
      settings,
      callbacks,
      2048
    );
    const { cleanText, parsedJson } = extractJsonActionBlock(content);
    const nextDrill = parsedJson?.nextDrill
      ? sanitizePrescription(parsedJson.nextDrill, 0) ?? undefined
      : undefined;

    return {
      displayMarkdown: cleanText || content,
      reasoning,
      nextDrill,
      usedFallback: false,
    };
  } catch {
    return { ...generateLocalPostDrillFeedback(report), usedFallback: true };
  }
}

export async function chatWithAiCoach(
  historyMessages: CoachChatMessage[],
  userText: string,
  profile: UserProfile,
  currentPlan: LessonPlan | null,
  records: PracticeRecord[],
  settings: AppSettings,
  callbacks?: StreamCallbacks
): Promise<CoachReplyParsed & { usedFallback: boolean }> {
  if (!settings.apiKey.trim()) {
    return {
      displayMarkdown: `我已收到你的问题：「${userText}」。\n\n目前还没有配置 AI 密钥或未连接到 Qwen4 服务，所以无法调用大模型深度对话。${OFFLINE_VPN_HINT}\n\n你依然可以随时在「今日私教」或「自由练」里零延迟使用 60fps 音准雷达练歌！`,
      reasoning: '',
      usedFallback: true,
    };
  }

  const contextSummary = {
    vocalRange: `${midiToNoteName(profile.vocalRange.lowMidi)}-${midiToNoteName(profile.vocalRange.highMidi)} (安全区 ${midiToNoteName(profile.vocalRange.safeLowMidi)}-${midiToNoteName(profile.vocalRange.safeHighMidi)})`,
    struggles: profile.struggles.map(struggleToLabel),
    goalNote: profile.goalNote,
    currentPlanTitle: currentPlan?.stageTitle ?? '未生成',
    currentLessons:
      currentPlan?.lessons.map((l) => `${l.title} (${l.completed ? '已完成' : '待练'})`) ?? [],
    recentReports: records.slice(0, 3).map((r) => summarizeReportForPrompt(r.report)),
  };

  const sysWithCtx = `${SYSTEM_PROMPT}

【当前学生实时档案（对话全程参考）】
${JSON.stringify(contextSummary, null, 2)}

如果学生要求你「重新排课 / 换一首歌 / 调低难度 / 给一个专项训练」，请在回复末尾附上一个 \`\`\`json 代码块：
- 若只需加一节专项练习，返回 \`{"nextDrill": { ... }}\`；
- 若要重排整个今日课表，返回 \`{"updatedPlan": {"stageTitle": "...", "coachGreeting": "...", "weeklyFocus": "...", "lessons": [...]}}\`。
普通答疑则无需输出 JSON。`;

  const msgs: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: sysWithCtx },
    ...historyMessages.slice(-8).map((m) => ({
      role: m.role,
      content: m.content,
    })),
    { role: 'user', content: userText },
  ];

  try {
    const { content, reasoning } = await callQwenStream(msgs, settings, callbacks, 2048);
    const { cleanText, parsedJson } = extractJsonActionBlock(content);
    const nextDrill = parsedJson?.nextDrill
      ? sanitizePrescription(parsedJson.nextDrill, 0) ?? undefined
      : undefined;
    const updatedPlan = parsedJson?.updatedPlan
      ? sanitizeLessonPlan(parsedJson.updatedPlan, 'ai') ?? undefined
      : undefined;

    return {
      displayMarkdown: cleanText || content,
      reasoning,
      nextDrill,
      updatedPlan,
      usedFallback: false,
    };
  } catch {
    return {
      displayMarkdown: `暂时无法连接到 Qwen4 AI 私教服务。${OFFLINE_VPN_HINT}`,
      reasoning: '',
      usedFallback: true,
    };
  }
}
