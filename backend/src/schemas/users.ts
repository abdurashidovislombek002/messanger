import { z } from "zod";

export const searchQuerySchema = z.object({ q: z.string().trim().min(1).max(50) }).strict();

export const usernameBodySchema = z
  .object({ username: z.string().trim().toLowerCase().min(3).max(30) })
  .strict();
