import { CheckCircle2, Coins, Lock, MapPin, Play, Star, X } from 'lucide-react';
import { CAREER_STAGES } from '../data/catalog';
import { isStageUnlocked } from '../data/storage';
import { THEMES } from '../data/themes';
import type { PlayerProgress } from '../types/game';

interface Props {
  progress: PlayerProgress;
  onSelectStage: (stageId: string) => void;
  onClose: () => void;
}

export function CareerModal({ progress, onSelectStage, onClose }: Props) {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-6">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-amber-300/35 bg-slate-950/90 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="font-display text-2xl font-extrabold text-amber-300 sm:text-3xl">
              City-to-City Career
            </h2>
            <p className="text-xs font-medium text-white/70">
              Complete rooftop objectives across Ahmedabad, Old Delhi & Jaipur Uttarayan Night.
            </p>
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/5 text-white transition hover:bg-white/15"
            aria-label="Close Career"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Stage Cards */}
        <div className="custom-scroll grid grid-cols-1 gap-3 overflow-y-auto p-4 sm:grid-cols-2 sm:p-5">
          {CAREER_STAGES.map((stage) => {
            const unlocked = isStageUnlocked(progress, stage.index);
            const record = progress.completedStages[stage.id];
            const theme = THEMES[stage.themeId];
            return (
              <div
                key={stage.id}
                className={`relative flex flex-col justify-between rounded-2xl border p-4 transition ${
                  unlocked
                    ? 'border-white/20 bg-slate-900/80 hover:border-amber-300/60'
                    : 'border-white/10 bg-slate-900/40 opacity-65'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black tracking-wide text-slate-950 uppercase"
                      style={{ backgroundColor: theme.hudAccent }}
                    >
                      <MapPin className="h-3 w-3" />
                      {stage.city}
                    </span>

                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3].map((s) => (
                        <Star
                          key={s}
                          className={`h-3.5 w-3.5 ${
                            record && s <= record.stars
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-white/20'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <h3 className="font-display mt-2 text-xl font-extrabold text-white">
                    {stage.index + 1}. {stage.title}
                  </h3>
                  <p className="text-[11px] font-medium text-white/65">{stage.subtitle}</p>

                  {/* Explicit Objective Checklist */}
                  <ul className="mt-3 space-y-1.5 rounded-xl border border-white/10 bg-slate-950/55 p-2.5">
                    {stage.objectives.map((obj) => (
                      <li
                        key={obj.id}
                        className="flex items-start gap-1.5 text-[11px] font-semibold text-white/90"
                      >
                        <CheckCircle2
                          className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                            record ? 'text-emerald-400' : 'text-amber-300/70'
                          }`}
                        />
                        <span>{obj.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 pt-1">
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold text-amber-300">
                    <Coins className="h-3.5 w-3.5" />+{stage.rewardCoins}
                  </span>

                  {unlocked ? (
                    <button
                      onClick={() => onSelectStage(stage.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-400 px-3.5 py-1.5 text-xs font-black text-slate-950 shadow transition hover:scale-105 active:scale-95"
                    >
                      <Play className="h-3.5 w-3.5 fill-slate-950" />
                      {record ? 'Replay' : 'Fly Stage'}
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-white/55">
                      <Lock className="h-3.5 w-3.5" />
                      Clear Stage {stage.index}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
