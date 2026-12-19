import { Home, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';

interface Props {
  muted: boolean;
  onResume: () => void;
  onRestart: () => void;
  onToggleMute: () => void;
  onHome: () => void;
}

export function PauseModal({ muted, onResume, onRestart, onToggleMute, onHome }: Props) {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-3xl border border-amber-300/35 bg-slate-950/92 p-6 text-center shadow-2xl">
        <h2 className="font-display text-3xl font-extrabold text-amber-300">Paused</h2>

        <div className="mt-3 space-y-1.5 rounded-2xl border border-white/10 bg-slate-900/75 p-3 text-left text-xs text-white/80">
          <div className="flex justify-between">
            <span className="font-bold text-white">Steer / Dive</span>
            <span>Mouse or A / D / ← →</span>
          </div>
          <div className="flex justify-between">
            <span className="font-bold text-amber-300">Kheech (Pull)</span>
            <span>Left Click / W / Space</span>
          </div>
          <div className="flex justify-between">
            <span className="font-bold text-teal-300">Dheel (Counter)</span>
            <span>Right Click / S / Shift</span>
          </div>
          <p className="pt-1 text-[10px] leading-snug text-white/60">
            Tip: Release <strong>Dheel</strong> when an opponent recklessly holds <strong>Kheech</strong> to burn through their line faster!
          </p>
        </div>

        <div className="mt-4 space-y-2">
          <button
            onClick={onResume}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-400 py-2.5 text-sm font-black text-slate-950 shadow transition hover:scale-[1.02]"
          >
            <Play className="h-4 w-4 fill-slate-950" />
            Resume Flight
          </button>

          <div className="grid grid-cols-3 gap-2">
            <button
              onClick={onRestart}
              className="flex items-center justify-center gap-1 rounded-xl border border-white/20 bg-white/5 py-2 text-xs font-bold text-white hover:bg-white/15"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restart
            </button>
            <button
              onClick={onToggleMute}
              className="flex items-center justify-center gap-1 rounded-xl border border-white/20 bg-white/5 py-2 text-xs font-bold text-white hover:bg-white/15"
            >
              {muted ? <VolumeX className="h-3.5 w-3.5 text-rose-300" /> : <Volume2 className="h-3.5 w-3.5 text-amber-300" />}
              {muted ? 'Muted' : 'Sound'}
            </button>
            <button
              onClick={onHome}
              className="flex items-center justify-center gap-1 rounded-xl border border-white/20 bg-white/5 py-2 text-xs font-bold text-white hover:bg-white/15"
            >
              <Home className="h-3.5 w-3.5" />
              Menu
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
