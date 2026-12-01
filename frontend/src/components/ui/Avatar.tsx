import { cn, initials, resolveMediaUrl } from "../../lib/utils";

export type AvatarSize = "xs" | "sm" | "md" | "lg" | "xl";

const sizeClasses: Record<AvatarSize, string> = {
  xs: "h-7 w-7 text-[10px]",
  sm: "h-9 w-9 text-xs",
  md: "h-11 w-11 text-sm",
  lg: "h-14 w-14 text-base",
  xl: "h-24 w-24 text-3xl"
};

const statusSizeClasses: Record<AvatarSize, string> = {
  xs: "h-2 w-2 border",
  sm: "h-2.5 w-2.5 border-2",
  md: "h-3 w-3 border-2",
  lg: "h-3.5 w-3.5 border-2",
  xl: "h-5 w-5 border-4"
};

export interface AvatarProps {
  name?: string | null;
  src?: string | null;
  size?: AvatarSize;
  online?: boolean;
  showStatus?: boolean;
  className?: string;
}

export function Avatar({
  name,
  src,
  size = "md",
  online = false,
  showStatus = false,
  className
}: AvatarProps) {
  const label = (name ?? "").trim() || "?";
  const image = resolveMediaUrl(src);

  return (
    <span className={cn("relative inline-flex shrink-0", className)}>
      <span
        className={cn(
          "flex items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-brand-400 to-brand-700 font-semibold uppercase text-white shadow-sm",
          sizeClasses[size]
        )}
      >
        {image ? (
          <img
            src={image}
            alt={label}
            loading="lazy"
            className="h-full w-full object-cover"
            onError={(event) => {
              event.currentTarget.style.display = "none";
            }}
          />
        ) : (
          <span>{initials(label)}</span>
        )}
      </span>
      {showStatus ? (
        <span
          className={cn(
            "absolute bottom-0 right-0 rounded-full ring-2 ring-white dark:ring-[#17212b]",
            online ? "bg-emerald-500" : "bg-slate-400 dark:bg-slate-600",
            statusSizeClasses[size]
          )}
          aria-label={online ? "Online" : "Offline"}
        />
      ) : null}
    </span>
  );
}
