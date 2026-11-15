import "server-only";
import { ok, type Result } from "@/lib/result";
import type { ResumeInput } from "@/schemas/ai";
import { findResumeText, updateResumeText } from "@/server/repositories/user-repository";

export function getResume(userId: string): Promise<string | null> {
  return findResumeText(userId);
}

export async function saveResume(userId: string, input: ResumeInput): Promise<Result> {
  await updateResumeText(userId, input.resumeText);
  return ok();
}
