import { addDays, daysBetween, isLocalDay, weekdayOf } from './days';

describe('local day arithmetic', () => {
  it('adds days across month, year and leap boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-01-26', 30)).toBe('2026-02-25');
  });

  it('ignores daylight saving: a day is a calendar day, not 24 hours', () => {
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29');
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30');
    expect(addDays('2026-10-25', 1)).toBe('2026-10-26');
  });

  it('counts days between two days', () => {
    expect(daysBetween('2026-12-13', '2026-12-14')).toBe(1);
    expect(daysBetween('2026-12-14', '2026-12-13')).toBe(-1);
    expect(daysBetween('2026-03-01', '2026-04-01')).toBe(31);
  });

  it('validates the format', () => {
    expect(isLocalDay('2026-12-13')).toBe(true);
    expect(isLocalDay('2026-12-13T00:00')).toBe(false);
    expect(isLocalDay('2026-13-01')).toBe(false);
    expect(() => addDays('13.12.2026', 1)).toThrow();
  });
});

describe('weekdayOf', () => {
  it('counts from Monday = 0 to Sunday = 6', () => {
    expect(weekdayOf('2026-12-14')).toBe(0);
    expect(weekdayOf('2026-12-17')).toBe(3);
    expect(weekdayOf('2026-12-20')).toBe(6);
    expect(weekdayOf('2027-01-01')).toBe(4);
  });
});
