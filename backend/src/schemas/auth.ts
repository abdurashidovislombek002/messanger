import { z } from "zod";

export const registerSchema = z
  .object({
    username: z
      .string()
      .trim()
      .toLowerCase()
      .min(3)
      .max(30)
      .regex(/^[a-z0-9_]+$/, "Only letters, numbers and underscores are allowed"),
    email: z.string().trim().toLowerCase().email().max(254),
    password: z.string().min(8).max(128),
    displayName: z.string().trim().min(1).max(80).optional()
  })
  .strict();

export const loginSchema = z
  .object({
    emailOrUsername: z.string().trim().min(1).max(254),
    password: z.string().min(1).max(128)
  })
  .strict();

export const refreshSchema = z.object({ refreshToken: z.string().min(10) }).strict();
