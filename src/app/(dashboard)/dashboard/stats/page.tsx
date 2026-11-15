import { ChartColumn } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { StatusDot } from "@/components/features/applications/status-badge";
import { EmptyState } from "@/components/features/dashboard/empty-state";
import { PageHeader } from "@/components/features/dashboard/page-header";
import { BarList } from "@/components/features/stats/bar-list";
import { ChartCard, DataTable } from "@/components/features/stats/chart-card";
import { RangeTabs } from "@/components/features/stats/range-tabs";
import { StatTiles } from "@/components/features/stats/stat-tiles";
import { WeeklyChart } from "@/components/features/stats/weekly-chart";
import { Button } from "@/components/ui/button";
import { STATUS_META } from "@/lib/application-meta";
import { formatDate, formatPercent, formatShortDate } from "@/lib/format";
import { MAX_WEEKS, type ApplicationStats } from "@/lib/stats";
import { DEFAULT_STATS_RANGE, STATS_RANGE_LABELS, statsRangeSchema } from "@/schemas/stats";
import type { FunnelStage } from "@/schemas/stats";
import { requireUser } from "@/server/auth/session";
import { getApplicationStats } from "@/server/services/stats-service";

export const metadata: Metadata = { title: "Statistics" };

const BASE_PATH = "/dashboard/stats";

const FUNNEL_LABELS: Record<FunnelStage, string> = {
  APPLIED: "Applied",
  RESPONDED: "Got an answer",
  INTERVIEW: "Interviewed",
  OFFER: "Offer",
};

type StatsPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function periodLabel(stats: ApplicationStats): string {
  return stats.from
    ? `${formatDate(stats.from)} – ${formatDate(stats.to)}`
    : `All time, up to ${formatDate(stats.to)}`;
}

function WeeklyCard({ stats }: { stats: ApplicationStats }) {
  const capped = stats.range === "all" && stats.weekly.length === MAX_WEEKS;
  return (
    <ChartCard
      title="Applications sent per week"
      description={capped ? `Last ${MAX_WEEKS} weeks.` : "Weeks start on Monday."}
      chart={<WeeklyChart weeks={stats.weekly} />}
      table={
        <DataTable
          caption="Applications sent per week"
          headers={["Week of", "Sent"]}
          rows={stats.weekly.map((week) => [formatShortDate(week.weekStart), String(week.count)])}
        />
      }
    />
  );
}

function FunnelCard({ stats }: { stats: ApplicationStats }) {
  const applied = stats.totals.applied;
  const items = stats.funnel.map((step) => ({
    key: step.stage,
    label: FUNNEL_LABELS[step.stage],
    value: step.count,
    note:
      step.stage === "APPLIED" ? undefined : formatPercent(applied ? step.count / applied : null),
  }));
  return (
    <ChartCard
      title="Funnel"
      description="How far applications sent in this period went. Percentages are of applications sent."
      chart={<BarList items={items} scaleMax={applied} />}
      table={
        <DataTable
          caption="Funnel"
          headers={["Stage", "Applications"]}
          rows={items.map((item) => [
            item.label,
            item.note ? `${item.value} (${item.note})` : String(item.value),
          ])}
        />
      }
    />
  );
}

function StatusCard({ stats }: { stats: ApplicationStats }) {
  const max = Math.max(...stats.statusBreakdown.map((row) => row.count));
  return (
    <ChartCard
      title="Where they are now"
      description="Current status of every application in the period."
      chart={
        <BarList
          scaleMax={max}
          items={stats.statusBreakdown.map(({ status, count }) => ({
            key: status,
            label: (
              <>
                <StatusDot status={status} />
                {STATUS_META[status].label}
              </>
            ),
            value: count,
          }))}
        />
      }
      table={
        <DataTable
          caption="Current status"
          headers={["Status", "Applications"]}
          rows={stats.statusBreakdown.map(({ status, count }) => [
            STATUS_META[status].label,
            String(count),
          ])}
        />
      }
    />
  );
}

export default async function StatsPage({ searchParams }: StatsPageProps) {
  const user = await requireUser();
  const rawRange = (await searchParams).range;
  // An unknown ?range= falls back to the default instead of failing the page.
  const parsed = statsRangeSchema.safeParse(Array.isArray(rawRange) ? rawRange[0] : rawRange);
  const range = parsed.success ? parsed.data : DEFAULT_STATS_RANGE;

  const stats = await getApplicationStats(user.id, range);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Statistics"
        description="How your job search is performing."
        actions={<RangeTabs current={range} basePath={BASE_PATH} />}
      />
      <p className="-mt-3 text-sm text-muted-foreground">{periodLabel(stats)}</p>

      {stats.totals.tracked === 0 ? (
        <EmptyState
          icon={ChartColumn}
          title={
            range === "all"
              ? "No applications yet"
              : `No applications in the last ${STATS_RANGE_LABELS[range].toLowerCase()}`
          }
          description="Statistics appear as soon as you add applications and move them along the board."
          action={
            <Button variant="outline" asChild>
              <Link href="/dashboard">Go to the board</Link>
            </Button>
          }
        />
      ) : (
        <>
          <StatTiles stats={stats} />
          <WeeklyCard stats={stats} />
          <div className="grid gap-4 lg:grid-cols-2">
            <FunnelCard stats={stats} />
            <StatusCard stats={stats} />
          </div>
        </>
      )}
    </div>
  );
}
