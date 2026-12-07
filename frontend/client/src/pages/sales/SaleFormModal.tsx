import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { createChannel, listChannels } from '../../api/channels';
import { usePreferences } from '../../hooks/usePreferences';
import { useCurrency } from '../../hooks/useCurrency';
import { listItems } from '../../api/items';
import { getErrorMessage } from '../../api/http';
import { Modal } from '../../components/Modal';
import { PlusIcon, TrashIcon } from '../../components/icons';
import { DescriptionRow } from '../../components/DescriptionRow';
import { Select } from '../../components/Select';
import { SelectWithAddRow } from '../../components/SelectWithAddRow';
import {
  dateInputValueToIso,
  isoToDateInputValue,
  latestRecordDate,
  recordDateError,
} from '../../utils/date';
import { describeLines } from '../../utils/describeLines';
import { formatCents } from '../../utils/money';
import type { Channel, Item, Sale, SaleInput } from '../../types';

interface SaleFormModalProps {
  /** Pass a sale to edit it ("Modify sale"); omit to record one ("Add sale"). */
  sale?: Sale;
  onCancel: () => void;
  onSubmit: (input: SaleInput) => Promise<void>;
}

interface LineState {
  key: string;
  itemId: string;
  quantity: string;
}

let nextKey = 0;
function newLine(itemId = '', quantity = '1'): LineState {
  nextKey += 1;
  return { key: `line-${nextKey}`, itemId, quantity };
}

function linesFromSale(sale?: Sale): LineState[] {
  if (!sale || sale.items.length === 0) return [newLine()];
  return sale.items.map((item) =>
    newLine(item.itemId === null ? '' : String(item.itemId), String(item.quantity)),
  );
}

