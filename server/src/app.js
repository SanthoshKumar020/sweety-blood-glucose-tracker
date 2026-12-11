const express = require('express');
const cors = require('cors');
const { createCacheFromEnv } = require('./cache');
const authRoutes = require('./routes/auth');
const readingsRoutes = require('./routes/readings');
const reportsRoutes = require('./routes/reports');
const remindersRoutes = require('./routes/reminders');
const doctorRoutes = require('./routes/doctor');
const assignmentsRoutes = require('./routes/assignments');

// createApp(db, deps) builds the Express app against any pg-compatible pool.
// The server passes the real pool; the tests pass an in-memory one.
// deps.cache lets tests inject a fake cache; without it the cache is built
// from REDIS_URL (disabled when REDIS_URL is unset).
function createApp(db, deps = {}) {
  const cache = deps.cache || createCacheFromEnv();
  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use((req, res, next) => {
    req.db = db;
    req.cache = cache;
    next();
  });

  app.get('/api/health', (req, res) => res.json({ ok: true }));

  app.use('/api/auth', authRoutes);
  app.use('/api/readings', readingsRoutes);
  app.use('/api/reports', reportsRoutes);
  app.use('/api/reminders', remindersRoutes);
  app.use('/api/doctor', doctorRoutes);
  app.use('/api/assignments', assignmentsRoutes);

  // Unknown API route.
  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

  // Last stop for any error thrown in a route: a plain message, never a
  // stack trace or database detail leaking to the client.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  });

  return app;
}

module.exports = { createApp };
