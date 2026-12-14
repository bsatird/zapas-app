// How far each achievement is, from facts of the history. Pure: the facts are gathered in facts.ts.
import { daysBetween, type LocalDay } from '../srs/days';
import type { Level } from '../db/types';
import { ACHIEVEMENTS, LEVEL_SHARE, type Achievement } from './catalog';

export type Facts = {
  learned: number; // in «Знаю» through the app, words of today's base only
  learnedByLevel: Record<Level, number>;
  levelSizes: Record<Level, number>;
  bestStreak: number;
  sessions: number;
  perfectSessions: number;
  tests: number; // finished attempts
  tests90: number; // of ≥ 10 questions with ≥ 90 % right
  tests100: number; // of ≥ 10 questions, all right
};

export type AchievementProgress = { achievement: Achievement; current: number; target: number; reached: boolean };

/** Words a level needs for its share; a level without words can never be reached. */
export function levelTarget(size: number): number {
  return size === 0 ? Number.POSITIVE_INFINITY : Math.ceil((size * LEVEL_SHARE) / 100);
}

export function evaluate(facts: Facts): AchievementProgress[] {
  return ACHIEVEMENTS.map((achievement) => {
    const { metric } = achievement;
    const [current, target] =
      typeof metric === 'object'
        ? [facts.learnedByLevel[metric.level], levelTarget(facts.levelSizes[metric.level])]
        : [facts[metric], achievement.target];
    return { achievement, current, target, reached: current >= target };
  });
}

/** The longest run of consecutive days, in any order, repeats allowed. */
export function longestRun(days: readonly LocalDay[]): number {
  const sorted = [...new Set(days)].sort();
  let best = 0;
  let run = 0;
  sorted.forEach((day, i) => {
    run = i > 0 && daysBetween(sorted[i - 1], day) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}
