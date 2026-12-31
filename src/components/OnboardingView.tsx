import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Check, Mic, Settings, Sparkles } from 'lucide-react';
import type { AcousticReport } from '@/audio/acousticAnalyzer';
import type { VocalRange } from '@/audio/musicTheory';
import { STRUGGLE_OPTIONS, type LessonPrescription } from '@/data/curriculum';
import { generatePersonalizedPlanWithAI } from '@/services/qwenCoach';
import type { AppSettings, LessonPlan, UserProfile } from '@/services/storage';
import { PracticeStudioView } from '@/components/PracticeStudioView';
import { VocalRangeFinder } from '@/components/VocalRangeFinder';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

interface OnboardingViewProps {
  profile: UserProfile;
  settings: AppSettings;
  onFinishOnboarding: (profile: UserProfile, plan: LessonPlan) => void;
  onOpenSettings: () => void;
}

const BASELINE_PRESCRIPTION: LessonPrescription = {
  id: 'onboarding_baseline',
  title: '3 音极速基线摸底（单音 + 大三度 + 纯五度）',
  stage: 'baseline',
  goal: '只需唱 3 个舒适音，AI 就能精准算出你的音准偏差方向、稳音抖动与大跳准确度。',
  coachingTip: '不用追求唱得好听，用最放松的自然音量跟唱即可，真实数据才能帮 AI 定制最准的课程！',
  breathingCue: '吸气放松肩膀，听到钢琴音后平稳发“啊(a)”或“呜(u)”。',
  holdSec: 1.3,
  estimatedMinutes: 1,
};

export function OnboardingView({
  profile,
  settings,
  onFinishOnboarding,
  onOpenSettings,
}: OnboardingViewProps) {
  const [step, setStep] = useState<'survey' | 'range' | 'baseline' | 'generating'>('survey');
  const [struggles, setStruggles] = useState<string[]>(profile.struggles);
  const [goalNote, setGoalNote] = useState(profile.goalNote);
  const [vocalRange, setVocalRange] = useState<VocalRange>(profile.vocalRange);
  const [streamPreview, setStreamPreview] = useState('');

  const toggleStruggle = (label: string) => {
    setStruggles((prev) =>
      prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label]
    );
  };

  const runPlanGeneration = async (rangeToUse: VocalRange, baselineReport?: AcousticReport) => {
    setStep('generating');
    setStreamPreview('');
    const nextProfile: UserProfile = {
      onboardingCompleted: true,
      struggles,
      goalNote: goalNote.trim(),
      vocalRange: rangeToUse,
      baselineReport,
    };

    const { plan } = await generatePersonalizedPlanWithAI(
      nextProfile,
      baselineReport,
      settings,
      {
        onContentDelta: (txt) => setStreamPreview(txt),
      }
    );

    onFinishOnboarding(nextProfile, plan);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5 py-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <Badge variant="ai" className="mb-2">
            <Sparkles className="h-3.5 w-3.5" /> 3 分钟 AI 私教入学体检
          </Badge>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            告别盲目摸索，让 AI 手把手带你唱准
          </h1>
        </div>
        <Button variant="outline" size="sm" onClick={onOpenSettings}>
          <Settings className="h-4 w-4" /> AI 设置
        </Button>
      </div>

      {/* Step progress */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { key: 'survey', label: '1. 歌唱困扰' },
          { key: 'range', label: '2. 音域摸底' },
          { key: 'baseline', label: '3. 3音试唱定级' },
        ].map((item, idx) => {
          const order = { survey: 0, range: 1, baseline: 2, generating: 3 }[step];
          const active = idx === order;
          const done = idx < order;
          return (
            <div
              key={item.key}
              className={cn(
                'rounded-xl border px-3 py-2 text-xs font-medium text-center transition-all',
                active
                  ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200'
                  : done
                  ? 'border-emerald-500/30 bg-slate-900/70 text-emerald-400'
                  : 'border-slate-800 bg-slate-900/50 text-slate-500'
              )}
            >
              {done ? '✓ ' : ''}
              {item.label}
            </div>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        {step === 'survey' && (
          <motion.div
            key="survey"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
          >
            <Card>
              <CardHeader>
                <CardTitle>先告诉 AI 导师：你平时唱歌最困扰什么？</CardTitle>
                <CardDescription>
                  可多选，AI 会结合你的实测声学数据定制第一阶段零基础私教课表。
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {STRUGGLE_OPTIONS.map((opt) => {
                    const selected = struggles.includes(opt.label);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => toggleStruggle(opt.label)}
                        className={cn(
                          'flex items-center justify-between rounded-xl border px-3.5 py-3 text-left text-sm transition-all cursor-pointer',
                          selected
                            ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-100'
                            : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                        )}
                      >
                        <span>{opt.label}</span>
                        {selected && <Check className="h-4 w-4 text-emerald-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">
                    想学会唱哪首歌或达到什么目标？（选填）
                  </label>
                  <Input
                    value={goalNote}
                    onChange={(e) => setGoalNote(e.target.value)}
                    placeholder="例如：想在 KTV 把《送别》《后来》唱准不跑调"
                  />
                </div>

                <div className="flex items-center justify-between pt-2">
                  <span className="text-xs text-slate-400">
                    {settings.apiKey.trim()
                      ? `已配置 ${settings.model}，将由 AI 定制排课`
                      : '未填 API Key 时将先启用本地助教排课（随时可配 AI）'}
                  </span>
                  <Button size="lg" onClick={() => setStep('range')}>
                    下一步：测音域 <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {step === 'range' && (
          <motion.div
            key="range"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
          >
            <VocalRangeFinder
              initialRange={vocalRange}
              echoCancellation={settings.echoCancellation}
              submitLabel="保存音域，进入 3 音摸底"
              onSave={(range) => {
                setVocalRange(range);
                setStep('baseline');
              }}
            />
          </motion.div>
        )}

        {step === 'baseline' && (
          <motion.div
            key="baseline"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="space-y-3"
          >
            <div className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/70 px-4 py-2.5 text-xs text-slate-300">
              <span className="flex items-center gap-1.5">
                <Mic className="h-3.5 w-3.5 text-emerald-400" />
                完成 3 个摸底音即可让 AI 诊断你的跑偏倾向
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void runPlanGeneration(vocalRange, undefined)}
              >
                环境不便，直接生成计划 →
              </Button>
            </div>
            <PracticeStudioView
              prescription={BASELINE_PRESCRIPTION}
              profile={{ ...profile, struggles, goalNote, vocalRange }}
              records={[]}
              settings={settings}
              isBaselineMode
              onComplete={(rep) => void runPlanGeneration(vocalRange, rep)}
              onLaunchPrescription={() => {}}
              onAskCoach={() => {}}
              onBack={() => setStep('range')}
            />
          </motion.div>
        )}

        {step === 'generating' && (
          <motion.div
            key="generating"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
          >
            <Card className="border-indigo-500/40 bg-gradient-to-br from-slate-900 to-indigo-950/50">
              <CardContent className="py-10 text-center space-y-4">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/20 text-indigo-300 animate-pulse">
                  <Sparkles className="h-7 w-7" />
                </div>
                <div className="text-lg font-semibold text-white">
                  AI 私人声乐导师正在为你量身定制「今日私教课表」...
                </div>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  正在综合分析你的舒适音域、音分偏差倾向与薄弱音程，自动匹配最适合你起步的训练序列与移调参数。
                </p>
                {streamPreview && (
                  <div className="mx-auto max-w-lg rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-left text-xs text-slate-300 max-h-40 overflow-y-auto whitespace-pre-wrap">
                    {streamPreview.slice(0, 420)}
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
