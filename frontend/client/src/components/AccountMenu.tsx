import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Avatar } from './Avatar';
import { AnchoredPopup } from './AnchoredPopup';
import { FOCUSABLE } from './focusable';
import { HelpCircleIcon, LogOutIcon, MoreIcon, SettingsIcon, UserPlusIcon } from './icons';

interface AccountMenuProps {
  /** The business name; shown as initials when there's no picture, and as the button's label. */
  name: string;
  imageUrl?: string | null;
  /** Shown under the name in the sidebar pill. */
  email?: string;
  compact?: boolean;
  onLogout: () => void;
}

/**
 * The avatar button in the sidebar and the menu it opens: Settings, Add account /
 * switch account, Log out.
 */
export function AccountMenu({
  name,
  imageUrl,
  email,
  compact = false,
  onLogout,
}: AccountMenuProps) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  function close() {
    setOpen(false);
  }

  function moveFocusFromButton(backwards: boolean) {
    const focusable = [...document.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
      (element) =>
        !menuRef.current?.contains(element) &&
        !element.closest('[inert], [aria-hidden="true"]') &&
        element.getClientRects().length > 0,
    );
    const buttonIndex = buttonRef.current ? focusable.indexOf(buttonRef.current) : -1;
    if (buttonIndex < 0 || focusable.length === 0) return;
    const nextIndex = (buttonIndex + (backwards ? -1 : 1) + focusable.length) % focusable.length;
    focusable[nextIndex]?.focus();
  }

  function toggle() {
    if (open) return close();
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [open]);

  function handleMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const items = [...menuRef.current!.querySelectorAll<HTMLElement>('[role="menuitem"]')];
    const current = items.indexOf(document.activeElement as HTMLElement);
    const focusItem = (index: number) => {
      event.preventDefault();
      items[(index + items.length) % items.length]?.focus();
    };
    switch (event.key) {
      case 'ArrowDown':
        focusItem(current + 1);
        break;
      case 'ArrowUp':
        focusItem(current - 1);
        break;
      case 'Home':
        focusItem(0);
        break;
      case 'End':
        focusItem(items.length - 1);
        break;
      case 'Tab':
        event.preventDefault();
        close();
        moveFocusFromButton(event.shiftKey);
        break;
    }
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={`sidebar__avatar${compact ? ' sidebar__avatar--compact' : ''}`}
        onClick={toggle}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${name}`}
        title={name}
      >
        <Avatar key={imageUrl ?? 'initials'} name={name} imageUrl={imageUrl} />
        {!compact && (
          <>
            <span className="sidebar__avatar-text">
              <span className="sidebar__avatar-name">{name}</span>
              {email && <span className="sidebar__avatar-email">{email}</span>}
            </span>
            <span className="sidebar__avatar-more" aria-hidden="true">
              <MoreIcon />
            </span>
          </>
        )}
      </button>

      <AnchoredPopup
        triggerRef={buttonRef}
        popupRef={menuRef}
        open={open}
        onClose={close}
        className="account-menu"
        role="menu"
        ariaLabel="Account"
        closeOnSelection
        onKeyDown={handleMenuKeyDown}
      >
        <button
          type="button"
          role="menuitem"
          className="account-menu__item"
          onClick={() => {
            close();
            navigate('/settings');
          }}
        >
          <SettingsIcon />
          Settings
        </button>
        {/* One business per login for now, so this is a placeholder: it can be focused but does nothing. */}
        <button
          type="button"
          role="menuitem"
          aria-disabled="true"
          className="account-menu__item account-menu__item--disabled"
        >
          <UserPlusIcon />
          Add account / Switch account
          <span className="account-menu__soon">Coming soon</span>
        </button>
        <button
          type="button"
          role="menuitem"
          className="account-menu__item"
          onClick={() => {
            close();
            navigate('/help');
          }}
        >
          <HelpCircleIcon />
          Help and Support
        </button>
        <div className="account-menu__divider" role="separator" />
        <button
          type="button"
          role="menuitem"
          className="account-menu__item"
          onClick={() => {
            close();
            onLogout();
          }}
        >
          <LogOutIcon />
          Log out
        </button>
        <div className="account-menu__legal">
          <Link to="/terms" role="menuitem" onClick={() => close()}>
            Terms
          </Link>
          <span aria-hidden="true">·</span>
          <Link to="/privacy" role="menuitem" onClick={() => close()}>
            Privacy
          </Link>
        </div>
      </AnchoredPopup>
    </>
  );
}
