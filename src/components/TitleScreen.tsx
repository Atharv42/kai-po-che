import {
  Coins,
  Crown,
  Map,
  Palette,
  ShoppingBag,
  Sparkles,
  Swords,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { THEME_ORDER, THEMES } from '../data/themes';
import type { PlayerProgress, ThemeId } from '../types/game';

interface Props {
  progress: PlayerProgress;
  themeId: ThemeId;
  onSelectTheme: (theme: ThemeId) => void;
  onQuickDuel: () => void;
  onOpenFriends: () => void;
  onOpenCareer: () => void;
  onBattleRoyale: () => void;
  onOpenShop: () => void;
  onOpenStudio: () => void;
  onToggleMute: () => void;
}

export function TitleScreen({
  progress,
  themeId,
  onSelectTheme,
  onQuickDuel,
  onOpenFriends,
  onOpenCareer,
  onBattleRoyale,
  onOpenShop,
  onOpenStudio,
  onToggleMute,
}: Props) {
  const subtitleEnding =
    themeId === 'jaipur'
      ? 'beneath glowing lanterns & fireworks.'
      : themeId === 'delhi'
        ? 'across golden sunset havelis.'
        : 'over sunlit pol rooftops.';

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-4 sm:p-6">
      {/* Top Bar */}
      <div className="flex items-start justify-between gap-3">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-slate-950/60 px-3.5 py-1.5 text-sm font-bold text-amber-200 backdrop-blur-md">
            <Coins className="h-4 w-4 text-amber-400" />
            <span>{progress.coins}</span>
          </div>
          {progress.highScore > 0 && (
            <div className="flex items-center gap-1.5 rounded-full border border-white/20 bg-slate-950/55 px-3 py-1.5 text-xs font-bold text-white/90 backdrop-blur-md">
              <Trophy className="h-3.5 w-3.5 text-yellow-300" />
              <span>Best {progress.highScore}</span>
            </div>
          )}
          {progress.battleRoyaleWins > 0 && (
            <div className="hidden items-center gap-1.5 rounded-full border border-teal-300/35 bg-teal-950/55 px-3 py-1.5 text-xs font-bold text-teal-200 backdrop-blur-md sm:flex">
              <Crown className="h-3.5 w-3.5 text-teal-300" />
              <span>{progress.battleRoyaleWins} BR Wins</span>
            </div>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            onClick={onOpenStudio}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-fuchsia-300/45 bg-slate-950/60 px-3.5 text-xs font-extrabold text-fuchsia-200 backdrop-blur-md transition hover:scale-105 hover:bg-slate-900/80"
          >
            <Palette className="h-4 w-4 text-amber-300" />
            <span>Kite Studio</span>
          </button>
          <button
            onClick={onToggleMute}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-slate-950/55 text-white backdrop-blur-md transition hover:scale-105 hover:bg-slate-900/75"
            aria-label={progress.muted ? 'Unmute audio' : 'Mute audio'}
          >
            {progress.muted ? <VolumeX className="h-4 w-4 text-rose-300" /> : <Volume2 className="h-4 w-4 text-amber-300" />}
          </button>
        </div>
      </div>

      {/* Center Hero Title & Mode Triggers */}
      <div className="mx-auto flex w-full max-w-xl flex-col items-center text-center">
        <div className="animate-float-slow mb-2 inline-flex items-center gap-1.5 rounded-full border border-amber-300/45 bg-slate-950/50 px-3.5 py-1 text-[11px] font-extrabold tracking-[0.18em] text-amber-200 uppercase backdrop-blur-md">
          <Sparkles className="h-3.5 w-3.5 text-amber-400" />
          Uttarayan Rooftop Combat
        </div>

        <h1 className="font-display text-5xl leading-[0.94] font-extrabold tracking-tight text-white drop-shadow-[0_6px_22px_rgba(0,0,0,0.6)] sm:text-7xl">
          <span className="bg-gradient-to-b from-amber-200 via-orange-400 to-rose-500 bg-clip-text text-transparent">
            Kai Po Che!
          </span>
        </h1>
        <p className="mt-2 max-w-md rounded-full border border-white/15 bg-slate-950/35 px-4 py-1 text-xs font-semibold text-white/95 backdrop-blur-[3px] sm:text-sm">
          Master dynamic winds, sharp <span className="text-amber-300">Kheech</span> pulls & timed{' '}
          <span className="text-teal-200">Dheel</span> counters {subtitleEnding}
        </p>

        {/* Primary Action: Instant 1-Click Quick Duel */}
        <button
          onClick={onQuickDuel}
          className="animate-pulse-glow pointer-events-auto group relative mt-5 flex w-full max-w-xs items-center justify-center gap-2.5 overflow-hidden rounded-2xl border-2 border-amber-200/80 bg-gradient-to-r from-orange-500 via-amber-500 to-rose-500 px-6 py-3.5 font-display text-2xl font-extrabold tracking-wide text-slate-950 shadow-2xl transition hover:scale-[1.03] active:scale-[0.98]"
        >
          <Swords className="h-6 w-6 stroke-[2.5]" />
          Quick Duel (1v1)
        </button>

        {/* Secondary Game Mode Grid */}
        <div className="pointer-events-auto mt-3 grid w-full max-w-lg grid-cols-2 gap-2.5 sm:grid-cols-4">
          <button
            onClick={onOpenFriends}
            className="flex flex-col items-center gap-1 rounded-2xl border border-emerald-300/45 bg-emerald-950/60 px-3 py-3 text-white backdrop-blur-md transition hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-emerald-900/75"
          >
            <Users className="h-5 w-5 text-emerald-300" />
            <span className="text-xs font-extrabold">Chhat Duel</span>
            <span className="text-[10px] font-medium text-emerald-200/80">1v1 Friends</span>
          </button>

          <button
            onClick={onOpenCareer}
            className="flex flex-col items-center gap-1 rounded-2xl border border-white/25 bg-slate-950/60 px-3 py-3 text-white backdrop-blur-md transition hover:-translate-y-0.5 hover:border-amber-300/60 hover:bg-slate-900/75"
          >
            <Map className="h-5 w-5 text-amber-300" />
            <span className="text-xs font-extrabold">Career</span>
            <span className="text-[10px] font-medium text-white/65">
              {Object.keys(progress.completedStages).length}/6 Stages
            </span>
          </button>

          <button
            onClick={onBattleRoyale}
            className="flex flex-col items-center gap-1 rounded-2xl border border-white/25 bg-slate-950/60 px-3 py-3 text-white backdrop-blur-md transition hover:-translate-y-0.5 hover:border-teal-300/60 hover:bg-slate-900/75"
          >
            <Crown className="h-5 w-5 text-teal-300" />
            <span className="text-xs font-extrabold">Royale</span>
            <span className="text-[10px] font-medium text-white/65">10 Kites</span>
          </button>

          <button
            onClick={onOpenShop}
            className="flex flex-col items-center gap-1 rounded-2xl border border-white/25 bg-slate-950/60 px-3 py-3 text-white backdrop-blur-md transition hover:-translate-y-0.5 hover:border-rose-300/60 hover:bg-slate-900/75"
          >
            <ShoppingBag className="h-5 w-5 text-rose-300" />
            <span className="text-xs font-extrabold">Shop</span>
            <span className="text-[10px] font-medium text-white/65">Kites & Manjha</span>
          </button>
        </div>
      </div>

      {/* Bottom City / Rooftop Preview Switcher */}
      <div className="flex flex-col items-center gap-2">
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-white/20 bg-slate-950/55 p-1 backdrop-blur-md">
          {THEME_ORDER.map((id) => {
            const t = THEMES[id];
            const active = id === themeId;
            return (
              <button
                key={id}
                onClick={() => onSelectTheme(id)}
                className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                  active
                    ? 'bg-amber-400 text-slate-950 shadow'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                {t.name}
              </button>
            );
          })}
        </div>
        <p className="rounded-full border border-white/15 bg-slate-950/65 px-3.5 py-1 text-center text-[10px] font-semibold tracking-wide text-white/90 backdrop-blur-md">
          Desktop: Mouse / A-D Steer · Left Click / W / Space = <span className="text-amber-300">Kheech</span> · Right Click / S / Shift = <span className="text-teal-300">Dheel</span>
        </p>
      </div>
    </div>
  );
}
