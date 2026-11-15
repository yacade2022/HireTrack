"use server";

import { ok, validationFailure, fail, type Result } from "@/lib/result";
import {
  applicationInputSchema,
  createNoteSchema,
  idSchema,
  moveApplicationSchema,
} from "@/schemas/application";
import { withUser } from "@/server/actions/action-utils";
import { revalidateDashboard } from "@/server/cache";
import {
  createApplicationForUser,
  deleteApplicationForUser,
  moveApplicationForUser,
  updateApplicationForUser,
} from "@/server/services/application-service";
import { addNote, deleteNote } from "@/server/services/note-service";

const INVALID_ID = fail("VALIDATION_ERROR", "Invalid id.");

// Arguments are typed `unknown` on purpose: whatever the TypeScript signature says, a server
// action can be called with any payload, so everything is validated at runtime.

export async function createApplicationAction(input: unknown): Promise<Result<{ id: string }>> {
  return withUser(async (userId) => {
    const parsed = applicationInputSchema.safeParse(input);
    if (!parsed.success) return validationFailure(parsed.error);

    const result = await createApplicationForUser(userId, parsed.data);
    if (result.ok) revalidateDashboard();
    return result;
  });
}

export async function updateApplicationAction(
  id: unknown,
  input: unknown,
): Promise<Result<{ id: string }>> {
  return withUser(async (userId) => {
    const parsedId = idSchema.safeParse(id);
    if (!parsedId.success) return INVALID_ID;
    const parsed = applicationInputSchema.safeParse(input);
    if (!parsed.success) return validationFailure(parsed.error);

    const result = await updateApplicationForUser(userId, parsedId.data, parsed.data);
    if (result.ok) revalidateDashboard();
    return result;
  });
}

export async function moveApplicationAction(input: unknown): Promise<Result> {
  return withUser(async (userId) => {
    const parsed = moveApplicationSchema.safeParse(input);
    if (!parsed.success) return validationFailure(parsed.error);

    const result = await moveApplicationForUser(userId, parsed.data);
    if (result.ok) revalidateDashboard();
    return result;
  });
}

export async function deleteApplicationAction(id: unknown): Promise<Result> {
  return withUser(async (userId) => {
    const parsedId = idSchema.safeParse(id);
    if (!parsedId.success) return INVALID_ID;

    const result = await deleteApplicationForUser(userId, parsedId.data);
    if (result.ok) revalidateDashboard();
    return result;
  });
}

export async function addNoteAction(input: unknown): Promise<Result> {
  return withUser(async (userId) => {
    const parsed = createNoteSchema.safeParse(input);
    if (!parsed.success) return validationFailure(parsed.error);

    const result = await addNote(userId, parsed.data);
    if (!result.ok) return result;
    revalidateDashboard();
    return ok();
  });
}

export async function deleteNoteAction(noteId: unknown): Promise<Result> {
  return withUser(async (userId) => {
    const parsedId = idSchema.safeParse(noteId);
    if (!parsedId.success) return INVALID_ID;

    const result = await deleteNote(userId, parsedId.data);
    if (!result.ok) return result;
    revalidateDashboard();
    return ok();
  });
}
