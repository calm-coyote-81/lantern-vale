// Lantern Vale: The Sunken Bell — entry point and game loop.
// Builds the world, stages screenshots when asked, then runs a fixed-
// timestep-friendly requestAnimationFrame loop: update, render, HUD.

import { state, VIEW_W, VIEW_H, LANDMARKS, makeRng } from './config.js';
import { buildWorld } from './world.js';
import { renderWorld } from './render.js';
import { drawHud, drawFullMap, drawTitle, drawHelp, drawPause, drawWin } from './hud.js';
import { updatePlayer, updateVillagers, updateCamera, cartPrompt } from './player.js';
import { nearbyInteraction, updateParticles } from './quests.js';
import { attachInput } from './input.js';
import { updateAmbience } from './audio.js';
import { applyShotStaging } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

// Ambient life: cloud shadows, a loose skein of birds, dusk fireflies.
function seedAmbience() {
  const rng = makeRng(424242);
  for (let i = 0; i < 14; i++) {
    const puffs = [];
    for (let k = 0; k < 5; k++) {
      puffs.push([(k - 2) * 52 + rng() * 26, (rng() - 0.5) * 30, 52 + rng() * 46]);
    }
    state.clouds.push({ x: rng() * 170 - 5, y: rng() * 170 - 5, speed: 0.55 + rng() * 0.5, puffs });
  }
  for (let i = 0; i < 7; i++) {
    state.birds.push({
      x: rng() * VIEW_W, y: 60 + rng() * 200,
      vx: 26 + rng() * 22, phase: rng() * 6.28, drift: rng() * 6.28,
    });
  }
  for (let i = 0; i < 46; i++) {
    state.fireflies.push({
      x: LANDMARKS.village.x + (rng() - 0.5) * 60,
      y: LANDMARKS.village.y + (rng() - 0.5) * 60,
      z: 0.3 + rng() * 0.9, phase: rng() * 6.28,
    });
  }
}

function updateAmbienceLife(dt) {
  for (const cloud of state.clouds) {
    cloud.x += cloud.speed * dt;
    cloud.y += cloud.speed * dt * 0.35;
    if (cloud.x > 175) { cloud.x = -12; cloud.y = Math.random() * 160; }
    if (cloud.y > 175) cloud.y = -12;
  }
  for (const bird of state.birds) {
    bird.x += bird.vx * dt;
    bird.y += Math.sin(state.time * 0.9 + bird.drift) * 9 * dt;
    if (bird.x > VIEW_W + 40) { bird.x = -40; bird.y = 50 + Math.random() * 220; }
  }
  // Fireflies gather around wherever the keeper happens to be.
  for (const fly of state.fireflies) {
    fly.phase += dt;
    fly.x += Math.sin(fly.phase * 0.7) * dt * 0.9;
    fly.y += Math.cos(fly.phase * 0.55) * dt * 0.9;
    fly.z = 0.45 + Math.sin(fly.phase * 1.3) * 0.3;
    const dx = fly.x - state.player.x, dy = fly.y - state.player.y;
    if (Math.hypot(dx, dy) > 26) {
      fly.x = state.player.x + (Math.random() - 0.5) * 30;
      fly.y = state.player.y + (Math.random() - 0.5) * 30;
    }
  }
}

function updatePrompt() {
  const interaction = nearbyInteraction();
  state.prompt = interaction ? interaction.label : cartPrompt();
}

let lastTimestamp = 0;
let framesRendered = 0;

function frame(timestamp) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, lastTimestamp ? (timestamp - lastTimestamp) / 1000 : 0.016);
  lastTimestamp = timestamp;

  const frozen = state.paused || state.showMap || state.showHelp;
  if (!frozen) {
    state.time += dt;
    if (state.started && !state.won) {
      state.playTime += dt;
      // A full day turns in about nine minutes of play; dusk is forced
      // when the lanterns are placed, so the bell always rings at twilight.
      if (!state.shot) state.dayPhase = (state.dayPhase + dt / 540) % 1;
    }
    if (state.started) {
      // Screenshot staging poses the keeper, villagers and camera; only
      // ambient life keeps moving so the framed scene holds still.
      if (!state.shot) {
        updatePlayer(dt);
        updateVillagers(dt);
        updateCamera(dt);
      }
      updateParticles(dt);
      updateAmbienceLife(dt);
      updatePrompt();
      updateAmbience(dt);
    } else {
      updateAmbienceLife(dt);
      // Slow title-screen drift over the village green.
      state.camera.x = LANDMARKS.village.x + Math.sin(state.time * 0.07) * 4;
      state.camera.y = LANDMARKS.village.y + Math.cos(state.time * 0.05) * 3;
    }
  }

  renderWorld(ctx);
  if (state.started) drawHud(ctx);
  if (state.showMap) drawFullMap(ctx);
  if (state.showHelp) drawHelp(ctx);
  if (state.paused && state.started) drawPause(ctx);
  if (state.won) drawWin(ctx);
  if (!state.started) drawTitle(ctx);

  framesRendered++;
  if (state.shot && framesRendered >= 4) window.__shotReady = true;
}

buildWorld();
seedAmbience();
applyShotStaging();
attachInput(canvas, () => window.location.reload());
requestAnimationFrame(frame);
