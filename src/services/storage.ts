import { DEFAULT_VOCAL_RANGE, type VocalRange } from '@/audio/musicTheory';
import type { ReferenceTimbre } from '@/audio/pianoSynth';
import type { AcousticReport } from '@/audio/acousticAnalyzer';
import type { L0LessonId, LessonPrescription, MelodySong } from '@/data/curriculum';
import { normalizeStruggleIds } from '@/data/curriculum';

export interface UserProfile {
  onboardingCompleted: boolean;
  struggles: string[];
  goalNote: string;
  vocalRange: VocalRange;
  baselineReport?: AcousticReport;
  completedL0?: L0LessonId[];
}

export interface LessonPlan {
  id: string;
  createdAt: string;
  source: 'ai' | 'local';
  stageTitle: string;
  coachGreeting: string;
  weeklyFocus: string;
  lessons: LessonPrescription[];
}

export interface PracticeRecord {
  id: string;
  report: AcousticReport;
  aiDiagnosis?: string;
  aiNextDrill?: LessonPrescription;
}

export interface CoachChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  reasoning?: string;
  timestamp: string;
  suggestedPlan?: LessonPlan;
  suggestedDrill?: LessonPrescription;
}

export interface AppSettings {
  apiBaseUrl: string;
  model: string;
  apiKey: string;
  echoCancellation: boolean;
  metronomeEnabled: boolean;
  referenceTimbre: ReferenceTimbre;
}

const KEYS = {
  PROFILE: 'avc_profile_v1',
  PLAN: 'avc_plan_v1',
  RECORDS: 'avc_records_v1',
  CHAT: 'avc_chat_v1',
  SETTINGS: 'avc_settings_v1',
  CUSTOM_SONGS: 'avc_custom_songs_v1',
} as const;

export function getDefaultSettings(): AppSettings {
  const envBase = (import.meta.env.VITE_DEFAULT_API_BASE_URL as string | undefined)?.trim();
  const envModel = (import.meta.env.VITE_DEFAULT_MODEL as string | undefined)?.trim();
  return {
    apiBaseUrl: envBase || 'https://your-llm-endpoint/v1',
    model: envModel || 'Qwen4-35B-A3B',
    apiKey: '',
    echoCancellation: false,
    metronomeEnabled: true,
    referenceTimbre: 'voice_u',
  };
}

export function loadSettings(): AppSettings {
  const defaults = getDefaultSettings();
  try {
    const raw = localStorage.getItem(KEYS.SETTINGS);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...defaults,
      ...parsed,
      apiBaseUrl: parsed.apiBaseUrl?.trim() ? parsed.apiBaseUrl.trim() : defaults.apiBaseUrl,
      model: parsed.model?.trim() ? parsed.model.trim() : defaults.model,
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: AppSettings): void {
  localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
}

export function loadProfile(): UserProfile {
  const fallback: UserProfile = {
    onboardingCompleted: false,
    struggles: [],
    goalNote: '',
    vocalRange: { ...DEFAULT_VOCAL_RANGE },
    completedL0: [],
  };
  try {
    const raw = localStorage.getItem(KEYS.PROFILE);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    return {
      ...fallback,
      ...parsed,
      struggles: normalizeStruggleIds(parsed.struggles ?? []),
      completedL0: Array.isArray(parsed.completedL0) ? parsed.completedL0 : [],
      vocalRange: parsed.vocalRange
        ? { ...DEFAULT_VOCAL_RANGE, ...parsed.vocalRange }
        : fallback.vocalRange,
    };
  } catch {
    return fallback;
  }
}

export function saveProfile(profile: UserProfile): void {
  localStorage.setItem(KEYS.PROFILE, JSON.stringify(profile));
}

export function loadLessonPlan(): LessonPlan | null {
  try {
    const raw = localStorage.getItem(KEYS.PLAN);
    if (!raw) return null;
    return JSON.parse(raw) as LessonPlan;
  } catch {
    return null;
  }
}

export function saveLessonPlan(plan: LessonPlan): void {
  localStorage.setItem(KEYS.PLAN, JSON.stringify(plan));
}

export function loadPracticeRecords(): PracticeRecord[] {
  try {
    const raw = localStorage.getItem(KEYS.RECORDS);
    if (!raw) return [];
    const arr = JSON.parse(raw) as PracticeRecord[];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function savePracticeRecord(record: PracticeRecord): PracticeRecord[] {
  const existing = loadPracticeRecords();
  const idx = existing.findIndex((r) => r.id === record.id);
  const next =
    idx >= 0
      ? existing.map((r, i) => (i === idx ? record : r))
      : [record, ...existing].slice(0, 60);
  localStorage.setItem(KEYS.RECORDS, JSON.stringify(next));
  return next;
}

export function loadChatHistory(): CoachChatMessage[] {
  try {
    const raw = localStorage.getItem(KEYS.CHAT);
    if (!raw) return [];
    const arr = JSON.parse(raw) as CoachChatMessage[];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function saveChatHistory(messages: CoachChatMessage[]): void {
  localStorage.setItem(KEYS.CHAT, JSON.stringify(messages.slice(-40)));
}

export function loadCustomSongs(): MelodySong[] {
  try {
    const raw = localStorage.getItem(KEYS.CUSTOM_SONGS);
    if (!raw) return [];
    const arr = JSON.parse(raw) as MelodySong[];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function saveCustomSongs(songs: MelodySong[]): void {
  localStorage.setItem(KEYS.CUSTOM_SONGS, JSON.stringify(songs.slice(0, 30)));
}

export function clearAllUserData(): void {
  localStorage.removeItem(KEYS.PROFILE);
  localStorage.removeItem(KEYS.PLAN);
  localStorage.removeItem(KEYS.RECORDS);
  localStorage.removeItem(KEYS.CHAT);
}
