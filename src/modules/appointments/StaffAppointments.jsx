import { useEffect, useState } from 'react';
import { useApp } from '../../context.jsx';
import Icon from '../../components/Icons.jsx';
import Avatar from '../../components/Avatar.jsx';
import CollegeBadge from '../../components/CollegeBadge.jsx';
import SaliMascot from '../../components/SaliMascot.jsx';
import Pager from '../../components/Pager.jsx';
import StatusPill from '../../components/StatusPill.jsx';
import StatusPath from '../../components/StatusPath.jsx';
import LoadState from '../../components/LoadState.jsx';
import RejectModal from '../../components/RejectModal.jsx';
import CancelModal from '../../components/CancelModal.jsx';
import ConfirmModal from '../../components/ConfirmModal.jsx';
import useLoad from '../../lib/useLoad.js';
import { appointmentApi, catalogApi } from '../../lib/endpoints.js';
import { errorMessage } from '../../lib/api.js';
import { ACTIVE, f12 } from '../../lib/utils.js';
import { durationLabel, formatVenue, timeRange } from '../../lib/meetingFormat.js';
import { fullDate, longDate, sortAppointments } from './logic.js';

const PAGE_SIZE = 6;

const MODES = {
  requests: {
    title: 'Requests & Bookings',
    subtitle: 'Respond to incoming requests or review appointments you booked.',
    tabs: [['pending', 'Waiting'], ['approved', 'Confirmed'], ['rejected', 'Declined'], ['all', 'All']],
    firstTab: 'pending',
  },
  history: {
    title: 'Past meetings',
    subtitle: 'Completed, declined, and cancelled appointments.',
    tabs: [['all', 'All'], ['completed', 'Done'], ['rejected', 'Declined'], ['cancelled', 'Cancelled']],
    firstTab: 'all',
  },
};

