import { THEMES, type ThemePalette } from '../data/themes';
import type {
  Firework,
  FloatingCallout,
  KiteEntity,
  Particle,
  PechState,
  ThemeId,
  WindState,
} from '../types/game';
import { clamp, lerp, ROOF_Y, WORLD_H, WORLD_W } from './math';

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
  shake: number;
}

interface CloudSeed {
  x: number;
  y: number;
  scale: number;
  speed: number;
  puffs: number;
}

interface StarSeed {
  x: number;
  y: number;
  size: number;
  phase: number;
}

interface DistantLantern {
  x: number;
  y: number;
  speedY: number;
  driftPhase: number;
  size: number;
}

interface PigeonSeed {
  x: number;
  y: number;
  speed: number;
  phase: number;
  size: number;
}

interface BuildingSpec {
  x: number;
  w: number;
  h: number;
  colorShift: number;
  hasTank?: boolean;
  hasDish?: boolean;
  hasDome?: boolean;
  hasMinaret?: boolean;
  hasChhatri?: boolean;
  hasFlag?: boolean;
  flagColorIdx: number;
  windowsCols: number;
  windowsRows: number;
}

export class GameRenderer {
  private clouds: CloudSeed[] = [];
  private stars: StarSeed[] = [];
  private skyLanterns: DistantLantern[] = [];
  private pigeons: PigeonSeed[] = [];
  private farBuildings: BuildingSpec[] = [];
  private midBuildings: BuildingSpec[] = [];
  private nearBuildings: BuildingSpec[] = [];
  private viewScale = 1;
  private offsetX = 0;
  private offsetY = 0;
  private cssWidth = WORLD_W;
  private cssHeight = WORLD_H;

  constructor() {
    this.seedEnvironment();
  }

  private seedEnvironment(): void {
    // Fluffy layered clouds
    for (let i = 0; i < 9; i++) {
      this.clouds.push({
        x: (i * 195 + Math.random() * 60) % (WORLD_W + 460) - 230,
        y: 68 + (i % 4) * 58 + Math.random() * 28,
        scale: 0.65 + Math.random() * 0.85,
        speed: 14 + Math.random() * 18,
        puffs: 3 + (i % 3),
      });
    }

    // Night stars
    for (let i = 0; i < 95; i++) {
      this.stars.push({
        x: Math.random() * (WORLD_W + 600) - 300,
        y: Math.random() * 420 - 40,
        size: 0.9 + Math.random() * 2.1,
        phase: Math.random() * Math.PI * 2,
      });
    }

    // Floating sky lanterns for Jaipur Uttarayan Night
    for (let i = 0; i < 16; i++) {
      this.skyLanterns.push({
        x: Math.random() * (WORLD_W + 240) - 120,
        y: 60 + Math.random() * 460,
        speedY: 11 + Math.random() * 14,
        driftPhase: Math.random() * Math.PI * 2,
        size: 5 + Math.random() * 7,
      });
    }

    // Flocking pigeons for Old Delhi Sunset
    for (let i = 0; i < 14; i++) {
      this.pigeons.push({
        x: Math.random() * WORLD_W,
        y: 120 + Math.random() * 200,
        speed: 48 + Math.random() * 34,
        phase: Math.random() * Math.PI * 2,
        size: 5 + Math.random() * 3.5,
      });
    }

    // Far skyline (extend past 0..1280 for ultrawide screens)
    let x = -360;
    let idx = 0;
    while (x < WORLD_W + 380) {
      const w = 78 + ((idx * 37) % 68);
      const h = 115 + ((idx * 53) % 98);
      this.farBuildings.push({
        x,
        w,
        h,
        colorShift: (idx % 3) * 0.04,
        hasDome: idx % 7 === 2,
        hasMinaret: idx % 9 === 4,
        hasChhatri: idx % 5 === 1,
        flagColorIdx: idx % 5,
        windowsCols: 0,
        windowsRows: 0,
      });
      x += w - 6;
      idx++;
    }

    // Mid pol / haveli facades
    x = -340;
    idx = 0;
    while (x < WORLD_W + 360) {
      const w = 92 + ((idx * 29) % 58);
      const h = 88 + ((idx * 41) % 64);
      this.midBuildings.push({
        x,
        w,
        h,
        colorShift: (idx % 4) * 0.05,
        hasTank: idx % 4 === 1,
        hasChhatri: idx % 6 === 0,
        hasFlag: idx % 3 === 0,
        flagColorIdx: idx % 5,
        windowsCols: Math.max(2, Math.floor(w / 28)),
        windowsRows: Math.max(2, Math.floor(h / 34)),
      });
      x += w - 4;
      idx++;
    }

    // Near playable terrace rooftops
    x = -320;
    idx = 0;
    while (x < WORLD_W + 340) {
      const w = 128 + ((idx * 43) % 58);
      const h = 58 + ((idx * 23) % 34);
      this.nearBuildings.push({
        x,
        w,
        h,
        colorShift: (idx % 3) * 0.04,
        hasTank: idx % 3 === 1,
        hasDish: idx % 4 === 2,
        hasFlag: idx % 2 === 0,
        flagColorIdx: (idx * 2) % 5,
        windowsCols: Math.max(2, Math.floor(w / 34)),
        windowsRows: 1,
      });
      x += w - 2;
      idx++;
    }
  }

