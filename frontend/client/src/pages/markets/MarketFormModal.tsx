import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, getErrorMessage } from '../../api/http';
import { FormRow } from '../../components/FormRow';
import { Modal } from '../../components/Modal';
import { Select } from '../../components/Select';
import { SelectWithAddRow } from '../../components/SelectWithAddRow';
import { useCurrency } from '../../hooks/useCurrency';
import {
  CURRENCY_CODES,
  MARKET_GOING,
  MARKET_STATUSES,
  type CurrencyCode,
  type Market,
  type MarketGoing,
  type MarketInput,
  type MarketStatus,
} from '../../types';
import { centsToInputValue, MAX_AMOUNT_CENTS, parseDollarsToCents } from '../../utils/money';

interface MarketFormModalProps {
  /** Pass a market to edit it; omit to create one. */
  market?: Market;
  /** Tags already used on other markets, offered in the tag dropdown. */
  knownTags: string[];
  onCancel: () => void;
  onSubmit: (input: MarketInput) => Promise<void>;
}

type Errors = Partial<
  Record<'name' | 'startDate' | 'endDate' | 'tableFee' | 'extra' | 'tags', string>
>;
interface LocationResult {
  label: string;
}

const STATUS_LABELS: Record<MarketStatus, string> = {
  PENDING: 'Pending',
  ACCEPTED: 'Accepted',
  WAITLISTED: 'Waitlisted',
  REJECTED: 'Rejected',
};

const GOING_LABELS: Record<MarketGoing, string> = { PENDING: 'Pending', YES: 'Yes', NO: 'No' };

function parseMoney(raw: string): number | null {
  const cents = parseDollarsToCents(raw);
  return cents !== null && cents >= 0 && cents <= MAX_AMOUNT_CENTS ? cents : null;
}

