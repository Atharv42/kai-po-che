import { FIRKI_CATALOG, KITE_CATALOG, MANJHA_CATALOG } from '../src/data/catalog.ts';
import type { CustomKiteDesign, KitePatternStyle, KiteTailStyle, ThemeId } from '../src/types/game.ts';
import type {
  MatchFormat,
  PlayerLoadout,
  PlayerSlot,
  RoomPlayerInfo,
  RoomStatePayload,
  RoomStatus,
} from '../src/types/multiplayer.ts';
import {
  createInitialMatchState,
  type ServerMatchState,
} from './matchSimulation.ts';

export interface ServerRoomPlayer extends RoomPlayerInfo {
  socketId: string | null;
}

export interface ServerRoom {
  code: string;
  status: RoomStatus;
  themeId: ThemeId;
  format: MatchFormat;
  roundNumber: number;
  hostSlot: PlayerSlot;
  players: [ServerRoomPlayer | null, ServerRoomPlayer | null];
  countdownSec: number;
  disconnectSlot: PlayerSlot | null;
  disconnectCountdownSec: number;
  statusBeforeDisconnect: RoomStatus | null;
  roundEndTimer: number;
  countdownAccum: number;
  disconnectAccum: number;
  lastCalloutAt: [number, number];
  sim: ServerMatchState;
  lastActivityAt: number;
}

const VALID_THEMES: Set<ThemeId> = new Set(['ahmedabad', 'delhi', 'jaipur']);
const VALID_PATTERNS: Set<KitePatternStyle> = new Set([
  'diamond',
  'stripes',
  'sunburst',
  'polka',
  'tricolor',
]);
const VALID_TAILS: Set<KiteTailStyle> = new Set(['ribbon', 'tassels', 'lantern']);

function sanitizeNickname(raw: string | undefined, slot: PlayerSlot): string {
  const cleaned = (raw ?? '').replace(/[^\w\s-]/g, '').trim().slice(0, 16);
  if (cleaned.length > 0) return cleaned;
  return slot === 0 ? 'Player 1' : 'Player 2';
}

function sanitizeCustomDesign(raw: Partial<CustomKiteDesign> | undefined): CustomKiteDesign | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const hexOk = (c: unknown): c is string =>
    typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c);
  return {
    primaryColor: hexOk(raw.primaryColor) ? raw.primaryColor : '#f97316',
    secondaryColor: hexOk(raw.secondaryColor) ? raw.secondaryColor : '#fde047',
    pattern: raw.pattern && VALID_PATTERNS.has(raw.pattern) ? raw.pattern : 'diamond',
    tailStyle: raw.tailStyle && VALID_TAILS.has(raw.tailStyle) ? raw.tailStyle : 'ribbon',
    slogan:
      typeof raw.slogan === 'string'
        ? raw.slogan.replace(/[^\w\s!?.-]/g, '').trim().slice(0, 12)
        : '',
  };
}

export function sanitizeLoadout(raw: Partial<PlayerLoadout> | undefined): PlayerLoadout {
  const kiteId = raw?.kiteId && raw.kiteId in KITE_CATALOG ? raw.kiteId : 'patang';
  const manjhaId = raw?.manjhaId && raw.manjhaId in MANJHA_CATALOG ? raw.manjhaId : 'saddi';
  const firkiId = raw?.firkiId && raw.firkiId in FIRKI_CATALOG ? raw.firkiId : 'bamboo';
  const customDesign = sanitizeCustomDesign(raw?.customDesign);
  return customDesign
    ? { kiteId, manjhaId, firkiId, customDesign }
    : { kiteId, manjhaId, firkiId };
}

export class RoomManager {
  private rooms = new Map<string, ServerRoom>();
  private socketToRoom = new Map<string, { code: string; slot: PlayerSlot }>();

  public getRoomCount(): number {
    return this.rooms.size;
  }

  public getAllRooms(): IterableIterator<ServerRoom> {
    return this.rooms.values();
  }

