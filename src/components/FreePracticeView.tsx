import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Music2, Play, Plus, SlidersHorizontal, Sparkles, Trash2 } from 'lucide-react';
import { classifyVoiceTypeZh, midiToNoteName, type VocalRange } from '@/audio/musicTheory';
import {
  BEGINNER_MELODIES,
  FREE_PRESCRIPTIONS,
  L0_LESSONS,
  parseJianpuChorus,
  type L0LessonId,
  type LessonPrescription,
  type MelodySong,
} from '@/data/curriculum';
import { VocalRangeFinder } from '@/components/VocalRangeFinder';
import { TimbreLabCard } from '@/components/TimbreMeterCard';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';

interface FreePracticeViewProps {
  vocalRange: VocalRange;
  echoCancellation: boolean;
  customSongs: MelodySong[];
  completedL0: L0LessonId[];
  onSaveCustomSongs: (songs: MelodySong[]) => void;
  onUpdateRange: (range: VocalRange) => void;
  onStartDrill: (prescription: LessonPrescription) => void;
  onStartL0: (lessonId: L0LessonId) => void;
  initialShowRangeFinder?: boolean;
}

export function FreePracticeView({
  vocalRange,
  echoCancellation,
  customSongs,
  completedL0,
  onSaveCustomSongs,
  onUpdateRange,
  onStartDrill,
  onStartL0,
  initialShowRangeFinder = false,
}: FreePracticeViewProps) {
  const [showRangeFinder, setShowRangeFinder] = useState(initialShowRangeFinder);
  const [melodyTempo, setMelodyTempo] = useState<0.75 | 1.0>(0.75);
  const [showAddChorus, setShowAddChorus] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newBpm, setNewBpm] = useState('76');
  const [newJianpu, setNewJianpu] = useState("3 5 6 5 3 2 1 - 2 3 5 6 5 -");
  const [newLyrics, setNewLyrics] = useState('');

  const parsedPreview = useMemo(
    () => parseJianpuChorus(newJianpu, newLyrics),
    [newJianpu, newLyrics]
  );

  const allSongs = useMemo(
    () => [...customSongs, ...BEGINNER_MELODIES],
    [customSongs]
  );

  const handleAddCustomSong = () => {
    const title = newTitle.trim();
    if (!title || parsedPreview.length < 3) return;
    const bpmNum = Math.max(50, Math.min(140, Math.round(Number(newBpm) || 76)));
    const song: MelodySong = {
      id: `custom_${Date.now()}`,
      title: title.includes('副歌') ? title : `${title}（自建副歌）`,
      subtitle: newJianpu.trim().slice(0, 40),
      bpm: bpmNum,
      difficulty: '巩固',
      description: `自建简谱副歌（共 ${parsedPreview.length} 音，${bpmNum} BPM），已自动按个人音域移调。`,
      isCustom: true,
      notes: parsedPreview,
    };
    onSaveCustomSongs([song, ...customSongs]);
    setNewTitle('');
    setNewLyrics('');
    setShowAddChorus(false);
  };

  const handleDeleteCustomSong = (id: string) => {
    onSaveCustomSongs(customSongs.filter((s) => s.id !== id));
  };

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
                {vocalRange.source === 'measured' ? (
                  <>
                    实测音域 {midiToNoteName(vocalRange.lowMidi)} ~ {midiToNoteName(vocalRange.highMidi)}
                    {' · '}
                    舒适训练区{' '}
                    <span className="font-mono text-emerald-300">
                      {midiToNoteName(vocalRange.safeLowMidi)} ~ {midiToNoteName(vocalRange.safeHighMidi)}
                    </span>
                    {' · '}
                    {classifyVoiceTypeZh(vocalRange)}
                  </>
                ) : (
                  <span>当前为温和默认中音（尚未实测，点击右侧按钮随时可测）</span>
                )}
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

      {/* Real-time Timbre Analyzer & A/B Lab */}
      <TimbreLabCard echoCancellation={echoCancellation} />

      {/* L0 Zero-Foundation Enlightenment Cards */}
      <div className="space-y-3">
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            L0 零基础启蒙（不用懂乐理 · 6 节小课）
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            包含听高低、分清音高与音量、正反示范、声音电梯滑音、录音交替对比
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
          {L0_LESSONS.map((l) => {
            const done = completedL0.includes(l.id);
            return (
              <Card
                key={l.id}
                className="border-slate-800/90 hover:border-emerald-500/40 transition-colors"
              >
                <CardContent className="p-3.5 flex flex-col justify-between gap-2.5 h-full">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <Badge variant={done ? 'default' : 'ai'}>
                        {done ? `✓ ${l.id}` : l.id}
                      </Badge>
                      <span className="text-[11px] text-slate-400">
                        {l.needsMic ? '轻声开麦' : '不用开麦'}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-slate-100">{l.title}</div>
                    <p className="text-xs text-slate-400 leading-relaxed">{l.subtitle}</p>
                  </div>
                  <Button size="sm" variant="secondary" className="w-full" onClick={() => onStartL0(l.id)}>
                    <Play className="h-3.5 w-3.5" /> {done ? '再复习一次' : '开始这节'}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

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

      {/* L4 Classic Short Melodies & Choruses */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2">
              <Music2 className="h-4 w-4 text-cyan-400" />
              L4 简谱副歌与短乐句曲库（共 {allSongs.length} 首 · 一键适配音域）
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              支持 0.75x 慢速 / 1.0x 原速、节拍器、自动移调，也可随时导入你想唱的简谱副歌
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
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
            <Button
              size="sm"
              variant="ai"
              onClick={() => setShowAddChorus((v) => !v)}
            >
              <Plus className="h-3.5 w-3.5" />
              {showAddChorus ? '收起导入' : '添加简谱副歌'}
            </Button>
          </div>
        </div>

        {/* Custom Jianpu Chorus Importer */}
        {showAddChorus && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}>
            <Card className="border-indigo-500/40 bg-indigo-950/20">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm text-indigo-200">
                  导入任意歌曲的简谱副歌（存本机浏览器，无需 MP3）
                </CardTitle>
                <CardDescription>
                  空格分隔音符：<code>1~7</code> 中音，<code>1&apos;</code> 高八度，<code>5,</code> 低八度，<code>-</code> 延长一拍，支持 <code>#4</code> / <code>b7</code>。
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-xs text-slate-300">歌名 / 副歌名称</label>
                    <Input
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="例如：后来（副歌）"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-slate-300">速度 (BPM)</label>
                    <Input
                      type="number"
                      min={50}
                      max={140}
                      value={newBpm}
                      onChange={(e) => setNewBpm(e.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-slate-300">
                    数字简谱（已识别 <strong className="text-emerald-300">{parsedPreview.length}</strong> 个音符）
                  </label>
                  <Textarea
                    value={newJianpu}
                    onChange={(e) => setNewJianpu(e.target.value)}
                    placeholder="例如：5, 1 3 5 - 6 5 3 2 1 -"
                    className="font-mono text-xs min-h-[64px]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-slate-300">对应歌词（选填，按字顺序自动对齐简谱）</label>
                  <Input
                    value={newLyrics}
                    onChange={(e) => setNewLyrics(e.target.value)}
                    placeholder="例如：后来我总算学会了如何去爱"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setShowAddChorus(false)}>
                    取消
                  </Button>
                  <Button
                    size="sm"
                    disabled={!newTitle.trim() || parsedPreview.length < 3}
                    onClick={handleAddCustomSong}
                  >
                    保存到我的 L4 曲库
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {allSongs.map((song) => (
            <Card
              key={song.id}
              className="border-slate-800/90 hover:border-cyan-500/40 transition-colors"
            >
              <CardContent className="p-4 flex flex-col justify-between gap-3 h-full">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-slate-50">{song.title}</div>
                    <div className="flex items-center gap-1.5">
                      {song.isCustom && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomSong(song.id)}
                          title="删除自建副歌"
                          className="text-slate-500 hover:text-rose-400 cursor-pointer p-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <Badge
                        variant={
                          song.isCustom
                            ? 'ai'
                            : song.difficulty === '入门'
                            ? 'default'
                            : song.difficulty === '巩固'
                            ? 'ai'
                            : 'warning'
                        }
                      >
                        {song.isCustom ? '自建' : song.difficulty}
                      </Badge>
                    </div>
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
