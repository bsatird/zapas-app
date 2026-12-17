// The user's data as a whole: read it for a backup, replace it from one, or wipe it. Each runs
// in one transaction, so a failure leaves user.db as it was. The schema and words.db stay.
import { createAchievementsRepo } from './achievementsRepo';
import type { Database, SqlExecutor } from './database';
import { createProgressRepo } from './progressRepo';
import { createSettingsRepo } from './settingsRepo';
import { createStatsRepo } from './statsRepo';
import type { Settings, UserDataRepo } from './types';

const TABLES = ['word_progress', 'daily_activity', 'test_attempts', 'achievements'];

/** Settings that belong to the device (its look and voice), not to progress: a reset keeps them, and so does a
 * backup that does not hold them (a file from before they existed). */
export const KEPT_SETTINGS: readonly (keyof Settings)[] = ['palette', 'speechVoice'];

async function clear(tx: SqlExecutor, keep: readonly string[]) {
  for (const table of TABLES) await tx.run(`DELETE FROM ${table}`);
  await tx.run(`DELETE FROM settings WHERE key NOT IN (${keep.map(() => '?').join(', ')})`, [...keep]);
}

export function createUserDataRepo(db: Database): UserDataRepo {
  let generation = 0;
  return {
    generation: () => generation,

    read: () =>
      db.transaction(async (tx) => {
        const stats = createStatsRepo(tx);
        const attempts = await stats.listTestAttempts(); // newest first
        const { checkCounter: _, ...settings } = await createSettingsRepo(tx).getAll();
        return {
          wordProgress: await createProgressRepo(tx).listAll(),
          dailyActivity: await stats.listDays('0000-01-01', '9999-12-31'),
          testAttempts: attempts.reverse().map(({ id: _id, ...attempt }) => attempt),
          settings,
          achievements: await createAchievementsRepo(tx).list(),
        };
      }),

    replace: (data) => {
      generation += 1;
      return db.transaction(async (tx) => {
        await clear(tx, KEPT_SETTINGS.filter((key) => !(key in data.settings)));
        const progress = createProgressRepo(tx);
        const stats = createStatsRepo(tx);
        const settings = createSettingsRepo(tx);
        for (const row of data.wordProgress) await progress.save(row);
        for (const { date, ...counts } of data.dailyActivity) await stats.addToDay(date, counts);
        for (const attempt of data.testAttempts) await stats.addTestAttempt(attempt);
        for (const key of Object.keys(data.settings) as (keyof typeof data.settings)[]) {
          await settings.set(key, data.settings[key] as Settings[typeof key]);
        }
        const achievements = createAchievementsRepo(tx);
        for (const { id, earnedAt } of data.achievements) await achievements.add([id], earnedAt);
      });
    },

    wipe: () => {
      generation += 1;
      return db.transaction((tx) => clear(tx, KEPT_SETTINGS));
    },
  };
}
