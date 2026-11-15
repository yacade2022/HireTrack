import type { ApplicationStatus } from "@/generated/prisma/enums";
import { STATUS_META } from "@/lib/application-meta";
import { cn } from "@/lib/utils";

export function StatusDot({
  status,
  className,
}: {
  status: ApplicationStatus;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-2 shrink-0 rounded-full",
        STATUS_META[status].dotClassName,
        className,
      )}
    />
  );
}

/** Colour is never the only signal: the label is always rendered next to the dot. */
export function StatusBadge({ status }: { status: ApplicationStatus }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap">
      <StatusDot status={status} />
      {STATUS_META[status].label}
    </span>
  );
}
