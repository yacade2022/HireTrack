"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  rectIntersection,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type Collision,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { Plus } from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { ApplicationFormDialog } from "@/components/features/applications/application-form-dialog";
import { emptyFormValues } from "@/components/features/applications/form-values";
import { Button } from "@/components/ui/button";
import { APPLICATION_STATUSES, isApplicationStatus, STATUS_META } from "@/lib/application-meta";
import type { ApplicationSummary } from "@/server/repositories/application-repository";
import { callAction } from "@/lib/call-action";
import { moveApplicationAction } from "@/server/actions/application-actions";
import {
  findCard,
  findColumn,
  groupByStatus,
  locate,
  moveAcrossColumns,
  moveWithinColumn,
  type BoardColumns,
} from "./board-state";
import { KanbanCardView } from "./kanban-card";
import { KanbanColumn } from "./kanban-column";
import { kanbanKeyboardCoordinates } from "./keyboard-coordinates";

type KanbanBoardProps = {
  applications: ApplicationSummary[];
  companyNames: string[];
};

const SCREEN_READER_INSTRUCTIONS = {
  draggable:
    "To move an application, press Space or Enter to pick it up. Use the arrow keys to move it " +
    "within a column or to another column, press Space or Enter again to drop it, or Escape to cancel.",
};

/** A card always wins over the column behind it. */
function preferCards(collisions: Collision[]): Collision[] {
  const cards = collisions.filter((collision) => !isApplicationStatus(String(collision.id)));
  return cards.length > 0 ? cards : collisions;
}

/** Mouse/touch: whatever is under the pointer (precise, even in tall columns). */
const detectPointerCollisions: CollisionDetection = (args) => {
  const underPointer = pointerWithin(args);
  return preferCards(underPointer.length > 0 ? underPointer : rectIntersection(args));
};

/**
 * Keyboard: the droppable overlapping the dragged card the most. The pointer strategy must
 * not run here: for keyboard drags dnd-kit reports "pointer coordinates" relative to (0, 0).
 */
const detectKeyboardCollisions: CollisionDetection = (args) => preferCards(rectIntersection(args));

export function KanbanBoard({ applications, companyNames }: KanbanBoardProps) {
  const dndId = useId(); // stable ids for aria attributes → no SSR hydration mismatch
  const [columns, setColumns] = useState(() => groupByStatus(applications));
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isKeyboardDrag, setIsKeyboardDrag] = useState(false);
  const [, startTransition] = useTransition();
  /** Board as it was when the drag started: restored on cancel or on server error. */
  const snapshot = useRef<BoardColumns | null>(null);

  // Server data changed (after revalidation): adopt it. Done during render, which is
  // React's recommended way to reset state from props (no effect, no extra paint).
  const [syncedApplications, setSyncedApplications] = useState(applications);
  if (syncedApplications !== applications) {
    setSyncedApplications(applications);
    setColumns(groupByStatus(applications));
  }

  const sensors = useSensors(
    // Small activation distance: a simple click still opens the card's link.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // Press-and-hold on touch screens, so swiping still scrolls the board.
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: kanbanKeyboardCoordinates }),
  );

  const titleOf = (id: UniqueIdentifier): string => {
    const card = findCard(columns, String(id));
    return card ? `${card.jobTitle} at ${card.company.name}` : "Application";
  };

  const describeDropTarget = (id: UniqueIdentifier): string => {
    const status = findColumn(columns, String(id));
    if (!status) return "no column";
    const position = locate(columns, String(id));
    const label = STATUS_META[status].label;
    return position
      ? `position ${position.index + 1} of ${columns[status].length} in ${label}`
      : `the ${label} column`;
  };

  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${titleOf(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over ? `${titleOf(active.id)} is over ${describeDropTarget(over.id)}.` : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? `${titleOf(active.id)} was dropped at ${describeDropTarget(over.id)}.`
        : `${titleOf(active.id)} was dropped.`,
    onDragCancel: ({ active }) =>
      `Moving cancelled. ${titleOf(active.id)} is back in its original place.`,
  };

  function handleDragStart({ active, activatorEvent }: DragStartEvent) {
    snapshot.current = columns;
    setIsKeyboardDrag(activatorEvent instanceof KeyboardEvent);
    setActiveId(String(active.id));
  }

  function handleDragOver({ active, over }: DragOverEvent) {
    if (!over) return;
    setColumns((current) => moveAcrossColumns(current, String(active.id), String(over.id)));
  }

  function restoreSnapshot() {
    if (snapshot.current) setColumns(snapshot.current);
    snapshot.current = null;
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    setActiveId(null);
    const before = snapshot.current;
    if (!over || !before) {
      restoreSnapshot();
      return;
    }

    const id = String(active.id);
    const next = moveWithinColumn(columns, id, String(over.id));
    const from = locate(before, id);
    const to = locate(next, id);
    snapshot.current = null;
    setColumns(next); // optimistic: the board already shows the final state

    if (!from || !to || (from.status === to.status && from.index === to.index)) return;

    startTransition(async () => {
      const result = await callAction(() =>
        moveApplicationAction({ id, toStatus: to.status, toIndex: to.index }),
      );
      if (!result.ok) {
        setColumns(before); // roll back
        toast.error(`Could not move the application: ${result.error.message}`);
      }
    });
  }

  function handleDragCancel() {
    setActiveId(null);
    restoreSnapshot();
  }

  const activeCard = activeId ? findCard(columns, activeId) : null;

  return (
    <DndContext
      id={dndId}
      sensors={sensors}
      collisionDetection={isKeyboardDrag ? detectKeyboardCollisions : detectPointerCollisions}
      accessibility={{ announcements, screenReaderInstructions: SCREEN_READER_INSTRUCTIONS }}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      {/* Horizontal scroll with snapping: one column per screen on phones, many on desktop.
          "relative" makes this the containing block of the sr-only (absolutely positioned) labels
          inside the columns; without it they escape the clipping and widen the whole page. */}
      <div className="relative -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 md:mx-0 md:px-0">
        {APPLICATION_STATUSES.map((status) => (
          <KanbanColumn
            key={status}
            status={status}
            applications={columns[status]}
            addAction={
              <ApplicationFormDialog
                initialValues={emptyFormValues(status)}
                companyNames={companyNames}
                trigger={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Add an application to ${STATUS_META[status].label}`}
                  >
                    <Plus aria-hidden />
                  </Button>
                }
              />
            }
          />
        ))}
      </div>
      <DragOverlay>
        {activeCard ? <KanbanCardView application={activeCard} overlay /> : null}
      </DragOverlay>
    </DndContext>
  );
}