  public getRoom(code: string): ServerRoom | undefined {
    return this.rooms.get(code.trim());
  }

  public getBySocket(socketId: string): { room: ServerRoom; slot: PlayerSlot } | null {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return null;
    const room = this.rooms.get(ref.code);
    if (!room) {
      this.socketToRoom.delete(socketId);
      return null;
    }
    return { room, slot: ref.slot };
  }

  private generateCode(): string {
    for (let attempt = 0; attempt < 1000; attempt++) {
      const code = String(Math.floor(1000 + Math.random() * 9000));
      if (!this.rooms.has(code)) return code;
    }
    // Fallback rare exhaustion guard
    return String(Date.now()).slice(-4);
  }

  public createRoom(
    socketId: string,
    clientId: string,
    nickname: string | undefined,
    loadout: Partial<PlayerLoadout> | undefined
  ): ServerRoom {
    // Leave any previous room this socket belonged to
    this.leaveRoom(socketId);

    const code = this.generateCode();
    const host: ServerRoomPlayer = {
      slot: 0,
      clientId,
      socketId,
      nickname: sanitizeNickname(nickname, 0),
      loadout: sanitizeLoadout(loadout),
      ready: false,
      connected: true,
      roundWins: 0,
      cuts: 0,
      dheelWins: 0,
      rematchReady: false,
      pingMs: 0,
    };

    const room: ServerRoom = {
      code,
      status: 'lobby',
      themeId: 'ahmedabad',
      format: 'single',
      roundNumber: 1,
      hostSlot: 0,
      players: [host, null],
      countdownSec: 0,
      disconnectSlot: null,
      disconnectCountdownSec: 0,
      statusBeforeDisconnect: null,
      roundEndTimer: 0,
      countdownAccum: 0,
      disconnectAccum: 0,
      lastCalloutAt: [0, 0],
      sim: createInitialMatchState(),
      lastActivityAt: Date.now(),
    };

    this.rooms.set(code, room);
    this.socketToRoom.set(socketId, { code, slot: 0 });
    return room;
  }

