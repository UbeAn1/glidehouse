// config.js - shared constants: sheet geometry, physics tuning, power mapping, palette and layout.

export const SHEET = {
  width: 4.75,
  length: 46,
  houseR: 1.83,
  stoneR: 0.145,
  mass: 1,
};

// Standard sheet markings in metres along the length (y grows from the top house to the bottom house).
export const LINES = {
  topBack: 1.83,
  topTee: 3.66,
  topHog: 10.06,
  bottomHog: 35.94,
  bottomTee: 42.34,
  bottomBack: 44.17,
  releaseUp: 45.02,
  releaseDown: 0.98,
};

export const TOTAL_ENDS = 8;
export const STONES_PER_TEAM = 8;

// Fixed-step physics (seconds) and tuning. Distances are metres, speeds m/s.
export const PHYS = {
  step: 1 / 120,
  friction: 1.15,        // base sliding deceleration (m/s^2)
  dragK: 0.0028,         // quadratic drag coefficient (1/m)
  gripFrictionMult: 2.0, // "friction doubles" inside a grip zone
  gripCurlMult: 0.25,    // grip zones flatten the curl
  sweepFrictionMult: 0.95, // compounding over a full slide this adds about 2 m
  sweepCurlMult: 0.45,   // sweeping flattens the curl by roughly half
  sweepRamp: 4.5,        // how fast the sweep meter fills per second
  curlAcc: 0.30,         // lateral curl acceleration at low speed (m/s^2)
  curlVRef: 2.2,         // higher speed -> smaller curl acceleration
  restitution: 0.85,     // stone-stone normal restitution
  wallRestitution: 0.70, // side board bounce
  stopSpeed: 0.04,
  maxSlideSeconds: 34,
};

// Power 0..1 maps to release speed through a weight curve: fine control around draw weight
// (45-75%), a coarse region for short/hogged throws and a steep takeout region above 75%.
export const SHOT = {
  knots: [
    [0.0, 2.4],
    [0.45, 9.7],
    [0.75, 11.3],
    [1.0, 15.2],
  ],
  maxAngleDeg: 4.5,
  chargeRate: 0.5,       // power gained per second while holding (full meter in 2 s)
  minPower: 0.06,
  previewSeconds: 34,
};

// House ring radii: blue, white, red, white, button.
export const RINGS = [
  { r: 1.83, fill: '#2f6fd0', stroke: '#1c4f9c' },
  { r: 1.22, fill: '#f4f8fd', stroke: '#c3d5ea' },
  { r: 0.61, fill: '#e23b36', stroke: '#b42a27' },
  { r: 0.30, fill: '#f7fbff', stroke: '#c3d5ea' },
  { r: 0.15, fill: '#ffffff', stroke: '#2f6fd0' },
];

export const TEAM_INFO = {
  RED: {
    name: 'RED',
    full: 'RED EMBER',
    dark: '#9f2414',
    main: '#e2482b',
    bright: '#ff7a4d',
    shine: '#ffd0b8',
    css: '#ff6a45',
  },
  BLUE: {
    name: 'BLUE',
    full: 'BLUE TIDE',
    dark: '#164680',
    main: '#2382d6',
    bright: '#4fb8ff',
    shine: '#c4ecff',
    css: '#4fb8ff',
  },
};

export const VIEW = {
  logicalW: 1280,
  logicalH: 720,
  scale: 84,          // pixels per metre in the world camera
  sheetCx: 640,       // screen x of sheet centre line
  topBar: 64,
  bottomBar: 86,
  leftPanel: { x: 22, y: 82, w: 398, h: 552 },
  rightPanel: { x: 860, y: 82, w: 398, h: 552 },
  aimCamOffset: 2.6,   // camera sits this far ahead of the release stone
  houseCamOffset: 1.15, // camera rests between the tee and the front of the house
};

export const COLORS = {
  bg: '#07101f',
  panel: 'rgba(10, 22, 42, 0.86)',
  panelEdge: 'rgba(126, 186, 255, 0.22)',
  panelEdgeHot: 'rgba(255, 196, 92, 0.55)',
  text: '#eaf3ff',
  dim: '#8ba6c9',
  gold: '#ffc65c',
  iceTop: '#f2f9ff',
  iceMid: '#dcecf9',
  iceBottom: '#eef7ff',
  gripTint: '#ffcc66',
  gripText: '#8a5a00',
};

export const FONT = 'system-ui, "Segoe UI", Arial, sans-serif';
