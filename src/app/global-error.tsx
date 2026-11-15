"use client";

import Link from "next/link";
import { useEffect } from "react";
import "./globals.css";
import { reportError } from "@/lib/report-error";

/**
 * Last-resort boundary: catches errors in the root layout itself, so it must render its own
 * <html> and <body>. Kept dependency-free (no providers, no theme), since whatever broke the
 * layout could be one of them.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportError(error);
  }, [error]);

  return (
    <html lang="en">
      <body className="grid min-h-dvh place-items-center bg-background p-6 font-sans text-foreground antialiased">
        <main role="alert" className="flex max-w-md flex-col items-center gap-4 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">Something went wrong</h1>
          <p className="text-muted-foreground">
            HireTrack hit an unexpected error. It has been reported; please try again.
          </p>
          {error.digest ? (
            <p className="font-mono text-xs text-muted-foreground">Reference: {error.digest}</p>
          ) : null}
          <div className="flex gap-3">
            <button
              type="button"
              onClick={reset}
              className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
            >
              Try again
            </button>
            <Link href="/" className="rounded-md border px-4 py-2 text-sm font-medium">
              Home
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
