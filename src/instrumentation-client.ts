import { loadSentry } from "@/lib/report-error";

/**
 * Browser-side error reporting, started once the page is idle so it never competes with
 * hydration (see src/lib/report-error.ts). After that, Sentry catches uncaught errors and
 * unhandled rejections on its own; error boundaries report through reportError().
 * No session replay: it would record users' job applications and resumes.
 */
if (typeof window !== "undefined") {
  const start = () => void loadSentry();
  if ("requestIdleCallback" in window) window.requestIdleCallback(start, { timeout: 5_000 });
  else setTimeout(start, 3_000);
}
