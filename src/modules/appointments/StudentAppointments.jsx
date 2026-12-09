import { useState } from 'react';
import { useApp } from '../../context.jsx';
import Icon from '../../components/Icons.jsx';
import SaliMascot from '../../components/SaliMascot.jsx';
import CollegeBadge from '../../components/CollegeBadge.jsx';
import StatusPill from '../../components/StatusPill.jsx';
import StatusPath from '../../components/StatusPath.jsx';
import LoadState from '../../components/LoadState.jsx';
import CancelModal from '../../components/CancelModal.jsx';
import useLoad from '../../lib/useLoad.js';
import { appointmentApi, catalogApi } from '../../lib/endpoints.js';
import { errorMessage } from '../../lib/api.js';
import { ACTIVE, f12, ymd } from '../../lib/utils.js';
import { durationLabel, formatVenue, timeRange } from '../../lib/meetingFormat.js';
import { fullDate, longDate, sortAppointments } from './logic.js';

const PAGE_SIZE = 6;
const HEADINGS = {
  mine: ['Meetings', 'Track your upcoming requests, venues, and faculty feedback.'],
  history: ['Past meetings', 'Completed, declined, and cancelled appointments.'],
};
const TABS = {
  mine: [['all', 'All'], ['upcoming', 'Upcoming'], ['pending', 'Waiting'], ['approved', 'Confirmed'], ['completed', 'Done']],
  history: [['all', 'All'], ['completed', 'Done'], ['rejected', 'Declined'], ['cancelled', 'Cancelled']],
};

function shortFacultyName(name = '') {
  const parts = name.trim().split(/\s+/);
  return parts.length >= 2 ? `${parts[0]} ${parts[1]}` : name;
}

