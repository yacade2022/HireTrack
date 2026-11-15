import { ArrowRight, BellRing, ChartColumn, Sparkles, SquareKanban } from "lucide-react";
import Link from "next/link";
import { isDemoEnabled } from "@/auth";
import { DemoSignInButton } from "@/components/features/auth/demo-sign-in-button";
import { Logo } from "@/components/features/brand/logo";
import { ThemeToggle } from "@/components/features/theme/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const FEATURES = [
  {
    icon: SquareKanban,
    title: "Kanban board",
    description:
      "Drag applications from Wishlist to Offer. Every move is recorded, so you see exactly how each process unfolded.",
  },
  {
    icon: Sparkles,
    title: "AI job analysis",
    description:
      "Paste a job posting and get the required skills, a match score against your resume, and a tailored cover letter.",
  },
  {
    icon: ChartColumn,
    title: "Search statistics",
    description:
      "Response rate, interview rate and average time to first answer, so you know what is working.",
  },
  {
    icon: BellRing,
    title: "Follow-up reminders",
    description:
      "No answer after a week? HireTrack emails you a reminder to follow up before the lead goes cold.",
  },
] as const;

export default function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-2 px-4">
          <Logo />
          <div className="flex-1" />
          <ThemeToggle />
          <Button variant="ghost" asChild>
            <Link href="/sign-in">Sign in</Link>
          </Button>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto flex max-w-3xl flex-col items-center gap-6 px-4 py-20 text-center sm:py-28">
          <Badge variant="secondary">Built for job seekers who apply a lot</Badge>
          <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            Every application, every answer, in one place.
          </h1>
          <p className="max-w-xl text-lg text-pretty text-muted-foreground">
            HireTrack organises your job search on a Kanban board, scores each posting against your
            resume with AI, and reminds you when it is time to follow up.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button size="lg" asChild>
              <Link href="/sign-up">
                Get started
                <ArrowRight aria-hidden />
              </Link>
            </Button>
            {isDemoEnabled ? <DemoSignInButton /> : null}
          </div>
        </section>

        <section aria-labelledby="features-title" className="border-t bg-muted/40">
          <div className="mx-auto max-w-6xl px-4 py-16">
            <h2 id="features-title" className="sr-only">
              Features
            </h2>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURES.map(({ icon: Icon, title, description }) => (
                <li key={title}>
                  <Card className="h-full">
                    <CardHeader className="gap-3">
                      <span className="grid size-9 place-items-center rounded-lg bg-primary/10 text-primary">
                        <Icon className="size-5" aria-hidden />
                      </span>
                      <CardTitle>{title}</CardTitle>
                      <CardDescription>{description}</CardDescription>
                    </CardHeader>
                  </Card>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto max-w-6xl px-4 py-6 text-sm text-muted-foreground">
          © {new Date().getFullYear()} HireTrack. A portfolio project built with Next.js.
        </div>
      </footer>
    </div>
  );
}
