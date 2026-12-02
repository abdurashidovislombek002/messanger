import { prisma } from "../../db/prisma.js";
import { deleteStoredMedia } from "./media-files.js";

const ORPHAN_AGE_MS = 60 * 60 * 1000;
const TOKEN_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const INTERVAL_MS = 6 * 60 * 60 * 1000;

export type MaintenanceResult = {
  orphanedMedia: number;
  expiredTokens: number;
};

export async function runMaintenance(now = new Date()): Promise<MaintenanceResult> {
  const orphanCutoff = new Date(now.getTime() - ORPHAN_AGE_MS);
  const tokenCutoff = new Date(now.getTime() - TOKEN_AGE_MS);

  const orphans = await prisma.mediaFile.findMany({
    where: {
      createdAt: { lt: orphanCutoff },
      messages: { none: {} },
      attachmentLinks: { none: {} }
    },
    select: { id: true, storageKey: true, thumbnailKey: true }
  });

  for (const orphan of orphans) {
    await deleteStoredMedia(orphan);
    await prisma.mediaFile.delete({ where: { id: orphan.id } }).catch(() => undefined);
  }

  const tokens = await prisma.refreshToken.deleteMany({
    where: {
      OR: [{ expiresAt: { lt: now } }, { revokedAt: { lt: tokenCutoff } }]
    }
  });

  return { orphanedMedia: orphans.length, expiredTokens: tokens.count };
}

let timer: NodeJS.Timeout | null = null;

export function startMaintenance(log: (message: string) => void): void {
  if (timer) return;
  const run = (): void => {
    void runMaintenance()
      .then((result) => {
        if (result.orphanedMedia > 0 || result.expiredTokens > 0) {
          log(
            `maintenance removed ${result.orphanedMedia} orphaned media and ${result.expiredTokens} expired tokens`
          );
        }
      })
      .catch((error: unknown) => {
        log(`maintenance failed: ${error instanceof Error ? error.message : "unknown error"}`);
      });
  };
  run();
  timer = setInterval(run, INTERVAL_MS);
  timer.unref();
}

export function stopMaintenance(): void {
  if (timer) clearInterval(timer);
  timer = null;
}
