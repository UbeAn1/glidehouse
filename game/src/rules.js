// rules.js - match structure: ends, hammer, alternating throws, grip zone generation and house scoring.

import { SHEET, LINES, TOTAL_ENDS, STONES_PER_TEAM } from './config.js';
import { createRng, hashSeed } from './rng.js';

export const TEAMS = ['RED', 'BLUE'];

export function otherTeam(team) {
  return team === 'RED' ? 'BLUE' : 'RED';
}

export function houseTee(direction) {
  return direction === 'up' ? LINES.topTee : LINES.bottomTee;
}

export function farHog(direction) {
  return direction === 'up' ? LINES.topHog : LINES.bottomHog;
}

export function directionSign(direction) {
  return direction === 'up' ? -1 : 1; // which way y grows during a delivery
}

// A delivered stone must fully cross the far hog line or it is removed (hogged).
export function hasCrossedFarHog(y, direction) {
  return direction === 'up' ? y <= LINES.topHog : y >= LINES.bottomHog;
}

// Three candidate 2.4 m grip bands placed along the delivery path, mirrored per direction.
// Distances are measured from the target tee towards the delivery end: NEAR, MID, BACK.
export function slotBands(direction) {
  const tee = houseTee(direction);
  const towardDelivery = direction === 'up' ? 1 : -1;
  const defs = [
    ['NEAR', 1.9, 4.3],
    ['MID', 8.5, 10.9],
    ['BACK', 15.2, 17.6],
  ];
  return defs.map(([slot, a, b]) => {
    const p1 = tee + towardDelivery * a;
    const p2 = tee + towardDelivery * b;
    return { slot, label: 'GRIP ×2.0', y0: Math.min(p1, p2), y1: Math.max(p1, p2) };
  });
}

// Two of the three slots are active each end; returns them in NEAR, MID, BACK order.
export function buildGripZones(direction, rng) {
  const bands = slotBands(direction);
  const order = rng.shuffle([0, 1, 2]);
  const chosen = order.slice(0, 2).sort((a, b) => a - b);
  return chosen.map((i) => ({ ...bands[i] }));
}

export function zoneLabel(zones) {
  return zones.map((z) => z.slot).join(' + ');
}

export function createMatch(seedInput) {
  const seed = hashSeed(seedInput);
  const rng = createRng(seed);
  return {
    seed,
    rng,
    endNumber: 0,
    ends: [],
    totals: { RED: 0, BLUE: 0 },
    hammer: rng() < 0.5 ? 'RED' : 'BLUE',
    over: false,
    winner: null,
  };
}

export function startEnd(match) {
  match.endNumber += 1;
  const endNumber = match.endNumber;
  const direction = endNumber % 2 === 1 ? 'up' : 'down';
  const zones = buildGripZones(direction, match.rng);
  const hammer = match.hammer;
  const firstTeam = otherTeam(hammer);
  return {
    endNumber,
    extra: endNumber > TOTAL_ENDS,
    direction,
    zones,
    zoneLabel: zoneLabel(zones),
    hammer,
    firstTeam,
    nextTeam: firstTeam,
    throws: { RED: 0, BLUE: 0 },
    stones: [],
    deliveredCount: 0,
    nextStoneId: 1,
    lastDeliveredId: null,
    message: null,
  };
}

export function stonesLeft(endState, team) {
  return STONES_PER_TEAM - endState.throws[team];
}

export function throwNumberFor(endState, team) {
  return endState.throws[team] + 1;
}

// Distance from the button for a stone.
export function distanceToButton(stone, direction) {
  const tee = houseTee(direction);
  return Math.hypot(stone.x - SHEET.width / 2, stone.y - tee);
}

// Score the house: the team with the closest stone scores one for each of its stones closer than the
// opponent's closest stone. Blank end when no stone is in the house.
export function computeEndScore(stones, direction) {
  const live = stones.filter((s) => !s.out);
  const inHouse = live
    .map((s) => ({ stone: s, dist: distanceToButton(s, direction) }))
    .filter((e) => e.dist <= SHEET.houseR)
    .sort((a, b) => a.dist - b.dist);
  if (inHouse.length === 0) {
    return { team: null, count: 0, inHouse, shotStone: null, opponents: [] };
  }
  const team = inHouse[0].stone.team;
  const opp = inHouse.find((e) => e.stone.team !== team);
  const limit = opp ? opp.dist : Infinity;
  const counting = inHouse.filter((e) => e.stone.team === team && e.dist < limit);
  return { team, count: counting.length, inHouse, shotStone: inHouse[0].stone, opponents: opp ? [opp] : [] };
}

// Close out an end: update totals and hammer, decide whether the match is over.
export function finishEnd(match, endState) {
  const score = computeEndScore(endState.stones, endState.direction);
  const line = { RED: 0, BLUE: 0 };
  if (score.team) line[score.team] = score.count;
  match.ends.push(line);
  match.totals.RED += line.RED;
  match.totals.BLUE += line.BLUE;

  const hammerBefore = endState.hammer;
  if (score.team) {
    // The scoring team throws first next end, so the hammer passes to the opponent.
    match.hammer = otherTeam(score.team);
  }
  const over = endState.endNumber >= TOTAL_ENDS && match.totals.RED !== match.totals.BLUE;
  match.over = over;
  match.winner = over ? (match.totals.RED > match.totals.BLUE ? 'RED' : 'BLUE') : null;

  return {
    endNumber: endState.endNumber,
    extra: endState.extra,
    team: score.team,
    count: score.count,
    score,
    line,
    totals: { ...match.totals },
    hammerBefore,
    hammerNext: match.hammer,
    hammerKept: !score.team,
    over,
    winner: match.winner,
  };
}

// Friendly summary strings for the end panel.
export function summaryHeadline(summary) {
  if (!summary.team) return 'BLANK END';
  return `${summary.team} SCORES ${summary.count}`;
}

export function summarySubline(summary) {
  if (!summary.team) return `${summary.hammerNext} KEEPS THE HAMMER`;
  return `${summary.hammerNext} TAKES THE HAMMER`;
}
