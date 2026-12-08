import { useState } from 'react';
import { useApp } from '../../context.jsx';
import Icon from '../../components/Icons.jsx';
import Avatar from '../../components/Avatar.jsx';
import LoadState from '../../components/LoadState.jsx';
import useLoad from '../../lib/useLoad.js';
import { catalogApi } from '../../lib/endpoints.js';
import { f12, ymd } from '../../lib/utils.js';
import { collegeCode, WMSU_COLLEGES, WMSU_OFFICES } from '../../lib/wmsuCatalog.js';
import { dayLabel } from '../appointments/logic.js';
import FacultyProfileModal from './FacultyProfileModal.jsx';

export default function FindFaculty({ setPre }) {
  const { me, go } = useApp();
  const { data, loading, error, reload } = useLoad((signal) => Promise.all([catalogApi.faculty({}, signal), catalogApi.services(signal)]), []);
  const [query, setQuery] = useState('');
  const [college, setCollege] = useState('');
  const [service, setService] = useState('');
  const [availability, setAvailability] = useState('');
  const [profileUserId, setProfileUserId] = useState(null);

  if (!data) return <div className="card"><LoadState loading={loading} error={error} onRetry={reload} loadingText="Loading faculty…" /></div>;
  const [rawFaculty, services] = data;
  // Staff browsing faculty should see other professors/colleges, not themselves.
  const faculty = me?.role === 'staff' ? rawFaculty.filter((u) => u.id !== me.id) : rawFaculty;
  const serviceName = (id) => services.find((x) => x.id === id)?.name || '';

  const weekFromNow = new Date();
  weekFromNow.setDate(weekFromNow.getDate() + 7);

  const presentOrigins = new Set(faculty.map((u) => u.college).filter(Boolean));
  const collegeOptions = WMSU_COLLEGES.filter((c) => presentOrigins.has(c.name));
  const officeOptions = WMSU_OFFICES.filter((o) => presentOrigins.has(o));
  const otherOrigins = [...presentOrigins]
    .filter((name) => !WMSU_COLLEGES.some((c) => c.name === name) && !WMSU_OFFICES.includes(name))
    .sort();

  const list = faculty
    .map((user) => ({ user, serviceIds: user.service_ids, next: user.next_open }))
    .filter(({ user, serviceIds, next }) => {
      const code = collegeCode(user.college);
      const text = [user.name, user.title, user.college, code, user.dept, serviceIds.map(serviceName).join(' ')].join(' ').toLowerCase();
      if (!text.includes(query.toLowerCase())) return false;
      if (college && user.college !== college) return false;
      if (service && !serviceIds.includes(Number(service))) return false;
      if (availability === 'week' && !(next && next.date <= ymd(weekFromNow))) return false;
      return true;
    })
    .sort((a, b) => (a.next ? a.next.date + a.next.time : '9').localeCompare(b.next ? b.next.date + b.next.time : '9'));

  const clearFilters = () => { setQuery(''); setCollege(''); setService(''); setAvailability(''); };

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Find Faculty</h1>
          <p className="page-subtitle">Find the right faculty member or campus office for your academic needs.</p>
        </div>
      </div>

      <div className="toolbar card">
        <div className="search-field">
          <Icon name="search" size={18} />
          <input placeholder="Search by name, college, department, or service…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <select value={college} onChange={(e) => setCollege(e.target.value)}>
          <option value="">All colleges & offices</option>
          {collegeOptions.length > 0 && (
            <optgroup label="Academic Colleges">
              {collegeOptions.map((c) => <option key={c.name} value={c.name}>{c.code} — {c.name}</option>)}
            </optgroup>
          )}
          {officeOptions.length > 0 && (
            <optgroup label="University Offices">
              {officeOptions.map((o) => <option key={o} value={o}>{o}</option>)}
            </optgroup>
          )}
          {otherOrigins.length > 0 && (
            <optgroup label="Other Units">
              {otherOrigins.map((o) => <option key={o} value={o}>{o}</option>)}
            </optgroup>
          )}
        </select>
        <select value={service} onChange={(e) => setService(e.target.value)}>
          <option value="">All services</option>
          {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select value={availability} onChange={(e) => setAvailability(e.target.value)}>
          <option value="">Any availability</option>
          <option value="week">Available within 7 days</option>
        </select>
        <button className="button" onClick={clearFilters}>Clear filters</button>
      </div>

      <div className="results-bar">
        <span><b>{list.length}</b> faculty members available</span>
        <span>Sorted by earliest availability</span>
      </div>

      <div className="faculty-grid">
        {list.map(({ user, serviceIds, next }) => {
          const code = collegeCode(user.college);
          return (
            <div className="card faculty-card" key={user.id}>
              <div className="faculty-head">
                <Avatar name={user.name} />
                <div>
                  <b>{user.name}</b>
                  <div className="text-muted text-small">{user.title || 'Faculty'}</div>
                  {(user.college || user.dept) && (
                    <div className="faculty-origin">
                      {user.college && <span className="college-badge">{code ? `${code} · ` : ''}{user.college}</span>}
                      {user.dept && user.dept !== user.college && (
                        <span className="text-muted text-small">{user.dept}</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
              <p className="text-small">{user.bio || 'Provides student-centered guidance through individual appointments.'}</p>
              <div className="tag-list">{serviceIds.map((i) => <span className="tag" key={i}>{serviceName(i)}</span>)}</div>

              <div className="faculty-next">
                <Icon name="calendar" />
                <div>
                  <div className="text-muted text-small">Next available</div>
                  <b>{next ? dayLabel(next.date) + ', ' + f12(next.time) : 'No open slots'}</b>
                </div>
              </div>
              <div className="faculty-actions">
                <button className="button" onClick={() => setProfileUserId(user.id)}>View profile</button>
                <button className="button button-primary" onClick={() => { setPre({ staffId: user.id }); go('book'); }}>Book now</button>
              </div>
            </div>
          );
        })}
      </div>
      {!list.length && <p className="text-muted">No one matches. Clear the filters and try again.</p>}

      {profileUserId && (() => {
        const selected = faculty.find((u) => u.id === profileUserId);
        if (!selected) return null;
        return (
          <FacultyProfileModal
            user={selected}
            services={services}
            onClose={() => setProfileUserId(null)}
            onBookSlot={(booking) => {
              setProfileUserId(null);
              setPre(booking);
              go('book');
            }}
          />
        );
      })()}
    </>
  );
}
