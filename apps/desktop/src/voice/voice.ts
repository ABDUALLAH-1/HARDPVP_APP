import type { VoicePlan } from '@hardpvp/shared';
import type { RemoteParticipant, RemoteTrack, RemoteTrackPublication, Room } from 'livekit-client';
import { create } from 'zustand';
import { api } from '../net/api.ts';
import { platform } from '../platform.ts';
import { preferences } from '../preferences.ts';
import { useApp } from '../state.ts';

interface VoiceState {
  status: 'off' | 'connecting' | 'on' | 'no-microphone';
  /** Your own microphone is open right now. */
  talking: boolean;
  speaking: string[];
}
export const useVoice = create<VoiceState>(() => ({ status: 'off', talking: false, speaking: [] }));

const STEP_MS = 60;
/** Volume moves about this much per step, so late position updates never sound like jumps. */
const EASE = 0.09;
const RETRY_MS = 4_000;

/** Follows the server's voice plan: which room to be in and how loud each person is. */
class Voice {
  #room: Room | null = null;
  #roomName: string | null = null;
  #wanted: VoicePlan = { room: null, kind: 'off', peers: [] };
  #busy = false;
  #talkKey = false;
  #retryAt = 0;
  readonly #levels = new Map<string, number>();

  start(): void {
    useApp.subscribe((state, before) => {
      if (state.voice !== before.voice || state.connected !== before.connected) this.#plan(state.voice);
    });
    let last = preferences.get();
    preferences.subscribe(() => {
      const now = preferences.get();
      const devices = now.microphone !== last.microphone || now.speaker !== last.speaker;
      last = now;
      if (devices) void this.#useDevices();
      this.#plan(this.#wanted);
      void this.#microphone();
    });
    platform.onTalkKey((down) => {
      this.#talkKey = down;
      void this.#microphone();
    });
    setInterval(() => this.#step(), STEP_MS);
  }

  #plan(plan: VoicePlan): void {
    this.#wanted = plan;
    void this.#follow();
    this.#subscribe();
  }

  async #follow(): Promise<void> {
    if (this.#busy || performance.now() < this.#retryAt) return;
    const target = preferences.get().voiceOn && useApp.getState().session === 'in' ? this.#wanted.room : null;
    if (target === this.#roomName) return;
    this.#busy = true;
    try {
      await this.#leave();
      if (target) await this.#enter(target);
    } catch (error) {
      console.warn('Voice did not connect', error);
      this.#retryAt = performance.now() + RETRY_MS;
      await this.#leave();
    } finally {
      this.#busy = false;
    }
  }

  async #leave(): Promise<void> {
    const room = this.#room;
    this.#room = null;
    this.#roomName = null;
    this.#levels.clear();
    useVoice.setState({ status: 'off', talking: false, speaking: [] });
    await room?.disconnect();
  }

  async #enter(name: string): Promise<void> {
    useVoice.setState({ status: 'connecting' });
    const [{ Room, RoomEvent }, access] = await Promise.all([
      import('livekit-client'),
      api.post<{ url: string; token: string; room: string }>('/v1/voice'),
    ]);
    // The plan moved on while we asked. The next step picks up the new room.
    if (access.room !== name) return;
    const { microphone, speaker } = preferences.get();
    const room = new Room({
      webAudioMix: true,
      audioCaptureDefaults: { deviceId: microphone, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      audioOutput: { deviceId: speaker },
      publishDefaults: { dtx: true, red: true, stopMicTrackOnMute: false },
    });
    room
      .on(RoomEvent.TrackPublished, () => this.#subscribe())
      .on(RoomEvent.ParticipantConnected, () => this.#subscribe())
      // LiveKit only receives a voice. Nothing is heard until it is attached.
      .on(RoomEvent.TrackSubscribed, (track: RemoteTrack) => void track.attach())
      .on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack) => void track.detach())
      .on(RoomEvent.ActiveSpeakersChanged, (speakers) =>
        useVoice.setState({ speaking: speakers.map((s) => s.identity).filter((id) => id !== room.localParticipant.identity) }),
      )
      .on(RoomEvent.Disconnected, () => {
        if (this.#room === room) void this.#leave();
      });
    await room.connect(access.url, access.token, { autoSubscribe: false });
    this.#room = room;
    this.#roomName = name;
    useVoice.setState({ status: 'on' });
    this.#subscribe();
    await this.#microphone();
  }

  /** Listens only to people in the plan, and lets only them listen to us. */
  #subscribe(): void {
    const room = this.#room;
    if (!room) return;
    const allowed = new Set(this.#roomName === this.#wanted.room ? this.#wanted.peers.map((p) => p.id) : []);
    room.localParticipant.setTrackSubscriptionPermissions(
      false,
      [...allowed].map((participantIdentity) => ({ participantIdentity, allowAll: true })),
    );
    room.remoteParticipants.forEach((participant: RemoteParticipant) => {
      const listen = allowed.has(participant.identity) || (this.#levels.get(participant.identity) ?? 0) > 0.02;
      participant.trackPublications.forEach((publication: RemoteTrackPublication) => {
        if (publication.isDesired !== listen) publication.setSubscribed(listen);
      });
    });
  }

  async #microphone(): Promise<void> {
    const room = this.#room;
    if (!room) return;
    const open = preferences.get().voiceMode === 'open' || this.#talkKey;
    try {
      if (room.localParticipant.isMicrophoneEnabled !== open) await room.localParticipant.setMicrophoneEnabled(open);
      useVoice.setState({ talking: open, status: 'on' });
    } catch {
      useVoice.setState({ talking: false, status: 'no-microphone' });
    }
  }

  async #useDevices(): Promise<void> {
    const { microphone, speaker } = preferences.get();
    await this.#room?.switchActiveDevice('audioinput', microphone).catch(() => {});
    await this.#room?.switchActiveDevice('audiooutput', speaker).catch(() => {});
  }

  #step(): void {
    void this.#follow();
    const room = this.#room;
    if (!room) return;
    const { voiceVolume, playerVolume } = preferences.get();
    const targets = new Map(this.#wanted.peers.map((p) => [p.id, p.volume]));
    let left = false;
    room.remoteParticipants.forEach((participant) => {
      const id = participant.identity;
      const before = this.#levels.get(id) ?? 0;
      const target = this.#roomName === this.#wanted.room ? (targets.get(id) ?? 0) : 0;
      if (before === target) return;
      const next = Math.abs(target - before) < 0.02 ? target : before + (target - before) * EASE;
      if (next === 0 && before > 0) left = true;
      this.#levels.set(id, next);
    });
    room.remoteParticipants.forEach((participant) => {
      const level = this.#levels.get(participant.identity) ?? 0;
      participant.setVolume(level * voiceVolume * (playerVolume[participant.identity] ?? 1));
    });
    if (left) this.#subscribe();
  }
}

export const voice = new Voice();
