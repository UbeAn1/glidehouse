// main.js - boot, canvas scaling, input, fixed-step game loop and the TITLE/AIM/SLIDE/RESOLVE/END/MATCH state machine.

import { VIEW, PHYS, SHOT, TEAM_INFO } from './config.js';
import { stepWorld, allStopped } from './physics.js';
import {
  createMatch, startEnd, finishEnd, otherTeam, computeEndScore, hasCrossedFarHog, houseTee, directionSign,
} from './rules.js';
import { makeDeliveredStone, predictShot, clampAngle, clampPower, releasePoint } from './shot.js';
import { chooseAiShot } from './ai.js';
import { audio } from './audio.js';
import { renderWorld } from './render.js';
import { renderHud, BUTTONS, hitButton } from './hud.js';
import { makeShotScene, makeAttractScene, SHOT_NAMES } from './scenes.js';

const W = VIEW.logicalW;
const H = VIEW.logicalH;
const stepSeconds = PHYS.step;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
if (ctx) ctx.imageSmoothingEnabled = true;

const query = new URLSearchParams(window.location.search);
const seedBase = query.get('seed') ?? '7';
const shotName = query.get('shot');

let dpr = 1;
let pixelScale = 1;
let offX = 0;
let offY = 0;

function resizeCanvas() {
  const cssW = window.innerWidth || W;
  const cssH = window.innerHeight || H;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  const bw = Math.max(1, Math.round(cssW * dpr));
  const bh = Math.max(1, Math.round(cssH * dpr));
  if (canvas.width !== bw) canvas.width = bw;
  if (canvas.height !== bh) canvas.height = bh;
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  pixelScale = Math.min(cssW / W, cssH / H);
  offX = (cssW - W * pixelScale) / 2;
  offY = (cssH - H * pixelScale) / 2;
}

function drawFrame(view) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#07101f';
  ctx.fillRect(0, 0, window.innerWidth || W, window.innerHeight || H);
  ctx.save();
  ctx.translate(offX, offY);
  ctx.scale(pixelScale, pixelScale);
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.clip();
  renderWorld(ctx, view);
  renderHud(ctx, view);
  ctx.restore();
}

function toLogical(clientX, clientY) {
  return {
    x: (clientX - offX) / pixelScale,
    y: (clientY - offY) / pixelScale,
  };
}

// ---------------------------------------------------------------- camera helpers

function aimCamY(direction) {
  const rel = releasePoint(direction);
  return rel.y + directionSign(direction) * VIEW.aimCamOffset;
}

