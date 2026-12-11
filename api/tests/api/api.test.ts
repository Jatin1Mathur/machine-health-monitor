import request from 'supertest';
import { createApp } from '../../src/app';
import { FAULTY_PREDICTION, fakeMl, smallSignals } from '../helpers/fixtures';
import { createMemoryRepos } from '../helpers/memory-repos';

/**
 * Functional API tests: real Express app, routes, validation, services and
 * error handling; in-memory repositories and a fake ML service.
 */
function setup() {
  const repos = createMemoryRepos();
  const ml = fakeMl();
  let dbUp = true;
  const app = createApp({ repos, ml, dbHealthy: async () => dbUp });
  return { app, repos, ml, setDb: (up: boolean) => (dbUp = up) };
}

async function createMachine(app: ReturnType<typeof setup>['app'], name = 'Hydraulic Rig A') {
  const res = await request(app).post('/api/machines').send({ name, line: 'Line 1', location: 'Hall 3' });
  expect(res.status).toBe(201);
  return res.body as { id: number; name: string };
}

describe('GET /api/health', () => {
  it('is ok when database and ML service are up', async () => {
    const { app } = setup();
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', database: true, mlService: true });
  });

  it('is degraded (still 200) when only the ML service is down', async () => {
    const { app, ml } = setup();
    ml.answer('down');
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('degraded');
  });

  it('returns 503 when the database is down', async () => {
    const { app, setDb } = setup();
    setDb(false);
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(503);
    expect(res.body.status).toBe('down');
  });
});

