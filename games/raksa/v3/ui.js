'use strict';
// Raksa v1 (#691): the game's screens and its clock. `G.screen` is one of menu, choose, job, ready,
// year, report, end; show() draws its panel, frame() moves it. Progress is saved after each stage.
const $ = id => document.getElementById(id);
const KEY = 'ai-pelit:raksa:';
const load = (name, or) => { try { return JSON.parse(localStorage.getItem(KEY + name)) || or; } catch (e) { return or; } };
const store = (name, v) => { try { if (v == null) localStorage.removeItem(KEY + name); else localStorage.setItem(KEY + name, JSON.stringify(v)); } catch (e) { /* private mode: play on */ } };
const ORDER = [['varasto', 'Pihavarasto'], ['mokki', 'Kesämökki'], ['talo', 'Omakotitalo']];
const ICONS = { sade: '🌧️', myrsky: '💨', pakkanen: '❄️', lumi: '🌨️', kevat: '🌱' };
const euro = n => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '\u00a0') + '\u00a0€';
const G = { screen: 'menu', b: null, job: null, pick: null, t: 0, faults: [], told: 0, news: '', fixed: [], done: '', last: 0, drawn: 0, awake: 0, finger: null, loops: {} };
const sound = (name, o) => { try { AiPelitAanet.play(name, o); } catch (e) { /* no sound, same game */ } };
const defOf = () => BUILDINGS[G.b.id], stageId = () => defOf().stages[G.b.at];

function noPicture() { $('fail').hidden = false; }
function start() {
  AiPelitAanet.load(['puu', 'metalli', 'hiekka', 'rouske', 'tomahdys', 'naksu', 'valinta', 'onnistui', 'virhe', 'narina', 'voitto', 'rima', 'litsahdus', 'tuuli', 'sade']);
  buildFx();
  const save = load('save', null);
  G.b = usable(save) ? save : null;
  show('menu');
  document.addEventListener('visibilitychange', () => { if (document.hidden) { release(); quiet(); } wake(); });
  addEventListener('resize', () => { release(); layout(); wake(); });
  requestAnimationFrame(frame);
}
function usable(b) {
  return !!(b && BUILDINGS[b.id] && b.at >= 0 && BUILDINGS[b.id].stages.slice(0, b.at).every(s => b.stages && b.stages[s] && b.stages[s].q != null));
}
function saveBuild() { store('save', G.b); }

// --- Small DOM helpers ---------------------------------------------------------------------------
function el(tag, cls, text, parent) {
  const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text;
  if (parent) parent.appendChild(e); return e;
}
function button(parent, cls, text, fn) {
  const e = el('button', cls, text, parent); e.addEventListener('click', () => { if (!e.disabled) { sound('valinta', { vol: 0.5 }); fn(); } }); return e;
}

