import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(16),
  JWT_REFRESH_SECRET: z.string().min(16),
  MEDIA_SIGNING_SECRET: z.string().min(16),
  CORS_ORIGIN: z.string().min(1).default("http://localhost:5173"),
  MEDIA_DIR: z.string().min(1).default("./media"),
  MAX_VOICE_BYTES: z.coerce.number().int().positive().default(15_000_000),
  MAX_VIDEO_NOTE_BYTES: z.coerce.number().int().positive().default(50_000_000),
  MAX_VOICE_SECONDS: z.coerce.number().int().positive().default(60),
  MAX_VIDEO_NOTE_SECONDS: z.coerce.number().int().positive().default(60),
  STUN_URL: z.string().min(1).default("stun:stun.l.google.com:19302"),
  TURN_URL: z.string().default(""),
  TURN_USERNAME: z.string().default(""),
  TURN_CREDENTIAL: z.string().default(""),
  TURN_REALM: z.string().default("localhost")
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const fields = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
  throw new Error(`Invalid environment variables: ${fields}`);
}

export const env = parsed.data;

export function corsOrigins(): string[] {
  return env.CORS_ORIGIN.split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}
