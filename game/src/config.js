// Floodlight Cup — every tuning number and colour in one place.
// The pitch is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The pitch rectangle, inside the stands. Goals sit on its left/right edges. */
export const PITCH = { x: 90, y: 84, width: 1100, height: 552 };

/** Goal mouth: centred vertically on each end line. */
export const GOAL = { halfHeight: 62, depth: 26 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** A full match, in seconds of play. */
export const MATCH_SECONDS = 120;

/** Seconds the GOAL! banner holds play after a goal, before the next kickoff. */
export const CELEBRATION_SECONDS = 2.5;

export const BALL = { radius: 9, friction: 0.985, maxSpeed: 980, dribbleOffset: 24 };

export const PLAYER = {
  radius: 15,
  /** The controlled striker's top speed; AI players run a touch slower. */
  speed: 300,
  aiSpeed: 268,
  keeperSpeed: 360,
  /** How hard a shot leaves the foot, and how far a pass travels. */
  shotPower: 660,
  passPower: 520,
  /** A tackle steals the ball when the defender gets this close to the carrier. */
  tackleRange: 24,
};

export const TEAMS = {
  home: { name: 'Ember FC', short: 'EMB', colour: '#e5484d', dark: '#8f1f26', trim: '#ffd166' },
  away: { name: 'Harbor Utd', short: 'HAR', colour: '#3b82f6', dark: '#1d4ed8', trim: '#eef1f5' },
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
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result (biggest winning margin) is kept between visits. */
export const BEST_KEY = 'floodlight-cup.best';
