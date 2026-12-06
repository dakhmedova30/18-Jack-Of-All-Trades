import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  bulkDeleteExpenses,
  createExpense,
  deleteExpense,
  getExpense,
  listExpenseLines,
  listExpenses,
  updateExpense,
} from '../../api/expenses';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ExpenseScopeNotice } from '../../components/ExpenseScopeNotice';
import { CsvTransfer } from '../../components/CsvTransfer';
import { PlusIcon, TrashIcon } from '../../components/icons';
import { Pagination } from '../../components/Pagination';
import { Select } from '../../components/Select';
import { TagList } from '../../components/TagList';
import { Toolbar } from '../../components/Toolbar';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useExpenses } from '../../hooks/useExpenses';
import { useCurrency } from '../../hooks/useCurrency';
import {
  CURRENCY_CODES,
  EXPENSE_LINE_TYPES,
  type Expense,
  type ExpenseInput,
  type ExpenseLineReport,
  type ExpenseLineType,
  type ExpenseSortField,
  type SortOrder,
} from '../../types';
import { usePreferences } from '../../hooks/usePreferences';
import { formatCents } from '../../utils/money';
import { fetchAllPages } from '../../utils/csv';
import {
  csvId,
  expenseCsvRow,
  expenseInputFromCsv,
  upsertFromCsv,
  EXPENSE_CSV_HEADERS,
  EXPENSE_IMPORT_HEADERS,
} from '../../utils/businessCsv';
import { ExpenseFormModal } from './ExpenseFormModal';
import { ExpenseLineReportView } from './ExpenseLineReport';

const SORTABLE_COLUMNS: { field: ExpenseSortField; label: string; numeric?: boolean }[] = [
  { field: 'id', label: 'ID' },
  { field: 'incurredAt', label: 'Date' },
  { field: 'total', label: 'Total', numeric: true },
  { field: 'tags', label: 'Tags' },
];
const LINES_NAMED_PER_EXPENSE = 2;

/** "Studio rent, flower pot ×10 +1 more": each line's description (or restocked
 *  item's name), the first few named and the rest counted. */
function describeExpenseLines(expense: Expense): string {
  const named = expense.items
    .slice(0, LINES_NAMED_PER_EXPENSE)
    .map((line) => (line.quantity > 1 ? `${line.itemName} ×${line.quantity}` : line.itemName))
    .join(', ');
  const remaining = expense.items.length - LINES_NAMED_PER_EXPENSE;
  return remaining > 0 ? `${named} +${remaining} more` : named;
}

const DEFAULT_SORT: { field: ExpenseSortField; order: SortOrder } = {
  field: 'incurredAt',
  order: 'desc',
};

type FormState = { mode: 'create' } | { mode: 'edit'; expense: Expense } | null;
type DeleteTarget = { kind: 'single'; expense: Expense } | { kind: 'bulk'; ids: number[] } | null;

