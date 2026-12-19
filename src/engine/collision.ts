import type { KiteEntity } from '../types/game';
import {
  distSq,
  pointToSegmentDistSq,
  sweptSegmentIntersection,
} from './math';

export interface StringClashHit {
  kiteA: KiteEntity;
  kiteB: KiteEntity;
  segA: number;
  segB: number;
  x: number;
  y: number;
  angleDiff: number;
}

export function detectSweptStringClashes(
  kites: KiteEntity[],
  activePairs: Set<string>
): StringClashHit[] {
  const hits: StringClashHit[] = [];

  for (let i = 0; i < kites.length; i++) {
    const a = kites[i];
    if (!a.alive || a.isCut || a.activePechId) continue;

    for (let j = i + 1; j < kites.length; j++) {
      const b = kites[j];
      if (!b.alive || b.isCut || b.activePechId) continue;

      const pairKey = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
      if (activePairs.has(pairKey)) continue;
      if (a.pechCooldowns[b.id] || b.pechCooldowns[a.id]) continue;

      const hit = findFirstSweptHit(a, b);
      if (hit) {
        hits.push(hit);
        // Only lock each kite into one clash at a time per pass
        break;
      }
    }
  }

  return hits;
}

function findFirstSweptHit(a: KiteEntity, b: KiteEntity): StringClashHit | null {
  const ptsA = a.string.points;
  const prevA = a.string.prevPoints;
  const ptsB = b.string.points;
  const prevB = b.string.prevPoints;

  let bestT = Infinity;
  let bestHit: StringClashHit | null = null;

  // Exclude bottom-most segments right next to rooftop flyers so clashes happen cleanly mid-air
  for (let sa = 2; sa < ptsA.length - 1; sa++) {
    const pa0 = prevA[sa];
    const pa1 = prevA[sa + 1];
    const ca0 = ptsA[sa];
    const ca1 = ptsA[sa + 1];

    for (let sb = 2; sb < ptsB.length - 1; sb++) {
      const pb0 = prevB[sb];
      const pb1 = prevB[sb + 1];
      const cb0 = ptsB[sb];
      const cb1 = ptsB[sb + 1];

      const hit = sweptSegmentIntersection(pa0, pa1, ca0, ca1, pb0, pb1, cb0, cb1);
      if (hit && hit.t < bestT) {
        bestT = hit.t;
        bestHit = {
          kiteA: a,
          kiteB: b,
          segA: sa,
          segB: sb,
          x: hit.x,
          y: hit.y,
          angleDiff: hit.angleDiff,
        };
      }
    }
  }

  return bestHit;
}

/**
 * Checks if player's kite body or string snags a drifting cut kite (Patang Lootna).
 */
export function checkPatangLootna(
  player: KiteEntity,
  cutKites: KiteEntity[]
): KiteEntity | null {
  if (!player.alive || player.isCut) return null;

  const grabRadiusSq = 46 * 46;
  const stringGrabRadiusSq = 28 * 28;
  const pts = player.string.points;

  for (const target of cutKites) {
    if (!target.isCut || target.isLooted || target.cutTimer < 0.35) continue;

    // Direct kite-to-kite snag
    if (distSq(player.x, player.y, target.x, target.y) < grabRadiusSq) {
      return target;
    }

    // String snag (top 70% of player's line)
    const startIdx = Math.floor(pts.length * 0.25);
    for (let i = startIdx; i < pts.length - 1; i++) {
      const dSq = pointToSegmentDistSq(
        target.x,
        target.y,
        pts[i].x,
        pts[i].y,
        pts[i + 1].x,
        pts[i + 1].y
      );
      if (dSq < stringGrabRadiusSq) {
        return target;
      }
    }
  }

  return null;
}
