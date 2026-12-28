# Deploying HireTrack

Target setup: **Vercel** (app) + **Neon** (PostgreSQL) + **Inngest** (background jobs) +
**Upstash** (rate limiting) + **Resend** (emails) + **Sentry** (errors). Every service has a
free tier that covers a portfolio deployment.

Order matters a little: create the database first (the build runs migrations), then the
Vercel project, then plug in the other services and redeploy.

---

## 1. Neon (PostgreSQL)

1. Create a project at [neon.tech](https://neon.tech). Pick the region closest to your Vercel
   functions (Vercel defaults to `iad1`, Washington D.C. → Neon `us-east-1`).
2. In **Connection details**, copy two strings:
   - the **pooled** one (host contains `-pooler`) → `DATABASE_URL`
   - the **direct** one → `DIRECT_URL`

   Why two: serverless functions open many short-lived connections, so the app goes through
   Neon's pooler. `prisma migrate` takes advisory locks, which a transaction-mode pooler does
   not support, so migrations use the direct connection (see `prisma.config.ts`).

3. Both need `?sslmode=require` (Neon includes it).

## 2. Vercel (app)

1. Import the GitHub repository at [vercel.com/new](https://vercel.com/new). Framework preset:
   Next.js (detected).
2. **Build command**: set by `vercel.json` (migrations, demo account seed, then the build).
   Migrations run before each production build. If a migration fails, the deploy fails and
   the previous version stays live: the schema and the code never get out of sync.
3. **Environment variables** (Production and Preview):

   | Variable                     | Value                                                       |
   | ---------------------------- | ----------------------------------------------------------- |
   | `DATABASE_URL`               | Neon pooled string                                          |
   | `DIRECT_URL`                 | Neon direct string                                          |
   | `DATABASE_POOL_MAX`          | `5`                                                         |
   | `AUTH_SECRET`                | output of `openssl rand -base64 32`                         |
   | `NEXT_PUBLIC_APP_URL`        | `https://your-app.vercel.app` (or your domain)              |
   | `DEMO_ENABLED`               | `true` to show "Try the demo" (seed first, see step 8)      |
   | `AUTH_GITHUB_ID` / `_SECRET` | optional, see step 3                                        |
   | `ANTHROPIC_API_KEY`          | from [console.anthropic.com](https://console.anthropic.com) |

   `AUTH_URL` is not needed on Vercel (detected from the request).

4. Deploy. The app now works except AI analysis and reminder emails, which need the services
   below.

## 3. GitHub sign-in (optional)

Create an OAuth app at **GitHub → Settings → Developer settings → OAuth Apps**:

- Homepage URL: `https://your-app.vercel.app`
- Callback URL: `https://your-app.vercel.app/api/auth/callback/github`

Set `AUTH_GITHUB_ID` and `AUTH_GITHUB_SECRET`. The GitHub button only appears when both are set.

## 4. Inngest (background jobs)

AI analysis and the daily reminder digest run as Inngest functions served by
`/api/inngest`.

1. Install the **Inngest integration** from the Vercel Marketplace and link the project. It sets
   `INNGEST_EVENT_KEY` and `INNGEST_SIGNING_KEY` and re-syncs the app on every deploy.
   (Without the integration: copy both keys from the Inngest dashboard, then add the app URL
   `https://your-app.vercel.app/api/inngest` under **Apps → Sync new app**.)
2. Check **Apps** in the Inngest dashboard lists three functions: `analyze-application`,
   `schedule-follow-up-reminders` (cron, 08:00 UTC daily) and `send-follow-up-digest`.

`/api/inngest` sets `maxDuration = 300`: a Claude call can take over a minute, and each step
runs within one function invocation. 300 s is the Vercel maximum with Fluid compute (on by
default for new projects).

## 5. Upstash (rate limiting)

AI analysis is limited to 10 per user per 24 h. In production the limiter is **required**:
without it, analysis is refused rather than left unlimited.

1. Create a Redis database at [console.upstash.com](https://console.upstash.com) (same region
   as the app), or install the Upstash integration from the Vercel Marketplace.
2. Copy the **REST** URL and token → `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`.

## 6. Resend (reminder emails)

1. At [resend.com](https://resend.com), add and verify a domain (DNS records), then create an
   API key.
2. Set `RESEND_API_KEY` and `EMAIL_FROM` (e.g. `HireTrack <reminders@your-domain.com>`, an
   address on the verified domain).

Without a verified domain, Resend only delivers to your own account's email address, which is
enough to try the feature.

## 7. Sentry (errors)

1. Create a **Next.js** project at [sentry.io](https://sentry.io).
2. Set `SENTRY_DSN` and `NEXT_PUBLIC_SENTRY_DSN` (same DSN, from **Settings → Client Keys**).
3. Optional, for readable production stack traces: create an auth token
   (**Settings → Auth Tokens**) and set `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`.
   The build then uploads source maps; without the token it skips the upload.

What is captured: server errors (`onRequestError` in `src/instrumentation.ts`), every
`logger.error` call, and client errors caught by the error boundaries. Session replay is off on
purpose: it would record users' applications and resumes.

## 8. Redeploy, seed, verify

1. **Redeploy** so the new variables are picked up (Vercel → Deployments → Redeploy).
2. **Seed the demo account** (only if `DEMO_ENABLED=true`), from your machine:

   ```bash
   DATABASE_URL="<neon direct string>" npm run db:seed
   ```

3. **Smoke test**:
   - [ ] Landing page loads; `/robots.txt`, `/sitemap.xml` and the social preview
         (`/opengraph-image`) respond.
   - [ ] Sign up, sign out, sign in. "Try the demo" opens the seeded board.
   - [ ] Create an application, drag it to Applied, reload: it stays there.
   - [ ] Profile → paste a resume; on an application with a job description, **Analyze with
         AI**: the result appears within a minute, and the run shows in the Inngest dashboard.
   - [ ] Settings → reminders. Trigger `schedule-follow-up-reminders` from the Inngest
         dashboard (**Invoke**) to test the email without waiting for 08:00 UTC.
   - [ ] `/docs` shows the API reference.
   - [ ] Sentry: visit a page that throws (or call `logger.error` from a preview) and check
         the event arrives.

## Custom domain

Add it under Vercel → Settings → Domains, then update `NEXT_PUBLIC_APP_URL`, the GitHub OAuth
callback URL, and redeploy. `NEXT_PUBLIC_*` values are inlined at build time, so a redeploy
is required after changing them.

## Running elsewhere (Docker)

`Dockerfile` builds a standalone production image; `docker compose --profile app up --build`
runs it with PostgreSQL, Redis and the Inngest Dev Server. For a real host, provide the same
environment variables as above and run `npm run db:deploy` against the database before starting
the new version.
