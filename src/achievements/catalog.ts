// The achievements (docs/11-motivation.md): 25, each from data the app already keeps. Records are
// the best ever (the longest streak, any test), so nothing earned can be lost. Words count only
// when learned in the app, never when marked «Знаю» by hand. Names and conditions — uk.ts.
import { LEVELS, type Level } from '../db/types';

export type AchievementGroup = 'words' | 'streak' | 'sessions' | 'perfect' | 'tests' | 'levels';

export type Metric =
  | 'learned' // words in «Знаю» learned in the app
  | 'bestStreak' // the longest run of days with a session
  | 'sessions'
  | 'perfectSessions' // ≥ 5 answers, no mistake
  | 'tests'
  | 'tests90' // ≥ 10 questions, ≥ 90 %
  | 'tests100' // ≥ 10 questions, all right
  | { level: Level }; // learned in the app, share of the level in today's base

export type Achievement = {
  id: string;
  group: AchievementGroup;
  metric: Metric;
  target: number; // for a level: the share in percent
};

const counts = (group: AchievementGroup, metric: Metric, prefix: string, targets: readonly number[]) =>
  targets.map((target): Achievement => ({ id: `${prefix}_${target}`, group, metric, target }));

export const LEVEL_SHARE = 50;

export const ACHIEVEMENTS: readonly Achievement[] = [
  ...counts('words', 'learned', 'known', [1, 10, 50, 100, 250, 500, 1000]),
  ...counts('streak', 'bestStreak', 'streak', [3, 7, 14, 30, 100]),
  ...counts('sessions', 'sessions', 'sessions', [1, 10, 50]),
  ...counts('perfect', 'perfectSessions', 'perfect', [1, 10]),
  { id: 'test_1', group: 'tests', metric: 'tests', target: 1 },
  { id: 'test_90', group: 'tests', metric: 'tests90', target: 1 },
  { id: 'test_100', group: 'tests', metric: 'tests100', target: 1 },
  ...LEVELS.map((level): Achievement => ({ id: `level_${level}`, group: 'levels', metric: { level }, target: LEVEL_SHARE })),
];

export const ACHIEVEMENT_IDS: ReadonlySet<string> = new Set(ACHIEVEMENTS.map((a) => a.id));

export const GROUPS: readonly AchievementGroup[] = ['words', 'streak', 'sessions', 'perfect', 'tests', 'levels'];
