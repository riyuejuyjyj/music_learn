import { motion } from 'motion/react';
import { ArrowDown, ArrowUp, Check, Mic } from 'lucide-react';
import { midiToNoteName } from '@/audio/musicTheory';
import { cn } from '@/lib/utils';

interface CentsMeterProps {
  voiced: boolean;
  cents: number | null;
  sungMidi: number | null;
  targetMidi: number;
  targetJianpu: string;
  rms: number;
  holdProgress: number; // 0..1
  holdTargetSec: number;
  toleranceCents?: number;
}

export function CentsMeter({
  voiced,
  cents,
  sungMidi,
  targetMidi,
  targetJianpu,
  rms,
  holdProgress,
  holdTargetSec,
  toleranceCents = 25,
}: CentsMeterProps) {
  const clampedCents = cents !== null ? Math.max(-60, Math.min(60, cents)) : 0;
  const pct = 50 + (clampedCents / 60) * 46;
  const inTune = voiced && cents !== null && Math.abs(cents) <= toleranceCents;
  const isSharp = voiced && cents !== null && cents > toleranceCents;
  const isFlat = voiced && cents !== null && cents < -toleranceCents;

  const ringRadius = 26;
  const circumference = 2 * Math.PI * ringRadius;
  const dashOffset = circumference * (1 - Math.max(0, Math.min(1, holdProgress)));
  const volPct = Math.min(100, Math.round(Math.sqrt(rms) * 240));

  return (
    <div className="rounded-2xl border border-slate-800/90 bg-slate-900/80 p-4 shadow-lg">
      <div className="flex items-center justify-between gap-3">
        {/* Left: Target vs Sung */}
        <div className="flex items-center gap-3">
          <div className="relative flex h-16 w-16 items-center justify-center">
            <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64">
              <circle
                cx="32"
                cy="32"
                r={ringRadius}
                fill="none"
                stroke="rgba(148,163,184,0.16)"
                strokeWidth="5"
              />
              <circle
                cx="32"
                cy="32"
                r={ringRadius}
                fill="none"
                stroke={inTune ? '#34d399' : '#38bdf8'}
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-[stroke-dashoffset] duration-75"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-lg font-bold leading-none text-white">{targetJianpu}</span>
              <span className="mt-0.5 text-[10px] font-mono text-slate-400">
                {midiToNoteName(targetMidi)}
              </span>
            </div>
          </div>

          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400">实唱</span>
              <span className="font-mono text-sm font-semibold text-slate-100">
                {voiced && sungMidi !== null ? midiToNoteName(sungMidi) : '--'}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              {inTune && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                  <Check className="h-3.5 w-3.5" />
                  准确 ✓
                </span>
              )}
              {isSharp && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
                  <ArrowDown className="h-3.5 w-3.5" />
                  偏高 ↓ ({Math.round(cents!)}c)
                </span>
              )}
              {isFlat && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2.5 py-0.5 text-xs font-semibold text-rose-300">
                  <ArrowUp className="h-3.5 w-3.5" />
                  偏低 ↑ ({Math.round(cents!)}c)
                </span>
              )}
              {!voiced && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-0.5 text-xs text-slate-400">
                  <Mic className="h-3 w-3" />
                  等待发声...
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right: Hold timer & mic level */}
        <div className="text-right">
          <div className="text-xs text-slate-400">稳音蓄力</div>
          <div className="font-mono text-sm font-bold text-emerald-300">
            {(holdProgress * holdTargetSec).toFixed(1)}s / {holdTargetSec.toFixed(1)}s
          </div>
          <div className="mt-1.5 flex items-center justify-end gap-1.5">
            <span className="text-[10px] text-slate-500">音量</span>
            <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-cyan-400 transition-all duration-75"
                style={{ width: `${volPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Horizontal cents needle track */}
      <div className="mt-3.5">
        <div className="relative h-3 w-full overflow-hidden rounded-full bg-slate-950/90 border border-slate-800">
          {/* Green ±25c safe zone */}
          <div
            className="absolute top-0 bottom-0 bg-emerald-500/25 border-x border-emerald-400/40"
            style={{
              left: `${50 - (toleranceCents / 60) * 46}%`,
              width: `${((toleranceCents * 2) / 60) * 46}%`,
            }}
          />
          {/* Center tick */}
          <div className="absolute top-0 bottom-0 left-1/2 w-0.5 -translate-x-1/2 bg-emerald-400/70" />
          {/* Moving needle */}
          {voiced && cents !== null && (
            <motion.div
              animate={{ left: `${pct}%` }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              className={cn(
                'absolute top-1/2 h-4 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full shadow-md',
                inTune ? 'bg-emerald-400' : isSharp ? 'bg-amber-400' : 'bg-rose-400'
              )}
            />
          )}
        </div>
        <div className="mt-1 flex justify-between text-[10px] font-mono text-slate-500">
          <span>-50c 偏低↑</span>
          <span className="text-emerald-400/80">0 准确</span>
          <span>+50c 偏高↓</span>
        </div>
      </div>
    </div>
  );
}