function houseCamY(direction) {
  return houseTee(direction) - directionSign(direction) * VIEW.houseCamOffset;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

// ---------------------------------------------------------------- app state

let app = null;
let live = false; // true when a rAF loop is running

function initTitle() {
  const scene = makeAttractScene(seedBase);
  scene.matchCount = 0;
  scene.seedBase = seedBase;
  scene.input = { keys: new Set(), mouseDown: false };
  app = scene;
  live = true;
  clearInput();
  updateDataset();
}

function startMatch(mode) {
  audio.unlock();
  const count = app ? app.matchCount || 0 : 0;
  const seedStr = count === 0 ? String(seedBase) : `${seedBase}#${count}`;
  const match = createMatch(seedStr);
  app = {
    phase: 'AIM',
    time: 0,
    paused: false,
    mode,
    humanTeam: mode === 'cpu' ? 'RED' : null,
    cpuTeam: mode === 'cpu' ? 'BLUE' : null,
    seedBase,
    matchCount: count,
    match,
    endState: null,
    summary: null,
    params: { angleDeg: 0, power: 0, curl: 1 },
    preview: null,
    charging: false,
    chargeBy: null,
    sweepHeld: false,
    sweepAmt: 0,
    activeStoneId: null,
    lastThrowerTeam: null,
    trails: [],
    trailLive: null,
    trailAcc: 0,
    particles: [],
    camY: 0,
    camTargetY: 0,
    acc: 0,
    slideTime: 0,
    resolveTimer: 0,
    resolveAdvanceRequested: false,
    fastForward: false,
    toast: null,
    ai: null,
    input: { keys: new Set(), mouseDown: false, mouseX: 640, mouseY: 360 },
  };
  live = true;
  clearInput();
  beginEnd(true);
}

function clearInput() {
  if (app && app.input) {
    app.input.keys.clear();
    app.input.mouseDown = false;
  }
}

function setToast(text, color, ttl = 1.5, sub = '') {
  app.toast = { text, color, ttl, max: ttl, sub };
}

function updateDataset() {
  document.documentElement.dataset.phase = app.phase;
  document.documentElement.dataset.status = 'ready';
}

function beginEnd(snapCamera = false) {
  app.endState = startEnd(app.match);
  app.trails = [];
  app.trailLive = null;
  app.particles = [];
  app.summary = null;
  app.toast = null;
  app.fastForward = false;
  app.activeStoneId = null;
  app.lastThrowerTeam = null;
  if (snapCamera) app.camY = aimCamY(app.endState.direction);
  initThrow(true);
}

function initThrow(snap = false) {
  const es = app.endState;
  app.phase = 'AIM';
  app.params = { angleDeg: 0, power: 0, curl: 1 };
  app.charging = false;
  app.chargeBy = null;
  app.sweepHeld = false;
  app.sweepAmt = 0;
  app.activeStoneId = null;
  app.resolveTimer = 0;
  app.resolveAdvanceRequested = false;
  app.acc = 0;
  app.ai = null;
  app.camTargetY = aimCamY(es.direction);
  if (snap) app.camY = app.camTargetY;
  if (es.nextTeam === app.cpuTeam) {
    app.ai = { stage: 'think', timer: 0, delay: 0.6, plan: null, targetPower: 0 };
  }
  app.preview = predictShot(es, app.params);
  audio.sweep(false);
  updateDataset();
}

function currentDeliveredStone() {
  const es = app.endState;
  return es ? es.stones.find((s) => s.id === app.activeStoneId) : null;
}

function deliverStone() {
  const es = app.endState;
  const team = es.nextTeam;
  const params = {
    angleDeg: clampAngle(app.params.angleDeg),
    power: clampPower(Math.max(app.params.power, SHOT.minPower)),
    curl: app.params.curl >= 0 ? 1 : -1,
  };
  app.params = params;
  const stone = makeDeliveredStone(es.nextStoneId, team, params, es.direction);
  es.nextStoneId += 1;
  es.lastDeliveredId = stone.id;
  es.throws[team] += 1;
  es.deliveredCount += 1;
  es.stones.push(stone);
  app.activeStoneId = stone.id;
  app.lastThrowerTeam = team;
  for (const t of app.trails) t.alpha = 0.45;
  app.trailLive = { team, points: [{ x: stone.x, y: stone.y }], alpha: 1 };
  app.trails.push(app.trailLive);
  if (app.trails.length > 6) app.trails.shift();
  app.trailAcc = 0;
  app.phase = 'SLIDE';
  app.slideTime = 0;
  app.sweepHeld = false;
  app.sweepAmt = 0;
  app.charging = false;
  app.chargeBy = null;
  app.preview = null;
  app.resolveTimer = 0;
  app.toast = null;
  app.acc = 0;
  const sign = directionSign(es.direction);
  app.camTargetY = clamp(stone.y + sign * 0.55, 3.2, 42.8);
  audio.release();
  updateDataset();
}

function enterResolve() {
  const es = app.endState;
  const active = currentDeliveredStone();
  let msg = null;
  let msgColor = '#ffd48a';
  if (active && !active.out && !hasCrossedFarHog(active.y, es.direction)) {
    active.out = true;
    msg = 'HOGGED — STONE REMOVED';
    msgColor = '#ffb07a';
    audio.hog();
  }
  const hadOut = es.stones.some((s) => s.out);
  if (!msg && hadOut) {
    msg = active && active.out ? 'STONE OUT OF PLAY' : 'STONE KNOCKED OUT';
    msgColor = '#ffd48a';
  }
  if (app.trailLive && active && !active.out) {
    const pts = app.trailLive.points;
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(active.x - last.x, active.y - last.y) > 0.02) pts.push({ x: active.x, y: active.y });
  }
  es.stones = es.stones.filter((s) => !s.out);
  app.phase = 'RESOLVE';
  app.resolveTimer = 0;
  app.resolveAdvanceRequested = false;
  app.sweepHeld = false;
  app.sweepAmt = 0;
  app.charging = false;
  app.camTargetY = houseCamY(es.direction);
  app.preview = null;
  audio.sweep(false);

  if (!msg && active) {
    const score = computeEndScore(es.stones, es.direction);
    if (score.shotStone && score.shotStone.id === active.id) {
      msg = `${active.team} SHOT STONE`;
      msgColor = TEAM_INFO[active.team].bright;
    }
  }
  if (msg) setToast(msg, msgColor, 1.35);
  updateDataset();
}

