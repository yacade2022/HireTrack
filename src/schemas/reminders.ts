import { z } from "zod";

/** Choices offered in Settings; the schema accepts any value in the same bounds (API-ready). */
export const FOLLOW_UP_DAY_OPTIONS = [3, 5, 7, 10, 14, 21] as const;
export const FOLLOW_UP_DAYS_MIN = 1;
export const FOLLOW_UP_DAYS_MAX = 30;

export const reminderSettingsSchema = z.object({
  remindersEnabled: z.boolean(),
  // coerce: the <select> submits strings.
  followUpDays: z.coerce
    .number<string | number>()
    .int()
    .min(FOLLOW_UP_DAYS_MIN, `At least ${FOLLOW_UP_DAYS_MIN} day.`)
    .max(FOLLOW_UP_DAYS_MAX, `At most ${FOLLOW_UP_DAYS_MAX} days.`),
});
export type ReminderSettings = z.output<typeof reminderSettingsSchema>;
export type ReminderSettingsFormValues = z.input<typeof reminderSettingsSchema>;
