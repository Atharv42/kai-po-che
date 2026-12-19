import type { Vec2 } from '../types/game';

export const WORLD_W = 1280;
export const WORLD_H = 720;
export const ROOF_Y = 585;

export function clamp(val: number, min: number, max: number): number {
  return val < min ? min : val > max ? max : val;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function wrapAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function lerpAngle(a: number, b: number, t: number): number {
  return a + wrapAngle(b - a) * t;
}

export function distSq(ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  return dx * dx + dy * dy;
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

export interface SegmentHit {
  x: number;
  y: number;
  u: number; // parameter on segment A (0..1)
  v: number; // parameter on segment B (0..1)
  angleDiff: number; // acute crossing angle in radians (0..PI/2)
}

export function segmentIntersection(
  a0x: number,
  a0y: number,
  a1x: number,
  a1y: number,
  b0x: number,
  b0y: number,
  b1x: number,
  b1y: number
): SegmentHit | null {
  const dax = a1x - a0x;
  const day = a1y - a0y;
  const dbx = b1x - b0x;
  const dby = b1y - b0y;

  const denom = dax * dby - day * dbx;
  if (Math.abs(denom) < 1e-6) return null;

  const qpx = b0x - a0x;
  const qpy = b0y - a0y;

  const u = (qpx * dby - qpy * dbx) / denom;
  const v = (qpx * day - qpy * dax) / denom;

  if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
    const lenA = Math.hypot(dax, day);
    const lenB = Math.hypot(dbx, dby);
    let angleDiff = Math.PI * 0.25;
    if (lenA > 1e-4 && lenB > 1e-4) {
      const dot = Math.abs((dax * dbx + day * dby) / (lenA * lenB));
      angleDiff = Math.acos(clamp(dot, 0, 1));
    }
    return {
      x: a0x + u * dax,
      y: a0y + u * day,
      u,
      v,
      angleDiff,
    };
  }
  return null;
}

export function sweptSegmentIntersection(
  pa0: Vec2,
  pa1: Vec2,
  ca0: Vec2,
  ca1: Vec2,
  pb0: Vec2,
  pb1: Vec2,
  cb0: Vec2,
  cb1: Vec2
): (SegmentHit & { t: number }) | null {
  // Fast AABB reject covering both previous and current segments
  const aMinX = Math.min(pa0.x, pa1.x, ca0.x, ca1.x) - 2;
  const aMaxX = Math.max(pa0.x, pa1.x, ca0.x, ca1.x) + 2;
  const bMinX = Math.min(pb0.x, pb1.x, cb0.x, cb1.x) - 2;
  const bMaxX = Math.max(pb0.x, pb1.x, cb0.x, cb1.x) + 2;
  if (aMaxX < bMinX || bMaxX < aMinX) return null;

  const aMinY = Math.min(pa0.y, pa1.y, ca0.y, ca1.y) - 2;
  const aMaxY = Math.max(pa0.y, pa1.y, ca0.y, ca1.y) + 2;
  const bMinY = Math.min(pb0.y, pb1.y, cb0.y, cb1.y) - 2;
  const bMaxY = Math.max(pb0.y, pb1.y, cb0.y, cb1.y) + 2;
  if (aMaxY < bMinY || bMaxY < aMinY) return null;

  const maxMove = Math.max(
    Math.hypot(ca0.x - pa0.x, ca0.y - pa0.y),
    Math.hypot(ca1.x - pa1.x, ca1.y - pa1.y),
    Math.hypot(cb0.x - pb0.x, cb0.y - pb0.y),
    Math.hypot(cb1.x - pb1.x, cb1.y - pb1.y)
  );

  const steps = maxMove > 3 ? clamp(Math.ceil(maxMove / 9), 2, 10) : 1;

  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const ax0 = lerp(pa0.x, ca0.x, t);
    const ay0 = lerp(pa0.y, ca0.y, t);
    const ax1 = lerp(pa1.x, ca1.x, t);
    const ay1 = lerp(pa1.y, ca1.y, t);
    const bx0 = lerp(pb0.x, cb0.x, t);
    const by0 = lerp(pb0.y, cb0.y, t);
    const bx1 = lerp(pb1.x, cb1.x, t);
    const by1 = lerp(pb1.y, cb1.y, t);

    const hit = segmentIntersection(ax0, ay0, ax1, ay1, bx0, by0, bx1, by1);
    if (hit) {
      return { ...hit, t };
    }
  }

  return null;
}

export function pointToSegmentDistSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const apx = px - ax;
  const apy = py - ay;
  const abLenSq = abx * abx + aby * aby;
  if (abLenSq < 1e-6) return apx * apx + apy * apy;
  const t = clamp((apx * abx + apy * aby) / abLenSq, 0, 1);
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  return distSq(px, py, cx, cy);
}

export function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}
