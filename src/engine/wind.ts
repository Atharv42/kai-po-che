import type { WindState } from '../types/game';
import { clamp, WORLD_W } from './math';

export function createWindState(
  baseSpeed = 76,
  enableSafeZone = false
): WindState {
  const baseAngle = -0.18 + (Math.random() - 0.5) * 0.45;
  return {
    angle: baseAngle,
    speed: baseSpeed,
    baseAngle,
    baseSpeed,
    gustIntensity: 0,
    gustPhase: Math.random() * Math.PI * 2,
    time: 0,
    safeZone: enableSafeZone
      ? {
          x: WORLD_W * 0.5,
          y: 285,
          radius: 640,
          targetRadius: 195,
          minRadius: 195,
          shrinkRate: 9.5,
        }
      : undefined,
  };
}

export function updateWind(
  wind: WindState,
  dt: number,
  gustMultiplier = 1.0
): { wx: number; wy: number } {
  wind.time += dt;

  // Gentle shifting wind direction over tens of seconds (mostly lateral/slightly upward)
  const drift =
    Math.sin(wind.time * 0.17) * 0.34 +
    Math.sin(wind.time * 0.071 + 1.4) * 0.28;
  // Flip wind gently every ~45s so gusts feel fresh
  const directionalSwing = Math.sin(wind.time * 0.055) > 0.25 ? Math.PI : 0;
  const targetAngle =
    directionalSwing === 0
      ? clamp(-0.2 + drift * 0.55, -0.78, 0.32)
      : clamp(Math.PI + 0.22 - drift * 0.55, Math.PI - 0.32, Math.PI + 0.78);

  // Smoothly turn wind vector without sudden flips
  let delta = targetAngle - wind.angle;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  wind.angle += delta * Math.min(1, dt * 0.42);

  // Periodic gust envelope (builds smoothly, holds briefly, fades)
  wind.gustPhase += dt * 0.48;
  const rawGust = Math.sin(wind.gustPhase) * Math.sin(wind.gustPhase * 0.37 + 0.9);
  const gust = rawGust > 0.46 ? Math.pow((rawGust - 0.46) / 0.54, 1.35) : 0;
  wind.gustIntensity = clamp(gust * gustMultiplier, 0, 1);

  const ripple = Math.sin(wind.time * 1.15) * 8 + Math.cos(wind.time * 0.6) * 6;
  wind.speed = clamp(
    wind.baseSpeed + ripple + wind.gustIntensity * 72,
    42,
    185
  );

  if (wind.safeZone && wind.safeZone.radius > wind.safeZone.targetRadius) {
    wind.safeZone.radius = Math.max(
      wind.safeZone.minRadius,
      wind.safeZone.radius - wind.safeZone.shrinkRate * dt
    );
    // Gently shift safe zone center slightly over time
    wind.safeZone.x = WORLD_W * 0.5 + Math.sin(wind.time * 0.14) * 90;
    wind.safeZone.y = 278 + Math.cos(wind.time * 0.11) * 32;
  }

  return getWindVector(wind);
}

export function getWindVector(wind: WindState): { wx: number; wy: number } {
  return {
    wx: Math.cos(wind.angle) * wind.speed,
    wy: Math.sin(wind.angle) * wind.speed,
  };
}
