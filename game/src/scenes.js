// scenes.js - deterministic staged game states for the title attract screen and ?shot=cover|aim|sweep|end captures.

import { SHEET, LINES, VIEW } from './config.js';
import { createRng } from './rng.js';
import { slotBands, houseTee, directionSign, zoneLabel } from './rules.js';
import { predictShot } from './shot.js';

const S = VIEW.scale;

function houseCamY(endState) {
  return houseTee(endState.direction) - directionSign(endState.direction) * VIEW.houseCamOffset;
}

function aimCamY(direction) {
  const releaseY = direction === 'up' ? LINES.releaseUp : LINES.releaseDown;
  return releaseY + directionSign(direction) * VIEW.aimCamOffset;
}

function mkStone(id, team, x, y, curl = 1, moving = false, vx = 0, vy = 0) {
  return { id, team, x, y, vx, vy, curl, moving, out: false };
}

function mkEnd({ endNumber, direction, hammer, zones, stones, throws, deliveredCount, nextTeam, activeStoneId, nextStoneId }) {
  return {
    endNumber,
    extra: endNumber > 8,
    direction,
    zones,
    zoneLabel: zoneLabel(zones),
    hammer,
    firstTeam: hammer === 'RED' ? 'BLUE' : 'RED',
    nextTeam,
    throws,
    stones,
    deliveredCount,
    nextStoneId,
    lastDeliveredId: activeStoneId,
  };
}

function pickZones(direction, slots) {
  const bands = slotBands(direction);
  return bands.filter((b) => slots.includes(b.slot));
}

// Smooth cubic Bezier polyline in world metres for staged brush trails.
function bezierTrail(team, p0, p1, p2, p3, n = 42, alpha = 1) {
  const points = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    const x = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
    const y = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
    points.push({ x, y });
  }
  return { team, points, alpha };
}

function baseMatch({ seed, endNumber, hammer, ends, totals }) {
  const rng = createRng(seed);
  return {
    seed,
    rng,
    endNumber,
    ends,
    totals,
    hammer,
    over: false,
    winner: null,
  };
}

function baseView(fields) {
  return {
    phase: 'AIM',
    time: 1.35,
    paused: false,
    mode: 'cpu',
    humanTeam: 'RED',
    cpuTeam: 'BLUE',
    params: { angleDeg: 0, power: 0, curl: 1 },
    preview: null,
    charging: false,
    chargeBy: null,
    sweepHeld: false,
    sweepAmt: 0,
    activeStoneId: null,
    particles: [],
    fastForward: false,
    toast: null,
    summary: null,
    ai: null,
    ...fields,
  };
}

function makeCoverScene(seed) {
  const zones = pickZones('up', ['NEAR', 'BACK']);
  const stones = [
    mkStone(1, 'RED', 2.55, 3.55, 1),
    mkStone(2, 'BLUE', 2.10, 4.20, -1),
    mkStone(3, 'BLUE', 3.20, 3.15, 1),
    mkStone(4, 'RED', 1.62, 4.35, -1),
    mkStone(5, 'BLUE', 1.18, 6.24, 1),
    mkStone(6, 'RED', 3.56, 6.36, -1),
    mkStone(7, 'BLUE', 2.64, 5.08, -1, true, -0.18, -2.55),
  ];
  const endState = mkEnd({
    endNumber: 3,
    direction: 'up',
    hammer: 'RED',
    zones,
    stones,
    throws: { RED: 3, BLUE: 4 },
    deliveredCount: 7,
    nextTeam: 'BLUE',
    activeStoneId: 7,
    nextStoneId: 8,
  });
  const match = baseMatch({
    seed,
    endNumber: 3,
    hammer: 'RED',
    ends: [
      { RED: 2, BLUE: 0 },
      { RED: 0, BLUE: 1 },
    ],
    totals: { RED: 2, BLUE: 1 },
  });
  const trails = [
    // earlier red draw that settled as the shot stone
    bezierTrail('RED', [3.55, 9.6], [3.15, 7.0], [2.25, 5.4], [2.56, 3.56], 46, 0.34),
    // the blue stone gliding into the house right now
    bezierTrail('BLUE', [3.32, 9.8], [3.02, 8.0], [2.52, 6.4], [2.64, 5.08], 50, 1),
  ];
  return baseView({
    phase: 'SLIDE',
    time: 1.7,
    match,
    endState,
    params: { angleDeg: 0.2, power: 0.573, curl: -1 },
    charging: false,
    activeStoneId: 7,
    camY: 4.78,
    trails,
    sweepAmt: 0,
  });
}

