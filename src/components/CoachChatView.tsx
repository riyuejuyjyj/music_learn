import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Brain,
  CalendarCheck,
  ChevronDown,
  ChevronUp,
  Play,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { LessonPrescription } from '@/data/curriculum';
import { chatWithAiCoach } from '@/services/qwenCoach';
import type {
  AppSettings,
  CoachChatMessage,
  LessonPlan,
  PracticeRecord,
  UserProfile,
} from '@/services/storage';
import { MarkdownView } from '@/components/MarkdownView';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

interface CoachChatViewProps {
  messages: CoachChatMessage[];
  profile: UserProfile;
  currentPlan: LessonPlan | null;
  records: PracticeRecord[];
  settings: AppSettings;
  initialPrompt?: string;
  onConsumeInitialPrompt: () => void;
  onUpdateMessages: (msgs: CoachChatMessage[]) => void;
  onApplyPlan: (plan: LessonPlan) => void;
  onLaunchDrill: (drill: LessonPrescription) => void;
}

const QUICK_PROMPTS = [
  '我总是唱偏低，怎么练呼吸和发声位置？',
  '高音一唱就挤嗓子，怎么放松？',
  '帮我把今日私教课表换成以《送别》慢速为主的计划',
  '针对我最近的薄弱音程，给我开一个 3 分钟专项练习',
];

