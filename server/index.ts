import http from 'node:http';
import { Server } from 'socket.io';
import type { ThemeId } from '../src/types/game.ts';
import type {
  CalloutBroadcastPayload,
  KiteNetSnapshot,
  MatchFormat,
  PechContactReport,
  PechResolvedPayload,
  PlayerLoadout,
  PlayerSlot,
  QueueMatchedPayload,
  QuickCalloutText,
  RoomActionResult,
  RoundStartPayload,
  ServerStatsPayload,
} from '../src/types/multiplayer.ts';
import { QUICK_CALLOUTS } from '../src/types/multiplayer.ts';
import { Matchmaker } from './matchmaker.ts';
import {
  ingestPlayerSnapshot,
  resetRoundSimulation,
  stepServerPech,
  stepServerWind,
  tryStartPech,
} from './matchSimulation.ts';
import { RoomManager, type ServerRoom } from './roomManager.ts';

const PORT = Number(process.env.PORT ?? 3001);
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN ?? '*';

const httpServer = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, service: 'kai-po-che-socket' }));
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('Kai Po Che! Chhat Duel Socket.io Server');
});

const io = new Server(httpServer, {
  cors: {
    origin: CLIENT_ORIGIN === '*' ? true : CLIENT_ORIGIN.split(','),
    methods: ['GET', 'POST'],
  },
  pingInterval: 5000,
  pingTimeout: 8000,
});

const rooms = new RoomManager();
const matchmaker = new Matchmaker();
const ALLOWED_CALLOUTS = new Set<QuickCalloutText>(QUICK_CALLOUTS);

function emitServerStats(): void {
  const stats: ServerStatsPayload = {
    onlineCount: io.engine.clientsCount,
    queueingCount: matchmaker.size(),
    activeRooms: rooms.getRoomCount(),
  };
  io.emit('server:stats', stats);
}

function tryPairQueue(): void {
  while (matchmaker.size() >= 2) {
    const pair = matchmaker.popMatchPair();
    if (!pair) break;
    const s0 = io.sockets.sockets.get(pair.p0.socketId);
    const s1 = io.sockets.sockets.get(pair.p1.socketId);
    // Skip disconnected sockets cleanly by re-queueing any still-alive partner
    if (!s0 && s1) {
      matchmaker.enqueue(pair.p1);
      continue;
    }
    if (s0 && !s1) {
      matchmaker.enqueue(pair.p0);
      continue;
    }
    if (!s0 || !s1) continue;

    const room = rooms.createRoom(
      pair.p0.socketId,
      pair.p0.clientId,
      pair.p0.nickname,
      pair.p0.loadout
    );
    room.themeId = pair.themeId;
    room.format = 'single';
    const joined = rooms.joinRoom(
      room.code,
      pair.p1.socketId,
      pair.p1.clientId,
      pair.p1.nickname,
      pair.p1.loadout
    );
    if (!joined.ok) {
      rooms.deleteRoom(room.code);
      continue;
    }

    void s0.join(room.code);
    void s1.join(room.code);

    if (room.players[0]) room.players[0].ready = true;
    if (room.players[1]) room.players[1].ready = true;
    rooms.startMatchCountdown(room, true);

    const serialized = rooms.serialize(room);
    const match0: QueueMatchedPayload = {
      code: room.code,
      slot: 0,
      room: serialized,
      opponentName: room.players[1]?.nickname ?? 'Opponent',
    };
    const match1: QueueMatchedPayload = {
      code: room.code,
      slot: 1,
      room: serialized,
      opponentName: room.players[0]?.nickname ?? 'Opponent',
    };
    s0.emit('queue:matched', match0);
    s1.emit('queue:matched', match1);
    emitRoomState(room);
    emitServerStats();
  }
}

function emitRoomState(room: ServerRoom): void {
  io.to(room.code).emit('room:state', rooms.serialize(room));
}

function startRound(room: ServerRoom): void {
  room.status = 'playing';
  resetRoundSimulation(room.sim);
  const wind = stepServerWind(room.sim, 0);
  const payload: RoundStartPayload = {
    roundNumber: room.roundNumber,
    themeId: room.themeId,
    format: room.format,
    scores: [room.players[0]?.roundWins ?? 0, room.players[1]?.roundWins ?? 0],
    wind,
    serverTime: Date.now(),
  };
  emitRoomState(room);
  io.to(room.code).emit('round:start', payload);
}

