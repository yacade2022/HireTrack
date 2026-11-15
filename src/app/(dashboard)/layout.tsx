import type { Metadata } from "next";
import { type ReactNode } from "react";
import { Sidebar } from "@/components/features/dashboard/sidebar";
import { TopBar } from "@/components/features/dashboard/top-bar";
import { requireUser } from "@/server/auth/session";

// Private pages: keep them out of search results even if a link leaks.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function DashboardLayout({ children }: Readonly<{ children: ReactNode }>) {
  // Second check after the middleware (defence in depth), and the source of the user shown in the UI.
  const user = await requireUser();

  return (
    <div className="flex min-h-dvh">
      <a
        href="#main-content"
        className="sr-only z-50 rounded-md bg-background px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:ring-3 focus:ring-ring/50"
      >
        Skip to content
      </a>
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar user={user} />
        <main id="main-content" tabIndex={-1} className="flex-1 p-4 outline-none md:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
