import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listCommissions, listUnassignedCommissionExpenses } from '../api/commissions';
import { listMarkets } from '../api/markets';
import { listMiscellaneous, listUnassignedMiscExpenses } from '../api/miscellaneous';
import type { Commission, Market, MiscellaneousRecord } from '../types';
import { formatCents } from '../utils/money';
import { CommissionsPage } from './commissions/CommissionsPage';
import { MarketsPage } from './markets/MarketsPage';
import { MiscellaneousPage } from './misc/MiscellaneousPage';

vi.mock('../api/commissions', () => ({
  bulkDeleteCommissions: vi.fn(),
  bulkDeleteUnassignedCommissionExpenses: vi.fn(),
  createCommission: vi.fn(),
  deleteCommission: vi.fn(),
  deleteUnassignedCommissionExpense: vi.fn(),
  listCommissions: vi.fn(),
  listUnassignedCommissionExpenses: vi.fn(),
  updateCommission: vi.fn(),
}));
vi.mock('../api/markets', () => ({
  bulkDeleteMarkets: vi.fn(),
  createMarket: vi.fn(),
  deleteMarket: vi.fn(),
  listMarkets: vi.fn(),
  updateMarket: vi.fn(),
}));
vi.mock('../api/miscellaneous', () => ({
  bulkDeleteMiscellaneous: vi.fn(),
  bulkDeleteUnassignedMiscExpenses: vi.fn(),
  createMiscellaneous: vi.fn(),
  deleteMiscellaneous: vi.fn(),
  deleteUnassignedMiscExpense: vi.fn(),
  listMiscellaneous: vi.fn(),
  listUnassignedMiscExpenses: vi.fn(),
  updateMiscellaneous: vi.fn(),
}));
vi.mock('../hooks/useCurrency', () => ({ useCurrency: () => 'CAD' }));
vi.mock('../hooks/usePreferences', () => ({
  usePreferences: () => ({ formatDate: (date: string) => date }),
}));
vi.mock('./markets/MarketFormModal', () => ({ MarketFormModal: () => null }));
vi.mock('./commissions/CommissionFormModal', () => ({ CommissionFormModal: () => null }));
vi.mock('./misc/MiscellaneousFormModal', () => ({ MiscellaneousFormModal: () => null }));

const markets: Market[] = [
  {
    id: 1,
    name: 'Riverfront Fair',
    startDate: '2026-06-01',
    endDate: '2026-06-02',
    location: 'Ottawa',
    tableFeeCents: 10000,
    extraExpensesCents: 1000,
    currency: 'CAD',
    website: null,
    status: 'ACCEPTED',
    going: 'YES',
    tags: ['Fiber'],
    expensesCents: 2000,
    revenueCents: 5000,
    tipsCents: 0,
    salesCount: 2,
    profitCents: 3000,
    createdAt: '2026-05-01T00:00:00.000Z',
    updatedAt: '2026-05-01T00:00:00.000Z',
  },
  {
    id: 2,
    name: 'Spring Bazaar',
    startDate: '2026-06-10',
    endDate: '2026-06-10',
    location: 'Kingston',
    tableFeeCents: 2000,
    extraExpensesCents: 0,
    currency: 'CAD',
    website: null,
    status: 'PENDING',
    going: 'NO',
    tags: ['Pottery'],
    expensesCents: 1000,
    revenueCents: 4000,
    tipsCents: 0,
    salesCount: 1,
    profitCents: 3000,
    createdAt: '2026-05-02T00:00:00.000Z',
    updatedAt: '2026-05-02T00:00:00.000Z',
  },
];

const commissions: Commission[] = [
  {
    id: 3,
    name: 'Quilt order',
    contact: 'A. Customer',
    request: 'Blue wedding quilt',
    receivedOn: '2026-06-01',
    deadline: '2026-07-01',
    tags: ['quilting'],
    salesCount: 1,
    expensesCents: 1000,
    revenueCents: 2500,
    tipsCents: 200,
    profitCents: 1700,
    currency: 'CAD',
    createdAt: '2026-06-01T00:00:00.000Z',
    updatedAt: '2026-06-01T00:00:00.000Z',
  },
  {
    id: 4,
    name: 'Portrait',
    contact: 'B. Customer',
    request: 'Small landscape painting',
    receivedOn: '2026-06-02',
    deadline: '2026-08-01',
    tags: ['painting'],
    salesCount: 1,
    expensesCents: 2000,
    revenueCents: 5000,
    tipsCents: 500,
    profitCents: 3500,
    currency: 'CAD',
    createdAt: '2026-06-02T00:00:00.000Z',
    updatedAt: '2026-06-02T00:00:00.000Z',
  },
];