// --- Screens -------------------------------------------------------------------------------------
function show(screen) {
  release(); quiet(); G.screen = screen;
  const p = $('panel'); p.textContent = ''; p.scrollTop = 0;
  const panel = !['job', 'year'].includes(screen);
  p.hidden = !panel; document.body.classList.toggle('wide', !panel);
  $('job').hidden = $('jobBtn').hidden = screen !== 'job'; $('year').hidden = $('skip').hidden = screen !== 'year';
  $('top').hidden = screen === 'menu'; $('menuBtn').hidden = screen === 'menu';
  if (screen !== 'year') calm();
  SCREENS[screen](p); drawTop(); layout(); wake();
}
function drawTop() {
  if (!G.b) return;
  $('money').textContent = euro(G.b.money);
  const s = $('steps'); s.textContent = ''; s.className = defOf().stages.length > 6 ? 'many' : '';
  defOf().stages.forEach((id, i) => el('i', i < G.b.at ? 'done' : i === G.b.at ? 'now' : '', null, s));
}
// The parts of the screen the panels cover, so the picture sits in what is left.
function layout() {
  if (!W3) return;
  const w = innerWidth, h = innerHeight, n = { top: 56, bottom: 10, left: 8, right: 8 }, p = $('panel').getBoundingClientRect();
  if (!$('panel').hidden) { if (p.left > 40) n.right = w - p.left; else n.bottom = h - p.top; }
  const side = w > h && h <= 560;
  if (!$('job').hidden) { const r = $('job').getBoundingClientRect(); if (!side) n.top = r.bottom + 4; if (G.job && G.job.button) n.bottom = 84; }
  if (!$('year').hidden && !side) n.top = 150;
  if (side) { n.top = $('panel').hidden ? 70 : 56; if (G.screen === 'year') { n.top = 48; n.right = 300; } }
  W3.inset = n;
}
// The building as it stands, in still weather.
function calm() {
  Object.assign(W3.look, { lean: 0, sag: 0, heave: 0, sink: 0, twist: 0, snow: 0, frost: 0, water: 0, damp: 0, line: 0, names: 0, ice: 0, mould: 0, crack: 0, coldFloor: 0, coldWall: 0, rot: 0 });
  setSeason(0, 0); W3.weather.lines.visible = W3.weather.flakes.visible = W3.weather.puddle.visible = false; W3.weather.drips.forEach(d => { d.visible = false; });
}
function redraw(open) {
  const b = G.b || G.demo; W3.yard.visible = !(G.job && G.job.out);
  buildPlot(b, G.job); buildHouse(b, G.job, open); buildProps(b, G.job); poseHouse(b);
}
// The stage in hand as it would stand with the options picked now: nothing is paid yet.
function preview() {
  const id = stageId(), b = copyBuild(G.b);
  b.stages[id] = { pick: { ...G.pick }, q: 1, own: 1 }; b.at++;
  const info = goodInfo(b, id); if (info) b.stages[id].info = info;
  buildPlot(b, null); buildHouse(b, null, true, true); clear(W3.props); poseHouse(b);
}
// A finished shed to look at behind the menu.
function demoBuild() {
  const b = newBuild('varasto');
  for (const s of defs('varasto')) { b.stages[s] = { pick: {}, q: 1, own: 1 }; for (const g in stageDef(BUILDINGS.varasto, s).groups) b.stages[s].pick[g] = STAGES[s].groups[g].options.length - 1; const i = goodInfo(b, s); if (i) b.stages[s].info = i; b.at++; }
  return b;
}
const defs = id => BUILDINGS[id].stages;

