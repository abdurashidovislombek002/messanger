import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Loader2, Mic, Paperclip, Send, Smile, Video } from "lucide-react";
import { useAttachmentUploads } from "../../hooks/useAttachmentUploads";
import { useTyping } from "../../hooks/useTyping";
import type { AttachmentSendInput, MediaSendInput } from "../../hooks/useMessages";
import { clientId, cn } from "../../lib/utils";
import { Button } from "../ui/Button";
import { AttachmentTray } from "./AttachmentTray";
import { RoundVideoRecorder } from "./RoundVideoRecorder";
import { VoiceRecorder } from "./VoiceRecorder";

export interface ComposerProps {
  conversationId: string;
  onSendText: (text: string) => void;
  onSendVoice: (input: MediaSendInput) => void;
  onSendVideo: (input: MediaSendInput) => void;
  onSendAttachments: (input: AttachmentSendInput) => Promise<boolean>;
  maxVoiceSeconds: number;
  maxVideoNoteSeconds: number;
  maxVoiceBytes: number;
  maxVideoNoteBytes: number;
  maxImageBytes: number;
  maxVideoBytes: number;
  maxFileBytes: number;
  maxAttachments: number;
  disabled?: boolean;
}

type Mode = "text" | "voice" | "video";

export function Composer({
  conversationId,
  onSendText,
  onSendVoice,
  onSendVideo,
  onSendAttachments,
  maxVoiceSeconds,
  maxVideoNoteSeconds,
  maxVoiceBytes,
  maxVideoNoteBytes,
  maxImageBytes,
  maxVideoBytes,
  maxFileBytes,
  maxAttachments,
  disabled = false
}: ComposerProps) {
  const [text, setText] = useState("");
  const [mode, setMode] = useState<Mode>("text");
  const [sendingAttachments, setSendingAttachments] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const batchClientIdRef = useRef<string | null>(null);
  const { notify, stop } = useTyping(conversationId);
  const attachments = useAttachmentUploads({
    conversationId,
    maxAttachments,
    maxImageBytes,
    maxVideoBytes,
    maxFileBytes
  });

  useEffect(() => {
    setText("");
    setMode("text");
    batchClientIdRef.current = null;
  }, [conversationId]);

  useEffect(() => {
    if (attachments.items.length === 0) batchClientIdRef.current = null;
  }, [attachments.items.length]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  const focusComposer = () => {
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const send = async () => {
    if (disabled || sendingAttachments) return;
    const value = text.trim();

    if (attachments.items.length > 0) {
      if (!attachments.canSend) return;
      batchClientIdRef.current ??= clientId("attachment");
      setSendingAttachments(true);
      const sent = await onSendAttachments({
        mediaIds: attachments.items.flatMap((item) => (item.mediaId ? [item.mediaId] : [])),
        caption: value || undefined,
        clientId: batchClientIdRef.current
      });
      setSendingAttachments(false);
      if (sent) {
        attachments.clear();
        batchClientIdRef.current = null;
        setText("");
        stop();
        focusComposer();
      }
      return;
    }

    if (!value) return;
    onSendText(value);
    setText("");
    stop();
    focusComposer();
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void send();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void send();
    }
  };

  const handleChange = (value: string) => {
    setText(value);
    notify(value);
  };

  const hasAttachments = attachments.items.length > 0;
  const canSubmit =
    !disabled &&
    !sendingAttachments &&
    (hasAttachments ? attachments.canSend : Boolean(text.trim()));

  if (mode === "voice") {
    return (
      <div className="border-t border-slate-200/80 bg-white px-3 py-3 safe-bottom dark:border-white/5 dark:bg-[#17212b] sm:px-5">
        <div className="mx-auto max-w-3xl">
          <VoiceRecorder
            maxSeconds={maxVoiceSeconds}
            maxBytes={maxVoiceBytes}
            onSend={onSendVoice}
            onClose={() => setMode("text")}
          />
        </div>
      </div>
    );
  }

  if (mode === "video") {
    return (
      <div className="border-t border-slate-200/80 bg-white px-3 py-3 safe-bottom dark:border-white/5 dark:bg-[#17212b] sm:px-5">
        <div className="mx-auto max-w-3xl">
          <RoundVideoRecorder
            maxSeconds={maxVideoNoteSeconds}
            maxBytes={maxVideoNoteBytes}
            onSend={onSendVideo}
            onClose={() => setMode("text")}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="border-t border-slate-200/80 bg-white px-3 py-2.5 safe-bottom dark:border-white/5 dark:bg-[#17212b] sm:px-5 sm:py-3">
      <AttachmentTray
        items={attachments.items}
        error={attachments.error}
        onRemove={attachments.remove}
        onRetry={attachments.retry}
        onDismissError={() => attachments.setError(null)}
      />

      <form onSubmit={handleSubmit} className="mx-auto flex max-w-3xl items-end gap-2">
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(event) => {
            if (event.currentTarget.files) attachments.addFiles(event.currentTarget.files);
            event.currentTarget.value = "";
          }}
          aria-label="Choose attachments"
        />
        <Button
          type="button"
          variant="icon"
          size="md"
          onClick={() => fileInputRef.current?.click()}
          disabled={disabled || sendingAttachments}
          aria-label="Attach files"
          title="Attach files"
        >
          <Paperclip className="h-5 w-5" />
        </Button>
        <Button
          type="button"
          variant="icon"
          size="md"
          onClick={() => setMode("voice")}
          disabled={disabled || sendingAttachments}
          aria-label="Record voice message"
          title="Voice message"
        >
          <Mic className="h-5 w-5" />
        </Button>
        <Button
          type="button"
          variant="icon"
          size="md"
          onClick={() => setMode("video")}
          disabled={disabled || sendingAttachments}
          aria-label="Record video note"
          title="Video note"
          className="hidden sm:inline-flex"
        >
          <Video className="h-5 w-5" />
        </Button>

        <div className="flex min-w-0 flex-1 items-end rounded-2xl border border-slate-200 bg-slate-50 px-3 py-1.5 transition focus-within:border-brand-300 focus-within:bg-white focus-within:ring-2 focus-within:ring-brand-100 dark:border-white/10 dark:bg-black/20 dark:focus-within:border-brand-500/50 dark:focus-within:bg-black/30 dark:focus-within:ring-brand-500/20">
          <Smile
            className="mb-2 mr-1 hidden h-5 w-5 shrink-0 text-slate-400 sm:block"
            aria-hidden
          />
          <textarea
            ref={textareaRef}
            value={text}
            onChange={(event) => handleChange(event.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
            disabled={disabled || sendingAttachments}
            placeholder={hasAttachments ? "Add a caption..." : "Write a message..."}
            className="max-h-40 min-h-[28px] w-full resize-none bg-transparent py-1 text-sm leading-relaxed text-slate-900 outline-none placeholder:text-slate-400 disabled:opacity-60 dark:text-white dark:placeholder:text-slate-500"
          />
        </div>

        <button
          type="submit"
          disabled={!canSubmit}
          aria-label={sendingAttachments ? "Sending attachments" : "Send message"}
          className={cn(
            "mb-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white shadow-sm transition",
            canSubmit
              ? "bg-brand-500 hover:bg-brand-600 active:bg-brand-700"
              : "cursor-not-allowed bg-slate-300 text-white/80 dark:bg-white/10"
          )}
        >
          {sendingAttachments ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <Send className="h-5 w-5" />
          )}
        </button>
      </form>
    </div>
  );
}
