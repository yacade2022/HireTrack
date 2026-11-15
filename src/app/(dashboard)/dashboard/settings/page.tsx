import { BellOff, Info } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/features/dashboard/page-header";
import { ReminderSettingsForm } from "@/components/features/settings/reminder-settings-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate } from "@/lib/format";
import { requireUser } from "@/server/auth/session";
import { isEmailConfigured } from "@/server/email/mailer";
import {
  canReceiveReminders,
  getReminderSettings,
  listUpcomingFollowUps,
} from "@/server/services/reminder-service";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  const [settings, upcoming] = await Promise.all([
    getReminderSettings(user.id),
    listUpcomingFollowUps(user.id),
  ]);
  const now = new Date();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" description="Reminders and account preferences." />

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Follow-up reminders</h2>
          </CardTitle>
          <CardDescription>
            When an application stays in &ldquo;Applied&rdquo; with no answer, HireTrack emails{" "}
            <span className="font-medium text-foreground">{user.email}</span> so you can follow up
            before the lead goes cold. Moving it to any other stage cancels its reminder.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {!canReceiveReminders(user.email) ? (
            <Alert>
              <Info aria-hidden />
              <AlertDescription>
                This is the shared demo account: reminders are scheduled and listed below, but no
                email is ever sent.
              </AlertDescription>
            </Alert>
          ) : !isEmailConfigured() ? (
            <Alert>
              <Info aria-hidden />
              <AlertDescription>
                Email delivery is not configured on this server (RESEND_API_KEY). In development,
                reminder emails are printed to the server console.
              </AlertDescription>
            </Alert>
          ) : null}
          <ReminderSettingsForm initial={settings} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Upcoming follow-ups</h2>
          </CardTitle>
          <CardDescription>
            The next reminders, earliest first. Overdue ones go out with the next daily email (08:00
            UTC).
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!settings.remindersEnabled ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <BellOff className="size-4" aria-hidden />
              Reminders are turned off.
            </p>
          ) : upcoming.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nothing scheduled. Applications you mark as &ldquo;Applied&rdquo; will appear here.
            </p>
          ) : (
            <ul className="divide-y">
              {upcoming.map(({ id, dueAt, application }) => (
                <li
                  key={id}
                  className="flex flex-wrap items-baseline justify-between gap-x-4 py-2.5"
                >
                  <Link
                    href={`/dashboard/applications/${application.id}`}
                    className="min-w-0 text-sm font-medium wrap-anywhere underline-offset-4 hover:underline"
                  >
                    {application.jobTitle}
                    <span className="font-normal text-muted-foreground">
                      {" "}
                      · {application.company.name}
                    </span>
                  </Link>
                  <span className="text-sm text-muted-foreground tabular-nums">
                    {dueAt <= now ? "Overdue, in the next email" : formatDate(dueAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
