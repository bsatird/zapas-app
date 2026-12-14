import type { Forecast } from '../learning/LearningService';
import { planReminders } from './plan';

const day = (date: string, reviews = 0, continuing = 0, fresh = 0) => ({ date, reviews, continuing, fresh });

function forecast(reached = false, minute = 19 * 60): Forecast {
  return {
    minute,
    goal: { goal: 10, done: reached ? 10 : 3, reached },
    days: [day('2026-12-14', 4), day('2026-12-15', 0, 2, 10), day('2026-12-16'), day('2026-12-17', 9)],
  };
}

const at19 = 19 * 60;

test('one reminder a day at the chosen time, each telling what waits that day', () => {
  expect(planReminders(forecast(false, at19), at19 + 5)).toEqual([
    { date: '2026-12-14', hour: 19, minute: 5, message: { kind: 'reviews', reviews: 4 } },
    { date: '2026-12-15', hour: 19, minute: 5, message: { kind: 'learn', continuing: 2, fresh: 10 } },
    { date: '2026-12-16', hour: 19, minute: 5, message: { kind: 'start', goal: 10 } },
    { date: '2026-12-17', hour: 19, minute: 5, message: { kind: 'reviews', reviews: 9 } },
  ]);
});

test('nothing today once the daily goal is reached; the coming days stay', () => {
  expect(planReminders(forecast(true, at19), at19 + 5).map((r) => r.date)).toEqual([
    '2026-12-15',
    '2026-12-16',
    '2026-12-17',
  ]);
});

test('nothing today when the time has come or passed', () => {
  expect(planReminders(forecast(false, at19), at19)[0].date).toBe('2026-12-15');
  expect(planReminders(forecast(false, at19), 8 * 60)[0].date).toBe('2026-12-15');
});

test('midnight and the last minute of the day', () => {
  expect(planReminders(forecast(false, 0), 0)[0]).toMatchObject({ date: '2026-12-15', hour: 0, minute: 0 });
  expect(planReminders(forecast(false, 0), 1439)[0]).toMatchObject({ date: '2026-12-14', hour: 23, minute: 59 });
});
