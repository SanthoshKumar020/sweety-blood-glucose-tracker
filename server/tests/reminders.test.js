// BullMQ daily-reminder tests. The check itself is a plain function over
// the database pool, so it is tested without Redis or BullMQ: the queue
// only decides *when* it runs, not *what* it does.
//
// The brief's rule: a reminder for users with FEWER THAN 4 readings that
// day, stating how many they logged. A patient with all 4 gets none.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { runReminderCheck } = require('../src/reminders');
const { buildApp, closeAllPools, register } = require('./helpers');

after(closeAllPools);

async function addReading(app, token, slot, value = 120) {
  const res = await request(app)
    .post('/api/readings')
    .set({ Authorization: `Bearer ${token}` })
    .send({ date: '2026-12-10', slot, value });
  assert.equal(res.status, 201, JSON.stringify(res.body));
}

test('reminders: one reminder for 0, 2 and 3 readings; none for 4; none on a re-run', async () => {
  const { app, pool } = buildApp();
  const asha = await register(app, 'Asha', 'asha@example.com');
  const ben = await register(app, 'Ben', 'ben@example.com');
  const cara = await register(app, 'Cara', 'cara@example.com');
  const dan = await register(app, 'Dan', 'dan@example.com');

  // Asha logged nothing; Ben 2; Cara 3; Dan all 4.
  await addReading(app, ben.token, 'Morning (fasting)', 118);
  await addReading(app, ben.token, 'After lunch', 142);
  await addReading(app, cara.token, 'Morning (fasting)', 112);
  await addReading(app, cara.token, 'After breakfast', 161);
  await addReading(app, cara.token, 'After dinner', 126);
  for (const [slot, value] of [
    ['Morning (fasting)', 120],
    ['After breakfast', 165],
    ['After lunch', 140],
    ['After dinner', 128],
  ]) {
    await addReading(app, dan.token, slot, value);
  }

  const first = await runReminderCheck(pool, '2026-12-10');
  assert.equal(first.length, 3, 'Asha, Ben and Cara get one reminder each');
  const byUser = Object.fromEntries(first.map((r) => [r.user_id, r.message]));
  assert.equal(byUser[asha.user.id], 'You logged 0 of 4 readings today.');
  assert.equal(byUser[ben.user.id], 'You logged 2 of 4 readings today.');
  assert.equal(byUser[cara.user.id], 'You logged 3 of 4 readings today.');
  assert.equal(byUser[dan.user.id], undefined, 'Dan logged all 4 — no reminder');

  // A second run on the same day creates nothing — the UNIQUE constraint
  // makes the job idempotent.
  const second = await runReminderCheck(pool, '2026-12-10');
  assert.equal(second.length, 0);

  // And each user only sees their own reminders.
  for (const [who, expected] of [
    [asha, 1],
    [ben, 1],
    [cara, 1],
    [dan, 0],
  ]) {
    const res = await request(app)
      .get('/api/reminders')
      .set({ Authorization: `Bearer ${who.token}` });
    assert.equal(res.body.reminders.length, expected, `${who.user.name} reminders`);
  }
  const ashaReminders = await request(app)
    .get('/api/reminders')
    .set({ Authorization: `Bearer ${asha.token}` });
  assert.equal(ashaReminders.body.reminders[0].type, 'daily');
  assert.equal(
    ashaReminders.body.reminders[0].message,
    'You logged 0 of 4 readings today.'
  );
});
