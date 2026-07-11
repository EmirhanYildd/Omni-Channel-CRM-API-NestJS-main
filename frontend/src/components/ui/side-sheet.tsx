import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CloseIcon } from '@/components/ui/icons';

type SideSheetProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'default' | 'wide';
};

export function SideSheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'default',
}: SideSheetProps) {
  useEffect(() => {
    if (!open) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose, open]);

  if (!open) {
    return null;
  }

  return createPortal(
    <div className="side-sheet-backdrop" onClick={onClose} role="presentation">
      <aside
        className={`side-sheet side-sheet-${size}`}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="side-sheet-header">
          <div>
            <h2 className="card-title">{title}</h2>
            {description ? <p className="card-copy">{description}</p> : null}
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label={`Close ${title}`}
          >
            <CloseIcon className="button-icon" />
          </button>
        </div>

        <div className="side-sheet-body">{children}</div>
        {footer ? <div className="side-sheet-footer">{footer}</div> : null}
      </aside>
    </div>,
    document.body,
  );
}
