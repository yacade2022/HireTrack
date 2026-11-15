import { type ReactNode } from "react";

export type BarListItem = {
  key: string;
  label: ReactNode;
  value: number;
  /** Secondary text after the value, e.g. a conversion rate. */
  note?: string;
};

/**
 * Horizontal bars with the label above and the value at the end: labels never truncate and
 * every bar is directly labelled, so no axis or legend is needed. Bars share one scale
 * (`scaleMax`), which is what makes them comparable.
 */
export function BarList({ items, scaleMax }: { items: readonly BarListItem[]; scaleMax: number }) {
  const max = Math.max(1, scaleMax);
  return (
    <ul className="flex flex-col gap-3">
      {items.map((item) => (
        <li key={item.key} className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="flex items-center gap-2">{item.label}</span>
            <span className="tabular-nums">
              <span className="font-medium">{item.value}</span>
              {item.note ? (
                <span className="ml-1.5 text-xs text-muted-foreground">{item.note}</span>
              ) : null}
            </span>
          </div>
          <div className="h-2 rounded-full bg-muted">
            {item.value > 0 ? (
              <div
                className="h-full min-w-2 rounded-full bg-primary"
                style={{ width: `${(item.value / max) * 100}%` }}
              />
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
