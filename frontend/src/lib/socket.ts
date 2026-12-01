import { io, type Socket } from "socket.io-client";
import { API_URL } from "./api";
import type { ClientToServerEvents, ServerToClientEvents } from "../types/api";

type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
type EventName = keyof ServerToClientEvents;
type AnyHandler = (...args: never[]) => void;

let socket: AppSocket | null = null;
let attachedToken: string | null = null;
const listeners = new Map<EventName, Set<AnyHandler>>();

type RawSocket = {
  on(event: string, handler: AnyHandler): void;
  off(event: string, handler?: AnyHandler): void;
};

function raw(current: AppSocket): RawSocket {
  return current as unknown as RawSocket;
}

function attachRegistered(current: AppSocket): void {
  listeners.forEach((handlers, event) => {
    handlers.forEach((handler) => raw(current).on(event, handler));
  });
}

export function connectSocket(token: string | null): void {
  if (!token) {
    if (socket) {
      socket.removeAllListeners();
      socket.disconnect();
    }
    socket = null;
    attachedToken = null;
    return;
  }

  if (!socket) {
    socket = io(API_URL, {
      auth: { token },
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 500,
      reconnectionDelayMax: 5_000
    });
    attachRegistered(socket);
    attachedToken = token;
    return;
  }

  if (attachedToken !== token) {
    // Socket.IO only reads auth during handshake, so reconnect after a token rotation.
    attachedToken = token;
    socket.auth = { token };
    socket.disconnect();
    socket.connect();
  } else if (!socket.connected) {
    socket.connect();
  }
}

export function getSocket(): AppSocket | null {
  return socket;
}

export function on<K extends EventName>(event: K, handler: ServerToClientEvents[K]): () => void {
  const listener = handler as AnyHandler;
  const handlers = listeners.get(event) ?? new Set<AnyHandler>();
  handlers.add(listener);
  listeners.set(event, handlers);
  if (socket) raw(socket).on(event, listener);
  return () => off(event, handler);
}

export function off<K extends EventName>(event: K, handler: ServerToClientEvents[K]): void {
  const listener = handler as AnyHandler;
  const handlers = listeners.get(event);
  if (handlers) {
    handlers.delete(listener);
    if (handlers.size === 0) listeners.delete(event);
  }
  if (socket) raw(socket).off(event, listener);
}

export function emit<K extends keyof ClientToServerEvents>(
  event: K,
  ...args: Parameters<ClientToServerEvents[K]>
): void {
  socket?.emit(event, ...args);
}

export function socketConnected(): boolean {
  return socket?.connected ?? false;
}
