import { notFound } from '../middleware/errors';
import type { AlertRepository } from '../repositories/types';

export function createAlertService(alerts: AlertRepository) {
  return {
    list: (filter: Parameters<AlertRepository['list']>[0]) => alerts.list(filter),

    async acknowledge(id: number) {
      const alert = await alerts.acknowledge(id);
      if (!alert) throw notFound(`Alert ${id}`);
      return alert;
    },
  };
}

export type AlertService = ReturnType<typeof createAlertService>;
