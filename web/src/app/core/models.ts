/** Types of the REST API (see /api/docs on the backend). */

export type HealthStatus = 'ok' | 'warning' | 'critical';
export type MachineStatus = HealthStatus | 'unknown';
export type ComponentName = 'cooler' | 'valve' | 'pump' | 'accumulator';

export const COMPONENTS: readonly ComponentName[] = ['cooler', 'valve', 'pump', 'accumulator'];

export interface Machine {
  id: number;
  name: string;
  line: string;
  location: string;
  createdAt: string;
}

export interface MachineOverview extends Machine {
  status: MachineStatus;
  lastCycleAt: string | null;
  cycleCount: number;
  openAlerts: number;
}

export interface NewMachine {
  name: string;
  line: string;
  location: string;
}

export interface ComponentCondition {
  label: number;
  description: string;
  confidence: number;
  status: HealthStatus;
}

export interface Prediction {
  id: number;
  cycleId: number;
  components: Record<ComponentName, ComponentCondition>;
  overallStatus: HealthStatus;
  modelLatencyMs: number | null;
  createdAt: string;
}

export type SensorSummary = Record<string, { mean: number; min: number; max: number }>;

export interface Cycle {
  id: number;
  machineId: number;
  cycleNo: number;
  recordedAt: string;
  sensors: SensorSummary;
  prediction: Prediction | null;
}

export interface Sensor {
  name: string;
  label: string;
  unit: string;
  samples: number;
}

export interface Alert {
  id: number;
  machineId: number;
  machineName: string;
  cycleId: number;
  cycleNo: number;
  component: ComponentName;
  severity: HealthStatus;
  message: string;
  acknowledged: boolean;
  acknowledgedAt: string | null;
  createdAt: string;
}

export type AlertFilter = 'open' | 'acknowledged' | 'all';

export interface ApiHealth {
  status: 'ok' | 'degraded' | 'down';
  database: boolean;
  mlService: boolean;
}

/** Error shape of the API: { error: { code, message, details? } }, normalised by the interceptor. */
export interface ApiError {
  status: number;
  code: string;
  message: string;
  details?: { path: string; message: string }[];
}
