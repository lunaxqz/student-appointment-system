import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../../context.jsx';
import Icon from '../../components/Icons.jsx';
import Avatar from '../../components/Avatar.jsx';
import StatusPill from '../../components/StatusPill.jsx';
import LoadState from '../../components/LoadState.jsx';
import { adminApi } from '../../lib/endpoints.js';
import { errorMessage, isCanceled } from '../../lib/api.js';
import { dateText, timeText } from './format.js';

const STATUSES = ['approved', 'completed', 'pending', 'cancelled', 'rejected'];

function DonutChart({ segments, centerValue, centerSub }) {
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  let offset = 0;

  return (
    <svg className="overview-svg-ring" viewBox="0 0 100 100" role="img" aria-label={`${centerValue} ${centerSub}`}>
      <circle cx="50" cy="50" r={radius} fill="none" stroke="var(--line)" strokeWidth="11" />
      {total > 0 && segments.map((seg) => {
        if (!seg.value) return null;
        const len = (seg.value / total) * circumference;
        const dashOffset = -offset;
        offset += len;
        return (
          <circle
            key={seg.label}
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke={seg.color}
            strokeWidth="11"
            strokeDasharray={`${len} ${circumference - len}`}
            strokeDashoffset={dashOffset}
            strokeLinecap="butt"
            transform="rotate(-90 50 50)"
          />
        );
      })}
      <text x="50" y="48" textAnchor="middle" className="ring-val">{centerValue}</text>
      <text x="50" y="62" textAnchor="middle" className="ring-sub">{centerSub}</text>
    </svg>
  );
}

