import "server-only";
import { unstable_rethrow } from "next/navigation";
import { logger } from "@/lib/logger";
import { fail, type Result } from "@/lib/result";
import { getCurrentUser } from "@/server/auth/session";

/**
 * Wraps the body of a server action:
 * 1. authentication: server actions are public HTTP endpoints, the UI hiding a button is not a guard;
 * 2. unexpected errors are logged and turned into a generic typed error, so the client never
 *    receives internals (stack traces, SQL) and always gets the same Result shape.
 * Ownership is enforced one level down, by services/repositories scoping every query by userId.
 */
export async function withUser<T>(
  handler: (userId: string) => Promise<Result<T>>,
): Promise<Result<T>> {
  const user = await getCurrentUser();
  if (!user) return fail("UNAUTHORIZED", "Your session has expired. Please sign in again.");

  try {
    return await handler(user.id);
  } catch (error) {
    unstable_rethrow(error); // let Next.js redirects / notFound() through
    logger.error("Server action failed", { userId: user.id, err: error });
    return fail("INTERNAL_ERROR", "Something went wrong. Please try again.");
  }
}
