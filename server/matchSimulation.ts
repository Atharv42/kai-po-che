import { MANJHA_CATALOG } from '../src/data/catalog.ts';
import { clamp, lerp, segmentIntersection } from '../src/engine/math.ts';
import type { ControlTactic, ManjhaId } from '../src/types/game.ts';
import type {
  KiteNetSnapshot,
  NetWindPayload,
  PechContactReport,
  PlayerSlot,
  ServerPechPayload,
} from '../src/types/multiplayer.ts';

export interface SimWindState {
  angle: number;
  speed: number;
  baseSpeed: number;
  gustIntensity: number;
  gustPhase: number;
  time: number;
}

export interface ServerPechInternal {
  x: number;
  y: number;
  seg0: number;
  seg1: number;
  angleDiff: number;
  relativeSpeed: number;
  integrity0: number;
  integrity1: number;
  heat0: number;
  heat1: number;
  dheelCounterSlot: PlayerSlot | null;
  duration: number;
  dheelTime0: number;
  dheelTime1: number;
  kheechTime0: number;
  kheechTime1: number;
  disengageTimer: number;
}

export interface ServerMatchState {
  wind: SimWindState;
  roundStartTime: number;
  graceTimer: number;
  snapshots: [KiteNetSnapshot | null, KiteNetSnapshot | null];
  prevPts: [number[] | null, number[] | null];
  pech: ServerPechInternal | null;
  pechCooldownTimer: number;
  longestPechSec: number;
}

export function createInitialMatchState(): ServerMatchState {
  const baseAngle = -0.18 + (Math.random() - 0.5) * 0.45;
  return {
    wind: {
      angle: baseAngle,
      speed: 82,
      baseSpeed: 82,
      gustIntensity: 0,
      gustPhase: Math.random() * Math.PI * 2,
      time: 0,
    },
    roundStartTime: Date.now(),
    graceTimer: 1.4,
    snapshots: [null, null],
    prevPts: [null, null],
    pech: null,
    pechCooldownTimer: 0,
    longestPechSec: 0,
  };
}

export function resetRoundSimulation(sim: ServerMatchState): void {
  sim.roundStartTime = Date.now();
  sim.graceTimer = 1.4;
  sim.snapshots = [null, null];
  sim.prevPts = [null, null];
  sim.pech = null;
  sim.pechCooldownTimer = 0;
}

export function stepServerWind(sim: ServerMatchState, dt: number): NetWindPayload {
  const wind = sim.wind;
  wind.time += dt;

  const drift =
    Math.sin(wind.time * 0.17) * 0.34 +
    Math.sin(wind.time * 0.071 + 1.4) * 0.28;
  const directionalSwing = Math.sin(wind.time * 0.055) > 0.25 ? Math.PI : 0;
  const targetAngle =
    directionalSwing === 0
      ? clamp(-0.2 + drift * 0.55, -0.78, 0.32)
      : clamp(Math.PI + 0.22 - drift * 0.55, Math.PI - 0.32, Math.PI + 0.78);

  let delta = targetAngle - wind.angle;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  wind.angle += delta * Math.min(1, dt * 0.42);

  wind.gustPhase += dt * 0.48;
  const rawGust = Math.sin(wind.gustPhase) * Math.sin(wind.gustPhase * 0.37 + 0.9);
  const gust = rawGust > 0.46 ? Math.pow((rawGust - 0.46) / 0.54, 1.35) : 0;
  wind.gustIntensity = clamp(gust * 1.18, 0, 1);

  const ripple = Math.sin(wind.time * 1.15) * 8 + Math.cos(wind.time * 0.6) * 6;
  wind.speed = clamp(wind.baseSpeed + ripple + wind.gustIntensity * 72, 42, 185);

  return {
    angle: wind.angle,
    speed: wind.speed,
    baseSpeed: wind.baseSpeed,
    gustIntensity: wind.gustIntensity,
    gustPhase: wind.gustPhase,
    time: wind.time,
    serverTime: Date.now(),
  };
}

