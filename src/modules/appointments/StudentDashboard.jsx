import { useApp } from '../../context.jsx';
import Icon from '../../components/Icons.jsx';
import StatusPill from '../../components/StatusPill.jsx';
import LoadState from '../../components/LoadState.jsx';
import useLoad from '../../lib/useLoad.js';
import { appointmentApi } from '../../lib/endpoints.js';
import { ACTIVE, ymd } from '../../lib/utils.js';
import { timeRange, venueBadgeText } from '../../lib/meetingFormat.js';

const ACTIVITY = {
  pending: ['Request submitted', 'calendar', 'blue'],
  approved: ['Appointment confirmed', 'calendarCheck', 'green'],
  rejected: ['Request declined', 'clock', 'rose'],
  cancelled: ['Appointment cancelled', 'history', 'rose'],
  completed: ['Meeting completed', 'check', 'teal'],
};

const shortDate = (d) => new Date(d + 'T00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

function timeAgo(iso) {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return minutes + 'm ago';
  if (minutes < 1440) return Math.floor(minutes / 60) + 'h ago';
  return Math.floor(minutes / 1440) + 'd ago';
}

export default function StudentDashboard() {
  const { me, go } = useApp();
  const { data: mine, loading, error, reload } = useLoad((signal) => appointmentApi.list(signal), []);
  if (!mine) return <div className="card"><LoadState loading={loading} error={error} onRetry={reload} loadingText="Loading your home page…" /></div>;

  const today = ymd(new Date());
  const count = (status) => mine.filter((a) => a.status === status).length;
  const upcoming = mine
    .filter((a) => ACTIVE.includes(a.status) && a.date >= today)
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const firstName = me.name.split(' ')[0];

  const cards = [
    ['Upcoming', upcoming.length, upcoming[0] ? 'Next on ' + shortDate(upcoming[0].date) : 'No meetings yet', 'calendar', 'blue'],
    ['Waiting approval', count('pending'), 'Pending faculty reply', 'clock', 'amber'],
    ['Confirmed', count('approved'), 'Ready to attend', 'calendarCheck', 'green'],
    ['Completed', count('completed'), 'Past consultations', 'history', 'teal'],
  ];

  const quickActions = [
    {
      title: 'Book an Appointment',
      desc: 'Choose a service, professor, duration, and In-Person or Online venue.',
      icon: 'calendar',
      tone: 'rose',
      cta: 'Start booking',
      onClick: () => go('book'),
    },
    {
      title: 'Browse Professors by College',
      desc: 'Filter WMSU colleges & offices and preview available times in the day.',
      icon: 'search',
      tone: 'amber',
      cta: 'Browse directory',
      onClick: () => go('find'),
    },
    {
      title: 'Check My Appointments',
      desc: 'See confirmation status, venue details, or feedback from faculty.',
      icon: 'calendarCheck',
      tone: 'blue',
      cta: 'View appointments',
      onClick: () => go('mine'),
    },
  ];

  const activity = mine
    .flatMap((a) => a.history.map((h) => ({ ...h, appointment: a })))
    .sort((a, b) => new Date(b.at) - new Date(a.at))
    .slice(0, 4);

  return (
    <>
      <div className="welcome-hero">
        <div className="welcome-hero-copy">
          <div className="welcome-eyebrow">WMSU STUDENT PORTAL</div>
          <h1>{greeting}, {firstName}!</h1>
          <p>Book consultations with WMSU professors and campus offices in just a few clicks.</p>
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
              <h2>Upcoming appointments</h2>
              <p className="text-muted text-small">Your next scheduled consultations</p>
            </div>
            <button className="link-button" onClick={() => go('mine')}>View all <Icon name="arrow" size={16} /></button>
          </div>
          {upcoming.length === 0 && (
            <div className="friendly-empty">
              <p className="text-muted">You don’t have any upcoming appointments yet.</p>
              <button className="button button-primary button-small" onClick={() => go('book')}>
                Book your first appointment <Icon name="arrow" size={14} />
              </button>
            </div>
          )}
          {upcoming.slice(0, 4).map((a) => {
            const date = new Date(a.date + 'T00:00');
            return (
              <div className="appointment-item" key={a.id}>
                <div className="date-box">
                  <b>{date.getDate()}</b>
                  <span>{date.toLocaleDateString(undefined, { month: 'short' }).toUpperCase()}</span>
                </div>
                <div className="item-main">
                  <b>{a.service.name}</b>
                  <div className="text-muted text-small">
                    {a.staff.name}{a.staff.college ? ` · ${a.staff.college}` : ''}
                  </div>
                  <div className="venue-meta">
                    <span className="text-muted text-small">{timeRange(a.time, a.duration_minutes)}</span>
                    <span className={'venue-pill ' + (a.meeting_mode === 'online' ? 'venue-online' : 'venue-inperson')}>
                      {venueBadgeText(a)}
                    </span>
                  </div>
                </div>
                <StatusPill status={a.status} />
              </div>
            );
          })}
        </div>

        <div className="card">
          <div className="panel-header">
            <div>
              <h2>Recent updates</h2>
              <p className="text-muted text-small">Latest changes to your requests</p>
            </div>
          </div>
          {activity.length === 0 && <p className="text-muted text-small">Updates will appear here once you submit a request.</p>}
          {activity.map((h) => {
            const [label, icon, tone] = ACTIVITY[h.status];
            return (
              <div className="activity-item" key={h.id}>
                <div className={'activity-icon tone-' + tone}><Icon name={icon} size={18} /></div>
                <div>
                  <b>{label}</b>
                  <div className="text-muted text-small">{h.appointment.service.name} · {timeAgo(h.at)}</div>
                  {h.notes && <div className="text-muted text-small">“{h.notes}”</div>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
