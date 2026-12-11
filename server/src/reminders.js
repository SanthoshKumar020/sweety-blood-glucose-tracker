// Daily reminder job (BullMQ + Redis).
//
// Every day at 20:00 IST — after the last slot of the day — the job checks
// every patient and creates one persisted reminder row for each patient who
// logged fewer than 4 readings that day (the brief's example: "a daily
// reminder log for users with fewer than 4 readings"). The reminder states
// how many they logged, e.g. "You logged 2 of 4 readings today." The
// reminders live in the database (the user sees them in the app), and the
// UNIQUE (user_id, date, type) constraint makes the job idempotent: run it
// twice and there is still only one reminder per patient per day.
//
// The queue is optional, like the cache: if REDIS_URL is not set, or Redis
// is unreachable at startup, the queue is skipped and the API runs exactly
// as before. runReminderCheck is a plain function over the database pool,
// so the behaviour is unit-testable without Redis or BullMQ.
const { Queue, Worker } = require('bullmq');
const Redis = require('ioredis');
const { todayIst } = require('./dates');

const QUEUE_NAME = 'reminders';
const JOB_NAME = 'daily-reminder-check';
// 20:00 IST every day, after the dinner slot.
const DAILY_CRON = '0 20 * * *';

/**
 * Create one reminder per patient with fewer than 4 readings on `date`
 * (IST, defaults to today). The message states how many they logged.
 * Returns the rows that were newly created (empty on a re-run).
 */
async function runReminderCheck(db, date = todayIst()) {
  // How many readings each patient logged on that date. Patients with 4
  // already logged are done for the day and get no reminder.
  const { rows: patients } = await db.query(
    `SELECT u.id, COUNT(r.id)::int AS logged
     FROM users u
     LEFT JOIN readings r ON r.user_id = u.id AND r.date = $1
     WHERE u.role = 'patient'
     GROUP BY u.id`,
    [date]
  );
  const created = [];
  for (const patient of patients) {
    if (patient.logged >= 4) continue;
    const message = `You logged ${patient.logged} of 4 readings today.`;
    // ON CONFLICT DO NOTHING (no column list): the UNIQUE (user_id, date,
    // type) constraint makes a re-run a no-op. The target-less form is
    // used deliberately — it is the form pg-mem honours in tests, and real
    // PostgreSQL treats it identically here (one unique constraint).
    const done = await db.query(
      `INSERT INTO reminders (user_id, date, type, message)
       VALUES ($1, $2, 'daily', $3)
       ON CONFLICT DO NOTHING
       RETURNING id, user_id, date, type, message`,
      [patient.id, date, message]
    );
    if (done.rows.length > 0) created.push(done.rows[0]);
  }
  return created;
}

// Start the repeatable daily job. Returns { queue, worker }, or null when
// the queue is disabled (no REDIS_URL, or Redis unreachable).
async function startReminderQueue(db) {
  if (!process.env.REDIS_URL) {
    console.log('Reminder queue disabled: REDIS_URL is not set.');
    return null;
  }
  const connection = new Redis(process.env.REDIS_URL, {
    maxRetriesPerRequest: null, // BullMQ requires this
    enableReadyCheck: false,
  });
  try {
    // Fail fast if Redis is not reachable — never hang the API on a dead queue.
    await Promise.race([
      connection.ping(),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Redis ping timed out')), 2000)
      ),
    ]);
  } catch (err) {
    console.log(`Reminder queue disabled: Redis is unreachable (${err.message}).`);
    connection.disconnect();
    return null;
  }
  const queue = new Queue(QUEUE_NAME, { connection });
  const worker = new Worker(
    QUEUE_NAME,
    async (job) => {
      if (job.name === JOB_NAME) {
        const created = await runReminderCheck(db);
        console.log(`Reminder check: ${created.length} reminder(s) created.`);
      }
    },
    { connection }
  );
  worker.on('failed', (job, err) => {
    console.error('Reminder job failed:', err.message);
  });
  // BullMQ v6 schedules repeats through a Job Scheduler (the old `repeat`
  // option on queue.add runs the job once and does not repeat — verified
  // by inspection: no scheduler existed after the old call). Upserting
  // with a fixed id is safe to run on every server start: it creates the
  // scheduler once and updates it if it already exists. The first job is
  // created delayed until the next 20:00 IST; to see a reminder sooner,
  // run `npm run reminders`.
  await queue.upsertJobScheduler(
    'daily-reminder',
    { pattern: DAILY_CRON, tz: 'Asia/Kolkata' },
    { name: JOB_NAME, data: {} }
  );
  console.log(`Reminder queue started: ${JOB_NAME} daily at 20:00 IST.`);
  return { queue, worker };
}

module.exports = { runReminderCheck, startReminderQueue, QUEUE_NAME, JOB_NAME, DAILY_CRON };
