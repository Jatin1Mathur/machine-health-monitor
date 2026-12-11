import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import pino, { type Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { errorHandler, notFoundHandler } from './middleware/errors';
import { openApiDocument } from './openapi';
import type { Repositories } from './repositories/types';
import { alertRoutes, machineRoutes, metaRoutes } from './routes';
import { createAlertService } from './services/alert.service';
import { createCycleService } from './services/cycle.service';
import { createMachineService } from './services/machine.service';
import type { MlClient } from './services/ml-client';

export interface AppDeps {
  repos: Repositories;
  ml: MlClient;
  /** Returns true when the database answers. */
  dbHealthy: () => Promise<boolean>;
  corsOrigin?: string;
  log?: Logger;
}

/**
 * Builds the Express app from its dependencies (dependency injection), so
 * tests can pass in-memory repositories and a fake ML client.
 */
export function createApp(deps: AppDeps) {
  const log = deps.log ?? pino({ level: 'silent' });
  const machineService = createMachineService(deps.repos.machines);
  const cycleService = createCycleService({ repos: deps.repos, machineService, ml: deps.ml, log });
  const alertService = createAlertService(deps.repos.alerts);

  const app = express();
  app.disable('x-powered-by');
  app.use(pinoHttp({ logger: log }));
  // Swagger UI needs inline scripts/styles; the API itself only serves JSON.
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cors({ origin: deps.corsOrigin ?? 'http://localhost:4200' }));
  // One cycle carries ~49k samples (6 sensors x 6000 at 100 Hz, ...), roughly 0.5 MB as JSON.
  app.use(express.json({ limit: '5mb' }));

  const api = express.Router();
  api.get('/health', async (_req, res) => {
    const [database, mlService] = await Promise.all([deps.dbHealthy(), deps.ml.health()]);
    // ML down = degraded (cycles are still stored); DB down = unhealthy.
    const status = !database ? 'down' : mlService ? 'ok' : 'degraded';
    res.status(database ? 200 : 503).json({ status, database, mlService });
  });
  api.use('/', metaRoutes());
  api.use('/machines', machineRoutes(machineService, cycleService));
  api.use('/alerts', alertRoutes(alertService));
  api.get('/openapi.json', (_req, res) => {
    res.json(openApiDocument);
  });
  api.use('/docs', swaggerUi.serve, swaggerUi.setup(openApiDocument, { customSiteTitle: 'Machine Health Monitor API' }));

  app.use('/api', api);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
