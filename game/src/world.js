// World generation for Lantern Vale: terrain, river, roads, buildings,
// trees, villagers and collectibles — all derived from the shared seed.

import {
  WORLD_W, WORLD_H, LANDMARKS, ROADS, LANTERN_SPOTS, state,
  makeRng, fbm, hash2, clamp, lerp, dist,
} from './config.js';

export const TILE = {
  DEEP: 0, SHALLOW: 1, BEACH: 2, GRASS: 3, MEADOW: 4, FLOWER: 5,
  FOREST_FLOOR: 6, ROCK: 7, SNOW: 8, FARM: 9, FARM_GOLD: 10,
  ROAD: 11, PLAZA: 12, BRIDGE: 13, SAND_PATH: 14,
};

export const tiles = new Array(WORLD_W * WORLD_H);
export const objects = [];   // trees, houses, lamps, boats... drawn in depth order
export const solids = [];    // {x,y,r} circular blockers (buildings, stones)
export const npcs = [];
export const acorns = [];

const rng = makeRng(987654321);

// The river wanders down the middle of the vale; Stonebridge crosses it
// where the festival road meets the water.
export function riverCenterX(y) {
  return 84 + Math.sin(y * 0.045) * 5 + Math.sin(y * 0.013 + 1.7) * 3;
}

// The eastern coastline curves in and out like a held breath.
export function coastX(y) {
  return 141 + Math.sin(y * 0.05 + 0.6) * 4 + Math.sin(y * 0.017) * 3;
}

function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1);
  return dist(px, py, ax + dx * t, ay + dy * t);
}

export function distanceToRoad(x, y) {
  let best = Infinity;
  for (const line of ROADS) {
    for (let i = 0; i < line.length - 1; i++) {
      const d = distanceToSegment(x, y, line[i][0], line[i][1], line[i + 1][0], line[i + 1][1]);
      if (d < best) best = d;
    }
  }
  return best;
}

// Raw elevation before flattening around places people actually live.
function rawElevation(x, y) {
  let e = 0.55 + fbm(x * 0.018, y * 0.018) * 0.9;
  // Two mountain shoulders guard the north of the vale.
  const nw = dist(x, y, 16, 14);
  const ne = dist(x, y, 142, 12);
  e += Math.max(0, 1 - nw / 46) ** 2 * 3.4;
  e += Math.max(0, 1 - ne / 44) ** 2 * 3.2;
  e += Math.max(0, 1 - dist(x, y, 30, 138) / 34) ** 2 * 1.5;   // south-west hills
  // Ember Castle stands on its own proud hill.
  const c = LANDMARKS.castle;
  e += Math.max(0, 1 - dist(x, y, c.x, c.y) / 20) ** 2 * 1.5;
  // The land shelves down into the eastern sea.
  const coast = coastX(y);
  if (x > coast - 14) e = lerp(e, -0.9, clamp((x - (coast - 14)) / 16, 0, 1));
  if (y > 148) e = lerp(e, -0.6, clamp((y - 148) / 12, 0, 1)); // southern shore
  // Carve the river channel.
  const rd = Math.abs(x - riverCenterX(y));
  if (rd < 4.2) e = lerp(-0.75, e, clamp((rd - 1.6) / 2.6, 0, 1));
  // A still lake south of the bell path, fringed with reeds.
  const lake = ((x - 64) / 11) ** 2 + ((y - 136) / 7) ** 2;
  if (lake < 1.6) e = lerp(-0.7, e, clamp((lake - 0.7) / 0.9, 0, 1));
  return e;
}

// Places that need level ground: village green, mill yard, castle court,
// harbor quay, lighthouse point and the stone circle.
const FLATTENS = [
  { ...LANDMARKS.village, r: 13, e: 0.78 },
  { ...LANDMARKS.mill, r: 8, e: 0.92 },
  { ...LANDMARKS.castle, r: 10, e: 2.05 },
  { ...LANDMARKS.harbor, r: 9, e: 0.42 },
  { ...LANDMARKS.lighthouse, r: 8, e: 0.55 },
  { ...LANDMARKS.circle, r: 10, e: 0.82 },
  { x: 84, y: 64, r: 7, e: 0.85 },
];

