import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Ear,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { MicEngine, type MicFrame } from '@/audio/micEngine';
import { centsFromTargetMidi, type VocalRange } from '@/audio/musicTheory';
import { pianoSynth } from '@/audio/pianoSynth';
import { VoiceClipRecorder } from '@/audio/voiceRecorder';
import { L0_LESSONS, type L0LessonId } from '@/data/curriculum';
import { PitchRadarCanvas, type RadarPoint } from '@/components/PitchRadarCanvas';
import { PracticeExamples } from '@/components/PracticeExamples';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

interface L0EnlightenmentViewProps {
  initialLessonId?: L0LessonId;
  completedIds: L0LessonId[];
  vocalRange: VocalRange;
  echoCancellation: boolean;
  onCompleteLesson: (lessonId: L0LessonId) => void;
  onFinishAllL0: () => void;
  onBack: () => void;
}

const L01_QUESTIONS = [
  { a: 53, b: 60, answer: 'higher' as const, hint: '跨度较大（五度），仔细听第二个是往上走还是往下走' },
  { a: 60, b: 53, answer: 'lower' as const, hint: '听第二个声音有没有像下楼梯一样落下来' },
  { a: 55, b: 59, answer: 'higher' as const, hint: '中等跨度，轻听尾音高度' },
  { a: 58, b: 55, answer: 'lower' as const, hint: '稍微靠近一点了，再对比一下' },
  { a: 56, b: 58, answer: 'higher' as const, hint: '最后一题：轻轻升高了一级台阶' },
];

