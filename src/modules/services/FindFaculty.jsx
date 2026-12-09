import { useState } from 'react';
import { useApp } from '../../context.jsx';
import Icon from '../../components/Icons.jsx';
import CollegeBadge from '../../components/CollegeBadge.jsx';
import SaliMascot from '../../components/SaliMascot.jsx';
import LoadState from '../../components/LoadState.jsx';
import useLoad from '../../lib/useLoad.js';
import { catalogApi } from '../../lib/endpoints.js';
import { DAYS, f12 } from '../../lib/utils.js';
import { collegeCode, WMSU_COLLEGES, WMSU_OFFICES } from '../../lib/wmsuCatalog.js';
import { dayLabel, longDate } from '../appointments/logic.js';

const LOOKAHEAD_DAYS = 14;

export default function FindFaculty({ setPre }) {
  const { me, go } = useApp();
  const { data, loading, error, reload } = useLoad(
    (signal) => Promise.all([catalogApi.faculty({}, signal), catalogApi.services(signal)]),
    []
  );

  const [query, setQuery] = useState('');
  const [college, setCollege] = useState('');
  const [service, setService] = useState('');
  const [selectedStaffId, setSelectedStaffId] = useState(null);
  const [activeServiceId, setActiveServiceId] = useState(null);
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedTime, setSelectedTime] = useState('');

  const rawFaculty = data ? data[0] : [];
  const services = data ? data[1] : [];
  const faculty = me?.role === 'staff' ? rawFaculty.filter((u) => u.id !== me.id) : rawFaculty;
  const serviceName = (id) => services.find((x) => x.id === id)?.name || '';

  const list = faculty
    .filter((user) => {
      const code = collegeCode(user.college);
      const text = [user.name, user.title, user.college, code, user.dept, user.service_ids.map(serviceName).join(' ')].join(' ').toLowerCase();
      if (!text.includes(query.toLowerCase())) return false;
      if (college && user.college !== college) return false;
      if (service && !user.service_ids.includes(Number(service))) return false;
      return true;
    })
    .sort((a, b) => (a.next_open ? a.next_open.date + a.next_open.time : '9').localeCompare(b.next_open ? b.next_open.date + b.next_open.time : '9'));

  const selected = list.find((u) => u.id === selectedStaffId) || list[0] || null;
  const resolvedServiceId = selected
    ? (activeServiceId && selected.service_ids.includes(activeServiceId) ? activeServiceId : (selected.service_ids[0] || ''))
    : '';

  const slotState = useLoad(
    (signal) => (selected && resolvedServiceId ? catalogApi.slots(selected.id, resolvedServiceId, LOOKAHEAD_DAYS, signal) : Promise.resolve([])),
    [selected?.id, resolvedServiceId]
  );

  if (!data) {
    return (
      <div className="card">
        <LoadState loading={loading} error={error} onRetry={reload} loadingText="Loading professors…" />
      </div>
    );
  }

  const presentOrigins = new Set(faculty.map((u) => u.college).filter(Boolean));
  const originPills = [
    ...WMSU_COLLEGES.filter((c) => presentOrigins.has(c.name)).map((c) => ({ value: c.name, label: c.code })),
    ...WMSU_OFFICES.filter((o) => presentOrigins.has(o)).map((o) => ({ value: o, label: o.replace(/^Office of (the )?/i, '') })),
  ];

  const slotDays = slotState.data || [];
  const effectiveDate = selectedDate && slotDays.some((d) => d.date === selectedDate)
    ? selectedDate
    : (slotDays.find((d) => d.slots.some((s) => !s.busy))?.date || slotDays[0]?.date || '');
  const currentDay = slotDays.find((d) => d.date === effectiveDate);
  const currentSlots = currentDay?.slots || [];
  const openCount = currentSlots.filter((s) => !s.busy).length;

  const selectProfessor = (u) => {
    setSelectedStaffId(u.id);
    setActiveServiceId(u.service_ids[0] || null);
    setSelectedDate('');
    setSelectedTime('');
  };

  const handleBook = () => {
    if (!selected) return;
    setPre({
      staffId: selected.id,
      serviceId: resolvedServiceId,
      ...(selectedTime && effectiveDate ? { date: effectiveDate, time: selectedTime } : {}),
    });
    go('book');
  };

  const weeklyHours = selected
    ? (selected.weekly_hours || []).filter((b) => !resolvedServiceId || b.service_id === resolvedServiceId)
    : [];

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Professors</h1>
          <p className="page-subtitle">Pick an adviser to inspect weekly hours and jump straight to booking.</p>
        </div>
      </div>

      <div className="college-pill-strip">
        <button
          type="button"
          className={'tap button-small' + (!college ? ' sel' : '')}
          onClick={() => { setCollege(''); setSelectedStaffId(null); setSelectedDate(''); setSelectedTime(''); }}
        >
          All ({faculty.length})
        </button>
        {originPills.map((p) => (
          <button
            key={p.value}
            type="button"
            className={'tap button-small' + (college === p.value ? ' sel' : '')}
            onClick={() => { setCollege(p.value); setSelectedStaffId(null); setSelectedDate(''); setSelectedTime(''); }}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="toolbar card">
        <div className="search-field">
          <Icon name="search" size={18} />
          <input placeholder="Search by name, department, or service…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <select value={service} onChange={(e) => setService(e.target.value)}>
          <option value="">All services</option>
          {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        {(query || college || service) && (
          <button type="button" className="tap button-small" onClick={() => { setQuery(''); setCollege(''); setService(''); }}>Clear</button>
        )}
      </div>

      {!list.length ? (
        <div className="card empty-mascot">
          <SaliMascot size={80} />
          <h3>No professors match</h3>
          <p className="mut">Try another college or clear your search.</p>
          <div style={{ marginTop: 12 }}>
            <button type="button" className="tap button-small" onClick={() => { setQuery(''); setCollege(''); setService(''); }}>
              Clear filters
            </button>
          </div>
        </div>
      ) : (
        <div className="directory-split">
          <div className="directory-list-panel">
            <div className="directory-list">
              {list.map((u) => {
                const isSelected = selected?.id === u.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    className={'directory-item' + (isSelected ? ' selected' : '')}
                    onClick={() => selectProfessor(u)}
                  >
                    <CollegeBadge college={u.college} name={u.name} small />
                    <div className="directory-item-main">
                      <b>{u.name}</b>
                      <div className="mut">
                        {u.dept || u.college || u.title || 'Faculty'}
                      </div>
                      <div className="directory-item-next">
                        {u.next_open ? `Next: ${dayLabel(u.next_open.date)}, ${f12(u.next_open.time)}` : 'No open slots'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {selected && (
            <section className="card directory-detail">
              <div className="directory-detail-head">
                <CollegeBadge college={selected.college} name={selected.name} />
                <div>
                  <h2>{selected.name}</h2>
                  <div className="mut">{selected.title || 'Faculty'}</div>
                  {(selected.college || selected.dept) && (
                    <div className="faculty-origin">
                      {selected.college && (
                        <span className="college-badge">
                          {collegeCode(selected.college) ? `${collegeCode(selected.college)} · ` : ''}{selected.college}
                        </span>
                      )}
                      {selected.dept && selected.dept !== selected.college && (
                        <span className="mut">{selected.dept}</span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {selected.bio && <p className="mut" style={{ marginTop: 12 }}>{selected.bio}</p>}

              {selected.service_ids.length > 0 && (
                <div className="profile-section">
                  <h3>{selected.service_ids.length > 1 ? 'Service' : 'Service offered'}</h3>
                  <div className="chip-list">
                    {selected.service_ids.map((id) => (
                      <button
                        key={id}
                        type="button"
                        className={'tap button-small' + (resolvedServiceId === id ? ' sel' : '')}
                        onClick={() => { setActiveServiceId(id); setSelectedDate(''); setSelectedTime(''); }}
                      >
                        {serviceName(id)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="profile-section">
                <h3>Weekly hours</h3>
                {weeklyHours.length > 0 ? (
                  <div className="weekly-hours-list">
                    {weeklyHours.map((b, idx) => (
                      <div className="weekly-hours-item" key={`${b.weekday}-${b.start}-${idx}`}>
                        <span className="weekly-day">{DAYS[b.weekday]}</span>
                        <span>{f12(b.start)} – {f12(b.end)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mut">No weekly schedule published yet.</p>
                )}
              </div>

              <div className="profile-section">
                <h3>Available times</h3>
                {slotState.loading && <p className="mut">Loading open times…</p>}
                {slotState.error && <p className="error-text">{slotState.error}</p>}
                {!slotState.loading && !slotState.error && !slotDays.length && (
                  <p className="mut">No open times in the next {LOOKAHEAD_DAYS} days.</p>
                )}
                {!slotState.loading && !slotState.error && slotDays.length > 0 && (
                  <>
                    <div className="profile-day-strip">
                      {slotDays.slice(0, 7).map((d) => {
                        const count = d.slots.filter((s) => !s.busy).length;
                        const parsed = new Date(d.date + 'T00:00');
                        return (
                          <button
                            key={d.date}
                            type="button"
                            className={'date-tile' + (effectiveDate === d.date ? ' selected' : '')}
                            onClick={() => { setSelectedDate(d.date); setSelectedTime(''); }}
                          >
                            <small>{parsed.toLocaleDateString('en', { weekday: 'short' })}</small>
                            <b>{parsed.getDate()}</b>
                            <small>{count ? `${count} open` : 'Full'}</small>
                          </button>
                        );
                      })}
                    </div>

                    {effectiveDate && (
                      <>
                        <div className="profile-slots-heading">
                          <b>{longDate(effectiveDate)}</b>
                          <span className="mut">
                            {openCount ? `${openCount} available` : 'Fully booked'}
                          </span>
                        </div>
                        <div className="time-grid">
                          {currentSlots.map((s) => (
                            <button
                              key={s.time}
                              type="button"
                              disabled={s.busy}
                              className={'time-slot' + (selectedTime === s.time ? ' selected' : '')}
                              onClick={() => setSelectedTime(selectedTime === s.time ? '' : s.time)}
                            >
                              {f12(s.time)}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </>
                )}
              </div>

              <div className="directory-detail-footer">
                <button
                  type="button"
                  className="tap btn"
                  style={{ width: '100%' }}
                  disabled={!resolvedServiceId}
                  onClick={handleBook}
                >
                  {selectedTime && effectiveDate
                    ? `Book ${f12(selectedTime)} · ${dayLabel(effectiveDate)}`
                    : `Book with ${selected.name}`}
                </button>
              </div>
            </section>
          )}
        </div>
      )}
    </>
  );
}
