import { type ApplicationStatus, type RemoteType } from "@/generated/prisma/enums";

/** Kanban column order, also the natural progression of an application. */
export const APPLICATION_STATUSES = [
  "WISHLIST",
  "APPLIED",
  "INTERVIEW",
  "OFFER",
  "REJECTED",
  "GHOSTED",
] as const satisfies readonly ApplicationStatus[];

export const REMOTE_TYPES = ["ONSITE", "HYBRID", "REMOTE"] as const satisfies readonly RemoteType[];

export const CURRENCIES = ["EUR", "USD", "GBP", "CHF", "CAD"] as const;
export type Currency = (typeof CURRENCIES)[number];

type StatusMeta = {
  label: string;
  /** Tailwind classes for the status dot; each pair works in light and dark mode. */
  dotClassName: string;
};

export const STATUS_META: Record<ApplicationStatus, StatusMeta> = {
  WISHLIST: { label: "Wishlist", dotClassName: "bg-slate-400 dark:bg-slate-500" },
  APPLIED: { label: "Applied", dotClassName: "bg-sky-500 dark:bg-sky-400" },
  INTERVIEW: { label: "Interview", dotClassName: "bg-violet-500 dark:bg-violet-400" },
  OFFER: { label: "Offer", dotClassName: "bg-emerald-500 dark:bg-emerald-400" },
  REJECTED: { label: "Rejected", dotClassName: "bg-rose-500 dark:bg-rose-400" },
  GHOSTED: { label: "Ghosted", dotClassName: "bg-amber-500 dark:bg-amber-400" },
};

export const REMOTE_LABELS: Record<RemoteType, string> = {
  ONSITE: "On-site",
  HYBRID: "Hybrid",
  REMOTE: "Remote",
};

export function isApplicationStatus(value: string): value is ApplicationStatus {
  return (APPLICATION_STATUSES as readonly string[]).includes(value);
}
