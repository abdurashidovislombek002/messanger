import type { CallStatus } from "@prisma/client";

export type ActiveCall = {
  id: string;
  callerId: string;
  calleeId: string;
  conversationId: string;
  callerSocketId: string;
  calleeSocketId?: string;
  status: CallStatus;
  startedAt: Date;
  timer?: NodeJS.Timeout;
};

class CallManager {
  private readonly socketsByUser = new Map<string, Set<string>>();
  private readonly userBySocket = new Map<string, string>();
  private readonly calls = new Map<string, ActiveCall>();
  private readonly busyByUser = new Map<string, string>();

  addSocket(userId: string, socketId: string): void {
    const sockets = this.socketsByUser.get(userId) ?? new Set<string>();
    sockets.add(socketId);
    this.socketsByUser.set(userId, sockets);
    this.userBySocket.set(socketId, userId);
  }

  removeSocket(userId: string, socketId: string): void {
    this.userBySocket.delete(socketId);
    const sockets = this.socketsByUser.get(userId);
    if (!sockets) return;
    sockets.delete(socketId);
    if (sockets.size === 0) this.socketsByUser.delete(userId);
  }

  isOnline(userId: string): boolean {
    return (this.socketsByUser.get(userId)?.size ?? 0) > 0;
  }

  primarySocketId(userId: string): string | undefined {
    return this.socketsByUser.get(userId)?.values().next().value;
  }

  isBusy(userId: string): boolean {
    return this.busyByUser.has(userId);
  }

  addCall(call: ActiveCall): void {
    this.calls.set(call.id, call);
    this.busyByUser.set(call.callerId, call.id);
    this.busyByUser.set(call.calleeId, call.id);
  }

  getCall(callId: string): ActiveCall | undefined {
    return this.calls.get(callId);
  }

  callsForUser(userId: string): ActiveCall[] {
    return [...this.calls.values()].filter(
      (call) => call.callerId === userId || call.calleeId === userId
    );
  }

  updateCall(callId: string, patch: Partial<ActiveCall>): void {
    const call = this.calls.get(callId);
    if (call) Object.assign(call, patch);
  }

  removeCall(callId: string): ActiveCall | undefined {
    const call = this.calls.get(callId);
    if (!call) return undefined;
    if (call.timer) clearTimeout(call.timer);
    this.calls.delete(callId);
    for (const userId of [call.callerId, call.calleeId]) {
      if (this.busyByUser.get(userId) === callId) this.busyByUser.delete(userId);
    }
    return call;
  }

  reset(): void {
    for (const call of this.calls.values()) {
      if (call.timer) clearTimeout(call.timer);
    }
    this.calls.clear();
    this.busyByUser.clear();
    this.socketsByUser.clear();
    this.userBySocket.clear();
  }
}

export const callManager = new CallManager();
