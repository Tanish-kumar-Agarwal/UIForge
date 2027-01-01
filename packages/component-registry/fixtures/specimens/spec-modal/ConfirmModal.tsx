import { useEffect, useRef, useState, type ReactElement } from 'react';

export interface ConfirmModalProps {
  triggerLabel: string;
  title: string;
  body: string;
  onConfirm?: () => void;
}

export function ConfirmModal({
  triggerLabel,
  title,
  body,
  onConfirm,
}: ConfirmModalProps): ReactElement {
  const [open, setOpen] = useState(false);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      wasOpenRef.current = true;
      document.getElementById('uif-dlg-cancel')?.focus();
    } else if (!open && wasOpenRef.current) {
      wasOpenRef.current = false;
      document.getElementById('uif-dlg-trigger')?.focus();
    }
  });

  const handleClose = (): void => {
    setOpen(false);
  };

  const handleKeyDown = (event: unknown): void => {
    if (!open) return;
    const e = event as { key?: string; shiftKey?: boolean; preventDefault?: () => void };
    if (e.key === 'Escape') {
      e.preventDefault?.();
      handleClose();
      return;
    }
    if (e.key === 'Tab') {
      const cancel = document.getElementById('uif-dlg-cancel');
      const confirm = document.getElementById('uif-dlg-confirm');
      if (!cancel || !confirm) return;
      const active = document.activeElement;
      if (e.shiftKey && active === cancel) {
        e.preventDefault?.();
        confirm.focus();
      } else if (!e.shiftKey && active === confirm) {
        e.preventDefault?.();
        cancel.focus();
      }
    }
  };

  return (
    <section onKeyDown={handleKeyDown}>
      <button
        id="uif-dlg-trigger"
        type="button"
        className="uif-btn uif-btn-danger"
        data-dialog-trigger="true"
        data-primary="true"
        onClick={() => setOpen(true)}
      >
        {triggerLabel}
      </button>
      <div
        id="uif-modal-backdrop"
        hidden={!open}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(15, 23, 42, 0.55)',
          display: open ? 'grid' : 'none',
          placeItems: 'center',
          padding: '16px',
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="uif-dlg-title"
          className="uif-card"
          style={{ maxWidth: '420px', width: '100%' }}
        >
          <h2 id="uif-dlg-title" style={{ margin: '0 0 8px 0', fontSize: '1.25rem' }}>
            {title}
          </h2>
          <p style={{ margin: '0 0 16px 0', color: 'var(--uif-fg-secondary)' }}>{body}</p>
          <div
            style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', flexWrap: 'wrap' }}
          >
            <button
              id="uif-dlg-cancel"
              type="button"
              className="uif-btn uif-btn-secondary"
              onClick={handleClose}
            >
              Cancel
            </button>
            <button
              id="uif-dlg-confirm"
              type="button"
              className="uif-btn uif-btn-danger"
              onClick={() => {
                onConfirm?.();
                handleClose();
              }}
            >
              Confirm
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
