// Achievements once earned (docs/11-motivation.md). They are computed from the history, but kept
// here so that one never goes away: a word sent back to the dictionary takes nothing back.
import type { SqlExecutor } from './database';
import type { AchievementsRepo, EarnedAchievement } from './types';

export function createAchievementsRepo(db: SqlExecutor): AchievementsRepo {
  return {
    list: () =>
      db.all<EarnedAchievement>('SELECT id, earned_at AS earnedAt FROM achievements ORDER BY earned_at, id'),
    async add(ids, earnedAt) {
      for (const id of ids) {
        await db.run('INSERT OR IGNORE INTO achievements (id, earned_at) VALUES (?, ?)', [id, earnedAt]);
      }
    },
  };
}
