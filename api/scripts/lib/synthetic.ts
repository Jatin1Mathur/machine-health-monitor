import { SENSORS } from '../../src/domain/hydraulics';

/**
 * Generates realistic-looking raw samples for one 60 s load cycle of the
 * hydraulic rig. Used for demo data and tests when the real UCI dataset is
 * not available. Value ranges follow the dataset documentation.
 */

export interface RigState {
  /** cooling efficiency CE [%]: ~47 full, ~29 reduced, ~18 near failure */
  coolingEfficiency: number;
  /** peak pressure PS1 [bar]: ~190 optimal valve, lower when the valve lags */
  peakPressure: number;
  /** volume flow FS1 [l/min]: ~7 without leakage, lower with pump leakage */
  flow: number;
  /** mean pressure PS2 [bar] held by the accumulator */
  accumulatorPressure: number;
}

export const HEALTHY: RigState = { coolingEfficiency: 47, peakPressure: 192, flow: 7.2, accumulatorPressure: 125 };

/** Small deterministic PRNG (mulberry32) so seeds give repeatable data. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function series(n: number, f: (x: number) => number, noise: number, rand: () => number): number[] {
  const out = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1); // 0..1 over the cycle
    out[i] = Math.round((f(x) + (rand() - 0.5) * 2 * noise) * 1000) / 1000;
  }
  return out;
}

/** Load profile of the rig: pressure builds up, holds, and drops at the end of the cycle. */
const profile = (x: number) => (x < 0.1 ? x / 0.1 : x < 0.85 ? 1 : Math.max(0, (1 - x) / 0.15));

export function generateCycle(state: RigState, seed: number): Record<string, number[]> {
  const r = rng(seed);
  const n = (s: string) => SENSORS[s].samples;
  const p = state.peakPressure;
  const temp = 35 + (47 - state.coolingEfficiency) * 0.6;

  return {
    PS1: series(n('PS1'), (x) => 150 + (p - 150) * profile(x) * (0.97 + 0.03 * Math.sin(x * 40)), 0.6, r),
    PS2: series(n('PS2'), (x) => state.accumulatorPressure + 8 * Math.sin(x * 12), 0.5, r),
    PS3: series(n('PS3'), (x) => 1.6 + 0.4 * profile(x), 0.05, r),
    PS4: series(n('PS4'), () => 0.4 + r() * 0.1, 0.05, r),
    PS5: series(n('PS5'), () => 9.2, 0.05, r),
    PS6: series(n('PS6'), () => 9.0, 0.05, r),
    EPS1: series(n('EPS1'), (x) => 2300 + 350 * profile(x), 8, r),
    FS1: series(n('FS1'), (x) => state.flow * (0.85 + 0.15 * profile(x)) + 0.3, 0.08, r),
    FS2: series(n('FS2'), () => 9.6, 0.05, r),
    TS1: series(n('TS1'), (x) => temp + 1.5 * x, 0.1, r),
    TS2: series(n('TS2'), (x) => temp + 5 + 1.5 * x, 0.1, r),
    TS3: series(n('TS3'), (x) => temp + 3 + 1.5 * x, 0.1, r),
    TS4: series(n('TS4'), (x) => temp - 4 + 1.5 * x, 0.1, r),
    VS1: series(n('VS1'), () => 0.55 + (192 - p) * 0.004, 0.02, r),
    CE: series(n('CE'), (x) => state.coolingEfficiency - 2 * x, 0.3, r),
    CP: series(n('CP'), () => 1.2 + state.coolingEfficiency / 60, 0.03, r),
    SE: series(n('SE'), () => 59 + (state.flow - 7) * 3, 0.4, r),
  };
}

/** Linear interpolation between two rig states, t in [0, 1]. */
export function blend(from: RigState, to: Partial<RigState>, t: number): RigState {
  const target = { ...from, ...to };
  return {
    coolingEfficiency: from.coolingEfficiency + (target.coolingEfficiency - from.coolingEfficiency) * t,
    peakPressure: from.peakPressure + (target.peakPressure - from.peakPressure) * t,
    flow: from.flow + (target.flow - from.flow) * t,
    accumulatorPressure: from.accumulatorPressure + (target.accumulatorPressure - from.accumulatorPressure) * t,
  };
}
