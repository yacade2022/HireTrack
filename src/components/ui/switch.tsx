import * as React from "react";
import { cn } from "cn";

/**
 * On/off toggle built on a native checkbox with role="switch": keyboard (Space), screen
 * readers ("switch, on"), forms and react-hook-form's register() all work with no client
 * state, and the server-rendered HTML is already the final control (nothing to hydrate).
 */
function Switch({ className, ...props }: Omit<React.ComponentProps<"input">, "type" | "role">) {
  return (
    <span data-slot="switch" className={cn("relative inline-flex h-5 w-9 shrink-0", className)}>
      <input
        type="checkbox"
        role="switch"
        className="peer absolute inset-0 m-0 cursor-pointer appearance-none rounded-full bg-input shadow-xs transition-colors outline-none checked:bg-primary focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/80 dark:checked:bg-primary"
        {...props}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute top-0.5 left-0.5 size-4 rounded-full bg-background shadow-sm transition-transform peer-checked:translate-x-4 dark:peer-checked:bg-primary-foreground"
      />
    </span>
  );
}

export { Switch };
