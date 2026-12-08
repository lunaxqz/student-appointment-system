-- Adds `rejection_reason` to appointments so staff/admin feedback is stored directly
-- alongside the appointment record (and also logged in appointment_history.notes).
-- Safe to run more than once.

BEGIN;

ALTER TABLE appointments ADD COLUMN IF NOT EXISTS rejection_reason TEXT;

COMMIT;
