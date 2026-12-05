import { DateRangeText } from '../../components/DateRangeText';
import { SummaryPanel } from '../../components/SummaryPanel';
import { useCurrency } from '../../hooks/useCurrency';
import { usePreferences } from '../../hooks/usePreferences';
import type { DateRange, ExpenseMonthBreakdown } from '../../types';
import { daysBetween, daysCovered, formatDateRangeText, type DateFormat } from '../../utils/date';
import { formatCents } from '../../utils/money';

export interface ExpenseGlancePanelsProps {
  data?: ExpenseMonthBreakdown;
  error?: string;
  loading: boolean;
  reload: () => void;
  /** The period asked for, shown until its figures arrive. */
  period?: DateRange;
  /** Today (UTC, "YYYY-MM-DD"), to tell a period still under way from a finished one. */
  today?: string;
}

/** "the day before" or "the 91 days before": the period the server compared with. */
function earlierPeriod(data: ExpenseMonthBreakdown): string {
  const days = daysBetween(data.previousPeriodStart.slice(0, 10), data.periodStart.slice(0, 10));
  return days === 1 ? 'the day before' : `the ${days} days before`;
}

/**
 * How the period's spending compares with the same number of days just before it. While the
 * period is still under way, only an overshoot gets a percentage: part of a period being under a
 * whole one isn't saving anything yet.
 */
function comparison(
  data: ExpenseMonthBreakdown,
  money: (cents: number) => string,
  today: string | undefined,
): string {
  const earlier = earlierPeriod(data);
  const { totalCents, previousTotalCents } = data;
  const underway = today !== undefined && daysCovered(data.periodStart, data.periodEnd).to >= today;
  if (previousTotalCents === 0) {
    return totalCents === 0 ? 'No expenses in this period' : `None in ${earlier}`;
  }
  if (totalCents === previousTotalCents) return `The same as ${earlier}`;
  const percent = Math.max(
    1,
    Math.round((Math.abs(totalCents - previousTotalCents) / previousTotalCents) * 100),
  );
  if (totalCents > previousTotalCents) {
    return `${underway ? 'Already ' : ''}${percent}% more than ${earlier}`;
  }
  return underway
    ? `${money(previousTotalCents)} in ${earlier}`
    : `${percent}% less than ${earlier}`;
}

/** Hover text naming the period compared with: "Jun 2 – Aug 31, 2026: 300.00 CAD". */
function comparedWith(
  data: ExpenseMonthBreakdown,
  money: (cents: number) => string,
  format: DateFormat,
): string {
  const { from, to } = daysCovered(data.previousPeriodStart, data.periodStart);
  return `Compared with ${formatDateRangeText(from, to, format)}: ${money(data.previousTotalCents)}`;
}

/**
 * The period's spending against the same number of days before it, and its largest expense, as
 * two panels (like Sales Analytics' cards). They share the breakdown request.
 */
export function ExpenseGlancePanels({
  data,
  error,
  loading,
  reload,
  period,
  today,
}: ExpenseGlancePanelsProps) {
  const { formatDate, preferences } = usePreferences();
  const currency = useCurrency();
  const money = (cents: number) => formatCents(cents, currency);
  const covered = data ? daysCovered(data.periodStart, data.periodEnd) : period;
  const timeframe = covered && <DateRangeText {...covered} />;
  const largest = data?.largestExpense;

  const panels = [
    {
      title: 'Spent',
      value: data ? money(data.totalCents) : '',
      detail: data ? comparison(data, money, today) : '',
      hover: data ? comparedWith(data, money, preferences.dateFormat) : '',
    },
    {
      title: 'Largest expense',
      value: largest ? money(largest.totalCents) : '—',
      detail: largest
        ? `${largest.description || 'An expense'} · on ${formatDate(largest.incurredAt)}`
        : 'No expenses in this period',
      hover: undefined,
    },
  ];

  return (
    <>
      {panels.map(({ title, value, detail, hover }) => (
        <SummaryPanel
          key={title}
          title={title}
          timeframe={timeframe}
          busy={loading && Boolean(data)}
        >
          {error ? (
            <div className="banner banner--error" role="alert">
              Couldn't load the spending for this period: {error}{' '}
              <button type="button" className="link-button" onClick={reload}>
                Retry
              </button>
            </div>
          ) : !data ? (
            <p className="empty-state">{loading ? 'Loading…' : 'No data.'}</p>
          ) : (
            <div className="summary-panel__value-block">
              <span className="summary-panel__value">{value}</span>
              <span className="muted summary-panel__value-detail" title={hover ?? detail}>
                {detail}
              </span>
            </div>
          )}
        </SummaryPanel>
      ))}
    </>
  );
}
