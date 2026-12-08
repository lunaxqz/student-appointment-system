const nodemailer = require('nodemailer');

let transporter;

function getTransporter() {
    if (transporter) return transporter;
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;
    if (!user || !pass) return null;

    const port = Number(process.env.SMTP_PORT || 587);
    transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port,
        secure: port === 465,
        auth: { user, pass },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
    });
    return transporter;
}

async function sendViaBrevo({ to, subject, text, html }) {
    const apiKey = process.env.BREVO_API_KEY;
    const senderEmail = process.env.BREVO_SENDER_EMAIL;
    if (!apiKey || !senderEmail) return false;

    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
            'api-key': apiKey,
            'content-type': 'application/json',
            accept: 'application/json',
        },
        body: JSON.stringify({
            sender: {
                name: process.env.BREVO_SENDER_NAME || 'WMSU Appointment',
                email: senderEmail,
            },
            to: [{ email: to }],
            subject,
            htmlContent: html,
            textContent: text,
        }),
        signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
        const body = await response.text().catch(() => '');
        throw new Error(`Brevo API error (${response.status}): ${body}`);
    }
    return true;
}

/**
 * Send a 6-digit OTP email for sign-up verification or password reset.
 * Delivery order:
 * 1. Brevo HTTPS API (port 443 — never blocked by campus Wi-Fi SMTP firewalls)
 * 2. SMTP via nodemailer (if SMTP_USER/SMTP_PASS are set)
 * 3. Server terminal log (local dev / offline fallback)
 */
async function sendOtpEmail(to, code, purpose) {
    const isReset = purpose === 'reset';
    const subject = isReset
        ? 'WMSU Appointment — Password Reset Code'
        : 'WMSU Appointment — Email Verification Code';
    const actionText = isReset
        ? 'reset your WMSU Appointment password'
        : 'verify your WMSU email and finish creating your account';

    const text = [
        `Your verification code is: ${code}`,
        '',
        `Use this code to ${actionText}. It expires in 10 minutes.`,
        'If you did not request this, you can safely ignore this email.',
    ].join('\n');

    const html = `
        <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; color: #2b1d1d;">
            <h2 style="color: #b91c1c; margin-bottom: 8px;">WMSU Appointment</h2>
            <p>Use the 6-digit code below to ${actionText}:</p>
            <div style="font-size: 28px; font-weight: 700; letter-spacing: 6px; padding: 14px 18px; background: #fdecec; color: #7f1d1d; border-radius: 8px; display: inline-block; margin: 12px 0;">
                ${code}
            </div>
            <p style="font-size: 13px; color: #6b5e5e;">This code expires in 10 minutes. If you did not request this, you can ignore this email.</p>
        </div>
    `;

    const logDevOtp = () => console.log(`[DEV OTP] (${purpose}) ${to} -> ${code}`);
    const allowFallback = process.env.OTP_DEV_FALLBACK === 'true';

    try {
        if (await sendViaBrevo({ to, subject, text, html })) return;

        const mailer = getTransporter();
        if (mailer) {
            const from = process.env.SMTP_FROM || `"WMSU Appointment" <${process.env.SMTP_USER}>`;
            await mailer.sendMail({ from, to, subject, text, html });
            return;
        }

        logDevOtp();
    } catch (err) {
        if (allowFallback) {
            console.error('[OTP MAIL FALLBACK] Email send failed, logging OTP to terminal:', err.message);
            logDevOtp();
            return;
        }
        throw err;
    }
}

module.exports = { sendOtpEmail };
