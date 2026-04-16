import { z } from "zod";

export const registerSchema = z.object({
  fullName: z.string().trim().min(1, "Name is required").max(160),
  email: z.string().trim().email("Invalid email"),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  phone: z.string().trim().max(32).optional().nullable(),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Invalid email"),
  password: z.string().min(1, "Password is required").max(128),
});

export const setPasswordSchema = z.object({
  newPassword: z.string().min(8, "Password must be at least 8 characters").max(128),
  /** Required only when the account already has a password. */
  currentPassword: z.string().max(128).optional().nullable(),
});
