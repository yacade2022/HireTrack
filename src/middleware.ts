import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/auth.config";
import { buildCsp, buildDocsCsp, createNonce } from "@/lib/csp";

/**
 * Runs before every page:
 * 1. Route protection: unauthenticated requests to /dashboard are redirected to /sign-in
 *    before any page code runs. Pages and actions still check the session themselves
 *    (src/server/auth/session.ts), since middleware alone must never be the only guard.
 * 2. Content-Security-Policy with a per-request nonce (see src/lib/csp.ts). Next.js reads the
 *    nonce from the request header and stamps it on its own scripts.
 */
const { auth } = NextAuth(authConfig);

const isDev = process.env.NODE_ENV === "development";

export default auth((request) => {
  const { pathname, search } = request.nextUrl;

  // With a custom handler, Auth.js no longer applies the `authorized` callback's redirect by
  // itself: the check is done here explicitly.
  if (pathname.startsWith("/dashboard") && !request.auth?.user) {
    const signIn = new URL("/sign-in", request.nextUrl.origin);
    signIn.searchParams.set("callbackUrl", `${pathname}${search}`);
    return NextResponse.redirect(signIn);
  }

  const isHttps =
    request.nextUrl.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";
  const nonce = createNonce();
  const csp = pathname === "/docs" ? buildDocsCsp() : buildCsp({ nonce, isDev, isHttps });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("content-security-policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("content-security-policy", csp);
  return response;
});

export const config = {
  matcher: [
    /*
     * Every page, but not: API routes (JSON, own auth), Next.js assets, files with an
     * extension (robots.txt, sitemap.xml, icon.svg…), generated images, the Sentry tunnel.
     * Prefetches are skipped too: they reuse the page's policy.
     */
    {
      source:
        "/((?!api/|_next/static|_next/image|monitoring|opengraph-image|apple-icon|.*\\..*).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
