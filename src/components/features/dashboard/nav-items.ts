import {
  ChartColumn,
  List,
  type LucideIcon,
  Settings,
  SquareKanban,
  UserRound,
} from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

export const DASHBOARD_NAV: readonly NavItem[] = [
  { href: "/dashboard", label: "Board", icon: SquareKanban },
  { href: "/dashboard/applications", label: "Applications", icon: List },
  { href: "/dashboard/stats", label: "Statistics", icon: ChartColumn },
  { href: "/dashboard/profile", label: "Profile", icon: UserRound },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
];

/** The board root only matches itself; other sections also match their sub-pages. */
export function isNavItemActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}
