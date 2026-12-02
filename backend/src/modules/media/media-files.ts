import type { MediaFile } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { storage } from "./storage-instance.js";

type StoredMedia = Pick<MediaFile, "storageKey" | "thumbnailKey">;

export async function deleteStoredMedia(media: StoredMedia): Promise<void> {
  await storage.delete(media.storageKey).catch(() => undefined);
  if (media.thumbnailKey) {
    await storage.delete(media.thumbnailKey).catch(() => undefined);
  }
}

export async function discardUploadedMedia(
  ids: string[],
  ownerId: string
): Promise<void> {
  if (ids.length === 0) return;
  const media = await prisma.mediaFile.findMany({
    where: { id: { in: ids }, ownerId, messages: { none: {} }, attachmentLinks: { none: {} } },
    select: { id: true, storageKey: true, thumbnailKey: true }
  });
  for (const item of media) {
    await deleteStoredMedia(item);
    await prisma.mediaFile.delete({ where: { id: item.id } }).catch(() => undefined);
  }
}
