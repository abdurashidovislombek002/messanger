import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/tests/**/*.test.ts"],
    hookTimeout: 60_000,
    testTimeout: 30_000,
    fileParallelism: false,
    sequence: { concurrent: false },
    env: {
      NODE_ENV: "test",
      JWT_ACCESS_SECRET: "vitest-access-secret-long-enough",
      JWT_REFRESH_SECRET: "vitest-refresh-secret-long-enough",
      MEDIA_SIGNING_SECRET: "vitest-media-secret-long-enough",
      MEDIA_DIR: ".test-media",
      MAX_VOICE_BYTES: "4096",
      MAX_VIDEO_NOTE_BYTES: "8192",
      MAX_VOICE_SECONDS: "60",
      MAX_VIDEO_NOTE_SECONDS: "60"
    }
  }
});