export function L0EnlightenmentView({
  initialLessonId = 'L0-1',
  completedIds,
  vocalRange,
  echoCancellation,
  onCompleteLesson,
  onFinishAllL0,
  onBack,
}: L0EnlightenmentViewProps) {
  const [lessonId, setLessonId] = useState<L0LessonId>(initialLessonId);
  const centerMidi = Math.round((vocalRange.safeLowMidi + vocalRange.safeHighMidi) / 2);

  // L0-1 state (listening only)
  const [qIdx, setQIdx] = useState(0);
  const [qFeedback, setQFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [qCorrectCount, setQCorrectCount] = useState(0);
  const [l01Done, setL01Done] = useState(false);

  // L0-2 state (volume vs pitch & positive/negative demos)
  const [listenedDemos, setListenedDemos] = useState<string[]>([]);
  const [activeDemo, setActiveDemo] = useState<string | null>(null);

  // Shared mic state for L0-3, L0-4, L0-5, L0-6
  const [micActive, setMicActive] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [liveMidi, setLiveMidi] = useState<number | null>(null);
  const [liveRms, setLiveRms] = useState(0);

  // L0-3 state (natural hum 1.8s)
  const [humProgress, setHumProgress] = useState(0);
  const [l03Done, setL03Done] = useState(false);
  const humMsRef = useRef(0);

  // L0-4 state (pitch glide up & down)
  const [glideUpDone, setGlideUpDone] = useState(false);
  const [glideDownDone, setGlideDownDone] = useState(false);
  const glideMinRef = useRef<number | null>(null);
  const glideMaxRef = useRef<number | null>(null);
  const glideFirstRef = useRef<number | null>(null);

  // L0-5 state (imitate + alternating playback)
  const [recordingCompare, setRecordingCompare] = useState(false);
  const [compareClipUrl, setCompareClipUrl] = useState<string | null>(null);
  const [compareResultText, setCompareResultText] = useState<string | null>(null);
  const [playingCompare, setPlayingCompare] = useState(false);
  const [l05Tried, setL05Tried] = useState(false);
  const compareCentsRef = useRef<number[]>([]);
  const recorderRef = useRef<VoiceClipRecorder | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  // L0-6 state (steady 1.0s within forgiving ±35c)
  const [l06HoldPct, setL06HoldPct] = useState(0);
  const [l06Done, setL06Done] = useState(false);
  const l06HoldMsRef = useRef(0);
  const radarPointsRef = useRef<RadarPoint[]>([]);

  const micRef = useRef<MicEngine | null>(null);
  const lastFrameTimeRef = useRef(0);
  const lessonIdRef = useRef<L0LessonId>(lessonId);
  lessonIdRef.current = lessonId;

  const stopAll = () => {
    micRef.current?.stop();
    setMicActive(false);
    pianoSynth.stopSequence();
    recorderRef.current?.stop();
    setRecordingCompare(false);
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current = null;
    }
    setPlayingCompare(false);
  };

  useEffect(() => {
    return () => {
      stopAll();
      recorderRef.current?.dispose();
    };
  }, []);

  const switchLesson = (nextId: L0LessonId) => {
    stopAll();
    setMicError(null);
    setLiveMidi(null);
    setLiveRms(0);
    lastFrameTimeRef.current = 0;
    setLessonId(nextId);
  };

  const goNextLesson = () => {
    onCompleteLesson(lessonId);
    const idx = L0_LESSONS.findIndex((l) => l.id === lessonId);
    if (idx >= 0 && idx < L0_LESSONS.length - 1) {
      switchLesson(L0_LESSONS[idx + 1].id);
    } else {
      stopAll();
      onFinishAllL0();
    }
  };

  // ===== L0-1 Handlers =====
  const playL01Pair = (idx = qIdx) => {
    const q = L01_QUESTIONS[idx];
    if (!q) return;
    pianoSynth.unlock();
    pianoSynth.playSequence([
      { midi: q.a, durationSec: 0.75, gapSec: 0.25 },
      { midi: q.b, durationSec: 0.9 },
    ]);
  };

  const answerL01 = (choice: 'higher' | 'lower') => {
    if (qFeedback) return;
    const q = L01_QUESTIONS[qIdx];
    const ok = choice === q.answer;
    setQFeedback(ok ? 'correct' : 'wrong');
    if (ok) {
      setQCorrectCount((c) => c + 1);
      pianoSynth.playSuccessChime();
    }
    window.setTimeout(() => {
      setQFeedback(null);
      if (qIdx + 1 < L01_QUESTIONS.length) {
        setQIdx((i) => i + 1);
        playL01Pair(qIdx + 1);
      } else {
        setL01Done(true);
        onCompleteLesson('L0-1');
      }
    }, 1050);
  };

  // ===== L0-2 Handlers =====
  const playDemo = (kind: 'volume_only' | 'pitch_glide' | 'good' | 'flat' | 'sharp' | 'shaky') => {
    pianoSynth.unlock();
    setActiveDemo(kind);
    pianoSynth.playPedagogyDemo(kind, centerMidi);
    setListenedDemos((prev) => (prev.includes(kind) ? prev : [...prev, kind]));
    window.setTimeout(() => setActiveDemo((cur) => (cur === kind ? null : cur)), 1700);
  };

  // ===== Mic Handler for L0-3, L0-4, L0-6 =====
  const startSimpleMic = async () => {
    setMicError(null);
    pianoSynth.unlock();
    lastFrameTimeRef.current = 0;
    if (lessonId === 'L0-3') {
      humMsRef.current = 0;
      setHumProgress(0);
    } else if (lessonId === 'L0-4') {
      glideMinRef.current = null;
      glideMaxRef.current = null;
      glideFirstRef.current = null;
    } else if (lessonId === 'L0-6') {
      l06HoldMsRef.current = 0;
      setL06HoldPct(0);
      radarPointsRef.current = [];
      pianoSynth.playNote(centerMidi, 1.2, 0.28);
    }

    const engine = new MicEngine();
    micRef.current = engine;
    const ok = await engine.start({
      echoCancellation,
      onError: (msg) => setMicError(msg),
      onFrame: (frame: MicFrame) => {
        const now = frame.timestamp;
        const dt = lastFrameTimeRef.current > 0 ? Math.min(80, now - lastFrameTimeRef.current) : 16;
        lastFrameTimeRef.current = now;
        setLiveRms(frame.rms);
        setLiveMidi(frame.voiced ? frame.smoothedMidi : null);

        const curLesson = lessonIdRef.current;

        if (curLesson === 'L0-3') {
          if (frame.voiced || frame.rms > 0.01) {
            humMsRef.current += dt;
            const pct = Math.min(100, Math.round((humMsRef.current / 1800) * 100));
            setHumProgress(pct);
            if (pct >= 100) {
              setL03Done(true);
              onCompleteLesson('L0-3');
              pianoSynth.playSuccessChime();
              micRef.current?.stop();
              setMicActive(false);
            }
          }
        } else if (curLesson === 'L0-4' && frame.voiced && frame.smoothedMidi !== null) {
          const m = frame.smoothedMidi;
          if (glideFirstRef.current === null) {
            glideFirstRef.current = m;
            glideMinRef.current = m;
            glideMaxRef.current = m;
          } else {
            glideMinRef.current = Math.min(glideMinRef.current ?? m, m);
            glideMaxRef.current = Math.max(glideMaxRef.current ?? m, m);
            if (m - (glideMinRef.current ?? m) >= 2.2) {
              setGlideUpDone(true);
            }
            if ((glideMaxRef.current ?? m) - m >= 2.2) {
              setGlideDownDone(true);
            }
          }
        } else if (curLesson === 'L0-6') {
          radarPointsRef.current.push({
            time: now,
            midi: frame.voiced ? frame.smoothedMidi : null,
            targetMidi: centerMidi,
          });
          if (frame.voiced && frame.smoothedMidi !== null) {
            const cents = centsFromTargetMidi(frame.smoothedMidi, centerMidi);
            if (Math.abs(cents) <= 35) {
              l06HoldMsRef.current += dt;
            } else {
              l06HoldMsRef.current = Math.max(0, l06HoldMsRef.current - dt * 0.35);
            }
            const pct = Math.min(100, Math.round((l06HoldMsRef.current / 1000) * 100));
            setL06HoldPct(pct);
            if (pct >= 100) {
              setL06Done(true);
              onCompleteLesson('L0-6');
              pianoSynth.playSuccessChime();
              micRef.current?.stop();
              setMicActive(false);
            }
          }
        }
      },
    });
    setMicActive(ok);
  };

  // ===== L0-5 Imitate + Record + Alternating Playback =====
  const startL05Imitate = async () => {
    stopAll();
    setMicError(null);
    setCompareResultText(null);
    compareCentsRef.current = [];
    pianoSynth.unlock();

    const engine = new MicEngine();
    micRef.current = engine;
    const rec = new VoiceClipRecorder();
    recorderRef.current = rec;

    const micOk = await engine.start({
      echoCancellation,
      onError: (msg) => setMicError(msg),
      onFrame: (frame) => {
        setLiveRms(frame.rms);
        setLiveMidi(frame.voiced ? frame.smoothedMidi : null);
        if (frame.voiced && frame.smoothedMidi !== null) {
          const c = centsFromTargetMidi(frame.smoothedMidi, centerMidi);
          if (Math.abs(c) <= 420) compareCentsRef.current.push(c);
        }
      },
    });
    if (!micOk) return;

    await rec.start();
    setMicActive(true);
    setRecordingCompare(true);

    // Record 2.2 seconds then stop & summarize
    window.setTimeout(async () => {
      micRef.current?.stop();
      setMicActive(false);
      setRecordingCompare(false);
      const url = await rec.stopAndGetUrl();
      if (url) setCompareClipUrl(url);
      setL05Tried(true);
      onCompleteLesson('L0-5');

      const arr = compareCentsRef.current;
      if (arr.length < 4) {
        setCompareResultText('刚才声音稍微轻了一点，再靠近麦克风轻轻唱一声「呜——」试试！');
      } else {
        const avg = Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);
        if (Math.abs(avg) <= 30) {
          setCompareResultText('非常棒！你已经唱进老师的声音高度了 ✓ 点下面听听你和老师的对比！');
          pianoSynth.playSuccessChime();
        } else if (avg < -30) {
          setCompareResultText(
            `你的声音很稳，只是比老师稍微低了一点点（约低 ${Math.abs(avg)} 音分）。先听下面对比，再试着把音调轻轻往高抬一点点！`
          );
        } else {
          setCompareResultText(
            `你的声音很有精神，只是比老师稍微高了一点点（约高 ${avg} 音分）。先听下面对比，再像叹气一样稍微放松一点！`
          );
        }
      }
    }, 2200);
  };

  const playAlternatingCompare = () => {
    if (!compareClipUrl || playingCompare) return;
    setPlayingCompare(true);
    pianoSynth.unlock();
    // 1. Play teacher reference
    pianoSynth.playNote(centerMidi, 1.25, 0.28, 'voice_u');
    // 2. After 1.55s, play student's own recorded clip
    window.setTimeout(() => {
      const audio = new Audio(compareClipUrl);
      audioElRef.current = audio;
      audio.onended = () => setPlayingCompare(false);
      audio.onerror = () => setPlayingCompare(false);
      void audio.play().catch(() => setPlayingCompare(false));
    }, 1550);
  };

  const currentMeta = L0_LESSONS.find((l) => l.id === lessonId) ?? L0_LESSONS[0];
  const l04BothDone = glideUpDone && glideDownDone;

  useEffect(() => {
    if (l04BothDone) onCompleteLesson('L0-4');
  }, [l04BothDone, onCompleteLesson]);

  return (
    <div className="space-y-4 max-w-2xl mx-auto">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={() => { stopAll(); onBack(); }}>
          <ArrowLeft className="h-4 w-4" /> 返回首页
        </Button>
        <Badge variant="ai">L0 零基础启蒙 · {currentMeta.id}</Badge>
      </div>

      {/* 6-step horizontal pill bar */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {L0_LESSONS.map((item) => {
          const isCur = item.id === lessonId;
          const isDone = completedIds.includes(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => switchLesson(item.id)}
              className={cn(
                'shrink-0 rounded-xl border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer',
                isCur
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                  : isDone
                  ? 'border-emerald-500/30 bg-slate-900/70 text-emerald-400'
                  : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:text-slate-200'
              )}
            >
              {isDone ? '✓ ' : ''}
              {item.id}
            </button>
          );
        })}
      </div>

      {micError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 p-3 text-xs text-rose-200">
          {micError}
        </div>
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={lessonId}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
        >
          <Card className="border-slate-800/90 bg-slate-900/85">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <Badge variant={currentMeta.needsMic ? 'default' : 'ai'}>
                  {currentMeta.needsMic ? '需要轻声开麦' : '不用开麦 · 先练耳朵'}
                </Badge>
                <span className="text-xs text-slate-400">约 {currentMeta.minutes} 分钟</span>
              </div>
              <CardTitle className="text-xl mt-2">{currentMeta.title}</CardTitle>
              <CardDescription className="text-sm text-slate-300 mt-1">
                {currentMeta.subtitle}
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              {!micActive && (lessonId === 'L0-3' || lessonId === 'L0-6') && <PracticeExamples />}
              {/* ===== L0-1: Hear High vs Low ===== */}
              {lessonId === 'L0-1' && (
                <div className="space-y-4">
                  {!l01Done ? (
                    <>
                      <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 text-center space-y-3">
                        <div className="text-xs text-slate-400">
                          第 {qIdx + 1} / {L01_QUESTIONS.length} 题 · {L01_QUESTIONS[qIdx].hint}
                        </div>
                        <Button size="lg" variant="ai" onClick={() => playL01Pair()}>
                          <Ear className="h-5 w-5" /> 播放两个声音
                        </Button>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <Button
                          size="lg"
                          variant="secondary"
                          className="h-14 text-base"
                          disabled={qFeedback !== null}
                          onClick={() => answerL01('higher')}
                        >
                          <ArrowUp className="h-5 w-5 text-emerald-400" /> 第二个更高
                        </Button>
                        <Button
                          size="lg"
                          variant="secondary"
                          className="h-14 text-base"
                          disabled={qFeedback !== null}
                          onClick={() => answerL01('lower')}
                        >
                          <ArrowDown className="h-5 w-5 text-cyan-400" /> 第二个更低
                        </Button>
                      </div>

                      {qFeedback && (
                        <div
                          className={cn(
                            'rounded-xl border px-4 py-2.5 text-center text-sm font-medium',
                            qFeedback === 'correct'
                              ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                              : 'border-amber-500/40 bg-amber-950/35 text-amber-200'
                          )}
                        >
                          {qFeedback === 'correct'
                            ? '答对了！你的耳朵非常敏锐 ✓'
                            : `没关系！这题第二个声音其实是更${L01_QUESTIONS[qIdx].answer === 'higher' ? '高' : '低'}的，记住这个感觉~`}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="rounded-2xl border border-emerald-500/35 bg-emerald-950/25 p-5 text-center space-y-3">
                      <CheckCircle2 className="h-9 w-9 text-emerald-400 mx-auto" />
                      <div className="text-base font-semibold text-white">
                        听辨完成！你答对了 {qCorrectCount} / {L01_QUESTIONS.length} 题
                      </div>
                      <p className="text-xs text-slate-300">
                        只要耳朵能分出高低，你就绝对不是“天生五音不全”，接下来我们来破解最关键的「音高 vs 音量」误区！
                      </p>
                      <Button size="lg" className="w-full sm:w-auto" onClick={goNextLesson}>
                        进入 L0-2：分清音高和音量 <ArrowRight className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {/* ===== L0-2: Pitch vs Volume & Positive/Negative Demos ===== */}
              {lessonId === 'L0-2' && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 space-y-3">
                    <div className="text-sm font-semibold text-emerald-300">
                      ① 先听懂：喊大声 ≠ 唱得高
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <Button
                        variant={activeDemo === 'volume_only' ? 'default' : 'secondary'}
                        className="h-auto py-3 px-3 whitespace-normal text-left justify-start"
                        onClick={() => playDemo('volume_only')}
                      >
                        <Volume2 className="h-4 w-4 shrink-0" />
                        <span>
                          <strong>只变大声（音高不变）</strong>
                          <span className="block text-[11px] opacity-80">听声音越来越响，但高度停在原地</span>
                        </span>
                      </Button>
                      <Button
                        variant={activeDemo === 'pitch_glide' ? 'default' : 'secondary'}
                        className="h-auto py-3 px-3 whitespace-normal text-left justify-start"
                        onClick={() => playDemo('pitch_glide')}
                      >
                        <ArrowUp className="h-4 w-4 shrink-0 text-emerald-400" />
                        <span>
                          <strong>音量很轻（音高爬升）</strong>
                          <span className="block text-[11px] opacity-80">不用喊，轻轻把声音像滑梯一样抬高</span>
                        </span>
                      </Button>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 space-y-3">
                    <div className="text-sm font-semibold text-indigo-300">
                      ② 正反示范对照：听懂屏幕上的「准确 / 偏低 / 偏高 / 发抖」
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { id: 'good' as const, label: '✓ 正确稳音', desc: '稳稳停在绿带里' },
                        { id: 'flat' as const, label: '↑ 偏低（没够到）', desc: '声音落在绿带下方' },
                        { id: 'sharp' as const, label: '↓ 偏高（冲过头）', desc: '声音飘在绿带上方' },
                        { id: 'shaky' as const, label: '〰️ 音高晃动', desc: '音高忽高忽低在晃' },
                      ].map((d) => (
                        <Button
                          key={d.id}
                          variant={activeDemo === d.id ? 'ai' : 'outline'}
                          className="h-auto py-2.5 px-3 whitespace-normal text-left justify-start flex-col items-start gap-0.5"
                          onClick={() => playDemo(d.id)}
                        >
                          <span className="text-xs font-semibold">{d.label}</span>
                          <span className="text-[11px] opacity-75 font-normal">{d.desc}</span>
                        </Button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-xs text-slate-400">
                      已试听 {listenedDemos.length} 个示范（建议至少听 2 个）
                    </span>
                    <Button size="lg" onClick={goNextLesson}>
                      我听懂了！下一步 <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}

              {/* ===== L0-3: Meet Your Natural Voice (No scoring!) ===== */}
              {lessonId === 'L0-3' && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 space-y-3">
                    <p className="text-sm text-slate-200 leading-relaxed">
                      先别想“唱歌”这两个字！就像平时答应朋友一样，用最舒服的说话音量，轻轻发一声
                      <strong className="text-emerald-300">「嗯——」</strong>，保持 2 秒钟。
                    </p>
                    <p className="text-xs text-slate-400">
                      这一步不评判音准、不标乐理符号，只要让你的嗓子先放松开口。
                    </p>
                    <div className="space-y-1.5 pt-1">
                      <div className="flex justify-between text-xs text-slate-400">
                        <span>自然发声进度</span>
                        <span>音量 {Math.min(100, Math.round(Math.sqrt(liveRms) * 240))}%</span>
                      </div>
                      <Progress value={humProgress} />
                    </div>
                  </div>

                  {l03Done ? (
                    <div className="rounded-2xl border border-emerald-500/35 bg-emerald-950/25 p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
                      <div className="text-sm text-emerald-200 font-medium">
                        ✓ 太棒了！你的自然发声非常放松，接下来我们玩“声音坐电梯”！
                      </div>
                      <Button onClick={goNextLesson} className="w-full sm:w-auto">
                        进入 L0-4 <ArrowRight className="h-4 w-4" />
                      </Button>
                    </div>
                  ) : (
                    <Button
                      size="lg"
                      className="w-full"
                      variant={micActive ? 'destructive' : 'default'}
                      onClick={() => (micActive ? stopAll() : void startSimpleMic())}
                    >
                      {micActive ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                      {micActive ? '停止监测' : '开启麦克风 · 轻哼一声「嗯——」'}
                    </Button>
                  )}
                </div>
              )}

              {/* ===== L0-4: Voice Elevator Glide Up & Down ===== */}
              {lessonId === 'L0-4' && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 space-y-3">
                    <p className="text-sm text-slate-200 leading-relaxed">
                      用轻声的<strong className="text-emerald-300">「呜——」</strong>模仿警笛或坐电梯：
                      先慢慢把声音<strong>往上滑</strong>，再像叹气一样慢慢<strong>往下滑</strong>。
                    </p>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div
                        className={cn(
                          'rounded-xl border p-3 text-center text-xs font-medium',
                          glideUpDone
                            ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                            : 'border-slate-800 bg-slate-900/80 text-slate-400'
                        )}
                      >
                        {glideUpDone ? '✓ 学会往上滑了！' : '⬆️ 试着把声音慢慢滑高'}
                      </div>
                      <div
                        className={cn(
                          'rounded-xl border p-3 text-center text-xs font-medium',
                          glideDownDone
                            ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                            : 'border-slate-800 bg-slate-900/80 text-slate-400'
                        )}
                      >
                        {glideDownDone ? '✓ 学会往下滑了！' : '⬇️ 试着把声音慢慢滑低'}
                      </div>
                    </div>

                    {/* Visual elevator meter */}
                    <div className="flex items-center gap-3 pt-1">
                      <span className="text-xs text-slate-400 shrink-0">声音电梯</span>
                      <div className="relative h-3 flex-1 rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-75"
                          style={{
                            width:
                              liveMidi !== null
                                ? `${Math.max(8, Math.min(100, ((liveMidi - (centerMidi - 6)) / 12) * 100))}%`
                                : '0%',
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      onClick={() => pianoSynth.playPedagogyDemo('pitch_glide', centerMidi - 2)}
                    >
                      <Volume2 className="h-4 w-4" /> 听滑音示范
                    </Button>
                    {!l04BothDone ? (
                      <Button
                        className="flex-1"
                        size="lg"
                        variant={micActive ? 'destructive' : 'default'}
                        onClick={() => (micActive ? stopAll() : void startSimpleMic())}
                      >
                        {micActive ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                        {micActive ? '停止监测' : '开启麦克风 · 开始滑音'}
                      </Button>
                    ) : (
                      <Button className="flex-1" size="lg" onClick={goNextLesson}>
                        太棒了！进入 L0-5 模仿老师 <ArrowRight className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              )}

              {/* ===== L0-5: Imitate + Record + Alternating Playback ===== */}
              {lessonId === 'L0-5' && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 space-y-2.5 text-sm text-slate-200">
                    <p>① 先点 <strong>「老师示范」</strong>，听老师轻轻唱一声「呜——」</p>
                    <p>② 点 <strong>「轮到我了」</strong>，模仿这个声音唱 2 秒钟（会自动录下刚才这 2 秒，仅存本机）</p>
                    <p>③ 点 <strong>「交替对比」</strong>，连续听「老师 → 你自己」，一听就知道该往高还是往低调！</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Button
                      size="lg"
                      variant="secondary"
                      onClick={() => pianoSynth.playNote(centerMidi, 1.35, 0.28, 'voice_u')}
                    >
                      <Volume2 className="h-5 w-5" /> 老师示范「呜——」
                    </Button>
                    <Button
                      size="lg"
                      disabled={recordingCompare}
                      onClick={() => void startL05Imitate()}
                    >
                      <Mic className="h-5 w-5" />
                      {recordingCompare ? '正在录 2 秒，轻轻唱...' : '轮到我了（录 2 秒）'}
                    </Button>
                  </div>

                  {compareResultText && (
                    <div className="rounded-2xl border border-indigo-400/40 bg-indigo-950/30 p-4 space-y-3">
                      <p className="text-sm text-indigo-100 leading-relaxed">{compareResultText}</p>
                      <div className="flex flex-wrap gap-2">
                        {compareClipUrl && (
                          <Button
                            variant="ai"
                            disabled={playingCompare}
                            onClick={playAlternatingCompare}
                          >
                            <Play className="h-4 w-4" />
                            {playingCompare ? '正在交替播放...' : '对比回放：先听老师 → 再听我自己'}
                          </Button>
                        )}
                        <Button variant="outline" onClick={() => void startL05Imitate()}>
                          <RotateCcw className="h-4 w-4" /> 再试一次
                        </Button>
                      </div>
                    </div>
                  )}

                  {l05Tried && (
                    <div className="flex justify-end">
                      <Button size="lg" onClick={goNextLesson}>
                        找到感觉了！进入最后一节 L0-6 <ArrowRight className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {/* ===== L0-6: Gentle 1.0s Hold ===== */}
              {lessonId === 'L0-6' && (
                <div className="space-y-4">
                  <p className="text-sm text-slate-200">
                    最后一步！听清老师的「呜——」，用刚才学会的滑音轻轻靠进绿色通道，只要稳住 <strong>1 秒钟</strong> 就算零基础启蒙毕业！
                  </p>

                  <PitchRadarCanvas
                    pointsRef={radarPointsRef}
                    targetMidi={centerMidi}
                    tonicMidi={centerMidi}
                    toleranceCents={35}
                    height={195}
                  />

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs text-slate-400">
                      <span>轻松稳音进度（1 秒通关）</span>
                      <span className="font-mono text-emerald-300">{l06HoldPct}%</span>
                    </div>
                    <Progress value={l06HoldPct} />
                  </div>

                  {l06Done ? (
                    <div className="rounded-2xl border border-emerald-400/50 bg-emerald-950/30 p-4 text-center space-y-3">
                      <div className="text-base font-bold text-emerald-200 flex items-center justify-center gap-2">
                        <Sparkles className="h-5 w-5" /> 零基础启蒙全部通关！
                      </div>
                      <p className="text-xs text-slate-300">
                        你已经学会了分辨高低、分清音量与音高、控制声音升降并稳住一个音，正式解锁 L1 单音与歌曲实战！
                      </p>
                      <Button size="lg" className="w-full sm:w-auto" onClick={goNextLesson}>
                        返回首页 · 开启正式私教课
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="secondary"
                        onClick={() => pianoSynth.playNote(centerMidi, 1.3, 0.28, 'voice_u')}
                      >
                        <Volume2 className="h-4 w-4" /> 听老师示范
                      </Button>
                      <Button
                        className="flex-1"
                        size="lg"
                        variant={micActive ? 'destructive' : 'default'}
                        onClick={() => (micActive ? stopAll() : void startSimpleMic())}
                      >
                        {micActive ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                        {micActive ? '停止监测' : '开启麦克风 · 稳住 1 秒'}
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
