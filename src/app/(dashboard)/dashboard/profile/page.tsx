import { ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/features/dashboard/page-header";
import { ResumeForm } from "@/components/features/profile/resume-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/server/auth/session";
import { AI_DAILY_LIMIT } from "@/server/rate-limit";
import { getResume } from "@/server/services/profile-service";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const user = await requireUser();
  const resume = await getResume(user.id);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Profile" description="Your resume, used for AI match analysis." />

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Resume</h2>
          </CardTitle>
          <CardDescription>
            On any application with a job description, &ldquo;Analyze with AI&rdquo; compares this
            text with the posting: required skills, match score, strengths, gaps and a tailored
            cover letter. Up to {AI_DAILY_LIMIT} analyses per 24 hours.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ResumeForm initialResume={resume} />
          <p className="flex items-start gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="mt-px size-4 shrink-0" aria-hidden />
            Your resume is only sent to the AI provider when you run an analysis. Remove contact
            details you do not want to share; they are not needed for the analysis.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
