// The backup file: what it looks like and what is accepted back (docs/05-decisions.md). Words
// are not in it, only their ids. A file is taken whole or not at all.
import { ACHIEVEMENT_IDS } from '../achievements/catalog';
import { isAvatar } from '../avatars/catalog';
import { legacyKnownVia } from '../db/knownVia';
import { LEVELS, type EarnedAchievement, type Settings, type UserData, type WordProgress } from '../db/types';
import { isMinuteOfDay, isSpeechRate } from '../db/settingsRepo';
import { AUTO_VOICE } from '../speech/voices';
import { getScheduler } from '../srs/registry';
import { DEFAULT_PALETTE, isPaletteId } from '../theme/paletteIds';

export const FORMAT_VERSION = 1;
export const MAX_NAME_LENGTH = 30;

const APP = 'zapas';
const THEMES: readonly unknown[] = ['system', 'light', 'dark'];
const FILTERS: readonly unknown[] = [...LEVELS, 'all'];

export type BackupMeta = { schemaVersion: number; contentVersion: string; exportedAt: string };
export type Backup = BackupMeta & { data: UserData };
export type BackupError = 'not_backup' | 'newer' | 'invalid';
export type ParsedBackup = { ok: true; backup: Backup } | { ok: false; error: BackupError };

export function serializeBackup(data: UserData, meta: BackupMeta): string {
  return JSON.stringify({ app: APP, formatVersion: FORMAT_VERSION, ...meta, data });
}

export function backupFileName(at: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `zapas-backup-${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}.json`;
}

type Raw = Record<string, unknown>;
type Check = (value: unknown) => boolean;

const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const isText: Check = (v) => typeof v === 'string';
const isBoolean: Check = (v) => typeof v === 'boolean';
const isInt = (min: number, max = Number.MAX_SAFE_INTEGER): Check => (v) =>
  Number.isSafeInteger(v) && (v as number) >= min && (v as number) <= max;
