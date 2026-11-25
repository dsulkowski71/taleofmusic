import { z } from "zod";

export const MIN_PASSWORD_LENGTH = 10;

/** Hidden field bots tend to fill in; people never see it. Must stay empty. */
export const honeypot = z.string().max(0, "Leave this field empty.").optional().default("");

export const displayNameSchema = z
  .string()
  .trim()
  .min(2, "Use at least 2 characters.")
  .max(40, "Use at most 40 characters.")
  .regex(/^[\p{L}\p{N} ._'-]+$/u, "Use letters, numbers, spaces, dots, dashes or underscores.");

export const profileSchema = z.object({
  displayName: displayNameSchema,
  profilePublic: z.boolean(),
});

export const signUpSchema = z.object({
  displayName: displayNameSchema,
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Enter a valid email address."))
    .pipe(z.string().max(254)),
  password: z
    .string()
    .min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters.`)
    .max(200, "Use at most 200 characters."),
  website: honeypot,
});

export const signInSchema = z.object({
  email: z.string().trim().toLowerCase().max(254),
  password: z.string().min(1, "Enter your password.").max(200),
  website: honeypot,
});

export type SignUpValues = z.input<typeof signUpSchema>;
export type SignInValues = z.input<typeof signInSchema>;
