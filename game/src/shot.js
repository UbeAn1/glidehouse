// shot.js - delivery parameters: aim angle, power-to-speed, release point, stone creation and preview data.

import { SHEET, LINES, SHOT } from './config.js';
import { previewTrajectory } from './physics.js';
import { directionSign } from './rules.js';

export function clampAngle(deg) {
  return Math.max(-SHOT.maxAngleDeg, Math.min(SHOT.maxAngleDeg, deg));
}

export function clampPower(p) {
  return Math.max(0, Math.min(1, p));
}

export function powerToSpeed(power) {
  const p = clampPower(power);
  const k = SHOT.knots;
  for (let i = 1; i < k.length; i++) {
    if (p <= k[i][0]) {
      const [p0, v0] = k[i - 1];
      const [p1, v1] = k[i];
      return v0 + ((v1 - v0) * (p - p0)) / (p1 - p0);
    }
  }
  return k[k.length - 1][1];
}

export function speedToPower(speed) {
  const k = SHOT.knots;
  if (speed <= k[0][1]) return 0;
  for (let i = 1; i < k.length; i++) {
    if (speed <= k[i][1]) {
      const [p0, v0] = k[i - 1];
      const [p1, v1] = k[i];
      return clampPower(p0 + ((p1 - p0) * (speed - v0)) / (v1 - v0));
    }
  }
  return 1;
}

export function releasePoint(direction) {
  return {
    x: SHEET.width / 2,
    y: direction === 'up' ? LINES.releaseUp : LINES.releaseDown,
  };
}

export function defaultParams() {
  return { angleDeg: 0, power: 0, curl: 1 };
}

// Build a fresh stone at the hack for the given team and params.
export function makeDeliveredStone(id, team, params, direction) {
  const { x, y } = releasePoint(direction);
  const ang = (params.angleDeg * Math.PI) / 180;
  const speed = powerToSpeed(params.power);
  const sign = directionSign(direction);
  return {
    id,
    team,
    x,
    y,
    vx: Math.sin(ang) * speed,
    vy: sign * Math.cos(ang) * speed,
    curl: params.curl >= 0 ? 1 : -1,
    moving: true,
    out: false,
  };
}

// Predicted route for the aim guide: uses the real physics with sweep off, stops at first impact.
export function predictShot(endState, params) {
  const stone = makeDeliveredStone(9999, endState.nextTeam, params, endState.direction);
  return previewTrajectory(endState.stones, endState.zones, stone, SHOT.previewSeconds, endState.direction);
}

// Convert a mouse-click in logical screen space to an aim angle, given where the camera is.
export function aimAngleFromMouse(mx, my, camY, direction) {
  const wx = (mx - 640) / 84 + SHEET.width / 2;
  const wy = (my - 360) / 84 + camY;
  const rel = releasePoint(direction);
  const sign = directionSign(direction);
  const forward = (wy - rel.y) * sign;
  if (forward <= 0.05) return null;
  const dx = wx - rel.x;
  const deg = (Math.atan2(dx, forward) * 180) / Math.PI;
  return clampAngle(deg);
}
