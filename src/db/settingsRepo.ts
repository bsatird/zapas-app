import { DEFAULT_AVATAR, isAvatar } from '../avatars/catalog';
import { AUTO_VOICE, SPEECH_RATES } from '../speech/voices';
import { DEFAULT_PALETTE, isPaletteId } from '../theme/paletteIds';
import type { SqlExecutor } from './database';
import type { Settings, SettingsRepo } from './types';

export const DEFAULT_SETTINGS: Settings = {
  dailyGoal: 10,
  newPerDay: 10,
  userName: '',
  sounds: true,
  speech: true,
  haptics: true,
  speakTranslation: false,
  playInSilentMode: false,
  theme: 'system',
  palette: DEFAULT_PALETTE,
  speechVoice: AUTO_VOICE,
  speechRate: 1,
  reminders: false,
  reminderTime: 19 * 60,
  avatar: DEFAULT_AVATAR,
  checkCounter: 0,
};

const THEMES: readonly unknown[] = ['system', 'light', 'dark'];

export const isSpeechRate = (v: unknown): boolean => (SPEECH_RATES as readonly unknown[]).includes(v);

export const isMinuteOfDay = (v: unknown): boolean => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 24 * 60;

const CHECKS: Partial<Record<keyof Settings, (value: unknown) => boolean>> = {
  theme: (v) => THEMES.includes(v),
  palette: isPaletteId, // an unknown one (a later app) is the default
  reminderTime: isMinuteOfDay,
  speechRate: isSpeechRate,
  avatar: isAvatar,
};

function parse<K extends keyof Settings>(key: K, raw: string | undefined): Settings[K] {
  const fallback = DEFAULT_SETTINGS[key];
  if (raw === undefined) return fallback;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return fallback;
  }
  const check = CHECKS[key];
  const valid = check ? check(value) : typeof value === typeof fallback;
  return valid ? (value as Settings[K]) : fallback;
}

export function createSettingsRepo(db: SqlExecutor): SettingsRepo {
  const read = async () => {
    const rows = await db.all<{ key: string; value: string }>('SELECT key, value FROM settings');
    return new Map(rows.map((row) => [row.key, row.value]));
  };

  return {
    async get(key) {
      return parse(key, (await read()).get(key));
    },
    async getAll() {
      const stored = await read();
      const keys = Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[];
      return Object.fromEntries(keys.map((key) => [key, parse(key, stored.get(key))])) as Settings;
    },
    set: (key, value) =>
      db.run(
        `INSERT INTO settings (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        [key, JSON.stringify(value)],
      ),
  };
}
