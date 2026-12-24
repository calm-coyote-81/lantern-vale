// Isometric rendering for Lantern Vale: height-shaded terrain diamonds,
// hand-drawn buildings and trees, the keeper and cart, day-cycle light,
// drifting cloud shadows, birds and fireflies — all on one 2D canvas.

import {
  state, VIEW_W, VIEW_H, TILE_W, TILE_H, WORLD_W, WORLD_H,
  clamp, lerp, mixColor, hash2, LANDMARKS,
} from './config.js';
import { tiles, objects, npcs, acorns, TILE, groundHeight, routeWaypoints } from './world.js';
import { objectiveTarget, currentLanternIndex } from './quests.js';

const HEIGHT_PX = 25; // screen pixels of lift per elevation unit

export function project(x, y, z = 0) {
  const zoom = state.zoom;
  const cam = state.camera;
  return {
    x: VIEW_W / 2 + ((x - y) - (cam.x - cam.y)) * (TILE_W / 2) * zoom,
    y: VIEW_H / 2 + ((x + y) - (cam.x + cam.y)) * (TILE_H / 2) * zoom
      - groundHeight(clamp(x, 0, WORLD_W - 1), clamp(y, 0, WORLD_H - 1)) * HEIGHT_PX * zoom
      - z * TILE_H * zoom,
  };
}

// Inverse projection for mouse clicks (ignores height, good enough for
// walk-to targets on the gentle vale floor).
export function screenToWorld(sx, sy) {
  const zoom = state.zoom;
  const cam = state.camera;
  const a = (sx - VIEW_W / 2) / ((TILE_W / 2) * zoom) + (cam.x - cam.y);
  const b = (sy - VIEW_H / 2) / ((TILE_H / 2) * zoom) + (cam.x + cam.y);
  return { x: (a + b) / 2, y: (b - a) / 2 };
}

// How dark it is right now: 0 at noon, ~0.85 at midnight.
export function darkness() {
  const sunElev = Math.sin((state.dayPhase - 0.25) * Math.PI * 2);
  return clamp(0.52 - sunElev * 0.72, 0, 0.85);
}

const TILE_COLORS = {
  [TILE.DEEP]: ['#1d5f7a', '#256b87'],
  [TILE.SHALLOW]: ['#3d94a8', '#4aa3b5'],
  [TILE.BEACH]: ['#e8d29a', '#efdbab'],
  [TILE.GRASS]: ['#69a84f', '#74b356'],
  [TILE.MEADOW]: ['#7fb95a', '#8ac465'],
  [TILE.FLOWER]: ['#76b45c', '#82bd63'],
  [TILE.FOREST_FLOOR]: ['#4d7d40', '#557f45'],
  [TILE.ROCK]: ['#8d8578', '#9a9182'],
  [TILE.SNOW]: ['#eef2f4', '#ffffff'],
  [TILE.FARM]: ['#8a6a42', '#96754a'],
  [TILE.FARM_GOLD]: ['#d9a84e', '#e3b55c'],
  [TILE.ROAD]: ['#c9a876', '#d3b384'],
  [TILE.PLAZA]: ['#b8a888', '#c2b294'],
  [TILE.BRIDGE]: ['#9a7a52', '#a6865c'],
  [TILE.SAND_PATH]: ['#e0c896', '#e8d29a'],
};

function tileCorner(x, y) {
  // Project a grid corner using the elevation of the nearest tile centre.
  const zoom = state.zoom;
  const cam = state.camera;
  const e = groundHeight(clamp(x, 0.01, WORLD_W - 1.01), clamp(y, 0.01, WORLD_H - 1.01));
  return {
    x: VIEW_W / 2 + ((x - y) - (cam.x - cam.y)) * (TILE_W / 2) * zoom,
    y: VIEW_H / 2 + ((x + y) - (cam.x + cam.y)) * (TILE_H / 2) * zoom - e * HEIGHT_PX * zoom,
  };
}

function drawTile(ctx, tile) {
  const { x, y } = tile;
  const n = tileCorner(x, y), e = tileCorner(x + 1, y);
  const s = tileCorner(x + 1, y + 1), w = tileCorner(x, y + 1);
  const pair = TILE_COLORS[tile.type] || TILE_COLORS[TILE.GRASS];
  let color = mixColor(pair[0], pair[1], tile.variant);
  // Slope shading: faces tilted toward the south-east catch more sun.
  const slope = clamp((tile.elev - groundHeight(x + 1.5, y + 1.5)) * 0.55, -0.22, 0.22);
  if (slope > 0) color = mixColor(color.startsWith('#') ? color : '#69a84f', '#ffffff', slope);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(n.x, n.y); ctx.lineTo(e.x, e.y); ctx.lineTo(s.x, s.y); ctx.lineTo(w.x, w.y);
  ctx.closePath();
  ctx.fill();
  // A whisper of edge so the diamond grid reads as hand-laid ground.
  ctx.strokeStyle = 'rgba(43,60,30,0.10)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const cx = (n.x + s.x) / 2, cy = (n.y + s.y) / 2;
  const zoom = state.zoom;
  if (tile.type === TILE.DEEP || tile.type === TILE.SHALLOW) {
    // Water sparkle: short bright dashes that shimmer with time.
    const tw = Math.sin(state.time * 2.2 + tile.variant * 40);
    if (tw > 0.25) {
      ctx.strokeStyle = `rgba(255,255,255,${0.16 + tw * 0.22})`;
      ctx.lineWidth = 2 * zoom;
      const off = (tile.variant - 0.5) * 22 * zoom;
      ctx.beginPath();
      ctx.moveTo(cx - 9 * zoom + off, cy);
      ctx.lineTo(cx + 5 * zoom + off, cy - 2 * zoom);
      ctx.stroke();
    }
  } else if (tile.type === TILE.ROAD) {
    // Pebbles and wheel ruts along the dirt track.
    ctx.fillStyle = 'rgba(120,92,58,0.35)';
    for (let i = 0; i < 3; i++) {
      const px = cx + (hash2(x * 13 + i, y * 7) - 0.5) * 34 * zoom;
      const py = cy + (hash2(x * 5, y * 17 + i) - 0.5) * 14 * zoom;
      ctx.beginPath(); ctx.arc(px, py, 1.8 * zoom, 0, Math.PI * 2); ctx.fill();
    }
  } else if (tile.type === TILE.FARM) {
    ctx.strokeStyle = 'rgba(90,64,36,0.45)';
    ctx.lineWidth = 2 * zoom;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(cx - 20 * zoom, cy + i * 6 * zoom + 5 * zoom);
      ctx.lineTo(cx + 20 * zoom, cy + i * 6 * zoom - 5 * zoom);
      ctx.stroke();
    }
  } else if (tile.type === TILE.FLOWER) {
    const hues = ['#f28bb4', '#ffd34d', '#ffffff', '#b48ce8'];
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = hues[(x + y + i) % hues.length];
      const px = cx + (hash2(x * 3 + i, y * 11) - 0.5) * 36 * zoom;
      const py = cy + (hash2(x * 19, y * 3 + i) - 0.5) * 16 * zoom;
      ctx.beginPath(); ctx.arc(px, py, 2.1 * zoom, 0, Math.PI * 2); ctx.fill();
    }
  } else if (tile.type === TILE.BRIDGE) {
    ctx.strokeStyle = 'rgba(80,56,32,0.55)';
    ctx.lineWidth = 2 * zoom;
    ctx.beginPath();
    ctx.moveTo(w.x, w.y); ctx.lineTo(e.x, e.y);
    ctx.stroke();
  } else if (tile.variant > 0.82 && tile.type === TILE.GRASS) {
    // Tufts of longer grass swaying in the vale breeze.
    ctx.strokeStyle = 'rgba(46,96,38,0.6)';
    ctx.lineWidth = 1.6 * zoom;
    const sway = Math.sin(state.time * 1.8 + tile.variant * 30) * 2 * zoom;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + i * 5 * zoom, cy + 3 * zoom);
      ctx.lineTo(cx + i * 5 * zoom + sway, cy - 5 * zoom);
      ctx.stroke();
    }
  }
}

function drawTerrain(ctx) {
  // Sky-to-sea backdrop for whatever the terrain does not cover.
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  const dark = darkness();
  grad.addColorStop(0, mixColor('#a8d4e8', '#1a2447', dark));
  grad.addColorStop(1, mixColor('#2e7d8c', '#12283e', dark));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Painter's order along diagonals, culled to the viewport.
  for (let sum = 0; sum <= WORLD_W + WORLD_H - 2; sum++) {
    const x0 = Math.max(0, sum - (WORLD_H - 1));
    const x1 = Math.min(WORLD_W - 1, sum);
    for (let x = x0; x <= x1; x++) {
      const y = sum - x;
      const c = tileCorner(x + 0.5, y + 0.5);
      if (c.x < -90 || c.x > VIEW_W + 90 || c.y < -110 || c.y > VIEW_H + 90) continue;
      drawTile(ctx, tiles[y * WORLD_W + x]);
    }
  }
}

