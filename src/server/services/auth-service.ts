import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { DEMO_EMAIL } from "@/lib/demo";
import { hashPassword, verifyPassword } from "@/lib/password";
import { fail, ok, type Result } from "@/lib/result";
import type { SignInInput, SignUpInput } from "@/schemas/auth";
import {
  createUser,
  findUserByEmail,
  findUserCredentialsByEmail,
  type PublicUser,
} from "@/server/repositories/user-repository";

const EMAIL_TAKEN_MESSAGE = "An account with this email already exists.";

function isUniqueConstraintError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export async function registerUser(input: SignUpInput): Promise<Result<PublicUser>> {
  // Fast path for a friendly field error. Not sufficient alone (two concurrent sign-ups can
  // both pass it), which is why the unique index violation is also handled below.
  if (await findUserByEmail(input.email)) {
    return fail("CONFLICT", EMAIL_TAKEN_MESSAGE, { email: [EMAIL_TAKEN_MESSAGE] });
  }

  try {
    const user = await createUser({
      name: input.name,
      email: input.email,
      passwordHash: await hashPassword(input.password),
    });
    return ok(user);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return fail("CONFLICT", EMAIL_TAKEN_MESSAGE, { email: [EMAIL_TAKEN_MESSAGE] });
    }
    throw error;
  }
}

/**
 * Returns the user when the email/password pair is valid, otherwise null.
 * Deliberately does not say which part was wrong (no account enumeration on sign-in),
 * and takes the same time whether or not the account exists (see verifyPassword).
 */
export async function verifyCredentials(input: SignInInput): Promise<PublicUser | null> {
  const user = await findUserCredentialsByEmail(input.email);
  const valid = await verifyPassword(input.password, user?.passwordHash ?? null);
  if (!user || !valid) return null;

  const { passwordHash: _passwordHash, ...publicUser } = user;
  return publicUser;
}

export function findDemoUser(): Promise<PublicUser | null> {
  return findUserByEmail(DEMO_EMAIL);
}
