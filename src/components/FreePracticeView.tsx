import { useState } from 'react';
import { motion } from 'motion/react';
import { Music2, Play, SlidersHorizontal, Sparkles } from 'lucide-react';
import { classifyVoiceTypeZh, midiToNoteName, type VocalRange } from '@/audio/musicTheory';
import {
  BEGINNER_MELODIES,
  FREE_PRESCRIPTIONS,
  type LessonPrescription,
} from '@/data/curriculum';
import { VocalRangeFinder } from '@/components/VocalRangeFinder';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

interface FreePracticeViewProps {
  vocalRange: VocalRange;
  echoCancellation: boolean;
  onUpdateRange: (range: VocalRange) => void;
  onStartDrill: (prescription: LessonPrescription) => void;
  initialShowRangeFinder?: boolean;
}

export function FreePracticeView({
  vocalRange,
  echoCancellation,
  onUpdateRange,
  onStartDrill,
  initialShowRangeFinder = false,
}: FreePracticeViewProps) {
  const [showRangeFinder, setShowRangeFinder] = useState(initialShowRangeFinder);
  const [melodyTempo, setMelodyTempo] = useState<0.75 | 1.0>(0.75);

  const launchMelody = (songId: string, title: string, desc: string) => {
    const rx: LessonPrescription = {
      id: `free_l4_${songId}_${Date.now()}`,
      title: `L4 简谱跟唱 · ${title}`,
      stage: 'L4',
      goal: desc,
      coachingTip: '已按你的个人音域自动移调，跟唱时盯着翡翠绿带与简谱高亮，轻声连贯地唱。',
      breathingCue: '跟随节拍器预备拍吸气，乐句衔接处自然换气不憋气。',
      songId,
      tempoRate: melodyTempo,
      transposeOffset: 0,
      estimatedMinutes: 4,
    };
    onStartDrill(rx);
  };

  return (
    <div className="space-y-5">
      {/* Vocal Range Card */}
      <Card className="border-slate-800/90 bg-slate-900/75">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <SlidersHorizontal className="h-4 w-4 text-emerald-400" />
                我的个人音域档案（自动移调基准）
              </CardTitle>
              <CardDescription className="mt-1">
                真实音域 {midiToNoteName(vocalRange.lowMidi)} ~ {midiToNoteName(vocalRange.highMidi)}
                {' · '}
                舒适训练区{' '}
                <span className="font-mono text-emerald-300">
                  {midiToNoteName(vocalRange.safeLowMidi)} ~ {midiToNoteName(vocalRange.safeHighMidi)}
                </span>
                {' · '}
                {classifyVoiceTypeZh(vocalRange)}
              </CardDescription>
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setShowRangeFinder((v) => !v)}
            >
              {showRangeFinder ? '收起测音域' : '重新测音域'}
            </Button>
          </div>
        </CardHeader>
        {showRangeFinder && (
          <CardContent>
            <VocalRangeFinder
              initialRange={vocalRange}
              echoCancellation={echoCancellation}
              onSave={(r) => {
                onUpdateRange(r);
                setShowRangeFinder(false);
              }}
            />
          </CardContent>
        )}
      </Card>

      {/* L1 - L3 Stages */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold text-slate-100">专项基本功（L1 – L3 自由加练）</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {(['L1', 'L2', 'L3'] as const).map((key, idx) => {
            const rx = FREE_PRESCRIPTIONS[key];
            return (
              <motion.div
                key={key}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.05 }}
              >
                <Card className="h-full flex flex-col justify-between border-slate-800/90 hover:border-emerald-500/40 transition-colors">
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <Badge variant={key === 'L1' ? 'default' : key === 'L2' ? 'ai' : 'secondary'}>
                        {key}
                      </Badge>
                      <span className="text-xs text-slate-400">约 {rx.estimatedMinutes} 分钟</span>
                    </div>
                    <CardTitle className="mt-2 text-base">{rx.title}</CardTitle>
                    <CardDescription className="leading-relaxed">{rx.goal}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Button className="w-full" variant="secondary" onClick={() => onStartDrill(rx)}>
                      <Play className="h-4 w-4" /> 进入练习
                    </Button>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* L4 Classic Short Melodies */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2">
              <Music2 className="h-4 w-4 text-cyan-400" />
              L4 简谱短乐句曲库（按音域一键适配）
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              支持 0.75x 慢速 / 1.0x 原速、节拍器与练前升降调微调
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant={melodyTempo === 0.75 ? 'default' : 'outline'}
              onClick={() => setMelodyTempo(0.75)}
            >
              0.75x 慢练
            </Button>
            <Button
              size="sm"
              variant={melodyTempo === 1.0 ? 'default' : 'outline'}
              onClick={() => setMelodyTempo(1.0)}
            >
              1.0x 原速
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {BEGINNER_MELODIES.map((song) => (
            <Card
              key={song.id}
              className="border-slate-800/90 hover:border-cyan-500/40 transition-colors"
            >
              <CardContent className="p-4 flex flex-col justify-between gap-3 h-full">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-slate-50">{song.title}</div>
                    <Badge
                      variant={
                        song.difficulty === '入门'
                          ? 'default'
                          : song.difficulty === '巩固'
                          ? 'ai'
                          : 'warning'
                      }
                    >
                      {song.difficulty}
                    </Badge>
                  </div>
                  <div className="text-xs font-mono text-emerald-300/90">{song.subtitle}</div>
                  <p className="text-xs text-slate-400 leading-relaxed">{song.description}</p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  className="w-full"
                  onClick={() => launchMelody(song.id, song.title, song.description)}
                >
                  <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
                  自动移调跟唱（{melodyTempo}x）
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
