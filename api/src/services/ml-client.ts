import { MlPredictionResponse, type MlPrediction } from '../schemas';

/**
 * HTTP client for the FastAPI condition model
 * (github.com/Jatin1Mathur/hydraulic-condition-analysis).
 */
export interface MlClient {
  predictCycle(signals: Record<string, number[]>): Promise<{ prediction: MlPrediction; latencyMs: number }>;
  health(): Promise<boolean>;
}

export class MlServiceError extends Error {
  constructor(message: string, public readonly cause?: unknown) {
    super(message);
  }
}

export function createMlClient(baseUrl: string, timeoutMs: number, fetchImpl: typeof fetch = fetch): MlClient {
  const url = (path: string) => new URL(path, baseUrl).toString();

  return {
    async predictCycle(signals) {
      const started = performance.now();
      let res: Response;
      try {
        res = await fetchImpl(url('/predict/cycle'), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ signals }),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (err) {
        throw new MlServiceError(`ML service not reachable: ${(err as Error).message}`, err);
      }
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new MlServiceError(`ML service answered ${res.status}: ${text.slice(0, 200)}`);
      }
      // Never trust another service's payload blindly.
      const parsed = MlPredictionResponse.safeParse(await res.json());
      if (!parsed.success) {
        throw new MlServiceError('ML service returned an unexpected response');
      }
      return { prediction: parsed.data, latencyMs: Math.round(performance.now() - started) };
    },

    async health() {
      try {
        const res = await fetchImpl(url('/health'), { signal: AbortSignal.timeout(timeoutMs) });
        return res.ok;
      } catch {
        return false;
      }
    },
  };
}
