import { blend, generateCycle, HEALTHY, type RigState } from './lib/synthetic';

/**
 * Seeds demo data through the public REST API (so every cycle goes through
 * validation, the ML service and alerting, exactly like real data).
 *
 *   API_URL=http://localhost:3000/api npm run seed
 */
const API_URL = process.env.API_URL ?? 'http://localhost:3000/api';
const CYCLES = Number(process.env.SEED_CYCLES ?? 40);

const scenarios: { name: string; line: string; location: string; degrade: Partial<RigState> }[] = [
  { name: 'Hydraulic Rig A', line: 'Line 1', location: 'Hall 3 - Bay 1', degrade: {} },
  { name: 'Hydraulic Rig B', line: 'Line 1', location: 'Hall 3 - Bay 2', degrade: { coolingEfficiency: 20 } },
  { name: 'Hydraulic Rig C', line: 'Line 2', location: 'Hall 4 - Bay 1', degrade: { peakPressure: 168 } },
  { name: 'Hydraulic Rig D', line: 'Line 2', location: 'Hall 4 - Bay 2', degrade: { flow: 5.4, accumulatorPressure: 108 } },
];

async function call<T>(path: string, init?: RequestInit): Promise<{ status: number; body: T }> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
  });
  return { status: res.status, body: (await res.json()) as T };
}

async function main() {
  const existing = (await call<{ id: number; name: string }[]>('/machines')).body;

  for (const [i, s] of scenarios.entries()) {
    let machine = existing.find((m) => m.name === s.name);
    if (!machine) {
      machine = (await call<{ id: number; name: string }>('/machines', {
        method: 'POST',
        body: JSON.stringify({ name: s.name, line: s.line, location: s.location }),
      })).body;
    }

    // One cycle per minute, ending now; degradation starts halfway through.
    const start = Date.now() - CYCLES * 60_000;
    let stored = 0;
    for (let c = 0; c < CYCLES; c++) {
      const t = Math.max(0, (c - CYCLES / 2) / (CYCLES / 2 - 1));
      const state = blend(HEALTHY, s.degrade, Math.min(1, t));
      const res = await call(`/machines/${machine.id}/cycles`, {
        method: 'POST',
        body: JSON.stringify({
          cycleNo: c + 1,
          recordedAt: new Date(start + c * 60_000).toISOString(),
          signals: generateCycle(state, (i + 1) * 10_000 + c),
        }),
      });
      if (res.status === 201) stored++;
      else if (res.status !== 409) throw new Error(`cycle ${c + 1} of ${s.name}: HTTP ${res.status} ${JSON.stringify(res.body)}`);
    }
    console.log(`${s.name}: ${stored} new cycles`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
