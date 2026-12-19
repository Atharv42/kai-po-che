import type { KiteEntity, PechState } from '../types/game';
import { clamp, lerp, segmentIntersection } from './math';

export interface PechResolution {
  ended: boolean;
  loser?: KiteEntity;
  winner?: KiteEntity;
  loserSegIndex?: number;
  selfSnap?: boolean;
  wonWithDheel?: boolean;
  disengaged?: boolean;
}

let pechSeq = 1;

export function createPechState(
  a: KiteEntity,
  b: KiteEntity,
  segA: number,
  segB: number,
  x: number,
  y: number,
  angleDiff: number
): PechState {
  const id = `pech-${pechSeq++}`;
  a.activePechId = id;
  b.activePechId = id;
  return {
    id,
    kiteAId: a.id,
    kiteBId: b.id,
    segA,
    segB,
    x,
    y,
    angleDiff,
    relativeSpeed: 0,
    balance: 0,
    aDamagePerSec: 0,
    bDamagePerSec: 0,
    dheelCounterSide: null,
    sparkTimer: 0,
    duration: 0,
    aDheelTime: 0,
    bDheelTime: 0,
    aKheechTime: 0,
    bKheechTime: 0,
    disengageTimer: 0,
    tensionWarningA: 0,
    tensionWarningB: 0,
  };
}

