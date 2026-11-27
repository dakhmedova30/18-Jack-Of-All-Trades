import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../../api/auth';
import * as expenseApi from '../../api/expenses';
import { PageProviders } from '../../test/providers';
import type { Expense } from '../../types';
import { ExpensesPage } from './ExpensesPage';

vi.mock('../../api/auth', () => ({
  getCurrentBusiness: vi.fn(),
}));

vi.mock('../../api/expenses', () => ({
  bulkDeleteExpenses: vi.fn(),
  createExpense: vi.fn(),
  deleteExpense: vi.fn(),
  getExpense: vi.fn(),
  listExpenseLines: vi.fn(),
  listExpenses: vi.fn(),
  updateExpense: vi.fn(),
}));

describe('ExpensesPage filters', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(authApi.getCurrentBusiness).mockResolvedValue(undefined);
    vi.mocked(expenseApi.listExpenseLines).mockResolvedValue([]);
    vi.mocked(expenseApi.listExpenses).mockResolvedValue({
      data: [],
      page: 1,
      pageSize: 15,
      total: 0,
      totalPages: 1,
    });
  });

  it('only shows Reset when filters are active and clears all expense filters', async () => {
    const user = userEvent.setup();
    render(<ExpensesPage />, { wrapper: PageProviders });

    await user.click(screen.getByRole('button', { name: 'Filters' }));
    expect(screen.queryByRole('button', { name: 'Reset' })).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Category'), '__blank__');
    await user.selectOptions(screen.getByLabelText('Sub-category'), '__blank__');
    await user.selectOptions(screen.getByLabelText('Manufacturer'), '__blank__');
    await user.selectOptions(screen.getByLabelText('Type'), 'shipping');
    fireEvent.change(screen.getByLabelText('Date from'), { target: { value: '2026-01-01' } });
    fireEvent.change(screen.getByLabelText('Date to'), { target: { value: '2026-01-31' } });

    const reset = screen.getByRole('button', { name: 'Reset' });
    await user.click(reset);

    expect(screen.queryByRole('button', { name: 'Reset' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Category')).toHaveValue('__all__');
    expect(screen.getByLabelText('Sub-category')).toHaveValue('__all__');
    expect(screen.getByLabelText('Manufacturer')).toHaveValue('__all__');
    expect(screen.getByLabelText('Type')).toHaveValue('');
    expect(screen.getByLabelText('Date from')).toHaveValue('');
    expect(screen.getByLabelText('Date to')).toHaveValue('');
    await waitFor(() =>
      expect(expenseApi.listExpenses).toHaveBeenLastCalledWith(
        expect.objectContaining({
          category: undefined,
          subcategory: undefined,
          manufacturer: undefined,
          type: undefined,
          from: undefined,
          to: undefined,
        }),
      ),
    );
  });

  it('shows the current page expense count and total', async () => {
    const makeExpense = (id: number, totalCents: number): Expense => ({
      id,
      incurredAt: '2026-11-11T00:00:00.000Z',
      description: `Expense ${id}`,
      tags: [],
      totalCents,
      currency: 'CAD',
      originalAmount: totalCents / 100,
      originalCurrency: 'CAD',
      items: [],
      createdAt: '2026-11-11T00:00:00.000Z',
      updatedAt: '2026-11-11T00:00:00.000Z',
    });
    vi.mocked(expenseApi.listExpenses).mockResolvedValueOnce({
      data: [makeExpense(1, 500), makeExpense(2, 900)],
      page: 1,
      pageSize: 15,
      total: 2,
      totalPages: 1,
    });
    render(<ExpensesPage />, { wrapper: PageProviders });

    expect(await screen.findByRole('row', { name: 'Edit expense 1' })).toBeInTheDocument();
    expect(screen.getByText('Totals (this page) · 2 expenses')).toBeInTheDocument();
    expect(screen.getByText('14.00 CAD')).toBeInTheDocument();
  });
});
