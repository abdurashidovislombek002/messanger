export type Theme = "light" | "dark";
export type MessageStatus = "SENT" | "DELIVERED" | "READ";
export type MessageType = "TEXT" | "VOICE" | "VIDEO_NOTE" | "CALL" | "IMAGE" | "VIDEO" | "FILE";
export type MediaKind = "VOICE" | "VIDEO_NOTE" | "IMAGE" | "VIDEO" | "FILE";

export interface UserDto {
  id: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  createdAt: string;
  isOnline?: boolean;
}

export interface MessageMediaDto {
  id: string;
  url: string;
  kind: MediaKind;
  duration: number;
  mimeType: string;
  size: number;
  waveform: number[] | null;
  originalFilename?: string;
  width?: number;
  height?: number;
  thumbnailUrl?: string;
}

export interface MessageDto {
  id: string;
  conversationId: string;
  senderId: string;
  type: MessageType;
  text?: string;
  clientId?: string;
  status: MessageStatus;
  createdAt: string;
  updatedAt: string;
  media?: MessageMediaDto;
  attachments?: MessageMediaDto[];
}

export interface ConversationDto {
  id: string;
  otherUser: UserDto;
  lastMessage: MessageDto | null;
  unreadCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CallLogDto {
  id: string;
  callerId: string;
  calleeId: string;
  status: string;
  startedAt: string;
  endedAt?: string;
}

export interface AppConfig {
  iceServers: RTCIceServer[];
  maxVoiceSeconds: number;
  maxVideoNoteSeconds: number;
  maxVoiceBytes: number;
  maxVideoNoteBytes: number;
  maxImageBytes: number;
  maxVideoBytes: number;
  maxFileBytes: number;
  maxAttachments: number;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface AuthResponse extends TokenPair {
  user: UserDto;
}

export interface MessagePage {
  items: MessageDto[];
  nextCursor: string | null;
}

export interface ServerToClientEvents {
  "presence:update": (payload: { userId: string; online: boolean }) => void;
  "typing:update": (payload: { conversationId: string; userId: string; isTyping: boolean }) => void;
  "message:new": (message: MessageDto) => void;
  "message:status": (payload: { messageId: string; status: MessageStatus; userId: string }) => void;
  "call:incoming": (payload: {
    callId: string;
    callerId: string;
    offer: RTCSessionDescriptionInit;
  }) => void;
  "call:state": (payload: { callId: string; state: string }) => void;
  "call:rejected": (payload: {
    callId?: string;
    reason: "offline" | "busy" | "timeout" | "declined";
  }) => void;
  "call:missed": (payload: { callId: string; callerId: string }) => void;
  "call:answered": (payload: { callId: string; answer: RTCSessionDescriptionInit }) => void;
  "call:connected": (payload: { callId: string }) => void;
  "call:ice": (payload: { callId: string; candidate: RTCIceCandidateInit }) => void;
  "call:offer": (payload: { callId: string; offer: RTCSessionDescriptionInit }) => void;
  "call:sdp-answer": (payload: { callId: string; answer: RTCSessionDescriptionInit }) => void;
  "call:ended": (payload: { callId: string }) => void;
  connect: () => void;
  disconnect: (reason: string) => void;
  error: (payload: { message: string }) => void;
}

export interface ClientToServerEvents {
  "typing:start": (payload: { conversationId: string }) => void;
  "typing:stop": (payload: { conversationId: string }) => void;
  "call:invite": (payload: { calleeId: string; offer: RTCSessionDescriptionInit }) => void;
  "call:respond": (payload: {
    callId: string;
    accept: boolean;
    answer?: RTCSessionDescriptionInit;
  }) => void;
  "call:ice": (payload: { callId: string; candidate: RTCIceCandidateInit }) => void;
  "call:offer": (payload: { callId: string; offer: RTCSessionDescriptionInit }) => void;
  "call:sdp-answer": (payload: { callId: string; answer: RTCSessionDescriptionInit }) => void;
  "call:end": (payload: { callId: string }) => void;
}

export interface RejectReason {
  reason: "offline" | "busy" | "timeout" | "declined";
}
