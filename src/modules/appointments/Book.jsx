import { useState } from 'react';
import { useApp } from '../../context.jsx';
import Icon from '../../components/Icons.jsx';
import Avatar from '../../components/Avatar.jsx';
import StatusPill from '../../components/StatusPill.jsx';
import LoadState from '../../components/LoadState.jsx';
import ConfirmModal from '../../components/ConfirmModal.jsx';
import Calendar from './Calendar.jsx';
import useLoad from '../../lib/useLoad.js';
import { appointmentApi, catalogApi } from '../../lib/endpoints.js';
import { errorMessage } from '../../lib/api.js';
import { f12 } from '../../lib/utils.js';
import { collegeCode, formatOrigin } from '../../lib/wmsuCatalog.js';
import { DURATIONS, ONLINE_PLATFORMS, addMinutes, durationLabel, formatVenue, timeRange } from '../../lib/meetingFormat.js';
import { dayLabel, longDate } from './logic.js';

const STEPS = ['Select service', 'Select faculty', 'Date & time', 'Confirm details'];
const SLOT_DAYS = 60; // how far ahead the server offers times

// Load the services and faculty first, so the wizard can start on the right step when arriving from Find Faculty.
export default function Book({ pre }) {
  const { me } = useApp();
  const isStaff = me?.role === 'staff';
  const { data, loading, error, reload } = useLoad(
    (signal) => Promise.all([
      catalogApi.services(signal),
      catalogApi.faculty({}, signal),
      isStaff ? catalogApi.students({}, signal) : Promise.resolve([]),
    ]),
    [isStaff]
  );
  if (!data) return <div className="card"><LoadState loading={loading} error={error} onRetry={reload} loadingText="Loading…" /></div>;
  const faculty = isStaff ? data[1].filter((f) => f.id !== me.id) : data[1];
  return <BookingWizard pre={pre} services={data[0]} faculty={faculty} students={data[2]} />;
}