function resolveAdvance() {
  const es = app.endState;
  app.toast = null;
  if (es.deliveredCount >= 16) {
    app.summary = finishEnd(app.match, es);
    app.phase = 'END_SUMMARY';
    app.camTargetY = houseCamY(es.direction);
    app.ai = null;
    audio.score();
    updateDataset();
    return;
  }
  es.nextTeam = otherTeam(app.lastThrowerTeam);
  initThrow(false);
}

function nextEnd() {
  if (app.summary && app.summary.over) {
    app.phase = 'MATCH_OVER';
    audio.win();
    updateDataset();
    return;
  }
  beginEnd(false);
}

function rematch() {
  audio.click();
  const keep = app.matchCount || 0;
  app.matchCount = keep + 1;
  startMatch(app.mode);
}

// ---------------------------------------------------------------- particles

function spawnSparks(x, y, strength, count) {
  const n = Math.min(14, count + Math.floor(strength));
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + ((i * 37) % 10) * 0.1;
    const sp = 0.5 + Math.min(2.4, strength * 0.35) * (0.4 + ((i * 13) % 7) / 10);
    app.particles.push({
      x,
      y,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp,
      life: 0.45,
      maxLife: 0.45,
      size: 0.022 + ((i * 7) % 4) * 0.006,
      color: i % 2 === 0 ? '#ffffff' : '#bfe8ff',
    });
  }
}

function spawnSweepDust(x, y, sign) {
  for (let i = 0; i < 2; i++) {
    app.particles.push({
      x: x + (Math.random() - 0.5) * 0.5,
      y: y + sign * (0.1 + Math.random() * 0.3),
      vx: (Math.random() - 0.5) * 0.5,
      vy: sign * (0.4 + Math.random() * 0.6),
      life: 0.35,
      maxLife: 0.35,
      size: 0.02 + Math.random() * 0.02,
      color: '#ffffff',
    });
  }
}

// ---------------------------------------------------------------- simulation tick

function updateLive(dt) {
  const input = app.input || { keys: new Set(), mouseDown: false };
  app.time += dt;

  if (app.toast) {
    app.toast.ttl -= dt;
    if (app.toast.ttl <= 0) app.toast = null;
  }
  for (let i = app.particles.length - 1; i >= 0; i--) {
    const p = app.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.life <= 0) app.particles.splice(i, 1);
  }

  if (app.phase === 'TITLE') {
    app.camY = 4.95 + Math.sin(app.time * 0.35) * 0.22;
    return;
  }
  if (app.paused) return;

  if (app.phase === 'AIM') {
    updateAim(dt, input);
  } else if (app.phase === 'SLIDE') {
    updateSlide(dt, input);
  } else if (app.phase === 'RESOLVE') {
    app.resolveTimer += dt;
    if (app.resolveTimer > 1.35 || (app.resolveAdvanceRequested && app.resolveTimer > 0.22)) {
      resolveAdvance();
    }
  }

  // camera easing
  if (app.phase !== 'TITLE') {
    const diff = app.camTargetY - app.camY;
    if (Math.abs(diff) < 0.004) app.camY = app.camTargetY;
    else app.camY += diff * (1 - Math.exp(-dt * 5.5));
  }
}

