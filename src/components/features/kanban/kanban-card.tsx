"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Building2, GripVertical, MapPin } from "lucide-react";
import Link from "next/link";
import { type KeyboardEvent, type ReactNode } from "react";
import { REMOTE_LABELS } from "@/lib/application-meta";
import { formatSalaryRange } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ApplicationSummary } from "@/server/repositories/application-repository";

type CardViewProps = {
  application: ApplicationSummary;
  /** Rendered in the DragOverlay: a static copy, nothing interactive. */
  overlay?: boolean;
  /** Keyboard drag handle, next to the title. */
  handle?: ReactNode;
};

/** Pure presentation, shared by the sortable card and the drag overlay. */
export function KanbanCardView({ application, overlay = false, handle }: CardViewProps) {
  const salary = formatSalaryRange(
    application.salaryMin,
    application.salaryMax,
    application.currency,
  );
  const title = (
    <span className="leading-snug font-medium wrap-anywhere">{application.jobTitle}</span>
  );

  return (
    <div
      className={cn(
        "flex flex-col gap-2 rounded-lg border bg-card p-3 text-sm text-card-foreground shadow-xs",
        overlay && "rotate-2 shadow-lg ring-2 ring-ring/40",
      )}
    >
      <div className="flex items-start gap-2">
        {overlay ? (
          title
        ) : (
          <Link
            href={`/dashboard/applications/${application.id}`}
            // Otherwise the browser starts a native link drag and steals the gesture from dnd-kit.
            draggable={false}
            className="min-w-0 flex-1 rounded-sm outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {title}
          </Link>
        )}
        {handle}
      </div>
      <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
        <Building2 className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate">{application.company.name}</span>
      </span>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex min-w-0 items-center gap-1 wrap-anywhere">
          <MapPin className="size-3 shrink-0" aria-hidden />
          {application.location ? `${application.location} · ` : ""}
          {REMOTE_LABELS[application.remote]}
        </span>
        {salary ? <span>{salary}</span> : null}
      </div>
    </div>
  );
}

/**
 * Two ways to drag, without nesting interactive elements (the title is a link):
 * - mouse / touch: press anywhere on the card (the listeners sit on the <li>);
 * - keyboard: focus the grip button and press Space/Enter (it carries the ARIA attributes
 *   and the key listener), so pressing Enter on the link still just opens the page.
 */
export function SortableKanbanCard({ application }: { application: ApplicationSummary }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: application.id });
  const { onKeyDown, ...pointerListeners } = listeners ?? {};

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...pointerListeners}
      className={cn(
        "cursor-grab touch-manipulation active:cursor-grabbing",
        // The original stays in place as a placeholder while the overlay follows the pointer.
        isDragging && "opacity-40",
      )}
    >
      <KanbanCardView
        application={application}
        handle={
          <button
            type="button"
            ref={setActivatorNodeRef}
            {...attributes}
            // dnd-kit types listeners loosely (Function); wrap to keep a typed React handler.
            onKeyDown={(event: KeyboardEvent<HTMLButtonElement>) => onKeyDown?.(event)}
            aria-label={`Move ${application.jobTitle} at ${application.company.name}`}
            className="-m-1 rounded-sm p-1 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <GripVertical className="size-4" aria-hidden />
          </button>
        }
      />
    </li>
  );
}
