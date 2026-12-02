-- AlterEnum
ALTER TYPE "MessageType" ADD VALUE 'IMAGE';
ALTER TYPE "MessageType" ADD VALUE 'VIDEO';
ALTER TYPE "MessageType" ADD VALUE 'FILE';

-- AlterEnum
ALTER TYPE "MediaKind" ADD VALUE 'IMAGE';
ALTER TYPE "MediaKind" ADD VALUE 'VIDEO';
ALTER TYPE "MediaKind" ADD VALUE 'FILE';

-- AlterTable
ALTER TABLE "MediaFile"
  ALTER COLUMN "duration" DROP NOT NULL,
  ADD COLUMN "originalFilename" TEXT,
  ADD COLUMN "width" INTEGER,
  ADD COLUMN "height" INTEGER,
  ADD COLUMN "thumbnailKey" TEXT,
  ADD COLUMN "thumbnailMimeType" TEXT;

-- CreateTable
CREATE TABLE "MessageAttachment" (
    "id" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "mediaFileId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MessageAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MessageAttachment_messageId_mediaFileId_key" ON "MessageAttachment"("messageId", "mediaFileId");

-- CreateIndex
CREATE INDEX "MessageAttachment_mediaFileId_idx" ON "MessageAttachment"("mediaFileId");

-- AddForeignKey
ALTER TABLE "MessageAttachment" ADD CONSTRAINT "MessageAttachment_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "Message"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageAttachment" ADD CONSTRAINT "MessageAttachment_mediaFileId_fkey" FOREIGN KEY ("mediaFileId") REFERENCES "MediaFile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
