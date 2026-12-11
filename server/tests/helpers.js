// Shared setup for the API tests: an in-memory PostgreSQL (pg-mem) with
// every migration applied, and a fake Redis client for the report cache.
process.env.JWT_SECRET = 'test-secret-only-for-tests';
const assert = require('node:assert/strict');
const request = require('supertest');
const { newDb } = require('pg-mem');
const fs = require('fs');
const path = require('path');
const { createApp } = require('../src/app');

const pools = [];

function buildApp(cache) {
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
  return { app: createApp(pool, cache ? { cache } : {}), pool };
}

async function closeAllPools() {
  for (const pool of pools) await pool.end();
}

async function register(app, name, email, role) {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name, email, password: 'Password123', role });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body;
}

// Fake Redis client: a Map with the ioredis methods the cache uses.
// Lets the cache tests run with no Redis server.
class FakeRedis {
  constructor() {
    this.store = new Map();
    this.gets = 0;
    this.sets = 0;
  }
  async get(key) {
    this.gets += 1;
    return this.store.has(key) ? this.store.get(key) : null;
  }
  async set(key, value) {
    this.sets += 1;
    this.store.set(key, value);
    return 'OK';
  }
  async keys(pattern) {
    const prefix = pattern.replace('*', '');
    return [...this.store.keys()].filter((k) => k.startsWith(prefix));
  }
  async del(...keys) {
    for (const k of keys) this.store.delete(k);
    return keys.length;
  }
  on() {}
  disconnect() {}
}

module.exports = { buildApp, closeAllPools, register, FakeRedis };
