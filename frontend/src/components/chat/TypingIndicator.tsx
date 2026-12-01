import { cn } from "../../lib/utils";

export interface TypingIndicatorProps {
  className?: string;
  label?: string;
}

export function TypingIndicator({ className, label }: TypingIndicatorProps) {
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)} aria-live="polite">
      <span className="flex items-center gap-1 rounded-full bg-slate-200/80 px-2.5 py-1.5 dark:bg-white/10">
        {[0, 1, 2].map((index) => (
          <span
            key={index}
            className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-500 dark:bg-slate-300"
            style={{ animationDelay: `${index * 140}ms`, animationDuration: "900ms" }}
          />
        ))}
      </span>
      {label ? <span className="text-xs text-slate-500 dark:text-slate-400">{label}</span> : null}
    </span>
  );
}
