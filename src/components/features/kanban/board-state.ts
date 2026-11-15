import { arrayMove } from "@dnd-kit/sortable";
import type { ApplicationStatus } from "@/generated/prisma/enums";
import { APPLICATION_STATUSES, isApplicationStatus } from "@/lib/application-meta";
import type { ApplicationSummary } from "@/server/repositories/application-repository";

/**
 * Pure state transitions of the board, kept out of the component so they are easy to test.
 * Ids of droppables are either a column (status) or a card (application id).
 */
export type BoardColumns = Record<ApplicationStatus, ApplicationSummary[]>;

export function groupByStatus(applications: readonly ApplicationSummary[]): BoardColumns {
  const columns = Object.fromEntries(
    APPLICATION_STATUSES.map((status) => [status, [] as ApplicationSummary[]]),
  ) as BoardColumns;
  for (const application of applications) columns[application.status].push(application);
  return columns;
}

/** Column containing this droppable id (a status id is its own column). */
export function findColumn(columns: BoardColumns, id: string): ApplicationStatus | null {
  if (isApplicationStatus(id)) return id;
  return APPLICATION_STATUSES.find((status) => columns[status].some((a) => a.id === id)) ?? null;
}

export function findCard(columns: BoardColumns, id: string): ApplicationSummary | null {
  for (const status of APPLICATION_STATUSES) {
    const card = columns[status].find((a) => a.id === id);
    if (card) return card;
  }
  return null;
}

/**
 * Moves a card to another column while dragging (onDragOver), inserted where the pointer is:
 * before the hovered card, or at the end when hovering the column itself.
 */
export function moveAcrossColumns(
  columns: BoardColumns,
  activeId: string,
  overId: string,
): BoardColumns {
  const from = findColumn(columns, activeId);
  const to = findColumn(columns, overId);
  if (!from || !to || from === to) return columns;

  const card = columns[from].find((a) => a.id === activeId);
  if (!card) return columns;

  const target = columns[to];
  const overIndex = target.findIndex((a) => a.id === overId);
  const insertAt = overIndex === -1 ? target.length : overIndex;

  return {
    ...columns,
    [from]: columns[from].filter((a) => a.id !== activeId),
    [to]: [...target.slice(0, insertAt), { ...card, status: to }, ...target.slice(insertAt)],
  };
}

/** Reorders inside one column (onDragEnd). */
export function moveWithinColumn(
  columns: BoardColumns,
  activeId: string,
  overId: string,
): BoardColumns {
  const column = findColumn(columns, activeId);
  if (!column || findColumn(columns, overId) !== column) return columns;

  const items = columns[column];
  const from = items.findIndex((a) => a.id === activeId);
  const to = items.findIndex((a) => a.id === overId);
  if (from === -1 || to === -1 || from === to) return columns;

  return { ...columns, [column]: arrayMove(items, from, to) };
}

/** Where a card sits: column + index. Used to detect no-op drops and to call the server. */
export function locate(
  columns: BoardColumns,
  id: string,
): { status: ApplicationStatus; index: number } | null {
  const status = findColumn(columns, id);
  if (!status || isApplicationStatus(id)) return null;
  return { status, index: columns[status].findIndex((a) => a.id === id) };
}
