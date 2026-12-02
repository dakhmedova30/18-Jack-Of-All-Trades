import { DateRangeText } from '../../components/DateRangeText';
import type { DateRange, ExpenseMonthBreakdown } from '../../types';
import { useCurrency } from '../../hooks/useCurrency';
import { daysCovered } from '../../utils/date';
import { formatCents } from '../../utils/money';
import { SummaryPanel } from '../../components/SummaryPanel';

export interface TopRestockPanelProps {
  data?: ExpenseMonthBreakdown;
  error?: string;
  loading: boolean;
  reload: () => void;
  /** The period asked for, shown until its figures arrive. */
  period?: DateRange;
}

/**
 * The 5 items with the most restock spending in the period. Shares the breakdown request with
 * "Where the money goes", so the two always agree.
 */
export function TopRestockPanel({ data, error, loading, reload, period }: TopRestockPanelProps) {
  const currency = useCurrency();
  const covered = data ? daysCovered(data.periodStart, data.periodEnd) : period;

  return (
    <SummaryPanel
      title="Top restock spending"
      timeframe={covered && <DateRangeText {...covered} />}
      busy={loading && Boolean(data)}
    >
      {error ? (
        <div className="banner banner--error" role="alert">
          Couldn't load restock spending: {error}{' '}
          <button type="button" className="link-button" onClick={reload}>
            Retry
          </button>
        </div>
      ) : !data ? (
        <p className="empty-state">{loading ? 'Loading…' : 'No data.'}</p>
      ) : data.topRestockItems.length === 0 ? (
        <p className="empty-state">No restocks in this period.</p>
      ) : (
        <ol className="summary-panel__list best-sellers">
          {data.topRestockItems.map((item, index) => (
            <li key={item.id} className="summary-panel__row">
              <span className="summary-panel__name">
                <span className="best-sellers__rank">{index + 1}</span>
                {item.name}
              </span>
              <span className="summary-panel__detail">
                {formatCents(item.spentCents, currency)} · {item.units} units
              </span>
            </li>
          ))}
        </ol>
      )}
    </SummaryPanel>
  );
}
