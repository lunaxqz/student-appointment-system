import { useState } from 'react';
import { useApp } from '../../context.jsx';
import SaliMascot from '../../components/SaliMascot.jsx';
import CollegeBadge from '../../components/CollegeBadge.jsx';
import StatusPill from '../../components/StatusPill.jsx';
import StatusPath from '../../components/StatusPath.jsx';
import LoadState from '../../components/LoadState.jsx';
import ConfirmModal from '../../components/ConfirmModal.jsx';
import RejectModal from '../../components/RejectModal.jsx';
import useLoad from '../../lib/useLoad.js';
import { appointmentApi } from '../../lib/endpoints.js';
import { errorMessage } from '../../lib/api.js';
import { ACTIVE, f12, ymd } from '../../lib/utils.js';
import { durationLabel, formatVenue, timeRange } from '../../lib/meetingFormat.js';
import { fullDate, longDate } from './logic.js';

function next14Days() {
  const out = [];
  const base = new Date();
  base.setHours(0, 0, 0, 0);
  for (let i = 0; i < 14; i++) {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    out.push({
      key: ymd(d),
      weekday: d.toLocaleDateString('en', { weekday: 'short' }),
      dayNum: d.getDate(),
    });
  }
  return out;
}

export default function StaffDashboard() {
  const { me, go, toast } = useApp();
  const { data: allMine, loading, error, reload } = useLoad((signal) => appointmentApi.list(signal), []);
  const [selectedDay, setSelectedDay] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [approveTarget, setApproveTarget] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);

  if (!allMine) {
    return (
      <div className="card">
        <LoadState loading={loading} error={error} onRetry={reload} loadingText="Loading your schedule…" />
      </div>
    );
  }

  const incoming = allMine.filter((a) => a.staff.id === me.id);
  const today = ymd(new Date());
  const firstName = me.name.replace(/^(Dr|Mr|Ms|Mrs|Prof)\.?\s+/i, '').split(' ')[0];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const pending = incoming
    .filter((a) => a.status === 'pending')
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

  const upcoming = incoming
    .filter((a) => ACTIVE.includes(a.status) && a.date >= today)
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

  const visibleSchedule = selectedDay
    ? incoming
      .filter((a) => a.date === selectedDay && ['pending', 'approved', 'completed'].includes(a.status))
      .sort((a, b) => a.time.localeCompare(b.time))
    : upcoming;

  const days14 = next14Days();

  const act = async (a, status, notes) => {
    setBusyId(a.id);
    try {
      await appointmentApi.setStatus(a.id, status, notes);
      toast('Appointment ' + status + '.');
      setApproveTarget(null);
      setRejectTarget(null);
    } catch (err) {
      toast(errorMessage(err, 'Could not update the appointment.'));
    } finally {
      setBusyId(null);
      reload();
    }
  };

  return (
    <>
      <div className="hero">
        <SaliMascot size={92} />
        <div>
          <h1>{greeting}, {firstName}.</h1>
          <p className="mut">Review incoming requests, manage open hours, and keep your day on track.</p>
        </div>
      </div>

      {pending.length > 0 && (
        <div className="card next">
          <div className="row sp wr">
            <div>
              <div className="mut">Waiting for your review</div>
              <div className="big">{pending.length} request{pending.length > 1 ? 's' : ''}</div>
              <h2>Next: {pending[0].student.name}</h2>
              <div className="mut">
                {longDate(pending[0].date)}, {f12(pending[0].time)} · {pending[0].service.name}
              </div>
            </div>
            <button type="button" className="tap" onClick={() => go('requests')}>
              Review all
            </button>
          </div>
        </div>
      )}

      <div className="row sp wr" style={{ margin: '6px 0 10px' }}>
        <h2>Next 14 days</h2>
        <div className="row wr" style={{ gap: 8 }}>
          <button type="button" className="tap button-small" onClick={() => go('schedule')}>
            Open hours
          </button>
          <button type="button" className="tap btn button-small" onClick={() => go('book')}>
            Book a meeting
          </button>
        </div>
      </div>

      <div className="days">
        {days14.map((d) => {
          const dayAppts = incoming.filter((a) => a.date === d.key && ACTIVE.includes(a.status));
          const isSelected = selectedDay === d.key;
          return (
            <button
              key={d.key}
              type="button"
              className={'tap day' + (isSelected ? ' sel' : '')}
              onClick={() => setSelectedDay(isSelected ? '' : d.key)}
            >
              <span>{d.weekday}</span>
              <b>{d.dayNum}</b>
              <div className="dots">
                {dayAppts.slice(0, 3).map((a) => (
                  <i
                    key={a.id}
                    style={{
                      background: a.status === 'approved' ? 'var(--blue)' : 'var(--gold)',
                    }}
                  />
                ))}
              </div>
            </button>
          );
        })}
      </div>

      {selectedDay && (
        <div className="row sp" style={{ marginBottom: 10 }}>
          <span className="mut">Showing {longDate(selectedDay)}</span>
          <button type="button" className="link-button" onClick={() => setSelectedDay('')}>
            Show all upcoming
          </button>
        </div>
      )}

      {visibleSchedule.length > 0 ? (
        visibleSchedule.map((a) => (
          <div className="card" key={a.id}>
            <div className="row sp wr">
              <div className="row">
                <CollegeBadge college={a.student.college} name={a.student.name} />
                <div>
                  <h3>{a.student.name}</h3>
                  <div className="mut">
                    {longDate(a.date)}, {timeRange(a.time, a.duration_minutes)} · {formatVenue(a)}
                  </div>
                  <div className="mut">
                    {a.service.name} · {durationLabel(a.duration_minutes)}
                    {a.student.course ? ` · ${a.student.course}` : ''}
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

            {a.status === 'pending' && (
              <div className="meeting-card-foot">
                <span className="meeting-ref">{a.reference}</span>
                <div className="meeting-card-actions">
                  <button
                    type="button"
                    className="tap button-small button-danger"
                    disabled={busyId === a.id}
                    onClick={() => setRejectTarget(a)}
                  >
                    Decline
                  </button>
                  <button
                    type="button"
                    className="tap btn button-small"
                    disabled={busyId === a.id}
                    onClick={() => setApproveTarget(a)}
                  >
                    Approve
                  </button>
                </div>
              </div>
            )}
          </div>
        ))
      ) : (
        <div className="card empty-mascot">
          <SaliMascot size={80} />
          <h3>All clear</h3>
          <p className="mut">
            {selectedDay ? `Nothing scheduled on ${longDate(selectedDay)}.` : 'No upcoming student requests yet.'}
          </p>
        </div>
      )}

      {approveTarget && (
        <ConfirmModal
          title="Approve this appointment?"
          message="The requester will see this appointment as confirmed."
          details={[
            { label: 'Requester', value: approveTarget.student.name },
            { label: 'Service', value: approveTarget.service.name },
            { label: 'Date & time', value: `${fullDate(approveTarget.date)} · ${timeRange(approveTarget.time, approveTarget.duration_minutes)}` },
          ]}
          confirmLabel="Yes, approve"
          busy={busyId === approveTarget.id}
          onCancel={() => setApproveTarget(null)}
          onConfirm={() => act(approveTarget, 'approved')}
        />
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
    </>
  );
}
