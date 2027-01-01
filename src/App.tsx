import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  MessageSquare,
  Mic,
  Music2,
  Settings,
  Sparkles,
} from 'lucide-react';
import type { AcousticReport } from '@/audio/acousticAnalyzer';
import type { VocalRange } from '@/audio/musicTheory';
import { pianoSynth, type ReferenceTimbre } from '@/audio/pianoSynth';
import type { L0LessonId, LessonPrescription, MelodySong } from '@/data/curriculum';
import { generateLocalAdaptivePlan } from '@/services/qwenCoach';
import {
  clearAllUserData,
  loadChatHistory,
  loadCustomSongs,
  loadLessonPlan,
  loadPracticeRecords,
  loadProfile,
  loadSettings,
  saveChatHistory,
  saveCustomSongs,
  saveLessonPlan,
  savePracticeRecord,
  saveProfile,
  saveSettings,
  type AppSettings,
  type CoachChatMessage,
  type LessonPlan,
  type PracticeRecord,
  type UserProfile,
} from '@/services/storage';
import { CoachChatView } from '@/components/CoachChatView';
import { FreePracticeView } from '@/components/FreePracticeView';
import { L0EnlightenmentView } from '@/components/L0EnlightenmentView';
import { OnboardingView } from '@/components/OnboardingView';
import { PracticeStudioView } from '@/components/PracticeStudioView';
import { ProgressView } from '@/components/ProgressView';
import { SettingsView } from '@/components/SettingsView';
import { TodayCoachView } from '@/components/TodayCoachView';
import { cn } from '@/lib/utils';

type TabKey = 'today' | 'free' | 'chat' | 'progress' | 'settings';

const NAV_ITEMS: Array<{ key: TabKey; label: string; icon: typeof Sparkles }> = [
  { key: 'today', label: '今日私教', icon: Sparkles },
  { key: 'free', label: '自由练', icon: Music2 },
  { key: 'chat', label: 'AI 导师', icon: MessageSquare },
  { key: 'progress', label: '档案趋势', icon: BarChart3 },
  { key: 'settings', label: '设置', icon: Settings },
];

