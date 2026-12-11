import { and, desc, eq, sql } from 'drizzle-orm';
import type { Database } from '../db/client';
import { alerts, cycles, machines, predictions } from '../db/schema';
import type {
  AlertRepository,
  CycleRepository,
  MachineOverview,
  MachineRepository,
  Repositories,
} from './types';

/** PostgreSQL implementations of the repository interfaces (Drizzle ORM). */

function machineRepository(db: Database): MachineRepository {
  return {
    async list() {
      // Latest prediction status, last cycle time, cycle count and open alerts per machine.
      // The outer id is written with its table name: inside the subqueries a bare "id" is ambiguous.
      const machineId = sql`${sql.identifier('machines')}.${sql.identifier('id')}`;
      const latestStatus = sql<string | null>`(
        select p.overall_status from ${predictions} p
        join ${cycles} c on c.id = p.cycle_id
        where c.machine_id = ${machineId}
        order by c.recorded_at desc, c.cycle_no desc limit 1)`;
      const lastCycleAt = sql<string | null>`(select max(c.recorded_at) from ${cycles} c where c.machine_id = ${machineId})`;
      const cycleCount = sql<number>`(select count(*)::int from ${cycles} c where c.machine_id = ${machineId})`;
      const openAlerts = sql<number>`(select count(*)::int from ${alerts} a where a.machine_id = ${machineId} and not a.acknowledged)`;

      const rows = await db
        .select({
          id: machines.id,
          name: machines.name,
          line: machines.line,
          location: machines.location,
          createdAt: machines.createdAt,
          status: latestStatus,
          lastCycleAt,
          cycleCount,
          openAlerts,
        })
        .from(machines)
        .orderBy(machines.name);

      return rows.map(
        (r): MachineOverview => ({
          ...r,
          status: (r.status as MachineOverview['status']) ?? 'unknown',
          lastCycleAt: r.lastCycleAt ? new Date(r.lastCycleAt) : null,
        }),
      );
    },
    async findById(id) {
      return db.query.machines.findFirst({ where: eq(machines.id, id) });
    },
    async findByName(name) {
      return db.query.machines.findFirst({ where: eq(machines.name, name) });
    },
    async create(data) {
      const [row] = await db.insert(machines).values(data).returning();
      return row;
    },
  };
}

function cycleRepository(db: Database): CycleRepository {
  return {
    async listByMachine(machineId, limit) {
      const rows = await db
        .select({ cycle: cycles, prediction: predictions })
        .from(cycles)
        .leftJoin(predictions, eq(predictions.cycleId, cycles.id))
        .where(eq(cycles.machineId, machineId))
        .orderBy(desc(cycles.recordedAt), desc(cycles.cycleNo))
        .limit(limit);
      return rows.map((r) => ({ ...r.cycle, prediction: r.prediction }));
    },
    async exists(machineId, cycleNo) {
      const row = await db.query.cycles.findFirst({
        columns: { id: true },
        where: and(eq(cycles.machineId, machineId), eq(cycles.cycleNo, cycleNo)),
      });
      return Boolean(row);
    },
    async create(data) {
      const [row] = await db.insert(cycles).values(data).returning();
      return row;
    },
    async savePrediction(data) {
      const [row] = await db.insert(predictions).values(data).returning();
      return row;
    },
  };
}

function alertRepository(db: Database): AlertRepository {
  return {
    async list({ status, machineId }) {
      const conditions = [];
      if (status === 'open') conditions.push(eq(alerts.acknowledged, false));
      if (status === 'acknowledged') conditions.push(eq(alerts.acknowledged, true));
      if (machineId) conditions.push(eq(alerts.machineId, machineId));

      const rows = await db
        .select({ alert: alerts, machineName: machines.name, cycleNo: cycles.cycleNo })
        .from(alerts)
        .innerJoin(machines, eq(machines.id, alerts.machineId))
        .innerJoin(cycles, eq(cycles.id, alerts.cycleId))
        .where(conditions.length ? and(...conditions) : undefined)
        .orderBy(desc(alerts.createdAt), desc(alerts.id))
        .limit(200);
      return rows.map((r) => ({ ...r.alert, machineName: r.machineName, cycleNo: r.cycleNo }));
    },
    async createMany(rows) {
      if (rows.length === 0) return [];
      return db.insert(alerts).values(rows).returning();
    },
    async acknowledge(id) {
      const [row] = await db
        .update(alerts)
        .set({ acknowledged: true, acknowledgedAt: new Date() })
        .where(eq(alerts.id, id))
        .returning();
      return row;
    },
  };
}

export function createDrizzleRepositories(db: Database): Repositories {
  return { machines: machineRepository(db), cycles: cycleRepository(db), alerts: alertRepository(db) };
}
