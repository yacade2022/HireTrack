import { cn } from "@/lib/utils";

type Band = { label: string; className: string };

function bandFor(score: number): Band {
  if (score >= 80)
    return { label: "Strong fit", className: "text-emerald-600 dark:text-emerald-400" };
  if (score >= 60) return { label: "Good fit", className: "text-sky-600 dark:text-sky-400" };
  if (score >= 40) return { label: "Partial fit", className: "text-amber-600 dark:text-amber-400" };
  return { label: "Weak fit", className: "text-red-600 dark:text-red-400" };
}

// Half circle from (10,50) to (90,50). pathLength=100 lets the dash length be the score itself.
const ARC = "M 10 50 A 40 40 0 0 1 90 50";

/**
 * Semicircular gauge. role="meter" exposes the value to assistive technology, and the score and
 * its label are printed as text: colour is never the only signal.
 */
export function MatchGauge({ score }: { score: number }) {
  const value = Math.min(100, Math.max(0, Math.round(score)));
  const band = bandFor(value);

  return (
    <div
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      aria-valuetext={`${value} out of 100, ${band.label.toLowerCase()}`}
      aria-label="Match score"
      className="flex flex-col items-center"
    >
      <svg viewBox="0 0 100 56" className="w-44" aria-hidden>
        <path
          d={ARC}
          pathLength={100}
          fill="none"
          strokeWidth={9}
          strokeLinecap="round"
          className="stroke-muted"
        />
        <path
          d={ARC}
          pathLength={100}
          fill="none"
          strokeWidth={9}
          strokeLinecap="round"
          stroke="currentColor"
          // A zero-length dash with round caps would still draw a dot.
          strokeDasharray={value === 0 ? "0 100" : `${value} 100`}
          className={cn(
            band.className,
            "transition-[stroke-dasharray] duration-700 motion-reduce:transition-none",
          )}
        />
      </svg>
      <p className="-mt-8 text-3xl font-semibold tabular-nums">
        {value}
        <span className="text-base font-normal text-muted-foreground">/100</span>
      </p>
      <p className={cn("mt-1 text-sm font-medium", band.className)}>{band.label}</p>
    </div>
  );
}
