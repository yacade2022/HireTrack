import type { ApplicationStatus } from "@/generated/prisma/enums";
import { STATUS_META } from "@/lib/application-meta";
import { formatDateTime } from "@/lib/format";
import { StatusDot } from "./status-badge";

type HistoryEntry = {
  id: string;
  fromStatus: ApplicationStatus | null;
  toStatus: ApplicationStatus;
  changedAt: Date;
};

export function StatusTimeline({ history }: { history: HistoryEntry[] }) {
  if (history.length === 0) {
    return <p className="text-sm text-muted-foreground">No status changes recorded.</p>;
  }

  return (
    <ol className="relative flex flex-col gap-5 border-l pl-5">
      {history.map((entry) => (
        <li key={entry.id} className="relative">
          <StatusDot
            status={entry.toStatus}
            className="absolute top-1.5 -left-[25px] size-2.5 ring-4 ring-card"
          />
          <p className="text-sm font-medium">
            {entry.fromStatus
              ? `${STATUS_META[entry.fromStatus].label} → ${STATUS_META[entry.toStatus].label}`
              : `Added to ${STATUS_META[entry.toStatus].label}`}
          </p>
          <p className="text-xs text-muted-foreground">
            <time dateTime={entry.changedAt.toISOString()}>{formatDateTime(entry.changedAt)}</time>
          </p>
        </li>
      ))}
    </ol>
  );
}
