import { SENSOR_NAMES } from '../../src/domain/hydraulics';
import type { MlPrediction } from '../../src/schemas';
import type { MlClient } from '../../src/services/ml-client';
import { MlServiceError } from '../../src/services/ml-client';

/** Minimal valid cycle: every sensor with 6 samples. */
export function smallSignals(value = 1): Record<string, number[]> {
  return Object.fromEntries(SENSOR_NAMES.map((s) => [s, [value, value + 1, value + 2, value + 3, value + 4, value + 5]]));
}

export const HEALTHY_PREDICTION: MlPrediction = {
  cooler: { label: 100, description: 'full efficiency', confidence: 0.98 },
  valve: { label: 100, description: 'optimal', confidence: 0.97 },
  pump: { label: 0, description: 'no leakage', confidence: 0.99 },
  accumulator: { label: 130, description: 'optimal pressure', confidence: 0.91 },
};

export const FAULTY_PREDICTION: MlPrediction = {
  ...HEALTHY_PREDICTION,
  cooler: { label: 20, description: 'reduced efficiency', confidence: 0.88 },
  pump: { label: 2, description: 'severe leakage', confidence: 0.93 },
};

/** Fake ML client whose next answer the test controls. */
export function fakeMl(initial: MlPrediction = HEALTHY_PREDICTION) {
  let next: MlPrediction | 'down' = initial;
  const client: MlClient & { answer(p: MlPrediction | 'down'): void; calls: number } = {
    calls: 0,
    answer(p) {
      next = p;
    },
    async predictCycle() {
      client.calls++;
      if (next === 'down') throw new MlServiceError('ML service not reachable: ECONNREFUSED');
      return { prediction: next, latencyMs: 12 };
    },
    async health() {
      return next !== 'down';
    },
  };
  return client;
}
