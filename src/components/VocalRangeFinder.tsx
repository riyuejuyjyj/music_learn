import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowDown, ArrowUp, CheckCircle2, Mic, MicOff, Volume2 } from 'lucide-react';
import {
  classifyVoiceTypeZh,
  computeSafeRange,
  midiToNoteName,
  type VocalRange,
} from '@/audio/musicTheory';
import { MicEngine, type MicFrame } from '@/audio/micEngine';
import { pianoSynth } from '@/audio/pianoSynth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';

interface VocalRangeFinderProps {
  initialRange: VocalRange;
  echoCancellation: boolean;
  onSave: (range: VocalRange) => void;
  submitLabel?: string;
}

type FinderStep = 'low' | 'high' | 'confirm';

export function VocalRangeFinder({
  initialRange,
  echoCancellation,
  onSave,
  submitLabel = '保存我的音域档案',
}: VocalRangeFinderProps) {
  const [step, setStep] = useState<FinderStep>('low');
  const [micActive, setMicActive] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [liveMidi, setLiveMidi] = useState<number | null>(null);
  const [liveRms, setLiveRms] = useState(0);
  const [lowMidi, setLowMidi] = useState<number>(initialRange.lowMidi || 48);
  const [highMidi, setHighMidi] = useState<number>(initialRange.highMidi || 64);
  const [lowDetected, setLowDetected] = useState(false);
  const [highDetected, setHighDetected] = useState(false);
  const [holdPct, setHoldPct] = useState(0);

  const micRef = useRef<MicEngine | null>(null);
  const stepRef = useRef<FinderStep>(step);
  const lowRef = useRef<number | null>(null);
  const highRef = useRef<number | null>(null);
  const candidateMidiRef = useRef<number | null>(null);
  const candidateSinceRef = useRef<number>(0);
  const unvoicedSinceRef = useRef<number>(0);

  stepRef.current = step;

  useEffect(() => {
    return () => {
      micRef.current?.stop();
    };
  }, []);

  const handleFrame = (frame: MicFrame) => {
    setLiveRms(frame.rms);
    const now = performance.now();

    if (!frame.voiced || frame.smoothedMidi === null) {
      setLiveMidi(null);
      if (unvoicedSinceRef.current === 0) unvoicedSinceRef.current = now;
      // Tolerate brief 220ms breath/mic flickers before resetting lock progress
      if (now - unvoicedSinceRef.current > 220) {
        candidateMidiRef.current = null;
        setHoldPct(0);
      }
      return;
    }

    unvoicedSinceRef.current = 0;
    const rounded = Math.round(frame.smoothedMidi);
    setLiveMidi(frame.smoothedMidi);

    if (candidateMidiRef.current === null || Math.abs(rounded - candidateMidiRef.current) > 1) {
      candidateMidiRef.current = rounded;
      candidateSinceRef.current = now;
      setHoldPct(0);
      return;
    }

    const heldMs = now - candidateSinceRef.current;
    setHoldPct(Math.min(100, Math.round((heldMs / 650) * 100)));

    if (heldMs >= 650) {
      if (stepRef.current === 'low') {
        if (lowRef.current === null || rounded < lowRef.current) {
          lowRef.current = rounded;
          setLowMidi(rounded);
          setLowDetected(true);
        }
      } else if (stepRef.current === 'high') {
        if (highRef.current === null || rounded > highRef.current) {
          highRef.current = rounded;
          setHighMidi(rounded);
          setHighDetected(true);
        }
      }
    }
  };

  const toggleMic = async () => {
    if (micActive) {
      micRef.current?.stop();
      setMicActive(false);
      return;
    }
    setMicError(null);
    pianoSynth.unlock();
    const engine = new MicEngine();
    micRef.current = engine;
    const ok = await engine.start({
      echoCancellation,
      onFrame: handleFrame,
      onError: (msg) => setMicError(msg),
    });
    setMicActive(ok);
  };

  const applyPresetStarter = (startMidi: number) => {
    pianoSynth.playNote(startMidi, 1.4, 0.3);
  };

  const previewRange = computeSafeRange(lowMidi, Math.max(lowMidi + 5, highMidi));

  const finishAndSave = () => {
    micRef.current?.stop();
    setMicActive(false);
    onSave(previewRange);
  };

  return (
    <Card className="border-slate-800/90 bg-slate-900/80">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle className="text-lg">音域摸底测试（Vocal Range Finder）</CardTitle>
            <CardDescription className="mt-1">
              先从舒适中音往下唱找最低稳音，再往上唱找最高稳音，所有训练将自动移调适配你。
            </CardDescription>
          </div>
          <Badge variant="ai">
            {midiToNoteName(previewRange.lowMidi)} ~ {midiToNoteName(previewRange.highMidi)}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Step pills */}
        <div className="grid grid-cols-3 gap-2">
          {[
            { id: 'low' as const, label: '1. 测最低稳音', done: lowDetected },
            { id: 'high' as const, label: '2. 测最高稳音', done: highDetected },
            { id: 'confirm' as const, label: '3. 确认音域', done: false },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setStep(item.id)}
              className={`rounded-xl border px-3 py-2 text-xs font-medium transition-all cursor-pointer ${
                step === item.id
                  ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200'
                  : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              {item.done ? '✓ ' : ''}
              {item.label}
            </button>
          ))}
        </div>

        {micError && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">
            {micError}
          </div>
        )}

        {step !== 'confirm' ? (
          <motion.div
            key={step}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-medium text-slate-100">
                  {step === 'low' ? (
                    <>
                      <ArrowDown className="h-4 w-4 text-cyan-400" />
                      用“啊(a)”或“呜(u)”从舒适中音慢慢往下唱
                    </>
                  ) : (
                    <>
                      <ArrowUp className="h-4 w-4 text-amber-400" />
                      从舒适中音慢慢往上唱，不挤嗓子即可
                    </>
                  )}
                </div>
                <Button
                  size="sm"
                  variant={micActive ? 'destructive' : 'default'}
                  onClick={toggleMic}
                >
                  {micActive ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  {micActive ? '暂停麦' : '开启麦克风'}
                </Button>
              </div>

              {/* Starter reference pitches */}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-xs text-slate-400">听参考中音起步：</span>
                <Button size="sm" variant="secondary" onClick={() => applyPresetStarter(48)}>
                  <Volume2 className="h-3.5 w-3.5" /> 男声起步 C3
                </Button>
                <Button size="sm" variant="secondary" onClick={() => applyPresetStarter(55)}>
                  <Volume2 className="h-3.5 w-3.5" /> 通用中音 G3
                </Button>
                <Button size="sm" variant="secondary" onClick={() => applyPresetStarter(60)}>
                  <Volume2 className="h-3.5 w-3.5" /> 女声起步 C4
                </Button>
              </div>

              {/* Live pitch indicator */}
              <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-800/80 bg-slate-900/70 px-4 py-3">
                <div>
                  <div className="text-xs text-slate-400">当前识别音高</div>
                  <div className="mt-0.5 text-2xl font-bold font-mono text-emerald-300">
                    {liveMidi !== null ? midiToNoteName(liveMidi) : '--'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-slate-400">
                    {step === 'low' ? '已记录最低稳音' : '已记录最高稳音'}
                  </div>
                  <div className="mt-0.5 text-xl font-bold font-mono text-cyan-300">
                    {step === 'low' ? midiToNoteName(lowMidi) : midiToNoteName(highMidi)}
                  </div>
                </div>
              </div>

              <div className="mt-3 space-y-1">
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>稳住声音 0.65 秒自动锁定边界（更低/更高会自动刷新）</span>
                  <span>音量 {Math.min(100, Math.round(Math.sqrt(liveRms) * 240))}%</span>
                </div>
                <Progress value={holdPct} />
              </div>

              {((step === 'low' && lowDetected) || (step === 'high' && highDetected)) && (
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/35 px-3 py-2 text-xs text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>
                    {step === 'low'
                      ? `已成功记录最低稳音 ${midiToNoteName(lowMidi)}！可继续往下探索更低音，或直接点右下角「下一步：测最高稳音」。`
                      : `已成功记录最高稳音 ${midiToNoteName(highMidi)}！可继续往上探索更高音，或直接点右下角「查看我的音域报告」。`}
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <span>手动微调：</span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    step === 'low'
                      ? setLowMidi((v) => Math.max(36, v - 1))
                      : setHighMidi((v) => Math.max(lowMidi + 5, v - 1))
                  }
                >
                  -1 半音
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    step === 'low'
                      ? setLowMidi((v) => Math.min(highMidi - 5, v + 1))
                      : setHighMidi((v) => Math.min(84, v + 1))
                  }
                >
                  +1 半音
                </Button>
              </div>
              {step === 'low' ? (
                <Button onClick={() => setStep('high')}>下一步：测最高稳音</Button>
              ) : (
                <Button onClick={() => setStep('confirm')}>查看我的音域报告</Button>
              )}
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="confirm"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-4 space-y-3">
              <div className="flex items-center gap-2 text-emerald-300 font-semibold">
                <CheckCircle2 className="h-5 w-5" />
                你的专属声音档案：{classifyVoiceTypeZh(previewRange)}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-900/80 p-3 border border-slate-800">
                  <div className="text-xs text-slate-400">真实可唱音域</div>
                  <div className="mt-1 text-lg font-bold font-mono text-white">
                    {midiToNoteName(previewRange.lowMidi)} ~ {midiToNoteName(previewRange.highMidi)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    跨度 {previewRange.highMidi - previewRange.lowMidi} 个半音
                  </div>
                </div>
                <div className="rounded-xl bg-slate-900/80 p-3 border border-emerald-500/30">
                  <div className="text-xs text-emerald-300">安全舒适训练区</div>
                  <div className="mt-1 text-lg font-bold font-mono text-emerald-300">
                    {midiToNoteName(previewRange.safeLowMidi)} ~{' '}
                    {midiToNoteName(previewRange.safeHighMidi)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    自动移调避开挤卡高音区
                  </div>
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => pianoSynth.playNote(previewRange.safeLowMidi, 1.0)}
                >
                  <Volume2 className="h-3.5 w-3.5" /> 试听舒适低音
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => pianoSynth.playNote(previewRange.safeHighMidi, 1.0)}
                >
                  <Volume2 className="h-3.5 w-3.5" /> 试听舒适高音
                </Button>
              </div>
            </div>

            <div className="flex justify-between">
              <Button
                variant="outline"
                onClick={() => {
                  lowRef.current = null;
                  highRef.current = null;
                  setLowDetected(false);
                  setHighDetected(false);
                  setStep('low');
                }}
              >
                重新测量
              </Button>
              <Button size="lg" onClick={finishAndSave}>
                {submitLabel}
              </Button>
            </div>
          </motion.div>
        )}
      </CardContent>
    </Card>
  );
}
