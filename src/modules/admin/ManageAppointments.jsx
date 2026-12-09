import { Fragment, useCallback, useEffect, useState } from 'react';
import { useApp } from '../../context.jsx';
import Icon from '../../components/Icons.jsx';
import { initials } from '../../components/Avatar.jsx';
import Pager from '../../components/Pager.jsx';
import LoadState from '../../components/LoadState.jsx';
import RejectModal from '../../components/RejectModal.jsx';
import CancelModal from '../../components/CancelModal.jsx';
import ConfirmModal from '../../components/ConfirmModal.jsx';
import useLoad from '../../lib/useLoad.js';
import { adminApi, catalogApi } from '../../lib/endpoints.js';
import { errorMessage } from '../../lib/api.js';
import { durationLabel, formatVenue, venueBadgeText } from '../../lib/meetingFormat.js';
import { dateText, timeText } from './format.js';

const PAGE_SIZE = 12;

const AVATAR_COLORS = ['#7a5af8', '#d9740b', '#2f7fd8', '#0e8f86', '#c62d3b', '#b97a0a'];
function avatarColor(name = '') {
  const hash = [...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

const STATUS_META = {
  pending: { label: 'Waiting', color: 'var(--gold)' },
  approved: { label: 'Confirmed', color: 'var(--blue)' },
  completed: { label: 'Done', color: '#0e8f86' },
  rejected: { label: 'Declined', color: 'var(--redt)' },
  cancelled: { label: 'Cancelled', color: 'var(--mut)' },
};

function dayKey(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dayHeading(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric' });
}

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function ManageAppointments() {
  const { toast } = useApp();
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [service, setService] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [countsTick, setCountsTick] = useState(0);
  const [counts, setCounts] = useState({ total: 0, pending: 0, approved: 0, completed: 0, rejected: 0, cancelled: 0 });

  const refreshCounts = useCallback(() => setCountsTick((n) => n + 1), []);

  useEffect(() => {
    const timer = setTimeout(() => { setSearch(query); setPage(1); }, 260);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const controller = new AbortController();
    adminApi.dashboard(controller.signal)
      .then((d) => {
        const by = d.appointments.byStatus || {};
        setCounts({
          total: d.appointments.total || 0,
          pending: by.pending || 0,
          approved: by.approved || 0,
          completed: by.completed || 0,
          rejected: by.rejected || 0,
          cancelled: by.cancelled || 0,
        });
      })
      .catch(() => {});
    return () => controller.abort();
  }, [countsTick]);

  const services = useLoad((signal) => catalogApi.services(signal), []);
  const list = useLoad(
    (signal) => adminApi.listAppointments({ q: search.trim(), service, status, page, pageSize: PAGE_SIZE }, signal).then((res) => {
      if (!res.items.length && res.total > 0 && page > 1) {
        setPage(Math.ceil(res.total / PAGE_SIZE));
        return null;
      }
      return res;
    }),
    [search, service, status, page]
  );

  const result = list.data || { items: [], total: 0 };
  const rows = result.items;

  useEffect(() => {
    if (!selectedId) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (rejectTarget || cancelTarget || confirmAction || deleteTarget) return;
      setSelectedId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedId, rejectTarget, cancelTarget, confirmAction, deleteTarget]);

  const act = async (a, next, notes) => {
    setBusyId(a.id);
    try {
      await adminApi.setAppointmentStatus(a.id, next, notes);
      toast('Appointment ' + next + '.');
      setRejectTarget(null);
      setCancelTarget(null);
      setConfirmAction(null);
      refreshCounts();
    } catch (err) {
      toast(errorMessage(err, 'Could not update the appointment.'));
    } finally {
      setBusyId(null);
      list.reload();
    }
  };

  const remove = async (a) => {
    setBusyId(a.id);
    try {
      await adminApi.deleteAppointment(a.id);
      toast(`${a.reference} deleted.`);
      setSelectedId(null);
      setDeleteTarget(null);
      refreshCounts();
    } catch (err) {
      toast(errorMessage(err, 'Could not delete the appointment.'));
    } finally {
      setBusyId(null);
      list.reload();
    }
  };

  const selected = rows.find((a) => a.id === selectedId) || null;
  const selectedLog = selected?.history || [];
  const today = todayKey();

  const tabItems = [
    ['', 'All', counts.total],
    ['pending', 'Awaiting reply', counts.pending, true],
    ['approved', 'Confirmed', counts.approved],
    ['completed', 'Done', counts.completed],
    ['rejected', 'Declined', counts.rejected],
    ['cancelled', 'Cancelled', counts.cancelled],
  ];

  // Group current page rows by calendar day
  const groups = [];
  rows.forEach((a) => {
    const dk = dayKey(a.date);
    const prev = groups[groups.length - 1];
    if (!prev || prev.key !== dk) {
      groups.push({ key: dk, label: dayHeading(a.date), isToday: dk === today, items: [a] });
    } else {
      prev.items.push(a);
    }
  });

  const drawerProgress = (a) => {
    const s = a.status;
    const reached = s === 'pending' ? 1 : 3;
    const finalLabel = s === 'pending'
      ? 'Confirmed'
      : (STATUS_META[s]?.label || s);
    const accent = s === 'pending'
      ? 'var(--blue)'
      : (STATUS_META[s]?.color || 'var(--blue)');
    const steps = ['Sent', 'Reviewed', finalLabel];
    return (
      <div className="aa-path" style={{ '--c': accent }}>
        {steps.map((lbl, idx) => {
          const on = idx < reached;
          const line = idx < reached - 1;
          const stepColor = idx === 2 && on && s === 'rejected' ? 'var(--redt)' : accent;
          return (
            <div
              key={lbl + idx}
              className={(on ? 'on' : '') + (line ? ' ln' : '')}
              style={{ '--c': stepColor }}
            >
              {lbl}
            </div>
          );
        })}
      </div>
    );
  };

  const cancelNoteFor = (a) => (
    [...(a.history || [])].reverse().find((h) => h.status === 'cancelled' && h.notes)?.notes || null
  );

  return (
    <div className="au-page">
      {/* Open Typographic Header */}
      <header className="au-head">
        <h1>
          Appointments <span>{counts.total || result.total}</span>
        </h1>
      </header>

      {/* Status Tabs + Service Filter + Pill Search */}
      <div className="au-tools">
        <div className="au-tabs" role="tablist" aria-label="Filter appointments by status">
          {tabItems.map(([key, label, count, warn]) => (
            <button
              key={key || 'all'}
              type="button"
              role="tab"
              className={warn ? 'warn' : undefined}
              aria-selected={status === key}
              onClick={() => { setStatus(key); setPage(1); setSelectedId(null); }}
            >
              {label}
              <sup>{count}</sup>
            </button>
          ))}
        </div>

        <div className="aa-right-tools">
          <select
            className="aa-sel"
            aria-label="Filter by service"
            value={service}
            onChange={(e) => { setService(e.target.value); setPage(1); }}
          >
            <option value="">All services</option>
            {(services.data || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>

          <div className="au-search">
            <Icon name="search" size={16} />
            <input
              type="search"
              placeholder="Search ID, student or faculty"
              aria-label="Search appointments"
              maxLength={100}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Day-Grouped Borderless Appointment Rows */}
      {list.error ? (
        <div className="au-empty"><LoadState error={list.error} onRetry={list.reload} /></div>
      ) : (
        <div aria-busy={list.loading} style={list.loading && rows.length ? { opacity: 0.6 } : undefined}>
          {groups.map((grp) => (
            <Fragment key={grp.key}>
              <div className={'aa-day' + (grp.isToday ? ' is-today' : '')}>
                <b>{grp.label}</b>
              </div>

              <div className="au-rows">
                {grp.items.map((a) => {
                  const meta = STATUS_META[a.status] || { label: a.status, color: 'var(--mut)' };
                  const isOpen = selectedId === a.id;
                  const isOnline = a.meeting_mode === 'online';
                  return (
                    <div
                      key={a.id}
                      role="button"
                      tabIndex={0}
                      className={'au-row aa-row' + (a.status === 'cancelled' ? ' is-cancelled' : '') + (isOpen ? ' is-open' : '')}
                      onClick={() => setSelectedId(a.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedId(a.id);
                        }
                      }}
                    >
                      <div className="aa-tm">
                        <span>{timeText(a.date)}</span>
                        <small>{durationLabel(a.duration_minutes)}</small>
                      </div>

                      <div className="au-who">
                        <span className="au-av" style={{ '--c': avatarColor(a.student.name) }}>
                          {initials(a.student.name)}
                        </span>
                        <span className="au-who-text">
                          <strong>{a.student.name}</strong>
                          <small>with {a.staff.name}</small>
                        </span>
                      </div>

                      <div className="aa-svc">
                        <span>{a.service.name}</span>
                        <small>
                          <span className={'aa-fmt' + (isOnline ? ' on' : '')}>{venueBadgeText(a)}</span>
                        </small>
                      </div>

                      <div className="aa-stt" style={{ '--c': meta.color }}>
                        {meta.label}
                      </div>

                      <div className="au-end">
                        <button
                          type="button"
                          className="au-edit-hover"
                          tabIndex={-1}
                          onClick={(e) => { e.stopPropagation(); setSelectedId(a.id); }}
                        >
                          View
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Fragment>
          ))}

          {list.loading && !rows.length && (
            <div className="au-empty"><LoadState loading loadingText="Loading appointments…" /></div>
          )}

          {!list.loading && !rows.length && (
            <div className="au-empty">No appointments match.</div>
          )}

          {result.total > PAGE_SIZE && (
            <div className="au-pager-wrap">
              <Pager page={page} totalItems={result.total} pageSize={PAGE_SIZE} onPage={setPage} noun="appointments" />
            </div>
          )}
        </div>
      )}

      {/* Slide-In Right Appointment Details Drawer */}
      {selected && (
        <button
          type="button"
          className="au-drawer-backdrop"
          aria-label="Close appointment details"
          onClick={() => setSelectedId(null)}
        />
      )}
      <aside className={'au-drawer' + (selected ? ' is-open' : '')} aria-label="Appointment details" aria-hidden={!selected}>
        {selected && (() => {
          const meta = STATUS_META[selected.status] || { label: selected.status, color: 'var(--mut)' };
          const cancelReason = selected.status === 'cancelled' ? cancelNoteFor(selected) : null;
          return (
            <>
              <button
                type="button"
                className="au-drawer-x"
                aria-label="Close details"
                onClick={() => setSelectedId(null)}
              >
                ×
              </button>

              <div className="aa-stt" style={{ '--c': meta.color, marginBottom: 10 }}>
                {meta.label}
              </div>
              <h2>{timeText(selected.date)}, {dayHeading(selected.date)}</h2>
              <div className="au-drawer-em" style={{ marginBottom: 0 }}>
                {durationLabel(selected.duration_minutes)} · {selected.service.name}
              </div>

              {drawerProgress(selected)}

              {selected.status === 'rejected' && selected.rejection_reason && (
                <p className="aa-note">
                  “{selected.rejection_reason}”
                  <small>Note from {selected.staff.name}</small>
                </p>
              )}

              {cancelReason && (
                <p className="aa-note">
                  “{cancelReason}”
                  <small>Cancellation reason</small>
                </p>
              )}

              <dl className="au-dl">
                <div><dt>Student</dt><dd>{selected.student.name}</dd></div>
                <div><dt>Faculty</dt><dd>{selected.staff.name}</dd></div>
                <div><dt>Format</dt><dd>{formatVenue(selected)}</dd></div>
                <div><dt>Reference</dt><dd>{selected.reference}</dd></div>
                {selected.reason && <div><dt>Note</dt><dd>{selected.reason}</dd></div>}
              </dl>

              {selectedLog.length > 0 && (
                <details className="aa-history-toggle">
                  <summary>Status timeline ({selectedLog.length})</summary>
                  <div className="aa-history-list">
                    {selectedLog.map((h) => (
                      <div className="timeline-entry" key={h.id}>
                        <b>{STATUS_META[h.status]?.label || h.status}</b> · {h.by}
                        <div>{new Date(h.at).toLocaleString()}</div>
                        {h.notes && <div>“{h.notes}”</div>}
                      </div>
                    ))}
                  </div>
                </details>
              )}

              <div className="au-drawer-actions">
                {selected.status === 'pending' && (
                  <>
                    <button
                      type="button"
                      className="au-pill-btn is-primary"
                      disabled={busyId === selected.id}
                      onClick={() => setConfirmAction({ appt: selected, status: 'approved' })}
                    >
                      Confirm for faculty
                    </button>
                    <button
                      type="button"
                      className="au-pill-btn"
                      disabled={busyId === selected.id}
                      onClick={() => setRejectTarget(selected)}
                    >
                      Decline
                    </button>
                  </>
                )}

                {selected.status === 'approved' && (
                  <>
                    <button
                      type="button"
                      className="au-pill-btn is-primary"
                      disabled={busyId === selected.id}
                      onClick={() => setConfirmAction({ appt: selected, status: 'completed' })}
                    >
                      Mark as done
                    </button>
                    <button
                      type="button"
                      className="au-pill-btn"
                      disabled={busyId === selected.id}
                      onClick={() => setCancelTarget(selected)}
                    >
                      Cancel appointment
                    </button>
                  </>
                )}

                <button
                  type="button"
                  className="au-pill-btn is-danger"
                  disabled={busyId === selected.id}
                  onClick={() => setDeleteTarget(selected)}
                >
                  Delete record
                </button>
              </div>
            </>
          );
        })()}
      </aside>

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

      {cancelTarget && (
        <CancelModal
          appointment={cancelTarget}
          role="staff"
          dateLabel={dateText(cancelTarget.date)}
          timeLabel={timeText(cancelTarget.date)}
          busy={busyId === cancelTarget.id}
          onCancel={() => setCancelTarget(null)}
          onConfirm={(notes) => act(cancelTarget, 'cancelled', notes)}
        />
      )}

      {confirmAction && (() => {
        const { appt, status: nextStatus } = confirmAction;
        const copy = {
          approved: {
            title: 'Confirm this appointment?',
            message: 'This confirms the appointment on behalf of the faculty member.',
            confirmLabel: 'Yes, confirm',
            danger: false,
          },
          completed: {
            title: 'Mark appointment as done?',
            message: 'This records the appointment as completed.',
            confirmLabel: 'Yes, mark done',
            danger: false,
          },
        }[nextStatus];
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
            onConfirm={() => act(appt, nextStatus)}
          />
        );
      })()}

      {deleteTarget && (
        <ConfirmModal
          title="Delete this appointment record?"
          message="This permanently removes the appointment and its status history from the database. This cannot be undone."
          details={[
            { label: 'Reference', value: deleteTarget.reference },
            { label: 'Student', value: deleteTarget.student.name },
            { label: 'Faculty', value: deleteTarget.staff.name },
            { label: 'Service', value: deleteTarget.service.name },
            { label: 'Date & time', value: `${dateText(deleteTarget.date)} · ${timeText(deleteTarget.date)}` },
          ]}
          confirmLabel="Yes, delete permanently"
          danger
          busy={busyId === deleteTarget.id}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => remove(deleteTarget)}
        />
      )}
    </div>
  );
}
