import { ThemeToggle } from "@/components/features/theme/theme-toggle";
import type { PublicUser } from "@/server/repositories/user-repository";
import { MobileNav } from "./mobile-nav";
import { UserMenu } from "./user-menu";

export function TopBar({ user }: { user: PublicUser }) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/80 px-4 backdrop-blur md:px-6">
      <MobileNav />
      <div className="flex-1" />
      <ThemeToggle />
      <UserMenu user={user} />
    </header>
  );
}
