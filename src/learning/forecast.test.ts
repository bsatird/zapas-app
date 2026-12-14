import { createMemoryRepos } from '../db/testing/memoryRepos';
import { createRng } from '../srs/random';
import { simple5 } from '../srs/simple5';
import type { Card } from '../srs/types';
import { forecastDays } from './forecast';
import { createLearningService } from './LearningService';
import { correctAnswer } from './testing/answers';
import { testWords } from './testing/words';
import { zonedCalendar } from './testing/zonedCalendar';

const review = (dueDate: string | null, reviewStep = 1): Card => ({
  status: 'learning',
  dueDate,
  schedulerState: { stage: 5, reviewStep, lapses: 0 },
});
const acquiring: Card = { status: 'learning', dueDate: null, schedulerState: { stage: 2, reviewStep: 0, lapses: 0 } };
const known: Card = { status: 'known', dueDate: null, schedulerState: { stage: 5, reviewStep: 5, lapses: 0 } };

test('reviews pile up day by day, the overdue ones stay', () => {
  const entries = [
    { card: review('2026-12-10'), firstSeenDate: '2026-12-01' }, // overdue
    { card: review('2026-12-14'), firstSeenDate: '2026-12-01' },
    { card: review('2026-12-16'), firstSeenDate: '2026-12-01' },
    { card: review('2027-01-30'), firstSeenDate: '2026-12-01' },
    { card: known, firstSeenDate: '2026-12-01' },
  ];
  const days = forecastDays(entries, simple5, '2026-12-14', 4, { today: 0, perDay: 10 });
  expect(days.map((d) => [d.date, d.reviews])).toEqual([
    ['2026-12-14', 2],
    ['2026-12-15', 2],
    ['2026-12-16', 3],
    ['2026-12-17', 3],
  ]);
});

test('phase A words: started ones every day, new ones within each day’s allowance', () => {
  const entries = [
    { card: acquiring, firstSeenDate: '2026-12-13' },
    ...[1, 2, 3, 4, 5].map(() => ({ card: simple5.init({ now: new Date(), today: '2026-12-14' }), firstSeenDate: null })),
  ];
  const days = forecastDays(entries, simple5, '2026-12-14', 3, { today: 2, perDay: 4 });
  expect(days.map((d) => [d.continuing, d.fresh])).toEqual([
    [1, 2], // today: 2 of the 10 new words are left
    [1, 4],
    [1, 4],
  ]);
  expect(forecastDays(entries, simple5, '2026-12-14', 1, { today: -3, perDay: 4 })[0].fresh).toBe(0);
});

test('the dates run across a month and a year', () => {
  const days = forecastDays([], simple5, '2026-12-30', 3, { today: 0, perDay: 0 });
  expect(days.map((d) => d.date)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
});

describe('LearningService.forecast', () => {
  function setup() {
    const repos = createMemoryRepos(testWords(20));
    const env = { now: new Date('2026-12-14T10:00:00Z') };
    const service = createLearningService({
      ...repos,
      scheduler: simple5,
      calendar: zonedCalendar('Europe/Kyiv'),
      clock: () => env.now,
      rng: createRng(1),
      englishVoiceAvailable: async () => false,
    });
    return { ...repos, env, service };
  }

  test('today’s goal and allowance come from the stored day', async () => {
    const ctx = setup();
    await ctx.settings.set('dailyGoal', 5);
    await ctx.settings.set('newPerDay', 6);
    for (const id of [1, 2, 3, 4, 5, 6, 7]) await ctx.service.startLearning(id);
    const started = await ctx.service.startSession();
    if (!started.ok) throw new Error(started.reason);
    const { session } = started;
    for (let ex = session.current(); ex; ex = session.current()) await session.submit(correctAnswer(ex));
    await session.finish();

    const { goal, days } = await ctx.service.forecast(3);
    expect(goal).toMatchObject({ goal: 5, reached: true });
    // The session took 5 of the 7 words: 1 of today's 6 new is left, 2 words are unseen.
    expect(days[0]).toMatchObject({ date: '2026-12-14', reviews: 0, continuing: 0, fresh: 1 });
    // Every word of the session waits for its first review tomorrow.
    expect(days[1]).toMatchObject({ date: '2026-12-15', reviews: 5, fresh: 2 });
    expect(days[2].reviews).toBe(5);
  });

  test('«now» is read once: the minute belongs to the same instant as today', async () => {
    const ctx = setup();
    ctx.env.now = new Date('2026-12-14T21:59:00Z'); // 23:59 in Kyiv
    const forecast = await ctx.service.forecast(1);
    expect(forecast.days[0].date).toBe('2026-12-14');
    expect(forecast.minute).toBe(23 * 60 + 59);
  });
});
