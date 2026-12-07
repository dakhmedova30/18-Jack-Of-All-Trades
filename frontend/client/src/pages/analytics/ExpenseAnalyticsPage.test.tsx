import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as analyticsApi from '../../api/analytics';
import * as authApi from '../../api/auth';
import * as expenseApi from '../../api/expenses';
import { PageProviders } from '../../test/providers';
import type { ExpenseMonthBreakdown, ExpenseTrends } from '../../types';
import { addDays } from '../../utils/date';
import { ExpenseAnalyticsPage } from './ExpenseAnalyticsPage';

vi.mock('../../api/auth', () => ({ getCurrentBusiness: vi.fn() }));
vi.mock('../../api/expenses', () => ({ getExpenseMonthBreakdown: vi.fn() }));
vi.mock('../../api/analytics', () => ({
  getAnalyticsDateRange: vi.fn(),
  getExpenseTrends: vi.fn(),
  getExpenseTagsInUse: vi.fn(),
}));

function Providers({ children }: { children: ReactNode }) {
  return (
    <MemoryRouter>
      <PageProviders>{children}</PageProviders>
    </MemoryRouter>
  );
}

const BUCKETS = [
  '2025-12',
  '2026-01',
  '2026-02',
  '2026-03',
  '2026-04',
  '2026-05',
  '2026-06',
  '2026-07',
  '2026-08',
  '2026-09',
  '2026-10',
  '2026-11',
];

function months(values: Record<number, number>): number[] {
  return BUCKETS.map((_, i) => values[i] ?? 0);
}

const NOTHING: ExpenseTrends = {
  granularity: 'month',
  buckets: BUCKETS,
  bucketLabels: BUCKETS.map((key) => key.slice(5)),
  revenueCents: months({}),
  restockCents: months({}),
  runningCents: months({}),
  expenseSeries: [],
  byTag: [],
};

/**
 * October made 200.00 and November lost 100.00; restocks are 70% of spending. Spending was
 * 300.00 in October (stock 200.00, rent 100.00) and 200.00 in November.
 */
const TWO_MONTHS: ExpenseTrends = {
  ...NOTHING,
  revenueCents: months({ 10: 50000, 11: 10000 }),
  restockCents: months({ 10: 20000, 11: 15000 }),
  runningCents: months({ 10: 10000, 11: 5000 }),
  expenseSeries: [
    { label: 'stock', values: months({ 10: 20000, 11: 15000 }) },
    { label: 'rent', values: months({ 10: 10000, 11: 5000 }) },
  ],
  byTag: [
    { label: 'stock', valueCents: 35000 },
    { label: 'rent', valueCents: 15000 },
  ],
};

/** TWO_MONTHS narrowed to expenses tagged "stock" first: restocks only. Revenue stays whole. */
const STOCK_ONLY: ExpenseTrends = {
  ...TWO_MONTHS,
  restockCents: months({ 10: 20000, 11: 15000 }),
  runningCents: months({}),
  expenseSeries: [{ label: 'stock', values: months({ 10: 20000, 11: 15000 }) }],
  byTag: [{ label: 'stock', valueCents: 35000 }],
};

/** Records from Aug 1, 2025 to Nov 20, 2026, so the default period is Dec 1, 2025 to Nov 20, 2026. */
const DEFAULT_PERIOD = { from: '2025-12-01', to: '2026-11-20' };

async function findCard(title: string) {
  const heading = await screen.findByRole('heading', { name: title });
  return within(heading.closest('section')!);
}

/**
 * A card beside the filters. They wait for the filter's dates and then mount with their own
 * request, so look only once that request is made (not at the placeholders before it).
 */
async function findPeriodCard(title: string) {
  await waitFor(() => expect(expenseApi.getExpenseMonthBreakdown).toHaveBeenCalled());
  return findCard(title);
}

/** The dates pill at the top right of a card beside the filters. */
async function timeframeOf(title: string) {
  await waitFor(() => expect(expenseApi.getExpenseMonthBreakdown).toHaveBeenCalled());
  const heading = await screen.findByRole('heading', { name: title });
  return heading.closest('section')!.querySelector('.summary-panel__timeframe');
}

/**
 * Sep 1 to Nov 30, 2025: a finished period of 91 days, so the server compares it with the 91
 * days before (Jun 2 to Aug 31). Today is Nov 25, 2026.
 */
const FINISHED: ExpenseMonthBreakdown = {
  periodStart: '2025-09-01T00:00:00Z',
  periodEnd: '2025-12-01T00:00:00Z',
  previousPeriodStart: '2025-06-02T00:00:00Z',
  restockCents: 0,
  runningCents: 0,
  totalCents: 0,
  previousTotalCents: 0,
  largestExpense: null,
  topRestockItems: [],
};

