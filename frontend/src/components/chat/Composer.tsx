import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Mic, Send, Smile, Video } from "lucide-react";
import { useTyping } from "../../hooks/useTyping";
import type { MediaSendInput } from "../../hooks/useMessages";
import { cn } from "../../lib/utils";
import { Button } from "../ui/Button";
import { RoundVideoRecorder } from "./RoundVideoRecorder";
import { VoiceRecorder } from "./VoiceRecorder";

export interface ComposerProps {
  conversationId: string;
  onSendText: (text: string) => void;
  onSendVoice: (input: MediaSendInput) => void;
  onSendVideo: (input: MediaSendInput) => void;
  maxVoiceSeconds: number;
  maxVideoNoteSeconds: number;
  maxVoiceBytes: number;
  maxVideoNoteBytes: number;
  disabled?: boolean;
}

type Mode = "text" | "voice" | "video";

export function Composer({
  conversationId,
  onSendText,
  onSendVoice,
  onSendVideo,
  maxVoiceSeconds,
  maxVideoNoteSeconds,
  maxVoiceBytes,
  maxVideoNoteBytes,
  disabled = false
}: ComposerProps) {
  const [text, setText] = useState("");
  const [mode, setMode] = useState<Mode>("text");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const { notify, stop } = useTyping(conversationId);

  useEffect(() => {
    setText("");
    setMode("text");
  }, [conversationId]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  const send = () => {
    const value = text.trim();
    if (!value || disabled) return;
    onSendText(value);
    setText("");
    stop();
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    send();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      send();
    }
  };

  const handleChange = (value: string) => {
    setText(value);
    notify(value);
  };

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

  return (
    <div className="border-t border-slate-200/80 bg-white px-3 py-2.5 safe-bottom dark:border-white/5 dark:bg-[#17212b] sm:px-5 sm:py-3">
      <form onSubmit={handleSubmit} className="mx-auto flex max-w-3xl items-end gap-2">
        <Button
          type="button"
          variant="icon"
          size="md"
          onClick={() => setMode("voice")}
          disabled={disabled}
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
          disabled={disabled}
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
            disabled={disabled}
            placeholder="Write a message…"
            className="max-h-40 min-h-[28px] w-full resize-none bg-transparent py-1 text-sm leading-relaxed text-slate-900 outline-none placeholder:text-slate-400 disabled:opacity-60 dark:text-white dark:placeholder:text-slate-500"
          />
        </div>

        <button
          type="submit"
          disabled={disabled || !text.trim()}
          aria-label="Send message"
          className={cn(
            "mb-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white shadow-sm transition",
            text.trim() && !disabled
              ? "bg-brand-500 hover:bg-brand-600 active:bg-brand-700"
              : "cursor-not-allowed bg-slate-300 text-white/80 dark:bg-white/10"
          )}
        >
          <Send className="h-5 w-5" />
        </button>
      </form>

      {mode === "video" ? (
        <RoundVideoRecorder
          maxSeconds={maxVideoNoteSeconds}
          maxBytes={maxVideoNoteBytes}
          onSend={onSendVideo}
          onClose={() => setMode("text")}
        />
      ) : null}
    </div>
  );
}