function MiniBarChart({ items }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  const barWidth = 22;
  const gap = 14;
  const totalWidth = items.length * barWidth + (items.length - 1) * gap;

  return (
    <svg className="overview-svg-bars" viewBox={`0 0 ${totalWidth + 16} 100`} role="img" aria-label="Appointments by status bar chart">
      {items.map((item, idx) => {
        const h = item.value > 0 ? Math.max(8, Math.round((item.value / max) * 58)) : 4;
        const x = 8 + idx * (barWidth + gap);
        const y = 76 - h;
        return (
          <g key={item.short}>
            <text x={x + barWidth / 2} y={y - 5} textAnchor="middle" className="bar-svg-num">
              {item.value}
            </text>
            <rect
              x={x}
              y={y}
              width={barWidth}
              height={h}
              rx="5"
              fill={item.value > 0 ? item.color : 'var(--line)'}
            />
            <text x={x + barWidth / 2} y="93" textAnchor="middle" className="bar-svg-lbl">
              {item.short}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export default function Dashboard() {
  const { go } = useApp();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    adminApi.dashboard(controller.signal)
      .then((d) => { setData(d); setLoading(false); })
      .catch((err) => {
        if (isCanceled(err)) return;
        setError(errorMessage(err, 'Could not load the dashboard.'));
        setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);

  const quickActions = [
    ['users', 'Manage Users & Staff', 'Accounts, faculty profiles, and services', 'users'],
    ['schedules', 'Faculty Schedules', 'Inspect and edit open hours', 'clock'],
    ['appts', 'View Appointments', 'Monitor and manage records', 'calendarCheck'],
  ];

  const header = (
    <div className="page-header">
      <div>
        <h1>Administration Overview</h1>
        <p className="page-subtitle">A clear overview of university appointment activity.</p>
      </div>
      <button type="button" className="button button-primary button-large" onClick={() => go('users', 'add')}>
        <Icon name="plus" size={18} /> Add user
      </button>
    </div>
  );

  if (loading || error) {
    return (
      <>
        {header}
        <div className="card">
          <LoadState loading={loading} error={error} onRetry={retry} loadingText="Loading dashboard…" />
        </div>
      </>
    );
  }

  const { users, appointments, recentAppointments } = data;
  const counts = appointments.byStatus;
  const biggest = Math.max(1, ...STATUSES.map((s) => counts[s] || 0));

  const adminCount = Math.max(0, users.total - users.students - users.staff);
  const inactiveStaff = Math.max(0, users.staff - users.activeStaff);
  const activeStaffPct = users.staff > 0 ? Math.round((users.activeStaff / users.staff) * 100) : 0;
  const pendingPct = appointments.total > 0 ? Math.round((appointments.pending / appointments.total) * 100) : 0;

  const userSegments = [
    { label: 'Students', value: users.students, color: 'var(--blue)' },
    { label: 'Faculty', value: users.staff, color: '#0e8f86' },
    { label: 'Admins', value: adminCount, color: 'var(--brand)' },
  ];

  const facultySegments = [
    { label: 'Active', value: users.activeStaff, color: '#0e8f86' },
    { label: 'Inactive', value: inactiveStaff, color: 'var(--line)' },
  ];

  const pendingSegments = [
    { label: 'Pending', value: appointments.pending, color: 'var(--gold)' },
    { label: 'Resolved', value: Math.max(0, appointments.total - appointments.pending), color: 'var(--line)' },
  ];

  const outcomeBars = [
    { short: 'Conf', value: counts.approved || 0, color: 'var(--blue)' },
    { short: 'Wait', value: counts.pending || 0, color: 'var(--gold)' },
    { short: 'Done', value: counts.completed || 0, color: 'var(--neu)' },
    { short: 'Decl', value: counts.rejected || 0, color: 'var(--redt)' },
    { short: 'Canc', value: counts.cancelled || 0, color: 'var(--mut)' },
  ];

  return (
    <>
      {header}

      <div className="overview-graph-grid">
        {/* 1. Users breakdown */}
        <section className="card overview-graph-card">
          <div className="overview-graph-head">
            <h3>Portal users</h3>
            <span className="mut">+{users.newThisMonth} this month</span>
          </div>
          <div className="overview-graph-visual">
            <DonutChart segments={userSegments} centerValue={users.total.toLocaleString()} centerSub="total" />
          </div>
          <div className="overview-graph-foot">
            <div className="overview-legend">
              <span><i style={{ background: 'var(--blue)' }} />Students: <b>{users.students.toLocaleString()}</b></span>
              <span><i style={{ background: '#0e8f86' }} />Faculty: <b>{users.staff.toLocaleString()}</b></span>
              <span><i style={{ background: 'var(--brand)' }} />Admins: <b>{adminCount.toLocaleString()}</b></span>
            </div>
          </div>
        </section>

        {/* 2. Active faculty */}
        <section className="card overview-graph-card">
          <div className="overview-graph-head">
            <h3>Faculty activity</h3>
            <span className="mut">{users.staff.toLocaleString()} total</span>
          </div>
          <div className="overview-graph-visual">
            <DonutChart segments={facultySegments} centerValue={`${activeStaffPct}%`} centerSub="active" />
          </div>
          <div className="overview-graph-foot">
            <div className="overview-legend">
              <span><i style={{ background: '#0e8f86' }} />Active: <b>{users.activeStaff.toLocaleString()}</b></span>
              <span><i style={{ background: 'var(--mut)' }} />Inactive: <b>{inactiveStaff.toLocaleString()}</b></span>
            </div>
          </div>
        </section>

        {/* 3. Appointments outcome chart */}
        <section className="card overview-graph-card">
          <div className="overview-graph-head">
            <h3>Appointments</h3>
            <span className="mut">{appointments.total.toLocaleString()} all time</span>
          </div>
          <div className="overview-graph-visual">
            <MiniBarChart items={outcomeBars} />
          </div>
          <div className="overview-graph-foot">
            <div className="overview-legend">
              <span><i style={{ background: 'var(--blue)' }} />Confirmed: <b>{(counts.approved || 0).toLocaleString()}</b></span>
              <span><i style={{ background: 'var(--neu)' }} />Done: <b>{(counts.completed || 0).toLocaleString()}</b></span>
              <span><i style={{ background: 'var(--redt)' }} />Declined: <b>{(counts.rejected || 0).toLocaleString()}</b></span>
            </div>
          </div>
        </section>

        {/* 4. Pending queue share */}
        <section className="card overview-graph-card">
          <div className="overview-graph-head">
            <h3>Pending queue</h3>
            <span className="mut">Across all faculty</span>
          </div>
          <div className="overview-graph-visual">
            <DonutChart segments={pendingSegments} centerValue={appointments.pending.toLocaleString()} centerSub="waiting" />
          </div>
          <div className="overview-graph-foot">
            <div className="overview-legend">
              <span><i style={{ background: 'var(--gold)' }} />Waiting review: <b>{pendingPct}%</b> of all bookings</span>
            </div>
          </div>
        </section>
      </div>

      <div className="dashboard-columns">
        <div className="card">
          <div className="panel-header">
            <div><h2>Appointment overview</h2><p className="mut">All appointments by status</p></div>
          </div>
          {appointments.total === 0 ? (
            <p className="mut empty-state">No appointments have been booked yet.</p>
          ) : (
            <div className="bar-list">
              {STATUSES.map((s) => (
                <div className="bar-row" key={s}>
                  <span className="mut">{s[0].toUpperCase() + s.slice(1)}</span>
                  <span className="bar-track"><span className={'bar-fill bar-' + s} style={{ width: ((counts[s] || 0) / biggest) * 100 + '%' }} /></span>
                  <span className="bar-value">{(counts[s] || 0).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="panel-header">
            <div><h2>Quick actions</h2><p className="mut">Common administrative tasks</p></div>
          </div>
          {quickActions.map(([page, title, note, icon]) => (
            <button type="button" className="quick-action" key={page} onClick={() => go(page)}>
              <span className="choice-icon"><Icon name={icon} /></span>
              <span className="item-main"><b>{title}</b><span className="mut" style={{ display: 'block' }}>{note}</span></span>
              <Icon name="chevronRight" size={18} />
            </button>
          ))}
        </div>
      </div>

      <div className="card table-card" style={{ marginTop: 18 }}>
        <div className="panel-header" style={{ padding: '18px 20px 0' }}>
          <div><h2>Recent appointments</h2><p className="mut">Latest activity across the portal</p></div>
          <button type="button" className="link-button" onClick={() => go('appts')}>View all <Icon name="arrow" size={16} /></button>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Student</th><th>Faculty</th><th>Service</th><th>Date & time</th><th>Status</th></tr></thead>
            <tbody>
              {recentAppointments.map((a) => (
                <tr key={a.id}>
                  <td><div className="person-cell"><Avatar name={a.student.name} small /> {a.student.name}</div></td>
                  <td>{a.staff.name}</td>
                  <td>{a.service.name}</td>
                  <td><b>{dateText(a.date)}</b><div className="mut">{timeText(a.date)}</div></td>
                  <td><StatusPill status={a.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!recentAppointments.length && <p className="mut empty-state">No appointments yet.</p>}
      </div>
    </>
  );
}
