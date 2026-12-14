// A calendar fixed to an IANA time zone, for tests of midnight, DST and time zone changes.
import type { Calendar } from '../calendar';

export function zonedCalendar(timeZone: string): Calendar {
  const format = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const partsOf = (instant: Date) =>
    Object.fromEntries(format.formatToParts(instant).map((p) => [p.type, p.value]));
  return {
    dayOf(instant) {
      const parts = partsOf(instant);
      return `${parts.year}-${parts.month}-${parts.day}`;
    },
    minuteOf(instant) {
      const parts = partsOf(instant);
      return Number(parts.hour) * 60 + Number(parts.minute);
    },
  };
}
