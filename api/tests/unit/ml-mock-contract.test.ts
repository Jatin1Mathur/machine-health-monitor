import { blend, generateCycle, HEALTHY } from '../../scripts/lib/synthetic';
import { MlPredictionResponse } from '../../src/schemas';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { predict } = require('../../../tools/ml-mock/server.js');

/**
 * The mock ML service must follow the real FastAPI contract, and the demo data
 * must produce the scenarios the seed script promises.
 */
describe('ML mock + synthetic demo data', () => {
  it('answers in the same shape as the real service', () => {
    expect(MlPredictionResponse.safeParse(predict(generateCycle(HEALTHY, 1))).success).toBe(true);
  });

  it('sees a healthy rig as healthy', () => {
    const p = predict(generateCycle(HEALTHY, 1));
    expect([p.cooler.label, p.valve.label, p.pump.label, p.accumulator.label]).toEqual([100, 100, 0, 130]);
  });

  it('detects a degraded cooler', () => {
    expect(predict(generateCycle(blend(HEALTHY, { coolingEfficiency: 20 }, 1), 2)).cooler.label).toBe(3);
    expect(predict(generateCycle(blend(HEALTHY, { coolingEfficiency: 30 }, 1), 2)).cooler.label).toBe(20);
  });

  it('detects valve lag from the lower peak pressure', () => {
    expect(predict(generateCycle(blend(HEALTHY, { peakPressure: 168 }, 1), 3)).valve.label).toBe(80);
  });

  it('detects pump leakage and low accumulator pressure', () => {
    const p = predict(generateCycle(blend(HEALTHY, { flow: 5.4, accumulatorPressure: 108 }, 1), 4));
    expect(p.pump.label).toBe(2);
    expect(p.accumulator.label).toBe(115);
  });

  it('generates the real number of samples per sensor', () => {
    const c = generateCycle(HEALTHY, 5);
    expect(c.PS1).toHaveLength(6000);
    expect(c.FS1).toHaveLength(600);
    expect(c.TS1).toHaveLength(60);
  });
});
