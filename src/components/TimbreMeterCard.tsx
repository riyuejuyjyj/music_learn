import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { AlertTriangle, BookmarkCheck, Mic, MicOff, Sparkles, Sliders } from 'lucide-react';
import { MicEngine, type MicFrame } from '@/audio/micEngine';
import {
  classifyTimbreZh,
  type TimbreFrame,
  type TimbreSummary,
} from '@/audio/timbreAnalyzer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface TimbreBarsProps {
  brightness: number;
  focus: number;
  warmth: number;
  presence: number;
  compact?: boolean;
}

function TimbreBars({ brightness, focus, warmth, presence, compact = false }: TimbreBarsProps) {
  const rows = [
    {
      label: '明亮度',
      leftHint: '偏闷靠后',
      rightHint: '清亮通透',
      value: brightness,
      barClass: 'from-amber-400 to-yellow-300',
    },
    {
      label: '扎实度',
      leftHint: '气声偏虚',
      rightHint: '闭合扎实',
      value: focus,
      barClass: 'from-emerald-400 to-teal-300',
    },
    {
      label: '厚度磁性',
      leftHint: '单薄偏紧',
      rightHint: '圆润饱满',
      value: warmth,
      barClass: 'from-indigo-400 to-violet-400',
    },
    {
      label: '穿透共鸣',
      leftHint: '柔和内敛',
      rightHint: '明亮靠前',
      value: presence,
      barClass: 'from-cyan-400 to-sky-300',
    },
  ];

  return (
    <div className={cn('grid gap-2.5', compact ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-1 sm:grid-cols-2')}>
      {rows.map((r) => (
        <div key={r.label} className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-200">{r.label}</span>
            <span className="font-mono text-slate-300">{r.value}</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-950 border border-slate-800">
            <motion.div
              animate={{ width: `${Math.max(4, Math.min(100, r.value))}%` }}
              transition={{ type: 'spring', stiffness: 260, damping: 28 }}
              className={cn('h-full rounded-full bg-gradient-to-r', r.barClass)}
            />
          </div>
          {!compact && (
            <div className="flex justify-between text-[10px] text-slate-500">
              <span>{r.leftHint}</span>
              <span>{r.rightHint}</span>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

interface TimbreSummaryCardProps {
  summary: TimbreSummary;
}

export function TimbreSummaryCard({ summary }: TimbreSummaryCardProps) {
  return (
    <Card className="border-cyan-500/30 bg-slate-900/85">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Sliders className="h-4 w-4 text-cyan-400" />
            本轮实时音色体检
          </CardTitle>
          <Badge variant={summary.highNoteStrainWarning ? 'warning' : 'ai'}>
            {summary.label}
          </Badge>
        </div>
        <CardDescription>
          平均频谱质心 {summary.avgCentroidHz} Hz（建议在同一台设备上对比不同发声动作的前后变化）
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3.5">
        <TimbreBars
          brightness={summary.brightness}
          focus={summary.focus}
          warmth={summary.warmth}
          presence={summary.presence}
        />

        {summary.highNoteStrainWarning && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
            <span>
              检测到高音区明亮度突升且厚度下降，提示可能存在轻度挤嗓子现象，已自动同步给 AI 导师。
            </span>
          </div>
        )}

        <div className="rounded-xl border border-cyan-500/25 bg-cyan-950/20 px-3.5 py-2.5 text-xs leading-relaxed text-cyan-100">
          <span className="font-semibold text-cyan-300">音色塑形建议：</span>
          {summary.tip}
        </div>
      </CardContent>
    </Card>
  );
}

export function LiveTimbreStrip({ timbre }: { timbre: TimbreFrame | null }) {
  const b = timbre?.brightness ?? 0;
  const f = timbre?.focus ?? 0;
  const w = timbre?.warmth ?? 0;
  const p = timbre?.presence ?? 0;
  const profile = timbre ? classifyTimbreZh({ brightness: b, focus: f, warmth: w, presence: p }) : null;

  return (
    <div className="rounded-2xl border border-slate-800/90 bg-slate-900/70 px-4 py-3 space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-400 flex items-center gap-1.5">
          <Sliders className="h-3.5 w-3.5 text-cyan-400" />
          实时音色仪表
        </span>
        <span className="font-medium text-cyan-300">
          {profile ? profile.label : '发声后实时显示音色质感'}
        </span>
      </div>
      <TimbreBars brightness={b} focus={f} warmth={w} presence={p} compact />
    </div>
  );
}

interface TimbreLabCardProps {
  echoCancellation: boolean;
}

export function TimbreLabCard({ echoCancellation }: TimbreLabCardProps) {
  const [micActive, setMicActive] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [live, setLive] = useState<TimbreFrame | null>(null);
  const [snapA, setSnapA] = useState<TimbreFrame | null>(null);
  const [snapB, setSnapB] = useState<TimbreFrame | null>(null);
  const micRef = useRef<MicEngine | null>(null);

  useEffect(() => {
    return () => {
      micRef.current?.stop();
    };
  }, []);

  const toggleMic = async () => {
    if (micActive) {
      micRef.current?.stop();
      setMicActive(false);
      return;
    }
    setMicError(null);
    const engine = new MicEngine();
    micRef.current = engine;
    const ok = await engine.start({
      echoCancellation,
      onFrame: (frame: MicFrame) => {
        if (frame.timbre) setLive(frame.timbre);
      },
      onError: (msg) => setMicError(msg),
    });
    setMicActive(ok);
  };

  const liveInfo = live
    ? classifyTimbreZh({
        brightness: live.brightness,
        focus: live.focus,
        warmth: live.warmth,
        presence: live.presence,
      })
    : null;

  const fmtDelta = (a: number, b: number) => {
    const d = b - a;
    if (d === 0) return '0';
    return d > 0 ? `+${d}` : `${d}`;
  };

  return (
    <Card className="border-cyan-500/30 bg-gradient-to-br from-slate-900/90 to-cyan-950/25">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="h-4 w-4 text-cyan-400" />
              实时音色体检 & A/B 塑形实验室
            </CardTitle>
            <CardDescription className="mt-1">
              先用平时的声音唱一句记为 A，再试试「微笑提颧肌」或「叹气降喉」记为 B，亲眼看见音色变化！
            </CardDescription>
          </div>
          <Button size="sm" variant={micActive ? 'destructive' : 'default'} onClick={toggleMic}>
            {micActive ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            {micActive ? '停止监测' : '测测我的音色'}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {micError && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">
            {micError}
          </div>
        )}

        <TimbreBars
          brightness={live?.brightness ?? 0}
          focus={live?.focus ?? 0}
          warmth={live?.warmth ?? 0}
          presence={live?.presence ?? 0}
        />

        {liveInfo && (
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 text-xs text-slate-200 space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-cyan-300">当前音色画像：{liveInfo.label}</span>
              <span className="font-mono text-slate-400">{live?.spectralCentroidHz} Hz</span>
            </div>
            <p className="text-slate-400 leading-relaxed">{liveInfo.tip}</p>
          </div>
        )}

        {/* A/B Snapshots */}
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={!live}
            onClick={() => live && setSnapA({ ...live })}
          >
            <BookmarkCheck className="h-3.5 w-3.5" /> 记为 A（原声参考）
          </Button>
          <Button
            size="sm"
            variant="ai"
            disabled={!live}
            onClick={() => live && setSnapB({ ...live })}
          >
            <BookmarkCheck className="h-3.5 w-3.5" /> 记为 B（调整动作后）
          </Button>
        </div>

        {(snapA || snapB) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            {snapA && (
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-1">
                <div className="font-semibold text-slate-200">A · 原声参考</div>
                <div className="font-mono text-slate-400">
                  明亮 {snapA.brightness} · 扎实 {snapA.focus} · 厚度 {snapA.warmth} · 穿透 {snapA.presence}
                </div>
              </div>
            )}
            {snapB && (
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-3 space-y-1">
                <div className="font-semibold text-emerald-300">B · 调整后对比</div>
                <div className="font-mono text-emerald-200">
                  明亮 {snapB.brightness}
                  {snapA ? `(${fmtDelta(snapA.brightness, snapB.brightness)})` : ''} · 扎实{' '}
                  {snapB.focus}
                  {snapA ? `(${fmtDelta(snapA.focus, snapB.focus)})` : ''} · 厚度 {snapB.warmth}
                  {snapA ? `(${fmtDelta(snapA.warmth, snapB.warmth)})` : ''}
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