function elevationAt(x, y) {
  let e = rawElevation(x, y);
  for (const f of FLATTENS) {
    const d = dist(x, y, f.x, f.y);
    if (d < f.r) e = lerp(f.e, e, clamp((d - f.r * 0.55) / (f.r * 0.45), 0, 1) ** 1.5);
  }
  // Roads are graded smooth so the cart does not bounce over every hillock.
  const rd = distanceToRoad(x, y);
  if (rd < 2.4 && e > 0.1) {
    const graded = Math.round(e * 4) / 4;
    e = lerp(graded, e, clamp(rd / 2.4, 0, 1) * 0.7);
  }
  return e;
}

function classifyTile(x, y, e) {
  const roadD = distanceToRoad(x, y);
  const onBridge = Math.abs(y - 64) <= 1.6 && Math.abs(x - riverCenterX(y)) < 4.6;
  if (onBridge) return TILE.BRIDGE;
  if (e < -0.25) return TILE.DEEP;
  if (e < 0.08) return TILE.SHALLOW;
  if (e < 0.3) return TILE.BEACH;
  if (roadD < 1.05) return TILE.ROAD;
  const v = LANDMARKS.village;
  if (dist(x, y, v.x, v.y) < 4.6) return TILE.PLAZA;
  // Chequered farm plots south and west of the village.
  const inFarm = x > 18 && x < 33 && y > 104 && y < 118;
  if (inFarm && roadD > 1.4) {
    const plot = (Math.floor(x / 5) + Math.floor(y / 4)) % 2;
    return plot ? TILE.FARM : TILE.FARM_GOLD;
  }
  if (e > 2.55) return TILE.SNOW;
  if (e > 1.95) return TILE.ROCK;
  const forest = fbm(x * 0.03 + 40, y * 0.03 + 9);
  const flowers = fbm(x * 0.045 + 90, y * 0.045 + 31);
  if (forest > 0.62 && e < 1.8) return TILE.FOREST_FLOOR;
  if (flowers > 0.66) return TILE.FLOWER;
  if (fbm(x * 0.06 + 7, y * 0.06 + 3) > 0.58) return TILE.MEADOW;
  return TILE.GRASS;
}

export function tileAt(x, y) {
  const xi = clamp(Math.floor(x), 0, WORLD_W - 1);
  const yi = clamp(Math.floor(y), 0, WORLD_H - 1);
  return tiles[yi * WORLD_W + xi];
}

// Bilinear ground height, so walkers glide over slopes instead of stepping.
export function groundHeight(x, y) {
  const x0 = clamp(Math.floor(x), 0, WORLD_W - 2);
  const y0 = clamp(Math.floor(y), 0, WORLD_H - 2);
  const fx = clamp(x - x0, 0, 1), fy = clamp(y - y0, 0, 1);
  const a = tiles[y0 * WORLD_W + x0].elev, b = tiles[y0 * WORLD_W + x0 + 1].elev;
  const c = tiles[(y0 + 1) * WORLD_W + x0].elev, d = tiles[(y0 + 1) * WORLD_W + x0 + 1].elev;
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fy);
}

export function isWalkable(x, y, riding = false) {
  if (x < 2 || y < 2 || x > WORLD_W - 3 || y > WORLD_H - 3) return false;
  const t = tileAt(x, y);
  if (t.type === TILE.DEEP || t.type === TILE.SHALLOW) return false;
  if (t.elev > 2.35) return false;                 // too steep to climb
  if (riding && t.elev > 1.9) return false;        // the horse refuses cliffs
  for (const s of solids) {
    if (dist(x, y, s.x, s.y) < s.r) return false;
  }
  return true;
}

function addObject(kind, x, y, opts = {}) {
  const o = { kind, x, y, seed: rng(), scale: 0.85 + rng() * 0.4, ...opts };
  objects.push(o);
  return o;
}

function addSolid(x, y, r) { solids.push({ x, y, r }); }

