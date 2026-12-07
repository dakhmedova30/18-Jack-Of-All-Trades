import { useCallback, useMemo, useState } from 'react';
import { getExpenseTagsInUse, getExpenseTrends } from '../../api/analytics';
import { getExpenseMonthBreakdown } from '../../api/expenses';
import { useAnalyticsDateRange } from '../../hooks/useAnalyticsDateRange';
import { useApiData } from '../../hooks/useApiData';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import type { DateRange } from '../../types';
import { ExpenseGlancePanels } from '../expenses/ExpenseGlancePanels';
import { MoneyBreakdownPanel } from '../expenses/MoneyBreakdownPanel';
import { TopRestockPanel } from '../expenses/TopRestockPanel';
import { ChartFilters, RELOAD_DELAY_MS, useChartPeriod } from './analyticsPeriod';
import { AnalyticsSubpage } from './AnalyticsSubpage';
import { ChartSection, PeriodChartsSection } from './ChartCard';
import { ExpenseCharts } from './ExpenseCharts';

/**
 * /analytics/expenses: the filters (the main Analytics page's dates, and expense tags) beside the
 * chosen period and tags' spending against the days before it, its largest expense, where the
 * money goes and the items with the most restock spending; then charts of spending over time (a
 * line per tag), profit, restocks against running costs, and spending by tag, for the same choice.
 */
export function ExpenseAnalyticsPage() {
  const dates = useAnalyticsDateRange();
  const period = useChartPeriod(dates.data);
  // The ticked tags' names, as expenses store them.
  const [ticked, setTicked] = useState<string[]>([]);
  // The tags expenses have (with "Untagged"), not the form's list: a removed tag stays on expenses.
  const tags = useApiData(getExpenseTagsInUse);
  // Ticking none or every tag shows them all, so neither narrows the cards or charts.
  const narrowed = tags.data && ticked.length > 0 && ticked.length < tags.data.length ? ticked : [];
  // JSON, since a tag can contain a comma; as with the dates, it waits for the boxes to settle.
  const tagKey = useDebouncedValue(JSON.stringify(narrowed), RELOAD_DELAY_MS);

  return (
    <AnalyticsSubpage slug="expenses">
      <div className="analytics-subpage__top">
        {/* Always there, so the cards keep their place while the filters load. */}
        <div className="analytics-subpage__filters">
          {dates.data && period && (
            <ChartFilters
              dates={dates.data}
              period={period}
              choice={{
                heading: 'Expense tags',
                label: 'Tags',
                allLabel: 'All tags',
                plural: 'tags',
                options: tags.data?.map((name) => ({ value: name, label: name })),
                error: tags.error,
                value: ticked,
                onChange: setTicked,
                note: "Narrows the cards and charts by each expense's first tag. Tick none or all to see every tag.",
              }}
            />
          )}
        </div>
        <div className="panel-row">
          {dates.data && period ? (
            <ExpensePeriodCards
              period={period.requested}
              tagKey={tagKey}
              today={dates.data.today}
            />
          ) : (
            // The cards wait for the dates. If those fail, the charts below say so, with Retry.
            <>
              <ExpenseGlancePanels loading={!dates.error} reload={dates.reload} />
              <MoneyBreakdownPanel loading={!dates.error} reload={dates.reload} />
              <TopRestockPanel loading={!dates.error} reload={dates.reload} />
            </>
          )}
        </div>
      </div>
      <PeriodChartsSection dates={dates} period={period} label="expense trends">
        {(requested) => <ExpenseTrendsCharts period={requested} tagKey={tagKey} />}
      </PeriodChartsSection>
    </AnalyticsSubpage>
  );
}

interface ExpensePeriodCardsProps {
  period: DateRange;
  /** The chosen tags as a JSON list; "[]" for every expense. */
  tagKey: string;
  today: string;
}

/**
 * The cards beside the filters, for one settled period and choice of tags, so they always agree
 * with the charts. A new choice reloads them, keeping the old figures, dimmed, until the new ones
 * arrive.
 */
function ExpensePeriodCards({ period, tagKey, today }: ExpensePeriodCardsProps) {
  const load = useCallback(
    () => getExpenseMonthBreakdown(period, chosenTags(tagKey)),
    [period, tagKey],
  );
  // One request for all four cards, so they always agree.
  const breakdown = useApiData(load);
  return (
    <>
      <ExpenseGlancePanels {...breakdown} period={period} today={today} />
      <MoneyBreakdownPanel {...breakdown} period={period} />
      <TopRestockPanel {...breakdown} period={period} />
    </>
  );
}

interface ExpenseTrendsChartsProps {
  period: DateRange;
  /** The chosen tags as a JSON list; "[]" for every expense. A string, so it's stable. */
  tagKey: string;
}

/**
 * The charts for one settled period and choice of tags; a new choice reloads them, keeping the old
 * ones dimmed.
 */
function ExpenseTrendsCharts({ period, tagKey }: ExpenseTrendsChartsProps) {
  const chosen = useMemo(() => chosenTags(tagKey), [tagKey]);
  const load = useCallback(() => getExpenseTrends(period, chosen), [period, chosen]);
  const trends = useApiData(load);
  return (
    <ChartSection resource={trends} label="expense trends">
      {(data) => <ExpenseCharts data={data} period={period} tags={chosen ?? null} />}
    </ChartSection>
  );
}

/** The tags in a tagKey, or undefined for every tag. */
function chosenTags(tagKey: string): string[] | undefined {
  const tags = JSON.parse(tagKey) as string[];
  return tags.length > 0 ? tags : undefined;
}