export function ingestPlayerSnapshot(
  sim: ServerMatchState,
  slot: PlayerSlot,
  snap: KiteNetSnapshot
): void {
  const prev = sim.snapshots[slot];
  if (prev && snap.seq < prev.seq) return;
  if (prev) {
    sim.prevPts[slot] = prev.pts;
  }
  sim.snapshots[slot] = {
    ...snap,
    slot,
    x: clamp(snap.x, 40, 1240),
    y: clamp(snap.y, 30, 620),
    tension: clamp(snap.tension, 0, 1),
  };
}

function findCrossingInFlatPoints(
  pts0: number[],
  pts1: number[]
): PechContactReport | null {
  const n0 = Math.floor(pts0.length / 2);
  const n1 = Math.floor(pts1.length / 2);
  if (n0 < 5 || n1 < 5) return null;

  for (let i = 2; i < n0 - 1; i++) {
    const a0x = pts0[i * 2];
    const a0y = pts0[i * 2 + 1];
    const a1x = pts0[(i + 1) * 2];
    const a1y = pts0[(i + 1) * 2 + 1];

    for (let j = 2; j < n1 - 1; j++) {
      const b0x = pts1[j * 2];
      const b0y = pts1[j * 2 + 1];
      const b1x = pts1[(j + 1) * 2];
      const b1y = pts1[(j + 1) * 2 + 1];

      const hit = segmentIntersection(a0x, a0y, a1x, a1y, b0x, b0y, b1x, b1y);
      if (hit) {
        return {
          seg0: i,
          seg1: j,
          x: hit.x,
          y: hit.y,
          angleDiff: hit.angleDiff,
        };
      }
    }
  }
  return null;
}

export function tryStartPech(
  sim: ServerMatchState,
  report: PechContactReport
): boolean {
  if (sim.pech || sim.graceTimer > 0 || sim.pechCooldownTimer > 0) return false;
  sim.pech = {
    x: clamp(report.x, 40, 1240),
    y: clamp(report.y, 40, 600),
    seg0: clamp(report.seg0, 1, 15),
    seg1: clamp(report.seg1, 1, 15),
    angleDiff: clamp(report.angleDiff, 0.08, Math.PI * 0.5),
    relativeSpeed: 1.0,
    integrity0: 100,
    integrity1: 100,
    heat0: 0,
    heat1: 0,
    dheelCounterSlot: null,
    duration: 0,
    dheelTime0: 0,
    dheelTime1: 0,
    kheechTime0: 0,
    kheechTime1: 0,
    disengageTimer: 0,
  };
  return true;
}

export interface ServerPechStepResult {
  payload: ServerPechPayload | null;
  ended: boolean;
  disengaged?: boolean;
  loserSlot?: PlayerSlot;
  winnerSlot?: PlayerSlot;
  cutX?: number;
  cutY?: number;
  segIndex?: number;
  selfSnap?: boolean;
  wonWithDheel?: boolean;
  pechDuration?: number;
}

