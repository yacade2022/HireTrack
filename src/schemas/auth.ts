import { z } from "zod";

/** Normalised so "Alex@Mail.com " and "alex@mail.com" are the same account. */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Enter a valid email address."));

// bcrypt silently ignores everything after 72 bytes, so longer passwords are rejected
// rather than truncated. Bytes, not characters: "é" is 2 bytes in UTF-8.
const BCRYPT_MAX_BYTES = 72;
const utf8Length = (value: string): number => new TextEncoder().encode(value).length;

export const newPasswordSchema = z
  .string()
  .min(8, "Use at least 8 characters.")
  .refine((value) => utf8Length(value) <= BCRYPT_MAX_BYTES, "Use at most 72 characters.");

export const signInSchema = z.object({
  email: emailSchema,
  // No strength rules on sign-in (old passwords must keep working), only an upper bound
  // so nobody can make the server hash megabytes of input.
  password: z.string().min(1, "Enter your password.").max(256, "Password is too long."),
});
export type SignInInput = z.infer<typeof signInSchema>;

export const signUpSchema = z
  .object({
    name: z.string().trim().min(1, "Enter your name.").max(80, "Use at most 80 characters."),
    email: emailSchema,
    password: newPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });
export type SignUpInput = z.infer<typeof signUpSchema>;
