import { z } from 'zod';
import { MIN_SAMPLES, SENSOR_NAMES } from '../domain/hydraulics';

/** Route parameter like /machines/:id */
export const IdParam = z.object({ id: z.coerce.number().int().positive() });

export const CreateMachineBody = z.object({
  name: z.string().trim().min(3, 'at least 3 characters').max(60),
  line: z.string().trim().min(1, 'required').max(40),
  location: z.string().trim().min(1, 'required').max(60),
});
export type CreateMachineInput = z.infer<typeof CreateMachineBody>;

const sample = z.number().finite();

/**
 * One 60 s load cycle with the raw samples of all 17 sensors.
 * Same contract as the FastAPI service's /predict/cycle, so the payload can
 * be forwarded unchanged.
 */
export const CreateCycleBody = z
  .object({
    cycleNo: z.number().int().nonnegative(),
    recordedAt: z.iso.datetime({ offset: true }).optional(),
    signals: z.record(z.string(), z.array(sample).min(MIN_SAMPLES, `each sensor needs at least ${MIN_SAMPLES} samples`)),
  })
  .superRefine((body, ctx) => {
    const sent = Object.keys(body.signals);
    const missing = SENSOR_NAMES.filter((s) => !sent.includes(s));
    const unknown = sent.filter((s) => !SENSOR_NAMES.includes(s));
    if (missing.length) {
      ctx.addIssue({ code: 'custom', path: ['signals'], message: `missing sensors: ${missing.join(', ')}` });
    }
    if (unknown.length) {
      ctx.addIssue({ code: 'custom', path: ['signals'], message: `unknown sensors: ${unknown.join(', ')}` });
    }
  });
export type CreateCycleInput = z.infer<typeof CreateCycleBody>;

export const ListCyclesQuery = z.object({
  limit: z.coerce.number().int().min(1).max(500).default(60),
});

export const ListAlertsQuery = z.object({
  status: z.enum(['open', 'acknowledged', 'all']).default('open'),
  machineId: z.coerce.number().int().positive().optional(),
});

/** Response of the FastAPI service, validated before we trust it. */
const ConditionOut = z.object({ label: z.number().int(), description: z.string(), confidence: z.number() });
export const MlPredictionResponse = z.object({
  cooler: ConditionOut,
  valve: ConditionOut,
  pump: ConditionOut,
  accumulator: ConditionOut,
});
export type MlPrediction = z.infer<typeof MlPredictionResponse>;
