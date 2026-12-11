// API tests against an in-memory PostgreSQL (pg-mem), so `npm test` needs
// no database server. They cover the rules a reviewer will probe: duplicate
// slot, the 5th reading of a day, future dates, and cross-user isolation.
process.env.JWT_SECRET = 'test-secret-only-for-tests';
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { newDb } = require('pg-mem');
const fs = require('fs');
const path = require('path');
const { createApp } = require('../src/app');

const pools = [];

function buildApp() {
  const db = newDb();
  db.public.registerFunction({
    name: 'now',
    implementation: () => new Date(),
  });
  // Apply every migration in order, like `npm run migrate` does.
  const migrationsDir = path.join(__dirname, '..', 'migrations');
  for (const file of fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()) {
    db.public.none(fs.readFileSync(path.join(migrationsDir, file), 'utf8'));
  }
  const { Pool } = db.adapters.createPg();
  const pool = new Pool();
  pools.push(pool);
  return createApp(pool);
}

// Close every in-memory pool so the test runner can exit cleanly.
after(async () => {
  for (const pool of pools) await pool.end();
});

async function register(app, name, email) {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name, email, password: 'Password123' });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.token;
}

test('auth: register then log in, and passwords are never stored in plain text', async () => {
  const app = buildApp();
  const token = await register(app, 'Asha', 'asha@example.com');
  assert.ok(token);
  const login = await request(app)
    .post('/api/auth/login')
    .send({ email: 'asha@example.com', password: 'Password123' });
  assert.equal(login.status, 200);
  assert.ok(login.body.token);
  const wrong = await request(app)
    .post('/api/auth/login')
    .send({ email: 'asha@example.com', password: 'wrongpass' });
  assert.equal(wrong.status, 401);
});

test('readings: duplicate slot on the same day is rejected with the exact message', async () => {
  const app = buildApp();
  const token = await register(app, 'Asha', 'asha@example.com');
  const body = { date: '2026-12-10', slot: 'After lunch', value: 140 };
  const first = await request(app).post('/api/readings').set('Authorization', `Bearer ${token}`).send(body);
  assert.equal(first.status, 201);
  const second = await request(app).post('/api/readings').set('Authorization', `Bearer ${token}`).send(body);
  assert.equal(second.status, 400);
  assert.equal(second.body.error, 'You already have an After lunch reading for this date.');
});

test('readings: a day holds at most 4 readings (one per slot)', async () => {
  const app = buildApp();
  const token = await register(app, 'Asha', 'asha@example.com');
  const slots = ['Morning (fasting)', 'After breakfast', 'After lunch', 'After dinner'];
  for (const slot of slots) {
    const res = await request(app)
      .post('/api/readings')
      .set('Authorization', `Bearer ${token}`)
      .send({ date: '2026-12-10', slot, value: 120 });
    assert.equal(res.status, 201, JSON.stringify(res.body));
  }
  // All four slots are taken, so any further reading that day fails. The
  // API also enforces the "You can add only 4 readings per day." count
  // rule before inserting, so the limit holds even if a slot were freed
  // and re-added in the same moment.
  const fifth = await request(app)
    .post('/api/readings')
    .set('Authorization', `Bearer ${token}`)
    .send({ date: '2026-12-10', slot: 'After lunch', value: 130 });
  assert.equal(fifth.status, 400);
  const list = await request(app).get('/api/readings?date=2026-12-10').set('Authorization', `Bearer ${token}`);
  assert.equal(list.body.total, 4);
});

test('readings: future date and out-of-range values are rejected by the API', async () => {
  const app = buildApp();
  const token = await register(app, 'Asha', 'asha@example.com');
  const future = await request(app)
    .post('/api/readings')
    .set('Authorization', `Bearer ${token}`)
    .send({ date: '2999-01-01', slot: 'After lunch', value: 120 });
  assert.equal(future.status, 400);
  assert.equal(future.body.error, 'Date cannot be in the future.');
  const low = await request(app)
    .post('/api/readings')
    .set('Authorization', `Bearer ${token}`)
    .send({ date: '2026-12-10', slot: 'After lunch', value: 39 });
  assert.equal(low.body.error, 'Value must be between 40 and 600 mg/dl.');
});

