// render.js - world renderer: arena, ice sheet, houses, grip bands, brush trails, stones, aim preview and sweep effects.

import { SHEET, LINES, VIEW, RINGS, TEAM_INFO } from './config.js';
import { createRng } from './rng.js';
import { computeEndScore, directionSign, hasCrossedFarHog } from './rules.js';
import { releasePoint } from './shot.js';
import { fillRound, clamp, hexToRgba, hash1 } from './paint.js';

const W = SHEET.width;
const CX = W / 2;
const R = SHEET.stoneR;
const S = VIEW.scale;
const PX = 1 / S; // one screen pixel in metres

export function worldToScreen(wx, wy, camY) {
  return {
    x: VIEW.sheetCx + (wx - CX) * S,
    y: 360 + (wy - camY) * S,
  };
}

export function screenToWorld(mx, my, camY) {
  return {
    x: CX + (mx - VIEW.sheetCx) / S,
    y: camY + (my - 360) / S,
  };
}

// Deterministic ice character: fine scratches and pebble speckles, generated once.
const scratchRng = createRng(90210);
const SCRATCHES = Array.from({ length: 170 }, () => {
  const vertical = scratchRng() < 0.72;
  return {
    x: scratchRng.range(-0.1, W + 0.1),
    y: scratchRng.range(0, SHEET.length),
    len: scratchRng.range(0.3, 2.2),
    ang: vertical ? scratchRng.range(-0.06, 0.06) : scratchRng.range(-0.35, 0.35) + Math.PI / 2,
    alpha: scratchRng.range(0.05, 0.16),
    width: scratchRng.range(0.6, 1.4),
  };
});
const PEBBLES = Array.from({ length: 260 }, () => ({
  x: scratchRng.range(0, W),
  y: scratchRng.range(0, SHEET.length),
  r: scratchRng.range(0.4, 1.3),
  alpha: scratchRng.range(0.08, 0.28),
}));

function visibleY(y, camY, margin = 1) {
  return Math.abs(y - camY) <= 360 / S + margin;
}

