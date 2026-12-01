import { z } from "zod";
import { HttpError } from "./http-error.js";

export function parseOrThrow<T extends z.ZodTypeAny>(
  schema: T,
  value: unknown,
  statusCode = 400
): z.infer<T> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new HttpError(
      statusCode,
      "Validation failed",
      "VALIDATION_ERROR",
      result.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message
      }))
    );
  }
  return result.data;
}
