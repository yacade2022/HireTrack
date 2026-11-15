import bcrypt from "bcryptjs";

/**
 * Cost 12 ≈ 250 ms per hash on a modern CPU: negligible for one sign-in, prohibitive for
 * an attacker brute-forcing a leaked hash. bcryptjs (pure JS) avoids native builds on Vercel.
 */
const BCRYPT_COST = 12;

/**
 * Valid hash of a throwaway value. Comparing against it when the email is unknown makes
 * "no such user" take as long as "wrong password", so response times don't reveal
 * which emails have an account.
 */
const TIMING_DUMMY_HASH = "$2b$12$g6lR3olYMX5vKXtKwPXLOesSJx2u..7ZYGHNtFALVZKM6mi.Emvm6";

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_COST);
}

export async function verifyPassword(password: string, hash: string | null): Promise<boolean> {
  if (hash === null) {
    await bcrypt.compare(password, TIMING_DUMMY_HASH);
    return false;
  }
  return bcrypt.compare(password, hash);
}
