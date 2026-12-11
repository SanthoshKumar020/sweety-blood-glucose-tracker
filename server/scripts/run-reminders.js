// Run the daily reminder check once, on demand.
// Usage: npm run reminders   (or: node scripts/run-reminders.js [YYYY-MM-DD])
// Useful for trying the feature without waiting for 20:00 IST, and for
// verifying it by hand. Safe to run repeatedly: the UNIQUE constraint
// means a second run on the same day creates no duplicates.
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { pool } = require('../src/db');
const { runReminderCheck } = require('../src/reminders');

async function main() {
  const date = process.argv[2] || undefined;
  const created = await runReminderCheck(pool, date);
  console.log(`Reminder check done: ${created.length} reminder(s) created.`);
  for (const r of created) {
    console.log(`  user ${r.user_id} — ${r.date instanceof Date ? r.date.toISOString().slice(0, 10) : r.date}: ${r.message}`);
  }
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
