// Achievements as the app sees them: what is earned, what is new since the last look, how far the
// rest are (docs/11-motivation.md). Once earned an achievement is stored and stays, even if the
// facts go back (a word returned to the dictionary). Without React Native.
import type { AchievementsRepo } from '../db/types';
import type { Achievement } from './catalog';
import { evaluate, type AchievementProgress, type Facts } from './evaluate';

export type AchievementView = AchievementProgress & { earned: boolean };

export type AchievementsDeps = {
  facts: () => Promise<Facts>;
  repo: AchievementsRepo;
  clock: () => Date;
  // `UserDataRepo.generation`: a sync that read the facts before an import or reset stores nothing.
  generation: () => number;
};

export type Achievements = {
  /** Stores what the history has reached and returns the newly earned, in catalog order. */
  sync(): Promise<Achievement[]>;
  overview(): Promise<AchievementView[]>;
};

export function createAchievements({ facts, repo, clock, generation }: AchievementsDeps): Achievements {
  // One at a time: two syncs at once would both see an achievement as new.
  let tail: Promise<unknown> = Promise.resolve();
  const serial = <T>(task: () => Promise<T>): Promise<T> => {
    const next = tail.then(task, task);
    tail = next.catch(() => undefined);
    return next;
  };

  return {
    sync: () =>
      serial(async () => {
        const before = generation();
        const [current, stored] = await Promise.all([facts(), repo.list()]);
        const earned = new Set(stored.map((a) => a.id));
        const fresh = evaluate(current).filter((p) => p.reached && !earned.has(p.achievement.id)).map((p) => p.achievement);
        // The data was replaced meanwhile: these facts are gone, the sync after it counts anew.
        if (generation() !== before) return [];
        // No await between the check and the insert: it is queued before any later wipe.
        if (fresh.length > 0) await repo.add(fresh.map((a) => a.id), clock().toISOString());
        return fresh;
      }),

    overview: () =>
      serial(async () => {
        const [current, stored] = await Promise.all([facts(), repo.list()]);
        const earned = new Set(stored.map((a) => a.id));
        return evaluate(current).map((p) => ({ ...p, earned: earned.has(p.achievement.id) || p.reached }));
      }),
  };
}

