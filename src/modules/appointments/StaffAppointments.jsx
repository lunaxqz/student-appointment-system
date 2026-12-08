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
import { appointmentApi, catalogApi } from '../../lib/endpoints.js';
import { errorMessage } from '../../lib/api.js';
import { ACTIVE, f12 } from '../../lib/utils.js';
import { durationLabel, formatVenue, timeRange, venueBadgeText } from '../../lib/meetingFormat.js';
import { fullDate, sortAppointments } from './logic.js';

const PAGE_SIZE = 6;

const MODES = {
  requests: {
    title: 'Appointment Requests',
    subtitle: 'Review and respond to incoming student requests.',
    tabs: [['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['all', 'All']],
    firstTab: 'pending',
  },
  history: {
    title: 'Appointment History',
    subtitle: 'Review past appointments and status changes.',
    tabs: [['all', 'All'], ['completed', 'Completed'], ['rejected', 'Rejected'], ['cancelled', 'Cancelled']],
    firstTab: 'all',
  },
};

// mode: 'requests' (everything, answer pending ones) or 'history' (completed, rejected, cancelled)
export default function StaffAppointments({ mode }) {
  const { me, toast, go } = useApp();
  const { data, loading, error, reload } = useLoad((signal) => Promise.all([appointmentApi.list(signal), catalogApi.services(signal)]), []);
  const [busyId, setBusyId] = useState(null);
  const config = MODES[mode];
  const [direction, setDirection] = useState('incoming'); // 'incoming' | 'outgoing'
  const [tab, setTab] = useState(config.firstTab);
  const [query, setQuery] = useState('');
  const [service, setService] = useState('');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null); // { appt, status }

  useEffect(() => {
    setDirection('incoming');
    setTab(MODES[mode].firstTab);
    setPage(1);
  }, [mode]);

  useEffect(() => {
    if (!selectedId) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setSelectedId(null);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [selectedId]);

  if (!data) return <div className="card"><LoadState loading={loading} error={error} onRetry={reload} loadingText="Loading appointments…" /></div>;
  const [appointments, services] = data;

  const isIncoming = (a) => a.staff.id === me.id;
  const isOutgoing = (a) => a.staff.id !== me.id && (a.booked_by?.id === me.id || a.student.id === me.id);

  const modeFiltered = appointments.filter((a) => mode === 'requests' || !ACTIVE.includes(a.status));
  const incomingCount = modeFiltered.filter(isIncoming).length;
  const outgoingCount = modeFiltered.filter(isOutgoing).length;

  const base = modeFiltered.filter(direction === 'incoming' ? isIncoming : isOutgoing);
  const list = base
    .filter((a) => tab === 'all' || a.status === tab)
    .filter((a) => !service || a.service.id === Number(service))
    .filter((a) => (a.student.name + a.staff.name + a.service.name + a.reference).toLowerCase().includes(query.toLowerCase()))
    .sort(sortAppointments);
  const rows = list.slice((Math.min(page, Math.ceil(list.length / PAGE_SIZE) || 1) - 1) * PAGE_SIZE).slice(0, PAGE_SIZE);
  const firstTabCount = base.filter((a) => config.tabs[0][0] === 'all' || a.status === config.tabs[0][0]).length;

  const filtered = (setter) => (value) => { setter(value); setPage(1); };
  const switchDirection = (nextDir) => {
    setDirection(nextDir);
    setTab(nextDir === 'outgoing' && mode === 'requests' ? 'all' : config.firstTab);
    setPage(1);
  };
  const clearFilters = () => { setQuery(''); setService(''); setTab(direction === 'outgoing' && mode === 'requests' ? 'all' : config.firstTab); setPage(1); };

  const act = async (a, status, notes) => {
    setBusyId(a.id);
    try {
      await appointmentApi.setStatus(a.id, status, notes);
      toast('Appointment ' + status + '.');
      setSelectedId(null);
      setRejectTarget(null);
      setConfirmAction(null);
    } catch (err) {
      toast(errorMessage(err, 'Could not update the appointment.'));
    } finally {
      setBusyId(null);
      reload();
    }
  };

  const selected = appointments.find((a) => a.id === selectedId);
  const selectedLog = selected?.history || [];

  return (
    <>
      <div className="page-header">
        <div>
          <h1>{config.title}</h1>
          <p className="page-subtitle">{config.subtitle}</p>
        </div>
        {mode === 'requests' && (
          <button type="button" className="button button-primary button-large" onClick={() => go('book')}>
            <Icon name="plus" size={18} /> Book appointment
          </button>
        )}
      </div>

      <div className="direction-switch">
        <button
          type="button"
          className={'chip' + (direction === 'incoming' ? ' active' : '')}
          onClick={() => switchDirection('incoming')}
        >
          Incoming requests ({incomingCount})
        </button>
        <button
          type="button"
          className={'chip' + (direction === 'outgoing' ? ' active' : '')}
          onClick={() => switchDirection('outgoing')}
        >
          Appointments I booked ({outgoingCount})
        </button>
      </div>

      <div className="tabs">
        {config.tabs.map(([key, label], i) => (
          <button key={key} className={'tab' + (tab === key ? ' active' : '')} onClick={() => filtered(setTab)(key)}>
            {label}{i === 0 && <span className="tab-count">{firstTabCount}</span>}
          </button>
        ))}
      </div>

      <div className="toolbar card">
        <div className="search-field">
          <Icon name="search" size={18} />
          <input placeholder="Search by student or service…" value={query} onChange={(e) => filtered(setQuery)(e.target.value)} />
        </div>
        <select value={service} onChange={(e) => filtered(setService)(e.target.value)}>
          <option value="">All services</option>
          {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <button className="button" onClick={clearFilters}>Clear filters</button>
      </div>

      <div className="card table-card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{direction === 'incoming' ? 'Requester' : 'Faculty / College'}</th>
                <th>Service</th>
                <th>Requested date</th>
                <th>Time</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => {
                const incoming = isIncoming(a);
                const personName = incoming ? a.student.name : a.staff.name;
                return (
                  <tr key={a.id}>
                    <td>
                      <div className="person-cell">
                        <Avatar name={personName} small />
                        <div>
                          <div>{personName}</div>
                          {incoming ? (
                            <div className="text-muted text-small">
                              {a.student.role === 'staff'
                                ? `Faculty${a.student.college ? ` · ${a.student.college}` : ''}`
                                : (a.student.course || 'Student')}
                              {a.booked_by && a.booked_by.id !== a.student.id && ` · Booked by ${a.booked_by.name}`}
                            </div>
                          ) : (
                            <div className="text-muted text-small">
                              {a.staff.college || a.staff.dept || 'Faculty'}
                              {a.student.id !== me.id && ` · For ${a.student.name}`}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td>
                      {a.service.name}
                      <div className="venue-meta">
                        <span className={'venue-pill ' + (a.meeting_mode === 'online' ? 'venue-online' : 'venue-inperson')}>
                          {venueBadgeText(a)}
                        </span>
                        {a.meeting_location && <span className="text-muted text-small">{a.meeting_location}</span>}
                      </div>
                      {a.reason && <div className="text-muted text-small">“{a.reason}”</div>}
                    </td>
                    <td>{fullDate(a.date)}</td>
                    <td>
                      <div>{timeRange(a.time, a.duration_minutes)}</div>
                      <div className="text-muted text-small">{durationLabel(a.duration_minutes)}</div>
                    </td>
                    <td>
                      <StatusPill status={a.status} />
                      {a.rejection_reason && (
                        <div className="feedback-callout text-small">
                          <b>Rejection feedback:</b> {a.rejection_reason}
                        </div>
                      )}
                      <details>
                        <summary className="text-small text-muted">Timeline</summary>
                        {a.history.map((h) => (
                          <div className="timeline-entry" key={h.id}>
                            {new Date(h.at).toLocaleString()}: {h.status} by {h.by}
                            {h.notes && <div className="text-muted">Note: “{h.notes}”</div>}
                          </div>
                        ))}
                      </details>
                    </td>
                    <td>
                      <div className="appointment-actions">
                        <button type="button" className="button button-small button-icon" aria-label="View appointment" title="View" onClick={() => setSelectedId(a.id)}><Icon name="eye" size={16} /></button>
                        {incoming && a.status === 'pending' && <>
                          <button type="button" className="button button-small button-icon button-danger" aria-label="Reject appointment" title="Reject" disabled={busyId === a.id} onClick={() => setRejectTarget(a)}><Icon name="close" size={16} /></button>
                          <button type="button" className="button button-small button-primary button-icon" aria-label="Approve appointment" title="Approve" disabled={busyId === a.id} onClick={() => setConfirmAction({ appt: a, status: 'approved' })}><Icon name="check" size={16} /></button>
                        </>}
                        {incoming && a.status === 'approved' && <>
                          <button type="button" className="button button-small button-icon button-danger" aria-label="Cancel appointment" title="Cancel" disabled={busyId === a.id} onClick={() => setConfirmAction({ appt: a, status: 'cancelled' })}><Icon name="close" size={16} /></button>
                          <button type="button" className="button button-small button-primary button-icon" aria-label="Mark appointment complete" title="Mark done" disabled={busyId === a.id} onClick={() => setConfirmAction({ appt: a, status: 'completed' })}><Icon name="check" size={16} /></button>
                        </>}
                        {!incoming && ACTIVE.includes(a.status) && (
                          <button type="button" className="button button-small button-danger" disabled={busyId === a.id} onClick={() => setConfirmAction({ appt: a, status: 'cancelled' })}>Cancel</button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!rows.length && <p className="text-muted empty-state">Nothing here yet.</p>}
        <Pager page={page} totalItems={list.length} pageSize={PAGE_SIZE} onPage={setPage} noun="appointments" />
      </div>

      {selected && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSelectedId(null);
        }}>
          <div className="appointment-modal" role="dialog" aria-modal="true" aria-labelledby="appointment-modal-title">
            <div className="modal-header">
              <div>
                <p className="text-muted text-small">{selected.reference}</p>
                <h2 id="appointment-modal-title">Appointment details</h2>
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
              <div><dt>Service</dt><dd>{selected.service.name}</dd></div>
              <div><dt>Requested date</dt><dd>{fullDate(selected.date)}</dd></div>
              <div><dt>Time & duration</dt><dd>{timeRange(selected.time, selected.duration_minutes)} ({durationLabel(selected.duration_minutes)})</dd></div>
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
                    {h.notes && <div className="text-muted text-small">“{h.notes}”</div>}
                  </div>
                ))}
              </div>
            )}

            <div className="modal-actions">
              <button type="button" className="button" onClick={() => setSelectedId(null)}>Close</button>
              {isIncoming(selected) && selected.status === 'pending' && <>
                <button type="button" className="button button-danger" disabled={busyId === selected.id} onClick={() => setRejectTarget(selected)}>Reject</button>
                <button type="button" className="button button-primary" disabled={busyId === selected.id} onClick={() => setConfirmAction({ appt: selected, status: 'approved' })}>Approve</button>
              </>}
              {!isIncoming(selected) && ACTIVE.includes(selected.status) && (
                <button type="button" className="button button-danger" disabled={busyId === selected.id} onClick={() => setConfirmAction({ appt: selected, status: 'cancelled' })}>Cancel appointment</button>
              )}
            </div>
          </div>
        </div>
      )}

      {rejectTarget && (
        <RejectModal
          appointment={rejectTarget}
          dateLabel={fullDate(rejectTarget.date)}
          timeLabel={f12(rejectTarget.time)}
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
            message: 'The student will see this appointment as confirmed on their schedule.',
            confirmLabel: 'Yes, approve',
            danger: false,
          },
          completed: {
            title: 'Mark appointment as completed?',
            message: 'This moves the appointment to your completed history.',
            confirmLabel: 'Yes, mark completed',
            danger: false,
          },
          cancelled: {
            title: 'Cancel this approved appointment?',
            message: 'The time slot will be freed and the appointment will be marked cancelled.',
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
              { label: 'Service', value: appt.service.name },
              { label: 'Date & time', value: `${fullDate(appt.date)} · ${f12(appt.time)}` },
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
