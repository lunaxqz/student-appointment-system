// Fills an empty database with demo data: services, faculty/staff with their services and weekly availability,
// a demo student and the demo admin. Safe to run again: it only adds what is missing and never changes existing accounts.
// Usage:  npm run seed-demo      (development only)
//
// Schedule blocks are [weekday, start, end] in campus time. weekday: 0 = Sunday ... 6 = Saturday.
// Each block is cut into 30-minute slots students can book, so keep times on :00 / :30.
const bcrypt = require('bcryptjs');
const pool = require('../db');
const withTransaction = require('../utils/transaction');
const ensureDemoAdmin = require('../utils/demoAdmin');
const ensureSchema = require('../utils/ensureSchema');

const SERVICES = [
    ['Academic Advising', 'Course planning, thesis guidance and academic standing.'],
    ['Registrar Services', 'Enrollment, records, transcripts and clearance.'],
    ['Counseling', 'Confidential counseling and student wellness support.'],
    ['Financial Aid', 'Tuition assistance, payment plans and financial concerns.'],
    ['Career Services', 'Resume reviews, internships and job-readiness coaching.'],
    ['Library Services', 'Research help, borrowing and thesis resources.'],
    ['IT Help Desk', 'Student portal, campus Wi-Fi and account access issues.'],
    ['Health Services', 'Campus clinic consultations and medical certificates.'],
];

// `offers` lists every service the person provides, each with its own weekly blocks.
const STAFF = [
    { name: 'Dr. Maria Reyes', email: 'reyes@wmsu.edu.ph', title: 'Associate Professor',
      college: 'College of Computing Studies', dept: 'Department of Computer Science',
      bio: 'Thesis advising, research mentoring, and academic planning for BSCS & BSIT students.',
      offers: { 'Academic Advising': [[1, '09:00', '12:00'], [3, '13:00', '16:00']] } },
    { name: 'Mr. Jun Santos', email: 'santos@wmsu.edu.ph', title: 'Registrar Officer',
      college: 'Office of the University Registrar', dept: 'Enrollment & Records Division',
      bio: 'Enrollment, academic records, and university clearance.',
      offers: { 'Registrar Services': [[2, '09:00', '11:30'], [4, '09:00', '11:30']] } },
    { name: 'Ms. Lea Cruz', email: 'cruz@wmsu.edu.ph', title: 'Guidance Counselor',
      college: 'Office of Student Affairs', dept: 'Guidance and Counseling Center',
      bio: 'Confidential counseling, academic adjustment, and student wellness.',
      offers: { 'Counseling': [[1, '10:00', '12:00'], [5, '13:00', '15:00']] } },

    { name: 'Prof. Antonio Dela Cruz', email: 'delacruz@wmsu.edu.ph', title: 'Professor',
      college: 'College of Engineering', dept: 'Department of Civil Engineering',
      bio: 'Engineering curriculum advising, subject loads, and shifting programs.',
      offers: { 'Academic Advising': [[2, '13:00', '16:00'], [4, '13:00', '16:00']] } },
    { name: 'Dr. Carmela Villanueva', email: 'villanueva@wmsu.edu.ph', title: 'Assistant Professor',
      college: 'College of Liberal Arts', dept: 'Department of Accountancy and Economics',
      bio: 'Academic advising for CLA students and career coaching for graduating batches.',
      offers: { 'Academic Advising': [[3, '09:00', '12:00']], 'Career Services': [[5, '09:00', '12:00']] } },
    { name: 'Prof. Clarissa Navarro', email: 'navarro@wmsu.edu.ph', title: 'Clinical Instructor',
      college: 'College of Nursing', dept: 'Department of Nursing',
      bio: 'BSN clinical placement advising, RLE schedules, and academic standing.',
      offers: { 'Academic Advising': [[2, '09:00', '12:00'], [4, '13:00', '16:00']] } },
    { name: 'Dr. Eduardo Tan', email: 'tan@wmsu.edu.ph', title: 'Professor',
      college: 'College of Science and Mathematics', dept: 'Department of Biology & Chemistry',
      bio: 'Undergraduate thesis advising, laboratory safety, and science electives.',
      offers: { 'Academic Advising': [[1, '13:00', '16:00'], [5, '09:00', '12:00']] } },
    { name: 'Prof. Marisol Enriquez', email: 'enriquez@wmsu.edu.ph', title: 'Associate Professor',
      college: 'College of Teacher Education', dept: 'Department of Secondary Education',
      bio: 'Practice teaching advising, BEED/BSED major selection, and LET preparation.',
      offers: { 'Academic Advising': [[2, '10:00', '12:00'], [4, '10:00', '12:00']] } },
    { name: 'Ms. Rhea Mendoza', email: 'mendoza@wmsu.edu.ph', title: 'Records Evaluator',
      college: 'Office of the University Registrar', dept: 'Transcript & Credentials Unit',
      bio: 'Transcript requests, grade corrections, and diploma processing.',
      offers: { 'Registrar Services': [[1, '13:00', '16:00'], [3, '09:00', '11:30'], [5, '09:00', '11:30']] } },
    { name: 'Mr. Paolo Garcia', email: 'garcia@wmsu.edu.ph', title: 'Financial Aid Officer',
      college: 'Office of Student Financial Assistance', dept: 'Scholarships & Grants Unit',
      bio: 'Scholarships, tuition discounts, and installment arrangements.',
      offers: { 'Financial Aid': [[1, '09:00', '12:00'], [2, '13:00', '16:00'], [4, '09:00', '12:00']] } },
    { name: 'Ms. Isabel Ramos', email: 'ramos@wmsu.edu.ph', title: 'University Librarian',
      college: 'University Library', dept: 'Research & Readers Services',
      bio: 'Research consultations, thesis repository, and library accounts.',
      offers: { 'Library Services': [[2, '09:00', '12:00'], [4, '13:00', '16:00']], 'IT Help Desk': [[6, '09:00', '11:00']] } },
    { name: 'Mr. Daniel Aquino', email: 'aquino@wmsu.edu.ph', title: 'Systems Administrator',
      college: 'Information Technology Office', dept: 'Systems & Network Support',
      bio: 'Portal logins, campus email, and Wi-Fi troubleshooting.',
      offers: { 'IT Help Desk': [[1, '13:00', '16:00'], [3, '13:00', '16:00'], [5, '09:00', '12:00']] } },
    { name: 'Dr. Sofia Bautista', email: 'bautista@wmsu.edu.ph', title: 'University Physician',
      college: 'University Health Services Unit', dept: 'Campus Medical Clinic',
      bio: 'General consultations, health clearances, and medical certificates.',
      offers: { 'Health Services': [[1, '08:00', '11:00'], [3, '08:00', '11:00'], [5, '14:00', '16:30']] } },
    { name: 'Mr. Ramon Lim', email: 'lim@wmsu.edu.ph', title: 'Career Development Officer',
      college: 'Career and Placement Office', dept: 'Student Career Development',
      bio: 'Resume clinics, mock interviews, and internship placement.',
      offers: { 'Career Services': [[2, '10:00', '12:00'], [4, '14:00', '17:00']] } },
    { name: 'Mr. Miguel Flores', email: 'flores@wmsu.edu.ph', title: 'Guidance Counselor',
      college: 'Office of Student Affairs', dept: 'Guidance and Counseling Center',
      bio: 'Peer and stress counseling, with extended Wednesday hours.',
      offers: { 'Counseling': [[3, '09:00', '12:00'], [5, '09:00', '11:00']] } },
];

