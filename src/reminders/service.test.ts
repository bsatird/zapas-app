import { createSettingsRepo } from '../db/settingsRepo';
import { migrate } from '../db/migrations';
import { openNodeDatabase } from '../db/testing/nodeDriver';
import type { Forecast } from '../learning/LearningService';
import type { Reminder } from './plan';
import { createReminders, type NotificationAccess } from './service';

const FORECAST: Forecast = {
  minute: 12 * 60,
  goal: { goal: 10, done: 0, reached: false },
  days: Array.from({ length: 7 }, (_, i) => ({ date: `2026-12-${14 + i}`, reviews: i, continuing: 0, fresh: 0 })),
};

async function setup(access: NotificationAccess = 'granted') {
  const db = openNodeDatabase();
  await migrate(db, '2026-12-14T00:00:00.000Z');
  const settings = createSettingsRepo(db);
  const plans: Reminder[][] = [];
  const env = { access };
  const forecast = jest.fn(async (days: number) => ({ ...FORECAST, days: FORECAST.days.slice(0, days) }));
  const notifier = {
    access: jest.fn(async () => env.access),
    request: jest.fn(async () => env.access),
    replace: jest.fn(async (reminders: readonly Reminder[]) => void plans.push([...reminders])),
  };
  const reports: unknown[] = [];
  const reminders = createReminders({
    notifier,
    settings,
    forecast,
    report: (error) => reports.push(error),
  });
  return { reminders, settings, notifier, forecast, plans, env, reports };
}

test('off by default: every scheduled reminder is cancelled, iOS is not asked', async () => {
  const ctx = await setup();
  await ctx.reminders.sync();
  expect(ctx.plans).toEqual([[]]);
  expect(ctx.notifier.access).not.toHaveBeenCalled();
  expect(ctx.notifier.request).not.toHaveBeenCalled();
});

test('on and allowed: the coming week at the chosen time', async () => {
  const ctx = await setup();
  await ctx.settings.set('reminders', true);
  await ctx.settings.set('reminderTime', 20 * 60 + 30);
  await ctx.reminders.sync();
  expect(ctx.forecast).toHaveBeenCalledWith(7);
  expect(ctx.plans[0]).toHaveLength(7);
  expect(ctx.plans[0][0]).toMatchObject({ date: '2026-12-14', hour: 20, minute: 30 });
});

test('on, but iOS does not allow notifications: nothing is planned, nothing asked', async () => {
  for (const access of ['denied', 'undetermined'] as const) {
    const ctx = await setup(access);
    await ctx.settings.set('reminders', true);
    await ctx.reminders.sync();
    expect(ctx.plans).toEqual([[]]);
    expect(ctx.notifier.request).not.toHaveBeenCalled();
  }
});

test('after a reset the settings are gone, so the reminders are cancelled', async () => {
  const ctx = await setup();
  await ctx.settings.set('reminders', true);
  await ctx.reminders.sync();
  await ctx.settings.set('reminders', false);
  await ctx.reminders.sync();
  expect(ctx.plans.map((p) => p.length)).toEqual([7, 0]);
});

test('calls during a run share one more run, which sees the latest data', async () => {
  const ctx = await setup();
  await ctx.settings.set('reminders', true);
  let release!: () => void;
  ctx.forecast.mockImplementationOnce(
    () => new Promise<Forecast>((resolve) => (release = () => resolve(FORECAST))),
  );
  const first = ctx.reminders.sync();
  await Promise.resolve();
  await new Promise((r) => setImmediate(r));
  const second = ctx.reminders.sync();
  const third = ctx.reminders.sync();
  expect(third).toBe(second);
  await ctx.settings.set('reminderTime', 8 * 60);
  release();
  await Promise.all([first, second, third]);
  expect(ctx.plans).toHaveLength(2);
  expect(ctx.plans[1][0]).toMatchObject({ date: '2026-12-15', hour: 8 }); // 8:00 has passed today
});

test('a failure is reported and the next sync works again', async () => {
  const ctx = await setup();
  await ctx.settings.set('reminders', true);
  ctx.forecast.mockRejectedValueOnce(new Error('disk'));
  await expect(ctx.reminders.sync()).resolves.toBeUndefined();
  expect(ctx.reports).toHaveLength(1);
  await ctx.reminders.sync();
  expect(ctx.plans).toHaveLength(1);
});
