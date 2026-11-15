/**
 * Ordering of cards inside a Kanban column with fractional positions.
 *
 * Moving a card writes ONE row: its new position is the midpoint of its new neighbours.
 * Repeated insertions at the same spot halve the gap each time, so after ~50 of them the
 * doubles run out of precision; when the gap gets too small the column is renumbered
 * (rare, and columns are small).
 */
export const POSITION_STEP = 1000;
const MIN_GAP = 1e-6;

/**
 * Position for a card inserted at `index` among `sorted` (positions of the other cards in
 * the target column, ascending). Returns null when there is no room left: rebalance first.
 */
export function positionAtIndex(sorted: readonly number[], index: number): number | null {
  const clamped = Math.max(0, Math.min(index, sorted.length));
  const before = sorted[clamped - 1];
  const after = sorted[clamped];

  if (before === undefined && after === undefined) return POSITION_STEP;
  if (before === undefined && after !== undefined) return after - POSITION_STEP;
  if (after === undefined && before !== undefined) return before + POSITION_STEP;
  if (before === undefined || after === undefined) return null; // unreachable, narrows types

  if (after - before < MIN_GAP) return null;
  return before + (after - before) / 2;
}

/** Evenly spaced positions for a column of `count` cards. */
export function rebalancedPositions(count: number): number[] {
  return Array.from({ length: count }, (_, i) => (i + 1) * POSITION_STEP);
}

/** Position that puts a card at the end of a column. */
export function positionAtEnd(sorted: readonly number[]): number {
  const last = sorted.at(-1);
  return last === undefined ? POSITION_STEP : last + POSITION_STEP;
}
