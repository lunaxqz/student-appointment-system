import { useEffect, useState } from 'react';
import Icon from '../../components/Icons.jsx';
import Avatar from '../../components/Avatar.jsx';
import useLoad from '../../lib/useLoad.js';
import { catalogApi } from '../../lib/endpoints.js';
import { DAYS, f12 } from '../../lib/utils.js';
import { collegeCode } from '../../lib/wmsuCatalog.js';
import { dayLabel, longDate } from '../appointments/logic.js';

const LOOKAHEAD_DAYS = 14;

export default function FacultyProfileModal({ user, services, onClose, onBookSlot }) {
  const serviceList = user.service_ids
    .map((id) => services.find((s) => s.id === id))
    .filter(Boolean);

  const [activeServiceId, setActiveServiceId] = useState(serviceList[0]?.id || '');
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedTime, setSelectedTime] = useState('');

  // Close on Escape
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const slotState = useLoad(
    (signal) => (activeServiceId ? catalogApi.slots(user.id, activeServiceId, LOOKAHEAD_DAYS, signal) : Promise.resolve([])),
    [user.id, activeServiceId]
  );

  const slotDays = slotState.data || [];

  // Default to the first day with an open slot (or the first scheduled day) when slots load
  const effectiveDate = selectedDate && slotDays.some((d) => d.date === selectedDate)
    ? selectedDate
    : (slotDays.find((d) => d.slots.some((s) => !s.busy))?.date || slotDays[0]?.date || '');

  const currentDay = slotDays.find((d) => d.date === effectiveDate);
  const currentSlots = currentDay?.slots || [];
  const openCount = currentSlots.filter((s) => !s.busy).length;

  const code = collegeCode(user.college);
  const weeklyHours = (user.weekly_hours || []).filter(
    (b) => !activeServiceId || b.service_id === activeServiceId
  );

  const pickService = (id) => {
    setActiveServiceId(id);
    setSelectedDate('');
    setSelectedTime('');
  };

  const pickDay = (d) => {
    setSelectedDate(d);
    setSelectedTime('');
  };

  const handleBook = () => {
    if (selectedTime && effectiveDate) {
      onBookSlot({ staffId: user.id, serviceId: activeServiceId, date: effectiveDate, time: selectedTime });
    } else {
      onBookSlot({ staffId: user.id, serviceId: activeServiceId });
    }
  };

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="card appointment-modal profile-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="faculty-profile-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div className="profile-modal-head">
            <Avatar name={user.name} />
            <div>
              <h2 id="faculty-profile-title">{user.name}</h2>
              <div className="text-muted text-small">{user.title || 'Faculty'}</div>
              {(user.college || user.dept) && (
                <div className="faculty-origin">
                  {user.college && <span className="college-badge">{code ? `${code} · ` : ''}{user.college}</span>}
                  {user.dept && user.dept !== user.college && (
                    <span className="text-muted text-small">{user.dept}</span>
                  )}
                </div>
              )}
            </div>
          </div>
          <button className="modal-close" aria-label="Close profile" onClick={onClose}>✕</button>
        </div>

        <p className="text-small" style={{ marginTop: 12 }}>
          {user.bio || 'Provides student-centered guidance through individual appointments.'}
        </p>

        {serviceList.length > 0 && (
          <div className="profile-section">
            <h3>{serviceList.length > 1 ? 'Select a service to view times' : 'Service offered'}</h3>
            <div className="chip-list">
              {serviceList.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={'chip' + (activeServiceId === s.id ? ' active' : '')}
                  onClick={() => pickService(s.id)}
                >
                  {s.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="profile-section">
          <h3>Weekly consultation hours</h3>
          {weeklyHours.length > 0 ? (
            <div className="weekly-hours-list">
              {weeklyHours.map((b, idx) => (
                <div className="weekly-hours-item" key={`${b.weekday}-${b.start}-${idx}`}>
                  <span className="weekly-day">{DAYS[b.weekday]}</span>
                  <span>{f12(b.start)} – {f12(b.end)}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-muted text-small">No weekly schedule published for this service yet.</p>
          )}
        </div>

        <div className="profile-section">
          <h3>Available times by day</h3>
          {slotState.loading && <p className="text-muted text-small">Loading available times…</p>}
          {slotState.error && (
            <p className="error-text">
              {slotState.error}{' '}
              <button type="button" className="link-button" onClick={slotState.reload}>Try again</button>
            </p>
          )}

          {!slotState.loading && !slotState.error && !slotDays.length && (
            <p className="text-muted text-small">No upcoming open times in the next {LOOKAHEAD_DAYS} days.</p>
          )}

          {!slotState.loading && !slotState.error && slotDays.length > 0 && (
            <>
              <div className="profile-day-strip">
                {slotDays.slice(0, 7).map((d) => {
                  const count = d.slots.filter((s) => !s.busy).length;
                  const parsed = new Date(d.date + 'T00:00');
                  return (
                    <button
                      key={d.date}
                      type="button"
                      className={'date-tile' + (effectiveDate === d.date ? ' selected' : '')}
                      onClick={() => pickDay(d.date)}
                    >
                      <small>{parsed.toLocaleDateString(undefined, { weekday: 'short' })}</small>
                      <b>{String(parsed.getDate()).padStart(2, '0')}</b>
                      <small>{count ? `${count} open` : 'Full'}</small>
                    </button>
                  );
                })}
              </div>

              {effectiveDate && (
                <>
                  <div className="profile-slots-heading">
                    <b>{longDate(effectiveDate)}</b>
                    <span className="text-muted text-small">
                      {openCount ? `${openCount} available slot${openCount === 1 ? '' : 's'}` : 'Fully booked'}
                    </span>
                  </div>
                  <div className="time-grid profile-time-grid">
                    {currentSlots.map((s) => (
                      <button
                        key={s.time}
                        type="button"
                        disabled={s.busy}
                        className={'time-slot' + (selectedTime === s.time ? ' selected' : '')}
                        onClick={() => setSelectedTime(selectedTime === s.time ? '' : s.time)}
                      >
                        {f12(s.time)}
                      </button>
                    ))}
                  </div>
                  <div className="legend">
                    <span>Available</span>
                    <span className="selected">Selected</span>
                    <span className="unavailable">Booked / passed</span>
                  </div>
                </>
              )}
            </>
          )}
        </div>

        <div className="modal-actions">
          <button type="button" className="button" onClick={onClose}>Close</button>
          <button
            type="button"
            className="button button-primary"
            disabled={!activeServiceId}
            onClick={handleBook}
          >
            {selectedTime && effectiveDate
              ? `Book ${f12(selectedTime)} · ${dayLabel(effectiveDate)}`
              : 'Book an appointment'}
            <Icon name="arrow" size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
