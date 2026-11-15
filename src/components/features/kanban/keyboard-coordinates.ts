import {
  KeyboardCode,
  type ClientRect,
  type DroppableContainer,
  type KeyboardCoordinateGetter,
} from "@dnd-kit/core";
import { APPLICATION_STATUSES, isApplicationStatus } from "@/lib/application-meta";

const DIRECTIONS: readonly string[] = [
  KeyboardCode.Up,
  KeyboardCode.Down,
  KeyboardCode.Left,
  KeyboardCode.Right,
];

/** Inset when landing in an empty column, so the card visibly sits inside it. */
const EMPTY_COLUMN_INSET = 8;

/** Column of a droppable: a column is its own id, a card knows its SortableContext id. */
function columnOf(container: DroppableContainer): string | null {
  const id = String(container.id);
  if (isApplicationStatus(id)) return id;
  const sortable: unknown = container.data.current?.sortable;
  if (typeof sortable === "object" && sortable !== null && "containerId" in sortable) {
    return String(sortable.containerId);
  }
  return null;
}

/**
 * Keyboard navigation for the board. dnd-kit's stock `sortableKeyboardCoordinates` picks the
 * geometrically closest droppable, which is ambiguous with several columns (ArrowRight can
 * land on a card of the same column). Here each key has one predictable meaning:
 *   Up / Down    → previous / next card in the same column
 *   Left / Right → adjacent column, next to the card at the nearest height (or into the
 *                  column itself when it is empty)
 * Returns the top-left corner where the dragged card should move to.
 */
export const kanbanKeyboardCoordinates: KeyboardCoordinateGetter = (
  event,
  { context: { active, collisionRect, droppableContainers, droppableRects } },
) => {
  if (!DIRECTIONS.includes(event.code)) return undefined;
  event.preventDefault();
  if (!active || !collisionRect) return undefined;

  const activeContainer = droppableContainers.get(active.id);
  const currentColumn = activeContainer ? columnOf(activeContainer) : null;
  if (!currentColumn) return undefined;

  type Candidate = { rect: ClientRect; isColumn: boolean };
  const inColumn = (column: string): Candidate[] => {
    const candidates: Candidate[] = [];
    for (const container of droppableContainers.getEnabled()) {
      if (container.id === active.id || columnOf(container) !== column) continue;
      const rect = droppableRects.get(container.id);
      if (rect) candidates.push({ rect, isColumn: isApplicationStatus(String(container.id)) });
    }
    return candidates;
  };
  const cardsIn = (column: string) => inColumn(column).filter((candidate) => !candidate.isColumn);
  const top = collisionRect.top;

  if (event.code === KeyboardCode.Up || event.code === KeyboardCode.Down) {
    const goingDown = event.code === KeyboardCode.Down;
    const target = cardsIn(currentColumn)
      .filter(({ rect }) => (goingDown ? rect.top > top : rect.top < top))
      .sort((a, b) => (goingDown ? a.rect.top - b.rect.top : b.rect.top - a.rect.top))[0];
    return target ? { x: target.rect.left, y: target.rect.top } : undefined;
  }

  const currentIndex = APPLICATION_STATUSES.findIndex((status) => status === currentColumn);
  const targetColumn =
    APPLICATION_STATUSES[currentIndex + (event.code === KeyboardCode.Right ? 1 : -1)];
  if (currentIndex === -1 || !targetColumn) return undefined;

  const nearestCard = cardsIn(targetColumn).sort(
    (a, b) => Math.abs(a.rect.top - top) - Math.abs(b.rect.top - top),
  )[0];
  if (nearestCard) return { x: nearestCard.rect.left, y: nearestCard.rect.top };

  const emptyColumn = inColumn(targetColumn).find((candidate) => candidate.isColumn);
  return emptyColumn
    ? {
        x: emptyColumn.rect.left + EMPTY_COLUMN_INSET,
        y: emptyColumn.rect.top + EMPTY_COLUMN_INSET,
      }
    : undefined;
};
