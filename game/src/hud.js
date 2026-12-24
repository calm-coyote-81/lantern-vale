// Heads-up display for Lantern Vale: quest card, compass, circular
// minimap, status cluster, dialogue box, parchment full map, title,
// help, pause and the festival win screen.

import {
  state, VIEW_W, VIEW_H, WORLD_W, WORLD_H, LANDMARKS, clamp, lerp, dist,
} from './config.js';
import { tiles, TILE, routeWaypoints } from './world.js';
import {
  QUEST_TITLE, objectiveText, objectiveTarget, questPips,
  currentLanternIndex, festivalScore,
} from './quests.js';
import { darkness } from './render.js';

const MAP_COLORS = {
  [TILE.DEEP]: '#256b87', [TILE.SHALLOW]: '#4aa3b5', [TILE.BEACH]: '#e8d29a',
  [TILE.GRASS]: '#74b356', [TILE.MEADOW]: '#8ac465', [TILE.FLOWER]: '#82bd63',
  [TILE.FOREST_FLOOR]: '#3f6d38', [TILE.ROCK]: '#9a9182', [TILE.SNOW]: '#f4f7f8',
  [TILE.FARM]: '#96754a', [TILE.FARM_GOLD]: '#e3b55c', [TILE.ROAD]: '#e8cf9e',
  [TILE.PLAZA]: '#c2b294', [TILE.BRIDGE]: '#a6865c', [TILE.SAND_PATH]: '#e8d29a',
};

let terrainCanvas = null;

// Prerender the whole vale at one pixel per tile; both maps sample it.
function buildTerrainCanvas() {
  terrainCanvas = document.createElement('canvas');
  terrainCanvas.width = WORLD_W;
  terrainCanvas.height = WORLD_H;
  const g = terrainCanvas.getContext('2d');
  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      const t = tiles[y * WORLD_W + x];
      g.fillStyle = MAP_COLORS[t.type] || '#74b356';
      g.fillRect(x, y, 1, 1);
      if (t.elev > 1.6 && t.type !== TILE.SNOW) {
        g.fillStyle = `rgba(90,80,66,${clamp((t.elev - 1.6) * 0.3, 0, 0.5)})`;
        g.fillRect(x, y, 1, 1);
      }
    }
  }
}

function panel(ctx, x, y, w, h, radius = 14) {
  ctx.fillStyle = 'rgba(38,28,18,0.78)';
  ctx.strokeStyle = 'rgba(242,181,68,0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,246,224,0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 4, w - 8, h - 8, radius - 3);
  ctx.stroke();
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line); line = word;
    } else line = trial;
  }
  if (line) lines.push(line);
  return lines;
}

