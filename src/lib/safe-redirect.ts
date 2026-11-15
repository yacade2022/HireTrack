const DEFAULT_REDIRECT = "/dashboard";

/**
 * Turns an untrusted `callbackUrl` into a same-origin path, preventing open redirects
 * (e.g. /sign-in?callbackUrl=https://evil.example). Absolute URLs are accepted only when
 * they point to our own origin; their path is kept.
 */
export function safeRedirectPath(
  candidate: string | null | undefined,
  appOrigin: string,
  fallback: string = DEFAULT_REDIRECT,
): string {
  if (!candidate) return fallback;

  let url: URL;
  try {
    url = new URL(candidate, appOrigin);
  } catch {
    return fallback;
  }

  if (url.origin !== new URL(appOrigin).origin) return fallback;
  return `${url.pathname}${url.search}${url.hash}`;
}
