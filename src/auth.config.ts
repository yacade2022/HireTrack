import type { NextAuthConfig } from "next-auth";

/**
 * Edge-safe part of the Auth.js config, shared by the middleware and src/auth.ts.
 * It must not import Prisma, bcrypt or anything Node-only, because middleware runs on the
 * Edge runtime. It only knows how to read the session JWT, which is all route protection needs.
 */
export const authConfig = {
  pages: {
    signIn: "/sign-in",
    // OAuth failures (e.g. OAuthAccountNotLinked) come back to the sign-in page as ?error=.
    error: "/sign-in",
  },
  // JWT sessions: required by the Credentials provider, and lets the middleware check
  // authentication without a database round trip on every request.
  session: { strategy: "jwt" },
  providers: [],
  callbacks: {
    // Called by the middleware. Returning false redirects to pages.signIn with a callbackUrl.
    authorized({ auth, request }) {
      if (request.nextUrl.pathname.startsWith("/dashboard")) {
        return Boolean(auth?.user);
      }
      return true;
    },
    session({ session, token }) {
      // token.sub is the user id (set by Auth.js on sign-in); expose it to server code.
      if (token.sub) session.user.id = token.sub;
      return session;
    },
  },
} satisfies NextAuthConfig;
