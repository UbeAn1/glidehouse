// audio.js - procedural WebAudio sound effects (no audio files): release thud, stone clicks, sweep swish, chimes.

let audioCtx = null;
let master = null;
let muted = false;
let sweepNodes = null;
let noiseBuffer = null;

function ensure() {
  if (typeof window === 'undefined') return null;
  try {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
      master = audioCtx.createGain();
      master.gain.value = 0.5;
      master.connect(audioCtx.destination);
    }
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  } catch {
    return null;
  }
}

function noise() {
  const ctx = ensure();
  if (!ctx) return null;
  if (!noiseBuffer) {
    const len = Math.floor(ctx.sampleRate * 1.2);
    noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.08 * white) / 1.08; // slightly brown-tinted ice noise
      data[i] = last * 3.2;
    }
  }
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  return src;
}

function blip(freq, dur, type = 'sine', gain = 0.2, slideTo = null, delay = 0) {
  const ctx = ensure();
  if (!ctx || muted) return;
  try {
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  } catch {
    /* audio is optional */
  }
}

function burst(dur, gain, freq, q = 1.2) {
  const ctx = ensure();
  if (!ctx || muted) return;
  try {
    const src = noise();
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = ctx.createGain();
    const t0 = ctx.currentTime;
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  } catch {
    /* audio is optional */
  }
}

export const audio = {
  unlock() {
    ensure();
  },
  setMuted(m) {
    muted = !!m;
    if (muted) this.sweep(false);
  },
  toggleMute() {
    muted = !muted;
    if (muted) this.sweep(false);
    return muted;
  },
  isMuted() {
    return muted;
  },
  click() {
    blip(660, 0.06, 'triangle', 0.12, 520);
  },
  release() {
    const ctx = ensure();
    if (!ctx || muted) return;
    try {
      const t0 = ctx.currentTime;
      const src = noise();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, t0);
      filter.frequency.exponentialRampToValueAtTime(140, t0 + 0.22);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.35, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.26);
      src.connect(filter);
      filter.connect(g);
      g.connect(master);
      src.start(t0);
      src.stop(t0 + 0.3);
    } catch {
      /* ignore */
    }
    blip(90, 0.2, 'sine', 0.3, 48);
  },
  collide(strength) {
    const power = Math.min(1, 0.25 + strength / 8);
    burst(0.1, 0.35 * power, 1500 + 500 * power, 1.4);
    blip(220 - 60 * power, 0.11, 'triangle', 0.22 * power, 110);
  },
  board() {
    burst(0.12, 0.2, 340, 0.8);
  },
  hog() {
    blip(240, 0.16, 'sawtooth', 0.1, 150);
    blip(180, 0.18, 'sawtooth', 0.08, 110, 0.12);
  },
  score() {
    blip(523.25, 0.22, 'triangle', 0.18);
    blip(659.25, 0.22, 'triangle', 0.18, null, 0.1);
    blip(783.99, 0.32, 'triangle', 0.2, null, 0.2);
    blip(1046.5, 0.45, 'sine', 0.13, null, 0.3);
  },
  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => blip(f, 0.35, 'triangle', 0.18, null, i * 0.11));
  },
  sweep(on) {
    const ctx = ensure();
    if (!ctx) return;
    try {
      if (on && !muted) {
        if (!sweepNodes) {
          const src = noise();
          src.loop = true;
          const filter = ctx.createBiquadFilter();
          filter.type = 'bandpass';
          filter.frequency.value = 1900;
          filter.Q.value = 0.7;
          const g = ctx.createGain();
          g.gain.value = 0.0001;
          src.connect(filter);
          filter.connect(g);
          g.connect(master);
          src.start();
          sweepNodes = { src, filter, g };
        }
        sweepNodes.g.gain.cancelScheduledValues(ctx.currentTime);
        sweepNodes.g.gain.setTargetAtTime(0.17, ctx.currentTime, 0.05);
        sweepNodes.filter.frequency.setTargetAtTime(1700, ctx.currentTime, 0.1);
      } else if (sweepNodes) {
        sweepNodes.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
      }
    } catch {
      /* ignore */
    }
  },
};