export function CoachChatView({
  messages,
  profile,
  currentPlan,
  records,
  settings,
  initialPrompt,
  onConsumeInitialPrompt,
  onUpdateMessages,
  onApplyPlan,
  onLaunchDrill,
}: CoachChatViewProps) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [streamingReasoning, setStreamingReasoning] = useState('');
  const [openReasoningIds, setOpenReasoningIds] = useState<Record<string, boolean>>({});
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialPrompt && !sending) {
      setInput(initialPrompt);
      onConsumeInitialPrompt();
    }
  }, [initialPrompt, onConsumeInitialPrompt, sending]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingText]);

  const sendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? input).trim();
    if (!content || sending) return;
    setInput('');

    const userMsg: CoachChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    onUpdateMessages(nextHistory);

    setSending(true);
    setStreamingText('');
    setStreamingReasoning('');

    const res = await chatWithAiCoach(
      nextHistory,
      content,
      profile,
      currentPlan,
      records,
      settings,
      {
        onContentDelta: (full) => setStreamingText(full),
        onReasoningDelta: (r) => setStreamingReasoning(r),
      }
    );

    const botMsg: CoachChatMessage = {
      id: `a_${Date.now()}`,
      role: 'assistant',
      content: res.displayMarkdown,
      reasoning: res.reasoning,
      timestamp: new Date().toISOString(),
      suggestedDrill: res.nextDrill,
      suggestedPlan: res.updatedPlan,
    };

    onUpdateMessages([...nextHistory, botMsg]);
    setStreamingText('');
    setStreamingReasoning('');
    setSending(false);
  };

  return (
    <div className="flex flex-col h-[calc(100vh-11.5rem)] sm:h-[calc(100vh-9.5rem)] max-h-[820px] space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-400" />
            Qwen4 私人声乐导师 · 实时对话
          </h2>
          <p className="text-xs text-slate-400">
            自动携带你的音域档案、当前课表与最近 3 次声学数据，可随时要求换歌或重排计划
          </p>
        </div>
        {messages.length > 0 && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onUpdateMessages([])}
            title="清空对话"
          >
            <Trash2 className="h-3.5 w-3.5" /> 清空
          </Button>
        )}
      </div>

      {/* Chat scroll area */}
      <Card className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-950/60 border-slate-800/90">
        {messages.length === 0 && !sending && (
          <div className="py-6 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/20 text-indigo-300">
              <Sparkles className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <div className="text-sm font-semibold text-slate-100">
                你好！我是你的 1 对 1 AI 私人声乐导师
              </div>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                练歌中遇到跑调、气息不够、高音卡顿，或者想让我为你重排今日课表，都可以直接问我：
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 max-w-xl mx-auto">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void sendMessage(q)}
                  className="rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-2 text-xs text-slate-200 hover:border-indigo-400/50 hover:text-white transition-all cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <motion.div
            key={msg.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className={cn(
              'flex flex-col gap-2',
              msg.role === 'user' ? 'items-end' : 'items-start'
            )}
          >
            <div
              className={cn(
                'max-w-[92%] sm:max-w-[82%] rounded-2xl px-4 py-3 text-sm',
                msg.role === 'user'
                  ? 'bg-emerald-500 text-slate-950 font-medium'
                  : 'border border-slate-800 bg-slate-900/90 text-slate-100'
              )}
            >
              {msg.role === 'assistant' && msg.reasoning && (
                <div className="mb-2 rounded-xl border border-slate-800 bg-slate-950/60 px-2.5 py-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenReasoningIds((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                    }
                    className="flex w-full items-center justify-between text-[11px] text-slate-400 cursor-pointer"
                  >
                    <span className="flex items-center gap-1">
                      <Brain className="h-3 w-3 text-indigo-400" /> AI 思考过程
                    </span>
                    {openReasoningIds[msg.id] ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    )}
                  </button>
                  {openReasoningIds[msg.id] && (
                    <p className="mt-1.5 whitespace-pre-wrap text-[11px] text-slate-400">
                      {msg.reasoning}
                    </p>
                  )}
                </div>
              )}

              {msg.role === 'user' ? (
                <p className="whitespace-pre-wrap">{msg.content}</p>
              ) : (
                <MarkdownView content={msg.content} />
              )}

              {/* Action Card: Prescribed Drill */}
              {msg.suggestedDrill && (
                <div className="mt-3 rounded-xl border border-emerald-500/35 bg-emerald-950/30 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-emerald-300">
                      AI 开具专项练习
                    </span>
                    <Badge>{msg.suggestedDrill.stage}</Badge>
                  </div>
                  <div className="text-sm font-semibold text-white">
                    {msg.suggestedDrill.title}
                  </div>
                  <Button size="sm" onClick={() => onLaunchDrill(msg.suggestedDrill!)}>
                    <Play className="h-3.5 w-3.5" /> 立刻按此练习开练
                  </Button>
                </div>
              )}

              {/* Action Card: Updated Daily Lesson Plan */}
              {msg.suggestedPlan && (
                <div className="mt-3 rounded-xl border border-indigo-400/40 bg-indigo-950/35 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-indigo-200">
                      AI 已为你重排今日课表（共 {msg.suggestedPlan.lessons.length} 节）
                    </span>
                    <Badge variant="ai">新课表</Badge>
                  </div>
                  <div className="text-sm font-semibold text-white">
                    {msg.suggestedPlan.stageTitle}
                  </div>
                  <Button
                    size="sm"
                    variant="ai"
                    onClick={() => onApplyPlan(msg.suggestedPlan!)}
                  >
                    <CalendarCheck className="h-3.5 w-3.5" /> 一键应用到今日私教课表
                  </Button>
                </div>
              )}
            </div>
          </motion.div>
        ))}

        {sending && (
          <div className="flex flex-col items-start gap-2">
            <div className="max-w-[90%] rounded-2xl border border-indigo-500/30 bg-slate-900/90 px-4 py-3 text-sm text-slate-200 space-y-2">
              {streamingReasoning && !streamingText && (
                <div className="flex items-center gap-2 text-xs text-indigo-300 animate-pulse">
                  <Brain className="h-3.5 w-3.5" />
                  AI 导师正在结合你的声学档案思考定制建议...
                </div>
              )}
              {streamingText ? (
                <MarkdownView content={streamingText} />
              ) : (
                !streamingReasoning && (
                  <span className="text-xs text-slate-400 animate-pulse">
                    正在连接 Qwen4 导师...
                  </span>
                )
              )}
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </Card>

      {/* Input box */}
      <div className="flex gap-2 items-end">
        <Textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void sendMessage();
            }
          }}
          placeholder="问 AI 导师任何唱歌问题，或说「帮我重排今日课表练《送别》」..."
          className="min-h-[52px] max-h-[120px] resize-none"
        />
        <Button
          size="lg"
          variant="ai"
          disabled={sending || !input.trim()}
          onClick={() => void sendMessage()}
          className="h-[52px] px-5 shrink-0"
        >
          <Send className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
