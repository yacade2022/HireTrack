import { defineConfig, devices } from "@playwright/test";

/*
 * End-to-end tests: a real browser against the real app and a real database. They cover the
 * few journeys that must never break (sign-up, the board, an application's lifecycle); the
 * rules behind them are tested much faster by the unit and integration suites.
 *
 * Locally: start the app yourself (`npm run dev`) and run `npm run test:e2e`; the running
 * server is reused. In CI, Playwright builds nothing: the workflow runs `next build` first and
 * Playwright starts `next start` on E2E_PORT.
 */
const port = Number(process.env.E2E_PORT ?? 3000);
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${port}`;
const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  // More workers just queue behind on-the-fly compilation in `next dev`.
  workers: 2,
  expect: { timeout: 10_000 },
  reporter: isCI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      // E2E_CHROME_CHANNEL=chrome uses an installed Chrome instead of the downloaded Chromium.
      use: { ...devices["Desktop Chrome"], channel: process.env.E2E_CHROME_CHANNEL },
    },
  ],
  webServer: {
    command: isCI ? `npm run start -- -p ${port}` : "npm run dev",
    url: baseURL,
    reuseExistingServer: !isCI,
    timeout: 120_000,
  },
});
