
-- ==========================================
-- STUDENT APPOINTMENT SCHEDULING SYSTEM
-- Complete PostgreSQL Database Schema
-- ==========================================

-- 1. USERS
CREATE TABLE users (
    user_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(20) NOT NULL
        CHECK (role IN ('student', 'staff', 'admin')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- students (set at registration)
    student_id VARCHAR(30) UNIQUE,
    course VARCHAR(100),

    -- academic college or university office of origin (students & faculty/staff)
    college VARCHAR(150) NOT NULL DEFAULT '',

    -- faculty / staff profile (shown on Find Faculty)
    title VARCHAR(100) NOT NULL DEFAULT '',
    dept VARCHAR(100) NOT NULL DEFAULT '',
    bio TEXT NOT NULL DEFAULT ''
);

-- 2. SERVICES
CREATE TABLE services (
    service_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    service_name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3. STAFF-SERVICE ASSIGNMENTS
CREATE TABLE staff_services (
    staff_id INTEGER NOT NULL REFERENCES users(user_id),
    service_id INTEGER NOT NULL REFERENCES services(service_id),
    PRIMARY KEY (staff_id, service_id)
);

-- 4. STAFF AVAILABILITY
-- A block repeats every week: e.g. weekday 1 (Monday), 09:00 to 12:00 campus time.
-- It is split into 30-minute slots that students can book. Blocks that already have
-- appointments are switched off (is_available = FALSE) instead of deleted, to keep history.
CREATE TABLE availability (
    availability_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    staff_id INTEGER NOT NULL,
    service_id INTEGER NOT NULL,
    weekday SMALLINT NOT NULL CHECK (weekday BETWEEN 0 AND 6),  -- 0 = Sunday ... 6 = Saturday
    start_clock TIME NOT NULL,
    end_clock TIME NOT NULL,
    is_available BOOLEAN NOT NULL DEFAULT TRUE,

    FOREIGN KEY (staff_id, service_id)
        REFERENCES staff_services(staff_id, service_id),

    CHECK (end_clock > start_clock)
);

-- 5. APPOINTMENTS
CREATE TABLE appointments (
    appointment_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    student_id INTEGER NOT NULL REFERENCES users(user_id),
    booked_by INTEGER REFERENCES users(user_id),
    availability_id INTEGER NOT NULL
        REFERENCES availability(availability_id),
    appointment_date TIMESTAMPTZ NOT NULL,
    duration_minutes SMALLINT NOT NULL DEFAULT 30 CHECK (duration_minutes IN (30, 60)),
    meeting_mode VARCHAR(20) NOT NULL DEFAULT 'in_person' CHECK (meeting_mode IN ('in_person', 'online')),
    meeting_platform VARCHAR(100) NOT NULL DEFAULT '',
    meeting_location VARCHAR(200) NOT NULL DEFAULT '',
    reason TEXT,
    rejection_reason TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN (
            'pending',
            'approved',
            'rejected',
            'cancelled',
            'completed'
        )),
    reviewed_by INTEGER REFERENCES users(user_id),
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 6. APPOINTMENT STATUS HISTORY
CREATE TABLE appointment_history (
    history_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    appointment_id INTEGER NOT NULL
        REFERENCES appointments(appointment_id),
    changed_by INTEGER REFERENCES users(user_id),
    old_status VARCHAR(20),
    new_status VARCHAR(20) NOT NULL
        CHECK (new_status IN (
            'pending',
            'approved',
            'rejected',
            'cancelled',
            'completed'
        )),
    notes TEXT,
    changed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ==========================================
-- INDEXES
-- ==========================================

CREATE INDEX idx_appointments_student
    ON appointments(student_id);

CREATE INDEX idx_appointments_availability
    ON appointments(availability_id);

CREATE INDEX idx_appointments_status
    ON appointments(status);

CREATE INDEX idx_availability_staff_day
    ON availability(staff_id, weekday);

-- Database-level guard against double booking: one pending/approved appointment per slot.
CREATE UNIQUE INDEX uq_appointments_active_slot
    ON appointments(availability_id, appointment_date)
    WHERE status IN ('pending', 'approved');

CREATE INDEX idx_appointment_history_appointment
    ON appointment_history(appointment_id);

-- 7. EMAIL OTPS (sign-up verification & password reset)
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
