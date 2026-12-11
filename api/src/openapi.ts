import { z } from 'zod';
import { CreateCycleBody, CreateMachineBody } from './schemas';

/**
 * OpenAPI 3.1 description of the API. Request bodies are generated from the
 * same Zod schemas the routes use for validation (z.toJSONSchema), so the docs
 * and the real validation cannot drift apart.
 */
const json = (schema: object) => ({ 'application/json': { schema } });
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const idParam = { name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } };
const errorResponse = (description: string) => ({ description, content: json(ref('Error')) });

const status = { type: 'string', enum: ['ok', 'warning', 'critical'] };
const condition = {
  type: 'object',
  properties: {
    label: { type: 'integer' },
    description: { type: 'string' },
    confidence: { type: 'number' },
    status,
  },
};

export const openApiDocument = {
  openapi: '3.1.0',
  info: {
    title: 'Machine Health Monitor API',
    version: '1.0.0',
    description:
      'Stores load cycles of hydraulic test rigs, gets component condition predictions from the ML service and raises maintenance alerts.',
  },
  servers: [{ url: '/api' }],
  tags: [{ name: 'Machines' }, { name: 'Cycles' }, { name: 'Alerts' }, { name: 'System' }],
  paths: {
    '/health': {
      get: {
        tags: ['System'],
        summary: 'Health of the API, database and ML service',
        responses: { 200: { description: 'All dependencies up' }, 503: { description: 'A dependency is down' } },
      },
    },
    '/sensors': {
      get: { tags: ['System'], summary: 'The 17 sensors of the rig with units', responses: { 200: { description: 'OK' } } },
    },
    '/machines': {
      get: {
        tags: ['Machines'],
        summary: 'List machines with latest status and open alerts',
        responses: { 200: { description: 'OK', content: json({ type: 'array', items: ref('MachineOverview') }) } },
      },
      post: {
        tags: ['Machines'],
        summary: 'Register a machine',
        requestBody: { required: true, content: json(z.toJSONSchema(CreateMachineBody)) },
        responses: {
          201: { description: 'Created', content: json(ref('Machine')) },
          400: errorResponse('Validation failed'),
          409: errorResponse('Name already used'),
        },
      },
    },
    '/machines/{id}': {
      get: {
        tags: ['Machines'],
        summary: 'Get one machine',
        parameters: [idParam],
        responses: { 200: { description: 'OK', content: json(ref('Machine')) }, 404: errorResponse('Not found') },
      },
    },
    '/machines/{id}/cycles': {
      get: {
        tags: ['Cycles'],
        summary: 'Recent cycles with sensor summary and prediction (newest first)',
        parameters: [idParam, { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 500, default: 60 } }],
        responses: { 200: { description: 'OK' }, 404: errorResponse('Machine not found') },
      },
      post: {
        tags: ['Cycles'],
        summary: 'Record one 60 s load cycle (raw samples of all 17 sensors)',
        description:
          'Stores the cycle, calls the ML service and raises alerts. If the ML service is unavailable the cycle is still stored and `prediction` is null with `warning: "ml_unavailable"`.',
        parameters: [idParam],
        requestBody: { required: true, content: json(z.toJSONSchema(CreateCycleBody, { unrepresentable: 'any' })) },
        responses: {
          201: { description: 'Stored' },
          400: errorResponse('Validation failed'),
          404: errorResponse('Machine not found'),
          409: errorResponse('Cycle number already stored'),
        },
      },
    },
    '/alerts': {
      get: {
        tags: ['Alerts'],
        summary: 'List maintenance alerts',
        parameters: [
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['open', 'acknowledged', 'all'], default: 'open' } },
          { name: 'machineId', in: 'query', schema: { type: 'integer' } },
        ],
        responses: { 200: { description: 'OK', content: json({ type: 'array', items: ref('Alert') }) } },
      },
    },
    '/alerts/{id}/acknowledge': {
      patch: {
        tags: ['Alerts'],
        summary: 'Acknowledge an alert',
        parameters: [idParam],
        responses: { 200: { description: 'OK', content: json(ref('Alert')) }, 404: errorResponse('Not found') },
      },
    },
  },
  components: {
    schemas: {
      Error: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: { code: { type: 'string' }, message: { type: 'string' }, details: {} },
            required: ['code', 'message'],
          },
        },
      },
      Machine: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          name: { type: 'string' },
          line: { type: 'string' },
          location: { type: 'string' },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
      MachineOverview: {
        allOf: [
          ref('Machine'),
          {
            type: 'object',
            properties: {
              status: { type: 'string', enum: ['ok', 'warning', 'critical', 'unknown'] },
              lastCycleAt: { type: ['string', 'null'], format: 'date-time' },
              cycleCount: { type: 'integer' },
              openAlerts: { type: 'integer' },
            },
          },
        ],
      },
      Prediction: {
        type: 'object',
        properties: {
          overallStatus: status,
          components: {
            type: 'object',
            properties: { cooler: condition, valve: condition, pump: condition, accumulator: condition },
          },
        },
      },
      Alert: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          machineId: { type: 'integer' },
          machineName: { type: 'string' },
          cycleNo: { type: 'integer' },
          component: { type: 'string', enum: ['cooler', 'valve', 'pump', 'accumulator'] },
          severity: status,
          message: { type: 'string' },
          acknowledged: { type: 'boolean' },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
    },
  },
};
