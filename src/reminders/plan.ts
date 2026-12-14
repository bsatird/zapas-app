// Which reminders to schedule (docs/11-motivation.md): one a day for the coming week, each
// with what will wait that day. Nothing today once the daily goal is reached or the time has
// passed. A week without opening the app and it falls silent: no pressing.
import type { Forecast } from '../learning/LearningService';
import type { LocalDay } from '../srs/days';

export const REMINDER_DAYS = 7;

export type ReminderMessage =
  | { kind: 'reviews'; reviews: number }
  | { kind: 'learn'; continuing: number; fresh: number }
  | { kind: 'start'; goal: number };

export type Reminder = { date: LocalDay; hour: number; minute: number; message: ReminderMessage };

/** `time` is minutes after local midnight; «now» is the forecast's own (one clock reading). */
export function planReminders(forecast: Forecast, time: number): Reminder[] {
  const hour = Math.floor(time / 60);
  const minute = time % 60;
  return forecast.days.flatMap((day, offset) => {
    if (offset === 0 && (forecast.goal.reached || time <= forecast.minute)) return [];
    const message: ReminderMessage =
      day.reviews > 0
        ? { kind: 'reviews', reviews: day.reviews }
        : day.continuing + day.fresh > 0
          ? { kind: 'learn', continuing: day.continuing, fresh: day.fresh }
          : { kind: 'start', goal: forecast.goal.goal };
    return [{ date: day.date, hour, minute, message }];
  });
}
