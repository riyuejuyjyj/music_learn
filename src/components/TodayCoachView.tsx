import { useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Clock,
  HelpCircle,
  MessageSquare,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { midiToNoteName } from '@/audio/musicTheory';
import { pianoSynth } from '@/audio/pianoSynth';
import { L0_LESSONS, type L0LessonId, type LessonPrescription } from '@/data/curriculum';
import { generatePersonalizedPlanWithAI } from '@/services/qwenCoach';
import type { AppSettings, LessonPlan, PracticeRecord, UserProfile } from '@/services/storage';
import { PracticeExamples } from '@/components/PracticeExamples';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

interface TodayCoachViewProps {
  profile: UserProfile;
  plan: LessonPlan;
  records: PracticeRecord[];
  settings: AppSettings;
  onStartLesson: (lesson: LessonPrescription) => void;
  onStartL0: (lessonId: L0LessonId) => void;
  onPlanUpdated: (plan: LessonPlan) => void;
  onOpenChat: (prompt?: string) => void;
  onReassessRange: () => void;
  onOpenSettings: () => void;
}

export function TodayCoachView({
  profile,
  plan,
  records,
  settings,
  onStartLesson,
  onStartL0,
  onPlanUpdated,
  onOpenChat,
  onReassessRange,
  onOpenSettings,
}: TodayCoachViewProps) {
  const [regenerating, setRegenerating] = useState(false);
  const [showAllCurriculum, setShowAllCurriculum] = useState(false);
  const [demoTip, setDemoTip] = useState<string | null>(null);

  const completedL0 = profile.completedL0 ?? [];
  const l0AllDone = L0_LESSONS.every((l) => completedL0.includes(l.id));
  const nextL0 = L0_LESSONS.find((l) => !completedL0.includes(l.id)) ?? L0_LESSONS[0];

  const completedCount = plan.lessons.filter((l) => l.completed).length;
  const totalCount = plan.lessons.length;
  const nextLesson = plan.lessons.find((l) => !l.completed) ?? plan.lessons[0];

  const centerMidi = Math.round(
    (profile.vocalRange.safeLowMidi + profile.vocalRange.safeHighMidi) / 2
  );

  // 3 gentle milestone groups for L0 onboarding hero
  const milestone1Done = completedL0.includes('L0-1') && completedL0.includes('L0-2');
  const milestone2Done =
    completedL0.includes('L0-3') &&
    completedL0.includes('L0-4') &&
    completedL0.includes('L0-5');
  const milestone3Done = completedL0.includes('L0-6');

  const handlePlayCalmDemo = () => {
    pianoSynth.unlock();
    pianoSynth.playNote(centerMidi, 1.5, 0.28, 'voice_u');
    setDemoTip('听到了吗？就像这样轻柔地发一声「呜——」，什么乐理都不用懂，跟着我慢慢来就好。');
  };

  const handleRegeneratePlan = async () => {
    setRegenerating(true);
    const latest = records[0]?.report ?? profile.baselineReport;
    const { plan: fresh } = await generatePersonalizedPlanWithAI(profile, latest, settings);
    onPlanUpdated(fresh);
    setRegenerating(false);
  };

  return (
    <div className="space-y-5">
      {/* Gentle Teacher Hero Card (Designed for 375px Mobile + Desktop) */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        <Card className="overflow-hidden border-emerald-500/30 bg-gradient-to-br from-slate-900 via-slate-900/95 to-emerald-950/35">
          <CardContent className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge variant="ai">
                <Sparkles className="h-3.5 w-3.5" />
                {!l0AllDone
                  ? '零基础启蒙 · 每天 5 分钟'
                  : plan.source === 'ai'
                  ? 'AI 定制私教课'
                  : '今日声乐私教课'}
              </Badge>
              {profile.vocalRange.source === 'measured' ? (
                <span className="text-xs text-slate-400">
                  已实测舒适区 {midiToNoteName(profile.vocalRange.safeLowMidi)}–
                  {midiToNoteName(profile.vocalRange.safeHighMidi)}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={onReassessRange}
                  className="text-xs text-cyan-300/90 hover:underline cursor-pointer"
                >
                  去测测我的声音范围 →
                </button>
              )}
            </div>

            <div className="space-y-1">
              <h1 className="text-xl sm:text-2xl font-bold text-white leading-snug">
                欢迎回来，今天一起练唱吧！
              </h1>
              {!l0AllDone ? (
                <p className="text-sm text-slate-300 leading-relaxed">
                  <strong>今天只需要 5 分钟</strong>，先学会一件事：听懂声音的高低，然后用自己的声音轻松找到它。不需要懂乐理，也不需要唱得好听。
                </p>
              ) : (
                <p className="text-sm text-slate-300 leading-relaxed">
                  “{plan.coachGreeting}”
                </p>
              )}
            </div>

            {/* 3-Step Gentle Roadmap */}
            {!l0AllDone ? (
              <div className="rounded-2xl border border-slate-800/90 bg-slate-950/60 p-3.5 space-y-2.5">
                {[
                  {
                    step: '第一步',
                    title: '听一听声音的高低（不用开麦）',
                    done: milestone1Done,
                    active: !milestone1Done,
                    target: !completedL0.includes('L0-1') ? ('L0-1' as L0LessonId) : ('L0-2' as L0LessonId),
                  },
                  {
                    step: '第二步',
                    title: '让声音升降，并模仿老师录音对比',
                    done: milestone2Done,
                    active: milestone1Done && !milestone2Done,
                    target: !completedL0.includes('L0-3')
                      ? ('L0-3' as L0LessonId)
                      : !completedL0.includes('L0-4')
                      ? ('L0-4' as L0LessonId)
                      : ('L0-5' as L0LessonId),
                  },
                  {
                    step: '第三步',
                    title: '让声音保持 1 秒稳定（解锁正式课）',
                    done: milestone3Done,
                    active: milestone1Done && milestone2Done && !milestone3Done,
                    target: 'L0-6' as L0LessonId,
                  },
                ].map((m) => (
                  <button
                    key={m.step}
                    type="button"
                    onClick={() => onStartL0(m.target)}
                    className={cn(
                      'w-full flex items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm transition-colors cursor-pointer',
                      m.active
                        ? 'bg-emerald-500/12 text-emerald-100'
                        : m.done
                        ? 'text-emerald-400/80 hover:bg-slate-900/60'
                        : 'text-slate-400 hover:bg-slate-900/60'
                    )}
                  >
                    {m.done ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    ) : m.active ? (
                      <span className="h-3 w-3 shrink-0 rounded-full bg-emerald-400 ring-4 ring-emerald-400/25 ml-0.5" />
                    ) : (
                      <Circle className="h-4 w-4 shrink-0 text-slate-600" />
                    )}
                    <span className="font-medium shrink-0">{m.step}</span>
                    <span className="truncate">{m.title}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-slate-400">
                  <span>今日推荐进度（一次只练一节，不用赶作业）</span>
                  <span className="font-mono text-emerald-300">
                    {completedCount} / {totalCount} 节
                  </span>
                </div>
                <Progress value={(completedCount / Math.max(1, totalCount)) * 100} />
              </div>
            )}

            {/* Big Clean Primary CTA — Mobile-safe, NEVER overflows */}
            <div className="space-y-2.5 pt-1">
              {!l0AllDone ? (
                <Button
                  size="lg"
                  className="w-full h-13 text-base rounded-2xl"
                  onClick={() => onStartL0(nextL0.id)}
                >
                  <Play className="h-5 w-5 shrink-0" />
                  <span>开始今天的练习（{nextL0.id}）</span>
                </Button>
              ) : (
                nextLesson && (
                  <Button
                    size="lg"
                    className="w-full h-13 text-base rounded-2xl"
                    onClick={() => onStartLesson(nextLesson)}
                  >
                    <Play className="h-5 w-5 shrink-0" />
                    <span>
                      {completedCount === 0
                        ? '开始今天的练习'
                        : completedCount < totalCount
                        ? '继续下一节练习'
                        : '再巩固一轮今日练习'}
                    </span>
                  </Button>
                )
              )}

              {/* Two gentle beginner-friendly secondary buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  className="h-10 whitespace-normal text-xs justify-start px-3.5"
                  onClick={handlePlayCalmDemo}
                >
                  <Volume2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  我有点紧张，先听老师示范
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-10 whitespace-normal text-xs justify-start px-3.5"
                  onClick={() =>
                    onOpenChat('我完全是零基础，想知道为什么自己唱歌总是会跑调，我该从哪一步开始练？')
                  }
                >
                  <HelpCircle className="h-4 w-4 shrink-0 text-indigo-400" />
                  我想知道为什么自己唱歌会跑调
                </Button>
              </div>

              <PracticeExamples />

              {demoTip && (
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-xl border border-emerald-500/30 bg-emerald-950/30 px-3.5 py-2.5 text-xs text-emerald-200 leading-relaxed"
                >
                  {demoTip}
                </motion.div>
              )}
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Dynamic Progressive Curriculum Section */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowAllCurriculum((v) => !v)}
            className="flex items-center gap-1.5 text-sm font-semibold text-slate-200 hover:text-white cursor-pointer"
          >
            <span>
              {l0AllDone ? '今日进阶课表（按顺序练最省力）' : '展开全部进阶课程（L1–L4）'}
            </span>
            {l0AllDone || showAllCurriculum ? (
              <ChevronUp className="h-4 w-4 text-slate-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-400" />
            )}
          </button>

          <div className="flex items-center gap-1.5">
            {!settings.apiKey.trim() && (
              <Button size="sm" variant="ghost" onClick={onOpenSettings} className="text-xs text-slate-400">
                高级：连接 AI 导师
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={onReassessRange}>
              <SlidersHorizontal className="h-3.5 w-3.5" /> 测音域
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={regenerating}
              onClick={handleRegeneratePlan}
            >
              <RefreshCw className={cn('h-3.5 w-3.5', regenerating && 'animate-spin')} />
              {regenerating ? '重排中...' : '重排课表'}
            </Button>
          </div>
        </div>

        {(l0AllDone || showAllCurriculum) && (
          <div className="space-y-3">
            {!l0AllDone && (
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5 text-xs text-slate-400">
                建议先完成上方 5 分钟 L0 启蒙课再进入正式关卡；当然你也可以随时直接体验下面任意一节。
              </div>
            )}

            {plan.lessons.map((lesson, idx) => {
              const isNext = l0AllDone && nextLesson?.id === lesson.id && !lesson.completed;
              // Clean any duplicate "第 X 节：" prefix cleanly
              const displayTitle = lesson.title;
              return (
                <motion.div
                  key={lesson.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.04 }}
                >
                  <Card
                    className={cn(
                      'transition-all',
                      isNext
                        ? 'border-emerald-400/50 bg-slate-900/95'
                        : 'border-slate-800/80 bg-slate-900/65 hover:border-slate-700'
                    )}
                  >
                    <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1.5 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={lesson.completed ? 'default' : isNext ? 'ai' : 'secondary'}>
                            {lesson.stage}
                          </Badge>
                          <span className="text-xs text-slate-400 inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" /> 约 {lesson.estimatedMinutes} 分钟
                          </span>
                          {lesson.completed && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              已完成
                              {lesson.lastScore !== undefined ? ` · 命中 ${lesson.lastScore}%` : ''}
                            </span>
                          )}
                        </div>
                        <div className="text-sm sm:text-base font-semibold text-slate-50 leading-snug">
                          {displayTitle}
                        </div>
                        <p className="text-xs text-slate-400 leading-relaxed">{lesson.goal}</p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          variant={isNext ? 'default' : 'secondary'}
                          onClick={() => onStartLesson(lesson)}
                          className="w-full sm:w-auto"
                        >
                          <Play className="h-4 w-4" />
                          {lesson.completed ? '再练一遍' : '开始这节'}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })}

            <div className="flex justify-center pt-1">
              <Button variant="ghost" size="sm" onClick={() => onOpenChat()}>
                <MessageSquare className="h-4 w-4 text-indigo-400" />
                想换歌或调整难度？直接告诉 AI 导师
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
