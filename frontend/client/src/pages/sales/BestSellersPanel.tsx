import { DateRangeText } from '../../components/DateRangeText';
import type { DateRange, InventoryInsights } from '../../types';
import { useCurrency } from '../../hooks/useCurrency';
import { daysCovered } from '../../utils/date';
import { formatCents } from '../../utils/money';
import { SummaryPanel } from '../../components/SummaryPanel';

export interface BestSellersPanelProps {
  data?: InventoryInsights;
  error?: string;
  loading: boolean;
  reload: () => void;
  /** The period asked for, shown until its figures arrive. */
  period?: DateRange;
}

/** The period's top 3 items by units sold, with the dates they cover at the top right. */
export function BestSellersPanel({ data, error, loading, reload, period }: BestSellersPanelProps) {
  const currency = useCurrency();
  const covered = data ? daysCovered(data.periodStart, data.periodEnd) : period;

  return (
    <SummaryPanel
      title="Best sellers"
      timeframe={covered && <DateRangeText {...covered} />}
      busy={loading && Boolean(data)}
    >
      {error ? (
        <div className="banner banner--error" role="alert">
          Couldn't load best sellers: {error}{' '}
          <button type="button" className="link-button" onClick={reload}>
            Retry
          </button>
        </div>
      ) : !data ? (
        <p className="empty-state">{loading ? 'Loading…' : 'No data.'}</p>
      ) : data.bestSellers.length === 0 ? (
        <p className="empty-state">No sales in this period.</p>
      ) : (
        <ol className="summary-panel__list best-sellers">
          {data.bestSellers.map((item, index) => (
            <li key={item.id} className="summary-panel__row">
              <span className="summary-panel__name">
                <span className="best-sellers__rank">{index + 1}</span>
                {item.name}
              </span>
              <span className="summary-panel__detail">
                {item.unitsSold} sold · {formatCents(item.revenueCents, currency)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </SummaryPanel>
  );
}
