import path from 'node:path';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { loadConfig } from '../config';
import { createDb } from './client';

/** Applies the SQL migrations in /drizzle. Runs before the API starts (Docker entrypoint). */
async function main() {
  const { db, pool } = createDb(loadConfig().DATABASE_URL);
  const migrationsFolder = path.resolve(__dirname, '../../drizzle');
  await migrate(db, { migrationsFolder });
  await pool.end();
  console.log('migrations applied');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
