import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Globe,
  Link2,
  Loader2,
  MessageCircle,
  Plus,
  Swords,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { FIRKI_CATALOG, KITE_CATALOG, MANJHA_CATALOG } from '../data/catalog';
import { THEME_ORDER, THEMES } from '../data/themes';
import type { PlayerProgress, ThemeId } from '../types/game';
import type {
  MatchFormat,
  PlayerSlot,
  RoomPlayerInfo,
  RoomStatePayload,
  ServerStatsPayload,
} from '../types/multiplayer';
import { KitePreviewSvg } from './KitePreviewSvg';

interface Props {
  connected: boolean;
  pingMs: number;
  serverStats: ServerStatsPayload;
  queueing: boolean;
  queueElapsedSec: number;
  connectingElapsedSec: number;
  room: RoomStatePayload | null;
  mySlot: PlayerSlot | null;
  nickname: string;
  initialJoinCode: string;
  progress: PlayerProgress;
  error: string | null;
  busy: boolean;
  onNicknameChange: (name: string) => void;
  onFindPublicMatch: () => void;
  onCancelQueue: () => void;
  onFallbackAiDuel: () => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onUpdateSettings: (settings: { themeId?: ThemeId; format?: MatchFormat }) => void;
  onToggleReady: (ready: boolean) => void;
  onLeaveRoom: () => void;
  onClose: () => void;
}

