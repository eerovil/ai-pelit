'use strict';
// Tähtipaja v12: the light of a changed star takes its time. Each change is remembered with its age in years, whoever's years they are:
// time that passes in one system passes in all. One sees a change from d light years away once it is older than d years, so the star one
// removed still shines in the sky of the Earth, comes back into sight as one flies off from it, and goes out when its last light has gone by.
// lights: { star's number: [{ age, k: its light beside what it was at first, like: its colour, nova }, ...], the oldest first }.
let lights = load('valot', null); const KEPT_CHANGES = 8, MOMENT = 0.02, DARK = 1e-3, FLASH = 10 ** (0.4 * 17.5);   // MOMENT (years): what happens within it is one change. FLASH: a supernova's own brightness
const BORN = {}, shine = w => { const s = w.bodies.filter(b => b.kind === 'star'); return { k: s.reduce((a, b) => a + light(b), 0), like: s.length ? seems(s.reduce((a, b) => light(b) > light(a) ? b : a)) : 0 }; };
const born = n => BORN[n] ||= shine(startStar(n));
// Compares the star with what was last noted of it. The sky of other places has no home system in it, so home (0) is left out.
function noteLight(w = world, n = place, nova = false) {
  if (!n || !w.touched && !lights[n] && !kept.includes(n)) return; const first = born(n), now = shine(w), k = now.k / first.k, log = lights[n] ||= [], like = now.like || first.like, alike = (a, b) => Math.abs(a.k - b.k) <= 0.02 * Math.max(a.k, b.k) && Math.abs(a.like - b.like) < 0.03 * b.like;
  const was = log.at(-1) || { k: 1, like: first.like }, fresh = log.at(-1)?.age < MOMENT, next = { age: 0, k, like, nova };
  if (!nova && alike(next, was)) { if (!log.length) delete lights[n]; return; }
  if (fresh) { next.nova ||= was.nova && k < 0.5; log.pop(); }   // taken back in time: nothing was ever seen
  if (next.nova || !alike(next, log.at(-1) || { k: 1, like: first.like })) log.push(next); if (log.length > KEPT_CHANGES) log.splice(-2, 1); if (!log.length) delete lights[n];
}
if (!lights || typeof lights !== 'object' || Array.isArray(lights)) {   // stars changed before version 8: their light sets out now
  const old = !lights; lights = {}; if (old) for (const n of kept) if (isStar(n)) noteLight(openPlace(n), n);
}
for (const n in lights) if (!isStar(/^\d+$/.test(n) ? +n : n) || !Array.isArray(lights[n]) || !lights[n].length || lights[n].some(q => !q || !['age', 'k', 'like'].every(x => Number.isFinite(q[x])))) delete lights[n];
const saveLights = () => store('valot', JSON.stringify(lights, (k, v) => typeof v === 'number' ? +v.toPrecision(7) : v));
// From d light years away: what is seen (i: which change, -1 the star as it was), and in how many years the next change is.
function seenAt(n, d) { const log = lights[n] || [], i = log.findLastIndex(q => q.age >= d); return { i, now: log[i], left: i + 1 < log.length ? d - log[i + 1].age : null }; }
const howLong = y => y < 1 ? 'alle vuoden' : y < 1.5 ? 'noin vuoden' : NUMBERS.format(+(y < 10 ? y.toFixed(1) : y.toPrecision(3))) + ' vuotta';
const oldLight = n => { const { now, left } = seenAt(n, long(starAt(n))); return left == null || starAt(n).made ? '' : (now?.k < DARK ? 'Uusi valo matkaa Maahan vielä ' : 'Vanha valo näkyy Maassa vielä ') + howLong(left) + '. '; };

let ranIn = null, ranTo = 0, coming = null, telling = 0; const looked = {};   // looked: what each changed star looked like last
function lightFrame(dt) {
  if (ranIn === world) { const y = (world.t - ranTo) / YEAR; if (y > 0) for (const n in lights) for (const q of lights[n]) q.age += y; } ranIn = world; ranTo = world.t;
  if (!map) noteLight(); const e = map ? G3D.eye : starAt(place), before = coming; coming = null; telling -= dt;
  for (const n of new Set([...Object.keys(lights), ...Object.keys(looked)])) {
    const s = starAt(/^\d/.test(n) ? +n : n), d = apart(s, e); if (d > 2e4) continue;   // another galaxy: its light takes millions of years
    const dim = s.made && !place && s.abs - 2.5 * Math.log10(Math.max(1, ...(lights[n] || []).map(q => q.k))) + 5 * Math.log10(d / 32.616) > 6.6;   // never seen from the Earth: nothing is said of it
    const { i, now, left } = seenAt(n, d), old = looked[n] ||= { i, t: 9, key: '' }, k = now ? now.k : 1;
    if (old.i !== i) { old.t = 0; if (i > old.i && !map && s.n !== place && (!dim || now.nova)) tell(now.nova ? s.name + ' räjähti taivaalla!' : k < DARK ? s.name + ' sammui taivaalta' : s.name + (k > (lights[n][i - 1]?.k ?? 1) ? ' kirkastui' : ' muuttui') + ' taivaalla'); old.i = i; } old.t += dt;
    const flare = now?.nova ? Math.max(Math.exp((d - now.age) / 0.6), old.t < 6 ? Math.exp(-old.t / 1.2) : 0) : 0, total = k * 10 ** (-0.4 * s.abs) + (flare > 1e-5 ? flare * FLASH : 0), key = [i, flare > 1e-5 ? flare.toFixed(5) : 0].join();   // a supernova fades in a year or so, but not too soon to be seen
    if (key !== old.key) { old.key = key; G3D.starlight(s, total, k < DARK && flare <= 1e-5 ? null : flare > 1e-3 ? [0.85, 0.92, 1] : now ? now.like : 0); }
    if (left != null && s.n !== place && !dim && (!coming || left < coming.left)) coming = { s, left, dark: k < DARK };
    if (!lights[n] && !flare) delete looked[n];
  }
  if (coming && coming.s !== before?.s) telling = 15;
}
// On coming home one looks towards the star whose light is running out, so that it is seen to go.
function lookFor() {
  lightFrame(0); if (!coming) return; const f = facing(coming.s.x, coming.s.y, coming.s.z); telling = 15;
  look.turn = nearTurn(look.yaw, f.yaw + 0.13); look.tilt = clamp(f.pitch + 0.16, -1.4, 1.5); look.low = Math.min(0.1, look.tilt);
}
const waiting = () => coming && !place && (land || telling > 0 || speed >= 64);
const lightHint = () => waiting() ? coming.s.name + (coming.dark ? ': uusi valo matkaa tänne vielä ' : ': vanha valo näkyy täällä vielä ') + howLong(coming.left) + (speed < 64 ? '. Nopeuta aikaa!' : '') : '';
function markLight() {   // a ring round it in the sky
  if (!waiting()) return; const s = coming.s, p = G3D.sky(s); if (!p || land && !G3D.risen({ x: s.x * LY, y: s.y * LY, z: s.z * LY })) return;
  cx.strokeStyle = '#ffd45e'; cx.lineWidth = 1.5; cx.beginPath(); cx.arc(p[0], p[1], 13, 0, TAU); cx.stroke(); text(s.name + (land ? ' · ' + howLong(coming.left) : ''), clamp(p[0], 60, W - 60), p[1] + 28, 12, '#ffd45e');
}