export default function App() {
  const [profile, setProfile] = useState<UserProfile>(() => loadProfile());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [plan, setPlan] = useState<LessonPlan>(() => {
    const saved = loadLessonPlan();
    if (saved) return saved;
    const init = generateLocalAdaptivePlan(loadProfile());
    saveLessonPlan(init);
    return init;
  });
  const [records, setRecords] = useState<PracticeRecord[]>(() => loadPracticeRecords());
  const [chatMessages, setChatMessages] = useState<CoachChatMessage[]>(() => loadChatHistory());
  const [customSongs, setCustomSongs] = useState<MelodySong[]>(() => loadCustomSongs());

  const [activeTab, setActiveTab] = useState<TabKey>('today');
  const [activeDrill, setActiveDrill] = useState<LessonPrescription | null>(null);
  const [activeL0, setActiveL0] = useState<L0LessonId | null>(null);
  const [openRangeInFree, setOpenRangeInFree] = useState(false);
  const [pendingChatPrompt, setPendingChatPrompt] = useState<string | undefined>(undefined);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(!loadProfile().onboardingCompleted);

  useEffect(() => {
    saveProfile(profile);
  }, [profile]);

  useEffect(() => {
    pianoSynth.setTimbre(settings.referenceTimbre ?? 'voice_u');
  }, [settings.referenceTimbre]);

  const handleFinishOnboarding = (
    nextProfile: UserProfile,
    nextPlan: LessonPlan,
    startL0Directly = false
  ) => {
    setProfile(nextProfile);
    saveProfile(nextProfile);
    setPlan(nextPlan);
    saveLessonPlan(nextPlan);
    setShowOnboarding(false);
    setActiveTab('today');
    if (startL0Directly) {
      setActiveL0('L0-1');
    }
  };

  const handleCompleteL0Lesson = (lessonId: L0LessonId) => {
    setProfile((prev) => {
      const cur = prev.completedL0 ?? [];
      if (cur.includes(lessonId)) return prev;
      const next = { ...prev, completedL0: [...cur, lessonId] };
      saveProfile(next);
      return next;
    });
  };

  const handleUpdateRange = (range: VocalRange) => {
    const next = { ...profile, vocalRange: range };
    setProfile(next);
    saveProfile(next);
  };

  const handleSaveSettings = (next: AppSettings) => {
    setSettings(next);
    pianoSynth.setTimbre(next.referenceTimbre ?? 'voice_u');
    saveSettings(next);
  };

  const handleChangeTimbre = (timbre: ReferenceTimbre) => {
    handleSaveSettings({ ...settings, referenceTimbre: timbre });
  };

  const handlePlanUpdated = (nextPlan: LessonPlan) => {
    setPlan(nextPlan);
    saveLessonPlan(nextPlan);
  };

  const handlePracticeComplete = (
    report: AcousticReport,
    aiDiagnosis?: string,
    aiNextDrill?: LessonPrescription
  ) => {
    const rec: PracticeRecord = {
      id: report.id,
      report,
      aiDiagnosis,
      aiNextDrill,
    };
    const nextRecords = savePracticeRecord(rec);
    setRecords(nextRecords);

    // Mark matching lesson in today's plan completed with score
    if (report.prescriptionId) {
      const hasMatch = plan.lessons.some((l) => l.id === report.prescriptionId);
      if (hasMatch) {
        const updatedPlan: LessonPlan = {
          ...plan,
          lessons: plan.lessons.map((l) =>
            l.id === report.prescriptionId
              ? { ...l, completed: true, lastScore: report.overallHitRate }
              : l
          ),
        };
        setPlan(updatedPlan);
        saveLessonPlan(updatedPlan);
      }
    }
  };

  const handleUpdateChat = (msgs: CoachChatMessage[]) => {
    setChatMessages(msgs);
    saveChatHistory(msgs);
  };

  const handleSaveCustomSongs = (songs: MelodySong[]) => {
    setCustomSongs(songs);
    saveCustomSongs(songs);
  };

  const handleResetAllData = () => {
    clearAllUserData();
    const freshProfile = loadProfile();
    const freshPlan = generateLocalAdaptivePlan(freshProfile);
    setProfile(freshProfile);
    setPlan(freshPlan);
    saveLessonPlan(freshPlan);
    setRecords([]);
    setChatMessages([]);
    setActiveDrill(null);
    setShowOnboarding(true);
  };

  return (
    <div className="min-h-screen bg-[#0b1020] text-slate-100 flex flex-col">
      {/* Subtle top ambient studio glow */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-64 bg-gradient-to-b from-indigo-950/35 via-emerald-950/10 to-transparent" />

      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0b1020]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4">
          <button
            type="button"
            onClick={() => {
              setActiveDrill(null);
              setActiveL0(null);
              if (!showOnboarding) setActiveTab('today');
            }}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-indigo-500 text-slate-950 shadow-md shadow-emerald-500/20">
              <Mic className="h-4 w-4" />
            </div>
            <div className="text-left">
              <div className="text-sm font-bold leading-none text-white">音准私教</div>
              <div className="text-[10px] text-slate-400 mt-0.5">AI 声乐定制训练</div>
            </div>
          </button>

          {/* Desktop Navigation */}
          {!showOnboarding && !activeDrill && !activeL0 && (
            <nav className="hidden sm:flex items-center gap-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setOpenRangeInFree(false);
                      setActiveTab(item.key);
                    }}
                    className={cn(
                      'flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-all cursor-pointer',
                      active
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto w-full max-w-4xl flex-1 px-4 pt-5 pb-24 sm:pb-10">
        {showOnboarding ? (
          activeTab === 'settings' ? (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setActiveTab('today')}
                className="text-xs text-emerald-300 hover:underline cursor-pointer"
              >
                ← 返回入学声音体检
              </button>
              <SettingsView
                settings={settings}
                onSaveSettings={handleSaveSettings}
                onResetAllData={handleResetAllData}
                onRestartOnboarding={() => setActiveTab('today')}
              />
            </div>
          ) : (
            <OnboardingView
              profile={profile}
              settings={settings}
              onFinishOnboarding={handleFinishOnboarding}
              onOpenSettings={() => setActiveTab('settings')}
            />
          )
        ) : activeL0 ? (
          <L0EnlightenmentView
            initialLessonId={activeL0}
            completedIds={profile.completedL0 ?? []}
            vocalRange={profile.vocalRange}
            echoCancellation={settings.echoCancellation}
            onCompleteLesson={handleCompleteL0Lesson}
            onFinishAllL0={() => {
              setActiveL0(null);
              setActiveTab('today');
            }}
            onBack={() => setActiveL0(null)}
          />
        ) : activeDrill ? (
          <PracticeStudioView
            prescription={activeDrill}
            profile={profile}
            records={records}
            settings={settings}
            customSongs={customSongs}
            onChangeTimbre={handleChangeTimbre}
            onComplete={handlePracticeComplete}
            onLaunchPrescription={(next) => setActiveDrill(next)}
            onAskCoach={(prompt) => {
              setActiveDrill(null);
              setPendingChatPrompt(prompt);
              setActiveTab('chat');
            }}
            onBack={() => setActiveDrill(null)}
          />
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
            >
              {activeTab === 'today' && (
                <TodayCoachView
                  profile={profile}
                  plan={plan}
                  records={records}
                  settings={settings}
                  onStartLesson={(lesson) => setActiveDrill(lesson)}
                  onStartL0={(id) => setActiveL0(id)}
                  onPlanUpdated={handlePlanUpdated}
                  onOpenChat={(prompt) => {
                    if (prompt) setPendingChatPrompt(prompt);
                    setActiveTab('chat');
                  }}
                  onReassessRange={() => {
                    setOpenRangeInFree(true);
                    setActiveTab('free');
                  }}
                  onOpenSettings={() => setActiveTab('settings')}
                />
              )}

              {activeTab === 'free' && (
                <FreePracticeView
                  vocalRange={profile.vocalRange}
                  echoCancellation={settings.echoCancellation}
                  customSongs={customSongs}
                  completedL0={profile.completedL0 ?? []}
                  onSaveCustomSongs={handleSaveCustomSongs}
                  onUpdateRange={handleUpdateRange}
                  onStartDrill={(rx) => setActiveDrill(rx)}
                  onStartL0={(id) => setActiveL0(id)}
                  initialShowRangeFinder={openRangeInFree}
                />
              )}

              {activeTab === 'chat' && (
                <CoachChatView
                  messages={chatMessages}
                  profile={profile}
                  currentPlan={plan}
                  records={records}
                  settings={settings}
                  initialPrompt={pendingChatPrompt}
                  onConsumeInitialPrompt={() => setPendingChatPrompt(undefined)}
                  onUpdateMessages={handleUpdateChat}
                  onApplyPlan={(newPlan) => {
                    handlePlanUpdated(newPlan);
                    setActiveTab('today');
                  }}
                  onLaunchDrill={(drill) => setActiveDrill(drill)}
                />
              )}

              {activeTab === 'progress' && (
                <ProgressView profile={profile} records={records} />
              )}

              {activeTab === 'settings' && (
                <SettingsView
                  settings={settings}
                  onSaveSettings={handleSaveSettings}
                  onResetAllData={handleResetAllData}
                  onRestartOnboarding={() => {
                    setShowOnboarding(true);
                    setActiveTab('today');
                  }}
                />
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      {!showOnboarding && !activeDrill && !activeL0 && (
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-800/90 bg-[#0b1020]/95 backdrop-blur-xl sm:hidden pb-[env(safe-area-inset-bottom)]">
          <div className="grid grid-cols-5 h-16">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setOpenRangeInFree(false);
                    setActiveTab(item.key);
                  }}
                  className={cn(
                    'flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors cursor-pointer',
                    active ? 'text-emerald-400' : 'text-slate-400'
                  )}
                >
                  <Icon className={cn('h-5 w-5', active && 'scale-110 transition-transform')} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
