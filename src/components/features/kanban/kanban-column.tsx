"use client";

import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { type ReactNode } from "react";
import { StatusDot } from "@/components/features/applications/status-badge";
import type { ApplicationStatus } from "@/generated/prisma/enums";
import { STATUS_META } from "@/lib/application-meta";
import { cn } from "@/lib/utils";
import type { ApplicationSummary } from "@/server/repositories/application-repository";
import { SortableKanbanCard } from "./kanban-card";

type KanbanColumnProps = {
  status: ApplicationStatus;
  applications: ApplicationSummary[];
  /** "Add" button rendered in the header. */
  addAction: ReactNode;
};

export function KanbanColumn({ status, applications, addAction }: KanbanColumnProps) {
  // The column itself is a drop target, so cards can be dropped into an empty column.
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const headingId = `column-${status}`;
  const label = STATUS_META[status].label;

  return (
    <section
      aria-labelledby={headingId}
      className="flex w-72 shrink-0 snap-start flex-col rounded-xl bg-muted/50 dark:bg-muted/30"
    >
      <header className="flex items-center gap-2 px-3 pt-3 pb-2">
        <StatusDot status={status} />
        <h2 id={headingId} className="text-sm font-semibold">
          {label}
        </h2>
        <span className="rounded-full bg-background px-1.5 text-xs text-muted-foreground tabular-nums">
          <span className="sr-only">, </span>
          {applications.length}
          <span className="sr-only"> applications</span>
        </span>
        <div className="ml-auto">{addAction}</div>
      </header>

      <SortableContext
        // containerId = status: lets the keyboard navigation know which column a card is in.
        id={status}
        items={applications.map((a) => a.id)}
        strategy={verticalListSortingStrategy}
      >
        <ol
          ref={setNodeRef}
          className={cn(
            "flex min-h-32 flex-1 flex-col gap-2 rounded-b-xl p-2 transition-colors",
            isOver && "bg-primary/5",
          )}
        >
          {applications.map((application) => (
            <SortableKanbanCard key={application.id} application={application} />
          ))}
          {applications.length === 0 ? (
            <li className="grid flex-1 place-items-center rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
              Drop an application here
            </li>
          ) : null}
        </ol>
      </SortableContext>
    </section>
  );
}
