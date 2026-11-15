import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlternativeSignIn } from "@/components/features/auth/alternative-sign-in";
import { SignInForm } from "@/components/features/auth/sign-in-form";
import { FormAlert } from "@/components/features/forms/form-alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { rateLimitMessage, SIGN_IN_RATE_LIMITED_CODE } from "@/server/auth/auth-rate-limit";
import { getCurrentUser } from "@/server/auth/session";

export const metadata: Metadata = { title: "Sign in" };

/** Errors Auth.js reports through ?error= (OAuth flows), translated for humans. */
const AUTH_ERROR_MESSAGES: Record<string, string> = {
  CredentialsSignin: "Invalid email or password.",
  OAuthAccountNotLinked:
    "An account already exists with this email. Sign in with your email and password instead.",
  AccessDenied: "Access was denied. Please try again.",
};
const DEFAULT_AUTH_ERROR = "Sign-in failed. Please try again.";

type SignInPageProps = {
  searchParams: Promise<{
    callbackUrl?: string | string[];
    error?: string | string[];
    code?: string | string[];
  }>;
};

const first = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

export default async function SignInPage({ searchParams }: SignInPageProps) {
  // Checked against the database, not just the cookie: a stale session for a deleted
  // account sees the form instead of bouncing between /sign-in and /dashboard.
  if (await getCurrentUser()) redirect("/dashboard");

  const params = await searchParams;
  const callbackUrl = first(params.callbackUrl);
  const errorCode = first(params.error);
  // ?code= is set by Auth.js for credential errors thrown from authorize() (direct POSTs to
  // the callback endpoint; the form itself gets the message from the server action).
  const errorMessage =
    first(params.code) === SIGN_IN_RATE_LIMITED_CODE
      ? rateLimitMessage("sign-in")
      : errorCode
        ? (AUTH_ERROR_MESSAGES[errorCode] ?? DEFAULT_AUTH_ERROR)
        : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1 className="text-xl">Welcome back</h1>
        </CardTitle>
        <CardDescription>Sign in to continue your job search.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <FormAlert message={errorMessage} />
        <SignInForm callbackUrl={callbackUrl} />
        <AlternativeSignIn callbackUrl={callbackUrl} />
        <p className="text-center text-sm text-muted-foreground">
          No account yet?{" "}
          <Link
            href="/sign-up"
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            Create one
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
