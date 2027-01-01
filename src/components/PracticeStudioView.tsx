import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FastForward,
  Gauge,
  HelpCircle,
  Mic,
  MicOff,
  Music,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  Waves,
} from 'lucide-react';
import {
  buildAcousticReport,
  centsFromTargetMidi,
  evaluateLiveCoachingCue,
  type AcousticReport,
  type RawNoteAttempt,
} from '@/audio/acousticAnalyzer';
import { MicEngine, type MicFrame } from '@/audio/micEngine';
import type { TimbreFrame } from '@/audio/timbreAnalyzer';
import { midiToNoteName } from '@/audio/musicTheory';
import {
  pianoSynth,
  REFERENCE_TIMBRE_LABELS,
  type ReferenceTimbre,
} from '@/audio/pianoSynth';
import { buildDrillFromPrescription, type LessonPrescription, type MelodySong } from '@/data/curriculum';
import { diagnoseReportWithAI } from '@/services/qwenCoach';
import type { AppSettings, PracticeRecord, UserProfile } from '@/services/storage';
import { CentsMeter } from '@/components/CentsMeter';
import { MarkdownView } from '@/components/MarkdownView';
import { PitchRadarCanvas, type RadarPoint } from '@/components/PitchRadarCanvas';
import { LiveTimbreStrip, TimbreSummaryCard } from '@/components/TimbreMeterCard';
import { PracticeExamples } from '@/components/PracticeExamples';
import { clarifyBreathingCue } from '@/lib/breathingCue';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

interface PracticeStudioViewProps {
  prescription: LessonPrescription;
  profile: UserProfile;
  records: PracticeRecord[];
  settings: AppSettings;
  customSongs?: MelodySong[];
  onChangeTimbre?: (timbre: ReferenceTimbre) => void;
  onComplete: (report: AcousticReport, aiDiagnosis?: string, aiNextDrill?: LessonPrescription) => void;
  onLaunchPrescription: (next: LessonPrescription) => void;
  onAskCoach: (initialPrompt: string) => void;
  onBack: () => void;
  isBaselineMode?: boolean;
}

type StudioPhase = 'brief' | 'singing' | 'summary';

const TOLERANCE_CENTS = 25;

