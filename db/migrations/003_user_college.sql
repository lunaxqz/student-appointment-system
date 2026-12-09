-- Adds a dedicated `college` (college or university office of origin) column to users
-- so faculty/staff and students can be accurately grouped and filtered by WMSU college/office.
-- Safe to run more than once.

BEGIN;

ALTER TABLE users ADD COLUMN IF NOT EXISTS college VARCHAR(150) NOT NULL DEFAULT '';

-- Backfill existing demo staff rows that only had `dept` populated before this migration.
UPDATE users SET college = 'College of Computing Studies', dept = 'Department of Computer Science'
WHERE email = 'reyes@wmsu.edu.ph' AND college = '';

UPDATE users SET college = 'Office of the University Registrar', dept = 'Enrollment & Records Division'
WHERE email = 'santos@wmsu.edu.ph' AND college = '';

UPDATE users SET college = 'Office of Student Affairs', dept = 'Guidance and Counseling Center'
WHERE email = 'cruz@wmsu.edu.ph' AND college = '';

UPDATE users SET college = 'College of Engineering', dept = 'Department of Civil Engineering'
WHERE email = 'delacruz@wmsu.edu.ph' AND college = '';

UPDATE users SET college = 'College of Liberal Arts', dept = 'Department of Accountancy and Economics'
WHERE email = 'villanueva@wmsu.edu.ph' AND college = '';

UPDATE users SET college = 'Office of the University Registrar', dept = 'Transcript & Credentials Unit'
WHERE email = 'mendoza@wmsu.edu.ph' AND college = '';

UPDATE users SET college = 'Office of Student Financial Assistance', dept = 'Scholarships & Grants Unit'
WHERE email = 'garcia@wmsu.edu.ph' AND college = '';

UPDATE users SET college = 'University Library', dept = 'Research & Readers Services'
WHERE email = 'ramos@wmsu.edu.ph' AND college = '';

UPDATE users SET college = 'Information Technology Office', dept = 'Systems & Network Support'
WHERE email = 'aquino@wmsu.edu.ph' AND college = '';

UPDATE users SET college = 'University Health Services Unit', dept = 'Campus Medical Clinic'
WHERE email = 'bautista@wmsu.edu.ph' AND college = '';

UPDATE users SET college = 'Career and Placement Office', dept = 'Student Career Development'
WHERE email = 'lim@wmsu.edu.ph' AND college = '';

UPDATE users SET college = 'Office of Student Affairs', dept = 'Guidance and Counseling Center'
WHERE email = 'flores@wmsu.edu.ph' AND college = '';

UPDATE users SET college = 'College of Computing Studies'
WHERE email = 'marksantos@wmsu.edu.ph' AND college = '';

CREATE INDEX IF NOT EXISTS idx_users_college ON users(college);

COMMIT;