function updateAim(dt, input) {
  const es = app.endState;
  const team = es.nextTeam;
  const keys = input.keys;

  if (team === app.cpuTeam) {
    const ai = app.ai;
    if (!ai) return;
    if (ai.stage === 'think') {
      ai.timer += dt;
      if (ai.timer >= ai.delay) {
        const plan = chooseAiShot(es, team, app.match.rng);
        app.params.angleDeg = plan.params.angleDeg;
        app.params.curl = plan.params.curl;
        app.params.power = 0;
        ai.plan = plan.params;
        ai.targetPower = plan.params.power;
        ai.stage = 'charge';
        ai.timer = 0;
        app.preview = predictShot(es, app.params);
      }
      return;
    }
    // charging animation
    app.params.power = Math.min(ai.targetPower, app.params.power + dt * 0.72);
    app.preview = predictShot(es, app.params);
    if (app.params.power >= ai.targetPower - 1e-6) {
      app.params.angleDeg = clampAngle(ai.plan.angleDeg);
      deliverStone();
    }
    return;
  }

  // human aim
  let changed = false;
  let steer = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) steer -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) steer += 1;
  if (steer !== 0) {
    app.params.angleDeg = clampAngle(app.params.angleDeg + steer * 2.0 * dt);
    changed = true;
  }
  if (keys.has('KeyQ')) {
    if (app.params.curl !== -1) {
      app.params.curl = -1;
      changed = true;
    }
  }
  if (keys.has('KeyE')) {
    if (app.params.curl !== 1) {
      app.params.curl = 1;
      changed = true;
    }
  }
  if (app.charging) {
    app.params.power = Math.min(1, app.params.power + SHOT.chargeRate * dt);
    changed = true;
  }
  if (changed) app.preview = predictShot(es, app.params);
}

function updateSlide(dt, input) {
  const es = app.endState;
  const keys = input.keys;
  const active = currentDeliveredStone();
  const canSweep = !!(active && !active.out && active.moving) && (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyS') || input.mouseDown);
  app.sweepHeld = canSweep;
  if (canSweep) {
    app.sweepAmt = Math.min(1, app.sweepAmt + dt * PHYS.sweepRamp);
    const sign = directionSign(es.direction);
    if (active) spawnSweepDust(active.x, active.y, sign);
  } else {
    app.sweepAmt = Math.max(0, app.sweepAmt - dt * PHYS.sweepRamp * 1.5);
  }
  audio.sweep(canSweep && app.sweepAmt > 0.05);

  const speedMul = app.fastForward ? 3 : 1;
  app.acc += dt * speedMul;
  const events = [];
  let steps = 0;
  while (app.acc >= stepSeconds && steps < 36) {
    stepWorld(es.stones, es.zones, stepSeconds, app.activeStoneId, app.sweepAmt, events, es.direction);
    app.slideTime += stepSeconds;
    app.acc -= stepSeconds;
    steps += 1;
    const st = currentDeliveredStone();
    if (st && !st.out) {
      app.trailAcc += stepSeconds;
      if (app.trailAcc >= 0.045 && app.trailLive) {
        app.trailAcc = 0;
        const pts = app.trailLive.points;
        const last = pts[pts.length - 1];
        if (!last || Math.hypot(st.x - last.x, st.y - last.y) > 0.04) pts.push({ x: st.x, y: st.y });
      }
    }
  }
  if (app.acc > 0.5) app.acc = 0;
  if (events.length > 0) {
    for (const e of events) {
      audio.collide(e.strength);
      spawnSparks(e.x, e.y, e.strength, 4);
    }
  }
  const st = currentDeliveredStone();
  if (st && !st.out) {
    const sign = directionSign(es.direction);
    app.camTargetY = clamp(st.y + sign * 0.55, 3.2, 42.8);
  }
  if (allStopped(es.stones)) {
    enterResolve();
  }
}

// ---------------------------------------------------------------- input events

function onKeyDown(e) {
  if (!app) return;
  const code = e.code;
  if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'ShiftLeft', 'ShiftRight'].includes(code)) {
    e.preventDefault();
  }
  if (e.repeat) {
    return;
  }
  audio.unlock();
  const input = app.input;
  input.keys.add(code);

  if (code === 'KeyM') {
    const muted = audio.toggleMute();
    if (app.phase !== 'TITLE' && !app.paused) setToast(muted ? 'SOUND OFF' : 'SOUND ON', '#9fd4ff', 0.9);
    return;
  }

  if (app.phase === 'TITLE') {
    if (code === 'Space' || code === 'Enter') {
      audio.click();
      startMatch('cpu');
    } else if (code === 'KeyH') {
      audio.click();
      startMatch('hotseat');
    }
    return;
  }

  // pause toggles
  if (code === 'Escape' || code === 'KeyP') {
    if (app.paused) {
      app.paused = false;
      input.keys.clear();
      input.mouseDown = false;
    } else if (app.phase === 'MATCH_OVER') {
      initTitle();
    } else if (app.phase === 'END_SUMMARY') {
      // no pause menu on the summary panel; ignore
    } else {
      app.paused = true;
      app.charging = false;
      app.chargeBy = null;
      input.mouseDown = false;
      audio.sweep(false);
    }
    return;
  }
  if (app.paused) return;

  if (code === 'KeyF') {
    app.fastForward = !app.fastForward;
    return;
  }

  if (app.phase === 'AIM') {
    const team = app.endState.nextTeam;
    if (team === app.cpuTeam) return;
    if (code === 'Space') {
      if (!app.charging) {
        app.charging = true;
        app.chargeBy = 'key';
        app.params.power = 0;
      }
    } else if (code === 'KeyQ') {
      app.params.curl = -1;
      app.preview = predictShot(app.endState, app.params);
    } else if (code === 'KeyE') {
      app.params.curl = 1;
      app.preview = predictShot(app.endState, app.params);
    }
    return;
  }

  if (app.phase === 'RESOLVE') {
    if (code === 'Space' || code === 'Enter') {
      if (app.resolveTimer > 0.1) app.resolveAdvanceRequested = true;
    }
    return;
  }

  if (app.phase === 'END_SUMMARY') {
    if (code === 'Space' || code === 'Enter') {
      audio.click();
      nextEnd();
    }
    return;
  }

  if (app.phase === 'MATCH_OVER') {
    if (code === 'Space' || code === 'Enter') {
      rematch();
    }
    return;
  }
}

