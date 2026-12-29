// ai.js - computer opponent: tries weighted draws and targeted takeouts with the real physics, then picks the best.

import { SHEET, LINES, PHYS, SHOT } from './config.js';
import { stepWorld, simulateToRest, cloneStones } from './physics.js';
import { makeDeliveredStone, speedToPower } from './shot.js';
import { computeEndScore, otherTeam, houseTee, hasCrossedFarHog, directionSign } from './rules.js';

const TARGET_ANGLES = [-3.2, -2.4, -1.6, -0.8, 0, 0.8, 1.6, 2.4, 3.2];
const CURLS = [-1, 1];
const DRAW_DEPTHS = [0, -0.7, 0.9]; // metres relative to the tee: tee, back, front
const TAKEOUT_SPEEDS = [12.2, 13.8];

// Run a delivered stone alone (no collisions) to find the power that stops at targetY.
function powerForStopY(team, direction, zones, angleDeg, curl, targetY) {
  let lo = 0.05;
  let hi = 1.0;
  const sign = directionSign(direction);
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2;
    const stone = makeDeliveredStone(9001, team, { angleDeg, power: mid, curl }, direction);
    const stones = [stone];
    for (let s = 0; s < 2400; s++) {
      const moving = stepWorld(stones, zones, PHYS.step, stone.id, 0, null, direction);
      if (!moving || stone.out) break;
    }
    const past = direction === 'up' ? targetY - stone.y : stone.y - targetY;
    const overshoot = stone.out || past > 0;
    if (overshoot) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

// Aim a delivery at a point (tx, ty) for a given curl: bisection on angle minimises lateral miss.
function aimAtPoint(team, direction, zones, tx, ty, curl) {
  const rel = { x: SHEET.width / 2, y: direction === 'up' ? LINES.releaseUp : LINES.releaseDown };
  const sign = directionSign(direction);
  const forward = (ty - rel.y) * sign;
  const straight = (Math.atan2(tx - rel.x, Math.max(0.2, forward)) * 180) / Math.PI;
  let lo = Math.max(-SHOT.maxAngleDeg, straight - 3.5);
  let hi = Math.min(SHOT.maxAngleDeg, straight + 3.5);
  const power = speedToPower(13.5);
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    const stone = makeDeliveredStone(9002, team, { angleDeg: mid, power, curl }, direction);
    // straight line evaluation at the target's lengthwise position with curl baked in by short simulation
    const targetY = ty;
    let xAt = stone.x;
    let reached = false;
    let prevY = stone.y;
    for (let s = 0; s < 700; s++) {
      stepWorld([stone], zones, PHYS.step, stone.id, 0, null, direction);
      if (stone.out) break;
      const y = stone.y;
      if ((prevY - targetY) * (y - targetY) <= 0) {
        xAt = stone.x;
        reached = true;
        break;
      }
      prevY = y;
      if (!stone.moving) break;
    }
    if (!reached) {
      // stopped short: treat as under-aimed relative to tx; nudge towards more direct line
      xAt = stone.x;
    }
    const miss = xAt - tx;
    // Increasing angle moves the stone to the right (+x), so miss > 0 means aim lower.
    if (miss > 0) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

function removeHogged(stones, deliveredId, direction) {
  for (const s of stones) {
    if (s.id === deliveredId) {
      if (s.out || !hasCrossedFarHog(s.y, direction)) s.out = true;
    }
  }
  return stones;
}

// Roll the shot to rest with the real engine and score the resulting position for `team`.
export function evaluateShot(endState, team, params, opponent) {
  const delivered = makeDeliveredStone(endState.nextStoneId, team, params, endState.direction);
  const base = cloneStones(endState.stones);
  const rested = simulateToRest(base, endState.zones, delivered, PHYS.maxSlideSeconds, endState.direction);
  removeHogged(rested, delivered.id, endState.direction);
  const live = rested.filter((s) => !s.out);
  const score = computeEndScore(live, endState.direction);
  const opp = opponent || otherTeam(team);
  let value = 0;
  if (score.team === team) value += 2.4 * score.count;
  else if (score.team === opp) value -= 2.4 * score.count;

  const tee = houseTee(endState.direction);
  for (const s of live) {
    const dist = Math.hypot(s.x - SHEET.width / 2, s.y - tee);
    const own = s.team === team;
    if (dist <= SHEET.houseR) {
      const near = 1 - dist / SHEET.houseR;
      value += own ? 0.55 * near + 0.12 : -0.55 * near - 0.12;
    } else if (dist <= SHEET.houseR + 1.6) {
      // guards in front of the house have a little value, especially late in an end
      const guard = 1 - (dist - SHEET.houseR) / 1.6;
      value += own ? 0.10 * guard : -0.08 * guard;
    }
  }
  // Aggression grows with the number of stones already thrown: clean house when it is the last stone.
  const thrown = endState.deliveredCount;
  if (thrown >= 12 && score.team === opp) value -= 0.6 * score.count;
  return value;
}

// Generate candidate deliveries, roll them all, return the best with a tiny execution error.
export function chooseAiShot(endState, team, rng) {
  const direction = endState.direction;
  const tee = houseTee(direction);
  const sign = directionSign(direction);
  const baseStones = endState.stones.filter((s) => !s.out);
  const candidates = [];

  // Weighted draws: fine angle sweep, both curls, three depths.
  for (const curl of CURLS) {
    for (const angleDeg of TARGET_ANGLES) {
      for (const depth of DRAW_DEPTHS) {
        // depth is measured from the tee towards the delivery end (+ depth) or past it (- depth)
        const targetY = tee - sign * depth;
        const power = powerForStopY(team, direction, endState.zones, angleDeg, curl, targetY);
        candidates.push({ angleDeg, power, curl });
      }
    }
  }

  // Takeouts aimed directly at every opponent stone.
  const targets = baseStones.filter((s) => s.team !== team);
  for (const t of targets) {
    for (const curl of CURLS) {
      const angleDeg = aimAtPoint(team, direction, endState.zones, t.x, t.y, curl);
      for (const speed of TAKEOUT_SPEEDS) {
        candidates.push({ angleDeg, power: speedToPower(speed), curl });
      }
    }
  }

  let best = null;
  let bestValue = -Infinity;
  for (const c of candidates) {
    const value = evaluateShot(endState, team, c, otherTeam(team)) + rng() * 0.04;
    if (value > bestValue) {
      bestValue = value;
      best = c;
    }
  }
  if (!best) best = { angleDeg: 0, power: 0.57, curl: 1 };

  // A touch of human error on release.
  const noisy = {
    angleDeg: Math.max(-SHOT.maxAngleDeg, Math.min(SHOT.maxAngleDeg, best.angleDeg + rng.range(-0.16, 0.16))),
    power: Math.max(0.05, Math.min(1, best.power + rng.range(-0.006, 0.006))),
    curl: best.curl,
  };
  return { params: noisy, expectedValue: bestValue, candidates: candidates.length };
}
