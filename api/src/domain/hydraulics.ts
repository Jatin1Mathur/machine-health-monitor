/**
 * Domain knowledge about the hydraulic test rig (UCI "Condition monitoring of
 * hydraulic systems" dataset). Kept in one place so the API, the seed script
 * and the tests agree on sensors and on what counts as healthy.
 */

export type HealthStatus = 'ok' | 'warning' | 'critical';
export type ComponentName = 'cooler' | 'valve' | 'pump' | 'accumulator';

export const COMPONENTS: readonly ComponentName[] = ['cooler', 'valve', 'pump', 'accumulator'];

/** Sensor name -> samples per 60 s cycle, plus unit for the UI. */
export const SENSORS: Record<string, { samples: number; unit: string; label: string }> = {
  PS1: { samples: 6000, unit: 'bar', label: 'Pressure 1' },
  PS2: { samples: 6000, unit: 'bar', label: 'Pressure 2' },
  PS3: { samples: 6000, unit: 'bar', label: 'Pressure 3' },
  PS4: { samples: 6000, unit: 'bar', label: 'Pressure 4' },
  PS5: { samples: 6000, unit: 'bar', label: 'Pressure 5' },
  PS6: { samples: 6000, unit: 'bar', label: 'Pressure 6' },
  EPS1: { samples: 6000, unit: 'W', label: 'Motor power' },
  FS1: { samples: 600, unit: 'l/min', label: 'Volume flow 1' },
  FS2: { samples: 600, unit: 'l/min', label: 'Volume flow 2' },
  TS1: { samples: 60, unit: '°C', label: 'Temperature 1' },
  TS2: { samples: 60, unit: '°C', label: 'Temperature 2' },
  TS3: { samples: 60, unit: '°C', label: 'Temperature 3' },
  TS4: { samples: 60, unit: '°C', label: 'Temperature 4' },
  VS1: { samples: 60, unit: 'mm/s', label: 'Vibration' },
  CE: { samples: 60, unit: '%', label: 'Cooling efficiency' },
  CP: { samples: 60, unit: 'kW', label: 'Cooling power' },
  SE: { samples: 60, unit: '%', label: 'Efficiency factor' },
};

export const SENSOR_NAMES = Object.keys(SENSORS);

/** The ML service needs at least this many samples per sensor (6 time windows). */
export const MIN_SAMPLES = 6;

/**
 * Maps each class label of the ML model to a maintenance status.
 * Labels come from profile.txt of the dataset.
 */
const STATUS_BY_LABEL: Record<ComponentName, Record<number, HealthStatus>> = {
  cooler: { 100: 'ok', 20: 'warning', 3: 'critical' },
  valve: { 100: 'ok', 90: 'warning', 80: 'critical', 73: 'critical' },
  pump: { 0: 'ok', 1: 'warning', 2: 'critical' },
  accumulator: { 130: 'ok', 115: 'warning', 100: 'critical', 90: 'critical' },
};

export function statusFor(componentName: ComponentName, label: number): HealthStatus {
  const status = STATUS_BY_LABEL[componentName][label];
  if (!status) {
    throw new Error(`Unknown label ${label} for ${componentName}`);
  }
  return status;
}

export const SEVERITY_RANK: Record<HealthStatus, number> = { ok: 0, warning: 1, critical: 2 };

/** The worst status wins: one critical component makes the machine critical. */
export function worstStatus(statuses: HealthStatus[]): HealthStatus {
  return statuses.reduce<HealthStatus>((worst, s) => (SEVERITY_RANK[s] > SEVERITY_RANK[worst] ? s : worst), 'ok');
}

/** Mean, min and max per sensor: enough for trend charts without storing raw samples. */
export function summariseSignals(signals: Record<string, number[]>) {
  const summary: Record<string, { mean: number; min: number; max: number }> = {};
  for (const [name, samples] of Object.entries(signals)) {
    let sum = 0;
    let min = Infinity;
    let max = -Infinity;
    for (const v of samples) {
      sum += v;
      if (v < min) min = v;
      if (v > max) max = v;
    }
    summary[name] = { mean: round(sum / samples.length), min: round(min), max: round(max) };
  }
  return summary;
}

function round(v: number): number {
  return Math.round(v * 1000) / 1000;
}
