import { z } from "zod";

export const textMessageSchema = z
  .object({
    conversationId: z.string().cuid(),
    text: z.string().trim().min(1).max(5000),
    clientId: z.string().trim().min(1).max(100).optional()
  })
  .strict();

export const messageIdParamSchema = z.object({ id: z.string().cuid() }).strict();

export const listMessagesQuerySchema = z
  .object({
    cursor: z.string().cuid().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(30)
  })
  .strict();

export const uploadFieldsSchema = z
  .object({
    conversationId: z.string().cuid(),
    duration: z.coerce.number(),
    waveform: z.string().optional(),
    clientId: z.string().trim().min(1).max(100).optional()
  })
  .strict();

export const attachmentUploadQuerySchema = z
  .object({
    conversationId: z.string().cuid()
  })
  .strict();

export const attachmentMessageSchema = z
  .object({
    conversationId: z.string().cuid(),
    mediaIds: z.array(z.string().cuid()).min(1).max(10),
    caption: z.string().trim().max(2000).optional(),
    clientId: z.string().trim().min(1).max(100).optional()
  })
  .strict();
