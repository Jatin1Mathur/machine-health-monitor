import { Router } from 'express';
import { SENSORS } from '../domain/hydraulics';
import {
  CreateCycleBody,
  CreateMachineBody,
  IdParam,
  ListAlertsQuery,
  ListCyclesQuery,
} from '../schemas';
import type { AlertService } from '../services/alert.service';
import type { CycleService } from '../services/cycle.service';
import type { MachineService } from '../services/machine.service';

/**
 * HTTP layer only: parse + validate input with Zod, call a service, send JSON.
 * Express 5 forwards rejected promises to the error handler automatically.
 */

export function machineRoutes(machines: MachineService, cycles: CycleService) {
  const r = Router();

  r.get('/', async (_req, res) => {
    res.json(await machines.list());
  });

  r.post('/', async (req, res) => {
    const body = CreateMachineBody.parse(req.body);
    res.status(201).json(await machines.create(body));
  });

  r.get('/:id', async (req, res) => {
    const { id } = IdParam.parse(req.params);
    res.json(await machines.get(id));
  });

  r.get('/:id/cycles', async (req, res) => {
    const { id } = IdParam.parse(req.params);
    const { limit } = ListCyclesQuery.parse(req.query);
    res.json(await cycles.list(id, limit));
  });

  r.post('/:id/cycles', async (req, res) => {
    const { id } = IdParam.parse(req.params);
    const body = CreateCycleBody.parse(req.body);
    const result = await cycles.record(id, body);
    // 201 Created; the body says if the prediction is missing (ML service down).
    res.status(201).json(result);
  });

  return r;
}

export function alertRoutes(alerts: AlertService) {
  const r = Router();

  r.get('/', async (req, res) => {
    res.json(await alerts.list(ListAlertsQuery.parse(req.query)));
  });

  r.patch('/:id/acknowledge', async (req, res) => {
    const { id } = IdParam.parse(req.params);
    res.json(await alerts.acknowledge(id));
  });

  return r;
}

export function metaRoutes() {
  const r = Router();
  r.get('/sensors', (_req, res) => {
    res.json(Object.entries(SENSORS).map(([name, s]) => ({ name, ...s })));
  });
  return r;
}
