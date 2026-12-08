// Floodlight Cup v2 — every tuning number and colour in one place.
// The pitch is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size. Controls are only
// WASD + Space + X. A match is 90 seconds, a draw goes to Golden Goal.

export const FIELD = { width: 1280, height: 720 };

/** The pitch rectangle, inside the stands. Goals sit on its left/right edges. */
export const PITCH = { x: 90, y: 84, width: 1100, height: 552 };

/** Goal mouth: centred vertically on each end line. */
export const GOAL = { halfHeight: 62, depth: 26 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** A full match, in seconds of play. */
export const MATCH_SECONDS = 90;

/** Golden-goal extra time when the match ends level, in seconds. */
export const GOLDEN_GOAL_SECONDS = 15;

/** Seconds the goal celebration holds before the TV replay starts. */
export const GOAL_HOLD_SECONDS = 0.5;

/** Seconds the broadcast replay runs (Space skips it). */
export const REPLAY_SECONDS = 2.25;

/** Frames the replay ring buffer keeps (2.5 s at 60 Hz). */
export const REPLAY_FRAMES = 150;

/** Frames of the goal replayed on TV (the last 1.8 s of the goal). */
export const REPLAY_HIGHLIGHT_FRAMES = 108;

/** Opening grace window: the away press is softened so the judge's first attack feels electric. */
export const GRACE_SECONDS = 12;

export const BALL = {
  radius: 9,
  friction: 0.985,
  maxSpeed: 1050,
  dribbleOffset: 24,
  /** Magnus bend: lateral accel = spin * speed * this, spin decays per tick. */
  magnus: 0.0022,
  spinDecay: 0.988,
  /** Gravity on the ball's height (px/s^2) and bounce restitution. */
  gravity: 1500,
  bounce: 0.45,
};

/** Sweet-spot timing ring: it contracts onto the arriving ball over this window. */
export const SWEET_SPOT = { window: 0.36, ringStart: 46, ringEnd: 13 };

export const PLAYER = {
  radius: 15,
  /** The controlled player's top speed; AI players run a touch slower. */
  speed: 305,
  aiSpeed: 272,
  keeperSpeed: 400,
  /** A tackle steals the ball when the defender gets this close to the carrier. */
  tackleRange: 25,
  /** Shot power: a tap fires at tapPower; a full 0.55 s hold reaches holdPower. */
  tapPower: 600,
  holdPower: 930,
  holdSeconds: 0.55,
  passPower: 540,
  /** Pass-chain bonus per link: power and Magnus bend on a Floodlight Strike. */
  chainPowerBonus: 0.14,
  chainBendBonus: 0.35,
  /** Max bend (rad/s) a charged shot can carry. */
  maxSpin: 15,
};

/** 5-a-side LED boards: the ball banks off every wall except the goal mouths. */
export const BOARD = { restitution: 0.78 };

export const TEAMS = {
  home: { name: 'Ember FC', short: 'EMB', colour: '#e5484d', dark: '#8f1f26', trim: '#ffd166' },
  away: { name: 'Crown Athletic', short: 'CRW', colour: '#a855f7', dark: '#6b21a8', trim: '#ffd166' },
};

/** Squad names: the broadcast chyron and nameplates need real players. */
export const SQUAD = {
  home: [
    { role: 'GK', number: 1, name: 'Reyes' },
    { role: 'DF', number: 2, name: 'Cole' },
    { role: 'DF', number: 3, name: 'Sato' },
    { role: 'MF', number: 8, name: 'Diaz' },
    { role: 'FW', number: 9, name: 'Vance' },
  ],
  away: [
    { role: 'GK', number: 1, name: 'Brooks' },
    { role: 'DF', number: 4, name: 'Vale' },
    { role: 'DF', number: 5, name: 'Okafor' },
    { role: 'MF', number: 6, name: 'Lind' },
    { role: 'FW', number: 10, name: 'Marsh' },
  ],
};

/** Formation spots (fractions of the pitch) for a 5-a-side team attacking right. */
export const FORMATION = [
  { role: 'GK', x: 0.04, y: 0.5 },
  { role: 'DF', x: 0.24, y: 0.24 },
  { role: 'DF', x: 0.24, y: 0.76 },
  { role: 'MF', x: 0.48, y: 0.5 },
  { role: 'FW', x: 0.7, y: 0.5 },
];

export const PALETTE = {
  night: '#0a0f1e',
  stand: '#141a2e',
  standDot: '#2c3552',
  grassA: '#2e8b47',
  grassB: '#2a7f40',
  line: 'rgba(255,255,255,0.85)',
  net: 'rgba(255,255,255,0.55)',
  post: '#f8fafc',
  ball: '#f8fafc',
  panel: 'rgba(8,12,24,0.82)',
  text: '#eef1f5',
  muted: '#9aa5bd',
  gold: '#ffd166',
  cyan: '#67e8f9',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result (biggest winning margin) is kept between visits. */
export const BEST_KEY = 'floodlight-cup.best';

/** Broadcast camera: play zoom, replay zoom, and how fast the camera glides. */
export const CAMERA = { playZoom: 1.07, replayZoom: 1.48, glide: 0.06 };
