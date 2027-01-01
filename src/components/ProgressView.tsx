import { useState } from 'react';
import { Award, ChevronDown, ChevronUp, History, TrendingUp } from 'lucide-react';
import { classifyVoiceTypeZh, midiToNoteName } from '@/audio/musicTheory';
import type { PracticeRecord, UserProfile } from '@/services/storage';
import { MarkdownView } from '@/components/MarkdownView';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

interface ProgressViewProps {
  profile: UserProfile;
  records: PracticeRecord[];
}

export function ProgressView({ profile, records }: ProgressViewProps) {
  const [expandedId, setExpandedId] = useState<string | null>(records[0]?.id ?? null);

  const totalSessions = records.length;
  const avgHitRate =
    totalSessions > 0
      ? Math.round(records.reduce((s, r) => s + r.report.overallHitRate, 0) / totalSessions)
      : 0;
  const bestHitRate =
    totalSessions > 0 ? Math.max(...records.map((r) => r.report.overallHitRate)) : 0;
  const avgBreath =
    totalSessions > 0
      ? Math.round(records.reduce((s, r) => s + r.report.breathStabilityScore, 0) / totalSessions)
      : 0;

  // Trend chart data (oldest -> newest, max 12 sessions)
  const trendData = [...records].slice(0, 12).reverse();
  const chartW = 320;
  const chartH = 120;
  const padX = 16;
  const padY = 14;

  const points = trendData.map((r, i) => {
    const x =
      trendData.length === 1
        ? chartW / 2
        : padX + (i / (trendData.length - 1)) * (chartW - padX * 2);
    const y = chartH - padY - (r.report.overallHitRate / 100) * (chartH - padY * 2);
    return { x, y, val: r.report.overallHitRate, label: r.report.stage };
  });

  const polylineStr = points.map((p) => `${p.x},${p.y}`).join(' ');

  // Visual range bar over C2(36) .. C6(84)
  const rangeMin = 36;
  const rangeMax = 84;
  const toRangePct = (midi: number) =>
    Math.max(0, Math.min(100, ((midi - rangeMin) / (rangeMax - rangeMin)) * 100));

  const realLeft = toRangePct(profile.vocalRange.lowMidi);
  const realWidth = Math.max(4, toRangePct(profile.vocalRange.highMidi) - realLeft);
  const safeLeft = toRangePct(profile.vocalRange.safeLowMidi);
  const safeWidth = Math.max(3, toRangePct(profile.vocalRange.safeHighMidi) - safeLeft);

  return (
    <div className="space-y-5">
      {/* KPI cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-slate-400">累计练习次数</div>
            <div className="mt-1 text-2xl font-bold font-mono text-white">{totalSessions}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-slate-400">平均音准命中率</div>
            <div className="mt-1 text-2xl font-bold font-mono text-emerald-300">{avgHitRate}%</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-slate-400">历史最高命中</div>
            <div className="mt-1 text-2xl font-bold font-mono text-cyan-300">{bestHitRate}%</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-slate-400">平均音高稳定度</div>
            <div className="mt-1 text-2xl font-bold font-mono text-indigo-300">{avgBreath}</div>
          </CardContent>
        </Card>
      </div>

      {/* Vocal Range Visual Bar */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <Award className="h-4 w-4 text-emerald-400" />
              个人音域档案
            </CardTitle>
            <Badge variant={profile.vocalRange.source === 'measured' ? 'default' : 'secondary'}>
              {profile.vocalRange.source === 'measured'
                ? `实测 · ${classifyVoiceTypeZh(profile.vocalRange)}`
                : '尚未实测（默认中音）'}
            </Badge>
          </div>
          <CardDescription>
            {profile.vocalRange.source === 'measured' ? (
              <>
                实测音域 {midiToNoteName(profile.vocalRange.lowMidi)} ~{' '}
                {midiToNoteName(profile.vocalRange.highMidi)} ｜ 舒适训练区{' '}
                {midiToNoteName(profile.vocalRange.safeLowMidi)} ~{' '}
                {midiToNoteName(profile.vocalRange.safeHighMidi)}
              </>
            ) : (
              '完成「音域摸底」后这里将展示你的真实声音范围（当前仅使用温和默认中音参考）。'
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="relative h-7 w-full rounded-xl bg-slate-950 border border-slate-800 overflow-hidden">
            <div
              className="absolute top-0 bottom-0 bg-indigo-500/30 border-x border-indigo-400/50"
              style={{ left: `${realLeft}%`, width: `${realWidth}%` }}
            />
            <div
              className="absolute top-1 bottom-1 rounded-md bg-emerald-500/60"
              style={{ left: `${safeLeft}%`, width: `${safeWidth}%` }}
            />
          </div>
          <div className="mt-1.5 flex justify-between text-[10px] font-mono text-slate-500">
            <span>C2</span>
            <span>C3</span>
            <span>C4 (中央C)</span>
            <span>C5</span>
            <span>C6</span>
          </div>
        </CardContent>
      </Card>

      {/* Accuracy Trend Chart */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <TrendingUp className="h-4 w-4 text-cyan-400" />
            音准命中率进步趋势
          </CardTitle>
          <CardDescription>最近 {trendData.length} 次训练的 ±25 音分命中率变化</CardDescription>
        </CardHeader>
        <CardContent>
          {trendData.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              完成第一次训练后，这里会自动绘制你的音准进步曲线。
            </div>
          ) : (
            <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-36">
              {[25, 50, 75, 100].map((v) => {
                const y = chartH - padY - (v / 100) * (chartH - padY * 2);
                return (
                  <g key={v}>
                    <line
                      x1={padX}
                      y1={y}
                      x2={chartW - padX}
                      y2={y}
                      stroke="rgba(148,163,184,0.14)"
                      strokeDasharray="3 3"
                    />
                    <text x={2} y={y + 3} fontSize="8" fill="#64748b">
                      {v}
                    </text>
                  </g>
                );
              })}
              {points.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#34d399"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={polylineStr}
                />
              )}
              {points.map((p, i) => (
                <g key={i}>
                  <circle cx={p.x} cy={p.y} r="4" fill="#34d399" />
                  <text
                    x={p.x}
                    y={Math.max(10, p.y - 7)}
                    fontSize="8"
                    textAnchor="middle"
                    fill="#cbd5e1"
                  >
                    {p.val}%
                  </text>
                </g>
              ))}
            </svg>
          )}
        </CardContent>
      </Card>

      {/* Practice History List */}
      <div className="space-y-2.5">
        <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
          <History className="h-4 w-4 text-slate-400" />
          历史练习与 AI 诊断记录
        </h3>
        {records.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-xs text-slate-500">
              暂无历史记录，去「今日私教」完成第一节课吧！
            </CardContent>
          </Card>
        ) : (
          records.map((rec) => {
            const isOpen = expandedId === rec.id;
            const dateStr = new Date(rec.report.timestamp).toLocaleString('zh-CN', {
              month: '2-digit',
              day: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
            });
            return (
              <Card key={rec.id} className="overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? null : rec.id)}
                  className="w-full p-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-slate-800/30 transition-colors"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary">{rec.report.stage}</Badge>
                      <span className="text-sm font-semibold text-slate-100">
                        {rec.report.exerciseTitle}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400">
                      {dateStr} · 偏差 {rec.report.medianCentsOffset > 0 ? '+' : ''}
                      {rec.report.medianCentsOffset}c · 音高稳定 {rec.report.breathStabilityScore}
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="font-mono text-lg font-bold text-emerald-300">
                      {rec.report.overallHitRate}%
                    </span>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-slate-400" />
                    )}
                  </div>
                </button>
                {isOpen && (
                  <CardContent className="border-t border-slate-800/80 pt-3 space-y-3">
                    <div className="flex flex-wrap gap-1.5">
                      {rec.report.notes.map((n, i) => (
                        <span
                          key={i}
                          className="rounded-lg border border-slate-800 bg-slate-950/70 px-2 py-1 text-xs font-mono text-slate-300"
                        >
                          {n.jianpu}({n.targetNote}): {n.avgCents > 0 ? '+' : ''}
                          {n.avgCents}c · {n.hitRate}%
                        </span>
                      ))}
                    </div>
                    {rec.aiDiagnosis && (
                      <div className="rounded-xl border border-indigo-500/25 bg-indigo-950/20 p-3">
                        <MarkdownView content={rec.aiDiagnosis} />
                      </div>
                    )}
                  </CardContent>
                )}
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