io.on('connection', (socket) => {
  emitServerStats();

  socket.on(
    'queue:join',
    (
      payload: { clientId: string; nickname?: string; loadout?: Partial<PlayerLoadout> },
      ack?: (res: { ok: boolean }) => void
    ) => {
      // Leave any existing room before entering public matchmaking
      const prev = rooms.leaveRoom(socket.id);
      if (prev.room) emitRoomState(prev.room);

      matchmaker.enqueue({
        socketId: socket.id,
        clientId: payload?.clientId || socket.id,
        nickname: payload?.nickname ?? '',
        loadout: payload?.loadout,
        joinedAt: Date.now(),
      });
      ack?.({ ok: true });
      emitServerStats();
      tryPairQueue();
    }
  );

  socket.on('queue:leave', () => {
    if (matchmaker.removeBySocket(socket.id)) {
      emitServerStats();
    }
  });

  socket.on(
    'room:create',
    (
      payload: { clientId: string; nickname?: string; loadout?: Partial<PlayerLoadout> },
      ack?: (res: RoomActionResult) => void
    ) => {
      matchmaker.removeBySocket(socket.id);
      const clientId = payload?.clientId || socket.id;
      const room = rooms.createRoom(socket.id, clientId, payload?.nickname, payload?.loadout);
      void socket.join(room.code);
      const serialized = rooms.serialize(room);
      ack?.({ ok: true, code: room.code, slot: 0, room: serialized });
      emitRoomState(room);
      emitServerStats();
    }
  );

  socket.on(
    'room:join',
    (
      payload: {
        code: string;
        clientId: string;
        nickname?: string;
        loadout?: Partial<PlayerLoadout>;
      },
      ack?: (res: RoomActionResult) => void
    ) => {
      const clientId = payload?.clientId || socket.id;
      const result = rooms.joinRoom(
        payload?.code,
        socket.id,
        clientId,
        payload?.nickname,
        payload?.loadout
      );
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }
      void socket.join(result.room.code);
      const serialized = rooms.serialize(result.room);
      ack?.({ ok: true, code: result.room.code, slot: result.slot, room: serialized });
      emitRoomState(result.room);
    }
  );

  socket.on(
    'room:settings',
    (payload: { themeId?: ThemeId; format?: MatchFormat }) => {
      const room = rooms.updateSettings(socket.id, payload ?? {});
      if (room) emitRoomState(room);
    }
  );

  socket.on(
    'room:profile',
    (payload: { nickname?: string; loadout?: Partial<PlayerLoadout> }) => {
      const room = rooms.updatePlayerProfile(socket.id, payload?.nickname, payload?.loadout);
      if (room) emitRoomState(room);
    }
  );

  socket.on('room:ready', (payload: { ready: boolean }) => {
    const res = rooms.setReady(socket.id, Boolean(payload?.ready));
    if (res) emitRoomState(res.room);
  });

  socket.on('room:rematch', () => {
    const res = rooms.voteRematch(socket.id);
    if (res) emitRoomState(res.room);
  });

  socket.on('room:leave', () => {
    const ref = rooms.getBySocket(socket.id);
    if (!ref) return;
    const code = ref.room.code;
    void socket.leave(code);
    const { room } = rooms.leaveRoom(socket.id);
    if (room) emitRoomState(room);
  });

  socket.on('player:state', (snap: KiteNetSnapshot) => {
    const ref = rooms.getBySocket(socket.id);
    if (!ref) return;
    const { room, slot } = ref;
    if (room.status !== 'playing' && room.status !== 'countdown') return;
    if (!snap || !Array.isArray(snap.pts)) return;
    ingestPlayerSnapshot(room.sim, slot, snap);
    room.lastActivityAt = Date.now();
    // Relay immediately to opponent with zero queuing
    socket.to(room.code).emit('opponent:state', { ...snap, slot });
  });

  socket.on('pech:contact', (report: PechContactReport) => {
    const ref = rooms.getBySocket(socket.id);
    if (!ref) return;
    const { room } = ref;
    if (room.status !== 'playing') return;
    if (!report || typeof report.x !== 'number' || typeof report.y !== 'number') return;
    if (tryStartPech(room.sim, report)) {
      const p = room.sim.pech;
      if (p) {
        io.to(room.code).emit('pech:state', {
          active: true,
          x: Math.round(p.x),
          y: Math.round(p.y),
          seg0: p.seg0,
          seg1: p.seg1,
          angleDiff: p.angleDiff,
          relativeSpeed: p.relativeSpeed,
          integrity0: p.integrity0,
          integrity1: p.integrity1,
          heat0: p.heat0,
          heat1: p.heat1,
          tactic0: room.sim.snapshots[0]?.tactic ?? 'neutral',
          tactic1: room.sim.snapshots[1]?.tactic ?? 'neutral',
          dheelCounterSlot: p.dheelCounterSlot,
          duration: p.duration,
        });
      }
    }
  });

  socket.on('match:callout', (payload: { text: QuickCalloutText }) => {
    const ref = rooms.getBySocket(socket.id);
    if (!ref) return;
    const { room, slot } = ref;
    if (!payload?.text || !ALLOWED_CALLOUTS.has(payload.text)) return;
    const now = Date.now();
    if (now - room.lastCalloutAt[slot] < 950) return;
    room.lastCalloutAt[slot] = now;
    const sender = room.players[slot];
    const msg: CalloutBroadcastPayload = {
      slot,
      nickname: sender?.nickname ?? `Player ${slot + 1}`,
      text: payload.text,
      serverTime: now,
    };
    io.to(room.code).emit('match:callout', msg);
  });

  socket.on('net:ping', (payload: { ts: number; rttMs?: number }) => {
    const ref = rooms.getBySocket(socket.id);
    if (ref && typeof payload?.rttMs === 'number' && payload.rttMs >= 0 && payload.rttMs < 5000) {
      const p = ref.room.players[ref.slot];
      if (p) p.pingMs = Math.round(payload.rttMs);
    }
    socket.emit('net:pong', { ts: payload?.ts ?? Date.now() });
  });

  socket.on('disconnect', () => {
    matchmaker.removeBySocket(socket.id);
    const { room } = rooms.handleDisconnect(socket.id);
    if (room) emitRoomState(room);
    emitServerStats();
  });
});

