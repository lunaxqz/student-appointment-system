import { useState } from 'react';
import { useApp } from '../../context.jsx';
import CollegeBadge from '../../components/CollegeBadge.jsx';
import StatusPill from '../../components/StatusPill.jsx';
import LoadState from '../../components/LoadState.jsx';
import Calendar from './Calendar.jsx';
import useLoad from '../../lib/useLoad.js';
import { appointmentApi, catalogApi } from '../../lib/endpoints.js';
import { errorMessage } from '../../lib/api.js';
import { f12 } from '../../lib/utils.js';
import { collegeCode, formatOrigin } from '../../lib/wmsuCatalog.js';
import { DURATIONS, ONLINE_PLATFORMS, addMinutes, durationLabel, formatVenue, timeRange } from '../../lib/meetingFormat.js';
import { longDate } from './logic.js';

const SLOT_DAYS = 60;
const STEP_TITLES = [
  'Who do you want to meet?',
  'When works for you?',
  'How should you meet?',
  'Check and send',
];

function shortFacultyName(name = '') {
  const parts = name.trim().split(/\s+/);
  return parts.length >= 2 ? `${parts[0]} ${parts[1]}` : name;
}

function shortDayChip(dateStr) {
  const d = new Date(dateStr + 'T00:00');
  return {
    wd: d.toLocaleDateString('en', { weekday: 'short' }),
    day: d.getDate(),
    short: d.toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric' }),
  };
}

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

  if (!data) {
    return (
      <div className="card">
        <LoadState loading={loading} error={error} onRetry={reload} loadingText="Loading advisers…" />
      </div>
    );
  }

  const faculty = isStaff ? data[1].filter((f) => f.id !== me.id) : data[1];
  return <BookingWizard pre={pre} services={data[0]} faculty={faculty} students={data[2]} />;
}

