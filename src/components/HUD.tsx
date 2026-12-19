import {
  AlertTriangle,
  CheckCircle2,
  Coins,
  Flame,
  HelpCircle,
  LogOut,
  Pause,
  Scissors,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  Wind,
  XCircle,
} from 'lucide-react';
import type { HUDSnapshot } from '../types/game';
import { QUICK_CALLOUTS, type QuickCalloutText } from '../types/multiplayer';

interface Props {
  hud: HUDSnapshot;
  onPause: () => void;
  onLeaveMultiplayer?: () => void;
  onSendCallout?: (text: QuickCalloutText) => void;
  onToggleMute: () => void;
  onToggleHints: () => void;
  onTouchSteer: (val: number) => void;
  onTouchKheech: (active: boolean) => void;
  onTouchDheel: (active: boolean) => void;
}

export function HUD({
  hud,
  onPause,
  onLeaveMultiplayer,
  onSendCallout,
  onToggleMute,
  onToggleHints,
  onTouchSteer,
  onTouchKheech,
  onTouchDheel,
}: Props) {
  const mp = hud.multiplayer;
  const bannerToneClass =
    hud.banner?.tone === 'teal'
      ? 'from-teal-200 via-emerald-300 to-cyan-200'
      : hud.banner?.tone === 'rose'
        ? 'from-rose-200 via-red-400 to-orange-300'
        : hud.banner?.tone === 'indigo'
          ? 'from-indigo-100 via-violet-200 to-amber-200'
          : 'from-yellow-100 via-amber-300 to-orange-400';

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-2.5 sm:p-4">
      {/* Top Container: Top Bar + Compact Mobile Pech/Objective Strip (anchored top, never collides with center banner!) */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-start justify-between gap-2">
        {/* Left: Compact Wind Vane + Match Counters */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2 rounded-2xl border border-white/25 bg-slate-950/60 px-2.5 py-1.5 backdrop-blur-md">
            <div className="relative flex h-8 w-8 items-center justify-center rounded-full border border-amber-300/45 bg-slate-900/80">
              <div
                className="flex items-center justify-center transition-transform duration-150"
                style={{ transform: `rotate(${hud.windAngleDeg}deg)` }}
              >
                <div className="h-0.5 w-4 rounded-full bg-amber-300" />
                <div className="-ml-1 h-0 w-0 border-y-[4px] border-l-[6px] border-y-transparent border-l-orange-400" />
              </div>
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-1 text-xs font-extrabold text-white">
                <Wind className="h-3 w-3 text-sky-300" />
                <span>{hud.windSpeedKnots} kt</span>
                {hud.gustIntensity > 0.3 && (
                  <span className="rounded bg-amber-400/90 px-1 py-px text-[9px] font-black text-slate-950">
                    GUST
                  </span>
                )}
              </div>
              <div className="text-[10px] font-semibold text-white/65">
                {hud.mode === 'chhat_duel'
                  ? `Room ${mp?.roomCode ?? ''}`
                  : hud.mode === 'battle_royale'
                    ? 'Battle Royale'
                    : hud.mode === 'career'
                      ? 'Career'
                      : '1v1 Duel'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {mp ? (
              <>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300/35 bg-slate-950/60 px-2.5 py-0.5 text-[11px] font-bold text-white backdrop-blur-sm">
                  <Wifi
                    className={`h-3 w-3 ${
                      mp.pingMs < 65
                        ? 'text-emerald-400'
                        : mp.pingMs < 135
                          ? 'text-amber-300'
                          : 'text-rose-400'
                    }`}
                  />
                  {mp.pingMs > 0 ? `${mp.pingMs} ms` : 'Live'}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/35 bg-slate-950/60 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-200 backdrop-blur-sm">
                  R{mp.roundNumber} · {mp.myRounds}–{mp.opponentRounds}
                </span>
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-slate-950/55 px-2.5 py-0.5 text-[11px] font-bold text-white backdrop-blur-sm">
                  <Users className="h-3 w-3 text-teal-300" />
                  {hud.aliveCount}/{hud.totalKites}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-slate-950/55 px-2.5 py-0.5 text-[11px] font-bold text-amber-200 backdrop-blur-sm">
                  <Scissors className="h-3 w-3 text-orange-300" />
                  {hud.cuts}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/30 bg-slate-950/55 px-2.5 py-0.5 text-[11px] font-bold text-amber-300 backdrop-blur-sm">
                  <Coins className="h-3 w-3" />+{hud.matchCoins}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Center: Dynamic Pech Clash Bar OR Career Stage Objective Tracker */}
        <div className="mx-auto hidden max-w-md flex-1 flex-col items-center gap-1.5 md:flex">
          {hud.activePech ? (
            <PechBar pech={hud.activePech} />
          ) : hud.mode === 'career' && hud.objectives.length > 0 ? (
            <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-amber-300/35 bg-slate-950/65 px-3 py-1.5 backdrop-blur-md">
              {hud.objectives.map((o) => (
                <div
                  key={o.id}
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    o.failed
                      ? 'bg-rose-500/25 text-rose-200'
                      : o.completed
                        ? 'bg-emerald-500/25 text-emerald-200'
                        : 'bg-white/10 text-white'
                  }`}
                >
                  {o.failed ? (
                    <XCircle className="h-3.5 w-3.5 text-rose-400" />
                  ) : o.completed ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  ) : null}
                  <span>{o.label}</span>
                  {o.id !== 'no_self_snap' && (
                    <span className="text-amber-300">
                      {Math.min(o.current, o.target)}/{o.target}
                    </span>
                  )}
                </div>
              ))}
            </div>
          ) : null}

          {hud.outOfZone && (
            <div className="inline-flex animate-pulse items-center gap-1.5 rounded-full border border-rose-300/60 bg-rose-600/85 px-3 py-1 text-xs font-black text-white shadow-lg">
              <AlertTriangle className="h-3.5 w-3.5" />
              OUTSIDE SAFE WIND ZONE! PULL BACK!
            </div>
          )}
        </div>

        {/* Right: Quick Controls */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <div className="hidden rounded-full border border-white/20 bg-slate-950/55 px-3 py-1 text-xs font-extrabold text-white backdrop-blur-md sm:block">
            {hud.score} pts
          </div>
          <button
            onClick={onToggleHints}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-slate-950/55 text-white/85 backdrop-blur-md transition hover:bg-slate-900/80"
            title="Toggle control hints (H)"
            aria-label="Toggle hints"
          >
            <HelpCircle className="h-4 w-4" />
          </button>
          <button
            onClick={onToggleMute}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-slate-950/55 text-white backdrop-blur-md transition hover:bg-slate-900/80"
            title="Mute (M)"
            aria-label="Toggle sound"
          >
            {hud.muted ? <VolumeX className="h-4 w-4 text-rose-300" /> : <Volume2 className="h-4 w-4 text-amber-300" />}
          </button>
          {mp ? (
            <button
              onClick={onLeaveMultiplayer}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-rose-300/40 bg-rose-950/65 text-rose-200 backdrop-blur-md transition hover:bg-rose-900/80"
              title="Leave Room"
              aria-label="Leave Room"
            >
              <LogOut className="h-4 w-4" />
            </button>
          ) : (
            <button
              onClick={onPause}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-slate-950/55 text-white backdrop-blur-md transition hover:bg-slate-900/80"
              title="Pause (Esc)"
              aria-label="Pause"
            >
              <Pause className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Mobile Center Pech Bar / Objectives anchored cleanly under top bar */}
      <div className="flex flex-col items-center gap-1 md:hidden">
        {hud.activePech ? (
          <PechBar pech={hud.activePech} compact />
        ) : hud.mode === 'career' && hud.objectives.length > 0 ? (
          <div className="flex flex-wrap items-center justify-center gap-1 rounded-xl border border-amber-300/30 bg-slate-950/65 px-2.5 py-1 backdrop-blur-md">
            {hud.objectives.map((o) => (
              <span
                key={o.id}
                className={`text-[10px] font-bold ${
                  o.failed ? 'text-rose-300' : o.completed ? 'text-emerald-300' : 'text-white'
                }`}
              >
                {o.label}
                {o.id !== 'no_self_snap' ? ` (${Math.min(o.current, o.target)}/${o.target})` : ''}
              </span>
            ))}
          </div>
        ) : null}
        {hud.outOfZone && (
          <div className="inline-flex animate-pulse items-center gap-1 rounded-full bg-rose-600/90 px-2.5 py-0.5 text-[10px] font-black text-white">
            <AlertTriangle className="h-3 w-3" />
            RETURN TO SAFE ZONE!
          </div>
        )}
      </div>
      </div>

      {/* Synced 3-2-1 Round Countdown Overlay (Chhat Duel) */}
      {mp && mp.countdownSec > 0 && !mp.opponentDisconnected && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="rounded-3xl border-2 border-amber-300/70 bg-slate-950/75 px-10 py-6 text-center shadow-2xl backdrop-blur-md">
            <div className="text-xs font-extrabold tracking-[0.2em] text-amber-200 uppercase">
              Round {mp.roundNumber} · {mp.myRounds}–{mp.opponentRounds}
            </div>
            <div className="font-display text-7xl font-extrabold text-white">
              {mp.countdownSec}
            </div>
          </div>
        </div>
      )}

      {/* Opponent Disconnect 10s Reconnect Pause Overlay */}
      {mp && mp.opponentDisconnected && (
        <div className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm">
          <div className="max-w-sm rounded-3xl border border-amber-300/50 bg-slate-950/92 p-6 text-center shadow-2xl">
            <WifiOff className="mx-auto h-10 w-10 text-amber-300" />
            <h3 className="font-display mt-2 text-2xl font-extrabold text-white">
              {mp.opponentName} Disconnected
            </h3>
            <p className="mt-1 text-xs font-medium text-white/75">
              Waiting to reconnect before awarding victory...
            </p>
            <div className="font-display mt-3 text-5xl font-extrabold text-amber-300">
              {mp.disconnectCountdownSec}s
            </div>
            <button
              onClick={onLeaveMultiplayer}
              className="mt-4 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20"
            >
              Leave Room
            </button>
          </div>
        </div>
      )}

      {/* Celebratory Callout Banner (positioned cleanly below top Pech strip so they never overlap) */}
      {hud.banner && (
        <div
          key={hud.banner.id}
          className={`animate-pop-banner pointer-events-none absolute left-1/2 -translate-x-1/2 text-center ${
            hud.activePech ? 'top-[32%] sm:top-[28%]' : 'top-[22%]'
          }`}
        >
          <div
            className={`font-display bg-gradient-to-b ${bannerToneClass} bg-clip-text text-4xl font-extrabold tracking-wide text-transparent drop-shadow-[0_6px_18px_rgba(0,0,0,0.85)] sm:text-6xl`}
          >
            {hud.banner.text}
          </div>
          {hud.banner.subtext && (
            <div className="mt-0.5 inline-block rounded-full border border-white/25 bg-slate-950/75 px-3 py-0.5 text-xs font-extrabold text-white shadow-xl backdrop-blur-sm sm:text-sm">
              {hud.banner.subtext}
            </div>
          )}
        </div>
      )}

      {/* Bottom Controls: Touch Steer + Spool Telemetry + Quick-Chat Callouts + Tactile KHEECH / DHEEL */}
      <div className="flex flex-col gap-1.5 pb-1">
        {mp && onSendCallout && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5">
            {QUICK_CALLOUTS.map((label) => (
              <button
                key={label}
                disabled={mp.calloutCooldown > 0}
                onClick={() => onSendCallout(label)}
                className="rounded-full border border-amber-300/40 bg-slate-950/70 px-3 py-1 text-[11px] font-extrabold text-amber-100 backdrop-blur-md transition hover:scale-105 hover:bg-amber-400 hover:text-slate-950 active:scale-95 disabled:opacity-45"
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <div className="flex items-end justify-between gap-2">
        {/* Left: Virtual Steer Buttons (super handy on touch & clickable!) */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            onPointerDown={() => onTouchSteer(-1)}
            onPointerUp={() => onTouchSteer(0)}
            onPointerLeave={() => onTouchSteer(0)}
            onPointerCancel={() => onTouchSteer(0)}
            className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/25 bg-slate-950/55 text-lg font-black text-white backdrop-blur-md transition active:scale-90 active:bg-amber-400 active:text-slate-950 sm:h-11 sm:w-11"
            aria-label="Steer Left"
          >
            ←
          </button>
          <button
            onPointerDown={() => onTouchSteer(1)}
            onPointerUp={() => onTouchSteer(0)}
            onPointerLeave={() => onTouchSteer(0)}
            onPointerCancel={() => onTouchSteer(0)}
            className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/25 bg-slate-950/55 text-lg font-black text-white backdrop-blur-md transition active:scale-90 active:bg-amber-400 active:text-slate-950 sm:h-11 sm:w-11"
            aria-label="Steer Right"
          >
            →
          </button>
        </div>

        {/* Center: Compact Firki Spool Line Meter & Over-Pull Heat */}
        <div className="hidden flex-col items-center gap-1 sm:flex">
          <div className="flex items-center gap-3 rounded-2xl border border-white/20 bg-slate-950/60 px-3.5 py-1.5 backdrop-blur-md">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold tracking-wider text-white/65 uppercase">
                Line
              </span>
              <div className="h-2 w-20 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-100"
                  style={{ width: `${Math.round(hud.lineLengthRatio * 100)}%` }}
                />
              </div>
            </div>
            <div className="h-3.5 w-px bg-white/15" />
            <div className="flex items-center gap-1.5">
              <Flame
                className={`h-3.5 w-3.5 ${
                  hud.tensionHeat > 0.68 ? 'animate-pulse text-rose-400' : 'text-amber-300/70'
                }`}
              />
              <div className="h-2 w-16 overflow-hidden rounded-full bg-white/15">
                <div
                  className={`h-full rounded-full transition-all duration-75 ${
                    hud.tensionHeat > 0.72
                      ? 'bg-rose-500'
                      : hud.tensionHeat > 0.4
                        ? 'bg-amber-400'
                        : 'bg-teal-400'
                  }`}
                  style={{ width: `${Math.round(hud.tensionHeat * 100)}%` }}
                />
              </div>
            </div>
          </div>
          {hud.showHints && (
            <div className="hidden rounded-full border border-white/15 bg-slate-950/65 px-3 py-0.5 text-[10px] font-semibold whitespace-nowrap text-white/90 backdrop-blur-sm lg:block">
              Mouse / A-D Steer · Left / W / Space = <span className="text-amber-300">Kheech</span> · Right / S / Shift = <span className="text-teal-300">Dheel</span>
            </div>
          )}
        </div>

        {/* Right: Dual Tactile KHEECH / DHEEL Action Pads */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            onPointerDown={() => onTouchDheel(true)}
            onPointerUp={() => onTouchDheel(false)}
            onPointerLeave={() => onTouchDheel(false)}
            onPointerCancel={() => onTouchDheel(false)}
            className={`flex h-12 flex-col items-center justify-center rounded-2xl border-2 px-3.5 font-extrabold backdrop-blur-md transition active:scale-95 sm:h-11 sm:px-4 ${
              hud.playerTactic === 'dheel'
                ? 'border-teal-200 bg-teal-400 text-slate-950 shadow-[0_0_20px_rgba(45,212,191,0.55)]'
                : 'border-teal-300/45 bg-teal-950/65 text-teal-100 hover:bg-teal-900/75'
            }`}
          >
            <span className="text-xs leading-none tracking-wide">DHEEL</span>
            <span className="mt-0.5 text-[9px] font-bold opacity-80">Release</span>
          </button>

          <button
            onPointerDown={() => onTouchKheech(true)}
            onPointerUp={() => onTouchKheech(false)}
            onPointerLeave={() => onTouchKheech(false)}
            onPointerCancel={() => onTouchKheech(false)}
            className={`flex h-12 flex-col items-center justify-center rounded-2xl border-2 px-3.5 font-extrabold backdrop-blur-md transition active:scale-95 sm:h-11 sm:px-4 ${
              hud.playerTactic === 'kheech'
                ? 'border-amber-200 bg-orange-500 text-slate-950 shadow-[0_0_20px_rgba(249,115,22,0.6)]'
                : 'border-orange-300/45 bg-orange-950/65 text-amber-100 hover:bg-orange-900/75'
            }`}
          >
            <span className="text-xs leading-none tracking-wide">KHEECH</span>
            <span className="mt-0.5 text-[9px] font-bold opacity-80">Pull</span>
          </button>
        </div>
        </div>
      </div>
    </div>
  );
}

function PechBar({
  pech,
  compact = false,
}: {
  pech: NonNullable<HUDSnapshot['activePech']>;
  compact?: boolean;
}) {
  return (
    <div
      className={`w-full rounded-2xl border border-amber-300/50 bg-slate-950/80 shadow-2xl backdrop-blur-md ${
        compact ? 'max-w-[340px] px-2.5 py-1.5' : 'max-w-md px-3.5 py-2'
      }`}
    >
      <div className="mb-1 flex items-center justify-between text-[10px] font-black tracking-wide uppercase">
        <span className="text-teal-300">
          You ({pech.playerTactic}) · {Math.round(pech.playerIntegrity)}%
        </span>
        <span className="text-amber-300">
          PECH {pech.angleDeg}°
        </span>
        <span className="text-orange-300">
          {Math.round(pech.opponentIntegrity)}% · {pech.opponentName}
        </span>
      </div>

      {/* Dual Tug-of-War Integrity Bars */}
      <div className="grid grid-cols-2 gap-1">
        <div className="h-2.5 overflow-hidden rounded-l-full bg-white/15">
          <div
            className={`ml-auto h-full rounded-l-full transition-all duration-75 ${
              pech.playerHeat > 0.72 ? 'bg-rose-500' : 'bg-gradient-to-l from-teal-300 to-emerald-500'
            }`}
            style={{ width: `${Math.max(4, pech.playerIntegrity)}%` }}
          />
        </div>
        <div className="h-2.5 overflow-hidden rounded-r-full bg-white/15">
          <div
            className="h-full rounded-r-full bg-gradient-to-r from-amber-300 to-rose-500 transition-all duration-75"
            style={{ width: `${Math.max(4, pech.opponentIntegrity)}%` }}
          />
        </div>
      </div>

      <div className="mt-1 flex items-center justify-between text-[10px] font-bold">
        <span className={pech.playerHeat > 0.7 ? 'animate-pulse text-rose-400' : 'text-white/65'}>
          {pech.playerHeat > 0.7
            ? 'Over-pull risk! Release Dheel!'
            : `Heat ${Math.round(pech.playerHeat * 100)}%`}
        </span>
        {pech.dheelCounter === 'player' ? (
          <span className="rounded bg-teal-400 px-1.5 py-px text-[9px] font-black text-slate-950">
            DHEEL COUNTER!
          </span>
        ) : pech.dheelCounter === 'opponent' ? (
          <span className="rounded bg-rose-500 px-1.5 py-px text-[9px] font-black text-white">
            COUNTERED!
          </span>
        ) : (
          <span className="text-white/60">Friction {pech.frictionPct}%</span>
        )}
      </div>
    </div>
  );
}