const isTime: Check = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) && !Number.isNaN(Date.parse(v));
const isDay: Check = (v) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const time = Date.parse(`${v}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(v);
};
const orNull = (check: Check): Check => (v) => v === null || check(v);

const PROGRESS: Record<keyof WordProgress, Check> = {
  wordId: isInt(1),
  status: (v) => v === 'learning' || v === 'known',
  dueDate: orNull(isDay),
  scheduler: isText,
  schedulerState: (v) => v !== undefined, // the scheduler judges it below
  correctCount: isInt(0),
  wrongCount: isInt(0),
  firstSeenDate: orNull(isDay),
  lastProgressedDate: orNull(isDay),
  addedAt: isTime,
  knownAt: orNull(isTime),
  // Missing in files from before stage 11c: told from the history below.
  knownVia: (v) => v === undefined || v === null || v === 'learned' || v === 'marked',
  updatedAt: isTime,
};

const DAY = {
  date: isDay,
  wordsProgressed: isInt(0),
  newWordsStarted: isInt(0),
  sessionsCompleted: isInt(0),
  perfectSessions: (v: unknown) => v === undefined || isInt(0)(v), // missing before stage 11c
};

const EARNED = { id: isText, earnedAt: isTime };

const ATTEMPT = {
  levelFilter: (v: unknown) => FILTERS.includes(v),
  score: isInt(0),
  total: isInt(1),
  takenAt: isTime,
};

const SETTINGS: Record<keyof Omit<Settings, 'checkCounter'>, Check> = {
  dailyGoal: isInt(1, 1000),
  newPerDay: isInt(1, 1000),
  userName: (v) => typeof v === 'string' && v.length <= MAX_NAME_LENGTH,
  sounds: isBoolean,
  speech: isBoolean,
  haptics: isBoolean,
  speakTranslation: isBoolean,
  playInSilentMode: isBoolean,
  theme: (v) => THEMES.includes(v),
  // Anything: one this app does not know (a later app, a broken value) becomes the default below.
  palette: () => true,
  // Anything, like the palette. A voice of another device stays: speaking falls back by itself.
  speechVoice: () => true,
  speechRate: () => true,
  reminders: isBoolean,
  reminderTime: isMinuteOfDay,
  // A text here; one this catalog does not know (a later app) is left out below, not refused.
  avatar: (v) => typeof v === 'string' && v.length <= 64,
};

class Invalid extends Error {}

/** Only the known fields, each checked: nothing else from the file reaches the database. */
function pick<T>(value: unknown, fields: Record<string, Check>): T {
  if (!isObject(value)) throw new Invalid();
  return Object.fromEntries(
    Object.entries(fields).map(([key, check]) => {
      if (!check(value[key])) throw new Invalid();
      return [key, value[key]];
    }),
  ) as T;
}

function list<T>(value: unknown, fields: Record<string, Check>, unique?: keyof T): T[] {
  if (!Array.isArray(value)) throw new Invalid();
  const items = value.map((item) => pick<T>(item, fields));
  if (unique && new Set(items.map((item) => item[unique])).size !== items.length) throw new Invalid();
  return items;
}

function canSchedule(row: WordProgress): boolean {
  try {
    return getScheduler(row.scheduler).isValid(row);
  } catch {
    return false;
  }
}

/** An avatar of a later catalog: the default (the letter) applies instead. */
function knownAvatar(settings: UserData['settings']): UserData['settings'] {
  if (settings.avatar === undefined || isAvatar(settings.avatar)) return settings;
  const { avatar: _unknown, ...rest } = settings;
  return rest;
}

/** A palette this app does not know: the default palette applies instead, the file is still taken. */
function knownPalette(settings: UserData['settings']): UserData['settings'] {
  if (!('palette' in settings) || isPaletteId(settings.palette)) return settings;
  return { ...settings, palette: DEFAULT_PALETTE };
}

/** A broken voice or an unknown speed become the defaults, the file is still taken. */
function knownSpeech(settings: UserData['settings']): UserData['settings'] {
  const result = { ...settings };
  const voice: unknown = result.speechVoice;
  if ('speechVoice' in result && !(typeof voice === 'string' && voice.length <= 200)) result.speechVoice = AUTO_VOICE;
  if ('speechRate' in result && !isSpeechRate(result.speechRate)) result.speechRate = 1;
  return result;
}

function readData(value: unknown): UserData {
  if (!isObject(value) || !isObject(value.settings)) throw new Invalid();
  const stored = value.settings;
  const present = Object.fromEntries(Object.entries(SETTINGS).filter(([key]) => key in stored));
  const data: UserData = {
    wordProgress: list<WordProgress>(value.wordProgress, PROGRESS, 'wordId').map((row) =>
      row.knownVia === undefined ? { ...row, knownVia: legacyKnownVia(row) } : row,
    ),
    dailyActivity: list<UserData['dailyActivity'][number]>(value.dailyActivity, DAY, 'date').map((day) => ({
      ...day,
      perfectSessions: day.perfectSessions ?? 0,
    })),
    testAttempts: list<UserData['testAttempts'][number]>(value.testAttempts, ATTEMPT),
    settings: knownSpeech(knownPalette(knownAvatar(pick<UserData['settings']>(stored, present)))),
    // Ids this app does not know (a later catalog) are left out rather than refused.
    achievements:
      value.achievements === undefined
        ? []
        : list<EarnedAchievement>(value.achievements, EARNED, 'id').filter((a) => ACHIEVEMENT_IDS.has(a.id)),
  };
  if (!data.wordProgress.every(canSchedule)) throw new Invalid();
  // A learning word has no way into «Знаю» yet; a known one always has one.
  if (data.wordProgress.some((row) => (row.status === 'known') !== (row.knownVia !== null))) throw new Invalid();
  if (data.dailyActivity.some((day) => day.perfectSessions > day.sessionsCompleted)) throw new Invalid();
  if (data.testAttempts.some((attempt) => attempt.score > attempt.total)) throw new Invalid();
  return data;
}

/** `schemaVersion` is the one of this app: newer data cannot be understood, only refused. */
export function parseBackup(text: string, schemaVersion: number): ParsedBackup {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return { ok: false, error: 'not_backup' };
  }
  if (!isObject(file) || file.app !== APP) return { ok: false, error: 'not_backup' };
  const version = isInt(1);
  if (!version(file.formatVersion) || !version(file.schemaVersion)) return { ok: false, error: 'invalid' };
  if ((file.formatVersion as number) > FORMAT_VERSION || (file.schemaVersion as number) > schemaVersion) {
    return { ok: false, error: 'newer' };
  }
  try {
    const meta = pick<BackupMeta>(file, { schemaVersion: version, contentVersion: isText, exportedAt: isTime });
    return { ok: true, backup: { ...meta, data: readData(file.data) } };
  } catch (error) {
    if (error instanceof Invalid) return { ok: false, error: 'invalid' };
    throw error;
  }
}
