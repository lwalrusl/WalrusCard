// Tiny WebAudio synth: no audio files needed.
import { ls } from './util.js';

// Two master buses with their own volume: sound effects and music. Volume 0 = fully off.
// Settings live in localStorage: zv_sfx_vol / zv_music_vol (0..1). Old on/off flags are migrated once.
const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(+v) ? +v : 0));
function readVol(key, legacyKey, legacyOn, def) {
  const v = ls(key);
  if (v != null) return clamp01(v);
  const old = ls(legacyKey);
  if (old != null) return old === legacyOn ? def : 0;
  return legacyKey === 'zv_music' ? 0 : def;
}
const vol = { sfx: readVol('zv_sfx_vol', 'zv_sound', '1', 0.7), music: readVol('zv_music_vol', 'zv_music', '1', 0.5) };
// the old "zv_sound" flag was '0' for off and absent for on
if (ls('zv_sfx_vol') == null && ls('zv_sound') == null) vol.sfx = 0.7;

let ctx = null, sfxBus = null, musicBus = null;
function ac() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
    sfxBus = ctx.createGain(); sfxBus.gain.value = vol.sfx; sfxBus.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.gain.value = vol.music; musicBus.connect(ctx.destination);
  }
  if (ctx.state === 'suspended' && !document.hidden) ctx.resume();
  idleSleep();
  return ctx;
}
// A running AudioContext keeps the phone's audio hardware awake even in silence. Without music it sleeps
// a few seconds after the last sound (the next sound wakes it); in a hidden tab everything stops.
let idleT = null, musicWasOn = false;
function idleSleep() {
  clearTimeout(idleT);
  idleT = setTimeout(() => { if (ctx && !musicTimer && ctx.state === 'running') ctx.suspend(); }, 4000);
}
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) { musicWasOn = !!musicTimer; music.stop(); ctx.suspend(); }
  else if (musicWasOn) { musicWasOn = false; music.start(); }
});
function setBus(bus, v) {
  if (!ctx || !bus) return;
  bus.gain.cancelScheduledValues(ctx.currentTime);
  bus.gain.setTargetAtTime(v, ctx.currentTime, 0.05);
}

function tone(freq, dur = 0.12, type = 'sine', vol = 0.15, when = 0, slide = 0) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + when;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(sfxBus);
  o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur = 0.15, vol = 0.2, when = 0, hp = 800) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + when;
  const buf = c.createBuffer(1, c.sampleRate * dur, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = c.createBufferSource(); s.buffer = buf;
  const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp;
  const g = c.createGain(); g.gain.value = vol;
  s.connect(f).connect(g).connect(sfxBus);
  s.start(t);
}

