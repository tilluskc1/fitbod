import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { CloseIcon } from './Icons';
import { FOCUSABLE, trapTarget } from '../../lib/focusTrap';

// The last input, page-wide. Close takes focus by script on open; after a tap that focus is quiet (no ring),
// after a key press it shows, so keyboard users always see where they are. A bare modifier or a shortcut
// (Shift, or Cmd+Shift+4 to take a screenshot) is not moving around the page: Chromium rings on those, we don't.
let tapped = false;
// Tab always counts, whatever is held: Safari moves focus with Option+Tab.
const navigating = (event: KeyboardEvent) => event.key === 'Tab' ||
  (!['Shift', 'Meta', 'Control', 'Alt', 'CapsLock'].includes(event.key) && !event.metaKey && !event.ctrlKey && !event.altKey);
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', () => { tapped = true; }, true);
  document.addEventListener('keydown', (event) => { if (navigating(event)) tapped = false; }, true);
}

interface Props {
  /** (#430) A node, so a two-line title ("Push is still open" / "3 sets logged") can break where it should. */
  title: ReactNode;
  subtitle?: string;
  /** (#430) The larger second line under the title on the workout sheets. */
  sub2?: ReactNode;
  /** (#430) A live status chip under the title ("Listening…"). */
  status?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  variant?: 'default' | 'adjust' | 'settings' | 'feedback' | 'switch' | 'gym' | 'player' | 'voice' | 'body';
  headingId?: string;
  /** (#430) A selector inside the sheet that takes first focus instead of Close: a confirm's Cancel. */
  initialFocus?: string;
}

/**
 * Bottom sheet scoped to the phone frame. Escape closes, focus starts on the
 * close control, Tab and Shift+Tab wrap inside it, and the page behind it is
 * inert while open. Closing returns focus to the control that opened it.
 */
export default function Sheet({
  title,
  subtitle,
  onClose,
  children,
  footer,
  variant = 'default',
  headingId = 'sheet-title',
  initialFocus,
  sub2,
  status,
}: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  // Mount-only and declared first: remember the control that opened the sheet, before focus moves,
  // and make everything outside the sheet inert. Inert is lifted before focus goes back to the opener.
  useEffect(() => {
    const opener = document.activeElement;
    const inerted: Element[] = [];
    for (let node: HTMLElement | null = backdropRef.current; node && node !== document.body; node = node.parentElement) {
      const parent = node.parentElement;
      if (!parent) break;
      for (const sibling of Array.from(parent.children)) {
        if (sibling === node || sibling.hasAttribute('inert') || sibling.tagName === 'SCRIPT') continue;
        sibling.setAttribute('inert', '');
        inerted.push(sibling);
      }
    }
    return () => {
      for (const element of inerted) element.removeAttribute('inert');
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  // Parents re-create onClose on every save; reading it through a ref keeps focus from jumping back to Close.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const first = initialFocus ? dialogRef.current?.querySelector<HTMLElement>(initialFocus) : null;
    if (!first && tapped) dialogRef.current?.setAttribute('data-tapped', '');
    (first ?? closeRef.current)?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (navigating(event)) dialogRef.current?.removeAttribute('data-tapped');
      if (event.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      const target = trapTarget(focusable.indexOf(document.activeElement as HTMLElement), focusable.length, event.shiftKey);
      if (target === null) return;
      event.preventDefault();
      focusable[target].focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // Mount-only: first focus is chosen once, when the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="sheet-backdrop" onClick={onClose} role="presentation" ref={backdropRef}>
      <div
        ref={dialogRef}
        className={`sheet sheet--${variant}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="sheet-handle" />
        <div className="sheet-head">
          <div>
            <h2 className="sheet-title" id={headingId}>
              {title}
            </h2>
            {subtitle && <p className="sheet-sub">{subtitle}</p>}
            {sub2 && <p className="sheet-sub2">{sub2}</p>}
            {status && <span className="sheet-status" role="status"><i aria-hidden="true" />{status}</span>}
          </div>
          <button className="sheet-close" onClick={onClose} ref={closeRef} aria-label="Close">
            <CloseIcon />
          </button>
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-footer">{footer}</div>}
      </div>
    </div>
  );
}
