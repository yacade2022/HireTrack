"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { reportError } from "@/lib/report-error";

/**
 * Error boundary for every dashboard page. It renders inside the dashboard layout, so the
 * sidebar keeps working and the user can retry or go elsewhere instead of facing a blank page.
 * Server errors arrive here with their message stripped by Next.js (no internals leak); the
 * digest matches the server log line and the Sentry event, which helps support.
 */
export default function DashboardError({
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
    <div
      role="alert"
      className="mx-auto flex max-w-md flex-col items-center gap-4 rounded-xl border border-dashed p-10 text-center"
    >
      <span className="grid size-10 place-items-center rounded-full bg-destructive/10 text-destructive">
        <TriangleAlert className="size-5" aria-hidden />
      </span>
      <div className="space-y-1">
        <h1 className="font-medium">This page could not be loaded</h1>
        <p className="text-sm text-muted-foreground">
          Something went wrong on our side. Your data is safe; please try again.
        </p>
        {error.digest ? (
          <p className="pt-1 font-mono text-xs text-muted-foreground">Reference: {error.digest}</p>
        ) : null}
      </div>
      <div className="flex gap-2">
        <Button onClick={reset}>
          <RotateCcw aria-hidden />
          Try again
        </Button>
        <Button variant="outline" asChild>
          <Link href="/dashboard">Back to board</Link>
        </Button>
      </div>
    </div>
  );
}