function makeAimScene(seed) {
  const zones = pickZones('up', ['NEAR', 'BACK']);
  const stones = [
    mkStone(1, 'RED', 2.08, 4.45, 1),
    mkStone(2, 'BLUE', 2.86, 3.35, -1),
  ];
  const endState = mkEnd({
    endNumber: 5,
    direction: 'up',
    hammer: 'BLUE',
    zones,
    stones,
    throws: { RED: 1, BLUE: 1 },
    deliveredCount: 2,
    nextTeam: 'RED',
    activeStoneId: null,
    nextStoneId: 3,
  });
  const match = baseMatch({
    seed,
    endNumber: 5,
    hammer: 'BLUE',
    ends: [
      { RED: 0, BLUE: 2 },
      { RED: 2, BLUE: 0 },
      { RED: 0, BLUE: 2 },
      { RED: 1, BLUE: 0 },
    ],
    totals: { RED: 3, BLUE: 4 },
  });
  const params = { angleDeg: -2.0, power: 0.552, curl: 1 };
  const preview = predictShot(endState, params);
  return baseView({
    phase: 'AIM',
    time: 1.15,
    match,
    endState,
    params,
    preview,
    charging: true,
    chargeBy: 'key',
    activeStoneId: null,
    camY: aimCamY('up'),
    trails: [],
  });
}

function makeSweepScene(seed) {
  const zones = pickZones('down', ['NEAR', 'MID']);
  const stones = [
    mkStone(1, 'BLUE', 2.45, 41.70, 1),
    mkStone(2, 'RED', 2.95, 42.90, -1),
    mkStone(3, 'RED', 1.90, 41.20, 1),
    mkStone(4, 'BLUE', 3.60, 43.20, 1),
    mkStone(5, 'BLUE', 1.50, 37.30, -1),
    mkStone(6, 'RED', 3.30, 36.80, 1),
    mkStone(7, 'BLUE', 2.95, 31.15, -1, true, -0.18, 3.75),
  ];
  const endState = mkEnd({
    endNumber: 4,
    direction: 'down',
    hammer: 'RED',
    zones,
    stones,
    throws: { RED: 3, BLUE: 4 },
    deliveredCount: 7,
    nextTeam: 'BLUE',
    activeStoneId: 7,
    nextStoneId: 8,
  });
  const match = baseMatch({
    seed,
    endNumber: 4,
    hammer: 'RED',
    ends: [
      { RED: 0, BLUE: 1 },
      { RED: 2, BLUE: 0 },
      { RED: 0, BLUE: 1 },
    ],
    totals: { RED: 2, BLUE: 2 },
  });
  const trails = [bezierTrail('BLUE', [3.28, 26.55], [3.19, 28.1], [3.06, 29.8], [2.95, 31.15], 50, 1)];
  return baseView({
    phase: 'SLIDE',
    time: 0.42,
    match,
    endState,
    params: { angleDeg: -0.4, power: 0.618, curl: -1 },
    sweepHeld: true,
    sweepAmt: 0.86,
    activeStoneId: 7,
    camY: 30.55,
    trails,
  });
}

function makeEndScene(seed) {
  const zones = pickZones('down', ['NEAR', 'BACK']);
  const stones = [
    mkStone(1, 'RED', 2.36, 42.55, 1),
    mkStone(2, 'RED', 2.76, 41.90, -1),
    mkStone(3, 'BLUE', 1.84, 42.96, 1),
    mkStone(4, 'BLUE', 3.36, 43.36, -1),
    mkStone(5, 'RED', 3.55, 37.60, 1),
    mkStone(6, 'BLUE', 1.45, 37.10, -1),
    mkStone(7, 'RED', 2.10, 38.15, 1),
    mkStone(8, 'BLUE', 2.95, 38.55, -1),
  ];
  const endState = mkEnd({
    endNumber: 4,
    direction: 'down',
    hammer: 'RED',
    zones,
    stones,
    throws: { RED: 8, BLUE: 8 },
    deliveredCount: 16,
    nextTeam: 'BLUE',
    activeStoneId: null,
    nextStoneId: 9,
  });
  const match = baseMatch({
    seed,
    endNumber: 4,
    hammer: 'BLUE',
    ends: [
      { RED: 0, BLUE: 1 },
      { RED: 2, BLUE: 0 },
      { RED: 0, BLUE: 1 },
      { RED: 2, BLUE: 0 },
    ],
    totals: { RED: 4, BLUE: 2 },
  });
  const summary = {
    endNumber: 4,
    extra: false,
    team: 'RED',
    count: 2,
    line: { RED: 2, BLUE: 0 },
    totals: { RED: 4, BLUE: 2 },
    hammerBefore: 'RED',
    hammerNext: 'BLUE',
    hammerKept: false,
    over: false,
    winner: null,
  };
  return baseView({
    phase: 'END_SUMMARY',
    time: 1.0,
    match,
    endState,
    summary,
    camY: houseCamY(endState),
    trails: [],
  });
}

