// The engine: the stage and its scale, gag scripts (generators), sounds and the save.
// A scene is drawn in stage units: x 0-360, y 0-400, the floor at FLOOR. Whatever the phone shows
// outside that box is only background, so a scene plays the same upright and sideways.
'use strict';
const W = 360, H = 400, FLOOR = 300, INK = '#2b2530';
const view = { s: 1, ox: 0, oy: 0, L: 0, T: 0, R: W, B: H, w: 0, h: 0, dpr: 1 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const rnd = (a, b) => a + Math.random() * (b - a);

function fitView(w, h) {
  const s = Math.min(w / W, h / H, 1.6);
  Object.assign(view, { w, h, s, dpr: Math.min(window.devicePixelRatio || 1, 2) });
  view.ox = (w - W * s) / 2;
  view.oy = (h - H * s) * 0.55;
  view.L = -view.ox / s; view.T = -view.oy / s;
  view.R = view.L + w / s; view.B = view.T + h / s;
}

// ---- Scripts. A gag is a generator: yield a number to wait that many seconds, or tw() to move
// something. Everything runs from step(dt), so a test can play a gag without real time.
const ease = {
  io: k => k * k * (3 - 2 * k), in: k => k * k, out: k => 1 - (1 - k) * (1 - k), lin: k => k,
  back: k => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2),
};
const tw = (d, f, e = ease.io) => ({ d, f, e });
function to(o, target, d, e) {
  const from = {};
  for (const k in target) from[k] = o[k];
  return tw(d, k => { for (const p in target) o[p] = lerp(from[p], target[p], k); }, e);
}
function runScript(sc, dt) {
  while (!sc.done) {
    if (!sc.w) {
      const r = sc.gen.next();
      if (r.done) { sc.done = true; return; }
      sc.w = typeof r.value === 'number' ? { d: r.value } : r.value;
      sc.t = 0;
    }
    const w = sc.w, left = w.d - sc.t;
    if (dt < left) { sc.t += dt; if (w.f) w.f((w.e || ease.lin)(sc.t / w.d)); return; }
    if (w.f) w.f((w.e || ease.lin)(1));
    dt -= Math.max(left, 0);
    sc.w = null;
  }
}

// ---- Sound: the shared recorded effects, and a made-up babble for the voices.
const S = window.AiPelitAanet;
const SOUNDS = ['tomahdys', 'osuma', 'metalli', 'puu', 'potku', 'suhahdus', 'loiskis', 'naksu', 'valinta', 'onnistui',
  'hyppy', 'boing', 'jousi', 'putoaminen', 'lasi', 'torvi', 'jaa', 'narina', 'kupla', 'pop', 'rouske', 'nams', 'royhtays',
  'pruut', 'litsahdus', 'lusikka', 'lintu', 'jarru', 'lasku', 'askel', 'voitto', 'humina',
  'hiekka', 'kuplat', 'gongi', 'ketju', 'kaiku', 'syvyys', 'halytys', 'rullaus',
  'lumi', 'tuuli', 'karhu', 'pilli', 'ruoho', 'kolari', 'nousu'];
if (S) S.load(SOUNDS);
const heard = [];   // the last sounds asked for, so a test can see what a gag played
function snd(name, vol = 0.6, rate = 1) {
  heard.push(name); if (heard.length > 40) heard.shift();
  return !!S && S.play(name, { vol, rate });
}
let voice = null;
function wakeVoice() {   // on the first tap, after back.js has run (its volume sits on `connect`)
  if (voice) return;
  try {
    const C = window.AudioContext || window.webkitAudioContext, ac = new C(), out = ac.createGain();
    out.gain.value = 0.16; out.connect(ac.destination);
    voice = { ac, out };
  } catch (e) { voice = null; }
}
// Syllables from a buzzing tone through a moving filter: sounds like a small cross creature.
function babble(pitch, n, up = 0) {
  if (!voice || voice.ac.state !== 'running') return;
  try {
    const { ac, out } = voice;
    let t = ac.currentTime + 0.01;
    for (let i = 0; i < n; i++) {
      const d = rnd(0.07, 0.15), f = pitch * rnd(0.8, 1.3) * (1 + up * i / n), o = ac.createOscillator(), b = ac.createBiquadFilter(), g = ac.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * rnd(0.75, 1.35), t + d);
      b.type = 'bandpass'; b.Q.value = 4; b.frequency.setValueAtTime(rnd(400, 900), t); b.frequency.linearRampToValueAtTime(rnd(900, 2100), t + d);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.015); g.gain.linearRampToValueAtTime(0, t + d);
      o.connect(b); b.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.02);
      t += d + rnd(0.01, 0.05);
    }
  } catch (e) { /* the game plays the same without a voice */ }
}

// ---- Save: how far the player is and which gags they have found.
const KEY = 'ai-pelit:noyhta:tallenne';
const LAST = 41, SEEN = [['kolo:juusto', 6], ['katto:pala', 12], ['saari:mustekala', 18], ['tunturi:jeti', 24], ['silta:pullat', 30], ['valtaistuin:pulla', 36]]; // the last scene; the jokes that once ended the game, and the scene that now follows
const save = { nyt: 0, auki: 0, gagit: {} };
function loadSave() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (!d || typeof d !== 'object') return;
    const n = v => (Number.isInteger(v) ? clamp(v, 0, LAST) : 0);
    save.auki = n(d.auki); save.nyt = Math.min(n(d.nyt), save.auki);
    if (d.gagit && typeof d.gagit === 'object') for (const k in d.gagit) if (d.gagit[k] === 1) save.gagit[k] = 1;
    for (const [joke, next] of SEEN) if (save.gagit[joke] && save.auki < next) { save.auki = next; if (!save.nyt) save.nyt = next; } // saw an old ending: on to the next chapter
  } catch (e) { /* a broken or missing save is a new game */ }
}
function writeSave() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* full or blocked */ } }
