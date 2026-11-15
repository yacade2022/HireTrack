import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/auth";
import { findUserById, type PublicUser } from "@/server/repositories/user-repository";

/**
 * The signed-in user, loaded from the database. cache() dedupes it within one request, so the
 * layout and the page can both call it for a single query. Checking the database (not only the
 * JWT) means a deleted account loses access immediately, even with a still-valid cookie.
 */
export const getCurrentUser = cache(async (): Promise<PublicUser | null> => {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return null;
  return findUserById(userId);
});

/** For pages and layouts: the current user, or a redirect to the sign-in page. */
export async function requireUser(): Promise<PublicUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  return user;
}
