// Authentication & account lifecycle for the API (PostgreSQL-backed).
const bcrypt = require('bcryptjs');
const pool = require('../db');
const { sign } = require('../utils/token');
const httpError = require('../utils/httpError');
const { isWmsuEmail, issueOtp, verifyAndConsumeOtp } = require('../utils/otp');

// Compared against when the email is unknown, so "no such user" and "wrong password" take similar time.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

const publicUser = (u) => ({
    id: u.user_id,
    name: u.full_name,
    email: u.email,
    role: u.role,
    student_id: u.student_id || '',
    course: u.course || '',
    college: u.college || '',
    dept: u.dept || '',
    title: u.title || '',
    bio: u.bio || '',
    created_at: u.created_at || null,
});

function requireWmsuEmail(rawEmail) {
    const email = String(rawEmail || '').trim().toLowerCase();
    if (!isWmsuEmail(email)) {
        throw httpError(400, 'Use your @wmsu.edu.ph email address.');
    }
    return email;
}

async function login(req, res) {
    const email = String(req.body.email).trim().toLowerCase();
    const { rows } = await pool.query(
        'SELECT user_id, full_name, email, password_hash, role, is_active, student_id, course, college, dept, title, bio, created_at FROM users WHERE email = $1',
        [email]
    );
    const user = rows[0];
    const passwordOk = await bcrypt.compare(String(req.body.password), user ? user.password_hash : DUMMY_HASH);

    if (!user || !passwordOk) throw httpError(401, 'Invalid email or password.');
    if (!user.is_active) throw httpError(403, 'This account has been deactivated.');

    res.json({ token: sign({ sub: user.user_id, role: user.role }), user: publicUser(user) });
}

function me(req, res) {
    res.json({ user: publicUser(req.user) });
}

async function requestSignupOtp(req, res) {
    const email = requireWmsuEmail(req.body.email);
    const { role } = req.body;
    const studentId = role === 'student' && req.body.student_id ? String(req.body.student_id).trim() : null;

    const existingEmail = await pool.query('SELECT 1 FROM users WHERE email = $1', [email]);
    if (existingEmail.rows[0]) {
        throw httpError(409, 'An account with this email already exists.');
    }

    if (studentId) {
        const existingId = await pool.query('SELECT 1 FROM users WHERE student_id = $1', [studentId]);
        if (existingId.rows[0]) {
            throw httpError(409, 'An account with this student ID already exists.');
        }
    }

    const { cooldownSeconds } = await issueOtp(email, 'signup');
    res.json({ ok: true, cooldownSeconds, message: 'Verification code sent to your WMSU email.' });
}

// Self-service sign-up for students and faculty. Administrators can only be created by another administrator
// (Manage Users) or with `npm run create-admin`, never through this public route.
async function register(req, res) {
    const { full_name, password, role, otp } = req.body;
    const email = requireWmsuEmail(req.body.email);
    const isStudent = role === 'student';
    const student_id = isStudent ? String(req.body.student_id).trim() : null;
    const course = isStudent ? String(req.body.course).trim() : null;
    const college = req.body.college ? String(req.body.college).trim() : '';
    const dept = !isStudent && req.body.dept ? String(req.body.dept).trim() : '';
    const title = !isStudent && req.body.title ? String(req.body.title).trim() : '';

    await verifyAndConsumeOtp(email, 'signup', otp);

    const password_hash = await bcrypt.hash(password, 10);

    try {
        const { rows } = await pool.query(
            `INSERT INTO users (full_name, email, password_hash, role, student_id, course, college, dept, title)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
             RETURNING user_id, full_name, email, role, student_id, course, college, dept, title, bio, created_at`,
            [full_name.trim(), email, password_hash, role, student_id, course, college, dept, title]
        );
        if (role === 'staff') {
            await pool.query(
                `INSERT INTO staff_services (staff_id, service_id)
                 SELECT $1, service_id FROM services WHERE is_active
                 ON CONFLICT DO NOTHING`,
                [rows[0].user_id]
            );
        }
        res.status(201).json({ token: sign({ sub: rows[0].user_id, role: rows[0].role }), user: publicUser(rows[0]) });
    } catch (err) {
        if (err.code === '23505') {
            throw httpError(409, /student_id/.test(err.constraint || '') ? 'An account with this student ID already exists.' : 'An account with this email already exists.');
        }
        throw err;
    }
}

