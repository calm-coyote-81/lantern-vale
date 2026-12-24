// Lantern Vale: The Sunken Bell — shared constants, palette and game state.
// Everything in the vale is generated from one seed, so every keeper who
// opens the game walks the same hills, roads and river bend.

export const WORLD_W = 160;
export const WORLD_H = 160;
export const TILE_W = 64;          // isometric diamond width at zoom 1
export const TILE_H = 32;          // isometric diamond height at zoom 1
export const WORLD_SEED = 20261224;

export const VIEW_W = 1280;
export const VIEW_H = 720;

// The named places of the vale. Coordinates are in tile units; x grows
// east, y grows south. Roads, the quest route and both maps all read
// their geography from this one table.
export const LANDMARKS = {
  village:    { x: 36,  y: 98,  name: 'Lantern Village', short: 'Village',  icon: '⌂' },
  mill:       { x: 58,  y: 72,  name: 'Old Mill',        short: 'Old Mill', icon: '✳' },
  bridge:     { x: 84,  y: 64,  name: 'Stonebridge',     short: 'Bridge',   icon: '⌒' },
  castle:     { x: 112, y: 46,  name: 'Ember Castle',    short: 'Castle',   icon: '♜' },
  harbor:     { x: 126, y: 92,  name: 'Gull Harbor',     short: 'Harbor',   icon: '⚓' },
  lighthouse: { x: 136, y: 112, name: 'Beacon Light',    short: 'Beacon',   icon: '✦' },
  circle:     { x: 92,  y: 126, name: 'Sunken Bell',     short: 'Bell',     icon: '♪' },
};

// Road network as polylines of waypoints. The dirt tracks are painted by
// measuring every tile's distance to these segments, and the quest route
// dots walk along the same lines, so the road you see is the road you follow.
export const ROADS = [
  // village -> mill -> stonebridge -> castle (the festival road)
  [[36, 98], [44, 88], [52, 80], [58, 72], [66, 68], [76, 65], [84, 64], [94, 58], [104, 51], [112, 46]],
  // castle -> harbor -> lighthouse (the coast road)
  [[112, 46], [118, 60], [122, 76], [126, 92], [131, 102], [136, 112]],
  // village -> stone circle (the bell path)
  [[36, 98], [48, 108], [62, 116], [78, 122], [92, 126]],
  // stonebridge -> stone circle (the river path)
  [[84, 64], [86, 82], [88, 100], [90, 114], [92, 126]],
  // harbor -> stone circle (the shore path)
  [[126, 92], [116, 106], [104, 118], [92, 126]],
  // village lanes
  [[28, 104], [36, 98], [44, 94]],
  [[36, 90], [36, 98], [36, 106]],
];

// Where the three festival lanterns wait to be collected.
export const LANTERN_SPOTS = [
  { x: 60.5, y: 74.5, place: 'the Old Mill', taken: false },
  { x: 109.5, y: 50.5, place: 'Ember Castle gate', taken: false },
  { x: 133.5, y: 109.5, place: 'Beacon Light', taken: false },
];

export const PALETTE = {
  ink: '#2b2118',
  parchment: '#f3e2bb',
  parchmentDark: '#d9bc82',
  gold: '#f2b544',
  ember: '#e2693a',
  teal: '#2e7d74',
  cloak: '#b8452f',
  cloakDark: '#8c2f22',
  cream: '#fff6e0',
};

// A tiny deterministic random generator (mulberry32). World building and
// decoration use it so the vale is identical on every visit.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Hash-based value noise helpers for terrain. smoothNoise gives rolling
// hills; fbm stacks a few octaves for a less regular skyline.
export function hash2(x, y) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + WORLD_SEED;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

export function smoothNoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x, y, octaves = 4) {
  let sum = 0, amp = 0.55, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * smoothNoise(x * freq, y * freq);
    norm += amp; amp *= 0.5; freq *= 2.1;
  }
  return sum / norm;
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);

// Blend two #rrggbb colours; used for terrain shading and day-cycle tints.
export function mixColor(c1, c2, t) {
  const p = (c, i) => parseInt(c.slice(i, i + 2), 16);
  const r = Math.round(lerp(p(c1, 1), p(c2, 1), t));
  const g = Math.round(lerp(p(c1, 3), p(c2, 3), t));
  const b = Math.round(lerp(p(c1, 5), p(c2, 5), t));
  return `rgb(${r},${g},${b})`;
}

// The whole mutable game state lives in one object so every module can
// read it without circular imports. main.js owns the loop that mutates it.
export const state = {
  started: false,
  paused: false,
  showMap: false,
  showHelp: false,
  won: false,
  muted: false,
  shot: null,              // screenshot staging name, or null in real play
  time: 0,                 // seconds since load (animation clock)
  playTime: 0,             // seconds since the keeper set out
  dayPhase: 0.32,          // 0 midnight, 0.25 dawn, 0.5 noon, 0.75 dusk
  zoom: 1,
  camera: { x: LANDMARKS.village.x, y: LANDMARKS.village.y },
  player: {
    x: 36, y: 101, vx: 0, vy: 0, facing: 1, walkPhase: 0,
    moving: false, riding: false, stamina: 1, name: 'Keeper',
  },
  cart: { x: 32.6, y: 102.8, facing: 1, wheelPhase: 0 },
  questStage: 0,           // 0 talk, 1 lanterns, 2 circle, 3 ring, 4 done
  lanternsHeld: 0,
  lanternsPlaced: 0,
  coins: 0,
  dialogue: null,          // { speaker, lines, index, onDone }
  toast: null,             // { text, until }
  clickTarget: null,       // { x, y } walk-to marker from the mouse
  particles: [],
  fireflies: [],
  birds: [],
  clouds: [],
  prompt: '',              // contextual "E Talk" style hint for the HUD
};

export function toast(text, seconds = 3.2) {
  state.toast = { text, until: state.time + seconds };
}