/** Nov 1 to Nov 30, 2026, which today (Nov 25) is part of: compared with the 30 days before. */
const UNDER_WAY: ExpenseMonthBreakdown = {
  ...FINISHED,
  periodStart: '2026-11-01T00:00:00Z',
  periodEnd: '2026-12-01T00:00:00Z',
  previousPeriodStart: '2026-10-02T00:00:00Z',
};

describe('ExpenseAnalyticsPage charts', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(authApi.getCurrentBusiness).mockResolvedValue(undefined);
    vi.mocked(analyticsApi.getExpenseTagsInUse).mockResolvedValue(['rent', 'stock', 'Untagged']);
    vi.mocked(expenseApi.getExpenseMonthBreakdown).mockResolvedValue(FINISHED);
    vi.mocked(analyticsApi.getAnalyticsDateRange).mockResolvedValue({
      firstDate: '2025-08-01',
      lastDate: '2026-11-20',
      today: '2026-11-25',
    });
  });

  it("shows the period's spending against as many days before it, and its largest expense", async () => {
    vi.mocked(analyticsApi.getExpenseTrends).mockResolvedValue(TWO_MONTHS);
    vi.mocked(expenseApi.getExpenseMonthBreakdown).mockResolvedValue({
      ...FINISHED,
      restockCents: 13352,
      runningCents: 53408,
      totalCents: 66760,
      previousTotalCents: 50000,
      largestExpense: {
        id: 9,
        incurredAt: '2025-11-03T12:00:00Z',
        description: 'Market stall fee',
        totalCents: 40000,
      },
    });
    render(<ExpenseAnalyticsPage />, { wrapper: Providers });

    const spent = await findPeriodCard('Spent');
    expect(await spent.findByText('667.60 CAD')).toBeInTheDocument();
    // A finished period: no "Already".
    const detail = spent.getByText('34% more than the 91 days before');
    expect(detail).toHaveAttribute('title', 'Compared with Jun 2 – Aug 31, 2025: 500.00 CAD');
    // Each card names the dates its figures cover.
    for (const title of [
      'Spent',
      'Largest expense',
      'Where the money goes',
      'Top restock spending',
    ]) {
      expect(await timeframeOf(title)).toHaveTextContent(/^Sep 1.*Nov 30, 2025$/);
    }
    const largest = await findPeriodCard('Largest expense');
    expect(largest.getByText('400.00 CAD')).toBeInTheDocument();
    expect(largest.getByText(/^Market stall fee · on /)).toBeInTheDocument();
    const split = await findPeriodCard('Where the money goes');
    expect(split.getByText('133.52 CAD · 20%')).toBeInTheDocument();
  });

  it('says how much less a finished period spent than the days before it', async () => {
    vi.mocked(analyticsApi.getExpenseTrends).mockResolvedValue(TWO_MONTHS);
    vi.mocked(expenseApi.getExpenseMonthBreakdown).mockResolvedValue({
      ...FINISHED,
      runningCents: 10000,
      totalCents: 10000,
      previousTotalCents: 50000,
    });
    render(<ExpenseAnalyticsPage />, { wrapper: Providers });

    const spent = await findPeriodCard('Spent');
    expect(await spent.findByText('80% less than the 91 days before')).toBeInTheDocument();
    expect((await findPeriodCard('Largest expense')).getByText('—')).toBeInTheDocument();
  });

  it('while the period is under way, only calls going over what it is', async () => {
    vi.mocked(analyticsApi.getExpenseTrends).mockResolvedValue(TWO_MONTHS);
    vi.mocked(expenseApi.getExpenseMonthBreakdown).mockResolvedValue({
      ...UNDER_WAY,
      runningCents: 10000,
      totalCents: 10000,
      previousTotalCents: 50000,
    });
    const { unmount } = render(<ExpenseAnalyticsPage />, { wrapper: Providers });
    // Under so far isn't a saving yet, so it says what the days before came to.
    expect(
      await (await findPeriodCard('Spent')).findByText('500.00 CAD in the 30 days before'),
    ).toBeInTheDocument();
    unmount();

    vi.mocked(expenseApi.getExpenseMonthBreakdown).mockResolvedValue({
      ...UNDER_WAY,
      runningCents: 66760,
      totalCents: 66760,
      previousTotalCents: 50000,
    });
    render(<ExpenseAnalyticsPage />, { wrapper: Providers });
    expect(
      await (await findPeriodCard('Spent')).findByText('Already 34% more than the 30 days before'),
    ).toBeInTheDocument();
  });

  it('says when the days before had no expenses, or neither period has any', async () => {
    vi.mocked(analyticsApi.getExpenseTrends).mockResolvedValue(TWO_MONTHS);
    vi.mocked(expenseApi.getExpenseMonthBreakdown).mockResolvedValue({
      ...FINISHED,
      runningCents: 10000,
      totalCents: 10000,
    });
    const { unmount } = render(<ExpenseAnalyticsPage />, { wrapper: Providers });
    expect(
      await (await findPeriodCard('Spent')).findByText('None in the 91 days before'),
    ).toBeInTheDocument();
    unmount();

    vi.mocked(expenseApi.getExpenseMonthBreakdown).mockResolvedValue(FINISHED);
    render(<ExpenseAnalyticsPage />, { wrapper: Providers });
    const spent = await findPeriodCard('Spent');
    expect(await spent.findByText('0.00 CAD')).toBeInTheDocument();
    expect(spent.getByText('No expenses in this period')).toBeInTheDocument();
    expect(
      (await findPeriodCard('Where the money goes')).getByText('No expenses in this period.'),
    ).toBeInTheDocument();
    expect(
      (await findPeriodCard('Top restock spending')).getByText('No restocks in this period.'),
    ).toBeInTheDocument();
  });

  it('compares a one-day period with the day before', async () => {
    vi.mocked(analyticsApi.getExpenseTrends).mockResolvedValue(TWO_MONTHS);
    vi.mocked(expenseApi.getExpenseMonthBreakdown).mockResolvedValue({
      ...FINISHED,
      periodStart: '2025-10-05T00:00:00Z',
      periodEnd: '2025-10-06T00:00:00Z',
      previousPeriodStart: '2025-10-04T00:00:00Z',
      runningCents: 1000,
      totalCents: 1000,
      previousTotalCents: 500,
    });
    render(<ExpenseAnalyticsPage />, { wrapper: Providers });

    expect(
      await (await findPeriodCard('Spent')).findByText('100% more than the day before'),
    ).toBeInTheDocument();
    expect(await timeframeOf('Spent')).toHaveTextContent(/^Oct 5, 2025$/);
  });

  it("loads the cards for the filter's dates, and again when they change", async () => {
    vi.mocked(analyticsApi.getExpenseTrends).mockResolvedValue(TWO_MONTHS);
    // The server answers for whatever period it's asked about.
    vi.mocked(expenseApi.getExpenseMonthBreakdown).mockImplementation(async (period) => ({
      ...FINISHED,
      periodStart: `${period!.from}T00:00:00Z`,
      periodEnd: `${addDays(period!.to, 1)}T00:00:00Z`,
      previousPeriodStart: `${addDays(period!.from, -7)}T00:00:00Z`,
      runningCents: period!.from === DEFAULT_PERIOD.from ? 50000 : 12345,
      totalCents: period!.from === DEFAULT_PERIOD.from ? 50000 : 12345,
    }));
    render(<ExpenseAnalyticsPage />, { wrapper: Providers });

    const spent = await findPeriodCard('Spent');
    expect(await spent.findByText('500.00 CAD')).toBeInTheDocument();
    expect(expenseApi.getExpenseMonthBreakdown).toHaveBeenLastCalledWith(DEFAULT_PERIOD, undefined);
    expect(await timeframeOf('Spent')).toHaveTextContent(/^Dec 1, 2025.*Nov 20, 2026$/);

    const filters = await screen.findByRole('complementary', { name: 'Filters' });
    fireEvent.change(within(filters).getByLabelText('Start date', { selector: 'input' }), {
      target: { value: '2026-10-01' },
    });
    expect(await spent.findByText('123.45 CAD')).toBeInTheDocument();
    expect(expenseApi.getExpenseMonthBreakdown).toHaveBeenLastCalledWith(
      { from: '2026-10-01', to: '2026-11-20' },
      undefined,
    );
    expect(await timeframeOf('Where the money goes')).toHaveTextContent(/^Oct 1.*Nov 20, 2026$/);
  });

  it('charts expenses by tag, profit, cost types and tags', async () => {
    vi.mocked(analyticsApi.getExpenseTrends).mockResolvedValue(TWO_MONTHS);
    render(<ExpenseAnalyticsPage />, { wrapper: Providers });

    // Expenses only, a line per tag: no revenue line any more.
    const overview = await findCard('Expenses by month');
    expect(overview.getByRole('img', { name: 'Expenses by tag, by month' })).toBeInTheDocument();
    expect(
      overview
        .getAllByRole('listitem')
        .filter((item) => item.closest('.viz-legend'))
        .map((item) => item.textContent),
    ).toEqual(['stock', 'rent']);
    expect(
      overview.getByText(/^Your highest-spending month from .* was Oct 2026, at 300\.00 CAD\.$/),
    ).toBeInTheDocument();
    expect(
      overview.getByRole('row', {
        name: 'Oct 2026 200.00 CAD 100.00 CAD 300.00 CAD',
        hidden: true,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Revenue and expenses' })).not.toBeInTheDocument();

    const profit = await findCard('Profit by month');
    expect(
      profit.getByText('A profit in 1 month and a loss in 1 month: 100.00 CAD made overall.'),
    ).toBeInTheDocument();
    expect(
      profit.getByRole('row', { name: 'Nov 2026 -100.00 CAD', hidden: true }),
    ).toBeInTheDocument();
    expect(profit.getByText('Loss')).toBeInTheDocument();

    const costs = await findCard('Restocks and running costs');
    expect(
      costs.getByText(
        'Restocking is 70% of your spending; running costs such as rent are the other 30%.',
      ),
    ).toBeInTheDocument();

    const tags = await findCard('Spending by tag');
    expect(tags.getByText('"stock" is your biggest cost: 70% of spending.')).toBeInTheDocument();
    expect(
      tags.getByRole('row', { name: 'rent 150.00 CAD 30%', hidden: true }),
    ).toBeInTheDocument();
  });

  it('shows every month with expenses but no revenue as a loss', async () => {
    vi.mocked(analyticsApi.getExpenseTrends).mockResolvedValue({
      ...TWO_MONTHS,
      revenueCents: months({}),
    });
    render(<ExpenseAnalyticsPage />, { wrapper: Providers });

    const profit = await findCard('Profit by month');
    expect(
      profit.getByText('A profit in 0 months and a loss in 2 months: 500.00 CAD lost overall.'),
    ).toBeInTheDocument();
  });

  it('has one empty state with no sales or expenses', async () => {
    vi.mocked(analyticsApi.getExpenseTrends).mockResolvedValue(NOTHING);
    render(<ExpenseAnalyticsPage />, { wrapper: Providers });

    const card = await findCard('Costs and profit');
    expect(card.getByText(/^No sales or expenses from /)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Profit by month' })).not.toBeInTheDocument();
  });

  it('loads the default period, then the dates typed into the filter, split by day', async () => {
    vi.mocked(analyticsApi.getExpenseTrends).mockResolvedValue(TWO_MONTHS);
    render(<ExpenseAnalyticsPage />, { wrapper: Providers });

    const filters = await screen.findByRole('complementary', { name: 'Filters' });
    await waitFor(() =>
      expect(analyticsApi.getExpenseTrends).toHaveBeenLastCalledWith(DEFAULT_PERIOD, undefined),
    );

    vi.mocked(analyticsApi.getExpenseTrends).mockResolvedValue({
      ...TWO_MONTHS,
      granularity: 'day',
      buckets: ['2026-11-19', '2026-11-20'],
      bucketLabels: ['Nov 19', 'Nov 20'],
      revenueCents: [50000, 10000],
      restockCents: [20000, 15000],
      runningCents: [10000, 5000],
      expenseSeries: [
        { label: 'stock', values: [20000, 15000] },
        { label: 'rent', values: [10000, 5000] },
      ],
    });
    fireEvent.change(within(filters).getByLabelText('Start date', { selector: 'input' }), {
      target: { value: '2026-11-19' },
    });
    await waitFor(() =>
      expect(analyticsApi.getExpenseTrends).toHaveBeenLastCalledWith(
        { from: '2026-11-19', to: '2026-11-20' },
        undefined,
      ),
    );
    const profit = await findCard('Profit by day');
    expect(
      profit.getByText('A profit in 1 day and a loss in 1 day: 100.00 CAD made overall.'),
    ).toBeInTheDocument();
    expect(
      profit.getByRole('row', { name: 'Nov 20, 2026 -100.00 CAD', hidden: true }),
    ).toBeInTheDocument();
  });

  describe('tag filter', () => {
    async function openTags() {
      const filters = await screen.findByRole('complementary', { name: 'Filters' });
      const button = within(filters).getByRole('button', { name: 'Tags All tags' });
      await waitFor(() => expect(button).toBeEnabled());
      await userEvent.click(button);
      return { filters, button };
    }

    it('narrows the cards to the ticked first tags too', async () => {
      const user = userEvent.setup();
      vi.mocked(analyticsApi.getExpenseTrends).mockResolvedValue(TWO_MONTHS);
      // The server answers for whichever tags it's asked about.
      vi.mocked(expenseApi.getExpenseMonthBreakdown).mockImplementation(async (_period, tags) => ({
        ...FINISHED,
        runningCents: tags?.join() === 'stock' ? 12345 : 50000,
        totalCents: tags?.join() === 'stock' ? 12345 : 50000,
      }));
      render(<ExpenseAnalyticsPage />, { wrapper: Providers });
      const spent = await findPeriodCard('Spent');
      expect(await spent.findByText('500.00 CAD')).toBeInTheDocument();

      await openTags();
      await user.click(screen.getByRole('checkbox', { name: 'stock' }));
      expect(await spent.findByText('123.45 CAD')).toBeInTheDocument();
      expect(expenseApi.getExpenseMonthBreakdown).toHaveBeenLastCalledWith(DEFAULT_PERIOD, [
        'stock',
      ]);
    });

    it('narrows the charts to the ticked first tags, and Reset unticks them', async () => {
      const user = userEvent.setup();
      vi.mocked(analyticsApi.getExpenseTrends).mockImplementation((_period, tags) =>
        Promise.resolve(tags?.join() === 'stock' ? STOCK_ONLY : TWO_MONTHS),
      );
      render(<ExpenseAnalyticsPage />, { wrapper: Providers });
      expect(await screen.findByRole('heading', { name: 'Profit by month' })).toBeInTheDocument();

      // The tags are the ones expenses have, with "Untagged" as the charts name those without.
      const { filters, button } = await openTags();
      const menu = screen.getByRole('group', { name: 'Tags' });
      expect(
        within(menu)
          .getAllByRole('checkbox')
          .map((box) => box.parentElement!.textContent),
      ).toEqual(['All tags', 'rent', 'stock', 'Untagged']);

      await user.click(screen.getByRole('checkbox', { name: 'stock' }));
      await waitFor(() =>
        expect(analyticsApi.getExpenseTrends).toHaveBeenLastCalledWith(DEFAULT_PERIOD, ['stock']),
      );
      expect(button).toHaveAccessibleName('Tags stock');
      // Ticking a box leaves the menu open, to tick more.
      expect(button).toHaveAttribute('aria-expanded', 'true');
      const overview = await findCard('Expenses by month');
      expect(await overview.findByText('"stock" only')).toBeInTheDocument();
      expect(
        (await findCard('Restocks and running costs')).getByText(
          'Restocking is 100% of "stock" spending; running costs are the other 0%.',
        ),
      ).toBeInTheDocument();
      // Some tags' spending against every sale isn't a profit, and one tag has nothing to compare.
      expect(screen.queryByRole('heading', { name: 'Profit by month' })).not.toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Spending by tag' })).not.toBeInTheDocument();

      // Two tags: a line each, and compared with each other, but still no profit.
      await user.click(screen.getByRole('checkbox', { name: 'rent' }));
      await waitFor(() =>
        expect(analyticsApi.getExpenseTrends).toHaveBeenLastCalledWith(DEFAULT_PERIOD, [
          'rent',
          'stock',
        ]),
      );
      expect(await screen.findByText('One line per chosen tag')).toBeInTheDocument();
      expect(
        (await findCard('Spending by tag')).getByText(
          '"stock" is the biggest of the chosen tags: 70% of their spending.',
        ),
      ).toBeInTheDocument();
      expect(
        (await findCard('Restocks and running costs')).getByText(
          "Restocking is 70% of the chosen tags' spending; running costs are the other 30%.",
        ),
      ).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Profit by month' })).not.toBeInTheDocument();

      await user.click(within(filters).getByRole('button', { name: 'Reset' }));
      expect(button).toHaveAccessibleName('Tags All tags');
      await waitFor(() =>
        expect(analyticsApi.getExpenseTrends).toHaveBeenLastCalledWith(DEFAULT_PERIOD, undefined),
      );
      expect(await screen.findByRole('heading', { name: 'Profit by month' })).toBeInTheDocument();
    });

    it('names the tags when they had no expenses in the period, even with sales', async () => {
      const user = userEvent.setup();
      vi.mocked(analyticsApi.getExpenseTrends).mockImplementation((_period, tags) =>
        Promise.resolve(tags ? { ...NOTHING, revenueCents: months({ 10: 50000 }) } : TWO_MONTHS),
      );
      render(<ExpenseAnalyticsPage />, { wrapper: Providers });

      await openTags();
      await user.click(screen.getByRole('checkbox', { name: 'Untagged' }));
      const card = await findCard('Expense trends');
      expect(
        await card.findByText(/^No \u201cUntagged\u201d expenses from .*other tags/),
      ).toBeInTheDocument();
    });
  });
});
