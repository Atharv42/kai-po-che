import { io, type Socket } from 'socket.io-client';
import type { ThemeId } from '../types/game';
import type {
  CalloutBroadcastPayload,
  KiteNetSnapshot,
  MatchFormat,
  NetWindPayload,
  PechContactReport,
  PechResolvedPayload,
  PlayerLoadout,
  QueueMatchedPayload,
  QuickCalloutText,
  RoomActionResult,
  RoomStatePayload,
  RoundStartPayload,
  ServerPechPayload,
  ServerStatsPayload,
} from '../types/multiplayer';

export interface SocketListeners {
  onConnectionChange?: (connected: boolean) => void;
  onServerStats?: (stats: ServerStatsPayload) => void;
  onQueueMatched?: (payload: QueueMatchedPayload) => void;
  onRoomState?: (room: RoomStatePayload) => void;
  onRoundStart?: (payload: RoundStartPayload) => void;
  onWindSync?: (wind: NetWindPayload) => void;
  onOpponentState?: (snap: KiteNetSnapshot) => void;
  onPechState?: (pech: ServerPechPayload | { active: false }) => void;
  onPechResolved?: (payload: PechResolvedPayload) => void;
  onCallout?: (payload: CalloutBroadcastPayload) => void;
  onPing?: (rttMs: number) => void;
}

function resolveSocketUrl(): string {
  const configured = import.meta.env.VITE_SOCKET_URL as string | undefined;
  if (configured && configured.trim().length > 0) {
    return configured.trim();
  }
  if (typeof window !== 'undefined') {
    const proto = window.location.protocol === 'https:' ? 'https:' : 'http:';
    const host = window.location.hostname || '127.0.0.1';
    return `${proto}//${host}:3001`;
  }
  return 'http://127.0.0.1:3001';
}

export class MultiplayerClient {
  private socket: Socket | null = null;
  private listeners: SocketListeners = {};
  private pingTimer: number | null = null;
  private rttMs = 0;

  public getPingMs(): number {
    return this.rttMs;
  }

  public isConnected(): boolean {
    return Boolean(this.socket?.connected);
  }

  public connect(listeners: SocketListeners): void {
    this.listeners = listeners;
    if (this.socket) {
      if (!this.socket.connected) this.socket.connect();
      return;
    }

    const url = resolveSocketUrl();
    const socket = io(url, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 12,
      reconnectionDelay: 600,
    });
    this.socket = socket;

    socket.on('connect', () => {
      this.listeners.onConnectionChange?.(true);
      this.sendPing();
    });

    socket.on('disconnect', () => {
      this.listeners.onConnectionChange?.(false);
    });

    socket.on('server:stats', (stats: ServerStatsPayload) => {
      this.listeners.onServerStats?.(stats);
    });

    socket.on('queue:matched', (payload: QueueMatchedPayload) => {
      this.listeners.onQueueMatched?.(payload);
    });

    socket.on('room:state', (room: RoomStatePayload) => {
      this.listeners.onRoomState?.(room);
    });

    socket.on('round:start', (payload: RoundStartPayload) => {
      this.listeners.onRoundStart?.(payload);
    });

    socket.on('wind:sync', (wind: NetWindPayload) => {
      this.listeners.onWindSync?.(wind);
    });

    socket.on('opponent:state', (snap: KiteNetSnapshot) => {
      this.listeners.onOpponentState?.(snap);
    });

    socket.on('pech:state', (pech: ServerPechPayload | { active: false }) => {
      this.listeners.onPechState?.(pech);
    });

    socket.on('pech:resolved', (payload: PechResolvedPayload) => {
      this.listeners.onPechResolved?.(payload);
    });

    socket.on('match:callout', (payload: CalloutBroadcastPayload) => {
      this.listeners.onCallout?.(payload);
    });

    socket.on('net:pong', (payload: { ts: number }) => {
      if (typeof payload?.ts === 'number') {
        this.rttMs = Math.max(1, Math.round(performance.now() - payload.ts));
        this.listeners.onPing?.(this.rttMs);
      }
    });

    this.pingTimer = window.setInterval(() => this.sendPing(), 2000);
  }

  private sendPing(): void {
    if (!this.socket?.connected) return;
    this.socket.emit('net:ping', { ts: performance.now(), rttMs: this.rttMs });
  }

  public createRoom(
    clientId: string,
    nickname: string,
    loadout: PlayerLoadout
  ): Promise<RoomActionResult> {
    return new Promise((resolve) => {
      if (!this.socket) {
        resolve({ ok: false, error: 'Not connected to multiplayer server.' });
        return;
      }
      const timeout = window.setTimeout(() => {
        resolve({ ok: false, error: 'Server timed out. Is the Socket.io server running?' });
      }, 6000);

      this.socket.emit(
        'room:create',
        { clientId, nickname, loadout },
        (res: RoomActionResult) => {
          window.clearTimeout(timeout);
          resolve(res);
        }
      );
    });
  }

  public joinRoom(
    code: string,
    clientId: string,
    nickname: string,
    loadout: PlayerLoadout
  ): Promise<RoomActionResult> {
    return new Promise((resolve) => {
      if (!this.socket) {
        resolve({ ok: false, error: 'Not connected to multiplayer server.' });
        return;
      }
      const timeout = window.setTimeout(() => {
        resolve({ ok: false, error: 'Server timed out. Check your connection.' });
      }, 6000);

      this.socket.emit(
        'room:join',
        { code, clientId, nickname, loadout },
        (res: RoomActionResult) => {
          window.clearTimeout(timeout);
          resolve(res);
        }
      );
    });
  }

  public updateSettings(settings: { themeId?: ThemeId; format?: MatchFormat }): void {
    this.socket?.emit('room:settings', settings);
  }

  public updateProfile(nickname: string, loadout: PlayerLoadout): void {
    this.socket?.emit('room:profile', { nickname, loadout });
  }

  public setReady(ready: boolean): void {
    this.socket?.emit('room:ready', { ready });
  }

  public voteRematch(): void {
    this.socket?.emit('room:rematch');
  }

  public leaveRoom(): void {
    this.socket?.emit('room:leave');
  }

  public joinQueue(clientId: string, nickname: string, loadout: PlayerLoadout): Promise<boolean> {
    return new Promise((resolve) => {
      if (!this.socket?.connected) {
        resolve(false);
        return;
      }
      this.socket.emit(
        'queue:join',
        { clientId, nickname, loadout },
        (res: { ok?: boolean }) => resolve(Boolean(res?.ok))
      );
    });
  }

  public leaveQueue(): void {
    this.socket?.emit('queue:leave');
  }

  public sendPlayerState(snap: KiteNetSnapshot): void {
    if (!this.socket?.connected) return;
    this.socket.emit('player:state', snap);
  }

  public reportPechContact(report: PechContactReport): void {
    if (!this.socket?.connected) return;
    this.socket.emit('pech:contact', report);
  }

  public sendCallout(text: QuickCalloutText): void {
    if (!this.socket?.connected) return;
    this.socket.emit('match:callout', { text });
  }

  public disconnect(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    this.socket?.disconnect();
    this.socket = null;
  }
}
