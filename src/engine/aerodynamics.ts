import type { KiteEntity, WindState } from '../types/game';
import { clamp, dist, lerp, lerpAngle, ROOF_Y, WORLD_W } from './math';
import { getWindVector } from './wind';

export function updateKiteTail(kite: KiteEntity, wind: WindState, dt: number): void {
  const { wx, wy } = getWindVector(wind);
  const backX = -Math.cos(kite.angle);
  const backY = -Math.sin(kite.angle);
  const baseOffset = 20 * kite.spec.scale;
  const startX = kite.x + backX * baseOffset;
  const startY = kite.y + backY * baseOffset;

  if (kite.tailPoints.length === 0) {
    for (let i = 0; i < 6; i++) {
      kite.tailPoints.push({
        x: startX + backX * i * 7,
        y: startY + backY * i * 7,
      });
    }
  }

  kite.tailPoints[0].x = startX;
  kite.tailPoints[0].y = startY;

  const flutterFreq = wind.time * 14 + (kite.isCut ? kite.cutTimer * 8 : 0);
  const segLen = 6.8 * kite.spec.scale;
  for (let i = 1; i < kite.tailPoints.length; i++) {
    const p = kite.tailPoints[i];
    const prev = kite.tailPoints[i - 1];
    const flutter = Math.sin(flutterFreq + i * 1.15) * (kite.isCut ? 44 : 26);
    p.x += (wx * 0.42 + backX * 28 + -backY * flutter) * dt;
    p.y += (wy * 0.25 + backY * 22 + 38 + backX * flutter) * dt;

    const dx = p.x - prev.x;
    const dy = p.y - prev.y;
    const d = Math.hypot(dx, dy) || 1;
    p.x = prev.x + (dx / d) * segLen;
    p.y = prev.y + (dy / d) * segLen;
  }

  // Hanging lantern pendulum physics for Tukkal or custom lantern tail
  if (kite.spec.hasLantern || kite.customDesign?.tailStyle === 'lantern') {
    const targetHang = clamp(-kite.vx * 0.0022 + wx * 0.0018, -0.58, 0.58);
    const spring = (targetHang - kite.lanternAngle) * 18;
    kite.lanternAngVel += spring * dt;
    kite.lanternAngVel *= Math.pow(0.28, dt);
    kite.lanternAngle += kite.lanternAngVel * dt;
  }
}

