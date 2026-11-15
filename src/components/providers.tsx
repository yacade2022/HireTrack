"use client";

import { ThemeProvider } from "next-themes";
import { type ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

/** Client-side context providers, kept in one place so the root layout stays a Server Component. */
export function Providers({ children, nonce }: { children: ReactNode; nonce?: string }) {
  return (
    // nonce: next-themes injects an inline script (no flash of the wrong theme), which the
    // Content-Security-Policy only lets run with the per-request nonce.
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      nonce={nonce}
    >
      <TooltipProvider delayDuration={300}>
        {children}
        <Toaster position="bottom-right" richColors closeButton />
      </TooltipProvider>
    </ThemeProvider>
  );
}
