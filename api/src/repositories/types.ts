import type { Alert, ComponentConditions, Cycle, Machine, Prediction, SensorSummary } from '../db/schema';
import type { ComponentName, HealthStatus } from '../domain/hydraulics';

/**
 * Repository interfaces. Services depend on these, not on Drizzle, so the
 * business logic can be tested with in-memory fakes and no database.
 */

export interface MachineOverview extends Machine {
  status: HealthStatus | 'unknown';
  lastCycleAt: Date | null;
  cycleCount: number;
  openAlerts: number;
}

export interface MachineRepository {
  list(): Promise<MachineOverview[]>;
  findById(id: number): Promise<Machine | undefined>;
  findByName(name: string): Promise<Machine | undefined>;
  create(data: { name: string; line: string; location: string }): Promise<Machine>;
}

export interface CycleWithPrediction extends Cycle {
  prediction: Prediction | null;
}

export interface CycleRepository {
  /** Newest first. */
  listByMachine(machineId: number, limit: number): Promise<CycleWithPrediction[]>;
  exists(machineId: number, cycleNo: number): Promise<boolean>;
  create(data: { machineId: number; cycleNo: number; recordedAt?: Date; sensors: SensorSummary }): Promise<Cycle>;
  savePrediction(data: {
    cycleId: number;
    components: ComponentConditions;
    overallStatus: HealthStatus;
    modelLatencyMs: number;
  }): Promise<Prediction>;
}

export interface AlertWithMachine extends Alert {
  machineName: string;
  cycleNo: number;
}

export interface AlertRepository {
  list(filter: { status: 'open' | 'acknowledged' | 'all'; machineId?: number }): Promise<AlertWithMachine[]>;
  createMany(
    rows: { machineId: number; cycleId: number; component: ComponentName; severity: HealthStatus; message: string }[],
  ): Promise<Alert[]>;
  acknowledge(id: number): Promise<Alert | undefined>;
}

export interface Repositories {
  machines: MachineRepository;
  cycles: CycleRepository;
  alerts: AlertRepository;
}