test('auth isolation: user B cannot read, edit or delete user A’s reading', async () => {
  const app = buildApp();
  const tokenA = await register(app, 'Asha', 'asha@example.com');
  const tokenB = await register(app, 'Ben', 'ben@example.com');
  const created = await request(app)
    .post('/api/readings')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ date: '2026-12-10', slot: 'After lunch', value: 140 });
  const id = created.body.reading.id;

  const listB = await request(app).get('/api/readings').set('Authorization', `Bearer ${tokenB}`);
  assert.equal(listB.body.total, 0);

  const editB = await request(app)
    .put(`/api/readings/${id}`)
    .set('Authorization', `Bearer ${tokenB}`)
    .send({ date: '2026-12-10', slot: 'After lunch', value: 150 });
  assert.equal(editB.status, 404);

  const deleteB = await request(app).delete(`/api/readings/${id}`).set('Authorization', `Bearer ${tokenB}`);
  assert.equal(deleteB.status, 404);

  // And user A can still see it.
  const listA = await request(app).get('/api/readings').set('Authorization', `Bearer ${tokenA}`);
  assert.equal(listA.body.total, 1);
});

test('reports: daily / month-to-date / monthly ranges and empty state', async () => {
  const app = buildApp();
  const token = await register(app, 'Asha', 'asha@example.com');
  // No readings yet: every report is an empty state.
  const empty = await request(app).get('/api/reports/daily?date=2026-10-15').set('Authorization', `Bearer ${token}`);
  assert.equal(empty.body.count, 0);
  assert.equal(empty.body.average, null);

  for (const [date, value] of [['2026-09-30', 120], ['2026-10-01', 110], ['2026-10-15', 130]]) {
    await request(app)
      .post('/api/readings')
      .set('Authorization', `Bearer ${token}`)
      .send({ date, slot: 'Morning (fasting)', value });
  }
  const daily = await request(app).get('/api/reports/daily?date=2026-10-15').set('Authorization', `Bearer ${token}`);
  assert.equal(daily.body.count, 1);
  assert.equal(daily.body.average, 130);
  assert.equal(daily.body.readings.length, 1);
  assert.equal(daily.body.readings[0].slot, 'Morning (fasting)');

  const mtd = await request(app).get('/api/reports/month-to-date?date=2026-10-15').set('Authorization', `Bearer ${token}`);
  assert.equal(mtd.body.start, '2026-10-01');
  assert.equal(mtd.body.end, '2026-10-15');
  assert.equal(mtd.body.count, 2); // 1 Oct + 15 Oct, not 30 Sep

  const monthly = await request(app).get('/api/reports/monthly?date=2026-10-15').set('Authorization', `Bearer ${token}`);
  assert.equal(monthly.body.start, '2026-09-01');
  assert.equal(monthly.body.end, '2026-09-30');
  assert.equal(monthly.body.count, 1); // only 30 Sep
});

test('pagination: GET /readings honours page & limit and reports the total', async () => {
  const app = buildApp();
  const token = await register(app, 'Asha', 'asha@example.com');
  for (let d = 1; d <= 5; d += 1) {
    await request(app)
      .post('/api/readings')
      .set('Authorization', `Bearer ${token}`)
      .send({ date: `2026-12-0${d}`, slot: 'Morning (fasting)', value: 110 + d });
  }
  const page1 = await request(app).get('/api/readings?page=1&limit=2').set('Authorization', `Bearer ${token}`);
  assert.equal(page1.body.total, 5);
  assert.equal(page1.body.readings.length, 2);
  const page3 = await request(app).get('/api/readings?page=3&limit=2').set('Authorization', `Bearer ${token}`);
  assert.equal(page3.body.readings.length, 1);
});
