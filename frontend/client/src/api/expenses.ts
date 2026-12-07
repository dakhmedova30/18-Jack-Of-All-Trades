import type {
  DateRange,
  Expense,
  ExpenseInput,
  ExpenseLineReport,
  ExpenseMonthBreakdown,
  ExpenseSortField,
  Paginated,
  SortOrder,
} from '../types';
import { apiRequest, periodQuery } from './http';

export interface ListExpensesParams {
  page: number;
  pageSize: number;
  search?: string;
  /** Server default: newest expense first. */
  sort?: ExpenseSortField;
  order?: SortOrder;
  category?: string;
  subcategory?: string;
  manufacturer?: string;
  type?: string;
  from?: string;
  to?: string;
}

export function listExpenses({
  page,
  pageSize,
  search,
  sort,
  order,
  category,
  subcategory,
  manufacturer,
  type,
  from,
  to,
}: ListExpensesParams): Promise<Paginated<Expense>> {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (search) query.set('search', search);
  if (sort) query.set('sort', sort);
  if (order) query.set('order', order);
  if (category !== undefined) query.set('category', category);
  if (subcategory !== undefined) query.set('subcategory', subcategory);
  if (manufacturer !== undefined) query.set('manufacturer', manufacturer);
  if (type) query.set('type', type);
  if (from) query.set('from', from);
  if (to) query.set('to', to);
  return apiRequest(`/expenses?${query}`);
}

export function listExpenseLines(): Promise<ExpenseLineReport[]> {
  return apiRequest('/expenses/line-report');
}

export function getExpense(id: number): Promise<Expense> {
  return apiRequest(`/expenses/${id}`);
}

/**
 * The spending in `period` (both days included), split into restocks vs running costs and
 * compared with as many days just before; without one, this calendar month against last month.
 *
 * @param tags Only costs whose first tag ("Untagged" for none) is one of these count; all without.
 */
export function getExpenseMonthBreakdown(
  period?: DateRange,
  tags?: string[],
): Promise<ExpenseMonthBreakdown> {
  return apiRequest(`/expenses/month-breakdown${periodQuery(period, { tag: tags })}`);
}

export function createExpense(input: ExpenseInput): Promise<Expense> {
  return apiRequest('/expenses', { method: 'POST', json: input });
}

export function updateExpense(id: number, input: ExpenseInput): Promise<Expense> {
  return apiRequest(`/expenses/${id}`, { method: 'PATCH', json: input });
}

export function deleteExpense(id: number): Promise<void> {
  return apiRequest(`/expenses/${id}`, { method: 'DELETE' });
}

export function bulkDeleteExpenses(ids: number[]): Promise<{ deleted: number }> {
  return apiRequest('/expenses/bulk-delete', { method: 'POST', json: { ids } });
}
