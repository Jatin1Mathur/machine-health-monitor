# Learning guide

This guide walks through the project in the order it is easiest to learn.
Each step names the files to read, the concepts behind them, and a small
exercise. At the end there are interview questions with short answers.

Plan: about 2 hours per step. Run the app locally first (README, "Local
development") so you can try every change.

---

## Step 1 – The big picture (30 min)

Read: `README.md` (architecture diagram, "Recording a cycle").

Explain it out loud in 60 seconds:

> Machines send load cycles to a Node.js REST API. The API validates and stores
> them in PostgreSQL and asks a Python ML service for the condition of four
> components. It raises maintenance alerts. An Angular app shows the shop floor,
> each machine's health and trends, and the alerts.

**German version** (useful at Bosch):

> Maschinen schicken Lastzyklen an eine REST-API in Node.js. Die API prüft und
> speichert die Daten in PostgreSQL und fragt einen ML-Service in Python nach
> dem Zustand von vier Komponenten. Bei Problemen erzeugt sie Wartungsalarme.
> Eine Angular-App zeigt die Übersicht der Maschinen, den Zustand und die
> Sensorverläufe jeder Maschine und die offenen Alarme.

---

## Step 2 – REST API with Express (backend basics)

Read: `api/src/app.ts`, `api/src/routes/index.ts`, `api/src/middleware/errors.ts`

Concepts:
- **Middleware chain:** `helmet` → `cors` → `express.json` → routes → `notFoundHandler` → `errorHandler`. Order matters.
- **REST:** resources (`/machines`, `/machines/:id/cycles`, `/alerts`), verbs (GET read, POST create, PATCH partial update), status codes (200, 201, 400, 404, 409, 503).
- **Express 5:** a rejected promise in a route goes to the error handler automatically (no try/catch in every route).
- **One error format** for the whole API: `{ error: { code, message, details } }`.

Exercise: add `GET /api/machines/:id/alerts`. Hint: reuse `alertService.list({ status: 'all', machineId })`.

## Step 3 – Validation with Zod and OpenAPI

Read: `api/src/schemas/index.ts`, `api/src/openapi.ts`

Concepts:
- **Never trust input:** `CreateCycleBody.parse(req.body)` throws a `ZodError` → 400 with every problem listed.
- `superRefine` for rules across fields (missing / unknown sensors).
- **Validate other services' answers too:** `MlPredictionResponse` checks the ML response.
- `z.toJSONSchema()` turns the same schema into the OpenAPI docs → docs always match the code.

Exercise: limit machine names to letters, digits, spaces and `-`. Check the error in Swagger UI (`/api/docs`).

## Step 4 – Layers, dependency injection, repositories

Read: `api/src/services/cycle.service.ts`, `api/src/repositories/types.ts`, `api/src/repositories/drizzle.ts`, `api/tests/helpers/memory-repos.ts`

Concepts:
- **Routes → services → repositories.** Each layer has one job.
- **Dependency injection:** `createApp({ repos, ml, ... })` receives its dependencies. Tests pass fakes, production passes Drizzle + real HTTP client.
- **Repository pattern:** services know `CycleRepository`, not SQL. Two implementations: PostgreSQL and in-memory.
- **Graceful degradation:** ML down → cycle still stored, `warning: 'ml_unavailable'`.
- **Idempotency:** a retry with the same `cycleNo` gives 409, not a duplicate (also enforced by a unique index).

Exercise: walk through `record()` and write down what happens when (a) the machine does not exist, (b) the ML service times out, (c) the pump is already in an open critical alert.

## Step 5 – PostgreSQL with Drizzle ORM

Read: `api/src/db/schema.ts`, `api/drizzle/0000_init.sql`, `machineRepository.list()` in `drizzle.ts`

Concepts:
- Tables, foreign keys with `on delete cascade`, **unique composite index** `(machine_id, cycle_no)`, enum types.
- **JSONB** for flexible data (sensor summary, component conditions).
- **Migrations:** change `schema.ts` → `npm run db:generate` → review the SQL → `npm run db:migrate`.
- **Correlated subqueries** for the overview (latest status, counts per machine).
- A real bug this project hit: inside the subqueries, an unqualified `"id"` was ambiguous. The in-memory tests could not find it; the PostgreSQL integration test did. That is why both kinds of tests exist.

Exercise: add a `serial_number` column to `machines`, generate and apply the migration.

## Step 6 – Angular basics

Read: `web/src/app/app.config.ts`, `app.routes.ts`, `app.ts`, `core/api.service.ts`

Concepts:
- **Standalone components** (no NgModules), `inject()` for DI.
- **Lazy loading:** `loadComponent` / `loadChildren` – each page is its own JS file. Chart.js is only loaded with the detail page (`detail.routes.ts`).
- **HttpClient** returns Observables; typed with interfaces from `core/models.ts`.
- `withComponentInputBinding()`: route param `:id` becomes the component input `id`.
- **Proxy in dev** (`proxy.conf.json`) and **Nginx in prod** both forward `/api`, so the app always calls `/api`.

Exercise: add a "Machines" counter to the toolbar.

## Step 7 – Signals and RxJS

Read: `features/machines/machine-list.ts`, `machine-detail.ts`

Concepts:
- **Signals** (`signal`, `computed`, `linkedSignal`, `input`) for state the template reads; `OnPush` change detection.
- **RxJS** for async streams:
  - `timer(0, 30000)` + `switchMap` = polling; `switchMap` cancels an outdated request.
  - `combineLatest` loads machine, cycles and alerts in parallel.
  - `catchError` turns a failure into a value, so the stream keeps running.
  - `shareReplay` sends the sensor list request only once.
- `toSignal` / `toObservable` connect both worlds.

Exercise: make the overview refresh interval configurable (10 s / 30 s / 60 s) with a `mat-button-toggle`.

## Step 8 – Forms, guards, interceptors

Read: `features/machines/machine-form.ts` + `.html`, `core/guards.ts`, `core/error.interceptor.ts`

Concepts:
- **Reactive forms:** `NonNullableFormBuilder`, validators, `mat-error` per error, `markAllAsTouched()` on submit.
- **Server errors on the right field:** 409 `duplicate_machine` → `name.setErrors({ duplicate: true })`.
- **Guards:** `canActivate` (machine must exist → else `/not-found`), `canDeactivate` (unsaved changes).
- **Interceptor:** one place that turns every HTTP error into `ApiError` and shows a snackbar for 5xx / network errors.

Exercise: add an optional "description" field (max 200 characters) end to end: Zod schema, Drizzle column, form.

## Step 9 – Charts and Angular Material

Read: `features/machines/sensor-chart.ts`, `machine-detail.html`

Concepts: ng2-charts `baseChart`, datasets built in a `computed`, min/max band with `fill: '+1'`, `MatTableDataSource` with sort + paginator, accessible status chips (icon + text, not colour only).

Exercise: add a second chart showing the model confidence per cycle.

## Step 10 – Testing

Read: `api/tests/api/api.test.ts`, `web/src/app/features/machines/machine-form.spec.ts`, `e2e/tests/machine.spec.ts`

Concepts:
- **Test pyramid:** many fast unit/API tests, a few integration tests (real DB), a few E2E tests (real browser).
- **Supertest** calls the Express app without opening a port.
- **HttpTestingController** fakes the backend for Angular services.
- **Playwright:** user-visible locators (`getByRole`, `getByLabel`), `data-testid` where text is not stable, handling a native `confirm()` dialog, desktop + tablet projects.
- **Functional testing** = does the feature behave as specified from the user's side (that is what the API and E2E tests do).

Exercise: write an E2E test for the line filter on the alerts page after you add one.

## Step 11 – Docker, Nginx, CI, Azure

Read: `api/Dockerfile`, `web/Dockerfile`, `web/nginx/*`, `docker-compose.yml`, `.github/workflows/ci.yml`, `docs/DEPLOY-AZURE.md`

Concepts:
- **Multi-stage builds:** build with dev dependencies, ship only runtime files; run as non-root.
- **Health checks** and `depends_on: condition: service_healthy` for start order.
- **Nginx:** SPA fallback (`try_files … /index.html`), long cache for hashed files, no cache for `index.html`, reverse proxy for `/api`, security headers (CSP).
- **CI pipeline:** lint → type check → tests (with a PostgreSQL service container) → build → E2E on the full stack.
- **Azure Container Apps:** public web app, internal API/ML reached by app name, managed PostgreSQL, secrets as `secretref`.

---

## Interview questions (with short answers)

**Why Angular and not React?**
Angular is a full framework: routing, forms, HTTP, DI and testing are built in and consistent. For internal enterprise and industrial apps with many forms and long lifetimes, that consistency matters. React is a UI library; you choose the rest yourself.

**What are Angular signals and when do you still use RxJS?**
Signals hold synchronous state and update the view precisely (`computed` recalculates only when inputs change). RxJS is for asynchronous streams: polling, cancelling requests (`switchMap`), combining requests. I use both and convert with `toSignal`.

**What does `switchMap` do in the dashboard polling?**
Every 30 s it starts a new request and cancels the previous one if it is still running, so an old answer can never overwrite a newer one.

**How do you protect against invalid data?**
Zod on every request body, query and route param; type-checked database access with Drizzle; the ML service's response is validated too; a unique index as the last safety net against duplicates.

**What happens if the ML service is down?**
The cycle is still stored (no data loss), the response says `ml_unavailable`, `/api/health` reports `degraded`, and the toolbar shows it. Prediction can be added later.

**How do you avoid alert fatigue?**
An alert is only raised if there is no open alert for that component with the same or a higher severity. Warnings escalate to critical; after acknowledging, a new occurrence raises a fresh alert.

**How is the app tested?**
54 API tests (Jest + Supertest) with in-memory repositories plus integration tests on real PostgreSQL, 32 Angular unit tests (Vitest), 12 Playwright E2E tests on desktop and tablet. CI runs all of it on every push.

**What is a reverse proxy and why use one here?**
Nginx serves the Angular files and forwards `/api` to Node.js. The browser sees one origin, so no CORS in production, and the API is not exposed directly.

**Why store summaries instead of raw sensor samples?**
One cycle has ~44,000 samples (~0.5 MB). The UI needs mean/min/max per sensor. Raw data stays in the source system; the ML service gets the raw samples once.

**How did you make the app fast?**
Lazy-loaded routes, Chart.js only on the detail page, OnPush change detection, gzip and long-term caching for hashed files. Initial download ~124 kB compressed.

**What would you add for production at Bosch?**
Authentication (company SSO / Entra ID) with roles (operator, maintenance engineer), audit log for acknowledgements, real-time updates via WebSockets or Server-Sent Events, data retention and partitioning for the cycles table, monitoring (OpenTelemetry), and infrastructure as code (Bicep/Terraform).
