// hud.js - screen-space HUD: top score bar, side panels (scoreboard, grip shift, lane map, controls), meters and overlays.

import { VIEW, TEAM_INFO, COLORS, TOTAL_ENDS } from './config.js';
import { fillRound, roundRectPath, text, spacedText, keycap, measure, clamp, hexToRgba, setFont } from './paint.js';
import { summarySubline } from './rules.js';

export const BUTTONS = {
  titleCpu: { x: 386, y: 388, w: 236, h: 56 },
  titleHotseat: { x: 642, y: 388, w: 252, h: 56 },
  endNext: { x: 516, y: 492, w: 248, h: 50 },
  overAgain: { x: 428, y: 528, w: 214, h: 50 },
  overTitle: { x: 660, y: 528, w: 176, h: 50 },
  pauseResume: { x: 490, y: 320, w: 300, h: 44 },
  pauseRestart: { x: 490, y: 374, w: 300, h: 44 },
  pauseTitle: { x: 490, y: 428, w: 300, h: 44 },
};

export function hitButton(rect, mx, my) {
  return mx >= rect.x && mx <= rect.x + rect.w && my >= rect.y && my <= rect.y + rect.h;
}

function card(ctx, x, y, w, h, title, accent = COLORS.gold) {
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;
  fillRound(ctx, x, y, w, h, 14, 'rgba(9, 20, 38, 0.9)', 'rgba(126, 186, 255, 0.20)', 1.2);
  ctx.restore();
  // subtle inner highlight along the top edge
  ctx.save();
  roundRectPath(ctx, x + 1, y + 1, w - 2, h - 2, 13);
  const g = ctx.createLinearGradient(0, y, 0, y + 44);
  g.addColorStop(0, 'rgba(140, 195, 255, 0.10)');
  g.addColorStop(1, 'rgba(140, 195, 255, 0)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
  // accent tick + title
  fillRound(ctx, x + 18, y + 16, 4, 13, 2, accent);
  spacedText(ctx, title, x + 30, y + 28, 1.3, { size: 11, weight: '800', color: '#9fb8d8' });
}

function teamDot(ctx, x, y, team, r = 5) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = TEAM_INFO[team].main;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = TEAM_INFO[team].shine;
  ctx.stroke();
  ctx.restore();
}

function drawHammerGlyph(ctx, x, y, color, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-Math.PI / 4);
  ctx.scale(scale, scale);
  fillRound(ctx, -2, -9, 4, 18, 2, color);
  fillRound(ctx, -8, -11, 16, 7, 2.5, color);
  ctx.restore();
}

