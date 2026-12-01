import { create } from "zustand";

export type CallDirection = "outgoing" | "incoming";
export type CallStatus = "idle" | "ringing" | "connecting" | "connected";

export interface ActiveCall {
  callId: string;
  peerId: string;
  direction: CallDirection;
}

export interface IncomingCall {
  callId: string;
  callerId: string;
  offer: RTCSessionDescriptionInit;
}

interface CallState {
  active: ActiveCall | null;
  incoming: IncomingCall | null;
  status: CallStatus;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  micEnabled: boolean;
  cameraEnabled: boolean;
  minimized: boolean;
  error: string | null;
  startCall: (call: ActiveCall) => void;
  adoptCallId: (callId: string) => void;
  setIncoming: (incoming: IncomingCall | null) => void;
  setStatus: (status: CallStatus) => void;
  setStreams: (streams: { local?: MediaStream | null; remote?: MediaStream | null }) => void;
  setMicEnabled: (enabled: boolean) => void;
  setCameraEnabled: (enabled: boolean) => void;
  setMinimized: (minimized: boolean) => void;
  setError: (error: string | null) => void;
  reset: () => void;
}

export const useCallStore = create<CallState>((set) => ({
  active: null,
  incoming: null,
  status: "idle",
  localStream: null,
  remoteStream: null,
  micEnabled: true,
  cameraEnabled: true,
  minimized: false,
  error: null,
  startCall: (call) =>
    set({
      active: call,
      status: "ringing",
      incoming: null,
      localStream: null,
      remoteStream: null,
      micEnabled: true,
      cameraEnabled: true,
      minimized: false,
      error: null
    }),
  adoptCallId: (callId) =>
    set((state) => (state.active ? { active: { ...state.active, callId } } : {})),
  setIncoming: (incoming) => set({ incoming }),
  setStatus: (status) => set({ status }),
  setStreams: ({ local, remote }) =>
    set((state) => ({
      localStream: local === undefined ? state.localStream : local,
      remoteStream: remote === undefined ? state.remoteStream : remote
    })),
  setMicEnabled: (micEnabled) => set({ micEnabled }),
  setCameraEnabled: (cameraEnabled) => set({ cameraEnabled }),
  setMinimized: (minimized) => set({ minimized }),
  setError: (error) => set({ error }),
  reset: () =>
    set({
      active: null,
      incoming: null,
      status: "idle",
      localStream: null,
      remoteStream: null,
      micEnabled: true,
      cameraEnabled: true,
      minimized: false
    })
}));