export function FriendsLobbyModal({
  connected,
  pingMs,
  serverStats,
  queueing,
  queueElapsedSec,
  connectingElapsedSec,
  room,
  mySlot,
  nickname,
  initialJoinCode,
  progress,
  error,
  busy,
  onNicknameChange,
  onFindPublicMatch,
  onCancelQueue,
  onFallbackAiDuel,
  onCreateRoom,
  onJoinRoom,
  onUpdateSettings,
  onToggleReady,
  onLeaveRoom,
  onClose,
}: Props) {
  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (initialJoinCode && /^\d{4}$/.test(initialJoinCode)) {
      setJoinCode(initialJoinCode);
    }
  }, [initialJoinCode]);

  const inviteUrl = room
    ? `${window.location.origin}${window.location.pathname}?room=${room.code}`
    : '';

  const whatsappUrl = room
    ? `https://wa.me/?text=${encodeURIComponent(
        `Come fly on the Chhat! Join my Kai Po Che! 1v1 kite duel — Room Code: ${room.code}\n${inviteUrl}`
      )}`
    : '';

  const handleCopyCode = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleCopyLink = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const isHost = room !== null && mySlot === room.hostSlot;
  const me = room && mySlot !== null ? room.players[mySlot] : null;
  const p0 = room?.players[0] ?? null;
  const p1 = room?.players[1] ?? null;

  return (
    <div className="absolute inset-0 flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm sm:p-6">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-amber-300/35 bg-slate-950/92 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-rose-500 text-slate-950 shadow">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-2xl leading-none font-extrabold text-amber-300">
                Chhat Duel (1v1 Friends)
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] font-bold">
                {connected ? (
                  <>
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      <Wifi className="h-3 w-3" />
                      Live {pingMs > 0 ? `· ${pingMs} ms` : ''}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-amber-200">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      {Math.max(1, serverStats.onlineCount)} player{Math.max(1, serverStats.onlineCount) === 1 ? '' : 's'} flying right now
                    </span>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1 text-rose-300">
                    <WifiOff className="h-3 w-3" />
                    Connecting to duel server...
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            onClick={() => {
              if (queueing) onCancelQueue();
              if (room) onLeaveRoom();
              onClose();
            }}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/5 text-white transition hover:bg-white/15"
            aria-label="Close Chhat Duel"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="custom-scroll overflow-y-auto p-4 sm:p-5">
          {!room ? (
            /* Create / Join Screen */
            <div className="space-y-4">
              {/* Nickname Input */}
              <div className="rounded-2xl border border-white/15 bg-slate-900/75 p-4">
                <label className="block text-[11px] font-extrabold tracking-wider text-amber-200 uppercase">
                  Your Rooftop Nickname (Optional)
                </label>
                <input
                  type="text"
                  maxLength={16}
                  value={nickname}
                  onChange={(e) => onNicknameChange(e.target.value)}
                  placeholder="e.g. Rohan Ustad"
                  className="mt-1.5 w-full rounded-xl border border-white/20 bg-slate-950/80 px-3.5 py-2.5 text-sm font-bold text-white placeholder-white/35 outline-none focus:border-amber-400"
                />
                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-white/70">
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-semibold text-white">
                    Kite: {KITE_CATALOG[progress.equippedKite].name}
                  </span>
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-semibold text-teal-200">
                    Manjha: {MANJHA_CATALOG[progress.equippedManjha].name}
                  </span>
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-semibold text-amber-200">
                    Firki: {FIRKI_CATALOG[progress.equippedFirki].name}
                  </span>
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-rose-400/50 bg-rose-500/15 px-3.5 py-2 text-xs font-bold text-rose-200">
                  {error}
                </div>
              )}

              {/* Friendly Render Cold-Start Wake-Up Notice (>3s connecting) */}
              {!connected && connectingElapsedSec >= 3 && (
                <div className="flex items-center gap-3 rounded-2xl border border-amber-300/45 bg-amber-500/15 px-4 py-3 text-left">
                  <Loader2 className="h-5 w-5 shrink-0 animate-spin text-amber-300" />
                  <div className="text-xs">
                    <div className="font-extrabold text-amber-200">
                      Waking up the rooftop server (~30s on first launch)...
                    </div>
                    <div className="mt-0.5 text-[11px] font-semibold text-white/75">
                      Elapsed: {connectingElapsedSec}s — free hosting sleeps when idle, hang tight!
                    </div>
                  </div>
                </div>
              )}

              {/* Public Quick-Match Hero Card / Searching State */}
              <div className="rounded-2xl border border-fuchsia-300/40 bg-gradient-to-r from-fuchsia-600/20 via-indigo-900/55 to-amber-500/20 p-4">
                {queueing ? (
                  <div className="flex flex-col items-center gap-2.5 text-center sm:flex-row sm:justify-between sm:text-left">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-amber-300/50 bg-slate-950/70">
                        <Loader2 className="h-5 w-5 animate-spin text-amber-300" />
                      </div>
                      <div>
                        <div className="font-display text-xl leading-tight font-extrabold text-white">
                          Searching the skies...
                        </div>
                        <div className="text-[11px] font-semibold text-amber-200/85">
                          Elapsed: {queueElapsedSec}s · {serverStats.queueingCount} in queue
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {queueElapsedSec >= 20 && (
                        <button
                          onClick={onFallbackAiDuel}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-3.5 py-2 text-xs font-black text-slate-950 shadow transition hover:scale-105"
                        >
                          <Swords className="h-3.5 w-3.5" />
                          Duel AI Ustad Instead
                        </button>
                      )}
                      <button
                        onClick={onCancelQueue}
                        className="rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/20"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <div className="inline-flex items-center gap-1.5 text-[10px] font-extrabold tracking-widest text-fuchsia-200 uppercase">
                        <Globe className="h-3.5 w-3.5 text-amber-300" />
                        Public Quick-Match
                      </div>
                      <h3 className="font-display mt-0.5 text-xl leading-tight font-extrabold text-white">
                        Find Public Opponent
                      </h3>
                      <p className="text-[11px] text-white/75">
                        Auto-pair into a live 1v1 duel across a random rooftop arena.
                      </p>
                    </div>
                    <button
                      onClick={onFindPublicMatch}
                      disabled={!connected || busy}
                      className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-fuchsia-400 via-amber-400 to-orange-500 px-5 py-2.5 text-sm font-black text-slate-950 shadow-lg transition hover:scale-[1.03] disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
                    >
                      <Globe className="h-4 w-4" />
                      Find Match
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {/* Create Room Card */}
                <div className="flex flex-col justify-between rounded-2xl border border-amber-300/35 bg-gradient-to-br from-orange-500/15 via-slate-900/80 to-rose-500/10 p-4">
                  <div>
                    <h3 className="font-display text-xl font-extrabold text-white">
                      Host a Rooftop
                    </h3>
                    <p className="mt-1 text-xs text-white/70">
                      Generate a 4-digit code & invite your friend via WhatsApp in one tap.
                    </p>
                  </div>
                  <button
                    onClick={onCreateRoom}
                    disabled={!connected || busy}
                    className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-400 py-2.5 text-sm font-black text-slate-950 shadow transition hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4 stroke-[2.5]" />}
                    Create Private Room
                  </button>
                </div>

                {/* Join Room Card */}
                <div className="flex flex-col justify-between rounded-2xl border border-teal-300/35 bg-gradient-to-br from-teal-500/15 via-slate-900/80 to-sky-500/10 p-4">
                  <div>
                    <h3 className="font-display text-xl font-extrabold text-white">
                      Join with Code
                    </h3>
                    <p className="mt-1 text-xs text-white/70">
                      Enter your friend's 4-digit Chhat Duel room code.
                    </p>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="4829"
                      className="font-display mt-3 w-full rounded-xl border border-teal-300/40 bg-slate-950/85 px-3 py-2 text-center text-2xl font-extrabold tracking-[0.35em] text-teal-200 placeholder-white/25 outline-none focus:border-teal-300"
                    />
                  </div>
                  <button
                    onClick={() => onJoinRoom(joinCode)}
                    disabled={!connected || busy || joinCode.length !== 4}
                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-teal-400 py-2.5 text-sm font-black text-slate-950 shadow transition hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Swords className="h-4 w-4" />}
                    Join Room
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* Pre-Match Rooftop Lobby */
            <div className="space-y-4">
              {/* Room Code + One-Tap Share Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/40 bg-gradient-to-r from-amber-500/15 via-slate-900/90 to-orange-500/15 p-3.5">
                <div>
                  <div className="text-[10px] font-extrabold tracking-[0.2em] text-amber-200 uppercase">
                    Room Code
                  </div>
                  <div className="font-display text-4xl leading-none font-extrabold tracking-[0.22em] text-white">
                    {room.code}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={handleCopyCode}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-bold text-white transition hover:bg-white/20"
                  >
                    {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedCode ? 'Copied!' : 'Copy Code'}
                  </button>
                  <button
                    onClick={handleCopyLink}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-bold text-white transition hover:bg-white/20"
                  >
                    {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Link2 className="h-3.5 w-3.5" />}
                    {copiedLink ? 'Link Copied!' : 'Copy Link'}
                  </button>
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-black text-slate-950 shadow transition hover:scale-105 hover:bg-emerald-400"
                  >
                    <MessageCircle className="h-3.5 w-3.5 fill-slate-950" />
                    WhatsApp
                  </a>
                </div>
              </div>

              {/* P1 vs P2 Rooftop Cards */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <PlayerCard player={p0} slotLabel="Left Terrace · P1" isMe={mySlot === 0} />
                <PlayerCard player={p1} slotLabel="Right Terrace · P2" isMe={mySlot === 1} />
              </div>

              {/* Host Controls: Arena + Format */}
              <div className="grid grid-cols-1 gap-3 rounded-2xl border border-white/15 bg-slate-900/75 p-3.5 sm:grid-cols-2">
                <div>
                  <div className="mb-1.5 text-[10px] font-extrabold tracking-wider text-white/65 uppercase">
                    Arena {isHost ? '(Host)' : '(Host picks)'}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {THEME_ORDER.map((id) => {
                      const active = room.themeId === id;
                      return (
                        <button
                          key={id}
                          disabled={!isHost || room.status !== 'lobby'}
                          onClick={() => onUpdateSettings({ themeId: id })}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                            active
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-white/10 text-white/75 hover:bg-white/20 disabled:hover:bg-white/10'
                          } ${!isHost ? 'cursor-default opacity-85' : ''}`}
                        >
                          {THEMES[id].name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-[10px] font-extrabold tracking-wider text-white/65 uppercase">
                    Match Format
                  </div>
                  <div className="flex gap-1.5">
                    {([
                      { id: 'single', label: 'Single Duel' },
                      { id: 'bo3', label: 'Best of 3' },
                    ] as const).map((f) => {
                      const active = room.format === f.id;
                      return (
                        <button
                          key={f.id}
                          disabled={!isHost || room.status !== 'lobby'}
                          onClick={() => onUpdateSettings({ format: f.id })}
                          className={`flex-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                            active
                              ? 'bg-teal-400 text-slate-950'
                              : 'bg-white/10 text-white/75 hover:bg-white/20 disabled:hover:bg-white/10'
                          } ${!isHost ? 'cursor-default opacity-85' : ''}`}
                        >
                          {f.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Countdown OR Ready Bar */}
              {room.status === 'countdown' ? (
                <div className="rounded-2xl border border-amber-300/60 bg-amber-500/20 py-4 text-center">
                  <div className="text-xs font-extrabold tracking-[0.2em] text-amber-200 uppercase">
                    Both Flyers Ready! Launching in
                  </div>
                  <div className="font-display text-5xl font-extrabold text-white">
                    {room.countdownSec}
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2.5">
                  <button
                    onClick={onLeaveRoom}
                    className="rounded-xl border border-white/20 bg-white/5 px-4 py-3 text-xs font-bold text-white/85 transition hover:bg-white/15"
                  >
                    Leave
                  </button>
                  <button
                    onClick={() => onToggleReady(!me?.ready)}
                    disabled={!p0 || !p1}
                    className={`flex-1 rounded-xl py-3 text-sm font-black shadow transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 ${
                      me?.ready
                        ? 'border border-emerald-300/60 bg-emerald-500/25 text-emerald-200 hover:bg-emerald-500/35'
                        : 'bg-gradient-to-r from-orange-500 via-amber-400 to-rose-500 text-slate-950 hover:scale-[1.01]'
                    }`}
                  >
                    {!p0 || !p1
                      ? 'Waiting for friend to join...'
                      : me?.ready
                        ? 'Ready! (Click to cancel)'
                        : 'Ready to Fly!'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PlayerCard({
  player,
  slotLabel,
  isMe,
}: {
  player: RoomPlayerInfo | null;
  slotLabel: string;
  isMe: boolean;
}) {
  if (!player) {
    return (
      <div className="flex min-h-[132px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 bg-slate-900/45 p-4 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-amber-300/65" />
        <div className="mt-2 text-xs font-bold text-white/65">{slotLabel}</div>
        <div className="text-[11px] text-white/45">Waiting for friend...</div>
      </div>
    );
  }

  const kite = KITE_CATALOG[player.loadout.kiteId];
  const manjha = MANJHA_CATALOG[player.loadout.manjhaId];
  const firki = FIRKI_CATALOG[player.loadout.firkiId];

  return (
    <div
      className={`rounded-2xl border p-3.5 transition ${
        player.ready
          ? 'border-emerald-400/65 bg-emerald-500/10'
          : isMe
            ? 'border-amber-300/50 bg-slate-900/80'
            : 'border-white/20 bg-slate-900/75'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-bold tracking-wider text-white/55 uppercase">
          {slotLabel} {isMe ? '(You)' : ''}
        </span>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
            player.ready
              ? 'bg-emerald-400 text-slate-950'
              : 'bg-white/10 text-white/70'
          }`}
        >
          {player.ready ? 'Ready' : 'Picking'}
        </span>
      </div>

      <div className="mt-2 flex items-center gap-3">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-slate-950/75">
          <KitePreviewSvg kite={kite} size={54} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-xl leading-tight font-extrabold text-white">
            {player.nickname}
          </div>
          <div className="mt-1 space-y-0.5 text-[11px] font-semibold text-white/75">
            <div>
              {kite.name} · <span className="text-teal-300">{manjha.name}</span>
            </div>
            <div className="text-amber-200/85">
              {firki.name}
              {player.pingMs > 0 ? ` · ${player.pingMs} ms` : ''}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