const SCREENS = {
  menu(p) {
    G.job = null; const kept = G.b; G.b = null; G.demo = G.demo || demoBuild();
    setCut(null); redraw(); aimCamera(G.demo); G.b = kept;
    el('h1', '', 'Raksa', p);
    el('p', '', 'Rakenna oikeassa järjestyksessä, valitse tarvikkeet ja tee työt käsin. Sitten vuoden säät testaavat, kestääkö se.', p);
    if (kept) button(p, 'big', kept.at >= defs(kept.id).length ? 'Jatka: ' + BUILDINGS[kept.id].title : `Jatka: ${BUILDINGS[kept.id].title}, ${stageDef(BUILDINGS[kept.id], defs(kept.id)[kept.at]).title.toLowerCase()}`, resume);
    const stars = load('stars', {});
    ORDER.forEach(([id, title], i) => {
      const def = BUILDINGS[id], open = !i || stars[ORDER[i - 1][0]] != null, e = button(p, 'place', '', () => {
        // There is one save: a building under way is not swept away by one tap.
        if (kept && kept.at > 0 && !e.sure) { e.sure = true; e.lastChild.textContent = `Keskeneräinen ${BUILDINGS[kept.id].title.toLowerCase()} häviää. Aloita napauttamalla uudelleen.`; return; }
        G.b = newBuild(id); G.done = ''; G.pick = null; saveBuild(); show('choose');
      });
      el('b', '', title, e);
      if (open) el('span', '', stars[id] != null ? '★'.repeat(stars[id]) + '☆'.repeat(3 - stars[id]) : 'Budjetti ' + euro(def.budget), e);
      else { e.disabled = true; el('span', '', `🔒 Rakenna ensin ${['', 'pihavarasto', 'kesämökki'][i]}`, e); }
    });
    el('p', '', 'Yksinkertaistettu peli, ei rakennusohje.', p).style.opacity = 0.65;
  },
  choose(p) {
    const id = stageId(), def = defOf(), st = stageDef(def, id); G.job = null;
    if (!G.pick || G.pickFor !== id) { G.pick = {}; G.pickFor = id; for (const g in st.groups) G.pick[g] = 0; }
    const cut = ['maa', 'perustus', 'lattia'].includes(id);
    W3.look.line = id === 'perustus' ? 1 : 0; W3.look.names = id === 'maa' ? 1 : 0; setCut(cut ? defOf().d / 2 - 0.15 : null); preview(); aimCamera(G.b, 'valitse-' + id);
    if (G.done) el('p', '', G.done, p).style.cssText = 'font-weight:800;color:#3c7d46';
    el('h2', '', `${G.b.at + 1}. ${st.title}`, p); el('p', 'fact', st.fact, p);
    const go = document.createElement('button'), all = [], refresh = () => {
      for (const { e, g, i } of all) { e.classList.toggle('on', G.pick[g] === i); e.disabled = pickCost(def, id, { ...G.pick, [g]: i }) > spendable(G.b) && G.pick[g] !== i; }
      const c = pickCost(def, id, G.pick); go.textContent = needsJob(def, id, G.pick) ? `Aloita työ · ${euro(c)}` : 'Jätä pois · ilmainen'; go.disabled = c > spendable(G.b);
    };
    for (const g in st.groups) {
      const box = el('div', 'group', null, p); el('span', '', st.groups[g].title, box); const row = el('div', 'opts', null, box);
      st.groups[g].options.forEach((o, i) => { const e = button(row, '', o.name, () => { G.pick[g] = i; refresh(); preview(); aimCamera(G.b, 'valitse-' + id); wake(); }); el('small', '', o.cost ? euro(priceOf(def, o)) : 'ilmainen', e); all.push({ e, g, i }); });
    }
    go.className = 'big'; go.addEventListener('click', () => { if (payStage(G.b, G.pick)) { sound('naksu'); beginJob(); } }); p.appendChild(go); refresh();
  },
  job() {
    setCut(null); redraw(true); aimCamera(G.b, G.job.kind); drawJob(G.b, G.job); drawMeter();
  },
  ready(p) {
    G.job = null; setCut(null); redraw(); aimCamera(G.b);
    if (G.done) el('p', '', G.done, p).style.cssText = 'font-weight:800;color:#3c7d46';
    el('h2', '', defOf().title + ' on valmis!', p);
    el('p', '', `${defOf().warm ? 'Muuttokuorma saa tulla.' : 'Seinälaudat ja ovi ovat paikallaan.'} Korjauksiin jäi ${euro(G.b.money)}. Nyt vuoden säät testaavat työsi.`, p);
    button(p, 'big', 'Anna vuoden kulua', () => show('year'));
  },
  year() {
    G.job = null; G.t = 0; G.told = 0; G.faults = runYear(G.b); G.phase = -1; $('news').textContent = '';
    const s = $('phases'); s.textContent = ''; YEAR.forEach(ph => { const d = el('div', '', ICONS[ph.id], s); el('b', '', null, d); });
    redraw('front'); weatherAt(0, 0);
  },
  report(p) {
    G.job = null; const left = runYear(G.b);
    setCut(null); redraw(warmShut(left) ? undefined : 'front'); damaged(left); aimCamera(G.b);
    const list = [...left.map(f => f.id), ...G.fixed];
    el('h2', '', left.length ? (left.length === 1 ? 'Yksi vaurio' : left.length + ' vauriota') : 'Kaikki korjattu', p);
    for (const id of list) {
      const f = FAULTS[id], box = el('div', 'fault', null, p); const done = G.fixed.includes(id);
      el('b', '', done ? `✔ Korjattu: ${f.title.toLowerCase()}` : f.title, box); if (done) { box.classList.add('fixed'); continue; }
      el('p', '', f.why, box);
      const r = repairOf(G.b, id), e = button(box, '', r.cost > G.b.money ? `Rahat eivät riitä: ${r.text} · ${euro(r.cost)}` : `Korjaa: ${r.text} · ${euro(r.cost)}`, () => {
        // The list moves up after a repair, so a double tap must not buy the next one too.
        if (performance.now() - (G.mended || -1e4) < 450 || !repair(G.b, id)) return;
        G.mended = performance.now();
        const still = runYear(G.b).map(x => x.id); G.fixed = [...new Set([...G.fixed, ...left.map(x => x.id).filter(x => !still.includes(x))])];
        saveBuild(); sound('puu'); sound('onnistui', { delay: 0.2, vol: 0.3 }); show('report');
      });
      e.disabled = r.cost > G.b.money || !r.holds;
    }
    const row = el('div', 'row', null, p);
    button(row, G.fixed.length ? '' : 'big', left.length ? 'Jätä näin' : 'Valmis', () => show('end'));
    if (G.fixed.length) button(row, 'big', 'Uusi vuosi', () => { G.fixed = []; show('year'); });
  },
  end(p) {
    G.job = null; const st = starsOf(G.b), n = starCount(st), best = load('stars', {}), left = runYear(G.b);
    setCut(null); redraw(left.length && !warmShut(left) ? 'front' : undefined); damaged(left); aimCamera(G.b);
    if (!(best[G.b.id] >= n)) { best[G.b.id] = n; store('stars', best); }
    el('h2', '', n === 3 ? 'Mestarin työtä!' : n === 2 ? 'Hyvä rakennus!' : n === 1 ? 'Pystyssä pysyy' : 'Vuosi oli liikaa', p);
    const s = el('div', 'stars', null, p);
    const names = { luja: 'Luja', lammin: 'Lämmin', kuiva: 'Kuiva', siisti: `Siisti työ (${Math.round(neatness(G.b) * 100)} %)` };
    for (const [k, name] of Object.keys(st).map(x => [x, names[x]])) { const d = el('div', st[k] ? 'on' : '', null, s); el('i', '', '★', d); el('span', '', name, d); }
    el('p', '', `Rahaa jäi ${euro(G.b.money)}. ${st.siisti !== false ? '' : `Siisti-tähden saa, kun käsityöt ovat yhteensä ${Math.round(NEAT * 100)} %.`}`, p);
    const row = el('div', 'row', null, p), id = G.b.id; G.fixed = []; store('save', null);
    button(row, '', 'Valikko', () => { G.b = null; show('menu'); });
    button(row, 'big', 'Rakenna uudelleen', () => { G.b = newBuild(id); G.done = ''; G.pick = null; saveBuild(); show('choose'); });
    sound(n >= 2 ? 'voitto' : 'rima', { vol: 0.7 });
  },
};
function resume() { G.done = ''; show(G.b.at >= defOf().stages.length ? 'ready' : 'choose'); }
function beginJob() {
  const id = stageId();
  if (needsJob(defOf(), id, G.b.stages[id].pick)) { G.job = makeJob(G.b); show('job'); return; }
  finishStage(G.b, 1, null); saveBuild(); G.done = `✔ ${stageDef(defOf(), id).title}: jätettiin pois`; show(G.b.at >= defOf().stages.length ? 'ready' : 'choose');
}
function endJob() {
  const id = stageId(), q = G.job.score(), st = stageDef(defOf(), id);
  finishStage(G.b, q, G.job.info ? G.job.info() : null); G.job = null; saveBuild();
  G.done = `✔ ${st.title}: käsityö ${Math.round(q * 100)} %`; if (q > 0.75) sound('onnistui', { vol: 0.3 }); else sound('naksu');
  show(G.b.at >= defOf().stages.length ? 'ready' : 'choose');
}

