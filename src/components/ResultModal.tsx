import { useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Home,
  Loader2,
  RotateCcw,
  Share2,
  Star,
  Trophy,
  XCircle,
  ArrowRight,
} from 'lucide-react';
import { CAREER_STAGES } from '../data/catalog';
import type { MatchResult } from '../types/game';
import { shareOrDownloadVictoryCard } from '../utils/victoryCard';

interface Props {
  result: MatchResult;
  playerNickname?: string;
  rematchCountdownSec?: number;
  onReplay: () => void;
  onRematch?: () => void;
  onLeaveRoom?: () => void;
  onNextStage: (stageId: string) => void;
  onHome: () => void;
}

export function ResultModal({
  result,
  playerNickname = '',
  rematchCountdownSec = 0,
  onReplay,
  onRematch,
  onLeaveRoom,
  onNextStage,
  onHome,
}: Props) {
  const mp = result.multiplayer;
  const [sharing, setSharing] = useState(false);
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const canShareCard = Boolean(mp || result.victory);

  const handleShareCard = async () => {
    setSharing(true);
    setShareMsg(null);
    const outcome = await shareOrDownloadVictoryCard(result, playerNickname);
    setSharing(false);
    if (outcome === 'downloaded') setShareMsg('Victory Card PNG downloaded!');
    else if (outcome === 'shared') setShareMsg('Ready to share!');
    else setShareMsg('Could not generate card.');
    window.setTimeout(() => setShareMsg(null), 2600);
  };
  const currentIdx = result.stageId
    ? CAREER_STAGES.findIndex((s) => s.id === result.stageId)
    : -1;
  const nextStage =
    result.victory && currentIdx >= 0 && currentIdx < CAREER_STAGES.length - 1
      ? CAREER_STAGES[currentIdx + 1]
      : null;

  return (
    <div className="absolute inset-0 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl border border-amber-300/40 bg-slate-950/92 p-6 text-center shadow-2xl">
        {/* Stars / Trophy */}
        <div className="mb-2 flex items-center justify-center gap-1.5">
          {result.victory ? (
            [1, 2, 3].map((s) => (
              <Star
                key={s}
                className={`h-8 w-8 transition ${
                  s <= result.starsEarned
                    ? 'fill-amber-400 text-amber-300 drop-shadow-[0_0_12px_rgba(251,191,36,0.7)]'
                    : 'text-white/15'
                }`}
              />
            ))
          ) : (
            <Trophy className="h-9 w-9 text-rose-400 opacity-75" />
          )}
        </div>

        <h2
          className={`font-display text-4xl font-extrabold tracking-tight ${
            result.victory ? 'text-amber-300' : 'text-rose-400'
          }`}
        >
          {result.victory ? 'KAI PO CHE!' : 'BO KATA!'}
        </h2>
        <p className="mt-1 text-xs font-semibold text-white/75">{result.reason}</p>

        {result.newHighScore && (
          <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-3 py-0.5 text-[11px] font-extrabold text-amber-200">
            New High Score!
          </div>
        )}

        {/* Stats Grid */}
        <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-white/10 bg-slate-900/75 p-3">
          <div>
            <div className="text-[10px] font-bold text-white/55 uppercase">
              {mp ? 'Rounds' : 'Cuts'}
            </div>
            <div className="font-display text-2xl font-extrabold text-orange-300">
              {mp ? `${mp.myRounds}–${mp.opponentRounds}` : result.stats.cuts}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold text-white/55 uppercase">
              {mp ? 'Long Pech' : 'Looted'}
            </div>
            <div className="font-display text-2xl font-extrabold text-teal-300">
              {mp ? `${mp.longestPechSec}s` : result.stats.loots}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold text-white/55 uppercase">
              {mp ? 'Cuts' : 'Score'}
            </div>
            <div className="font-display text-2xl font-extrabold text-white">
              {mp ? result.stats.cuts : result.stats.score}
            </div>
          </div>
        </div>

        {/* Reward Pill */}
        <div className="mt-3 flex items-center justify-center gap-2 rounded-xl border border-amber-300/35 bg-amber-500/10 py-2 text-sm font-extrabold text-amber-200">
          <Coins className="h-4 w-4 text-amber-400" />
          +{result.stats.coinsEarned} Coins Earned
        </div>

        {/* Shareable 1080x1350 Victory Card (Web Share API + Desktop PNG fallback) */}
        {canShareCard && (
          <div className="mt-2.5">
            <button
              onClick={() => void handleShareCard()}
              disabled={sharing}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-fuchsia-300/45 bg-gradient-to-r from-fuchsia-600/35 via-rose-500/30 to-amber-500/35 py-2 text-xs font-extrabold text-white transition hover:scale-[1.01] hover:border-amber-300/70 disabled:opacity-60"
            >
              {sharing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Share2 className="h-3.5 w-3.5 text-amber-300" />}
              {sharing ? 'Generating 1080×1350 Card...' : 'Share Victory Card'}
            </button>
            {shareMsg && (
              <div className="mt-1 text-[10px] font-bold text-emerald-300">{shareMsg}</div>
            )}
          </div>
        )}

        {/* Objective Recap in Career Mode */}
        {result.objectives.length > 0 && (
          <ul className="mt-3 space-y-1.5 rounded-xl border border-white/10 bg-slate-900/55 p-3 text-left">
            {result.objectives.map((o) => (
              <li
                key={o.id}
                className="flex items-center justify-between gap-2 text-xs font-semibold text-white/90"
              >
                <span className="flex items-center gap-1.5">
                  {o.failed ? (
                    <XCircle className="h-4 w-4 shrink-0 text-rose-400" />
                  ) : o.completed ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  ) : (
                    <XCircle className="h-4 w-4 shrink-0 text-white/30" />
                  )}
                  {o.label}
                </span>
                {o.id !== 'no_self_snap' && (
                  <span className="font-bold text-amber-300">
                    {Math.min(o.current, o.target)}/{o.target}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}

        {/* Action Buttons */}
        {mp ? (
          <div className="mt-5 space-y-2">
            <div className="text-[11px] font-semibold text-white/70">
              Room <span className="font-black tracking-widest text-amber-300">{mp.roomCode}</span> ·{' '}
              {!mp.opponentConnected
                ? `${mp.opponentName} left the room`
                : mp.opponentRematchReady
                  ? `${mp.opponentName} wants a rematch!`
                  : mp.myRematchReady
                    ? `Waiting for ${mp.opponentName}...`
                    : 'Keep the same room code for instant rematch!'}
            </div>
            <div className="flex gap-2">
              <button
                onClick={onLeaveRoom ?? onHome}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-3 py-2.5 text-xs font-extrabold text-white transition hover:bg-white/15"
              >
                <Home className="h-4 w-4" />
                Leave Room
              </button>
              <button
                onClick={onRematch}
                disabled={!mp.opponentConnected || mp.myRematchReady || rematchCountdownSec > 0}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-400 px-3 py-2.5 text-xs font-black text-slate-950 shadow transition hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-55"
              >
                <RotateCcw className="h-4 w-4" />
                {rematchCountdownSec > 0
                  ? `Launching in ${rematchCountdownSec}...`
                  : mp.myRematchReady
                    ? 'Rematch Ready!'
                    : 'Rematch'}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 flex flex-wrap gap-2">
            <button
              onClick={onHome}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-3 py-2.5 text-xs font-extrabold text-white transition hover:bg-white/15"
            >
              <Home className="h-4 w-4" />
              Menu
            </button>
            <button
              onClick={onReplay}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-300/40 bg-amber-500/20 px-3 py-2.5 text-xs font-extrabold text-amber-100 transition hover:bg-amber-500/30"
            >
              <RotateCcw className="h-4 w-4" />
              Rematch
            </button>
            {nextStage && (
              <button
                onClick={() => onNextStage(nextStage.id)}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-400 px-4 py-2.5 text-sm font-black text-slate-950 shadow transition hover:scale-[1.02]"
              >
                Next: {nextStage.title}
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
