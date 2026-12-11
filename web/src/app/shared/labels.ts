import type { ComponentName } from '../core/models';

export const COMPONENT_INFO: Record<ComponentName, { label: string; icon: string }> = {
  cooler: { label: 'Cooler', icon: 'mode_fan' },
  valve: { label: 'Valve', icon: 'valve' },
  pump: { label: 'Pump', icon: 'water_pump' },
  accumulator: { label: 'Accumulator', icon: 'battery_charging_full' },
};
