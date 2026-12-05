import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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

  it('keeps commission totals visible after empty messages outside the scrollable tables', async () => {
    const { container } = renderAt(
      '/sales/commissions/1',
      '/sales/commissions/:commissionId',
      <CommissionDetailPage />,
    );

    const salesTable = await screen.findByRole('table', { name: 'Sales' });
    const expensesTable = screen.getByRole('table', { name: 'Expenses' });
    expect(salesTable.querySelector('tbody')?.textContent).toBe('');
    expect(screen.getByText('No commission sales yet').closest('.table-wrap')).toBeNull();
    expect(screen.getByRole('group', { name: 'Sales totals' })).toHaveTextContent(
      'Total revenue',
    );
    expect(screen.getByRole('group', { name: 'Sales totals' })).toHaveTextContent('Tips');
    expect(expensesTable.querySelector('tbody')?.textContent).toBe('');
    expect(screen.getByText('No commission expenses yet').closest('.table-wrap')).toBeNull();
    expect(screen.getByRole('group', { name: 'Expenses totals' })).toHaveTextContent(
      'Total expenses',
    );
    expect(screen.getByRole('group', { name: 'Expenses totals' })).toHaveTextContent('Profit');
    expect(screen.queryByText(/Received|Deadline/)).toBeNull();
    expect(container.querySelector('.record-detail-page .table caption')).toBeInTheDocument();
  });

  it('keeps miscellaneous totals visible below empty messages and hides absent details', async () => {
    renderAt('/sales/misc/2', '/sales/misc/:miscId', <MiscellaneousDetailPage />);

    const salesTable = await screen.findByRole('table', { name: 'Sales and items' });
    const expensesTable = screen.getByRole('table', { name: 'Expenses' });
    expect(salesTable.querySelector('tbody')?.textContent).toBe('');
    expect(screen.getByText('No miscellaneous sales yet').closest('.table-wrap')).toBeNull();
    expect(screen.getByRole('group', { name: 'Sales and items totals' })).toHaveTextContent(
      'Total revenue',
    );
    expect(expensesTable.querySelector('tbody')?.textContent).toBe('');
    expect(screen.getByText('No miscellaneous expenses yet').closest('.table-wrap')).toBeNull();
    expect(screen.getByRole('group', { name: 'Expenses totals' })).toHaveTextContent(
      'Total expenses',
    );
    expect(screen.getByRole('group', { name: 'Expenses totals' })).toHaveTextContent('Profit');
    expect(screen.queryByText(/^Date /)).toBeNull();
  });

  it('shows market empty messages before all totals without an empty date line', async () => {
    renderAt('/sales/in-person/3', '/sales/in-person/:marketId', <MarketDetailPage />);

    const salesTable = await screen.findByRole('table', { name: 'Sales' });
    expect(salesTable.querySelector('tbody')?.textContent).toBe('');
    expect(
      screen.getByText('No sales recorded for this market yet').closest('.table-wrap'),
    ).toBeNull();
    for (const label of ['Tips', 'Total revenue', 'Total expenses (table fee + extra)', 'Profit']) {
      expect(screen.getByRole('group', { name: 'Sales totals' })).toHaveTextContent(label);
    }
    expect(screen.queryByText('—')).toBeNull();
    expect(salesTable.closest('.record-detail-page')).not.toBeNull();
  });

  it('offers Sale and Tip in one accessible market Add menu', async () => {
    const user = userEvent.setup();
    vi.mocked(listChannels).mockResolvedValue([{ id: 8, name: 'In person', isOnline: false }]);
    renderAt('/sales/in-person/3', '/sales/in-person/:marketId', <MarketDetailPage />);

    const trigger = await screen.findByRole('button', { name: 'Add sale or tip' });
    await user.click(trigger);
    expect(screen.getByRole('menuitem', { name: 'Sale' })).toBeEnabled();
    expect(screen.getByRole('menuitem', { name: 'Tip' })).toBeEnabled();
    await user.click(screen.getByRole('menuitem', { name: 'Tip' }));

    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('dialog', { name: 'Add tip' })).toBeInTheDocument();
  });
});
