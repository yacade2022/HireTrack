import { z } from "zod";

/**
 * Typed results shared by services and server actions.
 * Expected failures (bad input, wrong password, duplicate email…) are values, not exceptions:
 * callers must handle them, and TypeScript checks that they do. Unexpected failures still throw.
 * The codes map 1:1 to HTTP statuses for the REST API (Phase 4).
 */
export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "INTERNAL_ERROR"
  | "SERVICE_UNAVAILABLE";

export type FieldErrors = Partial<Record<string, string[]>>;

export type AppError = {
  code: ErrorCode;
  message: string;
  fieldErrors?: FieldErrors;
};

export type Result<T = void> = { ok: true; data: T } | { ok: false; error: AppError };

export function ok(): Result<void>;
export function ok<T>(data: T): Result<T>;
export function ok<T>(data?: T): Result<T | undefined> {
  return { ok: true, data };
}

export function fail(code: ErrorCode, message: string, fieldErrors?: FieldErrors): Result<never> {
  return { ok: false, error: fieldErrors ? { code, message, fieldErrors } : { code, message } };
}

export function validationFailure(error: z.ZodError): Result<never> {
  const { fieldErrors } = z.flattenError(error);
  return fail("VALIDATION_ERROR", "Please correct the highlighted fields.", fieldErrors);
}
