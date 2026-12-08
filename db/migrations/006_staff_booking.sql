-- Tracks who created an appointment (`booked_by`) so staff can book appointments
-- for themselves (with other faculty/colleges) or on behalf of a student.
-- Safe to run more than once.

BEGIN;

ALTER TABLE appointments ADD COLUMN IF NOT EXISTS booked_by INTEGER REFERENCES users(user_id);

UPDATE appointments SET booked_by = student_id WHERE booked_by IS NULL;

CREATE INDEX IF NOT EXISTS idx_appointments_booked_by ON appointments(booked_by);

COMMIT;
