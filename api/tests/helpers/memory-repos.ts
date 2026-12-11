import type { Alert, Cycle, Machine, Prediction } from '../../src/db/schema';
import type { Repositories } from '../../src/repositories/types';

/** In-memory repositories: same interface as the Drizzle ones, no database needed. */
export function createMemoryRepos(): Repositories & { _state: { machines: Machine[]; cycles: Cycle[]; predictions: Prediction[]; alerts: Alert[] } } {
  const state = { machines: [] as Machine[], cycles: [] as Cycle[], predictions: [] as Prediction[], alerts: [] as Alert[] };
  let nextId = 1;
  const id = () => nextId++;

  return {
    _state: state,
    machines: {
      async list() {
        return [...state.machines]
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((m) => {
            const cs = state.cycles.filter((c) => c.machineId === m.id).sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime());
            const latest = cs.map((c) => state.predictions.find((p) => p.cycleId === c.id)).find(Boolean);
            return {
              ...m,
              status: latest?.overallStatus ?? 'unknown',
              lastCycleAt: cs[0]?.recordedAt ?? null,
              cycleCount: cs.length,
              openAlerts: state.alerts.filter((a) => a.machineId === m.id && !a.acknowledged).length,
            };
          });
      },
      async findById(mid) {
        return state.machines.find((m) => m.id === mid);
      },
      async findByName(name) {
        return state.machines.find((m) => m.name === name);
      },
      async create(data) {
        const m = { ...data, id: id(), createdAt: new Date() };
        state.machines.push(m);
        return m;
      },
    },
    cycles: {
      async listByMachine(machineId, limit) {
        return state.cycles
          .filter((c) => c.machineId === machineId)
          .sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime() || b.cycleNo - a.cycleNo)
          .slice(0, limit)
          .map((c) => ({ ...c, prediction: state.predictions.find((p) => p.cycleId === c.id) ?? null }));
      },
      async exists(machineId, cycleNo) {
        return state.cycles.some((c) => c.machineId === machineId && c.cycleNo === cycleNo);
      },
      async create(data) {
        const c = { ...data, id: id(), recordedAt: data.recordedAt ?? new Date() };
        state.cycles.push(c);
        return c;
      },
      async savePrediction(data) {
        const p = { ...data, id: id(), createdAt: new Date() };
        state.predictions.push(p);
        return p;
      },
    },
    alerts: {
      async list({ status, machineId }) {
        return state.alerts
          .filter((a) => (status === 'all' ? true : status === 'open' ? !a.acknowledged : a.acknowledged))
          .filter((a) => (machineId ? a.machineId === machineId : true))
          .sort((a, b) => b.id - a.id)
          .map((a) => ({
            ...a,
            machineName: state.machines.find((m) => m.id === a.machineId)!.name,
            cycleNo: state.cycles.find((c) => c.id === a.cycleId)!.cycleNo,
          }));
      },
      async createMany(rows) {
        const created = rows.map((r) => ({ ...r, id: id(), acknowledged: false, acknowledgedAt: null, createdAt: new Date() }));
        state.alerts.push(...created);
        return created;
      },
      async acknowledge(aid) {
        const a = state.alerts.find((x) => x.id === aid);
        if (!a) return undefined;
        a.acknowledged = true;
        a.acknowledgedAt = new Date();
        return a;
      },
    },
  };
}
