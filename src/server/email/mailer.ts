import "server-only";
import { Resend } from "resend";
import { env } from "@/lib/env";

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
  /**
   * Same key → Resend sends the email once, even if the request is retried (24 h window).
   * Guards against a timeout after Resend accepted the email but before we got the answer.
   */
  idempotencyKey: string;
};

/** `permanent`: retrying cannot help (bad address, unverified domain, missing config). */
export class EmailDeliveryError extends Error {
  constructor(
    message: string,
    readonly permanent: boolean,
  ) {
    super(message);
    this.name = "EmailDeliveryError";
  }
}

export function isEmailConfigured(): boolean {
  return Boolean(env.RESEND_API_KEY && env.EMAIL_FROM);
}

let client: Resend | undefined;

/**
 * Sends through Resend when configured. In development without a key, the email is printed
 * to the server console instead, so the whole reminder flow can be tried with no account.
 * In production a missing key is an error: silently "sending" to the console would mark
 * reminders as sent although nobody received them.
 */
export async function sendEmail(message: EmailMessage): Promise<{ id: string }> {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    if (env.NODE_ENV === "production") {
      throw new EmailDeliveryError("RESEND_API_KEY and EMAIL_FROM must be set.", true);
    }
    console.warn(
      `\n📧 [dev email, not sent] to: ${message.to}\nsubject: ${message.subject}\n\n${message.text}\n`,
    );
    return { id: `dev-${message.idempotencyKey}` };
  }

  client ??= new Resend(env.RESEND_API_KEY);
  const { data, error } = await client.emails.send(
    {
      from: env.EMAIL_FROM,
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
    },
    { idempotencyKey: message.idempotencyKey },
  );

  if (error) {
    // 429 and 5xx are worth retrying; other 4xx (validation, unverified domain) are not.
    const status = error.statusCode ?? 500;
    const transient = status === 429 || status >= 500;
    throw new EmailDeliveryError(`Resend error ${status}: ${error.message}`, !transient);
  }
  return { id: data.id };
}
