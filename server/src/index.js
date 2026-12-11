require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { createApp } = require('./app');
const { pool } = require('./db');

const PORT = process.env.PORT || 4000;

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.');
  process.exit(1);
}
if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is not set. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

const app = createApp(pool);
app.listen(PORT, () => {
  console.log(`Sweety API listening on http://localhost:${PORT}`);
});
