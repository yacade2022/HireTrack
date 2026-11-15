import { formatShortDate } from "@/lib/format";
import { cn } from "@/lib/utils";

type Week = { weekStart: Date; count: number };

/** Integer ticks from 0 with a readable step (1, 2, 5, 10…) and at most ~5 lines. */
export function niceTicks(max: number): number[] {
  const steps = [1, 2, 5, 10, 20, 25, 50, 100];
  const step = steps.find((candidate) => max / candidate <= 4) ?? Math.ceil(max / 4);
  const top = Math.max(step, Math.ceil(max / step) * step);
  return Array.from({ length: top / step + 1 }, (_, index) => index * step);
}

/** Which x labels to print so they never collide: about six, always including the last week. */
function labelEvery(count: number): number {
  return Math.max(1, Math.ceil(count / 6));
}

function tooltipAlign(index: number, count: number): string {
  if (index < count / 4) return "left-0";
  if (index >= (count * 3) / 4) return "right-0";
  return "left-1/2 -translate-x-1/2";
}

/**
 * Column chart in plain HTML/CSS: bars are flex items sized in %, so it is responsive with no
 * measuring, renders on the server, and needs no chart library. One series, so one ink colour
 * and no legend; the card title names it. Hover shows a per-bar tooltip (CSS only); exact
 * values are also in the table under the chart.
 */
export function WeeklyChart({ weeks }: { weeks: readonly Week[] }) {
  const max = Math.max(0, ...weeks.map((week) => week.count));
  const ticks = niceTicks(max);
  const top = ticks.at(-1) ?? 1;
  const every = labelEvery(weeks.length);
  const lastIndex = weeks.length - 1;

  return (
    <div className="grid grid-cols-[auto_1fr] gap-x-2">
      {/* Y axis labels, positioned on the same scale as the grid lines. */}
      <div className="relative h-48 w-5 text-right text-[11px] text-muted-foreground tabular-nums">
        {ticks.map((tick) => (
          <span
            key={tick}
            className="absolute right-0 translate-y-1/2 leading-none"
            style={{ bottom: `${(tick / top) * 100}%` }}
          >
            {tick}
          </span>
        ))}
      </div>

      <div className="relative h-48">
        {ticks.map((tick) => (
          <div
            key={tick}
            className={cn(
              "absolute inset-x-0 border-t",
              tick === 0 ? "border-border" : "border-dashed border-border/60",
            )}
            style={{ bottom: `${(tick / top) * 100}%` }}
          />
        ))}

        <div className="absolute inset-0 flex items-end justify-center gap-0.5">
          {weeks.map((week, index) => (
            <div
              key={week.weekStart.toISOString()}
              className="group relative flex h-full max-w-8 flex-1 items-end"
            >
              {week.count > 0 ? (
                <div
                  className="w-full rounded-t-[4px] bg-primary transition-opacity group-hover:opacity-80"
                  style={{ height: `${(week.count / top) * 100}%` }}
                />
              ) : null}
              <div className="absolute inset-0 rounded-sm group-hover:bg-foreground/5" />
              <div
                className={cn(
                  "pointer-events-none absolute -top-2 z-10 hidden -translate-y-full rounded-md border bg-popover px-2 py-1 text-xs whitespace-nowrap text-popover-foreground shadow-md group-hover:block",
                  tooltipAlign(index, weeks.length),
                )}
              >
                <div className="text-muted-foreground">
                  Week of {formatShortDate(week.weekStart)}
                </div>
                <div className="font-medium tabular-nums">{week.count} sent</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div />
      <div className="mt-1.5 flex justify-center gap-0.5 text-[11px] text-muted-foreground">
        {weeks.map((week, index) => (
          <div key={week.weekStart.toISOString()} className="relative h-4 max-w-8 flex-1">
            {(lastIndex - index) % every === 0 ? (
              <span
                className={cn(
                  "absolute top-0 whitespace-nowrap",
                  index === lastIndex ? "right-0" : "left-1/2 -translate-x-1/2",
                )}
              >
                {formatShortDate(week.weekStart)}
              </span>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
