"use client";

import { CircleCheck, CircleMinus, LoaderCircle, RotateCw, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import { toast } from "sonner";
import { FormAlert } from "@/components/features/forms/form-alert";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AnalysisSkill } from "@/schemas/ai";
import { callAction } from "@/lib/call-action";
import { requestAnalysisAction } from "@/server/actions/ai-actions";
// Type-only import: erased at build time, so no server code reaches the client bundle.
import type { AnalysisView } from "@/server/services/ai-analysis-service";
import { CopyButton } from "./copy-button";
import { MatchGauge } from "./match-gauge";

/** Why the analysis cannot be started, computed on the server. */
export type AnalysisBlocker = "NOT_CONFIGURED" | "NO_DESCRIPTION" | "NO_RESUME";

type AnalysisSectionProps = {
  applicationId: string;
  analysis: AnalysisView | null;
  blocker: AnalysisBlocker | null;
};

const POLL_INTERVAL_MS = 3000;

/**
 * While an analysis is PENDING, the page re-renders on the server every few seconds
 * (router.refresh re-runs the Server Components, keeping client state). Polling stops by
 * itself when the status changes. Simpler than WebSockets/SSE, and a run lasts under a minute.
 */
function useRefreshWhilePending(isPending: boolean) {
  const router = useRouter();
  useEffect(() => {
    if (!isPending) return;
    const interval = setInterval(() => router.refresh(), POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [isPending, router]);
}

/** Toast when a run this page was watching finishes. */
function useCompletionToast(status: AnalysisView["status"] | undefined) {
  const previous = useRef(status);
  useEffect(() => {
    if (previous.current === "PENDING" && status === "DONE") toast.success("Analysis ready.");
    if (previous.current === "PENDING" && status === "FAILED") toast.error("The analysis failed.");
    previous.current = status;
  }, [status]);
}

export function AnalysisSection({ applicationId, analysis, blocker }: AnalysisSectionProps) {
  const [isStarting, startTransition] = useTransition();
  const isRunning = analysis?.status === "PENDING";
  useRefreshWhilePending(isRunning);
  useCompletionToast(analysis?.status);

  function handleAnalyze() {
    startTransition(async () => {
      const result = await callAction(() => requestAnalysisAction({ applicationId }));
      if (!result.ok) toast.error(result.error.message);
    });
  }

  const buttonLabel =
    analysis?.status === "DONE"
      ? "Re-analyze"
      : analysis?.status === "FAILED"
        ? "Try again"
        : "Analyze with AI";

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Required skills, match score against your resume and a tailored cover letter.
        </p>
        <Button
          onClick={handleAnalyze}
          disabled={isStarting || isRunning || blocker !== null}
          className="shrink-0"
        >
          {isStarting || isRunning ? (
            <LoaderCircle className="animate-spin" aria-hidden />
          ) : analysis ? (
            <RotateCw aria-hidden />
          ) : (
            <Sparkles aria-hidden />
          )}
          {buttonLabel}
        </Button>
      </div>

      {blocker ? <BlockerMessage blocker={blocker} /> : null}

      {/* Polite live region: screen readers hear "Analyzing…" then the outcome. */}
      <div aria-live="polite">
        {analysis === null ? null : analysis.status === "PENDING" ? (
          <PendingState />
        ) : analysis.status === "FAILED" ? (
          <FormAlert message={analysis.errorMessage} />
        ) : (
          <AnalysisResult analysis={analysis} />
        )}
      </div>
    </div>
  );
}

function BlockerMessage({ blocker }: { blocker: AnalysisBlocker }) {
  const content = {
    NOT_CONFIGURED: "AI analysis is not configured on this server (missing ANTHROPIC_API_KEY).",
    NO_DESCRIPTION: "Paste the job posting into the job description (Edit) to enable the analysis.",
    NO_RESUME: (
      <>
        Add your resume on the{" "}
        <Link href="/dashboard/profile" className="font-medium underline underline-offset-4">
          Profile page
        </Link>{" "}
        to enable the analysis.
      </>
    ),
  }[blocker];

  return (
    <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">{content}</p>
  );
}

function PendingState() {
  return (
    <div className="flex items-center gap-3 rounded-lg border bg-muted/40 p-4" role="status">
      <LoaderCircle className="size-5 shrink-0 animate-spin text-muted-foreground" aria-hidden />
      <div className="space-y-0.5">
        <p className="text-sm font-medium">Analyzing the posting…</p>
        <p className="text-xs text-muted-foreground">
          This usually takes under a minute. You can leave this page, the result is saved.
        </p>
      </div>
    </div>
  );
}

type DoneAnalysis = Extract<AnalysisView, { status: "DONE" }>;

function AnalysisResult({ analysis }: { analysis: DoneAnalysis }) {
  const required = analysis.skills.filter((skill) => skill.required);
  const niceToHave = analysis.skills.filter((skill) => !skill.required);
  const matchedRequired = required.filter((skill) => skill.inResume).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
        <MatchGauge score={analysis.matchScore} />
        <div className="flex w-full flex-col gap-4">
          {required.length > 0 ? (
            <SkillGroup
              title={`Required skills · ${matchedRequired} of ${required.length} in your resume`}
              skills={required}
            />
          ) : null}
          {niceToHave.length > 0 ? <SkillGroup title="Nice to have" skills={niceToHave} /> : null}
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <InsightList title="Strengths" items={analysis.strengths} tone="positive" />
        <InsightList title="Gaps" items={analysis.gaps} tone="negative" />
      </div>

      <section aria-labelledby="cover-letter-heading" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h3 id="cover-letter-heading" className="font-medium">
            Cover letter
          </h3>
          <CopyButton text={analysis.coverLetter} label="Copy letter" />
        </div>
        <div className="max-h-96 overflow-y-auto rounded-lg border bg-muted/30 p-4 text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap">
          {analysis.coverLetter}
        </div>
      </section>

      <p className="text-xs text-muted-foreground">
        Generated{" "}
        <time dateTime={analysis.completedAt.toISOString()}>
          {formatDateTime(analysis.completedAt)}
        </time>{" "}
        by AI. Review it before sending: it can be wrong.
      </p>
    </div>
  );
}

function SkillGroup({ title, skills }: { title: string; skills: AnalysisSkill[] }) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium">{title}</h3>
      <ul className="flex flex-wrap gap-2">
        {skills.map((skill, index) => (
          <li
            // Index too: the model may list the same skill twice.
            key={`${index}-${skill.name}`}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
              skill.inResume
                ? "border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-dashed text-muted-foreground",
            )}
          >
            {skill.inResume ? (
              <CircleCheck className="size-3.5" aria-hidden />
            ) : (
              <CircleMinus className="size-3.5" aria-hidden />
            )}
            {skill.name}
            <span className="sr-only">{skill.inResume ? "(in your resume)" : "(missing)"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function InsightList({
  title,
  items,
  tone,
}: {
  title: string;
  items: string[];
  tone: "positive" | "negative";
}) {
  const Icon = tone === "positive" ? CircleCheck : CircleMinus;
  return (
    <section className="space-y-2">
      <h3 className="font-medium">{title}</h3>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">None identified.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item, index) => (
            <li key={`${index}-${item}`} className="flex gap-2 text-sm">
              <Icon
                className={cn(
                  "mt-0.5 size-4 shrink-0",
                  tone === "positive"
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-amber-600 dark:text-amber-400",
                )}
                aria-hidden
              />
              <span className="min-w-0 wrap-anywhere">{item}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
