import "server-only";
import { revalidatePath } from "next/cache";

/**
 * Board, list and detail pages all live under /dashboard and share the same data.
 * Called after every write, whether it came from a server action or from the REST API,
 * so the UI never shows stale data.
 */
export function revalidateDashboard(): void {
  revalidatePath("/dashboard", "layout");
}
