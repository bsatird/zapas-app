import { computeStreak, goalProgress, weekOf } from './progress';

const TODAY = '2026-12-13';

describe('computeStreak', () => {
  it('is 0 with no completed sessions (first day)', () => {
    expect(computeStreak([], TODAY)).toBe(0);
  });

  it('counts consecutive days ending today', () => {
    expect(computeStreak(['2026-12-11', '2026-12-12', '2026-12-13'], TODAY)).toBe(3);
  });

  it('keeps yesterday’s streak until today ends', () => {
    expect(computeStreak(['2026-12-11', '2026-12-12'], TODAY)).toBe(2);
  });

  it('a missed day resets to 0', () => {
    expect(computeStreak(['2026-12-10', '2026-12-11'], TODAY)).toBe(0);
    expect(computeStreak(['2026-12-09', '2026-12-10', '2026-12-12', '2026-12-13'], TODAY)).toBe(2);
  });

  it('crosses month and year boundaries', () => {
    expect(computeStreak(['2026-12-30', '2026-12-31', '2027-01-01'], '2027-01-01')).toBe(3);
  });

  it('counts a day once whatever the order or repeats', () => {
    expect(computeStreak(['2026-12-13', '2026-12-12', '2026-12-13'], TODAY)).toBe(2);
  });

  it('treats a day "in the future" (time zone moved back) as today', () => {
    expect(computeStreak(['2026-12-14'], TODAY)).toBe(1);
    expect(computeStreak(['2026-12-12', '2026-12-14'], TODAY)).toBe(2);
    expect(computeStreak(['2026-12-12', '2026-12-13', '2026-12-14'], TODAY)).toBe(2);
  });
});

describe('goalProgress', () => {
  it('reports progress toward the daily goal', () => {
    expect(goalProgress(0, 10)).toEqual({ goal: 10, done: 0, reached: false });
    expect(goalProgress(10, 10)).toEqual({ goal: 10, done: 10, reached: true });
    expect(goalProgress(12, 10)).toEqual({ goal: 10, done: 12, reached: true });
  });
});

describe('weekOf', () => {
  const dates = (today: string) => weekOf([], today).map((day) => day.date);
  const done = (completed: string[], today: string) =>
    weekOf(completed, today).filter((day) => day.done).map((day) => day.date);

  it('is Monday to Sunday of the week that holds today', () => {
    const week = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'];
    expect(dates('2026-12-14')).toEqual(week); // Monday
    expect(dates('2026-12-20')).toEqual(week); // Sunday
  });

  it('crosses month, year and daylight saving boundaries', () => {
    expect(dates('2027-01-01')).toEqual(
      ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'],
    );
    expect(dates('2026-03-29')).toEqual(
      ['2026-03-23', '2026-03-24', '2026-03-25', '2026-03-26', '2026-03-27', '2026-03-28', '2026-03-29'],
    );
  });

  it('marks each day as past, today or future', () => {
    expect(weekOf([], '2026-12-16').map((day) => day.when)).toEqual(
      ['past', 'past', 'today', 'future', 'future', 'future', 'future'],
    );
  });

  it('marks only the days of this week with a completed session', () => {
    expect(done(['2026-12-13', '2026-12-14', '2026-12-16'], '2026-12-16')).toEqual(['2026-12-14', '2026-12-16']);
  });

  it('counts a day "in the future" (time zone moved back) as today, like the streak', () => {
    expect(done(['2026-12-17'], '2026-12-16')).toEqual(['2026-12-16']);
    // Also when the stored day already belongs to the next week.
    expect(done(['2026-12-21'], '2026-12-20')).toEqual(['2026-12-20']);
  });
});
