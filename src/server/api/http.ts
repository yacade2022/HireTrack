import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { logger } from "@/lib/logger";
import type { Paginated } from "@/lib/pagination";
import { type AppError, type ErrorCode, type FieldErrors, type Result } from "@/lib/result";
import { dropEmptyParams, idSchema } from "@/schemas/application";
import { getCurrentUser } from "@/server/auth/session";

/** One place decides which HTTP status each error code maps to. */
const STATUS_BY_CODE: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
};

const MAX_BODY_BYTES = 256 * 1024;
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** Thrown by the helpers below and turned into the standard error response by route(). */
export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly details?: FieldErrors,
  ) {
    super(message);
  }
}

// ─── Responses ────────────────────────────────────────────────────────────────

/** Standard error body: `{ error: { code, message, details? } }`. */
export function errorResponse(code: ErrorCode, message: string, details?: FieldErrors) {
  return NextResponse.json(
    { error: details ? { code, message, details } : { code, message } },
    { status: STATUS_BY_CODE[code] },
  );
}

export function dataResponse<T>(data: T, init?: { status?: number; location?: string }) {
  return NextResponse.json(
    { data },
    {
      status: init?.status ?? 200,
      headers: init?.location ? { Location: init.location } : undefined,
    },
  );
}

export function pageResponse<T, D>(page: Paginated<T>, toDto: (item: T) => D) {
  const { items, ...meta } = page;
  return NextResponse.json({ data: items.map(toDto), meta });
}

export function noContent() {
  return new NextResponse(null, { status: 204 });
}

// ─── Request parsing (all throw ApiError → 400) ───────────────────────────────

function validationError(error: z.ZodError): ApiError {
  const { fieldErrors, formErrors } = z.flattenError(error);
  return new ApiError(
    "VALIDATION_ERROR",
    formErrors[0] ?? "The request is invalid. See details.",
    fieldErrors,
  );
}

export function parseId(value: string): string {
  const parsed = idSchema.safeParse(value);
  if (!parsed.success) throw new ApiError("VALIDATION_ERROR", "Invalid id.");
  return parsed.data;
}

export function parseQuery<S extends z.ZodType>(request: NextRequest, schema: S): z.output<S> {
  const parsed = schema.safeParse(
    dropEmptyParams(Object.fromEntries(request.nextUrl.searchParams)),
  );
  if (!parsed.success) throw validationError(parsed.error);
  return parsed.data;
}

export async function parseBody<S extends z.ZodType>(
  request: NextRequest,
  schema: S,
): Promise<z.output<S>> {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    throw new ApiError("VALIDATION_ERROR", "Content-Type must be application/json.");
  }

  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) {
    throw new ApiError("VALIDATION_ERROR", "Request body is too large.");
  }

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new ApiError("VALIDATION_ERROR", "Request body is not valid JSON.");
  }

  const parsed = schema.safeParse(json);
  if (!parsed.success) throw validationError(parsed.error);
  return parsed.data;
}

/** Service result → value, or the matching HTTP error. */
export function unwrap<T>(result: Result<T>): T {
  if (result.ok) return result.data;
  const { code, message, fieldErrors }: AppError = result.error;
  throw new ApiError(code, message, fieldErrors);
}

// ─── Route wrapper ────────────────────────────────────────────────────────────

/**
 * The API authenticates with the session cookie, so a malicious site could try to make the
 * user's browser send a write request (CSRF). Browsers always attach an Origin header to
 * cross-origin writes; if it is present and is not our own host, the request is refused.
 * (Requiring application/json bodies already forces a CORS preflight, this is a second layer.)
 */
function isCrossOrigin(request: NextRequest): boolean {
  // Modern browsers state the relationship directly; "same-site" (a sibling subdomain) is
  // refused too. "none" = typed by the user / not from a page (curl sends no header at all).
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") return true;

  const origin = request.headers.get("origin");
  if (!origin) return false;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host !== host;
  } catch {
    return true;
  }
}

type RouteContext<P> = { params: Promise<P> };
type Handler<P> = (args: { request: NextRequest; userId: string; params: P }) => Promise<Response>;

/**
 * Wraps every /api/v1 handler: same-origin check on writes, authentication, and conversion of
 * failures into the standard JSON error format. Handlers only contain the happy path.
 * Ownership is enforced by the services, which scope every query by the userId passed here.
 */
export function route<P = Record<string, never>>(handler: Handler<P>) {
  return async (request: NextRequest, context: RouteContext<P>): Promise<Response> => {
    try {
      if (MUTATING_METHODS.has(request.method) && isCrossOrigin(request)) {
        return errorResponse("FORBIDDEN", "Cross-origin requests are not allowed.");
      }

      const user = await getCurrentUser();
      if (!user) return errorResponse("UNAUTHORIZED", "Authentication required.");

      return await handler({ request, userId: user.id, params: await context.params });
    } catch (error) {
      if (error instanceof ApiError) {
        return errorResponse(error.code, error.message, error.details);
      }
      // Never leak internals (stack traces, SQL) to API clients.
      logger.error("API request failed", {
        method: request.method,
        path: request.nextUrl.pathname,
        err: error,
      });
      return errorResponse("INTERNAL_ERROR", "Something went wrong.");
    }
  };
}
