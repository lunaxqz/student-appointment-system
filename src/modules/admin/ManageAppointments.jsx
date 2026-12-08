import { useEffect, useState } from 'react';
import { useApp } from '../../context.jsx';
import Icon from '../../components/Icons.jsx';
import Avatar from '../../components/Avatar.jsx';
import Pager from '../../components/Pager.jsx';
import StatusPill from '../../components/StatusPill.jsx';
import LoadState from '../../components/LoadState.jsx';
import RejectModal from '../../components/RejectModal.jsx';
import ConfirmModal from '../../components/ConfirmModal.jsx';
import useLoad from '../../lib/useLoad.js';
import { adminApi, catalogApi } from '../../lib/endpoints.js';
import { errorMessage } from '../../lib/api.js';
import { durationLabel, formatVenue, venueBadgeText } from '../../lib/meetingFormat.js';
import { dateText, timeText } from './format.js';

const PAGE_SIZE = 6;
const STATUSES = ['pending', 'approved', 'completed', 'rejected', 'cancelled'];

// Searching, filtering and paging happen on the server (GET /api/admin/appointments).
export default function ManageAppointments() {
  const { toast } = useApp();
  const [query, setQuery] = useState('');     // what the admin is typing
  const [search, setSearch] = useState('');   // what is sent to the server (debounced)
  const [service, setService] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null); // { appt, status }

  useEffect(() => {
    const timer = setTimeout(() => { setSearch(query); setPage(1); }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const services = useLoad((signal) => catalogApi.services(signal), []);
  const list = useLoad(
    (signal) => adminApi.listAppointments({ q: search.trim(), service, status, page, pageSize: PAGE_SIZE }, signal).then((res) => {
      // The last item on the last page was removed or filtered away: step back to the new last page.
      if (!res.items.length && res.total > 0 && page > 1) { setPage(Math.ceil(res.total / PAGE_SIZE)); return null; }
      return res;
    }),
    [search, service, status, page]
  );
  const result = list.data || { items: [], total: 0 };
  const rows = result.items;

  const filtered = (setter) => (value) => { setter(value); setPage(1); };
  const clearFilters = () => { setQuery(''); setSearch(''); setService(''); setStatus(''); setPage(1); };
  const act = async (a, next, notes) => {
    setBusyId(a.id);
    try {
      await adminApi.setAppointmentStatus(a.id, next, notes);
      toast('Appointment ' + next + '.');
      setSelectedId(null);
      setRejectTarget(null);
      setConfirmAction(null);
    } catch (err) {
      toast(errorMessage(err, 'Could not update the appointment.'));
    } finally {
      setBusyId(null);
      list.reload();
    }
  };

  useEffect(() => {
    if (!selectedId) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setSelectedId(null);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [selectedId]);

  const selected = rows.find((a) => a.id === selectedId);
  const selectedLog = selected?.history || [];

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Manage Appointments</h1>
          <p className="page-subtitle">Monitor, filter, and review appointment records across the portal.</p>
        </div>
      </div>

      <div className="toolbar card">
        <div className="search-field">
          <Icon name="search" size={18} />
          <input placeholder="Search by ID, student, or faculty…" maxLength={100} value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <select value={service} onChange={(e) => filtered(setService)(e.target.value)}>
          <option value="">All services</option>
          {(services.data || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select value={status} onChange={(e) => filtered(setStatus)(e.target.value)}>
          <option value="">Any status</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
        </select>
        <button className="button" onClick={clearFilters}>Clear filters</button>
      </div>

      <div className="card table-card" aria-busy={list.loading}>
        <div className="panel-header" style={{ padding: '20px 22px 0' }}>
          <div><h2>Appointments</h2><p className="text-muted text-small">All appointment records</p></div>
        </div>
        {list.error ? (
          <LoadState error={list.error} onRetry={list.reload} />
        ) : (
          <>
            <div className="table-wrap" style={list.loading && rows.length ? { opacity: 0.6 } : undefined}>
              <table>
                <thead><tr><th>Reference</th><th>Student</th><th>Faculty</th><th>Service</th><th>Date & time</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {rows.map((a) => (
                    <tr key={a.id}>
                      <td className="text-muted">{a.reference}</td>
                      <td><div className="person-cell"><Avatar name={a.student.name} small /> {a.student.name}</div></td>
                      <td>{a.staff.name}</td>
                      <td>
                        {a.service.name}
                        <div className="venue-meta">
                          <span className={'venue-pill ' + (a.meeting_mode === 'online' ? 'venue-online' : 'venue-inperson')}>
                            {venueBadgeText(a)}
                          </span>
                        </div>
                      </td>
                      <td>
                        <b>{dateText(a.date)}</b>
                        <div className="text-muted text-small">{timeText(a.date)} · {durationLabel(a.duration_minutes)}</div>
                      </td>
                      <td><StatusPill status={a.status} /></td>
                      <td>
                        <div className="appointment-actions">
                          <button type="button" className="button button-small button-icon" aria-label="View appointment" title="View" onClick={() => setSelectedId(a.id)}><Icon name="eye" size={16} /></button>
                          {a.status === 'pending' && <>
                            <button type="button" className="button button-small button-icon button-danger" aria-label="Reject appointment" title="Reject" disabled={busyId === a.id} onClick={() => setRejectTarget(a)}><Icon name="close" size={16} /></button>
                            <button type="button" className="button button-small button-primary button-icon" aria-label="Approve appointment" title="Approve" disabled={busyId === a.id} onClick={() => setConfirmAction({ appt: a, status: 'approved' })}><Icon name="check" size={16} /></button>
                          </>}
                          {a.status === 'approved' && <>
                            <button type="button" className="button button-small button-icon button-danger" aria-label="Cancel appointment" title="Cancel" disabled={busyId === a.id} onClick={() => setConfirmAction({ appt: a, status: 'cancelled' })}><Icon name="close" size={16} /></button>
                            <button type="button" className="button button-small button-primary button-icon" aria-label="Mark appointment complete" title="Mark done" disabled={busyId === a.id} onClick={() => setConfirmAction({ appt: a, status: 'completed' })}><Icon name="check" size={16} /></button>
                          </>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {list.loading && !rows.length && <LoadState loading loadingText="Loading appointments…" />}
            {!list.loading && !rows.length && <p className="text-muted empty-state">No appointments match.</p>}
            <Pager page={page} totalItems={result.total} pageSize={PAGE_SIZE} onPage={setPage} noun="appointments" />
          </>
        )}
      </div>

      {selected && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSelectedId(null);
        }}>
          <div className="appointment-modal" role="dialog" aria-modal="true" aria-labelledby="admin-appointment-modal-title">
            <div className="modal-header">
              <div>
                <p className="text-muted text-small">{selected.reference}</p>
                <h2 id="admin-appointment-modal-title">Appointment details</h2>
              </div>
              <button type="button" className="modal-close" aria-label="Close details" onClick={() => setSelectedId(null)}>×</button>
            </div>

            <div className="modal-person">
              <Avatar name={selected.student.name} />
              <div>
                <b>{selected.student.name}</b>
                <div className="text-muted text-small">Student</div>
              </div>
              <StatusPill status={selected.status} />
            </div>

            <dl className="appointment-details">
              <div><dt>Faculty</dt><dd>{selected.staff.name}</dd></div>
              <div><dt>Service</dt><dd>{selected.service.name}</dd></div>
              <div><dt>Requested date</dt><dd>{dateText(selected.date)}</dd></div>
              <div><dt>Time & duration</dt><dd>{timeText(selected.date)} ({durationLabel(selected.duration_minutes)})</dd></div>
              <div><dt>Venue / Platform</dt><dd>{formatVenue(selected)}</dd></div>
              <div><dt>Reason</dt><dd>{selected.reason || 'No reason provided.'}</dd></div>
              {selected.rejection_reason && (
                <div><dt>Rejection feedback</dt><dd>{selected.rejection_reason}</dd></div>
              )}
            </dl>

            {selectedLog.length > 0 && (
              <div className="modal-timeline">
                <h3>Status timeline</h3>
                {selectedLog.map((h) => (
                  <div className="timeline-entry" key={h.id}>
                    <b>{h.status}</b>
                    <span>{new Date(h.at).toLocaleString()} · {h.by}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="modal-actions">
              <button type="button" className="button" onClick={() => setSelectedId(null)}>Close</button>
              {selected.status === 'pending' && <>
                <button type="button" className="button button-danger" disabled={busyId === selected.id} onClick={() => setRejectTarget(selected)}>Reject</button>
                <button type="button" className="button button-primary" disabled={busyId === selected.id} onClick={() => setConfirmAction({ appt: selected, status: 'approved' })}>Approve</button>
              </>}
            </div>
          </div>
        </div>
      )}

      {rejectTarget && (
        <RejectModal
          appointment={rejectTarget}
          dateLabel={dateText(rejectTarget.date)}
          timeLabel={timeText(rejectTarget.date)}
          busy={busyId === rejectTarget.id}
          onCancel={() => setRejectTarget(null)}
          onConfirm={(notes) => act(rejectTarget, 'rejected', notes)}
        />
      )}

      {confirmAction && (() => {
        const { appt, status } = confirmAction;
        const copy = {
          approved: {
            title: 'Approve this appointment?',
            message: 'This confirms the appointment on behalf of the faculty member.',
            confirmLabel: 'Yes, approve',
            danger: false,
          },
          completed: {
            title: 'Mark appointment as completed?',
            message: 'This records the appointment as completed.',
            confirmLabel: 'Yes, mark completed',
            danger: false,
          },
          cancelled: {
            title: 'Cancel this approved appointment?',
            message: 'The time slot will be released and the appointment will be marked cancelled.',
            confirmLabel: 'Yes, cancel appointment',
            danger: true,
          },
        }[status];
        return (
          <ConfirmModal
            title={copy.title}
            message={copy.message}
            details={[
              { label: 'Student', value: appt.student.name },
              { label: 'Faculty', value: appt.staff.name },
              { label: 'Service', value: appt.service.name },
              { label: 'Date & time', value: `${dateText(appt.date)} · ${timeText(appt.date)}` },
            ]}
            confirmLabel={copy.confirmLabel}
            danger={copy.danger}
            busy={busyId === appt.id}
            onCancel={() => setConfirmAction(null)}
            onConfirm={() => act(appt, status)}
          />
        );
      })()}
    </>
  );
}
