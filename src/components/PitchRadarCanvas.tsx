import { useEffect, useRef } from 'react';
import { midiToJianpu, midiToNoteName } from '@/audio/musicTheory';

export interface RadarPoint {
  time: number;
  midi: number | null;
  targetMidi: number;
}

interface PitchRadarCanvasProps {
  pointsRef: React.MutableRefObject<RadarPoint[]>;
  targetMidi: number;
  tonicMidi: number;
  toleranceCents?: number;
  height?: number;
  windowMs?: number;
}

export function PitchRadarCanvas({
  pointsRef,
  targetMidi,
  tonicMidi,
  toleranceCents = 25,
  height = 230,
  windowMs = 4200,
}: PitchRadarCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const targetRef = useRef(targetMidi);
  const tonicRef = useRef(tonicMidi);
  const visualCenterRef = useRef(targetMidi);

  targetRef.current = targetMidi;
  tonicRef.current = tonicMidi;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const semitoneSpan = 6.5; // +/- 3.25 semitones around smooth center

    const render = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(280, Math.round(rect.width));
      const h = height;

      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Smoothly pan vertical viewport toward targetMidi
      visualCenterRef.current += (targetRef.current - visualCenterRef.current) * 0.14;
      const centerMidi = visualCenterRef.current;
      const minMidi = centerMidi - semitoneSpan / 2;
      const maxMidi = centerMidi + semitoneSpan / 2;

      const leftAxisW = 54;
      const plotW = w - leftAxisW - 12;
      const midiToY = (m: number) => h - ((m - minMidi) / (maxMidi - minMidi)) * h;

      // Background studio gradient
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#0a1022');
      bg.addColorStop(1, '#0e172f');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Semitone horizontal grid lines & ruler
      const firstSemi = Math.ceil(minMidi);
      const lastSemi = Math.floor(maxMidi);
      ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textBaseline = 'middle';

      for (let m = firstSemi; m <= lastSemi; m++) {
        const y = midiToY(m);
        const isTarget = m === Math.round(targetRef.current);
        ctx.strokeStyle = isTarget ? 'rgba(52, 211, 153, 0.28)' : 'rgba(148, 163, 184, 0.11)';
        ctx.lineWidth = isTarget ? 1.2 : 1;
        ctx.beginPath();
        ctx.moveTo(leftAxisW, y);
        ctx.lineTo(w - 8, y);
        ctx.stroke();

        // Ruler label
        ctx.fillStyle = isTarget ? '#34d399' : '#64748b';
        const noteStr = midiToNoteName(m);
        const jp = midiToJianpu(m, tonicRef.current);
        ctx.fillText(isTarget ? `${noteStr}` : noteStr, 8, y);
        if (isTarget) {
          ctx.fillStyle = 'rgba(52, 211, 153, 0.85)';
          ctx.fillText(jp, 38, y);
        }
      }

      // Target ±25 cents emerald safe corridor
      const tolSemi = toleranceCents / 100;
      const bandTop = midiToY(targetRef.current + tolSemi);
      const bandBot = midiToY(targetRef.current - tolSemi);
      const bandH = Math.max(8, bandBot - bandTop);

      const bandGrad = ctx.createLinearGradient(0, bandTop, 0, bandBot);
      bandGrad.addColorStop(0, 'rgba(16, 185, 129, 0.08)');
      bandGrad.addColorStop(0.5, 'rgba(16, 185, 129, 0.26)');
      bandGrad.addColorStop(1, 'rgba(16, 185, 129, 0.08)');
      ctx.fillStyle = bandGrad;
      ctx.fillRect(leftAxisW, bandTop, plotW, bandH);

      // Crisp dashed target centerline
      const targetY = midiToY(targetRef.current);
      ctx.save();
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.78)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(leftAxisW, targetY);
      ctx.lineTo(leftAxisW + plotW, targetY);
      ctx.stroke();
      ctx.restore();

      // Axis divider
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(leftAxisW, 0);
      ctx.lineTo(leftAxisW, h);
      ctx.stroke();

      // Draw scrolling pitch trajectory
      const now = performance.now();
      const pts = pointsRef.current;
      // Prune points older than windowMs
      while (pts.length > 0 && now - pts[0].time > windowMs + 300) {
        pts.shift();
      }

      const playheadX = leftAxisW + plotW * 0.86;
      const pxPerMs = (plotW * 0.86) / windowMs;

      let prevX: number | null = null;
      let prevY: number | null = null;
      let latestPt: { x: number; y: number; color: string; time: number } | null = null;

      for (let i = 0; i < pts.length; i++) {
        const pt = pts[i];
        const x = playheadX - (now - pt.time) * pxPerMs;
        if (x < leftAxisW) {
          prevX = null;
          prevY = null;
          continue;
        }
        if (pt.midi === null) {
          prevX = null;
          prevY = null;
          continue;
        }

        const clampedMidi = Math.max(minMidi + 0.1, Math.min(maxMidi - 0.1, pt.midi));
        const y = midiToY(clampedMidi);
        const cents = (pt.midi - pt.targetMidi) * 100;
        const color =
          Math.abs(cents) <= toleranceCents
            ? '#34d399' // emerald: in tune
            : cents > 0
            ? '#fbbf24' // amber: sharp
            : '#fb7185'; // coral rose: flat

        if (prevX !== null && prevY !== null && x - prevX < 40) {
          ctx.strokeStyle = color;
          ctx.lineWidth = 3.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(prevX, prevY);
          ctx.lineTo(x, y);
          ctx.stroke();
        }

        prevX = x;
        prevY = y;
        latestPt = { x, y, color, time: pt.time };
      }

      // Playhead vertical subtle line
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(playheadX, 0);
      ctx.lineTo(playheadX, h);
      ctx.stroke();

      // Glowing live dot at playhead
      if (latestPt && now - latestPt.time < 220) {
        ctx.save();
        ctx.fillStyle = latestPt.color;
        ctx.shadowColor = latestPt.color;
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(latestPt.x, latestPt.y, 6, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(latestPt.x, latestPt.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [height, pointsRef, toleranceCents, windowMs]);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-[#0a1022] shadow-inner">
      <canvas
        ref={canvasRef}
        style={{ height: `${height}px` }}
        className="block w-full"
      />
      <div className="pointer-events-none absolute top-2.5 right-3 flex items-center gap-2 text-[11px] font-medium">
        <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-emerald-300 border border-emerald-500/25">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          ±{toleranceCents} 音分达标带
        </span>
      </div>
    </div>
  );
}
