import { unstable_rethrow } from "next/navigation";
import { fail, type Result } from "@/lib/result";

export const NETWORK_ERROR_MESSAGE =
  "Could not reach the server. Check your connection and try again.";

/**
 * Calls a server action from the browser and always resolves to a Result.
 *
 * Server actions catch their own errors and return a Result, but the call itself is a fetch:
 * offline, a deployment in progress or a server crash make the promise reject. Unhandled, that
 * rejection escapes the event handler (forms stay silent, an optimistic Kanban move is never
 * rolled back) or, inside startTransition, reaches the error boundary and replaces the page.
 * Next.js control-flow errors (redirect, notFound) are rethrown so navigation still works.
 */
export async function callAction<T>(action: () => Promise<Result<T>>): Promise<Result<T>> {
  try {
    return await action();
  } catch (error) {
    unstable_rethrow(error);
    return fail("INTERNAL_ERROR", NETWORK_ERROR_MESSAGE);
  }
}
