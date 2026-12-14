// Which local calendar day an instant falls on. The device calendar follows the phone's
// time zone at the moment of the call, so a time zone change moves "today" with it.
import { formatDay } from '../srs/days';
import type { LocalDay, Moment } from '../srs/types';

// `minuteOf`: minutes after local midnight, in the same zone as `dayOf`.
export type Calendar = { dayOf(instant: Date): LocalDay; minuteOf(instant: Date): number };

export const deviceCalendar: Calendar = {
  dayOf: (d) => formatDay(d.getFullYear(), d.getMonth() + 1, d.getDate()),
  minuteOf: (d) => d.getHours() * 60 + d.getMinutes(),
};

export function momentAt(calendar: Calendar, now: Date): Moment {
  return { now, today: calendar.dayOf(now) };
}
