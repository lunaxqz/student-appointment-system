const crypto = require('crypto');
const pool = require('../db');
const httpError = require('./httpError');
const { sendOtpEmail } = require('./mailer');

const WMSU_DOMAIN = '@wmsu.edu.ph';
const OTP_EXPIRY_MINUTES = 10;
const RESEND_COOLDOWN_SECONDS = 60;
const MAX_ATTEMPTS = 5;

let tableReadyPromise = null;

function isWmsuEmail(email) {
    return typeof email === 'string' && email.trim().toLowerCase().endsWith(WMSU_DOMAIN);
}

function hashOtp(email, purpose, code) {
    return crypto
        .createHash('sha256')
        .update(`${email}:${purpose}:${code}`)
        .digest('hex');
}

function hashesEqual(a, b) {
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Lazily ensures `email_otps` exists so local setups work even before running SQL migrations.
 */
async function ensureOtpTable() {
    if (!tableReadyPromise) {
        tableReadyPromise = pool.query(`
            CREATE TABLE IF NOT EXISTS email_otps (
                otp_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                email VARCHAR(150) NOT NULL,
                purpose VARCHAR(20) NOT NULL CHECK (purpose IN ('signup', 'reset')),
                code_hash TEXT NOT NULL,
                attempts SMALLINT NOT NULL DEFAULT 0,
                expires_at TIMESTAMPTZ NOT NULL,
                consumed_at TIMESTAMPTZ,
                created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE INDEX IF NOT EXISTS idx_email_otps_lookup
                ON email_otps (email, purpose, created_at DESC);
        `).catch((err) => {
            tableReadyPromise = null;
            throw err;
        });
    }
    return tableReadyPromise;
}

async function issueOtp(rawEmail, purpose) {
    const email = String(rawEmail).trim().toLowerCase();
    await ensureOtpTable();

    const { rows: recent } = await pool.query(
        `SELECT created_at FROM email_otps
         WHERE email = $1 AND purpose = $2
         ORDER BY created_at DESC
         LIMIT 1`,
        [email, purpose]
    );

    if (recent[0]) {
        const elapsedSeconds = (Date.now() - new Date(recent[0].created_at).getTime()) / 1000;
        if (elapsedSeconds < RESEND_COOLDOWN_SECONDS) {
            const wait = Math.ceil(RESEND_COOLDOWN_SECONDS - elapsedSeconds);
            throw httpError(429, `Please wait ${wait}s before requesting another code.`);
        }
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const codeHash = hashOtp(email, purpose, code);

    await pool.query(
        `INSERT INTO email_otps (email, purpose, code_hash, expires_at)
         VALUES ($1, $2, $3, NOW() + ($4 * INTERVAL '1 minute'))`,
        [email, purpose, codeHash, OTP_EXPIRY_MINUTES]
    );

    await sendOtpEmail(email, code, purpose);
    return { cooldownSeconds: RESEND_COOLDOWN_SECONDS };
}

async function verifyAndConsumeOtp(rawEmail, purpose, rawCode) {
    const email = String(rawEmail).trim().toLowerCase();
    const code = String(rawCode || '').trim();
    if (!/^\d{6}$/.test(code)) {
        throw httpError(400, 'Enter the 6-digit verification code.');
    }

    await ensureOtpTable();

    const { rows } = await pool.query(
        `SELECT otp_id, code_hash, attempts, expires_at
         FROM email_otps
         WHERE email = $1 AND purpose = $2 AND consumed_at IS NULL
         ORDER BY created_at DESC
         LIMIT 1`,
        [email, purpose]
    );

    const record = rows[0];
    if (!record) {
        throw httpError(400, 'No active verification code found. Please request a new one.');
    }

    if (new Date(record.expires_at).getTime() <= Date.now()) {
        throw httpError(400, 'Verification code has expired. Please request a new one.');
    }

    if (record.attempts >= MAX_ATTEMPTS) {
        throw httpError(429, 'Too many incorrect attempts. Please request a new code.');
    }

    const expectedHash = hashOtp(email, purpose, code);
    if (!hashesEqual(expectedHash, record.code_hash)) {
        await pool.query(
            'UPDATE email_otps SET attempts = attempts + 1 WHERE otp_id = $1',
            [record.otp_id]
        );
        const remaining = MAX_ATTEMPTS - (record.attempts + 1);
        throw httpError(
            400,
            remaining > 0
                ? `Invalid verification code (${remaining} ${remaining === 1 ? 'try' : 'tries'} left).`
                : 'Too many incorrect attempts. Please request a new code.'
        );
    }

    await pool.query(
        'UPDATE email_otps SET consumed_at = NOW() WHERE otp_id = $1',
        [record.otp_id]
    );
}

module.exports = {
    WMSU_DOMAIN,
    isWmsuEmail,
    issueOtp,
    verifyAndConsumeOtp,
};
