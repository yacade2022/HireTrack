import { type ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";

/*
 * Loading states for the dashboard routes (used by their loading.tsx). They mirror the real
 * layout, so the page does not jump when the data arrives. The wrapper announces the loading
 * state once to screen readers; the grey blocks themselves are hidden from them.
 */

function LoadingRegion({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-6">
      <span className="sr-only">{label}</span>
      <div aria-hidden className="contents">
        {children}
      </div>
    </div>
  );
}

function HeaderSkeleton({ withAction = false }: { withAction?: boolean }) {
  return (
    <div className="flex items-end justify-between gap-3">
      <div className="space-y-2">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      {withAction ? <Skeleton className="h-9 w-40" /> : null}
    </div>
  );
}

export function BoardSkeleton() {
  return (
    <LoadingRegion label="Loading your board…">
      <HeaderSkeleton withAction />
      <div className="flex gap-4 overflow-hidden">
        {[3, 2, 1, 1, 0].map((cards, column) => (
          <div
            key={column}
            className="flex w-72 shrink-0 flex-col gap-2 rounded-xl bg-muted/50 p-3"
          >
            <Skeleton className="h-5 w-24" />
            {Array.from({ length: cards }, (_, i) => (
              <Skeleton key={i} className="h-24 w-full rounded-lg" />
            ))}
          </div>
        ))}
      </div>
    </LoadingRegion>
  );
}

export function TableSkeleton() {
  return (
    <LoadingRegion label="Loading applications…">
      <HeaderSkeleton withAction />
      <Skeleton className="h-9 w-full" />
      <div className="flex flex-col gap-2 rounded-xl border p-3">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    </LoadingRegion>
  );
}

export function StatsSkeleton() {
  return (
    <LoadingRegion label="Loading statistics…">
      <HeaderSkeleton withAction />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-72 rounded-xl" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
    </LoadingRegion>
  );
}

export function DetailSkeleton() {
  return (
    <LoadingRegion label="Loading application…">
      <HeaderSkeleton withAction />
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-48 rounded-xl" />
          <Skeleton className="h-40 rounded-xl" />
        </div>
        <Skeleton className="h-64 rounded-xl" />
      </div>
    </LoadingRegion>
  );
}

export function FormPageSkeleton() {
  return (
    <LoadingRegion label="Loading…">
      <HeaderSkeleton />
      <Skeleton className="h-64 max-w-2xl rounded-xl" />
    </LoadingRegion>
  );
}
