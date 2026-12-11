# Machine Health Monitor

![CI](https://github.com/Jatin1Mathur/machine-health-monitor/actions/workflows/ci.yml/badge.svg)
![Angular](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

A full-stack web app for **condition monitoring on the shop floor**. It records
load cycles of hydraulic test rigs, asks a machine-learning service for the
condition of each component (cooler, valve, pump, accumulator) and shows
maintenance staff which machine needs attention, and why.

**Angular** frontend · **Node.js/Express** REST API in TypeScript · **PostgreSQL**
with **Drizzle ORM** · **Python ML service** from my project
[hydraulic-condition-analysis](https://github.com/Jatin1Mathur/hydraulic-condition-analysis)
· **Docker** · **GitHub Actions** · deployable to **Azure Container Apps**.

![Shop-floor overview](docs/screenshots/overview.png)

| Machine detail | Maintenance alerts |
|---|---|
| ![Machine detail](docs/screenshots/machine-detail.png) | ![Alerts](docs/screenshots/alerts.png) |

## Features

- **Shop-floor overview:** every rig with its status, worst first; KPI tiles; filter by production line; auto-refresh every 30 s.
- **Machine detail:** health of each component with model confidence, sensor trend chart (mean + min/max band, points coloured by status), sortable and paged cycle history. The chart opens on the sensor that explains the current problem (e.g. cooling efficiency for a failing cooler).
- **Maintenance alerts:** raised when a component leaves its optimal state; no repeated alerts while one is open, escalation from warning to critical; acknowledge from the detail page or the alerts list.
- **Add machine:** reactive form with field validation, server errors shown on the right field, warning before leaving with unsaved input.
- **Resilient:** if the ML service is down, cycles are still stored and the UI shows "degraded" instead of failing.
- **REST API documented with OpenAPI 3.1 / Swagger UI**, generated from the same Zod schemas that validate requests.

## Architecture

```mermaid
flowchart LR
    subgraph Browser
      UI[Angular 22 SPA<br/>Material · RxJS · Signals · Chart.js]
    end
    UI -- "/api (HTTP/JSON)" --> NG[Nginx<br/>static files + reverse proxy<br/>CSP & security headers]
    NG --> API[Node.js / Express API<br/>TypeScript · Zod · Swagger]
    API -- Drizzle ORM --> DB[(PostgreSQL 16)]
    API -- "POST /predict/cycle" --> ML[ML service<br/>FastAPI + scikit-learn<br/>or mock for dev/CI]
    DEV[ESP32 / test rig / importer] -- "POST /api/machines/:id/cycles" --> API
```

**Recording a cycle** (`POST /api/machines/:id/cycles` with the raw samples of all 17 sensors):

1. Zod validates the payload (all 17 sensors, at least 6 finite samples each).
2. The cycle is rejected with `409` if its number already exists (idempotent retries).
3. A per-sensor summary (mean/min/max) is stored; raw samples are not, which keeps the database small.
4. The samples go to the ML service, which returns a class label and confidence per component.
5. Labels are mapped to `ok / warning / critical`; the worst one is the machine status.
6. Alerts are created for components that are not OK, unless the same or a worse alert is still open.

### API layers

```
routes/        HTTP only: parse with Zod, call a service, send JSON
services/      business rules: cycles, predictions, alert de-duplication, ML client
repositories/  interfaces + Drizzle (PostgreSQL) implementation
domain/        sensors, label → status mapping, signal summary
```

Services depend on repository **interfaces**, so the business logic is tested
with in-memory repositories, and once more against a real PostgreSQL.

## Tech stack

| Layer | Technologies |
|---|---|
| Frontend | Angular 22 (standalone components, signals, lazy-loaded routes, route guards, reactive forms, HTTP interceptor), RxJS, Angular Material, ng2-charts / Chart.js, SCSS |
| Backend | Node.js 22, Express 5, TypeScript, Zod 4, Drizzle ORM, node-postgres, Swagger UI (OpenAPI 3.1), Helmet, Pino logging |
| Data | PostgreSQL 16 (JSONB, unique and composite indexes), Drizzle migrations |
| ML | FastAPI + scikit-learn service from [hydraulic-condition-analysis](https://github.com/Jatin1Mathur/hydraulic-condition-analysis); dependency-free Node.js mock with the same contract |
| Testing | Jest + Supertest (API), PostgreSQL integration tests, Vitest + Angular TestBed (frontend), Playwright (E2E on desktop and tablet) |
| Delivery | Docker multi-stage builds, Nginx (non-root), Docker Compose, GitHub Actions, Azure Container Apps + Azure Database for PostgreSQL |

## Quick start (Docker)

```bash
docker compose up --build                 # web on http://localhost:8080
docker compose --profile demo run --rm seed   # 4 demo rigs, 40 cycles each
```

- App: http://localhost:8080
- Swagger UI: http://localhost:3000/api/docs

The demo rigs show four scenarios: **Rig A** healthy, **Rig B** cooler degrading,
**Rig C** valve lag, **Rig D** pump leakage + low accumulator pressure.

## Local development

Requirements: Node.js 22, PostgreSQL 16.

```bash
# 1. database
createdb mhm   # or: docker compose up db

# 2. ML mock (or the real FastAPI service on :8000)
node tools/ml-mock/server.js

# 3. API on :3000
cd api && cp .env.example .env && npm ci
npm run db:migrate && npm run dev
npm run seed                      # demo data (second terminal)

# 4. Angular on :4200 (proxies /api to :3000)
cd web && npm ci && npm start
```

## Tests

| Suite | Command | What it covers |
|---|---|---|
| API | `cd api && npm test` | 54 tests, 96 % line coverage: domain rules, ML client (timeouts, bad responses), every endpoint incl. validation and error cases, alert de-duplication, ML-down fallback |
| API + PostgreSQL | `TEST_DATABASE_URL=postgres://… npm test` | migrations, real SQL queries, unique constraints |
| Web | `cd web && npx ng test` | 32 tests: API service, interceptor, guards, form validation and server errors, dashboard logic, pipes |
| E2E | `cd e2e && npx playwright test` | 12 tests of user flows on desktop and tablet, plus a check that no page logs a console error or CSP violation |

GitHub Actions runs lint, type check, all unit and integration tests (with a
PostgreSQL service container), the production builds, and then Playwright
against the complete Docker Compose stack.

## Real data

The ML model is trained on the UCI dataset
[Condition monitoring of hydraulic systems](https://archive.ics.uci.edu/dataset/447)
(2,205 cycles, 17 sensors). To use it end to end:

```bash
# 1. real model instead of the mock (see docker-compose.real-ml.yml)
docker compose -f docker-compose.yml -f docker-compose.real-ml.yml up --build

# 2. import real cycles from the dataset files (PS1.txt … SE.txt)
cd api && npm run import:uci -- --dir ./data/uci --machine "UCI Rig" --from 1 --count 100
```

## Design decisions

- **Angular over React:** the job domain (internal industrial tools) favours a complete framework with routing, forms, HTTP and DI built in, and strict TypeScript everywhere. Signals keep component state simple; RxJS is used where streams matter (polling, cancelling outdated requests with `switchMap`).
- **Express (Node.js) for the web API, FastAPI (Python) for the model:** each service uses the ecosystem it is best at. The web API owns user-facing concerns (validation, persistence, alerts); the ML service only predicts. They talk over a small HTTP contract that is validated on both sides.
- **Drizzle over Prisma:** SQL-like, fully typed queries, no separate query engine binary; migrations are plain SQL files that can be reviewed.
- **Zod as the single source of truth:** the same schemas validate requests and generate the OpenAPI docs, so docs cannot drift from behaviour.
- **Summaries, not raw samples, in the database:** one cycle has ~44,000 samples. The trend charts need mean/min/max per sensor; storing raw data would grow the table by ~0.5 MB per cycle.
- **Alert de-duplication:** one open alert per component and severity. A rig that stays degraded must not create hundreds of alerts that maintenance staff learn to ignore.
- **Playwright over Cypress:** runs on several browsers and viewports, handles native dialogs (the unsaved-changes guard), and records traces for failed CI runs.
- **Strict Content-Security-Policy:** only the app's own origin. Fonts and icons are bundled instead of loaded from Google's CDN, which keeps the app GDPR-friendly and working on shop-floor networks without internet. Angular's critical-CSS inlining is turned off because its inline `onload` handler would need `unsafe-inline`.
- **Lazy loading:** every page is its own chunk; Chart.js (~280 kB) is only loaded with the machine detail page. Initial download: ~124 kB compressed.

## Project structure

```
api/            Node.js REST API (Express, TypeScript, Drizzle, Zod)
  src/          app, routes, services, repositories, domain, db schema
  drizzle/      SQL migrations
  scripts/      demo seed, UCI dataset importer, synthetic cycle generator
  tests/        unit, API and PostgreSQL integration tests
web/            Angular 22 app
  src/app/core/      API service, models, interceptor, guards
  src/app/features/  overview, machine detail + chart, form, alerts
  nginx/             production Nginx config and security headers
e2e/            Playwright end-to-end tests
tools/ml-mock/  mock of the ML service (same HTTP contract)
docs/           Azure deployment guide, learning guide, screenshots
```

## Deployment

See [docs/DEPLOY-AZURE.md](docs/DEPLOY-AZURE.md): Azure Container Apps (web
public, API and ML internal) with Azure Database for PostgreSQL, images built by
Azure Container Registry.

## Learning notes

[docs/LEARNING.md](docs/LEARNING.md) explains the concepts used in this project
step by step, with questions to practise for interviews.

## License

MIT © Jatin Mathur
