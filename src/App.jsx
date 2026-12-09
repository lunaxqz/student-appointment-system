import { useEffect, useState } from 'react';
import { AppContext } from './context.jsx';
import { SESSION_EXPIRED_EVENT, getToken, setToken } from './lib/api.js';
import { adminApi, authApi } from './lib/endpoints.js';
import Sidebar from './components/Sidebar.jsx';
import Topbar from './components/Topbar.jsx';
import ConfirmModal from './components/ConfirmModal.jsx';
import Auth from './modules/auth/Auth.jsx';
import Landing from './modules/auth/Landing.jsx';
import FindFaculty from './modules/services/FindFaculty.jsx';
import Schedule from './modules/services/Schedule.jsx';
import ManageSchedules from './modules/services/ManageSchedules.jsx';
import Book from './modules/appointments/Book.jsx';
import StaffDashboard from './modules/appointments/StaffDashboard.jsx';
import StaffAppointments from './modules/appointments/StaffAppointments.jsx';
import StudentDashboard from './modules/appointments/StudentDashboard.jsx';
import StudentAppointments from './modules/appointments/StudentAppointments.jsx';
import Dashboard from './modules/admin/Dashboard.jsx';
import Users from './modules/admin/Users.jsx';
import ManageAppointments from './modules/admin/ManageAppointments.jsx';
import Settings from './modules/admin/Settings.jsx';

// Role-based navigation: [page key, label, icon].
const NAV = {
  student: [
    ['dashboard', 'Home', 'dashboard'],
    ['book', 'Book', 'calendar'],
    ['mine', 'Meetings', 'calendarCheck'],
    ['find', 'Professors', 'search'],
    ['history', 'History', 'history'],
  ],
  staff: [
    ['dashboard', 'Home', 'dashboard'],
    ['requests', 'Requests', 'inbox'],
    ['book', 'Book', 'calendar'],
    ['schedule', 'Open hours', 'clock'],
    ['find', 'Professors', 'search'],
    ['history', 'History', 'history'],
  ],
  admin: [
    ['dashboard', 'Overview', 'dashboard'],
    ['users', 'Users', 'users'],
    ['schedules', 'Schedules', 'clock'],
    ['appts', 'Appointments', 'calendarCheck'],
  ],
};

const PORTAL_LABEL = { student: 'Student', staff: 'Faculty', admin: 'Admin' };
const ROLE_LABEL = { student: 'Student', staff: 'Faculty member', admin: 'Administrator' };

export default function App() {
  const [me, setMe] = useState(null);
  const [restoring, setRestoring] = useState(() => Boolean(getToken()));
  const [page, setPage] = useState('dashboard');
  const [pre, setPre] = useState('');
  const [intent, setIntent] = useState('');
  const [msg, setMsg] = useState('');
  const [pendingCount, setPendingCount] = useState(0);
  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState('in');
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [darkMode, setDarkMode] = useState(() => {
    try {
      const saved = localStorage.getItem('wmsu-theme');
      if (saved === 'dark' || saved === 'light') return saved === 'dark';
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches || false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    document.documentElement.dataset.theme = darkMode ? 'dark' : 'light';
    try { localStorage.setItem('wmsu-theme', darkMode ? 'dark' : 'light'); } catch { /* ignore */ }
  }, [darkMode]);

  useEffect(() => {
    document.documentElement.dataset.role = me?.role || 'student';
  }, [me?.role]);

  const toast = (t) => { setMsg(t); setTimeout(() => setMsg(''), 3000); };
  const go = (p, why = '') => { if (p !== 'book') setPre(''); setIntent(why); setPage(p); };
  const signedIn = (token, user) => { setToken(token); setMe(user); go('dashboard'); };
  const requestLogout = () => setConfirmLogout(true);
  const logout = () => { setConfirmLogout(false); setToken(null); setMe(null); setShowAuth(false); };

  useEffect(() => {
    if (!getToken()) return undefined;
    const controller = new AbortController();
    authApi.me(controller.signal)
      .then(setMe)
      .catch(() => { /* rejected token is cleared by the API client */ })
      .finally(() => { if (!controller.signal.aborted) setRestoring(false); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const onExpired = () => { setMe(null); toast('Your session ended. Please sign in again.'); };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, []);

  const isAdmin = me?.role === 'admin';
  useEffect(() => {
    if (!isAdmin) return undefined;
    const controller = new AbortController();
    adminApi.dashboard(controller.signal).then((d) => setPendingCount(d.appointments.pending)).catch(() => {});
    return () => controller.abort();
  }, [isAdmin, page]);

  if (restoring) return <p style={{ padding: 30 }}>Loading…</p>;
  const ctx = { me, setMe, toast, go, intent, darkMode, setDarkMode };
  const Toast = msg && <div className="toast">{msg}</div>;

  if (!me) {
    const openAuth = (mode) => {
      setAuthMode(mode);
      setShowAuth(true);
    };

    return (
      <AppContext.Provider value={ctx}>
        {showAuth
          ? <Auth onSignedIn={signedIn} onBack={() => setShowAuth(false)} initialMode={authMode} />
          : <Landing onAuth={openAuth} darkMode={darkMode} onToggleDark={() => setDarkMode((d) => !d)} />}
        {Toast}
      </AppContext.Provider>
    );
  }

  const pages = {
    student: {
      dashboard: <StudentDashboard setPre={setPre} />,
      find: <FindFaculty setPre={setPre} />,
      book: <Book pre={pre} />,
      mine: <StudentAppointments mode="mine" />,
      history: <StudentAppointments mode="history" />,
      settings: <Settings />,
    },
    staff: {
      dashboard: <StaffDashboard />,
      requests: <StaffAppointments mode="requests" />,
      find: <FindFaculty setPre={setPre} />,
      book: <Book pre={pre} />,
      schedule: <Schedule staffId={me.id} title="Open hours" subtitle="Manage availability and review confirmed appointments." />,
      history: <StaffAppointments mode="history" />,
      settings: <Settings />,
    },
    admin: {
      dashboard: <Dashboard />,
      users: <Users />,
      schedules: <ManageSchedules />,
      appts: <ManageAppointments />,
      settings: <Settings />,
    },
  };

  const title = page === 'settings'
    ? 'Settings'
    : (NAV[me.role].find(([key]) => key === page) || NAV[me.role][0])[1];
  const notifications = isAdmin ? { count: pendingCount, onClick: () => go('appts') } : undefined;

  return (
    <AppContext.Provider value={ctx}>
      <div className={'app-layout' + (isAdmin ? ' theme-admin' : '')} data-role={me.role}>
        <Sidebar
          items={NAV[me.role]}
          page={page}
          onNavigate={go}
          portalLabel={PORTAL_LABEL[me.role]}
          onLogout={requestLogout}
        />
        <div className="app-body">
          <Topbar
            title={title}
            user={me}
            roleLabel={ROLE_LABEL[me.role]}
            portalLabel={PORTAL_LABEL[me.role]}
            notifications={notifications}
            onSettings={() => go('settings')}
          />
          <main className="main-content">{pages[me.role][page] || pages[me.role].dashboard}</main>
        </div>
        {confirmLogout && (
          <ConfirmModal
            title="Log out of your account?"
            message="You will need to sign in again with your WMSU account to manage appointments."
            confirmLabel="Yes, log out"
            danger
            onCancel={() => setConfirmLogout(false)}
            onConfirm={logout}
          />
        )}
        {Toast}
      </div>
    </AppContext.Provider>
  );
}