export function ExpensesPage() {
  const { preferences, formatDate } = usePreferences();
  const currency = useCurrency();
  const [view, setView] = useState<'individual' | 'category' | 'manufacturer'>('individual');
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const search = useDebouncedValue(searchInput.trim());
  const [sort, setSort] = useState(DEFAULT_SORT);
  const [category, setCategory] = useState<string | undefined>();
  const [subcategory, setSubcategory] = useState<string | undefined>();
  const [manufacturer, setManufacturer] = useState<string | undefined>();
  const [type, setType] = useState<ExpenseLineType | undefined>();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [lineReport, setLineReport] = useState<ExpenseLineReport[] | null>(null);
  const [lineReportError, setLineReportError] = useState<string | null>(null);
  const [lineReportLoading, setLineReportLoading] = useState(true);
  const [reportReload, setReportReload] = useState(0);
  const [openExpenseError, setOpenExpenseError] = useState<string | null>(null);
  const invalidDateRange = Boolean(from && to && from > to);
  const {
    data,
    error,
    loading,
    reload: reloadExpenses,
  } = useExpenses({
    page,
    pageSize: preferences.rowsPerPage,
    search,
    sort: sort.field,
    order: sort.order,
    category,
    subcategory,
    manufacturer,
    type,
    from: invalidDateRange ? undefined : from || undefined,
    to: invalidDateRange ? undefined : to || undefined,
  });

  useEffect(() => {
    let cancelled = false;
    listExpenseLines()
      .then((lines) => {
        if (cancelled) return;
        setLineReport(lines);
        setLineReportError(null);
      })
      .catch((error: unknown) => {
        if (!cancelled)
          setLineReportError(
            error instanceof Error ? error.message : 'Could not load expense lines',
          );
      })
      .finally(() => {
        if (!cancelled) setLineReportLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reportReload]);

  function reloadReport() {
    setLineReportLoading(true);
    setReportReload((current) => current + 1);
  }

  // Any add/edit/delete can change the line report, so refresh both together.
  function reload() {
    reloadExpenses();
    reloadReport();
  }

  async function importExpense(record: Record<string, string>) {
    const id = csvId(record);
    const importCurrency = CURRENCY_CODES.find((code) => code === currency) ?? 'CAD';
    const input = expenseInputFromCsv(record, importCurrency);
    return upsertFromCsv(
      id,
      (existingId) => updateExpense(existingId, input),
      () => createExpense(input),
    );
  }

  /** Clicking the current sort column flips its direction; a new column starts ascending. */
  function toggleSort(field: ExpenseSortField) {
    setSort((current) =>
      current.field === field
        ? { field, order: current.order === 'asc' ? 'desc' : 'asc' }
        : { field, order: 'asc' },
    );
    setPage(1);
  }

  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [formState, setFormState] = useState<FormState>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);

  const expenses = data?.data ?? [];
  const expensesTotalCents = expenses.reduce((total, expense) => total + expense.totalCents, 0);
  const allOnPageSelected =
    expenses.length > 0 && expenses.every((expense) => selectedIds.has(expense.id));

  function toggleSelected(id: number) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAllOnPage() {
    setSelectedIds((current) => {
      const next = new Set(current);
      for (const expense of expenses) {
        if (allOnPageSelected) next.delete(expense.id);
        else next.add(expense.id);
      }
      return next;
    });
  }

  async function handleSave(input: ExpenseInput) {
    if (formState?.mode === 'edit') await updateExpense(formState.expense.id, input);
    else await createExpense(input);
    setFormState(null);
    reload();
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    const ids = deleteTarget.kind === 'single' ? [deleteTarget.expense.id] : deleteTarget.ids;

    if (deleteTarget.kind === 'single') await deleteExpense(deleteTarget.expense.id);
    else await bulkDeleteExpenses(ids);

    setSelectedIds((current) => new Set([...current].filter((id) => !ids.includes(id))));
    setDeleteTarget(null);

    // If we just emptied the last page, step back one page instead of showing nothing.
    const removedFromPage = expenses.filter((expense) => ids.includes(expense.id)).length;
    if (page > 1 && removedFromPage === expenses.length) {
      setPage(page - 1);
      reloadReport();
    } else reload();
  }

  const isEmpty = data !== undefined && data.total === 0;
  const reportOptions = useMemo(() => lineReport ?? [], [lineReport]);
  const categories = useMemo(
    () => [...new Set(reportOptions.map((line) => line.category))].sort(),
    [reportOptions],
  );
  const subcategories = useMemo(
    () => [...new Set(reportOptions.map((line) => line.subcategory))].sort(),
    [reportOptions],
  );
  const manufacturers = useMemo(
    () => [...new Set(reportOptions.map((line) => line.manufacturer))].sort(),
    [reportOptions],
  );
  const reportLines = useMemo(
    () =>
      reportOptions.filter((line) => {
        const date = line.incurredAt.slice(0, 10);
        const matchesSearch =
          !search ||
          [
            line.itemName,
            line.expenseDescription,
            line.category,
            line.subcategory,
            line.manufacturer,
            line.type,
            String(line.expenseId),
          ]
            .join(' ')
            .toLowerCase()
            .includes(search.toLowerCase());
        return (
          (category === undefined || line.category === category) &&
          (subcategory === undefined || line.subcategory === subcategory) &&
          (manufacturer === undefined || line.manufacturer === manufacturer) &&
          (!type || line.type === type) &&
          (!from || date >= from) &&
          (!to || date <= to) &&
          !invalidDateRange &&
          matchesSearch
        );
      }),
    [reportOptions, category, subcategory, manufacturer, type, from, to, invalidDateRange, search],
  );

  async function openExpense(id: number) {
    setOpenExpenseError(null);
    try {
      setFormState({ mode: 'edit', expense: await getExpense(id) });
    } catch (error) {
      setOpenExpenseError(error instanceof Error ? error.message : 'Could not open the expense');
    }
  }

  const activeFilterCount = [
    category !== undefined,
    subcategory !== undefined,
    manufacturer !== undefined,
    type !== undefined,
    Boolean(from),
    Boolean(to),
  ].filter(Boolean).length;

  const filters = (
    <>
      <div className="expense-report-controls">
        <div className="filter-field">
          <label htmlFor="expenses-view">View</label>
          <Select
            id="expenses-view"
            value={view}
            onChange={(event) => setView(event.target.value as typeof view)}
          >
            <option value="individual">Individual expenses</option>
            <option value="category">Category / sub-category groups</option>
            <option value="manufacturer">Manufacturer groups</option>
          </Select>
        </div>
        <div className="filter-field">
          <label htmlFor="expense-filter-category">Category</label>
          <Select
            id="expense-filter-category"
            value={category === undefined ? '__all__' : category === '' ? '__blank__' : category}
            onChange={(event) => {
              const value = event.target.value;
              setCategory(value === '__all__' ? undefined : value === '__blank__' ? '' : value);
              setPage(1);
            }}
          >
            <option value="__all__">All categories</option>
            <option value="__blank__">Uncategorized</option>
            {categories.filter(Boolean).map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </Select>
        </div>
        <div className="filter-field">
          <label htmlFor="expense-filter-subcategory">Sub-category</label>
          <Select
            id="expense-filter-subcategory"
            value={
              subcategory === undefined ? '__all__' : subcategory === '' ? '__blank__' : subcategory
            }
            onChange={(event) => {
              const value = event.target.value;
              setSubcategory(value === '__all__' ? undefined : value === '__blank__' ? '' : value);
              setPage(1);
            }}
          >
            <option value="__all__">All sub-categories</option>
            <option value="__blank__">Uncategorized</option>
            {subcategories.filter(Boolean).map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </Select>
        </div>
        <div className="filter-field">
          <label htmlFor="expense-filter-manufacturer">Manufacturer</label>
          <Select
            id="expense-filter-manufacturer"
            value={
              manufacturer === undefined
                ? '__all__'
                : manufacturer === ''
                  ? '__blank__'
                  : manufacturer
            }
            onChange={(event) => {
              const value = event.target.value;
              setManufacturer(value === '__all__' ? undefined : value === '__blank__' ? '' : value);
              setPage(1);
            }}
          >
            <option value="__all__">All manufacturers</option>
            <option value="__blank__">Unspecified</option>
            {manufacturers.filter(Boolean).map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </Select>
        </div>
        <div className="filter-field">
          <label htmlFor="expense-filter-type">Type</label>
          <Select
            id="expense-filter-type"
            value={type ?? ''}
            onChange={(event) => {
              setType((event.target.value || undefined) as ExpenseLineType | undefined);
              setPage(1);
            }}
          >
            <option value="">All types</option>
            {EXPENSE_LINE_TYPES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </Select>
        </div>
        <div className="filter-field">
          <label htmlFor="expense-filter-from">Date from</label>
          <input
            id="expense-filter-from"
            type="date"
            value={from}
            onChange={(event) => {
              setFrom(event.target.value);
              setPage(1);
            }}
          />
        </div>
        <div className="filter-field">
          <label htmlFor="expense-filter-to">Date to</label>
          <input
            id="expense-filter-to"
            type="date"
            value={to}
            onChange={(event) => {
              setTo(event.target.value);
              setPage(1);
            }}
          />
        </div>
        {activeFilterCount > 0 && (
          <button
            type="button"
            className="link-button filter-reset"
            onClick={() => {
              setCategory(undefined);
              setSubcategory(undefined);
              setManufacturer(undefined);
              setType(undefined);
              setFrom('');
              setTo('');
              setPage(1);
            }}
          >
            Reset
          </button>
        )}
      </div>
    </>
  );

  return (
    <section className="page">
      <div>
        <h1>Expenses</h1>
        <ExpenseScopeNotice />
        <p className="muted">A recap of expenses made over the chosen date range.</p>
      </div>

      <Toolbar
        selectedCount={selectedIds.size}
        onAdd={() => setFormState({ mode: 'create' })}
        onDelete={() => setDeleteTarget({ kind: 'bulk', ids: [...selectedIds] })}
        search={
          <div className="search">
            <input
              id="expenses-search"
              type="search"
              placeholder="Search"
              value={searchInput}
              onChange={(event) => {
                setSearchInput(event.target.value);
                setPage(1);
              }}
              aria-label="Search expenses by tag, item or line details"
            />
          </div>
        }
        filters={filters}
        activeFilterCount={activeFilterCount}
        transfer={
          <CsvTransfer
            filename="expenses"
            headers={EXPENSE_CSV_HEADERS}
            loadRows={() =>
              fetchAllPages((requestedPage, pageSize) =>
                listExpenses({ page: requestedPage, pageSize }),
              )
            }
            exportRow={expenseCsvRow}
            importHeaders={EXPENSE_IMPORT_HEADERS}
            importRow={importExpense}
            onImported={reload}
          />
        }
      />

      {invalidDateRange && (
        <p className="form-error" role="alert">
          The start date must be on or before the end date.
        </p>
      )}

      {error && (
        <div className="banner banner--error" role="alert">
          {error}{' '}
          <button type="button" className="link-button" onClick={reload}>
            Retry
          </button>
        </div>
      )}
      {openExpenseError && (
        <div className="banner banner--error" role="alert">
          {openExpenseError}
        </div>
      )}
      {lineReportError && view !== 'individual' && (
        <div className="banner banner--error" role="alert">
          {lineReportError}{' '}
          <button type="button" className="link-button" onClick={reload}>
            Retry
          </button>
        </div>
      )}

      {view === 'individual' ? (
        <div className={`table-wrap${loading && data ? ' is-loading' : ''}`}>
          <table className="table">
            <thead>
              <tr>
                <th className="table__check">
                  <input
                    type="checkbox"
                    checked={allOnPageSelected}
                    onChange={toggleSelectAllOnPage}
                    aria-label="Select all expenses on this page"
                  />
                </th>
                {SORTABLE_COLUMNS.map(({ field, label, numeric }) => {
                  const active = sort.field === field;
                  return (
                    <Fragment key={field}>
                      <th
                        className={numeric ? 'numeric' : undefined}
                        aria-sort={
                          active ? (sort.order === 'asc' ? 'ascending' : 'descending') : 'none'
                        }
                      >
                        <button
                          type="button"
                          className={`sort-button${active ? ' is-active' : ''}`}
                          onClick={() => toggleSort(field)}
                        >
                          {label}
                          <span className="sort-button__arrow" aria-hidden="true">
                            {active ? (sort.order === 'asc' ? '▲' : '▼') : '↕'}
                          </span>
                        </button>
                      </th>
                      {/* Description sits between Date and Total; it isn't sortable. */}
                      {field === 'incurredAt' && <th>Description</th>}
                    </Fragment>
                  );
                })}
                <th className="table__action">Delete</th>
              </tr>
            </thead>
            <tbody>
              {expenses.map((expense) => (
                <tr
                  key={expense.id}
                  className="table__row"
                  tabIndex={0}
                  aria-label={`Edit expense ${expense.id}`}
                  onClick={() => setFormState({ mode: 'edit', expense })}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      setFormState({ mode: 'edit', expense });
                    }
                  }}
                >
                  <td className="table__check" onClick={(event) => event.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selectedIds.has(expense.id)}
                      onChange={() => toggleSelected(expense.id)}
                      aria-label={`Select expense ${expense.id}`}
                    />
                  </td>
                  <td>{expense.id}</td>
                  <td className="table__nowrap">{formatDate(expense.incurredAt)}</td>
                  <td className="expense-description">{describeExpenseLines(expense)}</td>
                  <td className="numeric">{formatCents(expense.totalCents, currency)}</td>
                  <td>
                    <TagList tags={expense.tags} />
                  </td>
                  <td className="table__action">
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Delete expense ${expense.id}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        setDeleteTarget({ kind: 'single', expense });
                      }}
                    >
                      <TrashIcon />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            {expenses.length > 0 && (
              <tfoot>
                <tr>
                  <td />
                  <td colSpan={3}>
                    Totals (this page) · {expenses.length}{' '}
                    {expenses.length === 1 ? 'expense' : 'expenses'}
                  </td>
                  <td className="numeric">{formatCents(expensesTotalCents, currency)}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            )}
          </table>

          {!data && loading && <p className="empty-state">Loading…</p>}
          {isEmpty && !search && (
            <div className="empty-state">
              <p>Add a new expense into the table</p>
              <button
                type="button"
                className="button"
                onClick={() => setFormState({ mode: 'create' })}
              >
                Add <PlusIcon />
              </button>
            </div>
          )}
          {isEmpty && search && <p className="empty-state">No expenses match “{search}”.</p>}
        </div>
      ) : (
        <div className={lineReportLoading ? 'is-loading' : undefined}>
          {lineReportLoading && !lineReport && (
            <p className="empty-state">Loading expense lines…</p>
          )}
          {!lineReportLoading && reportLines.length === 0 && (
            <p className="empty-state">
              {invalidDateRange
                ? 'Choose a valid date range.'
                : 'No expense lines match these filters.'}
            </p>
          )}
          {reportLines.length > 0 && (
            <>
              <p className="muted">{reportLines.length} matching line(s)</p>
              <ExpenseLineReportView
                lines={reportLines}
                mode={view}
                currency={currency}
                formatDate={formatDate}
                selectedIds={selectedIds}
                onToggleExpense={toggleSelected}
                onOpenExpense={openExpense}
              />
            </>
          )}
        </div>
      )}

      {view === 'individual' && data && (
        <Pagination page={data.page} totalPages={data.totalPages} onPageChange={setPage} />
      )}

      {formState && (
        <ExpenseFormModal
          expense={formState.mode === 'edit' ? formState.expense : undefined}
          onCancel={() => setFormState(null)}
          onSubmit={handleSave}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="Delete confirmation"
          message={
            deleteTarget.kind === 'single'
              ? `Do you want to delete expense #${deleteTarget.expense.id}? Any restock it made will be undone.`
              : `Do you want to delete ${deleteTarget.ids.length} selected expense(s)? Any restock they made will be undone.`
          }
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </section>
  );
}