export function stepServerPech(
  sim: ServerMatchState,
  manjha0Id: ManjhaId,
  manjha1Id: ManjhaId,
  dt: number
): ServerPechStepResult {
  if (sim.graceTimer > 0) sim.graceTimer = Math.max(0, sim.graceTimer - dt);
  if (sim.pechCooldownTimer > 0) sim.pechCooldownTimer = Math.max(0, sim.pechCooldownTimer - dt);

  const s0 = sim.snapshots[0];
  const s1 = sim.snapshots[1];

  // Server-side fallback crossing detection in case a contact packet drops
  if (!sim.pech) {
    if (s0 && s1 && sim.graceTimer <= 0 && sim.pechCooldownTimer <= 0) {
      const hit = findCrossingInFlatPoints(s0.pts, s1.pts);
      if (hit) {
        tryStartPech(sim, hit);
      }
    }
    return { payload: null, ended: false };
  }

  const p = sim.pech;
  p.duration += dt;
  if (p.duration > sim.longestPechSec) {
    sim.longestPechSec = p.duration;
  }

  const t0: ControlTactic = s0?.tactic ?? 'neutral';
  const t1: ControlTactic = s1?.tactic ?? 'neutral';

  // Update live crossing point from current string snapshots
  if (s0 && s1) {
    const live = findCrossingInFlatPoints(s0.pts, s1.pts);
    if (live) {
      p.x = lerp(p.x, live.x, Math.min(1, dt * 16));
      p.y = lerp(p.y, live.y, Math.min(1, dt * 16));
      p.seg0 = live.seg0;
      p.seg1 = live.seg1;
      p.angleDiff = lerp(p.angleDiff, live.angleDiff, Math.min(1, dt * 10));
      p.disengageTimer = Math.max(0, p.disengageTimer - dt * 2.5);
    } else {
      p.disengageTimer += dt * (t0 === 'dheel' && t1 === 'dheel' ? 2.4 : 1.0);
      if (p.disengageTimer > 0.72 || p.duration > 15) {
        sim.pech = null;
        sim.pechCooldownTimer = 1.05;
        return { payload: null, ended: true, disengaged: true };
      }
    }
  }

  if (t0 === 'dheel') p.dheelTime0 += dt;
  if (t1 === 'dheel') p.dheelTime1 += dt;
  if (t0 === 'kheech') p.kheechTime0 += dt;
  if (t1 === 'kheech') p.kheechTime1 += dt;

  const angleFactor = clamp(0.45 + Math.sin(p.angleDiff) * 0.95, 0.45, 1.4);
  const spd0 =
    Math.hypot(s0?.vx ?? 0, s0?.vy ?? 0) * 0.008 +
    (t0 === 'kheech' ? 1.1 : t0 === 'dheel' ? 0.95 : 0.3);
  const spd1 =
    Math.hypot(s1?.vx ?? 0, s1?.vy ?? 0) * 0.008 +
    (t1 === 'kheech' ? 1.1 : t1 === 'dheel' ? 0.95 : 0.3);
  const relFriction = clamp(Math.abs(spd0 - spd1) * 0.55 + (spd0 + spd1) * 0.68, 0.55, 4.2);
  p.relativeSpeed = relFriction;

  // Identical skill-based Kheech vs. Dheel matrix as single-player
  let cut0To1 = 1.0;
  let cut1To0 = 1.0;
  p.dheelCounterSlot = null;

  if (t0 === 'kheech' && t1 === 'neutral') {
    cut0To1 = 1.52;
    cut1To0 = 0.52;
  } else if (t1 === 'kheech' && t0 === 'neutral') {
    cut1To0 = 1.52;
    cut0To1 = 0.52;
  } else if (t0 === 'dheel' && t1 === 'kheech') {
    p.dheelCounterSlot = 0;
    cut0To1 = 1.98;
    cut1To0 = 0.42;
  } else if (t1 === 'dheel' && t0 === 'kheech') {
    p.dheelCounterSlot = 1;
    cut1To0 = 1.98;
    cut0To1 = 0.42;
  } else if (t0 === 'kheech' && t1 === 'kheech') {
    cut0To1 = 1.32;
    cut1To0 = 1.32;
  } else if (t0 === 'dheel' && t1 === 'dheel') {
    cut0To1 = 0.34;
    cut1To0 = 0.34;
  } else if (t0 === 'dheel' && t1 === 'neutral') {
    cut0To1 = 0.85;
    cut1To0 = 0.65;
  } else if (t1 === 'dheel' && t0 === 'neutral') {
    cut1To0 = 0.85;
    cut0To1 = 0.65;
  }

  const m0 = MANJHA_CATALOG[manjha0Id] ?? MANJHA_CATALOG.saddi;
  const m1 = MANJHA_CATALOG[manjha1Id] ?? MANJHA_CATALOG.saddi;

  const h0Delta =
    t0 === 'kheech'
      ? ((0.28 + (p.dheelCounterSlot === 1 ? 0.19 : 0)) * m0.heatRate) / m0.tensileLimit
      : t0 === 'dheel'
        ? -0.48
        : -0.22;
  const h1Delta =
    t1 === 'kheech'
      ? ((0.28 + (p.dheelCounterSlot === 0 ? 0.19 : 0)) * m1.heatRate) / m1.tensileLimit
      : t1 === 'dheel'
        ? -0.48
        : -0.22;

  p.heat0 = clamp(p.heat0 + h0Delta * dt, 0, 1);
  p.heat1 = clamp(p.heat1 + h1Delta * dt, 0, 1);

  const baseCutRate = 14.5 * angleFactor * clamp(relFriction * 0.62, 0.72, 1.85);
  const dmgTo1 = baseCutRate * cut0To1 * (m0.sharpness / Math.max(0.75, m1.tensileLimit));
  const dmgTo0 = baseCutRate * cut1To0 * (m1.sharpness / Math.max(0.75, m0.tensileLimit));

  p.integrity0 = clamp(p.integrity0 - dmgTo0 * dt, 0, 100);
  p.integrity1 = clamp(p.integrity1 - dmgTo1 * dt, 0, 100);

  // Check self-snap first
  if (p.heat0 >= 1 && t0 === 'kheech') {
    const res: ServerPechStepResult = {
      payload: null,
      ended: true,
      loserSlot: 0,
      winnerSlot: 1,
      cutX: p.x,
      cutY: p.y,
      segIndex: p.seg0,
      selfSnap: true,
      wonWithDheel: p.dheelCounterSlot === 1 || p.dheelTime1 >= 0.45,
      pechDuration: p.duration,
    };
    sim.pech = null;
    return res;
  }
  if (p.heat1 >= 1 && t1 === 'kheech') {
    const res: ServerPechStepResult = {
      payload: null,
      ended: true,
      loserSlot: 1,
      winnerSlot: 0,
      cutX: p.x,
      cutY: p.y,
      segIndex: p.seg1,
      selfSnap: true,
      wonWithDheel: p.dheelCounterSlot === 0 || p.dheelTime0 >= 0.45,
      pechDuration: p.duration,
    };
    sim.pech = null;
    return res;
  }

  // Check friction snap
  if (p.integrity1 <= 0) {
    const res: ServerPechStepResult = {
      payload: null,
      ended: true,
      loserSlot: 1,
      winnerSlot: 0,
      cutX: p.x,
      cutY: p.y,
      segIndex: p.seg1,
      selfSnap: false,
      wonWithDheel: p.dheelCounterSlot === 0 || p.dheelTime0 > p.kheechTime0 * 0.45,
      pechDuration: p.duration,
    };
    sim.pech = null;
    return res;
  }
  if (p.integrity0 <= 0) {
    const res: ServerPechStepResult = {
      payload: null,
      ended: true,
      loserSlot: 0,
      winnerSlot: 1,
      cutX: p.x,
      cutY: p.y,
      segIndex: p.seg0,
      selfSnap: false,
      wonWithDheel: p.dheelCounterSlot === 1 || p.dheelTime1 > p.kheechTime1 * 0.45,
      pechDuration: p.duration,
    };
    sim.pech = null;
    return res;
  }

  return {
    ended: false,
    payload: {
      active: true,
      x: Math.round(p.x),
      y: Math.round(p.y),
      seg0: p.seg0,
      seg1: p.seg1,
      angleDiff: p.angleDiff,
      relativeSpeed: p.relativeSpeed,
      integrity0: p.integrity0,
      integrity1: p.integrity1,
      heat0: p.heat0,
      heat1: p.heat1,
      tactic0: t0,
      tactic1: t1,
      dheelCounterSlot: p.dheelCounterSlot,
      duration: p.duration,
    },
  };
}
