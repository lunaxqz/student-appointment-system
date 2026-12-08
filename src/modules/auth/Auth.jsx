import { useState } from 'react';
import { Field } from '../../components/ui.jsx';
import { authApi } from '../../lib/endpoints.js';
import { errorMessage } from '../../lib/api.js';
import './Auth.css';

const SIGNUP_STEPS = ['About you', 'Contact & info', 'Security'];

// Sign-in and sign-up both go to the server (PostgreSQL). Passwords are hashed there; the browser never stores them.
export default function Auth({ onSignedIn, onBack, initialMode = 'in' }) {
  const [mode, setMode] = useState(initialMode);
  const [step, setStep] = useState(1);
  const [f, setF] = useState({ lastName: '', firstName: '', middleName: '', email: '', studentId: '', course: '', password: '', confirmPassword: '', role: 'student' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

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
      if (!email.includes('@')) {
        setErr('Enter a valid email address.');
        return false;
      }
      if (f.role === 'student' && (!f.studentId.trim() || !f.course.trim())) {
        setErr('Enter your student ID and course.');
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
    return true;
  };

  const nextStep = () => {
    setErr('');
    if (!validateStep(step)) return;
    setStep((s) => Math.min(3, s + 1));
  };

  const prevStep = () => {
    setErr('');
    setStep((s) => Math.max(1, s - 1));
  };

  const submit = async (e) => {
    e.preventDefault(); setErr('');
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

    if (step < 3) {
      nextStep();
      return;
    }

    if (!validateStep(3)) return;

    const lastName = f.lastName.trim();
    const firstName = f.firstName.trim();
    const middleName = f.middleName.trim();
    const studentId = f.studentId.trim();
    const course = f.course.trim();

    setBusy(true);
    try {
      const body = { full_name: [lastName, firstName, middleName].filter(Boolean).join(' '), email, password: f.password, role: f.role };
      if (f.role === 'student') { body.student_id = studentId; body.course = course; }
      const { token, user } = await authApi.register(body);
      onSignedIn(token, user);
    } catch (error) {
      setErr(errorMessage(error, 'Could not create the account. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`login-page${mode === 'up' ? ' login-page--register' : ''}`}>
      <button type="button" className="button" onClick={onBack}>Back to home</button>
      <h1>WMSU <span style={{ color: 'var(--color-primary)' }}>Appointment</span></h1>
      <p className="text-muted">Book time with faculty, offices and campus services.</p>
      <form className={`card auth-form${mode === 'up' ? ' auth-form--register' : ''}`} style={{ marginTop: 18 }} onSubmit={submit}>
        <h2>{mode === 'in' ? 'Sign in' : 'Create an account'}</h2>
        {mode === 'up' && (
          <>
            <div className="auth-stepper">
              <div className="auth-stepper-top">
                <span className="auth-step-count">Step {step} of 3</span>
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
                <Field l="Email"><input type="email" value={f.email} onChange={set('email')} /></Field>
                {f.role === 'student' && (
                  <div className="auth-student-grid">
                    <Field l="Student ID"><input placeholder="e.g. 2023-01234" value={f.studentId} onChange={set('studentId')} /></Field>
                    <Field l="Course"><input placeholder="e.g. BS Computer Science" value={f.course} onChange={set('course')} /></Field>
                  </div>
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
          </>
        )}
        {err && <div className="error-text">{err}</div>}
        <div className="form-row" style={{ marginTop: 14 }}>
          {mode === 'up' && step > 1 && (
            <button type="button" className="button" onClick={prevStep} disabled={busy}>Back</button>
          )}
          <button className="button button-primary" type="submit" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'in' ? 'Sign in' : step < 3 ? 'Next' : 'Create account'}
          </button>
          <button type="button" className="button" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setStep(1); setErr(''); }}>
            {mode === 'in' ? 'Need an account?' : 'Have an account?'}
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
