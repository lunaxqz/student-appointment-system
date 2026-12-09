-- Adds meeting duration (30 or 60 minutes) and venue/modality details (in-person vs online + platform/location)
-- to appointments. Safe to run more than once.

BEGIN;

ALTER TABLE appointments ADD COLUMN IF NOT EXISTS duration_minutes SMALLINT NOT NULL DEFAULT 30;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS meeting_mode VARCHAR(20) NOT NULL DEFAULT 'in_person';
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS meeting_platform VARCHAR(100) NOT NULL DEFAULT '';
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS meeting_location VARCHAR(200) NOT NULL DEFAULT '';

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'appointments_duration_check') THEN
        ALTER TABLE appointments ADD CONSTRAINT appointments_duration_check CHECK (duration_minutes IN (30, 60));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'appointments_meeting_mode_check') THEN
        ALTER TABLE appointments ADD CONSTRAINT appointments_meeting_mode_check CHECK (meeting_mode IN ('in_person', 'online'));
    END IF;
END $$;

COMMIT;
