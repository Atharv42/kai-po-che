import type { CustomKiteDesign, KiteId } from '../types/game';

export interface StyledKiteDrawOptions {
  kiteId: KiteId;
  size: number;
  primary: string;
  secondary: string;
  accent: string;
  tail: string;
  customDesign?: CustomKiteDesign;
  strokeColor?: string;
  strokeWidth?: number;
}

/**
 * Shared procedural Indian kite body renderer used across:
 * 1) Live Game Canvas (src/engine/renderer.ts)
 * 2) Custom Kite Studio live preview (src/components/KiteStudioModal.tsx)
 * 3) Shareable 1080x1350 Victory Card (src/utils/victoryCard.ts)
 * Draws centered at (0, 0) with nose pointing toward +X.
 */
export function drawStyledKiteBody(
  ctx: CanvasRenderingContext2D,
  opts: StyledKiteDrawOptions
): void {
  const s = opts.size;
  const cd = opts.customDesign;
  const primary = cd?.primaryColor ?? opts.primary;
  const secondary = cd?.secondaryColor ?? opts.secondary;
  const accent = opts.accent;
  const pattern = cd?.pattern ?? 'diamond';
  const tailColor = cd?.primaryColor ? cd.secondaryColor : opts.tail;
  const tailStyle = cd?.tailStyle ?? (opts.kiteId === 'guddi' ? 'tassels' : 'ribbon');

  const wingW =
    opts.kiteId === 'aadhi' ? s * 0.84 : opts.kiteId === 'guddi' ? s * 1.05 : s * 0.96;
  const tipX = s * 1.05;
  const tailX = -s * 0.95;
  const shoulderX = s * 0.14;

  // Paper silhouette path
  ctx.beginPath();
  ctx.moveTo(tipX, 0);
  ctx.lineTo(shoulderX, -wingW);
  ctx.lineTo(tailX, 0);
  ctx.lineTo(shoulderX, wingW);
  ctx.closePath();
  ctx.fillStyle = primary;
  ctx.fill();

  // Pattern clipped strictly inside diamond silhouette
  ctx.save();
  ctx.clip();

  if (pattern === 'stripes') {
    ctx.fillStyle = secondary;
    const stripeW = s * 0.3;
    for (let x = tailX - s * 0.2; x <= tipX + s * 0.3; x += stripeW * 1.85) {
      ctx.beginPath();
      ctx.moveTo(x, -wingW * 1.2);
      ctx.lineTo(x + stripeW, -wingW * 1.2);
      ctx.lineTo(x + stripeW - s * 0.35, wingW * 1.2);
      ctx.lineTo(x - s * 0.35, wingW * 1.2);
      ctx.closePath();
      ctx.fill();
    }
  } else if (pattern === 'sunburst') {
    const cx = s * 0.1;
    const rays = 12;
    ctx.fillStyle = secondary;
    for (let i = 0; i < rays; i += 2) {
      const a0 = (i / rays) * Math.PI * 2;
      const a1 = ((i + 1) / rays) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.arc(cx, 0, s * 1.5, a0, a1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.arc(cx, 0, s * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = secondary;
    ctx.beginPath();
    ctx.arc(cx, 0, s * 0.14, 0, Math.PI * 2);
    ctx.fill();
  } else if (pattern === 'polka') {
    ctx.fillStyle = secondary;
    const r = s * 0.13;
    const coords = [
      [0.45, 0],
      [0.12, -0.45],
      [0.12, 0.45],
      [-0.2, -0.25],
      [-0.2, 0.25],
      [-0.5, 0],
      [0.1, 0],
    ];
    for (const [fx, fy] of coords) {
      ctx.beginPath();
      ctx.arc(s * fx, wingW * fy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (pattern === 'tricolor') {
    // Festive Saffron / Ivory / Emerald bands with subtle center wheel
    ctx.fillStyle = '#f97316';
    ctx.fillRect(s * 0.35, -wingW * 1.1, s * 0.9, wingW * 2.2);
    ctx.fillStyle = '#fefce8';
    ctx.fillRect(-s * 0.22, -wingW * 1.1, s * 0.58, wingW * 2.2);
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(tailX - s * 0.2, -wingW * 1.1, s * 0.94, wingW * 2.2);
    ctx.strokeStyle = '#312e81';
    ctx.lineWidth = Math.max(1.2, s * 0.06);
    ctx.beginPath();
    ctx.arc(s * 0.07, 0, s * 0.18, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Classic diamond
    ctx.fillStyle = secondary;
    ctx.beginPath();
    ctx.moveTo(tipX, 0);
    ctx.lineTo(shoulderX - s * 0.05, -wingW);
    ctx.lineTo(-s * 0.18, 0);
    ctx.lineTo(shoulderX - s * 0.05, wingW);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = cd ? primary : accent;
    ctx.beginPath();
    ctx.moveTo(s * 0.56, 0);
    ctx.lineTo(s * 0.1, -wingW * 0.36);
    ctx.lineTo(-s * 0.35, 0);
    ctx.lineTo(s * 0.1, wingW * 0.36);
    ctx.closePath();
    ctx.fill();

    if (opts.kiteId === 'tukkal') {
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.arc(s * 0.1, 0, s * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();

  // Outer rim stroke
  ctx.beginPath();
  ctx.moveTo(tipX, 0);
  ctx.lineTo(shoulderX, -wingW);
  ctx.lineTo(tailX, 0);
  ctx.lineTo(shoulderX, wingW);
  ctx.closePath();
  ctx.strokeStyle = opts.strokeColor ?? 'rgba(15,23,42,0.45)';
  ctx.lineWidth = opts.strokeWidth ?? 1.4;
  ctx.stroke();

  // Bamboo spine (thar)
  ctx.strokeStyle = 'rgba(120, 53, 15, 0.72)';
  ctx.lineWidth = Math.max(1.2, s * 0.065);
  ctx.beginPath();
  ctx.moveTo(tipX - 2, 0);
  ctx.lineTo(tailX + 2, 0);
  ctx.stroke();

  // Curved bamboo kamani cross-bow spar
  ctx.beginPath();
  ctx.moveTo(shoulderX, -wingW + 1);
  ctx.quadraticCurveTo(s * 0.58, 0, shoulderX, wingW - 1);
  ctx.stroke();

  // Triangular paper tail (poochh)
  ctx.fillStyle = tailColor;
  ctx.beginPath();
  ctx.moveTo(tailX + 2, 0);
  ctx.lineTo(tailX - s * 0.38, -s * 0.26);
  ctx.lineTo(tailX - s * 0.38, s * 0.26);
  ctx.closePath();
  ctx.fill();

  // Side tassels for tassels tail style or Guddi
  if (tailStyle === 'tassels' || opts.kiteId === 'guddi') {
    ctx.fillStyle = secondary;
    ctx.beginPath();
    ctx.arc(shoulderX - 2, -wingW, Math.max(2.6, s * 0.13), 0, Math.PI * 2);
    ctx.arc(shoulderX - 2, wingW, Math.max(2.6, s * 0.13), 0, Math.PI * 2);
    ctx.fill();
  }

  // Optional custom slogan rendered crisply upright relative to cross-spar
  const slogan = cd?.slogan?.trim();
  if (slogan && slogan.length > 0 && s >= 16) {
    ctx.save();
    ctx.rotate(Math.PI * 0.5);
    const fontSize = Math.max(5.8, Math.min(18, s * (slogan.length > 7 ? 0.18 : 0.23)));
    ctx.font = `800 ${fontSize}px "Baloo 2", "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.lineWidth = Math.max(1.8, fontSize * 0.24);
    ctx.lineJoin = 'round';
    ctx.strokeText(slogan, 0, -s * 0.08);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(slogan, 0, -s * 0.08);
    ctx.restore();
  }
}
