import { env } from "../../config/env.js";
import { LocalStorage } from "./local-storage.js";
import { S3Storage } from "./s3-storage.js";
import type { Storage } from "./storage.js";

export const storage: Storage =
  env.STORAGE_DRIVER === "s3" ? new S3Storage() : new LocalStorage();
