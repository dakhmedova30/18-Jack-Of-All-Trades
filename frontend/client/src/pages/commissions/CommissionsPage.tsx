import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  bulkDeleteCommissions,
  bulkDeleteUnassignedCommissionExpenses,
  createCommission,
  deleteCommission,
  deleteUnassignedCommissionExpense,
  listCommissions,
  listUnassignedCommissionExpenses,
  updateCommission,
} from '../../api/commissions';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { PlusIcon, TrashIcon } from '../../components/icons';
import { TagList } from '../../components/TagList';
import { Toolbar } from '../../components/Toolbar';
import { useCurrency } from '../../hooks/useCurrency';
import { useLoad } from '../../hooks/useLoad';
import { usePreferences } from '../../hooks/usePreferences';
import type { Commission, CommissionExpense, CommissionInput } from '../../types';
import { formatCents } from '../../utils/money';
import { matchesSearch } from '../../utils/search';
import { CommissionFormModal } from './CommissionFormModal';

type FormState = { kind: 'create' } | { kind: 'edit'; commission: Commission } | null;
type DeleteTarget =
  | { kind: 'commissions'; commissions: Commission[] }
  | { kind: 'expenses'; expenses: CommissionExpense[] }
  | null;

export function CommissionsPage() {
  const { data, error, loading, reload } = useLoad(listCommissions);
  const orphanedExpenses = useLoad(listUnassignedCommissionExpenses);
  const { formatDate } = usePreferences();
  const accountCurrency = useCurrency();
  const [searchInput, setSearchInput] = useState('');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [selectedOrphanExpenses, setSelectedOrphanExpenses] = useState<Set<number>>(new Set());
  const [formState, setFormState] = useState<FormState>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);
  const commissions = data ?? [];
  const detachedExpenses = orphanedExpenses.data ?? [];
  const hasSearch = searchInput.trim() !== '';
  const visibleCommissions = commissions.filter((commission) =>
    matchesSearch(
      searchInput,
      commission.name,
      commission.contact,
      commission.request,
      commission.receivedOn,
      commission.deadline,
      formatDate(commission.receivedOn),
      formatDate(commission.deadline),
      commission.currency,
      ...commission.tags,
    ),
  );
  const visibleDetachedExpenses = detachedExpenses.filter((expense) =>
    matchesSearch(
      searchInput,
      expense.description,
      expense.category,
      expense.spentOn,
      formatDate(expense.spentOn),
      expense.currency,
      ...expense.tags,
    ),
  );
  const noCommissionMatches =
    hasSearch && data !== undefined && !loading && visibleCommissions.length === 0;
  const noDetachedExpenseMatches =
    hasSearch &&
    orphanedExpenses.data !== undefined &&
    !orphanedExpenses.loading &&
    visibleDetachedExpenses.length === 0;
  const allSelected =
    visibleCommissions.length > 0 &&
    visibleCommissions.every((commission) => selected.has(commission.id));
  const allDetachedExpensesSelected =
    visibleDetachedExpenses.length > 0 &&
    visibleDetachedExpenses.every((expense) => selectedOrphanExpenses.has(expense.id));
  const knownTags = [...new Set(commissions.flatMap((commission) => commission.tags))];
  const currency = commissions[0]?.currency ?? accountCurrency;
  const totals = commissions.reduce(
    (acc, commission) => ({
      expenses: acc.expenses + commission.expensesCents,
      revenue: acc.revenue + commission.revenueCents,
      tips: acc.tips + (Number.isFinite(commission.tipsCents) ? commission.tipsCents : 0),
      profit: acc.profit + commission.profitCents,
    }),
    { expenses: 0, revenue: 0, tips: 0, profit: 0 },
  );

  function toggle(id: number) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function save(input: CommissionInput) {
    if (formState?.kind === 'edit') await updateCommission(formState.commission.id, input);
    else await createCommission(input);
    setFormState(null);
    reload();
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    if (deleteTarget.kind === 'commissions') {
      const ids = deleteTarget.commissions.map((commission) => commission.id);
      if (ids.length === 1) await deleteCommission(ids[0]);
      else await bulkDeleteCommissions(ids);
      setSelected((current) => new Set([...current].filter((id) => !ids.includes(id))));
    } else {
      const ids = deleteTarget.expenses.map((expense) => expense.id);
      if (ids.length === 1) await deleteUnassignedCommissionExpense(ids[0]);
      else await bulkDeleteUnassignedCommissionExpenses(ids);
      setSelectedOrphanExpenses(
        (current) => new Set([...current].filter((id) => !ids.includes(id))),
      );
    }
    setDeleteTarget(null);
    reload();
    orphanedExpenses.reload();
  }

  return (
    <section className="page">
      <div>
        <h1>Commissions</h1>
        <p className="muted">
          Track requests, deadlines, itemized sales and expenses for each commission.
        </p>
      </div>
      <Toolbar
        search={
          <div className="search">
            <input
              type="search"
              value={searchInput}
              onChange={(event) => {
                setSearchInput(event.target.value);
                setSelected(new Set());
                setSelectedOrphanExpenses(new Set());
                setDeleteTarget(null);
              }}
              aria-label="Search commissions"
              placeholder="Search"
            />
          </div>
        }
        onAdd={() => setFormState({ kind: 'create' })}
        selectedCount={selected.size}
        onDelete={() =>
          setDeleteTarget({
            kind: 'commissions',
            commissions: commissions.filter((commission) => selected.has(commission.id)),
          })
        }
      />
      {hasSearch && (
        <p className="muted">Totals include all loaded commissions, not just matches.</p>
      )}
      {error && (
        <div className="banner banner--error" role="alert">
          {error}{' '}
          <button type="button" className="link-button" onClick={reload}>
            Retry
          </button>
        </div>
      )}
      <div className={`table-wrap${loading && data ? ' is-loading' : ''}`}>
        <table className="table table--horizontal-scroll">
          <thead>
            <tr>
              <th className="table__check">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={() =>
                    setSelected(
                      allSelected
                        ? new Set()
                        : new Set(visibleCommissions.map((entry) => entry.id)),
                    )
                  }
                  aria-label="Select all commissions"
                />
              </th>
              <th>ID</th>
              <th>Name</th>
              <th>Contact</th>
              <th>Request</th>
              <th>Date received</th>
              <th>Deadline</th>
              <th>Tags</th>
              <th className="numeric">Expenses</th>
              <th className="numeric">Revenue</th>
              <th className="numeric">Tips</th>
              <th className="numeric">Profit</th>
              <th className="table__action">Delete</th>
            </tr>
          </thead>
          <tbody>
            {visibleCommissions.map((commission) => (
              <tr
                key={commission.id}
                className="table__row"
                tabIndex={0}
                aria-label={`Edit ${commission.name}`}
                onClick={() => setFormState({ kind: 'edit', commission })}
                onKeyDown={(event) => {
                  if (event.target !== event.currentTarget) return;
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    setFormState({ kind: 'edit', commission });
                  }
                }}
              >
                <td className="table__check" onClick={(event) => event.stopPropagation()}>
                  <input
                    type="checkbox"
                    checked={selected.has(commission.id)}
                    onChange={() => toggle(commission.id)}
                    aria-label={`Select ${commission.name}`}
                  />
                </td>
                <td>{commission.id}</td>
                <td>
                  <Link
                    to={`/sales/commissions/${commission.id}`}
                    onClick={(event) => event.stopPropagation()}
                  >
                    {commission.name}
                  </Link>
                </td>
                <td>{commission.contact || <span className="muted">—</span>}</td>
                <td className="table__description" title={commission.request}>
                  {commission.request || <span className="muted">—</span>}
                </td>
                <td className="table__nowrap">{formatDate(commission.receivedOn)}</td>
                <td className="table__nowrap">{formatDate(commission.deadline)}</td>
                <td>
                  <TagList tags={commission.tags} />
                </td>
                <td className="numeric">
                  {formatCents(commission.expensesCents, commission.currency)}
                </td>
                <td className="numeric">
                  {formatCents(commission.revenueCents, commission.currency)}
                </td>
                <td className="numeric">
                  {formatCents(
                    Number.isFinite(commission.tipsCents) ? commission.tipsCents : 0,
                    commission.currency,
                  )}
                </td>
                <td className="numeric">
                  {formatCents(commission.profitCents, commission.currency)}
                </td>
                <td className="table__action">
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Delete ${commission.name}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      setDeleteTarget({ kind: 'commissions', commissions: [commission] });
                    }}
                  >
                    <TrashIcon />
                  </button>
                </td>
              </tr>
            ))}
            {noCommissionMatches && (
              <tr>
                <td className="table__no-matches" colSpan={13}>
                  No matches
                </td>
              </tr>
            )}
          </tbody>
          {commissions.length > 0 && !noCommissionMatches && (
            <tfoot>
              <tr>
                <th scope="row" colSpan={8}>
                  Total ({currency})
                </th>
                <td className="numeric">{formatCents(totals.expenses, currency)}</td>
                <td className="numeric">{formatCents(totals.revenue, currency)}</td>
                <td className="numeric">{formatCents(totals.tips, currency)}</td>
                <td className="numeric">{formatCents(totals.profit, currency)}</td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
        {!data && loading && <p className="empty-state">Loading…</p>}
        {!hasSearch && data && commissions.length === 0 && (
          <div className="empty-state">
            <p>Add your first commission to start tracking requests, sales and expenses</p>
            <button
              type="button"
              className="button"
              onClick={() => setFormState({ kind: 'create' })}
            >
              Add <PlusIcon />
            </button>
          </div>
        )}
      </div>
      {detachedExpenses.length > 0 && (
        <section>
          <h2>Detached commission expenses</h2>
          <p className="muted">
            These expenses were kept when their commission was deleted. They are no longer included
            in a commission total.
          </p>
          <Toolbar
            selectedCount={selectedOrphanExpenses.size}
            onDelete={() =>
              setDeleteTarget({
                kind: 'expenses',
                expenses: visibleDetachedExpenses.filter((expense) =>
                  selectedOrphanExpenses.has(expense.id),
                ),
              })
            }
          />
          <div className="table-wrap">
            <table className="table table--horizontal-scroll">
              <thead>
                <tr>
                  <th className="table__check">
                    <input
                      type="checkbox"
                      checked={allDetachedExpensesSelected}
                      onChange={() =>
                        setSelectedOrphanExpenses(
                          allDetachedExpensesSelected
                            ? new Set()
                            : new Set(visibleDetachedExpenses.map((expense) => expense.id)),
                        )
                      }
                      aria-label="Select all detached expenses"
                    />
                  </th>
                  <th>ID</th>
                  <th>Date</th>
                  <th>Description</th>
                  <th>Category</th>
                  <th>Tags</th>
                  <th>Currency</th>
                  <th className="numeric">Amount</th>
                  <th className="table__action">Delete</th>
                </tr>
              </thead>
              <tbody>
                {visibleDetachedExpenses.map((expense) => (
                  <tr key={expense.id}>
                    <td className="table__check">
                      <input
                        type="checkbox"
                        checked={selectedOrphanExpenses.has(expense.id)}
                        onChange={() =>
                          setSelectedOrphanExpenses((current) => {
                            const next = new Set(current);
                            if (next.has(expense.id)) next.delete(expense.id);
                            else next.add(expense.id);
                            return next;
                          })
                        }
                        aria-label={`Select detached expense ${expense.id}`}
                      />
                    </td>
                    <td>{expense.id}</td>
                    <td className="table__nowrap">{formatDate(expense.spentOn)}</td>
                    <td>{expense.description || <span className="muted">—</span>}</td>
                    <td>{expense.category || <span className="muted">—</span>}</td>
                    <td>
                      <TagList tags={expense.tags} />
                    </td>
                    <td>{expense.currency}</td>
                    <td className="numeric">
                      {formatCents(expense.amountCents, expense.currency)}
                    </td>
                    <td className="table__action">
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={`Delete detached expense ${expense.id}`}
                        onClick={() => setDeleteTarget({ kind: 'expenses', expenses: [expense] })}
                      >
                        <TrashIcon />
                      </button>
                    </td>
                  </tr>
                ))}
                {noDetachedExpenseMatches && (
                  <tr>
                    <td className="table__no-matches" colSpan={9}>
                      No matches
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {formState && (
        <CommissionFormModal
          commission={formState.kind === 'edit' ? formState.commission : undefined}
          knownTags={knownTags}
          onCancel={() => setFormState(null)}
          onSubmit={save}
        />
      )}
      {deleteTarget && (
        <ConfirmDialog
          title="Delete confirmation"
          message={
            deleteTarget.kind === 'commissions'
              ? `Delete ${deleteTarget.commissions.length} commission(s)? Linked sales and expenses will be kept and detached.`
              : `Delete ${deleteTarget.expenses.length} detached commission expense(s)?`
          }
          onConfirm={confirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </section>
  );
}