export function MarketFormModal({ market, knownTags, onCancel, onSubmit }: MarketFormModalProps) {
  const businessCurrency = useCurrency();
  const isEditing = market !== undefined;

  const [name, setName] = useState(market?.name ?? '');
  const [startDate, setStartDate] = useState(market?.startDate ?? '');
  const [endDate, setEndDate] = useState(market?.endDate ?? '');
  const [location, setLocation] = useState(market?.location ?? '');
  const [locationHasBeenEdited, setLocationHasBeenEdited] = useState(false);
  const [locationResults, setLocationResults] = useState<LocationResult[]>([]);
  const [locationSearchError, setLocationSearchError] = useState<string | null>(null);
  const [searchingLocation, setSearchingLocation] = useState(false);
  const [tableFee, setTableFee] = useState(market ? centsToInputValue(market.tableFeeCents) : '');
  const [extra, setExtra] = useState(market ? centsToInputValue(market.extraExpensesCents) : '');
  const [currency, setCurrency] = useState<CurrencyCode>(
    market?.currency ?? (businessCurrency as CurrencyCode),
  );
  const [website, setWebsite] = useState(market?.website ?? '');
  const [status, setStatus] = useState<MarketStatus>(market?.status ?? 'PENDING');
  const [going, setGoing] = useState<MarketGoing>(market?.going ?? 'PENDING');
  const [tags, setTags] = useState<string[]>(market?.tags ?? []);
  const [errors, setErrors] = useState<Errors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [dirty, setDirty] = useState(false);

  function touch<T>(setter: (next: T) => void) {
    return (next: T) => {
      setDirty(true);
      setter(next);
    };
  }

  function handleCancel() {
    if (
      dirty &&
      !window.confirm('You have unsaved information. Are you sure you want to discard it?')
    ) {
      return;
    }
    onCancel();
  }

  useEffect(() => {
    const query = location.trim();
    if (!locationHasBeenEdited || query.length < 3) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearchingLocation(true);
      setLocationSearchError(null);
      try {
        const url = new URL('https://photon.komoot.io/api/');
        url.searchParams.set('limit', '5');
        url.searchParams.set('q', query);
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error(`Address suggestions failed (${response.status})`);
        const body: unknown = await response.json();
        const features =
          typeof body === 'object' &&
          body !== null &&
          'features' in body &&
          Array.isArray(body.features)
            ? body.features
            : [];
        const results = features.flatMap((feature): LocationResult[] => {
          if (typeof feature !== 'object' || feature === null || !('properties' in feature))
            return [];
          const properties = feature.properties;
          if (typeof properties !== 'object' || properties === null) return [];
          const address = ['name', 'housenumber', 'street', 'postcode', 'city', 'state', 'country']
            .flatMap((key) => {
              const value = key in properties ? properties[key] : null;
              return typeof value === 'string' && value.trim() ? [value.trim()] : [];
            })
            .filter((value, index, list) => list.indexOf(value) === index);
          return address.length > 0 ? [{ label: address.join(', ') }] : [];
        });
        setLocationResults(results);
        if (results.length === 0) setLocationSearchError('No matching places found.');
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setLocationSearchError(
          error instanceof Error ? error.message : 'Address suggestions failed',
        );
      } finally {
        if (!controller.signal.aborted) setSearchingLocation(false);
      }
    }, 1000);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [location, locationHasBeenEdited]);

  const tagOptions = [...new Set([...knownTags, ...tags])]
    .filter((tag) => !tags.includes(tag))
    .map((tag) => ({ value: tag, label: tag }));

  function buildInput(): MarketInput | null {
    const found: Errors = {};
    const trimmed = name.trim();
    if (!trimmed) found.name = 'Name is required';
    if (!startDate) found.startDate = 'Pick a start date';
    if (!endDate) found.endDate = 'Pick an end date';
    else if (startDate && endDate < startDate) found.endDate = 'The end can’t be before the start';
    const feeCents = parseMoney(tableFee.trim() === '' ? '0' : tableFee);
    const extraCents = parseMoney(extra.trim() === '' ? '0' : extra);
    if (feeCents === null) found.tableFee = 'Enter a number like 25 or 25.50';
    if (extraCents === null) found.extra = 'Enter a number like 25 or 25.50';
    if (tags.length > 10) found.tags = 'At most 10 tags';
    setErrors(found);
    if (Object.keys(found).length > 0 || feeCents === null || extraCents === null) return null;
    return {
      name: trimmed,
      startDate,
      endDate,
      location: location.trim(),
      tableFeeCents: feeCents,
      extraExpensesCents: extraCents,
      currency,
      website: website.trim() || null,
      status,
      going,
      tags,
    };
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const input = buildInput();
    if (!input) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await onSubmit(input);
    } catch (error) {
      if (error instanceof ApiError && error.fieldErrors.length > 0) {
        const server: Errors = {};
        for (const { field, message } of error.fieldErrors) {
          if (field === 'name') server.name = message;
          else if (field === 'startDate') server.startDate = message;
          else if (field === 'endDate') server.endDate = message;
          else if (field === 'tableFeeCents') server.tableFee = message;
          else if (field === 'extraExpensesCents') server.extra = message;
        }
        setErrors(server);
      }
      setSubmitError(getErrorMessage(error));
      setSubmitting(false);
    }
  }

  return (
    <Modal
      title={isEditing ? 'Modify market' : 'Add market'}
      onClose={handleCancel}
      footer={
        <>
          <button type="button" className="button button--ghost" onClick={handleCancel}>
            Cancel
          </button>
          <button type="submit" form="market-form" className="button" disabled={submitting}>
            {submitting ? 'Saving…' : 'Save'}
          </button>
        </>
      }
    >
      <form id="market-form" className="item-form" onSubmit={handleSubmit} noValidate>
        <div className="form-row">
          <span className="form-row__label">ID</span>
          <span className="form-row__static">{market?.id ?? 'Assigned on save'}</span>
        </div>

        <FormRow label="Name" htmlFor="market-name" error={errors.name} required>
          <input
            id="market-name"
            value={name}
            maxLength={120}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? 'market-name-error' : undefined}
            onChange={(event) => touch(setName)(event.target.value)}
          />
        </FormRow>
        <FormRow label="Start date" htmlFor="market-start" error={errors.startDate} required>
          <input
            id="market-start"
            type="date"
            value={startDate}
            aria-invalid={errors.startDate ? true : undefined}
            aria-describedby={errors.startDate ? 'market-start-error' : undefined}
            onChange={(event) => touch(setStartDate)(event.target.value)}
          />
        </FormRow>
        <FormRow label="End date" htmlFor="market-end" error={errors.endDate} required>
          <input
            id="market-end"
            type="date"
            value={endDate}
            aria-invalid={errors.endDate ? true : undefined}
            aria-describedby={errors.endDate ? 'market-end-error' : undefined}
            onChange={(event) => touch(setEndDate)(event.target.value)}
          />
        </FormRow>
        <FormRow label="Location" htmlFor="market-location">
          <input
            id="market-location"
            value={location}
            maxLength={200}
            autoComplete="off"
            onChange={(event) => {
              setLocationHasBeenEdited(true);
              touch(setLocation)(event.target.value);
              if (event.target.value.trim().length < 3) {
                setLocationResults([]);
                setLocationSearchError(null);
                setSearchingLocation(false);
              }
            }}
          />
          <small className="muted">
            Address suggestions by{' '}
            <a href="https://photon.komoot.io/" target="_blank" rel="noreferrer">
              Photon
            </a>{' '}
            using{' '}
            <a href="https://www.openstreetmap.org/" target="_blank" rel="noreferrer">
              OpenStreetMap data
            </a>
            {location.trim() && (
              <>
                {' · '}
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location.trim())}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  View on Google Maps
                </a>
              </>
            )}
          </small>
          {searchingLocation && (
            <span className="muted" role="status">
              Searching…
            </span>
          )}
          {locationResults.length > 0 && (
            <ul className="market-location-suggestions" aria-label="Address suggestions">
              {locationResults.map((result) => (
                <li key={result.label}>
                  <button
                    type="button"
                    onClick={() => {
                      setLocationHasBeenEdited(false);
                      touch(setLocation)(result.label.slice(0, 200));
                      setLocationResults([]);
                      setLocationSearchError(null);
                      setSearchingLocation(false);
                    }}
                  >
                    {result.label}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {locationSearchError && (
            <span className="form-row__error" role="alert">
              {locationSearchError}
            </span>
          )}
        </FormRow>
        <FormRow label="Currency" htmlFor="market-currency">
          <Select
            id="market-currency"
            value={currency}
            onChange={(event) => touch(setCurrency)(event.target.value as CurrencyCode)}
          >
            {CURRENCY_CODES.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </Select>
        </FormRow>
        <FormRow label={`Table fee (${currency})`} htmlFor="market-fee" error={errors.tableFee}>
          <input
            id="market-fee"
            inputMode="decimal"
            value={tableFee}
            placeholder="0.00"
            aria-invalid={errors.tableFee ? true : undefined}
            aria-describedby={errors.tableFee ? 'market-fee-error' : undefined}
            onChange={(event) => touch(setTableFee)(event.target.value)}
          />
        </FormRow>
        <FormRow label={`Extra expenses (${currency})`} htmlFor="market-extra" error={errors.extra}>
          <input
            id="market-extra"
            inputMode="decimal"
            value={extra}
            placeholder="0.00"
            aria-invalid={errors.extra ? true : undefined}
            aria-describedby={errors.extra ? 'market-extra-error' : undefined}
            onChange={(event) => touch(setExtra)(event.target.value)}
          />
        </FormRow>
        <FormRow label="Website" htmlFor="market-website">
          <input
            id="market-website"
            value={website}
            maxLength={300}
            placeholder="https://"
            onChange={(event) => touch(setWebsite)(event.target.value)}
          />
        </FormRow>
        <FormRow label="Status" htmlFor="market-status">
          <Select
            id="market-status"
            value={status}
            onChange={(event) => touch(setStatus)(event.target.value as MarketStatus)}
          >
            {MARKET_STATUSES.map((option) => (
              <option key={option} value={option}>
                {STATUS_LABELS[option]}
              </option>
            ))}
          </Select>
        </FormRow>
        <FormRow label="Going" htmlFor="market-going">
          <Select
            id="market-going"
            value={going}
            onChange={(event) => touch(setGoing)(event.target.value as MarketGoing)}
          >
            {MARKET_GOING.map((option) => (
              <option key={option} value={option}>
                {GOING_LABELS[option]}
              </option>
            ))}
          </Select>
        </FormRow>

        <SelectWithAddRow
          id="market-tag"
          label="Tags"
          noun="tag"
          options={tagOptions}
          loadError={null}
          value=""
          onChange={(tag) => {
            if (!tag) return;
            setDirty(true);
            setTags((current) => (current.includes(tag) ? current : [...current, tag]));
          }}
          onAdd={async (tag) => tag}
          error={errors.tags ?? null}
          maxLength={30}
          placeholder="e.g. Craft fair"
        />
        {tags.length > 0 && (
          <div className="form-row">
            <span className="form-row__label" />
            <div className="form-row__control item-form__tags">
              {tags.map((tag) => (
                <span key={tag} className="item-form__tag">
                  {tag}
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Remove tag ${tag}`}
                    onClick={() => {
                      setDirty(true);
                      setTags((current) => current.filter((entry) => entry !== tag));
                    }}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          </div>
        )}

        {submitError && (
          <div className="banner banner--error" role="alert">
            {submitError}
          </div>
        )}
      </form>
    </Modal>
  );
}
