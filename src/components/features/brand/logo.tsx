import { BriefcaseBusiness } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

type LogoProps = { href?: string; className?: string };

export function Logo({ href = "/", className }: LogoProps) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center gap-2 rounded-md font-semibold tracking-tight outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        className,
      )}
    >
      <span className="grid size-7 place-items-center rounded-md bg-primary text-primary-foreground">
        <BriefcaseBusiness className="size-4" aria-hidden />
      </span>
      <span>HireTrack</span>
    </Link>
  );
}
