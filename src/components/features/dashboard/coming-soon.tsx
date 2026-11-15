import { Construction } from "lucide-react";

/** Temporary placeholder for sections delivered in later phases. */
export function ComingSoon({ phase }: { phase: number }) {
  return (
    <div className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-xl border border-dashed p-8 text-center text-muted-foreground">
      <Construction className="size-8" aria-hidden />
      <p className="text-sm">This section is built in phase {phase}.</p>
    </div>
  );
}
