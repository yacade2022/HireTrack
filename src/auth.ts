import "server-only";
import { PrismaAdapter } from "@auth/prisma-adapter";
import NextAuth, { AuthError } from "next-auth";
import type { Provider } from "next-auth/providers";
import Credentials from "next-auth/providers/credentials";
import GitHub from "next-auth/providers/github";
import { authConfig } from "@/auth.config";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";
import { signInSchema } from "@/schemas/auth";
import { assertSignInAllowed } from "@/server/auth/auth-rate-limit";
import { findDemoUser, verifyCredentials } from "@/server/services/auth-service";

export const isGitHubAuthEnabled = Boolean(env.AUTH_GITHUB_ID && env.AUTH_GITHUB_SECRET);
export const isDemoEnabled = env.DEMO_ENABLED;

function buildProviders(): Provider[] {
  const providers: Provider[] = [
    Credentials({
      id: "credentials",
      credentials: { email: {}, password: {} },
      // The input reaches this endpoint straight from the network: validate it again,
      // even though the server action already did.
      async authorize(raw, request) {
        const parsed = signInSchema.safeParse(raw);
        if (!parsed.success) return null;
        // Before the bcrypt check: a blocked attacker gets no answer and costs no CPU.
        await assertSignInAllowed(parsed.data.email, request.headers);
        return verifyCredentials(parsed.data);
      },
    }),
  ];

  if (isDemoEnabled) {
    providers.push(
      Credentials({
        id: "demo",
        name: "Demo",
        credentials: {},
        // Can only ever sign in as the fixed demo account, never as an arbitrary user.
        authorize: () => findDemoUser(),
      }),
    );
  }

  if (env.AUTH_GITHUB_ID && env.AUTH_GITHUB_SECRET) {
    providers.push(GitHub({ clientId: env.AUTH_GITHUB_ID, clientSecret: env.AUTH_GITHUB_SECRET }));
  }

  return providers;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  // The adapter persists OAuth users and their linked accounts (Account table).
  adapter: PrismaAdapter(db),
  providers: buildProviders(),
  secret: env.AUTH_SECRET,
  logger: {
    // A wrong password is an expected outcome, not a server error: keep it out of error logs.
    error(error) {
      // Checked by type, not error.name: class names are minified in production builds.
      if (error instanceof AuthError && error.type === "CredentialsSignin") return;
      logger.error("Auth.js error", { err: error });
    },
  },
});