// Dotted golden route on the ground from keeper to objective.
function drawRouteDots(ctx) {
  if (state.won) return;
  const target = objectiveTarget();
  const points = [{ x: state.player.x, y: state.player.y },
    ...routeWaypoints(state.questStage, currentLanternIndex())
      .map(([x, y]) => ({ x, y })),
    { x: target.x, y: target.y }];
  // Walk the polyline placing a dot every 0.95 tiles.
  let carry = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    for (let d = carry; d < len; d += 0.95) {
      const t = len === 0 ? 0 : d / len;
      const wx = lerp(a.x, b.x, t), wy = lerp(a.y, b.y, t);
      const p = project(wx, wy, 0.06);
      if (p.x < -20 || p.x > VIEW_W + 20 || p.y < -20 || p.y > VIEW_H + 20) continue;
      const pulse = 0.75 + Math.sin(state.time * 4 - (i * 7 + d) * 0.9) * 0.25;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5.2 * state.zoom * pulse, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,246,224,0.92)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.4 * state.zoom * pulse, 0, Math.PI * 2);
      ctx.fillStyle = '#f2a81e';
      ctx.fill();
    }
    carry = (carry + len) % 0.95;
  }
  // Objective beacon: a bouncing diamond over a breathing ring.
  const tp = project(target.x, target.y, 0);
  if (tp.x > -60 && tp.x < VIEW_W + 60 && tp.y > -80 && tp.y < VIEW_H + 60) {
    const ringR = (16 + Math.sin(state.time * 3) * 4) * state.zoom;
    ctx.strokeStyle = 'rgba(242,181,68,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(tp.x, tp.y, ringR, ringR * 0.45, 0, 0, Math.PI * 2);
    ctx.stroke();
    const bob = Math.sin(state.time * 2.6) * 6;
    const dy = tp.y - 58 * state.zoom + bob;
    ctx.fillStyle = '#f2b544';
    ctx.strokeStyle = '#7a4d12';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tp.x, dy - 13); ctx.lineTo(tp.x + 10, dy);
    ctx.lineTo(tp.x, dy + 13); ctx.lineTo(tp.x - 10, dy);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff6e0';
    ctx.beginPath(); ctx.arc(tp.x, dy, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  if (state.clickTarget) {
    const cp = project(state.clickTarget.x, state.clickTarget.y, 0.05);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(cp.x, cp.y, 12, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function shadowEllipse(ctx, x, y, rx, alpha = 0.22) {
  const p = project(x, y, 0.02);
  ctx.fillStyle = `rgba(30,45,25,${alpha})`;
  ctx.beginPath();
  ctx.ellipse(p.x + rx * 0.35, p.y, rx, rx * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  return p;
}

function glowAt(ctx, sx, sy, radius, color = '255,190,90') {
  const dark = darkness();
  if (dark < 0.08) return;
  const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, radius);
  g.addColorStop(0, `rgba(${color},${0.5 * dark + 0.12})`);
  g.addColorStop(1, `rgba(${color},0)`);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(sx, sy, radius, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// An isometric box: footprint w×d tiles, wall height in tile units.
// Returns the screen corners so roofs and details can build on top.
function isoBox(ctx, x, y, w, d, height, wallColor, wallDark) {
  const hw = w / 2, hd = d / 2;
  const base = [
    project(x - hw, y - hd), project(x + hw, y - hd),
    project(x + hw, y + hd), project(x - hw, y + hd),
  ];
  const top = base.map((p) => ({ x: p.x, y: p.y - height * TILE_H * state.zoom }));
  const face = (a, b, c, dd, fill) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(dd.x, dd.y);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(43,33,24,0.25)';
    ctx.lineWidth = 1.2; ctx.stroke();
  };
  face(base[3], base[2], top[2], top[3], wallColor);   // south-west wall
  face(base[2], base[1], top[1], top[2], wallDark);    // south-east wall
  face(top[0], top[1], top[2], top[3], mixColor(wallColor.startsWith('#') ? wallColor : '#e8d3a8', '#ffffff', 0.12));
  return { base, top };
}

function prismRoof(ctx, x, y, w, d, wallH, roofH, roofColor) {
  const zoom = state.zoom;
  const hw = w / 2 + 0.22, hd = d / 2 + 0.22;
  const eaves = [
    project(x - hw, y - hd), project(x + hw, y - hd),
    project(x + hw, y + hd), project(x - hw, y + hd),
  ].map((p) => ({ x: p.x, y: p.y - wallH * TILE_H * zoom }));
  const ridgeY = -roofH * TILE_H * zoom;
  const ridgeA = { x: (eaves[0].x + eaves[3].x) / 2, y: (eaves[0].y + eaves[3].y) / 2 + ridgeY };
  const ridgeB = { x: (eaves[1].x + eaves[2].x) / 2, y: (eaves[1].y + eaves[2].y) / 2 + ridgeY };
  const poly = (pts, fill) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(43,33,24,0.3)'; ctx.lineWidth = 1.2; ctx.stroke();
  };
  poly([eaves[3], eaves[2], ridgeB, ridgeA], roofColor);
  poly([eaves[2], eaves[1], ridgeB], mixColor(roofColor, '#000000', 0.18));
  poly([eaves[0], eaves[3], ridgeA], mixColor(roofColor, '#ffffff', 0.1));
  // Roof tile lines following the slope.
  ctx.strokeStyle = 'rgba(0,0,0,0.16)';
  ctx.lineWidth = 1.4;
  for (let i = 1; i <= 3; i++) {
    const t = i / 4;
    ctx.beginPath();
    ctx.moveTo(lerp(eaves[3].x, ridgeA.x, t), lerp(eaves[3].y, ridgeA.y, t));
    ctx.lineTo(lerp(eaves[2].x, ridgeB.x, t), lerp(eaves[2].y, ridgeB.y, t));
    ctx.stroke();
  }
  return ridgeA;
}

// --- Individual object painters ------------------------------------------

function drawHouse(ctx, o) {
  const zoom = state.zoom;
  shadowEllipse(ctx, o.x, o.y, o.w * 30 * zoom, 0.2);
  const wallH = 1.55;
  isoBox(ctx, o.x, o.y, o.w, o.h, wallH, o.wall, mixColor(o.wall, '#8a6a42', 0.28));
  const ridge = prismRoof(ctx, o.x, o.y, o.w, o.h, wallH, 1.05, o.roof);
  // Chimney with drifting smoke puffs.
  const chim = project(o.x + o.w * 0.24, o.y - o.h * 0.1, wallH + 0.75);
  ctx.fillStyle = '#9a8a7a';
  ctx.fillRect(chim.x - 5 * zoom, chim.y - 14 * zoom, 10 * zoom, 16 * zoom);
  for (let i = 0; i < 3; i++) {
    const t = (state.time * 0.24 + o.seed + i / 3) % 1;
    ctx.fillStyle = `rgba(240,240,245,${0.4 * (1 - t)})`;
    ctx.beginPath();
    ctx.arc(chim.x + t * 16 * zoom, chim.y - 16 * zoom - t * 34 * zoom,
      (4 + t * 8) * zoom, 0, Math.PI * 2);
    ctx.fill();
  }
  // Door and glowing windows on the south-west wall.
  const door = project(o.x - o.w * 0.12, o.y + o.h / 2 + 0.02, 0);
  ctx.fillStyle = '#6d4a2d';
  ctx.beginPath();
  ctx.moveTo(door.x - 7 * zoom, door.y);
  ctx.lineTo(door.x - 7 * zoom, door.y - 22 * zoom);
  ctx.quadraticCurveTo(door.x, door.y - 30 * zoom, door.x + 7 * zoom, door.y - 22 * zoom);
  ctx.lineTo(door.x + 7 * zoom, door.y);
  ctx.closePath(); ctx.fill();
  const lit = darkness() > 0.12;
  const win = (wx, wy, wz) => {
    const p = project(wx, wy, wz);
    ctx.fillStyle = lit ? '#ffd98a' : '#7fa8b8';
    ctx.strokeStyle = '#6d4a2d'; ctx.lineWidth = 2;
    ctx.fillRect(p.x - 6 * zoom, p.y - 7 * zoom, 12 * zoom, 13 * zoom);
    ctx.strokeRect(p.x - 6 * zoom, p.y - 7 * zoom, 12 * zoom, 13 * zoom);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 7 * zoom); ctx.lineTo(p.x, p.y + 6 * zoom);
    ctx.stroke();
    if (lit) glowAt(ctx, p.x, p.y, 42 * zoom);
  };
  win(o.x - o.w * 0.34, o.y + o.h / 2 + 0.02, 0.85);
  win(o.x + o.w * 0.3, o.y + o.h / 2 + 0.02, 0.85);
  win(o.x + o.w / 2 + 0.02, o.y, 0.85);
  if (o.label) {
    ctx.font = `700 ${13 * zoom}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(43,33,24,0.85)';
    ctx.fillText(o.label, ridge.x + 26 * zoom, door.y - 38 * zoom);
  }
}

function drawPine(ctx, o) {
  const zoom = state.zoom * o.scale;
  shadowEllipse(ctx, o.x, o.y, 20 * zoom, 0.2);
  const base = project(o.x, o.y, 0);
  const sway = Math.sin(state.time * 1.3 + o.seed * 20) * 2.2 * zoom;
  ctx.fillStyle = '#6d4a2d';
  ctx.fillRect(base.x - 3 * zoom, base.y - 14 * zoom, 6 * zoom, 14 * zoom);
  const greens = ['#2f6d3e', '#35784a', '#3f8552'];
  for (let i = 0; i < 3; i++) {
    const wHalf = (26 - i * 6) * zoom;
    const yBase = base.y - (10 + i * 17) * zoom;
    const yTip = yBase - 30 * zoom;
    ctx.fillStyle = greens[i];
    ctx.beginPath();
    ctx.moveTo(base.x - wHalf, yBase);
    ctx.quadraticCurveTo(base.x - wHalf * 0.4, yBase - 12 * zoom, base.x + sway * (i + 1) * 0.5, yTip);
    ctx.quadraticCurveTo(base.x + wHalf * 0.4, yBase - 12 * zoom, base.x + wHalf, yBase);
    ctx.quadraticCurveTo(base.x, yBase + 7 * zoom, base.x - wHalf, yBase);
    ctx.fill();
  }
}

function drawOak(ctx, o) {
  const zoom = state.zoom * o.scale;
  shadowEllipse(ctx, o.x, o.y, 26 * zoom, 0.2);
  const base = project(o.x, o.y, 0);
  const sway = Math.sin(state.time * 1.1 + o.seed * 24) * 2 * zoom;
  ctx.strokeStyle = '#6d4a2d';
  ctx.lineWidth = 7 * zoom;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.quadraticCurveTo(base.x + 3 * zoom, base.y - 22 * zoom, base.x + sway, base.y - 36 * zoom);
  ctx.stroke();
  const blobs = [[0, -52, 27], [-19, -40, 19], [19, -42, 20], [2, -66, 20]];
  const greens = ['#4d8f3f', '#579c46', '#63a94e', '#6fb456'];
  blobs.forEach(([dx, dy, r], i) => {
    ctx.fillStyle = greens[i % greens.length];
    ctx.beginPath();
    ctx.arc(base.x + (dx + sway) * zoom, base.y + dy * zoom, r * zoom, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = 'rgba(255,220,120,0.5)';
  for (let i = 0; i < 5; i++) {
    const a = o.seed * 20 + i * 1.7;
    ctx.beginPath();
    ctx.arc(base.x + Math.cos(a) * 18 * zoom + sway, base.y - 52 * zoom + Math.sin(a) * 13 * zoom,
      2.2 * zoom, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawLamp(ctx, o) {
  const zoom = state.zoom;
  const base = project(o.x, o.y, 0);
  ctx.strokeStyle = '#3d3226';
  ctx.lineWidth = 3.4 * zoom;
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(base.x, base.y - 40 * zoom);
  ctx.stroke();
  const flicker = 0.9 + Math.sin(state.time * 9 + o.seed * 30) * 0.1;
  glowAt(ctx, base.x, base.y - 44 * zoom, 64 * zoom * flicker);
  ctx.fillStyle = '#2b2118';
  ctx.fillRect(base.x - 6 * zoom, base.y - 52 * zoom, 12 * zoom, 15 * zoom);
  ctx.fillStyle = darkness() > 0.1 ? '#ffd98a' : '#e8d9a8';
  ctx.fillRect(base.x - 4 * zoom, base.y - 50 * zoom, 8 * zoom, 11 * zoom);
  ctx.fillStyle = '#2b2118';
  ctx.beginPath();
  ctx.moveTo(base.x - 8 * zoom, base.y - 52 * zoom);
  ctx.lineTo(base.x, base.y - 59 * zoom);
  ctx.lineTo(base.x + 8 * zoom, base.y - 52 * zoom);
  ctx.closePath(); ctx.fill();
}

function drawMill(ctx, o) {
  const zoom = state.zoom;
  shadowEllipse(ctx, o.x, o.y, 58 * zoom, 0.22);
  // Tapered stone tower with a thatched cap.
  const base = project(o.x, o.y, 0);
  const topY = base.y - 118 * zoom;
  ctx.fillStyle = '#c9b18c';
  ctx.beginPath();
  ctx.moveTo(base.x - 34 * zoom, base.y);
  ctx.lineTo(base.x - 22 * zoom, topY);
  ctx.lineTo(base.x + 22 * zoom, topY);
  ctx.lineTo(base.x + 34 * zoom, base.y);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,70,45,0.4)'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = 'rgba(90,70,45,0.25)';
  for (let i = 1; i < 5; i++) {
    const y = base.y - i * 24 * zoom;
    const wHalf = (34 - i * 2.4) * zoom;
    ctx.fillRect(base.x - wHalf, y, wHalf * 2, 2.4 * zoom);
  }
  ctx.fillStyle = '#8a6a42';
  ctx.beginPath();
  ctx.moveTo(base.x - 30 * zoom, topY);
  ctx.lineTo(base.x, topY - 34 * zoom);
  ctx.lineTo(base.x + 30 * zoom, topY);
  ctx.closePath(); ctx.fill();
  // Door and window.
  ctx.fillStyle = '#5e3f24';
  ctx.fillRect(base.x - 8 * zoom, base.y - 30 * zoom, 16 * zoom, 30 * zoom);
  ctx.fillStyle = darkness() > 0.12 ? '#ffd98a' : '#7fa8b8';
  ctx.fillRect(base.x - 6 * zoom, base.y - 74 * zoom, 12 * zoom, 14 * zoom);
  if (darkness() > 0.12) glowAt(ctx, base.x, base.y - 67 * zoom, 44 * zoom);
  // Four lattice sails turning slowly in the river breeze.
  const hub = { x: base.x, y: topY - 8 * zoom };
  const angle = state.time * 0.45;
  for (let i = 0; i < 4; i++) {
    const a = angle + (i * Math.PI) / 2;
    const tipX = hub.x + Math.cos(a) * 66 * zoom;
    const tipY = hub.y + Math.sin(a) * 66 * zoom;
    ctx.strokeStyle = '#6d4a2d';
    ctx.lineWidth = 4 * zoom;
    ctx.beginPath(); ctx.moveTo(hub.x, hub.y); ctx.lineTo(tipX, tipY); ctx.stroke();
    // Sail cloth panel offset to one side of the spar.
    const px = Math.cos(a + Math.PI / 2), py = Math.sin(a + Math.PI / 2);
    ctx.fillStyle = 'rgba(243,226,187,0.92)';
    ctx.strokeStyle = 'rgba(109,74,45,0.7)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(hub.x + Math.cos(a) * 16 * zoom, hub.y + Math.sin(a) * 16 * zoom);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(tipX + px * 17 * zoom, tipY + py * 17 * zoom);
    ctx.lineTo(hub.x + Math.cos(a) * 16 * zoom + px * 17 * zoom,
      hub.y + Math.sin(a) * 16 * zoom + py * 17 * zoom);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#5e3f24';
  ctx.beginPath(); ctx.arc(hub.x, hub.y, 6 * zoom, 0, Math.PI * 2); ctx.fill();
  label(ctx, base.x, base.y + 18 * zoom, 'Old Mill');
}

function label(ctx, x, y, text, size = 14) {
  ctx.font = `700 ${size}px Georgia, serif`;
  ctx.textAlign = 'center';
  const w = ctx.measureText(text).width + 16;
  ctx.fillStyle = 'rgba(43,33,24,0.62)';
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - size - 4, w, size + 10, 8);
  ctx.fill();
  ctx.fillStyle = '#fff6e0';
  ctx.fillText(text, x, y + 2);
}

function drawCastle(ctx, o) {
  const zoom = state.zoom;
  shadowEllipse(ctx, o.x, o.y, 120 * zoom, 0.24);
  // Curtain wall, then the great keep behind it.
  isoBox(ctx, o.x, o.y + 1.6, 7.6, 4.6, 1.5, '#a89a86', '#8d7f6c');
  const keep = isoBox(ctx, o.x, o.y - 0.6, 4.6, 3.8, 3.6, '#b8a890', '#97876f');
  // Crenellations along the keep top.
  ctx.fillStyle = '#8d7f6c';
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const x = lerp(keep.top[3].x, keep.top[2].x, t);
    const y = lerp(keep.top[3].y, keep.top[2].y, t);
    ctx.fillRect(x - 5 * zoom, y - 10 * zoom, 10 * zoom, 11 * zoom);
    const x2 = lerp(keep.top[2].x, keep.top[1].x, t);
    const y2 = lerp(keep.top[2].y, keep.top[1].y, t);
    ctx.fillRect(x2 - 5 * zoom, y2 - 10 * zoom, 10 * zoom, 11 * zoom);
  }
  // Corner towers with ember-red conical roofs.
  const tower = (tx, ty, hgt) => {
    const base = project(tx, ty, 0);
    const topY = base.y - hgt * TILE_H * zoom;
    ctx.fillStyle = '#ab9c84';
    ctx.fillRect(base.x - 15 * zoom, topY, 30 * zoom, hgt * TILE_H * zoom);
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.fillRect(base.x, topY, 15 * zoom, hgt * TILE_H * zoom);
    ctx.fillStyle = '#b8452f';
    ctx.beginPath();
    ctx.moveTo(base.x - 20 * zoom, topY);
    ctx.lineTo(base.x, topY - 40 * zoom);
    ctx.lineTo(base.x + 20 * zoom, topY);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = darkness() > 0.12 ? '#ffd98a' : '#4a5a68';
    ctx.fillRect(base.x - 4 * zoom, topY + 16 * zoom, 8 * zoom, 12 * zoom);
    if (darkness() > 0.12) glowAt(ctx, base.x, topY + 22 * zoom, 36 * zoom);
    // Pennant snapping in the hill wind.
    const wave = Math.sin(state.time * 5 + tx) * 3 * zoom;
    ctx.strokeStyle = '#3d3226'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(base.x, topY - 40 * zoom);
    ctx.lineTo(base.x, topY - 56 * zoom);
    ctx.stroke();
    ctx.fillStyle = '#e2693a';
    ctx.beginPath();
    ctx.moveTo(base.x, topY - 56 * zoom);
    ctx.lineTo(base.x + 20 * zoom, topY - 51 * zoom + wave);
    ctx.lineTo(base.x, topY - 46 * zoom);
    ctx.closePath(); ctx.fill();
  };
  tower(o.x - 3.4, o.y + 2.4, 3.1);
  tower(o.x + 3.4, o.y + 2.4, 3.1);
  tower(o.x - 2.2, o.y - 2.2, 4.3);
  tower(o.x + 2.2, o.y - 2.2, 4.3);
  // Gate arch with portcullis bars and a hanging lantern.
  const gate = project(o.x, o.y + 3.95, 0);
  ctx.fillStyle = '#3d3226';
  ctx.beginPath();
  ctx.moveTo(gate.x - 15 * zoom, gate.y);
  ctx.lineTo(gate.x - 15 * zoom, gate.y - 30 * zoom);
  ctx.quadraticCurveTo(gate.x, gate.y - 46 * zoom, gate.x + 15 * zoom, gate.y - 30 * zoom);
  ctx.lineTo(gate.x + 15 * zoom, gate.y);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(200,190,170,0.5)';
  ctx.lineWidth = 2;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(gate.x + i * 6 * zoom, gate.y - 34 * zoom);
    ctx.lineTo(gate.x + i * 6 * zoom, gate.y);
    ctx.stroke();
  }
  // Keep windows, lit like embers at dusk.
  for (const [wx, wz] of [[-1.2, 2.6], [0.4, 3.0], [1.4, 2.2]]) {
    const p = project(o.x + wx, o.y + 1.35, wz);
    ctx.fillStyle = darkness() > 0.1 ? '#ffca7a' : '#4a5a68';
    ctx.fillRect(p.x - 4.5 * zoom, p.y - 7 * zoom, 9 * zoom, 13 * zoom);
    if (darkness() > 0.1) glowAt(ctx, p.x, p.y, 34 * zoom, '255,170,80');
  }
  label(ctx, gate.x, gate.y + 22 * zoom, 'Ember Castle');
}

function drawLighthouse(ctx, o) {
  const zoom = state.zoom;
  shadowEllipse(ctx, o.x, o.y, 44 * zoom, 0.22);
  const base = project(o.x, o.y, 0);
  const topY = base.y - 150 * zoom;
  // Rotating beam, drawn first so the tower stands in front of it.
  const dark = darkness();
  if (dark > 0.15) {
    const a = state.time * 0.5;
    for (const flip of [0, Math.PI]) {
      const ang = a + flip;
      const ex = base.x + Math.cos(ang) * 340 * zoom;
      const ey = topY + 8 * zoom + Math.sin(ang) * 60 * zoom;
      const grad = ctx.createLinearGradient(base.x, topY, ex, ey);
      grad.addColorStop(0, `rgba(255,230,160,${0.4 * dark})`);
      grad.addColorStop(1, 'rgba(255,230,160,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(base.x, topY + 2 * zoom);
      ctx.lineTo(ex, ey - 26 * zoom);
      ctx.lineTo(ex, ey + 26 * zoom);
      ctx.closePath(); ctx.fill();
    }
  }
  // Striped tapered tower.
  const stripes = ['#f3ead8', '#c9553e', '#f3ead8', '#c9553e', '#f3ead8'];
  const segH = 150 / stripes.length;
  stripes.forEach((color, i) => {
    const y1 = base.y - i * segH * zoom;
    const y2 = base.y - (i + 1) * segH * zoom;
    const w1 = (26 - i * 2.2) * zoom, w2 = (26 - (i + 1) * 2.2) * zoom;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(base.x - w1, y1); ctx.lineTo(base.x - w2, y2);
    ctx.lineTo(base.x + w2, y2); ctx.lineTo(base.x + w1, y1);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.beginPath();
    ctx.moveTo(base.x, y1); ctx.lineTo(base.x, y2);
    ctx.lineTo(base.x + w2, y2); ctx.lineTo(base.x + w1, y1);
    ctx.closePath(); ctx.fill();
  });
  // Gallery, lamp room and cap.
  ctx.fillStyle = '#3d4a54';
  ctx.fillRect(base.x - 20 * zoom, topY - 6 * zoom, 40 * zoom, 7 * zoom);
  glowAt(ctx, base.x, topY - 18 * zoom, 90 * zoom, '255,232,170');
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(base.x - 11 * zoom, topY - 28 * zoom, 22 * zoom, 22 * zoom);
  ctx.strokeStyle = '#3d4a54'; ctx.lineWidth = 2.4;
  ctx.strokeRect(base.x - 11 * zoom, topY - 28 * zoom, 22 * zoom, 22 * zoom);
  ctx.fillStyle = '#2e3d47';
  ctx.beginPath();
  ctx.moveTo(base.x - 16 * zoom, topY - 28 * zoom);
  ctx.lineTo(base.x, topY - 48 * zoom);
  ctx.lineTo(base.x + 16 * zoom, topY - 28 * zoom);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5e3f24';
  ctx.fillRect(base.x - 7 * zoom, base.y - 26 * zoom, 14 * zoom, 26 * zoom);
  label(ctx, base.x, base.y + 20 * zoom, 'Beacon Light');
}

function drawBridge(ctx, o) {
  const zoom = state.zoom;
  // Stone arch piers standing in the river, deck rails above.
  for (const dx of [-3.4, 0, 3.4]) {
    const p = project(o.x + dx, o.y, 0);
    ctx.fillStyle = '#8d8578';
    ctx.beginPath();
    ctx.moveTo(p.x - 13 * zoom, p.y + 26 * zoom);
    ctx.lineTo(p.x - 10 * zoom, p.y - 16 * zoom);
    ctx.lineTo(p.x + 10 * zoom, p.y - 16 * zoom);
    ctx.lineTo(p.x + 13 * zoom, p.y + 26 * zoom);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.fillRect(p.x, p.y - 16 * zoom, 11 * zoom, 42 * zoom);
  }
  // Arched side walls following the deck curve.
  for (const side of [-1.55, 1.55]) {
    ctx.strokeStyle = '#9a9182';
    ctx.lineWidth = 7 * zoom;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const wx = o.x - 4.6 + t * 9.2;
      const arch = Math.sin(t * Math.PI) * 0.55;
      const p = project(wx, o.y + side, 0.55 + arch);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.strokeStyle = '#b0a693';
    ctx.lineWidth = 3 * zoom;
    ctx.beginPath();
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const wx = o.x - 4.6 + t * 9.2;
      const arch = Math.sin(t * Math.PI) * 0.55;
      const p = project(wx, o.y + side, 0.78 + arch);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    // Balusters.
    ctx.strokeStyle = '#8d8578';
    ctx.lineWidth = 2.4 * zoom;
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const wx = o.x - 4.6 + t * 9.2;
      const arch = Math.sin(t * Math.PI) * 0.55;
      const top = project(wx, o.y + side, 0.72 + arch);
      const bot = project(wx, o.y + side, 0.1 + arch);
      ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(bot.x, bot.y); ctx.stroke();
    }
  }
  label(ctx, project(o.x, o.y + 3.4, 0).x, project(o.x, o.y + 3.4, 0).y, 'Stonebridge');
}

function drawBellShrine(ctx, o) {
  const zoom = state.zoom;
  shadowEllipse(ctx, o.x, o.y, 66 * zoom, 0.24);
  // A mossy stone dais.
  const dais = project(o.x, o.y, 0);
  ctx.fillStyle = '#9a9182';
  ctx.beginPath();
  ctx.ellipse(dais.x, dais.y, 62 * zoom, 30 * zoom, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#b0a693';
  ctx.beginPath();
  ctx.ellipse(dais.x, dais.y - 7 * zoom, 54 * zoom, 26 * zoom, 0, 0, Math.PI * 2);
  ctx.fill();
  // Two carved posts and a lintel from which the great bell hangs.
  for (const dx of [-1.5, 1.5]) {
    const p = project(o.x + dx, o.y, 0);
    ctx.fillStyle = '#7d7466';
    ctx.fillRect(p.x - 9 * zoom, p.y - 96 * zoom, 18 * zoom, 96 * zoom);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(p.x, p.y - 96 * zoom, 9 * zoom, 96 * zoom);
    ctx.fillStyle = '#5e7d4a';
    ctx.fillRect(p.x - 9 * zoom, p.y - 96 * zoom, 18 * zoom, 7 * zoom);
  }
  const lintel = project(o.x, o.y, 0);
  ctx.fillStyle = '#6d6252';
  ctx.fillRect(lintel.x - 74 * zoom, lintel.y - 112 * zoom, 148 * zoom, 17 * zoom);
  ctx.fillStyle = '#857a68';
  ctx.fillRect(lintel.x - 74 * zoom, lintel.y - 112 * zoom, 148 * zoom, 6 * zoom);
  // The bell itself, swaying almost imperceptibly — until it rings.
  const sway = state.won ? Math.sin(state.time * 3.2) * 0.16
    : Math.sin(state.time * 0.7) * 0.02;
  ctx.save();
  ctx.translate(lintel.x, lintel.y - 95 * zoom);
  ctx.rotate(sway);
  ctx.strokeStyle = '#3d3226'; ctx.lineWidth = 4 * zoom;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 12 * zoom); ctx.stroke();
  const bellGrad = ctx.createLinearGradient(-34 * zoom, 0, 34 * zoom, 0);
  bellGrad.addColorStop(0, '#8a6a2a');
  bellGrad.addColorStop(0.35, '#e8bc5e');
  bellGrad.addColorStop(0.55, '#f7dc96');
  bellGrad.addColorStop(1, '#97742e');
  ctx.fillStyle = bellGrad;
  ctx.beginPath();
  ctx.moveTo(-13 * zoom, 12 * zoom);
  ctx.quadraticCurveTo(-30 * zoom, 30 * zoom, -33 * zoom, 62 * zoom);
  ctx.quadraticCurveTo(-36 * zoom, 74 * zoom, -40 * zoom, 78 * zoom);
  ctx.lineTo(40 * zoom, 78 * zoom);
  ctx.quadraticCurveTo(36 * zoom, 74 * zoom, 33 * zoom, 62 * zoom);
  ctx.quadraticCurveTo(30 * zoom, 30 * zoom, 13 * zoom, 12 * zoom);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,64,20,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = 'rgba(122,84,26,0.55)';
  ctx.beginPath();
  ctx.moveTo(-31 * zoom, 52 * zoom);
  ctx.quadraticCurveTo(0, 62 * zoom, 31 * zoom, 52 * zoom);
  ctx.stroke();
  ctx.fillStyle = '#6d4f1a';
  ctx.beginPath(); ctx.arc(0, 84 * zoom, 8 * zoom, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  glowAt(ctx, lintel.x, lintel.y - 55 * zoom, 110 * zoom, '255,205,110');
  // Placed festival lanterns ring the dais once delivered.
  if (state.lanternsPlaced > 0) {
    for (let i = 0; i < state.lanternsPlaced; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.9;
      drawFestivalLanternShape(ctx, o.x + Math.cos(a) * 2.7, o.y + Math.sin(a) * 2.7, 1);
    }
  }
  label(ctx, dais.x, dais.y + 34 * zoom, 'The Sunken Bell');
}

function drawFestivalLanternShape(ctx, x, y, scale = 1) {
  const zoom = state.zoom * scale;
  const base = project(x, y, 0);
  const bob = Math.sin(state.time * 2 + x) * 3 * zoom;
  glowAt(ctx, base.x, base.y - 34 * zoom + bob, 78 * zoom, '255,180,80');
  ctx.strokeStyle = '#5e3f24'; ctx.lineWidth = 3 * zoom;
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(base.x, base.y - 18 * zoom);
  ctx.stroke();
  const cy = base.y - 34 * zoom + bob;
  const grad = ctx.createRadialGradient(base.x, cy, 2, base.x, cy, 17 * zoom);
  grad.addColorStop(0, '#fff3cf');
  grad.addColorStop(0.55, '#ffb45e');
  grad.addColorStop(1, '#e2693a');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(base.x, cy, 14 * zoom, 17 * zoom, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140,70,30,0.65)'; ctx.lineWidth = 1.6;
  for (const t of [-0.55, 0, 0.55]) {
    ctx.beginPath();
    ctx.ellipse(base.x, cy, Math.abs(t) * 14 * zoom + 1, 17 * zoom, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#7a4d12';
  ctx.fillRect(base.x - 6 * zoom, cy - 20 * zoom, 12 * zoom, 5 * zoom);
  ctx.fillRect(base.x - 6 * zoom, cy + 15 * zoom, 12 * zoom, 5 * zoom);
  // Rising sparks.
  ctx.fillStyle = 'rgba(255,205,110,0.85)';
  for (let i = 0; i < 3; i++) {
    const t = (state.time * 0.5 + i / 3 + x * 0.1) % 1;
    ctx.beginPath();
    ctx.arc(base.x + Math.sin(t * 9 + i) * 8 * zoom, cy - t * 34 * zoom,
      (2.4 - t * 1.4) * zoom, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSmallObject(ctx, o) {
  const zoom = state.zoom;
  const base = project(o.x, o.y, 0);
  switch (o.kind) {
    case 'bush': {
      shadowEllipse(ctx, o.x, o.y, 16 * zoom, 0.16);
      ctx.fillStyle = '#4d8f3f';
      for (const [dx, dy, r] of [[-9, -8, 11], [8, -9, 12], [0, -16, 13]]) {
        ctx.beginPath();
        ctx.arc(base.x + dx * zoom * o.scale, base.y + dy * zoom * o.scale, r * zoom * o.scale, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#c9553e';
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(base.x + (hash2(i, o.seed * 100) - 0.5) * 24 * zoom,
          base.y - (6 + hash2(o.seed * 100, i) * 14) * zoom, 2.2 * zoom, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'flowers': {
      const hues = ['#f28bb4', '#ffd34d', '#ffffff', '#e2693a'];
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = hues[(i + Math.floor(o.seed * 10)) % hues.length];
        const px = base.x + (hash2(i * 3, o.seed * 90) - 0.5) * 30 * zoom;
        const py = base.y + (hash2(o.seed * 90, i * 7) - 0.5) * 12 * zoom;
        ctx.beginPath(); ctx.arc(px, py - 4 * zoom, 2.8 * zoom, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff3cf';
        ctx.beginPath(); ctx.arc(px, py - 4 * zoom, 1.1 * zoom, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case 'rock': {
      shadowEllipse(ctx, o.x, o.y, 18 * zoom, 0.2);
      const s = o.scale;
      ctx.fillStyle = '#8d8578';
      ctx.beginPath();
      ctx.moveTo(base.x - 16 * zoom * s, base.y);
      ctx.lineTo(base.x - 8 * zoom * s, base.y - 20 * zoom * s);
      ctx.lineTo(base.x + 6 * zoom * s, base.y - 26 * zoom * s);
      ctx.lineTo(base.x + 17 * zoom * s, base.y - 8 * zoom * s);
      ctx.lineTo(base.x + 14 * zoom * s, base.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#a89e8e';
      ctx.beginPath();
      ctx.moveTo(base.x - 8 * zoom * s, base.y - 20 * zoom * s);
      ctx.lineTo(base.x + 6 * zoom * s, base.y - 26 * zoom * s);
      ctx.lineTo(base.x + 4 * zoom * s, base.y - 8 * zoom * s);
      ctx.lineTo(base.x - 4 * zoom * s, base.y - 6 * zoom * s);
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'reed': {
      ctx.strokeStyle = '#5e8f4a';
      ctx.lineWidth = 2.2 * zoom;
      for (let i = -2; i <= 2; i++) {
        const sway = Math.sin(state.time * 1.6 + o.seed * 20 + i) * 3 * zoom;
        ctx.beginPath();
        ctx.moveTo(base.x + i * 4 * zoom, base.y);
        ctx.quadraticCurveTo(base.x + i * 4 * zoom, base.y - 14 * zoom,
          base.x + i * 5 * zoom + sway, base.y - 24 * zoom);
        ctx.stroke();
      }
      ctx.fillStyle = '#7a5a34';
      ctx.fillRect(base.x - 2 * zoom, base.y - 30 * zoom, 4 * zoom, 9 * zoom);
      break;
    }
    case 'well': {
      shadowEllipse(ctx, o.x, o.y, 30 * zoom, 0.22);
      ctx.fillStyle = '#9a9182';
      ctx.beginPath(); ctx.ellipse(base.x, base.y - 8 * zoom, 24 * zoom, 13 * zoom, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2e4a56';
      ctx.beginPath(); ctx.ellipse(base.x, base.y - 13 * zoom, 18 * zoom, 9 * zoom, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(160,210,230,0.7)';
      ctx.beginPath(); ctx.ellipse(base.x - 5 * zoom, base.y - 15 * zoom, 7 * zoom, 3 * zoom, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#6d4a2d'; ctx.lineWidth = 4 * zoom;
      ctx.beginPath();
      ctx.moveTo(base.x - 22 * zoom, base.y - 6 * zoom);
      ctx.lineTo(base.x - 22 * zoom, base.y - 44 * zoom);
      ctx.moveTo(base.x + 22 * zoom, base.y - 6 * zoom);
      ctx.lineTo(base.x + 22 * zoom, base.y - 44 * zoom);
      ctx.stroke();
      ctx.fillStyle = '#a84a32';
      ctx.beginPath();
      ctx.moveTo(base.x - 30 * zoom, base.y - 42 * zoom);
      ctx.lineTo(base.x, base.y - 60 * zoom);
      ctx.lineTo(base.x + 30 * zoom, base.y - 42 * zoom);
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'stall': {
      shadowEllipse(ctx, o.x, o.y, 40 * zoom, 0.2);
      isoBox(ctx, o.x, o.y, 2.2, 1.5, 0.72, '#a67c4e', '#8a653c');
      // Striped canopy on four poles.
      const top = project(o.x, o.y, 1.75);
      ctx.strokeStyle = '#6d4a2d'; ctx.lineWidth = 3 * zoom;
      for (const [dx, dy] of [[-1, -0.65], [1, -0.65], [1, 0.65], [-1, 0.65]]) {
        const p = project(o.x + dx, o.y + dy, 0);
        const q = project(o.x + dx, o.y + dy, 1.6);
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
      }
      for (let i = 0; i < 5; i++) {
        const t0 = i / 5, t1 = (i + 1) / 5;
        const a = project(o.x - 1.25 + t0 * 2.5, o.y + 0.85, 1.62);
        const b = project(o.x - 1.25 + t1 * 2.5, o.y + 0.85, 1.62);
        ctx.fillStyle = i % 2 ? '#f3e2bb' : o.canopy;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
        ctx.lineTo(lerp(b.x, top.x, 0.55), lerp(b.y, top.y, 0.55));
        ctx.lineTo(lerp(a.x, top.x, 0.55), lerp(a.y, top.y, 0.55));
        ctx.closePath(); ctx.fill();
      }
      // Goods: bright little piles on the counter.
      const goods = ['#e2693a', '#f2b544', '#7fb95a', '#c9553e'];
      goods.forEach((c, i) => {
        const p = project(o.x - 0.7 + i * 0.45, o.y + 0.45, 0.78);
        ctx.fillStyle = c;
        ctx.beginPath(); ctx.arc(p.x, p.y, 5.5 * zoom, 0, Math.PI * 2); ctx.fill();
      });
      break;
    }
    case 'signpost': {
      ctx.strokeStyle = '#6d4a2d'; ctx.lineWidth = 4 * zoom;
      ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(base.x, base.y - 38 * zoom); ctx.stroke();
      ctx.fillStyle = '#a67c4e';
      ctx.fillRect(base.x - 4 * zoom, base.y - 46 * zoom, 52 * zoom, 15 * zoom);
      ctx.fillStyle = '#fff6e0';
      ctx.font = `700 ${11 * zoom}px Georgia, serif`;
      ctx.textAlign = 'left';
      ctx.fillText(o.text || '', base.x + 1 * zoom, base.y - 35 * zoom);
      break;
    }
    case 'fence': {
      ctx.strokeStyle = '#8a653c'; ctx.lineWidth = 3.4 * zoom; ctx.lineCap = 'round';
      const a = project(o.x - 0.8, o.y, 0.42);
      const b = project(o.x + 0.8, o.y, 0.42);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      const a2 = project(o.x - 0.8, o.y, 0.2);
      const b2 = project(o.x + 0.8, o.y, 0.2);
      ctx.beginPath(); ctx.moveTo(a2.x, a2.y); ctx.lineTo(b2.x, b2.y); ctx.stroke();
      ctx.fillStyle = '#7a5a34';
      ctx.fillRect(base.x - 2.6 * zoom, base.y - 20 * zoom, 5.2 * zoom, 20 * zoom);
      break;
    }
    case 'hay': {
      shadowEllipse(ctx, o.x, o.y, 20 * zoom, 0.18);
      ctx.fillStyle = '#e3b55c';
      ctx.beginPath(); ctx.ellipse(base.x, base.y - 11 * zoom, 19 * zoom, 13 * zoom, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(160,110,40,0.6)'; ctx.lineWidth = 2;
      for (const t of [-0.5, 0, 0.5]) {
        ctx.beginPath();
        ctx.ellipse(base.x + t * 12 * zoom, base.y - 11 * zoom, 6 * zoom, 12 * zoom, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
    case 'crate': {
      isoBox(ctx, o.x, o.y, 0.85, 0.85, 0.55, '#b08a58', '#96754a');
      break;
    }
    case 'banner': {
      ctx.strokeStyle = '#5e3f24'; ctx.lineWidth = 3.6 * zoom;
      ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(base.x, base.y - 62 * zoom); ctx.stroke();
      const wave = Math.sin(state.time * 4 + o.seed * 10) * 4 * zoom;
      ctx.fillStyle = '#b8452f';
      ctx.beginPath();
      ctx.moveTo(base.x, base.y - 62 * zoom);
      ctx.lineTo(base.x + 24 * zoom, base.y - 56 * zoom + wave);
      ctx.lineTo(base.x + 18 * zoom, base.y - 38 * zoom + wave);
      ctx.lineTo(base.x, base.y - 42 * zoom);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f2b544';
      ctx.beginPath(); ctx.arc(base.x + 9 * zoom, base.y - 51 * zoom + wave * 0.5, 4.5 * zoom, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'pillar': {
      shadowEllipse(ctx, o.x, o.y, 20 * zoom, 0.22);
      const hgt = 74 * o.tall * zoom;
      ctx.fillStyle = '#8d8578';
      ctx.beginPath();
      ctx.moveTo(base.x - 11 * zoom, base.y);
      ctx.lineTo(base.x - 8 * zoom, base.y - hgt);
      ctx.lineTo(base.x + 9 * zoom, base.y - hgt - 5 * zoom);
      ctx.lineTo(base.x + 12 * zoom, base.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.beginPath();
      ctx.moveTo(base.x + 1 * zoom, base.y);
      ctx.lineTo(base.x + 2 * zoom, base.y - hgt - 2 * zoom);
      ctx.lineTo(base.x + 9 * zoom, base.y - hgt - 5 * zoom);
      ctx.lineTo(base.x + 12 * zoom, base.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5e7d4a';
      ctx.fillRect(base.x - 8 * zoom, base.y - hgt - 2 * zoom, 17 * zoom, 6 * zoom);
      // Carved spiral rune, faintly glowing at dusk.
      ctx.strokeStyle = darkness() > 0.25 ? 'rgba(255,205,110,0.9)' : 'rgba(70,60,48,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(base.x, base.y - hgt * 0.62, 5.5 * zoom, 0, Math.PI * 1.6);
      ctx.stroke();
      break;
    }
    case 'pier': {
      for (let i = 0; i < 5; i++) {
        const p = project(o.x + i * 1.1, o.y, 0.28);
        ctx.fillStyle = i % 2 ? '#9a7a52' : '#a6865c';
        ctx.beginPath();
        ctx.moveTo(p.x - 20 * zoom, p.y + 10 * zoom);
        ctx.lineTo(p.x + 14 * zoom, p.y - 8 * zoom);
        ctx.lineTo(p.x + 26 * zoom, p.y + 2 * zoom);
        ctx.lineTo(p.x - 8 * zoom, p.y + 20 * zoom);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(80,56,32,0.5)'; ctx.stroke();
      }
      break;
    }
    case 'boat': {
      const bob = Math.sin(state.time * 1.4 + o.seed * 20) * 3 * zoom;
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.ellipse(base.x, base.y + 8 * zoom, 40 * zoom, 11 * zoom, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7a4a2d';
      ctx.beginPath();
      ctx.moveTo(base.x - 38 * zoom, base.y - 6 * zoom + bob);
      ctx.quadraticCurveTo(base.x, base.y + 16 * zoom + bob, base.x + 40 * zoom, base.y - 10 * zoom + bob);
      ctx.lineTo(base.x + 30 * zoom, base.y - 16 * zoom + bob);
      ctx.lineTo(base.x - 28 * zoom, base.y - 14 * zoom + bob);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#5e3f24'; ctx.lineWidth = 3.4 * zoom;
      ctx.beginPath();
      ctx.moveTo(base.x, base.y - 12 * zoom + bob);
      ctx.lineTo(base.x, base.y - 74 * zoom + bob);
      ctx.stroke();
      ctx.fillStyle = o.sail || '#f3e2bb';
      ctx.beginPath();
      ctx.moveTo(base.x + 3 * zoom, base.y - 72 * zoom + bob);
      ctx.quadraticCurveTo(base.x + 34 * zoom, base.y - 44 * zoom + bob, base.x + 3 * zoom, base.y - 18 * zoom + bob);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(109,74,45,0.5)'; ctx.lineWidth = 1.4; ctx.stroke();
      break;
    }
    default:
      break;
  }
}

// --- People, horse and cart ----------------------------------------------

// A little cloaked figure with swinging limbs, a hood and — for the keeper
// and Elder Mara — a lantern that pushes back the dusk.
export function drawCharacter(ctx, x, y, opts) {
  const { cloak, facing, walkPhase, moving, lantern = false, elder = false, scale = 1 } = opts;
  const zoom = state.zoom * scale;
  shadowEllipse(ctx, x, y, 17 * zoom, 0.26);
  const base = project(x, y, 0);
  const bob = moving ? Math.abs(Math.sin(walkPhase)) * 3.4 * zoom : Math.sin(state.time * 2 + x) * 0.8 * zoom;
  const swing = moving ? Math.sin(walkPhase) * 9 * zoom : 0;
  ctx.save();
  ctx.translate(base.x, base.y - bob);
  ctx.scale(facing, 1);
  // Legs and boots.
  ctx.strokeStyle = '#4a3826';
  ctx.lineWidth = 5.5 * zoom;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-3 * zoom, -16 * zoom);
  ctx.lineTo(-3 * zoom + swing, -1 * zoom);
  ctx.moveTo(4 * zoom, -16 * zoom);
  ctx.lineTo(4 * zoom - swing, -1 * zoom);
  ctx.stroke();
  // Cloak: a bell of cloth with a lighter front panel and gold trim.
  const cloakGrad = ctx.createLinearGradient(0, -46 * zoom, 0, -12 * zoom);
  cloakGrad.addColorStop(0, mixColor(cloak, '#ffffff', 0.14));
  cloakGrad.addColorStop(1, mixColor(cloak, '#000000', 0.22));
  ctx.fillStyle = cloakGrad;
  ctx.beginPath();
  ctx.moveTo(-5 * zoom, -44 * zoom);
  ctx.quadraticCurveTo(-16 * zoom, -26 * zoom, -14 * zoom - swing * 0.25, -11 * zoom);
  ctx.quadraticCurveTo(0, -7 * zoom, 14 * zoom + swing * 0.25, -11 * zoom);
  ctx.quadraticCurveTo(15 * zoom, -28 * zoom, 6 * zoom, -44 * zoom);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(43,33,24,0.35)'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.strokeStyle = '#f2b544'; ctx.lineWidth = 2.2 * zoom;
  ctx.beginPath();
  ctx.moveTo(-13 * zoom - swing * 0.25, -12 * zoom);
  ctx.quadraticCurveTo(0, -8 * zoom, 13 * zoom + swing * 0.25, -12 * zoom);
  ctx.stroke();
  // Belt and satchel.
  ctx.fillStyle = '#5e3f24';
  ctx.fillRect(-10 * zoom, -27 * zoom, 20 * zoom, 4.4 * zoom);
  ctx.fillStyle = '#a67c4e';
  ctx.fillRect(-14 * zoom, -24 * zoom, 9 * zoom, 10 * zoom);
  // Arms: one swings, the lantern arm reaches forward.
  ctx.strokeStyle = mixColor(cloak, '#000000', 0.12);
  ctx.lineWidth = 6 * zoom;
  ctx.beginPath();
  ctx.moveTo(-6 * zoom, -40 * zoom);
  ctx.lineTo(-11 * zoom - swing * 0.7, -24 * zoom);
  ctx.stroke();
  const handX = lantern ? 15 * zoom : 11 * zoom + swing * 0.7;
  const handY = lantern ? -26 * zoom : -24 * zoom;
  ctx.beginPath();
  ctx.moveTo(6 * zoom, -40 * zoom);
  ctx.lineTo(handX, handY);
  ctx.stroke();
  ctx.fillStyle = '#f0c8a0';
  ctx.beginPath(); ctx.arc(handX, handY, 3.6 * zoom, 0, Math.PI * 2); ctx.fill();
  // Head, hood and scarf.
  ctx.fillStyle = '#f0c8a0';
  ctx.beginPath(); ctx.arc(1 * zoom, -51 * zoom, 9.5 * zoom, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = elder ? '#e8e2d4' : '#5e3f24';
  ctx.beginPath(); ctx.arc(-1 * zoom, -54 * zoom, 9.5 * zoom, Math.PI * 0.85, Math.PI * 1.95); ctx.fill();
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(-10 * zoom, -46 * zoom);
  ctx.quadraticCurveTo(-11 * zoom, -64 * zoom, 2 * zoom, -65 * zoom);
  ctx.quadraticCurveTo(13 * zoom, -63 * zoom, 11 * zoom, -48 * zoom);
  ctx.quadraticCurveTo(6 * zoom, -56 * zoom, 0, -56 * zoom);
  ctx.quadraticCurveTo(-7 * zoom, -56 * zoom, -10 * zoom, -46 * zoom);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2b2118';
  ctx.beginPath(); ctx.arc(6.5 * zoom, -51 * zoom, 1.7 * zoom, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(240,140,120,0.55)';
  ctx.beginPath(); ctx.arc(8 * zoom, -47 * zoom, 2.8 * zoom, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2b544';
  ctx.fillRect(-7 * zoom, -45 * zoom, 16 * zoom, 5 * zoom);
  if (elder) {
    // Mara's tall staff with its own small flame.
    ctx.strokeStyle = '#5e3f24'; ctx.lineWidth = 3.4 * zoom;
    ctx.beginPath();
    ctx.moveTo(14 * zoom, -2 * zoom);
    ctx.lineTo(16 * zoom, -62 * zoom);
    ctx.stroke();
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath(); ctx.arc(16 * zoom, -66 * zoom, 4.5 * zoom, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  if (lantern) {
    const lx = base.x + facing * 17 * zoom;
    const ly = base.y - bob - 22 * zoom;
    glowAt(ctx, lx, ly, 96 * zoom);
    ctx.strokeStyle = '#3d3226'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(base.x + facing * 15 * zoom, base.y - bob - 26 * zoom);
    ctx.lineTo(lx, ly - 8 * zoom);
    ctx.stroke();
    ctx.fillStyle = '#2b2118';
    ctx.fillRect(lx - 6 * zoom, ly - 8 * zoom, 12 * zoom, 15 * zoom);
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(lx - 4 * zoom, ly - 6 * zoom, 8 * zoom, 11 * zoom);
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath(); ctx.arc(lx, ly, 2.6 * zoom, 0, Math.PI * 2); ctx.fill();
  }
  return base;
}

function drawHorseCart(ctx) {
  const cart = state.cart;
  const zoom = state.zoom;
  const base = project(cart.x, cart.y, 0);
  const facing = cart.facing;
  const moving = state.player.riding && state.player.moving;
  shadowEllipse(ctx, cart.x, cart.y, 62 * zoom, 0.26);
  ctx.save();
  ctx.translate(base.x, base.y);
  ctx.scale(facing, 1);
  const gait = moving ? state.player.walkPhase : 0;
  const bounce = moving ? Math.abs(Math.sin(gait * 1.4)) * 2.4 * zoom : 0;
  // Cart bed behind, horse ahead.
  const bedY = -34 * zoom - bounce * 0.5;
  // Big spoked wheels.
  const wheel = (wx, wy, r) => {
    ctx.strokeStyle = '#5e3f24'; ctx.lineWidth = 4.4 * zoom;
    ctx.beginPath(); ctx.arc(wx, wy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 2.6 * zoom;
    for (let i = 0; i < 6; i++) {
      const a = cart.wheelPhase + (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.lineTo(wx + Math.cos(a) * r, wy + Math.sin(a) * r);
      ctx.stroke();
    }
    ctx.fillStyle = '#3d3226';
    ctx.beginPath(); ctx.arc(wx, wy, 4.4 * zoom, 0, Math.PI * 2); ctx.fill();
  };
  wheel(-38 * zoom, -17 * zoom, 17 * zoom);
  wheel(-6 * zoom, -13 * zoom, 13 * zoom);
  // Wooden bed with rails, hay and festival crates.
  ctx.fillStyle = '#a67c4e';
  ctx.fillRect(-58 * zoom, bedY, 62 * zoom, 9 * zoom);
  ctx.fillStyle = '#8a653c';
  ctx.fillRect(-58 * zoom, bedY - 15 * zoom, 62 * zoom, 6 * zoom);
  for (let i = 0; i < 6; i++) {
    ctx.fillRect((-56 + i * 11) * zoom, bedY - 15 * zoom, 3.6 * zoom, 16 * zoom);
  }
  ctx.fillStyle = '#e3b55c';
  ctx.beginPath();
  ctx.ellipse(-42 * zoom, bedY - 16 * zoom, 17 * zoom, 9 * zoom, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#b08a58';
  ctx.fillRect(-24 * zoom, bedY - 26 * zoom, 16 * zoom, 14 * zoom);
  ctx.strokeStyle = 'rgba(80,56,32,0.6)'; ctx.lineWidth = 1.6;
  ctx.strokeRect(-24 * zoom, bedY - 26 * zoom, 16 * zoom, 14 * zoom);
  // Lanterns carried in the cart glow through the side rails.
  if (state.lanternsHeld > 0) {
    for (let i = 0; i < state.lanternsHeld; i++) {
      const lx = (-50 + i * 15) * zoom;
      ctx.fillStyle = '#ffb45e';
      ctx.beginPath(); ctx.ellipse(lx, bedY - 7 * zoom, 5.5 * zoom, 7 * zoom, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Shafts to the horse.
  ctx.strokeStyle = '#6d4a2d'; ctx.lineWidth = 3.6 * zoom;
  ctx.beginPath();
  ctx.moveTo(2 * zoom, bedY + 4 * zoom);
  ctx.lineTo(30 * zoom, -36 * zoom);
  ctx.stroke();
  // Horse: chestnut body, dark mane and tail, trotting legs.
  const horseY = -38 * zoom - bounce;
  ctx.strokeStyle = '#6d4526'; ctx.lineWidth = 6 * zoom; ctx.lineCap = 'round';
  const legSwing = moving ? Math.sin(gait * 1.4) * 11 * zoom : 0;
  for (const [lx, phase] of [[26, 0], [34, Math.PI], [58, Math.PI], [66, 0]]) {
    const sw = moving ? Math.sin(gait * 1.4 + phase) * 11 * zoom : (lx % 8) - 3;
    ctx.beginPath();
    ctx.moveTo(lx * zoom, horseY + 8 * zoom);
    ctx.lineTo((lx + sw / zoom) * zoom, -2 * zoom);
    ctx.stroke();
    ctx.fillStyle = '#3d3226';
    ctx.fillRect((lx + sw / zoom - 3) * zoom, -4 * zoom, 7 * zoom, 4 * zoom);
  }
  void legSwing;
  const bodyGrad = ctx.createLinearGradient(0, horseY - 16 * zoom, 0, horseY + 14 * zoom);
  bodyGrad.addColorStop(0, '#9a6238');
  bodyGrad.addColorStop(1, '#7a4a2a');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.ellipse(46 * zoom, horseY, 27 * zoom, 15 * zoom, 0, 0, Math.PI * 2);
  ctx.fill();
  // Neck and head.
  ctx.beginPath();
  ctx.moveTo(64 * zoom, horseY - 8 * zoom);
  ctx.quadraticCurveTo(78 * zoom, horseY - 30 * zoom, 88 * zoom, horseY - 34 * zoom);
  ctx.lineTo(98 * zoom, horseY - 24 * zoom);
  ctx.quadraticCurveTo(90 * zoom, horseY - 16 * zoom, 80 * zoom, horseY - 14 * zoom);
  ctx.quadraticCurveTo(72 * zoom, horseY - 4 * zoom, 66 * zoom, horseY + 6 * zoom);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#4a3220';
  ctx.beginPath();
  ctx.moveTo(66 * zoom, horseY - 14 * zoom);
  ctx.quadraticCurveTo(76 * zoom, horseY - 34 * zoom, 86 * zoom, horseY - 38 * zoom);
  ctx.quadraticCurveTo(78 * zoom, horseY - 24 * zoom, 74 * zoom, horseY - 8 * zoom);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(84 * zoom, horseY - 36 * zoom);
  ctx.lineTo(88 * zoom, horseY - 46 * zoom);
  ctx.lineTo(92 * zoom, horseY - 35 * zoom);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2b2118';
  ctx.beginPath(); ctx.arc(88 * zoom, horseY - 29 * zoom, 2.4 * zoom, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(96 * zoom, horseY - 21 * zoom, 2 * zoom, 0, Math.PI * 2); ctx.fill();
  // Tail streaming behind.
  ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 6 * zoom;
  const tailWave = Math.sin(state.time * 3.4) * 4 * zoom;
  ctx.beginPath();
  ctx.moveTo(20 * zoom, horseY - 8 * zoom);
  ctx.quadraticCurveTo(8 * zoom, horseY + 8 * zoom + tailWave, 12 * zoom, horseY + 28 * zoom + tailWave);
  ctx.stroke();
  // Harness straps and a brass bell.
  ctx.strokeStyle = '#5e3f24'; ctx.lineWidth = 3.4 * zoom;
  ctx.beginPath();
  ctx.moveTo(58 * zoom, horseY - 14 * zoom);
  ctx.lineTo(58 * zoom, horseY + 13 * zoom);
  ctx.stroke();
  ctx.fillStyle = '#f2b544';
  ctx.beginPath(); ctx.arc(58 * zoom, horseY + 16 * zoom, 4 * zoom, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // The keeper rides up front holding the reins (drawn unflipped).
  if (state.player.riding) {
    drawCharacter(ctx, cart.x - facing * 0.15, cart.y, {
      cloak: '#b8452f', facing, walkPhase: 0, moving: false,
      lantern: true, scale: 0.92,
    });
  }
}

// --- Atmosphere -----------------------------------------------------------

function drawAtmosphere(ctx) {
  const dark = darkness();
  // Cloud shadows drifting over the fields.
  for (const cloud of state.clouds) {
    const p = project(cloud.x, cloud.y, 0);
    if (p.x < -260 || p.x > VIEW_W + 260 || p.y < -160 || p.y > VIEW_H + 160) continue;
    ctx.fillStyle = `rgba(40,60,50,${0.13 * (1 - dark * 0.6)})`;
    for (const [dx, dy, r] of cloud.puffs) {
      ctx.beginPath();
      ctx.ellipse(p.x + dx * state.zoom, p.y + dy * state.zoom * 0.45,
        r * state.zoom, r * 0.42 * state.zoom, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Day-cycle tint: dawn rose, dusk ember, midnight blue.
  const phase = state.dayPhase;
  let tint = null;
  if (phase > 0.2 && phase < 0.36) tint = `rgba(255,150,90,${0.16 * (1 - Math.abs(phase - 0.28) / 0.08)})`;
  else if (phase > 0.66 && phase < 0.84) tint = `rgba(255,110,60,${0.2 * (1 - Math.abs(phase - 0.75) / 0.09)})`;
  if (tint) { ctx.fillStyle = tint; ctx.fillRect(0, 0, VIEW_W, VIEW_H); }
  if (dark > 0.02) {
    ctx.fillStyle = `rgba(18,26,64,${dark * 0.42})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  // Stars when the night is deep enough.
  if (dark > 0.45) {
    ctx.fillStyle = `rgba(255,250,230,${(dark - 0.45) * 1.4})`;
    for (let i = 0; i < 90; i++) {
      const sx = hash2(i, 41) * VIEW_W;
      const sy = hash2(17, i) * VIEW_H * 0.55;
      const tw = 0.6 + Math.sin(state.time * 2 + i * 2.4) * 0.4;
      ctx.globalAlpha = tw;
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
    // A crescent moon keeping watch.
    ctx.fillStyle = '#f7ecd0';
    ctx.beginPath(); ctx.arc(VIEW_W - 120, 84, 24, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(18,26,64,${0.55 + dark * 0.4})`;
    ctx.beginPath(); ctx.arc(VIEW_W - 108, 76, 21, 0, Math.PI * 2); ctx.fill();
  }
  // Birds crossing the vale in loose formation.
  ctx.strokeStyle = `rgba(43,40,50,${0.75 - dark * 0.5})`;
  ctx.lineWidth = 2.2;
  for (const bird of state.birds) {
    const flap = Math.sin(state.time * 9 + bird.phase) * 5;
    ctx.beginPath();
    ctx.moveTo(bird.x - 9, bird.y + flap);
    ctx.quadraticCurveTo(bird.x - 3, bird.y - 3, bird.x, bird.y);
    ctx.quadraticCurveTo(bird.x + 3, bird.y - 3, bird.x + 9, bird.y + flap);
    ctx.stroke();
  }
  // Fireflies rising at dusk around the keeper.
  if (dark > 0.3) {
    for (const fly of state.fireflies) {
      const p = project(fly.x, fly.y, fly.z);
      if (p.x < 0 || p.x > VIEW_W || p.y < 0 || p.y > VIEW_H) continue;
      const pulse = 0.4 + Math.abs(Math.sin(state.time * 1.8 + fly.phase)) * 0.6;
      glowAt(ctx, p.x, p.y, 10, '210,255,140');
      ctx.fillStyle = `rgba(230,255,160,${pulse})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, 2.1, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Soft vignette to keep the eye on the keeper.
  const vig = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42,
    VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, `rgba(20,16,30,${0.16 + dark * 0.2})`);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function drawParticles(ctx) {
  for (const p of state.particles) {
    const s = project(p.x, p.y, p.z);
    const fade = 1 - p.life / p.maxLife;
    ctx.globalAlpha = fade;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, p.size * state.zoom, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawAcorns(ctx) {
  for (const acorn of acorns) {
    if (acorn.taken) continue;
    const p = project(acorn.x, acorn.y, 0.32 + Math.sin(state.time * 2.6 + acorn.seed * 20) * 0.08);
    if (p.x < -30 || p.x > VIEW_W + 30 || p.y < -30 || p.y > VIEW_H + 30) continue;
    glowAt(ctx, p.x, p.y, 26 * state.zoom, '255,205,80');
    const zoom = state.zoom;
    ctx.fillStyle = '#d9a84e';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 5.5 * zoom, 7 * zoom, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7a5a34';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - 5 * zoom, 6.5 * zoom, 3.6 * zoom, 0, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = '#5e3f24'; ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 8 * zoom);
    ctx.quadraticCurveTo(p.x + 3 * zoom, p.y - 12 * zoom, p.x + 6 * zoom, p.y - 11 * zoom);
    ctx.stroke();
  }
}

// The full world pass: terrain, route, depth-sorted objects and people,
// then light and weather over everything.
export function renderWorld(ctx) {
  drawTerrain(ctx);
  drawRouteDots(ctx);
  const drawables = [];
  for (const o of objects) {
    if (o.kind === 'festivalLantern' && o.spot.taken) continue;
    const p = project(o.x, o.y, 0);
    if (p.x < -240 || p.x > VIEW_W + 240 || p.y < -320 || p.y > VIEW_H + 200) continue;
    drawables.push({ depth: o.x + o.y, draw: () => drawObject(ctx, o) });
  }
  for (const npc of npcs) {
    drawables.push({
      depth: npc.x + npc.y + 0.01,
      draw: () => {
        drawCharacter(ctx, npc.x, npc.y, {
          cloak: npc.cloak, facing: npc.facing, walkPhase: npc.walkPhase,
          moving: npc.moving, lantern: npc.elder, elder: npc.elder,
          scale: npc.name === 'Pip' ? 0.78 : 1,
        });
        const p = project(npc.x, npc.y, 0);
        const near = Math.hypot(npc.x - state.player.x, npc.y - state.player.y) < 16;
        if (near || npc.elder) label(ctx, p.x, p.y - 78 * state.zoom, npc.name, 13);
        if (npc.elder && state.questStage === 0) {
          // A golden "!" so new keepers find Mara at a glance.
          const bob = Math.sin(state.time * 3) * 4;
          ctx.font = '900 30px Georgia, serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#f2b544';
          ctx.strokeStyle = '#7a4d12'; ctx.lineWidth = 4;
          ctx.strokeText('!', p.x, p.y - 104 * state.zoom + bob);
          ctx.fillText('!', p.x, p.y - 104 * state.zoom + bob);
        }
      },
    });
  }
  drawables.push({
    depth: state.cart.x + state.cart.y,
    draw: () => drawHorseCart(ctx),
  });
  if (!state.player.riding) {
    drawables.push({
      depth: state.player.x + state.player.y + 0.02,
      draw: () => drawCharacter(ctx, state.player.x, state.player.y, {
        cloak: '#b8452f', facing: state.player.facing,
        walkPhase: state.player.walkPhase, moving: state.player.moving,
        lantern: true, scale: 1.06,
      }),
    });
  }
  drawables.sort((a, b) => a.depth - b.depth);
  for (const d of drawables) d.draw();
  drawAcorns(ctx);
  drawParticles(ctx);
  drawAtmosphere(ctx);
}

function drawObject(ctx, o) {
  switch (o.kind) {
    case 'house': drawHouse(ctx, o); break;
    case 'pine': drawPine(ctx, o); break;
    case 'oak': drawOak(ctx, o); break;
    case 'lamp': drawLamp(ctx, o); break;
    case 'mill': drawMill(ctx, o); break;
    case 'castle': drawCastle(ctx, o); break;
    case 'lighthouse': drawLighthouse(ctx, o); break;
    case 'bridge': drawBridge(ctx, o); break;
    case 'bell': drawBellShrine(ctx, o); break;
    case 'festivalLantern': drawFestivalLanternShape(ctx, o.x, o.y, 1.25); break;
    default: drawSmallObject(ctx, o); break;
  }
}