  public joinRoom(
    codeRaw: string,
    socketId: string,
    clientId: string,
    nickname: string | undefined,
    loadout: Partial<PlayerLoadout> | undefined
  ): { ok: true; room: ServerRoom; slot: PlayerSlot; reconnected: boolean } | { ok: false; error: string } {
    const code = (codeRaw ?? '').trim();
    if (!/^\d{4}$/.test(code)) {
      return { ok: false, error: 'Enter a valid 4-digit room code.' };
    }

    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: `Room ${code} was not found.` };
    }

    // Reconnect check for matching guest clientId
    for (const slot of [0, 1] as const) {
      const p = room.players[slot];
      if (p && p.clientId === clientId) {
        if (p.socketId && p.socketId !== socketId) {
          this.socketToRoom.delete(p.socketId);
        }
        p.socketId = socketId;
        p.connected = true;
        if (nickname) p.nickname = sanitizeNickname(nickname, slot);
        if (loadout) p.loadout = sanitizeLoadout(loadout);
        this.socketToRoom.set(socketId, { code, slot });
        room.lastActivityAt = Date.now();

        if (room.status === 'paused_disconnect' && room.disconnectSlot === slot) {
          room.status = room.statusBeforeDisconnect ?? 'playing';
          room.disconnectSlot = null;
          room.disconnectCountdownSec = 0;
          room.statusBeforeDisconnect = null;
        }
        return { ok: true, room, slot, reconnected: true };
      }
    }

    // Check if an open slot is available
    const emptySlot: PlayerSlot | null =
      room.players[0] === null ? 0 : room.players[1] === null ? 1 : null;
    if (emptySlot === null) {
      return { ok: false, error: `Room ${code} is already full.` };
    }

    if (room.status !== 'lobby') {
      return { ok: false, error: `Match in room ${code} is already underway.` };
    }

    // Leave any other room first
    this.leaveRoom(socketId);

    room.players[emptySlot] = {
      slot: emptySlot,
      clientId,
      socketId,
      nickname: sanitizeNickname(nickname, emptySlot),
      loadout: sanitizeLoadout(loadout),
      ready: false,
      connected: true,
      roundWins: 0,
      cuts: 0,
      dheelWins: 0,
      rematchReady: false,
      pingMs: 0,
    };
    room.lastActivityAt = Date.now();
    this.socketToRoom.set(socketId, { code, slot: emptySlot });
    return { ok: true, room, slot: emptySlot, reconnected: false };
  }

  public updateSettings(
    socketId: string,
    settings: { themeId?: ThemeId; format?: MatchFormat }
  ): ServerRoom | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx) return null;
    const { room, slot } = ctx;
    if (slot !== room.hostSlot || room.status !== 'lobby') return null;

    if (settings.themeId && VALID_THEMES.has(settings.themeId)) {
      room.themeId = settings.themeId;
    }
    if (settings.format === 'single' || settings.format === 'bo3') {
      room.format = settings.format;
    }
    room.lastActivityAt = Date.now();
    return room;
  }

  public updatePlayerProfile(
    socketId: string,
    nickname?: string,
    loadout?: Partial<PlayerLoadout>
  ): ServerRoom | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx) return null;
    const { room, slot } = ctx;
    const p = room.players[slot];
    if (!p) return null;
    if (nickname !== undefined) p.nickname = sanitizeNickname(nickname, slot);
    if (loadout) p.loadout = sanitizeLoadout(loadout);
    room.lastActivityAt = Date.now();
    return room;
  }

  public setReady(socketId: string, ready: boolean): { room: ServerRoom; startCountdown: boolean } | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx) return null;
    const { room, slot } = ctx;
    if (room.status !== 'lobby') return null;
    const p = room.players[slot];
    if (!p) return null;
    p.ready = ready;
    room.lastActivityAt = Date.now();

    const bothHereAndReady =
      Boolean(room.players[0]?.connected && room.players[1]?.connected) &&
      Boolean(room.players[0]?.ready && room.players[1]?.ready);

    if (bothHereAndReady) {
      this.startMatchCountdown(room, true);
      return { room, startCountdown: true };
    }
    return { room, startCountdown: false };
  }

  public startMatchCountdown(room: ServerRoom, resetScores: boolean): void {
    if (resetScores) {
      room.roundNumber = 1;
      for (const p of room.players) {
        if (!p) continue;
        p.roundWins = 0;
        p.cuts = 0;
        p.dheelWins = 0;
        p.rematchReady = false;
      }
      room.sim.longestPechSec = 0;
    }
    room.status = 'countdown';
    room.countdownSec = 3;
    room.countdownAccum = 0;
    room.lastActivityAt = Date.now();
  }

  public voteRematch(socketId: string): { room: ServerRoom; startCountdown: boolean } | null {
    const ctx = this.getBySocket(socketId);
    if (!ctx) return null;
    const { room, slot } = ctx;
    if (room.status !== 'match_end') return null;
    const p = room.players[slot];
    if (!p) return null;
    p.rematchReady = true;
    room.lastActivityAt = Date.now();

    if (room.players[0]?.connected && room.players[1]?.connected && room.players[0].rematchReady && room.players[1].rematchReady) {
      this.startMatchCountdown(room, true);
      return { room, startCountdown: true };
    }
    return { room, startCountdown: false };
  }

  public leaveRoom(socketId: string): { room: ServerRoom | null; deletedCode?: string } {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return { room: null };
    this.socketToRoom.delete(socketId);

    const room = this.rooms.get(ref.code);
    if (!room) return { room: null };

    room.players[ref.slot] = null;
    room.lastActivityAt = Date.now();

    // If completely empty, delete immediately
    if (!room.players[0] && !room.players[1]) {
      this.rooms.delete(room.code);
      return { room: null, deletedCode: room.code };
    }

    // Reassign host if needed & reset to lobby safely
    const remainingSlot: PlayerSlot = room.players[0] ? 0 : 1;
    room.hostSlot = remainingSlot;
    const remaining = room.players[remainingSlot];
    if (remaining) {
      remaining.ready = false;
      remaining.rematchReady = false;
    }
    room.status = 'lobby';
    room.disconnectSlot = null;
    room.disconnectCountdownSec = 0;
    room.statusBeforeDisconnect = null;
    room.sim.pech = null;
    return { room };
  }

  public handleDisconnect(socketId: string): {
    room: ServerRoom | null;
    immediateDelete?: boolean;
    startedGrace?: boolean;
  } {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return { room: null };
    this.socketToRoom.delete(socketId);

    const room = this.rooms.get(ref.code);
    if (!room) return { room: null };
    const p = room.players[ref.slot];
    if (!p) return { room: null };

    // If still in lobby or match_end, clean slot immediately
    if (room.status === 'lobby' || room.status === 'match_end') {
      p.connected = false;
      p.socketId = null;
      p.ready = false;
      p.rematchReady = false;
      if (room.status === 'lobby') {
        room.players[ref.slot] = null;
        if (!room.players[0] && !room.players[1]) {
          this.rooms.delete(room.code);
          return { room: null, immediateDelete: true };
        }
        room.hostSlot = room.players[0] ? 0 : 1;
      } else if (!room.players[0]?.connected && !room.players[1]?.connected) {
        this.rooms.delete(room.code);
        return { room: null, immediateDelete: true };
      }
      return { room };
    }

    // Active match disconnect -> 10-second reconnect countdown!
    p.connected = false;
    p.socketId = null;
    room.lastActivityAt = Date.now();

    if (!room.players[0]?.connected && !room.players[1]?.connected) {
      this.rooms.delete(room.code);
      return { room: null, immediateDelete: true };
    }

    if (room.status !== 'paused_disconnect') {
      room.statusBeforeDisconnect = room.status;
      room.status = 'paused_disconnect';
      room.disconnectSlot = ref.slot;
      room.disconnectCountdownSec = 10;
      room.disconnectAccum = 0;
    }
    return { room, startedGrace: true };
  }

  public deleteRoom(code: string): void {
    const room = this.rooms.get(code);
    if (!room) return;
    for (const p of room.players) {
      if (p?.socketId) this.socketToRoom.delete(p.socketId);
    }
    this.rooms.delete(code);
  }

  public sweepStaleRooms(maxIdleMs = 30 * 60 * 1000): void {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      const anyConnected = Boolean(room.players[0]?.connected || room.players[1]?.connected);
      if (!anyConnected || now - room.lastActivityAt > maxIdleMs) {
        this.deleteRoom(code);
      }
    }
  }

  public serialize(room: ServerRoom): RoomStatePayload {
    const mapPlayer = (p: ServerRoomPlayer | null): RoomPlayerInfo | null => {
      if (!p) return null;
      return {
        slot: p.slot,
        clientId: p.clientId,
        nickname: p.nickname,
        loadout: p.loadout,
        ready: p.ready,
        connected: p.connected,
        roundWins: p.roundWins,
        cuts: p.cuts,
        dheelWins: p.dheelWins,
        rematchReady: p.rematchReady,
        pingMs: p.pingMs,
      };
    };

    return {
      code: room.code,
      status: room.status,
      themeId: room.themeId,
      format: room.format,
      roundNumber: room.roundNumber,
      maxWins: room.format === 'bo3' ? 2 : 1,
      hostSlot: room.hostSlot,
      players: [mapPlayer(room.players[0]), mapPlayer(room.players[1])],
      countdownSec: room.countdownSec,
      disconnectSlot: room.disconnectSlot,
      disconnectCountdownSec: room.disconnectCountdownSec,
      serverTime: Date.now(),
    };
  }
}