export default function StaffAppointments({ mode }) {
  const { me, toast, go } = useApp();
  const { data, loading, error, reload } = useLoad((signal) => Promise.all([appointmentApi.list(signal), catalogApi.services(signal)]), []);
  const [busyId, setBusyId] = useState(null);
  const config = MODES[mode];
  const [direction, setDirection] = useState('incoming');
  const [tab, setTab] = useState(config.firstTab);
  const [query, setQuery] = useState('');
  const [service, setService] = useState('');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);
  const [showStudentDetails, setShowStudentDetails] = useState(false);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);

  useEffect(() => {
    setDirection('incoming');
    setTab(MODES[mode].firstTab);
    setPage(1);
  }, [mode]);

  useEffect(() => {
    setShowStudentDetails(false);
    if (!selectedId) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setSelectedId(null);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [selectedId]);

  if (!data) {
    return (
      <div className="card">
        <LoadState loading={loading} error={error} onRetry={reload} loadingText="Loading appointments…" />
      </div>
    );
  }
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
  const clearFilters = () => {
    setQuery('');
    setService('');
    setTab(direction === 'outgoing' && mode === 'requests' ? 'all' : config.firstTab);
    setPage(1);
  };

  const act = async (a, status, notes) => {
    setBusyId(a.id);
    try {
      await appointmentApi.setStatus(a.id, status, notes);
      toast('Appointment ' + status + '.');
      setSelectedId(null);
      setRejectTarget(null);
      setCancelTarget(null);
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
          <button type="button" className="tap btn" onClick={() => go('book')}>
            Book a meeting
          </button>
        )}
      </div>

      <div className="direction-switch">
        <div className="seg" role="group" aria-label="Booking direction">
          <button type="button" className={direction === 'incoming' ? 'on' : ''} onClick={() => switchDirection('incoming')}>
            Incoming ({incomingCount})
          </button>
          <button type="button" className={direction === 'outgoing' ? 'on' : ''} onClick={() => switchDirection('outgoing')}>
            Booked by me ({outgoingCount})
          </button>
        </div>
      </div>

      <div className="tabs">
        {config.tabs.map(([key, label], i) => (
          <button key={key} type="button" className={'tab' + (tab === key ? ' active' : '')} onClick={() => filtered(setTab)(key)}>
            {label}
            {i === 0 && <span className="tab-count">{firstTabCount}</span>}
          </button>
        ))}
      </div>

      <div className="toolbar card">
        <div className="search-field">
          <Icon name="search" size={18} />
          <input placeholder="Search by name, service, or code…" value={query} onChange={(e) => filtered(setQuery)(e.target.value)} />
        </div>
        <select value={service} onChange={(e) => filtered(setService)(e.target.value)}>
          <option value="">All services</option>
          {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        {(query || service) && (
          <button type="button" className="tap button-small" onClick={clearFilters}>Clear</button>
        )}
      </div>

      {rows.map((a) => {
        const incoming = isIncoming(a);
        const personName = incoming ? a.student.name : a.staff.name;
        const personCollege = incoming ? a.student.college : a.staff.college;
        const subLine = incoming
          ? [
              a.student.role === 'staff'
                ? `Faculty${a.student.college ? ` · ${a.student.college}` : ''}`
                : (a.student.course || 'Student'),
              a.booked_by && a.booked_by.id !== a.student.id ? `Booked by ${a.booked_by.name}` : '',
            ].filter(Boolean).join(' · ')
          : [
              a.staff.college || a.staff.dept || 'Faculty',
              a.student.id !== me.id ? `For ${a.student.name}` : '',
            ].filter(Boolean).join(' · ');

        return (
          <article className="card" key={a.id}>
            <div className="row sp wr">
              <div className="row">
                <CollegeBadge college={personCollege} name={personName} />
                <div>
                  <h3>{personName}</h3>
                  <div className="mut">
                    {longDate(a.date)}, {timeRange(a.time, a.duration_minutes)} · {formatVenue(a)}
                  </div>
                  <div className="mut">
                    {[a.service.name, durationLabel(a.duration_minutes), subLine].filter(Boolean).join(' · ')}
                  </div>
                </div>
              </div>
              <StatusPill status={a.status} />
            </div>

            <StatusPath status={a.status} />

            {a.reason && (
              <div className="feedback-note">
                <b>Note:</b> “{a.reason}”
              </div>
            )}

            {a.rejection_reason && (
              <div className="feedback-note">
                <b>Feedback sent:</b> “{a.rejection_reason}”
              </div>
            )}

            {a.status === 'cancelled' && (() => {
              const cancelNote = [...(a.history || [])].reverse().find((h) => h.status === 'cancelled' && h.notes)?.notes;
              return cancelNote ? (
                <div className="feedback-note">
                  <b>Cancellation reason:</b> “{cancelNote}”
                </div>
              ) : null;
            })()}

            <div className="meeting-card-foot">
              <span className="meeting-ref">{a.reference}</span>
              <div className="meeting-card-actions">
                <button type="button" className="tap button-small" onClick={() => setSelectedId(a.id)}>Details</button>
                {incoming && a.status === 'pending' && (
                  <>
                    <button type="button" className="tap button-small button-danger" disabled={busyId === a.id} onClick={() => setRejectTarget(a)}>Decline</button>
                    <button type="button" className="tap btn button-small" disabled={busyId === a.id} onClick={() => setConfirmAction({ appt: a, status: 'approved' })}>Approve</button>
                  </>
                )}
                {incoming && a.status === 'approved' && (
                  <>
                    <button type="button" className="tap button-small button-danger" disabled={busyId === a.id} onClick={() => setCancelTarget(a)}>Cancel</button>
                    <button type="button" className="tap btn button-small" disabled={busyId === a.id} onClick={() => setConfirmAction({ appt: a, status: 'completed' })}>Mark done</button>
                  </>
                )}
                {!incoming && ACTIVE.includes(a.status) && (
                  <button type="button" className="tap button-small button-danger" disabled={busyId === a.id} onClick={() => setCancelTarget(a)}>Cancel</button>
                )}
              </div>
            </div>
          </article>
        );
      })}

      {!rows.length && (
        <div className="card empty-mascot">
          <SaliMascot size={80} />
          <h3>Nothing here yet</h3>
          <p className="mut">No appointments match this view right now.</p>
        </div>
      )}

      {list.length > PAGE_SIZE && (
        <Pager page={page} totalItems={list.length} pageSize={PAGE_SIZE} onPage={setPage} noun="appointments" />
      )}

      {selected && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSelectedId(null);
        }}>
          <div className="appointment-modal" role="dialog" aria-modal="true" aria-labelledby="appointment-modal-title">
            <div className="modal-header">
              <div>
                <p className="mut">{selected.reference}</p>
                <h2 id="appointment-modal-title">Appointment details</h2>
              </div>
              <button type="button" className="modal-close" aria-label="Close details" onClick={() => setSelectedId(null)}>×</button>
            </div>

            <button
              type="button"
              className={'modal-person modal-person-clickable' + (showStudentDetails ? ' is-open' : '')}
              onClick={() => setShowStudentDetails((v) => !v)}
              aria-expanded={showStudentDetails}
            >
              <Avatar name={selected.student.name} />
              <div style={{ textAlign: 'left', flex: 1, minWidth: 0 }}>
                <b style={{ display: 'block' }}>{selected.student.name}</b>
                <div className="mut">
                  {selected.student.role === 'staff' ? 'Faculty' : (selected.student.course || 'Student')}
                  {' · '}
                  <span style={{ color: 'var(--brand)', fontWeight: 800 }}>
                    {showStudentDetails ? 'Hide details' : 'View details'}
                  </span>
                </div>
              </div>
              <StatusPill status={selected.status} />
            </button>

            {showStudentDetails && (
              <dl className="student-profile-drawer">
                <div><dt>Full name</dt><dd>{selected.student.name}</dd></div>
                <div><dt>Role</dt><dd>{selected.student.role === 'staff' ? 'Faculty / Staff' : 'Student'}</dd></div>
                {selected.student.email && <div><dt>WMSU Email</dt><dd>{selected.student.email}</dd></div>}
                {selected.student.student_id && <div><dt>Student ID</dt><dd>{selected.student.student_id}</dd></div>}
                {selected.student.college && <div><dt>College / Office</dt><dd>{selected.student.college}</dd></div>}
                {selected.student.course && <div><dt>Course / Program</dt><dd>{selected.student.course}</dd></div>}
                {selected.student.dept && <div><dt>Department</dt><dd>{selected.student.dept}</dd></div>}
                {selected.student.title && <div><dt>Title</dt><dd>{selected.student.title}</dd></div>}
              </dl>
            )}

            <dl className="appointment-details">
              <div><dt>Service</dt><dd>{selected.service.name}</dd></div>
              <div><dt>Date</dt><dd>{fullDate(selected.date)}</dd></div>
              <div><dt>Time & duration</dt><dd>{timeRange(selected.time, selected.duration_minutes)} ({durationLabel(selected.duration_minutes)})</dd></div>
              <div><dt>Venue / Platform</dt><dd>{formatVenue(selected)}</dd></div>
              <div><dt>Reason</dt><dd>{selected.reason || 'No reason provided.'}</dd></div>
              {selected.rejection_reason && (
                <div><dt>Feedback sent</dt><dd>{selected.rejection_reason}</dd></div>
              )}
            </dl>

            {selectedLog.length > 0 && (
              <div className="modal-timeline">
                <h3>Timeline</h3>
                {selectedLog.map((h) => (
                  <div className="timeline-entry" key={h.id}>
                    <b>{h.status}</b>
                    <span>{new Date(h.at).toLocaleString()} · {h.by}</span>
                    {h.notes && <div className="mut">“{h.notes}”</div>}
                  </div>
                ))}
              </div>
            )}

            <div className="modal-actions">
              <button type="button" className="tap button-small" onClick={() => setSelectedId(null)}>Close</button>
              {isIncoming(selected) && selected.status === 'pending' && (
                <>
                  <button type="button" className="tap button-small button-danger" disabled={busyId === selected.id} onClick={() => setRejectTarget(selected)}>Decline</button>
                  <button type="button" className="tap btn button-small" disabled={busyId === selected.id} onClick={() => setConfirmAction({ appt: selected, status: 'approved' })}>Approve</button>
                </>
              )}
              {isIncoming(selected) && selected.status === 'approved' && (
                <>
                  <button type="button" className="tap button-small button-danger" disabled={busyId === selected.id} onClick={() => setCancelTarget(selected)}>Cancel</button>
                  <button type="button" className="tap btn button-small" disabled={busyId === selected.id} onClick={() => setConfirmAction({ appt: selected, status: 'completed' })}>Mark done</button>
                </>
              )}
              {!isIncoming(selected) && ACTIVE.includes(selected.status) && (
                <button type="button" className="tap button-small button-danger" disabled={busyId === selected.id} onClick={() => setCancelTarget(selected)}>Cancel appointment</button>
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

      {cancelTarget && (
        <CancelModal
          appointment={cancelTarget}
          role={isIncoming(cancelTarget) ? 'staff' : 'student'}
          dateLabel={fullDate(cancelTarget.date)}
          timeLabel={f12(cancelTarget.time)}
          busy={busyId === cancelTarget.id}
          onCancel={() => setCancelTarget(null)}
          onConfirm={(notes) => act(cancelTarget, 'cancelled', notes)}
        />
      )}

      {confirmAction && (() => {
        const { appt, status } = confirmAction;
        const copy = {
          approved: {
            title: 'Approve this appointment?',
            message: 'The requester will see this appointment as confirmed.',
            confirmLabel: 'Yes, approve',
            danger: false,
          },
          completed: {
            title: 'Mark appointment as completed?',
            message: 'This moves the appointment to your past meetings.',
            confirmLabel: 'Yes, mark done',
            danger: false,
          },
          cancelled: {
            title: 'Cancel this appointment?',
            message: 'The time slot will be released and marked cancelled.',
            confirmLabel: 'Yes, cancel',
            danger: true,
          },
        }[status];
        return (
          <ConfirmModal
            title={copy.title}
            message={copy.message}
            details={[
              { label: 'Person', value: isIncoming(appt) ? appt.student.name : appt.staff.name },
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
