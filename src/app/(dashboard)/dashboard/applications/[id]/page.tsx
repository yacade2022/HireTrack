import { ArrowLeft, ExternalLink, Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, type ReactNode } from "react";
import { AnalysisSection, type AnalysisBlocker } from "@/components/features/ai/analysis-section";
import { ApplicationFormDialog } from "@/components/features/applications/application-form-dialog";
import { DeleteApplicationButton } from "@/components/features/applications/delete-application-button";
import { toFormValues } from "@/components/features/applications/form-values";
import { NotesSection } from "@/components/features/applications/notes-section";
import { StatusBadge } from "@/components/features/applications/status-badge";
import { StatusTimeline } from "@/components/features/applications/status-timeline";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ApplicationStatus } from "@/generated/prisma/enums";
import { REMOTE_LABELS } from "@/lib/application-meta";
import { formatDate, formatSalaryRange } from "@/lib/format";
import { idSchema } from "@/schemas/application";
import { isAiConfigured } from "@/server/ai/job-analysis";
import { requireUser } from "@/server/auth/session";
import { getLatestAnalysis } from "@/server/services/ai-analysis-service";
import { getApplicationDetail } from "@/server/services/application-service";
import { listCompanyOptions } from "@/server/services/company-service";
import { getResume } from "@/server/services/profile-service";
import { getApplicationFollowUp, getReminderSettings } from "@/server/services/reminder-service";

type DetailPageProps = { params: Promise<{ id: string }> };

/**
 * Shared by generateMetadata and the page (one query per request). An invalid id, a missing
 * row and someone else's row all give the same 404, so ids cannot be probed.
 */
const loadApplication = cache(async (id: string) => {
  const user = await requireUser();
  if (!idSchema.safeParse(id).success) notFound();
  const result = await getApplicationDetail(user.id, id);
  if (!result.ok) notFound();
  return { user, application: result.data };
});

export async function generateMetadata({ params }: DetailPageProps): Promise<Metadata> {
  const { application } = await loadApplication((await params).id);
  return { title: `${application.jobTitle} · ${application.company.name}` };
}

export default async function ApplicationDetailPage({ params }: DetailPageProps) {
  const { user, application } = await loadApplication((await params).id);
  const [companies, analysis, resume, followUp, reminderSettings] = await Promise.all([
    listCompanyOptions(user.id),
    getLatestAnalysis(user.id, application.id),
    getResume(user.id),
    getApplicationFollowUp(user.id, application.id),
    getReminderSettings(user.id),
  ]);
  const blocker = analysisBlocker(application.jobDescription, resume);
  const salary = formatSalaryRange(
    application.salaryMin,
    application.salaryMax,
    application.currency,
  );

  return (
    <div className="flex flex-col gap-6">
      <Button variant="ghost" size="sm" className="self-start" asChild>
        <Link href="/dashboard">
          <ArrowLeft aria-hidden />
          Back to board
        </Link>
      </Button>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">
            {application.jobTitle}
          </h1>
          <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
            <span className="wrap-anywhere">{application.company.name}</span>
            <StatusBadge status={application.status} />
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <ApplicationFormDialog
            applicationId={application.id}
            initialValues={toFormValues(application)}
            companyNames={companies.map((company) => company.name)}
            trigger={
              <Button variant="outline">
                <Pencil aria-hidden />
                Edit
              </Button>
            }
          />
          <DeleteApplicationButton
            applicationId={application.id}
            jobTitle={application.jobTitle}
            redirectTo="/dashboard"
          />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>Details</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-4 sm:grid-cols-2">
                <Detail label="Work mode">{REMOTE_LABELS[application.remote]}</Detail>
                <Detail label="Location">{application.location ?? "—"}</Detail>
                <Detail label="Salary">{salary ?? "—"}</Detail>
                <Detail label="Applied on">
                  {application.appliedAt ? formatDate(application.appliedAt) : "Not yet"}
                </Detail>
                <Detail label="Added">{formatDate(application.createdAt)}</Detail>
                <Detail label="Follow-up reminder">
                  {followUpLabel(application.status, followUp, reminderSettings.remindersEnabled)}
                </Detail>
                <Detail label="Job posting">
                  {application.jobUrl ? (
                    <a
                      href={application.jobUrl}
                      target="_blank"
                      // noopener: the posting site cannot control this tab; noreferrer: no Referer leak.
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
                    >
                      Open posting
                      <ExternalLink className="size-3.5" aria-hidden />
                      <span className="sr-only">(opens in a new tab)</span>
                    </a>
                  ) : (
                    "—"
                  )}
                </Detail>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                <h2>AI analysis</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <AnalysisSection
                applicationId={application.id}
                analysis={analysis.ok ? analysis.data : null}
                blocker={blocker}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                <h2>Job description</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {application.jobDescription ? (
                <p className="text-sm wrap-anywhere whitespace-pre-wrap">
                  {application.jobDescription}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No description yet. Paste the job posting via Edit to enable the AI analysis.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                <h2>Notes</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <NotesSection applicationId={application.id} notes={application.notes} />
            </CardContent>
          </Card>
        </div>

        <Card className="self-start">
          <CardHeader>
            <CardTitle>
              <h2>Timeline</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <StatusTimeline history={application.statusHistory} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function analysisBlocker(
  jobDescription: string | null,
  resume: string | null,
): AnalysisBlocker | null {
  if (!isAiConfigured()) return "NOT_CONFIGURED";
  if (!jobDescription) return "NO_DESCRIPTION";
  if (!resume) return "NO_RESUME";
  return null;
}

/** What happens next for this application's reminder, in words. */
function followUpLabel(
  status: ApplicationStatus,
  reminder: { dueAt: Date; sentAt: Date | null } | null,
  enabled: boolean,
): ReactNode {
  if (reminder?.sentAt) return `Sent on ${formatDate(reminder.sentAt)}`;
  if (status !== "APPLIED" || !reminder) return "—";
  if (!enabled) {
    return (
      <Link href="/dashboard/settings" className="underline-offset-4 hover:underline">
        Reminders are off
      </Link>
    );
  }
  return reminder.dueAt <= new Date()
    ? "Due, in the next daily email"
    : `Scheduled for ${formatDate(reminder.dueAt)}`;
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</dt>
      <dd className="text-sm wrap-anywhere">{children}</dd>
    </div>
  );
}