export function PracticeStudioView({
  prescription,
  profile,
  records,
  settings,
  customSongs = [],
  onChangeTimbre,
  onComplete,
  onLaunchPrescription,
  onAskCoach,
  onBack,
  isBaselineMode = false,
}: PracticeStudioViewProps) {
  const [phase, setPhase] = useState<StudioPhase>('brief');
  const [transposeOffset, setTransposeOffset] = useState<number>(prescription.transposeOffset ?? 0);
  const [tempoRate, setTempoRate] = useState<0.75 | 1.0>(prescription.tempoRate ?? 1.0);
  const [metronomeOn, setMetronomeOn] = useState<boolean>(settings.metronomeEnabled);
  const [refTimbre, setRefTimbre] = useState<ReferenceTimbre>(settings.referenceTimbre ?? 'voice_u');
  const [showAdvancedBrief, setShowAdvancedBrief] = useState<boolean>(false);

  const selectTimbre = (t: ReferenceTimbre, previewMidi?: number) => {
    setRefTimbre(t);
    pianoSynth.setTimbre(t);
    onChangeTimbre?.(t);
    if (previewMidi !== undefined) {
      pianoSynth.playNote(previewMidi, 0.9, 0.28, t);
    }
  };
  const [stepIdx, setStepIdx] = useState(0);
  const [countdownBeat, setCountdownBeat] = useState<number | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [micRunning, setMicRunning] = useState(false);

  // Live acoustic readout state
  const [liveVoiced, setLiveVoiced] = useState(false);
  const [liveMidi, setLiveMidi] = useState<number | null>(null);
  const [liveCents, setLiveCents] = useState<number | null>(null);
  const [liveRms, setLiveRms] = useState(0);
  const [liveTimbre, setLiveTimbre] = useState<TimbreFrame | null>(null);
  const [holdProgress, setHoldProgress] = useState(0);
  const [liveCue, setLiveCue] = useState<{ kind: string; text: string }>({
    kind: 'idle',
    text: '先听清钢琴参考音，再轻声稳定跟唱进入翡翠绿带',
  });
  const [stuckSeconds, setStuckSeconds] = useState(0);

  // Summary + AI streaming state
  const [report, setReport] = useState<AcousticReport | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiMarkdown, setAiMarkdown] = useState('');
  const [aiReasoning, setAiReasoning] = useState('');
  const [showReasoning, setShowReasoning] = useState(false);
  const [aiNextDrill, setAiNextDrill] = useState<LessonPrescription | undefined>(undefined);
  const [usedFallback, setUsedFallback] = useState(false);

  const drill = useMemo(
    () =>
      buildDrillFromPrescription(
        prescription,
        profile.vocalRange,
        {
          transposeOffset,
          tempoRate,
        },
        customSongs
      ),
    [prescription, profile.vocalRange, transposeOffset, tempoRate, customSongs]
  );

  const currentStep = drill.steps[Math.min(stepIdx, drill.steps.length - 1)];

  // Mutable refs for 60fps loop
  const micRef = useRef<MicEngine | null>(null);
  const radarPointsRef = useRef<RadarPoint[]>([]);
  const stepIdxRef = useRef(0);
  const attemptsRef = useRef<RawNoteAttempt[]>([]);
  const timbreFramesRef = useRef<TimbreFrame[]>([]);
  const currentCentsRef = useRef<number[]>([]);
  const recentCueCentsRef = useRef<number[]>([]);
  const holdAccumMsRef = useRef(0);
  const baselineVoicedMsRef = useRef(0);
  const lastFrameTimeRef = useRef(0);
  const stepStartTimeRef = useRef(0);
  const advancingRef = useRef(false);
  const melodyTimerRef = useRef<number | null>(null);
  const metronomeTimerRef = useRef<number | null>(null);
  const phaseRef = useRef<StudioPhase>(phase);

  phaseRef.current = phase;
  stepIdxRef.current = stepIdx;

  const stopAllTimersAndAudio = useCallback(() => {
    micRef.current?.stop();
    setMicRunning(false);
    pianoSynth.stopSequence();
    if (melodyTimerRef.current !== null) {
      window.clearTimeout(melodyTimerRef.current);
      melodyTimerRef.current = null;
    }
    if (metronomeTimerRef.current !== null) {
      window.clearInterval(metronomeTimerRef.current);
      metronomeTimerRef.current = null;
    }
    setCountdownBeat(null);
  }, []);

  useEffect(() => {
    return () => stopAllTimersAndAudio();
  }, [stopAllTimersAndAudio]);

  // Reset when prescription changes
  useEffect(() => {
    stopAllTimersAndAudio();
    setPhase('brief');
    setTransposeOffset(prescription.transposeOffset ?? 0);
    setTempoRate(prescription.tempoRate ?? 1.0);
    setStepIdx(0);
    setReport(null);
    setAiMarkdown('');
    setAiReasoning('');
    setAiNextDrill(undefined);
    radarPointsRef.current = [];
  }, [prescription, stopAllTimersAndAudio]);

  const playCurrentReference = useCallback(
    (idx = stepIdxRef.current) => {
      const s = drill.steps[idx];
      if (!s) return;
      pianoSynth.unlock();
      if (s.referenceRootMidi !== undefined) {
        pianoSynth.playSequence([
          { midi: s.referenceRootMidi, durationSec: 0.65, gapSec: 0.12 },
          { midi: s.targetMidi, durationSec: 1.05 },
        ]);
      } else {
        pianoSynth.playNote(s.targetMidi, 1.15, 0.28);
      }
    },
    [drill.steps]
  );

  const playFullDemo = useCallback(() => {
    pianoSynth.unlock();
    pianoSynth.playSequence(
      drill.steps.map((s) => ({
        midi: s.targetMidi,
        durationSec: drill.mode === 'melody' ? s.durationSec : 0.65,
        gapSec: drill.mode === 'melody' ? 0.03 : 0.12,
      }))
    );
  }, [drill]);

  const finalizeSession = useCallback(
    async (finalAttempts: RawNoteAttempt[]) => {
      stopAllTimersAndAudio();
      const built = buildAcousticReport({
        stage: prescription.stage,
        exerciseTitle: prescription.title,
        prescriptionId: prescription.id,
        attempts: finalAttempts,
        vocalRange: profile.vocalRange,
        toleranceCents: TOLERANCE_CENTS,
        timbreFrames: [...timbreFramesRef.current],
      });
      setReport(built);
      setPhase('summary');

      if (isBaselineMode) {
        onComplete(built);
        return;
      }

      setAiLoading(true);
      setAiMarkdown('');
      setAiReasoning('');
      setAiNextDrill(undefined);

      const res = await diagnoseReportWithAI(built, profile, records, settings, {
        onContentDelta: (full) => setAiMarkdown(full),
        onReasoningDelta: (r) => setAiReasoning(r),
      });

      setAiMarkdown(res.displayMarkdown);
      setAiReasoning(res.reasoning);
      setAiNextDrill(res.nextDrill);
      setUsedFallback(res.usedFallback);
      setAiLoading(false);
      onComplete(built, res.displayMarkdown, res.nextDrill);
    },
    [isBaselineMode, onComplete, prescription, profile, records, settings, stopAllTimersAndAudio]
  );

  const commitCurrentStepAndAdvance = useCallback(
    (passed: boolean) => {
      if (advancingRef.current || phaseRef.current !== 'singing') return;
      advancingRef.current = true;
      const idx = stepIdxRef.current;
      const step = drill.steps[idx];
      if (!step) return;

      attemptsRef.current.push({
        label: step.label,
        jianpu: step.jianpu,
        targetMidi: step.targetMidi,
        centsSamples: [...currentCentsRef.current],
        heldSec: holdAccumMsRef.current / 1000,
        passed,
        intervalSemitones: step.intervalSemitones,
      });

      currentCentsRef.current = [];
      recentCueCentsRef.current = [];
      holdAccumMsRef.current = 0;
      baselineVoicedMsRef.current = 0;
      setHoldProgress(0);
      setStuckSeconds(0);

      if (passed && drill.mode === 'hold') {
        pianoSynth.playSuccessChime();
      }

      const nextIdx = idx + 1;
      if (nextIdx >= drill.steps.length) {
        advancingRef.current = false;
        void finalizeSession([...attemptsRef.current]);
        return;
      }

      setStepIdx(nextIdx);
      stepIdxRef.current = nextIdx;
      stepStartTimeRef.current = performance.now();

      if (drill.mode === 'hold') {
        window.setTimeout(() => {
          if (phaseRef.current === 'singing') {
            playCurrentReference(nextIdx);
          }
          advancingRef.current = false;
        }, 420);
      } else {
        const nextStep = drill.steps[nextIdx];
        if (nextStep) {
          pianoSynth.playNote(nextStep.targetMidi, Math.max(0.35, nextStep.durationSec * 0.8), 0.17);
        }
        advancingRef.current = false;
      }
    },
    [drill.mode, drill.steps, finalizeSession, playCurrentReference]
  );

  // Melody auto-stepper for L4
  const scheduleMelodyStep = useCallback(
    (idx: number) => {
      const step = drill.steps[idx];
      if (!step || phaseRef.current !== 'singing') return;
      pianoSynth.playNote(step.targetMidi, Math.max(0.35, step.durationSec * 0.78), 0.18);
      melodyTimerRef.current = window.setTimeout(() => {
        if (phaseRef.current !== 'singing') return;
        const valid = currentCentsRef.current;
        const hits = valid.filter((c) => Math.abs(c) <= TOLERANCE_CENTS).length;
        const passed = valid.length >= 4 && hits / valid.length >= 0.45;
        const nextIdx = idx + 1;
        commitCurrentStepAndAdvance(passed);
        if (nextIdx < drill.steps.length) {
          scheduleMelodyStep(nextIdx);
        }
      }, Math.round(step.durationSec * 1000));
    },
    [commitCurrentStepAndAdvance, drill.steps]
  );

  const handleMicFrame = useCallback(
    (frame: MicFrame) => {
      if (phaseRef.current !== 'singing') return;
      const step = drill.steps[stepIdxRef.current];
      if (!step) return;

      const now = frame.timestamp;
      const dt = lastFrameTimeRef.current > 0 ? Math.min(80, now - lastFrameTimeRef.current) : 16;
      lastFrameTimeRef.current = now;

      setLiveRms(frame.rms);
      radarPointsRef.current.push({
        time: now,
        midi: frame.voiced ? frame.smoothedMidi : null,
        targetMidi: step.targetMidi,
      });

      if (frame.voiced && frame.smoothedMidi !== null) {
        const cents = centsFromTargetMidi(frame.smoothedMidi, step.targetMidi);
        setLiveVoiced(true);
        setLiveMidi(frame.smoothedMidi);
        setLiveCents(cents);
        if (frame.timbre) {
          setLiveTimbre(frame.timbre);
          if (timbreFramesRef.current.length < 2400) {
            timbreFramesRef.current.push(frame.timbre);
          }
        }

        if (Math.abs(cents) <= 420) {
          currentCentsRef.current.push(cents);
          recentCueCentsRef.current.push(cents);
          if (recentCueCentsRef.current.length > 24) {
            recentCueCentsRef.current.shift();
          }
          const baseCue = evaluateLiveCoachingCue(recentCueCentsRef.current, TOLERANCE_CENTS);
          // Beginner "Aha!" cue: loud volume does NOT raise pitch!
          if (baseCue.kind === 'flat' && frame.rms > 0.045 && cents < -35) {
            setLiveCue({
              kind: 'flat',
              text: `声音已经够大啦！音高不是靠喊大声，而是把音调轻轻往高“爬半格”（当前 ${midiToNoteName(frame.smoothedMidi)} → 目标 ${step.noteName} ↑）`,
            });
          } else {
            setLiveCue(baseCue);
          }
        }

        if (Math.abs(cents) <= TOLERANCE_CENTS) {
          holdAccumMsRef.current += dt;
        } else {
          // Gentle decay instead of harsh zero reset so beginners don't feel punished
          holdAccumMsRef.current = Math.max(0, holdAccumMsRef.current - dt * 0.45);
        }

        if (isBaselineMode) {
          // Baseline is an X-ray assessment, not a pass/fail gate:
          // record 2.0s of real voiced singing (or 1.0s in-tune) and auto-advance!
          baselineVoicedMsRef.current += dt;
          const baseProg = Math.min(
            1,
            Math.max(holdAccumMsRef.current / 1000, baselineVoicedMsRef.current / 2000)
          );
          setHoldProgress(baseProg);
          if (baseProg >= 1) {
            commitCurrentStepAndAdvance(holdAccumMsRef.current >= 900);
          }
        } else {
          const targetMs = step.holdSec * 1000;
          const prog = Math.min(1, holdAccumMsRef.current / targetMs);
          setHoldProgress(prog);

          if (drill.mode === 'hold' && prog >= 1) {
            commitCurrentStepAndAdvance(true);
          }
        }
      } else {
        setLiveVoiced(false);
        setLiveMidi(null);
        setLiveCents(null);
        holdAccumMsRef.current = Math.max(0, holdAccumMsRef.current - dt * 0.25);
        setHoldProgress(Math.min(1, holdAccumMsRef.current / (step.holdSec * 1000)));
      }

      if (drill.mode === 'hold' && stepStartTimeRef.current > 0) {
        setStuckSeconds(Math.floor((now - stepStartTimeRef.current) / 1000));
      }
    },
    [commitCurrentStepAndAdvance, drill.mode, drill.steps]
  );

  const startSinging = async () => {
    setMicError(null);
    pianoSynth.unlock();
    attemptsRef.current = [];
    timbreFramesRef.current = [];
    setLiveTimbre(null);
    currentCentsRef.current = [];
    recentCueCentsRef.current = [];
    holdAccumMsRef.current = 0;
    baselineVoicedMsRef.current = 0;
    radarPointsRef.current = [];
    lastFrameTimeRef.current = 0;
    setStepIdx(0);
    stepIdxRef.current = 0;
    setHoldProgress(0);
    setStuckSeconds(0);

    const engine = new MicEngine();
    micRef.current = engine;
    const ok = await engine.start({
      echoCancellation: settings.echoCancellation,
      onFrame: handleMicFrame,
      onError: (msg) => setMicError(msg),
    });
    if (!ok) return;

    setMicRunning(true);
    setPhase('singing');
    phaseRef.current = 'singing';

    if (drill.mode === 'melody') {
      // 4-beat count-in before melody starts
      const beatMs = Math.round((60 / drill.bpm) * 1000);
      let beat = 1;
      setCountdownBeat(1);
      if (metronomeOn) pianoSynth.playMetronomeClick(true);

      const countInterval = window.setInterval(() => {
        if (phaseRef.current !== 'singing') {
          window.clearInterval(countInterval);
          return;
        }
        beat++;
        if (beat <= 4) {
          setCountdownBeat(beat);
          if (metronomeOn) pianoSynth.playMetronomeClick(beat === 1);
        } else {
          window.clearInterval(countInterval);
          setCountdownBeat(null);
          stepStartTimeRef.current = performance.now();
          if (metronomeOn) {
            let mBeat = 0;
            metronomeTimerRef.current = window.setInterval(() => {
              pianoSynth.playMetronomeClick(mBeat % 4 === 0);
              mBeat++;
            }, beatMs);
          }
          scheduleMelodyStep(0);
        }
      }, beatMs);
    } else {
      stepStartTimeRef.current = performance.now();
      playCurrentReference(0);
    }
  };

  const finishEarly = () => {
    const partial = [...attemptsRef.current];
    if (currentCentsRef.current.length > 0 && currentStep) {
      partial.push({
        label: currentStep.label,
        jianpu: currentStep.jianpu,
        targetMidi: currentStep.targetMidi,
        centsSamples: [...currentCentsRef.current],
        heldSec: holdAccumMsRef.current / 1000,
        passed: holdProgress >= 0.85,
        intervalSemitones: currentStep.intervalSemitones,
      });
    }
    void finalizeSession(partial);
  };

  const stageLabel: Record<string, string> = {
    baseline: '入学基线摸底',
    L1: 'L1 单音模唱',
    L2: 'L2 音程爬坡',
    L3: 'L3 五声音阶',
    L4: 'L4 简谱乐句',
  };

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={() => { stopAllTimersAndAudio(); onBack(); }}>
          <ArrowLeft className="h-4 w-4" /> 返回
        </Button>
        <div className="flex items-center gap-2">
          <Badge variant="ai">{stageLabel[prescription.stage] ?? prescription.stage}</Badge>
          {!isBaselineMode && (
            <Badge variant="secondary" className="hidden sm:inline-flex">
              舒适调 {midiToNoteName(drill.tonicMidi)}
            </Badge>
          )}
        </div>
      </div>

      {micError && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-950/50 p-3.5 text-sm text-rose-200">
          {micError}
        </div>
      )}

      <AnimatePresence mode="wait">
        {/* PHASE 1: Pre-Drill AI Coaching Brief (375px Mobile-First: CTA visible above the fold!) */}
        {phase === 'brief' && (
          <motion.div
            key="brief"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="space-y-4"
          >
            <Card className="border-indigo-500/30 bg-gradient-to-br from-slate-900/95 via-slate-900/90 to-indigo-950/40">
              <CardHeader className="pb-3">
                <div className="flex items-center gap-2 text-indigo-300 text-xs font-medium">
                  <Sparkles className="h-4 w-4" />
                  {isBaselineMode ? '不用懂乐理，轻松跟唱就行' : '老师课前叮嘱'}
                </div>
                <CardTitle className="text-xl mt-1 leading-snug">{prescription.title}</CardTitle>
                <CardDescription className="text-slate-300 leading-relaxed">
                  {prescription.goal}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/20 p-3.5 space-y-1.5">
                  <div className="text-xs font-semibold text-emerald-300">怎么做最轻松</div>
                  <p className="text-sm leading-relaxed text-slate-200">
                    {prescription.coachingTip}
                  </p>
                  <p className="text-xs leading-relaxed text-cyan-200/90 pt-1">
                    呼吸练习 · {clarifyBreathingCue(prescription.breathingCue)}
                  </p>
                </div>

                {/* Primary CTAs right above the fold on 375px phones! */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <Button variant="secondary" size="lg" className="h-12" onClick={playFullDemo}>
                    <Volume2 className="h-4 w-4" /> 老师示范
                  </Button>
                  <Button size="lg" className="h-12" onClick={startSinging}>
                    <Mic className="h-4 w-4" /> 轮到我了（开麦）
                  </Button>
                </div>

                <PracticeExamples />

                {/* Collapsible Advanced Controls (Key / Timbre / Speed / Notes) */}
                <div className="rounded-xl border border-slate-800/90 bg-slate-950/55 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowAdvancedBrief((v) => !v)}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    <span>
                      调音 / 示范音色 / 乐理细节（默认已自动适配你，通常不用改）
                    </span>
                    {showAdvancedBrief ? (
                      <ChevronUp className="h-4 w-4 shrink-0" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0" />
                    )}
                  </button>

                  {showAdvancedBrief && (
                    <div className="px-3.5 pb-3.5 pt-1 space-y-3 border-t border-slate-800/80">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-slate-400">示范音色：</span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(['voice_u', 'voice_a', 'piano'] as ReferenceTimbre[]).map((t) => (
                            <Button
                              key={t}
                              size="sm"
                              variant={refTimbre === t ? 'default' : 'outline'}
                              onClick={() => selectTimbre(t, drill.tonicMidi)}
                            >
                              {REFERENCE_TIMBRE_LABELS[t]}
                            </Button>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/70">
                        <span className="text-xs text-slate-400">
                          调性微调（当前{' '}
                          <strong className="text-emerald-300 font-mono">
                            {midiToNoteName(drill.tonicMidi)}
                          </strong>
                          ）
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setTransposeOffset((v) => Math.max(-6, v - 1))}
                          >
                            降半音
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setTransposeOffset(0)}
                          >
                            还原舒适调
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setTransposeOffset((v) => Math.min(6, v + 1))}
                          >
                            升半音
                          </Button>
                        </div>
                      </div>

                      {drill.mode === 'melody' && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/70">
                          <div className="flex items-center gap-1.5">
                            <Gauge className="h-3.5 w-3.5 text-slate-400" />
                            <Button
                              size="sm"
                              variant={tempoRate === 0.75 ? 'default' : 'outline'}
                              onClick={() => setTempoRate(0.75)}
                            >
                              0.75x 慢练
                            </Button>
                            <Button
                              size="sm"
                              variant={tempoRate === 1.0 ? 'default' : 'outline'}
                              onClick={() => setTempoRate(1.0)}
                            >
                              1.0x 原速
                            </Button>
                          </div>
                          <Button
                            size="sm"
                            variant={metronomeOn ? 'secondary' : 'outline'}
                            onClick={() => setMetronomeOn((v) => !v)}
                          >
                            节拍器：{metronomeOn ? '开' : '关'}
                          </Button>
                        </div>
                      )}

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {drill.steps.map((s) => (
                          <span
                            key={s.id}
                            className="rounded-lg border border-slate-800 bg-slate-900/90 px-2 py-1 text-xs font-mono text-slate-300"
                          >
                            {s.lyric ? `${s.lyric} ` : ''}
                            <span className="text-emerald-300 font-semibold">{s.jianpu}</span>
                            <span className="ml-1 text-[10px] text-slate-500">{s.noteName}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* PHASE 2: Real-Time 60fps Pitch Radar Singing */}
        {phase === 'singing' && currentStep && (
          <motion.div
            key="singing"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="space-y-3.5"
          >
            {/* Progress & Jianpu Step Strip */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-medium text-slate-200">{currentStep.label}</span>
                <span>
                  进度 {stepIdx + 1} / {drill.steps.length}
                </span>
              </div>
              <Progress value={((stepIdx + (drill.mode === 'hold' ? holdProgress : 0)) / drill.steps.length) * 100} />

              {/* Interactive Jianpu strip */}
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {drill.steps.map((s, idx) => (
                  <div
                    key={s.id}
                    className={cn(
                      'shrink-0 rounded-xl border px-2.5 py-1.5 text-center transition-all min-w-[46px]',
                      idx === stepIdx
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100 scale-105 shadow-md shadow-emerald-500/20'
                        : idx < stepIdx
                        ? 'border-slate-800 bg-slate-900/50 text-slate-500'
                        : 'border-slate-800/80 bg-slate-900/80 text-slate-300'
                    )}
                  >
                    {s.lyric && <div className="text-xs font-medium leading-tight">{s.lyric}</div>}
                    <div className="text-sm font-bold font-mono">{s.jianpu}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Count-in overlay banner for L4 */}
            {countdownBeat !== null && (
              <motion.div
                key={countdownBeat}
                initial={{ scale: 0.85, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="rounded-2xl border border-indigo-400/50 bg-indigo-500/20 py-3 text-center text-lg font-bold text-indigo-100"
              >
                预备拍：{countdownBeat} / 4 — 吸气准备起唱！
              </motion.div>
            )}

            {/* Baseline explanation banner */}
            {isBaselineMode && (
              <div className="rounded-xl border border-cyan-500/35 bg-cyan-950/30 px-3.5 py-2 text-xs text-cyan-200">
                基线摸底无需唱准才过关：照着参考音如实唱满 <strong>2 秒</strong> 即自动记录真实数据并进入下一音（不用喊大声，轻松唱即可）。
              </div>
            )}

            {/* 60fps Pitch Radar */}
            <PitchRadarCanvas
              pointsRef={radarPointsRef}
              targetMidi={currentStep.targetMidi}
              tonicMidi={drill.tonicMidi}
              toleranceCents={TOLERANCE_CENTS}
              height={225}
            />

            {/* Real-time Cents Meter */}
            <CentsMeter
              voiced={liveVoiced}
              cents={liveCents}
              sungMidi={liveMidi}
              targetMidi={currentStep.targetMidi}
              targetJianpu={currentStep.jianpu}
              rms={liveRms}
              holdProgress={holdProgress}
              holdTargetSec={isBaselineMode ? 2.0 : currentStep.holdSec}
              toleranceCents={TOLERANCE_CENTS}
            />

            {/* Real-time Timbre Strip */}
            <LiveTimbreStrip timbre={liveTimbre} />

            {/* Live AI Micro-Coaching Cue Bar */}
            <motion.div
              key={liveCue.kind}
              initial={{ opacity: 0.6, y: 2 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn(
                'flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium',
                liveCue.kind === 'hit'
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                  : liveCue.kind === 'flat'
                  ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
                  : liveCue.kind === 'sharp'
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                  : liveCue.kind === 'shaky'
                  ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
                  : 'border-slate-800 bg-slate-900/80 text-slate-300'
              )}
            >
              <Waves className="h-4 w-4 shrink-0" />
              <span>{liveCue.text}</span>
            </motion.div>

            {/* Zero-frustration adaptive helper banner if stuck >= 9s */}
            {drill.mode === 'hold' && stuckSeconds >= 9 && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-400/35 bg-indigo-950/40 px-4 py-2.5 text-xs text-indigo-200"
              >
                <span>这个音有点难稳住？先听示范音，或者降半音 / 跳过也没关系！</span>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="secondary" onClick={() => playCurrentReference()}>
                    重听参考音
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      stopAllTimersAndAudio();
                      setTransposeOffset((v) => Math.max(-6, v - 1));
                      setPhase('brief');
                    }}
                  >
                    降半音重来
                  </Button>
                </div>
              </motion.div>
            )}

            {/* Action bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="secondary" size="sm" onClick={() => playCurrentReference()}>
                  <Volume2 className="h-4 w-4" /> 播参考音
                </Button>
                <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-950/70 p-0.5">
                  {(['voice_u', 'voice_a', 'piano'] as ReferenceTimbre[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => selectTimbre(t, currentStep.targetMidi)}
                      className={cn(
                        'rounded-lg px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                        refTimbre === t
                          ? 'bg-emerald-500 text-slate-950'
                          : 'text-slate-400 hover:text-slate-200'
                      )}
                    >
                      {t === 'voice_u' ? '呜(u)' : t === 'voice_a' ? '啊(a)' : '钢琴'}
                    </button>
                  ))}
                </div>
                {drill.mode === 'hold' && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => commitCurrentStepAndAdvance(false)}
                  >
                    <FastForward className="h-4 w-4" /> 跳过此音
                  </Button>
                )}
              </div>
              <Button variant="destructive" size="sm" onClick={finishEarly}>
                {micRunning ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                结束并生成报告
              </Button>
            </div>
          </motion.div>
        )}

        {/* PHASE 3: Acoustic Report + Qwen4 Private Coach Diagnosis */}
        {phase === 'summary' && report && (
          <motion.div
            key="summary"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            {/* Acoustic Metrics Summary */}
            <Card className="border-emerald-500/30 bg-slate-900/85">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-lg">
                      <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                      本轮声学体检完成
                    </CardTitle>
                    <CardDescription className="mt-0.5">{report.exerciseTitle}</CardDescription>
                  </div>
                  <Badge variant={report.overallHitRate >= 70 ? 'default' : 'warning'}>
                    {report.tendency === 'flat'
                      ? '略微偏低倾向'
                      : report.tendency === 'sharp'
                      ? '略微偏高倾向'
                      : '音高中心平衡'}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                    <div className="text-[11px] text-slate-400">±25c 命中率</div>
                    <div className="mt-1 text-2xl font-bold font-mono text-emerald-300">
                      {report.overallHitRate}%
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                    <div className="text-[11px] text-slate-400">中位音分偏差</div>
                    <div className="mt-1 text-2xl font-bold font-mono text-slate-100">
                      {report.medianCentsOffset > 0 ? '+' : ''}
                      {report.medianCentsOffset}c
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                    <div className="text-[11px] text-slate-400">音高稳定度</div>
                    <div className="mt-1 text-2xl font-bold font-mono text-cyan-300">
                      {report.breathStabilityScore}
                    </div>
                    <div className="text-[10px] text-slate-500">抖动 ±{report.pitchJitterCents}c</div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                    <div className="text-[11px] text-slate-400">达标音符</div>
                    <div className="mt-1 text-2xl font-bold font-mono text-indigo-300">
                      {report.passedNotes}/{report.totalNotes}
                    </div>
                  </div>
                </div>

                {/* Per-note breakdown */}
                <div className="flex flex-wrap gap-1.5">
                  {report.notes.map((n, i) => (
                    <div
                      key={i}
                      className={cn(
                        'rounded-xl border px-2.5 py-1.5 text-xs',
                        n.hitRate >= 65
                          ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                          : 'border-amber-500/35 bg-amber-500/10 text-amber-200'
                      )}
                    >
                      <span className="font-mono font-semibold">{n.jianpu}</span>{' '}
                      <span className="text-[10px] opacity-80">{n.targetNote}</span>{' '}
                      <span className="font-mono text-[11px]">
                        ({n.avgCents > 0 ? '+' : ''}
                        {n.avgCents}c)
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Timbre Summary Card */}
            {report.timbre && <TimbreSummaryCard summary={report.timbre} />}

            {/* Qwen4 AI Coaching Feedback Card */}
            {!isBaselineMode && (
              <Card className="border-indigo-500/35 bg-gradient-to-br from-slate-900/95 to-indigo-950/35">
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="flex items-center gap-2 text-base text-indigo-200">
                      <Sparkles className="h-4 w-4 text-indigo-400" />
                      {usedFallback ? '本地助教即时复盘' : 'Qwen4 私人声乐导师 · 验作业诊断'}
                    </CardTitle>
                    {aiLoading && (
                      <Badge variant="ai" className="animate-pulse">
                        AI 正在诊断...
                      </Badge>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {aiReasoning && (
                    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                      <button
                        type="button"
                        onClick={() => setShowReasoning((v) => !v)}
                        className="flex w-full items-center justify-between text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5">
                          <Brain className="h-3.5 w-3.5 text-indigo-400" />
                          查看 AI 导师声学思考过程
                        </span>
                        {showReasoning ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>
                      {showReasoning && (
                        <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-slate-400">
                          {aiReasoning}
                        </p>
                      )}
                    </div>
                  )}

                  {aiMarkdown ? (
                    <MarkdownView content={aiMarkdown} />
                  ) : (
                    <div className="py-6 text-center text-sm text-slate-400">
                      正在把你的逐音音分、稳音抖动和薄弱音程发送给 Qwen4 导师分析...
                    </div>
                  )}

                  {/* Executable Next Drill Action Card prescribed by AI! */}
                  {aiNextDrill && !aiLoading && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="rounded-2xl border border-emerald-400/40 bg-emerald-950/30 p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                          <Music className="h-4 w-4" /> AI 导师为你开具的下一轮定制处方
                        </span>
                        <Badge>{aiNextDrill.stage}</Badge>
                      </div>
                      <div className="text-base font-semibold text-white">{aiNextDrill.title}</div>
                      <p className="text-xs leading-relaxed text-slate-300">{aiNextDrill.goal}</p>
                      <div className="pt-1 flex flex-wrap gap-2">
                        <Button
                          variant="default"
                          onClick={() => onLaunchPrescription(aiNextDrill)}
                        >
                          <Play className="h-4 w-4" /> 按 AI 新处方立刻开练
                        </Button>
                        <Button
                          variant="secondary"
                          onClick={() =>
                            onAskCoach(
                              `我刚练完「${report.exerciseTitle}」，命中率 ${report.overallHitRate}%，中位偏差 ${report.medianCentsOffset} 音分，能详细教我怎么把跑偏的音改过来吗？`
                            )
                          }
                        >
                          <HelpCircle className="h-4 w-4" /> 继续向 AI 私教追问
                        </Button>
                      </div>
                    </motion.div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800/80">
                    <Button variant="outline" onClick={() => setPhase('brief')}>
                      <RotateCcw className="h-4 w-4" /> 再练一遍本节
                    </Button>
                    <Button variant="secondary" onClick={onBack}>
                      返回今日私教课表
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
