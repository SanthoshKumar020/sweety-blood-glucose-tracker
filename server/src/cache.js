// Optional Redis cache for report results.
//
// The cache is strictly optional: if REDIS_URL is not set, or Redis is
// unreachable, every method is a no-op and the app works exactly as before
// (the reports are computed from PostgreSQL every time). A cache failure
// never fails a request — it just disables caching for the rest of the
// process and logs one line.
//
// Keys: report:{userId}:{type}:{date}  (type = daily | month-to-date | monthly)
// TTL: 1 hour. Every reading write (add / edit / delete) invalidates all
// cached reports for that user, so a report is never stale after a change.
const Redis = require('ioredis');

const TTL_SECONDS = 3600;

function keyFor(userId, type, date) {
  return `report:${userId}:${type}:${date}`;
}

class ReportCache {
  // client is an ioredis instance, or null for the disabled cache.
  constructor(client) {
    this.client = client || null;
  }

  get enabled() {
    return this.client !== null;
  }

  async getReport(userId, type, date) {
    if (!this.client) return null;
    try {
      const raw = await this.client.get(keyFor(userId, type, date));
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      this.disable(err);
      return null;
    }
  }

  async setReport(userId, type, date, report) {
    if (!this.client) return;
    try {
      await this.client.set(keyFor(userId, type, date), JSON.stringify(report), 'EX', TTL_SECONDS);
    } catch (err) {
      this.disable(err);
    }
  }

  // Drop every cached report for one user. Called after any reading write.
  async invalidateUser(userId) {
    if (!this.client) return;
    try {
      const keys = await this.client.keys(`report:${userId}:*`);
      if (keys.length > 0) await this.client.del(...keys);
    } catch (err) {
      this.disable(err);
    }
  }

  async close() {
    if (this.client) {
      try {
        this.client.disconnect();
      } catch {
        // Already closed — nothing to do.
      }
      this.client = null;
    }
  }

  disable(err) {
    console.error('Redis cache disabled:', err.message);
    if (this.client) {
      try {
        this.client.disconnect();
      } catch {
        // Ignore — the client is already unusable.
      }
      this.client = null;
    }
  }
}

// Build the cache from the environment. No REDIS_URL means no Redis at all.
function createCacheFromEnv() {
  if (!process.env.REDIS_URL) return new ReportCache(null);
  const client = new Redis(process.env.REDIS_URL, {
    lazyConnect: true, // don't connect until the first command
    maxRetriesPerRequest: 1,
    enableReadyCheck: false,
    retryStrategy: () => null, // fail fast instead of retrying forever
  });
  client.on('error', () => {
    // Errors surface on the failed command and are handled in disable().
  });
  return new ReportCache(client);
}

module.exports = { ReportCache, createCacheFromEnv, TTL_SECONDS };
