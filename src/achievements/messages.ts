// The one message for any number of new achievements (docs/11-motivation.md): never one each.
import { uk } from '../i18n/uk';
import type { Achievement } from './catalog';

export type AchievementMessage = { key: number; title: string; body: string };

export const achievementNames = (earned: readonly Achievement[]) => earned.map((a) => uk.achievements.names[a.id]);

/** `already`: progress made before achievements existed, or restored from a file. */
export function messageOf(earned: readonly Achievement[], already: boolean, key: number): AchievementMessage | null {
  if (earned.length === 0) return null;
  const text = uk.achievements;
  if (already) return { key, title: text.already(earned.length), body: text.seeAll };
  const title = earned.length === 1 ? text.newOne : text.newMany(earned.length);
  return { key, title, body: achievementNames(earned).join(', ') };
}
