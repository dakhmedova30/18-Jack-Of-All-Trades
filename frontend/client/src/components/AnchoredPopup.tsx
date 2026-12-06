import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useCallback,
  createContext,
  useContext,
  type AriaRole,
  type CSSProperties,
  type KeyboardEventHandler,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';

interface AnchoredPopupProps {
  triggerRef: RefObject<HTMLElement | null>;
  popupRef?: RefObject<HTMLDivElement | null>;
  open: boolean;
  onClose: () => void;
  className: string;
  id?: string;
  children: ReactNode;
  role?: AriaRole;
  ariaLabel?: string;
  onOpen?: () => void;
  tabIndex?: number;
  align?: 'start' | 'end';
  matchTriggerWidth?: boolean;
  closeOnSelection?: boolean;
  onKeyDown?: KeyboardEventHandler<HTMLDivElement>;
}

interface PopupPosition extends CSSProperties {
  top: number;
  left: number;
  maxHeight: number;
  maxWidth: number;
}

const VIEWPORT_GAP = 8;
const TRIGGER_GAP = 8;
interface AnchoredPopupControls {
  close: () => void;
  open: () => void;
}

const AnchoredPopupControlsContext = createContext<AnchoredPopupControls | null>(null);

export function useAnchoredPopupControls() {
  return useContext(AnchoredPopupControlsContext);
}

/** Renders popups outside clipping/scroll containers and positions them against their trigger. */
export function AnchoredPopup({
  triggerRef,
  popupRef: suppliedPopupRef,
  open,
  onClose,
  className,
  id,
  children,
  role,
  ariaLabel,
  onOpen,
  tabIndex,
  align = 'start',
  matchTriggerWidth = false,
  closeOnSelection = false,
  onKeyDown,
}: AnchoredPopupProps) {
  const localPopupRef = useRef<HTMLDivElement>(null);
  const popupRef = suppliedPopupRef ?? localPopupRef;
  const closeRef = useRef(onClose);
  const openRef = useRef(onOpen);
  const [position, setPosition] = useState<PopupPosition | null>(null);
  const closePopup = useCallback(() => closeRef.current(), []);
  const openPopup = useCallback(() => openRef.current?.(), []);

  useLayoutEffect(() => {
    closeRef.current = onClose;
    openRef.current = onOpen;
  }, [onClose, onOpen]);

  useLayoutEffect(() => {
    if (!open) return;

    const trigger = triggerRef.current;
    const popup = popupRef.current;
    if (!trigger || !popup) return;

    function reposition(trigger: HTMLElement, popup: HTMLDivElement) {
      const anchor = trigger.getBoundingClientRect();
      const viewportWidth = document.documentElement.clientWidth;
      const viewportHeight = window.innerHeight;
      const maxWidth = Math.max(0, viewportWidth - VIEWPORT_GAP * 2);
      const maxViewportHeight = Math.max(0, viewportHeight - VIEWPORT_GAP * 2);

      popup.style.maxWidth = `${maxWidth}px`;
      popup.style.maxHeight = `${maxViewportHeight}px`;
      popup.style.minWidth = matchTriggerWidth ? `${Math.min(anchor.width, maxWidth)}px` : '';
      popup.style.overflowY = 'auto';

      const popupWidth = popup.getBoundingClientRect().width;
      const desiredHeight = popup.getBoundingClientRect().height;
      const spaceBelow = Math.max(0, viewportHeight - anchor.bottom - TRIGGER_GAP - VIEWPORT_GAP);
      const spaceAbove = Math.max(0, anchor.top - TRIGGER_GAP - VIEWPORT_GAP);
      const opensBelow = desiredHeight <= spaceBelow || spaceBelow >= spaceAbove;
      const availableHeight = opensBelow ? spaceBelow : spaceAbove;

      popup.style.maxHeight = `${availableHeight}px`;
      const popupHeight = popup.getBoundingClientRect().height;
      const top = opensBelow
        ? Math.min(anchor.bottom + TRIGGER_GAP, viewportHeight - VIEWPORT_GAP - popupHeight)
        : Math.max(VIEWPORT_GAP, anchor.top - TRIGGER_GAP - popupHeight);

      let left = align === 'start' ? anchor.left : anchor.right - popupWidth;
      if (align === 'start' && left + popupWidth > viewportWidth - VIEWPORT_GAP) {
        left = anchor.right - popupWidth;
      }
      left = Math.max(VIEWPORT_GAP, Math.min(left, viewportWidth - VIEWPORT_GAP - popupWidth));

      setPosition({
        top,
        left,
        maxHeight: availableHeight,
        maxWidth,
      });
    }

    const updatePosition = () => reposition(trigger, popup);
    const updatePositionOnScroll = (event: Event) => {
      if (event.target instanceof Node && popup.contains(event.target)) return;
      updatePosition();
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePositionOnScroll, true);
    const resizeObserver =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updatePosition);
    resizeObserver?.observe(trigger);
    resizeObserver?.observe(popup);

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePositionOnScroll, true);
      resizeObserver?.disconnect();
    };
  }, [align, matchTriggerWidth, open, popupRef, triggerRef]);

  useEffect(() => {
    if (!open) return;

    function closeOnOutsidePointer(event: PointerEvent) {
      const target = event.target as Node;
      if (target instanceof Element && target.closest('.modal-backdrop')) return;
      if (!popupRef.current?.contains(target) && !triggerRef.current?.contains(target)) {
        closeRef.current();
      }
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      closeRef.current();
      triggerRef.current?.focus();
    }

    document.addEventListener('pointerdown', closeOnOutsidePointer);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open, popupRef, triggerRef]);

  return createPortal(
    <AnchoredPopupControlsContext.Provider value={{ close: closePopup, open: openPopup }}>
      <div
        ref={popupRef}
        id={id}
        className={`anchored-popup ${className}`}
        role={role}
        aria-label={ariaLabel}
        aria-hidden={!open}
        tabIndex={tabIndex}
        hidden={!open}
        style={{ ...position, visibility: position ? 'visible' : 'hidden' }}
        onClick={(event) => {
          if (!closeOnSelection) return;
          const target = event.target;
          if (target instanceof Element) {
            if (target.closest('.modal-backdrop')) return;
            const selection = target.closest(
              'button:not(:disabled):not([aria-disabled="true"]), a[href], [role="menuitem"]:not([aria-disabled="true"])',
            );
            const checkbox =
              target.closest('input[type="checkbox"]') ??
              target.closest('label')?.querySelector('input[type="checkbox"]');
            if (selection || checkbox) {
              closePopup();
              triggerRef.current?.focus();
            }
          }
        }}
        onKeyDown={onKeyDown}
      >
        {children}
      </div>
    </AnchoredPopupControlsContext.Provider>,
    document.body,
  );
}