function drawTopBar(ctx, view) {
  const { match, endState, phase, time } = view;
  const W = VIEW.logicalW;
  const H = VIEW.topBar;
  ctx.save();
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(9, 20, 38, 0.97)');
  g.addColorStop(1, 'rgba(7, 16, 31, 0.93)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const line = ctx.createLinearGradient(0, 0, W, 0);
  line.addColorStop(0, 'rgba(255,198,92,0.0)');
  line.addColorStop(0.25, 'rgba(255,198,92,0.55)');
  line.addColorStop(0.5, 'rgba(120,190,255,0.45)');
  line.addColorStop(0.75, 'rgba(255,198,92,0.55)');
  line.addColorStop(1, 'rgba(255,198,92,0.0)');
  ctx.fillStyle = line;
  ctx.fillRect(0, H - 1.5, W, 1.5);
  ctx.restore();

  // Brand
  spacedText(ctx, 'GLIDEHOUSE', 24, 31, 1.6, { size: 20, weight: '900', color: '#f2f8ff' });
  spacedText(ctx, 'THE GRIP SHIFT', 25, 49, 2.6, { size: 9.5, weight: '800', color: COLORS.gold });

  // Score line
  teamDot(ctx, 236, 33, 'RED', 5.5);
  text(ctx, 'RED', 248, 38, { size: 13, weight: '800', color: TEAM_INFO.RED.bright });
  text(ctx, String(match.totals.RED), 336, 43, { size: 30, weight: '900', color: '#ffffff', align: 'right' });
  text(ctx, ':', 352, 40, { size: 24, weight: '800', color: COLORS.dim, align: 'center' });
  text(ctx, String(match.totals.BLUE), 368, 43, { size: 30, weight: '900', color: '#ffffff', align: 'left' });
  teamDot(ctx, 420, 33, 'BLUE', 5.5);
  text(ctx, 'BLUE', 432, 38, { size: 13, weight: '800', color: TEAM_INFO.BLUE.bright });

  // separator
  ctx.fillStyle = 'rgba(140, 190, 240, 0.16)';
  ctx.fillRect(486, 14, 1, 36);

  // END block
  text(ctx, 'END', 500, 26, { size: 9.5, weight: '800', color: COLORS.dim });
  if (endState && endState.extra) {
    text(ctx, `EXTRA ${endState.endNumber - TOTAL_ENDS}`, 500, 47, { size: 16, weight: '900', color: COLORS.gold });
  } else {
    text(ctx, `${match.endNumber}`, 500, 47, { size: 19, weight: '900', color: '#ffffff' });
    text(ctx, `/ ${TOTAL_ENDS}`, 518, 47, { size: 13, weight: '700', color: COLORS.dim });
  }

  // HAMMER pill
  const hammer = match.hammer;
  fillRound(ctx, 588, 13, 178, 38, 19, 'rgba(255, 198, 92, 0.12)', 'rgba(255, 198, 92, 0.55)', 1.3);
  drawHammerGlyph(ctx, 607, 32, COLORS.gold, 0.9);
  text(ctx, 'HAMMER', 621, 27, { size: 8.5, weight: '800', color: COLORS.gold });
  text(ctx, hammer, 621, 43, { size: 14, weight: '900', color: TEAM_INFO[hammer].bright });

  // GRIP SHIFT pill
  fillRound(ctx, 782, 11, 300, 42, 12, 'rgba(255, 198, 92, 0.09)', 'rgba(255, 198, 92, 0.38)', 1.2);
  text(ctx, 'GRIP SHIFT', 796, 25, { size: 8.5, weight: '800', color: COLORS.gold });
  if (endState) {
    text(ctx, endState.zoneLabel, 796, 43, { size: 15, weight: '900', color: '#ffe1a1' });
    const slots = ['NEAR', 'MID', 'BACK'];
    const active = new Set(endState.zones.map((z) => z.slot));
    slots.forEach((slot, i) => {
      const x = 936 + i * 47;
      const on = active.has(slot);
      fillRound(ctx, x, 21, 43, 22, 11, on ? '#ffc65c' : 'rgba(255,255,255,0.05)', on ? '#ffe3a8' : 'rgba(150,190,235,0.25)', 1);
      text(ctx, slot, x + 21.5, 36, { size: 9, weight: '800', color: on ? '#3b2600' : '#7f97b8', align: 'center' });
    });
  }

  // Turn indicator
  const turn = turnInfo(view);
  text(ctx, turn.line1, 1256, 30, { size: 13.5, weight: '900', color: turn.color, align: 'right' });
  text(ctx, turn.line2, 1256, 47, { size: 10.5, weight: '600', color: COLORS.dim, align: 'right' });
}

function turnInfo(view) {
  const { match, endState, phase, cpuTeam, params, fastForward } = view;
  if (!endState) return { line1: '', line2: '', color: COLORS.text };
  if (phase === 'END_SUMMARY') {
    return { line1: 'END COMPLETE', line2: 'Next end loading…', color: COLORS.gold };
  }
  if (phase === 'MATCH_OVER') {
    return { line1: 'MATCH OVER', line2: `${match.winner} wins`, color: TEAM_INFO[match.winner].bright };
  }
  if (phase === 'RESOLVE') {
    const team = activeTeam(view);
    return { line1: `${team} STONE SETTLED`, line2: 'Press SPACE for next stone', color: TEAM_INFO[team].bright };
  }
  if (phase === 'SLIDE') {
    const team = activeTeam(view);
    return { line1: `${team} IN SLIDE`, line2: `Sweep: SHIFT or S${fastForward ? ' · ×3' : ''}`, color: TEAM_INFO[team].bright };
  }
  const team = endState.nextTeam;
  const left = 8 - endState.throws[team];
  const isCpu = team === cpuTeam;
  return {
    line1: `${team} TO THROW`,
    line2: isCpu ? `CPU lining up · ${left} left` : `${left} of 8 stones left`,
    color: TEAM_INFO[team].bright,
  };
}

function activeTeam(view) {
  const { endState, activeStoneId } = view;
  const s = endState && endState.stones.find((st) => st.id === activeStoneId);
  return s ? s.team : endState ? endState.nextTeam : 'RED';
}

function drawScoreboardCard(ctx, view) {
  const { match, endState, phase } = view;
  const x = VIEW.leftPanel.x;
  const y = VIEW.leftPanel.y;
  const w = VIEW.leftPanel.w;
  const h = 166;
  card(ctx, x, y, w, h, 'SCOREBOARD');

  const isExtra = match.endNumber > TOTAL_ENDS;
  const rightLabel = endState && endState.extra ? `EXTRA END ${endState.endNumber - TOTAL_ENDS}` : `END ${Math.min(match.endNumber, TOTAL_ENDS)} OF ${TOTAL_ENDS}`;
  text(ctx, rightLabel, x + w - 20, y + 28, { size: 10, weight: '700', color: COLORS.dim, align: 'right' });

  // columns: 8 ends normally; when extras happen, compress to fit up to 10
  const played = Math.max(TOTAL_ENDS, match.ends.length);
  const colCount = Math.min(10, played);
  const endsX = x + 118;
  const totalX = x + w - 24;
  const colW = (totalX - 36 - endsX) / colCount;

  const currentCol = phase === 'END_SUMMARY' || phase === 'MATCH_OVER' ? -1 : match.ends.length;
  for (let i = 0; i < colCount; i++) {
    const cx = endsX + colW * (i + 0.5);
    text(ctx, `E${i + 1}`, cx, y + 50, { size: 8.5, weight: '700', color: i === currentCol ? COLORS.gold : '#7b94b4', align: 'center' });
    if (i === currentCol) {
      fillRound(ctx, endsX + colW * i + 1, y + 58, colW - 2, 94, 5, 'rgba(255, 198, 92, 0.08)', 'rgba(255, 198, 92, 0.4)', 1);
    }
  }
  text(ctx, 'TOT', totalX, y + 50, { size: 8.5, weight: '800', color: COLORS.dim, align: 'right' });

  const rows = [
    { team: 'RED', ry: y + 58 },
    { team: 'BLUE', ry: y + 105 },
  ];
  for (const row of rows) {
    const info = TEAM_INFO[row.team];
    fillRound(ctx, x + 16, row.ry, w - 32, 42, 9, 'rgba(255, 255, 255, 0.035)', null);
    fillRound(ctx, x + 16, row.ry + 8, 4, 26, 2, info.main);
    teamDot(ctx, x + 34, row.ry + 21, row.team, 4.5);
    text(ctx, row.team, x + 45, row.ry + 26, { size: 14, weight: '900', color: info.bright });
    if (match.hammer === row.team) {
      drawHammerGlyph(ctx, x + 95, row.ry + 21, COLORS.gold, 0.62);
    }
    for (let i = 0; i < colCount; i++) {
      const cx = endsX + colW * (i + 0.5);
      const line = match.ends[i];
      if (line) {
        const v = line[row.team];
        text(ctx, String(v), cx, row.ry + 27, {
          size: 14,
          weight: v > 0 ? '900' : '600',
          color: v > 0 ? (row.team === 'RED' ? '#ffd0b8' : '#bfe6ff') : '#556d8c',
          align: 'center',
        });
      } else {
        text(ctx, '·', cx, row.ry + 27, { size: 14, weight: '600', color: '#40587a', align: 'center' });
      }
    }
    text(ctx, String(match.totals[row.team]), totalX, row.ry + 29, { size: 23, weight: '900', color: '#ffffff', align: 'right' });
  }
  const hammerTeam = match.hammer;
  text(ctx, `${hammerTeam} holds the hammer and throws last`, x + 20, y + h - 10, {
    size: 10.5,
    weight: '700',
    color: COLORS.gold,
  });
}

function drawGripCard(ctx, view) {
  const { endState } = view;
  const x = VIEW.leftPanel.x;
  const y = VIEW.leftPanel.y + 178;
  const w = VIEW.leftPanel.w;
  const h = 170;
  card(ctx, x, y, w, h, endState && endState.extra ? `EXTRA END ${endState.endNumber - TOTAL_ENDS} · GRIP SHIFT` : `END ${endState ? endState.endNumber : 1} · GRIP SHIFT`, '#ffc65c');
  if (!endState) return;
  // big label
  text(ctx, endState.zoneLabel, x + 20, y + 64, { size: 27, weight: '900', color: '#ffcf70' });
  // small hatch swatch next to label
  const sw = x + w - 50;
  ctx.save();
  fillRound(ctx, sw, y + 38, 30, 30, 7, 'rgba(255,196,80,0.22)', 'rgba(255,198,92,0.7)', 1.4);
  roundRectPath(ctx, sw + 1, y + 39, 28, 28, 6);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255, 205, 110, 0.8)';
  ctx.lineWidth = 2;
  for (let i = -30; i < 34; i += 8) {
    ctx.beginPath();
    ctx.moveTo(sw + i, y + 68);
    ctx.lineTo(sw + i + 30, y + 38);
    ctx.stroke();
  }
  ctx.restore();

  const slots = ['NEAR', 'MID', 'BACK'];
  const active = new Set(endState.zones.map((z) => z.slot));
  slots.forEach((slot, i) => {
    const cx = x + 20 + i * 122;
    const on = active.has(slot);
    fillRound(ctx, cx, y + 78, 114, 32, 9, on ? '#ffc65c' : 'rgba(255,255,255,0.05)', on ? '#ffe4ad' : 'rgba(140,180,225,0.22)', 1.2);
    text(ctx, on ? `${slot} ×2.0` : slot, cx + 57, y + 99, { size: on ? 13 : 12, weight: '900', color: on ? '#3b2600' : '#7089aa', align: 'center' });
  });
  text(ctx, 'Inside a grip band drag doubles and curl is cut:', x + 20, y + 132, { size: 10.5, weight: '600', color: '#93aac9' });
  text(ctx, 'a button draw finishes 2–3 m short unless carried.', x + 20, y + 149, { size: 10.5, weight: '600', color: '#93aac9' });
}

