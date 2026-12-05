import { useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { listChannels } from '../../api/channels';
import {
  createOnlineExpense,
  deleteOnlineMonths,
  listOnlineExpenses,
  listOnlineMonths,
} from '../../api/onlineShop';
import { createSale } from '../../api/sales';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { AnchoredPopup } from '../../components/AnchoredPopup';
import { ChevronDownIcon, PlusIcon, TrashIcon } from '../../components/icons';
import { Select } from '../../components/Select';
import { Toolbar } from '../../components/Toolbar';
import { useCurrency } from '../../hooks/useCurrency';
import { useLoad } from '../../hooks/useLoad';
import {
  CURRENCY_CODES,
  type CurrencyCode,
  type OnlineExpenseInput,
  type SaleInput,
} from '../../types';
import { formatCents } from '../../utils/money';
import { MarketSaleFormModal } from '../markets/MarketSaleFormModal';
import { OnlineExpenseFormModal } from './OnlineExpenseFormModal';

export function formatMonth(month: string): string {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 1, 1)).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

type FormState = 'sale' | 'expense' | null;

export function OnlineShopPage() {
  const businessCurrency = useCurrency() as CurrencyCode;
  const [currency, setCurrency] = useState<CurrencyCode>(businessCurrency);
  const { data, error, loading, reload } = useLoad(() => listOnlineMonths(currency), [currency]);
  const expenses = useLoad(() => listOnlineExpenses());
  const channels = useLoad(listChannels);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [formState, setFormState] = useState<FormState>(null);
  const [deleteMonths, setDeleteMonths] = useState<string[] | null>(null);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const addMenuTriggerRef = useRef<HTMLButtonElement>(null);
  const addMenuId = useId();

  const months = data ?? [];
  const today = new Date().toISOString().slice(0, 10);
  const allSelected = months.length > 0 && months.every((entry) => selected.has(entry.month));
  const knownTags = [...new Set((expenses.data ?? []).flatMap((expense) => expense.tags))];

  const totals = months.reduce(
    (acc, m) => ({
      sales: acc.sales + m.salesCount,
      expenses: acc.expenses + m.expensesCents,
      revenue: acc.revenue + m.revenueCents,
      profit: acc.profit + m.profitCents,
    }),
    { sales: 0, expenses: 0, revenue: 0, profit: 0 },
  );
  const perSale = totals.sales > 0 ? Math.round(totals.revenue / totals.sales) : 0;

  function toggleSelected(month: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(month)) next.delete(month);
      else next.add(month);
      return next;
    });
  }

  function reloadAll() {
    reload();
    expenses.reload();
  }

  async function handleSaveSale(input: SaleInput) {
    await createSale(input);
    setFormState(null);
    reloadAll();
  }

  async function handleSaveExpense(input: OnlineExpenseInput) {
    await createOnlineExpense(input);
    setFormState(null);
    reloadAll();
  }

  async function handleConfirmDelete() {
    if (!deleteMonths) return;
    await deleteOnlineMonths(deleteMonths);
    setSelected(
      (current) => new Set([...current].filter((month) => !deleteMonths.includes(month))),
    );
    setDeleteMonths(null);
    reloadAll();
  }

  function closeAddMenu() {
    setAddMenuOpen(false);
  }

  return (
    <section className="page">
      <div>
        <h1>Online Shop</h1>
        <p className="muted">
          Months are built from your Online sales and expenses. Open a month to see or change them.
        </p>
      </div>
      {channels.data && !channels.data.some((channel) => channel.isOnline) && (
        <p className="banner banner--error" role="alert">
          Choose your Online Shop channel in Settings &gt; Preferences to see its sales.
        </p>
      )}
      {channels.error && (
        <p className="banner banner--error" role="alert">
          {channels.error}
        </p>
      )}

      <div className="online-shop-toolbar">
        <Toolbar
          selectedCount={selected.size}
          onDelete={() => setDeleteMonths([...selected])}
          actionItems={
            <>
              <button
                ref={addMenuTriggerRef}
                type="button"
                className="button toolbar__add toolbar__add--menu toolbar__add-menu-trigger"
                aria-expanded={addMenuOpen}
                aria-label="Add"
                aria-controls={addMenuId}
                title="Add"
                onClick={() => setAddMenuOpen((open) => !open)}
              >
                <span>Add</span>
                <PlusIcon className="toolbar__add-menu-plus" aria-hidden="true" />
                <ChevronDownIcon aria-hidden="true" />
              </button>
              <AnchoredPopup
                triggerRef={addMenuTriggerRef}
                open={addMenuOpen}
                onClose={closeAddMenu}
                className="toolbar__transfer-menu toolbar__add-menu"
                id={addMenuId}
                role="group"
                ariaLabel="Add"
                closeOnSelection
              >
                <button
                  type="button"
                  className="button button--ghost"
                  disabled={!channels.data?.some((channel) => channel.isOnline)}
                  onClick={() => {
                    closeAddMenu();
                    setFormState('sale');
                  }}
                >
                  Sale
                </button>
                <button
                  type="button"
                  className="button button--ghost"
                  onClick={() => {
                    closeAddMenu();
                    setFormState('expense');
                  }}
                >
                  Expense
                </button>
              </AnchoredPopup>
              <label className="online-shop-toolbar__currency">
                <span>Show amounts in</span>
                <Select
                  id="online-shop-display-currency"
                  value={currency}
                  onChange={(event) => setCurrency(event.target.value as CurrencyCode)}
                  aria-label="Display currency"
                >
                  {CURRENCY_CODES.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </Select>
              </label>
            </>
          }
        />
      </div>

      {error && (
        <div className="banner banner--error" role="alert">
          {error}{' '}
          <button type="button" className="link-button" onClick={reload}>
            Retry
          </button>
        </div>
      )}

      <div className={`table-wrap${loading && data ? ' is-loading' : ''}`}>
        <table className="table">
          <thead>
            <tr>
              <th className="table__check">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={() =>
                    setSelected(
                      allSelected ? new Set() : new Set(months.map((entry) => entry.month)),
                    )
                  }
                  aria-label="Select all months"
                />
              </th>
              <th>Month</th>
              <th className="numeric">Sales</th>
              <th className="numeric">Expenses</th>
              <th className="numeric">Revenue</th>
              <th className="numeric">Profit</th>
              <th className="table__action">Delete</th>
            </tr>
          </thead>
          <tbody>
            {months.map((entry) => (
              <tr key={entry.month}>
                <td className="table__check">
                  <input
                    type="checkbox"
                    checked={selected.has(entry.month)}
                    onChange={() => toggleSelected(entry.month)}
                    aria-label={`Select ${formatMonth(entry.month)}`}
                  />
                </td>
                <td className="table__nowrap">
                  <Link to={`/sales/online/${entry.month}`}>{formatMonth(entry.month)}</Link>
                </td>
                <td className="numeric">{entry.salesCount}</td>
                <td className="numeric">{formatCents(entry.expensesCents, entry.currency)}</td>
                <td className="numeric">{formatCents(entry.revenueCents, entry.currency)}</td>
                <td className="numeric">{formatCents(entry.profitCents, entry.currency)}</td>
                <td className="table__action">
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Delete ${formatMonth(entry.month)}`}
                    onClick={() => setDeleteMonths([entry.month])}
                  >
                    <TrashIcon />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
          {months.length > 0 && (
            <tfoot>
              <tr>
                <th scope="row" colSpan={2}>
                  Total ({currency})
                </th>
                <td className="numeric">{totals.sales}</td>
                <td className="numeric">{formatCents(totals.expenses, currency)}</td>
                <td className="numeric">{formatCents(totals.revenue, currency)}</td>
                <td className="numeric">{formatCents(totals.profit, currency)}</td>
                <td />
              </tr>
              <tr>
                <th scope="row" colSpan={5}>
                  Revenue per sale
                </th>
                <td className="numeric">{formatCents(perSale, currency)}</td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>

        {!data && loading && <p className="empty-state">Loading…</p>}
        {data && months.length === 0 && (
          <div className="empty-state">
            <p>Add a sale or an expense to start your first month</p>
          </div>
        )}
      </div>

      {formState === 'sale' && (
        <MarketSaleFormModal
          target={{
            marketId: null,
            commissionId: null,
            miscId: null,
            channelName: 'online',
            onlineChannel: true,
            title: 'Add online sale',
            currency,
            defaultDate: today,
          }}
          onCancel={() => setFormState(null)}
          onSubmit={handleSaveSale}
        />
      )}
      {formState === 'expense' && (
        <OnlineExpenseFormModal
          defaultDate={today}
          knownTags={knownTags}
          onCancel={() => setFormState(null)}
          onSubmit={handleSaveExpense}
        />
      )}

      {deleteMonths && (
        <ConfirmDialog
          title="Delete confirmation"
          message={`Do you want to delete ${deleteMonths.length} selected month(s)? All their online sales and expenses are deleted too, and the items sold return to stock.`}
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeleteMonths(null)}
        />
      )}
    </section>
  );
}
