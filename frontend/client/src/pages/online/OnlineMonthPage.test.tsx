import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listChannels } from '../../api/channels';
import { listOnlineExpenses, listOnlineMonths } from '../../api/onlineShop';
import { listSales } from '../../api/sales';
import type { OnlineExpense, OnlineMonth, Sale } from '../../types';
import { formatCents } from '../../utils/money';
import { OnlineMonthPage } from './OnlineMonthPage';

vi.mock('../../api/channels', () => ({ listChannels: vi.fn() }));
vi.mock('../../api/onlineShop', () => ({
  bulkDeleteOnlineExpenses: vi.fn(),
  createOnlineExpense: vi.fn(),
  deleteOnlineExpense: vi.fn(),
  listOnlineExpenses: vi.fn(),
  listOnlineMonths: vi.fn(),
  updateOnlineExpense: vi.fn(),
}));
vi.mock('../../api/sales', () => ({
  bulkDeleteSales: vi.fn(),
  createSale: vi.fn(),
  deleteSale: vi.fn(),
  listSales: vi.fn(),
  updateSale: vi.fn(),
}));
vi.mock('../../hooks/useCurrency', () => ({ useCurrency: () => 'CAD' }));
vi.mock('../../hooks/usePreferences', () => ({
  usePreferences: () => ({ formatDate: (date: string) => date }),
}));

const monthInfo: OnlineMonth = {
  month: '2026-06',
  salesCount: 2,
  revenueCents: 8500,
  expensesCents: 1500,
  profitCents: 7000,
  currency: 'CAD',
};

function makeSale(id: number, itemName: string, tags: string[]): Sale {
  return {
    id,
    soldAt: '2026-06-05T12:00:00.000Z',
    channel: { id: 8, name: 'Online', isOnline: true },
    description: `Full sale description ${id}`,
    tags,
    totalCents: 2500,
    currency: 'CAD',
    originalAmount: 25,
    originalCurrency: 'CAD',
    items: [
      {
        id,
        itemId: id,
        itemName,
        quantity: 1,
        unitPriceCents: 2500,
        totalCents: 2500,
        kind: 'ITEM',
        isFree: false,
        isTrade: false,
        discountId: null,
      },
    ],
    marketId: null,
    commissionId: null,
    miscId: null,
    createdAt: '2026-06-05T12:00:00.000Z',
    updatedAt: '2026-06-05T12:00:00.000Z',
  };
}

const sales = [makeSale(1, 'Herbal tea', ['seasonal']), makeSale(2, 'Gift mug', ['giftware'])];
const expenses: OnlineExpense[] = [
  {
    id: 11,
    spentOn: '2026-06-06',
    description: 'Fragile packing supplies',
    category: 'shipping',
    amountCents: 500,
    currency: 'CAD',
    tags: ['packing'],
    createdAt: '2026-06-06T12:00:00.000Z',
    updatedAt: '2026-06-06T12:00:00.000Z',
  },
  {
    id: 12,
    spentOn: '2026-06-07',
    description: 'Market stand rental',
    category: 'rental',
    amountCents: 1000,
    currency: 'CAD',
    tags: ['booth'],
    createdAt: '2026-06-07T12:00:00.000Z',
    updatedAt: '2026-06-07T12:00:00.000Z',
  },
];

function renderMonth() {
  return render(
    <MemoryRouter initialEntries={['/sales/online/2026-06']}>
      <Routes>
        <Route path="/sales/online/:month" element={<OnlineMonthPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('OnlineMonthPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listChannels).mockResolvedValue([{ id: 8, name: 'Online', isOnline: true }]);
    vi.mocked(listOnlineMonths).mockResolvedValue([monthInfo]);
    vi.mocked(listOnlineExpenses).mockResolvedValue(expenses);
    vi.mocked(listSales).mockResolvedValue({
      data: sales,
      page: 1,
      pageSize: 100,
      total: sales.length,
      totalPages: 1,
    });
  });

  it('rejects invalid calendar months without making requests', () => {
    render(
      <MemoryRouter initialEntries={['/sales/online/2026-13']}>
        <Routes>
          <Route path="/sales/online/:month" element={<OnlineMonthPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('That month isn’t valid');
    expect(listChannels).not.toHaveBeenCalled();
  });

  it('searches loaded rows and leaves the full-month totals unchanged', async () => {
    const user = userEvent.setup();
    renderMonth();

    await screen.findByRole('checkbox', { name: 'Select sale 1' });
    const search = await screen.findByRole('searchbox', { name: 'Search sales and expenses' });
    await user.type(search, 'TEA');

    expect(screen.getByRole('table', { name: /Sales/ })).toHaveAccessibleName('Sales, 1 match');
    expect(screen.getByRole('table', { name: /Expenses/ })).toHaveAccessibleName(
      'Expenses, 0 matches',
    );
    expect(screen.getAllByText('No matches')).toHaveLength(1);
    expect(
      screen.getAllByText('No matches').every((message) => message.closest('.table-wrap') === null),
    ).toBe(true);
    expect(screen.getByText('Totals include all entries for the month.')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Sales totals' })).toHaveTextContent(
      'Total revenue (2 sales)',
    );
    expect(screen.queryByText('Total expenses')).toBeNull();
    expect(screen.getByText('Profit')).toBeInTheDocument();
    expect(screen.getByText(formatCents(8500, 'CAD'))).toBeInTheDocument();
    expect(screen.getByText(formatCents(7000, 'CAD'))).toBeInTheDocument();
  });

  it('uses the singular sale label when the month has one sale', async () => {
    vi.mocked(listOnlineMonths).mockResolvedValue([
      { ...monthInfo, salesCount: 1, revenueCents: 2500, expensesCents: 500, profitCents: 2000 },
    ]);
    vi.mocked(listOnlineExpenses).mockResolvedValue([expenses[0]]);
    vi.mocked(listSales).mockResolvedValue({
      data: [sales[0]],
      page: 1,
      pageSize: 100,
      total: 1,
      totalPages: 1,
    });

    renderMonth();

    expect(await screen.findByText('Total revenue (1 sale)')).toBeInTheDocument();
  });

  it('selects only visible rows and clears selections when the search changes', async () => {
    const user = userEvent.setup();
    renderMonth();

    await screen.findByRole('checkbox', { name: 'Select sale 1' });
    const search = await screen.findByRole('searchbox', { name: 'Search sales and expenses' });
    await user.type(search, 'giftware');

    const salesTable = screen.getByRole('table', { name: /Sales/ });
    await user.click(within(salesTable).getByRole('checkbox', { name: 'Select all sales' }));
    expect(within(salesTable).getByRole('checkbox', { name: 'Select sale 2' })).toBeChecked();
    expect(within(salesTable).queryByRole('checkbox', { name: 'Select sale 1' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Selection actions' })).toHaveTextContent(
      '1 selected',
    );

    await user.clear(search);
    await user.type(search, 'shipping');

    expect(screen.queryByRole('region', { name: 'Selection actions' })).toBeNull();
    expect(screen.getByRole('table', { name: /Sales/ })).toHaveAccessibleName('Sales, 0 matches');
    expect(screen.getByRole('table', { name: /Expenses/ })).toHaveAccessibleName(
      'Expenses, 1 match',
    );
    expect(screen.getByText('Fragile packing supplies')).toBeInTheDocument();
    expect(screen.queryByText('Market stand rental')).toBeNull();
    expect(screen.getByText('No matches')).toBeInTheDocument();
    expect(screen.queryByText('Total revenue (2 sales)')).toBeNull();
  });
});
