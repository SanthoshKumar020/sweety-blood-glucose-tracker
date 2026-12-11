// Seed script: creates the demo user and a month of sample readings.
// Run: npm run seed   (needs DATABASE_URL in server/.env, migrations applied)
// Demo login — also printed in the README:
//   email:    demo@sweety.app
//   password: Demo1234
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const bcrypt = require('bcryptjs');
const { pool } = require('../src/db');
const { todayIst } = require('../src/dates');

const SLOTS = ['Morning (fasting)', 'After breakfast', 'After lunch', 'After dinner'];

// A fixed, realistic set of values so the seeded reports and chart look
// like a real month. Indexed by day-of-month, so the seed is the same on
// every run (and re-running it does not duplicate anything).
const SAMPLE = {
  1: [118, 165, 142, 128], 2: [112, 158, 139, 121], 3: [124, 172, 151, 134],
  4: [109, 149, 133, 118], 5: [121, 168, 147, 129], 6: [115, 161, 144, 126],
  7: [128, 178, 155, 138], 8: [111, 154, 136, 122], 9: [119, 166, 148, 130],
  10: [107, 146, 131, 116], 11: [122, 171, 152, 133], 12: [116, 159, 141, 124],
  13: [126, 176, 158, 139], 14: [110, 151, 135, 120], 15: [120, 164, 146, 128],
  16: [113, 157, 140, 123], 17: [125, 173, 153, 136], 18: [108, 148, 132, 117],
  19: [117, 162, 143, 125], 20: [123, 169, 150, 131], 21: [112, 155, 138, 121],
  22: [119, 167, 149, 130], 23: [127, 175, 156, 137], 24: [114, 158, 141, 124],
  25: [121, 168, 147, 129], 26: [109, 150, 134, 118], 27: [118, 163, 145, 127],
  28: [124, 171, 152, 133], 29: [111, 153, 137, 120], 30: [120, 165, 146, 128],
  31: [115, 160, 142, 125],
};

function dateStr(year, month, day) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

async function main() {
  const passwordHash = await bcrypt.hash('Demo1234', 10);
  const { rows } = await pool.query(
    `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)
     ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
     RETURNING id, name, email`,
    ['Demo User', 'demo@sweety.app', passwordHash]
  );
  const userId = rows[0].id;

  // Demo doctor: can view patients' readings (read-only) but cannot add,
  // edit or delete them. Also printed in the README.
  //   email:    doctor@sweety.app
  //   password: Demo1234
  const doctorHash = await bcrypt.hash('Demo1234', 10);
  const doctorRows = await pool.query(
    `INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, 'doctor')
     ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, role = 'doctor'
     RETURNING id`,
    ['Dr Demo', 'doctor@sweety.app', doctorHash]
  );
  const doctorId = doctorRows.rows[0].id;
  console.log('Seeded demo doctor doctor@sweety.app (password Demo1234).');

  // The demo patient is assigned to the demo doctor, so the doctor view
  // has a patient to show on first login. Re-running the seed never
  // duplicates the assignment.
  await pool.query(
    `INSERT INTO assignments (doctor_id, patient_id) VALUES ($1, $2)
     ON CONFLICT DO NOTHING`,
    [doctorId, userId]
  );

  const today = todayIst();
  const [y, m] = today.split('-').map(Number);
  // Seed the previous month in full, plus this month up to today, so the
  // daily, month-to-date and monthly reports all have data on first login.
  const prevMonth = m === 1 ? { y: y - 1, m: 12 } : { y, m: m - 1 };
  const daysInPrev = new Date(Date.UTC(prevMonth.y, prevMonth.m, 0)).getDate();
  const dayToday = Number(today.slice(8, 10));

  let inserted = 0;
  for (const { y: yy, m: mm, upto } of [
    { y: prevMonth.y, m: prevMonth.m, upto: daysInPrev },
    { y, m, upto: dayToday },
  ]) {
    for (let d = 1; d <= upto; d += 1) {
      const values = SAMPLE[d] || [115, 160, 142, 125];
      for (let i = 0; i < SLOTS.length; i += 1) {
        const done = await pool.query(
          `INSERT INTO readings (user_id, date, slot, value) VALUES ($1, $2, $3, $4)
           ON CONFLICT (user_id, date, slot) DO NOTHING`,
          [userId, dateStr(yy, mm, d), SLOTS[i], values[i]]
        );
        inserted += done.rowCount;
      }
    }
  }
  console.log(`Seeded demo user demo@sweety.app (password Demo1234) with ${inserted} new readings.`);
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
