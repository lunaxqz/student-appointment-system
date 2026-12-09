import { useEffect, useState } from 'react';
import { useApp } from '../../context.jsx';
import Avatar from '../../components/Avatar.jsx';
import CollegeBadge from '../../components/CollegeBadge.jsx';
import { authApi } from '../../lib/endpoints.js';
import { errorMessage } from '../../lib/api.js';
import { collegeCode, WMSU_COLLEGES, WMSU_OFFICES } from '../../lib/wmsuCatalog.js';

const ROLE_LABELS = {
  student: 'Student',
  staff: 'Faculty / Staff',
  admin: 'Administrator',
};

const cleanOtp = (value) => value.replace(/\D/g, '').slice(0, 6);

export default function Settings() {
  const { me, setMe, toast, darkMode, setDarkMode } = useApp();
  const isStaff = me.role === 'staff';

  // Faculty self-edit profile state
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileDraft, setProfileDraft] = useState({
    full_name: me.name || '',
    college: me.college || '',
    dept: me.dept || '',
    title: me.title || '',
    bio: me.bio || '',
  });
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileErr, setProfileErr] = useState('');

  // OTP password reset state
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const startEditingProfile = () => {
    setProfileDraft({
      full_name: me.name || '',
      college: me.college || '',
      dept: me.dept || '',
      title: me.title || '',
      bio: me.bio || '',
    });
    setProfileErr('');
    setEditingProfile(true);
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    if (!profileDraft.full_name.trim()) {
      setProfileErr('Full name cannot be empty.');
      return;
    }
    setProfileSaving(true);
    setProfileErr('');
    try {
      const updated = await authApi.updateProfile(profileDraft);
      if (setMe) setMe(updated);
      setEditingProfile(false);
      toast('Profile details updated.');
    } catch (error) {
      setProfileErr(errorMessage(error, 'Could not save your profile details.'));
    } finally {
      setProfileSaving(false);
    }
  };

  const sendOtp = async () => {
    setErr('');
    setNotice('');
    setBusy(true);
    try {
      const res = await authApi.requestAccountResetOtp();
      setOtpSent(true);
      setCooldown(res.cooldownSeconds || 60);
      setNotice(res.message || `We sent a 6-digit verification code to ${me.email}.`);
    } catch (error) {
      setErr(errorMessage(error, 'Could not send verification code. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setErr('');
    setNotice('');
    if (!/^\d{6}$/.test(otp)) return setErr('Enter the 6-digit verification code sent to your email.');
    if (newPassword.length < 6) return setErr('Use a new password of at least 6 characters.');
    if (newPassword !== confirmPassword) return setErr('New passwords do not match.');

    setBusy(true);
    try {
      await authApi.resetAccountPasswordWithOtp(otp, newPassword);
      setOtp('');
      setNewPassword('');
      setConfirmPassword('');
      setOtpSent(false);
      setCooldown(0);
      setNotice('Password updated successfully.');
      toast('Password updated.');
    } catch (error) {
      setErr(errorMessage(error, 'Could not reset password. Check your code and try again.'));
    } finally {
      setBusy(false);
    }
  };

  const memberSince = me.created_at
    ? new Date(me.created_at).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })
    : '';

  const details = [
    { label: 'Full name', value: me.name },
    { label: 'WMSU Email', value: me.email },
    { label: 'Account role', value: ROLE_LABELS[me.role] || me.role },
    ...(me.role === 'student'
      ? [
          { label: 'Student ID', value: me.student_id || '—' },
          {
            label: 'College',
            value: me.college
              ? `${collegeCode(me.college) ? `${collegeCode(me.college)} — ` : ''}${me.college}`
              : '—',
          },
          { label: 'Course / Program', value: me.course || '—' },
        ]
      : []),
    ...(isStaff
      ? [
          {
            label: 'College / University Office',
            value: me.college
              ? `${collegeCode(me.college) ? `${collegeCode(me.college)} — ` : ''}${me.college}`
              : '—',
          },
          { label: 'Department / Unit', value: me.dept || '—' },
          { label: 'Academic Title / Position', value: me.title || '—' },
          { label: 'Bio', value: me.bio || '—' },
        ]
      : []),
    ...(memberSince ? [{ label: 'Member since', value: memberSince }] : []),
  ];

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Settings</h1>
          <p className="page-subtitle">Manage your account details, password security, and display view.</p>
        </div>
      </div>

      <div className="dashboard-columns">
        <div className="card">
          <div className="panel-header">
            <div>
              <h2>Account details</h2>
              <p className="mut">Information registered with your WMSU account</p>
            </div>
            {isStaff && !editingProfile && (
              <button type="button" className="tap button-small" onClick={startEditingProfile}>
                Edit details
              </button>
            )}
          </div>

          <div className="row" style={{ marginBottom: 16 }}>
            {me.college ? <CollegeBadge college={me.college} name={me.name} /> : <Avatar name={me.name} />}
            <div>
              <h3>{me.name}</h3>
              <div className="mut">{me.email}</div>
            </div>
          </div>

          {editingProfile && isStaff ? (
            <form onSubmit={saveProfile}>
              <label htmlFor="prof-name" style={{ marginTop: 4 }}>Full name</label>
              <input
                id="prof-name"
                maxLength={100}
                value={profileDraft.full_name}
                onChange={(e) => setProfileDraft({ ...profileDraft, full_name: e.target.value })}
              />

              <label htmlFor="prof-college">College / University Office</label>
              <select
                id="prof-college"
                value={profileDraft.college}
                onChange={(e) => setProfileDraft({ ...profileDraft, college: e.target.value })}
              >
                <option value="">Select college / office</option>
                <optgroup label="Academic Colleges">
                  {WMSU_COLLEGES.map((c) => <option key={c.name} value={c.name}>{c.code} — {c.name}</option>)}
                </optgroup>
                <optgroup label="University Offices">
                  {WMSU_OFFICES.map((o) => <option key={o} value={o}>{o}</option>)}
                </optgroup>
              </select>

              <div className="form-row">
                <div>
                  <label htmlFor="prof-dept">Department / Unit</label>
                  <input
                    id="prof-dept"
                    maxLength={100}
                    placeholder="e.g. Dept. of Computer Science"
                    value={profileDraft.dept}
                    onChange={(e) => setProfileDraft({ ...profileDraft, dept: e.target.value })}
                  />
                </div>
                <div>
                  <label htmlFor="prof-title">Academic Title / Position</label>
                  <input
                    id="prof-title"
                    maxLength={100}
                    placeholder="e.g. Associate Professor"
                    value={profileDraft.title}
                    onChange={(e) => setProfileDraft({ ...profileDraft, title: e.target.value })}
                  />
                </div>
              </div>

              <label htmlFor="prof-bio">Bio</label>
              <textarea
                id="prof-bio"
                rows="3"
                maxLength={1000}
                placeholder="Share a short note about your advising or consultation focus…"
                value={profileDraft.bio}
                onChange={(e) => setProfileDraft({ ...profileDraft, bio: e.target.value })}
              />

              {profileErr && <div className="error-text">{profileErr}</div>}

              <div className="row wr" style={{ marginTop: 14 }}>
                <button type="submit" className="tap btn button-small" disabled={profileSaving}>
                  {profileSaving ? 'Saving…' : 'Save details'}
                </button>
                <button
                  type="button"
                  className="tap button-small"
                  disabled={profileSaving}
                  onClick={() => { setEditingProfile(false); setProfileErr(''); }}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <dl className="appointment-details" style={{ margin: 0 }}>
              {details.map((item) => (
                <div key={item.label}>
                  <dt>{item.label}</dt>
                  <dd>{item.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        <div className="card">
          <div className="panel-header">
            <div>
              <h2>Reset password</h2>
              <p className="mut">Protected with 6-digit email OTP verification</p>
            </div>
          </div>

          {!otpSent ? (
            <div>
              <p className="mut" style={{ marginBottom: 14 }}>
                To change your password, we’ll send a 6-digit verification code to{' '}
                <b style={{ color: 'var(--ink)' }}>{me.email}</b>.
              </p>

              {notice && <div className="auth-success-text" style={{ marginBottom: 12 }}>{notice}</div>}
              {err && <div className="error-text" style={{ marginBottom: 12 }}>{err}</div>}

              <button type="button" className="tap btn" disabled={busy} onClick={sendOtp}>
                {busy ? 'Sending code…' : 'Send verification code'}
              </button>
            </div>
          ) : (
            <form onSubmit={handleResetPassword}>
              <label htmlFor="settings-otp" style={{ marginTop: 4 }}>6-digit verification code</label>
              <input
                id="settings-otp"
                className="auth-otp-input"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                value={otp}
                onChange={(e) => setOtp(cleanOtp(e.target.value))}
              />
              <div className="row sp wr" style={{ marginTop: 8 }}>
                <span className="mut">Sent to <b>{me.email}</b></span>
                <button
                  type="button"
                  className="link-button"
                  disabled={busy || cooldown > 0}
                  onClick={sendOtp}
                >
                  {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
                </button>
              </div>

              <label htmlFor="settings-pw-new">New password</label>
              <div className="password-field">
                <input
                  id="settings-pw-new"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="At least 6 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((s) => !s)}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>

              <label htmlFor="settings-pw-confirm">Confirm new password</label>
              <div className="password-field">
                <input
                  id="settings-pw-confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Re-enter new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((s) => !s)}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>

              {notice && <div className="auth-success-text" style={{ marginTop: 12 }}>{notice}</div>}
              {err && <div className="error-text" style={{ marginTop: 12 }}>{err}</div>}

              <div className="row wr" style={{ marginTop: 16 }}>
                <button type="submit" className="tap btn" disabled={busy}>
                  {busy ? 'Verifying…' : 'Verify & reset password'}
                </button>
                <button
                  type="button"
                  className="tap button-small"
                  disabled={busy}
                  onClick={() => { setOtpSent(false); setOtp(''); setErr(''); setNotice(''); }}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      <section className="card" style={{ marginTop: 16 }}>
        <div className="row sp wr">
          <div>
            <h2>View</h2>
            <p className="mut">Choose light or dark mode for WMSU Book on this device.</p>
          </div>
          <div className="row wr" role="group" aria-label="Color theme">
            <button
              type="button"
              className={'tap button-small' + (!darkMode ? ' sel' : '')}
              onClick={() => setDarkMode && setDarkMode(false)}
            >
              Light mode
            </button>
            <button
              type="button"
              className={'tap button-small' + (darkMode ? ' sel' : '')}
              onClick={() => setDarkMode && setDarkMode(true)}
            >
              Dark mode
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
