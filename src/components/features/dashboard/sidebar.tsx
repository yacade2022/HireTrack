import { Logo } from "@/components/features/brand/logo";
import { SidebarNav } from "./sidebar-nav";

/** Desktop sidebar. On small screens the same navigation lives in <MobileNav />. */
export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-6 border-r border-sidebar-border bg-sidebar p-4 text-sidebar-foreground md:flex">
      <Logo href="/dashboard" className="px-2 pt-1" />
      <SidebarNav />
    </aside>
  );
}
