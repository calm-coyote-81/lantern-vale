// Movement for the keeper, the horse cart and the wandering villagers.
// Keys are isometric-aware: W walks up-screen, which in tile space is the
// north-west diagonal, and so on around the compass.

import { state, clamp, dist, toast } from './config.js';
import { isWalkable, distanceToRoad, acorns, npcs, TILE, tileAt } from './world.js';
import { playCoin, playFootstep } from './audio.js';
import { burstParticles } from './quests.js';

export const keys = new Set();
let stepAccumulator = 0;

// Screen-space intent -> tile-space direction. The isometric axes mean a
// screen-up step moves equally in -x and -y tile space.
function inputDirection() {
  let sx = 0, sy = 0;
  if (keys.has('w') || keys.has('arrowup')) sy -= 1;
  if (keys.has('s') || keys.has('arrowdown')) sy += 1;
  if (keys.has('a') || keys.has('arrowleft')) sx -= 1;
  if (keys.has('d') || keys.has('arrowright')) sx += 1;
  if (sx === 0 && sy === 0) return null;
  // Rotate screen vector into tile space (inverse of the iso projection).
  const tx = sx * 0.5 + sy;
  const ty = -sx * 0.5 + sy;
  const len = Math.hypot(tx, ty) || 1;
  return { x: tx / len, y: ty / len, screenX: sx };
}

function tryMove(entity, dx, dy, riding) {
  // Slide along walls: try the full step, then each axis on its own.
  if (isWalkable(entity.x + dx, entity.y + dy, riding)) {
    entity.x += dx; entity.y += dy; return true;
  }
  if (isWalkable(entity.x + dx, entity.y, riding)) { entity.x += dx; return true; }
  if (isWalkable(entity.x, entity.y + dy, riding)) { entity.y += dy; return true; }
  return false;
}

export function toggleCart() {
  const p = state.player, cart = state.cart;
  if (p.riding) {
    p.riding = false;
    // Step down beside the cart, on whichever side is clear.
    const spots = [[1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]];
    for (const [ox, oy] of spots) {
      if (isWalkable(cart.x + ox, cart.y + oy)) { p.x = cart.x + ox; p.y = cart.y + oy; break; }
    }
    toast('You hop down from the cart.');
  } else if (dist(p.x, p.y, cart.x, cart.y) < 2.6) {
    p.riding = true;
    p.x = cart.x; p.y = cart.y;
    toast('Clip-clop! Roads are fastest. F to dismount.');
  }
}

export function cartPrompt() {
  const p = state.player;
  if (p.riding) return 'F  Dismount';
  if (dist(p.x, p.y, state.cart.x, state.cart.y) < 2.6) return 'F  Ride the horse cart';
  return '';
}

export function updatePlayer(dt) {
  const p = state.player;
  p.moving = false;
  if (state.dialogue || state.won) return;

  let dir = inputDirection();
  if (dir) state.clickTarget = null;
  if (!dir && state.clickTarget) {
    const dx = state.clickTarget.x - p.x;
    const dy = state.clickTarget.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.35) state.clickTarget = null;
    else dir = { x: dx / d, y: dy / d, screenX: Math.sign(dx - dy) };
  }
  if (!dir) {
    p.stamina = clamp(p.stamina + dt * 0.25, 0, 1);
    return;
  }

  const running = (keys.has('shift')) && !p.riding && p.stamina > 0.02;
  if (running) p.stamina = clamp(p.stamina - dt * 0.22, 0, 1);
  else p.stamina = clamp(p.stamina + dt * 0.12, 0, 1);

  const onRoad = distanceToRoad(p.x, p.y) < 1.3 || tileAt(p.x, p.y).type === TILE.BRIDGE;
  let speed = p.riding ? (onRoad ? 10.5 : 6.8) : running ? 7.4 : 4.6;
  if (!p.riding && !onRoad && tileAt(p.x, p.y).type === TILE.FOREST_FLOOR) speed *= 0.82;

  const moved = tryMove(p, dir.x * speed * dt, dir.y * speed * dt, p.riding);
  if (!moved && state.clickTarget) state.clickTarget = null;
  p.moving = moved;
  if (dir.screenX !== 0) p.facing = dir.screenX > 0 ? 1 : -1;
  else if (dir.x - dir.y !== 0) p.facing = dir.x - dir.y > 0 ? 1 : -1;
  p.walkPhase += dt * (p.riding ? 7 : running ? 13 : 9.5);

  if (p.riding) {
    state.cart.x = p.x; state.cart.y = p.y;
    state.cart.facing = p.facing;
    state.cart.wheelPhase += dt * speed * 0.9;
    if (moved && Math.random() < dt * 14) spawnDust(p.x, p.y);
  }
  if (moved) {
    stepAccumulator += dt * speed;
    if (stepAccumulator > (p.riding ? 2.6 : 1.7)) {
      stepAccumulator = 0;
      playFootstep(p.riding);
    }
  }
  collectAcorns();
}

function spawnDust(x, y) {
  state.particles.push({
    x: x + (Math.random() - 0.5) * 0.8, y: y + (Math.random() - 0.5) * 0.8,
    z: 0.15, vx: (Math.random() - 0.5) * 0.6, vy: (Math.random() - 0.5) * 0.6,
    vz: 0.5 + Math.random() * 0.5, life: 0, maxLife: 0.7 + Math.random() * 0.5,
    color: 'rgba(216,190,150,0.55)', size: 4 + Math.random() * 5,
  });
}

function collectAcorns() {
  const p = state.player;
  for (const acorn of acorns) {
    if (!acorn.taken && dist(p.x, p.y, acorn.x, acorn.y) < 0.95) {
      acorn.taken = true;
      state.coins++;
      playCoin();
      burstParticles(acorn.x, acorn.y, '#ffd34d', 10);
      if (state.coins % 10 === 0) toast(`${state.coins} golden acorns! Pip will be thrilled.`);
    }
  }
}

// Villagers amble around their home spot, pausing to admire the view.
export function updateVillagers(dt) {
  for (const npc of npcs) {
    npc.moving = false;
    if (state.dialogue && state.dialogue.npc === npc) continue;
    if (npc.elder) continue; // Mara holds court by the green
    npc.wait -= dt;
    const d = dist(npc.x, npc.y, npc.tx, npc.ty);
    if (d < 0.25) {
      if (npc.wait <= 0) {
        npc.tx = npc.homeX + (Math.random() - 0.5) * 7;
        npc.ty = npc.homeY + (Math.random() - 0.5) * 7;
        npc.wait = 1.5 + Math.random() * 3.5;
      }
      continue;
    }
    if (npc.wait > 0 && d < 1) continue;
    const speed = 1.15;
    const dx = ((npc.tx - npc.x) / d) * speed * dt;
    const dy = ((npc.ty - npc.y) / d) * speed * dt;
    if (tryMove(npc, dx, dy, false)) {
      npc.moving = true;
      npc.walkPhase += dt * 8;
      npc.facing = dx - dy > 0 ? 1 : -1;
    } else {
      npc.tx = npc.x; npc.ty = npc.y; npc.wait = 1;
    }
  }
}

// The camera eases after the keeper, looking a little ahead of travel.
export function updateCamera(dt) {
  const p = state.player;
  const k = 1 - Math.exp(-dt * 4.2);
  state.camera.x += (p.x - state.camera.x) * k;
  state.camera.y += (p.y - state.camera.y) * k;
}
