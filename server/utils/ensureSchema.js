// Applies idempotent schema upgrades on server startup so teammates pulling new branches
// do not hit missing-column 500 errors if they haven't run the SQL migration manually yet.
const fs = require('fs');
const path = require('path');
const pool = require('../db');

const MIGRATIONS = [
    '003_user_college.sql',
    '004_rejection_reason.sql',
    '005_meeting_duration_venue.sql',
    '006_staff_booking.sql',
];

async function ensureSchema() {
    const dbDir = path.resolve(__dirname, '../../db');
    const { rows } = await pool.query("SELECT to_regclass('public.users') AS tbl");
    if (!rows[0]?.tbl) {
        const schemaSql = fs.readFileSync(path.join(dbDir, 'schema.sql'), 'utf8');
        await pool.query(schemaSql);
        console.log('Initialized fresh database schema from db/schema.sql.');
    }

    const dir = path.join(dbDir, 'migrations');
    for (const file of MIGRATIONS) {
        const sql = fs.readFileSync(path.join(dir, file), 'utf8');
        await pool.query(sql);
    }
}

module.exports = ensureSchema;
