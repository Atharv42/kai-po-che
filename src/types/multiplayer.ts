import type {
  ControlTactic,
  CustomKiteDesign,
  FirkiId,
  KiteId,
  ManjhaId,
  ThemeId,
} from './game';

export type RoomStatus =
  | 'lobby'
  | 'countdown'
  | 'playing'
  | 'round_end'
  | 'match_end'
  | 'paused_disconnect';

export type MatchFormat = 'single' | 'bo3';
export type PlayerSlot = 0 | 1;
export type QuickCalloutText = 'Kheech!' | 'Dheel De!' | 'Aaja!' | 'Kai Po Che!';

export const QUICK_CALLOUTS: QuickCalloutText[] = [
  'Kheech!',
  'Dheel De!',
  'Aaja!',
  'Kai Po Che!',
];

export const DUAL_ANCHOR_POS: Record<PlayerSlot, { x: number; y: number; spawnX: number; spawnY: number }> = {
  0: { x: 358, y: 646, spawnX: 392, spawnY: 280 },
  1: { x: 922, y: 646, spawnX: 888, spawnY: 280 },
};

export interface PlayerLoadout {
  kiteId: KiteId;
  manjhaId: ManjhaId;
  firkiId: FirkiId;
  customDesign?: CustomKiteDesign;
}

export interface ServerStatsPayload {
  onlineCount: number;
  queueingCount: number;
  activeRooms: number;
}

export interface QueueMatchedPayload {
  code: string;
  slot: PlayerSlot;
  room: RoomStatePayload;
  opponentName: string;
}

export interface RoomPlayerInfo {
  slot: PlayerSlot;
  clientId: string;
  nickname: string;
  loadout: PlayerLoadout;
  ready: boolean;
  connected: boolean;
  roundWins: number;
  cuts: number;
  dheelWins: number;
  rematchReady: boolean;
  pingMs: number;
}

export interface RoomStatePayload {
  code: string;
  status: RoomStatus;
  themeId: ThemeId;
  format: MatchFormat;
  roundNumber: number;
  maxWins: number;
  hostSlot: PlayerSlot;
  players: [RoomPlayerInfo | null, RoomPlayerInfo | null];
  countdownSec: number;
  disconnectSlot: PlayerSlot | null;
  disconnectCountdownSec: number;
  serverTime: number;
}

export interface NetWindPayload {
  angle: number;
  speed: number;
  baseSpeed: number;
  gustIntensity: number;
  gustPhase: number;
  time: number;
  serverTime: number;
}

/**
 * Compact 25-30 Hz player flight + string snapshot.
 * `pts` is flat rounded world coordinates [x0, y0, x1, y1, ...].
 */
export interface KiteNetSnapshot {
  slot: PlayerSlot;
  seq: number;
  clientTime: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  tactic: ControlTactic;
  tension: number;
  activeLength: number;
  pts: number[];
}

export interface PechContactReport {
  seg0: number;
  seg1: number;
  x: number;
  y: number;
  angleDiff: number;
}

export interface ServerPechPayload {
  active: boolean;
  x: number;
  y: number;
  seg0: number;
  seg1: number;
  angleDiff: number;
  relativeSpeed: number;
  integrity0: number;
  integrity1: number;
  heat0: number;
  heat1: number;
  tactic0: ControlTactic;
  tactic1: ControlTactic;
  dheelCounterSlot: PlayerSlot | null;
  duration: number;
}

export interface PechResolvedPayload {
  winnerSlot: PlayerSlot;
  loserSlot: PlayerSlot;
  cutX: number;
  cutY: number;
  segIndex: number;
  selfSnap: boolean;
  wonWithDheel: boolean;
  pechDuration: number;
  roundNumber: number;
  scores: [number, number];
  longestPechSec: number;
  matchOver: boolean;
  matchWinnerSlot: PlayerSlot | null;
  reason: string;
  coinsAwarded: [number, number];
}

export interface CalloutBroadcastPayload {
  slot: PlayerSlot;
  nickname: string;
  text: QuickCalloutText;
  serverTime: number;
}

export interface RoundStartPayload {
  roundNumber: number;
  themeId: ThemeId;
  format: MatchFormat;
  scores: [number, number];
  wind: NetWindPayload;
  serverTime: number;
}

export interface RoomActionResult {
  ok: boolean;
  error?: string;
  code?: string;
  slot?: PlayerSlot;
  room?: RoomStatePayload;
}