function onKeyUp(e) {
  if (!app) return;
  const code = e.code;
  if (app.input) app.input.keys.delete(code);
  if (app.phase === 'AIM' && !app.paused && app.endState && app.endState.nextTeam !== app.cpuTeam) {
    if (code === 'Space' && app.charging && app.chargeBy === 'key') {
      deliverStone();
    }
  }
}

function onMouseMove(e) {
  if (!app || app.phase !== 'AIM' || app.paused || !app.endState) return;
  if (app.endState.nextTeam === app.cpuTeam) return;
  const pos = toLogical(e.clientX, e.clientY);
  app.input.mouseX = pos.x;
  app.input.mouseY = pos.y;
  if (app.charging) return; // freeze aim while charging with the mouse
  const rel = releasePoint(app.endState.direction);
  const sign = directionSign(app.endState.direction);
  const wx = 2.375 + (pos.x - VIEW.sheetCx) / VIEW.scale;
  const wy = app.camY + (pos.y - 360) / VIEW.scale;
  const forward = (wy - rel.y) * sign;
  if (forward > 0.08) {
    const deg = (Math.atan2(wx - rel.x, forward) * 180) / Math.PI;
    const next = clampAngle(deg);
    if (Math.abs(next - app.params.angleDeg) > 0.001) {
      app.params.angleDeg = next;
      app.preview = predictShot(app.endState, app.params);
    }
  }
}

