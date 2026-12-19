import { useEffect, useRef, useState } from 'react';
import { Palette, RotateCcw, Sparkles, X } from 'lucide-react';
import { KITE_CATALOG } from '../data/catalog';
import {
  createDefaultCustomDesign,
  FESTIVAL_PALETTE,
  sanitizeCustomDesign,
} from '../data/storage';
import { drawStyledKiteBody } from '../engine/kiteArt';
import type {
  CustomKiteDesign,
  KiteId,
  KitePatternStyle,
  KiteTailStyle,
} from '../types/game';

interface Props {
  equippedKite: KiteId;
  initialDesign: CustomKiteDesign;
  onSave: (design: CustomKiteDesign) => void;
  onClose: () => void;
}

const PATTERNS: Array<{ id: KitePatternStyle; label: string }> = [
  { id: 'diamond', label: 'Classic Diamond' },
  { id: 'stripes', label: 'Diagonal Stripes' },
  { id: 'sunburst', label: 'Sunburst' },
  { id: 'polka', label: 'Polka' },
  { id: 'tricolor', label: 'Tricolor Band' },
];

const TAILS: Array<{ id: KiteTailStyle; label: string; hint: string }> = [
  { id: 'ribbon', label: 'Ribbon', hint: 'Flowing streamer' },
  { id: 'tassels', label: 'Tassels', hint: 'Twin wing knots' },
  { id: 'lantern', label: 'Lantern', hint: 'Night glow kandil' },
];

const PRESET_SLOGANS = ['Ustad', 'Kai Po Che!', 'Lapet', 'Dheel De', 'Bo Kata!'];

