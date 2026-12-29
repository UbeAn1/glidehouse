// physics.js - stone motion: friction, curl, grip zones, sweeping, collisions, boards and hog/back-line rules.

import { SHEET, LINES, PHYS } from './config.js';

const R = SHEET.stoneR;
const DIAM = R * 2;
const W = SHEET.width;

// The grip zone whose band contains this lengthwise position, or null.
export function gripZoneAt(y, zones) {
  if (!zones) return null;
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    if (y >= z.y0 && y <= z.y1) return z;
  }
  return null;
}

// Advance one moving stone by dt; returns the zone it is currently crossing (useful for effects).
export function integrateStone(s, dt, zones, sweepAmt) {
  const speed = Math.hypot(s.vx, s.vy);
  if (speed <= PHYS.stopSpeed) {
    s.vx = 0;
    s.vy = 0;
    s.moving = false;
    return null;
  }
  const zone = gripZoneAt(s.y, zones);
  const gripF = zone ? PHYS.gripFrictionMult : 1;
  const gripC = zone ? PHYS.gripCurlMult : 1;
  const sweep = Math.max(0, Math.min(1, sweepAmt || 0));
  const sweepF = 1 - (1 - PHYS.sweepFrictionMult) * sweep;
  const sweepC = 1 - (1 - PHYS.sweepCurlMult) * sweep;

  const decel = (PHYS.friction + PHYS.dragK * speed * speed) * gripF * sweepF;
  // Curl: lateral acceleration grows as the stone slows, bending the path into a banana curve.
  const curlAcc = (s.curl || 0) * (PHYS.curlAcc / (1 + speed / PHYS.curlVRef)) * gripC * sweepC;

  let nvx = s.vx + curlAcc * dt;
  let nvy = s.vy;
  const nspeed = Math.hypot(nvx, nvy);
  const drop = decel * dt;
  if (nspeed <= drop + PHYS.stopSpeed) {
    s.vx = 0;
    s.vy = 0;
    s.moving = false;
    return zone;
  }
  const keep = (nspeed - drop) / nspeed;
  nvx *= keep;
  nvy *= keep;
  s.vx = nvx;
  s.vy = nvy;
  s.x += nvx * dt;
  s.y += nvy * dt;
  return zone;
}

// Side boards bounce with restitution; fully crossing the target-end back line takes a stone out of play.
function boardsAndOut(s, direction) {
  if (s.out) return;
  if (s.x < R) {
    s.x = R;
    if (s.vx < 0) s.vx = -s.vx * PHYS.wallRestitution;
  } else if (s.x > W - R) {
    s.x = W - R;
    if (s.vx > 0) s.vx = -s.vx * PHYS.wallRestitution;
  }
  const pastTargetBack = direction === 'up' ? s.y < LINES.topBack - R : s.y > LINES.bottomBack + R;
  const wayBehindDelivery = s.y > LINES.bottomBack + 3 || s.y < LINES.topBack - 3;
  if (pastTargetBack || wayBehindDelivery) {
    s.out = true;
    s.moving = false;
    s.vx = 0;
    s.vy = 0;
  }
}

// Resolve circle-circle overlap and exchange normal velocity with restitution.
function collidePair(a, b, events) {
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  let d2 = dx * dx + dy * dy;
  if (d2 >= DIAM * DIAM) return false;
  let d = Math.sqrt(d2);
  if (d < 1e-6) {
    dx = 0;
    dy = 1;
    d = 1e-6;
  }
  const nx = dx / d;
  const ny = dy / d;
  const overlap = DIAM - d;
  // Push apart equally so stones never interpenetrate.
  a.x -= nx * overlap * 0.5;
  a.y -= ny * overlap * 0.5;
  b.x += nx * overlap * 0.5;
  b.y += ny * overlap * 0.5;

  const van = a.vx * nx + a.vy * ny;
  const vbn = b.vx * nx + b.vy * ny;
  const rel = vbn - van;
  if (rel >= 0) return false; // separating already

  const e = PHYS.restitution;
  const aNew = ((1 - e) * 0.5) * van + ((1 + e) * 0.5) * vbn;
  const bNew = ((1 + e) * 0.5) * van + ((1 - e) * 0.5) * vbn;
  const da = aNew - van;
  const db = bNew - vbn;
  a.vx += nx * da;
  a.vy += ny * da;
  b.vx += nx * db;
  b.vy += ny * db;
  if (Math.hypot(a.vx, a.vy) > PHYS.stopSpeed) a.moving = true;
  if (Math.hypot(b.vx, b.vy) > PHYS.stopSpeed) b.moving = true;
  if (events) events.push({ x: a.x + nx * R, y: a.y + ny * R, strength: Math.abs(rel), a: a.id, b: b.id });
  return true;
}

