// Sunday League Chaos — constants, teams and pitch geometry.
// One file, one job: every number the rest of the game agrees on lives here.

export const CANVAS_W = 960;
export const CANVAS_H = 640;

// The pitch sits inside the stands; the HUD bar lives above it.
export const PITCH = { x: 70, y: 104, w: 820, h: 476 };
export const GOAL_MOUTH = 132; // height of the goal opening, in pixels
export const GOAL_DEPTH = 18;  // how far the net sticks out past the line
export const POST_R = 5;

export const MATCH_SECONDS = 120;   // a full Sunday-league match, two minutes
export const HALF_SECONDS = 60;     // halftime when 60 seconds are left

export const BALL_R = 8;
export const PLAYER_R = 12;
export const GK_R = 13;

export const BASE_SPEED = 2.7;
export const SPRINT_SPEED = 3.9;
export const SPRINT_DRAIN = 0.55;   // stamina lost per frame while sprinting
export const SPRINT_REGEN = 0.22;   // stamina regained per frame otherwise

export const BALL_FRICTION = 0.985; // per frame, on grass
export const BALL_STOP = 0.12;      // below this speed the ball is still
export const SHOT_POWER = 12.5;
export const PASS_POWER = 7.5;
export const DRIBBLE_PUSH = 0.55;   // how hard a dribbling player nudges the ball

export const TEAMS = {
  home: {
    key: 'home',
    name: 'MUDLARKS FC',
    short: 'MUD',
    shirt: '#e23b2e',
    trim: '#ffd23f',
    shorts: '#7a1d14',
    skin: ['#f2c89b', '#c98d5f', '#8a5a3b'],
    names: ['Gaz', 'Dave', 'Big Kev'],
    attackDir: 1, // home attacks the right-hand goal
  },
  away: {
    key: 'away',
    name: 'THE PIGEONS',
    short: 'PGN',
    shirt: '#2b6fe0',
    trim: '#ffffff',
    shorts: '#12294f',
    skin: ['#f2c89b', '#c98d5f', '#8a5a3b'],
    names: ['Pete', 'Stavros', 'Nobby'],
    attackDir: -1, // away attacks the left-hand goal
  },
};

// Formation spots, as fractions of the pitch, for each team's own half.
// Index 0 is the goalkeeper, 1 and 2 are the outfielders.
export const FORMATION = [
  { x: 0.06, y: 0.50 },
  { x: 0.30, y: 0.28 },
  { x: 0.30, y: 0.72 },
];

// Deterministic random numbers, so a staged screenshot renders the same
// mud, crowd and rain every time it is taken.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function fmtClock(secondsLeft) {
  const s = Math.max(0, Math.ceil(secondsLeft));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}
