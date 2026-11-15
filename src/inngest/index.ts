import "server-only";
import { analyzeApplication } from "./functions/analyze-application";
import { scheduleFollowUpReminders, sendFollowUpDigest } from "./functions/follow-up-reminders";

/** Every function served by /api/inngest. A function missing here never runs. */
export const functions = [analyzeApplication, scheduleFollowUpReminders, sendFollowUpDigest];