describe('Machines', () => {
  it('creates and lists machines with an unknown status before the first cycle', async () => {
    const { app } = setup();
    await createMachine(app);

    const res = await request(app).get('/api/machines');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({ name: 'Hydraulic Rig A', status: 'unknown', cycleCount: 0, openAlerts: 0 });
  });

  it('validates the body and explains every problem', async () => {
    const { app } = setup();
    const res = await request(app).post('/api/machines').send({ name: 'A', line: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_failed');
    const paths = res.body.error.details.map((d: { path: string }) => d.path);
    expect(paths).toEqual(expect.arrayContaining(['name', 'line', 'location']));
  });

  it('rejects a duplicate name with 409', async () => {
    const { app } = setup();
    await createMachine(app);
    const res = await request(app).post('/api/machines').send({ name: 'Hydraulic Rig A', line: 'L', location: 'X' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('duplicate_machine');
  });

  it('returns 404 for an unknown machine and 400 for a bad id', async () => {
    const { app } = setup();
    expect((await request(app).get('/api/machines/999')).status).toBe(404);
    expect((await request(app).get('/api/machines/abc')).status).toBe(400);
  });
});

describe('Recording cycles', () => {
  it('stores the cycle, the prediction and no alerts for a healthy rig', async () => {
    const { app } = setup();
    const m = await createMachine(app);

    const res = await request(app).post(`/api/machines/${m.id}/cycles`).send({ cycleNo: 1, signals: smallSignals() });

    expect(res.status).toBe(201);
    expect(res.body.prediction.overallStatus).toBe('ok');
    expect(res.body.prediction.components.pump).toMatchObject({ label: 0, status: 'ok' });
    expect(res.body.alerts).toEqual([]);
    expect(res.body.cycle.sensors.PS1).toEqual({ mean: 3.5, min: 1, max: 6 });
  });

  it('raises one alert per component that is not ok', async () => {
    const { app, ml } = setup();
    const m = await createMachine(app);
    ml.answer(FAULTY_PREDICTION);

    const res = await request(app).post(`/api/machines/${m.id}/cycles`).send({ cycleNo: 1, signals: smallSignals() });

    expect(res.body.prediction.overallStatus).toBe('critical');
    expect(res.body.alerts.map((a: { component: string; severity: string }) => [a.component, a.severity])).toEqual([
      ['cooler', 'warning'],
      ['pump', 'critical'],
    ]);
    expect(res.body.alerts[1].message).toBe('Pump: severe leakage (confidence 93%)');

    const overview = await request(app).get('/api/machines');
    expect(overview.body[0]).toMatchObject({ status: 'critical', openAlerts: 2, cycleCount: 1 });
  });

  it('does not repeat an alert that is still open, but escalates a worse one', async () => {
    const { app, ml } = setup();
    const m = await createMachine(app);
    const warnCooler = { ...FAULTY_PREDICTION, pump: { label: 0, description: 'no leakage', confidence: 0.9 } };
    const critCooler = { ...warnCooler, cooler: { label: 3, description: 'close to total failure', confidence: 0.9 } };

    ml.answer(warnCooler);
    const first = await request(app).post(`/api/machines/${m.id}/cycles`).send({ cycleNo: 1, signals: smallSignals() });
    const second = await request(app).post(`/api/machines/${m.id}/cycles`).send({ cycleNo: 2, signals: smallSignals() });
    ml.answer(critCooler);
    const third = await request(app).post(`/api/machines/${m.id}/cycles`).send({ cycleNo: 3, signals: smallSignals() });

    expect(first.body.alerts).toHaveLength(1);
    expect(second.body.alerts).toHaveLength(0); // same warning still open
    expect(third.body.alerts.map((a: { severity: string }) => a.severity)).toEqual(['critical']); // escalation

    // once acknowledged, a new occurrence raises a fresh alert
    const open = (await request(app).get('/api/alerts')).body;
    for (const a of open) await request(app).patch(`/api/alerts/${a.id}/acknowledge`);
    const fourth = await request(app).post(`/api/machines/${m.id}/cycles`).send({ cycleNo: 4, signals: smallSignals() });
    expect(fourth.body.alerts).toHaveLength(1);
  });

  it('still stores the cycle when the ML service is down', async () => {
    const { app, ml } = setup();
    const m = await createMachine(app);
    ml.answer('down');

    const res = await request(app).post(`/api/machines/${m.id}/cycles`).send({ cycleNo: 1, signals: smallSignals() });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ prediction: null, warning: 'ml_unavailable' });
    const cycles = await request(app).get(`/api/machines/${m.id}/cycles`);
    expect(cycles.body).toHaveLength(1);
    expect(cycles.body[0].prediction).toBeNull();
  });

  it('is idempotent: the same cycle number twice gives 409 and no second ML call', async () => {
    const { app, ml } = setup();
    const m = await createMachine(app);
    const body = { cycleNo: 7, signals: smallSignals() };

    await request(app).post(`/api/machines/${m.id}/cycles`).send(body);
    const again = await request(app).post(`/api/machines/${m.id}/cycles`).send(body);

    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('duplicate_cycle');
    expect(ml.calls).toBe(1);
  });

  it('rejects missing and unknown sensors', async () => {
    const { app } = setup();
    const m = await createMachine(app);
    const signals: Record<string, number[]> = smallSignals();
    delete signals.PS1;
    signals.XX9 = [1, 2, 3, 4, 5, 6];

    const res = await request(app).post(`/api/machines/${m.id}/cycles`).send({ cycleNo: 1, signals });

    expect(res.status).toBe(400);
    const messages = res.body.error.details.map((d: { message: string }) => d.message).join(' | ');
    expect(messages).toContain('missing sensors: PS1');
    expect(messages).toContain('unknown sensors: XX9');
  });

  it('rejects sensors with too few samples', async () => {
    const { app } = setup();
    const m = await createMachine(app);
    const res = await request(app)
      .post(`/api/machines/${m.id}/cycles`)
      .send({ cycleNo: 1, signals: { ...smallSignals(), TS1: [1, 2] } });
    expect(res.status).toBe(400);
  });

  it('returns 404 when the machine does not exist', async () => {
    const { app } = setup();
    const res = await request(app).post('/api/machines/42/cycles').send({ cycleNo: 1, signals: smallSignals() });
    expect(res.status).toBe(404);
  });

  it('lists cycles newest first and honours the limit', async () => {
    const { app } = setup();
    const m = await createMachine(app);
    for (let i = 1; i <= 3; i++) {
      await request(app)
        .post(`/api/machines/${m.id}/cycles`)
        .send({ cycleNo: i, recordedAt: `2026-12-01T10:0${i}:00Z`, signals: smallSignals(i) });
    }
    const res = await request(app).get(`/api/machines/${m.id}/cycles?limit=2`);
    expect(res.body.map((c: { cycleNo: number }) => c.cycleNo)).toEqual([3, 2]);
  });
});

describe('Alerts', () => {
  it('lists open alerts and acknowledges them', async () => {
    const { app, ml } = setup();
    const m = await createMachine(app);
    ml.answer(FAULTY_PREDICTION);
    await request(app).post(`/api/machines/${m.id}/cycles`).send({ cycleNo: 1, signals: smallSignals() });

    const open = await request(app).get('/api/alerts');
    expect(open.body).toHaveLength(2);
    expect(open.body[0]).toMatchObject({ machineName: 'Hydraulic Rig A', cycleNo: 1 });

    const ack = await request(app).patch(`/api/alerts/${open.body[0].id}/acknowledge`);
    expect(ack.status).toBe(200);
    expect(ack.body.acknowledged).toBe(true);

    expect((await request(app).get('/api/alerts')).body).toHaveLength(1);
    expect((await request(app).get('/api/alerts?status=acknowledged')).body).toHaveLength(1);
    expect((await request(app).get('/api/alerts?status=all')).body).toHaveLength(2);
  });

  it('returns 404 when acknowledging an unknown alert', async () => {
    const { app } = setup();
    expect((await request(app).patch('/api/alerts/999/acknowledge')).status).toBe(404);
  });

  it('validates the status filter', async () => {
    const { app } = setup();
    expect((await request(app).get('/api/alerts?status=maybe')).status).toBe(400);
  });
});

describe('Errors and docs', () => {
  it('answers unknown routes with a JSON 404', async () => {
    const { app } = setup();
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('route_not_found');
  });

  it('answers invalid JSON with 400 instead of 500', async () => {
    const { app } = setup();
    const res = await request(app).post('/api/machines').set('content-type', 'application/json').send('{"name": ');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_json');
  });

  it('serves the OpenAPI document with request schemas generated from Zod', async () => {
    const { app } = setup();
    const res = await request(app).get('/api/openapi.json');
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.1.0');
    const schema = res.body.paths['/machines'].post.requestBody.content['application/json'].schema;
    expect(schema.required).toEqual(['name', 'line', 'location']);
  });

  it('serves Swagger UI', async () => {
    const { app } = setup();
    const res = await request(app).get('/api/docs/');
    expect(res.status).toBe(200);
    expect(res.text).toContain('swagger-ui');
  });

  it('lists the 17 sensors with units', async () => {
    const { app } = setup();
    const res = await request(app).get('/api/sensors');
    expect(res.body).toHaveLength(17);
    expect(res.body[0]).toEqual({ name: 'PS1', samples: 6000, unit: 'bar', label: 'Pressure 1' });
  });

  it('does not reveal the framework', async () => {
    const { app } = setup();
    const res = await request(app).get('/api/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});
