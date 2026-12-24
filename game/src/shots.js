// Screenshot staging: ?shot=vale|bridge|map|dusk places the keeper in a
// deterministic, story-rich moment so each capture shows real gameplay —
// quest card, minimap, route dots, landmarks and all.

import { state, LANDMARKS, LANTERN_SPOTS } from './config.js';
import { npcs } from './world.js';

export function applyShotStaging() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (!shot) return;
  state.shot = shot;
  state.started = true;
  state.time = 12.4; // fixed animation phase: sails, smoke and sparkle posed
  const L = LANDMARKS;
  const p = state.player;

  if (shot === 'vale') {
    // Dawn on the village green: Mara waiting, cart parked, route leading out.
    state.dayPhase = 0.3;
    state.questStage = 0;
    p.x = L.village.x - 0.6; p.y = L.village.y + 2.6;
    p.facing = 1;
    state.cart.x = L.village.x - 3.4; state.cart.y = L.village.y + 4.8;
    state.cart.facing = 1;
    state.coins = 6;
    state.playTime = 74;
    state.camera.x = p.x; state.camera.y = p.y - 1;
  } else if (shot === 'bridge') {
    // Mid-Stonebridge on the cart, castle ahead, two lanterns aboard.
    state.dayPhase = 0.44;
    state.questStage = 1;
    LANTERN_SPOTS[0].taken = true;
    state.lanternsHeld = 1;
    p.x = L.bridge.x - 0.5; p.y = L.bridge.y;
    p.riding = true; p.moving = true; p.facing = 1;
    p.walkPhase = 2.2;
    state.cart.x = p.x; state.cart.y = p.y; state.cart.facing = 1;
    state.cart.wheelPhase = 1.1;
    state.coins = 14;
    state.playTime = 386;
    // Wide framing: Stonebridge at left, Ember Castle waiting at right.
    state.zoom = 0.62;
    state.camera.x = 98; state.camera.y = 55;
  } else if (shot === 'map') {
    // The parchment map open over the road east of the mill.
    state.dayPhase = 0.5;
    state.questStage = 1;
    LANTERN_SPOTS[0].taken = true;
    state.lanternsHeld = 1;
    p.x = 66; p.y = 68;
    p.facing = 1;
    state.cart.x = 64.6; state.cart.y = 69.4; state.cart.facing = 1;
    state.coins = 11;
    state.playTime = 302;
    state.showMap = true;
    state.camera.x = p.x; state.camera.y = p.y;
  } else if (shot === 'dusk') {
    // Twilight at the stone circle: lanterns placed, bell waiting.
    state.dayPhase = 0.795;
    state.questStage = 3;
    for (const spot of LANTERN_SPOTS) spot.taken = true;
    state.lanternsPlaced = 3;
    p.x = L.circle.x - 1.6; p.y = L.circle.y + 3.1;
    p.facing = 1;
    state.cart.x = L.circle.x - 6.4; state.cart.y = L.circle.y + 4.6;
    state.cart.facing = 1;
    state.coins = 23;
    state.playTime = 812;
    state.camera.x = p.x + 0.6; state.camera.y = p.y - 3.4;
    // Old Fenwick watches from the stones.
    const fenwick = npcs.find((n) => n.name === 'Old Fenwick');
    if (fenwick) { fenwick.x = L.circle.x + 5.6; fenwick.y = L.circle.y + 0.4; fenwick.facing = -1; }
  }
  // A few villagers posed near the green for the village shot.
  if (shot === 'vale') {
    const bram = npcs.find((n) => n.name === 'Bram the Baker');
    const pip = npcs.find((n) => n.name === 'Pip');
    if (bram) { bram.x = L.village.x + 3.4; bram.y = L.village.y - 0.4; bram.facing = -1; }
    if (pip) { pip.x = L.village.x - 3.6; pip.y = L.village.y + 1.2; pip.facing = 1; }
  }
  window.__shotReady = false;
}
