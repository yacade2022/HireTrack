import { noteBodySchema } from "@/schemas/application";
import { dataResponse, parseBody, parseId, route, unwrap } from "@/server/api/http";
import { toNoteDto } from "@/server/api/mappers";
import { revalidateDashboard } from "@/server/cache";
import { addNote, listNotes } from "@/server/services/note-service";

type Params = { id: string };

/** GET /api/v1/applications/{id}/notes: newest first. */
export const GET = route<Params>(async ({ userId, params }) => {
  const notes = unwrap(await listNotes(userId, parseId(params.id)));
  return dataResponse(notes.map(toNoteDto));
});

/** POST /api/v1/applications/{id}/notes */
export const POST = route<Params>(async ({ request, userId, params }) => {
  const applicationId = parseId(params.id);
  const { content } = await parseBody(request, noteBodySchema);
  const note = unwrap(await addNote(userId, { applicationId, content }));
  revalidateDashboard();

  return dataResponse(toNoteDto(note), { status: 201, location: `/api/v1/notes/${note.id}` });
});
