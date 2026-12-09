import { useEffect, useState } from 'react';

const REASONS_BY_ROLE = {
  student: [
    'Booked by mistake — I selected the wrong time slot or adviser.',
    'Schedule conflict — I have a class, exam, or requirement at this time.',
    'No longer needed — my concern has already been resolved.',
    'Need to reschedule — I will book another available time slot.',
    'Personal or medical matter — unable to attend.',
  ],
  staff: [
    'Unexpected schedule conflict — I have an urgent faculty meeting or class.',
    'Official university event or travel — please book another open slot.',
    'Health or personal emergency — apologies for the inconvenience.',
    'Need to reschedule — please choose another available time from my schedule.',
  ],
};

export default function CancelModal({
  appointment,
  role = 'student',
  dateLabel,
  timeLabel,
  busy = false,
  onCancel,
  onConfirm,
}) {
  const [selectedReason, setSelectedReason] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const presets = REASONS_BY_ROLE[role] || REASONS_BY_ROLE.student;
  const otherPerson = role === 'staff' ? appointment.student?.name : appointment.staff?.name;

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onCancel]);

  const combinedReason = () => {
    const extra = note.trim();
    if (selectedReason && extra) return `${selectedReason} Note: ${extra}`.slice(0, 500);
    return (selectedReason || extra).slice(0, 500);
  };

  const submit = (e) => {
    e.preventDefault();
    const finalNote = combinedReason();
    if (!finalNote) {
      setError('Please pick a reason or write a short explanation before cancelling.');
      return;
    }
    setError('');
    onConfirm(finalNote);
  };

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}
    >
      <form
        className="card appointment-modal reject-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cancel-modal-title"
        onSubmit={submit}
      >
        <div className="modal-header">
          <div>
            <p className="mut">{appointment.reference}</p>
            <h2 id="cancel-modal-title">Cancel this appointment?</h2>
          </div>
          <button type="button" className="modal-close" aria-label="Close" disabled={busy} onClick={onCancel}>✕</button>
        </div>

        <p className="mut" style={{ marginTop: 4 }}>
          Let <b>{otherPerson || 'the other party'}</b> know why you are cancelling{' '}
          <b>{appointment.service?.name}</b>
          {dateLabel ? <> on <b>{dateLabel}{timeLabel ? ` · ${timeLabel}` : ''}</b></> : ''}.
          This releases the time slot immediately.
        </p>

        <div className="reject-quick-list">
          <div className="mut" style={{ marginBottom: 8 }}>Reason for cancellation:</div>
          <div className="chip-list">
            {presets.map((text) => {
              const active = selectedReason === text;
              return (
                <button
                  key={text}
                  type="button"
                  className={'chip' + (active ? ' active' : '')}
                  onClick={() => { setSelectedReason(active ? '' : text); if (error) setError(''); }}
                >
                  {text}
                </button>
              );
            })}
          </div>
        </div>

        <label htmlFor="cancel-note-input" style={{ marginTop: 16 }}>
          Additional message <span className="mut">(optional)</span>
        </label>
        <textarea
          id="cancel-note-input"
          rows="3"
          maxLength={350}
          placeholder="Add any extra details or let them know when you plan to rebook…"
          value={note}
          onChange={(e) => { setNote(e.target.value); if (error) setError(''); }}
        />

        <div className="reject-meta-row">
          {error
            ? <span className="error-text" role="alert">{error}</span>
            : <span className="mut">Pick a reason above or write your own message.</span>}
          <span className="mut">{note.length}/350</span>
        </div>

        <div className="modal-actions">
          <button type="button" className="tap button-small" disabled={busy} onClick={onCancel}>Keep appointment</button>
          <button
            type="submit"
            className="tap button-small button-danger-solid"
            disabled={busy || (!selectedReason && !note.trim())}
          >
            {busy ? 'Cancelling…' : 'Confirm cancellation'}
          </button>
        </div>
      </form>
    </div>
  );
}