// One fixed physics step for every stone. sweepId is the delivered stone currently being swept.
export function stepWorld(stones, zones, dt, sweepId, sweepAmt, events, direction = 'up') {
  let moving = false;
  for (let i = 0; i < stones.length; i++) {
    const s = stones[i];
    if (s.out) continue;
    if (s.moving) {
      const sweep = s.id === sweepId ? sweepAmt : 0;
      integrateStone(s, dt, zones, sweep);
      if (s.moving) moving = true;
    }
  }
  for (let i = 0; i < stones.length; i++) {
    const s = stones[i];
    if (!s.out && s.moving) {
      boardsAndOut(s, direction);
      if (s.moving) moving = true;
    }
  }
  // Two relaxation passes keep stacked stones from tunnelling or sticking together.
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < stones.length; i++) {
      const a = stones[i];
      if (a.out) continue;
      for (let j = i + 1; j < stones.length; j++) {
        const b = stones[j];
        if (b.out) continue;
        if (collidePair(a, b, pass === 0 ? events : null)) {
          if (a.moving || b.moving) moving = true;
        }
      }
    }
  }
  // Anything left with negligible speed is at rest.
  for (let i = 0; i < stones.length; i++) {
    const s = stones[i];
    if (!s.out && s.moving && Math.hypot(s.vx, s.vy) <= PHYS.stopSpeed) {
      s.vx = 0;
      s.vy = 0;
      s.moving = false;
    }
  }
  return moving;
}

// True when no stone on the sheet is still sliding.
export function allStopped(stones) {
  for (let i = 0; i < stones.length; i++) {
    const s = stones[i];
    if (!s.out && s.moving) return false;
  }
  return true;
}

export function cloneStones(stones) {
  return stones.map((s) => ({
    id: s.id,
    team: s.team,
    x: s.x,
    y: s.y,
    vx: s.vx || 0,
    vy: s.vy || 0,
    curl: s.curl || 0,
    moving: !!s.moving,
    out: !!s.out,
  }));
}

// Return cloned stones after a new stone slides to rest. Does not apply hog-line removal.
export function simulateToRest(baseStones, zones, delivered, maxSeconds = PHYS.maxSlideSeconds, direction = 'up') {
  const stones = cloneStones(baseStones);
  stones.push({ ...delivered });
  const steps = Math.round(maxSeconds / PHYS.step);
  for (let i = 0; i < steps; i++) {
    const moving = stepWorld(stones, zones, PHYS.step, delivered.id, 0, null, direction);
    if (!moving) break;
  }
  for (const s of stones) {
    if (s.moving) {
      s.vx = 0;
      s.vy = 0;
      s.moving = false;
    }
  }
  return stones;
}

// Deterministic path prediction for the aim preview. Stops recording at the first impact.
export function previewTrajectory(baseStones, zones, delivered, maxSeconds = PHYS.previewSeconds, direction = 'up') {
  const stones = cloneStones(baseStones);
  stones.push({ ...delivered });
  const steps = Math.round(maxSeconds / PHYS.step);
  const points = [{ x: delivered.x, y: delivered.y }];
  let hit = null;
  let rest = { x: delivered.x, y: delivered.y };
  for (let i = 0; i < steps; i++) {
    const events = [];
    const moving = stepWorld(stones, zones, PHYS.step, delivered.id, 0, events, direction);
    const me = stones.find((s) => s.id === delivered.id);
    if (i % 3 === 0) points.push({ x: me.x, y: me.y });
    rest = { x: me.x, y: me.y };
    const impact = events.find((e) => e.a === delivered.id || e.b === delivered.id);
    if (impact) {
      hit = { x: impact.x, y: impact.y };
      points.push({ x: impact.x, y: impact.y });
      break;
    }
    if (me.out) {
      points.push({ x: me.x, y: me.y });
      break;
    }
    if (!moving) break;
  }
  return { points, hit, rest, out: stones.find((s) => s.id === delivered.id)?.out || false };
}
