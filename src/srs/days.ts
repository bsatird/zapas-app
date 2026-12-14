// Local calendar days as 'YYYY-MM-DD'. Arithmetic runs in UTC, so daylight saving never
// turns a day into 23 or 25 hours: a day is a calendar day.
export type LocalDay = string;

const DAY_MS = 86_400_000;
const FORMAT = /^(\d{4})-(\d{2})-(\d{2})$/;

function toUtc(day: LocalDay): number {
  const match = FORMAT.exec(day);
  if (!match) throw new Error(`Not a local day: ${day}`);
  const [, y, m, d] = match.map(Number);
  const time = Date.UTC(y, m - 1, d);
  const date = new Date(time);
  if (date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) throw new Error(`Not a local day: ${day}`);
  return time;
}

export function isLocalDay(value: string): boolean {
  try {
    toUtc(value);
    return true;
  } catch {
    return false;
  }
}

export function formatDay(year: number, month: number, day: number): LocalDay {
  const pad = (n: number, width: number) => String(n).padStart(width, '0');
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

export function addDays(day: LocalDay, days: number): LocalDay {
  const date = new Date(toUtc(day) + days * DAY_MS);
  return formatDay(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

export function daysBetween(from: LocalDay, to: LocalDay): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

/** 0 = Monday … 6 = Sunday, whatever the phone's region says. */
export function weekdayOf(day: LocalDay): number {
  return (new Date(toUtc(day)).getUTCDay() + 6) % 7;
}
