import { noContent, parseId, route, unwrap } from "@/server/api/http";
import { revalidateDashboard } from "@/server/cache";
import { deleteNote } from "@/server/services/note-service";

/** DELETE /api/v1/notes/{id} */
export const DELETE = route<{ id: string }>(async ({ userId, params }) => {
  unwrap(await deleteNote(userId, parseId(params.id)));
  revalidateDashboard();
  return noContent();
});