// --- A job's line, meter and button --------------------------------------------------------------
function drawMeter() {
  const j = G.job, m = j.meter; if ($('hint').textContent !== j.hint) $('hint').textContent = j.hint;
  $('meterName').textContent = m.label; $('meter').classList.toggle('needle', !!m.band);
  $('bar').style.transform = m.band ? `translateX(${Math.round(m.value * ($('meter').clientWidth - 5))}px)` : `scaleX(${m.value})`;
  $('band').style.display = m.band ? '' : 'none'; if (m.band) { $('band').style.left = m.band[0] * 100 + '%'; $('band').style.width = (m.band[1] - m.band[0]) * 100 + '%'; }
  $('mark').style.display = m.mark ? '' : 'none'; if (m.mark) $('mark').style.left = m.mark * 100 + '%';
  $('clock').hidden = j.timer == null; if (j.timer != null) $('clock').firstChild.style.transform = `scaleX(${Math.max(0, j.timer)})`;
  const btn = $('jobBtn'); if (btn.hidden === !!j.button) { btn.hidden = !j.button; layout(); } if (j.button) btn.textContent = j.button;
}
const JOB_SOUND = { sora: ['hiekka', {}], hyva: ['onnistui', { vol: 0.3 }], ok: ['naksu', {}], isku: ['puu', {}], pohja: ['puu', { rate: 0.8 }], kolhu: ['virhe', { vol: 0.5 }], kohdalla: ['naksu', {}], kaistale: ['tomahdys', { vol: 0.6 }], ruuvi: ['naksu', { rate: 1.5 }], vesi: ['sade', { vol: 0.6 }], tiivis: ['onnistui', { vol: 0.3 }], vuotaa: ['virhe', { vol: 0.5 }], laahaus: ['hiekka', { vol: 0.35 }], puff: ['litsahdus', { vol: 0.5 }], leikkaa: ['rouske', { vol: 0.5 }], teippi: ['rouske', { vol: 0.3, rate: 1.6 }] };
function jobSound(kind, event) {
  const cue = kind === 'naulaus' && event === 'isku' ? 'default' : event;
  if (window.AiPelitTausta?.effect(cue)) return;
  if (JOB_SOUND[event]) sound(...JOB_SOUND[event]);
}
function stepJob(dt) {
  const j = G.job; j.step(dt);
  for (const e of j.events.splice(0)) jobSound(j.kind, e);
  if (j.kind === 'maa' && j.held && j.moved > 1.1) { j.moved = 0; window.AiPelitTausta?.effect(j.phase === 'kaivu' ? 'kaivu' : 'sora', { vol: 0.65 }) || sound(j.phase === 'kaivu' ? 'rouske' : 'hiekka', { vol: 0.35 }); }
  drawJob(G.b, j); drawMeter();
  if (j.over) endJob();
}

