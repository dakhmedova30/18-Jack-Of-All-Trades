import { render, screen, within } from '@testing-library/react';
import { type ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listChannels } from '../api/channels';
import { getCommission, listCommissionExpenses } from '../api/commissions';
import { getMarket } from '../api/markets';
import { getMiscellaneous, listMiscExpenses } from '../api/miscellaneous';
import { listSales } from '../api/sales';
import type { Commission, Market, MiscellaneousRecord, Paginated, Sale } from '../types';
import { CommissionDetailPage } from './commissions/CommissionDetailPage';
import { MarketDetailPage } from './markets/MarketDetailPage';
import { MiscellaneousDetailPage } from './misc/MiscellaneousDetailPage';

vi.mock('../api/channels', () => ({ listChannels: vi.fn() }));
vi.mock('../api/commissions', () => ({
  bulkDeleteCommissionExpenses: vi.fn(),
  createCommissionExpense: vi.fn(),
  deleteCommissionExpense: vi.fn(),
  getCommission: vi.fn(),
  listCommissionExpenses: vi.fn(),
  updateCommissionExpense: vi.fn(),
}));
vi.mock('../api/markets', () => ({
  getMarket: vi.fn(),
}));
vi.mock('../api/miscellaneous', () => ({
  bulkDeleteMiscExpenses: vi.fn(),
  createMiscExpense: vi.fn(),
  deleteMiscExpense: vi.fn(),
  getMiscellaneous: vi.fn(),
  listMiscExpenses: vi.fn(),
  updateMiscExpense: vi.fn(),
}));
vi.mock('../api/sales', () => ({
  bulkDeleteSales: vi.fn(),
  createSale: vi.fn(),
  deleteSale: vi.fn(),
  listSales: vi.fn(),
  updateSale: vi.fn(),
}));
vi.mock('../hooks/usePreferences', () => ({
  usePreferences: () => ({ formatDate: (date: string) => date }),
}));

const now = '2026-06-05T12:00:00.000Z';
const commission: Commission = {
  id: 1,
  name: 'Quilt commission',
  contact: '',
  request: '',
  receivedOn: '',
  deadline: '',
  tags: [],
  salesCount: 0,
  expensesCents: 250,
  revenueCents: 1250,
  tipsCents: 300,
  profitCents: 1000,
  currency: 'CAD',
  createdAt: now,
  updatedAt: now,
};
const miscellaneous: MiscellaneousRecord = {
  id: 2,
  name: 'Studio clear-out',
  receivedOn: '',
  tags: [],
  salesCount: 0,
  expensesCents: 250,
  revenueCents: 1250,
  profitCents: 1000,
  currency: 'CAD',
  createdAt: now,
  updatedAt: now,
};
const market: Market = {
  id: 3,
  name: 'Riverside market',
  startDate: '',
  endDate: '',
  location: '',
  tableFeeCents: 200,
  extraExpensesCents: 50,
  currency: 'CAD',
  website: null,
  status: 'PENDING',
  going: 'PENDING',
  tags: [],
  expensesCents: 250,
  revenueCents: 1250,
  tipsCents: 300,
  salesCount: 0,
  profitCents: 1000,
  createdAt: now,
  updatedAt: now,
};
const emptySales: Paginated<Sale> = {
  data: [],
  page: 1,
  pageSize: 100,
  total: 0,
  totalPages: 0,
};

function renderAt(path: string, route: string, page: ReactNode) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={route} element={page} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('record detail table layout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listChannels).mockResolvedValue([]);
    vi.mocked(listSales).mockResolvedValue(emptySales);
    vi.mocked(getCommission).mockResolvedValue(commission);
    vi.mocked(listCommissionExpenses).mockResolvedValue([]);
    vi.mocked(getMiscellaneous).mockResolvedValue(miscellaneous);
    vi.mocked(listMiscExpenses).mockResolvedValue([]);
    vi.mocked(getMarket).mockResolvedValue(market);
  });

  it('keeps commission totals and tips below in-table empty messages', async () => {
    const { container } = renderAt(
      '/sales/commissions/1',
      '/sales/commissions/:commissionId',
      <CommissionDetailPage />,
    );

    const salesTable = await screen.findByRole('table', { name: 'Sales' });
    const expensesTable = screen.getByRole('table', { name: 'Expenses' });
    expect(salesTable.querySelector('tbody')?.textContent).toBe('No commission sales yet');
    expect(within(salesTable).getByText('Total revenue')).toBeInTheDocument();
    expect(within(salesTable).getByText('Tips')).toBeInTheDocument();
    expect(expensesTable.querySelector('tbody')?.textContent).toBe('No commission expenses yet');
    expect(within(expensesTable).getByText('Total expenses')).toBeInTheDocument();
    expect(within(expensesTable).getByText('Profit')).toBeInTheDocument();
    expect(screen.queryByText(/Received|Deadline/)).toBeNull();
    expect(container.querySelector('.record-detail-page .table caption')).toBeInTheDocument();
  });

  it('keeps miscellaneous totals below empty messages and hides an absent date', async () => {
    renderAt('/sales/misc/2', '/sales/misc/:miscId', <MiscellaneousDetailPage />);

    const salesTable = await screen.findByRole('table', { name: 'Sales and items' });
    const expensesTable = screen.getByRole('table', { name: 'Expenses' });
    expect(salesTable.querySelector('tbody')?.textContent).toBe('No miscellaneous sales yet');
    expect(within(salesTable).getByText(/Total revenue/)).toBeInTheDocument();
    expect(expensesTable.querySelector('tbody')?.textContent).toBe('No miscellaneous expenses yet');
    expect(within(expensesTable).getByText('Total expenses')).toBeInTheDocument();
    expect(within(expensesTable).getByText('Profit')).toBeInTheDocument();
    expect(screen.queryByText(/^Date /)).toBeNull();
  });

  it('shows market empty messages above all totals without an empty date line', async () => {
    renderAt('/sales/in-person/3', '/sales/in-person/:marketId', <MarketDetailPage />);

    const salesTable = await screen.findByRole('table', { name: 'Sales' });
    expect(salesTable.querySelector('tbody')?.textContent).toBe(
      'No sales recorded for this market yet',
    );
    for (const label of ['Tips', 'Total revenue', 'Total expenses (table fee + extra)', 'Profit']) {
      expect(within(salesTable).getByText(label)).toBeInTheDocument();
    }
    expect(screen.queryByText('—')).toBeNull();
    expect(salesTable.closest('.record-detail-page')).not.toBeNull();
  });
});
