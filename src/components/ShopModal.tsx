import { useState } from 'react';
import { Check, Coins, Disc3, Palette, Sparkles, Wind, X } from 'lucide-react';
import { FIRKI_LIST, KITE_LIST, MANJHA_LIST } from '../data/catalog';
import type { FirkiId, KiteId, ManjhaId, PlayerProgress } from '../types/game';
import { KitePreviewSvg } from './KitePreviewSvg';

type Tab = 'kites' | 'manjha' | 'firki';

interface Props {
  progress: PlayerProgress;
  onBuyOrEquipKite: (id: KiteId) => boolean;
  onBuyOrEquipManjha: (id: ManjhaId) => boolean;
  onBuyOrEquipFirki: (id: FirkiId) => boolean;
  onOpenStudio: () => void;
  onClose: () => void;
}

export function ShopModal({
  progress,
  onBuyOrEquipKite,
  onBuyOrEquipManjha,
  onBuyOrEquipFirki,
  onOpenStudio,
  onClose,
}: Props) {
  const [tab, setTab] = useState<Tab>('kites');

  return (
    <div className="absolute inset-0 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-6">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-amber-300/35 bg-slate-950/92 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="font-display text-2xl font-extrabold text-amber-300 sm:text-3xl">
              Patang Bazaar
            </h2>
            <p className="text-xs font-medium text-white/65">
              Upgrade your kites, glass-coated manjha & rooftop firki.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onOpenStudio}
              className="inline-flex items-center gap-1.5 rounded-full border border-fuchsia-300/45 bg-fuchsia-500/15 px-3 py-1.5 text-xs font-extrabold text-fuchsia-200 transition hover:bg-fuchsia-500/25"
            >
              <Palette className="h-3.5 w-3.5 text-amber-300" />
              Customize
            </button>
            <div className="flex items-center gap-1.5 rounded-full border border-amber-300/45 bg-amber-500/15 px-3.5 py-1.5 text-sm font-extrabold text-amber-200">
              <Coins className="h-4 w-4 text-amber-400" />
              {progress.coins}
            </div>
            <button
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/5 text-white transition hover:bg-white/15"
              aria-label="Close Shop"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 border-b border-white/10 px-5 py-2.5">
          {([
            { id: 'kites', label: 'Kites', icon: Wind },
            { id: 'manjha', label: 'Manjha', icon: Sparkles },
            { id: 'firki', label: 'Firki Spools', icon: Disc3 },
          ] as const).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-extrabold transition ${
                  active
                    ? 'bg-amber-400 text-slate-950 shadow'
                    : 'bg-white/5 text-white/75 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Content Grid */}
        <div className="custom-scroll grid grid-cols-1 gap-3 overflow-y-auto p-4 sm:grid-cols-2 sm:p-5">
          {tab === 'kites' &&
            KITE_LIST.map((kite) => {
              const unlocked = progress.unlockedKites.includes(kite.id);
              const equipped = progress.equippedKite === kite.id;
              const affordable = progress.coins >= kite.cost;
              return (
                <div
                  key={kite.id}
                  className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                    equipped
                      ? 'border-amber-300 bg-amber-500/10'
                      : 'border-white/15 bg-slate-900/75 hover:border-white/30'
                  }`}
                >
                  <div className="flex gap-3">
                    <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-slate-950/75">
                      <KitePreviewSvg kite={kite} size={68} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <h3 className="font-display text-xl font-extrabold text-white">
                          {kite.name}
                        </h3>
                        {kite.hasLantern && (
                          <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[9px] font-bold text-amber-200">
                            Night Glow
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-bold text-amber-300">{kite.hindiTag}</div>
                      <p className="mt-1 text-[11px] leading-snug text-white/70">
                        {kite.description}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5">
                    <StatBar label="Agility" value={kite.stats.agility} color="#fb7185" />
                    <StatBar label="Lift" value={kite.stats.lift} color="#2dd4bf" />
                    <StatBar label="Stability" value={kite.stats.stability} color="#fbbf24" />
                    <StatBar label="Speed" value={kite.stats.speed} color="#38bdf8" />
                  </div>

                  <ActionButton
                    unlocked={unlocked}
                    equipped={equipped}
                    affordable={affordable}
                    cost={kite.cost}
                    onClick={() => onBuyOrEquipKite(kite.id)}
                  />
                </div>
              );
            })}

          {tab === 'manjha' &&
            MANJHA_LIST.map((m) => {
              const unlocked = progress.unlockedManjha.includes(m.id);
              const equipped = progress.equippedManjha === m.id;
              const affordable = progress.coins >= m.cost;
              return (
                <div
                  key={m.id}
                  className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                    equipped
                      ? 'border-amber-300 bg-amber-500/10'
                      : 'border-white/15 bg-slate-900/75 hover:border-white/30'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-xl font-extrabold text-white">{m.name}</h3>
                        <span className="text-[11px] font-bold text-teal-300">{m.origin}</span>
                      </div>
                      <div
                        className="h-9 w-9 rounded-full border-2 border-white/40 shadow-inner"
                        style={{
                          background: `repeating-radial-gradient(circle, ${m.glintColor} 0 2px, #0f172a 2px 5px)`,
                        }}
                      />
                    </div>
                    <p className="mt-2 text-[11px] leading-snug text-white/70">{m.description}</p>
                    <div className="mt-3 space-y-1.5">
                      <StatBar label="Sharpness" value={m.stats.sharpness} color="#fb7185" />
                      <StatBar label="Strength" value={m.stats.strength} color="#2dd4bf" />
                      <StatBar label="Wind Drag" value={m.stats.drag} color="#f59e0b" />
                    </div>
                  </div>

                  <ActionButton
                    unlocked={unlocked}
                    equipped={equipped}
                    affordable={affordable}
                    cost={m.cost}
                    onClick={() => onBuyOrEquipManjha(m.id)}
                  />
                </div>
              );
            })}

          {tab === 'firki' &&
            FIRKI_LIST.map((f) => {
              const unlocked = progress.unlockedFirki.includes(f.id);
              const equipped = progress.equippedFirki === f.id;
              const affordable = progress.coins >= f.cost;
              return (
                <div
                  key={f.id}
                  className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                    equipped
                      ? 'border-amber-300 bg-amber-500/10'
                      : 'border-white/15 bg-slate-900/75 hover:border-white/30'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-xl font-extrabold text-white">{f.name}</h3>
                      <div
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/30"
                        style={{ backgroundColor: `${f.accentColor}33` }}
                      >
                        <Disc3 className="h-5 w-5" style={{ color: f.accentColor }} />
                      </div>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-snug text-white/70">{f.description}</p>
                    <div className="mt-3 space-y-1.5">
                      <StatBar label="Lapet Speed" value={f.stats.lapet} color="#fbbf24" />
                      <StatBar label="Line Length" value={f.stats.length} color="#38bdf8" />
                      <StatBar label="Dheel Flow" value={f.stats.dheelFlow} color="#2dd4bf" />
                    </div>
                  </div>

                  <ActionButton
                    unlocked={unlocked}
                    equipped={equipped}
                    affordable={affordable}
                    cost={f.cost}
                    onClick={() => onBuyOrEquipFirki(f.id)}
                  />
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}

function StatBar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div>
      <div className="mb-0.5 flex justify-between text-[10px] font-bold text-white/75">
        <span>{label}</span>
        <span>{value}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/12">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${value}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}

function ActionButton({
  unlocked,
  equipped,
  affordable,
  cost,
  onClick,
}: {
  unlocked: boolean;
  equipped: boolean;
  affordable: boolean;
  cost: number;
  onClick: () => void;
}) {
  if (equipped) {
    return (
      <div className="mt-3 flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/20 py-2 text-xs font-extrabold text-emerald-200">
        <Check className="h-3.5 w-3.5" />
        Equipped
      </div>
    );
  }
  if (unlocked) {
    return (
      <button
        onClick={onClick}
        className="mt-3 w-full rounded-xl border border-white/25 bg-white/10 py-2 text-xs font-extrabold text-white transition hover:bg-white/20 active:scale-[0.98]"
      >
        Equip
      </button>
    );
  }
  return (
    <button
      onClick={onClick}
      disabled={!affordable}
      className={`mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black transition ${
        affordable
          ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 shadow hover:scale-[1.02] active:scale-[0.98]'
          : 'cursor-not-allowed border border-white/10 bg-white/5 text-white/40'
      }`}
    >
      <Coins className="h-3.5 w-3.5" />
      Unlock ({cost})
    </button>
  );
}