// --- The year ------------------------------------------------------------------------------------
const ramp = (k, a, b) => clamp((k - a) / (b - a), 0, 1);
// Everything the weather shows at second t. `k` is how far the phase in hand has gone.
function weatherAt(t, dt) {
  let i = 0, at = 0; while (i < YEAR.length - 1 && t >= at + YEAR[i].time) at += YEAR[i++].time;
  const k = clamp((t - at) / YEAR[i].time, 0, 1), sev = id => { const f = G.faults.find(x => x.id === id); return f ? f.sev : 0; };
  const on = (n, a, b) => i > n ? 1 : i === n ? ramp(k, a, b) : 0;
  const L = W3.look, sky = { rain: 0, snow: 0, wind: 0.08, drip: 0, leaks: [] };
  const gust = 0.6 + 0.4 * Math.sin(t * 3.1) * Math.sin(t * 1.3);
  let gloom = 0, winter = 0;
  if (i === 0) { sky.rain = ramp(k, 0, 0.15); gloom = 0.7 * sky.rain; sky.drip = sev('vuoto') * ramp(k, 0.4, 0.5); }
  if (i === 1) { sky.rain = 0.35; gloom = 1 - 0.5 * ramp(k, 0.8, 1); sky.wind = gust * (1 - ramp(k, 0.85, 1)); }
  if (i === 2) { winter = 0.55 * ramp(k, 0, 0.4); gloom = 0.5 * (1 - ramp(k, 0, 0.3)); sky.snow = 0.12; sky.drip = sev('hiki') * ramp(k, 0.55, 0.65); }
  if (i === 3) { winter = 0.55 + 0.45 * ramp(k, 0, 0.5); sky.snow = 1 - ramp(k, 0.85, 1); gloom = 0.35 * sky.snow; sky.wind = 0.12; }
  if (i === 4) { winter = 1 - ramp(k, 0, 0.55); sky.rain = 0.12 * (1 - ramp(k, 0.5, 0.7)); }
  if (sky.drip && i === 0) sky.leaks = (G.b.stages.katto.info || {}).leaks || [];
  L.frost = i === 2 ? ramp(k, 0.1, 0.85) : i === 3 ? 1 : i === 4 ? 1 - ramp(k, 0, 0.5) : 0;
  L.lean = sev('tuuli') * on(1, 0.3, 0.8) + (i === 1 ? 0.03 * sky.wind * Math.sin(t * 9) : 0);
  L.heave = Math.max(sev('routa'), sev('routaeriste')) * on(2, 0.4, 0.9) * (1 - 0.5 * on(4, 0.2, 0.7));
  L.snow = i === 3 ? ramp(k, 0.05, 0.75) : i === 4 ? 1 - ramp(k, 0.05, 0.5) : 0;
  L.sag = sev('lumi') * on(3, 0.5, 0.75); L.twist = sev('vino') * on(3, 0.3, 0.6);
  L.crack = sev('halkeama') * on(4, 0.3, 0.8); L.sink = Math.max(sev('vajoaa') * on(4, 0.3, 0.8), L.crack * 0.5);
  L.rot = sev('laho') * on(0, 0.5, 1); L.mould = sev('home') * on(4, 0.4, 0.95); L.ice = sev('ylapohja') * (i === 3 ? ramp(k, 0.45, 0.9) : i === 4 ? 1 - ramp(k, 0.1, 0.5) : 0);
  const freeze = i === 2 ? ramp(k, 0.2, 0.7) : i === 3 ? 1 : i === 4 ? 1 - ramp(k, 0, 0.5) : 0; L.coldFloor = sev('lattia') * freeze; L.coldWall = sev('seina') * freeze;
  L.water = i === 4 ? ramp(k, 0.15, 0.45) * (sev('kosteus') ? 1 : 0.6 * (1 - ramp(k, 0.5, 0.8))) : 0;
  L.damp = Math.max(sev('kosteus') * on(4, 0.45, 0.9), sev('vuoto') * on(0, 0.5, 1) * 0.6, sev('hiki') * on(2, 0.6, 1) * 0.6);
  if (G.phase !== i) {                           // a new season: the camera goes where it bites
    G.phase = i; const cut = YEAR[i].id === 'pakkanen' || YEAR[i].id === 'kevat';
    if (defOf().warm) redraw(cut || (i === 0 && sev('vuoto')) ? 'front' : undefined);   // a home opens only where there is something inside to see
    setCut(cut ? defOf().d / 2 - 0.15 : null); aimCamera(G.b, cut ? 'leikkaus' : null);
    if (YEAR[i].id === 'myrsky') Object.assign(W3.goal, { yaw: 0.2, pitch: 0.2 }); if (YEAR[i].id === 'lumi') Object.assign(W3.goal, { yaw: 0.35, pitch: 0.3 });
    $('news').textContent = ''; el('span', '', YEAR[i].title, $('news')); G.roofKey = null;
  }
  setSeason(winter, gloom); poseHouse(G.b); paintFace(G.b); drawFx(G.b, t, dt, sky);
  const key = Math.round(L.snow * 25) + '|' + Math.round(L.sag * 25); if (key !== G.roofKey) { G.roofKey = key; drawRoof(G.b, null); }
  loop('sade', sky.rain * 0.35); loop('tuuli', i === 1 ? sky.wind * 0.45 : 0);
  [...$('phases').children].forEach((d, n) => { d.firstElementChild.style.transform = `scaleX(${n < i ? 1 : n === i ? k : 0})`; });
  // The damage is named when it is seen.
  const here = G.faults.filter(f => FAULTS[f.id].phase === YEAR[i].id), seen = G.faults.filter(f => YEAR.findIndex(p => p.id === FAULTS[f.id].phase) < i).length + here.filter((f, n) => k > 0.55 + n * Math.min(0.15, 0.4 / here.length)).length;
  while (G.told < seen) { const f = FAULTS[G.faults[G.told++].id]; if (f.phase === YEAR[i].id) { el('span', 'bad', f.title, $('news')); sound(['tuuli', 'lumi', 'routa', 'routaeriste', 'halkeama'].includes(G.faults[G.told - 1].id) ? 'narina' : 'virhe', { vol: 0.7 }); } }
}
// A home with nothing wrong inside is shown whole.
const warmShut = list => defOf().warm && !list.some(f => ['vuoto', 'hiki', 'lattia', 'seina', 'home', 'kosteus'].includes(f.id));
function endYear() { quiet(); G.fixed = []; show(G.faults.length ? 'report' : 'end'); }
// The damage as it was left, in summer light.
function damaged(list) {
  const s = id => { const f = list.find(x => x.id === id); return f ? f.sev : 0; };
  Object.assign(W3.look, { lean: s('tuuli'), heave: Math.max(s('routa'), s('routaeriste')) * 0.5, sag: s('lumi'), twist: s('vino'), sink: Math.max(s('vajoaa'), s('halkeama') * 0.5), crack: s('halkeama'), rot: s('laho'), mould: s('home'), ice: 0, coldFloor: s('lattia') * 0.6, coldWall: s('seina') * 0.6, damp: Math.max(s('kosteus'), s('vuoto') * 0.6, s('hiki') * 0.6) });
  setSeason(0, 0); drawRoof(G.b, null); poseHouse(G.b);
}
function loop(name, vol) {
  if (vol > 0.01) { if (!G.loops[name]) G.loops[name] = AiPelitAanet.loop(name, { vol }); G.loops[name].set({ vol }); } else if (G.loops[name]) { G.loops[name].stop(); delete G.loops[name]; }
}
function quiet() { for (const n in G.loops) loop(n, 0); }

