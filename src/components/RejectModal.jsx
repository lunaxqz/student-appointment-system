import { useEffect, useState } from 'react';

const QUICK_REASONS = [
  'Schedule conflict — please book another available time slot.',
  'Outside consultation scope — please contact the appropriate office or college.',
  'Missing required documents or preparation for this session.',
  'Faculty member is unavailable on this date due to an official event.',
];

export default function RejectModal({ appointment, dateLabel, timeLabel, busy = false, onCancel, onConfirm }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onCancel]);

  const submit = (e) => {
    e.preventDefault();
    const cleaned = reason.trim();
    if (!cleaned) {
      setError('Please enter feedback or a reason for the student before rejecting.');
      return;
    }
    setError('');
    onConfirm(cleaned);
  };

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}>
      <form className="card appointment-modal reject-modal" role="dialog" aria-modal="true" aria-labelledby="reject-modal-title" onSubmit={submit}>
        <div className="modal-header">
          <div>
            <p className="text-muted text-small">{appointment.reference}</p>
            <h2 id="reject-modal-title">Reject appointment request</h2>
          </div>
          <button type="button" className="modal-close" aria-label="Close" disabled={busy} onClick={onCancel}>✕</button>
        </div>

        <p className="text-muted text-small" style={{ marginTop: 8 }}>
          Let <b>{appointment.student?.name || 'the student'}</b> know why their request for <b>{appointment.service?.name}</b>
          {dateLabel ? <> on <b>{dateLabel}{timeLabel ? ` · ${timeLabel}` : ''}</b></> : ''} cannot be approved. This message will be visible on their account.
        </p>

        <div className="reject-quick-list">
          <div className="text-small text-muted" style={{ marginBottom: 6 }}>Quick reasons (click to fill):</div>
          <div className="chip-list">
            {QUICK_REASONS.map((text) => (
              <button
                key={text}
                type="button"
                className={'chip' + (reason.trim() === text ? ' active' : '')}
                onClick={() => { setReason(text); setError(''); }}
              >
                {text}
              </button>
            ))}
          </div>
        </div>

        <label htmlFor="reject-reason-input" style={{ marginTop: 14 }}>
          Feedback / reason for rejection <span style={{ color: 'var(--color-primary)' }}>*</span>
        </label>
        <textarea
          id="reject-reason-input"
          rows="4"
          maxLength={500}
          placeholder="Explain clearly why this request is being rejected and what the student should do next…"
          value={reason}
          onChange={(e) => { setReason(e.target.value); if (error) setError(''); }}
          autoFocus
        />
        <div className="reject-meta-row">
          {error ? <span className="error-text" role="alert">{error}</span> : <span className="text-muted text-small">Required — shown directly to the student.</span>}
          <span className="text-muted text-small">{reason.length}/500</span>
        </div>

        <div className="modal-actions">
          <button type="button" className="button" disabled={busy} onClick={onCancel}>Cancel</button>
          <button type="submit" className="button button-danger-solid" disabled={busy || !reason.trim()}>
            {busy ? 'Rejecting…' : 'Confirm rejection'}
          </button>
        </div>
      </form>
    </div>
  );
}
