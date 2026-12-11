import path from 'node:path';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import request from 'supertest';
import { createApp } from '../../src/app';
import { createDb } from '../../src/db/client';
import { createDrizzleRepositories } from '../../src/repositories/drizzle';
import { FAULTY_PREDICTION, fakeMl, smallSignals } from '../helpers/fixtures';

/**
 * Integration test against a real PostgreSQL: migrations, Drizzle queries,
 * unique constraints and the overview SQL. Runs when TEST_DATABASE_URL is set
 * (GitHub Actions starts a postgres service container for it).
 */
const url = process.env.TEST_DATABASE_URL;
const describeDb = url ? describe : describe.skip;

describeDb('API on PostgreSQL', () => {
  const { db, pool } = createDb(url ?? '');
  const ml = fakeMl();
  const app = createApp({
    repos: createDrizzleRepositories(db),
    ml,
    dbHealthy: async () => {
      await db.execute(sql`select 1`);
      return true;
    },
  });

  beforeAll(async () => {
    await db.execute(sql`drop schema if exists public cascade; create schema public;`);
    await db.execute(sql`drop schema if exists drizzle cascade;`);
    await migrate(db, { migrationsFolder: path.resolve(__dirname, '../../drizzle') });
  });

  afterAll(async () => {
    await pool.end();
  });

  it('runs a full flow: machine -> cycles -> prediction -> alerts -> acknowledge', async () => {
    const machine = (await request(app).post('/api/machines').send({ name: 'Rig PG', line: 'Line 9', location: 'Lab' })).body;

    ml.answer(FAULTY_PREDICTION);
    const first = await request(app)
      .post(`/api/machines/${machine.id}/cycles`)
      .send({ cycleNo: 1, recordedAt: '2026-12-01T10:00:00Z', signals: smallSignals() });
    expect(first.status).toBe(201);
    expect(first.body.alerts).toHaveLength(2);

    // Duplicate is blocked by the service check (and the unique index behind it).
    const dup = await request(app).post(`/api/machines/${machine.id}/cycles`).send({ cycleNo: 1, signals: smallSignals() });
    expect(dup.status).toBe(409);

    const overview = await request(app).get('/api/machines');
    expect(overview.body[0]).toMatchObject({ name: 'Rig PG', status: 'critical', cycleCount: 1, openAlerts: 2 });
    expect(new Date(overview.body[0].lastCycleAt).toISOString()).toBe('2026-12-01T10:00:00.000Z');

    const cycles = await request(app).get(`/api/machines/${machine.id}/cycles`);
    expect(cycles.body[0].prediction.components.pump.status).toBe('critical');
    expect(cycles.body[0].sensors.PS1.max).toBe(6);

    const alerts = await request(app).get(`/api/alerts?machineId=${machine.id}`);
    await request(app).patch(`/api/alerts/${alerts.body[0].id}/acknowledge`).expect(200);
    expect((await request(app).get('/api/machines')).body[0].openAlerts).toBe(1);
  });

  it('enforces the unique (machine, cycle) index in the database itself', async () => {
    const repos = createDrizzleRepositories(db);
    const m = await repos.machines.create({ name: 'Rig Unique', line: 'L', location: 'X' });
    await repos.cycles.create({ machineId: m.id, cycleNo: 1, sensors: {} });
    await expect(repos.cycles.create({ machineId: m.id, cycleNo: 1, sensors: {} })).rejects.toThrow();
  });
});
