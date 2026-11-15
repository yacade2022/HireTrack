import "server-only";
import { CredentialsSignin } from "next-auth";
import { logger } from "@/lib/logger";
import { consumeRateLimit, formatRetryDelay } from "@/server/rate-limit";

/**
 * Brute-force protection for the credential endpoints.
 *
 * Sign-in is limited inside the Credentials provider's authorize(), not in the server action:
 * Auth.js also exposes POST /api/auth/callback/credentials, which reaches authorize() without
 * going through our action. Every attempt counts (not only failures), per email and per IP.
 * The answer is the same whether or not the account exists, so it reveals nothing.
 */

/** Thrown from authorize(). Auth.js puts `code` in the URL (?code=rate_limited). */
export class SignInRateLimited extends CredentialsSignin {
  override code = "rate_limited";
  constructor(readonly retryIn: string) {
    super();
  }
}

export const SIGN_IN_RATE_LIMITED_CODE = "rate_limited";

export function rateLimitMessage(action: "sign-in" | "sign-up", retryIn?: string): string {
  const what = action === "sign-in" ? "sign-in attempts" : "accounts created from this network";
  return `Too many ${what}. Please try again in ${retryIn ?? "a few minutes"}.`;
}

/**
 * Client IP for rate limiting. On Vercel and most proxies, x-real-ip / the first
 * x-forwarded-for entry is set by the platform; a self-hosted deployment must sit behind a
 * proxy that overwrites these headers, otherwise a client could rotate fake IPs (the
 * per-email limit still applies in that case).
 */
export function clientIp(headers: Headers): string {
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || "unknown";
}

/** Throws SignInRateLimited when this email or this IP made too many attempts. */
export async function assertSignInAllowed(email: string, headers: Headers): Promise<void> {
  const ip = clientIp(headers);
  const decisions = await Promise.all([
    consumeRateLimit("signInEmail", email),
    consumeRateLimit("signInIp", ip),
  ]);
  const limited = decisions.find((decision) => decision.status === "limited");
  if (limited?.status === "limited") {
    logger.warn("Sign-in rate limited", { ip });
    throw new SignInRateLimited(formatRetryDelay(limited.resetAt));
  }
  // "unavailable" (limiter error) fails open: a Redis outage must not lock every user out.
}

/** Null when allowed, otherwise the message to show. */
export async function checkSignUpAllowed(headers: Headers): Promise<string | null> {
  const ip = clientIp(headers);
  const decision = await consumeRateLimit("signUpIp", ip);
  if (decision.status !== "limited") return null;
  logger.warn("Sign-up rate limited", { ip });
  return rateLimitMessage("sign-up", formatRetryDelay(decision.resetAt));
}
