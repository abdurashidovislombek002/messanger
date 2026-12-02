import { useState } from "react";
import { Download, FileText } from "lucide-react";
import { cn, formatBytes, resolveMediaUrl } from "../../lib/utils";
import type { MessageMediaDto } from "../../types/api";
import { Modal } from "../ui/Modal";

export interface AttachmentListProps {
  attachments: MessageMediaDto[];
  own?: boolean;
}

function imageGridClass(count: number): string {
  if (count === 1) return "grid-cols-1";
  if (count === 2) return "grid-cols-2";
  return "grid-cols-2 sm:grid-cols-3";
}

export function AttachmentList({ attachments, own = false }: AttachmentListProps) {
  const [preview, setPreview] = useState<MessageMediaDto | null>(null);
  const images = attachments.filter((attachment) => attachment.kind === "IMAGE");
  const videos = attachments.filter((attachment) => attachment.kind === "VIDEO");
  const files = attachments.filter((attachment) => attachment.kind === "FILE");

  return (
    <div className="flex min-w-[180px] max-w-full flex-col gap-1.5">
      {images.length > 0 ? (
        <div
          className={cn(
            "grid max-w-sm gap-1 overflow-hidden rounded-xl",
            imageGridClass(images.length)
          )}
        >
          {images.map((image) => (
            <button
              key={image.id}
              type="button"
              onClick={() => setPreview(image)}
              className={cn(
                "group relative block overflow-hidden bg-slate-200 dark:bg-black/30",
                images.length === 1 ? "aspect-[4/3]" : "aspect-square"
              )}
              aria-label={`Open ${image.originalFilename ?? "photo"}`}
            >
              <img
                src={resolveMediaUrl(image.thumbnailUrl ?? image.url)}
                alt={image.originalFilename ?? "Photo"}
                loading="lazy"
                className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.02]"
                onError={(event) => {
                  const fallback = resolveMediaUrl(image.url);
                  if (event.currentTarget.src !== fallback) event.currentTarget.src = fallback;
                }}
              />
            </button>
          ))}
        </div>
      ) : null}

      {videos.map((video) => (
        <video
          key={video.id}
          src={resolveMediaUrl(video.url)}
          poster={video.thumbnailUrl ? resolveMediaUrl(video.thumbnailUrl) : undefined}
          controls
          playsInline
          preload="metadata"
          className="max-h-[320px] w-full max-w-sm rounded-xl bg-black"
        />
      ))}

      {files.length > 0 ? (
        <div className="flex max-w-sm flex-col gap-1">
          {files.map((file) => (
            <a
              key={file.id}
              href={resolveMediaUrl(file.url)}
              target="_blank"
              rel="noreferrer"
              className={cn(
                "flex min-w-0 items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition",
                own
                  ? "bg-white/15 text-white hover:bg-white/25"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-white/10 dark:text-slate-100 dark:hover:bg-white/15"
              )}
            >
              <span
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                  own
                    ? "bg-white/20"
                    : "bg-white text-brand-500 dark:bg-black/20 dark:text-brand-300"
                )}
              >
                <FileText className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-medium">
                  {file.originalFilename ?? "File"}
                </span>
                <span className={cn("block text-[10px]", own ? "text-white/70" : "text-slate-400")}>
                  {formatBytes(file.size)}
                </span>
              </span>
              <Download className="h-4 w-4 shrink-0 opacity-70" />
            </a>
          ))}
        </div>
      ) : null}

      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title={preview?.originalFilename ?? "Photo"}
        className="sm:max-w-3xl"
      >
        {preview ? (
          <div className="flex flex-col items-center gap-3">
            <img
              src={resolveMediaUrl(preview.url)}
              alt={preview.originalFilename ?? "Photo"}
              className="max-h-[75vh] w-auto max-w-full rounded-xl object-contain"
            />
            <a
              href={resolveMediaUrl(preview.url)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 hover:text-brand-700 dark:text-brand-300"
            >
              <Download className="h-4 w-4" />
              Open original
            </a>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