  public updateBackdrop(wind: WindState, dt: number): void {
    const dirX = Math.cos(wind.angle);
    const windFactor = wind.speed / 75;

    for (const c of this.clouds) {
      c.x += (c.speed * windFactor * (dirX >= 0 ? 1 : -1)) * dt;
      if (c.x > WORLD_W + 320) c.x = -320;
      if (c.x < -320) c.x = WORLD_W + 320;
    }

    for (const l of this.skyLanterns) {
      l.y -= l.speedY * dt;
      l.x += (Math.sin(wind.time * 0.9 + l.driftPhase) * 14 + dirX * wind.speed * 0.22) * dt;
      if (l.y < -40) {
        l.y = ROOF_Y - 12;
        l.x = Math.random() * (WORLD_W + 240) - 120;
      }
      if (l.x > WORLD_W + 200) l.x = -180;
      if (l.x < -200) l.x = WORLD_W + 180;
    }

    for (const p of this.pigeons) {
      p.x += p.speed * dt;
      p.y += Math.sin(wind.time * 2.2 + p.phase) * 12 * dt;
      if (p.x > WORLD_W + 180) {
        p.x = -140;
        p.y = 110 + Math.random() * 210;
      }
    }
  }

  public screenToWorld(clientX: number, clientY: number, rect: DOMRect): { x: number; y: number } {
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - this.offsetX) / this.viewScale,
      y: (sy - this.offsetY) / this.viewScale,
    };
  }

  public render(
    ctx: CanvasRenderingContext2D,
    cssW: number,
    cssH: number,
    themeId: ThemeId,
    wind: WindState,
    kites: KiteEntity[],
    peches: PechState[],
    particles: Particle[],
    fireworks: Firework[],
    camera: CameraState,
    cutCamActive: boolean,
    callouts: FloatingCallout[] = []
  ): void {
    this.cssWidth = cssW;
    this.cssHeight = cssH;
    const theme = THEMES[themeId];

    // Base cover/contain fit so full 1280x720 sky stays comfortably visible across aspect ratios
    const fitScale = Math.min(cssW / WORLD_W, cssH / WORLD_H);
    const baseScale = Math.max(fitScale, Math.min(cssW / WORLD_W, cssH / WORLD_H) * 1.0);
    const totalScale = baseScale * camera.zoom;
    this.viewScale = totalScale;

    const shakeX = camera.shake > 0 ? (Math.random() - 0.5) * camera.shake * 14 : 0;
    const shakeY = camera.shake > 0 ? (Math.random() - 0.5) * camera.shake * 14 : 0;

    this.offsetX = cssW * 0.5 - camera.x * totalScale + shakeX;
    this.offsetY = cssH * 0.5 - camera.y * totalScale + shakeY;

    // 1. Full-viewport sky gradient (zero letterboxing bars!)
    const skyGrad = ctx.createLinearGradient(0, 0, 0, cssH);
    for (const stop of theme.skyStops) {
      skyGrad.addColorStop(stop.offset, stop.color);
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, cssW, cssH);

    ctx.save();
    ctx.translate(this.offsetX, this.offsetY);
    ctx.scale(totalScale, totalScale);

    // 2. Celestial body + stars + drifting clouds + theme atmosphere
    this.drawSkyDetails(ctx, theme, wind, camera.x);

    // 3. Fireworks behind rooftops/kites (Jaipur Night Mode)
    if (theme.hasFireworks) {
      this.drawFireworks(ctx, fireworks);
    }

    // 4. Parallax wind gusts streaks
    this.drawWindStreaks(ctx, wind, theme);

    // 5. Three-layer Indian rooftop skyline (parallax shift subtly tracks camera!)
    this.drawParallaxRooftops(ctx, theme, wind, camera.x, kites);

    // 6. Battle Royale shrinking safe wind zone curtain
    if (wind.safeZone) {
      this.drawSafeZone(ctx, wind);
    }

    // 7. Kite strings (drawn cleanly behind kite bodies for crisp readability)
    for (const kite of kites) {
      this.drawKiteString(ctx, kite, theme, wind);
    }

    // 8. Kites (non-cut first, then player on top, then drifting lootable kites prominently visible)
    const sorted = [...kites].sort((a, b) => {
      if (a.isPlayer !== b.isPlayer) return a.isPlayer ? 1 : -1;
      if (a.isCut !== b.isCut) return a.isCut ? 1 : -1;
      return 0;
    });
    for (const kite of sorted) {
      if (!kite.alive && !kite.isCut) continue;
      this.drawKite(ctx, kite, theme, wind);
    }

    // 9. Active Pech sparks glow ring & diegetic tactic badge
    for (const pech of peches) {
      const ka = kites.find((k) => k.id === pech.kiteAId);
      const kb = kites.find((k) => k.id === pech.kiteBId);
      if (ka && kb) {
        this.drawPechOverlay(ctx, pech, ka, kb, wind.time);
      }
    }

    // 10. Particles (sparks, confetti, firework bursts, shockwave rings)
    this.drawParticles(ctx, particles);

    // 10b. Floating quick-chat callout speech bubbles above rooftops (Chhat Duel)
    if (callouts.length > 0) {
      this.drawFloatingCallouts(ctx, callouts);
    }

    // 11. Subtle atmospheric horizon tint
    const hazeGrad = ctx.createLinearGradient(0, ROOF_Y - 120, 0, ROOF_Y + 25);
    hazeGrad.addColorStop(0, 'rgba(0,0,0,0)');
    hazeGrad.addColorStop(1, theme.hazeColor);
    ctx.fillStyle = hazeGrad;
    ctx.fillRect(-500, ROOF_Y - 120, WORLD_W + 1000, 145);

    ctx.restore();

    // 12. Cut-Cam dramatic subtle golden/indigo vignette border flash
    if (cutCamActive) {
      const vig = ctx.createRadialGradient(
        cssW * 0.5,
        cssH * 0.5,
        Math.min(cssW, cssH) * 0.25,
        cssW * 0.5,
        cssH * 0.5,
        Math.max(cssW, cssH) * 0.72
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, theme.isNight ? 'rgba(251,191,36,0.22)' : 'rgba(15,23,42,0.34)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, cssW, cssH);
    }

    // 13. Subtle wind gust vignette streaks near edges
    if (wind.gustIntensity > 0.25) {
      ctx.save();
      ctx.globalAlpha = (wind.gustIntensity - 0.25) * 0.16;
      ctx.strokeStyle = theme.isNight ? '#c4b5fd' : '#ffffff';
      ctx.lineWidth = 2;
      const dir = Math.cos(wind.angle) >= 0 ? 1 : -1;
      for (let i = 0; i < 6; i++) {
        const y = ((i * 137 + wind.time * 90) % cssH);
        const x = ((wind.time * 920 * dir + i * 280) % (cssW + 300) + (cssW + 300)) % (cssW + 300) - 150;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 95 * dir, y + Math.sin(wind.angle) * 28);
        ctx.stroke();
      }
      ctx.restore();
    }
    void this.cssWidth;
    void this.cssHeight;
  }

  private drawSkyDetails(
    ctx: CanvasRenderingContext2D,
    theme: ThemePalette,
    wind: WindState,
    camX: number
  ): void {
    const px = (camX - WORLD_W * 0.5) * 0.12;

    // Stars (Jaipur Night Mode)
    if (theme.hasStars) {
      for (const s of this.stars) {
        const twinkle = 0.45 + 0.55 * Math.sin(wind.time * 2.4 + s.phase);
        ctx.fillStyle = `rgba(255, 251, 235, ${twinkle.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(s.x + px * 0.3, s.y, s.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Sun or Crescent Moon
    const sunX = WORLD_W * theme.sunX + px * 0.2;
    const sunY = WORLD_H * theme.sunY;
    const glow = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, theme.isNight ? 130 : 210);
    glow.addColorStop(0, theme.sunGlow);
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, theme.isNight ? 130 : 210, 0, Math.PI * 2);
    ctx.fill();

    if (theme.isNight) {
      // True crisp hollow crescent moon (no opaque masking circle over stars/glow)
      ctx.save();
      ctx.translate(sunX, sunY);
      ctx.rotate(-0.4);
      ctx.fillStyle = theme.sunColor;
      ctx.shadowColor = 'rgba(254, 243, 199, 0.6)';
      ctx.shadowBlur = 18;
      const startA = 0.34 * Math.PI;
      const endA = 1.66 * Math.PI;
      ctx.beginPath();
      ctx.arc(0, 0, 31, startA, endA, false);
      ctx.quadraticCurveTo(-11, 0, Math.cos(startA) * 31, Math.sin(startA) * 31);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = theme.sunColor;
      ctx.beginPath();
      ctx.arc(sunX, sunY, theme.id === 'delhi' ? 48 : 38, 0, Math.PI * 2);
      ctx.fill();
    }

    // Floating background lanterns (Jaipur Uttarayan)
    if (theme.isNight) {
      for (const l of this.skyLanterns) {
        const lx = l.x + px * 0.45;
        const glowR = l.size * 3.1;
        const lg = ctx.createRadialGradient(lx, l.y, 1, lx, l.y, glowR);
        lg.addColorStop(0, 'rgba(253, 224, 71, 0.72)');
        lg.addColorStop(0.5, 'rgba(249, 115, 22, 0.25)');
        lg.addColorStop(1, 'rgba(249, 115, 22, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(lx, l.y, glowR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.roundRect(lx - l.size * 0.45, l.y - l.size * 0.6, l.size * 0.9, l.size * 1.15, 2.5);
        ctx.fill();
      }
    }

    // Clouds drifting with live wind
    for (const c of this.clouds) {
      const cx = c.x + px * 0.55;
      ctx.save();
      ctx.translate(cx, c.y);
      ctx.scale(c.scale, c.scale);
      ctx.fillStyle = theme.cloudColor;
      ctx.beginPath();
      for (let i = 0; i < c.puffs; i++) {
        const ox = (i - (c.puffs - 1) * 0.5) * 32;
        const oy = Math.abs(i - (c.puffs - 1) * 0.5) * 6;
        const r = 24 + (i % 2 === 0 ? 8 : 2);
        ctx.moveTo(ox + r, oy);
        ctx.arc(ox, oy, r, 0, Math.PI * 2);
      }
      ctx.fill();

      ctx.fillStyle = theme.cloudHighlight;
      ctx.beginPath();
      ctx.arc(0, -10, 22, 0, Math.PI * 2);
      ctx.arc(-26, -3, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Flocking pigeons silhouette in Old Delhi Sunset
    if (theme.id === 'delhi') {
      ctx.strokeStyle = 'rgba(42, 18, 34, 0.72)';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      for (const p of this.pigeons) {
        const flap = Math.sin(wind.time * 12 + p.phase) * p.size * 0.7;
        ctx.beginPath();
        ctx.moveTo(p.x - p.size, p.y + flap);
        ctx.quadraticCurveTo(p.x - p.size * 0.3, p.y - p.size * 0.4, p.x, p.y);
        ctx.quadraticCurveTo(p.x + p.size * 0.3, p.y - p.size * 0.4, p.x + p.size, p.y + flap);
        ctx.stroke();
      }
    }
  }

  private drawWindStreaks(
    ctx: CanvasRenderingContext2D,
    wind: WindState,
    theme: ThemePalette
  ): void {
    const dirX = Math.cos(wind.angle);
    const dirY = Math.sin(wind.angle);
    const alpha = 0.08 + wind.gustIntensity * 0.22;
    ctx.save();
    ctx.strokeStyle = theme.isNight
      ? `rgba(224, 231, 255, ${alpha})`
      : `rgba(255, 255, 255, ${alpha})`;
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';

    const count = wind.gustIntensity > 0.2 ? 12 : 6;
    for (let i = 0; i < count; i++) {
      const speed = (140 + (i % 3) * 55) * (wind.speed / 75);
      const rawX = ((wind.time * speed * dirX + i * 230) % (WORLD_W + 300) + (WORLD_W + 300)) % (WORLD_W + 300) - 150;
      const y = 78 + ((i * 89) % 410);
      const len = 38 + wind.gustIntensity * 68;
      ctx.beginPath();
      ctx.moveTo(rawX, y);
      ctx.quadraticCurveTo(
        rawX + dirX * len * 0.5,
        y + dirY * len * 0.5 + Math.sin(wind.time * 4 + i) * 6,
        rawX + dirX * len,
        y + dirY * len
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawParallaxRooftops(
    ctx: CanvasRenderingContext2D,
    theme: ThemePalette,
    wind: WindState,
    camX: number,
    kites: KiteEntity[]
  ): void {
    const shiftFar = (camX - WORLD_W * 0.5) * 0.14;
    const shiftMid = (camX - WORLD_W * 0.5) * 0.06;
    const baseY = WORLD_H + 620;

    // Layer 1: Far historic skyline (domes, minarets, chhatris)
    ctx.save();
    ctx.translate(shiftFar, 0);
    for (const b of this.farBuildings) {
      const top = ROOF_Y + 42 - b.h;
      ctx.fillStyle = theme.farLayer;
      ctx.fillRect(b.x, top, b.w, baseY - top);

      // Old Delhi mosques/domes & slender minarets
      if (theme.id === 'delhi' && b.hasDome) {
        const cx = b.x + b.w * 0.5;
        ctx.beginPath();
        ctx.arc(cx, top, b.w * 0.34, Math.PI, 0, false);
        ctx.fill();
        ctx.fillRect(cx - 2, top - b.w * 0.44, 4, 16);
      }
      if (theme.id === 'delhi' && b.hasMinaret) {
        const mx = b.x + b.w * 0.18;
        ctx.fillRect(mx - 6, top - 62, 12, 66);
        ctx.beginPath();
        ctx.arc(mx, top - 64, 9, Math.PI, 0, false);
        ctx.fill();
      }

      // Jaipur Hawa Mahal-inspired chhatri domes
      if (theme.id === 'jaipur' && b.hasChhatri) {
        const cx = b.x + b.w * 0.5;
        ctx.fillRect(cx - 16, top - 22, 32, 22);
        ctx.beginPath();
        ctx.arc(cx, top - 22, 18, Math.PI, 0, false);
        ctx.fill();
      }
    }
    ctx.restore();

    // Layer 2: Mid Pol / Haveli facades + glowing windows + bunting
    ctx.save();
    ctx.translate(shiftMid, 0);
    for (const b of this.midBuildings) {
      const top = ROOF_Y + 70 - b.h;
      ctx.fillStyle = theme.midLayer;
      ctx.fillRect(b.x, top, b.w, baseY - top);
      // Terrace parapet ledge
      ctx.fillStyle = theme.roofAccent;
      ctx.fillRect(b.x - 2, top - 5, b.w + 4, 7);

      // Arched jharokha windows
      for (let r = 0; r < b.windowsRows; r++) {
        for (let c = 0; c < b.windowsCols; c++) {
          const wx = b.x + 12 + c * ((b.w - 24) / Math.max(1, b.windowsCols - 0.1));
          const wy = top + 16 + r * 28;
          const lit = ((b.x + r * 7 + c * 13) % 3 !== 0) || theme.isNight;
          ctx.fillStyle = lit
            ? theme.windowGlow
            : 'rgba(15, 23, 42, 0.25)';
          ctx.beginPath();
          ctx.arc(wx + 5, wy + 5, 5, Math.PI, 0);
          ctx.lineTo(wx + 10, wy + 16);
          ctx.lineTo(wx, wy + 16);
          ctx.closePath();
          ctx.fill();
        }
      }

      if (b.hasTank) {
        this.drawWaterTank(ctx, b.x + b.w * 0.68, top - 5, theme.isNight);
      }
      if (b.hasFlag) {
        this.drawWindFlag(
          ctx,
          b.x + b.w * 0.26,
          top - 5,
          theme.flagColors[b.flagColorIdx],
          wind,
          28
        );
      }
    }
    ctx.restore();

    // Clothesline between Ahmedabad / Delhi rooftops with wind-blown sarees!
    if (theme.id === 'ahmedabad' || theme.id === 'delhi') {
      this.drawClothesline(ctx, 180, ROOF_Y + 6, 460, ROOF_Y + 14, wind, theme.buntingColors);
      this.drawClothesline(ctx, 820, ROOF_Y + 10, 1110, ROOF_Y - 2, wind, theme.flagColors);
    }

    // Layer 3: Foreground rooftops + tanks + dishes + bunting + flags
    for (let i = 0; i < this.nearBuildings.length; i++) {
      const b = this.nearBuildings[i];
      const top = ROOF_Y + 95 - b.h;
      ctx.fillStyle = theme.nearLayer;
      ctx.fillRect(b.x, top, b.w, baseY - top);

      // Warm cornice highlight
      ctx.fillStyle = theme.roofAccent;
      ctx.globalAlpha = 0.72;
      ctx.fillRect(b.x, top, b.w, 6);
      ctx.globalAlpha = 1;

      if (b.hasTank) {
        this.drawWaterTank(ctx, b.x + b.w * 0.76, top, theme.isNight);
      }
      if (b.hasDish) {
        this.drawSatelliteDish(ctx, b.x + b.w * 0.2, top, theme.isNight);
      }
      if (b.hasFlag) {
        this.drawWindFlag(
          ctx,
          b.x + b.w * 0.5,
          top,
          theme.flagColors[b.flagColorIdx],
          wind,
          40
        );
      }

      // Festive toran/bunting across adjacent terraces
      if (i < this.nearBuildings.length - 1 && i % 2 === 0) {
        const next = this.nearBuildings[i + 1];
        const nextTop = ROOF_Y + 95 - next.h;
        this.drawFestiveBunting(
          ctx,
          b.x + b.w * 0.88,
          top + 2,
          next.x + next.w * 0.14,
          nextTop + 2,
          theme.buntingColors,
          wind
        );
      }
    }

    // Draw rooftop ground foundation skirt so tall/narrow viewports never reveal sky under buildings
    ctx.fillStyle = theme.nearLayer;
    ctx.fillRect(-1000, ROOF_Y + 92, WORLD_W + 2000, 900);

    // Draw rooftop flyers & animated spinning firki spools at each active kite's anchor
    for (const kite of kites) {
      this.drawRooftopFlyer(ctx, kite, theme, wind.time);
    }
  }

  private drawWaterTank(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    isNight: boolean
  ): void {
    // Classic ribbed rooftop water tank
    ctx.fillStyle = isNight ? '#0f172a' : '#1e293b';
    ctx.fillRect(x - 15, y - 24, 30, 24);
    ctx.fillStyle = isNight ? '#1e293b' : '#334155';
    ctx.fillRect(x - 17, y - 27, 34, 4);
    ctx.fillRect(x - 16, y - 16, 32, 2);
    ctx.fillRect(x - 16, y - 8, 32, 2);
    ctx.fillRect(x - 7, y - 30, 14, 4);
  }

  private drawSatelliteDish(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    isNight: boolean
  ): void {
    ctx.save();
    ctx.strokeStyle = isNight ? '#334155' : '#475569';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - 16);
    ctx.stroke();

    ctx.fillStyle = isNight ? '#475569' : '#e2e8f0';
    ctx.beginPath();
    ctx.ellipse(x + 2, y - 19, 11, 6, -0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawWindFlag(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    color: string,
    wind: WindState,
    poleH: number
  ): void {
    const dir = Math.cos(wind.angle) >= 0 ? 1 : -1;
    const strength = clamp(wind.speed / 120, 0.45, 1.4);
    const flagW = 24 * strength;
    const wave = Math.sin(wind.time * (6 + wind.gustIntensity * 11) + x * 0.1) * (5 + wind.gustIntensity * 7);

    ctx.save();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - poleH);
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - poleH);
    ctx.quadraticCurveTo(
      x + dir * flagW * 0.55,
      y - poleH + 3 + wave * 0.6,
      x + dir * flagW,
      y - poleH + 7 + wave
    );
    ctx.lineTo(x, y - poleH + 15);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawClothesline(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    wind: WindState,
    colors: string[]
  ): void {
    const dir = Math.cos(wind.angle) >= 0 ? 1 : -1;
    const sway = (10 + wind.gustIntensity * 18) * dir;
    ctx.save();
    ctx.strokeStyle = 'rgba(30, 27, 75, 0.65)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + x2) * 0.5, Math.max(y1, y2) + 22, x2, y2);
    ctx.stroke();

    for (let i = 1; i <= 4; i++) {
      const t = i / 5;
      const cx = lerp(x1, x2, t);
      const cy = lerp(y1, y2, t) + Math.sin(t * Math.PI) * 16;
      const wave = Math.sin(wind.time * (5 + wind.gustIntensity * 8) + i * 1.6) * 6;
      ctx.fillStyle = colors[i % colors.length];
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy);
      ctx.lineTo(cx + 10, cy);
      ctx.lineTo(cx + 12 + sway * 0.75 + wave, cy + 28);
      ctx.lineTo(cx - 8 + sway * 0.65 + wave, cy + 26);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawFestiveBunting(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    colors: string[],
    wind: WindState
  ): void {
    const flags = 6;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + x2) * 0.5, Math.max(y1, y2) + 18, x2, y2);
    ctx.stroke();

    for (let i = 0; i < flags; i++) {
      const t = (i + 0.5) / flags;
      const bx = lerp(x1, x2, t);
      const by = lerp(y1, y2, t) + Math.sin(t * Math.PI) * 14;
      const flutter = Math.sin(wind.time * 7 + i) * (2 + wind.gustIntensity * 4);
      ctx.fillStyle = colors[i % colors.length];
      ctx.beginPath();
      ctx.moveTo(bx - 5, by);
      ctx.lineTo(bx + 5, by);
      ctx.lineTo(bx + flutter, by + 11);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawRooftopFlyer(
    ctx: CanvasRenderingContext2D,
    kite: KiteEntity,
    theme: ThemePalette,
    time: number
  ): void {
    const ax = kite.string.anchor.x;
    const ay = kite.string.anchor.y;
    const isPlayer = kite.isPlayer;

    ctx.save();
    // Subtle glowing ring under player's firki anchor so player immediately reads where their line starts
    if (isPlayer) {
      const pulse = 0.72 + Math.sin(time * 5) * 0.2;
      ctx.strokeStyle = `rgba(251, 191, 36, ${pulse})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(ax, ay, 18, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Flyer silhouette body
    ctx.fillStyle = isPlayer ? '#0f172a' : theme.isNight ? '#1e1b4b' : '#2c1610';
    ctx.beginPath();
    ctx.arc(ax - 12, ay - 2, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(ax - 18, ay + 4, 12, 26);

    // Spinning Firki (wooden spool) right at anchor
    const spin = time * (Math.abs(kite.string.slackVelocity) > 20 ? 14 : 1.5);
    ctx.translate(ax, ay);
    ctx.rotate(spin);
    ctx.strokeStyle = isPlayer ? kite.firki.accentColor : '#f59e0b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.lineTo(10, 0);
    ctx.stroke();
    ctx.fillStyle = isPlayer ? '#fef08a' : '#fed7aa';
    ctx.beginPath();
    ctx.roundRect(-5, -6, 10, 12, 2);
    ctx.fill();
    ctx.restore();
  }

  private drawSafeZone(ctx: CanvasRenderingContext2D, wind: WindState): void {
    const z = wind.safeZone;
    if (!z) return;

    ctx.save();
    // Soft translucent danger tint outside circle using even-odd fill
    ctx.fillStyle = 'rgba(225, 29, 72, 0.14)';
    ctx.beginPath();
    ctx.rect(-600, -400, WORLD_W + 1200, WORLD_H + 1000);
    ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2, true);
    ctx.fill('evenodd');

    // Animated swirling wind boundary dashed ring
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
    ctx.lineWidth = 3.2;
    ctx.setLineDash([14, 10]);
    ctx.lineDashOffset = -wind.time * 42;
    ctx.beginPath();
    ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  private drawKiteString(
    ctx: CanvasRenderingContext2D,
    kite: KiteEntity,
    theme: ThemePalette,
    wind: WindState
  ): void {
    const str = kite.string;

    // Severed stub recoiling back toward rooftop firki
    if (kite.isCut) {
      if (str.stubLife > 0 && str.stubPoints.length > 1) {
        ctx.save();
        ctx.globalAlpha = clamp(str.stubLife / 1.5, 0, 0.85);
        ctx.strokeStyle = kite.manjha.color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(str.stubPoints[0].x, str.stubPoints[0].y);
        for (let i = 1; i < str.stubPoints.length; i++) {
          ctx.lineTo(str.stubPoints[i].x, str.stubPoints[i].y);
        }
        ctx.stroke();
        ctx.restore();
      }
      // Dangling cut thread beneath tumbling kite
      if (str.cutTailPoints.length > 1) {
        ctx.save();
        ctx.strokeStyle = kite.manjha.color;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(str.cutTailPoints[0].x, str.cutTailPoints[0].y);
        for (let i = 1; i < str.cutTailPoints.length; i++) {
          ctx.lineTo(str.cutTailPoints[i].x, str.cutTailPoints[i].y);
        }
        ctx.stroke();
        ctx.restore();
      }
      return;
    }

    const pts = str.points;
    if (pts.length < 2) return;

    ctx.save();
    // Over-pull heat warning glow turns string sizzling orange/crimson
    const heat = kite.tensionHeat;
    if (kite.isPlayer || heat > 0.35 || kite.activePechId) {
      const glowColor =
        heat > 0.68
          ? `rgba(244, 63, 94, ${0.42 + Math.sin(wind.time * 28) * 0.25})`
          : kite.tactic === 'dheel'
            ? 'rgba(45, 212, 191, 0.32)'
            : kite.isPlayer
              ? 'rgba(253, 224, 71, 0.35)'
              : 'rgba(255, 255, 255, 0.16)';
      ctx.strokeStyle = glowColor;
      ctx.lineWidth = kite.isPlayer ? 4.4 : 3.2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.stroke();
    }

    // Crisp primary manjha thread
    ctx.strokeStyle =
      heat > 0.78
        ? '#fda4af'
        : kite.isPlayer
          ? kite.manjha.glintColor
          : theme.isNight
            ? 'rgba(241, 245, 249, 0.72)'
            : kite.manjha.color;
    ctx.lineWidth = kite.isPlayer ? 2.1 : 1.5;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const xc = (pts[i].x + pts[i + 1].x) * 0.5;
      const yc = (pts[i].y + pts[i + 1].y) * 0.5;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
    ctx.restore();
  }

  private drawKite(
    ctx: CanvasRenderingContext2D,
    kite: KiteEntity,
    theme: ThemePalette,
    wind: WindState
  ): void {
    const s = 23 * kite.spec.scale;
    const { primary, secondary, accent, tail } = kite.colors;

    // 1. Floating fluttering tail ribbons (world space)
    if (kite.tailPoints.length > 1) {
      ctx.save();
      ctx.strokeStyle = tail;
      ctx.lineWidth = 4.2 * kite.spec.scale;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(kite.tailPoints[0].x, kite.tailPoints[0].y);
      for (let i = 1; i < kite.tailPoints.length; i++) {
        ctx.lineTo(kite.tailPoints[i].x, kite.tailPoints[i].y);
      }
      ctx.stroke();

      // Secondary accent streamer on Guddi
      if (kite.kiteId === 'guddi') {
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2.0;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Patang Lootna target halo on drifting cut kites
    if (kite.isCut && !kite.isLooted) {
      const pulse = 1 + Math.sin(wind.time * 9) * 0.14;
      ctx.save();
      ctx.translate(kite.x, kite.y);
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.9)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 5]);
      ctx.lineDashOffset = -wind.time * 24;
      ctx.beginPath();
      ctx.arc(0, 0, 32 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '800 10px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#5eead4';
      ctx.textAlign = 'center';
      ctx.fillText('LOOT!', 0, -37 * pulse);
      ctx.restore();
    }

    ctx.save();
    ctx.translate(kite.x, kite.y);
    if (kite.isLooted) {
      const fade = clamp(1 - kite.lootClaimTimer * 1.6, 0, 1);
      ctx.globalAlpha = fade;
      ctx.scale(fade + 0.25, fade + 0.25);
    }

    // Soft halo for player kite (instant figure-ground readability in Battle Royale!)
    if (kite.isPlayer && !kite.isCut) {
      const haloR = s * 1.9;
      const g = ctx.createRadialGradient(0, 0, s * 0.25, 0, 0, haloR);
      g.addColorStop(0, 'rgba(253, 224, 71, 0.36)');
      g.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, haloR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Glowing lantern halo for Tukkal in Jaipur Night (and subtle warm glow at sunset)
    if (kite.spec.hasLantern) {
      const lx = Math.sin(kite.lanternAngle) * 18;
      const ly = s * 1.25 + Math.cos(kite.lanternAngle) * 10;
      const glowR = theme.isNight ? 66 : 36;
      const lg = ctx.createRadialGradient(lx, ly, 3, lx, ly, glowR);
      lg.addColorStop(0, theme.isNight ? 'rgba(254, 240, 138, 0.92)' : 'rgba(253, 224, 71, 0.38)');
      lg.addColorStop(0.45, theme.isNight ? 'rgba(249, 115, 22, 0.42)' : 'rgba(249, 115, 22, 0.14)');
      lg.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(lx, ly, glowR, 0, Math.PI * 2);
      ctx.fill();

      // Hanging lantern cord + kandil body
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, s * 0.72);
      ctx.lineTo(lx, ly - 5);
      ctx.stroke();

      ctx.fillStyle = '#fef3c7';
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(lx - 5.5, ly - 5.5, 11, 13, 3);
      ctx.fill();
      ctx.stroke();
    }

    // Rotate so +X points along kite nose (we draw nose pointing +X)
    ctx.rotate(kite.angle);

    // Classic Indian diamond Patang body (slightly wider shoulder forward)
    const wingW = kite.kiteId === 'aadhi' ? s * 0.84 : kite.kiteId === 'guddi' ? s * 1.05 : s * 0.96;
    const tipX = s * 1.05;
    const tailX = -s * 0.95;
    const shoulderX = s * 0.14;

    // Kite paper silhouette
    ctx.beginPath();
    ctx.moveTo(tipX, 0);
    ctx.lineTo(shoulderX, -wingW);
    ctx.lineTo(tailX, 0);
    ctx.lineTo(shoulderX, wingW);
    ctx.closePath();
    ctx.fillStyle = primary;
    ctx.fill();

    // Decorative authentic geometric inner bands
    ctx.save();
    ctx.clip();
    // Secondary diagonal/wing band
    ctx.fillStyle = secondary;
    ctx.beginPath();
    ctx.moveTo(tipX, 0);
    ctx.lineTo(shoulderX - s * 0.05, -wingW);
    ctx.lineTo(-s * 0.18, 0);
    ctx.lineTo(shoulderX - s * 0.05, wingW);
    ctx.closePath();
    ctx.fill();

    // Accent diamond centerpiece
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(s * 0.56, 0);
    ctx.lineTo(s * 0.1, -wingW * 0.36);
    ctx.lineTo(-s * 0.35, 0);
    ctx.lineTo(s * 0.1, wingW * 0.36);
    ctx.closePath();
    ctx.fill();

    // Extra side stripes for Guddi & Tukkal
    if (kite.kiteId === 'tukkal') {
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.arc(s * 0.1, 0, s * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Crisp outer rim stroke
    ctx.beginPath();
    ctx.moveTo(tipX, 0);
    ctx.lineTo(shoulderX, -wingW);
    ctx.lineTo(tailX, 0);
    ctx.lineTo(shoulderX, wingW);
    ctx.closePath();
    ctx.strokeStyle = kite.isPlayer ? '#fef9c3' : 'rgba(15,23,42,0.45)';
    ctx.lineWidth = kite.isPlayer ? 2.1 : 1.3;
    ctx.stroke();

    // Bamboo spine (thar)
    ctx.strokeStyle = 'rgba(120, 53, 15, 0.75)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(tipX - 2, 0);
    ctx.lineTo(tailX + 2, 0);
    ctx.stroke();

    // Curved bamboo kamani cross-bow spar
    ctx.beginPath();
    ctx.moveTo(shoulderX, -wingW + 1);
    ctx.quadraticCurveTo(s * 0.58, 0, shoulderX, wingW - 1);
    ctx.stroke();

    // Traditional triangular paper tail (poochh)
    ctx.fillStyle = tail;
    ctx.beginPath();
    ctx.moveTo(tailX + 2, 0);
    ctx.lineTo(tailX - s * 0.38, -s * 0.26);
    ctx.lineTo(tailX - s * 0.38, s * 0.26);
    ctx.closePath();
    ctx.fill();

    // Corner tassels on Guddi
    if (kite.kiteId === 'guddi') {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(shoulderX - 2, -wingW, 3.2, 0, Math.PI * 2);
      ctx.arc(shoulderX - 2, wingW, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle flash on snag/clash start
    if (kite.flashTimer > 0) {
      ctx.fillStyle = `rgba(255,255,255,${kite.flashTimer * 1.4})`;
      ctx.beginPath();
      ctx.moveTo(tipX, 0);
      ctx.lineTo(shoulderX, -wingW);
      ctx.lineTo(tailX, 0);
      ctx.lineTo(shoulderX, wingW);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();

    // Compact player chevron marker above player kite in busy skies
    if (kite.isPlayer && !kite.isCut) {
      ctx.save();
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.4;
      const my = kite.y - s - 16 + Math.sin(wind.time * 6) * 2.5;
      ctx.beginPath();
      ctx.moveTo(kite.x, my + 7);
      ctx.lineTo(kite.x - 6, my);
      ctx.lineTo(kite.x + 6, my);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawPechOverlay(
    ctx: CanvasRenderingContext2D,
    pech: PechState,
    a: KiteEntity,
    b: KiteEntity,
    time: number
  ): void {
    const isPlayerInvolved = a.isPlayer || b.isPlayer;
    const pulse = 1 + Math.sin(time * 28) * 0.22;

    ctx.save();
    ctx.translate(pech.x, pech.y);

    // Incandescent spark core
    const r = (isPlayerInvolved ? 34 : 22) * pulse;
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.28, pech.dheelCounterSide ? '#5eead4' : '#fde047');
    g.addColorStop(0.65, pech.dheelCounterSide ? 'rgba(20,184,166,0.45)' : 'rgba(249,115,22,0.45)');
    g.addColorStop(1, 'rgba(249,115,22,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Diegetic clash ring showing integrity advantage right at the crossing point!
    if (isPlayerInvolved) {
      const player = a.isPlayer ? a : b;
      const opp = a.isPlayer ? b : a;
      const ringR = 26;

      ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();

      // Player arc (left-bottom teal/gold, turns red if overheating)
      const pFrac = clamp(player.lineIntegrity / 100, 0, 1);
      ctx.strokeStyle = player.tensionHeat > 0.72 ? '#f43f5e' : '#2dd4bf';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, ringR, -Math.PI / 2, -Math.PI / 2 - pFrac * Math.PI, true);
      ctx.stroke();

      // Opponent arc (right orange/rose)
      const oFrac = clamp(opp.lineIntegrity / 100, 0, 1);
      ctx.strokeStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(0, 0, ringR, -Math.PI / 2, -Math.PI / 2 + oFrac * Math.PI, false);
      ctx.stroke();

      // Crisp micro tactic callout right above clash
      const playerDheelWin =
        (a.isPlayer && pech.dheelCounterSide === 'A') ||
        (b.isPlayer && pech.dheelCounterSide === 'B');
      if (playerDheelWin) {
        ctx.font = '800 12px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = '#5eead4';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        ctx.textAlign = 'center';
        ctx.strokeText('DHEEL COUNTER!', 0, -34);
        ctx.fillText('DHEEL COUNTER!', 0, -34);
      } else if (player.tensionHeat > 0.72) {
        ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = '#fda4af';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        ctx.textAlign = 'center';
        ctx.strokeText('OVER-PULL! RELEASE!', 0, -34);
        ctx.fillText('OVER-PULL! RELEASE!', 0, -34);
      }
    }

    ctx.restore();
  }

  private drawFireworks(ctx: CanvasRenderingContext2D, fireworks: Firework[]): void {
    for (const fw of fireworks) {
      if (fw.exploded) continue;
      ctx.save();
      ctx.fillStyle = fw.color;
      ctx.beginPath();
      ctx.arc(fw.x, fw.y, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(254, 243, 199, 0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(fw.x, fw.y);
      ctx.lineTo(fw.x - fw.vx * 0.05, fw.y - fw.vy * 0.05);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
    for (const p of particles) {
      const alpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);

      if (p.kind === 'ring') {
        const radius = p.size * (1.8 - alpha * 1.4);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3.5 * alpha;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'confetti') {
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size * 0.65, -p.size * 0.35, p.size * 1.3, p.size * 0.7);
      } else if (p.kind === 'spark' || p.kind === 'firework') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * (0.6 + alpha * 0.5), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  private drawFloatingCallouts(
    ctx: CanvasRenderingContext2D,
    callouts: FloatingCallout[]
  ): void {
    for (const c of callouts) {
      const progress = 1 - clamp(c.life / c.maxLife, 0, 1);
      const pop = progress < 0.14 ? progress / 0.14 : 1;
      const fade = progress > 0.78 ? (1 - progress) / 0.22 : 1;
      const floatY = c.y - 68 - progress * 26;

      ctx.save();
      ctx.globalAlpha = clamp(fade, 0, 1);
      ctx.translate(c.x, floatY);
      ctx.scale(0.65 + 0.35 * pop, 0.65 + 0.35 * pop);

      ctx.font = '800 15px "Baloo 2", "Plus Jakarta Sans", sans-serif';
      const w = Math.max(94, ctx.measureText(c.text).width + 26);
      const h = 34;

      // Bubble pill
      ctx.fillStyle = c.isPlayer ? '#f59e0b' : '#14b8a6';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-w * 0.5, -h, w, h, 14);
      ctx.fill();
      ctx.stroke();

      // Tail pointer
      ctx.beginPath();
      ctx.moveTo(-7, -1);
      ctx.lineTo(0, 9);
      ctx.lineTo(7, -1);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(c.text, 0, -h * 0.5 + 1);
      ctx.restore();
    }
  }
}
