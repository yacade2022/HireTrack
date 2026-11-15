-- Follow-up reminder preferences (Phase 7).
ALTER TABLE "User" ADD COLUMN "remindersEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "followUpDays" INTEGER NOT NULL DEFAULT 7;
