import { ApiError, notFound } from '../middleware/errors';
import type { CreateMachineInput } from '../schemas';
import type { MachineRepository } from '../repositories/types';

export function createMachineService(machines: MachineRepository) {
  return {
    list: () => machines.list(),

    async get(id: number) {
      const machine = await machines.findById(id);
      if (!machine) throw notFound(`Machine ${id}`);
      return machine;
    },

    async create(input: CreateMachineInput) {
      if (await machines.findByName(input.name)) {
        throw new ApiError(409, 'duplicate_machine', `A machine named "${input.name}" already exists`);
      }
      return machines.create(input);
    },
  };
}

export type MachineService = ReturnType<typeof createMachineService>;