function BookingWizard({ pre, services, faculty, students }) {
  const { me, toast, go } = useApp();
  const isStaff = me?.role === 'staff';

  const preObj = pre && typeof pre === 'object' ? pre : (pre ? { staffId: pre } : null);
  const preStaff = preObj?.staffId ? faculty.find((f) => f.id === Number(preObj.staffId)) : null;
  const preService = preObj?.serviceId && preStaff?.service_ids.includes(Number(preObj.serviceId))
    ? Number(preObj.serviceId)
    : (preStaff?.service_ids[0] || services[0]?.id || '');

  const initialStep = preStaff && preObj?.date && preObj?.time
    ? 2
    : preStaff
      ? 1
      : 0;

  const [step, setStep] = useState(initialStep);
  const [bookingFor, setBookingFor] = useState('self');
  const [studentId, setStudentId] = useState('');
  const [serviceId, setServiceId] = useState(preService);
  const [collegeFilter, setCollegeFilter] = useState(preStaff?.college || '');
  const [staffId, setStaffId] = useState(preStaff?.id || '');
  const [date, setDate] = useState(preObj?.date || '');
  const [time, setTime] = useState(preObj?.time || '');
  const [duration, setDuration] = useState(30);
  const [meetingMode, setMeetingMode] = useState('in_person');
  const [meetingPlatform, setMeetingPlatform] = useState('Google Meet');
  const [customPlatform, setCustomPlatform] = useState('');
  const [meetingLocation, setMeetingLocation] = useState('');
  const [reason, setReason] = useState('');
  const [booked, setBooked] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const matchingForService = serviceId
    ? faculty.filter((f) => f.service_ids.includes(Number(serviceId)))
    : faculty;

  const collegesForService = [...new Set(matchingForService.map((f) => f.college).filter(Boolean))].sort();
  const visibleFaculty = collegeFilter
    ? matchingForService.filter((f) => f.college === collegeFilter)
    : matchingForService;

  const selectedStaff = faculty.find((f) => f.id === Number(staffId)) || null;
  const activeStaffId = selectedStaff?.id || '';
  const selectedStudent = students.find((s) => s.id === Number(studentId));
  const staffOrigin = selectedStaff ? formatOrigin(selectedStaff.college, selectedStaff.dept) : '';
  const serviceName = services.find((x) => x.id === Number(serviceId))?.name || '';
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

  const slotData = useLoad(
    (signal) => (activeStaffId && serviceId ? catalogApi.slots(activeStaffId, serviceId, SLOT_DAYS, signal) : Promise.resolve([])),
    [activeStaffId, serviceId]
  );
  const slotDays = slotData.data || [];
  const openSlotDays = slotDays.filter((d) => d.slots.some((s) => !s.busy));
  const effectiveDate = date || openSlotDays[0]?.date || slotDays[0]?.date || '';
  const daySlots = slotDays.find((x) => x.date === effectiveDate)?.slots || [];

  const slotFitsDuration = (slots, slotTime, dur) => {
    const first = slots.find((s) => s.time === slotTime);
    if (!first || first.busy) return false;
    if (dur < 60) return true;
    const next = slots.find((s) => s.time === addMinutes(slotTime, 30));
    return Boolean(next && !next.busy);
  };

  const canDoOneHour = Boolean(time && slotFitsDuration(daySlots, time, 60));

  const handleServiceChange = (nextServiceId) => {
    setServiceId(Number(nextServiceId));
    setCollegeFilter('');
    setStaffId('');
    setDate('');
    setTime('');
  };

  const handleCollegeChange = (nextCollege) => {
    setCollegeFilter(nextCollege);
    setStaffId('');
    setDate('');
    setTime('');
  };

  const handleStaffSelect = (prof) => {
    setStaffId(prof.id);
    if (serviceId && !prof.service_ids.includes(Number(serviceId))) {
      setServiceId(prof.service_ids[0] || '');
    }
    setDate('');
    setTime('');
  };

  const handleDurationChange = (dur) => {
    if (dur === 60 && effectiveDate && time && !slotFitsDuration(daySlots, time, 60)) {
      toast('The slot right after your picked time is busy. Pick 30 minutes or choose another time.');
      return;
    }
    setDuration(dur);
  };

  const stepValid = [
    Boolean(activeStaffId && serviceId && (!isStaff || bookingFor === 'self' || studentId)),
    Boolean(effectiveDate && time),
    Boolean(meetingMode !== 'online' || resolvedPlatform),
    true,
  ][step];

  const submit = async () => {
    setSubmitting(true);
    try {
      const res = await appointmentApi.book({
        staff_id: activeStaffId,
        service_id: Number(serviceId),
        ...(isStaff && bookingFor === 'student' && studentId ? { student_id: Number(studentId) } : {}),
        date: effectiveDate,
        time,
        duration_minutes: duration,
        meeting_mode: meetingMode,
        meeting_platform: resolvedPlatform,
        meeting_location: resolvedLocation,
        reason: reason.trim(),
      });
      setBooked(res);
    } catch (err) {
      toast(errorMessage(err, 'Could not submit the request.'));
      setTime('');
      setStep(1);
      slotData.reload();
    } finally {
      setSubmitting(false);
    }
  };

  const handleNext = () => {
    if (!stepValid || submitting) return;
    if (step < 3) {
      setStep(step + 1);
    } else {
      submit();
    }
  };

  const resetWizard = () => {
    setBooked(null);
    setStep(0);
    setStaffId('');
    setDate('');
    setTime('');
    setDuration(30);
    setMeetingMode('in_person');
    setMeetingLocation('');
    setReason('');
  };

  // Perforated Ticket Confirmation screen
  if (booked && selectedStaff) {
    const dayMeta = shortDayChip(effectiveDate);
    return (
      <div>
        <h1 style={{ textAlign: 'center', marginTop: 10 }}>Request sent</h1>
        <p className="mut" style={{ textAlign: 'center', marginTop: 4 }}>
          {shortFacultyName(selectedStaff.name)} will review it soon.
        </p>

        <div className="ticket pop">
          <div className="hd">
            <div className="mut">WMSU Book · meeting request</div>
            <h2>{selectedStaff.name}</h2>
          </div>
          <div className="bd">
            <div className="row sp">
              <span className="mut">When</span>
              <b>{dayMeta.short} · {f12(time)}</b>
            </div>
            <div className="row sp">
              <span className="mut">Length</span>
              <b>{durationLabel(duration)}</b>
            </div>
            <div className="row sp">
              <span className="mut">Where</span>
              <b>{venueSummary}</b>
            </div>
            <div className="row sp">
              <span className="mut">Service</span>
              <b>{serviceName}</b>
            </div>
            <div className="row sp">
              <span className="mut">Status</span>
              <StatusPill status="pending" />
            </div>
          </div>
          <div className="perf"><span className="perf-line" /></div>
          <div className="code">{booked.reference}</div>
        </div>

        <div className="row wr" style={{ justifyContent: 'center', marginTop: 18 }}>
          <button type="button" className="tap btn" onClick={() => go(isStaff ? 'requests' : 'mine')}>
            {isStaff ? 'View appointments' : 'View my meetings'}
          </button>
          <button type="button" className="tap" onClick={resetWizard}>
            Book another
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div style={{ minHeight: '64vh' }}>
        <div className="row sp wr" style={{ margin: '6px 0 8px' }}>
          <h1>{STEP_TITLES[step]}</h1>
          <span className="mut">Step {step + 1} of 4</span>
        </div>

        <div className="prog" role="progressbar" aria-valuenow={step + 1} aria-valuemin={1} aria-valuemax={4}>
          <div style={{ width: `${(step + 1) * 25}%` }} />
        </div>

        {/* STEP 1: Who do you want to meet? */}
        {step === 0 && (
          <div>
            {isStaff && (
              <div style={{ marginBottom: 16 }}>
                <label style={{ marginTop: 0 }}>Booking for</label>
                <div className="row wr" style={{ gap: 8 }}>
                  <button
                    type="button"
                    className={'tap button-small' + (bookingFor === 'self' ? ' sel' : '')}
                    onClick={() => { setBookingFor('self'); setStudentId(''); }}
                  >
                    Myself
                  </button>
                  <button
                    type="button"
                    className={'tap button-small' + (bookingFor === 'student' ? ' sel' : '')}
                    onClick={() => setBookingFor('student')}
                  >
                    A student
                  </button>
                </div>
                {bookingFor === 'student' && (
                  <select style={{ marginTop: 10, maxWidth: 360 }} value={studentId} onChange={(e) => setStudentId(e.target.value)}>
                    <option value="">Select student…</option>
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}{s.student_id ? ` · ${s.student_id}` : ''}</option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {services.length > 1 && (
              <div style={{ marginBottom: 14 }}>
                <label style={{ marginTop: 0 }}>Purpose</label>
                <div className="colleges" style={{ marginBottom: 0 }}>
                  {services.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className={'tap button-small' + (Number(serviceId) === s.id ? ' sel' : '')}
                      onClick={() => handleServiceChange(s.id)}
                    >
                      {s.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {collegesForService.length > 1 && (
              <div className="colleges">
                <button
                  type="button"
                  className={'tap button-small' + (!collegeFilter ? ' sel' : '')}
                  onClick={() => handleCollegeChange('')}
                >
                  All
                </button>
                {collegesForService.map((c) => {
                  const code = collegeCode(c);
                  return (
                    <button
                      key={c}
                      type="button"
                      className={'tap button-small' + (collegeFilter === c ? ' sel' : '')}
                      onClick={() => handleCollegeChange(c)}
                    >
                      {code || c.replace(/^Office of (the )?/i, '')}
                    </button>
                  );
                })}
              </div>
            )}

            {visibleFaculty.length > 0 ? (
              visibleFaculty.map((p) => {
                const isSelected = Number(staffId) === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={'tap prof' + (isSelected ? ' sel' : '')}
                    onClick={() => handleStaffSelect(p)}
                  >
                    <CollegeBadge college={p.college} name={p.name} />
                    <span>
                      <b style={{ display: 'block', fontSize: 16 }}>{p.name}</b>
                      <span className="mut">
                        {[p.title || serviceName, p.college || p.dept].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                  </button>
                );
              })
            ) : (
              <div className="card">
                <p className="mut">No advisers are listed for this selection yet. Try another purpose or college.</p>
              </div>
            )}
          </div>
        )}

        {/* STEP 2: When works for you? */}
        {step === 1 && (
          <div>
            {slotData.loading && <p className="mut">Loading open times…</p>}
            {slotData.error && <p className="error-text">{slotData.error}</p>}

            {!slotData.loading && openSlotDays.length > 0 && (
              <div className="days">
                {openSlotDays.slice(0, 14).map((d) => {
                  const info = shortDayChip(d.date);
                  const isSel = effectiveDate === d.date;
                  return (
                    <button
                      key={d.date}
                      type="button"
                      className={'tap day' + (isSel ? ' sel' : '')}
                      onClick={() => { setDate(d.date); setTime(''); }}
                    >
                      <span>{info.wd}</span>
                      <b>{info.day}</b>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="row sp wr" style={{ margin: '8px 0 14px' }}>
              <p className="mut">
                {effectiveDate ? `${longDate(effectiveDate)} · struck-out times are taken` : 'Pick a date to see available times'}
              </p>
              <Calendar
                selected={effectiveDate}
                onSelect={(d) => { setDate(d); setTime(''); }}
                days={SLOT_DAYS}
              />
            </div>

            {daySlots.length > 0 ? (
              <div className="slots">
                {daySlots.map((s) => (
                  <button
                    key={s.time}
                    type="button"
                    className={'tap slot' + (time === s.time ? ' sel' : '')}
                    disabled={s.busy}
                    onClick={() => {
                      setTime(s.time);
                      if (duration === 60 && !slotFitsDuration(daySlots, s.time, 60)) {
                        setDuration(30);
                      }
                    }}
                  >
                    {f12(s.time)}
                  </button>
                ))}
              </div>
            ) : (
              !slotData.loading && (
                <div className="card">
                  <p className="mut">No open times on this date. Pick another day above.</p>
                </div>
              )
            )}
          </div>
        )}

        {/* STEP 3: How should you meet? */}
        {step === 2 && selectedStaff && (
          <div>
            <label style={{ marginTop: 4 }}>Length</label>
            <div className="row wr">
              {DURATIONS.map((d) => (
                <button
                  key={d.value}
                  type="button"
                  className={'tap' + (duration === d.value ? ' sel' : '')}
                  disabled={d.value === 60 && !canDoOneHour}
                  onClick={() => handleDurationChange(d.value)}
                >
                  {d.value === 60 ? '1 hour' : '30 minutes'}
                </button>
              ))}
            </div>
            {!canDoOneHour && (
              <p className="mut" style={{ marginTop: 6 }}>
                1 hour requires two consecutive open 30-minute slots.
              </p>
            )}

            <label>Format</label>
            <div className="row wr">
              <button
                type="button"
                className={'tap' + (meetingMode === 'in_person' ? ' sel' : '')}
                onClick={() => setMeetingMode('in_person')}
              >
                In-person
              </button>
              <button
                type="button"
                className={'tap' + (meetingMode === 'online' ? ' sel' : '')}
                onClick={() => setMeetingMode('online')}
              >
                Online
              </button>
            </div>

            {meetingMode === 'online' ? (
              <div style={{ marginTop: 12 }}>
                <label style={{ marginTop: 0 }}>Platform</label>
                <div className="colleges" style={{ marginBottom: 10 }}>
                  {ONLINE_PLATFORMS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      className={'tap button-small' + (meetingPlatform === p ? ' sel' : '')}
                      onClick={() => setMeetingPlatform(p)}
                    >
                      {p}
                    </button>
                  ))}
                </div>
                {meetingPlatform === 'Other' && (
                  <input
                    style={{ marginBottom: 10 }}
                    maxLength={100}
                    placeholder="Specify platform…"
                    value={customPlatform}
                    onChange={(e) => setCustomPlatform(e.target.value)}
                  />
                )}
                <input
                  maxLength={200}
                  placeholder="Meeting link or note (optional)"
                  value={meetingLocation}
                  onChange={(e) => setMeetingLocation(e.target.value)}
                />
              </div>
            ) : (
              <div style={{ marginTop: 12 }}>
                <label style={{ marginTop: 0 }}>Room or office (optional)</label>
                <input
                  maxLength={200}
                  placeholder={staffOrigin || 'Faculty office / room'}
                  value={meetingLocation}
                  onChange={(e) => setMeetingLocation(e.target.value)}
                />
              </div>
            )}

            <label htmlFor="booking-note">
              Note for {shortFacultyName(selectedStaff.name)} (optional)
            </label>
            <textarea
              id="booking-note"
              placeholder="What would you like to talk about?"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        )}

        {/* STEP 4: Check and send */}
        {step === 3 && selectedStaff && (
          <div className="card">
            <div className="row">
              <CollegeBadge college={selectedStaff.college} name={selectedStaff.name} />
              <div>
                <h3>{selectedStaff.name}</h3>
                <div className="mut">
                  {[serviceName, selectedStaff.college || selectedStaff.dept].filter(Boolean).join(' · ')}
                </div>
              </div>
            </div>

            <hr className="summary-hr" />

            {isStaff && (
              <div className="row sp" style={{ marginBottom: 8 }}>
                <span className="mut">Booked for</span>
                <b>{attendeeLabel}</b>
              </div>
            )}
            <div className="row sp">
              <span className="mut">When</span>
              <b>{longDate(effectiveDate)}, {timeRange(time, duration)}</b>
            </div>
            <div className="row sp" style={{ marginTop: 8 }}>
              <span className="mut">Length</span>
              <b>{durationLabel(duration)}</b>
            </div>
            <div className="row sp" style={{ marginTop: 8 }}>
              <span className="mut">Format</span>
              <b>{venueSummary}</b>
            </div>
            {reason.trim() && (
              <div className="feedback-note" style={{ marginTop: 14 }}>
                <b>Your note:</b> “{reason.trim()}”
              </div>
            )}
          </div>
        )}
      </div>

      <div className="foot">
        <button
          type="button"
          className="tap"
          style={step === 0 ? { visibility: 'hidden' } : undefined}
          disabled={submitting}
          onClick={() => setStep(Math.max(0, step - 1))}
        >
          Back
        </button>
        <button
          type="button"
          className="tap btn"
          disabled={!stepValid || submitting}
          onClick={handleNext}
        >
          {submitting ? 'Sending…' : (step === 3 ? 'Send request' : 'Continue')}
        </button>
      </div>
    </>
  );
}
