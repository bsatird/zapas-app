// Daily goal and streak (docs/03-learning.md, "Щоденна ціль і серія").
import { addDays, weekdayOf } from '../srs/days';
import type { LocalDay } from '../srs/types';

export type GoalProgress = { goal: number; done: number; reached: boolean };

export function goalProgress(done: number, goal: number): GoalProgress {
  return { goal, done, reached: done >= goal };
}

// A day after today (the time zone moved back) counts as today.
const upToToday = (completedDays: readonly LocalDay[], today: LocalDay) =>
  new Set(completedDays.map((d) => (d > today ? today : d)));

// Days with a completed session, in any order. Until today's session the streak runs to
// yesterday.
export function computeStreak(completedDays: readonly LocalDay[], today: LocalDay): number {
  const days = upToToday(completedDays, today);
  let cursor = days.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (days.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export type WeekDay = { date: LocalDay; done: boolean; when: 'past' | 'today' | 'future' };

/** Monday to Sunday of today's week. */
export function weekOf(completedDays: readonly LocalDay[], today: LocalDay): WeekDay[] {
  const days = upToToday(completedDays, today);
  const monday = addDays(today, -weekdayOf(today));
  return Array.from({ length: 7 }, (_, offset) => {
    const date = addDays(monday, offset);
    const when = date < today ? 'past' : date > today ? 'future' : 'today';
    return { date, done: days.has(date), when };
  });
}