// 20 Hz Authoritative Simulation & Timers Loop
const TICK_MS = 50;
let windBroadcastAccum = 0;
let statsBroadcastAccum = 0;
let sweepAccum = 0;

const tickInterval = setInterval(() => {
  const dt = TICK_MS / 1000;
  windBroadcastAccum += dt;
  const shouldBroadcastWind = windBroadcastAccum >= 0.25;
  if (shouldBroadcastWind) windBroadcastAccum = 0;

  statsBroadcastAccum += dt;
  if (statsBroadcastAccum >= 4.0) {
    statsBroadcastAccum = 0;
    emitServerStats();
  }

  sweepAccum += dt;
  if (sweepAccum >= 60) {
    sweepAccum = 0;
    rooms.sweepStaleRooms();
  }

  for (const room of rooms.getAllRooms()) {
    // 1. Disconnect 10-second reconnect countdown
    if (room.status === 'paused_disconnect') {
      room.disconnectAccum += dt;
      if (room.disconnectAccum >= 1.0) {
        room.disconnectAccum -= 1.0;
        room.disconnectCountdownSec = Math.max(0, room.disconnectCountdownSec - 1);
        emitRoomState(room);

        if (room.disconnectCountdownSec <= 0) {
          const loserSlot = room.disconnectSlot ?? 0;
          const winnerSlot: PlayerSlot = loserSlot === 0 ? 1 : 0;
          const winner = room.players[winnerSlot];
          if (winner) {
            winner.roundWins = room.format === 'bo3' ? 2 : 1;
          }
          room.status = 'match_end';
          room.disconnectSlot = null;
          room.statusBeforeDisconnect = null;
          const resolved: PechResolvedPayload = {
            winnerSlot,
            loserSlot,
            cutX: 640,
            cutY: 280,
            segIndex: 8,
            selfSnap: false,
            wonWithDheel: false,
            pechDuration: 0,
            roundNumber: room.roundNumber,
            scores: [room.players[0]?.roundWins ?? 0, room.players[1]?.roundWins ?? 0],
            longestPechSec: room.sim.longestPechSec,
            matchOver: true,
            matchWinnerSlot: winnerSlot,
            reason: 'Opponent disconnected — victory awarded!',
            coinsAwarded: winnerSlot === 0 ? [90, 0] : [0, 90],
          };
          emitRoomState(room);
          io.to(room.code).emit('pech:resolved', resolved);
        }
      }
      continue;
    }

    // 2. Synced 3-2-1 Countdown
    if (room.status === 'countdown') {
      room.countdownAccum += dt;
      if (room.countdownAccum >= 1.0) {
        room.countdownAccum -= 1.0;
        room.countdownSec = Math.max(0, room.countdownSec - 1);
        if (room.countdownSec <= 0) {
          startRound(room);
        } else {
          emitRoomState(room);
        }
      }
      continue;
    }

    // 3. Round-End Cut-Cam pause before next Best-of-3 round
    if (room.status === 'round_end') {
      room.roundEndTimer -= dt;
      if (room.roundEndTimer <= 0) {
        room.roundNumber += 1;
        room.status = 'countdown';
        room.countdownSec = 3;
        room.countdownAccum = 0;
        emitRoomState(room);
      }
      continue;
    }

    // 4. Live Match authoritative wind + Pech resolution
    if (room.status === 'playing') {
      const windPayload = stepServerWind(room.sim, dt);
      if (shouldBroadcastWind) {
        io.to(room.code).emit('wind:sync', windPayload);
      }

      const m0 = room.players[0]?.loadout.manjhaId ?? 'saddi';
      const m1 = room.players[1]?.loadout.manjhaId ?? 'saddi';
      const pechRes = stepServerPech(room.sim, m0, m1, dt);

      if (pechRes.ended) {
        if (pechRes.disengaged) {
          io.to(room.code).emit('pech:state', { active: false });
        } else if (pechRes.winnerSlot !== undefined && pechRes.loserSlot !== undefined) {
          const winner = room.players[pechRes.winnerSlot];
          if (winner) {
            winner.roundWins += 1;
            winner.cuts += 1;
            if (pechRes.wonWithDheel) winner.dheelWins += 1;
          }
          const maxWins = room.format === 'bo3' ? 2 : 1;
          const s0 = room.players[0]?.roundWins ?? 0;
          const s1 = room.players[1]?.roundWins ?? 0;
          const matchOver = s0 >= maxWins || s1 >= maxWins;
          const matchWinnerSlot: PlayerSlot | null = matchOver
            ? s0 >= maxWins
              ? 0
              : 1
            : null;

          const p0Coins = matchOver
            ? (matchWinnerSlot === 0 ? 85 : 25) + (room.players[0]?.cuts ?? 0) * 25 + (room.players[0]?.dheelWins ?? 0) * 15
            : 0;
          const p1Coins = matchOver
            ? (matchWinnerSlot === 1 ? 85 : 25) + (room.players[1]?.cuts ?? 0) * 25 + (room.players[1]?.dheelWins ?? 0) * 15
            : 0;

          if (matchOver) {
            room.status = 'match_end';
            for (const p of room.players) {
              if (p) p.rematchReady = false;
            }
          } else {
            room.status = 'round_end';
            room.roundEndTimer = 2.4;
          }

          const resolved: PechResolvedPayload = {
            winnerSlot: pechRes.winnerSlot,
            loserSlot: pechRes.loserSlot,
            cutX: pechRes.cutX ?? 640,
            cutY: pechRes.cutY ?? 280,
            segIndex: pechRes.segIndex ?? 8,
            selfSnap: Boolean(pechRes.selfSnap),
            wonWithDheel: Boolean(pechRes.wonWithDheel),
            pechDuration: pechRes.pechDuration ?? 0,
            roundNumber: room.roundNumber,
            scores: [s0, s1],
            longestPechSec: room.sim.longestPechSec,
            matchOver,
            matchWinnerSlot,
            reason: pechRes.selfSnap
              ? `${room.players[pechRes.loserSlot]?.nickname ?? 'Rival'} over-pulled past tensile limit!`
              : pechRes.wonWithDheel
                ? `${winner?.nickname ?? 'Winner'} burned through with a Dheel counter!`
                : `${winner?.nickname ?? 'Winner'} sliced cleanly through the line!`,
            coinsAwarded: [p0Coins, p1Coins],
          };
          io.to(room.code).emit('pech:resolved', resolved);
          emitRoomState(room);
        }
      } else if (pechRes.payload) {
        io.to(room.code).emit('pech:state', pechRes.payload);
      }
    }
  }
}, TICK_MS);

function shutdown(): void {
  clearInterval(tickInterval);
  io.close(() => {
    httpServer.close(() => process.exit(0));
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`[kai-po-che] Chhat Duel Socket.io server listening on http://0.0.0.0:${PORT}`);
});