async function main() {
    const force = process.argv.includes('--force');
    if (process.env.NODE_ENV === 'production' && !force) {
        throw new Error('Refusing to add demo accounts in production. Pass --force to override.');
    }

    await ensureSchema();
    await ensureDemoAdmin({ force });
    const staffHash = await bcrypt.hash('staff123', 10);
    const studentHash = await bcrypt.hash('student123', 10);

    let added = 0;
    await withTransaction(async (client) => {
        const serviceIds = {};
        for (const [name, description] of SERVICES) {
            // Adds the service, or fills in its description if it exists without one. Never overwrites an edited description.
            const { rows } = await client.query(
                `INSERT INTO services (service_name, description) VALUES ($1, $2)
                 ON CONFLICT (service_name) DO UPDATE SET description = COALESCE(NULLIF(services.description, ''), EXCLUDED.description)
                 RETURNING service_id`,
                [name, description]
            );
            serviceIds[name] = rows[0].service_id;
        }

        for (const s of STAFF) {
            const created = await client.query(
                `INSERT INTO users (full_name, email, password_hash, role, title, college, dept, bio)
                 VALUES ($1, $2, $3, 'staff', $4, $5, $6, $7)
                 ON CONFLICT (email) DO NOTHING RETURNING user_id`,
                [s.name, s.email, staffHash, s.title, s.college || '', s.dept, s.bio]
            );
            if (!created.rows[0]) continue; // already exists: leave it and its schedule alone
            const staffId = created.rows[0].user_id;
            added += 1;
            for (const [service, blocks] of Object.entries(s.offers)) {
                await client.query('INSERT INTO staff_services (staff_id, service_id) VALUES ($1, $2)', [staffId, serviceIds[service]]);
                for (const [weekday, start, end] of blocks) {
                    await client.query(
                        'INSERT INTO availability (staff_id, service_id, weekday, start_clock, end_clock) VALUES ($1, $2, $3, $4, $5)',
                        [staffId, serviceIds[service], weekday, start, end]
                    );
                }
            }
        }

        await client.query(
            `INSERT INTO users (full_name, email, password_hash, role, student_id, course, college)
             VALUES ('Mark Santos', 'marksantos@wmsu.edu.ph', $1, 'student', '2023-00001', 'BS Computer Science', 'College of Computing Studies')
             ON CONFLICT (email) DO NOTHING`,
            [studentHash]
        );
    });
    console.log(`Demo data ready (${added} new staff added, ${SERVICES.length} services available).`);
    console.log('  admin@wmsu.edu.ph / admin123');
    console.log('  staff: reyes@, santos@, cruz@, delacruz@, villanueva@, mendoza@, garcia@, ramos@, aquino@, bautista@, lim@, flores@wmsu.edu.ph / staff123');
    console.log('  student: marksantos@wmsu.edu.ph / student123');
}

main()
    .catch((err) => { console.error('Could not seed demo data:', err.message); process.exitCode = 1; })
    .finally(() => pool.end());
