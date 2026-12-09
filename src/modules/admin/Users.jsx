import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../../context.jsx';
import Icon from '../../components/Icons.jsx';
import { initials } from '../../components/Avatar.jsx';
import Pager from '../../components/Pager.jsx';
import LoadState from '../../components/LoadState.jsx';
import ConfirmModal from '../../components/ConfirmModal.jsx';
import { adminApi, catalogApi } from '../../lib/endpoints.js';
import { errorMessage, isCanceled } from '../../lib/api.js';
import { WMSU_COLLEGES, WMSU_OFFICES, collegeCode } from '../../lib/wmsuCatalog.js';
import { userCode } from './userCode.js';

const PAGE_SIZE = 12;
const ROLE_LABEL = { student: 'Student', staff: 'Faculty', admin: 'Admin' };
const EMPTY_FORM = { name: '', email: '', password: '', role: 'student', college: '' };

const AVATAR_COLORS = ['#7a5af8', '#d9740b', '#2f7fd8', '#0e8f86', '#c62d3b', '#b97a0a'];
function avatarColor(name = '') {
  const hash = [...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function joinedDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function Users() {
  const { me, go, toast, intent } = useApp();
  const [tab, setTab] = useState('all'); // 'all' | 'staff' | 'student' | 'admin' | 'inactive'
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState({ items: [], total: 0 });
  const [counts, setCounts] = useState({ all: 0, staff: 0, student: 0, admin: 0, inactive: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  // Slide-in profile panel for clicked user
  const [panelUserId, setPanelUserId] = useState(null);

  // Add user modal
  const [adding, setAdding] = useState(intent === 'add');
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Busy & confirmation state
  const [busyId, setBusyId] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);

  // Manage Staff modal (profile + services)
  const [staffModalUser, setStaffModalUser] = useState(null);
  const [staffDraft, setStaffDraft] = useState(null);
  const [staffServices, setStaffServices] = useState([]);
  const [allServices, setAllServices] = useState([]);
  const [staffLoading, setStaffLoading] = useState(false);
  const [staffSaving, setStaffSaving] = useState(false);

  // Manage Campus Services modal
  const [servicesModalOpen, setServicesModalOpen] = useState(false);
  const [newServiceName, setNewServiceName] = useState('');
  const [servicesBusy, setServicesBusy] = useState(false);
  const [removeServiceTarget, setRemoveServiceTarget] = useState(null);

  const refresh = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    const timer = setTimeout(() => { setSearch(query); setPage(1); }, 260);
    return () => clearTimeout(timer);
  }, [query]);

  // Load summary tab counts
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      adminApi.dashboard(controller.signal),
      adminApi.listUsers({ status: 'inactive', pageSize: 1 }, controller.signal),
    ])
      .then(([dash, inactiveRes]) => {
        const u = dash.users;
        setCounts({
          all: u.total,
          staff: u.staff,
          student: u.students,
          admin: Math.max(0, u.total - u.students - u.staff),
          inactive: inactiveRes.total || 0,
        });
      })
      .catch(() => {});
    return () => controller.abort();
  }, [attempt]);

  // Load current filtered users list
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const roleFilter = ['staff', 'student', 'admin'].includes(tab) ? tab : '';
    const statusFilter = tab === 'inactive' ? 'inactive' : '';
    adminApi.listUsers({ q: search.trim(), role: roleFilter, status: statusFilter, page, pageSize: PAGE_SIZE }, controller.signal)
      .then((res) => {
        if (!res.items.length && res.total > 0 && page > 1) {
          setPage(Math.ceil(res.total / PAGE_SIZE));
          return;
        }
        setResult({ items: res.items, total: res.total });
        setLoading(false);
      })
      .catch((err) => {
        if (isCanceled(err)) return;
        setError(errorMessage(err, 'Could not load users.'));
        setLoading(false);
      });
    return () => controller.abort();
  }, [search, tab, page, attempt]);

  // Close drawer / modals on Escape
  useEffect(() => {
    if (!panelUserId && !staffModalUser && !servicesModalOpen && !adding) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (confirmAction) return;
      if (staffModalUser && !staffSaving) return setStaffModalUser(null);
      if (servicesModalOpen && !servicesBusy) return setServicesModalOpen(false);
      if (adding && !saving) return setAdding(false);
      if (panelUserId) setPanelUserId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panelUserId, staffModalUser, servicesModalOpen, adding, confirmAction, staffSaving, servicesBusy, saving]);

  const rows = result.items;
  const panelUser = rows.find((u) => u.id === panelUserId) || null;
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const switchTab = (nextTab) => {
    setTab(nextTab);
    setPage(1);
    setPanelUserId(null);
  };

  const addUser = async (e) => {
    e.preventDefault();
    const full_name = form.name.trim();
    const email = form.email.trim().toLowerCase();
    if (!full_name || !email.includes('@') || form.password.length < 6) {
      return setFormError('Name, valid email and 6+ character password required.');
    }
    setSaving(true);
    setFormError('');
    try {
      await adminApi.createUser({ full_name, email, password: form.password, role: form.role, college: form.college });
      setForm(EMPTY_FORM);
      setAdding(false);
      setPage(1);
      refresh();
      toast('User added.');
    } catch (err) {
      setFormError(errorMessage(err, 'Could not create the user.'));
    } finally {
      setSaving(false);
    }
  };

  const changeUser = async (u, changes, done) => {
    setBusyId(u.id);
    try {
      await adminApi.updateUser(u.id, changes);
      toast(done);
      setConfirmAction(null);
      refresh();
    } catch (err) {
      toast(errorMessage(err, 'Could not update the user.'));
    } finally {
      setBusyId(null);
    }
  };

  const removeUser = async (u) => {
    setBusyId(u.id);
    try {
      await adminApi.deleteUser(u.id);
      toast('User deleted.');
      setConfirmAction(null);
      setPanelUserId(null);
      refresh();
    } catch (err) {
      toast(errorMessage(err, 'Could not delete the user.'));
      setConfirmAction(null);
    } finally {
      setBusyId(null);
    }
  };

  const openManageStaff = async (u) => {
    setStaffModalUser(u);
    setStaffLoading(true);
    setStaffDraft(null);
    try {
      const [staffList, services] = await Promise.all([adminApi.staff(), catalogApi.services()]);
      const match = staffList.find((s) => s.id === u.id);
      setAllServices(services);
      setStaffDraft({
        title: match?.title || '',
        college: match?.college || u.college || '',
        dept: match?.dept || u.dept || '',
        bio: match?.bio || '',
      });
      setStaffServices(match?.service_ids || []);
    } catch (err) {
      toast(errorMessage(err, 'Could not load staff details.'));
      setStaffModalUser(null);
    } finally {
      setStaffLoading(false);
    }
  };

  const toggleStaffService = (serviceId) => {
    setStaffServices((prev) => (prev.includes(serviceId) ? prev.filter((id) => id !== serviceId) : [...prev, serviceId]));
  };

  const saveManageStaff = async (e) => {
    e.preventDefault();
    if (!staffModalUser || !staffDraft) return;
    setStaffSaving(true);
    try {
      await Promise.all([
        adminApi.updateStaff(staffModalUser.id, staffDraft),
        adminApi.setStaffServices(staffModalUser.id, staffServices),
      ]);
      toast(`Updated ${staffModalUser.full_name}.`);
      setStaffModalUser(null);
      refresh();
    } catch (err) {
      toast(errorMessage(err, 'Could not save staff changes.'));
    } finally {
      setStaffSaving(false);
    }
  };

  const openServicesModal = async () => {
    setServicesModalOpen(true);
    setServicesBusy(true);
    try {
      setAllServices(await catalogApi.services());
    } catch (err) {
      toast(errorMessage(err, 'Could not load services.'));
    } finally {
      setServicesBusy(false);
    }
  };

  const addService = async () => {
    const name = newServiceName.trim();
    if (!name) return;
    setServicesBusy(true);
    try {
      await adminApi.createService(name);
      setNewServiceName('');
      setAllServices(await catalogApi.services());
      toast('Service added.');
    } catch (err) {
      toast(errorMessage(err, 'Could not add service.'));
    } finally {
      setServicesBusy(false);
    }
  };

  const confirmRemoveService = async (s) => {
    setServicesBusy(true);
    try {
      await adminApi.deleteService(s.id);
      setRemoveServiceTarget(null);
      setAllServices(await catalogApi.services());
      toast('Service removed.');
    } catch (err) {
      toast(errorMessage(err, 'Could not remove service.'));
    } finally {
      setServicesBusy(false);
    }
  };

  const tabItems = [
    ['all', 'All', counts.all],
    ['staff', 'Faculty', counts.staff],
    ['student', 'Students', counts.student],
    ['admin', 'Admins', counts.admin],
    ['inactive', 'Needs attention', counts.inactive, true],
  ];

  return (
    <div className="au-page">
      {/* Open Typographic Header — No outer box */}
      <header className="au-head">
        <h1>
          Users <span>{counts.all || result.total}</span>
        </h1>
        <div className="au-head-btns">
          <button type="button" className="au-pill-btn" onClick={openServicesModal}>
            Manage services
          </button>
          <button
            type="button"
            className="au-pill-btn is-primary"
            onClick={() => { setAdding(true); setFormError(''); }}
          >
            Add user
          </button>
        </div>
      </header>

      {/* Borderless Tabs + Pill Search Bar */}
      <div className="au-tools">
        <div className="au-tabs" role="tablist" aria-label="Filter users by role">
          {tabItems.map(([key, label, count, warn]) => (
            <button
              key={key}
              type="button"
              role="tab"
              className={warn ? 'warn' : undefined}
              aria-selected={tab === key}
              onClick={() => switchTab(key)}
            >
              {label}
              <sup>{count}</sup>
            </button>
          ))}
        </div>

        <div className="au-search">
          <Icon name="search" size={16} />
          <input
            type="search"
            placeholder="Search name or email"
            aria-label="Search users"
            maxLength={100}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {/* Borderless People List */}
      {error ? (
        <div className="au-empty"><LoadState error={error} onRetry={refresh} /></div>
      ) : (
        <>
          <ul className="au-rows" aria-busy={loading} style={loading && rows.length ? { opacity: 0.6 } : undefined}>
            {rows.map((u) => {
              const col = avatarColor(u.full_name);
              const isOpen = panelUserId === u.id;
              const isSelf = u.id === me.id;
              const origin = u.college
                ? `${collegeCode(u.college) ? `${collegeCode(u.college)} · ` : ''}${u.college}`
                : (u.role === 'admin' ? 'Administration' : '—');
              const detailLine = u.role === 'student'
                ? (u.course || `Joined ${joinedDate(u.created_at)}`)
                : (u.dept || `Joined ${joinedDate(u.created_at)}`);

              return (
                <li
                  key={u.id}
                  className={'au-row' + (isOpen ? ' is-open' : '')}
                  tabIndex={0}
                  onClick={() => setPanelUserId(u.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setPanelUserId(u.id);
                    }
                  }}
                >
                  <div className="au-who">
                    <span className="au-av" style={{ '--c': col }}>{initials(u.full_name)}</span>
                    <span className="au-who-text">
                      <strong>
                        {u.full_name}
                        {isSelf && <span className="au-you-tag">You</span>}
                      </strong>
                      <small>{u.email}</small>
                    </span>
                  </div>

                  <div className="au-col-role">
                    <span>{ROLE_LABEL[u.role]}</span>
                    <small>{origin}</small>
                  </div>

                  <div className="au-col-meta">
                    <span>{userCode(u)}</span>
                    <small>{detailLine}</small>
                  </div>

                  <div className="au-end">
                    {!u.is_active && (
                      <span className="au-chip" style={{ '--c': 'var(--redt)' }}>Inactive</span>
                    )}
                    <button
                      type="button"
                      className="au-edit-hover"
                      tabIndex={-1}
                      onClick={(e) => { e.stopPropagation(); setPanelUserId(u.id); }}
                    >
                      Edit
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          {loading && !rows.length && (
            <div className="au-empty"><LoadState loading loadingText="Loading users…" /></div>
          )}

          {!loading && !rows.length && (
            <div className="au-empty">
              {search.trim()
                ? `No one matches “${search.trim()}”.`
                : 'No users in this view yet.'}
            </div>
          )}

          {result.total > PAGE_SIZE && (
            <div className="au-pager-wrap">
              <Pager page={page} totalItems={result.total} pageSize={PAGE_SIZE} onPage={setPage} noun="users" />
            </div>
          )}
        </>
      )}

      {/* Slide-in Right User Profile Drawer */}
      {panelUser && (
        <button
          type="button"
          className="au-drawer-backdrop"
          aria-label="Close user panel"
          onClick={() => setPanelUserId(null)}
        />
      )}
      <aside className={'au-drawer' + (panelUser ? ' is-open' : '')} aria-label="User profile" aria-hidden={!panelUser}>
        {panelUser && (
          <>
            <button
              type="button"
              className="au-drawer-x"
              aria-label="Close profile panel"
              onClick={() => setPanelUserId(null)}
            >
              ×
            </button>

            <span className="au-av au-av-lg" style={{ '--c': avatarColor(panelUser.full_name) }}>
              {initials(panelUser.full_name)}
            </span>
            <h2>{panelUser.full_name}</h2>
            <div className="au-drawer-em">{panelUser.email}</div>

            {!panelUser.is_active && (
              <span className="au-chip" style={{ '--c': 'var(--redt)' }}>Inactive</span>
            )}

            <dl className="au-dl">
              <div><dt>ID</dt><dd>{userCode(panelUser)}</dd></div>
              <div><dt>Role</dt><dd>{ROLE_LABEL[panelUser.role]}</dd></div>
              <div>
                <dt>College or office</dt>
                <dd>{panelUser.college || (panelUser.role === 'admin' ? 'Administration' : '—')}</dd>
              </div>
              {panelUser.role === 'student' && (
                <div><dt>Course</dt><dd>{panelUser.course || '—'}</dd></div>
              )}
              {panelUser.role === 'staff' && panelUser.dept && (
                <div><dt>Department</dt><dd>{panelUser.dept}</dd></div>
              )}
              <div><dt>Status</dt><dd>{panelUser.is_active ? 'Active' : 'Inactive'}</dd></div>
              <div><dt>Joined</dt><dd>{joinedDate(panelUser.created_at)}</dd></div>
            </dl>

            <div className="au-drawer-actions">
              {panelUser.role === 'staff' && (
                <>
                  <button
                    type="button"
                    className="au-pill-btn is-primary"
                    onClick={() => openManageStaff(panelUser)}
                  >
                    Manage staff &amp; services
                  </button>
                  <button
                    type="button"
                    className="au-pill-btn"
                    onClick={() => { setPanelUserId(null); go('schedules'); }}
                  >
                    View schedules
                  </button>
                </>
              )}

              {panelUser.id !== me.id ? (
                <>
                  <div className="au-role-switch-block">
                    <span className="au-role-switch-lbl">Change role</span>
                    <div className="au-role-switch-row">
                      {Object.keys(ROLE_LABEL)
                        .filter((r) => r !== panelUser.role)
                        .map((r) => (
                          <button
                            key={r}
                            type="button"
                            className="au-pill-btn"
                            disabled={busyId === panelUser.id}
                            onClick={() => setConfirmAction({
                              type: 'change',
                              user: panelUser,
                              changes: { role: r },
                              done: `${panelUser.full_name} is now ${ROLE_LABEL[r]}.`,
                              title: `Change role to ${ROLE_LABEL[r]}?`,
                              message: `${panelUser.full_name} will immediately receive ${ROLE_LABEL[r]} permissions.`,
                              confirmLabel: `Yes, make ${ROLE_LABEL[r]}`,
                              danger: false,
                            })}
                          >
                            Make {ROLE_LABEL[r]}
                          </button>
                        ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    className={'au-pill-btn' + (panelUser.is_active ? ' is-danger' : '')}
                    disabled={busyId === panelUser.id}
                    onClick={() => setConfirmAction({
                      type: 'change',
                      user: panelUser,
                      changes: { is_active: !panelUser.is_active },
                      done: `${panelUser.full_name} was ${panelUser.is_active ? 'deactivated' : 'reactivated'}.`,
                      title: panelUser.is_active ? 'Suspend this account?' : 'Reactivate this account?',
                      message: panelUser.is_active
                        ? `${panelUser.full_name} will be unable to sign in until reactivated.`
                        : `${panelUser.full_name} will be able to sign in and use WMSU Book again.`,
                      confirmLabel: panelUser.is_active ? 'Yes, suspend' : 'Yes, reactivate',
                      danger: panelUser.is_active,
                    })}
                  >
                    {panelUser.is_active ? 'Suspend account' : 'Reactivate account'}
                  </button>

                  <button
                    type="button"
                    className="au-pill-btn is-danger"
                    disabled={busyId === panelUser.id}
                    onClick={() => setConfirmAction({
                      type: 'delete',
                      user: panelUser,
                      title: 'Delete this account permanently?',
                      message: 'This action cannot be undone. Accounts with appointment history must be suspended instead.',
                      confirmLabel: 'Yes, delete permanently',
                      danger: true,
                    })}
                  >
                    Delete account
                  </button>
                </>
              ) : (
                <p className="mut" style={{ textAlign: 'center', marginTop: 4 }}>
                  This is your signed-in admin account.
                </p>
              )}
            </div>
          </>
        )}
      </aside>

      {/* Add User Modal */}
      {adding && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(e) => { if (e.target === e.currentTarget && !saving) setAdding(false); }}
        >
          <form
            className="card appointment-modal"
            style={{ maxWidth: 520 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-user-title"
            onSubmit={addUser}
          >
            <div className="modal-header">
              <div>
                <p className="mut">Portal accounts</p>
                <h2 id="add-user-title">Add user</h2>
              </div>
              <button type="button" className="modal-close" aria-label="Close" disabled={saving} onClick={() => setAdding(false)}>✕</button>
            </div>

            <label style={{ marginTop: 4 }}>Full name</label>
            <input placeholder="e.g. Dr. Maria Reyes" maxLength={100} value={form.name} onChange={set('name')} />

            <label>WMSU Email</label>
            <input type="email" placeholder="you@wmsu.edu.ph" maxLength={150} value={form.email} onChange={set('email')} />

            <div className="form-row">
              <div>
                <label>Password</label>
                <input type="password" placeholder="6+ characters" maxLength={72} autoComplete="new-password" value={form.password} onChange={set('password')} />
              </div>
              <div>
                <label>Role</label>
                <select value={form.role} onChange={set('role')}>
                  <option value="student">Student</option>
                  <option value="staff">Faculty</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            </div>

            {form.role !== 'admin' && (
              <>
                <label>College / University Office <span className="mut">(optional)</span></label>
                <select value={form.college} onChange={set('college')}>
                  <option value="">Select college / office</option>
                  <optgroup label="Academic Colleges">
                    {WMSU_COLLEGES.map((c) => <option key={c.name} value={c.name}>{c.code} — {c.name}</option>)}
                  </optgroup>
                  {form.role === 'staff' && (
                    <optgroup label="University Offices">
                      {WMSU_OFFICES.map((o) => <option key={o} value={o}>{o}</option>)}
                    </optgroup>
                  )}
                </select>
              </>
            )}

            {formError && <div className="error-text" role="alert">{formError}</div>}

            <div className="modal-actions">
              <button type="button" className="tap button-small" disabled={saving} onClick={() => { setAdding(false); setFormError(''); }}>Cancel</button>
              <button type="submit" className="tap btn button-small" disabled={saving}>{saving ? 'Creating…' : 'Create user'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Manage Staff Modal (profile + services for a faculty member) */}
      {staffModalUser && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(e) => { if (e.target === e.currentTarget && !staffSaving) setStaffModalUser(null); }}
        >
          <form
            className="card appointment-modal"
            style={{ maxWidth: 620 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="manage-staff-title"
            onSubmit={saveManageStaff}
          >
            <div className="modal-header">
              <div>
                <p className="mut">{staffModalUser.email}</p>
                <h2 id="manage-staff-title">Manage staff · {staffModalUser.full_name}</h2>
              </div>
              <button type="button" className="modal-close" aria-label="Close" disabled={staffSaving} onClick={() => setStaffModalUser(null)}>✕</button>
            </div>

            {staffLoading || !staffDraft ? (
              <p className="mut" style={{ padding: '16px 0' }}>Loading staff profile and services…</p>
            ) : (
              <>
                <div className="form-row">
                  <div>
                    <label style={{ marginTop: 4 }}>Academic Title / Position</label>
                    <input
                      maxLength={100}
                      placeholder="e.g. Associate Professor"
                      value={staffDraft.title}
                      onChange={(e) => setStaffDraft({ ...staffDraft, title: e.target.value })}
                    />
                  </div>
                  <div>
                    <label style={{ marginTop: 4 }}>Department / Unit</label>
                    <input
                      maxLength={100}
                      placeholder="e.g. Dept. of Computer Science"
                      value={staffDraft.dept}
                      onChange={(e) => setStaffDraft({ ...staffDraft, dept: e.target.value })}
                    />
                  </div>
                </div>

                <label>College / University Office</label>
                <select
                  value={staffDraft.college}
                  onChange={(e) => setStaffDraft({ ...staffDraft, college: e.target.value })}
                >
                  <option value="">Select college / office</option>
                  <optgroup label="Academic Colleges">
                    {WMSU_COLLEGES.map((c) => <option key={c.name} value={c.name}>{c.code} — {c.name}</option>)}
                  </optgroup>
                  <optgroup label="University Offices">
                    {WMSU_OFFICES.map((o) => <option key={o} value={o}>{o}</option>)}
                  </optgroup>
                </select>

                <label>Bio</label>
                <textarea
                  rows="2"
                  maxLength={1000}
                  placeholder="Short faculty description or consultation focus…"
                  value={staffDraft.bio}
                  onChange={(e) => setStaffDraft({ ...staffDraft, bio: e.target.value })}
                />

                <label>Services this person offers</label>
                <div className="chip-list">
                  {allServices.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className={'chip' + (staffServices.includes(s.id) ? ' active' : '')}
                      disabled={staffSaving}
                      onClick={() => toggleStaffService(s.id)}
                    >
                      {s.name}
                    </button>
                  ))}
                  {!allServices.length && <span className="mut">No campus services yet.</span>}
                </div>
              </>
            )}

            <div className="modal-actions">
              <button type="button" className="tap button-small" disabled={staffSaving} onClick={() => setStaffModalUser(null)}>Cancel</button>
              <button type="submit" className="tap btn button-small" disabled={staffLoading || staffSaving}>
                {staffSaving ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manage Campus Services Modal */}
      {servicesModalOpen && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(e) => { if (e.target === e.currentTarget && !servicesBusy) setServicesModalOpen(false); }}
        >
          <div className="card appointment-modal" role="dialog" aria-modal="true" aria-labelledby="manage-services-title">
            <div className="modal-header">
              <div>
                <p className="mut">Campus catalog</p>
                <h2 id="manage-services-title">Services offered</h2>
              </div>
              <button type="button" className="modal-close" aria-label="Close" disabled={servicesBusy} onClick={() => setServicesModalOpen(false)}>✕</button>
            </div>

            <div className="form-row">
              <input
                placeholder="New service name (e.g. Thesis Consultation)"
                maxLength={100}
                value={newServiceName}
                onChange={(e) => setNewServiceName(e.target.value)}
              />
              <button type="button" className="tap btn button-small" disabled={servicesBusy || !newServiceName.trim()} onClick={addService}>
                Add service
              </button>
            </div>

            <div className="chip-list" style={{ marginTop: 14 }}>
              {allServices.map((s) => (
                <span className="weekly-hours-item" key={s.id}>
                  <span>{s.name}</span>
                  <button
                    type="button"
                    className="tag-remove"
                    aria-label={'Remove ' + s.name}
                    disabled={servicesBusy}
                    onClick={() => setRemoveServiceTarget(s)}
                  >
                    ✕
                  </button>
                </span>
              ))}
              {!allServices.length && !servicesBusy && <span className="mut">No services added yet.</span>}
            </div>

            <div className="modal-actions">
              <button type="button" className="tap button-small" onClick={() => setServicesModalOpen(false)}>Done</button>
            </div>
          </div>
        </div>
      )}

      {removeServiceTarget && (
        <ConfirmModal
          title="Remove this service?"
          message={`Faculty will no longer be able to offer "${removeServiceTarget.name}" for new bookings. Existing appointment history is preserved.`}
          details={[{ label: 'Service', value: removeServiceTarget.name }]}
          confirmLabel="Yes, remove service"
          danger
          busy={servicesBusy}
          onCancel={() => setRemoveServiceTarget(null)}
          onConfirm={() => confirmRemoveService(removeServiceTarget)}
        />
      )}

      {confirmAction && (
        <ConfirmModal
          title={confirmAction.title}
          message={confirmAction.message}
          details={[
            { label: 'User', value: confirmAction.user.full_name },
            { label: 'Email', value: confirmAction.user.email },
          ]}
          confirmLabel={confirmAction.confirmLabel}
          danger={confirmAction.danger}
          busy={busyId === confirmAction.user.id}
          onCancel={() => setConfirmAction(null)}
          onConfirm={() => (
            confirmAction.type === 'delete'
              ? removeUser(confirmAction.user)
              : changeUser(confirmAction.user, confirmAction.changes, confirmAction.done)
          )}
        />
      )}
    </div>
  );
}