// --- The clock: a still picture is not drawn again -----------------------------------------------
function wake() { G.awake = 3; }
// A finger counts at its own moment, not at the last drawn frame (#404): the job runs on to the
// event first, and the next frame takes only what is left. True when the job still takes the finger.
function catchUp(e) {
  if (G.screen !== 'job') return false;
  let d = e.timeStamp - G.last;
  if (d > 0 && d < 100) { G.last = e.timeStamp; for (; d > 0 && !G.job.over; d -= 50) G.job.step(Math.min(50, d) / 1000); }
  return !G.job.over;
}
function frame(now) {
  requestAnimationFrame(frame);
  const part = ms => Math.min(0.05, Math.max(0, ms) / 1000), raw = (now - G.drawn) / 1000, dt = part(now - G.drawn), left = part(now - G.last);
  G.drawn = now; G.last = Math.max(G.last, now);
  if (document.hidden) return;
  if (G.screen === 'job') { stepJob(left); G.awake = Math.max(G.awake, 1); }
  else if (G.screen === 'year') { G.t += dt; if (G.t >= YEAR_TIME) endYear(); else weatherAt(G.t, dt); G.awake = Math.max(G.awake, 1); }
  if (placeCamera(dt, G.jump)) G.awake = Math.max(G.awake, 2);
  G.jump = false;
  if (G.awake <= 0) return;
  G.awake--; W3.renderer.render(W3.scene, W3.camera); tune(raw);
}

