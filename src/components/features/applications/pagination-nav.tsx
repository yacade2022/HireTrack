import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { pageHref } from "@/lib/pagination";

type PaginationNavProps = {
  page: number;
  totalPages: number;
  /** Current search params, so filters are kept when changing page. */
  params: Record<string, string | undefined>;
  basePath: string;
};

export function PaginationNav({ page, totalPages, params, basePath }: PaginationNavProps) {
  if (totalPages <= 1) return null;
  const hasPrevious = page > 1;
  const hasNext = page < totalPages;

  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-2">
      <p className="text-sm text-muted-foreground" aria-live="polite">
        Page {page} of {totalPages}
      </p>
      <div className="flex gap-2">
        {/* Disabled states are rendered as non-links: a disabled <a> is not a thing. */}
        {hasPrevious ? (
          <Button variant="outline" asChild>
            <Link href={pageHref(basePath, params, page - 1)} rel="prev">
              <ChevronLeft aria-hidden />
              Previous
            </Link>
          </Button>
        ) : (
          <Button variant="outline" disabled>
            <ChevronLeft aria-hidden />
            Previous
          </Button>
        )}
        {hasNext ? (
          <Button variant="outline" asChild>
            <Link href={pageHref(basePath, params, page + 1)} rel="next">
              Next
              <ChevronRight aria-hidden />
            </Link>
          </Button>
        ) : (
          <Button variant="outline" disabled>
            Next
            <ChevronRight aria-hidden />
          </Button>
        )}
      </div>
    </nav>
  );
}
