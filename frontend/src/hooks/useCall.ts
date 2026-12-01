import { useEffect } from "react";
import { getConfig } from "../lib/api";
import { queryClient, queryKeys } from "../lib/queryClient";
import { emit, on } from "../lib/socket";
import { useCallStore, type ActiveCall, type IncomingCall } from "../store/call";
import { useUiStore } from "../store/ui";
import type { ConversationDto, ServerToClientEvents } from "../types/api";

type AudioCtor = typeof AudioContext;
type SdpAnswer = { callId: string; answer: RTCSessionDescriptionInit };
type SdpOffer = { callId: string; offer: RTCSessionDescriptionInit };
type IceCandidate = { callId: string; candidate: RTCIceCandidateInit };
type Rejection = { callId?: string; reason: "offline" | "busy" | "timeout" | "declined" };

export interface CallActions {
  startCall: (peerId: string) => Promise<void>;
  acceptIncoming: () => Promise<void>;
  declineIncoming: () => void;
  endCall: () => void;
  toggleMic: () => void;
  toggleCamera: () => void;
  switchCamera: () => Promise<void>;
  setMinimized: (minimized: boolean) => void;
  dismissError: () => void;
}

async function iceServers(): Promise<RTCIceServer[]> {
  try {
    const config = await queryClient.fetchQuery({
      queryKey: queryKeys.config,
      queryFn: getConfig,
      staleTime: Infinity
    });
    return config.iceServers;
  } catch {
    return [];
  }
}

class CallController {
  private refs = 0;
  private unsubscribers: Array<() => void> = [];
  private peer: RTCPeerConnection | null = null;
  private local: MediaStream | null = null;
  private inboundIce: RTCIceCandidateInit[] = [];
  private outboundIce: RTCIceCandidateInit[] = [];
  private remoteReady = false;
  private initialNegotiation = true;
  private facingMode: "user" | "environment" = "user";
  private ringContext: AudioContext | null = null;
  private ringTimer: number | null = null;
  private ringGain: GainNode | null = null;

  readonly actions: CallActions = {
    startCall: (peerId) => this.startCall(peerId),
    acceptIncoming: () => this.acceptIncoming(),
    declineIncoming: () => this.declineIncoming(),
    endCall: () => this.endCall(),
    toggleMic: () => this.toggleMic(),
    toggleCamera: () => this.toggleCamera(),
    switchCamera: () => this.switchCamera(),
    setMinimized: (minimized) => useCallStore.getState().setMinimized(minimized),
    dismissError: () => useCallStore.getState().setError(null)
  };

