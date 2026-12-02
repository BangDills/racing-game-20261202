// Every tuning number and every fixed piece of art data lives here: track shape,
// car specifications, physics constants and the dusk-desert palette.

export const VIEW = { width: 1280, height: 720 };

export const TRACK_WIDTH = 20;
export const RUNOFF = 13; // gravel between kerb and barrier
export const LAPS = 3;

// Clockwise-as-driven loop, in world units (y grows down). The shape is the
// point: a long start straight, a fast right sweep, an S kink on the top
// plateau, a tight hairpin at the far west end, then a final right-hander that
// dumps you straight onto the start-finish line.
export const TRACK_POINTS = [
  { x: 180, y: 300 },
  { x: 430, y: 300 },
  { x: 620, y: 292 },
  { x: 742, y: 262 },
  { x: 812, y: 196 },
  { x: 824, y: 108 },
  { x: 786, y: 36 },
  { x: 690, y: -6 },
  { x: 540, y: -30 },
  { x: 380, y: -44 },
  { x: 246, y: -22 },
  { x: 150, y: -78 },
  { x: 66, y: -22 },
  { x: -20, y: -54 },
  { x: -130, y: -112 },
  { x: -300, y: -146 },
  { x: -440, y: -136 },
  { x: -536, y: -78 },
  { x: -566, y: 16 },
  { x: -522, y: 106 },
  { x: -430, y: 146 },
  { x: -300, y: 150 },
  { x: -180, y: 170 },
  { x: -108, y: 226 },
  { x: -40, y: 300 },
];

export const PALETTE = {
  skyTop: '#150e28',
  skyMid: '#4a2550',
  skyLow: '#c4623c',
  sun: '#ffd08a',
  sand: '#c88a52',
  sandDark: '#a96c3f',
  sandLight: '#e0ad72',
  asphalt: '#2b2434',
  asphaltLight: '#393044',
  asphaltEdge: '#57506a',
  kerbA: '#ff3f7f',
  kerbB: '#ffe6c2',
  barrier: '#12b6a6',
  barrierDark: '#0a7d74',
  runoff: '#8d5f45',
  line: '#f7efe2',
  ink: '#171021',
  amber: '#ffc24b',
  red: '#ff4b4b',
  green: '#57e37b',
  hudBg: 'rgba(20, 13, 32, 0.78)',
  hudEdge: 'rgba(255, 194, 75, 0.55)',
  player: '#ffd23f',
};

// Silhouette classes for the renderer: 0 long-nose prototype, 1 wide-wing
// GT, 2 short stubby buggy.
export const CAR_SPECS = [
  {
    name: 'VESPER',
    livery: '#ffd23f',
    trim: '#2a1d3a',
    body: 0,
    top: 61.5,
    accel: 12.4,
    brake: 27,
    grip: 25.5,
    length: 5.6,
    width: 2.3,
  },
  {
    name: 'MANTA',
    livery: '#2fd8c8',
    trim: '#0b2b34',
    body: 0,
    top: 64.5,
    accel: 11.2,
    brake: 25,
    grip: 24.2,
    length: 5.8,
    width: 2.2,
  },
  {
    name: 'KESTREL',
    livery: '#ff6b4a',
    trim: '#33161a',
    body: 2,
    top: 58.8,
    accel: 13.8,
    brake: 28.5,
    grip: 27.2,
    length: 4.9,
    width: 2.15,
  },
  {
    name: 'RHINO',
    livery: '#a06bff',
    trim: '#1d1330',
    body: 1,
    top: 63.4,
    accel: 11.6,
    brake: 26,
    grip: 24.0,
    length: 5.6,
    width: 2.5,
  },
  {
    name: 'WISP',
    livery: '#f2f0e6',
    trim: '#242033',
    body: 2,
    top: 60.4,
    accel: 12.9,
    brake: 26.5,
    grip: 26.0,
    length: 5.0,
    width: 2.1,
  },
  {
    name: 'SABRE',
    livery: '#7cf05a',
    trim: '#1e2c17',
    body: 1,
    top: 62.6,
    accel: 11.9,
    brake: 25.5,
    grip: 24.8,
    length: 5.6,
    width: 2.45,
  },
];

export const PHYSICS = {
  rollingDrag: 0.00043, // times v^2
  coastDrag: 0.55, // per second, off throttle
  brakeBleed: 0.7,
  steerRate: 5.5, // steering input units per second
  steerReturn: 8.0,
  handbrakeGrip: 0.34,
  offTrackGrip: 0.35,
  offTrackDrag: 2.6,
  gravelDrag: 4.6,
  lateralGrip: 7.4, // lateral velocity bleed, per second
  latAccel: 36,
  wallLat: 12.6, // distance from centre where the barrier sits
  slipstreamRange: 62,
  slipstreamGain: 0.16,
};

export const STEP = 1 / 120;