function BookingWizard({ pre, services, faculty, students }) {
  const { me, toast, go } = useApp();
  const isStaff = me?.role === 'staff';

  // Coming from "Book now" or Faculty Profile Modal on Find Faculty:
  // `pre` can be a plain staffId or { staffId, serviceId?, date?, time? }.
  const preObj = pre && typeof pre === 'object' ? pre : (pre ? { staffId: pre } : null);
  const preStaff = preObj?.staffId ? faculty.find((f) => f.id === preObj.staffId) : null;
  const preService = preObj?.serviceId && preStaff?.service_ids.includes(preObj.serviceId)
    ? preObj.serviceId
    : (preStaff?.service_ids[0] || '');
  const preDate = preService && preObj?.date ? preObj.date : '';
  const preTime = preDate && preObj?.time ? preObj.time : '';
  const initialStep = preService ? (preDate && preTime ? 4 : 3) : 1;

  const [step, setStep] = useState(initialStep);
  const [bookingFor, setBookingFor] = useState('self'); // 'self' | 'student' (staff only)
  const [studentId, setStudentId] = useState('');
  const [studentQuery, setStudentQuery] = useState('');
  const [serviceId, setServiceId] = useState(preService || '');
  const [staffId, setStaffId] = useState(preService ? preStaff.id : '');
  const [collegeFilter, setCollegeFilter] = useState('');
  const [date, setDate] = useState(preDate);
  const [time, setTime] = useState(preTime);
  const [duration, setDuration] = useState(30);
  const [meetingMode, setMeetingMode] = useState('in_person'); // 'in_person' | 'online'
  const [meetingPlatform, setMeetingPlatform] = useState('Google Meet');
  const [customPlatform, setCustomPlatform] = useState('');
  const [meetingLocation, setMeetingLocation] = useState('');
  const [reason, setReason] = useState('');
  const [booked, setBooked] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const facultyFor = (sid) => faculty.filter((f) => f.service_ids.includes(sid));
  const selectedStaff = faculty.find((f) => f.id === staffId);
  const selectedStudent = students.find((s) => s.id === Number(studentId));
  const staffName = selectedStaff?.name || '';
  const staffOrigin = selectedStaff ? formatOrigin(selectedStaff.college, selectedStaff.dept) : '';
  const serviceName = services.find((x) => x.id === serviceId)?.name || '';
  const attendeeLabel = isStaff
    ? (bookingFor === 'student' && selectedStudent ? `${selectedStudent.name} (Student)` : `${me.name} (Myself)`)
    : '';

  const resolvedPlatform = meetingMode === 'online'
    ? (meetingPlatform === 'Other' ? customPlatform.trim() : meetingPlatform)
    : '';
  const resolvedLocation = meetingLocation.trim() || (meetingMode === 'in_person' ? staffOrigin : '');
  const venueSummary = formatVenue({
    meeting_mode: meetingMode,
    meeting_platform: resolvedPlatform,
    meeting_location: resolvedLocation,
  });

  // Open times come from the server (it knows what is already booked). Loaded once the faculty member is chosen.
  const slotData = useLoad((signal) => (staffId && serviceId ? catalogApi.slots(staffId, serviceId, SLOT_DAYS, signal) : Promise.resolve([])), [staffId, serviceId]);
  const slotDays = slotData.data || [];
  const slotsOn = (d) => slotDays.find((x) => x.date === d)?.slots || [];

  const slotFitsDuration = (daySlots, slotTime, dur) => {
    const first = daySlots.find((s) => s.time === slotTime);
    if (!first || first.busy) return false;
    if (dur < 60) return true;
    const next = daySlots.find((s) => s.time === addMinutes(slotTime, 30));
    return Boolean(next && !next.busy);
  };

  const pickService = (id) => { if (id !== serviceId) { setServiceId(id); setStaffId(''); setCollegeFilter(''); setDate(''); setTime(''); } };
  const pickStaff = (id) => { if (id !== staffId) { setStaffId(id); setDate(''); setTime(''); } };
  const pickDate = (d) => { setDate(d); setTime(''); };
  const pickDuration = (dur) => {
    setDuration(dur);
    if (date && time && !slotFitsDuration(slotsOn(date), time, dur)) {
      setTime('');
    }
  };

  const submit = async () => {
    setSubmitting(true);
    try {
      setBooked(await appointmentApi.book({
        staff_id: staffId,
        service_id: serviceId,
        ...(isStaff && bookingFor === 'student' && studentId ? { student_id: Number(studentId) } : {}),
        date,
        time,
        duration_minutes: duration,
        meeting_mode: meetingMode,
        meeting_platform: resolvedPlatform,
        meeting_location: resolvedLocation,
        reason: reason.trim(),
      }));
      setConfirmOpen(false);
    } catch (err) {
      toast(errorMessage(err, 'Could not submit the request.'));
      setConfirmOpen(false);
      setTime(''); setStep(3); slotData.reload(); // the slot may have just been taken: show fresh times
    } finally {
      setSubmitting(false);
    }
  };

  const startOver = () => {
    setStep(1); setServiceId(''); setStaffId(''); setDate(''); setTime('');
    setDuration(30); setMeetingMode('in_person'); setMeetingPlatform('Google Meet');
    setCustomPlatform(''); setMeetingLocation(''); setReason(''); setBooked(null);
  };

  // ---------- Success screen ----------
  if (booked) {
    return (
      <div className="success-card card">
        <div className="success-icon"><Icon name="calendarCheck" size={38} /></div>
        <div className="success-eyebrow">REQUEST SUBMITTED</div>
        <h2>Your appointment request is on its way</h2>
        <p className="text-muted">{staffName} will review your request. We’ll let you know as soon as the status changes.</p>
        <div className="success-summary">
          <div><div className="text-muted text-small">Reference</div><b>{booked.reference}</b></div>
          <div><div className="text-muted text-small">Date & time</div><b>{longDate(date)} · {timeRange(time, duration)}</b></div>
          <div><div className="text-muted text-small">Duration</div><b>{durationLabel(duration)}</b></div>
          <div><div className="text-muted text-small">Venue</div><b>{venueSummary}</b></div>
          <div><div className="text-muted text-small">Status</div><StatusPill status="pending" /></div>
        </div>
        <div className="success-actions">
          <button className="button button-primary" onClick={() => go(isStaff ? 'requests' : 'mine')}>
            {isStaff ? 'View appointments' : 'View my appointments'}
          </button>
          <button className="button" onClick={startOver}>Book another</button>
        </div>
      </div>
    );
  }

  // ---------- Step content ----------
  const recipientReady = !isStaff || bookingFor === 'self' || Boolean(studentId);
  const canContinue = (step === 1 && serviceId && recipientReady) || (step === 2 && staffId) || (step === 3 && date && time) || step === 4;
  const open = date ? slotsOn(date) : [];
  const stripDays = slotDays.slice(0, 5).map((d) => d.date);

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Book an Appointment</h1>
          <p className="page-subtitle">Complete the steps below to submit an appointment request.</p>
        </div>
      </div>

      <div className="stepper card">
        {STEPS.map((label, i) => {
          const n = i + 1;
          const state = n < step ? 'done' : n === step ? 'current' : '';
          return (
            <div className="stepper-item" key={label}>
              <div className={'step ' + state}>
                <span className="step-circle">{n < step ? <Icon name="check" size={16} /> : n}</span>
                <span className="step-label"><small>Step {n}</small>{label}</span>
              </div>
              {n < STEPS.length && <span className="step-line" />}
            </div>
          );
        })}
      </div>

      <div className="card wizard-panel">
        {step === 1 && (
          <>
            {isStaff && (
              <div className="staff-booking-target">
                <h2>Who is this appointment for?</h2>
                <p className="text-muted">Book a consultation for yourself with another professor or college, or schedule on behalf of a student.</p>
                <div className="venue-mode-grid" style={{ marginBottom: 14 }}>
                  <button
                    type="button"
                    className={'venue-mode-card' + (bookingFor === 'self' ? ' active' : '')}
                    onClick={() => { setBookingFor('self'); setStudentId(''); }}
                  >
                    <b>Myself (with another professor / college)</b>
                    <span className="text-muted text-small">Peer consultation or inter-college meeting</span>
                  </button>
                  <button
                    type="button"
                    className={'venue-mode-card' + (bookingFor === 'student' ? ' active' : '')}
                    onClick={() => setBookingFor('student')}
                  >
                    <b>On behalf of a student</b>
                    <span className="text-muted text-small">Walk-in booking or advising referral</span>
                  </button>
                </div>

                {bookingFor === 'student' && (() => {
                  const q = studentQuery.trim().toLowerCase();
                  const matchingStudents = students.filter((s) =>
                    !q || [s.name, s.email, s.student_id, s.college, s.course].join(' ').toLowerCase().includes(q)
                  );
                  return (
                    <div className="student-picker-box">
                      <label style={{ marginTop: 0 }}>Select student <span style={{ color: 'var(--color-primary)' }}>*</span></label>
                      <input
                        placeholder="Search by student name, ID, college, or course…"
                        value={studentQuery}
                        onChange={(e) => setStudentQuery(e.target.value)}
                      />
                      <select
                        value={studentId}
                        onChange={(e) => setStudentId(e.target.value)}
                        style={{ marginTop: 8 }}
                      >
                        <option value="">Choose a student ({matchingStudents.length} found)</option>
                        {matchingStudents.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}{s.student_id ? ` · ${s.student_id}` : ''}{s.course ? ` — ${s.course}` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })()}
              </div>
            )}

            <h2>What can we help you with?</h2>
            <p className="text-muted">Choose the service that best matches your needs.</p>
            <div className="choice-grid">
              {services.map((s) => {
                const total = facultyFor(s.id).length;
                return (
                  <button key={s.id} disabled={!total} className={'choice' + (serviceId === s.id ? ' selected' : '')} onClick={() => pickService(s.id)}>
                    <span className="choice-icon"><Icon name="calendar" /></span>
                    <span className="choice-main">
                      <b>{s.name}</b>
                      <span className="text-muted text-small">Meet with an adviser for focused guidance and support.</span>
                      <span className="choice-meta">{total} faculty available</span>
                    </span>
                    <span className="radio">{serviceId === s.id && <Icon name="check" size={14} />}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {step === 2 && (() => {
          const allMatching = facultyFor(serviceId);
          const colleges = [...new Set(allMatching.map((u) => u.college).filter(Boolean))].sort();
          const filteredFaculty = collegeFilter ? allMatching.filter((u) => u.college === collegeFilter) : allMatching;
          return (
            <>
              <h2>Choose a faculty member</h2>
              <p className="text-muted">These faculty members offer {serviceName}.</p>
              {colleges.length > 1 && (
                <div className="form-row" style={{ marginBottom: 14 }}>
                  <select value={collegeFilter} onChange={(e) => setCollegeFilter(e.target.value)}>
                    <option value="">All colleges & offices ({allMatching.length})</option>
                    {colleges.map((c) => {
                      const code = collegeCode(c);
                      return <option key={c} value={c}>{code ? `${code} — ` : ''}{c}</option>;
                    })}
                  </select>
                </div>
              )}
              <div className="choice-list">
                {filteredFaculty.map((u) => {
                  const next = u.next_open;
                  const code = collegeCode(u.college);
                  const origin = formatOrigin(u.college, u.dept);
                  return (
                    <button key={u.id} className={'choice' + (staffId === u.id ? ' selected' : '')} onClick={() => pickStaff(u.id)}>
                      <Avatar name={u.name} />
                      <span className="choice-main">
                        <b>{u.name}</b>
                        <span className="text-muted text-small">{u.title || 'Faculty'}</span>
                        {origin && (
                          <span className="college-badge" style={{ marginTop: 4 }}>
                            {code ? `${code} · ` : ''}{origin}
                          </span>
                        )}
                        <span className="choice-meta"><Icon name="clock" size={14} /> Next: {next ? dayLabel(next.date) + ', ' + f12(next.time) : 'no open slots'}</span>
                      </span>
                      <span className="radio">{staffId === u.id && <Icon name="check" size={14} />}</span>
                    </button>
                  );
                })}
              </div>
            </>
          );
        })()}

        {step === 3 && (
          <>
            <h2>Select a date and time</h2>
            <p className="text-muted">Available times for {staffName}.</p>

            <div className="duration-picker">
              <label style={{ marginTop: 0 }}>Meeting duration</label>
              <div className="chip-list">
                {DURATIONS.map((d) => (
                  <button
                    key={d.value}
                    type="button"
                    className={'chip' + (duration === d.value ? ' active' : '')}
                    onClick={() => pickDuration(d.value)}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="date-strip">
              {stripDays.map((d) => {
                const daySlots = slotsOn(d);
                const openCount = daySlots.filter((s) => slotFitsDuration(daySlots, s.time, duration)).length;
                const parsed = new Date(d + 'T00:00');
                return (
                  <button key={d} disabled={!openCount} className={'date-tile' + (date === d ? ' selected' : '')} onClick={() => pickDate(d)}>
                    <small>{parsed.toLocaleDateString(undefined, { weekday: 'short' })}</small>
                    <b>{String(parsed.getDate()).padStart(2, '0')}</b>
                    <small>{openCount ? openCount + ' slots' : 'Full'}</small>
                  </button>
                );
              })}
            </div>
            {slotData.loading && <p className="text-muted text-small">Loading available times…</p>}
            {slotData.error && <p className="error-text">{slotData.error} <button className="link-button" onClick={slotData.reload}>Try again</button></p>}
            {!slotData.loading && !slotData.error && !stripDays.length && <p className="error-text">This person has not published any availability yet.</p>}

            <label>Or pick another date</label>
            <Calendar selected={date} onSelect={pickDate} days={SLOT_DAYS} />

            {date && (
              <>
                <h3 className="times-heading">Available times <span className="text-muted">{longDate(date)} · {durationLabel(duration)}</span></h3>
                <div className="time-grid">
                  {open.map((s) => {
                    const available = slotFitsDuration(open, s.time, duration);
                    return (
                      <button
                        key={s.time}
                        disabled={!available}
                        className={'time-slot' + (time === s.time ? ' selected' : '')}
                        onClick={() => setTime(s.time)}
                      >
                        {f12(s.time)}
                      </button>
                    );
                  })}
                </div>
                {!slotData.loading && open.every((s) => !slotFitsDuration(open, s.time, duration)) && (
                  <p className="text-muted text-small">
                    {duration === 60
                      ? 'No consecutive 1-hour slots open on this day. Try 30 minutes or another date.'
                      : 'No open times on this day. Try another date.'}
                  </p>
                )}
                <div className="legend"><span>Available</span><span className="selected">Selected</span><span className="unavailable">Unavailable</span></div>
              </>
            )}
          </>
        )}

        {step === 4 && (
          <>
            <h2>Review your request</h2>
            <p className="text-muted">Set the meeting duration and venue/platform, then confirm before submitting.</p>
            <div className="review-layout">
              <div className="review-card">
                {isStaff && (
                  <div className="review-row">
                    <span className="choice-icon"><Icon name="users" /></span>
                    <div>
                      <div className="text-muted text-small">Appointment for</div>
                      <b>{attendeeLabel}</b>
                      {bookingFor === 'student' && selectedStudent?.course && (
                        <div className="text-muted text-small">{selectedStudent.course}</div>
                      )}
                    </div>
                  </div>
                )}
                <div className="review-row"><span className="choice-icon"><Icon name="book" /></span><div><div className="text-muted text-small">Service</div><b>{serviceName}</b></div></div>
                <div className="review-row">
                  <span className="choice-icon"><Icon name="userPlus" /></span>
                  <div>
                    <div className="text-muted text-small">Faculty member</div>
                    <b>{staffName}</b>
                    {staffOrigin && <div className="text-muted text-small">{staffOrigin}</div>}
                  </div>
                </div>
                <div className="review-row">
                  <span className="choice-icon"><Icon name="calendar" /></span>
                  <div>
                    <div className="text-muted text-small">Date & time</div>
                    <b>{longDate(date)} · {timeRange(time, duration)}</b>
                  </div>
                </div>
                <div className="review-row">
                  <span className="choice-icon"><Icon name="clock" /></span>
                  <div>
                    <div className="text-muted text-small">Duration</div>
                    <b>{durationLabel(duration)}</b>
                  </div>
                </div>
                <div className="review-row">
                  <span className="choice-icon"><Icon name="sparkle" /></span>
                  <div>
                    <div className="text-muted text-small">Venue / Platform</div>
                    <b>{venueSummary}</b>
                  </div>
                </div>
              </div>

              <div>
                <label style={{ marginTop: 0 }}>Duration</label>
                <div className="chip-list" style={{ marginBottom: 14 }}>
                  {DURATIONS.map((d) => {
                    const fits = !date || !time || slotFitsDuration(slotsOn(date), time, d.value);
                    return (
                      <button
                        key={d.value}
                        type="button"
                        disabled={!fits}
                        className={'chip' + (duration === d.value ? ' active' : '')}
                        onClick={() => setDuration(d.value)}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>

                <label style={{ marginTop: 0 }}>Venue / Meeting mode</label>
                <div className="venue-mode-grid">
                  <button
                    type="button"
                    className={'venue-mode-card' + (meetingMode === 'in_person' ? ' active' : '')}
                    onClick={() => setMeetingMode('in_person')}
                  >
                    <b>In-Person</b>
                    <span className="text-muted text-small">Meet on campus / faculty office</span>
                  </button>
                  <button
                    type="button"
                    className={'venue-mode-card' + (meetingMode === 'online' ? ' active' : '')}
                    onClick={() => setMeetingMode('online')}
                  >
                    <b>Online</b>
                    <span className="text-muted text-small">Google Meet, Zoom, Teams, etc.</span>
                  </button>
                </div>

                {meetingMode === 'in_person' ? (
                  <>
                    <label>Office / Room <span className="text-muted">(optional)</span></label>
                    <input
                      maxLength={200}
                      placeholder={staffOrigin || 'e.g. CCS Faculty Room, 2nd Floor'}
                      value={meetingLocation}
                      onChange={(e) => setMeetingLocation(e.target.value)}
                    />
                  </>
                ) : (
                  <>
                    <label>Platform <span style={{ color: 'var(--color-primary)' }}>*</span></label>
                    <select value={meetingPlatform} onChange={(e) => setMeetingPlatform(e.target.value)}>
                      {ONLINE_PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
                    </select>
                    {meetingPlatform === 'Other' && (
                      <>
                        <label>Specify platform <span style={{ color: 'var(--color-primary)' }}>*</span></label>
                        <input
                          maxLength={100}
                          placeholder="e.g. Jitsi Meet, Viber, etc."
                          value={customPlatform}
                          onChange={(e) => setCustomPlatform(e.target.value)}
                        />
                      </>
                    )}
                    <label>Meeting link or note <span className="text-muted">(optional)</span></label>
                    <input
                      maxLength={200}
                      placeholder="Paste link or note (e.g. Faculty will send Meet link)"
                      value={meetingLocation}
                      onChange={(e) => setMeetingLocation(e.target.value)}
                    />
                  </>
                )}

                <label>Reason for appointment <span className="text-muted">(optional)</span></label>
                <textarea rows="4" placeholder="Share a short note to help your faculty member prepare…" value={reason} onChange={(e) => setReason(e.target.value)} />
                <p className="text-muted text-small" style={{ marginTop: 8 }}>Do not include sensitive personal information.</p>
              </div>
            </div>
          </>
        )}

        <div className="wizard-footer">
          <button className="button" onClick={() => (step === 1 ? go('dashboard') : setStep(step - 1))}>{step === 1 ? 'Cancel' : 'Back'}</button>
          {step < 4
            ? <button className="button button-primary" disabled={!canContinue} onClick={() => setStep(step + 1)}>Continue <Icon name="arrow" size={16} /></button>
            : (
              <button
                className="button button-primary"
                disabled={submitting || (meetingMode === 'online' && !resolvedPlatform)}
                onClick={() => setConfirmOpen(true)}
              >
                {submitting ? 'Submitting…' : 'Submit appointment request'} <Icon name="arrow" size={16} />
              </button>
            )}
        </div>
      </div>

      {confirmOpen && (
        <ConfirmModal
          title="Submit appointment request?"
          message="Your request will be sent to the faculty member for approval."
          details={[
            ...(isStaff ? [{ label: 'Booked for', value: attendeeLabel }] : []),
            { label: 'Service', value: serviceName },
            { label: 'Faculty', value: staffName },
            ...(staffOrigin ? [{ label: 'College / Office', value: staffOrigin }] : []),
            { label: 'Date & time', value: `${longDate(date)} · ${timeRange(time, duration)}` },
            { label: 'Duration', value: durationLabel(duration) },
            { label: 'Venue / Platform', value: venueSummary },
          ]}
          confirmLabel="Yes, submit request"
          busy={submitting}
          onCancel={() => setConfirmOpen(false)}
          onConfirm={submit}
        />
      )}
    </>
  );
}