export function updatePechClash(
  pech: PechState,
  a: KiteEntity,
  b: KiteEntity,
  dt: number
): PechResolution {
  pech.duration += dt;

  // Locate live crossing point near the active segments so sparks stay locked onto the crossing!
  const liveCross = findNearestLiveCrossing(a, b, pech.segA, pech.segB);
  if (liveCross) {
    pech.x = lerp(pech.x, liveCross.x, Math.min(1, dt * 22));
    pech.y = lerp(pech.y, liveCross.y, Math.min(1, dt * 22));
    pech.segA = liveCross.segA;
    pech.segB = liveCross.segB;
    pech.angleDiff = lerp(pech.angleDiff, liveCross.angleDiff, Math.min(1, dt * 10));
    pech.disengageTimer = Math.max(0, pech.disengageTimer - dt * 2.5);
  } else {
    // Allow players who clearly fly away (especially Dheel vs Dheel) to break contact cleanly
    pech.disengageTimer += dt * (a.tactic === 'dheel' && b.tactic === 'dheel' ? 2.4 : 1.0);
    if (pech.disengageTimer > 0.68 || pech.duration > 14) {
      return { ended: true, disengaged: true };
    }
  }

  // Track tactic usage inside this Pech
  if (a.tactic === 'dheel') pech.aDheelTime += dt;
  if (b.tactic === 'dheel') pech.bDheelTime += dt;
  if (a.tactic === 'kheech') pech.aKheechTime += dt;
  if (b.tactic === 'kheech') pech.bKheechTime += dt;

  // Crossing angle factor: perpendicular bite (90 deg) cuts much deeper than glancing (10 deg)
  const angleFactor = clamp(0.45 + Math.sin(pech.angleDiff) * 0.95, 0.45, 1.4);

  // Relative friction velocity from both kite motion + spooling action
  const speedA = Math.hypot(a.vx, a.vy) * 0.008 + (a.tactic === 'kheech' ? 1.1 : a.tactic === 'dheel' ? 0.95 : 0.3);
  const speedB = Math.hypot(b.vx, b.vy) * 0.008 + (b.tactic === 'kheech' ? 1.1 : b.tactic === 'dheel' ? 0.95 : 0.3);
  const relFriction = clamp(Math.abs(speedA - speedB) * 0.55 + (speedA + speedB) * 0.68, 0.55, 4.2);
  pech.relativeSpeed = relFriction;

  // Core skill-based Kheech vs. Dheel matrix:
  // - Kheech vs Neutral: Kheech slashes heavily
  // - Dheel vs Kheech: Timed slack release lets the taut pulling line burn itself out!
  // - Kheech vs Kheech: Fierce saw war governed by angle, manjha sharpness, and heat risk
  // - Dheel vs Dheel: Gentle low-friction slide
  let aCutMult = 1.0; // damage dealt TO B by A
  let bCutMult = 1.0; // damage dealt TO A by B
  pech.dheelCounterSide = null;

  if (a.tactic === 'kheech' && b.tactic === 'neutral') {
    aCutMult = 1.52;
    bCutMult = 0.52;
  } else if (b.tactic === 'kheech' && a.tactic === 'neutral') {
    bCutMult = 1.52;
    aCutMult = 0.52;
  } else if (a.tactic === 'dheel' && b.tactic === 'kheech') {
    // Classic Indian Dheel Counter!
    pech.dheelCounterSide = 'A';
    aCutMult = 1.98;
    bCutMult = 0.42;
  } else if (b.tactic === 'dheel' && a.tactic === 'kheech') {
    pech.dheelCounterSide = 'B';
    bCutMult = 1.98;
    aCutMult = 0.42;
  } else if (a.tactic === 'kheech' && b.tactic === 'kheech') {
    aCutMult = 1.32;
    bCutMult = 1.32;
  } else if (a.tactic === 'dheel' && b.tactic === 'dheel') {
    aCutMult = 0.34;
    bCutMult = 0.34;
  } else if (a.tactic === 'dheel' && b.tactic === 'neutral') {
    aCutMult = 0.85;
    bCutMult = 0.65;
  } else if (b.tactic === 'dheel' && a.tactic === 'neutral') {
    bCutMult = 0.85;
    aCutMult = 0.65;
  }

  // Over-pull tension heat (punishes mindless holding of Kheech forever!)
  const aHeatDelta =
    a.tactic === 'kheech'
      ? (0.28 + (pech.dheelCounterSide === 'B' ? 0.19 : 0)) * a.manjha.heatRate / a.manjha.tensileLimit
      : a.tactic === 'dheel'
        ? -0.48
        : -0.22;
  const bHeatDelta =
    b.tactic === 'kheech'
      ? (0.28 + (pech.dheelCounterSide === 'A' ? 0.19 : 0)) * b.manjha.heatRate / b.manjha.tensileLimit
      : b.tactic === 'dheel'
        ? -0.48
        : -0.22;

  a.tensionHeat = clamp(a.tensionHeat + aHeatDelta * dt, 0, 1);
  b.tensionHeat = clamp(b.tensionHeat + bHeatDelta * dt, 0, 1);
  pech.tensionWarningA = a.tensionHeat;
  pech.tensionWarningB = b.tensionHeat;

  // Damage calculation per second (balanced for tense 1.5s–4.5s duels)
  const baseCutRate = 14.5 * angleFactor * clamp(relFriction * 0.62, 0.72, 1.85);
  const dmgToB =
    baseCutRate * aCutMult * (a.manjha.sharpness / Math.max(0.75, b.manjha.tensileLimit));
  const dmgToA =
    baseCutRate * bCutMult * (b.manjha.sharpness / Math.max(0.75, a.manjha.tensileLimit));

  pech.aDamagePerSec = dmgToA;
  pech.bDamagePerSec = dmgToB;

  a.lineIntegrity = clamp(a.lineIntegrity - dmgToA * dt, 0, 100);
  b.lineIntegrity = clamp(b.lineIntegrity - dmgToB * dt, 0, 100);

  // Subtle magnetic pull toward crossing point keeps strings visually locked during clash
  const pullX_A = pech.x - a.x;
  const pullY_A = pech.y - a.y;
  const pullDistA = Math.hypot(pullX_A, pullY_A) || 1;
  if (pullDistA > 20) {
    a.vx += (pullX_A / pullDistA) * 18 * dt;
    a.vy += (pullY_A / pullDistA) * 18 * dt;
  }
  const pullX_B = pech.x - b.x;
  const pullY_B = pech.y - b.y;
  const pullDistB = Math.hypot(pullX_B, pullY_B) || 1;
  if (pullDistB > 20) {
    b.vx += (pullX_B / pullDistB) * 18 * dt;
    b.vy += (pullY_B / pullDistB) * 18 * dt;
  }

  // Normalized balance bar (-1 = B dominates, +1 = A dominates)
  pech.balance = clamp((a.lineIntegrity - b.lineIntegrity) / 100, -1, 1);

  // Check self-snap from exceeding tensile heat limit
  if (a.tensionHeat >= 1 && a.tactic === 'kheech') {
    return {
      ended: true,
      loser: a,
      winner: b,
      loserSegIndex: pech.segA,
      selfSnap: true,
    };
  }
  if (b.tensionHeat >= 1 && b.tactic === 'kheech') {
    return {
      ended: true,
      loser: b,
      winner: a,
      loserSegIndex: pech.segB,
      selfSnap: true,
      wonWithDheel: pech.dheelCounterSide === 'A' || pech.aDheelTime >= 0.45,
    };
  }

  // Check normal friction snap
  if (b.lineIntegrity <= 0) {
    return {
      ended: true,
      loser: b,
      winner: a,
      loserSegIndex: pech.segB,
      wonWithDheel: pech.dheelCounterSide === 'A' || pech.aDheelTime > pech.aKheechTime * 0.45,
    };
  }
  if (a.lineIntegrity <= 0) {
    return {
      ended: true,
      loser: a,
      winner: b,
      loserSegIndex: pech.segA,
      wonWithDheel: pech.dheelCounterSide === 'B' || pech.bDheelTime > pech.bKheechTime * 0.45,
    };
  }

  return { ended: false };
}

function findNearestLiveCrossing(
  a: KiteEntity,
  b: KiteEntity,
  hintA: number,
  hintB: number
): { x: number; y: number; segA: number; segB: number; angleDiff: number } | null {
  const pa = a.string.points;
  const pb = b.string.points;

  // Search full string near hint first, fallback to whole string
  let bestDist = Infinity;
  let best: { x: number; y: number; segA: number; segB: number; angleDiff: number } | null = null;

  for (let i = 1; i < pa.length - 1; i++) {
    for (let j = 1; j < pb.length - 1; j++) {
      const hit = segmentIntersection(
        pa[i].x,
        pa[i].y,
        pa[i + 1].x,
        pa[i + 1].y,
        pb[j].x,
        pb[j].y,
        pb[j + 1].x,
        pb[j + 1].y
      );
      if (hit) {
        const d = Math.abs(i - hintA) + Math.abs(j - hintB);
        if (d < bestDist) {
          bestDist = d;
          best = { x: hit.x, y: hit.y, segA: i, segB: j, angleDiff: hit.angleDiff };
        }
      }
    }
  }
  return best;
}
