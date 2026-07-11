import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { CloseIcon } from '@/components/ui/icons';

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'default' | 'danger';
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'default',
  busy = false,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  if (!open) {
    return null;
  }

  return createPortal(
    <div className="modal-backdrop" onClick={onCancel} role="presentation">
      <div
        className="modal-panel confirm-modal"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="confirm-dialog-shell">
          <div className="confirm-dialog-head">
            <div className="stack-tight">
              <h2 className="card-title">{title}</h2>
              <p className="card-copy">{description}</p>
            </div>
            <button
              type="button"
              className="modal-close"
              onClick={onCancel}
              aria-label={`Close ${title}`}
            >
              <CloseIcon className="button-icon" />
            </button>
          </div>

          <div className="people-modal-actions">
            <Button type="button" variant="ghost" onClick={onCancel} disabled={busy}>
              {cancelLabel}
            </Button>
            <Button
              type="button"
              className={tone === 'danger' ? 'btn-danger' : undefined}
              onClick={onConfirm}
              disabled={busy}
            >
              {busy ? 'Working...' : confirmLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