// --- The village: a ring of cottages around the green -------------------
function buildVillage() {
  const v = LANDMARKS.village;
  const houses = [
    { dx: -6, dy: -4, w: 3.4, h: 2.6, roof: '#a84a32', wall: '#f0dcb4', label: 'Inn' },
    { dx: 5, dy: -5, w: 3, h: 2.4, roof: '#7d4a2d', wall: '#e8d3a8' },
    { dx: -7, dy: 2, w: 2.8, h: 2.3, roof: '#96502f', wall: '#f4e4c0' },
    { dx: 6.5, dy: 3, w: 3.1, h: 2.5, roof: '#b0563a', wall: '#ecd8ae', label: 'Bakery' },
    { dx: -3.5, dy: -7.5, w: 2.7, h: 2.2, roof: '#6e5a3a', wall: '#e2cfa4' },
    { dx: 2.5, dy: 7, w: 2.9, h: 2.3, roof: '#8c4a34', wall: '#f0dcb4' },
    { dx: -8, dy: -8, w: 2.6, h: 2.1, roof: '#7d4a2d', wall: '#e8d3a8' },
    { dx: 9, dy: -1, w: 2.7, h: 2.2, roof: '#a84a32', wall: '#f4e4c0' },
  ];
  for (const h of houses) {
    addObject('house', v.x + h.dx, v.y + h.dy, h);
    addSolid(v.x + h.dx, v.y + h.dy, Math.max(h.w, h.h) * 0.52);
  }
  addObject('well', v.x - 1.5, v.y + 1.5);
  addSolid(v.x - 1.5, v.y + 1.5, 0.9);
  addObject('stall', v.x + 3.2, v.y - 1.8, { canopy: '#c9553e' });
  addObject('stall', v.x - 4.2, v.y - 2.4, { canopy: '#2e7d74' });
  addObject('stall', v.x + 1.8, v.y + 4.4, { canopy: '#e0a83c' });
  addObject('signpost', v.x + 4.6, v.y + 1.2, { text: 'Mill →' });
  addObject('signpost', v.x - 2.8, v.y + 5.6, { text: 'Bell ↓' });
  // Lantern posts ring the green — the village earns its name at dusk.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.4;
    addObject('lamp', v.x + Math.cos(a) * 5.4, v.y + Math.sin(a) * 5.4);
  }
  // Fences and hay bales around the farm plots.
  for (let x = 19; x <= 32; x += 1.6) addObject('fence', x, 103.6);
  for (let i = 0; i < 6; i++) addObject('hay', 20 + rng() * 12, 106 + rng() * 10);
  for (let i = 0; i < 5; i++) addObject('crate', v.x - 5 + rng() * 10, v.y - 4 + rng() * 8);
}

function buildLandmarks() {
  const m = LANDMARKS.mill;
  addObject('mill', m.x, m.y);
  addSolid(m.x, m.y, 2.1);
  addObject('lamp', m.x + 2.6, m.y + 2.2);
  addObject('signpost', m.x - 2.4, m.y + 2.8, { text: 'Bridge →' });
  for (let i = 0; i < 4; i++) addObject('hay', m.x - 4 + rng() * 8, m.y + 3 + rng() * 3);

  const b = LANDMARKS.bridge;
  addObject('bridge', b.x, b.y);
  addObject('lamp', b.x - 4.4, b.y - 1.8);
  addObject('lamp', b.x + 4.4, b.y + 1.8);
  addObject('signpost', b.x - 5.4, b.y + 1.6, { text: 'Castle →' });

  const c = LANDMARKS.castle;
  addObject('castle', c.x, c.y);
  addSolid(c.x, c.y, 4.4);
  addObject('lamp', c.x - 3.4, c.y + 4.6);
  addObject('lamp', c.x + 3.4, c.y + 4.6);
  addObject('banner', c.x - 4.6, c.y + 3.4);
  addObject('banner', c.x + 4.6, c.y + 3.4);

  const h = LANDMARKS.harbor;
  addObject('pier', h.x + 3, h.y);
  addObject('boat', h.x + 7.5, h.y - 2.5, { sail: '#f3e2bb' });
  addObject('boat', h.x + 8.5, h.y + 2.8, { sail: '#c9553e' });
  addObject('house', h.x - 3.5, h.y - 3, { w: 3, h: 2.4, roof: '#2e6d74', wall: '#e8dcc0', label: 'Fishery' });
  addSolid(h.x - 3.5, h.y - 3, 1.7);
  addObject('house', h.x - 4, h.y + 3.4, { w: 2.7, h: 2.2, roof: '#7d4a2d', wall: '#f0dcb4' });
  addSolid(h.x - 4, h.y + 3.4, 1.5);
  for (let i = 0; i < 6; i++) addObject('crate', h.x - 1 + rng() * 4, h.y - 3 + rng() * 6);
  addObject('lamp', h.x + 1.5, h.y - 2);

  const l = LANDMARKS.lighthouse;
  addObject('lighthouse', l.x, l.y);
  addSolid(l.x, l.y, 1.8);
  addObject('lamp', l.x - 3, l.y + 2.4);
  addObject('signpost', l.x - 3.6, l.y - 1, { text: 'Beacon' });

  // The stone circle: nine weathered pillars around the sunken bell.
  const s = LANDMARKS.circle;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const px = s.x + Math.cos(a) * 4.6, py = s.y + Math.sin(a) * 4.6;
    addObject('pillar', px, py, { tall: 0.8 + hash2(i, 77) * 0.7, angle: a });
    addSolid(px, py, 0.55);
  }
  addObject('bell', s.x, s.y);
  addSolid(s.x, s.y, 1.5);
  addObject('lamp', s.x - 6, s.y + 3);
  addObject('lamp', s.x + 6, s.y - 3);
}

