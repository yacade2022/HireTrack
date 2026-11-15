import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";

/**
 * First line of defence: unauthenticated requests to /dashboard are redirected to /sign-in
 * before any page code runs. Pages and actions still check the session themselves
 * (src/server/auth/session.ts), since middleware alone must never be the only guard.
 */
export const { auth: middleware } = NextAuth(authConfig);

export const config = {
  matcher: ["/dashboard/:path*"],
};
