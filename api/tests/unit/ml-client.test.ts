import { createMlClient, MlServiceError } from '../../src/services/ml-client';
import { HEALTHY_PREDICTION, smallSignals } from '../helpers/fixtures';

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('ML client', () => {
  it('posts the signals to /predict/cycle and returns the validated prediction', async () => {
    const fetchMock = jest.fn().mockResolvedValue(jsonResponse(HEALTHY_PREDICTION));
    const client = createMlClient('http://ml:8000', 1000, fetchMock);

    const { prediction, latencyMs } = await client.predictCycle(smallSignals());

    expect(prediction).toEqual(HEALTHY_PREDICTION);
    expect(latencyMs).toBeGreaterThanOrEqual(0);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://ml:8000/predict/cycle');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body).signals.PS1).toHaveLength(6);
  });

  it('wraps network errors', async () => {
    const client = createMlClient('http://ml:8000', 1000, jest.fn().mockRejectedValue(new Error('ECONNREFUSED')));
    await expect(client.predictCycle(smallSignals())).rejects.toThrow(MlServiceError);
  });

  it('reports non-2xx answers with the status', async () => {
    const client = createMlClient('http://ml:8000', 1000, jest.fn().mockResolvedValue(jsonResponse({ detail: 'model not found' }, 503)));
    await expect(client.predictCycle(smallSignals())).rejects.toThrow('ML service answered 503');
  });

  it('rejects a response that does not match the contract', async () => {
    const client = createMlClient('http://ml:8000', 1000, jest.fn().mockResolvedValue(jsonResponse({ cooler: 'broken' })));
    await expect(client.predictCycle(smallSignals())).rejects.toThrow('unexpected response');
  });

  it('times out instead of hanging', async () => {
    // fetch that only settles when the abort signal fires
    const slowFetch = jest.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(new Error('aborted')))),
    );
    const client = createMlClient('http://ml:8000', 50, slowFetch as unknown as typeof fetch);
    await expect(client.predictCycle(smallSignals())).rejects.toThrow(MlServiceError);
  });

  it('health() is false when the service is unreachable', async () => {
    const client = createMlClient('http://ml:8000', 1000, jest.fn().mockRejectedValue(new Error('down')));
    await expect(client.health()).resolves.toBe(false);
  });
});
