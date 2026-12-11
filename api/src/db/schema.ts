import {
  boolean,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';

export const healthStatus = pgEnum('health_status', ['ok', 'warning', 'critical']);
export const component = pgEnum('component', ['cooler', 'valve', 'pump', 'accumulator']);

/** A hydraulic test rig or production machine on the shop floor. */
export const machines = pgTable('machines', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  line: text('line').notNull(),
  location: text('location').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Per-sensor summary of one 60 s load cycle: { PS1: { mean, min, max }, ... }. */
export type SensorSummary = Record<string, { mean: number; min: number; max: number }>;

/** One recorded load cycle. (machine_id, cycle_no) is unique so retries are idempotent. */
export const cycles = pgTable(
  'cycles',
  {
    id: serial('id').primaryKey(),
    machineId: integer('machine_id')
      .notNull()
      .references(() => machines.id, { onDelete: 'cascade' }),
    cycleNo: integer('cycle_no').notNull(),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
    sensors: jsonb('sensors').$type<SensorSummary>().notNull(),
  },
  (t) => [
    uniqueIndex('cycles_machine_cycle_uq').on(t.machineId, t.cycleNo),
    index('cycles_machine_recorded_idx').on(t.machineId, t.recordedAt),
  ],
);

/** Condition of one component as returned by the ML service. */
export type ComponentCondition = {
  label: number;
  description: string;
  confidence: number;
  status: 'ok' | 'warning' | 'critical';
};
export type ComponentConditions = Record<'cooler' | 'valve' | 'pump' | 'accumulator', ComponentCondition>;

/** ML prediction for a cycle. Missing when the ML service was unavailable. */
export const predictions = pgTable('predictions', {
  id: serial('id').primaryKey(),
  cycleId: integer('cycle_id')
    .notNull()
    .unique()
    .references(() => cycles.id, { onDelete: 'cascade' }),
  components: jsonb('components').$type<ComponentConditions>().notNull(),
  overallStatus: healthStatus('overall_status').notNull(),
  modelLatencyMs: real('model_latency_ms'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Maintenance alert raised when a component is not in its optimal state. */
export const alerts = pgTable(
  'alerts',
  {
    id: serial('id').primaryKey(),
    machineId: integer('machine_id')
      .notNull()
      .references(() => machines.id, { onDelete: 'cascade' }),
    cycleId: integer('cycle_id')
      .notNull()
      .references(() => cycles.id, { onDelete: 'cascade' }),
    component: component('component').notNull(),
    severity: healthStatus('severity').notNull(),
    message: text('message').notNull(),
    acknowledged: boolean('acknowledged').notNull().default(false),
    acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('alerts_open_idx').on(t.acknowledged, t.createdAt)],
);

export type Machine = typeof machines.$inferSelect;
export type Cycle = typeof cycles.$inferSelect;
export type Prediction = typeof predictions.$inferSelect;
export type Alert = typeof alerts.$inferSelect;
