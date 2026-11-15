# HireTrack

**An AI-powered job application tracker.** Follow every application on a Kanban board, get a
match score and a tailored cover letter for each posting, see what is working in your search,
and get a reminder email when it is time to follow up.

[![CI](https://github.com/yacade2022/HireTrack/actions/workflows/ci.yml/badge.svg)](https://github.com/yacade2022/HireTrack/actions/workflows/ci.yml)

**Live demo:** _add your Vercel URL here_ (click **Try the demo**: no sign-up needed)

![The board, light theme](docs/screenshots/board-light.png)

| Application detail                                      | Statistics                                |
| ------------------------------------------------------- | ----------------------------------------- |
| ![Application detail](docs/screenshots/application.png) | ![Statistics](docs/screenshots/stats.png) |

| Landing page                                  | Dark theme                                     |
| --------------------------------------------- | ---------------------------------------------- |
| ![Landing page](docs/screenshots/landing.png) | ![Dark theme](docs/screenshots/board-dark.png) |

## Features

- **Kanban board**: drag applications from Wishlist to Offer, with mouse, touch or keyboard
  (screen-reader announcements included). Every status change is recorded in a timeline.
- **AI job analysis**: from the job description and your resume, Claude extracts the
  required skills, scores the match and drafts a cover letter. Runs as a background job, with
  retries and a per-user quota.
- **Statistics**: response rate, interview rate, time to first answer, funnel and weekly
  activity, over 30 days to all time.
- **Follow-up reminders**: no answer after N days? One digest email a day lists the
  applications worth a follow-up.
- **REST API**: `/api/v1` with an OpenAPI 3.1 spec generated from the validation schemas, and
  interactive docs at `/docs`.
- Email/password and GitHub sign-in, one-click demo account, light/dark theme, responsive.

## Architecture

```mermaid
flowchart LR
  Browser(["Browser"])

  subgraph Vercel["Next.js 15 on Vercel"]
    direction TB
    UI["Pages<br/>(React Server Components)"]
    SA["Server actions"]
    API["REST API /api/v1<br/>+ OpenAPI"]
    Jobs["/api/inngest<br/>(background functions)"]
    Services["Services<br/>business rules, Result types"]
    Repos["Repositories<br/>Prisma queries, scoped by userId"]
    UI --> Services
    SA --> Services
    API --> Services
    Jobs --> Services
    Services --> Repos
  end

  Browser --> UI & SA & API
  Repos --> PG[("PostgreSQL<br/>Neon")]
  Services -- "events" --> Inngest["Inngest<br/>queue + cron"]
  Inngest -- "runs steps" --> Jobs
  Jobs --> Claude["Claude API"]
  Jobs --> Resend["Resend<br/>email"]
  Services --> Upstash[("Upstash Redis<br/>rate limit")]
  Vercel -. "errors" .-> Sentry["Sentry"]
```

Every entry point (page, server action, REST route, background job) goes through the same
services, so a rule such as "moving a card to Applied schedules a follow-up" lives in exactly
one place. Repositories are the only code that talks to Prisma, and every query is scoped by
`userId`.

```
src/
├── app/                 routes: (auth), (dashboard), api/v1, api/inngest, docs
├── components/
│   ├── ui/              shadcn/ui primitives
│   └── features/        board, applications, stats, AI, settings…
├── inngest/             background functions (AI analysis, reminder cron)
├── lib/                 pure helpers: positions, stats, formatting, env, logger
├── schemas/             Zod schemas: forms, API bodies, OpenAPI (single source of truth)
└── server/
    ├── actions/         server actions (UI → services)
    ├── api/             REST plumbing: auth, errors, OpenAPI document
    ├── services/        business logic
    └── repositories/    database access
```

## Tech stack

| Area          | Choice                             | Why                                                                                                  |
| ------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Framework     | Next.js 15 (App Router), React 19  | Server Components keep data fetching on the server; one deployable for UI, API and jobs.             |
| Language      | TypeScript (strict, no `any`)      | Types flow from Zod schemas to forms, services and API responses.                                    |
| Database      | PostgreSQL + Prisma 7              | Relational data with real constraints; typed queries; versioned migrations.                          |
| Validation    | Zod 4                              | One schema per input validates forms, server actions and API bodies, and generates the OpenAPI spec. |
| Auth          | Auth.js v5                         | Credentials + OAuth with JWT sessions; checked in middleware and again in each layout.               |
| UI            | Tailwind CSS 4, shadcn/ui, dnd-kit | Accessible Radix primitives I own the code of; dnd-kit for keyboard-accessible drag & drop.          |
| AI            | Claude API (structured outputs)    | The response is parsed against a Zod schema, so the UI never renders malformed AI output.            |
| Background    | Inngest                            | Durable steps, retries and cron on serverless, with no worker or queue to operate.                   |
| Rate limiting | Upstash Redis                      | Shared counters across serverless instances (in-memory limits would reset per instance).             |
| Email         | Resend                             | Simple API with idempotency keys, so a retried job never sends the same email twice.                 |
| Observability | Sentry + structured JSON logs      | Errors with stack traces and request context; logs that can be queried by field.                     |
| Testing       | Vitest, Playwright, GitHub Actions | Unit, integration (real PostgreSQL) and end-to-end tests on every push.                              |

## Getting started

Requirements: Node.js 22+, Docker.

```bash
npm install && cp .env.example .env          # defaults work locally
docker compose up -d                         # PostgreSQL, Redis (Upstash API), Inngest dev server
npm run db:deploy && npm run db:seed && npm run dev
```

Open http://localhost:3000 and click **Try the demo**. The Inngest dashboard (every background
run, with its steps) is at http://localhost:8288.

AI analysis needs `ANTHROPIC_API_KEY` in `.env`; without it the button is disabled with an
explanation. Without `RESEND_API_KEY`, reminder emails are printed in the terminal instead of
sent. Every variable is documented in [`.env.example`](.env.example).

## Testing

```bash
npm test                    # unit: pure logic, no database (~1 s)
npm run test:integration    # services against a real PostgreSQL
npm run test:e2e            # Playwright, against a running app (npm run dev)
npm run test:coverage       # both Vitest projects, with a coverage report
```

`test:integration` needs `TEST_DATABASE_URL` pointing at a disposable database, e.g.
`postgresql://hiretrack:hiretrack@localhost:5432/hiretrack_test` (create it once with
`docker compose exec db createdb -U hiretrack hiretrack_test`). The setup applies the migrations,
empties every table between tests, and refuses to run on a database whose name does not
contain `test`.

CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs, on every push and pull
request: formatting, lint, type check and unit tests; integration tests against a PostgreSQL
service container; then a production build exercised by the Playwright suite.

## Deployment

Vercel + Neon + Inngest + Upstash + Resend + Sentry, all on free tiers: see the step-by-step
[deployment guide](docs/deployment.md).

## Technical decisions

**Layered server code, typed results.** Routes, server actions and jobs are thin; services hold
the rules; repositories hold the queries. Expected failures (not found, validation, conflict)
are returned as `Result` values rather than thrown, so TypeScript forces every caller to handle
them, and the codes map 1:1 to HTTP statuses in the REST API. Only unexpected errors throw, and
those are logged and reported, never shown to the user.

**Ownership by construction.** Every repository query filters by `userId`. Another user's
application is indistinguishable from a missing one (404, never 403), so ids cannot be probed.

**Kanban ordering with fractional positions.** A card's position is a float between its
neighbours, so a move updates one row instead of renumbering the column. When repeated inserts
exhaust float precision, the column is rebalanced inside the same transaction. The client only
sends "column + index"; the server recomputes the position from the database, so a stale or
tampered client cannot corrupt the order.

**One transaction per state change.** Moving a card writes its status, its position, a history
row and its follow-up reminder atomically. The reminder is scheduled eagerly at that moment, so
the daily job only reads due rows from an index instead of scanning every application.

**AI as a durable background job.** The request only creates a `PENDING` analysis and emits an
event; Inngest runs the Claude call as a retried step. Transient failures (rate limits, 5xx,
timeouts, a reply that fails schema validation) are retried with backoff; permanent ones (a
rejected request, a refusal) are recorded immediately instead of retried in vain. The output is
validated against a Zod schema with structured outputs. A per-user
quota (10 per 24 h, Upstash) protects the API budget.

**Idempotent emails.** Each digest is sent with an idempotency key derived from the user and
the exact reminders it contains, and reminders are marked sent with a conditional update
(`sentAt IS NULL`), so a retried or duplicated job cannot email twice.

**Zod as the single source of truth.** The same schema validates the form, the server action
and the API body, and generates the OpenAPI document, so the documentation cannot drift from
the code.

**Statistics as a pure function.** One query loads the rows; `computeStats` (no I/O) derives
every number. It is unit-tested with fixed dates, and the charts are plain CSS with a data-table
alternative, with no chart library to ship to the browser.

**Tests where the bugs are.** Pure logic gets fast unit tests. Services are tested against a
real PostgreSQL rather than mocks, because the interesting failures (constraints, transactions,
concurrent inserts) only happen there. Playwright covers the journeys that must never break, and
waits on the board's screen-reader announcements instead of sleeping.

**Performance budget.** Two changes halved the JavaScript loaded on every page (197 kB to
104 kB shared): `optimizePackageImports` for the `radix-ui` barrel, which otherwise ships every
Radix component, and loading the Sentry browser SDK after hydration instead of in the main
bundle.

**Security basics.** Passwords hashed with bcrypt; sign-in takes the same time whether or not
the account exists and does not say which field was wrong; redirects after sign-in are
restricted to same-site paths; security headers on every response; secrets validated at boot
and never sent to the browser.