  attach(): () => void {
    this.refs += 1;
    if (this.refs === 1) this.subscribe();
    return () => {
      this.refs -= 1;
      if (this.refs === 0) {
        this.unsubscribers.forEach((unsubscribe) => unsubscribe());
        this.unsubscribers = [];
        window.removeEventListener("online", this.onNetworkChange);
        window.removeEventListener("offline", this.onNetworkChange);
        this.stopRingtone();
      }
    };
  }
  private subscribe(): void {
    const listen = <K extends keyof ServerToClientEvents>(
      event: K,
      handler: ServerToClientEvents[K]
    ) => this.unsubscribers.push(on(event, handler));
    listen("call:incoming", (payload) => this.onIncoming(payload));
    listen("call:answered", (payload) => void this.onAnswered(payload));
    listen("call:connected", () => this.onConnected());
    listen("call:state", (payload) => this.onState(payload));
    listen("call:rejected", (payload) => this.onRejected(payload));
    listen("call:missed", (payload) => this.onMissed(payload));
    listen("call:ice", (payload) => void this.onIce(payload));
    listen("call:offer", (payload) => void this.onOffer(payload));
    listen("call:sdp-answer", (payload) => void this.onSdpAnswer(payload));
    listen("call:ended", (payload) => this.onEnded(payload));
    listen("error", (payload) => useUiStore.getState().showToast(payload.message));
    listen("connect", () => this.onNetworkChange());
    listen("disconnect", () => this.onNetworkChange());
    window.addEventListener("online", this.onNetworkChange);
    window.addEventListener("offline", this.onNetworkChange);
  }
  private onNetworkChange = (): void => {
    const state = useCallStore.getState();
    if (state.status === "connected" && this.peer && this.currentCallId()) {
      this.initialNegotiation = false;
      this.peer.restartIce();
    }
  };
  private currentCallId(): string | null {
    const id = useCallStore.getState().active?.callId;
    return id && !id.startsWith("pending-") ? id : null;
  }
  private matches(callId: string): boolean {
    const state = useCallStore.getState();
    return state.active?.callId === callId || state.incoming?.callId === callId;
  }
  private async openPeer(): Promise<void> {
    this.cleanupPeer();
    const servers = await iceServers();
    const peer = new RTCPeerConnection({ iceServers: servers });
    this.peer = peer;
    this.inboundIce = [];
    this.outboundIce = [];
    this.remoteReady = false;
    this.initialNegotiation = true;

    peer.onicecandidate = (event) => {
      if (!event.candidate) return;
      const candidate = event.candidate.toJSON();
      const callId = this.currentCallId();
      // Candidates can be produced before signaling assigns the real call id.
      if (callId) emit("call:ice", { callId, candidate });
      else this.outboundIce.push(candidate);
    };
    peer.ontrack = (event) => {
      const stream = event.streams[0] ?? new MediaStream([event.track]);
      useCallStore.getState().setStreams({ remote: stream });
    };
    peer.onnegotiationneeded = () => void this.onNegotiationNeeded();

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: { facingMode: this.facingMode, width: { ideal: 640 }, height: { ideal: 480 } }
    });
    stream.getTracks().forEach((track) => peer.addTrack(track, stream));
    this.local = stream;
    useCallStore.getState().setStreams({ local: stream });
  }
  private async onNegotiationNeeded(): Promise<void> {
    const peer = this.peer;
    const callId = this.currentCallId();
    if (!peer || !callId || this.initialNegotiation || peer.signalingState !== "stable") return;
    try {
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      emit("call:offer", { callId, offer });
    } catch {
      // A concurrent renegotiation superseded this offer.
    }
  }
  private async flushInboundIce(): Promise<void> {
    if (!this.peer || !this.remoteReady) return;
    const queued = this.inboundIce;
    this.inboundIce = [];
    for (const candidate of queued) {
      try {
        await this.peer.addIceCandidate(candidate);
      } catch {
        // Ignore candidates that arrived for a superseded ICE generation.
      }
    }
  }
  private flushOutboundIce(): void {
    const callId = this.currentCallId();
    if (!callId) return;
    const queued = this.outboundIce;
    this.outboundIce = [];
    queued.forEach((candidate) => emit("call:ice", { callId, candidate }));
  }
  private async startCall(peerId: string): Promise<void> {
    const state = useCallStore.getState();
    if (state.active || state.incoming) {
      useUiStore.getState().showToast("You are already in a call");
      return;
    }
    const placeholder: ActiveCall = {
      callId: `pending-${Date.now()}`,
      peerId,
      direction: "outgoing"
    };
    state.startCall(placeholder);
    try {
      await this.openPeer();
      const offer = await this.peer!.createOffer();
      await this.peer!.setLocalDescription(offer);
      emit("call:invite", { calleeId: peerId, offer });
    } catch {
      this.failCall("Could not access your camera or microphone");
    }
  }
  private onIncoming(payload: IncomingCall): void {
    const state = useCallStore.getState();
    if (state.active || state.incoming) return;
    state.setIncoming(payload);
    this.playRingtone();
  }
  private async acceptIncoming(): Promise<void> {
    const incoming = useCallStore.getState().incoming;
    if (!incoming) return;
    this.stopRingtone();
    const call: ActiveCall = {
      callId: incoming.callId,
      peerId: incoming.callerId,
      direction: "incoming"
    };
    useCallStore.getState().startCall(call);
    useCallStore.getState().setStatus("connecting");
    try {
      await this.openPeer();
      await this.peer!.setRemoteDescription(incoming.offer);
      this.remoteReady = true;
      await this.flushInboundIce();
      const answer = await this.peer!.createAnswer();
      await this.peer!.setLocalDescription(answer);
      emit("call:respond", { callId: incoming.callId, accept: true, answer });
      this.flushOutboundIce();
    } catch {
      emit("call:respond", { callId: incoming.callId, accept: false });
      this.failCall("Could not access your camera or microphone");
    }
  }
  private declineIncoming(): void {
    const incoming = useCallStore.getState().incoming;
    if (!incoming) return;
    emit("call:respond", { callId: incoming.callId, accept: false });
    this.stopRingtone();
    useCallStore.getState().setIncoming(null);
  }
  private async onAnswered(payload: SdpAnswer): Promise<void> {
    const state = useCallStore.getState();
    if (!state.active) return;
    if (state.active.callId.startsWith("pending-")) {
      state.adoptCallId(payload.callId);
      this.flushOutboundIce();
    }
    if (!this.matches(payload.callId) || !this.peer) return;
    try {
      await this.peer.setRemoteDescription(payload.answer);
      this.remoteReady = true;
      await this.flushInboundIce();
      useCallStore.getState().setStatus("connecting");
    } catch {
      this.failCall("Could not establish the call");
    }
  }
  private onConnected(): void {
    if (!useCallStore.getState().active) return;
    this.initialNegotiation = false;
    this.stopRingtone();
    useCallStore.getState().setStatus("connected");
  }
  private onState(payload: { callId: string; state: string }): void {
    const state = useCallStore.getState();
    if (payload.state === "ringing" && state.active?.callId.startsWith("pending-")) {
      state.adoptCallId(payload.callId);
      this.flushOutboundIce();
    }
    if (!this.matches(payload.callId)) return;
    if (payload.state === "connected") {
      this.onConnected();
      return;
    }
    if (["ended", "timeout", "busy", "offline", "declined", "rejected"].includes(payload.state)) {
      const current = useCallStore.getState();
      if (current.incoming?.callId === payload.callId) {
        this.stopRingtone();
        current.setIncoming(null);
      }
      if (current.active?.callId === payload.callId) {
        this.cleanupCall();
      }
    }
  }
  private onRejected(payload: Rejection): void {
    const messages: Record<Rejection["reason"], string> = {
      offline: "User is offline",
      busy: "User is busy",
      timeout: "No answer",
      declined: "Call declined"
    };
    this.failCall(messages[payload.reason]);
  }
  private onMissed(payload: { callId: string; callerId: string }): void {
    const current = useCallStore.getState();
    if (current.incoming?.callId === payload.callId) {
      this.stopRingtone();
      current.setIncoming(null);
    }
    const conversations = queryClient.getQueryData<ConversationDto[]>(queryKeys.conversations);
    const user = conversations?.find((item) => item.otherUser.id === payload.callerId)?.otherUser;
    useUiStore.getState().showToast(`Missed call from ${user?.displayName ?? "unknown user"}`);
  }
  private async onIce(payload: IceCandidate): Promise<void> {
    if (!this.matches(payload.callId)) return;
    if (!this.peer || !this.remoteReady) {
      this.inboundIce.push(payload.candidate);
      return;
    }
    try {
      await this.peer.addIceCandidate(payload.candidate);
    } catch {
      // Ignore stale candidates after an ICE restart.
    }
  }
  private async onOffer(payload: SdpOffer): Promise<void> {
    if (!this.matches(payload.callId) || !this.peer) return;
    try {
      await this.peer.setRemoteDescription(payload.offer);
      this.remoteReady = true;
      await this.flushInboundIce();
      const answer = await this.peer.createAnswer();
      await this.peer.setLocalDescription(answer);
      emit("call:sdp-answer", { callId: payload.callId, answer });
    } catch {
      // Ignore offers that arrive during a teardown.
    }
  }
  private async onSdpAnswer(payload: SdpAnswer): Promise<void> {
    if (!this.matches(payload.callId) || !this.peer) return;
    try {
      await this.peer.setRemoteDescription(payload.answer);
      this.remoteReady = true;
      await this.flushInboundIce();
    } catch {
      // Ignore answers that arrive during a teardown.
    }
  }
  private onEnded(payload: { callId: string }): void {
    if (this.matches(payload.callId)) this.cleanupCall();
  }
  private endCall(): void {
    const callId = this.currentCallId();
    if (callId) emit("call:end", { callId });
    this.cleanupCall();
  }
  private failCall(message: string): void {
    useCallStore.getState().setError(message);
    useUiStore.getState().showToast(message);
    this.cleanupCall();
  }
  private toggleMic(): void {
    const state = useCallStore.getState();
    const enabled = !state.micEnabled;
    this.local?.getAudioTracks().forEach((track) => {
      track.enabled = enabled;
    });
    state.setMicEnabled(enabled);
  }
  private toggleCamera(): void {
    const state = useCallStore.getState();
    const enabled = !state.cameraEnabled;
    this.local?.getVideoTracks().forEach((track) => {
      track.enabled = enabled;
    });
    state.setCameraEnabled(enabled);
  }
  private async switchCamera(): Promise<void> {
    if (!this.peer || !this.local) return;
    const previous = this.facingMode;
    this.facingMode = previous === "user" ? "environment" : "user";
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: this.facingMode, width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false
      });
      const videoTrack = stream.getVideoTracks()[0];
      const sender = this.peer.getSenders().find((item) => item.track?.kind === "video");
      await sender?.replaceTrack(videoTrack);
      const replacement = new MediaStream([...this.local.getAudioTracks(), videoTrack]);
      this.local.getVideoTracks().forEach((track) => track.stop());
      this.local = replacement;
      useCallStore.getState().setStreams({ local: replacement });
      this.initialNegotiation = false;
      this.peer.restartIce();
    } catch {
      this.facingMode = previous;
      useUiStore.getState().showToast("Could not switch camera");
    }
  }
  private playRingtone(): void {
    try {
      const AudioConstructor: AudioCtor | undefined =
        window.AudioContext ??
        (window as Window & { webkitAudioContext?: AudioCtor }).webkitAudioContext;
      if (!AudioConstructor) return;
      const context = new AudioConstructor();
      this.ringContext = context;
      void context.resume();
      const gain = context.createGain();
      gain.gain.value = 0.0001;
      gain.connect(context.destination);
      this.ringGain = gain;
      const beep = () => {
        const oscillator = context.createOscillator();
        const now = context.currentTime;
        oscillator.type = "sine";
        oscillator.frequency.setValueAtTime(660, now);
        oscillator.frequency.exponentialRampToValueAtTime(880, now + 0.18);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.08, now + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
        oscillator.connect(gain);
        oscillator.start(now);
        oscillator.stop(now + 0.44);
      };
      beep();
      this.ringTimer = window.setInterval(beep, 1400);
    } catch {
      // Autoplay policies may block sound until the first user interaction.
    }
  }
  private stopRingtone(): void {
    if (this.ringTimer !== null) window.clearInterval(this.ringTimer);
    this.ringTimer = null;
    this.ringGain?.disconnect();
    this.ringGain = null;
    void this.ringContext?.close().catch(() => undefined);
    this.ringContext = null;
  }
  private cleanupPeer(): void {
    this.peer?.close();
    this.peer = null;
    this.local?.getTracks().forEach((track) => track.stop());
    this.local = null;
    this.inboundIce = [];
    this.outboundIce = [];
    this.remoteReady = false;
    this.initialNegotiation = true;
    useCallStore.getState().setStreams({ local: null, remote: null });
  }
  private cleanupCall(): void {
    this.stopRingtone();
    this.cleanupPeer();
    useCallStore.getState().reset();
  }
}

let controller: CallController | null = null;

export function useCall(): CallActions {
  if (!controller) controller = new CallController();
  useEffect(() => controller!.attach(), []);
  return controller.actions;
}
