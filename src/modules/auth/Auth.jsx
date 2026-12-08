import { useEffect, useState } from 'react';
import { Field } from '../../components/ui.jsx';
import { authApi } from '../../lib/endpoints.js';
import { errorMessage } from '../../lib/api.js';
import { WMSU_COLLEGES, WMSU_OFFICES, coursesForCollege } from '../../lib/wmsuCatalog.js';
import './Auth.css';

const SIGNUP_STEPS = ['About you', 'Contact & info', 'Security', 'Verify email'];
const FORGOT_STEPS = ['Find account', 'Reset password'];
const WMSU_DOMAIN = '@wmsu.edu.ph';

const isWmsuEmail = (email) => email.trim().toLowerCase().endsWith(WMSU_DOMAIN);
const cleanOtp = (value) => value.replace(/\D/g, '').slice(0, 6);

// Sign-in, sign-up (with @wmsu.edu.ph OTP), and forgot-password reset all go to the server (PostgreSQL).
export default function Auth({ onSignedIn, onBack, initialMode = 'in' }) {
  const [mode, setMode] = useState(initialMode); // 'in' | 'up' | 'forgot'
  const [step, setStep] = useState(1);
  const [resetStep, setResetStep] = useState(1);
  const [f, setF] = useState({
    lastName: '',
    firstName: '',
    middleName: '',
    email: '',
    studentId: '',
    college: '',
    course: '',
    customCourse: '',
    dept: '',
    title: '',
    password: '',
    confirmPassword: '',
    otp: '',
    role: 'student',
  });
  const [err, setErr] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const setOtp = (e) => setF({ ...f, otp: cleanOtp(e.target.value) });

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setStep(1);
    setResetStep(1);
    setErr('');
    setNotice('');
    setCooldown(0);
    setF((prev) => ({ ...prev, otp: '' }));
  };

  const validateStep = (currentStep) => {
    if (currentStep === 1) {
      if (!f.lastName.trim() || !f.firstName.trim()) {
        setErr('Enter your last name and first name.');
        return false;
      }
      return true;
    }
    if (currentStep === 2) {
      const email = f.email.trim().toLowerCase();
      if (!email.includes('@') || !isWmsuEmail(email)) {
        setErr('Use your @wmsu.edu.ph email address.');
        return false;
      }
      if (f.role === 'student') {
        const chosenCourse = f.course === '__other__' ? f.customCourse.trim() : f.course.trim();
        if (!f.studentId.trim() || !f.college.trim() || !chosenCourse) {
          setErr('Enter your student ID, college, and course.');
          return false;
        }
      } else if (f.role === 'staff' && !f.college.trim()) {
        setErr('Select your college or university office.');
        return false;
      }
      return true;
    }
    if (currentStep === 3) {
      if (f.password.length < 6) {
        setErr('Use a password of at least 6 characters.');
        return false;
      }
      if (f.password !== f.confirmPassword) {
        setErr('Passwords do not match.');
        return false;
      }
      return true;
    }
    if (currentStep === 4) {
      if (!/^\d{6}$/.test(f.otp)) {
        setErr('Enter the 6-digit verification code sent to your email.');
        return false;
      }
      return true;
    }
    return true;
  };

  const sendSignupOtp = async () => {
    setErr('');
    setNotice('');
    const email = f.email.trim().toLowerCase();
    setBusy(true);
    try {
      const res = await authApi.requestSignupOtp({
        email,
        role: f.role,
        student_id: f.role === 'student' ? f.studentId.trim() : undefined,
      });
      setCooldown(res.cooldownSeconds || 60);
      setNotice(`We sent a 6-digit code to ${email}.`);
      setStep(4);
    } catch (error) {
      setErr(errorMessage(error, 'Could not send verification code. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const sendResetOtp = async () => {
    setErr('');
    setNotice('');
    const email = f.email.trim().toLowerCase();
    if (!email.includes('@') || !isWmsuEmail(email)) {
      setErr('Use your @wmsu.edu.ph email address.');
      return;
    }
    setBusy(true);
    try {
      const res = await authApi.requestResetOtp(email);
      setCooldown(res.cooldownSeconds || 60);
      setNotice(res.message || `If an account exists for ${email}, a reset code has been sent.`);
      setResetStep(2);
    } catch (error) {
      setErr(errorMessage(error, 'Could not send reset code. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const nextStep = () => {
    setErr('');
    if (!validateStep(step)) return;
    if (step === 3) {
      sendSignupOtp();
      return;
    }
    setStep((s) => Math.min(4, s + 1));
  };

  const prevStep = () => {
    setErr('');
    setNotice('');
    setStep((s) => Math.max(1, s - 1));
  };

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    const email = f.email.trim().toLowerCase();

    if (mode === 'in') {
      if (!email || !f.password) return setErr('Enter your email and password.');
      setBusy(true);
      try {
        const { token, user } = await authApi.login(email, f.password);
        return onSignedIn(token, user);
      } catch (error) {
        return setErr(errorMessage(error, 'Could not sign in. Please try again.'));
      } finally {
        setBusy(false);
      }
    }

    if (mode === 'forgot') {
      if (resetStep === 1) {
        await sendResetOtp();
        return;
      }
      if (!/^\d{6}$/.test(f.otp)) return setErr('Enter the 6-digit reset code.');
      if (f.password.length < 6) return setErr('Use a password of at least 6 characters.');
      if (f.password !== f.confirmPassword) return setErr('Passwords do not match.');

      setBusy(true);
      try {
        const res = await authApi.resetPassword(email, f.otp, f.password);
        setMode('in');
        setResetStep(1);
        setCooldown(0);
        setF((prev) => ({ ...prev, password: '', confirmPassword: '', otp: '' }));
        setNotice(res.message || 'Password updated. You can now sign in.');
      } catch (error) {
        setErr(errorMessage(error, 'Could not reset your password. Please try again.'));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (step < 4) {
      nextStep();
      return;
    }

    if (!validateStep(4)) return;

    const lastName = f.lastName.trim();
    const firstName = f.firstName.trim();
    const middleName = f.middleName.trim();
    const studentId = f.studentId.trim();
    const course = f.course === '__other__' ? f.customCourse.trim() : f.course.trim();
    const college = f.college.trim();

    setBusy(true);
    try {
      const body = {
        full_name: [lastName, firstName, middleName].filter(Boolean).join(' '),
        email,
        password: f.password,
        role: f.role,
        college,
        otp: f.otp,
      };
      if (f.role === 'student') {
        body.student_id = studentId;
        body.course = course;
      } else {
        if (f.dept.trim()) body.dept = f.dept.trim();
        if (f.title.trim()) body.title = f.title.trim();
      }
      const { token, user } = await authApi.register(body);
      onSignedIn(token, user);
    } catch (error) {
      setErr(errorMessage(error, 'Could not create the account. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const titleText = mode === 'in'
    ? 'Sign in'
    : mode === 'up'
      ? 'Create an account'
      : 'Reset your password';

  return (
    <div className={`login-page${mode !== 'in' ? ' login-page--register' : ''}`}>
      <button type="button" className="button" onClick={onBack}>Back to home</button>
      <h1>WMSU <span style={{ color: 'var(--color-primary)' }}>Appointment</span></h1>
      <p className="text-muted">Book time with faculty, offices and campus services.</p>
      <form className={`card auth-form${mode !== 'in' ? ' auth-form--register' : ''}`} style={{ marginTop: 18 }} onSubmit={submit}>
        <h2>{titleText}</h2>

        {mode === 'up' && (
          <>
            <div className="auth-stepper">
              <div className="auth-stepper-top">
                <span className="auth-step-count">Step {step} of {SIGNUP_STEPS.length}</span>
                <span className="auth-step-label">{SIGNUP_STEPS[step - 1]}</span>
              </div>
              <div className="auth-step-track" aria-hidden="true">
                {SIGNUP_STEPS.map((label, idx) => (
                  <div
                    key={label}
                    className={`auth-step-segment${idx + 1 <= step ? ' is-active' : ''}`}
                  />
                ))}
              </div>
            </div>

            {step === 1 && (
              <div key="step-1" className="auth-step-panel">
                <Field l="I am a">
                  <div className="auth-role-cards">
                    <button
                      type="button"
                      className={`auth-role-card${f.role === 'student' ? ' is-active' : ''}`}
                      onClick={() => setF({ ...f, role: 'student' })}
                    >
                      <strong>Student</strong>
                      <span>Book advising &amp; office visits</span>
                    </button>
                    <button
                      type="button"
                      className={`auth-role-card${f.role === 'staff' ? ' is-active' : ''}`}
                      onClick={() => setF({ ...f, role: 'staff' })}
                    >
                      <strong>Faculty / staff</strong>
                      <span>Manage schedule &amp; appointments</span>
                    </button>
                  </div>
                </Field>
                <div className="auth-name-grid">
                  <Field l="Last name"><input value={f.lastName} onChange={set('lastName')} /></Field>
                  <Field l="First name"><input value={f.firstName} onChange={set('firstName')} /></Field>
                  <Field l="Middle name (optional)"><input value={f.middleName} onChange={set('middleName')} /></Field>
                </div>
              </div>
            )}

            {step === 2 && (
              <div key="step-2" className="auth-step-panel">
                <Field l="WMSU Email">
                  <input type="email" placeholder="you@wmsu.edu.ph" value={f.email} onChange={set('email')} />
                </Field>
                {f.role === 'student' ? (
                  <>
                    <div className="auth-student-grid">
                      <Field l="Student ID"><input placeholder="e.g. 2023-01234" value={f.studentId} onChange={set('studentId')} /></Field>
                      <Field l="College">
                        <select
                          value={f.college}
                          onChange={(e) => setF({ ...f, college: e.target.value, course: '', customCourse: '' })}
                        >
                          <option value="">Select your college</option>
                          {WMSU_COLLEGES.map((c) => (
                            <option key={c.name} value={c.name}>{c.code} — {c.name}</option>
                          ))}
                        </select>
                      </Field>
                    </div>
                    <Field l="Course / Program">
                      <select
                        value={f.course}
                        disabled={!f.college}
                        onChange={(e) => setF({ ...f, course: e.target.value, customCourse: '' })}
                      >
                        <option value="">{f.college ? 'Select your course' : 'Select your college first'}</option>
                        {coursesForCollege(f.college).map((program) => (
                          <option key={program} value={program}>{program}</option>
                        ))}
                        {f.college && <option value="__other__">Other / Not listed</option>}
                      </select>
                    </Field>
                    {f.course === '__other__' && (
                      <Field l="Specify your course">
                        <input placeholder="Enter your exact course name" value={f.customCourse} onChange={set('customCourse')} />
                      </Field>
                    )}
                  </>
                ) : (
                  <>
                    <Field l="College or University Office">
                      <select value={f.college} onChange={set('college')}>
                        <option value="">Select your college or office</option>
                        <optgroup label="Academic Colleges">
                          {WMSU_COLLEGES.map((c) => (
                            <option key={c.name} value={c.name}>{c.code} — {c.name}</option>
                          ))}
                        </optgroup>
                        <optgroup label="University Offices">
                          {WMSU_OFFICES.map((o) => (
                            <option key={o} value={o}>{o}</option>
                          ))}
                        </optgroup>
                      </select>
                    </Field>
                    <div className="auth-student-grid">
                      <Field l="Department / Unit (optional)">
                        <input placeholder="e.g. Dept. of Computer Science" value={f.dept} onChange={set('dept')} />
                      </Field>
                      <Field l="Academic Title / Position (optional)">
                        <input placeholder="e.g. Associate Professor" value={f.title} onChange={set('title')} />
                      </Field>
                    </div>
                  </>
                )}
              </div>
            )}

            {step === 3 && (
              <div key="step-3" className="auth-step-panel">
                <div className="auth-password-grid">
                  <Field l="Password">
                    <div className="password-field">
                      <input type={showPassword ? 'text' : 'password'} value={f.password} onChange={set('password')} />
                      <button type="button" className="password-toggle" onClick={() => setShowPassword(!showPassword)}>
                        {showPassword ? 'Hide' : 'Show'}
                      </button>
                    </div>
                  </Field>
                  <Field l="Confirm password">
                    <div className="password-field">
                      <input type={showPassword ? 'text' : 'password'} value={f.confirmPassword} onChange={set('confirmPassword')} />
                      <button type="button" className="password-toggle" onClick={() => setShowPassword(!showPassword)}>
                        {showPassword ? 'Hide' : 'Show'}
                      </button>
                    </div>
                  </Field>
                </div>
              </div>
            )}

            {step === 4 && (
              <div key="step-4" className="auth-step-panel">
                <Field l="6-digit verification code">
                  <input
                    className="auth-otp-input"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="000000"
                    value={f.otp}
                    onChange={setOtp}
                  />
                </Field>
                <div className="auth-otp-meta">
                  <span className="text-muted text-small">Sent to <b>{f.email.trim().toLowerCase()}</b></span>
                  <button
                    type="button"
                    className="auth-link-btn"
                    disabled={busy || cooldown > 0}
                    onClick={sendSignupOtp}
                  >
                    {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {mode === 'forgot' && (
          <>
            <div className="auth-stepper">
              <div className="auth-stepper-top">
                <span className="auth-step-count">Step {resetStep} of {FORGOT_STEPS.length}</span>
                <span className="auth-step-label">{FORGOT_STEPS[resetStep - 1]}</span>
              </div>
              <div className="auth-step-track auth-step-track--two" aria-hidden="true">
                {FORGOT_STEPS.map((label, idx) => (
                  <div
                    key={label}
                    className={`auth-step-segment${idx + 1 <= resetStep ? ' is-active' : ''}`}
                  />
                ))}
              </div>
            </div>

            {resetStep === 1 && (
              <div key="forgot-1" className="auth-step-panel">
                <Field l="WMSU Email">
                  <input type="email" placeholder="you@wmsu.edu.ph" value={f.email} onChange={set('email')} />
                </Field>
              </div>
            )}

            {resetStep === 2 && (
              <div key="forgot-2" className="auth-step-panel">
                <Field l="6-digit reset code">
                  <input
                    className="auth-otp-input"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="000000"
                    value={f.otp}
                    onChange={setOtp}
                  />
                </Field>
                <div className="auth-otp-meta">
                  <span className="text-muted text-small">Sent to <b>{f.email.trim().toLowerCase()}</b></span>
                  <button
                    type="button"
                    className="auth-link-btn"
                    disabled={busy || cooldown > 0}
                    onClick={sendResetOtp}
                  >
                    {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
                  </button>
                </div>
                <div className="auth-password-grid">
                  <Field l="New password">
                    <div className="password-field">
                      <input type={showPassword ? 'text' : 'password'} value={f.password} onChange={set('password')} />
                      <button type="button" className="password-toggle" onClick={() => setShowPassword(!showPassword)}>
                        {showPassword ? 'Hide' : 'Show'}
                      </button>
                    </div>
                  </Field>
                  <Field l="Confirm new password">
                    <div className="password-field">
                      <input type={showPassword ? 'text' : 'password'} value={f.confirmPassword} onChange={set('confirmPassword')} />
                      <button type="button" className="password-toggle" onClick={() => setShowPassword(!showPassword)}>
                        {showPassword ? 'Hide' : 'Show'}
                      </button>
                    </div>
                  </Field>
                </div>
              </div>
            )}
          </>
        )}

        {mode === 'in' && (
          <>
            <Field l="Email"><input type="email" value={f.email} onChange={set('email')} /></Field>
            <Field l="Password">
              <div className="password-field">
                <input type={showPassword ? 'text' : 'password'} value={f.password} onChange={set('password')} />
                <button type="button" className="password-toggle" onClick={() => setShowPassword(!showPassword)}>
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </Field>
            <div className="auth-forgot-row">
              <button type="button" className="auth-link-btn" onClick={() => switchMode('forgot')}>
                Forgot password?
              </button>
            </div>
          </>
        )}

        {notice && <div className="auth-success-text">{notice}</div>}
        {err && <div className="error-text">{err}</div>}

        <div className="form-row" style={{ marginTop: 14 }}>
          {mode === 'up' && step > 1 && (
            <button type="button" className="button" onClick={prevStep} disabled={busy}>Back</button>
          )}
          {mode === 'forgot' && resetStep === 2 && (
            <button
              type="button"
              className="button"
              onClick={() => { setResetStep(1); setErr(''); setNotice(''); }}
              disabled={busy}
            >
              Back
            </button>
          )}
          <button className="button button-primary" type="submit" disabled={busy}>
            {busy
              ? 'Please wait…'
              : mode === 'in'
                ? 'Sign in'
                : mode === 'forgot'
                  ? (resetStep === 1 ? 'Send reset code' : 'Reset password')
                  : step < 3
                    ? 'Next'
                    : step === 3
                      ? 'Send verification code'
                      : 'Verify & create account'}
          </button>
          <button
            type="button"
            className="button"
            onClick={() => switchMode(mode === 'in' ? 'up' : 'in')}
            disabled={busy}
          >
            {mode === 'in' ? 'Need an account?' : 'Back to sign in'}
          </button>
        </div>
      </form>
      <div className="card text-small text-muted">
        <b style={{ color: 'var(--color-text)' }}>Demo accounts</b><br />
        marksantos@wmsu.edu.ph / student123<br />reyes@wmsu.edu.ph / staff123<br />
        admin@wmsu.edu.ph / admin123<br />
        <span>Created by <code>npm run seed-demo</code> in the server folder.</span>
      </div>
    </div>
  );
}