function onMouseDown(e) {
  if (!app) return;
  audio.unlock();
  const pos = toLogical(e.clientX, e.clientY);
  if (app.phase === 'TITLE') {
    if (hitButton(BUTTONS.titleCpu, pos.x, pos.y)) {
      audio.click();
      startMatch('cpu');
    } else if (hitButton(BUTTONS.titleHotseat, pos.x, pos.y)) {
      audio.click();
      startMatch('hotseat');
    }
    return;
  }
  if (app.phase === 'MATCH_OVER') {
    if (hitButton(BUTTONS.overAgain, pos.x, pos.y)) rematch();
    else if (hitButton(BUTTONS.overTitle, pos.x, pos.y)) initTitle();
    return;
  }
  if (app.paused) {
    if (hitButton(BUTTONS.pauseResume, pos.x, pos.y)) {
      app.paused = false;
      clearInput();
    } else if (hitButton(BUTTONS.pauseRestart, pos.x, pos.y)) {
      app.paused = false;
      rematch();
    } else if (hitButton(BUTTONS.pauseTitle, pos.x, pos.y)) {
      app.paused = false;
      initTitle();
    }
    return;
  }
  if (app.phase === 'END_SUMMARY') {
    if (hitButton(BUTTONS.endNext, pos.x, pos.y) || true) {
      audio.click();
      nextEnd();
    }
    return;
  }
  if (e.button !== 0) return;
  app.input.mouseDown = true;
  app.input.mouseX = pos.x;
  app.input.mouseY = pos.y;
  if (app.phase === 'AIM') {
    if (app.endState.nextTeam === app.cpuTeam) return;
    // Clicking also aims at the cursor first, then starts charging weight.
    const rel = releasePoint(app.endState.direction);
    const sign = directionSign(app.endState.direction);
    const wx = 2.375 + (pos.x - VIEW.sheetCx) / VIEW.scale;
    const wy = app.camY + (pos.y - 360) / VIEW.scale;
    const forward = (wy - rel.y) * sign;
    if (forward > 0.08) {
      app.params.angleDeg = clampAngle((Math.atan2(wx - rel.x, forward) * 180) / Math.PI);
    }
    app.charging = true;
    app.chargeBy = 'mouse';
    app.params.power = 0;
    app.preview = predictShot(app.endState, app.params);
  }
  // in SLIDE holding the mouse sweeps the stone (handled in updateSlide via input.mouseDown)
}

function onMouseUp(e) {
  if (!app) return;
  if (e.button !== 0 && e.type !== 'mouseleave') return;
  app.input.mouseDown = false;
  if (app.phase === 'AIM' && !app.paused && app.charging && app.chargeBy === 'mouse' && app.endState && app.endState.nextTeam !== app.cpuTeam) {
    deliverStone();
  }
}

window.addEventListener('keydown', onKeyDown);
window.addEventListener('keyup', onKeyUp);
window.addEventListener('mousemove', onMouseMove);
window.addEventListener('mousedown', onMouseDown);
window.addEventListener('mouseup', onMouseUp);
window.addEventListener('blur', () => {
  if (!app) return;
  app.input.keys.clear();
  app.input.mouseDown = false;
  if (app.phase === 'AIM') {
    app.charging = false;
    app.chargeBy = null;
    audio.sweep(false);
  }
});

// ---------------------------------------------------------------- boot

window.addEventListener('error', (e) => {
  document.documentElement.dataset.error = String(e.message || e.error || 'error');
});
window.addEventListener('unhandledrejection', (e) => {
  document.documentElement.dataset.error = String(e.reason || 'rejection');
});

resizeCanvas();
window.addEventListener('resize', () => {
  resizeCanvas();
  if (app && !live) drawFrame(app);
});

if (shotName && SHOT_NAMES.includes(shotName)) {
  // Stable, deterministic capture scene: one synchronous render, no rAF dependency.
  const scene = makeShotScene(shotName, seedBase);
  scene.paused = false;
  scene.input = { keys: new Set(), mouseDown: false };
  app = scene;
  live = false;
  document.documentElement.dataset.phase = scene.phase;
  resizeCanvas();
  drawFrame(scene);
  window.__view = scene;
  window.__shotReady = true;
  document.documentElement.dataset.shot = 'ready';
  document.documentElement.dataset.status = 'ready';
  window.addEventListener('load', () => {
    resizeCanvas();
    drawFrame(scene);
  });
} else {
  initTitle();
  updateDataset();
  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (live && app) {
      updateLive(dt);
      drawFrame(app);
    }
    requestAnimationFrame(loop);
  };
  drawFrame(app);
  requestAnimationFrame(loop);
}

// Small debug surface for automated checks (harmless in normal play).
window.__glidehouse = {
  get app() {
    return app;
  },
  startMatch,
  initTitle,
};
