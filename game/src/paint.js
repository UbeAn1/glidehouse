// paint.js - low-level canvas helpers shared by the world renderer and the HUD.

import { FONT } from './config.js';

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

export function fillRound(ctx, x, y, w, h, r, fill, stroke, lw = 1) {
  roundRectPath(ctx, x, y, w, h, r);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

export function setFont(ctx, size, weight = '600') {
  ctx.font = `${weight} ${size}px ${FONT}`;
}

export function text(ctx, str, x, y, opts = {}) {
  const { size = 14, weight = '600', color = '#eaf3ff', align = 'left', baseline = 'alphabetic', alpha = 1, shadow = null } = opts;
  ctx.save();
  ctx.globalAlpha *= alpha;
  setFont(ctx, size, weight);
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  if (shadow) {
    ctx.shadowColor = shadow.color || 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = shadow.blur ?? 6;
    ctx.shadowOffsetY = shadow.dy ?? 2;
  }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.restore();
}

export function measure(ctx, str, size, weight = '600') {
  ctx.save();
  setFont(ctx, size, weight);
  const w = ctx.measureText(str).width;
  ctx.restore();
  return w;
}

// Draw text with extra letter spacing (canvas letterSpacing is not universal, so draw per glyph).
export function spacedText(ctx, str, x, y, spacing, opts = {}) {
  const { size = 12, weight = '700', color = '#eaf3ff', align = 'left', alpha = 1 } = opts;
  ctx.save();
  ctx.globalAlpha *= alpha;
  setFont(ctx, size, weight);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  const widths = [...str].map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * Math.max(0, str.length - 1);
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  for (let i = 0; i < str.length; i++) {
    ctx.fillText(str[i], cx, y);
    cx += widths[i] + spacing;
  }
  ctx.restore();
  return total;
}

// A small rounded keycap, e.g. [SPACE]. Returns the width used.
export function keycap(ctx, label, x, y, opts = {}) {
  const { size = 11, h = 21, padX = 7, fill = 'rgba(130, 175, 230, 0.16)', edge = 'rgba(150, 200, 255, 0.38)', color = '#dbe9fb' } = opts;
  ctx.save();
  setFont(ctx, size, '700');
  const tw = ctx.measureText(label).width;
  const w = Math.ceil(tw + padX * 2);
  fillRound(ctx, x, y, w, h, 5, fill, edge, 1);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 0.5);
  ctx.restore();
  return w;
}

export function hexToRgba(hex, alpha) {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// Simple deterministic hash noise in [0, 1) for procedural ice detail.
export function hash1(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