// --- The finger ----------------------------------------------------------------------------------
function release() { if (G.finger != null) { G.finger = null; if (G.job && !G.job.over) G.job.up(); } }
{
  const c = $('g');
  c.addEventListener('pointerdown', e => {
    if (G.finger != null || !W3) return;
    e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch (x) { /* gone already */ }
    if (G.screen === 'job') { const p = pickPoint(G.b, G.job.pick, e.clientX, e.clientY); if (!p || !catchUp(e)) return; G.finger = e.pointerId; G.job.down(p); }
    else { G.finger = e.pointerId; G.px = e.clientX; G.py = e.clientY; }
    wake();
  });
  c.addEventListener('pointermove', e => {
    if (e.pointerId !== G.finger) return;
    if (G.screen === 'job') { const p = pickPoint(G.b, G.job.pick, e.clientX, e.clientY); if (p && catchUp(e)) G.job.move(p); }
    else if (G.screen !== 'year') {
      W3.goal.yaw -= (e.clientX - G.px) * 0.009; if (W3.cut != null) W3.goal.yaw = clamp(W3.goal.yaw, -1.1, 1.1);   // the cut has no back
      W3.goal.pitch = clamp(W3.goal.pitch + (e.clientY - G.py) * 0.006, 0.08, 1.3); G.px = e.clientX; G.py = e.clientY;
    }
    wake();
  });
  for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, e => { if (e.pointerId === G.finger) { catchUp(e); release(); } });
  $('jobBtn').addEventListener('pointerup', e => { if (catchUp(e)) G.job.press(); });
  $('skip').addEventListener('click', () => { if (G.screen === 'year') endYear(); });
  $('menuBtn').addEventListener('click', () => {
    // A job left halfway is not paid for: the saved building is the one before it.
    const b = load('save', null); G.b = usable(b) ? b : null; G.job = null; G.done = ''; G.fixed = []; show('menu');
  });
}