export function SaleFormModal({ sale, onCancel, onSubmit }: SaleFormModalProps) {
  const isEditing = sale !== undefined;
  const accountCurrency = useCurrency();
  // A saved sale stays in the currency it was recorded in. In a list row `currency` is the account
  // currency its total was converted to for display, so the lines' own currency is `originalCurrency`.
  const currency = sale?.originalCurrency ?? accountCurrency;
  // When a sale is edited, the server keeps the price each item already had on it.
  const savedPrices = useMemo(
    () =>
      new Map(
        (sale?.items ?? []).flatMap((line) =>
          line.itemId === null ? [] : [[line.itemId, line.unitPriceCents] as const],
        ),
      ),
    [sale],
  );

  const [items, setItems] = useState<Item[] | null>(null);
  const [itemsError, setItemsError] = useState<string | null>(null);
  const itemById = useMemo(() => new Map((items ?? []).map((item) => [item.id, item])), [items]);

  const [channels, setChannels] = useState<Channel[] | null>(null);
  const [channelsError, setChannelsError] = useState<string | null>(null);
  const { preferences } = usePreferences();
  // A new sale starts on the default channel from Settings (checked against the list once it loads).
  const [channelId, setChannelId] = useState(() =>
    sale?.channel
      ? String(sale.channel.id)
      : sale
        ? ''
        : String(preferences.defaultChannelId ?? ''),
  );
  const [channelError, setChannelError] = useState<string | null>(null);

  const [date, setDate] = useState(() => (sale ? isoToDateInputValue(sale.soldAt) : ''));
  // null = follow the items ("Flower Print x 2"); a string = the user's own text.
  // An existing sale whose description is blank or was never changed keeps following its items.
  const [customDescription, setCustomDescription] = useState<string | null>(() =>
    sale?.description && sale.description !== describeLines(sale.items) ? sale.description : null,
  );
  const [lines, setLines] = useState<LineState[]>(() => linesFromSale(sale));
  const [hasUnsavedInput, setHasUnsavedInput] = useState(false);
  const [dateError, setDateError] = useState<string | null>(null);
  const [lineErrors, setLineErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    listItems({ page: 1, pageSize: 100 })
      .then((page) => setItems(page.data))
      .catch((error: unknown) => setItemsError(getErrorMessage(error)));
    listChannels()
      .then((list) => {
        setChannels(list);
        setChannelId((current) =>
          current && !list.some((channel) => String(channel.id) === current) ? '' : current,
        );
      })
      .catch((error: unknown) => setChannelsError(getErrorMessage(error)));
  }, []);

  function updateLine(key: string, changes: Partial<LineState>) {
    setHasUnsavedInput(true);
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...changes } : line)),
    );
    setLineErrors((current) => ({ ...current, [key]: '' }));
  }

  function addLine() {
    setHasUnsavedInput(true);
    setLines((current) => [...current, newLine()]);
  }

  function removeLine(key: string) {
    setHasUnsavedInput(true);
    setLines((current) =>
      current.length > 1 ? current.filter((line) => line.key !== key) : current,
    );
  }

  function handleCancel() {
    if (
      hasUnsavedInput &&
      !window.confirm('You have unsaved information. Are you sure you want to discard it?')
    ) {
      return;
    }
    onCancel();
  }

  /** The price the server will use, or null for an item priced in another currency: it's converted when saved. */
  function unitPriceCents(item: Item): number | null {
    const saved = savedPrices.get(item.id);
    if (saved !== undefined) return saved;
    return item.currency === currency ? item.unitPriceCents : null;
  }

  function lineTotalCents(line: LineState): number | null {
    const item = itemById.get(Number(line.itemId));
    const quantity = Number(line.quantity);
    if (!item || !Number.isInteger(quantity) || quantity <= 0) return null;
    const price = unitPriceCents(item);
    return price === null ? null : price * quantity;
  }

  const grandTotalCents = lines.reduce((sum, line) => sum + (lineTotalCents(line) ?? 0), 0);
  const convertedOnSave = lines.some((line) => {
    const item = itemById.get(Number(line.itemId));
    return item !== undefined && unitPriceCents(item) === null;
  });

  const autoDescription = describeLines(
    lines.flatMap((line) => {
      const item = itemById.get(Number(line.itemId));
      const quantity = Number(line.quantity);
      return item && Number.isInteger(quantity) && quantity > 0
        ? [{ itemName: item.name, quantity }]
        : [];
    }),
  );

  function validate(): SaleInput | null {
    const dateProblem = recordDateError(date);
    const soldAt = dateProblem ? null : dateInputValueToIso(date);
    setDateError(dateProblem);
    setChannelError(channelId ? null : 'Pick a channel');

    const errors: Record<string, string> = {};
    const parsedLines = lines.map((line) => {
      const itemId = Number(line.itemId);
      const quantity = Number(line.quantity);
      if (!line.itemId || !itemById.has(itemId)) errors[line.key] = 'Pick an item';
      else if (!Number.isInteger(quantity) || quantity <= 0)
        errors[line.key] = 'Enter a whole number, 1 or more';
      return { itemId, quantity };
    });
    setLineErrors(errors);

    if (!soldAt || !channelId || Object.keys(errors).length > 0) return null;
    return {
      soldAt,
      channelId: Number(channelId),
      // Blank lets the server describe it from the items, the same text as autoDescription.
      description: customDescription?.trim() ?? '',
      // Channel replaced tags in this form; keep any an older sale already has.
      tags: sale?.tags ?? [],
      items: parsedLines,
    };
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const input = validate();
    if (!input) return;

    setSubmitting(true);
    setSubmitError(null);
    try {
      await onSubmit(input);
    } catch (error) {
      setSubmitError(getErrorMessage(error));
      setSubmitting(false);
    }
  }

  return (
    <Modal
      title={isEditing ? 'Modify Sale' : 'Add Sale'}
      onClose={handleCancel}
      footer={
        <>
          <button type="button" className="button button--ghost" onClick={handleCancel}>
            Cancel
          </button>
          <button
            type="submit"
            form="sale-form"
            className="button"
            disabled={submitting || !items || !channels}
          >
            {submitting ? 'Saving…' : 'Save'}
          </button>
        </>
      }
    >
      <form id="sale-form" className="item-form" onSubmit={handleSubmit} noValidate>
        <DescriptionRow
          id="sale-description"
          customDescription={customDescription}
          onChange={(value) => {
            setHasUnsavedInput(true);
            setCustomDescription(value);
          }}
          autoDescription={autoDescription}
          placeholder="Add a description (optional)"
        />

        <div className="sale-lines">
          {itemsError && <p className="form-error">Could not load items: {itemsError}</p>}

          {items &&
            lines.map((line, index) => {
              const total = lineTotalCents(line);
              const errorId = `${line.key}-error`;
              return (
                <fieldset className="sale-line" key={line.key}>
                  <legend className="visually-hidden">Sale item {index + 1}</legend>
                  <span className="sale-line__index" aria-hidden="true">
                    {index + 1}
                  </span>

                  <div className="sale-line__field">
                    <label htmlFor={`${line.key}-item`}>
                      Item
                      <span className="required-marker" aria-hidden="true">
                        {' '}
                        *
                      </span>
                    </label>
                    <Select
                      id={`${line.key}-item`}
                      value={line.itemId}
                      onChange={(event) => updateLine(line.key, { itemId: event.target.value })}
                      required
                      aria-invalid={lineErrors[line.key] ? true : undefined}
                      aria-describedby={lineErrors[line.key] ? errorId : undefined}
                    >
                      <option value="">Select…</option>
                      {items.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name} — {formatCents(item.unitPriceCents, item.currency)} (
                          {item.quantity} in stock)
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="sale-line__field sale-line__field--qty">
                    <label htmlFor={`${line.key}-qty`}>
                      Qty
                      <span className="required-marker" aria-hidden="true">
                        {' '}
                        *
                      </span>
                    </label>
                    <input
                      id={`${line.key}-qty`}
                      value={line.quantity}
                      onChange={(event) => updateLine(line.key, { quantity: event.target.value })}
                      inputMode="numeric"
                      required
                      aria-invalid={lineErrors[line.key] ? true : undefined}
                      aria-describedby={lineErrors[line.key] ? errorId : undefined}
                    />
                  </div>

                  <div className="sale-line__field sale-line__field--total">
                    <span className="sale-line__total-label">Total</span>
                    <span>{total === null ? '—' : formatCents(total, currency)}</span>
                  </div>

                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Remove line ${index + 1}`}
                    onClick={() => removeLine(line.key)}
                    disabled={lines.length === 1}
                  >
                    <TrashIcon />
                  </button>

                  {lineErrors[line.key] && (
                    <span id={errorId} className="field-error sale-line__error" aria-live="polite">
                      {lineErrors[line.key]}
                    </span>
                  )}
                </fieldset>
              );
            })}

          {!items && !itemsError && <p className="muted">Loading items…</p>}

          <button
            type="button"
            className="button button--secondary sale-lines__add"
            onClick={addLine}
          >
            Add another item <PlusIcon />
          </button>
        </div>

        <div className="sale-total">
          <span>Total</span>
          <span>{convertedOnSave ? '—' : formatCents(grandTotalCents, currency)}</span>
        </div>
        {convertedOnSave && (
          <p className="muted">
            This sale is in {currency}, so items priced in another currency are converted when you
            save.
          </p>
        )}

        <div className="form-row">
          <label htmlFor="sale-date">
            Date
            <span className="required-marker" aria-hidden="true">
              {' '}
              *
            </span>
          </label>
          <div className="form-row__control">
            <input
              id="sale-date"
              type="date"
              max={latestRecordDate()}
              value={date}
              onChange={(event) => {
                setHasUnsavedInput(true);
                setDate(event.target.value);
                setDateError(null);
              }}
              required
              aria-invalid={dateError ? true : undefined}
              aria-describedby={dateError ? 'sale-date-error' : undefined}
            />
            {dateError && (
              <span id="sale-date-error" className="field-error" aria-live="polite">
                {dateError}
              </span>
            )}
          </div>
        </div>

        <SelectWithAddRow
          id="sale-channel"
          label="Channel"
          required
          noun="channel"
          options={
            channels?.map((channel) => ({ value: String(channel.id), label: channel.name })) ?? null
          }
          loadError={channelsError}
          value={channelId}
          onChange={(value) => {
            setHasUnsavedInput(true);
            setChannelId(value);
            setChannelError(null);
          }}
          onAdd={async (name) => {
            const channel = await createChannel(name);
            setChannels((current) => [...(current ?? []), channel]);
            return String(channel.id);
          }}
          error={channelError}
          maxLength={40}
          placeholder="e.g. Etsy"
        />

        {/* A new sale has no ID until it's saved, so only show it when editing. */}
        {sale && (
          <div className="form-row">
            <span className="form-row__label">ID</span>
            <span className="form-row__static">{sale.id}</span>
          </div>
        )}

        {submitError && (
          <p className="form-error" role="alert">
            {submitError}
          </p>
        )}
      </form>
    </Modal>
  );
}
