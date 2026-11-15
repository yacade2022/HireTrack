import "server-only";
import type { DbClient } from "./db-client";

export type NoteRecord = { id: string; content: string; createdAt: Date };

export function createNote(
  client: DbClient,
  data: { applicationId: string; content: string },
): Promise<NoteRecord> {
  return client.note.create({ data, select: { id: true, content: true, createdAt: true } });
}

/** Notes have no userId: ownership is checked through the parent application, in the same query. */
export async function deleteOwnedNote(
  client: DbClient,
  userId: string,
  noteId: string,
): Promise<{ applicationId: string } | null> {
  const note = await client.note.findFirst({
    where: { id: noteId, application: { userId } },
    select: { applicationId: true },
  });
  if (!note) return null;

  const { count } = await client.note.deleteMany({
    where: { id: noteId, application: { userId } },
  });
  return count === 1 ? note : null;
}

/** Caller must have verified that the application belongs to the user. */
export function findNotes(client: DbClient, applicationId: string): Promise<NoteRecord[]> {
  return client.note.findMany({
    where: { applicationId },
    select: { id: true, content: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });
}
