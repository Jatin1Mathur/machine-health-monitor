import type { Logger } from 'pino';
import type { ComponentConditions } from '../db/schema';
import {
  COMPONENTS,
  SEVERITY_RANK,
  statusFor,
  summariseSignals,
  worstStatus,
  type ComponentName,
  type HealthStatus,
} from '../domain/hydraulics';
import { ApiError } from '../middleware/errors';
import type { CreateCycleInput } from '../schemas';
import type { Repositories } from '../repositories/types';
import type { MlClient } from './ml-client';
import type { MachineService } from './machine.service';

/**
 * Recording a cycle:
 * 1. check the machine exists and the cycle is new (idempotent retries),
 * 2. store a per-sensor summary,
 * 3. ask the ML service for the condition of each component,
 * 4. store the prediction and raise alerts for components that are not OK.
 *
 * If the ML service is down the cycle is still stored (data is not lost)
 * and the response says the prediction is missing.
 */
export function createCycleService(deps: {
  repos: Repositories;
  machineService: MachineService;
  ml: MlClient;
  log: Logger;
}) {
  const { repos, machineService, ml, log } = deps;

  return {
    async list(machineId: number, limit: number) {
      await machineService.get(machineId);
      return repos.cycles.listByMachine(machineId, limit);
    },

    async record(machineId: number, input: CreateCycleInput) {
      const machine = await machineService.get(machineId);

      if (await repos.cycles.exists(machineId, input.cycleNo)) {
        throw new ApiError(409, 'duplicate_cycle', `Cycle ${input.cycleNo} is already stored for ${machine.name}`);
      }

      const cycle = await repos.cycles.create({
        machineId,
        cycleNo: input.cycleNo,
        recordedAt: input.recordedAt ? new Date(input.recordedAt) : undefined,
        sensors: summariseSignals(input.signals),
      });

      let result;
      try {
        result = await ml.predictCycle(input.signals);
      } catch (err) {
        log.warn({ err, machineId, cycleNo: input.cycleNo }, 'prediction failed, cycle stored without it');
        return { cycle, prediction: null, alerts: [], warning: 'ml_unavailable' as const };
      }

      const components = {} as ComponentConditions;
      for (const name of COMPONENTS) {
        const c = result.prediction[name];
        components[name] = { ...c, status: statusFor(name, c.label) };
      }
      const overallStatus = worstStatus(COMPONENTS.map((n) => components[n].status));

      const prediction = await repos.cycles.savePrediction({
        cycleId: cycle.id,
        components,
        overallStatus,
        modelLatencyMs: result.latencyMs,
      });

      // Avoid alert floods: a component that already has an open alert of the
      // same or higher severity does not get a new one for every cycle.
      const open = await repos.alerts.list({ status: 'open', machineId });
      const alreadyOpen = (n: ComponentName, severity: HealthStatus) =>
        open.some((a) => a.component === n && SEVERITY_RANK[a.severity] >= SEVERITY_RANK[severity]);

      const alerts = await repos.alerts.createMany(
        COMPONENTS.filter((n) => components[n].status !== 'ok' && !alreadyOpen(n, components[n].status)).map((n) => ({
          machineId,
          cycleId: cycle.id,
          component: n,
          severity: components[n].status,
          message: `${capitalise(n)}: ${components[n].description} (confidence ${Math.round(components[n].confidence * 100)}%)`,
        })),
      );

      return { cycle, prediction, alerts, warning: null };
    },
  };
}

function capitalise(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export type CycleService = ReturnType<typeof createCycleService>;
