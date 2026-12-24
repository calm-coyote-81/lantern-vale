// Synthesised sound for Lantern Vale — no audio files, just oscillators
// and filtered noise shaped into plucks, birdsong, wheels and one big bell.

import { state } from './config.js';

let ctx = null;
let master = null;
let musicTimer = 0;
let noteIndex = 0;

// A gentle folk melody in D major pentatonic, plucked one note at a time.
const MELODY = [293.66, 369.99, 440, 493.88, 587.33, 493.88, 440, 369.99,
  329.63, 369.99, 440, 369.99, 293.66, 246.94, 293.66, 0];

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = state.muted ? 0 : 0.5;
  master.connect(ctx.destination);
}

export function setMuted(muted) {
  state.muted = muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
}

function tone(freq, { type = 'sine', dur = 0.3, vol = 0.2, slideTo = null, delay = 0 } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst({ dur = 0.15, vol = 0.1, freq = 800, q = 1, delay = 0 } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = q;
  const gain = ctx.createGain();
  gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
}

// --- Named sound effects --------------------------------------------------

export function playPluck(freq) {
  tone(freq, { type: 'triangle', dur: 0.9, vol: 0.12 });
  tone(freq * 2, { type: 'sine', dur: 0.4, vol: 0.03 });
}

export function playBirdsong() {
  const base = 2400 + Math.random() * 1400;
  tone(base, { dur: 0.12, vol: 0.045, slideTo: base * 1.25 });
  tone(base * 1.15, { dur: 0.1, vol: 0.04, slideTo: base * 0.9, delay: 0.14 });
  if (Math.random() < 0.6) {
    tone(base * 1.3, { dur: 0.09, vol: 0.035, slideTo: base * 1.05, delay: 0.27 });
  }
}

export function playFootstep(riding) {
  if (riding) noiseBurst({ dur: 0.22, vol: 0.05, freq: 320, q: 0.8 });
  else noiseBurst({ dur: 0.07, vol: 0.035, freq: 500 + Math.random() * 300, q: 0.7 });
}

export function playPickup() {
  tone(880, { type: 'triangle', dur: 0.25, vol: 0.14 });
  tone(1318.5, { type: 'triangle', dur: 0.4, vol: 0.12, delay: 0.08 });
}

export function playCoin() {
  tone(1567.98, { type: 'square', dur: 0.09, vol: 0.045 });
  tone(2093, { type: 'square', dur: 0.22, vol: 0.045, delay: 0.07 });
}

export function playClick() {
  tone(660, { type: 'triangle', dur: 0.08, vol: 0.08 });
}

export function playQuestFanfare() {
  [392, 493.88, 587.33, 783.99].forEach((f, i) =>
    tone(f, { type: 'triangle', dur: 0.7, vol: 0.13, delay: i * 0.13 }));
}

// The Sunken Bell itself: inharmonic partials with a long, watery decay.
export function playBell() {
  const base = 196; // G3
  const partials = [[1, 0.32, 4.5], [2.02, 0.2, 3.4], [2.74, 0.13, 2.6],
    [3.76, 0.08, 1.8], [5.4, 0.04, 1.1]];
  for (const [ratio, vol, dur] of partials) {
    tone(base * ratio, { dur, vol });
  }
  noiseBurst({ dur: 0.3, vol: 0.06, freq: 2400, q: 0.6 });
}

// Called every frame; schedules the melody and occasional birdsong while
// the sun is up. Kept deliberately sparse so it never grates.
export function updateAmbience(dt) {
  if (!ctx || state.muted || !state.started) return;
  musicTimer -= dt;
  if (musicTimer <= 0) {
    musicTimer = 0.62;
    const note = MELODY[noteIndex % MELODY.length];
    noteIndex++;
    if (note) playPluck(note);
    if (noteIndex % 8 === 0) playPluck(146.83); // low D drone, every other bar
  }
  const daylight = state.dayPhase > 0.22 && state.dayPhase < 0.8;
  if (daylight && Math.random() < dt * 0.14) playBirdsong();
}
