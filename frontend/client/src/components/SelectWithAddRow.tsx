import { useState } from 'react';
import { getErrorMessage } from '../api/http';
import { Select } from './Select';
import { PlusIcon } from './icons';

interface SelectWithAddRowProps {
  /** Base id for the select; the "new" input gets `${id}-new`. */
  id: string;
  label: string;
  required?: boolean;
  /** Lowercase name of one entry, for the button and messages: "channel", "tag". */
  noun: string;
  /** null while loading. */
  options: { value: string; label: string }[] | null;
  loadError: string | null;
  value: string;
  onChange: (value: string) => void;
  /** Saves a new entry and resolves to its option value, which then gets selected. */
  onAdd: (name: string) => Promise<string>;
  /** A validation message from the form, e.g. "Pick a channel". */
  error: string | null;
  maxLength: number;
  placeholder: string;
}

/**
 * A form row with a dropdown and a "+ New …" button. The button swaps the
 * dropdown for an inline name input; adding saves right away and selects it.
 */
export function SelectWithAddRow({
  id,
  label,
  required = false,
  noun,
  options,
  loadError,
  value,
  onChange,
  onAdd,
  error,
  maxLength,
  placeholder,
}: SelectWithAddRowProps) {
  // null = not adding; a string = the "New" input is open with this text.
  const [newName, setNewName] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  async function handleAdd() {
    const name = newName?.trim() ?? '';
    if (!name) {
      setAddError(`Enter a ${noun} name`);
      return;
    }
    setAdding(true);
    try {
      onChange(await onAdd(name));
      setNewName(null);
      setAddError(null);
    } catch (caught) {
      setAddError(getErrorMessage(caught));
    } finally {
      setAdding(false);
    }
  }

  function closeNew() {
    setNewName(null);
    setAddError(null);
  }

  const shownError = addError ?? error;

  return (
    <div className="form-row">
      <label htmlFor={newName === null ? id : `${id}-new`}>
        {label}
        {required && (
          <span className="required-marker" aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </label>
      <div className="form-row__control">
        {loadError && (
          <span className="form-error">
            Could not load {noun}s: {loadError}
          </span>
        )}
        {!options && !loadError && <span className="muted">Loading {noun}s…</span>}

        {options && newName === null && (
          <div className="select-add">
            <Select
              id={id}
              value={value}
              onChange={(event) => onChange(event.target.value)}
              required={required}
              aria-invalid={shownError ? true : undefined}
              aria-describedby={shownError ? `${id}-error` : undefined}
            >
              <option value="">Select…</option>
              {options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
            <button
              type="button"
              className="link-button select-add__add"
              onClick={() => setNewName('')}
            >
              <PlusIcon /> New {noun}
            </button>
          </div>
        )}

        {options && newName !== null && (
          <div className="select-add">
            <input
              id={`${id}-new`}
              value={newName}
              onChange={(event) => {
                setNewName(event.target.value);
                setAddError(null);
              }}
              onKeyDown={(event) => {
                // Enter adds the entry instead of submitting the whole form.
                if (event.key === 'Enter') {
                  event.preventDefault();
                  void handleAdd();
                }
              }}
              placeholder={placeholder}
              maxLength={maxLength}
              autoFocus
              required={required}
              aria-invalid={shownError ? true : undefined}
              aria-describedby={shownError ? `${id}-error` : undefined}
            />
            <button
              type="button"
              className="button"
              onClick={() => void handleAdd()}
              disabled={adding}
            >
              {adding ? 'Adding…' : 'Add'}
            </button>
            <button type="button" className="button button--ghost" onClick={closeNew}>
              Cancel
            </button>
          </div>
        )}

        {shownError && (
          <span id={`${id}-error`} className="field-error" aria-live="polite">
            {shownError}
          </span>
        )}
      </div>
    </div>
  );
}