const miscellaneousRecords: MiscellaneousRecord[] = [
  {
    id: 5,
    name: 'Studio clear-out',
    receivedOn: '2026-06-03',
    tags: ['kiln'],
    salesCount: 2,
    expensesCents: 500,
    revenueCents: 3000,
    profitCents: 2500,
    currency: 'CAD',
    createdAt: '2026-06-03T00:00:00.000Z',
    updatedAt: '2026-06-03T00:00:00.000Z',
  },
  {
    id: 6,
    name: 'Old prints',
    receivedOn: '2026-06-04',
    tags: ['paper'],
    salesCount: 1,
    expensesCents: 1000,
    revenueCents: 4000,
    profitCents: 3000,
    currency: 'CAD',
    createdAt: '2026-06-04T00:00:00.000Z',
    updatedAt: '2026-06-04T00:00:00.000Z',
  },
];

function renderInRouter(page: ReactNode) {
  return render(<MemoryRouter>{page}</MemoryRouter>);
}

describe('record list search', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listMarkets).mockResolvedValue(markets);
    vi.mocked(listCommissions).mockResolvedValue(commissions);
    vi.mocked(listMiscellaneous).mockResolvedValue(miscellaneousRecords);
    vi.mocked(listUnassignedCommissionExpenses).mockResolvedValue([]);
    vi.mocked(listUnassignedMiscExpenses).mockResolvedValue([]);
  });

  it('filters markets by tags, clears selection on change, and preserves full totals', async () => {
    const user = userEvent.setup();
    renderInRouter(<MarketsPage />);

    await screen.findByRole('checkbox', { name: 'Select Riverfront Fair' });
    const search = screen.getByRole('searchbox', { name: 'Search markets' });
    await user.type(search, 'FIBER');

    const table = screen.getByRole('table');
    expect(search).toHaveAttribute('placeholder', 'Search');
    expect(table).toHaveClass('table--horizontal-scroll');
    expect(within(table).getByRole('link', { name: 'Riverfront Fair' })).toBeInTheDocument();
    expect(within(table).queryByRole('link', { name: 'Spring Bazaar' })).toBeNull();
    expect(
      screen.getByText('Totals include all loaded markets, not just matches.'),
    ).toBeInTheDocument();
    expect(within(table).getByText(formatCents(9000, 'CAD'))).toBeInTheDocument();

    await user.click(within(table).getByRole('checkbox', { name: 'Select all markets' }));
    expect(screen.getByRole('region', { name: 'Selection actions' })).toHaveTextContent(
      '1 selected',
    );

    await user.clear(search);
    await user.type(search, 'no such market');

    expect(screen.queryByRole('region', { name: 'Selection actions' })).toBeNull();
    expect(within(table).getByText('No matches')).toBeInTheDocument();
    expect(table.querySelector('tfoot')).toBeNull();
  });

  it('searches commission request text and suppresses totals when there are no matches', async () => {
    const user = userEvent.setup();
    renderInRouter(<CommissionsPage />);

    await screen.findByRole('checkbox', { name: 'Select Quilt order' });
    const search = screen.getByRole('searchbox', { name: 'Search commissions' });
    await user.type(search, 'WEDDING QUILT');

    const table = screen.getByRole('table');
    expect(search).toHaveAttribute('placeholder', 'Search');
    expect(table).toHaveClass('table--horizontal-scroll');
    expect(within(table).getByRole('link', { name: 'Quilt order' })).toBeInTheDocument();
    expect(within(table).queryByRole('link', { name: 'Portrait' })).toBeNull();
    expect(
      screen.getByText('Totals include all loaded commissions, not just matches.'),
    ).toBeInTheDocument();
    expect(within(table).getByText(formatCents(7500, 'CAD'))).toBeInTheDocument();

    await user.clear(search);
    await user.type(search, 'no such commission');

    expect(within(table).getByText('No matches')).toBeInTheDocument();
    expect(table.querySelector('tfoot')).toBeNull();
  });

  it('searches miscellaneous names and hides totals for an empty result', async () => {
    const user = userEvent.setup();
    renderInRouter(<MiscellaneousPage />);

    await screen.findByRole('checkbox', { name: 'Select Studio clear-out' });
    const search = screen.getByRole('searchbox', { name: 'Search miscellaneous records' });
    await user.type(search, 'STUDIO CLEAR');

    const table = screen.getByRole('table');
    expect(search).toHaveAttribute('placeholder', 'Search');
    expect(table).toHaveClass('table--horizontal-scroll');
    expect(within(table).getByRole('link', { name: 'Studio clear-out' })).toBeInTheDocument();
    expect(within(table).queryByRole('link', { name: 'Old prints' })).toBeNull();
    expect(
      screen.getByText('Totals include all loaded miscellaneous groups, not just matches.'),
    ).toBeInTheDocument();
    expect(within(table).getByText(formatCents(7000, 'CAD'))).toBeInTheDocument();

    await user.clear(search);
    await user.type(search, 'no such group');

    expect(within(table).getByText('No matches')).toBeInTheDocument();
    expect(table.querySelector('tfoot')).toBeNull();
  });
});