export function updateKiteAerodynamics(
  kite: KiteEntity,
  wind: WindState,
  dt: number,
  inPech: boolean
): void {
  const { wx, wy } = getWindVector(wind);
  const spec = kite.spec;
  const manjha = kite.manjha;
  const firki = kite.firki;

  // Tumble physics for cut drifting kites (Patang Lootna window!)
  if (kite.isCut) {
    kite.cutTimer += dt;
    if (kite.isLooted) {
      kite.lootClaimTimer += dt;
      // Captured kite gently arcs away/disappears
      kite.vx *= Math.pow(0.25, dt);
      kite.vy = lerp(kite.vy, -120, dt * 4);
      kite.x += kite.vx * dt;
      kite.y += kite.vy * dt;
      kite.angle += kite.tumbleSpin * dt * 2.2;
      updateKiteTail(kite, wind, dt);
      return;
    }

    const flutterX = Math.sin(kite.cutTimer * 5.2 + kite.tumbleSpin) * 78;
    const flutterY = Math.cos(kite.cutTimer * 3.8) * 32;
    const drag = Math.pow(0.32, dt);
    kite.vx = kite.vx * drag + (wx * 0.78 + flutterX) * (1 - drag);
    kite.vy = kite.vy * drag + (56 + wy * 0.25 + flutterY) * (1 - drag);
    kite.x += kite.vx * dt;
    kite.y += kite.vy * dt;
    kite.angle += kite.tumbleSpin * dt;
    updateKiteTail(kite, wind, dt);
    return;
  }

  // Track tactic timing for Kheech vs Dheel counterplay
  kite.tacticTime += dt;

  // Steering torque
  const gustJitter =
    (1 - spec.stability) *
    wind.gustIntensity *
    Math.sin(wind.time * 11 + kite.x * 0.05) *
    2.4;
  const targetAngVel = kite.steerInput * spec.turnRate + gustJitter;
  kite.angVel = lerp(kite.angVel, targetAngVel, Math.min(1, dt * 11));
  kite.angle += kite.angVel * dt;

  // Gentle bridle self-righting stability when player isn't actively steering
  if (Math.abs(kite.steerInput) < 0.08) {
    // Nose naturally favors slightly above wind vector / upward
    const stableNose = -Math.PI / 2 + clamp(Math.cos(wind.angle) * 0.28, -0.35, 0.35);
    kite.angle = lerpAngle(
      kite.angle,
      stableNose,
      dt * (0.42 + spec.stability * 0.7)
    );
  }

  // Keep angle within expressive aerobatic range (can dive hard sideways/downward!)
  const noseX = Math.cos(kite.angle);
  const noseY = Math.sin(kite.angle);

  // Line tension & active length dynamics
  const str = kite.string;
  const directDist = dist(str.anchor.x, str.anchor.y, kite.x, kite.y);

  let fx = 0;
  let fy = 0;

  // 1. Gravity vs Lift
  const gravity = 82 * spec.mass;
  const airSpeedX = wx - kite.vx;
  const airSpeedY = wy - kite.vy;
  const relWind = Math.hypot(airSpeedX, airSpeedY);
  const liftForce =
    spec.lift * (0.85 + wind.speed / 120) * (kite.tactic === 'dheel' ? 108 : 96);
  fy += gravity - liftForce * (0.76 + 0.28 * Math.max(-0.5, -noseY));

  // 2. Aerodynamic Wind Drag (scales with manjha drag & kite sail area!)
  const totalDrag = spec.drag * (1 + manjha.windDrag * 0.55);
  fx += airSpeedX * (1.28 * totalDrag);
  fy += airSpeedY * (0.72 * totalDrag);

  // 3. Tactile Kheech / Dheel Controls
  if (kite.tactic === 'kheech') {
    const thrust = (inPech ? 165 : 295) * spec.kheechBoost;
    fx += noseX * thrust;
    fy += noseY * thrust;

    const reelRate = (inPech ? 52 : 128) * firki.lapetSpeed;
    str.slackVelocity = reelRate;
    str.activeLength = Math.max(
      175,
      Math.min(str.activeLength, directDist + 16) - reelRate * 0.42 * dt
    );
    str.tension = lerp(str.tension, 0.94, Math.min(1, dt * 9));
  } else if (kite.tactic === 'dheel') {
    const releaseRate = (inPech ? 135 : 195) * firki.slackReleaseSpeed;
    str.slackVelocity = -releaseRate;
    str.activeLength = Math.min(
      str.maxLength,
      str.activeLength + releaseRate * dt
    );
    // Dheel surfs the wind strongly & glides smoothly in nose direction
    fx += wx * 1.15 * spec.dheelDrift + noseX * 68;
    fy += wy * 0.65 * spec.dheelDrift - 24 * spec.lift + noseY * 52;
    str.tension = lerp(str.tension, 0.14, Math.min(1, dt * 8));
  } else {
    // Neutral cruise: gentle forward glide along nose so steering always feels alive
    const cruiseThrust = inPech ? 85 : 155;
    fx += noseX * cruiseThrust;
    fy += noseY * cruiseThrust;
    str.slackVelocity = lerp(str.slackVelocity, 0, Math.min(1, dt * 8));
    const naturalTension = clamp((directDist / Math.max(180, str.activeLength)) * 0.56, 0.25, 0.72);
    str.tension = lerp(str.tension, naturalTension, Math.min(1, dt * 6));
    // Softly match slack slightly if kite glides outward
    if (directDist > str.activeLength - 18) {
      str.activeLength = Math.min(str.maxLength, directDist + 18);
    }
  }

  // Slight air damping keeps velocity crisp and controllable
  const invMass = 1 / spec.mass;
  kite.vx += fx * invMass * dt;
  kite.vy += fy * invMass * dt;

  // Dampen excessive velocity spikes (prevents erratic jitter)
  const damping = Math.pow(inPech ? 0.14 : 0.24, dt);
  kite.vx *= damping;
  kite.vy *= damping;

  const maxSpeed = kite.tactic === 'kheech' ? 375 : kite.tactic === 'dheel' ? 310 : 285;
  const spd = Math.hypot(kite.vx, kite.vy);
  if (spd > maxSpeed) {
    kite.vx = (kite.vx / spd) * maxSpeed;
    kite.vy = (kite.vy / spd) * maxSpeed;
  }

  // Keep slight motion responsiveness even in weak wind
  if (relWind < 12 && kite.tactic === 'neutral') {
    kite.vy -= 12 * dt;
  }

  kite.x += kite.vx * dt;
  kite.y += kite.vy * dt;

  // Soft tether constraint against firki anchor when line reaches maxLength
  const postDist = dist(str.anchor.x, str.anchor.y, kite.x, kite.y);
  const hardLimit = Math.min(str.maxLength, Math.max(str.activeLength + 34, 210));
  if (postDist > hardLimit) {
    const ux = (kite.x - str.anchor.x) / postDist;
    const uy = (kite.y - str.anchor.y) / postDist;
    const excess = postDist - hardLimit;
    kite.x -= ux * excess * 0.72;
    kite.y -= uy * excess * 0.72;
    const radialVel = kite.vx * ux + kite.vy * uy;
    if (radialVel > 0) {
      kite.vx -= ux * radialVel * 0.68;
      kite.vy -= uy * radialVel * 0.68;
    }
    str.tension = Math.max(str.tension, 0.85);
  }

  // Soft aerodynamic sky boundary cushions (no hard wall sticking!)
  const minX = 56;
  const maxX = WORLD_W - 56;
  const minY = 52;
  const maxY = ROOF_Y - 52;

  if (kite.x < minX) {
    kite.x = minX;
    kite.vx = Math.abs(kite.vx) * 0.55 + 32;
  } else if (kite.x > maxX) {
    kite.x = maxX;
    kite.vx = -Math.abs(kite.vx) * 0.55 - 32;
  }
  if (kite.y < minY) {
    kite.y = minY;
    kite.vy = Math.abs(kite.vy) * 0.45 + 24;
  } else if (kite.y > maxY) {
    kite.y = maxY;
    kite.vy = -Math.abs(kite.vy) * 0.6 - 58;
  }

  // Decay over-pull tension heat outside Pech
  if (!inPech) {
    kite.tensionHeat = Math.max(0, kite.tensionHeat - dt * 0.52);
  }

  if (kite.flashTimer > 0) {
    kite.flashTimer = Math.max(0, kite.flashTimer - dt);
  }

  // Cooldown tick
  for (const otherId of Object.keys(kite.pechCooldowns)) {
    kite.pechCooldowns[otherId] -= dt;
    if (kite.pechCooldowns[otherId] <= 0) {
      delete kite.pechCooldowns[otherId];
    }
  }

  updateKiteTail(kite, wind, dt);
}
