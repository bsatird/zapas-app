import { deviceCalendar, momentAt } from './calendar';
import { zonedCalendar } from './testing/zonedCalendar';

describe('calendar', () => {
  it('the device calendar uses local wall-clock date', () => {
    expect(deviceCalendar.dayOf(new Date(2026, 11, 13, 23, 59, 59))).toBe('2026-12-13');
    expect(deviceCalendar.dayOf(new Date(2026, 11, 14, 0, 0, 0))).toBe('2026-12-14');
    expect(deviceCalendar.dayOf(new Date(2026, 0, 5, 7))).toBe('2026-01-05');
  });

  it('a day changes exactly at local midnight', () => {
    const kyiv = zonedCalendar('Europe/Kyiv'); // UTC+2 in winter
    expect(kyiv.dayOf(new Date('2026-12-13T21:59:59Z'))).toBe('2026-12-13');
    expect(kyiv.dayOf(new Date('2026-12-13T22:00:00Z'))).toBe('2026-12-14');
  });

  it('handles the spring daylight saving switch (23-hour day)', () => {
    const kyiv = zonedCalendar('Europe/Kyiv');
    expect(kyiv.dayOf(new Date('2026-03-28T21:59:00Z'))).toBe('2026-03-28');
    expect(kyiv.dayOf(new Date('2026-03-28T22:00:00Z'))).toBe('2026-03-29');
    expect(kyiv.dayOf(new Date('2026-03-29T20:59:00Z'))).toBe('2026-03-29'); // 23:59 UTC+3
    expect(kyiv.dayOf(new Date('2026-03-29T21:00:00Z'))).toBe('2026-03-30');
  });

  it('handles the autumn daylight saving switch (25-hour day)', () => {
    const kyiv = zonedCalendar('Europe/Kyiv');
    expect(kyiv.dayOf(new Date('2026-10-24T21:00:00Z'))).toBe('2026-10-25'); // 00:00 UTC+3
    expect(kyiv.dayOf(new Date('2026-10-25T21:59:00Z'))).toBe('2026-10-25'); // 23:59 UTC+2
    expect(kyiv.dayOf(new Date('2026-10-25T22:00:00Z'))).toBe('2026-10-26');
  });

  it('the same instant is a different day in another time zone', () => {
    const instant = new Date('2026-12-14T03:00:00Z');
    expect(zonedCalendar('Europe/Kyiv').dayOf(instant)).toBe('2026-12-14');
    expect(zonedCalendar('America/New_York').dayOf(instant)).toBe('2026-12-13');
  });

  it('builds a moment from an instant', () => {
    const now = new Date('2026-12-13T22:30:00Z');
    expect(momentAt(zonedCalendar('Europe/Kyiv'), now)).toEqual({ now, today: '2026-12-14' });
  });
});
