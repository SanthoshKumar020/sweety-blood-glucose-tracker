const express = require('express');
const cors = require('cors');
const authRoutes = require('./routes/auth');
const readingsRoutes = require('./routes/readings');
const reportsRoutes = require('./routes/reports');

// createApp(db) builds the Express app against any pg-compatible pool.
// The server passes the real pool; the tests pass an in-memory one.
function createApp(db) {
  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use((req, res, next) => {
    req.db = db;
    next();
  });

  app.get('/api/health', (req, res) => res.json({ ok: true }));

  app.use('/api/auth', authRoutes);
  app.use('/api/readings', readingsRoutes);
  app.use('/api/reports', reportsRoutes);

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
