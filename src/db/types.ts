// Domain types and repository contracts. Learning logic and screens depend on this file only.
import type { PaletteId } from '../theme/paletteIds';

export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'] as const;
export type Level = (typeof LEVELS)[number];
export type LevelFilter = Level | 'all';

export type PartOfSpeech =
  | 'noun'
  | 'verb'
  | 'adjective'
  | 'adverb'
  | 'pronoun'
  | 'preposition'
  | 'conjunction'
  | 'determiner'
  | 'numeral'
  | 'interjection';

// The style of the main translation, shown as a badge: «розм.», «груб.»… (docs/04-word-db.md).
export const REGISTERS = ['none', 'colloq', 'vulgar', 'rude', 'offensive'] as const;
export type Register = (typeof REGISTERS)[number];

export type Word = {
  id: number;
  word: string;
  ipa: string;
  pos: PartOfSpeech;
  level: Level;
  translation: string;
  translationAlt: string | null;
  register: Register; // the style of `translation`
  altRegister: Register; // the strongest style mark among `translationAlt` (stage 10b)
  exampleEn: string;
  exampleUk: string;
  freqRank: number;
};

export type WordFilter = { level?: Level; pos?: PartOfSpeech };

export type ContentMeta = { contentVersion: string; builtAt: string; sourceAttribution: string };

// A word without a stored row is `new`.
export type StoredStatus = 'learning' | 'known';
export type WordStatus = 'new' | StoredStatus;

// How a word got into «Знаю»: through every stage and review of the app, or by hand (a swipe,
// «Позначити як Знаю» after a test). Only `learned` counts for achievements; null while learning.
export type KnownVia = 'learned' | 'marked';

export type WordProgress = {
  wordId: number;
  status: StoredStatus;
  dueDate: string | null; // local calendar day, YYYY-MM-DD
  scheduler: string;
  schedulerState: unknown; // owned by the scheduler; stored as JSON and never interpreted here
  correctCount: number;
  wrongCount: number;
  firstSeenDate: string | null;
  lastProgressedDate: string | null;
  addedAt: string;
  knownAt: string | null;
  knownVia: KnownVia | null;
  updatedAt: string;
};

export type DailyActivity = {
  date: string;
  wordsProgressed: number;
  newWordsStarted: number;
  sessionsCompleted: number;
  perfectSessions: number; // completed with at least 5 answers and no mistake
};

export type ActivityDelta = Partial<Omit<DailyActivity, 'date'>>;

export type NewTestAttempt = {
  levelFilter: LevelFilter;
  score: number;
  total: number;
  takenAt: string;
};
export type TestAttempt = NewTestAttempt & { id: number };

export type Settings = {
  dailyGoal: number;
  newPerDay: number;
  userName: string;
  sounds: boolean;
  speech: boolean;
  haptics: boolean;
  speakTranslation: boolean;
  playInSilentMode: boolean;
  theme: 'system' | 'light' | 'dark';
  palette: PaletteId; // src/theme/paletteIds.ts; kept by «Скинути прогрес»
  speechVoice: string; // a voice identifier or 'auto' (src/speech); kept by «Скинути прогрес»
  speechRate: number; // one of SPEECH_RATES
  reminders: boolean; // the user's wish; shown as on only while iOS allows notifications
  reminderTime: number; // minutes after local midnight
  avatar: string; // "<icon>.<colour>" from src/avatars/catalog.ts
  checkCounter: number; // temporary: the stage 3 check on the profile tab
};

// Everything in user.db that belongs to the user: what a backup holds and a reset removes.
export type UserData = {
  wordProgress: WordProgress[];
  dailyActivity: DailyActivity[];
  testAttempts: NewTestAttempt[]; // oldest first
  settings: Partial<Omit<Settings, 'checkCounter'>>;
  achievements: EarnedAchievement[];
};

export type EarnedAchievement = { id: string; earnedAt: string };

export type AchievementsRepo = {
  list(): Promise<EarnedAchievement[]>; // oldest first
  add(ids: readonly string[], earnedAt: string): Promise<void>; // the earned stay as they were
};

export type UserDataRepo = {
  read(): Promise<UserData>;
  replace(data: UserData): Promise<void>; // all or nothing
  wipe(): Promise<void>;
  // Goes up the moment a replace or wipe is asked for: work that read the data before it can
  // tell that what it read is gone (the database runs one operation at a time, in order).
  generation(): number;
};

export type ContentRepo = {
  getByIds(ids: readonly number[]): Promise<Word[]>;
  list(filter?: WordFilter): Promise<Word[]>; // most frequent first
  countByLevel(): Promise<Record<Level, number>>;
  getMeta(): Promise<ContentMeta>;
};

export type ProgressRepo = {
  get(wordId: number): Promise<WordProgress | null>;
  listAll(): Promise<WordProgress[]>;
  listByStatus(status: StoredStatus): Promise<WordProgress[]>;
  save(progress: WordProgress): Promise<void>;
  remove(wordId: number): Promise<void>; // back to the dictionary
};

export type StatsRepo = {
  getDay(date: string): Promise<DailyActivity>;
  listDays(from: string, to: string): Promise<DailyActivity[]>; // only days with activity
  addToDay(date: string, delta: ActivityDelta): Promise<void>;
  addTestAttempt(attempt: NewTestAttempt): Promise<TestAttempt>;
  listTestAttempts(levelFilter?: LevelFilter): Promise<TestAttempt[]>; // newest first
};

export type SettingsRepo = {
  get<K extends keyof Settings>(key: K): Promise<Settings[K]>;
  getAll(): Promise<Settings>;
  set<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void>;
};