export default function StudentAppointments({ mode }) {
  const { toast, go } = useApp();
  const { data, loading, error, reload } = useLoad((signal) => Promise.all([appointmentApi.list(signal), catalogApi.services(signal)]), []);
  const [tab, setTab] = useState('all');
  const [query, setQuery] = useState('');
  const [service, setService] = useState('');
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const today = ymd(new Date());

  if (!data) {
    return (
      <div className="card">
        <LoadState loading={loading} error={error} onRetry={reload} loadingText="Loading meetings…" />
      </div>
    );
  }
  const [appointments, services] = data;

  const base = appointments.filter((a) => mode === 'mine' || !ACTIVE.includes(a.status));
  const matchesTab = (a) => tab === 'all'
    || (tab === 'upcoming' ? ACTIVE.includes(a.status) && a.date >= today : a.status === tab);
  const matchesFilters = (a) => (!service || a.service.id === Number(service))
    && (a.staff.name + a.service.name + a.reference + (a.staff.college || '')).toLowerCase().includes(query.toLowerCase());

  const list = base.filter((a) => matchesTab(a) && matchesFilters(a)).sort(sortAppointments);
  const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const current = Math.min(page, totalPages);
  const rows = list.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  const filterChange = (setter) => (value) => { setter(value); setPage(1); };
  const clearFilters = () => { setQuery(''); setService(''); setTab('all'); setPage(1); };

  const confirmCancel = async (a, notes) => {
    setBusyId(a.id);
    try {
      await appointmentApi.setStatus(a.id, 'cancelled', notes);
      toast('Appointment cancelled.');
      setCancelTarget(null);
    } catch (err) {
      toast(errorMessage(err, 'Could not cancel the appointment.'));
    } finally {
      setBusyId(null);
      reload();
    }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1>{HEADINGS[mode][0]}</h1>
          <p className="page-subtitle">{HEADINGS[mode][1]}</p>
        </div>
        <button type="button" className="tap btn" onClick={() => go('book')}>
          Book a meeting
        </button>
      </div>

      <div className="tabs">
        {TABS[mode].map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={'tab' + (tab === key ? ' active' : '')}
            onClick={() => filterChange(setTab)(key)}
          >
            {label}
            {key === 'all' && <span className="tab-count">{base.length}</span>}
          </button>
        ))}
      </div>

      <div className="toolbar card">
        <div className="search-field">
          <Icon name="search" size={18} />
          <input
            placeholder="Search by adviser, college, or code…"
            value={query}
            onChange={(e) => filterChange(setQuery)(e.target.value)}
          />
        </div>
        <select value={service} onChange={(e) => filterChange(setService)(e.target.value)}>
          <option value="">All services</option>
          {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        {(query || service || tab !== 'all') && (
          <button type="button" className="tap button-small" onClick={clearFilters}>Clear</button>
        )}
      </div>

      {rows.map((a) => {
        const feedback = a.rejection_reason || a.history.find((h) => h.status === 'rejected' && h.notes)?.notes;
        const cancelNote = a.status === 'cancelled'
          ? [...a.history].reverse().find((h) => h.status === 'cancelled' && h.notes)?.notes
          : null;
        return (
          <article className="card" key={a.id}>
            <div className="row sp wr">
              <div className="row">
                <CollegeBadge college={a.staff.college} name={a.staff.name} />
                <div>
                  <h3>{a.staff.name}</h3>
                  <div className="mut">
                    {longDate(a.date)}, {timeRange(a.time, a.duration_minutes)} · {formatVenue(a)}
                  </div>
                  <div className="mut">
                    {a.service.name} · {durationLabel(a.duration_minutes)}
                    {a.booked_by && a.booked_by.id !== a.student.id ? ` · Booked by ${a.booked_by.name}` : ''}
                  </div>
                </div>
              </div>
              <StatusPill status={a.status} />
            </div>

            <StatusPath status={a.status} />

            {a.status === 'rejected' && (
              <div className="feedback-note">
                Feedback from {shortFacultyName(a.staff.name)}: “{feedback || 'No reason provided.'}”
                <div style={{ marginTop: 6 }}>
                  <button type="button" className="link-button" onClick={() => go('book')}>
                    Pick another slot <Icon name="arrow" size={14} />
                  </button>
                </div>
              </div>
            )}

            {cancelNote && (
              <div className="feedback-note">
                <b>Cancellation reason:</b> “{cancelNote}”
              </div>
            )}

            <div className="meeting-card-foot">
              <div className="row wr" style={{ gap: 10 }}>
                <span className="meeting-ref">{a.reference}</span>
                <details>
                  <summary className="mut" style={{ cursor: 'pointer' }}>Timeline ({a.history.length})</summary>
                  {a.history.map((h) => (
                    <div className="timeline-entry" key={h.id}>
                      {new Date(h.at).toLocaleString()}: {h.status} by {h.by}
                      {h.notes && <div className="mut">Feedback: “{h.notes}”</div>}
                    </div>
                  ))}
                </details>
              </div>

              <div className="meeting-card-actions">
                {ACTIVE.includes(a.status) && (
                  <button
                    type="button"
                    className="tap button-small button-danger"
                    disabled={busyId === a.id}
                    onClick={() => setCancelTarget(a)}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          </article>
        );
      })}

      {!rows.length && (
        <div className="card empty-mascot">
          <SaliMascot size={80} />
          <h3>No meetings here</h3>
          <p className="mut">Try clearing your filters or book a new time with an adviser.</p>
        </div>
      )}

      {list.length > PAGE_SIZE && (
        <div className="table-footer" style={{ padding: '6px 0' }}>
          <span className="mut">
            Showing {(current - 1) * PAGE_SIZE + 1}–{(current - 1) * PAGE_SIZE + rows.length} of {list.length}
          </span>
          <div className="pager">
            <button type="button" className="page-button" disabled={current === 1} onClick={() => setPage(current - 1)}>Previous</button>
            {Array.from({ length: totalPages }, (_, i) => (
              <button
                key={i}
                type="button"
                className={'page-button' + (current === i + 1 ? ' active' : '')}
                onClick={() => setPage(i + 1)}
              >
                {i + 1}
              </button>
            ))}
            <button type="button" className="page-button" disabled={current === totalPages} onClick={() => setPage(current + 1)}>Next</button>
          </div>
        </div>
      )}

      {cancelTarget && (
        <CancelModal
          appointment={cancelTarget}
          role="student"
          dateLabel={fullDate(cancelTarget.date)}
          timeLabel={f12(cancelTarget.time)}
          busy={busyId === cancelTarget.id}
          onCancel={() => setCancelTarget(null)}
          onConfirm={(notes) => confirmCancel(cancelTarget, notes)}
        />
      )}
    </>
  );
}
