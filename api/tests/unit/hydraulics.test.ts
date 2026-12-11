import { statusFor, summariseSignals, worstStatus, SENSOR_NAMES } from '../../src/domain/hydraulics';

describe('statusFor', () => {
  it.each([
    ['cooler', 100, 'ok'],
    ['cooler', 20, 'warning'],
    ['cooler', 3, 'critical'],
    ['valve', 90, 'warning'],
    ['valve', 73, 'critical'],
    ['pump', 0, 'ok'],
    ['pump', 2, 'critical'],
    ['accumulator', 115, 'warning'],
    ['accumulator', 90, 'critical'],
  ] as const)('%s label %i is %s', (component, label, expected) => {
    expect(statusFor(component, label)).toBe(expected);
  });

  it('rejects labels the model never produces', () => {
    expect(() => statusFor('pump', 7)).toThrow('Unknown label 7 for pump');
  });
});

describe('worstStatus', () => {
  it('is ok when every component is ok', () => {
    expect(worstStatus(['ok', 'ok', 'ok', 'ok'])).toBe('ok');
  });
  it('lets one critical component decide', () => {
    expect(worstStatus(['ok', 'warning', 'critical', 'ok'])).toBe('critical');
  });
});

describe('summariseSignals', () => {
  it('computes mean, min and max per sensor', () => {
    expect(summariseSignals({ PS1: [1, 2, 3, 6] })).toEqual({ PS1: { mean: 3, min: 1, max: 6 } });
  });

  it('rounds to three decimals', () => {
    expect(summariseSignals({ TS1: [1, 1, 2] }).TS1.mean).toBe(1.333);
  });

  it('knows all 17 sensors of the rig', () => {
    expect(SENSOR_NAMES).toHaveLength(17);
  });
});
