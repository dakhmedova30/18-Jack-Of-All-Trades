import { useId, useRef, useState, type ReactNode } from 'react';
import { AnchoredPopup } from './AnchoredPopup';
import { ChevronDownIcon, PlusIcon } from './icons';

interface DetailTableAction {
  label: string;
  onSelect: () => void;
  disabled?: boolean;
}

interface DetailTableTotal {
  label: ReactNode;
  amount: ReactNode;
}

interface DetailTableSectionProps {
  title: ReactNode;
  caption: string;
  children: ReactNode;
  selectionToolbar?: ReactNode;
  emptyMessage?: string;
  totals?: DetailTableTotal[];
  totalsLabel?: string;
  loading?: boolean;
  addLabel?: string;
  addDisabled?: boolean;
  onAdd?: () => void;
  addActions?: DetailTableAction[];
  addMenuLabel?: string;
}

export function DetailTableSection({
  title,
  caption,
  children,
  selectionToolbar,
  emptyMessage,
  totals = [],
  totalsLabel,
  loading = false,
  addLabel,
  addDisabled = false,
  onAdd,
  addActions,
  addMenuLabel = 'Add',
}: DetailTableSectionProps) {
  const headingId = useId();
  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <section className="detail-table-section" aria-labelledby={headingId}>
      <div className="detail-table-section__header">
        <h2 id={headingId}>{title}</h2>
        {addActions && addActions.length > 0 ? (
          <>
            <button
              ref={triggerRef}
              type="button"
              className="button toolbar__add toolbar__add--menu detail-table-section__add detail-table-section__add--menu"
              aria-label={addMenuLabel}
              aria-controls={menuId}
              aria-expanded={menuOpen}
              title={addMenuLabel}
              disabled={addDisabled}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <PlusIcon />
              <ChevronDownIcon />
            </button>
            <AnchoredPopup
              triggerRef={triggerRef}
              open={menuOpen}
              onOpen={() => setMenuOpen(true)}
              onClose={() => setMenuOpen(false)}
              className="toolbar__add-menu toolbar__transfer-menu detail-table-section__menu"
              id={menuId}
              role="menu"
              ariaLabel={addMenuLabel}
              closeOnSelection
            >
              {addActions.map((action) => (
                <button
                  key={action.label}
                  type="button"
                  role="menuitem"
                  className="button button--ghost detail-table-section__menu-item"
                  disabled={action.disabled}
                  onClick={action.onSelect}
                >
                  {action.label}
                </button>
              ))}
            </AnchoredPopup>
          </>
        ) : (
          addLabel &&
          onAdd && (
            <button
              type="button"
              className="button toolbar__add detail-table-section__add"
              aria-label={addLabel}
              title={addLabel}
              disabled={addDisabled}
              onClick={onAdd}
            >
              <span className="detail-table-section__add-label">{addLabel}</span>
              <PlusIcon />
            </button>
          )
        )}
      </div>

      {selectionToolbar}
      <div className={`table-wrap${loading ? ' is-loading' : ''}`}>{children}</div>
      {emptyMessage && (
        <p className="detail-table-section__empty" role="status">
          {emptyMessage}
        </p>
      )}
      {totals.length > 0 && (
        <div
          className="detail-table-section__totals"
          role="group"
          aria-label={totalsLabel ?? `${caption} totals`}
        >
          {totals.map(({ label, amount }, index) => (
            <div className="detail-table-section__total" key={index}>
              <span>{label}</span>
              <strong>{amount}</strong>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