async function requestResetOtp(req, res) {
    const email = requireWmsuEmail(req.body.email);
    const { rows } = await pool.query('SELECT user_id, is_active FROM users WHERE email = $1', [email]);
    let cooldownSeconds = 60;

    if (rows[0] && rows[0].is_active) {
        const result = await issueOtp(email, 'reset');
        cooldownSeconds = result.cooldownSeconds;
    }

    res.json({
        ok: true,
        cooldownSeconds,
        message: 'If an account exists for that WMSU email, a reset code has been sent.',
    });
}

async function resetPassword(req, res) {
    const email = requireWmsuEmail(req.body.email);
    const { otp, new_password } = req.body;

    await verifyAndConsumeOtp(email, 'reset', otp);

    const { rows } = await pool.query('SELECT user_id, is_active FROM users WHERE email = $1', [email]);
    if (!rows[0]) throw httpError(404, 'No account found for that email.');
    if (!rows[0].is_active) throw httpError(403, 'This account has been deactivated.');

    const password_hash = await bcrypt.hash(new_password, 10);
    await pool.query('UPDATE users SET password_hash = $2 WHERE user_id = $1', [rows[0].user_id, password_hash]);
    res.json({ ok: true, message: 'Password updated. You can now sign in.' });
}

async function changePassword(req, res) {
    const { rows } = await pool.query('SELECT password_hash FROM users WHERE user_id = $1', [req.user.user_id]);
    const ok = rows[0] && await bcrypt.compare(String(req.body.current_password), rows[0].password_hash);
    if (!ok) throw httpError(400, 'Current password is incorrect.');

    const password_hash = await bcrypt.hash(req.body.new_password, 10);
    await pool.query('UPDATE users SET password_hash = $2 WHERE user_id = $1', [req.user.user_id, password_hash]);
    res.status(204).end();
}

async function requestAccountResetOtp(req, res) {
    const email = String(req.user.email || '').trim().toLowerCase();
    const { cooldownSeconds } = await issueOtp(email, 'reset');
    res.json({
        ok: true,
        cooldownSeconds,
        message: `We sent a 6-digit verification code to ${email}.`,
    });
}

async function resetAccountPasswordWithOtp(req, res) {
    const email = String(req.user.email || '').trim().toLowerCase();
    const { otp, new_password } = req.body;

    await verifyAndConsumeOtp(email, 'reset', otp);

    const password_hash = await bcrypt.hash(new_password, 10);
    await pool.query('UPDATE users SET password_hash = $2 WHERE user_id = $1', [req.user.user_id, password_hash]);
    res.json({ ok: true, message: 'Password updated successfully.' });
}

async function updateProfile(req, res) {
    if (req.user.role !== 'staff') {
        throw httpError(403, 'Only faculty members can edit staff profile details here.');
    }
    const { full_name, college, dept, title, bio } = req.body;
    const { rows } = await pool.query(
        `UPDATE users
         SET full_name = COALESCE(NULLIF($2::varchar, ''), full_name),
             college = COALESCE($3::varchar, college),
             dept = COALESCE($4::varchar, dept),
             title = COALESCE($5::varchar, title),
             bio = COALESCE($6::text, bio)
         WHERE user_id = $1
         RETURNING user_id, full_name, email, role, student_id, course, college, dept, title, bio, created_at`,
        [
            req.user.user_id,
            full_name !== undefined ? String(full_name).trim() : null,
            college !== undefined ? String(college).trim() : null,
            dept !== undefined ? String(dept).trim() : null,
            title !== undefined ? String(title).trim() : null,
            bio !== undefined ? String(bio).trim() : null,
        ]
    );
    if (!rows[0]) throw httpError(404, 'User not found.');
    res.json({ user: publicUser(rows[0]) });
}

module.exports = {
    login,
    me,
    requestSignupOtp,
    register,
    requestResetOtp,
    resetPassword,
    changePassword,
    requestAccountResetOtp,
    resetAccountPasswordWithOtp,
    updateProfile,
};