// Attract-mode background for the title screen: a house with stones and a sweeping arc.
export function makeAttractScene(seedInput = 7) {
  const zones = pickZones('up', ['NEAR', 'MID']);
  const stones = [
    mkStone(1, 'RED', 2.42, 3.52, 1),
    mkStone(2, 'BLUE', 2.05, 4.28, -1),
    mkStone(3, 'RED', 3.05, 4.35, 1),
    mkStone(4, 'BLUE', 1.55, 3.18, -1),
    mkStone(5, 'RED', 3.35, 6.35, 1),
    mkStone(6, 'BLUE', 1.35, 6.80, -1),
  ];
  const endState = mkEnd({
    endNumber: 2,
    direction: 'up',
    hammer: 'BLUE',
    zones,
    stones,
    throws: { RED: 4, BLUE: 3 },
    deliveredCount: 7,
    nextTeam: 'RED',
    activeStoneId: null,
    nextStoneId: 8,
  });
  const match = baseMatch({
    seed: seedInput,
    endNumber: 2,
    hammer: 'BLUE',
    ends: [{ RED: 2, BLUE: 0 }],
    totals: { RED: 2, BLUE: 0 },
  });
  return baseView({
    phase: 'TITLE',
    time: 2.0,
    match,
    endState,
    camY: 4.95,
    trails: [
      bezierTrail('RED', [3.42, 9.5], [3.1, 7.2], [2.35, 5.4], [2.42, 3.52], 44, 0.55),
      bezierTrail('BLUE', [1.05, 9.2], [1.35, 7.6], [1.85, 5.6], [2.05, 4.28], 40, 0.35),
    ],
  });
}

function makeOverScene(seed) {
  const zones = pickZones('down', ['NEAR', 'BACK']);
  const stones = [
    mkStone(1, 'RED', 2.42, 42.30, 1),
    mkStone(2, 'RED', 2.95, 41.72, -1),
    mkStone(3, 'BLUE', 1.80, 42.85, 1),
    mkStone(4, 'BLUE', 3.30, 43.10, -1),
  ];
  const endState = mkEnd({
    endNumber: 8,
    direction: 'down',
    hammer: 'RED',
    zones,
    stones,
    throws: { RED: 8, BLUE: 8 },
    deliveredCount: 16,
    nextTeam: 'BLUE',
    activeStoneId: null,
    nextStoneId: 9,
  });
  const ends = [
    { RED: 0, BLUE: 1 },
    { RED: 2, BLUE: 0 },
    { RED: 0, BLUE: 1 },
    { RED: 1, BLUE: 0 },
    { RED: 0, BLUE: 1 },
    { RED: 1, BLUE: 0 },
    { RED: 0, BLUE: 0 },
    { RED: 1, BLUE: 0 },
  ];
  const match = baseMatch({
    seed,
    endNumber: 8,
    hammer: 'BLUE',
    ends,
    totals: { RED: 5, BLUE: 3 },
  });
  match.over = true;
  match.winner = 'RED';
  return baseView({
    phase: 'MATCH_OVER',
    time: 1.0,
    match,
    endState,
    camY: houseCamY(endState),
    trails: [],
  });
}

export const SHOT_NAMES = ['cover', 'aim', 'sweep', 'end', 'title', 'over'];

export function makeShotScene(name, seedInput = 7) {
  switch (name) {
    case 'cover':
      return makeCoverScene(seedInput);
    case 'aim':
      return makeAimScene(seedInput);
    case 'sweep':
      return makeSweepScene(seedInput);
    case 'end':
      return makeEndScene(seedInput);
    case 'over':
      return makeOverScene(seedInput);
    case 'title':
      return makeAttractScene(seedInput);
    default:
      return null;
  }
}