// Scatter trees, rocks, flowers and reeds wherever the land invites them.
function scatterNature() {
  for (let y = 3; y < WORLD_H - 3; y++) {
    for (let x = 3; x < WORLD_W - 3; x++) {
      const t = tiles[y * WORLD_W + x];
      const r = hash2(x * 3 + 11, y * 3 + 5);
      const nearPlace = Object.values(LANDMARKS).some((l) => dist(x, y, l.x, l.y) < 8.6);
      if (nearPlace || t.type === TILE.ROAD || t.type === TILE.BRIDGE) continue;
      if (t.type === TILE.FOREST_FLOOR && r < 0.42) {
        addObject(r < 0.26 ? 'pine' : 'oak', x + rng() * 0.7, y + rng() * 0.7);
      } else if (t.type === TILE.GRASS && r < 0.035) {
        addObject('oak', x + rng() * 0.7, y + rng() * 0.7);
      } else if (t.type === TILE.MEADOW && r < 0.05) {
        addObject('pine', x + rng() * 0.7, y + rng() * 0.7);
      } else if ((t.type === TILE.ROCK || t.type === TILE.SNOW) && r < 0.16) {
        addObject('rock', x + rng() * 0.7, y + rng() * 0.7);
      } else if (t.type === TILE.BEACH && r < 0.1) {
        addObject('reed', x + rng() * 0.7, y + rng() * 0.7);
      } else if (t.type === TILE.FLOWER && r < 0.3) {
        addObject('flowers', x + rng() * 0.8, y + rng() * 0.8);
      } else if (t.type === TILE.GRASS && r > 0.93) {
        addObject('bush', x + rng() * 0.7, y + rng() * 0.7);
      }
    }
  }
  // A guard of pines along the mountain feet.
  for (let i = 0; i < 260; i++) {
    const x = 4 + rng() * 152, y = 4 + rng() * 152;
    const t = tileAt(x, y);
    if (t.elev > 1.35 && t.elev < 2.3 && t.type !== TILE.ROAD &&
        !Object.values(LANDMARKS).some((l) => dist(x, y, l.x, l.y) < 7)) {
      addObject('pine', x, y);
    }
  }
}

// Golden acorns: forty small reasons to wander off the road.
function scatterAcorns() {
  let placed = 0, guard = 0;
  while (placed < 40 && guard++ < 4000) {
    const x = 8 + rng() * 140, y = 10 + rng() * 138;
    const t = tileAt(x, y);
    if (t.type === TILE.DEEP || t.type === TILE.SHALLOW || t.elev > 2.1) continue;
    if (distanceToRoad(x, y) > 7) continue;   // near-ish the roads, findable
    acorns.push({ x, y, taken: false, seed: rng() });
    placed++;
  }
}

