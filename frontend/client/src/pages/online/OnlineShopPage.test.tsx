import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listChannels } from '../../api/channels';
import { listOnlineExpenses, listOnlineMonths } from '../../api/onlineShop';
import { OnlineShopPage } from './OnlineShopPage';

const settings = vi.hoisted(() => ({ currency: 'CAD' }));

vi.mock('../../api/channels', () => ({ listChannels: vi.fn() }));
vi.mock('../../api/onlineShop', () => ({
  createOnlineExpense: vi.fn(),
  deleteOnlineMonths: vi.fn(),
  listOnlineExpenses: vi.fn(),
  listOnlineMonths: vi.fn(),
}));
vi.mock('../../api/sales', () => ({ createSale: vi.fn() }));
vi.mock('../../hooks/useCurrency', () => ({ useCurrency: () => settings.currency }));
vi.mock('../markets/MarketSaleFormModal', () => ({
  MarketSaleFormModal: () => <div role="dialog" aria-label="Sale form" />,
}));
vi.mock('./OnlineExpenseFormModal', () => ({
  OnlineExpenseFormModal: () => <div role="dialog" aria-label="Expense form" />,
}));

function renderOnlineShop() {
  return render(
    <MemoryRouter>
      <OnlineShopPage />
    </MemoryRouter>,
  );
}

describe('OnlineShopPage add menu', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    settings.currency = 'CAD';
    vi.mocked(listChannels).mockResolvedValue([{ id: 8, name: 'Online', isOnline: true }]);
    vi.mocked(listOnlineMonths).mockResolvedValue([]);
    vi.mocked(listOnlineExpenses).mockResolvedValue([]);
  });

  it('opens by keyboard and closes on Escape or an outside click', async () => {
    const user = userEvent.setup();
    renderOnlineShop();

    const addButton = screen.getByRole('button', { name: 'Add' });
    addButton.focus();
    await user.keyboard('{Enter}');
    expect(addButton).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('group', { name: 'Add' })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(addButton).toHaveAttribute('aria-expanded', 'false');
    expect(addButton).toHaveFocus();

    await user.keyboard(' ');
    expect(addButton).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('{Escape}');

    await user.click(addButton);
    await user.click(screen.getByRole('heading', { name: 'Online Shop' }));
    expect(addButton).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens the existing expense form from the Add menu', async () => {
    const user = userEvent.setup();
    renderOnlineShop();

    await user.click(screen.getByRole('button', { name: 'Add' }));
    await user.click(screen.getByRole('button', { name: 'Expense' }));

    expect(screen.getByRole('dialog', { name: 'Expense form' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens the existing sale form from the Add menu', async () => {
    const user = userEvent.setup();
    renderOnlineShop();

    await user.click(screen.getByRole('button', { name: 'Add' }));
    const saleAction = screen.getByRole('button', { name: 'Sale' });
    await waitFor(() => expect(saleAction).toBeEnabled());
    await user.click(saleAction);

    expect(screen.getByRole('dialog', { name: 'Sale form' })).toBeInTheDocument();
  });

  it('uses the selected currency for converted month totals', async () => {
    const user = userEvent.setup();
    vi.mocked(listOnlineMonths).mockImplementation(async (currency) => [
      {
        month: '2026-06',
        salesCount: 1,
        revenueCents: 5000,
        expensesCents: 1000,
        profitCents: 4000,
        currency,
      },
    ]);
    renderOnlineShop();

    const selector = screen.getByRole('combobox', { name: 'Display currency' });
    expect(selector).toHaveValue('CAD');
    expect(screen.getByText('Show amounts in')).toBeInTheDocument();

    await user.selectOptions(selector, 'USD');
    await waitFor(() => expect(listOnlineMonths).toHaveBeenLastCalledWith('USD'));
    expect(await screen.findByText('Total (USD)')).toBeInTheDocument();
    expect(selector).toHaveValue('USD');
  });
});
