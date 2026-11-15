import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDays, formatPercent } from "@/lib/format";
import type { ApplicationStats } from "@/lib/stats";

type Tile = { label: string; value: string; detail: string };

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function buildTiles({ totals, rates, funnel, timeToFirstResponse }: ApplicationStats): Tile[] {
  const count = (stage: string) => funnel.find((step) => step.stage === stage)?.count ?? 0;
  const { averageDays, medianDays, sampleSize } = timeToFirstResponse;

  return [
    {
      label: "Applications sent",
      value: String(totals.applied),
      detail: `${totals.active} in progress · ${totals.tracked - totals.applied} on the wishlist`,
    },
    {
      label: "Response rate",
      value: formatPercent(rates.response),
      detail: `${count("RESPONDED")} of ${plural(totals.applied, "application")} got an answer`,
    },
    {
      label: "Interview rate",
      value: formatPercent(rates.interview),
      detail: `${plural(count("INTERVIEW"), "interview")} · ${plural(totals.offers, "offer")}`,
    },
    {
      label: "Time to first answer",
      value: averageDays === null ? "—" : formatDays(averageDays),
      detail:
        medianDays === null
          ? "No answers yet"
          : `Average · median ${formatDays(medianDays)} over ${plural(sampleSize, "answer")}`,
    },
  ];
}

/** Headline numbers: a stat tile beats a chart when the job is "one number, read at a glance". */
export function StatTiles({ stats }: { stats: ApplicationStats }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {buildTiles(stats).map((tile) => (
        <li key={tile.label}>
          <Card className="h-full">
            <CardHeader>
              <CardDescription>{tile.label}</CardDescription>
              <CardTitle className="text-3xl font-semibold tracking-tight tabular-nums">
                {tile.value}
              </CardTitle>
            </CardHeader>
            <CardContent className="mt-auto text-xs text-muted-foreground">
              {tile.detail}
            </CardContent>
          </Card>
        </li>
      ))}
    </ul>
  );
}