// Arena floor outside the sheet.
function drawArena(ctx, camY) {
  const g = ctx.createLinearGradient(0, 0, 0, 720);
  g.addColorStop(0, '#07101e');
  g.addColorStop(0.5, '#0b1a31');
  g.addColorStop(1, '#07101e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.logicalW, VIEW.logicalH);

  // soft arena light pools
  const rg = ctx.createRadialGradient(VIEW.sheetCx, 360, 80, VIEW.sheetCx, 360, 620);
  rg.addColorStop(0, 'rgba(66, 132, 210, 0.20)');
  rg.addColorStop(1, 'rgba(6, 12, 24, 0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, VIEW.logicalW, VIEW.logicalH);

  // dotted arena floor pattern that drifts with the camera
  ctx.save();
  ctx.fillStyle = 'rgba(110, 160, 220, 0.10)';
  const spacing = 46;
  const drift = (camY * S) % spacing;
  for (let y = -spacing + drift; y < 720 + spacing; y += spacing) {
    for (let x = 410; x < 880; x += spacing) {
      const far = Math.abs(x - VIEW.sheetCx) > 240;
      if (far) ctx.fillRect(x, y, 2, 2);
    }
  }
  ctx.restore();
}

function drawBoards(ctx, camY) {
  const boardW = 0.17;
  const top = Math.max(-3, camY - 4.8);
  const bottom = Math.min(SHEET.length + 3, camY + 4.8);
  const grad = ctx.createLinearGradient(-boardW, 0, 0, 0);
  grad.addColorStop(0, '#081c36');
  grad.addColorStop(0.55, '#123a68');
  grad.addColorStop(1, '#2b6cb0');
  // left board
  ctx.fillStyle = grad;
  ctx.fillRect(-boardW, top, boardW, bottom - top);
  // right board (mirrored gradient)
  const gradR = ctx.createLinearGradient(W + boardW, 0, W, 0);
  gradR.addColorStop(0, '#081c36');
  gradR.addColorStop(0.55, '#123a68');
  gradR.addColorStop(1, '#2b6cb0');
  ctx.fillStyle = gradR;
  ctx.fillRect(W, top, boardW, bottom - top);

  // board trims + sponsor dashes
  ctx.lineWidth = 2 * PX;
  ctx.strokeStyle = 'rgba(150, 210, 255, 0.55)';
  for (const side of [-1, 1]) {
    const x = side < 0 ? 0 : W;
    const xo = side < 0 ? -boardW : W + boardW;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
    ctx.moveTo(xo, top);
    ctx.lineTo(xo, bottom);
    ctx.stroke();
  }
  ctx.lineWidth = 5 * PX;
  for (let y = Math.ceil(top / 2.3) * 2.3; y < bottom; y += 2.3) {
    ctx.strokeStyle = y % 4.6 < 2.3 ? 'rgba(255, 198, 92, 0.5)' : 'rgba(120, 190, 255, 0.35)';
    ctx.beginPath();
    ctx.moveTo(-boardW - 0.05, y);
    ctx.lineTo(-0.06, y);
    ctx.moveTo(W + 0.06, y);
    ctx.lineTo(W + boardW + 0.05, y);
    ctx.stroke();
  }
  // shadow cast onto the ice near each board
  const shL = ctx.createLinearGradient(0, 0, 0.14, 0);
  shL.addColorStop(0, 'rgba(8, 28, 58, 0.26)');
  shL.addColorStop(1, 'rgba(8, 28, 58, 0)');
  ctx.fillStyle = shL;
  ctx.fillRect(0, top, 0.14, bottom - top);
  const shR = ctx.createLinearGradient(W, 0, W - 0.14, 0);
  shR.addColorStop(0, 'rgba(8, 28, 58, 0.26)');
  shR.addColorStop(1, 'rgba(8, 28, 58, 0)');
  ctx.fillStyle = shR;
  ctx.fillRect(W - 0.14, top, 0.14, bottom - top);
}

function drawIce(ctx, camY) {
  const half = 360 / S + 0.4;
  const g = ctx.createLinearGradient(0, camY - half, 0, camY + half);
  g.addColorStop(0, '#f3faff');
  g.addColorStop(0.45, '#dcecf9');
  g.addColorStop(1, '#eef7ff');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, SHEET.length);

  // soft diagonal sheen bands
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, SHEET.length);
  ctx.clip();
  const band = ctx.createLinearGradient(0, camY - 3.5, W, camY + 3.5);
  band.addColorStop(0, 'rgba(255,255,255,0)');
  band.addColorStop(0.42, 'rgba(255,255,255,0.26)');
  band.addColorStop(0.52, 'rgba(255,255,255,0.05)');
  band.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = band;
  ctx.fillRect(0, 0, W, SHEET.length);
  ctx.restore();

  // pebble speckles
  for (const p of PEBBLES) {
    if (!visibleY(p.y, camY, 0.3)) continue;
    ctx.fillStyle = `rgba(255,255,255,${p.alpha})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * PX, 0, Math.PI * 2);
    ctx.fill();
  }
  // fine ice scratches
  for (const s of SCRATCHES) {
    if (!visibleY(s.y, camY, s.len + 0.3)) continue;
    ctx.strokeStyle = `rgba(128, 170, 208, ${s.alpha})`;
    ctx.lineWidth = s.width * PX;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x + Math.sin(s.ang) * s.len, s.y + Math.cos(s.ang) * s.len);
    ctx.stroke();
  }

  // faint sheet wordmark along the centre line
  drawIceWordmark(ctx, camY);
}

function drawIceWordmark(ctx, camY) {
  const draw = (str, y, sizeM, alpha, weight = '800') => {
    if (!visibleY(y, camY, 1.6)) return;
    ctx.save();
    ctx.translate(CX, y);
    ctx.rotate(-Math.PI / 2);
    ctx.font = `${weight} ${sizeM}px system-ui, "Segoe UI", Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = `rgba(70, 122, 176, ${alpha})`;
    ctx.fillText(str, 0, 0);
    ctx.restore();
  };
  draw('GLIDEHOUSE', 25.2, 0.52, 0.17);
  draw('THE GRIP SHIFT', 21.8, 0.16, 0.22, '700');
  draw('· · ·', 19.4, 0.2, 0.2);
}

