import type { ControlTactic, KiteEntity, PechState, WindState } from '../types/game';
import { clamp, dist, randRange, wrapAngle, WORLD_W } from './math';

export function updateAIControl(
  ai: KiteEntity,
  allKites: KiteEntity[],
  pechMap: Map<string, PechState>,
  wind: WindState,
  dt: number
): void {
  if (!ai.alive || ai.isCut) return;

  // Active Pech AI decision-making (tactical & fun to outplay!)
  if (ai.activePechId) {
    const pech = pechMap.get(ai.activePechId);
    if (pech) {
      const otherId = pech.kiteAId === ai.id ? pech.kiteBId : pech.kiteAId;
      const other = allKites.find((k) => k.id === otherId);

      ai.aiPechReactionTimer -= dt;
      if (ai.aiPechReactionTimer <= 0 && other) {
        // React slower at lower skill so players can visibly bait & punish with Dheel!
        ai.aiPechReactionTimer = lerpReaction(ai.aiSkill);

        if (ai.tensionHeat > 0.72 + (1 - ai.aiSkill) * 0.2) {
          // Smart bots release Kheech before snapping, weaker bots sometimes over-pull
          ai.aiLastPechChoice = Math.random() < 0.3 + ai.aiSkill * 0.62 ? 'dheel' : 'neutral';
        } else if (ai.aiPersonality === 'aggressive') {
          if (other.tactic === 'dheel' && Math.random() < ai.aiSkill * 0.45) {
            ai.aiLastPechChoice = 'neutral';
          } else {
            ai.aiLastPechChoice = Math.random() < 0.78 ? 'kheech' : 'neutral';
          }
        } else if (ai.aiPersonality === 'drifter') {
          ai.aiLastPechChoice =
            other.tactic === 'kheech'
              ? Math.random() < 0.5 + ai.aiSkill * 0.28 ? 'dheel' : 'neutral'
              : Math.random() < 0.42 ? 'kheech' : 'dheel';
        } else if (ai.aiPersonality === 'tactician' || ai.aiPersonality === 'ace') {
          // Read opponent's move with realistic imperfect chance
          if (Math.random() < 0.25 + ai.aiSkill * 0.62) {
            if (other.tactic === 'kheech') ai.aiLastPechChoice = 'dheel';
            else if (other.tactic === 'neutral') ai.aiLastPechChoice = 'kheech';
            else ai.aiLastPechChoice = 'neutral';
          } else {
            ai.aiLastPechChoice = Math.random() < 0.55 ? 'kheech' : 'dheel';
          }
        }
      }

      ai.tactic = ai.aiLastPechChoice;
      // Steer gently to create sharp crossing angles
      if (other) {
        const perpAngle = Math.atan2(other.y - ai.y, other.x - ai.x) + (ai.x < other.x ? -0.9 : 0.9);
        const diff = wrapAngle(perpAngle - ai.angle);
        ai.steerInput = clamp(diff * 1.6, -1, 1);
      }
      return;
    }
  }

  // Free-flight steering & hunting
  ai.aiThinkTimer -= dt;
  if (ai.aiThinkTimer <= 0) {
    ai.aiThinkTimer = randRange(0.45, 1.1);

    // Priority 1: stay inside Battle Royale safe wind zone
    if (wind.safeZone) {
      const dZone = dist(ai.x, ai.y, wind.safeZone.x, wind.safeZone.y);
      if (dZone > wind.safeZone.radius * 0.8) {
        ai.aiTargetX = wind.safeZone.x + randRange(-80, 80);
        ai.aiTargetY = wind.safeZone.y + randRange(-60, 60);
        ai.aiDesiredTactic = 'kheech';
      } else {
        pickHuntTarget(ai, allKites);
      }
    } else {
      pickHuntTarget(ai, allKites);
    }
  }

  // Steer toward chosen target point
  const desiredAngle = Math.atan2(ai.aiTargetY - ai.y, ai.aiTargetX - ai.x);
  const diff = wrapAngle(desiredAngle - ai.angle);
  ai.steerInput = clamp(diff * 1.85, -1, 1);
  ai.tactic = ai.aiDesiredTactic;

  // Recover swiftly if dipping near rooftop skyline
  if (ai.y > 465) {
    const upDiff = wrapAngle(-Math.PI / 2 - ai.angle);
    ai.steerInput = clamp(upDiff * 2.4, -1, 1);
    ai.tactic = 'kheech';
  }
}

function pickHuntTarget(ai: KiteEntity, allKites: KiteEntity[]): void {
  const candidates = allKites.filter(
    (k) => k.id !== ai.id && k.alive && !k.isCut && !ai.pechCooldowns[k.id]
  );

  if (candidates.length > 0 && Math.random() < 0.72 + ai.aiSkill * 0.2) {
    // Prefer closer opponent, slightly biased toward player in small duels
    candidates.sort((c1, c2) => {
      const d1 = dist(ai.x, ai.y, c1.x, c1.y) * (c1.isPlayer ? 0.88 : 1.0);
      const d2 = dist(ai.x, ai.y, c2.x, c2.y) * (c2.isPlayer ? 0.88 : 1.0);
      return d1 - d2;
    });
    const target = candidates[0];
    // Aim across the opponent's string midpoint so AI creates real authentic Pech crossings!
    const midPt = target.string.points[Math.floor(target.string.points.length * 0.62)];
    const crossSide = ai.x < midPt.x ? 78 : -78;
    ai.aiTargetX = clamp(midPt.x + crossSide, 110, WORLD_W - 110);
    ai.aiTargetY = clamp(midPt.y + randRange(-55, 45), 95, 430);

    const distToTarget = dist(ai.x, ai.y, target.x, target.y);
    ai.aiDesiredTactic =
      ai.aiPersonality === 'drifter' && distToTarget > 260
        ? 'dheel'
        : Math.random() < 0.56
          ? 'kheech'
          : (Math.random() < 0.5 ? 'neutral' : 'dheel') as ControlTactic;
  } else {
    ai.aiTargetX = clamp(randRange(160, WORLD_W - 160), 120, WORLD_W - 120);
    ai.aiTargetY = randRange(110, 390);
    ai.aiDesiredTactic = Math.random() < 0.5 ? 'dheel' : 'neutral';
  }
}

function lerpReaction(skill: number): number {
  return randRange(0.28 + (1 - skill) * 0.55, 0.55 + (1 - skill) * 0.68);
}
