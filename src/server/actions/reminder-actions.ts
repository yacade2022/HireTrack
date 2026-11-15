"use server";

import { validationFailure, type Result } from "@/lib/result";
import { reminderSettingsSchema } from "@/schemas/reminders";
import { withUser } from "@/server/actions/action-utils";
import { revalidateDashboard } from "@/server/cache";
import { saveReminderSettings } from "@/server/services/reminder-service";

export async function saveReminderSettingsAction(input: unknown): Promise<Result> {
  return withUser(async (userId) => {
    const parsed = reminderSettingsSchema.safeParse(input);
    if (!parsed.success) return validationFailure(parsed.error);

    const result = await saveReminderSettings(userId, parsed.data);
    // Due dates shown on application pages and in Settings move with the delay.
    if (result.ok) revalidateDashboard();
    return result;
  });
}
