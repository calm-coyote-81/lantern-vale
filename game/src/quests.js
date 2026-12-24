// The festival quest chain: talk, gather, carry, ring. Each stage knows
// its objective text, its target on the map and what happens on arrival.

import { state, LANDMARKS, LANTERN_SPOTS, toast, dist } from './config.js';
import { npcs } from './world.js';
import { playPickup, playQuestFanfare, playBell } from './audio.js';

export const QUEST_TITLE = 'The Sunken Bell Festival';

export function currentLanternIndex() {
  return LANTERN_SPOTS.findIndex((s) => !s.taken);
}

export function objectiveTarget() {
  const L = LANDMARKS;
  switch (state.questStage) {
    case 0: return { x: L.village.x + 1.2, y: L.village.y - 0.6, label: 'Elder Mara' };
    case 1: {
      const i = currentLanternIndex();
      const spot = LANTERN_SPOTS[Math.max(0, i)];
      return { x: spot.x, y: spot.y, label: spot.place };
    }
    case 2: return { x: L.circle.x, y: L.circle.y + 3, label: 'Stone Circle' };
    case 3: return { x: L.circle.x, y: L.circle.y + 2.4, label: 'Sunken Bell' };
    default: return { x: L.circle.x, y: L.circle.y, label: 'Festival!' };
  }
}

export function objectiveText() {
  switch (state.questStage) {
    case 0: return 'Speak with Elder Mara in Lantern Village';
    case 1: {
      const spot = LANTERN_SPOTS[Math.max(0, currentLanternIndex())];
      return `Collect the festival lantern at ${spot.place}`;
    }
    case 2: return 'Carry the lanterns to the Sunken Bell stone circle';
    case 3: return 'Ring the Sunken Bell!';
    default: return 'The vale glows again — festival complete!';
  }
}

// Progress pips for the quest card: talk, three lanterns, circle, bell.
export function questPips() {
  const lit = state.questStage === 0 ? 0
    : 1 + (3 - LANTERN_SPOTS.filter((s) => !s.taken).length)
      + (state.questStage >= 3 ? 1 : 0)
      + (state.questStage >= 4 ? 1 : 0);
  return { lit: Math.min(lit, 6), total: 6 };
}

export function startDialogue(npc) {
  state.dialogue = { speaker: npc.name, lines: npc.lines, index: 0, npc };
}

export function advanceDialogue() {
  const d = state.dialogue;
  if (!d) return;
  d.index++;
  if (d.index >= d.lines.length) {
    const wasElder = d.npc && d.npc.elder;
    state.dialogue = null;
    if (wasElder && state.questStage === 0) {
      state.questStage = 1;
      playQuestFanfare();
      toast('Quest updated: fetch the three festival lanterns!');
    }
  }
}

// What the keeper can do right here, right now — drives the context prompt
// and the E key. Returns { label, action } or null.
export function nearbyInteraction() {
  const p = state.player;
  if (state.dialogue) return { label: 'Enter  Continue', action: advanceDialogue };
  for (const npc of npcs) {
    if (dist(p.x, p.y, npc.x, npc.y) < 2.7) {
      return { label: `E  Talk to ${npc.name}`, action: () => startDialogue(npc) };
    }
  }
  if (state.questStage === 1) {
    const i = currentLanternIndex();
    if (i >= 0) {
      const spot = LANTERN_SPOTS[i];
      if (dist(p.x, p.y, spot.x, spot.y) < 2.4) {
        return { label: 'E  Take the festival lantern', action: () => collectLantern(i) };
      }
    }
  }
  if (state.questStage === 2 && dist(p.x, p.y, LANDMARKS.circle.x, LANDMARKS.circle.y) < 5.2) {
    return { label: 'E  Place the three lanterns', action: placeLanterns };
  }
  if (state.questStage === 3 && dist(p.x, p.y, LANDMARKS.circle.x, LANDMARKS.circle.y) < 3.4) {
    return { label: 'E  Ring the Sunken Bell', action: ringBell };
  }
  return null;
}

function collectLantern(index) {
  const spot = LANTERN_SPOTS[index];
  spot.taken = true;
  state.lanternsHeld++;
  playPickup();
  burstParticles(spot.x, spot.y, '#f2b544', 26);
  const left = LANTERN_SPOTS.filter((s) => !s.taken).length;
  if (left === 0) {
    state.questStage = 2;
    playQuestFanfare();
    toast('All three lanterns gathered! To the stone circle!');
  } else {
    toast(`Lantern collected from ${spot.place} — ${left} to go.`);
  }
}

function placeLanterns() {
  state.lanternsPlaced = 3;
  state.lanternsHeld = 0;
  state.questStage = 3;
  // Dusk falls as the lanterns take their places — the bell rings at twilight.
  state.dayPhase = Math.max(state.dayPhase, 0.74);
  playQuestFanfare();
  const c = LANDMARKS.circle;
  burstParticles(c.x, c.y, '#ffb45e', 60);
  toast('The lanterns glow. Now — ring the Sunken Bell!');
}

function ringBell() {
  state.questStage = 4;
  state.won = true;
  playBell();
  const c = LANDMARKS.circle;
  burstParticles(c.x, c.y - 1, '#ffd98a', 120);
  burstParticles(c.x, c.y, '#f2b544', 80);
}

// Little sparks for pickups and celebrations; render.js draws them.
export function burstParticles(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const speed = 0.6 + Math.random() * 2.2;
    state.particles.push({
      x, y, z: 0.6 + Math.random() * 0.8,
      vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
      vz: 1.2 + Math.random() * 2.2,
      life: 0, maxLife: 0.9 + Math.random() * 1.1,
      color, size: 2 + Math.random() * 3,
    });
  }
}

export function updateParticles(dt) {
  for (const p of state.particles) {
    p.life += dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.z += p.vz * dt; p.vz -= 4.5 * dt;
    if (p.z < 0.05) { p.z = 0.05; p.vz = 0; }
  }
  state.particles = state.particles.filter((p) => p.life < p.maxLife);
}

// Final score card numbers: swift keepers and acorn hunters shine.
export function festivalScore() {
  const minutes = state.playTime / 60;
  const timeBonus = Math.max(0, Math.round(600 - minutes * 45));
  const acornPoints = state.coins * 25;
  const total = 500 + timeBonus + acornPoints;
  const stars = total >= 1150 ? 3 : total >= 850 ? 2 : 1;
  return { timeBonus, acornPoints, total, stars };
}
