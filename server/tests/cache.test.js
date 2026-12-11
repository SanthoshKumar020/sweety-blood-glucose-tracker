// Redis report-cache tests: the cache is exercised through a small
// in-memory stand-in for the ioredis client, so `npm test` needs no
// Redis server. The real cache code paths (get / set / invalidate) run
// against it.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { ReportCache } = require('../src/cache');
const { buildApp, closeAllPools, register, FakeRedis } = require('./helpers');

after(closeAllPools);

test('cache: a report is served from cache on the second request', async () => {
  const fake = new FakeRedis();
  const { app, pool } = buildApp(new ReportCache(fake));
  const { token } = await register(app, 'Asha', 'asha@example.com');
  const auth = { Authorization: `Bearer ${token}` };

  await request(app).post('/api/readings').set(auth).send({ date: '2026-12-10', slot: 'Morning (fasting)', value: 100 });
  const first = await request(app).get('/api/reports/daily?date=2026-12-10').set(auth);
  assert.equal(first.body.count, 1);
  assert.equal(first.body.average, 100);
  assert.equal(fake.sets, 1, 'first request stores the report in the cache');

  // Delete the reading straight from the database: if the second response
  // still shows it, the data came from the cache, not PostgreSQL.
  await pool.query('DELETE FROM readings');
  const second = await request(app).get('/api/reports/daily?date=2026-12-10').set(auth);
  assert.equal(second.body.count, 1);
  assert.equal(second.body.average, 100);
  assert.equal(fake.sets, 1, 'second request did not recompute the report');
});

test('cache: a reading write invalidates the cached report', async () => {
  const fake = new FakeRedis();
  const { app } = buildApp(new ReportCache(fake));
  const { token } = await register(app, 'Asha', 'asha@example.com');
  const auth = { Authorization: `Bearer ${token}` };

  await request(app).post('/api/readings').set(auth).send({ date: '2026-12-10', slot: 'Morning (fasting)', value: 100 });
  const before = await request(app).get('/api/reports/daily?date=2026-12-10').set(auth);
  assert.equal(before.body.average, 100);
  assert.equal(fake.sets, 1);

  // A new reading for the same day must drop the cached report: the next
  // read recomputes and shows both readings.
  await request(app).post('/api/readings').set(auth).send({ date: '2026-12-10', slot: 'After lunch', value: 200 });
  const after = await request(app).get('/api/reports/daily?date=2026-12-10').set(auth);
  assert.equal(after.body.count, 2);
  assert.equal(after.body.average, 150);
  assert.equal(fake.sets, 2, 'report was recomputed after invalidation');
});