const GRIM = document.documentElement.dataset.theme !== 'kids';
const SOUNDS = {
  click: () => tone(660, 0.05, 'square', 0.05),
  pop: () => tone(880, 0.08, 'sine', 0.1, 0, 400),
  play: () => { tone(520, 0.07, 'triangle', 0.1); tone(780, 0.08, 'triangle', 0.08, 0.04); },
  coin: () => { tone(1320, 0.06, 'square', 0.04); tone(1760, 0.1, 'square', 0.04, 0.05); },
  buy: () => { tone(660, 0.08, 'triangle', 0.12); tone(990, 0.08, 'triangle', 0.12, 0.07); tone(1320, 0.12, 'triangle', 0.1, 0.14); },
  hit: () => { noise(0.12, 0.25, 0, 400); tone(160, 0.15, 'sawtooth', 0.1, 0, -80); },
  bigHit: () => { noise(0.25, 0.35, 0, 200); tone(110, 0.3, 'sawtooth', 0.15, 0, -60); },
  heal: () => { tone(660, 0.15, 'sine', 0.1); tone(880, 0.2, 'sine', 0.1, 0.08); },
  shield: () => tone(300, 0.15, 'triangle', 0.12, 0, 200),
  block: () => { tone(900, 0.05, 'square', 0.08); noise(0.08, 0.15, 0, 3000); },
  ally: () => { tone(523, 0.1, 'triangle', 0.1); tone(659, 0.1, 'triangle', 0.1, 0.06); tone(784, 0.18, 'triangle', 0.1, 0.12); },
  curse: () => tone(400, 0.3, 'sine', 0.1, 0, -250),
  destroy: () => { noise(0.3, 0.2, 0, 1200); tone(200, 0.3, 'sawtooth', 0.06, 0, -150); },
  ko: () => { tone(400, 0.15, 'square', 0.12, 0, -200); tone(250, 0.3, 'square', 0.12, 0.15, -150); noise(0.3, 0.2, 0.05, 300); },
  event: () => { for (let i = 0; i < 4; i++) tone(300 + i * 120, 0.12, 'triangle', 0.1, i * 0.08); },
  turn: () => { tone(784, 0.1, 'sine', 0.12); tone(1047, 0.18, 'sine', 0.12, 0.1); },
  end: () => tone(440, 0.08, 'triangle', 0.08),
  flip: () => { noise(0.06, 0.12, 0, 2500); tone(900, 0.05, 'triangle', 0.05, 0.03); },
  swish: () => { noise(0.14, 0.07, 0, 3000); },
  whoosh: () => { noise(0.28, 0.08, 0, 1800); tone(300, 0.25, 'sine', 0.04, 0, 500); },
  legend: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.25, 'triangle', 0.09, i * 0.09)),
  tick: () => { tone(1000, 0.05, 'square', 0.07); tone(1000, 0.05, 'square', 0.07, 0.18); },
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.18, 'triangle', 0.12, i * 0.13)),
};
// Dark theme: the same cues in a minor key, lower and less sparkly.
if (GRIM) Object.assign(SOUNDS, {
  coin: () => { tone(988, 0.06, 'triangle', 0.05); tone(1319, 0.12, 'triangle', 0.035, 0.05); },
  buy: () => { tone(294, 0.12, 'triangle', 0.12); tone(349, 0.12, 'triangle', 0.11, 0.08); tone(440, 0.22, 'triangle', 0.1, 0.16); },
  ally: () => { tone(294, 0.14, 'triangle', 0.1); tone(349, 0.14, 'triangle', 0.1, 0.07); tone(440, 0.3, 'triangle', 0.1, 0.14); },
  turn: () => { tone(220, 0.2, 'sine', 0.12); tone(330, 0.35, 'sine', 0.1, 0.12); },
  event: () => { tone(147, 0.9, 'sine', 0.12); tone(156, 0.9, 'sine', 0.08, 0.05); noise(0.6, 0.05, 0, 600); },
  legend: () => [294, 349, 440, 587].forEach((f, i) => tone(f, 0.45, 'triangle', 0.09, i * 0.12)),
  win: () => [294, 349, 440, 587, 523, 587].forEach((f, i) => tone(f, 0.35, 'triangle', 0.11, i * 0.2)),
  heal: () => { tone(440, 0.25, 'sine', 0.09); tone(523, 0.3, 'sine', 0.08, 0.1); },
  pop: () => tone(520, 0.09, 'sine', 0.08, 0, -200),
  ko: () => { tone(196, 0.4, 'sawtooth', 0.1, 0, -120); tone(98, 0.8, 'sine', 0.16, 0.1, -40); noise(0.4, 0.2, 0.05, 200); },
});

