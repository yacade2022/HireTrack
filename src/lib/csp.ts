/**
 * Content-Security-Policy, built per request by the middleware.
 *
 * Scripts: a fresh nonce per response plus 'strict-dynamic'. Next.js puts the nonce on its own
 * <script> tags (it reads it from the request's CSP header), scripts those load inherit the
 * trust, and nothing else runs: an injected <script> or inline event handler is blocked even
 * if an XSS bug slipped through React's escaping. 'unsafe-inline' is only kept for styles
 * (style="" attributes from dnd-kit, charts and toasts cannot carry a nonce).
 */

type CspOptions = {
  nonce: string;
  /** `next dev` needs eval (React Refresh) and a WebSocket for hot reload. */
  isDev: boolean;
  /** Ask the browser to upgrade http subresources; only meaningful over HTTPS. */
  isHttps: boolean;
};

function serialize(directives: Record<string, string[]>): string {
  return Object.entries(directives)
    .map(([name, values]) => (values.length ? `${name} ${values.join(" ")}` : name))
    .join("; ");
}

export function buildCsp({ nonce, isDev, isHttps }: CspOptions): string {
  return serialize({
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      ...(isDev ? ["'unsafe-eval'"] : []),
    ],
    "style-src": ["'self'", "'unsafe-inline'"],
    // GitHub avatars for OAuth users; data:/blob: for generated images.
    "img-src": ["'self'", "data:", "blob:", "https://avatars.githubusercontent.com"],
    "font-src": ["'self'", "data:"],
    // Sentry goes through the /monitoring tunnel, so 'self' is enough.
    "connect-src": ["'self'", ...(isDev ? ["ws:"] : [])],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    // GitHub: the no-JS sign-in form redirects there, and Chrome checks redirects too.
    "form-action": ["'self'", "https://github.com"],
    // Clickjacking (X-Frame-Options does the same for older browsers).
    "frame-ancestors": ["'none'"],
    ...(isHttps ? { "upgrade-insecure-requests": [] } : {}),
  });
}

/**
 * /docs (Scalar API reference) is a third-party page: it boots from a CDN script with inline
 * configuration, which cannot carry our nonce. It gets its own, looser policy; it shows no
 * user data of its own (only the public OpenAPI document).
 */
export function buildDocsCsp(): string {
  const cdn = "https://cdn.jsdelivr.net";
  return serialize({
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", cdn],
    "style-src": ["'self'", "'unsafe-inline'", cdn, "https://fonts.scalar.com"],
    "font-src": ["'self'", "data:", cdn, "https://fonts.scalar.com"],
    "img-src": ["'self'", "data:", "blob:", cdn],
    "connect-src": ["'self'", cdn],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "frame-ancestors": ["'none'"],
  });
}

/** 128 random bits, base64: unguessable, and valid inside a CSP source expression. */
export function createNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}
