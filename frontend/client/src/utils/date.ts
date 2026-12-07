/** How dates are shown in tables: "Oct 13, 2026", "2026-10-13", "13/10/2026" or "10/13/2026". */
export type DateFormat = 'medium' | 'iso' | 'dmy' | 'mdy';

export const DATE_FORMAT_LABELS: Record<DateFormat, string> = {
  medium: 'Oct 13, 2026',
  iso: '2026-10-13',
  dmy: '13/10/2026',
  mdy: '10/13/2026',
};

/** ISO timestamp -> "Oct 13, 2026" (or the chosen format), for display. */
export function formatDate(iso: string, format: DateFormat = 'medium'): string {
  if (format === 'medium') {
    return new Date(iso).toLocaleDateString('en-CA', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
  }
  const [year, month, day] = iso.slice(0, 10).split('-');
  if (format === 'iso') return `${year}-${month}-${day}`;
  return format === 'dmy' ? `${day}/${month}/${year}` : `${month}/${day}/${year}`;
}

/** ISO timestamp -> "2026-10-13", for pre-filling a `<input type="date">`. */
export function isoToDateInputValue(iso: string): string {
  return iso.slice(0, 10);
}

/** "2026-10-13" -> full ISO timestamp at UTC midnight, invalid input -> null. */
export function dateInputValueToIso(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  return date.toISOString();
}

/**
 * The latest date a sale or expense can have: a year from today (UTC), as the server checks, so
 * a mistyped year is caught. A year after Feb 29 is Feb 28, as on the server.
 */
export function latestRecordDate(now = new Date()): string {
  const year = now.getUTCFullYear() + 1;
  const month = now.getUTCMonth();
  const date = new Date(Date.UTC(year, month, now.getUTCDate()));
  const fitted = date.getUTCMonth() === month ? date : new Date(Date.UTC(year, month + 1, 0));
  return fitted.toISOString().slice(0, 10);
}

/** What's wrong with a sale or expense date ("YYYY-MM-DD"), or null if it's fine. */
export function recordDateError(value: string, now = new Date()): string | null {
  if (!dateInputValueToIso(value)) return 'Pick a date';
  if (value > latestRecordDate(now)) return 'Pick a date no more than a year from today';
  return null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** True for a real calendar date written "YYYY-MM-DD" ("2026-02-30" is not). */
export function isDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** "2026-10-29" + 3 -> "2026-11-01" (UTC days, so no daylight-saving surprises). */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00.000Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to`: 0 for the same day, negative if `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / DAY_MS,
  );
}

/**
 * The days a server period `[start, end)` covers, both included: ("2026-09-01T00:00:00Z",
 * "2026-12-01T00:00:00Z") -> Sep 1 to Nov 30.
 */
export function daysCovered(start: string, end: string): { from: string; to: string } {
  return { from: start.slice(0, 10), to: addDays(end.slice(0, 10), -1) };
}

/**
 * The two ends of a period, as compactly as the format allows: "Sep 1" and "Nov 30, 2026" within
 * a year (or "Nov 5, 2026" alone for one day); otherwise each date in full.
 */
export function formatDateRange(
  from: string,
  to: string,
  format: DateFormat = 'medium',
): { start: string; end: string } | { day: string } {
  if (from === to) return { day: formatDate(from, format) };
  const end = formatDate(to, format);
  if (format === 'medium' && from.slice(0, 4) === to.slice(0, 4)) {
    const start = new Date(`${from}T00:00:00.000Z`).toLocaleDateString('en-CA', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
    return { start, end };
  }
  return { start: formatDate(from, format), end };
}

/** formatDateRange as one string, "Sep 1 – Nov 30, 2026", for hover text. */
export function formatDateRangeText(
  from: string,
  to: string,
  format: DateFormat = 'medium',
): string {
  const range = formatDateRange(from, to, format);
  return 'day' in range ? range.day : `${range.start} – ${range.end}`;
}

/** The 1st of `date`'s month, moved by `months`: ("2026-10-29", -11) -> "2025-11-01". */
export function startOfMonth(date: string, months = 0): string {
  const [year, month] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + months, 1)).toISOString().slice(0, 10);
}
