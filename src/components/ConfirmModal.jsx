import { useEffect } from 'react';

export default function ConfirmModal({
  title,
  message,
  details = [],
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  busy = false,
  onCancel,
  onConfirm,
}) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onCancel]);

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}
    >
      <div
        className="card appointment-modal confirm-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
      >
        <div className="modal-header">
          <h2 id="confirm-modal-title">{title}</h2>
          <button type="button" className="modal-close" aria-label="Close" disabled={busy} onClick={onCancel}>✕</button>
        </div>

        {message && <p className="text-muted text-small" style={{ marginTop: 10 }}>{message}</p>}

        {details.length > 0 && (
          <dl className="confirm-details">
            {details.map((item) => (
              <div key={item.label} className="confirm-detail-row">
                <dt>{item.label}</dt>
                <dd>{item.value}</dd>
              </div>
            ))}
          </dl>
        )}

        <div className="modal-actions">
          <button type="button" className="button" disabled={busy} onClick={onCancel}>{cancelLabel}</button>
          <button
            type="button"
            className={'button ' + (danger ? 'button-danger-solid' : 'button-primary')}
            disabled={busy}
            onClick={onConfirm}
          >
            {busy ? 'Please wait…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
