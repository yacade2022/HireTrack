import "server-only";
import * as Sentry from "@sentry/nextjs";

/**
 * Structured server logging.
 *
 * Production: one JSON object per line on stdout/stderr. Vercel (and any log drain: Axiom,
 * Datadog, Better Stack) indexes the fields, so "every failed move for user X" is a query,
 * not a grep through prose.
 * Development: a readable line, with the context printed after it.
 *
 * `error` entries are also sent to Sentry (a no-op when no DSN is configured), so call sites
 * log once and get both the log line and the alert.
 *
 * Why not pino: its transports run in worker threads, which fight Next.js bundling, and this
 * app needs levels + context, nothing more.
 */

type Level = "debug" | "info" | "warn" | "error";
export type LogContext = Record<string, unknown> & { err?: unknown };

const LEVELS: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const isProduction = process.env.NODE_ENV === "production";
const minLevel: Level = isProduction ? "info" : "debug";

/** Error → plain object: JSON.stringify(new Error()) gives "{}". Keeps `cause` chains. */
export function serializeError(error: unknown): unknown {
  if (!(error instanceof Error)) return error;
  return {
    name: error.name,
    message: error.message,
    stack: error.stack,
    ...(error.cause !== undefined ? { cause: serializeError(error.cause) } : {}),
  };
}

function write(level: Level, msg: string, context: LogContext = {}): void {
  if (LEVELS[level] < LEVELS[minLevel]) return;
  const { err, ...fields } = context;
  // The one sanctioned console.log in the codebase: info/debug go to stdout, problems to stderr.
  // eslint-disable-next-line no-console
  const sink = level === "error" || level === "warn" ? console.error : console.log;

  if (isProduction) {
    sink(
      JSON.stringify({
        level,
        time: new Date().toISOString(),
        msg,
        ...fields,
        ...(err !== undefined ? { err: serializeError(err) } : {}),
      }),
    );
  } else {
    const extras = Object.keys(fields).length > 0 ? [fields] : [];
    sink(`[${level}] ${msg}`, ...extras, ...(err !== undefined ? [err] : []));
  }

  if (level === "error") {
    Sentry.captureException(err ?? new Error(msg), { extra: { msg, ...fields } });
  }
}

export const logger = {
  debug: (msg: string, context?: LogContext) => write("debug", msg, context),
  info: (msg: string, context?: LogContext) => write("info", msg, context),
  warn: (msg: string, context?: LogContext) => write("warn", msg, context),
  error: (msg: string, context?: LogContext) => write("error", msg, context),
};
