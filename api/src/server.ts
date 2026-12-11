import { sql } from 'drizzle-orm';
import pino from 'pino';
import { createApp } from './app';
import { loadConfig } from './config';
import { createDb } from './db/client';
import { createDrizzleRepositories } from './repositories/drizzle';
import { createMlClient } from './services/ml-client';

const config = loadConfig();
const log = pino({ level: config.LOG_LEVEL });
const { db, pool } = createDb(config.DATABASE_URL);

const app = createApp({
  repos: createDrizzleRepositories(db),
  ml: createMlClient(config.ML_SERVICE_URL, config.ML_TIMEOUT_MS),
  dbHealthy: async () => {
    try {
      await db.execute(sql`select 1`);
      return true;
    } catch {
      return false;
    }
  },
  corsOrigin: config.CORS_ORIGIN,
  log,
});

const server = app.listen(config.PORT, () => {
  log.info({ port: config.PORT, ml: config.ML_SERVICE_URL }, 'API listening');
});

// Graceful shutdown: finish open requests, then close the DB pool (Docker/Azure send SIGTERM).
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    log.info({ signal }, 'shutting down');
    server.close(() => {
      pool.end().finally(() => process.exit(0));
    });
  });
}
