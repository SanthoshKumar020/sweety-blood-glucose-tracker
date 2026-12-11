// Regression tests for the asyncHandler wrapper: Express 4 does not forward
// rejected promises from async route handlers to the error middleware, so
// a database error in an unprotected handler used to hang the request.
// These tests stub the database to throw and expect the central error
// handler's clean 500 JSON instead of a hang.
process.env.JWT_SECRET = 'test-secret-only-for-tests';
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { buildApp, closeAllPools, register } = require('./helpers');

after(closeAllPools);

const GENERIC_500 = { error: 'Something went wrong. Please try again.' };

async function appWithBrokenDb() {
  const { app, pool } = buildApp();
  const { token } = await register(app, 'Asha', 'asha@example.com');
  // From here on every database call fails, as if PostgreSQL went away.
  pool.query = async () => {
    throw new Error('simulated database failure');
  };
  return { app, token };
}

test('reports: a database error on GET /api/reports/daily returns a clean 500, not a hang', async () => {
  const { app, token } = await appWithBrokenDb();
  const res = await request(app)
    .get('/api/reports/daily')
    .set('Authorization', `Bearer ${token}`)
    .timeout(5000);
  assert.equal(res.status, 500);
  assert.deepEqual(res.body, GENERIC_500);
});

test('readings: a database error on GET /api/readings returns a clean 500, not a hang', async () => {
  const { app, token } = await appWithBrokenDb();
  const res = await request(app)
    .get('/api/readings')
    .set('Authorization', `Bearer ${token}`)
    .timeout(5000);
  assert.equal(res.status, 500);
  assert.deepEqual(res.body, GENERIC_500);
});

test('auth: a database error on POST /api/auth/login returns a clean 500, not a hang', async () => {
  const { app, pool } = buildApp();
  pool.query = async () => {
    throw new Error('simulated database failure');
  };
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email: 'asha@example.com', password: 'Password123' })
    .timeout(5000);
  assert.equal(res.status, 500);
  assert.deepEqual(res.body, GENERIC_500);
});
