import "server-only";
import { clientEnv } from "@/lib/env-client";
import { formatDate } from "@/lib/format";
import type { FollowUpDigest } from "@/server/services/reminder-service";

/*
 * The follow-up digest: one email per user per day listing every application that is waiting
 * too long, instead of one email per application. Built as a plain HTML string with inline
 * styles (what email clients support) and a text version; no templating dependency needed for
 * a single email. Every user-provided value goes through escapeHtml.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function appUrl(path: string): string {
  return new URL(path, clientEnv.NEXT_PUBLIC_APP_URL).toString();
}

function daysSince(iso: string, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / DAY_MS));
}

function ago(days: number): string {
  if (days === 0) return "today";
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

export function buildFollowUpDigest(digest: FollowUpDigest, now: Date = new Date()) {
  const count = digest.items.length;
  const first = digest.items[0];
  const subject =
    count === 1 && first
      ? `Time to follow up with ${first.companyName}`
      : `Time to follow up on ${count} applications`;
  // GitHub display names are free text: "  Jordan Lee", or only spaces, must not give "Hi ,".
  const firstName = digest.name?.trim().split(/\s+/)[0];
  const greeting = firstName ? `Hi ${firstName},` : "Hi,";
  const intro =
    count === 1
      ? "This application has had no answer for a while. A short, polite follow-up often gets things moving again."
      : "These applications have had no answer for a while. A short, polite follow-up often gets things moving again.";
  const settingsUrl = appUrl("/dashboard/settings");

  const rows = digest.items.map((item) => ({
    ...item,
    url: appUrl(`/dashboard/applications/${item.applicationId}`),
    applied: `Applied ${formatDate(new Date(item.appliedAt))} · ${ago(daysSince(item.appliedAt, now))}`,
  }));

  const text = [
    greeting,
    "",
    intro,
    "",
    ...rows.map((row) => `- ${row.jobTitle} at ${row.companyName}\n  ${row.applied}\n  ${row.url}`),
    "",
    `Change or turn off these reminders: ${settingsUrl}`,
    "",
    "HireTrack",
  ].join("\n");

  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:24px;background:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#171717;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px;border:1px solid #e5e5e5;">
    <tr><td style="padding:28px 28px 8px;">
      <p style="margin:0 0 4px;font-size:13px;color:#737373;">HireTrack · Follow-up reminder</p>
      <h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;">${escapeHtml(subject)}</h1>
      <p style="margin:0 0 8px;font-size:15px;line-height:1.5;">${escapeHtml(greeting)}</p>
      <p style="margin:0 0 16px;font-size:15px;line-height:1.5;">${escapeHtml(intro)}</p>
    </td></tr>
    ${rows
      .map(
        (row) => `<tr><td style="padding:0 28px 12px;">
      <a href="${escapeHtml(row.url)}" style="display:block;padding:14px 16px;border:1px solid #e5e5e5;border-radius:10px;text-decoration:none;color:#171717;">
        <span style="display:block;font-size:15px;font-weight:600;">${escapeHtml(row.jobTitle)}</span>
        <span style="display:block;font-size:14px;color:#404040;">${escapeHtml(row.companyName)}</span>
        <span style="display:block;margin-top:4px;font-size:13px;color:#737373;">${escapeHtml(row.applied)}</span>
      </a>
    </td></tr>`,
      )
      .join("\n    ")}
    <tr><td style="padding:12px 28px 28px;font-size:13px;line-height:1.5;color:#737373;">
      You receive this because follow-up reminders are on.
      <a href="${escapeHtml(settingsUrl)}" style="color:#404040;">Change or turn them off</a>.
    </td></tr>
  </table>
</body>
</html>`;

  return { subject, html, text };
}
