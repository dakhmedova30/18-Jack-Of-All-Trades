import { DateRangeText } from '../../components/DateRangeText';
import { SummaryPanel } from '../../components/SummaryPanel';
import type { DateRange, SalesMonthSummary } from '../../types';
import { usePreferences } from '../../hooks/usePreferences';
import { useCurrency } from '../../hooks/useCurrency';
import { daysCovered } from '../../utils/date';
import { formatCents } from '../../utils/money';

export interface MonthGlancePanelProps {
  data?: SalesMonthSummary;
  error?: string;
  loading: boolean;
  reload: () => void;
  /** The period asked for, shown until its figures arrive. */
  period?: DateRange;
}

/**
 * The period's sales count, average sale value and largest sale as separate panels, each with the
 * dates they cover at the top right.
 */
export function MonthGlancePanel({ data, error, loading, reload, period }: MonthGlancePanelProps) {
  const { formatDate } = usePreferences();
  const currency = useCurrency();
  // The figures' own dates once they arrive, so the label always matches what's shown.
  const covered = data ? daysCovered(data.periodStart, data.periodEnd) : period;
  const timeframe = covered && <DateRangeText {...covered} />;

  const metrics = data
    ? [
        {
          title: 'Sales',
          value: data.saleCount.toLocaleString(),
          detail: data.saleCount === 1 ? 'sale in this period' : 'sales in this period',
        },
        {
          title: 'Average sale',
          value: data.saleCount > 0 ? formatCents(data.averageSaleCents, currency) : '—',
          detail: data.saleCount > 0 ? 'per sale' : 'No sales in this period',
        },
        {
          title: 'Largest sale',
          value: data.largestSale ? formatCents(data.largestSale.totalCents, currency) : '—',
          detail: data.largestSale
            ? `on ${formatDate(data.largestSale.soldAt)}`
            : 'No sales in this period',
        },
      ]
    : [
        { title: 'Sales', value: '', detail: '' },
        { title: 'Average sale', value: '', detail: '' },
        { title: 'Largest sale', value: '', detail: '' },
      ];

  return (
    <>
      {metrics.map(({ title, value, detail }) => (
        <SummaryPanel
          key={title}
          title={title}
          timeframe={timeframe}
          busy={loading && Boolean(data)}
        >
          {error ? (
            <div className="banner banner--error" role="alert">
              Couldn't load the sales for this period: {error}{' '}
              <button type="button" className="link-button" onClick={reload}>
                Retry
              </button>
            </div>
          ) : !data ? (
            <p className="empty-state">{loading ? 'Loading…' : 'No data.'}</p>
          ) : (
            <div className="summary-panel__value-block">
              <span className="summary-panel__value">{value}</span>
              <span className="muted">{detail}</span>
            </div>
          )}
        </SummaryPanel>
      ))}
    </>
  );
}
