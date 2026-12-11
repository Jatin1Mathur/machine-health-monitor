import type { APIRequestContext } from '@playwright/test';
import { blend, generateCycle, HEALTHY, type RigState } from '../../api/scripts/lib/synthetic';

/** Unique names so tests do not depend on each other or on demo data. */
export const uniqueName = (prefix: string) => `${prefix} ${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;

export async function createMachine(request: APIRequestContext, name: string) {
  const res = await request.post('/api/machines', { data: { name, line: 'E2E line', location: 'E2E hall' } });
  if (res.status() !== 201) throw new Error(`create machine: ${res.status()} ${await res.text()}`);
  return (await res.json()) as { id: number; name: string };
}

/** Records cycles through the real API, so the ML service predicts and alerts are raised. */
export async function recordCycles(request: APIRequestContext, machineId: number, count: number, degrade: Partial<RigState> = {}) {
  for (let i = 0; i < count; i++) {
    const state = blend(HEALTHY, degrade, count === 1 ? 1 : i / (count - 1));
    const res = await request.post(`/api/machines/${machineId}/cycles`, {
      data: { cycleNo: i + 1, signals: generateCycle(state, machineId * 1000 + i) },
    });
    if (res.status() !== 201) throw new Error(`record cycle: ${res.status()} ${await res.text()}`);
  }
}
