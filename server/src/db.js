const { Pool } = require('pg');

// One pool for the whole server. DATABASE_URL comes from .env in dev and
// from docker-compose in the containerised setup.
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

pool.on('error', (err) => {
  // A pool error must not crash the server silently; log it loudly.
  console.error('Unexpected database pool error:', err);
});

module.exports = { pool };
