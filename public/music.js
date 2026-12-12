// Musique d'ambiance de Ludo : un petit thème original, composé à la volée pour chaque jeu
// (toujours le même pour un même jeu), avec le timbre de sa console. Et les sons de l'interface.
// Si un fichier « Jeux/Musiques/<titre du jeu>.mp3 » existe, c'est lui qui est joué.

let ctx, master, wet, comp;
let vol = 0.5;
let current = null; // { stop() }

function audio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
  master = ctx.createGain(); master.gain.value = vol;
  master.connect(comp).connect(ctx.destination);
  // réverbération : réponse impulsionnelle générée (bruit qui décroît)
  const len = ctx.sampleRate * 2.6, ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.6; }
  const conv = ctx.createConvolver(); conv.buffer = ir;
  wet = ctx.createGain(); wet.gain.value = 0.35;
  wet.connect(conv).connect(master);
  return ctx;
}

export function setVolume(v) { vol = v; if (master) master.gain.setTargetAtTime(v, ctx.currentTime, 0.1); if (current?.el) current.el.volume = Math.min(1, v * 0.9); }

/* ------------------------------------------------------------ outils */
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (r, a) => a[Math.floor(r() * a.length)];
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

const MODES = { major: [0, 2, 4, 5, 7, 9, 11], lydian: [0, 2, 4, 6, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10], minor: [0, 2, 3, 5, 7, 8, 10], mixo: [0, 2, 4, 5, 7, 9, 10] };
// timbre et caractère par console
const PROFILES = {
  gc: { modes: ['lydian', 'major'], bpm: [80, 92], lead: 'bell', pad: 'soft', drums: false, wet: 0.45 },
  wii: { modes: ['major', 'lydian'], bpm: [92, 104], lead: 'marimba', pad: 'soft', drums: true, wet: 0.35 },
  ps2: { modes: ['dorian', 'minor'], bpm: [68, 80], lead: 'glass', pad: 'dark', drums: false, wet: 0.55 },
  psp: { modes: ['minor', 'dorian'], bpm: [76, 88], lead: 'glass', pad: 'dark', drums: true, wet: 0.45 },
  ds: { modes: ['major', 'mixo'], bpm: [100, 112], lead: 'square', pad: 'soft', drums: true, wet: 0.25 },
  gb: { modes: ['major', 'mixo'], bpm: [104, 120], lead: 'pulse', pad: 'chip', drums: true, wet: 0.12 },
};

/* ------------------------------------------------------------ instruments */
function voice(t, freq, dur, kind, gain, out) {
  const g = ctx.createGain(); g.connect(out);
  const osc = (type, f, detune = 0) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune; return o; };
  const env = (a, d, s, r) => { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + a); g.gain.setTargetAtTime(gain * s, t + a, d); g.gain.setTargetAtTime(0, t + dur, r); };
  let nodes = [];
  if (kind === 'bell') { // FM : cloche douce
    const car = osc('sine', freq), mod = osc('sine', freq * 3.5), mg = ctx.createGain();
    mg.gain.setValueAtTime(freq * 2.2, t); mg.gain.exponentialRampToValueAtTime(1, t + 1.2);
    mod.connect(mg).connect(car.frequency); car.connect(g); nodes = [car, mod]; env(0.005, 0.5, 0.15, 0.6);
  } else if (kind === 'marimba') {
    const a = osc('triangle', freq), b = osc('sine', freq * 4); const bg = ctx.createGain(); bg.gain.value = 0.15;
    a.connect(g); b.connect(bg).connect(g); nodes = [a, b]; env(0.003, 0.18, 0.05, 0.25);
  } else if (kind === 'glass') {
    const a = osc('sine', freq), b = osc('sine', freq * 2, 6); const bg = ctx.createGain(); bg.gain.value = 0.3;
    a.connect(g); b.connect(bg).connect(g); nodes = [a, b]; env(0.02, 0.6, 0.3, 0.8);
  } else if (kind === 'square' || kind === 'pulse') {
    const a = osc('square', freq); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = kind === 'pulse' ? 3200 : 2400;
    a.connect(f).connect(g); nodes = [a]; env(0.004, 0.12, 0.35, 0.08);
  } else if (kind === 'pad' || kind === 'darkpad' || kind === 'chippad') {
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = kind === 'darkpad' ? 700 : kind === 'chippad' ? 1800 : 1300; f.Q.value = 0.6;
    f.connect(g);
    const types = kind === 'chippad' ? ['square'] : ['sawtooth', 'sawtooth'];
    nodes = types.map((ty, i) => { const o = osc(ty, freq, i ? 9 : -9); o.connect(f); return o; });
    env(kind === 'chippad' ? 0.05 : 0.9, 1.2, 0.8, 0.9);
  } else if (kind === 'bass') {
    const a = osc('triangle', freq); a.connect(g); nodes = [a]; env(0.01, 0.3, 0.6, 0.2);
  }
  for (const n of nodes) { n.start(t); n.stop(t + dur + 3); }
}
function hat(t, gain, out) {
  const len = ctx.sampleRate * 0.05, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
  const s = ctx.createBufferSource(); s.buffer = b;
  const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000;
  const g = ctx.createGain(); g.gain.value = gain;
  s.connect(f).connect(g).connect(out); s.start(t);
}

