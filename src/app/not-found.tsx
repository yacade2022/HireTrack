import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/features/brand/logo";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 p-6 text-center">
      <Logo />
      <main className="flex max-w-md flex-col items-center gap-3">
        <p className="font-mono text-sm text-muted-foreground">404</p>
        <h1 className="text-2xl font-semibold tracking-tight">This page does not exist</h1>
        <p className="text-muted-foreground">
          The link may be broken, or the page may have been moved.
        </p>
        <div className="flex gap-2 pt-2">
          <Button asChild>
            <Link href="/dashboard">Go to your board</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/">Home</Link>
          </Button>
        </div>
      </main>
    </div>
  );
}
