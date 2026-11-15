import "server-only";
import { NonRetriableError } from "inngest";
import { followUpDigestRequested, inngest } from "@/inngest/client";
import { buildFollowUpDigest } from "@/server/email/follow-up-digest";
import { EmailDeliveryError, sendEmail } from "@/server/email/mailer";
import {
  findFollowUpRecipients,
  loadFollowUpDigest,
  markFollowUpsSent,
} from "@/server/services/reminder-service";

/**
 * Daily at 08:00 UTC: find the users with due reminders and emit one event per user.
 * Fan-out keeps each user's email in its own run, with its own retries: one bounced address
 * or a Resend hiccup for one user never blocks or re-sends the others.
 */
export const scheduleFollowUpReminders = inngest.createFunction(
  {
    id: "schedule-follow-up-reminders",
    name: "Find users with follow-up reminders due",
    triggers: [{ cron: "TZ=UTC 0 8 * * *" }],
  },
  async ({ step }) => {
    const userIds = await step.run("find-recipients", () => findFollowUpRecipients(new Date()));
    if (userIds.length === 0) return { users: 0 };

    await step.sendEvent(
      "fan-out",
      userIds.map((userId) => followUpDigestRequested.create({ userId })),
    );
    return { users: userIds.length };
  },
);

/**
 * reminders/digest.requested → one digest email → reminders stamped as sent.
 *
 * Exactly-once in practice: step results are memoized, so if "mark-sent" fails and the run
 * is retried, "send-email" is replayed from its stored result instead of emailing again; and
 * the Resend idempotency key covers a crash in the middle of the send itself.
 */
export const sendFollowUpDigest = inngest.createFunction(
  {
    id: "send-follow-up-digest",
    name: "Email a follow-up reminder digest",
    triggers: [followUpDigestRequested],
    retries: 4,
    // One digest per user at a time (two cron runs cannot email the same reminders twice)…
    concurrency: { key: "event.data.userId", limit: 1 },
    // …and stay under Resend's default API rate limit (2 requests per second).
    throttle: { limit: 2, period: "1s" },
  },
  async ({ event, step }) => {
    const { userId } = event.data;

    // Re-read at run time: an application answered since the cron ran is no longer due.
    const digest = await step.run("load-digest", () => loadFollowUpDigest(userId, new Date()));
    if (!digest || digest.items.length === 0) return { skipped: "nothing due" };

    const reminderIds = digest.items.map((item) => item.reminderId);
    const email = await step.run("send-email", async () => {
      const { subject, html, text } = buildFollowUpDigest(digest);
      try {
        return await sendEmail({
          to: digest.to,
          subject,
          html,
          text,
          idempotencyKey: `follow-up-digest/${userId}/${[...reminderIds].sort().join(",")}`,
        });
      } catch (error) {
        if (error instanceof EmailDeliveryError && error.permanent) {
          throw new NonRetriableError(error.message, { cause: error });
        }
        throw error;
      }
    });

    const marked = await step.run("mark-sent", () => markFollowUpsSent(reminderIds, new Date()));
    return { emailId: email.id, reminders: marked };
  },
);
