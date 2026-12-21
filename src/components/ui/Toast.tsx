import type { ToastMessage } from '../../types/study.ts';
import { CheckCircleIcon, CloseIcon, SparklesIcon, XCircleIcon } from './Icons.tsx';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="toast-container" aria-live="polite">
      {toasts.map((toast) => {
        const iconColor =
          toast.variant === 'success'
            ? 'var(--success)'
            : toast.variant === 'error'
              ? 'var(--danger)'
              : toast.variant === 'warning'
                ? 'var(--warning)'
                : 'var(--accent-primary)';

        return (
          <div key={toast.id} className="toast">
            <span style={{ color: iconColor, display: 'flex', flexShrink: 0 }}>
              {toast.variant === 'success' ? (
                <CheckCircleIcon size={17} />
              ) : toast.variant === 'error' ? (
                <XCircleIcon size={17} />
              ) : (
                <SparklesIcon size={17} />
              )}
            </span>
            <span style={{ flex: 1 }}>{toast.text}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              style={{
                border: 'none',
                background: 'transparent',
                color: 'var(--text-subtle)',
                display: 'flex',
                padding: 2,
              }}
            >
              <CloseIcon size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
