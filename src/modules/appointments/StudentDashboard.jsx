import { useState } from 'react';
import { useApp } from '../../context.jsx';
import SaliMascot from '../../components/SaliMascot.jsx';
import CollegeBadge from '../../components/CollegeBadge.jsx';
import StatusPill from '../../components/StatusPill.jsx';
import StatusPath from '../../components/StatusPath.jsx';
import LoadState from '../../components/LoadState.jsx';
import useLoad from '../../lib/useLoad.js';
import { appointmentApi } from '../../lib/endpoints.js';
import { f12, ymd } from '../../lib/utils.js';
import { formatVenue } from '../../lib/meetingFormat.js';
import { longDate } from './logic.js';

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

function countdownLabel(dateStr) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(dateStr + 'T00:00');
  const diff = Math.round((target - today) / 86400000);
  if (diff <= 0) return 'today';
  if (diff === 1) return 'tomorrow';
  return `in ${diff} days`;
}

function shortFacultyName(name = '') {
  const parts = name.trim().split(/\s+/);
  return parts.length >= 2 ? `${parts[0]} ${parts[1]}` : name;
}

export default function StudentDashboard() {
  const { me, go } = useApp();
  const { data: mine, loading, error, reload } = useLoad((signal) => appointmentApi.list(signal), []);
  const [selectedDay, setSelectedDay] = useState('');

  if (!mine) {
    return (
      <div className="card">
        <LoadState loading={loading} error={error} onRetry={reload} loadingText="Loading your schedule…" />
      </div>
    );
  }

  const today = ymd(new Date());
  const firstName = me.name.split(' ')[0];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const nextConfirmed = mine
    .filter((a) => a.status === 'approved' && a.date >= today)
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0];

  const activeOrRecent = mine
    .filter((a) => a.status !== 'completed' && a.status !== 'cancelled' && a.date >= today)
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

  const days14 = next14Days();
  const visibleMeetings = selectedDay
    ? activeOrRecent.filter((a) => a.date === selectedDay)
    : activeOrRecent;

  return (
    <>
      <div className="hero">
        <SaliMascot size={92} />
        <div>
          <h1>{greeting}, {firstName}.</h1>
          <p className="mut">Pick an adviser, choose an open time, and you’re set.</p>
        </div>
      </div>

      {nextConfirmed && (
        <div className="card next">
          <div className="row sp wr">
            <div>
              <div className="mut">Your next meeting</div>
              <div className="big">{countdownLabel(nextConfirmed.date)}</div>
              <h2>{nextConfirmed.staff.name}</h2>
              <div className="mut">
                {longDate(nextConfirmed.date)}, {f12(nextConfirmed.time)} · {formatVenue(nextConfirmed)}
              </div>
            </div>
            <button type="button" className="tap" onClick={() => go('mine')}>
              See details
            </button>
          </div>
        </div>
      )}

      <div className="row sp wr" style={{ margin: '6px 0 10px' }}>
        <h2>Next 14 days</h2>
        <button type="button" className="tap btn" onClick={() => go('book')}>
          Book a meeting
        </button>
      </div>

      <div className="days">
        {days14.map((d) => {
          const dayAppts = activeOrRecent.filter((a) => a.date === d.key);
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
                      background:
                        a.status === 'approved'
                          ? 'var(--blue)'
                          : a.status === 'pending'
                            ? 'var(--gold)'
                            : 'var(--redt)',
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

      {visibleMeetings.length > 0 ? (
        visibleMeetings.map((a) => {
          const feedback = a.rejection_reason || a.history?.find((h) => h.status === 'rejected' && h.notes)?.notes;
          return (
            <div className="card" key={a.id}>
              <div className="row sp wr">
                <div className="row">
                  <CollegeBadge college={a.staff.college} name={a.staff.name} />
                  <div>
                    <h3>{a.staff.name}</h3>
                    <div className="mut">
                      {longDate(a.date)}, {f12(a.time)} · {formatVenue(a)}
                    </div>
                  </div>
                </div>
                <StatusPill status={a.status} />
              </div>

              <StatusPath status={a.status} />

              {feedback && (
                <div className="feedback-note">
                  Feedback from {shortFacultyName(a.staff.name)}: “{feedback}”
                </div>
              )}
            </div>
          );
        })
      ) : (
        <div className="card empty-mascot">
          <SaliMascot size={80} />
          <h3>Nothing on this day</h3>
          <p className="mut">Open times are waiting. Book one to fill it.</p>
          <div style={{ marginTop: 14 }}>
            <button type="button" className="tap btn button-small" onClick={() => go('book')}>
              Book a meeting
            </button>
          </div>
        </div>
      )}

      <h2 style={{ margin: '22px 0 10px' }}>What the colors mean</h2>
      <div className="status-legend">
        <StatusPill status="pending" />
        <StatusPill status="approved" />
        <StatusPill status="rejected" />
        <StatusPill status="completed" />
      </div>
      <p className="mut" style={{ marginTop: 8 }}>
        Confirmed is blue and declined is red, so the two can’t be mixed up at a glance.
      </p>
    </>
  );
}
