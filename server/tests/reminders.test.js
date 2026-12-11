// BullMQ daily-reminder tests. The check itself is a plain function over
// the database pool, so it is tested without Redis or BullMQ: the queue
// only decides *when* it runs, not *what* it does.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { runReminderCheck } = require('../src/reminders');
const { buildApp, closeAllPools, register } = require('./helpers');

after(closeAllPools);

test('reminders: one reminder for a patient with no reading today, none on a re-run', async () => {
  const { app, pool } = buildApp();
  const { token } = await register(app, 'Asha', 'asha@example.com');
  const { token: tokenB } = await register(app, 'Ben', 'ben@example.com');

  // Ben logged a reading today; Asha did not.
  await request(app)
    .post('/api/readings')
    .set({ Authorization: `Bearer ${tokenB}` })
    .send({ date: '2026-12-10', slot: 'Morning (fasting)', value: 120 });

  const first = await runReminderCheck(pool, '2026-12-10');
  assert.equal(first.length, 1, 'only Asha gets a reminder');
  assert.equal(first[0].message, 'You have not logged a reading today yet.');

  // A second run on the same day creates nothing — the UNIQUE constraint
  // makes the job idempotent.
  const second = await runReminderCheck(pool, '2026-12-10');
  assert.equal(second.length, 0);

  // And each user only sees their own reminders.
  const asha = await request(app).get('/api/reminders').set({ Authorization: `Bearer ${token}` });
  assert.equal(asha.body.reminders.length, 1);
  assert.equal(asha.body.reminders[0].type, 'daily');
  const ben = await request(app).get('/api/reminders').set({ Authorization: `Bearer ${tokenB}` });
  assert.equal(ben.body.reminders.length, 0);
});
