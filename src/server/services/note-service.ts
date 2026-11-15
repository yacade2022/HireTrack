import "server-only";
import { db } from "@/lib/db";
import { fail, ok, type Result } from "@/lib/result";
import type { CreateNoteInput } from "@/schemas/application";
import { findOwnedApplication } from "@/server/repositories/application-repository";
import {
  createNote,
  deleteOwnedNote,
  findNotes,
  type NoteRecord,
} from "@/server/repositories/note-repository";

export async function addNote(userId: string, input: CreateNoteInput): Promise<Result<NoteRecord>> {
  const application = await findOwnedApplication(db, userId, input.applicationId);
  if (!application) return fail("NOT_FOUND", "Application not found.");
  return ok(await createNote(db, input));
}

export async function deleteNote(
  userId: string,
  noteId: string,
): Promise<Result<{ applicationId: string }>> {
  const deleted = await deleteOwnedNote(db, userId, noteId);
  return deleted ? ok(deleted) : fail("NOT_FOUND", "Note not found.");
}

export async function listNotes(
  userId: string,
  applicationId: string,
): Promise<Result<NoteRecord[]>> {
  const application = await findOwnedApplication(db, userId, applicationId);
  if (!application) return fail("NOT_FOUND", "Application not found.");
  return ok(await findNotes(db, applicationId));
}
