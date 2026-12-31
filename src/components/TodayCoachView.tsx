import { useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  Clock,
  MessageSquare,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Target,
} from 'lucide-react';
import { classifyVoiceTypeZh, midiToNoteName } from '@/audio/musicTheory';
import type { LessonPrescription } from '@/data/curriculum';
import { generatePersonalizedPlanWithAI, OFFLINE_VPN_HINT } from '@/services/qwenCoach';
import type { AppSettings, LessonPlan, PracticeRecord, UserProfile } from '@/services/storage';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

interface TodayCoachViewProps {
  profile: UserProfile;
  plan: LessonPlan;
  records: PracticeRecord[];
  settings: AppSettings;
  onStartLesson: (lesson: LessonPrescription) => void;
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
  onPlanUpdated,
  onOpenChat,
  onReassessRange,
  onOpenSettings,
}: TodayCoachViewProps) {
  const [regenerating, setRegenerating] = useState(false);

  const completedCount = plan.lessons.filter((l) => l.completed).length;
  const totalCount = plan.lessons.length;
  const nextLesson = plan.lessons.find((l) => !l.completed) ?? plan.lessons[0];

  const handleRegeneratePlan = async () => {
    setRegenerating(true);
    const latest = records[0]?.report ?? profile.baselineReport;
    const { plan: fresh } = await generatePersonalizedPlanWithAI(profile, latest, settings);
    onPlanUpdated(fresh);
    setRegenerating(false);
  };

  return (
    <div className="space-y-5">
      {/* AI Mentor Hero Card */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        <Card className="overflow-hidden border-indigo-500/35 bg-gradient-to-br from-slate-900 via-slate-900/95 to-indigo-950/55">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge variant="ai">
                  <Sparkles className="h-3.5 w-3.5" />
                  {plan.source === 'ai' ? 'Qwen4 AI 私人定制课表' : '本地智能助教课表'}
                </Badge>
                <Badge variant="secondary">
                  舒适区 {midiToNoteName(profile.vocalRange.safeLowMidi)}–
                  {midiToNoteName(profile.vocalRange.safeHighMidi)}
                </Badge>
              </div>
              <span className="text-xs text-slate-400">
                {classifyVoiceTypeZh(profile.vocalRange)}
              </span>
            </div>
            <CardTitle className="mt-2 text-xl text-white">{plan.stageTitle}</CardTitle>
            <CardDescription className="text-slate-200/90 leading-relaxed text-sm mt-1">
              “{plan.coachGreeting}”
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {/* Weekly Focus */}
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-950/25 px-3.5 py-2.5 text-xs text-emerald-200">
              <Target className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
              <div>
                <span className="font-semibold text-emerald-300">本周主攻目标：</span>
                {plan.weeklyFocus}
              </div>
            </div>

            {/* Today's progress */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-400">
                <span>今日私教课完成度</span>
                <span className="font-mono text-emerald-300">
                  {completedCount} / {totalCount} 节
                </span>
              </div>
              <Progress value={(completedCount / Math.max(1, totalCount)) * 100} />
            </div>

            {/* Primary CTA */}
            {nextLesson && (
              <div className="flex flex-wrap gap-2.5 pt-1">
                <Button
                  size="lg"
                  className="flex-1 min-w-[210px]"
                  onClick={() => onStartLesson(nextLesson)}
                >
                  <Play className="h-4 w-4" />
                  {completedCount === 0
                    ? `开始第 1 节：${nextLesson.title}`
                    : completedCount < totalCount
                    ? `继续下一节：${nextLesson.title}`
                    : '复练今日巩固课'}
                </Button>
                <Button
                  variant="ai"
                  size="lg"
                  onClick={() => onOpenChat()}
                >
                  <MessageSquare className="h-4 w-4" /> 问 AI 导师
                </Button>
              </div>
            )}

            {!settings.apiKey.trim() && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 text-xs text-slate-400">
                <span>{OFFLINE_VPN_HINT}</span>
                <Button size="sm" variant="outline" onClick={onOpenSettings}>
                  去设置接入 Qwen4
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>

      {/* Today's Ordered Lesson Cards */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-100">今日定制课表（按顺序练最省力）</h2>
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="ghost"
              onClick={onReassessRange}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" /> 重测音域
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={regenerating}
              onClick={handleRegeneratePlan}
            >
              <RefreshCw className={cn('h-3.5 w-3.5', regenerating && 'animate-spin')} />
              {regenerating ? 'AI 重排中...' : 'AI 重排今日课表'}
            </Button>
          </div>
        </div>

        <div className="space-y-3">
          {plan.lessons.map((lesson, idx) => {
            const isNext = nextLesson?.id === lesson.id && !lesson.completed;
            return (
              <motion.div
                key={lesson.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.05 }}
              >
                <Card
                  className={cn(
                    'transition-all',
                    isNext
                      ? 'border-emerald-400/50 bg-slate-900/95 shadow-emerald-500/10'
                      : 'border-slate-800/80 bg-slate-900/65 hover:border-slate-700'
                  )}
                >
                  <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1.5 flex-1">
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
                            已完成{lesson.lastScore !== undefined ? ` · 命中 ${lesson.lastScore}%` : ''}
                          </span>
                        )}
                      </div>
                      <div className="text-base font-semibold text-slate-50">{lesson.title}</div>
                      <p className="text-xs text-slate-400 leading-relaxed">{lesson.goal}</p>
                      <div className="text-xs text-indigo-300/90 bg-indigo-950/30 border border-indigo-500/20 rounded-lg px-2.5 py-1.5">
                        导师叮嘱：{lesson.coachingTip}
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center gap-2 shrink-0">
                      <Button
                        variant={isNext ? 'default' : 'secondary'}
                        onClick={() => onStartLesson(lesson)}
                        className="w-full sm:w-auto"
                      >
                        <Play className="h-4 w-4" />
                        {lesson.completed ? '再练一遍' : '开始带练'}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
