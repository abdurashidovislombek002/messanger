import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(16),
  JWT_REFRESH_SECRET: z.string().min(16),
  MEDIA_SIGNING_SECRET: z.string().min(16),
  PUBLIC_BASE_URL: z.string().url().default("http://localhost:3000"),
  CORS_ORIGIN: z.string().min(1).default("http://localhost:5173"),
  MEDIA_URL_TTL_SECONDS: z.coerce.number().int().min(60).default(86_400),
  STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  MEDIA_DIR: z.string().min(1).default("./media"),
  S3_ENDPOINT: z.string().url().optional(),
  S3_REGION: z.string().min(1).default("auto"),
  S3_BUCKET: z.string().min(1).optional(),
  S3_ACCESS_KEY_ID: z.string().min(1).optional(),
  S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  S3_FORCE_PATH_STYLE: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
  MAX_VOICE_BYTES: z.coerce.number().int().positive().default(15_000_000),
  MAX_VIDEO_NOTE_BYTES: z.coerce.number().int().positive().default(50_000_000),
  MAX_IMAGE_BYTES: z.coerce.number().int().positive().default(10_000_000),
  MAX_VIDEO_BYTES: z.coerce.number().int().positive().default(100_000_000),
  MAX_FILE_BYTES: z.coerce.number().int().positive().default(25_000_000),
  MAX_ATTACHMENTS: z.coerce.number().int().min(1).max(10).default(10),
  MAX_VOICE_SECONDS: z.coerce.number().int().positive().default(60),
  MAX_VIDEO_NOTE_SECONDS: z.coerce.number().int().positive().default(60),
  STUN_URL: z.string().min(1).default("stun:stun.l.google.com:19302"),
  TURN_URL: z.string().default(""),
  TURN_USERNAME: z.string().default(""),
  TURN_CREDENTIAL: z.string().default(""),
  TURN_REALM: z.string().default("localhost")
});

const parsed = envSchema.safeParse({
  ...process.env,
  PUBLIC_BASE_URL: process.env.PUBLIC_BASE_URL ?? `http://localhost:${process.env.PORT ?? 3000}`
});

if (!parsed.success) {
  const fields = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
  throw new Error(`Invalid environment variables: ${fields}`);
}

if (parsed.data.STORAGE_DRIVER === "s3") {
  const missing = ["S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"].filter(
    (key) => !parsed.data[key as keyof typeof parsed.data]
  );
  if (missing.length > 0) {
    throw new Error(`Missing S3 environment variables: ${missing.join(", ")}`);
  }
}

export const env = parsed.data;
export const publicBaseUrl = env.PUBLIC_BASE_URL.replace(/\/+$/, "");

export function corsOrigins(): string[] {
  return env.CORS_ORIGIN.split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}
