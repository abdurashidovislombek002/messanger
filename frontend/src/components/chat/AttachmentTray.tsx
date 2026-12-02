import { FileText, Loader2, RotateCcw, X } from "lucide-react";
import type { PendingAttachment } from "../../hooks/useAttachmentUploads";
import { cn, formatBytes } from "../../lib/utils";

export interface AttachmentTrayProps {
  items: PendingAttachment[];
  error: string | null;
  onRemove: (id: string) => void;
  onRetry: (id: string) => void;
  onDismissError: () => void;
}

export function AttachmentTray({
  items,
  error,
  onRemove,
  onRetry,
  onDismissError
}: AttachmentTrayProps) {
  if (items.length === 0 && !error) return null;

  return (
    <div className="mx-auto w-full max-w-3xl">
      {error ? (
        <div className="mb-2 flex items-center justify-between gap-3 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-600 dark:bg-rose-500/10 dark:text-rose-300">
          <span>{error}</span>
          <button type="button" onClick={onDismissError} aria-label="Dismiss attachment error">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {items.length > 0 ? (
        <div className="mb-2 flex flex-wrap gap-2">
          {items.map((item) => (
            <div
              key={item.id}
              className={cn(
                "relative flex w-40 items-center gap-2 rounded-xl border bg-white p-1.5 shadow-sm dark:bg-[#1c2734]",
                item.status === "error"
                  ? "border-rose-300 dark:border-rose-500/40"
                  : "border-slate-200 dark:border-white/10"
              )}
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 text-slate-500 dark:bg-black/20 dark:text-slate-300">
                {item.previewUrl ? (
                  <img src={item.previewUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <FileText className="h-4 w-4" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11px] font-medium text-slate-700 dark:text-slate-200">
                  {item.file.name || "File"}
                </p>
                <p className="text-[10px] text-slate-400">
                  {item.status === "uploading"
                    ? `${item.progress}%`
                    : item.status === "error"
                      ? item.error
                      : formatBytes(item.file.size)}
                </p>
                {item.status === "uploading" ? (
                  <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                    <div
                      className="h-full rounded-full bg-brand-500 transition-[width]"
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>
                ) : null}
              </div>
              {item.status === "error" ? (
                <button
                  type="button"
                  onClick={() => onRetry(item.id)}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-brand-600 dark:hover:bg-white/10"
                  aria-label={`Retry ${item.file.name}`}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              ) : item.status === "uploading" ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-brand-500" />
              ) : null}
              <button
                type="button"
                onClick={() => onRemove(item.id)}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-rose-500 dark:hover:bg-white/10"
                aria-label={`Remove ${item.file.name}`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