function drawStateCard(ctx, view) {
  const { endState, phase, match, mode, cpuTeam } = view;
  const x = VIEW.leftPanel.x;
  const y = VIEW.leftPanel.y + 360;
  const w = VIEW.leftPanel.w;
  const h = 192;
  card(ctx, x, y, w, h, 'ON THE ICE');
  if (!endState) return;
  const modeTxt = mode === 'hotseat' ? '2-PLAYER HOT-SEAT' : '1 PLAYER · YOU ARE RED';
  text(ctx, modeTxt, x + w - 20, y + 28, { size: 9.5, weight: '800', color: '#7f97b8', align: 'right' });
  const team = phase === 'AIM' ? endState.nextTeam : activeTeam(view);
  const info = TEAM_INFO[team];
  const isCpu = team === cpuTeam;
  let headline = `${team} TO THROW`;
  if (phase === 'SLIDE') headline = `${team} SLIDING`;
  else if (phase === 'RESOLVE') headline = `${team} STONE DOWN`;
  else if (phase === 'END_SUMMARY') headline = 'END COMPLETE';
  else if (phase === 'MATCH_OVER') headline = 'MATCH OVER';
  teamDot(ctx, x + 26, y + 56, team, 6);
  text(ctx, headline, x + 40, y + 64, { size: 22, weight: '900', color: info.bright });
  if (phase === 'AIM' && isCpu) {
    text(ctx, 'CPU', x + w - 22, y + 62, { size: 10, weight: '800', color: '#9fb8d8', align: 'right' });
  }

  drawHammerGlyph(ctx, x + 26, y + 92, COLORS.gold, 0.75);
  text(ctx, `${match.hammer} HAS THE HAMMER — throws last`, x + 42, y + 97, { size: 12.5, weight: '800', color: COLORS.gold });

  const dirTxt = endState.direction === 'up' ? 'UP-SHEET  ▲  (towards top house)' : 'DOWN-SHEET  ▼  (towards bottom house)';
  text(ctx, dirTxt, x + 22, y + 124, { size: 11, weight: '600', color: '#93aac9' });

  const leftRed = 8 - endState.throws.RED;
  const leftBlue = 8 - endState.throws.BLUE;
  text(ctx, 'STONES LEFT', x + 22, y + 154, { size: 9.5, weight: '800', color: COLORS.dim });
  text(ctx, `RED ${leftRed}`, x + 138, y + 155, { size: 13, weight: '900', color: TEAM_INFO.RED.bright });
  text(ctx, `BLUE ${leftBlue}`, x + 224, y + 155, { size: 13, weight: '900', color: TEAM_INFO.BLUE.bright });
  text(ctx, `F fast-forward · M sound · ESC pause`, x + 22, y + 176, { size: 10, weight: '600', color: '#6d86a6' });
}

