// Keeps the scheduled reminders in step with the data (docs/11-motivation.md). A local
// notification cannot count at the moment it shows, so the whole week is planned again
// whenever something may have changed: start, return to the app, leaving it, the end of a
// session, a setting, import and reset. Without React Native: the notifier is injected.
import type { SettingsRepo } from '../db/types';
import type { Forecast } from '../learning/LearningService';
import { planReminders, REMINDER_DAYS, type Reminder } from './plan';

export type NotificationAccess = 'granted' | 'denied' | 'undetermined';

export type Notifier = {
  access(): Promise<NotificationAccess>;
  request(): Promise<NotificationAccess>; // shows the iOS question only while undetermined
  replace(reminders: readonly Reminder[]): Promise<void>; // cancels every scheduled one first
};

export type RemindersDeps = {
  notifier: Notifier;
  settings: SettingsRepo;
  forecast: (days: number) => Promise<Forecast>;
  report?: (error: unknown) => void;
};

export type Reminders = {
  /** Plans the week again. Never rejects: a failure keeps the previous plan and is reported. */
  sync(): Promise<void>;
};

export function createReminders(deps: RemindersDeps): Reminders {
  const { notifier, settings } = deps;
  const report = deps.report ?? ((error: unknown) => console.warn(error));

  async function run() {
    const [on, time] = await Promise.all([settings.get('reminders'), settings.get('reminderTime')]);
    if (!on || (await notifier.access()) !== 'granted') {
      await notifier.replace([]);
      return;
    }
    const forecast = await deps.forecast(REMINDER_DAYS);
    await notifier.replace(planReminders(forecast, time));
  }

  // One run at a time. Calls made while one runs share a single next run, which reads the data
  // after every change they were made for.
  let tail: Promise<void> = Promise.resolve();
  let waiting: Promise<void> | null = null;

  return {
    sync() {
      if (waiting) return waiting;
      const next = tail.then(async () => {
        waiting = null;
        try {
          await run();
        } catch (error) {
          report(error);
        }
      });
      waiting = next;
      tail = next;
      return next;
    },
  };
}
