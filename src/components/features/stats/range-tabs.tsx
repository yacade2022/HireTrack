import Link from "next/link";
import { cn } from "@/lib/utils";
import { STATS_RANGE_LABELS, STATS_RANGES, type StatsRange } from "@/schemas/stats";

/**
 * The period lives in the URL (?range=…) like the list filters: shareable, works without
 * JavaScript, and the page stays a server component. Plain links, so no client code at all.
 */
export function RangeTabs({ current, basePath }: { current: StatsRange; basePath: string }) {
  return (
    <nav aria-label="Period">
      <ul className="inline-flex rounded-lg border bg-muted/40 p-0.5 text-sm">
        {STATS_RANGES.map((range) => {
          const active = range === current;
          return (
            <li key={range}>
              <Link
                href={`${basePath}?range=${range}`}
                aria-current={active ? "page" : undefined}
                scroll={false}
                className={cn(
                  "inline-flex h-8 items-center rounded-md px-3 whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  active && "bg-background font-medium text-foreground shadow-sm",
                )}
              >
                {STATS_RANGE_LABELS[range]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
