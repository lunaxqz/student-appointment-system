// Appointments for students (book, view, cancel) and faculty (view, answer requests).
// Administrators have their own system-wide view in adminController.
const pool = require('../db');
const withTransaction = require('../utils/transaction');
const httpError = require('../utils/httpError');
const { SLOT_MINUTES, nowParts, weekdayOf, toMinutes, sqlLocalDate, sqlLocalTime, sqlMoment } = require('../utils/campusTime');
const { blockContainsSlot } = require('../utils/slots');

const reference = (id) => 'APT-' + String(id).padStart(4, '0');
const addMinutes = (hhmm, mins) => {
    const total = toMinutes(hhmm) + mins;
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

// Which status each role may move an appointment to, from its current status.
const TRANSITIONS = {
    student: { pending: ['cancelled'], approved: ['cancelled'] },
    staff: { pending: ['approved', 'rejected'], approved: ['cancelled', 'completed'] },
};

const select = () => `
    SELECT a.appointment_id, a.status, a.reason, a.rejection_reason, a.created_at,
           a.duration_minutes, a.meeting_mode, a.meeting_platform, a.meeting_location,
           ${sqlLocalDate('a.appointment_date')} AS date, ${sqlLocalTime('a.appointment_date')} AS time,
           s.user_id AS student_id, s.full_name AS student_name, s.email AS student_email,
           s.student_id AS student_code, s.role AS student_role,
           s.college AS student_college, s.course AS student_course, s.dept AS student_dept, s.title AS student_title,
           b.user_id AS booked_by_id, b.full_name AS booked_by_name, b.role AS booked_by_role,
           f.user_id AS staff_id,   f.full_name AS staff_name, f.college AS staff_college, f.dept AS staff_dept,
           sv.service_id, sv.service_name
    FROM appointments a
    JOIN users s         ON s.user_id = a.student_id
    LEFT JOIN users b    ON b.user_id = a.booked_by
    JOIN availability av ON av.availability_id = a.availability_id
    JOIN users f         ON f.user_id = av.staff_id
    JOIN services sv     ON sv.service_id = av.service_id`;

const toAppointment = (r, history = []) => ({
    id: r.appointment_id,
    reference: reference(r.appointment_id),
    status: r.status,
    reason: r.reason,
    rejection_reason: r.rejection_reason || null,
    duration_minutes: r.duration_minutes || 30,
    meeting_mode: r.meeting_mode || 'in_person',
    meeting_platform: r.meeting_platform || '',
    meeting_location: r.meeting_location || '',
    date: r.date,   // campus-local 'YYYY-MM-DD'
    time: r.time,   // campus-local 'HH:MM'
    created_at: r.created_at,
    student: {
        id: r.student_id, name: r.student_name, email: r.student_email || '',
        student_id: r.student_code || '', role: r.student_role || 'student',
        college: r.student_college || '', course: r.student_course || '',
        dept: r.student_dept || '', title: r.student_title || '',
    },
    booked_by: r.booked_by_id
        ? { id: r.booked_by_id, name: r.booked_by_name, role: r.booked_by_role }
        : { id: r.student_id, name: r.student_name, role: r.student_role || 'student' },
    staff: { id: r.staff_id, name: r.staff_name, college: r.staff_college || '', dept: r.staff_dept || '' },
    service: { id: r.service_id, name: r.service_name },
    history,
});

async function historyFor(ids) {
    const map = new Map(ids.map((id) => [id, []]));
    if (!ids.length) return map;
    const { rows } = await pool.query(
        `SELECT h.history_id, h.appointment_id, h.new_status, h.notes, h.changed_at, u.full_name AS by_name, u.role AS by_role
         FROM appointment_history h LEFT JOIN users u ON u.user_id = h.changed_by
         WHERE h.appointment_id = ANY($1::int[]) ORDER BY h.changed_at, h.history_id`,
        [ids]
    );
    rows.forEach((h) => map.get(h.appointment_id).push({
        id: h.history_id, status: h.new_status, notes: h.notes || null, at: h.changed_at,
        by: h.by_name ? `${h.by_name} (${h.by_role})` : 'System',
    }));
    return map;
}

// The signed-in student's own appointments, or for staff: both incoming requests (with them)
// and outgoing appointments they booked for themselves or on behalf of a student.
async function list(req, res) {
    const where = req.user.role === 'student'
        ? 'a.student_id = $1'
        : '(av.staff_id = $1 OR a.booked_by = $1 OR a.student_id = $1)';
    const { rows } = await pool.query(
        `${select()} WHERE ${where} ORDER BY a.appointment_date DESC, a.appointment_id DESC LIMIT 1000`,
        [req.user.user_id]
    );
    const history = await historyFor(rows.map((r) => r.appointment_id));
    res.json({ items: rows.map((r) => toAppointment(r, history.get(r.appointment_id))) });
}

async function load(id) {
    const { rows } = await pool.query(`${select()} WHERE a.appointment_id = $1`, [id]);
    const history = await historyFor([id]);
    return toAppointment(rows[0], history.get(id));
}

async function book(req, res) {
    const staffId = Number(req.body.staff_id);
    const serviceId = Number(req.body.service_id);
    const { date, time } = req.body;
    const durationMinutes = Number(req.body.duration_minutes) === 60 ? 60 : 30;
    const meetingMode = req.body.meeting_mode === 'online' ? 'online' : 'in_person';
    const meetingPlatform = meetingMode === 'online' ? String(req.body.meeting_platform || '').trim() : '';
    const meetingLocation = String(req.body.meeting_location || '').trim();
    const reason = (req.body.reason || '').trim() || null;
    const requestedStudentId = req.user.role === 'staff' && req.body.student_id ? Number(req.body.student_id) : null;
    const attendeeId = requestedStudentId || req.user.user_id;

    if (staffId === attendeeId) {
        throw httpError(400, 'You cannot book an appointment with yourself. Choose another faculty member.');
    }

    if (meetingMode === 'online' && !meetingPlatform) {
        throw httpError(400, 'Choose an online meeting platform (e.g. Google Meet, Zoom, MS Teams).');
    }

    const now = nowParts();
    if (date < now.date || (date === now.date && time <= now.time)) throw httpError(400, 'That time has already passed. Pick a later slot.');

    const secondSlot = durationMinutes === 60 ? addMinutes(time, SLOT_MINUTES) : null;

    let id;
    try {
        id = await withTransaction(async (client) => {
            if (requestedStudentId) {
                const studentRow = await client.query(
                    `SELECT user_id FROM users WHERE user_id = $1 AND role = 'student' AND is_active`,
                    [requestedStudentId]
                );
                if (!studentRow.rows[0]) throw httpError(404, 'Selected student was not found or is inactive.');
            }

            // Serialise bookings for this faculty member so two requesters cannot take the same slot at once.
            const staff = await client.query(`SELECT user_id FROM users WHERE user_id = $1 AND role = 'staff' AND is_active FOR UPDATE`, [staffId]);
            if (!staff.rows[0]) throw httpError(404, 'That faculty member is not available.');

            const blocks = await client.query(
                `SELECT availability_id, weekday, to_char(start_clock, 'HH24:MI') AS start, to_char(end_clock, 'HH24:MI') AS end
                 FROM availability av
                 JOIN services s ON s.service_id = av.service_id AND s.is_active
                 WHERE av.staff_id = $1 AND av.service_id = $2 AND av.is_available`,
                [staffId, serviceId]
            );
            const wd = weekdayOf(date);
            const block = blocks.rows.find((b) =>
                blockContainsSlot(b, wd, time) && (!secondSlot || blockContainsSlot(b, wd, secondSlot))
            );
            if (!block) {
                throw httpError(400, durationMinutes === 60
                    ? 'A 1-hour meeting does not fit at that time. Pick an earlier slot or choose 30 minutes.'
                    : 'That time is not offered for this service. Pick another slot.');
            }

            const newStart = sqlMoment('$2', '$3');
            const clash = await client.query(
                `SELECT 1 FROM appointments a JOIN availability av ON av.availability_id = a.availability_id
                 WHERE av.staff_id = $1 AND a.status IN ('pending', 'approved')
                   AND a.appointment_date < (${newStart} + ($4::int * interval '1 minute'))
                   AND (a.appointment_date + (a.duration_minutes * interval '1 minute')) > ${newStart}
                 LIMIT 1`,
                [staffId, date, time, durationMinutes]
            );
            if (clash.rows[0]) {
                throw httpError(409, durationMinutes === 60
                    ? 'One of the 30-minute slots for this 1-hour meeting was just taken. Pick another time.'
                    : 'That slot was just taken. Pick another time.');
            }

            const double = await client.query(
                `SELECT 1 FROM appointments
                 WHERE student_id = $1 AND status IN ('pending', 'approved')
                   AND appointment_date < (${newStart} + ($4::int * interval '1 minute'))
                   AND (appointment_date + (duration_minutes * interval '1 minute')) > ${newStart}
                 LIMIT 1`,
                [attendeeId, date, time, durationMinutes]
            );
            if (double.rows[0]) {
                throw httpError(409, requestedStudentId
                    ? 'That student already has an appointment overlapping that time.'
                    : 'You already have an appointment overlapping that time.');
            }

            const created = await client.query(
                `INSERT INTO appointments (student_id, booked_by, availability_id, appointment_date, duration_minutes, meeting_mode, meeting_platform, meeting_location, reason)
                 VALUES ($1, $2, $3, ${sqlMoment('$4', '$5')}, $6, $7, $8, $9, $10) RETURNING appointment_id`,
                [attendeeId, req.user.user_id, block.availability_id, date, time, durationMinutes, meetingMode, meetingPlatform, meetingLocation, reason]
            );
            await client.query(
                `INSERT INTO appointment_history (appointment_id, changed_by, old_status, new_status) VALUES ($1, $2, NULL, 'pending')`,
                [created.rows[0].appointment_id, req.user.user_id]
            );
            return created.rows[0].appointment_id;
        });
    } catch (err) {
        if (err.code === '23505') throw httpError(409, 'That slot was just taken. Pick another time.');
        throw err;
    }
    res.status(201).json({ appointment: await load(id) });
}

async function changeStatus(req, res) {
    const id = Number(req.params.id);
    const { status: next } = req.body;
    const notes = typeof req.body.notes === 'string' ? req.body.notes.trim() : '';
    const role = req.user.role;

    if ((next === 'rejected' || next === 'cancelled') && !notes) {
        throw httpError(400, next === 'rejected'
            ? 'Please provide feedback or a reason before rejecting this appointment.'
            : 'Please provide a reason before cancelling this appointment.');
    }

    await withTransaction(async (client) => {
        const found = await client.query(
            `SELECT a.status, a.student_id, a.booked_by, av.staff_id
             FROM appointments a JOIN availability av ON av.availability_id = a.availability_id
             WHERE a.appointment_id = $1 FOR UPDATE OF a`,
            [id]
        );
        const appt = found.rows[0];
        const isReceiver = appt && role === 'staff' && appt.staff_id === req.user.user_id;
        const isRequester = appt && (appt.student_id === req.user.user_id || appt.booked_by === req.user.user_id);
        // Someone else's appointment looks the same as one that does not exist.
        if (!isReceiver && !isRequester) throw httpError(404, 'Appointment not found.');

        const effectiveRole = isReceiver ? 'staff' : 'student';
        if (!((TRANSITIONS[effectiveRole][appt.status]) || []).includes(next)) {
            throw httpError(409, `A ${appt.status} appointment cannot be changed to ${next}.`);
        }

        const isReview = isReceiver && (next === 'approved' || next === 'rejected');
        await client.query(
            `UPDATE appointments
             SET status = $2::varchar,
                 reviewed_by = CASE WHEN $4::boolean THEN $3::int ELSE reviewed_by END,
                 reviewed_at = CASE WHEN $4::boolean THEN CURRENT_TIMESTAMP ELSE reviewed_at END,
                 rejection_reason = CASE WHEN $2::varchar = 'rejected' THEN $5::text ELSE rejection_reason END
             WHERE appointment_id = $1`,
            [id, next, req.user.user_id, isReview, notes || null]
        );
        await client.query(
            `INSERT INTO appointment_history (appointment_id, changed_by, old_status, new_status, notes) VALUES ($1, $2, $3, $4, $5)`,
            [id, req.user.user_id, appt.status, next, notes || null]
        );
    });
    res.json({ appointment: await load(id) });
}

module.exports = { list, book, changeStatus, TRANSITIONS };