function buildVillagers() {
  const v = LANDMARKS.village;
  const folk = [
    { name: 'Elder Mara', x: v.x + 1.2, y: v.y - 0.6, cloak: '#6d4a8c', elder: true,
      lines: [
        'Ah, Keeper. The vale is holding its breath tonight.',
        'The Sunken Bell must ring at dusk, or the lanterns go dark for a year.',
        'Fetch the three festival lanterns — mill, castle gate and beacon —',
        'then carry them to the stone circle and ring the bell. Go now!',
      ] },
    { name: 'Bram the Baker', x: v.x + 5, y: v.y + 1.5, cloak: '#2e7d74',
      lines: ['Fresh honey buns! Take the cart if your legs tire, Keeper.',
              'Roads are kinder to wheels than fields are.'] },
    { name: 'Pip', x: v.x - 3, y: v.y + 3.4, cloak: '#e0a83c',
      lines: ['I hid golden acorns all over the vale! Forty of them!',
              'Well... the squirrels helped. Find them all!'] },
    { name: 'Sister Wren', x: LANDMARKS.mill.x + 3, y: LANDMARKS.mill.y + 3, cloak: '#4a6d9c',
      lines: ['The mill sails turn best when the river is singing.',
              'Mind the bridge lamps — they mark the safe crossing.'] },
    { name: 'Captain Gull', x: LANDMARKS.harbor.x, y: LANDMARKS.harbor.y + 1, cloak: '#37505e',
      lines: ['Beacon light keeps my boats off the rocks, Keeper.',
              'Ring that bell and I will owe you a fish supper.'] },
    { name: 'Old Fenwick', x: LANDMARKS.circle.x - 5.5, y: LANDMARKS.circle.y + 4, cloak: '#5e5a3a',
      lines: ['Nine stones, one bell, and a keeper with a lantern.',
              'That is how it has always been done.'] },
  ];
  for (const f of folk) {
    npcs.push({
      ...f, homeX: f.x, homeY: f.y, tx: f.x, ty: f.y,
      walkPhase: rng() * 6, facing: 1, wait: rng() * 3, moving: false,
    });
  }
}

export function buildWorld() {
  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      const elev = elevationAt(x + 0.5, y + 0.5);
      tiles[y * WORLD_W + x] = {
        x, y, elev,
        type: classifyTile(x + 0.5, y + 0.5, elev),
        variant: hash2(x * 7 + 1, y * 7 + 2),
      };
    }
  }
  buildVillage();
  buildLandmarks();
  scatterNature();
  scatterAcorns();
  buildVillagers();
  // Festival lanterns glow where they wait.
  for (const spot of LANTERN_SPOTS) addObject('festivalLantern', spot.x, spot.y, { spot });
}

// The dotted guide route for the current objective: road waypoints from
// wherever the keeper stands to the goal, so the dots hug the real roads.
export function routeWaypoints(stage, lanternIndex) {
  const all = routeList(stage, lanternIndex);
  if (all.length < 2) return all;
  // Drop waypoints already behind the keeper, so the dotted guide only
  // ever points forward along the road toward the goal.
  const goal = all[all.length - 1];
  const keeperToGoal = dist(state.player.x, state.player.y, goal[0], goal[1]);
  return all.filter(([x, y], i) =>
    i === all.length - 1 || dist(x, y, goal[0], goal[1]) <= keeperToGoal + 3);
}

function routeList(stage, lanternIndex) {
  const L = LANDMARKS;
  const festival = [[44, 88], [52, 80], [58, 72], [66, 68], [76, 65], [84, 64],
    [94, 58], [104, 51], [112, 46]];
  const coast = [[118, 60], [122, 76], [126, 92], [131, 102], [136, 112]];
  const shore = [[116, 106], [104, 118], [92, 126]];
  const bellPath = [[48, 108], [62, 116], [78, 122], [92, 126]];
  if (stage === 0) return [[L.village.x + 1.2, L.village.y - 0.6]];
  if (stage === 1) {
    if (lanternIndex === 0) return festival.slice(0, 3);
    if (lanternIndex === 1) return festival.slice(3);
    return coast;
  }
  if (stage === 2) return shore;
  if (stage === 3) return [[L.circle.x, L.circle.y + 2.4]];
  return bellPath;
}
