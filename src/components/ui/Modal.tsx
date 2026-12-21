import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './Button.tsx';
import { CloseIcon } from './Icons.tsx';

interface ModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
}

// Keep the page locked until the last open dialog closes.
const dialogs: symbol[] = [];
let restoreScrolling: (() => void) | undefined;

function lockScrolling() {
  if (dialogs.length !== 1) return;
  const body = document.body;
  const root = document.documentElement;
  const oldBodyOverflow = body.style.overflow;
  const oldRootOverflow = root.style.overflow;
  const oldPadding = body.style.paddingRight;
  const scrollbar = window.innerWidth - root.clientWidth;
  const padding = parseFloat(window.getComputedStyle(body).paddingRight) || 0;
  body.style.overflow = 'hidden';
  root.style.overflow = 'hidden';
  if (scrollbar > 0) body.style.paddingRight = (padding + scrollbar) + 'px';
  restoreScrolling = () => {
    body.style.overflow = oldBodyOverflow;
    root.style.overflow = oldRootOverflow;
    body.style.paddingRight = oldPadding;
  };
}

export function Modal({ open, title, subtitle, onClose, children }: ModalProps) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const id = Symbol('dialog');
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogs.push(id);
    lockScrolling();
    const focusable = () => Array.from(panel.current?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
    ) ?? []).filter((el) => el.getClientRects().length > 0);
    const initial = panel.current?.querySelector<HTMLElement>('[data-autofocus], input:not([type="color"]):not([type="checkbox"]), textarea');
    (initial ?? focusable()[0] ?? panel.current)?.focus();
    const handleKey = (e: KeyboardEvent) => {
      if (dialogs[dialogs.length - 1] !== id) return;
      if (e.key === 'Escape') { e.preventDefault(); close.current(); return; }
      if (e.key !== 'Tab') return;
      const elements = focusable();
      const first = elements[0], last = elements[elements.length - 1];
      if (!first || !last) { e.preventDefault(); panel.current?.focus(); return; }
      if (e.shiftKey && (document.activeElement === first || !panel.current?.contains(document.activeElement))) {
        e.preventDefault(); last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !panel.current?.contains(document.activeElement))) {
        e.preventDefault(); first.focus();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('keydown', handleKey);
      const index = dialogs.indexOf(id);
      if (index >= 0) dialogs.splice(index, 1);
      if (!dialogs.length) { restoreScrolling?.(); restoreScrolling = undefined; }
      if (previous?.isConnected) previous.focus();
    };
  }, [open]);

  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div className="modal-overlay" onClick={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}>
      <div ref={panel} className="modal-panel" role="dialog" aria-modal="true"
        aria-labelledby={titleId} tabIndex={-1}>
        <div className="modal-header">
          <div>
            <h2 id={titleId}>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <Button variant="ghost" size="sm" iconOnly aria-label="Close dialog" onClick={onClose}>
            <CloseIcon size={17} />
          </Button>
        </div>
        <div className="modal-content">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
