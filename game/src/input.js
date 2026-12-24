// Keyboard and mouse input: movement keys feed player.js, action keys
// drive dialogue, the cart, maps and overlays, clicks set a walk target.

import { state, clamp } from './config.js';
import { keys, toggleCart } from './player.js';
import { nearbyInteraction, advanceDialogue } from './quests.js';
import { screenToWorld } from './render.js';
import { initAudio, setMuted, playClick } from './audio.js';

const ZOOM_LEVELS = [0.78, 1, 1.28];

export function beginGame() {
  if (state.started) return;
  state.started = true;
  initAudio();
  playClick();
}

export function attachInput(canvas, onRestart) {
  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
      event.preventDefault();
    }
    keys.add(key);
    if (!state.started) {
      if (key === 'enter' || key === ' ') beginGame();
      return;
    }
    initAudio();
    switch (key) {
      case 'enter':
        if (state.dialogue) advanceDialogue();
        break;
      case 'e': {
        const interaction = nearbyInteraction();
        if (interaction && !state.dialogue) { playClick(); interaction.action(); }
        else if (state.dialogue) advanceDialogue();
        break;
      }
      case 'f':
        if (!state.dialogue && !state.showMap) toggleCart();
        break;
      case 'm':
        state.showMap = !state.showMap;
        state.showHelp = false;
        playClick();
        break;
      case 'h':
        state.showHelp = !state.showHelp;
        state.showMap = false;
        playClick();
        break;
      case 'p':
        state.paused = !state.paused;
        playClick();
        break;
      case 'n':
        setMuted(!state.muted);
        break;
      case 'r':
        if (state.won) onRestart();
        break;
      case 'escape':
        if (state.showMap) state.showMap = false;
        else if (state.showHelp) state.showHelp = false;
        else if (state.paused) state.paused = false;
        break;
      default:
        break;
    }
  });

  window.addEventListener('keyup', (event) => {
    keys.delete(event.key.toLowerCase());
  });
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', (event) => {
    initAudio();
    if (!state.started) { beginGame(); return; }
    if (state.dialogue) { advanceDialogue(); return; }
    if (state.showMap || state.showHelp || state.paused || state.won) return;
    const rect = canvas.getBoundingClientRect();
    const sx = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const sy = ((event.clientY - rect.top) / rect.height) * canvas.height;
    const world = screenToWorld(sx, sy);
    state.clickTarget = {
      x: clamp(world.x, 2, 157),
      y: clamp(world.y, 2, 157),
    };
    playClick();
  });

  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    const current = ZOOM_LEVELS.indexOf(state.zoom);
    const next = clamp(current + (event.deltaY < 0 ? 1 : -1), 0, ZOOM_LEVELS.length - 1);
    state.zoom = ZOOM_LEVELS[next];
  }, { passive: false });
}
