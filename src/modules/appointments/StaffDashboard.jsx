import { useApp } from '../../context.jsx';
import Icon from '../../components/Icons.jsx';
import Avatar from '../../components/Avatar.jsx';
import StatusPill from '../../components/StatusPill.jsx';
import LoadState from '../../components/LoadState.jsx';
import useLoad from '../../lib/useLoad.js';
import { appointmentApi } from '../../lib/endpoints.js';
import { ACTIVE, f12, ymd } from '../../lib/utils.js';
import { timeRange, venueBadgeText } from '../../lib/meetingFormat.js';
import { fullDate } from './logic.js';

export default function StaffDashboard() {
  const { me, go } = useApp();
  const { data: allMine, loading, error, reload } = useLoad((signal) => appointmentApi.list(signal), []);
  if (!allMine) return <div className="card"><LoadState loading={loading} error={error} onRetry={reload} loadingText="Loading your home page…" /></div>;

  const incoming = allMine.filter((a) => a.staff.id === me.id);
  const now = new Date();
  const today = ymd(now);
  const in14Days = new Date();
  in14Days.setDate(in14Days.getDate() + 14);

  const pending = incoming.filter((a) => a.status === 'pending').sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const todays = incoming
    .filter((a) => a.date === today && ['pending', 'approved', 'completed'].includes(a.status))
    .sort((a, b) => a.time.localeCompare(b.time));
  const upcoming = incoming.filter((a) => ACTIVE.includes(a.status) && a.date >= today && a.date <= ymd(in14Days));
  const newToday = pending.filter((a) => ymd(new Date(a.created_at)) === today).length;
  const nowTime = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  const nextToday = todays.find((a) => a.status === 'approved' && a.time >= nowTime);

  const firstName = me.name.replace(/^(Dr|Mr|Ms|Mrs|Prof)\.?\s+/i, '').split(' ')[0];

  const cards = [
    ['Waiting on you', pending.length, newToday + ' new today', 'inbox', 'amber'],
    ['Today’s meetings', todays.length, nextToday ? 'Next at ' + f12(nextToday.time) : 'No more today', 'calendar', 'blue'],
    ['Next 14 days', upcoming.length, 'Upcoming consultations', 'clock', 'teal'],
    ['Completed', incoming.filter((a) => a.status === 'completed').length, 'All time', 'calendarCheck', 'green'],
  ];

  const quickActions = [
    {
      title: 'Review Incoming Requests',
      desc: pending.length ? `${pending.length} request${pending.length === 1 ? '' : 's'} waiting for your approval or feedback.` : 'All caught up — view incoming & booked appointments.',
      icon: 'inbox',
      tone: 'amber',
      cta: 'Open requests',
      onClick: () => go('requests'),
    },
    {
      title: 'Book an Appointment',
      desc: 'Schedule a meeting with another professor/college or on behalf of a student.',
      icon: 'calendar',
      tone: 'rose',
      cta: 'Start booking',
      onClick: () => go('book'),
    },
    {
      title: 'Manage My Open Hours',
      desc: 'Add or update your weekly consultation hours so students can book.',
      icon: 'clock',
      tone: 'blue',
      cta: 'Edit open hours',
      onClick: () => go('schedule'),
    },
  ];

  return (
    <>
      <div className="welcome-hero">
        <div className="welcome-hero-copy">
          <div className="welcome-eyebrow">WMSU FACULTY PORTAL</div>
          <h1>Welcome back, {firstName}!</h1>
          <p>Manage incoming requests, update your weekly open hours, or book meetings across colleges.</p>
        </div>
        <button className="button button-light button-large" onClick={() => go('book')}>
          <Icon name="plus" size={18} /> Book an appointment
        </button>
      </div>

      <div className="guided-actions-grid">
        {quickActions.map((item) => (
          <button key={item.title} type="button" className="guided-action-card" onClick={item.onClick}>
            <div className={'stat-icon tone-' + item.tone}><Icon name={item.icon} /></div>
            <div className="guided-action-body">
              <b>{item.title}</b>
              <p className="text-muted text-small">{item.desc}</p>
              <span className="guided-action-cta">{item.cta} <Icon name="arrow" size={14} /></span>
            </div>
          </button>
        ))}
      </div>

      <div className="stat-cards">
        {cards.map(([label, value, note, icon, tone]) => (
          <div className="stat-card" key={label}>
            <div className={'stat-icon tone-' + tone}><Icon name={icon} /></div>
            <div>
              <div className="text-muted text-small">{label}</div>
              <div className="stat-value">{value}</div>
              <div className="text-muted text-small">{note}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="dashboard-columns">
        <div className="card">
          <div className="panel-header">
            <div>
              <h2>Today’s schedule</h2>
              <p className="text-muted text-small">{now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
            </div>
            <button className="link-button" onClick={() => go('schedule')}>View open hours <Icon name="arrow" size={16} /></button>
          </div>
          {todays.length === 0 && <p className="text-muted text-small">No appointments scheduled for today.</p>}
          {todays.map((a) => (
            <div className="timeline-row" key={a.id}>
              <span className="text-muted text-small">{timeRange(a.time, a.duration_minutes)}</span>
              <div>
                <b>{a.student.name}</b>
                <div className="text-muted text-small">{a.service.name}</div>
                <div className="venue-meta">
                  <span className={'venue-pill ' + (a.meeting_mode === 'online' ? 'venue-online' : 'venue-inperson')}>
                    {venueBadgeText(a)}
                  </span>
                </div>
              </div>
              <StatusPill status={a.status} />
            </div>
          ))}
        </div>

        <div className="card">
          <div className="panel-header">
            <div>
              <h2>Waiting for your reply</h2>
              <p className="text-muted text-small">Approve or decline with feedback</p>
            </div>
            <span className="count-pill">{pending.length}</span>
          </div>
          {pending.length === 0 && <p className="text-muted text-small">No pending requests right now.</p>}
          {pending.slice(0, 3).map((a) => (
            <button className="request-item" key={a.id} onClick={() => go('requests')}>
              <Avatar name={a.student.name} small />
              <span className="item-main">
                <b>{a.student.name}</b>
                <span className="text-muted text-small">{a.service.name} · {venueBadgeText(a)}</span>
                <span className="text-muted text-small">{fullDate(a.date)} · {timeRange(a.time, a.duration_minutes)}</span>
              </span>
              <Icon name="chevronRight" size={18} />
            </button>
          ))}
          <button className="button review-all" onClick={() => go('requests')}>Review all requests</button>
        </div>
      </div>
    </>
  );
}
