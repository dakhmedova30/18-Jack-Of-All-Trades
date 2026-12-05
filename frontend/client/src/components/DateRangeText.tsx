import { usePreferences } from '../hooks/usePreferences';
import type { DateRange } from '../types';
import { formatDateRange } from '../utils/date';

/**
 * A period in the chosen date format, "Sep 1 – Nov 30, 2026", which screen readers hear as
 * "Sep 1 to Nov 30, 2026".
 */
export function DateRangeText({ from, to }: DateRange) {
  const { preferences } = usePreferences();
  const range = formatDateRange(from, to, preferences.dateFormat);
  if ('day' in range) return <>{range.day}</>;
  return (
    <>
      {range.start}
      <span aria-hidden="true"> – </span>
      <span className="visually-hidden"> to </span>
      {range.end}
    </>
  );
}
