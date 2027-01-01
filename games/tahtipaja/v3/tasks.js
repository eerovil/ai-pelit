'use strict';
// Tähtipaja v3: the ten tasks. Each looks at what just happened (f, see w.fx in world.js) or at the world now,
// and counts only in a world the player has touched.
const big = b => b.m >= PLANET && (b.kind === 'rock' || b.kind === 'gas'), met = f => f.what === 'hit' || f.what === 'shatter';
const TASKS = [
  { id: 'kierto', text: 'Lisää planeetta, joka kiertää tähden kokonaan', on: f => f.what === 'turn' && f.a.made && big(f.a) && f.p.kind === 'star' },
  { id: 'kuu', text: 'Anna Maalle toinen kuu', on: (f, w) => f.what === 'turn' && f.p.home && w.bodies.filter(b => b.parent === f.p.id && b.turns > 0).length > 1 },
  { id: 'jaa', text: 'Jäädytä Maan meret', now: w => w.bodies.some(b => b.home && b.water > 0.1 && b.T < -20) },
  { id: 'kuiva', text: 'Keitä jonkin planeetan meret kuiviin', on: (f, w) => f.what === 'dry' && (f.a.touched || w.scene !== 'synty') },
  { id: 'elo', text: 'Lisää vesiplaneetta, jonka meret pysyvät sulina koko kierroksen', on: f => f.what === 'turn' && f.a.made && f.mild && f.a.water > 0.2 && big(f.a) && f.p.kind === 'star' },
  { id: 'kolari', text: 'Törmäytä kaksi planeettaa', on: f => met(f) && big(f.a) && big(f.b) && (f.a.touched || f.b.touched) },
  { id: 'vesi', text: 'Vie vettä kuivalle planeetalle komeetalla', on: f => met(f) && f.b.kind === 'comet' && f.a.kind === 'rock' && big(f.a) && f.a.water < 0.05 },
  { id: 'sytytys', text: 'Kasvata kaasujätti niin isoksi, että se syttyy tähdeksi', on: f => f.what === 'ignite' },
  { id: 'kaksoset', text: 'Tee kaksoistähti: kaksi tähteä kiertää toisiaan', on: f => f.what === 'turn' && f.a.kind === 'star' && f.p.kind === 'star' && (f.a.made || f.p.made) },
  { id: 'aukko', text: 'Syötä planeetta mustalle aukolle', on: f => f.what === 'swallow' && f.a.kind === 'hole' && big(f.b) },
];
const doneNow = (w, done) => w.touched ? TASKS.filter(t => !done.includes(t.id) && (t.now ? t.now(w) : w.fx.some(f => t.on(f, w)))) : [];
