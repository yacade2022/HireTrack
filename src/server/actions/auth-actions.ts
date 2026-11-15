"use server";

import { headers } from "next/headers";
import { AuthError, CredentialsSignin } from "next-auth";
import { signIn, signOut } from "@/auth";
import { clientEnv } from "@/lib/env-client";
import { logger } from "@/lib/logger";
import { fail, validationFailure, type Result } from "@/lib/result";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { signInSchema, signUpSchema } from "@/schemas/auth";
import {
  checkSignUpAllowed,
  rateLimitMessage,
  SIGN_IN_RATE_LIMITED_CODE,
  SignInRateLimited,
} from "@/server/auth/auth-rate-limit";
import { registerUser } from "@/server/services/auth-service";

/**
 * Auth.js signs in by throwing a NEXT_REDIRECT on success, and an AuthError on failure.
 * Expected failures become typed results; the redirect (and anything unexpected) propagates.
 */
function toAuthFailure(error: unknown, invalidCredentialsMessage: string): Result<never> {
  if (!(error instanceof AuthError)) throw error;
  // By code too, not only by class: a duplicated module copy would break instanceof.
  if (error instanceof CredentialsSignin && error.code === SIGN_IN_RATE_LIMITED_CODE) {
    const retryIn = error instanceof SignInRateLimited ? error.retryIn : undefined;
    return fail("RATE_LIMITED", rateLimitMessage("sign-in", retryIn));
  }
  if (error instanceof CredentialsSignin) {
    return fail("UNAUTHORIZED", invalidCredentialsMessage);
  }
  logger.error("Authentication error", { type: error.type, err: error });
  return fail("INTERNAL_ERROR", "Something went wrong while signing you in. Please try again.");
}

/**
 * Origin the browser is actually on. NEXT_PUBLIC_APP_URL is inlined at build time, so it is
 * wrong on preview deployments; the Host header is right. Trusting it is safe here because
 * the result is only used to keep redirects on the current site.
 */
async function requestOrigin(): Promise<string> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  if (!host) return clientEnv.NEXT_PUBLIC_APP_URL;
  const protocol =
    requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${protocol}://${host}`;
}

async function redirectTarget(callbackUrl: string | undefined): Promise<string> {
  return safeRedirectPath(callbackUrl, await requestOrigin());
}

export async function signInAction(input: unknown, callbackUrl?: string): Promise<Result> {
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);

  try {
    await signIn("credentials", { ...parsed.data, redirectTo: await redirectTarget(callbackUrl) });
  } catch (error) {
    return toAuthFailure(error, "Invalid email or password.");
  }
  // Unreachable in practice: a successful signIn always redirects.
  return fail("INTERNAL_ERROR", "Sign-in did not complete.");
}

export async function signUpAction(input: unknown): Promise<Result> {
  const parsed = signUpSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);

  const limited = await checkSignUpAllowed(await headers());
  if (limited) return fail("RATE_LIMITED", limited);

  const registered = await registerUser(parsed.data);
  if (!registered.ok) return registered;

  // Account created: sign the user straight in.
  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo: "/dashboard",
    });
  } catch (error) {
    return toAuthFailure(error, "Your account was created, but signing in failed. Please sign in.");
  }
  return fail("INTERNAL_ERROR", "Sign-in did not complete.");
}

/** Shape compatible with useActionState, so the demo button also works without JavaScript. */
export async function demoSignInAction(
  _previous: Result | null,
  _formData: FormData,
): Promise<Result> {
  try {
    await signIn("demo", { redirectTo: "/dashboard" });
  } catch (error) {
    return toAuthFailure(
      error,
      "The demo account is not available right now. (Developers: run `npm run db:seed`.)",
    );
  }
  return fail("INTERNAL_ERROR", "Sign-in did not complete.");
}

export async function gitHubSignInAction(formData: FormData): Promise<void> {
  const callbackUrl = formData.get("callbackUrl");
  await signIn("github", {
    redirectTo: await redirectTarget(typeof callbackUrl === "string" ? callbackUrl : undefined),
  });
}

export async function signOutAction(): Promise<void> {
  await signOut({ redirectTo: "/" });
}
