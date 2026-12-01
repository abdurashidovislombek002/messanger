import type { FastifyInstance } from "fastify";
import { ZodError } from "zod";
import { HttpError } from "../utils/http-error.js";

export async function errorPlugin(app: FastifyInstance): Promise<void> {
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof HttpError) {
      return reply.status(error.statusCode).send({
        error: { code: error.code, message: error.message, details: error.details }
      });
    }

    if (error instanceof ZodError) {
      return reply.status(400).send({
        error: { code: "VALIDATION_ERROR", message: "Validation failed", details: error.issues }
      });
    }

    const err = error as { statusCode?: number; code?: string; message?: string };
    const status =
      typeof err.statusCode === "number" && err.statusCode >= 400 && err.statusCode < 500
        ? err.statusCode
        : 500;
    if (status === 500) request.log.error(error);

    return reply.status(status).send({
      error: {
        code: status === 500 ? "INTERNAL_ERROR" : (err.code ?? "HTTP_ERROR"),
        message: status === 500 ? "Internal server error" : (err.message ?? "Request failed")
      }
    });
  });

  app.setNotFoundHandler((_request, reply) =>
    reply.status(404).send({ error: { code: "NOT_FOUND", message: "Route not found" } })
  );
}