function drawMinimapCard(ctx, view) {
  const { endState, match, preview, phase, params, camY, time } = view;
  const x = VIEW.rightPanel.x;
  const y = VIEW.rightPanel.y;
  const w = VIEW.rightPanel.w;
  const h = 352;
  card(ctx, x, y, w, h, 'LANE MAP');
  text(ctx, 'FULL SHEET', x + w - 20, y + 28, { size: 9.5, weight: '700', color: COLORS.dim, align: 'right' });
  if (!endState) return;

  const mapW = 132;
  const mapTop = y + 56;
  const mapH = 264;
  const mapX = x + (w - mapW) / 2 + 6;
  const mapCx = mapX + mapW / 2;
  const sy = mapH / 46;
  const sx = mapW / 4.75;
  const mapY = (wy) => mapTop + wy * sy;
  const mapXOf = (wx) => mapX + wx * sx;

  // sheet background
  fillRound(ctx, mapX, mapTop, mapW, mapH, 6, '#dcecf9', 'rgba(140,190,240,0.5)', 1.2);

  ctx.save();
  roundRectPath(ctx, mapX + 0.5, mapTop + 0.5, mapW - 1, mapH - 1, 5.5);
  ctx.clip();

  // grip bands
  for (const z of endState.zones) {
    const y0 = mapY(z.y0);
    const y1 = mapY(z.y1);
    ctx.fillStyle = 'rgba(255, 190, 70, 0.42)';
    ctx.fillRect(mapX, y0, mapW, y1 - y0);
    ctx.strokeStyle = 'rgba(190, 120, 10, 0.8)';
    ctx.lineWidth = 1;
    ctx.strokeRect(mapX + 0.5, y0 + 0.5, mapW - 1, y1 - y0 - 1);
  }

  // houses (schematic true circles fitted to the lane width)
  const ringR = 21;
  const ringDefs = [
    { r: 1.0, fill: '#2f6fd0' },
    { r: 0.667, fill: '#f4f8fd' },
    { r: 0.333, fill: '#e23b36' },
    { r: 0.164, fill: '#f7fbff' },
  ];
  for (const tee of [3.66, 42.34]) {
    const cy = mapY(tee);
    for (const rd of ringDefs) {
      ctx.beginPath();
      ctx.arc(mapCx, cy, ringR * rd.r, 0, Math.PI * 2);
      ctx.fillStyle = rd.fill;
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(mapCx, cy, ringR, 0, Math.PI * 2);
    ctx.strokeStyle = '#1c4f9c';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  // centre line + hog lines
  ctx.strokeStyle = 'rgba(60, 110, 160, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(mapCx, mapTop);
  ctx.lineTo(mapCx, mapTop + mapH);
  ctx.stroke();

  // predicted path on the minimap
  if (phase === 'AIM' && preview && preview.points && preview.points.length > 1) {
    const team = TEAM_INFO[endState.nextTeam];
    ctx.strokeStyle = hexToRgba(team.main, 0.95);
    ctx.lineWidth = 1.8;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    preview.points.forEach((pt, i) => {
      const px = mapXOf(pt.x);
      const py = mapY(pt.y);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    const last = preview.points[preview.points.length - 1];
    ctx.beginPath();
    ctx.arc(mapXOf(last.x), mapY(last.y), 3.6, 0, Math.PI * 2);
    ctx.fillStyle = '#ff9d2e';
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // stones
  for (const s of endState.stones) {
    if (s.out) continue;
    const px = mapXOf(s.x);
    const py = mapY(s.y);
    ctx.beginPath();
    ctx.arc(px, py, 4.3, 0, Math.PI * 2);
    ctx.fillStyle = TEAM_INFO[s.team].main;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }
  // current delivered stone halo
  if (view.activeStoneId) {
    const st = endState.stones.find((s) => s.id === view.activeStoneId);
    if (st && !st.out) {
      const r = 7 + 1.6 * Math.sin((time || 0) * 5);
      ctx.beginPath();
      ctx.arc(mapXOf(st.x), mapY(st.y), r, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 198, 92, 0.95)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
  }

  // camera window
  if (camY !== undefined) {
    const half = 360 / VIEW.scale;
    const cy0 = mapY(Math.max(0, camY - half));
    const cy1 = mapY(Math.min(46, camY + half));
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(mapX, cy0, mapW, cy1 - cy0);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(mapX + 1, cy0 + 1, mapW - 2, Math.max(2, cy1 - cy0 - 2));
  }
  ctx.restore();

  // grip slot labels on the left side of the lane
  const active = new Set(endState.zones.map((z) => z.slot));
  for (const z of endState.zones) {
    const cy = mapY((z.y0 + z.y1) / 2);
    text(ctx, z.slot, mapX - 12, cy + 4, { size: 11, weight: '900', color: '#ffcf70', align: 'right' });
    text(ctx, 'GRIP', mapX - 12, cy + 16, { size: 7.5, weight: '800', color: 'rgba(255,207,112,0.7)', align: 'right' });
  }
  // side calibration labels
  const half = 360 / VIEW.scale;
  const viewTop = clamp(camY - half, 0, 46);
  const viewBot = clamp(camY + half, 0, 46);
  text(ctx, `view ${viewTop.toFixed(0)}–${viewBot.toFixed(0)} m`, mapX + mapW + 12, mapTop + 14, { size: 9.5, weight: '700', color: '#7f97b8' });
  text(ctx, active.has('NEAR') ? 'NEAR ×2' : '', mapX + mapW + 12, mapTop + 30, { size: 9, weight: '700', color: '#ffcf70' });
  if (match) {
    text(ctx, `END ${endState.endNumber}`, mapX + mapW + 12, mapTop + mapH - 20, { size: 9.5, weight: '800', color: '#7f97b8' });
  }
  // target arrow for the delivery direction
  const targetUp = endState.direction === 'up';
  text(ctx, targetUp ? 'TARGET ▲' : 'TARGET ▼', mapX + mapW + 12, mapTop + mapH - 5, { size: 9, weight: '800', color: '#cf5a4a' });
}

function drawControlsCard(ctx, view) {
  const x = VIEW.rightPanel.x;
  const y = VIEW.rightPanel.y + 364;
  const w = VIEW.rightPanel.w;
  const h = 188;
  card(ctx, x, y, w, h, 'CONTROLS', '#7ec2ff');
  const rows = [
    { keys: ['A', 'D'], label: 'aim left / right (or mouse)' },
    { keys: ['SPACE', 'DRAG'], label: 'hold for weight, release to throw' },
    { keys: ['SHIFT', 'S'], label: 'sweep while the stone slides' },
    { keys: ['Q', 'E'], label: 'curl left / right before release' },
    { keys: ['F', 'M'], label: 'fast-forward ×3 · mute sound' },
    { keys: ['ESC'], label: 'pause match' },
  ];
  let ry = y + 44;
  for (const row of rows) {
    let kx = x + 20;
    for (const k of row.keys) {
      const kw = keycap(ctx, k, kx, ry, { size: 9.5, h: 19, padX: 6 });
      kx += kw + 5;
    }
    text(ctx, row.label, x + 128, ry + 14, { size: 11, weight: '600', color: '#b9cee9' });
    ry += 23;
  }
}

function drawBottomBar(ctx, view) {
  const { params, phase, sweepAmt, sweepHeld, charging, fastForward, endState, cpuTeam } = view;
  const H = VIEW.bottomBar;
  const y0 = VIEW.logicalH - H;
  const g = ctx.createLinearGradient(0, y0, 0, VIEW.logicalH);
  g.addColorStop(0, 'rgba(7, 16, 31, 0.93)');
  g.addColorStop(1, 'rgba(9, 20, 38, 0.98)');
  ctx.fillStyle = g;
  ctx.fillRect(0, y0, VIEW.logicalW, H);
  const line = ctx.createLinearGradient(0, 0, VIEW.logicalW, 0);
  line.addColorStop(0, 'rgba(255,198,92,0)');
  line.addColorStop(0.5, 'rgba(120,190,255,0.5)');
  line.addColorStop(1, 'rgba(255,198,92,0)');
  ctx.fillStyle = line;
  ctx.fillRect(0, y0, VIEW.logicalW, 1.5);

  const power = clamp(params.power || 0, 0, 1);
  const activeTeamKey = phase === 'AIM' ? endState.nextTeam : activeTeam(view);
  const team = TEAM_INFO[activeTeamKey];
  const effSweep = phase === 'SLIDE' ? clamp(sweepAmt, 0, 1) : 0;
  const chargeGlow = charging || (phase === 'AIM' && activeTeamKey === cpuTeam);

  // POWER
  text(ctx, 'POWER', 24, y0 + 21, { size: 10, weight: '800', color: COLORS.dim });
  text(ctx, 'draw zone 53–61%', 392, y0 + 21, { size: 9, weight: '700', color: '#8aa3c4', align: 'right' });
  text(ctx, `${Math.round(power * 100)}%`, 24, y0 + 58, { size: 27, weight: '900', color: chargeGlow ? COLORS.gold : '#ffffff' });
  // bar
  const bx = 104;
  const bw = 286;
  const by = y0 + 40;
  const bh = 17;
  fillRound(ctx, bx, by, bw, bh, bh / 2, 'rgba(255,255,255,0.08)', 'rgba(140,190,240,0.22)', 1);
  // draw-zone band
  const dz0 = 0.525;
  const dz1 = 0.61;
  ctx.save();
  roundRectPath(ctx, bx + 2, by + 2, bw - 4, bh - 4, (bh - 4) / 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(255, 198, 92, 0.20)';
  ctx.fillRect(bx + bw * dz0, by, bw * (dz1 - dz0), bh);
  if (power > 0.004) {
    const pg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    pg.addColorStop(0, '#4fb8ff');
    pg.addColorStop(0.55, '#7ee0ff');
    pg.addColorStop(0.78, '#ffc65c');
    pg.addColorStop(1, '#ff7a45');
    ctx.fillStyle = pg;
    ctx.fillRect(bx + 2, by + 2, Math.max(0, (bw - 4) * power), bh - 4);
  }
  ctx.restore();
  // tick marks at hog line / draw zone / takeout
  for (const [t, label] of [[0.431, ''], [0.525, ''], [0.61, ''], [0.75, '']]) {
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(bx + bw * t - 0.75, by + 1, 1.5, bh - 2);
  }
  // marker head
  if (power > 0.004) {
    ctx.beginPath();
    ctx.arc(bx + 2 + (bw - 4) * power, by + bh / 2, bh / 2 + 3, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }

  // vertical dividers
  for (const dx of [412, 606, 770, 1072]) {
    ctx.fillStyle = 'rgba(140, 190, 240, 0.14)';
    ctx.fillRect(dx, y0 + 14, 1, H - 28);
  }

  // AIM ANGLE
  const ang = params.angleDeg || 0;
  text(ctx, 'AIM ANGLE', 432, y0 + 21, { size: 10, weight: '800', color: COLORS.dim });
  text(ctx, `${ang >= 0 ? '+' : '−'}${Math.abs(ang).toFixed(1)}°`, 432, y0 + 58, { size: 27, weight: '900', color: '#ffffff' });
  // angle mini-scale
  const ax = 538;
  const aw = 48;
  ctx.fillStyle = 'rgba(140,190,240,0.25)';
  ctx.fillRect(ax, y0 + 48, aw, 3);
  ctx.fillRect(ax + aw / 2 - 1, y0 + 41, 2, 17);
  const aPos = ax + aw / 2 + (ang / 4.5) * (aw / 2);
  ctx.beginPath();
  ctx.arc(aPos, y0 + 49.5, 5, 0, Math.PI * 2);
  ctx.fillStyle = team.bright;
  ctx.fill();
  text(ctx, 'A / D', ax, y0 + 24, { size: 9, weight: '700', color: '#7f97b8' });

  // CURL
  text(ctx, 'CURL', 626, y0 + 21, { size: 10, weight: '800', color: COLORS.dim });
  const curlRight = (params.curl || 1) >= 0;
  // arrow triangle + label
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  if (curlRight) {
    ctx.moveTo(634, y0 + 47);
    ctx.lineTo(650, y0 + 38);
    ctx.lineTo(650, y0 + 56);
  } else {
    ctx.moveTo(650, y0 + 47);
    ctx.lineTo(634, y0 + 38);
    ctx.lineTo(634, y0 + 56);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  text(ctx, curlRight ? 'RIGHT' : 'LEFT', 660, y0 + 57, { size: 21, weight: '900', color: '#ffffff' });
  text(ctx, 'Q / E switch curl', 626, y0 + 74, { size: 9.5, weight: '600', color: '#7f97b8' });

  // SWEEP
  const sweeping = phase === 'SLIDE' && sweepHeld && effSweep > 0.04;
  text(ctx, 'SWEEP', 790, y0 + 21, { size: 10, weight: '800', color: sweeping ? COLORS.gold : COLORS.dim });
  text(ctx, sweeping ? 'SWEEPING!' : 'SHIFT / S', 1056, y0 + 21, { size: 9.5, weight: '800', color: sweeping ? COLORS.gold : '#7f97b8', align: 'right' });
  text(ctx, `${Math.round(effSweep * 100)}%`, 790, y0 + 58, { size: 27, weight: '900', color: effSweep > 0.04 ? '#7ee6ff' : '#ffffff' });
  const sx = 868;
  const sw = 190;
  const syb = y0 + 40;
  fillRound(ctx, sx, syb, sw, bh, bh / 2, 'rgba(255,255,255,0.08)', 'rgba(140,190,240,0.22)', 1);
  if (effSweep > 0.004) {
    ctx.save();
    roundRectPath(ctx, sx + 2, syb + 2, sw - 4, bh - 4, (bh - 4) / 2);
    ctx.clip();
    const sg = ctx.createLinearGradient(sx, 0, sx + sw, 0);
    sg.addColorStop(0, '#4fb8ff');
    sg.addColorStop(1, '#a8f2ff');
    ctx.fillStyle = sg;
    ctx.fillRect(sx + 2, syb + 2, (sw - 4) * effSweep, bh - 4);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(sx + 2 + (sw - 4) * effSweep, syb + bh / 2, bh / 2 + 3, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }
  text(ctx, 'flattens curl · adds carry', 868, y0 + 73, { size: 9.5, weight: '600', color: '#7f97b8' });

  // HINT
  const hint = hintInfo(view);
  ctx.fillStyle = 'rgba(140, 190, 240, 0.14)';
  ctx.fillRect(1092, y0 + 14, 1, H - 28);
  text(ctx, hint.line1, 1256, y0 + 38, { size: 13, weight: '900', color: hint.color, align: 'right' });
  text(ctx, hint.line2, 1256, y0 + 57, { size: 10, weight: '600', color: COLORS.dim, align: 'right' });
  if (fastForward && phase === 'SLIDE') {
    text(ctx, '▶▶ ×3 SPEED', 1256, y0 + 74, { size: 9.5, weight: '800', color: COLORS.gold, align: 'right' });
  }
}

function hintInfo(view) {
  const { phase, charging, endState, cpuTeam, sweepHeld, params } = view;
  if (phase === 'AIM') {
    const team = endState.nextTeam;
    if (team === cpuTeam) {
      return { line1: `${team} IS LINING UP`, line2: 'CPU is reading the ice', color: TEAM_INFO[team].bright };
    }
    if (charging) {
      return { line1: 'RELEASE TO THROW', line2: `${Math.round((params.power || 0) * 100)}% weight`, color: COLORS.gold };
    }
    return { line1: 'HOLD & RELEASE', line2: 'Space or mouse to throw', color: '#eaf3ff' };
  }
  if (phase === 'SLIDE') {
    return sweepHeld
      ? { line1: 'SWEEPING!', line2: 'Hold SHIFT / S — release to stop', color: COLORS.gold }
      : { line1: 'SWEEP IT HOME', line2: 'Hold SHIFT or S to sweep', color: '#eaf3ff' };
  }
  if (phase === 'RESOLVE') {
    return { line1: 'STONES SETTLED', line2: 'SPACE — next stone', color: '#eaf3ff' };
  }
  if (phase === 'END_SUMMARY') {
    return { line1: 'END COMPLETE', line2: 'SPACE — continue', color: COLORS.gold };
  }
  if (phase === 'MATCH_OVER') {
    return { line1: 'MATCH OVER', line2: 'SPACE — rematch', color: COLORS.gold };
  }
  return { line1: '', line2: '', color: '#eaf3ff' };
}

function drawToast(ctx, view) {
  const toast = view.toast;
  if (!toast || toast.ttl <= 0) return;
  const alpha = clamp(toast.ttl / 0.4, 0, 1) * clamp((toast.max - toast.ttl) / 0.15 + 0.2, 0, 1);
  ctx.save();
  ctx.globalAlpha = alpha;
  setFont(ctx, 15, '900');
  const tw = ctx.measureText(toast.text).width;
  const w = tw + 52;
  const x = 640 - w / 2;
  const y = 592;
  fillRound(ctx, x, y, w, 40, 20, 'rgba(8, 18, 34, 0.94)', toast.color || 'rgba(255, 198, 92, 0.8)', 1.6);
  text(ctx, toast.text, 640, y + 26, { size: 15, weight: '900', color: toast.color || '#ffe1a1', align: 'center' });
  ctx.restore();
}

// ---------------------------------------------------------------- overlays

function drawPrimaryButton(ctx, rect, label, sub = null, accent = COLORS.gold) {
  ctx.save();
  const g = ctx.createLinearGradient(0, rect.y, 0, rect.y + rect.h);
  g.addColorStop(0, '#ffe19a');
  g.addColorStop(1, accent);
  ctx.shadowColor = 'rgba(255, 180, 50, 0.35)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 4;
  fillRound(ctx, rect.x, rect.y, rect.w, rect.h, rect.h / 2, g, '#fff0c8', 1.5);
  ctx.restore();
  if (sub) {
    text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 - 2, { size: 17, weight: '900', color: '#2c1c00', align: 'center' });
    text(ctx, sub, rect.x + rect.w / 2, rect.y + rect.h / 2 + 14, { size: 9, weight: '800', color: '#6b4d12', align: 'center' });
  } else {
    text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 6, { size: 16, weight: '900', color: '#2c1c00', align: 'center' });
  }
}

function drawGhostButton(ctx, rect, label, sub = null) {
  fillRound(ctx, rect.x, rect.y, rect.w, rect.h, rect.h / 2, 'rgba(18, 38, 68, 0.85)', 'rgba(150, 200, 255, 0.55)', 1.6);
  if (sub) {
    text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 - 2, { size: 16, weight: '800', color: '#eaf3ff', align: 'center' });
    text(ctx, sub, rect.x + rect.w / 2, rect.y + rect.h / 2 + 14, { size: 9, weight: '700', color: '#93aac9', align: 'center' });
  } else {
    text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 6, { size: 15, weight: '800', color: '#eaf3ff', align: 'center' });
  }
}

export function drawTitleOverlay(ctx, view) {
  ctx.save();
  const g = ctx.createLinearGradient(0, 0, 0, 720);
  g.addColorStop(0, 'rgba(4, 10, 22, 0.74)');
  g.addColorStop(0.5, 'rgba(4, 10, 22, 0.6)');
  g.addColorStop(1, 'rgba(4, 10, 22, 0.8)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1280, 720);
  ctx.restore();

  // big title with shadow
  spacedText(ctx, 'GLIDEHOUSE', 640, 258, 7, { size: 82, weight: '900', color: 'rgba(0, 0, 0, 0.5)', align: 'center' });
  spacedText(ctx, 'GLIDEHOUSE', 640, 252, 7, { size: 82, weight: '900', color: '#f5faff', align: 'center' });
  // ice accent line
  const lg = ctx.createLinearGradient(420, 0, 860, 0);
  lg.addColorStop(0, 'rgba(255,198,92,0)');
  lg.addColorStop(0.5, 'rgba(255,198,92,0.95)');
  lg.addColorStop(1, 'rgba(255,198,92,0)');
  ctx.fillStyle = lg;
  ctx.fillRect(420, 270, 440, 2.5);
  spacedText(ctx, 'THE GRIP SHIFT', 640, 306, 8, { size: 24, weight: '900', color: '#ffc65c', align: 'center' });
  text(ctx, 'Read the ice. Find the weight. Sweep it home.', 640, 346, { size: 16, weight: '600', color: '#d3e5fa', align: 'center' });

  drawPrimaryButton(ctx, BUTTONS.titleCpu, 'PLAY vs CPU', 'SPACE / ENTER');
  drawGhostButton(ctx, BUTTONS.titleHotseat, '2-PLAYER HOT-SEAT', 'PRESS H');

  // mechanics blurb
  fillRound(ctx, 330, 468, 620, 66, 14, 'rgba(8, 18, 34, 0.72)', 'rgba(126, 186, 255, 0.22)', 1.2);
  text(ctx, 'Grip bands double the drag and flatten the curl — a button draw dies 2–3 m short.', 640, 494, { size: 13, weight: '700', color: '#ffe1a1', align: 'center' });
  text(ctx, 'Hammer throws last; score an end and the hammer goes to your rival.', 640, 516, { size: 12, weight: '600', color: '#b9cee9', align: 'center' });

}

// Cleaner controls strip drawn separately (kept simple to read and maintain).
function drawTitleControls(ctx) {
  const items = [
    { keys: ['A', 'D'], label: 'aim' },
    { keys: ['SPACE', 'DRAG'], label: 'weight' },
    { keys: ['SHIFT', 'S'], label: 'sweep' },
    { keys: ['Q', 'E'], label: 'curl' },
    { keys: ['F'], label: 'fast-fwd' },
    { keys: ['ESC'], label: 'pause' },
  ];
  const positions = [];
  let total = 0;
  for (const item of items) {
    let w = 0;
    for (const k of item.keys) w += measure(ctx, k, 10, '800') + 14 + 5;
    w += measure(ctx, item.label, 11, '600');
    positions.push({ item, w });
    total += w;
  }
  total += (items.length - 1) * 24;
  let x = 640 - total / 2;
  for (const { item, w } of positions) {
    let kx = x;
    for (const k of item.keys) {
      const kw = keycap(ctx, k, kx, 558, { size: 10, h: 21, padX: 7 });
      kx += kw + 5;
    }
    text(ctx, item.label, kx + 1, 573, { size: 11, weight: '600', color: '#b9cee9' });
    x += w + 24;
  }
  text(ctx, '8 ENDS  ·  8 STONES PER TEAM  ·  2 GRIP BANDS PER END', 640, 668, { size: 10.5, weight: '800', color: '#7f97b8', align: 'center' });
}

export function drawTitle(ctx, view) {
  drawTitleOverlay(ctx, view);
  drawTitleControls(ctx);
}

export function drawEndSummary(ctx, view) {
  const { summary } = view;
  if (!summary) return;
  ctx.save();
  ctx.fillStyle = 'rgba(4, 10, 22, 0.58)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.restore();

  const px = 368;
  const py = 120;
  const pw = 544;
  const ph = 472;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 12;
  fillRound(ctx, px, py, pw, ph, 22, 'rgba(10, 21, 40, 0.985)', 'rgba(255, 198, 92, 0.5)', 2);
  ctx.restore();
  // top accent bar
  const ag = ctx.createLinearGradient(px + 40, 0, px + pw - 40, 0);
  ag.addColorStop(0, 'rgba(255,198,92,0)');
  ag.addColorStop(0.5, 'rgba(255,198,92,0.95)');
  ag.addColorStop(1, 'rgba(255,198,92,0)');
  ctx.fillStyle = ag;
  ctx.fillRect(px + 40, py + 1, pw - 80, 3);

  const header = summary.extra ? `EXTRA END ${summary.endNumber - TOTAL_ENDS} COMPLETE` : `END ${summary.endNumber} COMPLETE`;
  spacedText(ctx, header, 640, py + 46, 2.6, { size: 12, weight: '800', color: COLORS.gold, align: 'center' });

  // Headline with team-coloured word
  const size = 48;
  setFont(ctx, size, '900');
  if (summary.team) {
    const word = summary.team;
    const rest = ` SCORES ${summary.count}`;
    const wWord = measure(ctx, word, size, '900');
    const wRest = measure(ctx, rest, size, '900');
    const startX = 640 - (wWord + wRest) / 2;
    text(ctx, word, startX, py + 132, { size, weight: '900', color: TEAM_INFO[summary.team].bright, shadow: { color: 'rgba(0,0,0,0.5)', blur: 10, dy: 4 } });
    text(ctx, rest, startX + wWord, py + 132, { size, weight: '900', color: '#ffffff', shadow: { color: 'rgba(0,0,0,0.5)', blur: 10, dy: 4 } });
  } else {
    text(ctx, 'BLANK END', 640, py + 132, { size, weight: '900', color: '#ffffff', align: 'center', shadow: { color: 'rgba(0,0,0,0.5)', blur: 10, dy: 4 } });
  }
  text(ctx, summarySubline(summary), 640, py + 176, { size: 20, weight: '900', color: '#ffc65c', align: 'center' });
  const thisEnd = summary.team ? `THIS END  ·  ${summary.team} ${summary.count} — ${summary.team === 'RED' ? 'BLUE' : 'RED'} 0` : 'THIS END  ·  NO STONES COUNTED';
  text(ctx, thisEnd, 640, py + 206, { size: 11, weight: '700', color: '#93aac9', align: 'center' });

  // divider
  ctx.fillStyle = 'rgba(140, 190, 240, 0.18)';
  ctx.fillRect(px + 60, py + 226, pw - 120, 1);

  // totals
  const leftX = 540;
  const rightX = 740;
  const wRed = measure(ctx, 'RED', 13, '900');
  const wBlue = measure(ctx, 'BLUE', 14, '900');
  text(ctx, 'RED', leftX, py + 267, { size: 13, weight: '900', color: TEAM_INFO.RED.bright, align: 'right' });
  teamDot(ctx, leftX - wRed - 12, py + 262, 'RED', 5.5);
  text(ctx, 'BLUE', rightX, py + 267, { size: 13, weight: '900', color: TEAM_INFO.BLUE.bright, align: 'left' });
  teamDot(ctx, rightX + wBlue + 12, py + 262, 'BLUE', 5.5);
  text(ctx, 'TOTAL', leftX, py + 284, { size: 8, weight: '800', color: '#6d86a6', align: 'right' });
  text(ctx, 'TOTAL', rightX, py + 284, { size: 8, weight: '800', color: '#6d86a6', align: 'left' });
  text(ctx, String(summary.totals.RED), leftX, py + 324, { size: 48, weight: '900', color: '#ffffff', align: 'right' });
  text(ctx, '—', 640, py + 316, { size: 28, weight: '700', color: COLORS.dim, align: 'center' });
  text(ctx, String(summary.totals.BLUE), rightX, py + 324, { size: 48, weight: '900', color: '#ffffff', align: 'left' });

  drawPrimaryButton(ctx, BUTTONS.endNext, summary.over ? 'FINAL RESULT  ▸' : 'NEXT END  ▸');
  text(ctx, 'SPACE / CLICK', 640, py + ph - 14, { size: 9.5, weight: '800', color: '#7f97b8', align: 'center' });
}

export function drawMatchOver(ctx, view) {
  const { match } = view;
  ctx.save();
  ctx.fillStyle = 'rgba(4, 10, 22, 0.66)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.restore();

  const px = 344;
  const py = 92;
  const pw = 592;
  const ph = 536;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 12;
  fillRound(ctx, px, py, pw, ph, 22, 'rgba(10, 21, 40, 0.985)', 'rgba(255, 198, 92, 0.5)', 2);
  ctx.restore();
  const ag = ctx.createLinearGradient(px + 40, 0, px + pw - 40, 0);
  ag.addColorStop(0, 'rgba(255,198,92,0)');
  ag.addColorStop(0.5, 'rgba(255,198,92,0.95)');
  ag.addColorStop(1, 'rgba(255,198,92,0)');
  ctx.fillStyle = ag;
  ctx.fillRect(px + 40, py + 1, pw - 80, 3);

  spacedText(ctx, 'MATCH OVER', 640, py + 44, 3, { size: 12, weight: '800', color: COLORS.gold, align: 'center' });
  const winner = match.winner || 'RED';
  const wInfo = TEAM_INFO[winner];
  text(ctx, `${winner} WINS`, 640, py + 116, {
    size: 56,
    weight: '900',
    color: wInfo.bright,
    align: 'center',
    shadow: { color: hexToRgba(wInfo.main, 0.55), blur: 22, dy: 4 },
  });
  text(ctx, `${match.totals.RED} — ${match.totals.BLUE}`, 640, py + 166, { size: 28, weight: '900', color: '#ffffff', align: 'center' });
  text(ctx, `AFTER ${match.endNumber} END${match.endNumber === 1 ? '' : 'S'}`, 640, py + 188, { size: 10, weight: '800', color: COLORS.dim, align: 'center' });

  // End-by-end strip
  const n = match.ends.length;
  const boxW = Math.min(50, (pw - 48 - (n - 1) * 6) / n);
  const totalW = n * boxW + (n - 1) * 6;
  let bx = 640 - totalW / 2;
  const by = py + 210;
  match.ends.forEach((line, i) => {
    const isExtra = i >= TOTAL_ENDS;
    fillRound(ctx, bx, by, boxW, 56, 8, isExtra ? 'rgba(255, 198, 92, 0.10)' : 'rgba(255, 255, 255, 0.05)', isExtra ? 'rgba(255, 198, 92, 0.5)' : 'rgba(140, 190, 240, 0.2)', 1);
    text(ctx, isExtra ? `X${i + 1 - TOTAL_ENDS}` : `E${i + 1}`, bx + boxW / 2, by + 18, { size: 8.5, weight: '800', color: isExtra ? COLORS.gold : '#7f97b8', align: 'center' });
    const rs = line.RED > 0 ? TEAM_INFO.RED.bright : '#5c7392';
    const bs = line.BLUE > 0 ? TEAM_INFO.BLUE.bright : '#5c7392';
    text(ctx, String(line.RED), bx + boxW * 0.3, by + 42, { size: 15, weight: '900', color: rs, align: 'center' });
    text(ctx, '-', bx + boxW * 0.5, by + 42, { size: 11, weight: '700', color: '#4d6483', align: 'center' });
    text(ctx, String(line.BLUE), bx + boxW * 0.7, by + 42, { size: 15, weight: '900', color: bs, align: 'center' });
    bx += boxW + 6;
  });

  text(ctx, 'Scoring hands the hammer to the opponent; a blank end keeps it.', 640, py + 294, { size: 11, weight: '600', color: '#93aac9', align: 'center' });

  drawPrimaryButton(ctx, BUTTONS.overAgain, 'PLAY AGAIN');
  drawGhostButton(ctx, BUTTONS.overTitle, 'TITLE');
  text(ctx, 'SPACE — rematch   ·   ESC — title', 640, py + ph - 16, { size: 9.5, weight: '800', color: '#7f97b8', align: 'center' });
}

export function drawPauseOverlay(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(4, 10, 22, 0.74)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.restore();
  const px = 440;
  const py = 210;
  const pw = 400;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 10;
  fillRound(ctx, px, py, pw, 352, 22, 'rgba(10, 21, 40, 0.98)', 'rgba(255, 198, 92, 0.45)', 2);
  ctx.restore();
  spacedText(ctx, 'PAUSED', 640, py + 58, 4, { size: 30, weight: '900', color: '#f5faff', align: 'center' });
  text(ctx, 'The ice waits.', 640, py + 82, { size: 12, weight: '600', color: COLORS.dim, align: 'center' });
  drawGhostButton(ctx, BUTTONS.pauseResume, 'RESUME   (ESC)');
  drawGhostButton(ctx, BUTTONS.pauseRestart, 'RESTART MATCH');
  drawGhostButton(ctx, BUTTONS.pauseTitle, 'QUIT TO TITLE');
  text(ctx, 'M toggles sound', 640, py + 330, { size: 10, weight: '700', color: '#7f97b8', align: 'center' });
}

export function renderHud(ctx, view) {
  const phase = view.phase;
  if (phase === 'TITLE') {
    drawTitle(ctx, view);
    return;
  }
  drawTopBar(ctx, view);
  drawScoreboardCard(ctx, view);
  drawGripCard(ctx, view);
  drawStateCard(ctx, view);
  drawMinimapCard(ctx, view);
  drawControlsCard(ctx, view);
  drawBottomBar(ctx, view);
  drawToast(ctx, view);

  if (phase === 'END_SUMMARY') drawEndSummary(ctx, view);
  else if (phase === 'MATCH_OVER') drawMatchOver(ctx, view);
  if (view.paused) drawPauseOverlay(ctx, view);
}
