import { KITE_CATALOG } from '../data/catalog';
import { THEMES } from '../data/themes';
import { drawStyledKiteBody } from '../engine/kiteArt';
import type { MatchResult } from '../types/game';

const CARD_W = 1080;
const CARD_H = 1350;
const SHARE_URL = 'kai-po-che-lovat.vercel.app';

export async function generateVictoryCardBlob(
  result: MatchResult,
  playerNickname: string
): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const theme = THEMES[result.themeId];
  const mp = result.multiplayer;

  // 1. Arena sky gradient backdrop
  const sky = ctx.createLinearGradient(0, 0, 0, CARD_H);
  for (const stop of theme.skyStops) {
    sky.addColorStop(stop.offset, stop.color);
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Subtle decorative stars on Jaipur night card
  if (theme.hasStars) {
    for (let i = 0; i < 65; i++) {
      const sx = (i * 197 + 43) % CARD_W;
      const sy = (i * 131 + 29) % 760;
      const sr = 1.4 + (i % 3) * 1.1;
      ctx.fillStyle = `rgba(255, 251, 235, ${0.4 + (i % 5) * 0.12})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Sun / Crescent moon glow
  const gx = CARD_W * 0.78;
  const gy = 250;
  const glow = ctx.createRadialGradient(gx, gy, 24, gx, gy, 260);
  glow.addColorStop(0, theme.sunGlow);
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(gx, gy, 260, 0, Math.PI * 2);
  ctx.fill();

  if (theme.isNight) {
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(-0.4);
    ctx.fillStyle = theme.sunColor;
    const sa = 0.34 * Math.PI;
    const ea = 1.66 * Math.PI;
    ctx.beginPath();
    ctx.arc(0, 0, 56, sa, ea, false);
    ctx.quadraticCurveTo(-20, 0, Math.cos(sa) * 56, Math.sin(sa) * 56);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else {
    ctx.fillStyle = theme.sunColor;
    ctx.beginPath();
    ctx.arc(gx, gy, 62, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Stylized Indian rooftop silhouettes across bottom third
  const roofBase = 1090;
  ctx.fillStyle = theme.farLayer;
  let rx = 0;
  for (let i = 0; i < 12; i++) {
    const bw = 96 + (i % 3) * 28;
    const bh = 110 + ((i * 47) % 105);
    ctx.fillRect(rx, roofBase - bh, bw, CARD_H - (roofBase - bh));
    if (theme.id === 'delhi' && i % 4 === 1) {
      ctx.beginPath();
      ctx.arc(rx + bw * 0.5, roofBase - bh, bw * 0.34, Math.PI, 0);
      ctx.fill();
    }
    rx += bw - 8;
  }

  ctx.fillStyle = theme.nearLayer;
  rx = 0;
  for (let i = 0; i < 8; i++) {
    const bw = 152 + (i % 2) * 32;
    const bh = 68 + ((i * 31) % 52);
    ctx.fillRect(rx, roofBase + 95 - bh, bw, CARD_H);
    ctx.fillStyle = theme.roofAccent;
    ctx.fillRect(rx, roofBase + 95 - bh, bw, 8);
    ctx.fillStyle = theme.nearLayer;
    rx += bw - 4;
  }

  // Soft dark scrim overlay for ultra-crisp poster readability
  const scrim = ctx.createLinearGradient(0, 0, 0, CARD_H);
  scrim.addColorStop(0, 'rgba(9, 12, 32, 0.55)');
  scrim.addColorStop(0.5, 'rgba(9, 12, 32, 0.22)');
  scrim.addColorStop(1, 'rgba(9, 12, 32, 0.78)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Festive gold frame border
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(38, 38, CARD_W - 76, CARD_H - 76, 44);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(56, 56, CARD_W - 112, CARD_H - 112, 32);
  ctx.stroke();

  // 3. Header Badge & Title
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.beginPath();
  ctx.roundRect(CARD_W * 0.5 - 210, 96, 420, 56, 28);
  ctx.fill();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = '#fde68a';
  ctx.font = '800 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(theme.name.toUpperCase(), CARD_W * 0.5, 125);

  const headline = result.victory ? 'KAI PO CHE!' : 'BO KATA!';
  const titleGrad = ctx.createLinearGradient(0, 175, 0, 295);
  titleGrad.addColorStop(0, '#fef9c3');
  titleGrad.addColorStop(0.55, result.victory ? '#fb923c' : '#fb7185');
  titleGrad.addColorStop(1, result.victory ? '#e11d48' : '#be123c');
  ctx.font = '800 116px "Baloo 2", system-ui, sans-serif';
  ctx.lineWidth = 14;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.strokeText(headline, CARD_W * 0.5, 248);
  ctx.fillStyle = titleGrad;
  ctx.fillText(headline, CARD_W * 0.5, 248);

  // Matchup Subtitle
  const displayMyName = (mp?.myName ?? playerNickname) || 'You';
  const matchupLine = mp
    ? result.victory
      ? `${displayMyName} defeated ${mp.opponentName}`
      : `${mp.opponentName} defeated ${displayMyName}`
    : result.stageTitle ??
      (result.mode === 'battle_royale'
        ? 'Sky Battle Royale Champion'
        : 'Quick Duel 1v1');

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 36px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(matchupLine, CARD_W * 0.5, 336);

  // 4. Centerpiece Winning Kite Visual (with Custom Design & Slogan!)
  const kiteId = mp?.winningKiteId ?? result.cardKiteId ?? 'patang';
  const design = mp?.winningDesign ?? result.cardDesign;
  const spec = KITE_CATALOG[kiteId];
  const kx = CARD_W * 0.5;
  const ky = 595;

  // Radiant halo
  const kGlow = ctx.createRadialGradient(kx, ky, 30, kx, ky, 250);
  kGlow.addColorStop(0, 'rgba(253, 224, 71, 0.42)');
  kGlow.addColorStop(1, 'rgba(253, 224, 71, 0)');
  ctx.fillStyle = kGlow;
  ctx.beginPath();
  ctx.arc(kx, ky, 250, 0, Math.PI * 2);
  ctx.fill();

  // Flowing string & tail ribbon
  ctx.strokeStyle = 'rgba(254, 249, 195, 0.85)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(kx - 160, 1020);
  ctx.quadraticCurveTo(kx - 90, 820, kx, ky);
  ctx.stroke();

  ctx.strokeStyle = design?.secondaryColor ?? spec.palette.tail;
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(kx - 4, ky + 148);
  ctx.bezierCurveTo(kx - 44, ky + 210, kx + 42, ky + 270, kx - 12, ky + 325);
  ctx.stroke();

  if (design?.tailStyle === 'lantern' || spec.hasLantern) {
    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(kx - 20, ky + 195, 40, 48, 8);
    ctx.fill();
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(kx, ky);
  ctx.rotate(-Math.PI * 0.5 + 0.14);
  drawStyledKiteBody(ctx, {
    kiteId,
    size: 162,
    primary: design?.primaryColor ?? spec.palette.primary,
    secondary: design?.secondaryColor ?? spec.palette.secondary,
    accent: spec.palette.accent,
    tail: design?.secondaryColor ?? spec.palette.tail,
    customDesign: design,
    strokeColor: '#fef9c3',
    strokeWidth: 5,
  });
  ctx.restore();

  // 5. Stats Strip (3 crisp glass cards)
  const cards = mp
    ? [
        { label: 'SCORE', value: `${mp.myRounds} – ${mp.opponentRounds}`, color: '#fbbf24' },
        { label: 'LONG PECH', value: `${mp.longestPechSec}s`, color: '#5eead4' },
        { label: 'CUT TIME', value: `${result.stats.durationSec}s`, color: '#fb7185' },
      ]
    : [
        { label: 'CUTS', value: `${result.stats.cuts}`, color: '#fb923c' },
        { label: 'SCORE', value: `${result.stats.score}`, color: '#5eead4' },
        { label: 'TIME', value: `${Math.round(result.stats.durationSec)}s`, color: '#fde047' },
      ];

  const cardW = 286;
  const cardH = 148;
  const gap = 28;
  const startX = (CARD_W - (cardW * 3 + gap * 2)) * 0.5;
  const cardY = 980;

  cards.forEach((c, idx) => {
    const cx = startX + idx * (cardW + gap);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(cx, cardY, cardW, cardH, 24);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '800 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(c.label, cx + cardW * 0.5, cardY + 46);

    ctx.fillStyle = c.color;
    ctx.font = '800 56px "Baloo 2", system-ui, sans-serif';
    ctx.fillText(c.value, cx + cardW * 0.5, cardY + 102);
  });

  // 6. Footer Brand & URL
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '700 26px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Play Uttarayan Kite-Fighting Live at', CARD_W * 0.5, 1196);

  ctx.fillStyle = '#fbbf24';
  ctx.font = '800 38px "Baloo 2", system-ui, sans-serif';
  ctx.fillText(SHARE_URL, CARD_W * 0.5, 1246);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png', 0.95);
  });
}

export async function shareOrDownloadVictoryCard(
  result: MatchResult,
  playerNickname: string
): Promise<'shared' | 'downloaded' | 'failed'> {
  const blob = await generateVictoryCardBlob(result, playerNickname);
  if (!blob) return 'failed';

  const filename = `kai-po-che-${result.victory ? 'victory' : 'match'}.png`;
  const file = new File([blob], filename, { type: 'image/png' });
  const shareText = result.multiplayer
    ? `KAI PO CHE! ${result.victory ? 'Beat' : 'Flew against'} ${result.multiplayer.opponentName} (${result.multiplayer.myRounds}-${result.multiplayer.opponentRounds}) in Kai Po Che! Challenge me: https://${SHARE_URL}`
    : `KAI PO CHE! Scored ${result.stats.score} in Kai Po Che! Fly online: https://${SHARE_URL}`;

  // Mobile Web Share API (WhatsApp Status / Instagram Stories!)
  try {
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      await navigator.share({
        title: 'Kai Po Che!',
        text: shareText,
        files: [file],
      });
      return 'shared';
    }
  } catch (err) {
    // User cancelled share sheet -> don't force download
    if (err instanceof Error && err.name === 'AbortError') {
      return 'shared';
    }
  }

  // Automatic PNG download fallback on desktop browsers
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}
