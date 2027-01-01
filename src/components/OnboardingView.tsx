import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Check, Ear, Mic, Settings, Sparkles } from 'lucide-react';
import type { AcousticReport } from '@/audio/acousticAnalyzer';
import type { VocalRange } from '@/audio/musicTheory';
import {
  normalizeStruggleIds,
  STRUGGLE_OPTIONS,
  type LessonPrescription,
} from '@/data/curriculum';
import { generateLocalAdaptivePlan, generatePersonalizedPlanWithAI } from '@/services/qwenCoach';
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
  onFinishOnboarding: (profile: UserProfile, plan: LessonPlan, startL0Directly?: boolean) => void;
  onOpenSettings: () => void;
}

const BASELINE_PRESCRIPTION: LessonPrescription = {
  id: 'onboarding_baseline',
  title: '试着跟我唱三个声音',
  stage: 'baseline',
  goal: '不需要懂乐理，也不用担心唱错。只要听清老师唱一声「呜——」，像模仿别人说话一样轻轻跟唱 2 秒就行。',
  coachingTip: '① 先听我唱一声「呜——」  ② 像模仿别人说话一样，模仿这个声音  ③ 保持两秒钟，剩下的交给我。',
  breathingCue: '不需要唱大声！用平时轻松聊天一样的音量和呼吸就刚刚好。',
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
  const [struggles, setStruggles] = useState<string[]>(() =>
    normalizeStruggleIds(profile.struggles)
  );
  const [goalNote, setGoalNote] = useState(profile.goalNote);
  const [vocalRange, setVocalRange] = useState<VocalRange>(profile.vocalRange);
  const [streamPreview, setStreamPreview] = useState('');

  const toggleStruggle = (id: string) => {
    setStruggles((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const startL0Directly = () => {
    const nextProfile: UserProfile = {
      onboardingCompleted: true,
      struggles,
      goalNote: goalNote.trim(),
      vocalRange: { ...vocalRange, source: vocalRange.source ?? 'default' },
      completedL0: profile.completedL0 ?? [],
    };
    const plan = generateLocalAdaptivePlan(nextProfile);
    onFinishOnboarding(nextProfile, plan, true);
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
      completedL0: profile.completedL0 ?? [],
    };

    const { plan } = await generatePersonalizedPlanWithAI(
      nextProfile,
      baselineReport,
      settings,
      {
        onContentDelta: (txt) => setStreamPreview(txt),
      }
    );

    onFinishOnboarding(nextProfile, plan, false);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5 py-2">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <Badge variant="ai" className="mb-2">
            <Sparkles className="h-3.5 w-3.5" /> 没关系，什么都不用懂，我们慢慢来
          </Badge>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
            先认识你的声音，开启 5 分钟声乐启蒙
          </h1>
        </div>
        <Button variant="ghost" size="icon" onClick={onOpenSettings} title="高级设置">
          <Settings className="h-4 w-4 text-slate-400" />
        </Button>
      </div>

      {/* Step progress */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { key: 'survey', label: '1. 聊聊困扰' },
          { key: 'range', label: '2. 找舒服音' },
          { key: 'baseline', label: '3. 试唱三声' },
        ].map((item, idx) => {
          const order = { survey: 0, range: 1, baseline: 2, generating: 3 }[step];
          const active = idx === order;
          const done = idx < order;
          return (
            <div
              key={item.key}
              className={cn(
                'rounded-xl border px-2.5 py-2 text-xs font-medium text-center transition-all',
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
                <CardTitle>你平时唱歌最困扰的是什么？</CardTitle>
                <CardDescription>
                  可以随便多选，实在说不清就选第一项，老师会从零带你一步步来。
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {STRUGGLE_OPTIONS.map((opt) => {
                    const selected = struggles.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => toggleStruggle(opt.id)}
                        className={cn(
                          'flex items-center justify-between gap-2 rounded-xl border px-3.5 py-3 text-left text-sm transition-all cursor-pointer',
                          selected
                            ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-100'
                            : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700',
                          opt.id === 'no_idea' && 'sm:col-span-2'
                        )}
                      >
                        <span className="leading-snug">{opt.label}</span>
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

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-2">
                  <Button
                    variant="secondary"
                    size="lg"
                    onClick={startL0Directly}
                    className="whitespace-normal text-center"
                  >
                    <Ear className="h-4 w-4 shrink-0 text-cyan-300" />
                    纯小白：先从不用开麦的 L0 启蒙开始
                  </Button>
                  <Button size="lg" onClick={() => setStep('range')}>
                    测测我的声音范围 <ArrowRight className="h-4 w-4" />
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
              submitLabel="保存声音范围，试唱三声"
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
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-800 bg-slate-900/70 px-4 py-2.5 text-xs text-slate-300">
              <span className="flex items-center gap-1.5">
                <Mic className="h-3.5 w-3.5 text-emerald-400" />
                唱错也没关系，每声轻轻唱 2 秒就自动过关
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void runPlanGeneration(vocalRange, undefined)}
              >
                现在不方便出声，跳过 →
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
                  老师正在为你准备今天的 5 分钟专属练习...
                </div>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  不用紧张，我们每天只攻克一个小目标，循序渐进慢慢唱准。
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