function drawQuestCard(ctx) {
  const x = 18, y = 16, w = 372, h = 118;
  panel(ctx, x, y, w, h);
  // Little lantern glyph beside the title.
  ctx.fillStyle = '#ffb45e';
  ctx.beginPath(); ctx.ellipse(x + 28, y + 30, 9, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7a4d12';
  ctx.fillRect(x + 22, y + 15, 12, 4);
  ctx.fillRect(x + 22, y + 41, 12, 4);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f2b544';
  ctx.font = '700 19px Georgia, serif';
  ctx.fillText(QUEST_TITLE, x + 48, y + 36);
  ctx.fillStyle = '#fff6e0';
  ctx.font = '600 16.5px Georgia, serif';
  const lines = wrapText(ctx, objectiveText(), w - 36);
  lines.slice(0, 2).forEach((line, i) => ctx.fillText(line, x + 18, y + 62 + i * 21));
  // Progress pips: talk · lantern · lantern · lantern · circle · bell.
  const { lit, total } = questPips();
  for (let i = 0; i < total; i++) {
    const px = x + 26 + i * 26, py = y + h - 16;
    ctx.beginPath(); ctx.arc(px, py, 7, 0, Math.PI * 2);
    ctx.fillStyle = i < lit ? '#ffb45e' : 'rgba(255,246,224,0.18)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(242,181,68,0.8)'; ctx.lineWidth = 1.4; ctx.stroke();
  }
  const target = objectiveTarget();
  const d = Math.round(dist(state.player.x, state.player.y, target.x, target.y) * 12);
  ctx.fillStyle = '#e8d9ae';
  ctx.font = '600 14.5px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${target.label} · ${d} m`, x + w - 16, y + h - 11);
}

function drawCompass(ctx) {
  const w = 330, h = 40, x = VIEW_W / 2 - w / 2, y = 14;
  panel(ctx, x, y, w, h, 20);
  const target = objectiveTarget();
  const dx = target.x - state.player.x, dy = target.y - state.player.y;
  // Bearing measured clockwise from north (the -x,-y diagonal on screen).
  const bearing = Math.atan2(dx - dy, -(dx + dy));
  ctx.textAlign = 'center';
  const marks = [['N', 0], ['E', Math.PI / 2], ['S', Math.PI], ['W', -Math.PI / 2]];
  for (const [letter, angle] of marks) {
    let rel = angle - bearing;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const px = VIEW_W / 2 + (rel / Math.PI) * (w / 2 - 26);
    ctx.fillStyle = letter === 'N' ? '#f2b544' : 'rgba(255,246,224,0.75)';
    ctx.font = '700 16px Georgia, serif';
    ctx.fillText(letter, px, y + 26);
  }
  for (let i = -6; i <= 6; i++) {
    const px = VIEW_W / 2 + i * 24;
    ctx.strokeStyle = 'rgba(255,246,224,0.35)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(px, y + h - 9);
    ctx.lineTo(px, y + h - (i % 3 === 0 ? 16 : 12));
    ctx.stroke();
  }
  // Objective diamond pinned at the centre of the strip.
  ctx.fillStyle = '#f2b544';
  ctx.beginPath();
  ctx.moveTo(VIEW_W / 2, y + 5);
  ctx.lineTo(VIEW_W / 2 + 7, y + 13);
  ctx.lineTo(VIEW_W / 2, y + 21);
  ctx.lineTo(VIEW_W / 2 - 7, y + 13);
  ctx.closePath(); ctx.fill();
}

function drawMinimap(ctx) {
  if (!terrainCanvas) buildTerrainCanvas();
  const r = 92;
  const cx = VIEW_W - r - 20, cy = r + 18;
  // Wooden rim and parchment ring.
  ctx.fillStyle = 'rgba(38,28,18,0.85)';
  ctx.beginPath(); ctx.arc(cx, cy, r + 9, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#f2b544'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(cx, cy, r + 9, 0, Math.PI * 2); ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  // North-up view centred on the keeper, 64 tiles across.
  const span = 64;
  const sx = state.player.x - span / 2, sy = state.player.y - span / 2;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(terrainCanvas, sx, sy, span, span, cx - r, cy - r, r * 2, r * 2);
  const toMap = (wx, wy) => ({
    x: cx + ((wx - state.player.x) / span) * r * 2,
    y: cy + ((wy - state.player.y) / span) * r * 2,
  });
  // Route dots on the minimap too.
  const target = objectiveTarget();
  const points = [{ x: state.player.x, y: state.player.y },
    ...routeWaypoints(state.questStage, currentLanternIndex()).map(([x, y]) => ({ x, y })),
    { x: target.x, y: target.y }];
  ctx.strokeStyle = 'rgba(255,246,224,0.95)';
  ctx.lineWidth = 4.4;
  ctx.setLineDash([1, 7]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  points.forEach((p, i) => {
    const m = toMap(p.x, p.y);
    if (i === 0) ctx.moveTo(m.x, m.y); else ctx.lineTo(m.x, m.y);
  });
  ctx.stroke();
  ctx.strokeStyle = '#f2a81e';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.setLineDash([]);
  // Landmark icons.
  ctx.textAlign = 'center';
  for (const lm of Object.values(LANDMARKS)) {
    const m = toMap(lm.x, lm.y);
    if (Math.hypot(m.x - cx, m.y - cy) > r - 12) continue;
    ctx.fillStyle = 'rgba(38,28,18,0.8)';
    ctx.beginPath(); ctx.arc(m.x, m.y, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.font = '700 12px Georgia, serif';
    ctx.fillText(lm.icon, m.x, m.y + 4.5);
  }
  // Objective pulse.
  const tm = toMap(target.x, target.y);
  const clampedX = clamp(tm.x, cx - r + 14, cx + r - 14);
  const clampedY = clamp(tm.y, cy - r + 14, cy + r - 14);
  const pulse = 8 + Math.sin(state.time * 4) * 2.4;
  ctx.strokeStyle = '#f2b544'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(clampedX, clampedY, pulse, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#f2b544';
  ctx.beginPath();
  ctx.moveTo(clampedX, clampedY - 7); ctx.lineTo(clampedX + 5.5, clampedY);
  ctx.lineTo(clampedX, clampedY + 7); ctx.lineTo(clampedX - 5.5, clampedY);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  // Player arrow at the centre, pointing screen-ward of travel.
  const p = state.player;
  const angle = Math.atan2(p.facing, -1) + (p.moving ? 0 : 0);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(p.moving ? angle : -Math.PI / 2 + (p.facing > 0 ? 0.5 : -0.5));
  ctx.fillStyle = '#fff6e0';
  ctx.strokeStyle = '#b8452f'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(11, 0); ctx.lineTo(-8, -7); ctx.lineTo(-4, 0); ctx.lineTo(-8, 7);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  // North marker and map hint.
  ctx.fillStyle = '#f2b544';
  ctx.font = '900 17px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', cx, cy - r - 14);
  ctx.fillStyle = 'rgba(255,246,224,0.85)';
  ctx.font = '600 13px Georgia, serif';
  ctx.fillText('M  full map', cx, cy + r + 26);
}

function drawStatusCluster(ctx) {
  const x = 18, y = VIEW_H - 92, w = 300, h = 76;
  panel(ctx, x, y, w, h);
  // Hearts (the vale is cozy; they never empty) and stamina.
  ctx.textAlign = 'left';
  for (let i = 0; i < 3; i++) {
    const hx = x + 26 + i * 30, hy = y + 26;
    ctx.fillStyle = '#e2693a';
    ctx.beginPath();
    ctx.moveTo(hx, hy + 8);
    ctx.bezierCurveTo(hx - 13, hy - 4, hx - 6, hy - 14, hx, hy - 6);
    ctx.bezierCurveTo(hx + 6, hy - 14, hx + 13, hy - 4, hx, hy + 8);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,246,224,0.2)';
  ctx.beginPath(); ctx.roundRect(x + 118, y + 15, 118, 11, 6); ctx.fill();
  const stamGrad = ctx.createLinearGradient(x + 118, 0, x + 236, 0);
  stamGrad.addColorStop(0, '#7fb95a'); stamGrad.addColorStop(1, '#a8d47e');
  ctx.fillStyle = stamGrad;
  ctx.beginPath();
  ctx.roundRect(x + 118, y + 15, 118 * clamp(state.player.stamina, 0, 1), 11, 6);
  ctx.fill();
  // (the green bar is stamina; the clock sits at the card's right edge)
  // Acorns, lanterns and the clock.
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath(); ctx.ellipse(x + 28, y + 54, 8, 10, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7a5a34';
  ctx.beginPath(); ctx.ellipse(x + 28, y + 47, 9.5, 5, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#fff6e0';
  ctx.font = '700 19px Georgia, serif';
  ctx.fillText(`× ${state.coins}`, x + 44, y + 61);
  for (let i = 0; i < 3; i++) {
    const lx = x + 128 + i * 30, ly = y + 54;
    const held = i < state.lanternsHeld + state.lanternsPlaced;
    ctx.fillStyle = held ? '#ffb45e' : 'rgba(255,246,224,0.16)';
    ctx.beginPath(); ctx.ellipse(lx, ly, 9, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a4d12';
    ctx.fillRect(lx - 6, ly - 15, 12, 4);
    ctx.fillRect(lx - 6, ly + 11, 12, 4);
  }
  const phase = state.dayPhase;
  const phaseName = phase < 0.22 ? 'Night' : phase < 0.34 ? 'Dawn'
    : phase < 0.66 ? 'Day' : phase < 0.82 ? 'Dusk' : 'Night';
  const icon = phaseName === 'Day' ? '☀' : phaseName === 'Night' ? '☾' : '◐';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '700 17px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${icon} ${phaseName}`, x + w - 16, y + 61);
  // Elapsed time, small and honest.
  const mins = Math.floor(state.playTime / 60);
  const secs = Math.floor(state.playTime % 60);
  ctx.fillStyle = 'rgba(255,246,224,0.65)';
  ctx.font = '600 13px Georgia, serif';
  ctx.fillText(`${mins}:${String(secs).padStart(2, '0')}`, x + w - 16, y + 26);
}

function drawPromptAndToast(ctx) {
  if (state.prompt && !state.dialogue) {
    ctx.font = '700 17px Georgia, serif';
    const w = ctx.measureText(state.prompt).width + 44;
    const x = VIEW_W / 2 - w / 2, y = VIEW_H - 84;
    panel(ctx, x, y, w, 42, 21);
    ctx.fillStyle = '#fff6e0';
    ctx.textAlign = 'center';
    ctx.fillText(state.prompt, VIEW_W / 2, y + 28);
  }
  if (state.toast && state.time < state.toast.until) {
    const fade = clamp((state.toast.until - state.time) / 0.5, 0, 1);
    ctx.globalAlpha = fade;
    ctx.font = '700 18px Georgia, serif';
    const w = ctx.measureText(state.toast.text).width + 52;
    const x = VIEW_W / 2 - w / 2, y = 118;
    panel(ctx, x, y, w, 46, 23);
    ctx.fillStyle = '#ffd98a';
    ctx.textAlign = 'center';
    ctx.fillText(state.toast.text, VIEW_W / 2, y + 30);
    ctx.globalAlpha = 1;
  }
}

function drawDialogue(ctx) {
  const d = state.dialogue;
  if (!d) return;
  const w = 760, h = 128, x = VIEW_W / 2 - w / 2, y = VIEW_H - h - 26;
  panel(ctx, x, y, w, h, 16);
  ctx.fillStyle = '#f2b544';
  ctx.font = '700 19px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(d.speaker, x + 28, y + 38);
  ctx.fillStyle = '#fff6e0';
  ctx.font = '600 19px Georgia, serif';
  const lines = wrapText(ctx, d.lines[d.index], w - 56);
  lines.slice(0, 2).forEach((line, i) => ctx.fillText(line, x + 28, y + 70 + i * 25));
  ctx.fillStyle = 'rgba(255,246,224,0.7)';
  ctx.font = '600 13.5px Georgia, serif';
  ctx.textAlign = 'right';
  const more = d.index < d.lines.length - 1 ? 'Enter ▸' : 'Enter ✓';
  ctx.fillText(`${d.index + 1}/${d.lines.length}   ${more}`, x + w - 24, y + h - 16);
}

export function drawHud(ctx) {
  drawQuestCard(ctx);
  drawCompass(ctx);
  drawMinimap(ctx);
  drawStatusCluster(ctx);
  drawPromptAndToast(ctx);
  drawDialogue(ctx);
  // Mute state, tucked under the minimap hint.
  ctx.fillStyle = 'rgba(255,246,224,0.65)';
  ctx.font = '600 12.5px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText(state.muted ? 'N  sound off' : 'N  sound on', VIEW_W - 22, VIEW_H - 18);
}

// --- Full parchment map ----------------------------------------------------

export function drawFullMap(ctx) {
  if (!terrainCanvas) buildTerrainCanvas();
  ctx.fillStyle = 'rgba(24,18,12,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 1000, h = 640, x = VIEW_W / 2 - w / 2, y = VIEW_H / 2 - h / 2;
  // Parchment with burnt-ish edges.
  const grad = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 120, VIEW_W / 2, VIEW_H / 2, 640);
  grad.addColorStop(0, '#f6e7c4');
  grad.addColorStop(0.8, '#eed9ac');
  grad.addColorStop(1, '#d9bc82');
  ctx.fillStyle = grad;
  ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.fill(); ctx.stroke();
  const mapX = x + 36, mapY = y + 74, mapW = w - 252, mapH = h - 118;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(mapX, mapY, mapW, mapH, 10); ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(terrainCanvas, mapX, mapY, mapW, mapH);
  ctx.fillStyle = 'rgba(217,188,130,0.28)'; // age the colours
  ctx.fillRect(mapX, mapY, mapW, mapH);
  const toMap = (wx, wy) => ({
    x: mapX + (wx / WORLD_W) * mapW,
    y: mapY + (wy / WORLD_H) * mapH,
  });
  // The whole festival route, village to bell, dashed in ember ink.
  const L = LANDMARKS;
  const festivalRoute = [
    [L.village.x, L.village.y], [44, 88], [52, 80], [L.mill.x, L.mill.y],
    [66, 68], [76, 65], [L.bridge.x, L.bridge.y], [94, 58], [104, 51],
    [L.castle.x, L.castle.y], [118, 60], [122, 76], [L.harbor.x, L.harbor.y],
    [131, 102], [L.lighthouse.x, L.lighthouse.y], [116, 106], [104, 118],
    [L.circle.x, L.circle.y],
  ];
  ctx.strokeStyle = 'rgba(255,246,224,0.9)';
  ctx.lineWidth = 5.5;
  ctx.setLineDash([1, 9]); ctx.lineCap = 'round';
  ctx.beginPath();
  festivalRoute.forEach(([wx, wy], i) => {
    const m = toMap(wx, wy);
    if (i === 0) ctx.moveTo(m.x, m.y); else ctx.lineTo(m.x, m.y);
  });
  ctx.stroke();
  ctx.strokeStyle = '#c9553e';
  ctx.lineWidth = 3.2;
  ctx.stroke();
  ctx.setLineDash([]);
  // Landmarks with name plates.
  ctx.textAlign = 'center';
  for (const lm of Object.values(LANDMARKS)) {
    const m = toMap(lm.x, lm.y);
    ctx.fillStyle = '#2b2118';
    ctx.beginPath(); ctx.arc(m.x, m.y, 13, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#f2b544'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#ffd98a';
    ctx.font = '700 14px Georgia, serif';
    ctx.fillText(lm.icon, m.x, m.y + 5);
    ctx.font = '700 15.5px Georgia, serif';
    const labelW = ctx.measureText(lm.name).width + 14;
    const ly = m.y - 24;
    ctx.fillStyle = 'rgba(246,231,196,0.92)';
    ctx.beginPath(); ctx.roundRect(m.x - labelW / 2, ly - 15, labelW, 21, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(138,106,66,0.7)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#4a3826';
    ctx.fillText(lm.name, m.x, ly);
  }
  // Keeper marker with a soft halo.
  const pm = toMap(state.player.x, state.player.y);
  ctx.fillStyle = 'rgba(242,181,68,0.35)';
  ctx.beginPath(); ctx.arc(pm.x, pm.y, 17 + Math.sin(state.time * 3.4) * 3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b8452f';
  ctx.strokeStyle = '#fff6e0'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(pm.x, pm.y, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#4a3826';
  ctx.font = '700 14px Georgia, serif';
  ctx.fillText('You', pm.x, pm.y + 26);
  ctx.restore();
  ctx.strokeStyle = 'rgba(138,106,66,0.8)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(mapX, mapY, mapW, mapH, 10); ctx.stroke();
  // Title and compass rose.
  ctx.fillStyle = '#4a3826';
  ctx.font = '900 31px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('Lantern Vale', x + 38, y + 48);
  ctx.font = 'italic 600 16px Georgia, serif';
  ctx.fillStyle = '#7a5a34';
  ctx.fillText('the festival road, drawn by Elder Mara', x + 262, y + 48);
  const roseX = x + w - 112, roseY = y + 118;
  ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(roseX, roseY, 40, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const len = i % 2 === 0 ? 38 : 24;
    ctx.fillStyle = i % 2 === 0 ? '#b8452f' : '#d9bc82';
    ctx.beginPath();
    ctx.moveTo(roseX + Math.cos(a) * len, roseY + Math.sin(a) * len);
    ctx.lineTo(roseX + Math.cos(a + 0.32) * 9, roseY + Math.sin(a + 0.32) * 9);
    ctx.lineTo(roseX + Math.cos(a - 0.32) * 9, roseY + Math.sin(a - 0.32) * 9);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#4a3826';
  ctx.font = '900 18px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', roseX, roseY - 48);
  // Legend column.
  const lx = x + w - 196;
  let ly = y + 196;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#4a3826';
  ctx.font = '900 18px Georgia, serif';
  ctx.fillText('Legend', lx, ly);
  ly += 14;
  const legend = [
    ['⌂', 'Lantern Village'], ['✳', 'Old Mill'], ['⌒', 'Stonebridge'],
    ['♜', 'Ember Castle'], ['⚓', 'Gull Harbor'], ['✦', 'Beacon Light'],
    ['♪', 'Sunken Bell'],
  ];
  ctx.font = '600 15.5px Georgia, serif';
  for (const [icon, name] of legend) {
    ly += 27;
    ctx.fillStyle = '#2b2118';
    ctx.beginPath(); ctx.arc(lx + 11, ly - 5, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.textAlign = 'center';
    ctx.fillText(icon, lx + 11, ly);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#4a3826';
    ctx.fillText(name, lx + 32, ly);
  }
  ly += 40;
  ctx.strokeStyle = '#c9553e'; ctx.lineWidth = 3.4;
  ctx.setLineDash([1, 8]); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(lx + 2, ly - 5); ctx.lineTo(lx + 26, ly - 5); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#4a3826';
  ctx.fillText('Festival route', lx + 32, ly);
  ly += 34;
  ctx.font = 'italic 600 14.5px Georgia, serif';
  ctx.fillStyle = '#7a5a34';
  wrapText(ctx, objectiveText(), 168).forEach((line) => { ctx.fillText(line, lx, ly); ly += 20; });
  ctx.fillStyle = '#4a3826';
  ctx.font = '700 14.5px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('M or Esc to close', VIEW_W / 2, y + h - 18);
}

// --- Title, help, pause, win ----------------------------------------------

function bigPanel(ctx, w, h) {
  const x = VIEW_W / 2 - w / 2, y = VIEW_H / 2 - h / 2;
  ctx.fillStyle = 'rgba(20,16,26,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, 'rgba(52,38,24,0.94)');
  grad.addColorStop(1, 'rgba(34,26,20,0.96)');
  ctx.fillStyle = grad;
  ctx.strokeStyle = '#f2b544'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 22); ctx.fill(); ctx.stroke();
  return { x, y };
}

function lanternRow(ctx, cx, cy, count = 5) {
  for (let i = 0; i < count; i++) {
    const lx = cx + (i - (count - 1) / 2) * 54;
    const bob = Math.sin(state.time * 2 + i * 1.3) * 4;
    const grad = ctx.createRadialGradient(lx, cy + bob, 2, lx, cy + bob, 20);
    grad.addColorStop(0, '#fff3cf');
    grad.addColorStop(0.6, '#ffb45e');
    grad.addColorStop(1, 'rgba(226,105,58,0.15)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.ellipse(lx, cy + bob, 15, 19, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a4d12';
    ctx.fillRect(lx - 7, cy - 22 + bob, 14, 5);
    ctx.fillRect(lx - 7, cy + 17 + bob, 14, 5);
  }
}

export function drawTitle(ctx) {
  const { x, y } = bigPanel(ctx, 780, 560);
  lanternRow(ctx, VIEW_W / 2, y + 62);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '900 62px Georgia, serif';
  ctx.fillText('Lantern Vale', VIEW_W / 2, y + 152);
  ctx.fillStyle = '#f2b544';
  ctx.font = 'italic 700 27px Georgia, serif';
  ctx.fillText('— The Sunken Bell —', VIEW_W / 2, y + 194);
  ctx.fillStyle = '#fff6e0';
  ctx.font = '600 18.5px Georgia, serif';
  const story = [
    'Tonight the vale holds its festival. Gather the three lanterns from',
    'mill, castle and beacon, carry them to the stone circle, and ring',
    'the Sunken Bell before the dark forgets the way home.',
  ];
  story.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, y + 240 + i * 27));
  // Controls in two tidy columns.
  const controls = [
    ['WASD / Arrows', 'walk the vale'], ['Shift', 'run (stamina)'],
    ['E', 'talk · take · ring'], ['F', 'ride the horse cart'],
    ['M', 'parchment map'], ['Mouse', 'click to walk · wheel zoom'],
    ['H', 'help'], ['P', 'pause'],
  ];
  ctx.font = '600 16.5px Georgia, serif';
  controls.forEach(([key, what], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const cx = x + 120 + col * 330;
    const cy = y + 352 + row * 34;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText(key, cx + 118, cy);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,246,224,0.88)';
    ctx.fillText(what, cx + 134, cy);
  });
  const pulse = 0.72 + Math.sin(state.time * 3.2) * 0.28;
  ctx.globalAlpha = pulse;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb45e';
  ctx.font = '900 24px Georgia, serif';
  ctx.fillText('Click or press Enter to begin', VIEW_W / 2, y + 522);
  ctx.globalAlpha = 1;
}

export function drawHelp(ctx) {
  const { x, y } = bigPanel(ctx, 720, 520);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '900 38px Georgia, serif';
  ctx.fillText('Keeper’s Handbook', VIEW_W / 2, y + 66);
  const rows = [
    ['WASD / Arrow keys', 'Walk — directions follow the screen'],
    ['Shift', 'Run while stamina lasts'],
    ['E', 'Talk, take lanterns, place them, ring the bell'],
    ['F', 'Mount or dismount the horse cart (roads are fastest)'],
    ['M', 'Open the parchment map of the whole vale'],
    ['Mouse click', 'Walk to a spot · wheel zooms the view'],
    ['N', 'Toggle sound'],
    ['P / H', 'Pause · this handbook'],
    ['', ''],
    ['The festival', 'Talk to Elder Mara, fetch 3 lanterns, ring the bell'],
    ['Golden acorns', '40 hidden near the roads — Pip is counting'],
  ];
  ctx.font = '600 17.5px Georgia, serif';
  rows.forEach(([key, what], i) => {
    const cy = y + 118 + i * 34;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText(key, x + 248, cy);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff6e0';
    ctx.fillText(what, x + 268, cy);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,246,224,0.75)';
  ctx.font = '600 15px Georgia, serif';
  ctx.fillText('H or Esc to close', VIEW_W / 2, y + 492);
}

export function drawPause(ctx) {
  const { y } = bigPanel(ctx, 460, 240);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '900 44px Georgia, serif';
  ctx.fillText('Paused', VIEW_W / 2, y + 96);
  ctx.fillStyle = '#fff6e0';
  ctx.font = '600 18px Georgia, serif';
  ctx.fillText('The vale waits for you, Keeper.', VIEW_W / 2, y + 140);
  ctx.fillStyle = 'rgba(255,246,224,0.75)';
  ctx.font = '600 15px Georgia, serif';
  ctx.fillText('P or Esc to resume', VIEW_W / 2, y + 196);
}

export function drawWin(ctx) {
  const { y } = bigPanel(ctx, 680, 520);
  lanternRow(ctx, VIEW_W / 2, y + 58, 7);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '900 46px Georgia, serif';
  ctx.fillText('The Bell Rings!', VIEW_W / 2, y + 142);
  ctx.fillStyle = '#fff6e0';
  ctx.font = '600 19px Georgia, serif';
  ctx.fillText('Lantern light spills over the vale, and every window answers.', VIEW_W / 2, y + 182);
  const score = festivalScore();
  // Stars.
  for (let i = 0; i < 3; i++) {
    const sx = VIEW_W / 2 + (i - 1) * 84, sy = y + 238;
    ctx.fillStyle = i < score.stars ? '#f2b544' : 'rgba(255,246,224,0.18)';
    ctx.strokeStyle = '#7a4d12'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      const r = k % 2 === 0 ? 30 : 13;
      const px = sx + Math.cos(a) * r, py = sy + Math.sin(a) * r;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  const mins = Math.floor(state.playTime / 60);
  const secs = Math.floor(state.playTime % 60);
  const rows = [
    ['Festival time', `${mins}:${String(secs).padStart(2, '0')}`],
    ['Golden acorns', `${state.coins} / 40  (+${score.acornPoints})`],
    ['Swift keeper bonus', `+${score.timeBonus}`],
    ['Total score', `${score.total}`],
  ];
  ctx.font = '600 19px Georgia, serif';
  rows.forEach(([key, value], i) => {
    const cy = y + 316 + i * 38;
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,246,224,0.85)';
    ctx.fillText(key, VIEW_W / 2 - 24, cy);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd98a';
    ctx.font = '700 19px Georgia, serif';
    ctx.fillText(value, VIEW_W / 2 + 24, cy);
    ctx.font = '600 19px Georgia, serif';
  });
  const pulse = 0.72 + Math.sin(state.time * 3.2) * 0.28;
  ctx.globalAlpha = pulse;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb45e';
  ctx.font = '900 21px Georgia, serif';
  ctx.fillText('Press R to celebrate again', VIEW_W / 2, y + 486);
  ctx.globalAlpha = 1;
  void darkness;
  void lerp;
}
