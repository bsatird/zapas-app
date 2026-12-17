// State and actions of the profile tab, without React Native: settings, backup and reset.
// The screen only asks the questions; what happens after each answer is decided here.
import { createStore } from 'zustand/vanilla';

import { backupFileName, MAX_NAME_LENGTH, parseBackup, serializeBackup, type BackupError } from '../backup/format';
import type { Settings, SettingsRepo, UserData, UserDataRepo } from '../db/types';
import type { Vocabulary } from '../db/vocabulary';
import { avatarOf, type Avatar } from '../avatars/catalog';
import type { NotificationAccess } from '../reminders/service';

export const DAILY_OPTIONS = [5, 10, 15, 20, 30] as const;
export const THEME_OPTIONS: readonly Settings['theme'][] = ['system', 'light', 'dark'];

export type BackupFiles = {
  share(name: string, text: string): Promise<void>;
  pick(): Promise<string | null>; // null: the user closed the picker
};

export type DataCounts = { learning: number; known: number; tests: number };
export type ImportAnswer = 'replace' | 'backup' | 'cancel'; // backup: save the current data first
export type AskImport = (file: DataCounts, current: DataCounts, savedAt: Date) => Promise<ImportAnswer>;
export type AskReset = (step: 1 | 2) => Promise<boolean>;

export type Notice = 'imported' | 'wiped' | 'save_failed' | 'export_failed' | 'import_failed' | 'reset_failed' | BackupError;

export type ProfileDeps = {
  settings: SettingsRepo;
  userData: UserDataRepo;
  vocabulary: Vocabulary;
  files: BackupFiles;
  schemaVersion: number;
  contentVersion: string;
  now: () => Date;
  ukrainianVoice: () => Promise<boolean>;
  applyAudioMode: (playsInSilentMode: boolean) => void;
  applyTheme: (choice: Settings['theme']) => void;
  applyPalette: (id: Settings['palette']) => void;
  applySpeech: (settings: Settings) => void;
  onDataChanged: (what: 'imported' | 'wiped') => Promise<void>; // the rest of the app re-reads
  notifications: { access(): Promise<NotificationAccess>; request(): Promise<NotificationAccess> };
  onRemindersChanged: () => Promise<void>; // plan the reminders again
  earnedAchievements: () => Promise<string[]>; // ids: they open avatar icons
};

// Settings the reminders are made of: a change plans them again.
const REMINDER_KEYS: readonly (keyof Settings)[] = ['reminders', 'reminderTime', 'dailyGoal', 'newPerDay'];

export type ProfileState = {
  status: 'loading' | 'error' | 'ready';
  settings: Settings | null;
  known: number;
  hasUkrainianVoice: boolean;
  busy: boolean; // export, import or reset is under way
  notice: Notice | null;
  notificationAccess: NotificationAccess;
  earned: string[]; // achievement ids


  load(): Promise<void>;
  set<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void>;
  setName(name: string): Promise<boolean>; // false: not saved
  exportData(): Promise<void>;
  importData(ask: AskImport): Promise<void>;
  reset(ask: AskReset): Promise<void>;
  setReminders(on: boolean): Promise<void>;
  checkNotifications(): Promise<void>; // the permission may have changed in iOS Settings
};

/** The switch never claims reminders iOS will not show. */
export const remindersOn = (state: ProfileState): boolean =>
  !!state.settings?.reminders && state.notificationAccess === 'granted';

/** The chosen avatar as it may be shown: a locked icon (an older file, a reset) is the letter. */
export const shownAvatar = (state: ProfileState): Avatar =>
  avatarOf(state.settings?.avatar ?? '', new Set(state.earned));

/** Why the reminders cannot come, with the way to iOS Settings. */
export const remindersBlocked = (state: ProfileState): boolean =>
  state.notificationAccess === 'denied' && !!state.settings?.reminders;

const counts = (data: UserData): DataCounts => ({
  learning: data.wordProgress.filter((row) => row.status === 'learning').length,
  known: data.wordProgress.filter((row) => row.status === 'known').length,
  tests: data.testAttempts.length,
});

