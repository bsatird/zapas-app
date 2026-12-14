// What waits for the learner on each of the coming days if the app is not opened in between
// (docs/11-motivation.md). Without the app nothing changes in the data, so the counts are
// exact until the next opening: words falling due pile up, words already due stay due.
import { addDays, type LocalDay } from '../srs/days';
import type { Card, Scheduler } from '../srs/types';

export type ForecastEntry = { card: Card; firstSeenDate: string | null };

export type DayForecast = {
  date: LocalDay;
  reviews: number; // due that day, the overdue ones included
  continuing: number; // started, still in phase A
  fresh: number; // never seen, within that day's allowance of new words
};

export function forecastDays(
  entries: readonly ForecastEntry[],
  scheduler: Scheduler,
  today: LocalDay,
  days: number,
  allowance: { today: number; perDay: number },
): DayForecast[] {
  let continuing = 0;
  let unseen = 0;
  for (const { card, firstSeenDate } of entries) {
    if (scheduler.queue(card, today) !== 'acquisition') continue;
    if (firstSeenDate === null) unseen += 1;
    else continuing += 1;
  }
  return Array.from({ length: days }, (_, offset) => {
    const date = addDays(today, offset);
    let reviews = 0;
    for (const { card } of entries) if (scheduler.queue(card, date) === 'review') reviews += 1;
    const left = offset === 0 ? allowance.today : allowance.perDay;
    return { date, reviews, continuing, fresh: Math.min(unseen, Math.max(0, left)) };
  });
}
