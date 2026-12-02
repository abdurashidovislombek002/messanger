import { Check, CheckCheck, Clock3, Phone } from "lucide-react";
import { cn, formatMessageTime } from "../../lib/utils";
import type { MessageDto } from "../../types/api";
import { AttachmentList } from "./AttachmentList";
import { RoundVideoView } from "./RoundVideoView";
import { VoicePlayer } from "./VoicePlayer";

export interface MessageBubbleProps {
  message: MessageDto;
  own: boolean;
}

function StatusIcon({ message }: { message: MessageDto }) {
  if (message.id.startsWith("optimistic-")) {
    return <Clock3 className="h-3.5 w-3.5 opacity-70" aria-label="Sending" />;
  }
  if (message.status === "READ") {
    return <CheckCheck className="h-3.5 w-3.5 text-sky-300" aria-label="Read" />;
  }
  if (message.status === "DELIVERED") {
    return <CheckCheck className="h-3.5 w-3.5 opacity-80" aria-label="Delivered" />;
  }
  return <Check className="h-3.5 w-3.5 opacity-80" aria-label="Sent" />;
}

export function MessageBubble({ message, own }: MessageBubbleProps) {
  const isMedia = message.type === "VOICE" || message.type === "VIDEO_NOTE";
  const isAttachment =
    message.type === "IMAGE" || message.type === "VIDEO" || message.type === "FILE";
  const hasMedia = Boolean(message.media);
  const attachments = message.attachments ?? [];

  if (message.type === "CALL") {
    return (
      <div className="flex w-full justify-center">
        <div className="flex items-center gap-2 rounded-full bg-white/80 px-3 py-1.5 text-xs text-slate-500 shadow-sm ring-1 ring-slate-200/70 dark:bg-[#1c2734]/80 dark:text-slate-300 dark:ring-white/5">
          <Phone className="h-3.5 w-3.5" aria-hidden />
          <span>{message.text ?? "Video call"}</span>
          <span className="text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
            {formatMessageTime(message.createdAt)}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("flex w-full", own ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "group max-w-[82%] animate-fade-in rounded-2xl px-3 py-2 shadow-bubble sm:max-w-[70%]",
          (isMedia || isAttachment) && "p-2",
          own
            ? "rounded-br-md bg-brand-500 text-white"
            : "rounded-bl-md bg-white text-slate-900 ring-1 ring-slate-200/70 dark:bg-[#1c2734] dark:text-slate-100 dark:ring-white/5"
        )}
      >
        {message.type === "TEXT" ? (
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{message.text}</p>
        ) : null}

        {message.type === "VOICE" && hasMedia ? (
          <VoicePlayer
            mediaId={message.media!.id}
            url={message.media!.url}
            duration={message.media!.duration}
            waveform={message.media!.waveform}
            own={own}
          />
        ) : null}

        {message.type === "VIDEO_NOTE" && hasMedia ? (
          <RoundVideoView
            mediaId={message.media!.id}
            url={message.media!.url}
            duration={message.media!.duration}
            own={own}
          />
        ) : null}

        {isMedia && !hasMedia ? <p className="px-1 text-sm opacity-80">Media unavailable</p> : null}

        {isAttachment && attachments.length > 0 ? (
          <AttachmentList attachments={attachments} own={own} />
        ) : null}

        {isAttachment && attachments.length === 0 ? (
          <p className="px-1 text-sm opacity-80">Attachment unavailable</p>
        ) : null}

        {isAttachment && message.text ? (
          <p className="whitespace-pre-wrap break-words px-1 pb-0.5 pt-1.5 text-sm leading-relaxed">
            {message.text}
          </p>
        ) : null}

        <div
          className={cn(
            "mt-1 flex items-center justify-end gap-1 text-[10px] tabular-nums",
            own ? "text-white/75" : "text-slate-400 dark:text-slate-500"
          )}
        >
          <span>{formatMessageTime(message.createdAt)}</span>
          {own ? <StatusIcon message={message} /> : null}
        </div>
      </div>
    </div>
  );
}