// Gentle procedural background music: a looping pentatonic tune with soft bass.
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
const PROG = [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]]; // I vi IV V (semitones from C)
let musicTimer = null, musicGain = null, step = 0;
function note(freq, t, dur, vol, type = 'triangle') {
  const c = ac(); if (!c || !musicGain) return;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(musicGain); o.start(t); o.stop(t + dur + 0.05);
}
const hz = (semi) => 261.63 * Math.pow(2, semi / 12);
function musicTick() {
  const c = ac(); if (!c) return;
  const t = c.currentTime + 0.05;
  const beat = 0.28;
  for (let i = 0; i < 8; i++) {
    const chord = PROG[Math.floor(step / 8) % PROG.length];
    const tt = t + i * beat;
    if (i % 4 === 0) note(hz(chord[0] - 12), tt, beat * 3.5, 0.05, 'sine');
    // melody: pseudo-random but repeatable walk on the pentatonic scale
    const k = (step * 7 + i * 3 + Math.floor(step / 16)) % 11;
    if (k < 7) note(hz(SCALE[(k + chord[0] + 12) % SCALE.length] + (chord[0] < 0 ? 0 : 0)), tt, beat * 0.9, 0.035);
    step++;
  }
}
// Dark theme music: a low drone (D and A) breathing slowly, and a sparse bell-like lament in D minor.
const D_MINOR = [2, 5, 9, 10, 12, 14, 17, 21]; // D F A A# C D F A (semitones from C)
const PROG_DARK = [[2, 5, 9], [-2, 2, 5], [-5, -2, 2], [-3, 1, 4]]; // Dm Bb Gm A
let drone = [];
function bell(freq, t, dur, vol) {
  note(freq, t, dur, vol, 'sine');
  note(freq * 2.76, t, dur * 0.35, vol * 0.18, 'sine'); // inharmonic partial: a small bell
}
function startDrone() {
  const c = ac(); if (!c || !musicGain) return;
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
  const g = c.createGain(); g.gain.value = 0.035;
  const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 0.02;
  lfo.connect(lg).connect(g.gain);
  lp.connect(g).connect(musicGain);
  const oscs = [[hz(2 - 24), 'sine'], [hz(2 - 24) * 1.003, 'triangle'], [hz(9 - 24), 'triangle']].map(([f, type]) => {
    const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.connect(lp); o.start(); return o;
  });
  lfo.start();
  drone = [...oscs, lfo];
}
function musicTickDark() {
  const c = ac(); if (!c) return;
  const t = c.currentTime + 0.05;
  const beat = 0.6;
  for (let i = 0; i < 8; i++) {
    const chord = PROG_DARK[Math.floor(step / 8) % PROG_DARK.length];
    const tt = t + i * beat;
    if (i === 0) note(hz(chord[0] - 12), tt, beat * 7.5, 0.045, 'sine');
    if (i === 4) note(hz(chord[1] - 12), tt, beat * 3.5, 0.025, 'triangle');
    const k = (step * 5 + i * 3 + Math.floor(step / 16)) % 13;
    if (k < 4) bell(hz(D_MINOR[(k * 2 + Math.floor(step / 8)) % D_MINOR.length]), tt, beat * 2.4, 0.03);
    step++;
  }
}
export const music = {
  get enabled() { return vol.music > 0; },
  get volume() { return vol.music; },
  start() {
    if (vol.music <= 0 || musicTimer) return;
    const c = ac(); if (!c) return;
    musicGain = c.createGain(); musicGain.gain.value = 0.6; musicGain.connect(musicBus);
    if (GRIM) { startDrone(); musicTickDark(); musicTimer = setInterval(musicTickDark, 0.6 * 8 * 1000); return; }
    musicTick();
    musicTimer = setInterval(musicTick, 0.28 * 8 * 1000);
  },
  stop() {
    clearInterval(musicTimer); musicTimer = null;
    for (const o of drone) try { o.stop(); } catch { /* already stopped */ }
    drone = [];
    if (musicGain) { try { musicGain.disconnect(); } catch { /* gone */ } musicGain = null; }
  },
  setVolume(v) {
    vol.music = clamp01(v);
    ls('zv_music_vol', String(vol.music));
    setBus(musicBus, vol.music);
    if (vol.music > 0) this.start(); else this.stop();
  },
  toggle() { this.setVolume(vol.music > 0 ? 0 : 0.5); },
};
// browsers allow audio only after a user gesture
window.addEventListener('pointerdown', () => music.start(), true);

export const sound = {
  get enabled() { return vol.sfx > 0; },
  get volume() { return vol.sfx; },
  play(name) { if (vol.sfx > 0 && SOUNDS[name]) try { SOUNDS[name](); } catch { /* ignore */ } },
  setVolume(v) { vol.sfx = clamp01(v); ls('zv_sfx_vol', String(vol.sfx)); setBus(sfxBus, vol.sfx); },
  toggle() { this.setVolume(vol.sfx > 0 ? 0 : 0.7); if (vol.sfx > 0) this.play('pop'); },
};