function drawHouse(ctx, teeY) {
  for (const ring of RINGS) {
    ctx.beginPath();
    ctx.arc(CX, teeY, ring.r, 0, Math.PI * 2);
    ctx.fillStyle = ring.fill;
    ctx.fill();
    ctx.lineWidth = (ring.r === 1.83 ? 3 : 2) * PX;
    ctx.strokeStyle = ring.stroke;
    ctx.stroke();
  }
  // subtle concentric sheen on the outer blue ring
  ctx.save();
  ctx.beginPath();
  ctx.arc(CX, teeY, 1.83, 0, Math.PI * 2);
  ctx.clip();
  const g = ctx.createLinearGradient(CX - 1.8, teeY - 1.8, CX + 1.8, teeY + 1.8);
  g.addColorStop(0, 'rgba(255,255,255,0.22)');
  g.addColorStop(0.5, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(0,20,60,0.14)');
  ctx.fillStyle = g;
  ctx.fillRect(CX - 1.9, teeY - 1.9, 3.8, 3.8);
  ctx.restore();
}

function drawSheetMarkings(ctx, camY) {
  // centre line
  ctx.strokeStyle = 'rgba(54, 106, 158, 0.38)';
  ctx.lineWidth = 2.4 * PX;
  ctx.beginPath();
  ctx.moveTo(CX, 0);
  ctx.lineTo(CX, SHEET.length);
  ctx.stroke();

  // back lines
  ctx.strokeStyle = 'rgba(34, 72, 114, 0.6)';
  ctx.lineWidth = 2.6 * PX;
  for (const y of [LINES.topBack, LINES.bottomBack]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  // tee lines
  ctx.strokeStyle = 'rgba(48, 90, 134, 0.55)';
  ctx.lineWidth = 2.2 * PX;
  for (const y of [LINES.topTee, LINES.bottomTee]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  // hog lines (red)
  for (const y of [LINES.topHog, LINES.bottomHog]) {
    if (!visibleY(y, camY, 0.4)) continue;
    ctx.strokeStyle = 'rgba(180, 40, 40, 0.35)';
    ctx.lineWidth = 9 * PX;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
    ctx.strokeStyle = '#cf3a34';
    ctx.lineWidth = 4.2 * PX;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  // hacks at both delivery ends
  for (const [hy, sign] of [[SHEET.length - 0.45, -1], [0.45, 1]]) {
    if (!visibleY(hy, camY, 0.5)) continue;
    for (const off of [-0.2, 0.2]) {
      fillRound(ctx, CX + off - 0.075, hy - 0.07, 0.15, 0.14, 0.03, '#1d3f68', '#4d7fb5', 1.5 * PX);
    }
  }
}

function drawGripZones(ctx, zones, camY) {
  if (!zones) return;
  for (const z of zones) {
    if (z.y1 < camY - 4.6 || z.y0 > camY + 4.6) continue;
    const h = z.y1 - z.y0;
    // tinted band
    ctx.fillStyle = 'rgba(255, 196, 80, 0.20)';
    ctx.fillRect(0, z.y0, W, h);
    // diagonal hatching
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, z.y0, W, h);
    ctx.clip();
    ctx.strokeStyle = 'rgba(206, 140, 24, 0.34)';
    ctx.lineWidth = 2.4 * PX;
    for (let x = -h - 0.4; x < W + 0.4; x += 0.24) {
      ctx.beginPath();
      ctx.moveTo(x, z.y0);
      ctx.lineTo(x + h, z.y1);
      ctx.stroke();
    }
    // small dotted grain texture
    ctx.fillStyle = 'rgba(255, 244, 214, 0.35)';
    for (let i = 0; i < 46; i++) {
      const px = hash1(i * 17.3 + z.y0 * 3.1) * W;
      const py = z.y0 + hash1(i * 7.9 + z.y0) * h;
      ctx.beginPath();
      ctx.arc(px, py, 1.3 * PX, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // dashed edges
    ctx.save();
    ctx.strokeStyle = 'rgba(190, 124, 14, 0.85)';
    ctx.lineWidth = 2.6 * PX;
    ctx.setLineDash([0.2, 0.12]);
    for (const y of [z.y0, z.y1]) {
      ctx.beginPath();
      ctx.moveTo(-0.06, y);
      ctx.lineTo(W + 0.06, y);
      ctx.stroke();
    }
    ctx.restore();

    // label pill
    const mid = (z.y0 + z.y1) / 2;
    const label = `${z.slot} · GRIP ×2.0`;
    const pillW = 2.5;
    const pillH = 0.38;
    if (mid > camY - 4.4 && mid < camY + 4.4) {
      fillRound(ctx, CX - pillW / 2, mid - pillH / 2, pillW, pillH, pillH / 2, 'rgba(255, 247, 228, 0.94)', '#c98a1c', 2.4 * PX);
      ctx.save();
      ctx.fillStyle = '#7a4c00';
      ctx.font = '800 0.163px system-ui, "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, CX, mid + 0.005);
      ctx.restore();
      // small down/up grip ticks on the pill sides
      ctx.fillStyle = '#c98a1c';
      for (const side of [-1, 1]) {
        const px = CX + side * (pillW / 2 + 0.16);
        ctx.beginPath();
        ctx.moveTo(px, mid - 0.07);
        ctx.lineTo(px + side * 0.08, mid);
        ctx.lineTo(px, mid + 0.07);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
}

// Brush trail: glowing sweep streak with fine perpendicular bristle ticks.
function drawTrail(ctx, trail) {
  const pts = trail.points;
  if (!pts || pts.length < 2) return;
  const alpha = trail.alpha ?? 1;
  const team = TEAM_INFO[trail.team] || TEAM_INFO.RED;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // soft glow
  ctx.strokeStyle = `rgba(255, 255, 255, ${0.24 * alpha})`;
  ctx.lineWidth = 0.46;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
  // team tinted core
  ctx.strokeStyle = hexToRgba(team.bright, 0.30 * alpha);
  ctx.lineWidth = 0.22;
  ctx.stroke();
  ctx.strokeStyle = `rgba(255, 255, 255, ${0.55 * alpha})`;
  ctx.lineWidth = 0.055;
  ctx.stroke();

  // bristle ticks perpendicular to the path
  let acc = 0;
  let tick = 0;
  const spacing = 0.27;
  ctx.lineCap = 'round';
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const seg = Math.hypot(dx, dy);
    if (seg < 1e-5) continue;
    let walked = 0;
    while (acc + (seg - walked) >= spacing) {
      walked += spacing - acc;
      acc = 0;
      const u = walked / seg;
      const px = a.x + dx * u;
      const py = a.y + dy * u;
      const nx = -dy / seg;
      const ny = dx / seg;
      const side = tick % 2 === 0 ? 1 : -1;
      const len = 0.09 + 0.08 * hash1(tick * 3.7 + 1);
      const skew = (hash1(tick * 9.1 + 2) - 0.5) * 0.2;
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.5 + 0.25 * hash1(tick)) * alpha})`;
      ctx.lineWidth = 0.03;
      ctx.beginPath();
      ctx.moveTo(px - nx * len * 0.25 * side, py - ny * len * 0.25 * side);
      ctx.lineTo(px + nx * len * side + (dx / seg) * skew, py + ny * len * side + (dy / seg) * skew);
      ctx.stroke();
      tick++;
    }
    acc += seg - walked;
  }
  ctx.restore();
}

function tracePreviewSegments(ctx, points, colorFn, lineWidth) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.setLineDash([0.15, 0.115]);
  ctx.lineWidth = lineWidth;
  let bucket = null;
  let lastStyle = '';
  ctx.beginPath();
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const style = colorFn(i, points.length);
    if (style !== lastStyle) {
      if (lastStyle) ctx.stroke();
      ctx.beginPath();
      ctx.strokeStyle = style;
      lastStyle = style;
    }
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  if (lastStyle) ctx.stroke();
  ctx.restore();
}

function drawPreview(ctx, view) {
  const { phase, preview, endState, params, activeStoneId } = view;
  if (phase !== 'AIM' || !preview || !preview.points || preview.points.length < 2) return;
  const team = TEAM_INFO[endState.nextTeam];
  const dir = endState.direction;
  const rel = releasePoint(dir);

  tracePreviewSegments(
    ctx,
    preview.points,
    (i, n) => {
      const a = preview.points[i - 1];
      const b = preview.points[i];
      const midY = (a.y + b.y) / 2;
      const t = i / n;
      if (hasCrossedFarHog(midY, dir)) {
        const alpha = Math.max(0.12, 0.8 - 0.62 * t);
        return hexToRgba(team.main, alpha);
      }
      const beyond = Math.max(0, Math.min(1, t));
      const alpha = 0.62 + 0.22 * (1 - beyond);
      return hexToRgba(team.dark, alpha);
    },
    3.4 * PX,
  );

  const last = preview.points[preview.points.length - 1];
  // predicted stop / impact marker
  ctx.save();
  const pulse = 1 + 0.06 * Math.sin((view.time || 0) * 4);
  ctx.strokeStyle = '#ff9d2e';
  ctx.lineWidth = 2.8 * PX;
  ctx.setLineDash([0.1, 0.08]);
  ctx.beginPath();
  ctx.arc(last.x, last.y, 0.24 * pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255, 157, 46, 0.9)';
  ctx.beginPath();
  ctx.arc(last.x, last.y, 0.055, 0, Math.PI * 2);
  ctx.fill();
  if (preview.hit) {
    ctx.strokeStyle = '#e03327';
    ctx.lineWidth = 3 * PX;
    for (const d of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(preview.hit.x - 0.14, preview.hit.y - 0.14 * d);
      ctx.lineTo(preview.hit.x + 0.14, preview.hit.y + 0.14 * d);
      ctx.stroke();
    }
  }
  ctx.restore();

  // short aim arrow at the release stone + power ring
  const ang = (params.angleDeg * Math.PI) / 180;
  const sign = directionSign(dir);
  const dx = Math.sin(ang);
  const dy = sign * Math.cos(ang);
  ctx.save();
  ctx.strokeStyle = hexToRgba(team.dark, 0.85);
  ctx.lineWidth = 3 * PX;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(rel.x + dx * 0.2, rel.y + dy * 0.2);
  ctx.lineTo(rel.x + dx * 1.05, rel.y + dy * 1.05);
  ctx.stroke();
  // arrow head
  const hx = rel.x + dx * 1.05;
  const hy = rel.y + dy * 1.05;
  const nx = Math.cos(ang);
  const ny = -sign * Math.sin(ang);
  ctx.fillStyle = hexToRgba(team.dark, 0.9);
  ctx.beginPath();
  ctx.moveTo(hx + dx * 0.14, hy + dy * 0.14);
  ctx.lineTo(hx - dx * 0.06 + nx * 0.09, hy - dy * 0.06 + ny * 0.09);
  ctx.lineTo(hx - dx * 0.06 - nx * 0.09, hy - dy * 0.06 - ny * 0.09);
  ctx.closePath();
  ctx.fill();

  // power ring around the release stone
  const pr = 0.36;
  ctx.lineWidth = 0.065;
  ctx.strokeStyle = 'rgba(16, 48, 88, 0.22)';
  ctx.beginPath();
  ctx.arc(rel.x, rel.y, pr, 0, Math.PI * 2);
  ctx.stroke();
  const power = clamp(params.power || 0, 0, 1);
  if (power > 0.004) {
    ctx.strokeStyle = power > 0.75 ? '#ff8a3c' : team.bright;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(rel.x, rel.y, pr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * power);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawStoneAt(ctx, x, y, teamKey, opts = {}) {
  const team = TEAM_INFO[teamKey];
  const { sliding = false, shot = false, sweeping = false, lift = 1 } = opts;
  const r = R * lift;
  ctx.save();
  // drop shadow (sun from top-left)
  ctx.fillStyle = 'rgba(6, 20, 42, 0.32)';
  ctx.beginPath();
  ctx.ellipse(x + 0.05, y + 0.065, r * 1.05, r * 0.94, 0, 0, Math.PI * 2);
  ctx.fill();

  if (sliding || sweeping) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 2.5 * PX;
    ctx.beginPath();
    ctx.arc(x, y, r + 0.085, 0, Math.PI * 2);
    ctx.stroke();
  }

  // granite body
  const g = ctx.createRadialGradient(x - 0.055, y - 0.06, 0.012, x, y, r * 1.08);
  g.addColorStop(0, team.shine);
  g.addColorStop(0.32, team.bright);
  g.addColorStop(0.72, team.main);
  g.addColorStop(1, team.dark);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 0.022;
  ctx.strokeStyle = team.dark;
  ctx.stroke();

  // running band ring
  ctx.beginPath();
  ctx.arc(x, y, r * 0.86, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 0.016;
  ctx.stroke();

  // inner recessed ring
  ctx.beginPath();
  ctx.arc(x, y, r * 0.58, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.10)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.lineWidth = 0.014;
  ctx.stroke();

  // handle cap
  ctx.beginPath();
  ctx.arc(x, y, r * 0.36, 0, Math.PI * 2);
  ctx.fillStyle = team.dark;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.24, 0, Math.PI * 2);
  ctx.fillStyle = team.bright;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x - r * 0.1, y - r * 0.1, r * 0.09, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.fill();

  // glossy highlight arc
  ctx.beginPath();
  ctx.arc(x, y, r * 0.72, -2.65, -1.25);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 0.024;
  ctx.lineCap = 'round';
  ctx.stroke();

  // shot stone marker: gold ring + diamond pointer
  if (shot) {
    ctx.strokeStyle = '#ffb62e';
    ctx.lineWidth = 0.03;
    ctx.beginPath();
    ctx.arc(x, y, r + 0.075, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffb62e';
    ctx.beginPath();
    ctx.moveTo(x, y - r - 0.165);
    ctx.lineTo(x + 0.065, y - r - 0.1);
    ctx.lineTo(x, y - r - 0.035);
    ctx.lineTo(x - 0.065, y - r - 0.1);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawStones(ctx, view, camY) {
  const { endState, phase, activeStoneId } = view;
  if (!endState) return;
  const score = computeEndScore(endState.stones, endState.direction);
  const shotId = score.shotStone ? score.shotStone.id : null;
  // the waiting delivery stone sits at the hack during AIM (it enters stones only on release)
  if (phase === 'AIM') {
    const rel = releasePoint(endState.direction);
    if (visibleY(rel.y, camY, 0.5)) {
      drawStoneAt(ctx, rel.x, rel.y, endState.nextTeam, { sliding: false, shot: false, sweeping: false });
    }
  }
  const stones = endState.stones
    .filter((s) => !s.out && visibleY(s.y, camY, 0.5) && s.hidden !== true)
    .slice()
    .sort((a, b) => a.y - b.y);
  for (const s of stones) {
    const sliding = phase === 'SLIDE' && s.id === activeStoneId && s.moving;
    drawStoneAt(ctx, s.x, s.y, s.team, {
      sliding,
      shot: s.id === shotId && s.id !== activeStoneId,
      sweeping: sliding && view.sweepAmt > 0.08,
    });
  }
}

// Small broom glyph used for sweepers; local +y points at the stone.
function drawBrush(ctx, bx, by, angle, team, scale = 1) {
  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  // handle
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#6f5126';
  ctx.lineWidth = 0.075;
  ctx.beginPath();
  ctx.moveTo(0, -0.05);
  ctx.lineTo(0, -0.62);
  ctx.stroke();
  ctx.strokeStyle = '#ecd096';
  ctx.lineWidth = 0.045;
  ctx.beginPath();
  ctx.moveTo(0, -0.07);
  ctx.lineTo(0, -0.6);
  ctx.stroke();
  // team grip band
  ctx.strokeStyle = team.main;
  ctx.lineWidth = 0.062;
  ctx.beginPath();
  ctx.moveTo(0, -0.46);
  ctx.lineTo(0, -0.56);
  ctx.stroke();

  // head bar
  fillRound(ctx, -0.16, -0.075, 0.32, 0.075, 0.03, team.main, team.dark, 0.012);

  // bristle fan
  for (let i = 0; i < 9; i++) {
    const u = i / 8 - 0.5;
    ctx.strokeStyle = i % 2 === 0 ? '#fff2cf' : team.shine;
    ctx.lineWidth = 0.028;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(u * 0.27, 0.0);
    ctx.lineTo(u * 0.4, 0.2 + 0.03 * Math.cos(u * 3.1));
    ctx.stroke();
  }
  ctx.restore();
}

function drawSweepFx(ctx, view, camY) {
  const { sweepAmt, phase, activeStoneId, endState, time } = view;
  if (phase !== 'SLIDE' || !endState || !activeStoneId || sweepAmt <= 0.03) return;
  const s = endState.stones.find((st) => st.id === activeStoneId);
  if (!s || s.out || !s.moving) return;
  const sign = directionSign(endState.direction);
  const team = TEAM_INFO[s.team];
  const strength = clamp(sweepAmt, 0, 1);
  const jitter = Math.sin(time * 26) * 0.03 * strength;

  // brooms behind the stone, angled in toward it
  const base = sign < 0 ? Math.PI : 0;
  const b1 = { x: s.x - 0.40, y: s.y - sign * 0.32 + jitter };
  const b2 = { x: s.x + 0.42, y: s.y - sign * 0.54 - jitter };
  drawBrush(ctx, b1.x, b1.y, base + 0.26, team, 1.22);
  drawBrush(ctx, b2.x, b2.y, base - 0.24, team, 1.22);

  // motion arcs on the ice in front of each broom
  ctx.save();
  ctx.strokeStyle = `rgba(255, 255, 255, ${0.68 * strength})`;
  ctx.lineWidth = 0.034;
  ctx.lineCap = 'round';
  for (const b of [b1, b2]) {
    for (let k = 0; k < 2; k++) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, 0.25 + k * 0.075, sign < 0 ? Math.PI * 0.15 : -Math.PI * 0.85, sign < 0 ? Math.PI * 0.85 : -Math.PI * 0.15);
      ctx.stroke();
    }
  }
  ctx.restore();

  // swept channel glow just ahead of the stone
  ctx.save();
  const ch = ctx.createRadialGradient(s.x, s.y + sign * 0.45, 0.05, s.x, s.y + sign * 0.45, 0.9);
  ch.addColorStop(0, `rgba(255, 255, 255, ${0.34 * strength})`);
  ch.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = ch;
  ctx.beginPath();
  ctx.ellipse(s.x, s.y + sign * 0.45, 0.72, 0.95, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // ice shavings / spray around the running band
  ctx.save();
  for (let i = 0; i < 30; i++) {
    const phaseU = (i * 0.137 + time * 1.7) % 1;
    const side = i % 2 === 0 ? -1 : 1;
    const spread = 0.16 + 0.44 * hash1(i * 5.1 + 0.3);
    const px = s.x + side * spread * (0.35 + 0.65 * hash1(i * 3.3));
    const py = s.y + sign * (0.06 + phaseU * 0.78) + (hash1(i * 8.7) - 0.5) * 0.14;
    ctx.fillStyle = `rgba(255, 255, 255, ${(1 - phaseU) * 0.92 * strength})`;
    ctx.beginPath();
    ctx.arc(px, py, 0.016 + 0.026 * hash1(i * 2.2), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawParticles(ctx, view) {
  const parts = view.particles;
  if (!parts || parts.length === 0) return;
  for (const p of parts) {
    const a = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = hexToRgba(p.color || '#ffffff', a * 0.85);
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function renderWorld(ctx, view) {
  const camY = view.camY ?? 23;
  const time = view.time || 0;
  const endState = view.endState;
  const dir = endState ? endState.direction : 'up';

  drawArena(ctx, camY);

  // soft shadow under the sheet
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#0a1b33';
  const topScreen = worldToScreen(0, 0, camY).y;
  const botScreen = worldToScreen(0, SHEET.length, camY).y;
  const ys = Math.max(topScreen, 0);
  const ye = Math.min(botScreen, 720);
  if (ye > ys) ctx.fillRect(VIEW.sheetCx - (W / 2) * S, ys, W * S, ye - ys);
  ctx.restore();

  ctx.save();
  ctx.translate(VIEW.sheetCx, 360);
  ctx.scale(S, S);
  ctx.translate(-CX, -camY);

  // clipped ice sheet content
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, SHEET.length);
  ctx.clip();
  drawIce(ctx, camY);

  // grip zones under the house/lines? draw rings first, then bands, then lines so lines stay visible
  for (const tee of [LINES.topTee, LINES.bottomTee]) {
    if (visibleY(tee, camY, 2.4)) drawHouse(ctx, tee);
  }
  drawGripZones(ctx, endState ? endState.zones : null, camY);
  drawSheetMarkings(ctx, camY);

  // brush trails (older ones dimmer)
  const trails = view.trails || [];
  for (const t of trails) drawTrail(ctx, t);
  ctx.restore();

  // boards are outside the clip so they sit on top of the sheet edge
  drawBoards(ctx, camY);

  ctx.save();
  ctx.beginPath();
  ctx.rect(-0.02, 0, W + 0.04, SHEET.length);
  ctx.clip();
  drawPreview(ctx, view);
  drawParticles(ctx, view);
  drawStones(ctx, view, camY);
  drawSweepFx(ctx, view, camY);
  ctx.restore();

  ctx.restore();

  // subtle vignette at screen edges for depth (kept away from the sheet centre)
  const vg = ctx.createRadialGradient(640, 360, 330, 640, 360, 700);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(2, 6, 14, 0.42)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, VIEW.logicalW, VIEW.logicalH);
}
