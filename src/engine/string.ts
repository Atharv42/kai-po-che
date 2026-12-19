import type { KiteEntity, KiteString, Vec2, WindState } from '../types/game';
import { clamp, dist, lerp } from './math';
import { getWindVector } from './wind';

export const STRING_SEGMENTS = 16;

export function createKiteString(
  anchorX: number,
  anchorY: number,
  kiteX: number,
  kiteY: number,
  maxLength: number
): KiteString {
  const points: Vec2[] = [];
  const prevPoints: Vec2[] = [];
  for (let i = 0; i <= STRING_SEGMENTS; i++) {
    const t = i / STRING_SEGMENTS;
    const x = lerp(anchorX, kiteX, t);
    const y = lerp(anchorY, kiteY, t);
    points.push({ x, y });
    prevPoints.push({ x, y });
  }
  const initialDist = clamp(dist(anchorX, anchorY, kiteX, kiteY) + 38, 180, maxLength);
  return {
    points,
    prevPoints,
    anchor: { x: anchorX, y: anchorY },
    activeLength: initialDist,
    targetLength: initialDist,
    maxLength,
    segmentCount: STRING_SEGMENTS,
    tension: 0.45,
    slackVelocity: 0,
    cutIndex: null,
    cutTailPoints: [],
    stubPoints: [],
    stubLife: 0,
    vibration: 0,
  };
}

export function updateKiteString(
  kite: KiteEntity,
  wind: WindState,
  dt: number,
  inPech: boolean
): void {
  const str = kite.string;
  const pts = str.points;
  const prev = str.prevPoints;
  const { wx, wy } = getWindVector(wind);

  // Snapshot previous frame positions BEFORE mutating (required for swept collision!)
  for (let i = 0; i < pts.length; i++) {
    prev[i].x = pts[i].x;
    prev[i].y = pts[i].y;
  }

  // Handle recoiling severed stub on rooftop after cut
  if (kite.isCut) {
    if (str.stubLife > 0) {
      str.stubLife = Math.max(0, str.stubLife - dt);
      for (let i = 1; i < str.stubPoints.length; i++) {
        const p = str.stubPoints[i];
        p.x += (wx * 0.42 + (str.anchor.x - p.x) * 2.2) * dt;
        p.y += (wy * 0.25 + 95 + (str.anchor.y - p.y) * 2.2) * dt;
      }
      if (str.stubPoints.length > 0) {
        str.stubPoints[0].x = str.anchor.x;
        str.stubPoints[0].y = str.anchor.y;
      }
    }
    // Update upper cut tail dangling off tumbling kite
    if (str.cutTailPoints.length > 0) {
      str.cutTailPoints[0].x = kite.x;
      str.cutTailPoints[0].y = kite.y;
      for (let i = 1; i < str.cutTailPoints.length; i++) {
        const curr = str.cutTailPoints[i];
        const parent = str.cutTailPoints[i - 1];
        curr.x += wx * 0.35 * dt;
        curr.y += 110 * dt;
        const dx = curr.x - parent.x;
        const dy = curr.y - parent.y;
        const d = Math.hypot(dx, dy) || 1;
        const segLen = 14;
        if (d > segLen) {
          curr.x = parent.x + (dx / d) * segLen;
          curr.y = parent.y + (dy / d) * segLen;
        }
      }
    }
    return;
  }

  const dx = kite.x - str.anchor.x;
  const dy = kite.y - str.anchor.y;
  const directDist = Math.hypot(dx, dy) || 1;

  // Slack & tension affect catenary sag dramatically so Kheech vs Dheel reads unmistakably
  const slack = Math.max(0, str.activeLength - directDist);
  const sagRatio = clamp((1 - str.tension) * 0.9 + slack / 240, 0.03, 1.35);
  const sagMagnitude = clamp(directDist * 0.22 * sagRatio, 4, 118);

  // Perpendicular normal pushed by wind direction + subtle downward droop
  const nx = -dy / directDist;
  const ny = dx / directDist;
  const windDotN = nx * wx + ny * wy;
  const curveDir = windDotN >= 0 ? 1 : -1;
  const sagX = nx * curveDir * sagMagnitude * 0.72 + (wx / 140) * sagMagnitude * 0.42;
  const sagY = Math.abs(sagMagnitude * 0.58) + ny * curveDir * sagMagnitude * 0.22;

  const vibrAmp = inPech ? (kite.tactic === 'kheech' ? 4.8 : 2.1) : kite.tensionHeat * 2.4;
  str.vibration = lerp(str.vibration, vibrAmp, Math.min(1, dt * 14));
  const vibrPhase = wind.time * 48;

  // Smooth catenary target + Verlet-style inertia blend
  pts[0].x = str.anchor.x;
  pts[0].y = str.anchor.y;
  pts[pts.length - 1].x = kite.x;
  pts[pts.length - 1].y = kite.y;

  const followRate = inPech ? 0.55 : str.tension > 0.65 ? 0.62 : 0.36;
  const blend = 1 - Math.pow(1 - followRate, dt * 60);

  for (let i = 1; i < pts.length - 1; i++) {
    const t = i / (pts.length - 1);
    const bell = Math.sin(t * Math.PI); // 0 at ends, 1 at center
    const wave =
      Math.sin(vibrPhase + i * 1.45) * str.vibration * bell;
    const tx = lerp(str.anchor.x, kite.x, t) + sagX * bell + nx * wave;
    const ty = lerp(str.anchor.y, kite.y, t) + sagY * bell + ny * wave;

    pts[i].x = lerp(pts[i].x, tx, blend);
    pts[i].y = lerp(pts[i].y, ty, blend);
  }

  // Distance constraint relaxation passes so string never stretches wildly
  const maxSegLen = Math.max(directDist, str.activeLength) / (pts.length - 1) * 1.05;
  for (let iter = 0; iter < 3; iter++) {
    pts[0].x = str.anchor.x;
    pts[0].y = str.anchor.y;
    pts[pts.length - 1].x = kite.x;
    pts[pts.length - 1].y = kite.y;

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const sdx = b.x - a.x;
      const sdy = b.y - a.y;
      const d = Math.hypot(sdx, sdy) || 1;
      if (d > maxSegLen) {
        const diff = (d - maxSegLen) / d;
        if (i === 0) {
          b.x -= sdx * diff;
          b.y -= sdy * diff;
        } else if (i === pts.length - 2) {
          a.x += sdx * diff;
          a.y += sdy * diff;
        } else {
          a.x += sdx * diff * 0.5;
          a.y += sdy * diff * 0.5;
          b.x -= sdx * diff * 0.5;
          b.y -= sdy * diff * 0.5;
        }
      }
    }
  }
}

export function severKiteString(kite: KiteEntity, segIndex: number): void {
  const str = kite.string;
  const clampedIdx = clamp(Math.floor(segIndex), 1, str.points.length - 2);
  str.cutIndex = clampedIdx;
  str.stubPoints = str.points.slice(0, clampedIdx + 1).map((p) => ({ ...p }));
  str.stubLife = 2.6;

  // Keep a lively dangling thread trailing behind the cut kite for Patang Lootna visuals
  const tailCount = Math.min(8, str.points.length - clampedIdx);
  str.cutTailPoints = [];
  for (let i = 0; i < tailCount; i++) {
    const src = str.points[str.points.length - 1 - i];
    str.cutTailPoints.push({ x: src.x, y: src.y });
  }
}