export function createProfileModel(deps: ProfileDeps) {
  const { settings, userData, vocabulary, files } = deps;

  return createStore<ProfileState>()((set, get) => {
    const access = () =>
      deps.notifications.access().catch((error: unknown): NotificationAccess => {
        console.warn(error);
        return 'undetermined';
      });

    async function read() {
      const [stored, words, hasUkrainianVoice, notificationAccess, earned] = await Promise.all([
        settings.getAll(),
        vocabulary.counts(),
        deps.ukrainianVoice().catch(() => false),
        access(),
        deps.earnedAchievements(),
      ]);
      set({ status: 'ready', settings: stored, known: words.known, hasUkrainianVoice, notificationAccess, earned });
    }

    const replan = () => deps.onRemindersChanged().catch((error: unknown) => console.warn(error));

    // One export, import or reset at a time, its failure named.
    async function work(failure: Notice, task: () => Promise<void>) {
      if (get().busy) return;
      set({ busy: true, notice: null });
      try {
        await task();
      } catch (error) {
        console.error(error);
        set({ notice: failure });
      } finally {
        set({ busy: false });
      }
    }

    async function share() {
      const at = deps.now();
      const text = serializeBackup(await userData.read(), {
        schemaVersion: deps.schemaVersion,
        contentVersion: deps.contentVersion,
        exportedAt: at.toISOString(),
      });
      await files.share(backupFileName(at), text);
    }

    // The stored data is already new: a failure from here on is only in showing it. The rest of
    // the app (words, reminders, achievements) follows the new data even if this screen fails.
    async function changed(notice: 'imported' | 'wiped') {
      try {
        deps.applyAudioMode(await settings.get('playInSilentMode'));
        deps.applyTheme(await settings.get('theme'));
        deps.applyPalette(await settings.get('palette'));
        deps.applySpeech(await settings.getAll());
        await read();
      } catch (error) {
        console.error(error);
        set({ status: 'error' });
      }
      try {
        await deps.onDataChanged(notice);
      } catch (error) {
        console.error(error);
        set({ status: 'error' });
      }
      set({ notice });
    }

    return {
      status: 'loading',
      settings: null,
      known: 0,
      hasUkrainianVoice: false,
      busy: false,
      notice: null,
      notificationAccess: 'undetermined',
      earned: [],

      async load() {
        try {
          await read();
        } catch (error) {
          console.error(error);
          set({ status: 'error' });
        }
      },

      async set(key, value) {
        try {
          await settings.set(key, value);
        } catch (error) {
          console.error(error);
          set({ notice: 'save_failed' });
          return;
        }
        set((state) => ({ settings: state.settings && { ...state.settings, [key]: value }, notice: null }));
        if (key === 'playInSilentMode') deps.applyAudioMode(value as boolean);
        if (key === 'theme') deps.applyTheme(value as Settings['theme']);
        if (key === 'palette') deps.applyPalette(value as Settings['palette']);
        if (key === 'speechRate') deps.applySpeech(get().settings!);
        if (REMINDER_KEYS.includes(key)) await replan();
      },

      async setReminders(on) {
        if (!on) {
          await get().set('reminders', false);
          return;
        }
        // iOS asks only here, when the learner wants reminders, and only once.
        let notificationAccess: NotificationAccess;
        try {
          notificationAccess = await deps.notifications.request();
        } catch (error) {
          console.error(error);
          set({ notice: 'save_failed' });
          return;
        }
        set({ notificationAccess });
        // The wish is kept even when iOS says no: the switch still shows off (`remindersOn`),
        // the way to Settings is shown, and once allowed there reminders start by themselves.
        await get().set('reminders', true);
      },

      async checkNotifications() {
        const notificationAccess = await access();
        if (notificationAccess === get().notificationAccess) return;
        set({ notificationAccess });
        await replan();
      },

      async setName(name) {
        await get().set('userName', name.trim().slice(0, MAX_NAME_LENGTH));
        return get().notice !== 'save_failed';
      },

      exportData: () => work('export_failed', share),

      importData: (ask) =>
        work('import_failed', async () => {
          const text = await files.pick();
          if (text === null) return;
          const parsed = parseBackup(text, deps.schemaVersion);
          if (!parsed.ok) {
            set({ notice: parsed.error });
            return;
          }
          const { data, exportedAt } = parsed.backup;
          let answer: ImportAnswer;
          do {
            answer = await ask(counts(data), counts(await userData.read()), new Date(exportedAt));
            if (answer === 'backup') await share();
          } while (answer === 'backup');
          if (answer === 'cancel') return;
          await userData.replace(data);
          await changed('imported');
        }),

      reset: (ask) =>
        work('reset_failed', async () => {
          if (!(await ask(1)) || !(await ask(2))) return;
          await userData.wipe();
          await changed('wiped');
        }),
    };
  });
}

export type ProfileModel = ReturnType<typeof createProfileModel>;
