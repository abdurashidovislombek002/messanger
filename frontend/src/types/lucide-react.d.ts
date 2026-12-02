declare module "lucide-react" {
  import type { ComponentType, SVGProps } from "react";

  export type LucideIcon = ComponentType<
    SVGProps<SVGSVGElement> & { size?: number | string; strokeWidth?: number | string }
  >;

  export const ArrowDown: LucideIcon;
  export const ArrowLeft: LucideIcon;
  export const Camera: LucideIcon;
  export const Check: LucideIcon;
  export const CheckCheck: LucideIcon;
  export const ChevronLeft: LucideIcon;
  export const Circle: LucideIcon;
  export const Clock3: LucideIcon;
  export const Download: LucideIcon;
  export const FileText: LucideIcon;
  export const Loader2: LucideIcon;
  export const LogOut: LucideIcon;
  export const Maximize2: LucideIcon;
  export const MessageCircle: LucideIcon;
  export const MessagesSquare: LucideIcon;
  export const MessageSquareDashed: LucideIcon;
  export const Mic: LucideIcon;
  export const MicOff: LucideIcon;
  export const Minimize2: LucideIcon;
  export const Moon: LucideIcon;
  export const Paperclip: LucideIcon;
  export const Pause: LucideIcon;
  export const Phone: LucideIcon;
  export const PhoneOff: LucideIcon;
  export const Play: LucideIcon;
  export const Plus: LucideIcon;
  export const RefreshCw: LucideIcon;
  export const RotateCcw: LucideIcon;
  export const Search: LucideIcon;
  export const Send: LucideIcon;
  export const Smile: LucideIcon;
  export const Sun: LucideIcon;
  export const SwitchCamera: LucideIcon;
  export const Trash2: LucideIcon;
  export const UserRoundPlus: LucideIcon;
  export const Video: LucideIcon;
  export const VideoOff: LucideIcon;
  export const Volume2: LucideIcon;
  export const VolumeX: LucideIcon;
  export const X: LucideIcon;
}