export function KiteStudioModal({
  equippedKite,
  initialDesign,
  onSave,
  onClose,
}: Props) {
  const [design, setDesign] = useState<CustomKiteDesign>(initialDesign);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const designRef = useRef<CustomKiteDesign>(design);
  designRef.current = design;

  const spec = KITE_CATALOG[equippedKite];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = 300;
    const h = 240;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rafId = 0;
    let t = 0;
    const renderPreview = () => {
      t += 0.025;
      const d = designRef.current;

      // Rich twilight-festival preview sky
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(0.55, '#1e3a5f');
      grad.addColorStop(1, '#c2410c');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Soft warm sun glow behind kite
      const glow = ctx.createRadialGradient(w * 0.5, h * 0.44, 10, w * 0.5, h * 0.44, 96);
      glow.addColorStop(0, 'rgba(254, 240, 138, 0.36)');
      glow.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.44, 96, 0, Math.PI * 2);
      ctx.fill();

      // Delicate breeze streaks
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 4; i++) {
        const sx = ((t * 68 + i * 95) % (w + 90)) - 45;
        const sy = 44 + i * 48;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 44, sy - 6);
        ctx.stroke();
      }

      const cx = w * 0.5 + Math.sin(t * 1.4) * 10;
      const cy = h * 0.44 + Math.cos(t * 2.1) * 7;
      const angle = -Math.PI * 0.5 + Math.sin(t * 1.9) * 0.22;

      // Trailing wind string curving to bottom corner
      ctx.strokeStyle = 'rgba(254, 249, 195, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(w * 0.24, h + 6);
      ctx.quadraticCurveTo(w * 0.38 + Math.sin(t * 2.3) * 12, h * 0.78, cx, cy);
      ctx.stroke();

      // Flowing world-space tail ribbon
      ctx.strokeStyle = d.secondaryColor;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const baseAngle = angle + Math.PI;
      const tx0 = cx + Math.cos(baseAngle) * 56;
      const ty0 = cy + Math.sin(baseAngle) * 56;
      ctx.moveTo(tx0, ty0);
      ctx.bezierCurveTo(
        tx0 + Math.sin(t * 5) * 18,
        ty0 + 24,
        tx0 - Math.sin(t * 5.2) * 20,
        ty0 + 46,
        tx0 + Math.sin(t * 4.4) * 26,
        ty0 + 68
      );
      ctx.stroke();

      // Glowing hanging lantern when tailStyle === 'lantern' or Tukkal
      if (d.tailStyle === 'lantern' || spec.hasLantern) {
        const lx = cx + Math.sin(t * 2.6) * 14;
        const ly = cy + 84;
        const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, 44);
        lg.addColorStop(0, 'rgba(254, 240, 138, 0.92)');
        lg.addColorStop(0.5, 'rgba(249, 115, 22, 0.36)');
        lg.addColorStop(1, 'rgba(249, 115, 22, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(lx, ly, 44, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(tx0, ty0);
        ctx.lineTo(lx, ly - 8);
        ctx.stroke();

        ctx.fillStyle = '#fef3c7';
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(lx - 8, ly - 8, 16, 18, 4);
        ctx.fill();
        ctx.stroke();
      }

      // Draw actual styled kite using shared renderer helper
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      drawStyledKiteBody(ctx, {
        kiteId: equippedKite,
        size: 56,
        primary: d.primaryColor,
        secondary: d.secondaryColor,
        accent: spec.palette.accent,
        tail: d.secondaryColor,
        customDesign: d,
        strokeColor: '#fef9c3',
        strokeWidth: 2.2,
      });
      ctx.restore();

      rafId = window.requestAnimationFrame(renderPreview);
    };

    rafId = window.requestAnimationFrame(renderPreview);
    return () => window.cancelAnimationFrame(rafId);
  }, [equippedKite, spec.hasLantern, spec.palette.accent]);

  const handleSave = () => {
    onSave(sanitizeCustomDesign(design));
    onClose();
  };

  return (
    <div className="absolute inset-0 flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm sm:p-6">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-amber-300/40 bg-slate-950/94 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-fuchsia-500 to-amber-400 text-slate-950 shadow">
              <Palette className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-2xl leading-none font-extrabold text-amber-300">
                Custom Kite Studio
              </h2>
              <p className="mt-0.5 text-[11px] font-medium text-white/65">
                Customizing {spec.name} · Synced live in 1v1 Chhat Duels
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/5 text-white hover:bg-white/15"
            aria-label="Close Studio"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="custom-scroll grid grid-cols-1 gap-4 overflow-y-auto p-4 md:grid-cols-[300px_1fr] md:p-5">
          {/* Live Fluttering Preview */}
          <div className="flex flex-col items-center gap-2">
            <div className="overflow-hidden rounded-2xl border border-amber-300/35 shadow-xl">
              <canvas ref={canvasRef} className="block" />
            </div>
            <button
              onClick={() => setDesign(createDefaultCustomDesign())}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-bold text-white/75 hover:bg-white/10 hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
              Reset Default
            </button>
          </div>

          {/* Controls */}
          <div className="space-y-4">
            {/* Primary Color */}
            <div>
              <div className="mb-1.5 text-[11px] font-extrabold tracking-wider text-amber-200 uppercase">
                Primary Paper Color
              </div>
              <div className="flex flex-wrap gap-2">
                {FESTIVAL_PALETTE.map((c) => (
                  <button
                    key={`p-${c.hex}`}
                    onClick={() => setDesign({ ...design, primaryColor: c.hex })}
                    className={`h-8 w-8 rounded-full border-2 transition ${
                      design.primaryColor === c.hex
                        ? 'scale-110 border-white ring-2 ring-amber-400'
                        : 'border-white/25 hover:scale-105'
                    }`}
                    style={{ backgroundColor: c.hex }}
                    title={c.name}
                    aria-label={`Primary ${c.name}`}
                  />
                ))}
              </div>
            </div>

            {/* Secondary Color */}
            <div>
              <div className="mb-1.5 text-[11px] font-extrabold tracking-wider text-teal-200 uppercase">
                Secondary Pattern Color
              </div>
              <div className="flex flex-wrap gap-2">
                {FESTIVAL_PALETTE.map((c) => (
                  <button
                    key={`s-${c.hex}`}
                    onClick={() => setDesign({ ...design, secondaryColor: c.hex })}
                    className={`h-8 w-8 rounded-full border-2 transition ${
                      design.secondaryColor === c.hex
                        ? 'scale-110 border-white ring-2 ring-teal-300'
                        : 'border-white/25 hover:scale-105'
                    }`}
                    style={{ backgroundColor: c.hex }}
                    title={c.name}
                    aria-label={`Secondary ${c.name}`}
                  />
                ))}
              </div>
            </div>

            {/* Pattern Style */}
            <div>
              <div className="mb-1.5 text-[11px] font-extrabold tracking-wider text-white/75 uppercase">
                Pattern Style
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PATTERNS.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setDesign({ ...design, pattern: p.id })}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                      design.pattern === p.id
                        ? 'bg-amber-400 text-slate-950 shadow'
                        : 'border border-white/15 bg-white/5 text-white/80 hover:bg-white/15'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Tail Style */}
            <div>
              <div className="mb-1.5 text-[11px] font-extrabold tracking-wider text-white/75 uppercase">
                Tail Style
              </div>
              <div className="grid grid-cols-3 gap-2">
                {TAILS.map((tail) => (
                  <button
                    key={tail.id}
                    onClick={() => setDesign({ ...design, tailStyle: tail.id })}
                    className={`rounded-xl border p-2 text-left transition ${
                      design.tailStyle === tail.id
                        ? 'border-teal-300 bg-teal-500/20 text-white'
                        : 'border-white/15 bg-white/5 text-white/75 hover:bg-white/10'
                    }`}
                  >
                    <div className="text-xs font-extrabold">{tail.label}</div>
                    <div className="text-[10px] opacity-75">{tail.hint}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Short Slogan / Tag */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11px] font-extrabold tracking-wider text-white/75 uppercase">
                  Kite Slogan / Tag
                </span>
                <span className="text-[10px] font-bold text-white/50">
                  {design.slogan.length}/12
                </span>
              </div>
              <input
                type="text"
                maxLength={12}
                value={design.slogan}
                onChange={(e) =>
                  setDesign({
                    ...design,
                    slogan: e.target.value.replace(/[^\w\s!?.-]/g, '').slice(0, 12),
                  })
                }
                placeholder="e.g. Ustad, Lapet!"
                className="w-full rounded-xl border border-white/20 bg-slate-900 px-3.5 py-2 text-sm font-bold text-white placeholder-white/35 outline-none focus:border-amber-400"
              />
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {PRESET_SLOGANS.map((tag) => (
                  <button
                    key={tag}
                    onClick={() => setDesign({ ...design, slogan: tag })}
                    className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[10px] font-bold text-amber-200 hover:bg-amber-500/20"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-white/10 px-5 py-3">
          <button
            onClick={onClose}
            className="rounded-xl border border-white/20 bg-white/5 px-4 py-2 text-xs font-bold text-white/80 hover:bg-white/15"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 via-amber-400 to-rose-500 px-5 py-2 text-xs font-black text-slate-950 shadow transition hover:scale-[1.03]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Save Design & Equip
          </button>
        </div>
      </div>
    </div>
  );
}