/* ------------------------------------------------------------ thème généré */
function generative(seedStr, consoleId) {
  audio();
  const r = rng(hash(seedStr));
  const P = PROFILES[consoleId] || PROFILES.gc;
  const scale = MODES[pick(r, P.modes)];
  const root = 50 + Math.floor(r() * 9); // ré à si
  const bpm = P.bpm[0] + Math.floor(r() * (P.bpm[1] - P.bpm[0]));
  const beat = 60 / bpm;
  const prog = pick(r, [[0, 5, 3, 4], [0, 3, 5, 4], [5, 3, 0, 4], [0, 4, 5, 3], [0, 2, 3, 4], [3, 4, 0, 0]]);
  const note = (deg, oct = 0) => root + scale[((deg % 7) + 7) % 7] + 12 * (Math.floor(deg / 7) + oct);
  // motif mélodique de 16 croches (degrés relatifs à l'accord, null = silence)
  const motif = Array.from({ length: 16 }, (_, i) => (r() < (i % 4 === 0 ? 0.9 : 0.5) ? Math.floor(r() * 5) * (r() < 0.7 ? 2 : 1) - (r() < 0.2 ? 1 : 0) : null));
  const motif2 = motif.map((x) => (x === null || r() < 0.6 ? x : x + pick(r, [-1, 1, 2])));
  const bus = ctx.createGain(); bus.gain.value = 0; bus.connect(master);
  const send = ctx.createGain(); send.gain.value = P.wet; bus.connect(send).connect(wet);
  const now = ctx.currentTime;
  bus.gain.linearRampToValueAtTime(0.9, now + 2.5); // fondu d'entrée
  let next = now + 0.15, step = 0, alive = true;
  const leadGain = { bell: 0.13, marimba: 0.18, glass: 0.11, square: 0.05, pulse: 0.045 }[P.lead];
  const padKind = { soft: 'pad', dark: 'darkpad', chip: 'chippad' }[P.pad];
  const tick = () => {
    if (!alive) return;
    while (next < ctx.currentTime + 0.4) {
      const bar = Math.floor(step / 8), chordDeg = prog[Math.floor(bar / 2) % 4], inBar = step % 8;
      if (step % 16 === 0) { // nouvel accord toutes les 2 mesures
        for (const k of [0, 2, 4]) voice(next, mtof(note(chordDeg + k, -1)), beat * 7.6, padKind, padKind === 'chippad' ? 0.018 : 0.045, bus);
      }
      if (inBar === 0 || inBar === 4) voice(next, mtof(note(chordDeg, -2)), beat * 1.6, 'bass', 0.16, bus);
      const phrase = Math.floor(step / 32) % 4; // A A B A, avec un silence de respiration
      const m = (phrase === 2 ? motif2 : motif)[step % 16];
      if (m !== null && !(phrase === 3 && step % 32 >= 24)) voice(next, mtof(note(chordDeg + m, 1)), beat * 0.45, P.lead, leadGain, bus);
      if (P.drums && step % 2 === 1) hat(next, 0.025, bus);
      next += beat / 2; step++;
    }
  };
  const iv = setInterval(tick, 90); tick();
  return {
    stop() {
      alive = false; clearInterval(iv);
      const t = ctx.currentTime; bus.gain.cancelScheduledValues(t); bus.gain.setValueAtTime(bus.gain.value, t); bus.gain.linearRampToValueAtTime(0, t + 0.9);
      setTimeout(() => bus.disconnect(), 4000);
    },
  };
}

function fileTrack(url) {
  const el = new Audio(url); el.loop = true; el.volume = 0;
  el.play().catch(() => {});
  const target = Math.min(1, vol * 0.9); let k = 0;
  const up = setInterval(() => { k = Math.min(1, k + 0.05); el.volume = target * k; if (k >= 1) clearInterval(up); }, 80);
  return {
    el,
    stop() { clearInterval(up); const v0 = el.volume; let i = 0; const dn = setInterval(() => { i++; el.volume = Math.max(0, v0 * (1 - i / 12)); if (i >= 12) { clearInterval(dn); el.pause(); el.src = ''; } }, 60); },
  };
}

/** Lance le thème d'un jeu (fondu). */
export function playTheme(game) {
  stopTheme();
  try { current = game.music ? fileTrack('/api/music/' + game.id) : generative(game.id + game.title, game.console); } catch { current = null; }
}
export function stopTheme() { current?.stop(); current = null; }

/* ------------------------------------------------------------ sons de l'interface */
let lastTick = 0;
export function sfx(name) {
  try { audio(); } catch { return; }
  const t = ctx.currentTime;
  const blip = (f, at, dur, type = 'sine', gain = 0.06) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(master); o.start(at); o.stop(at + dur + 0.05);
  };
  if (name === 'move') { if (performance.now() - lastTick < 45) return; lastTick = performance.now(); blip(1320, t, 0.05, 'sine', 0.025); }
  else if (name === 'open') { blip(880, t, 0.12, 'sine', 0.05); blip(1320, t + 0.06, 0.16, 'sine', 0.045); }
  else if (name === 'back') { blip(990, t, 0.08, 'sine', 0.04); blip(660, t + 0.05, 0.12, 'sine', 0.04); }
  else if (name === 'play') { [523, 659, 784, 1047].forEach((f, i) => blip(f, t + i * 0.07, 0.35, 'triangle', 0.07)); }
  else if (name === 'trophy') {
    [784, 988, 1175, 1568].forEach((f, i) => { blip(f, t + i * 0.09, 0.9, 'sine', 0.07); blip(f * 2, t + i * 0.09, 0.4, 'sine', 0.02); });
  }
}
