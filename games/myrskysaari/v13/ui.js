'use strict';
// Myrskysaari v6: the fingers, the menus, the saves, the sounds, the 2D layer over the 3D picture
// and the main loop. Alone the phone runs the whole round; with friends net.js does.
const c = document.getElementById('c'), cx = c.getContext('2d'), $ = id => document.getElementById(id);
let W = 360, H = 640, DPR = 1, SAFE_T = 0, SAFE_B = 0, SAFE_L = 0, SAFE_R = 0, LAND = false;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  const r = c.getBoundingClientRect();
  W = r.width || innerWidth; H = r.height || innerHeight;
  c.width = Math.round(W * DPR); c.height = Math.round(H * DPR);
  const cs = getComputedStyle($('safe'));
  SAFE_T = parseFloat(cs.paddingTop) || 0; SAFE_B = parseFloat(cs.paddingBottom) || 0;
  SAFE_L = parseFloat(cs.paddingLeft) || 0; SAFE_R = parseFloat(cs.paddingRight) || 0;
  LAND = W > H;
  document.body.classList.toggle('land', LAND);
  G3D.resize();
}
let wasLand = null;
function onResize() { resize(); if (LAND !== wasLand) { wasLand = LAND; letGo(); } }
addEventListener('resize', onResize);
if (window.visualViewport) visualViewport.addEventListener('resize', onResize);
if (window.ResizeObserver) new ResizeObserver(onResize).observe(c);

// ---- Saves (ai-pelit:myrskysaari:*) ----
const KEY = 'ai-pelit:myrskysaari:';
function load(k, d) { try { const v = localStorage.getItem(KEY + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
function save(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) {} }
let wins = Math.max(0, Math.floor(+load('voitot', 0)) || 0);
let bestKo = Math.max(0, Math.floor(+load('paras-pudotukset', 0)) || 0);
let tutorial = !load('osattu', false), sprinted = !!load('pinkottu', false);   // sprinted: knows how, no hint any more
// The way to play (MODES); each keeps its own wins, the first one under v1's name.
let rules = MODES[load('pelitapa', 0)] ? load('pelitapa', 0) : 0;
const winKey = m => m ? 'voitot-' + m : 'voitot', winsOf = m => m ? Math.max(0, Math.floor(+load(winKey(m), 0)) || 0) : wins;
// Every round won on this phone, whichever way and with whom: the hats are earned by these.
const winsAll = () => MODES.reduce((n, m, i) => n + winsOf(i), Math.max(0, Math.floor(+load('voitot-kaverit', 0)) || 0));
let hat = pickOf(HATS, load('hattu', 0)), dance = pickOf(DANCES, load('tanssi', 0)), newHat = 0;
if (HATS[hat].need > winsAll()) hat = 0;
// One more win under `key`; a hat it earns is named at the end, and goes on until one has picked for oneself.
function won(key) {
  const had = winsAll();
  if (key === 'voitot') save(key, ++wins); else save(key, Math.max(0, Math.floor(+load(key, 0)) || 0) + 1);
  newHat = Math.max(0, HATS.findIndex(h => h.need > had && h.need <= winsAll()));
  if (newHat && load('hattu', null) === null) hat = newHat;
}
if (load('hattu', null) === null) hat = HATS.reduce((n, h, i) => h.need && h.need <= winsAll() ? i : n, 0);
const levelOf = n => n < 1 ? 0 : n < 4 ? 1 : 2;   // the computer's skill by rounds won alone

// ---- The outfit: one choice for every 3D game; in a room its id goes to every phone ----
let outfit = null;
if (window.AiPelitAsut3d && window.AiPelitOutfits) outfit = AiPelitAsut3d.setup({ default: 'haalari', button: 'asu', change(o) { outfit = o; if (me) me.o = o.id; if (closet) closet.ps[0].o = o.id; } });
else $('asu').hidden = true;
const outfitId = () => outfit ? outfit.id : '', looks = () => ({ o: outfitId(), hat, dance });
const CPU_FITS = ['punainen', 'vihrea', 'liila', 'kurpitsa', 'musta', 'sankari', 'yosankari'], CPU_HATS = [2, 0, 7, 0, 5, 0, 0];
function addCpus(players) {
  for (let b = 0; players.length < FILL_TO; b++) players.push({ id: 'cpu' + b, name: CPU_NAMES[b], kind: 'cpu', col: players.length, o: CPU_FITS[b], hat: CPU_HATS[b], dance: b % DANCES.length });
  return players;
}

// ---- Sounds (aanet-5): only after the first tap, quiet ----
const S = window.AiPelitAanet;
if (S) S.load(['naksu', 'kupla', 'osuma', 'tomahdys', 'nousu', 'hyppy', 'gongi', 'valinta', 'voitto', 'tappio', 'onnistui', 'putoaminen']);
const sfx = (name, vol, rate) => { if (S) S.play(name, { vol, rate: rate || 1 }); };
let news = '', newsT = 0;   // what just happened to a flag
const HINT_T = 9;   // s the first hints show
let landed = 0;   // s of the round when my parachute went
const SHOT_T = 1.2;   // s
let shots = [];   // where the last hits on me came from: { x, z, t }, shown while t > 0
let seen = null, hurtT = 0, hitT = 0, gotT = 0;   // gotT: the name of a blaster just picked up shows
// What changed since the last frame, on any phone.
function paintContact() {
  hitT = 0.15;
  window.AiPelitTausta?.effect('paint');
}
let stormWind = null;
document.addEventListener('visibilitychange', () => { seen = null; });
function soundsOf(w) {
  const eye = w && viewed(w);
  if (!eye || w.ph !== 'play') { stormWind?.stop(); stormWind = null; }
  else {
    const edge = stormAt(w, w.rt);
    const distance = edge.r - Math.hypot(eye.dx - edge.x, eye.dz - edge.z);
    const vol = clamp(1 - distance / 24, 0, 1);
    stormWind ??= window.AiPelitTausta?.loop('storm', { vol });
    stormWind?.set({ vol });
  }
  if (!w) { seen = null; return; }
  const st = stormAt(w, w.rt), now = { seed: w.seed, ph: w.ph, closing: st.closing, cr: w.crown && w.crown.by, fl: w.flags && w.flags.map(f => ({ by: f.by, home: f.home })), cp: w.caps && w.caps.slice(), k: w.ps.map(k => ({ id: k.id, out: k.out, s: k.shots, j: k.jumps, hp: k.hp, sn: k.shotN, rl: k.reload > 0, gn: k.gn, th: k.thrown, ch: k.chute })) };
  if (seen && seen.seed === w.seed) {
    if (seen.ph === 'count' && w.ph === 'play') window.AiPelitTausta?.effect() || sfx('gongi', 0.25);
    if (!seen.closing && st.closing) sfx('gongi', 0.2, 0.7);
    if (me && now.cr !== seen.cr) { if (now.cr === me.id) sfx('onnistui', 0.3); else if (seen.cr === me.id) sfx('putoaminen', 0.3); }
    if (now.fl && seen.fl) flagNews(w, seen, now);
    now.k.forEach((s, i) => {
      const o = seen.k.find(prev => prev.id === s.id);
      if (!o) return;
      const k = w.ps[i], mine = k === me, near = mine || !me ? 1 : clamp(1 - Math.hypot(k.dx - me.dx, k.dz - me.dz) / 35, 0, 1) * 0.6;
      if (s.s > o.s && near > 0.05)
        window.AiPelitTausta?.effect('shot', { vol: near, family: mine ? 'local' : 'remote' }) || sfx('kupla', 0.22 * near, 1.5 + Math.random() * 0.3);
      if (s.out && !o.out) sfx('nousu', 0.3 * Math.max(near, 0.3));
      if (mine && s.j > o.j) sfx('hyppy', 0.2);
      if (mine && s.th > o.th) sfx('hyppy', 0.4, 0.6);
      if (mine && o.ch && !s.ch) sfx('tomahdys', 0.2, 0.8);
      if (mine && s.rl !== o.rl) window.AiPelitTausta?.effect('reload', { rate: s.rl ? 0.8 : 1.2 }) || sfx('naksu', 0.25, s.rl ? 0.8 : 1.2);
      if (mine && s.gn > o.gn) { gotT = 2.2; sfx('valinta', 0.4, 1.3); }
      if (mine && s.hp < o.hp - 3) { hurtT = 0.35; sfx('tomahdys', 0.25, 1.3); }
      if (mine && s.sn > o.sn) {   // counted hits: on a guest's phone one snapshot can carry a lot of the storm's damage
        const by = byId(w, k.shotBy);
        if (by) shots = shots.filter(q => q.id !== by.id).concat({ id: by.id, x: by.dx, z: by.dz, t: SHOT_T });
      }
    });
  }
  seen = now;
}

// Tells what became of a flag since the last frame, with a sound: good news high, bad news low.
function flagNews(w, was, now) {
  now.fl.forEach((f, t) => {
    const o = was.fl[t], mine = me ? me.tm === t : false, whose = me ? mine ? 'Lippumme' : 'Vastustajien lippu' : ['Sininen lippu', 'Punainen lippu'][t];
    const say = (what, good) => { news = what; newsT = 2.6; sfx(good ? 'valinta' : 'gongi', good ? 0.4 : 0.25, good ? 1.2 : 0.8); };
    if (now.cp[1 - t] > was.cp[1 - t]) say(me ? mine ? 'Vastustajat saivat lipun!' : 'Lippu kotona! +1' : TEAMS[1 - t].name + ' saivat lipun!', !mine);
    else if (f.by && f.by !== o.by) say(me && f.by === me.id ? 'Lippu on sinulla!' : mine ? 'Lippumme vietiin!' : (byId(w, f.by) || {}).name + ' sai lipun!', !mine);
    else if (o.by && !f.by && !f.home) say(whose + ' putosi!', mine);
    else if (f.home && !o.home) say(whose + ' palasi kotiin', mine);
  });
}

// ---- The round ----
const RM = window.AiPelitRooms;
let mode = 'menu', world = null, me = null, brains = [], result = null, acc = 0, endT = 0, sight = null;
let net = null;   // the round with friends (net.js), null alone
const FILL_TO = 8, DANCE_T = 3.4;   // s: how long the winner dances before the list
function soloRound() {
  if (RM && RM.beginSolo) RM.beginSolo();
  const players = addCpus([{ id: 'me', name: 'Sinä', kind: 'me', col: 0, ...looks() }]);
  if (MODES[rules].teams) teamUp(players, false);
  world = newWorld(players, (Date.now() % 1e9) >>> 0, rules);
  me = world.ps[0];
  brains = world.ps.map((k, i) => k.kind === 'cpu' ? cpuBrain(levelOf(winsOf(rules)), world.seed + i * 31) : null);
  mode = 'play'; result = null; acc = 0; endT = 0; seen = null;
  gotT = newsT = landed = 0; shots = []; letGo(); hideAll();
}
function learned() { if (tutorial) { tutorial = false; save('osattu', true); } }
// My own player for one step: the fingers, then the blaster if the sight is on someone.
function driveMe(dt) {
  const [sx, sy] = stickInput(), cy = Math.cos(me.yaw), sn = Math.sin(me.yaw);
  me.ix = cy * sx + sn * sy; me.iz = -sn * sx + cy * sy; me.jump = jumpPtr !== null; me.sprint = false;
  sight = null;
  if (me.chute) {
    // Down over the island at first, level by the ground; a looking finger decides itself.
    landed = world.rt;
    if (!look) me.pitch += clamp(-0.06 - 0.6 * clamp((me.y - groundAt(me.x, me.z) - 3) / 20, 0, 1) - me.pitch, -dt, dt);
    return;
  }
  if (world.ph !== 'play' || me.out) return;
  const v = camOf(me, me.yaw, me.pitch);
  sight = inSight(world, me, v.eye, v.f);
  // Shooting takes the hands: on an opponent one only runs, unless the blaster is being filled.
  me.sprint = pushedFar() && !carries(world, me) && !(sight && me.reload <= 0);
  if (me.sprint && !sprinted && me.breath < 0.7) { sprinted = true; save('pinkottu', true); }
  blaster(world, me, sight, 0.012, dt);
}
function driveCpu(k, b, dt) { blaster(world, k, cpuThink(world, k, b, dt), b.spread, dt, b.r); }
function soloStep(dt) {
  const w = world;
  driveMe(dt);
  w.ps.forEach((k, i) => { if (brains[i] && !k.out) driveCpu(k, brains[i], dt); });
  stepWorld(w, dt, w.ps);
  if (w.ph === 'play') {
    takeItems(w);
    const hard = me.out && !MODES[w.m].back ? 4 : 1;   // my team plays on without me: quickly
    stepBalls(w, dt, (b, o) => { if (b.by === me.id) paintContact(); hurt(w, o, WPN[b.g].dmg * hard, byId(w, b.by)); });
    stormHurt(w, dt, hard);
    modeStep(w, dt);
  }
  if ((me.out && !w.m) || w.ph === 'over') soloEnd();
}
function soloEnd() {
  if (result) return;
  if (RM && RM.endSolo) RM.endSolo();
  const m = world.m, iWon = world.wt >= 0 ? me.tm === world.wt : world.winner === me.id, rec = !m && me.ko > bestKo;
  if (iWon) won(winKey(m));
  if (rec) { bestKo = me.ko; save('paras-pudotukset', bestKo); }
  learned();
  // Those still in when I went out have no place yet: they come first, as they are.
  result = { net: false, early: world.ph !== 'over', won: iWon, m, wt: world.wt, pt: [points(world, 0), points(world, 1)], winnerName: (byId(world, world.winner) || {}).name, place: me.place, ko: me.ko, rec, rows: world.ps.slice().sort((a, b) => (a.place || 0) - (b.place || 0) || b.ko - a.ko).map(k => ({ name: k.name, col: k.col, place: k.place, tm: k.tm, ct: Math.floor(k.ct), ko: k.ko, me: k === me, cpu: k !== me })) };
}

// ---- The fingers: the left half runs, the right half looks; Hyppy is on the right. While one
// finger runs, a second one looks wherever it lands, on the left half and on Hyppy too (#696) ----
const STICK = 50, LOOK = 0.0062;
let stick = null, look = null, jumpPtr = null;
function letGo() { stick = null; look = null; jumpPtr = null; }
function jumpBtn() { const r = LAND ? 38 : 42; return { x: W - SAFE_R - r - 20, y: H - SAFE_B - r - (LAND ? 20 : 44), r }; }
const playing = () => (mode === 'play' || mode === 'netplay') && world && me && (!me.out || MODES[world.m].back);
c.addEventListener('pointerdown', e => {
  if (!playing()) return;
  e.preventDefault();
  try { c.setPointerCapture(e.pointerId); } catch (_) {}
  const b = jumpBtn();
  if (jumpPtr === null && Math.hypot(e.clientX - b.x, e.clientY - b.y) < b.r + 10) jumpPtr = e.pointerId;
  else if (!stick && e.clientX < W / 2) { stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY }; return; }
  // A finger on Hyppy may also drag the view.
  if (!look) look = { id: e.pointerId, x: e.clientX, y: e.clientY };
});
c.addEventListener('pointermove', e => {
  if (stick && e.pointerId === stick.id) {
    stick.x = e.clientX; stick.y = e.clientY;
    const dx = stick.x - stick.x0, dy = stick.y - stick.y0, d = Math.hypot(dx, dy), M = STICK * 1.5;
    if (d > M) { stick.x0 = stick.x - dx / d * M; stick.y0 = stick.y - dy / d * M; }
  } else if (look && e.pointerId === look.id) {
    const dx = e.clientX - look.x, dy = e.clientY - look.y;
    look.x = e.clientX; look.y = e.clientY;
    if (!playing()) return;
    const s = LOOK * (sight ? 0.55 : 1);   // steadier while on an opponent
    me.yaw = wrap(me.yaw - dx * s); me.pitch = clamp(me.pitch - dy * s * 0.8, -0.8, 0.7);
  }
});
function lift(e) {
  if (stick && e.pointerId === stick.id) stick = null;
  if (look && e.pointerId === look.id) look = null;
  if (e.pointerId === jumpPtr) jumpPtr = null;
}
c.addEventListener('pointerup', lift);
c.addEventListener('pointercancel', lift);
document.addEventListener('visibilitychange', () => { if (document.hidden) letGo(); });
function stickInput() {
  if (!stick) return [0, 0];
  const dx = (stick.x - stick.x0) / STICK, dy = (stick.y - stick.y0) / STICK, m = Math.hypot(dx, dy);
  return m < 0.15 ? [0, 0] : m > 1 ? [dx / m, dy / m] : [dx, dy];
}

// The finger well past the stick's edge, forward: sprint.
function pushedFar() {
  if (!stick) return false;
  const dx = stick.x - stick.x0, dy = stick.y - stick.y0, d = Math.hypot(dx, dy);
  return d > STICK * 1.25 && -dy > d * 0.7;
}

// ---- Menus ----
function hideAll() {
  $('menu').hidden = $('end').hidden = $('closet').hidden = true; closet = null; document.body.classList.remove('closet');
  if (window.AiPelitOutfits && AiPelitOutfits.isOpen && AiPelitOutfits.isOpen()) AiPelitOutfits.close();
}
function showMenu() {
  mode = 'menu'; world = null; me = null; result = null; sight = null;
  hideAll(); $('menu').hidden = false;
  $('modes').innerHTML = modeButtons(rules); $('how').textContent = HOW[rules];
  const n = winsOf(rules);
  $('best').textContent = n || (bestKo && !rules) ? '🏆 Voittoja ' + n + (rules ? '' : ' · eniten pudotuksia ' + bestKo) : '';
}
const HOW = ['Pudota muut värikuulilla, nappaa parempia aseita ja pysy poissa myrskystä. Viimeinen saarella voittaa!',
  'Sinä ja kolme kaveria neljää vastaan. Omiin ei satu. Viimeinen joukkue saarella voittaa!',
  'Pudonnut palaa laskuvarjolla. Joukkue, joka saa ensin 20 pudotusta, voittaa!',
  'Nappaa kruunu ja pidä se! Pudonnut palaa laskuvarjolla. Ensin 40 sekuntia kruunu päässä voittaa.',
  'Hae vastustajien lippu ja tuo se omaan päätyyn. Oman lipun pitää olla kotona. Ensin kolme lippua voittaa!'];
const modeButtons = on => MODES.map((m, i) => `<button type="button" data-m="${i}"${i === on ? ' class="on"' : ''}>${m.name}</button>`).join('');
$('modes').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { save('pelitapa', rules = +b.dataset.m); sfx('valinta', 0.3); showMenu(); } });
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
const koText = n => n === 1 ? '1 pudotus' : n + ' pudotusta';
// ---- Hats and dances: my own figure dances while one picks, from the menu or over the room page ----
let closet = null;   // a world of my own figure alone, while the page is open
function openCloset() {
  if (net) return;
  sfx('valinta', 0.3); hideAll(); $('closet').hidden = false; document.body.classList.add('closet');
  closet = newWorld([{ id: 'me', name: '', kind: 'me', col: 0, ...looks() }], 7);
  Object.assign(closet, { ph: 'over', winner: 'me' });
  Object.assign(closet.ps[0], { x: 0, z: 24, y: topAt(0, 24), yaw: Math.PI, chute: false });
  fillCloset();
}
function fillCloset() {
  const n = winsAll(), next = HATS.find(h => h.need > n), row = (list, on, k) => list.map((o, i) => { const shut = o.need > n; return `<button type="button" data-${k}="${i}"${i === on ? ' class="on"' : ''}${shut ? ' disabled' : ''}>${shut ? '🔒' : o.icon} ${o.name}${shut ? `<small>${koWins(o.need)}</small>` : ''}</button>`; }).join('');
  $('closetNote').textContent = '🏆 ' + koWins(n) + (next ? ' · seuraava hattu: ' + next.need : ' · kaikki hatut auki!');
  $('hats').innerHTML = row(HATS, hat, 'h'); $('dances').innerHTML = row(DANCES, dance, 'd');
}
const koWins = n => n === 1 ? '1 voitto' : n + ' voittoa';
$('closet').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || !closet) return;
  if (b.id === 'closetDone') { sfx('valinta', 0.3); if (window.AiPelitRooms && AiPelitRooms.inRoom) hideAll(); else showMenu(); return; }
  if (b.dataset.h) save('hattu', hat = +b.dataset.h); else save('tanssi', dance = +b.dataset.d);
  Object.assign(closet.ps[0], looks()); sfx('valinta', 0.3); fillCloset();
});
// The one the camera shows dancing: me if I do, else the winner, else another of the team.
function starOf(w) {
  if (w === world && result && result.early) return null;   // I was out before anyone won: the list comes as always
  const on = w.ps.filter(k => dances(w, k)); return on.find(k => k === me) || on.find(k => k.id === w.winner) || on[0] || null;
}
const winText = r => r.wt >= 0 ? (r.won ? 'Joukkueesi voitti!' : TEAMS[r.wt].name + ' voittivat') : r.won ? 'Voitit!' : (r.winnerName || 'Joku') + ' voitti';
function cheer() { if (!result.cheered) { result.cheered = true; sfx(result.won ? 'voitto' : 'tappio', 0.3); } }

function showEnd() {
  const r = result;
  mode = 'end'; hideAll(); letGo(); $('end').hidden = false;
  $('endTitle').textContent = r.won || r.net || r.m ? winText(r) : 'Sijoitus ' + r.place + '.';
  $('endHat').textContent = newHat ? '🎩 Uusi hattu: ' + HATS[newHat].name + '!' : ''; newHat = 0;
  $('endNote').textContent = [MODES[r.m].back && MODES[r.m].teams ? TEAMS[0].name + ' ' + r.pt[0] + ' – ' + r.pt[1] + ' ' + TEAMS[1].name : '', (r.net || r.m) && !r.won && r.place && !(r.wt >= 0) ? 'Olit ' + r.place + '.' : '', koText(r.ko || 0) + (r.rec ? ' – uusi ennätys!' : ''), r.helped ? 'Tietokone pelasi välillä puolestasi' : ''].filter(Boolean).join(' · ');
  $('again').textContent = r.net ? 'Takaisin huoneeseen' : 'Pelaa';
  $('toMenu').hidden = r.net;
  $('endList').innerHTML = r.rows.map(o => `<li${o.me ? ' class="me"' : ''}><span><i style="background:${COLORS[o.col % COLORS.length]}"></i>${o.place && !(r.wt >= 0) ? o.place + '. ' : ''}${esc(o.name)}${o.cpu || o.helped ? ' 🤖' : ''}</span><b>${o.place === 1 ? '🏆 ' : ''}${o.place ? '' : 'jäi peliin · '}${r.m === CROWN ? '👑 ' + o.ct + ' s · ' : r.m === FLAG && o.ct ? '🚩 ' + o.ct + ' · ' : ''}🎯 ${o.ko}</b></li>`).join('');
  cheer();
}
$('go').addEventListener('click', () => { sfx('valinta', 0.3); soloRound(); });
$('again').addEventListener('click', () => {
  sfx('valinta', 0.3);
  if (result && result.net) {
    if (!aloneInRoom()) return backRoom();
    // The room page navigates back to the standalone game on leave.
    if (RM.inFrame) {
      try { sessionStorage.setItem('ai-pelit:myrskysaari:solo', String(Date.now())); } catch (_) {}
      return RM.leave();
    }
    RM.leave();
  }
  netRules = rules;
  if (!RM || !RM.shareNext || !RM.shareNext()) soloRound();
});
function aloneInRoom() {
  return RM && RM.isHost && RM.connected && !RM.members.some(p => p.on && p.id !== RM.me);
}
$('friends').addEventListener('click', () => { sfx('valinta', 0.3); if (window.AiPelitRooms) AiPelitRooms.open(); });
$('toCloset').addEventListener('click', openCloset);
$('toMenu').addEventListener('click', () => { sfx('valinta', 0.3); if (RM && RM.detachSolo) RM.detachSolo(); showMenu(); });

// ---- The 2D layer ----
function text(t, x, y, size, col, align) {
  cx.font = '800 ' + size + 'px system-ui,sans-serif'; cx.textAlign = align || 'center'; cx.textBaseline = 'middle';
  cx.fillStyle = 'rgba(20,10,50,.7)'; cx.fillText(t, x + 1.5, y + 1.5);
  cx.fillStyle = col || '#fff'; cx.fillText(t, x, y);
}
const pill = (x, y, w, h, fill, r) => { cx.beginPath(); cx.roundRect(x, y, w, h, r === undefined ? h / 2 : r); cx.fillStyle = fill; cx.fill(); };
const disc = (x, y, r, fill) => { cx.beginPath(); cx.arc(x, y, r, 0, TAU); if (fill) { cx.fillStyle = fill; cx.fill(); } else cx.stroke(); };
// Whom the camera follows: me; when I am out, first my own beam, then the one who got me or another.
function viewed(w) {
  if (me && (!me.out || MODES[w.m].back || w.rt - me.outRt < 1.8 || w.ph === 'over')) return me;
  const pals = me ? alive(w).filter(k => mates(k, me)) : [];   // my own team first, a friend before the computer
  return pals.find(k => k.kind !== 'cpu') || pals[0] || (me && w.ps.find(k => k.id === me.by && !k.out)) || w.ps.find(k => !k.out && k.kind !== 'cpu') || alive(w)[0] || me || w.ps[0];
}
// The rectangle from above, one's own base always at the bottom.
function drawField(w, k) {
  const s = LAND ? 1.1 : 1.3, x = W - SAFE_R - FX * s - 12, y = SAFE_T + FZ * s + 12, u = k && k.tm === 1 ? -s : s;
  const box = (px, pz, w, d) => cx.fillRect(x + px * u - w * s / 2, y + pz * u - d * s / 2, w * s, d * s), X = v => x + v * u, Y = v => y + v * u;
  pill(x - FX * s - 2, y - FZ * s - 2, 2 * FX * s + 4, 2 * FZ * s + 4, '#fff', 6);
  cx.fillStyle = '#5fae40'; box(0, 0, 2 * FX, 2 * FZ);
  BASES.forEach((b, t) => { cx.globalAlpha = 0.55; cx.fillStyle = COLORS[TEAMS[t].col]; box(0, Math.sign(b.z) * (FZ - 5), 2 * FX, 10); cx.globalAlpha = 1; });
  cx.fillStyle = 'rgba(40,40,60,.55)'; for (const b of MAP) if (b.kind !== 'tree') box(b.x, b.z, Math.max(1.2, b.w), Math.max(1.2, b.d));
  for (const o of w.items) if (itemOn(w, o)) disc(X(o.x), Y(o.z), 2.2, WPN[o.g].col);
  for (const o of w.ps) if (k && o !== k && !o.out && mates(o, k)) { disc(X(o.dx), Y(o.dz), 3.4, '#fff'); disc(X(o.dx), Y(o.dz), 2.5, COLORS[o.col]); }
  if (k) {
    const f = fwd(k.dyaw, 0).map(v => v * Math.sign(u)), px = X(k.dx), py = Y(k.dz);
    cx.fillStyle = '#ffe14a'; cx.strokeStyle = '#40206a'; cx.lineWidth = 1;
    cx.beginPath(); cx.moveTo(px + f[0] * 7, py + f[2] * 7); cx.lineTo(px - f[2] * 4 - f[0] * 4, py + f[0] * 4 - f[2] * 4); cx.lineTo(px + f[2] * 4 - f[0] * 4, py - f[0] * 4 - f[2] * 4); cx.closePath(); cx.fill(); cx.stroke();
  }
  w.flags.forEach((f, t) => { const q = flagAt(w, t); flagSign(X(q.x), Y(q.z), t, 1); });
}
// A small flag in its team's colour, its foot at x, y.
function flagSign(x, y, t, size) {
  cx.lineWidth = 3.5 * size; cx.strokeStyle = '#fff'; cx.fillStyle = COLORS[TEAMS[t].col]; cx.lineJoin = 'round';
  cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x, y - 12 * size); cx.lineTo(x + 9 * size, y - 8.5 * size); cx.lineTo(x, y - 5 * size); cx.stroke(); cx.fill();
}
// Where the flags are: over them, or at the edge of the picture on the side to turn to.
function drawFlagSigns(w, k) {
  w.flags.forEach((f, t) => {
    const q = flagAt(w, t);
    if (q.k === k || !G3D.eye) return;
    const dx = q.x - k.dx, dz = q.z - k.dz, m = Math.round(Math.hypot(dx, dz)), p = G3D.project(q.x, q.y + 3.2, q.z), turn = wrap(Math.atan2(-dx, -dz) - k.dyaw);
    const y = p ? clamp(p[1], SAFE_T + 130, H * 0.8) : H * (t === k.tm ? 0.46 : 0.4), x = p ? clamp(p[0], SAFE_L + 34, W - SAFE_R - 34) : turn > 0 ? SAFE_L + 34 : W - SAFE_R - 34;
    flagSign(x - 3, y, t, 1.5); text((p ? '' : turn > 0 ? '‹ ' : '') + m + ' m' + (p || turn > 0 ? '' : ' ›'), x, y + 10, 12);
  });
}
// What to do now, in one line.
function flagGoal(w) {
  const own = w.flags[me.tm], their = w.flags[1 - me.tm];
  if (carries(w, me)) return own.home ? 'Vie lippu omaan päätyyn!' : 'Odota: oma lippu on saatava takaisin!';
  return !own.home ? own.by ? 'Pysäytä lipunryöstäjä!' : 'Kosketa omaa lippua, niin se palaa!' : their.by ? 'Suojaa lipun kantajaa!' : 'Hae vastustajien lippu!';
}
function drawMap(w, st, k) {
  if (w.flags) return drawField(w, k);
  const R = LAND ? 34 : 37, x = W - SAFE_R - R - 10, y = SAFE_T + R + 10, s = R / (ISLE_R + 2);
  cx.save(); cx.beginPath(); cx.arc(x, y, R, 0, TAU); cx.clip();
  disc(x, y, R, '#7a3fc4'); cx.beginPath(); cx.arc(x + st.x * s, y + st.z * s, Math.max(0, st.r) * s, 0, TAU); cx.clip();
  disc(x, y, R, '#2f86c9'); disc(x, y, ISLE_R * s, '#6cbf5b');
  for (const h of HILLS) for (const q of [0.8, 0.55, 0.3]) disc(x + h.x * s, y + h.z * s, (h.top + (h.foot - h.top) * q) * s, 'rgba(255,240,170,.24)');
  cx.fillStyle = 'rgba(40,40,60,.55)';
  for (const b of MAP) if (b.kind !== 'tree') cx.fillRect(x + (b.x - b.w / 2) * s, y + (b.z - b.d / 2) * s, Math.max(1.5, b.w * s), Math.max(1.5, b.d * s));
  for (const p of PADS) disc(x + p[0] * s, y + p[1] * s, 1.7, '#fff');
  for (const o of w.items) if (itemOn(w, o)) { disc(x + o.x * s, y + o.z * s, 3.2, '#40206a'); disc(x + o.x * s, y + o.z * s, 2.3, WPN[o.g].col); }
  for (const o of w.ps) if (k && o !== k && !o.out && mates(o, k)) { disc(x + o.dx * s, y + o.dz * s, 3.6, '#fff'); disc(x + o.dx * s, y + o.dz * s, 2.6, COLORS[o.col]); }
  if (w.crown) { const q = crownAt(w); disc(x + q.x * s, y + q.z * s, 5, '#40206a'); disc(x + q.x * s, y + q.z * s, 3.8, '#ffc21f'); }
  cx.restore();
  cx.strokeStyle = '#fff'; cx.lineWidth = 1.5; disc(x + st.next.x * s, y + st.next.z * s, Math.max(1, st.next.r * s));
  cx.lineWidth = 2; disc(x, y, R);
  if (!k) return;
  const px = x + k.dx * s, py = y + k.dz * s, f = fwd(k.dyaw, 0);
  cx.fillStyle = '#ffe14a'; cx.strokeStyle = '#40206a'; cx.lineWidth = 1;
  cx.beginPath(); cx.moveTo(px + f[0] * 7, py + f[2] * 7); cx.lineTo(px - f[2] * 4 - f[0] * 4, py + f[0] * 4 - f[2] * 4); cx.lineTo(px + f[2] * 4 - f[0] * 4, py - f[0] * 4 - f[2] * 4); cx.closePath(); cx.fill(); cx.stroke();
}
// Where the crown is drawn: on its holder's head, or where it lies.
function crownAt(w) { const k = w.crown.by ? byId(w, w.crown.by) : null; return k ? { x: k.dx, y: k.dy + 1.95, z: k.dz, k } : { x: w.crown.x, y: w.crown.y + 0.7, z: w.crown.z, k: null }; }
// The two pills on top: who are left and my knockouts, the two teams, or the crown's seconds.
function drawScore(w, x, y) {
  const M = MODES[w.m];
  if (M.teams) {
    [0, 1].forEach(t => { const px = x - 62 + t * 66; pill(px, y, 58, 28, COLORS[TEAMS[t].col]); if (me && me.tm === t) { cx.strokeStyle = '#fff'; cx.lineWidth = 2.5; cx.stroke(); } text(String(M.back ? points(w, t) : alive(w).filter(k => k.tm === t).length), px + 29, y + 14.5, 18); });
    return;
  }
  if (w.crown) {
    const top = Math.max(0, ...w.ps.filter(k => k !== me).map(k => k.ct)), of = '/' + HOLD_T;
    pill(x - 80, y, 80, 28, 'rgba(30,16,66,.55)'); pill(x + 4, y, 76, 28, 'rgba(30,16,66,.55)');
    text('👑', x - 66, y + 14.5, 14); text(Math.floor(me ? me.ct : 0) + of, x - 29, y + 14.5, 16, '#ffe14a'); text('muut', x + 20, y + 14.5, 11); text(Math.floor(top) + of, x + 56, y + 14.5, 14);
    return;
  }
  pill(x - 62, y, 58, 28, 'rgba(30,16,66,.55)'); pill(x + 4, y, 58, 28, 'rgba(30,16,66,.55)');
  cx.fillStyle = '#fff'; disc(x - 46, y + 9, 4, '#fff'); cx.beginPath(); cx.roundRect(x - 52, y + 14, 12, 9, [6, 6, 2, 2]); cx.fill();
  text(String(alive(w).length), x - 21, y + 14.5, 17); text('🎯', x + 20, y + 14.5, 14); text(String(me ? me.ko : 0), x + 44, y + 14.5, 17);
}
const mmss = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
// Which way (x, z) is from k on the screen: up is straight ahead.
const wayTo = (k, x, z) => -Math.PI / 2 - wrap(Math.atan2(k.dx - x, k.dz - z) - k.dyaw);
// In the storm: an arrow the shortest way to the white circle, and how far it is.
function drawWayOut(st, k, x, y) {
  const far = Math.hypot(k.dx - st.next.x, k.dz - st.next.z) - st.next.r;
  if (st.r <= 0 || far <= 0) return;   // the storm is everywhere: no way out
  cx.save(); cx.translate(x, y); cx.rotate(wayTo(k, st.next.x, st.next.z));
  cx.lineJoin = 'round'; cx.lineWidth = 5; cx.strokeStyle = 'rgba(40,16,90,.8)'; cx.fillStyle = '#fff';
  cx.beginPath(); cx.moveTo(22, 0); cx.lineTo(2, -17); cx.lineTo(2, -7); cx.lineTo(-20, -7); cx.lineTo(-20, 7); cx.lineTo(2, 7); cx.lineTo(2, 17); cx.closePath(); cx.stroke(); cx.fill(); cx.restore();
  text(Math.ceil(far) + ' m', x + 46, y, 14);
}
// Round the sight: an arc on the side each hit came from, fading out.
function drawShots(x, y) {
  cx.lineCap = 'round';
  for (const s of shots) {
    const a = wayTo(me, s.x, s.z);
    cx.globalAlpha = Math.min(1, s.t / 0.5);
    for (const [col, lw] of [['rgba(60,0,20,.6)', 11], ['#ff4d6d', 7]]) { cx.strokeStyle = col; cx.lineWidth = lw; cx.beginPath(); cx.arc(x, y, 52, a - 0.42, a + 0.42); cx.stroke(); }
  }
  cx.globalAlpha = 1; cx.lineCap = 'butt';
}
function drawHUD(w) {
  const k = viewed(w), st = stormAt(w, w.rt), midX = W / 2, midY = H / 2, topX = LAND ? SAFE_L + 150 : midX - 12;
  if (k && w.ph === 'play' && !k.out && Math.hypot(k.dx - st.x, k.dz - st.z) > st.r) {
    cx.fillStyle = 'rgba(130,50,210,.28)'; cx.fillRect(0, 0, W, H);
    text('Olet myrskyssä!', midX, midY - 96, 22, '#ffd8ff'); text('Juokse valkoiseen ympyrään', midX, midY - 72, 15);
    drawWayOut(st, k, midX, midY - 132);
  }
  if (hurtT > 0) { cx.strokeStyle = 'rgba(255,60,90,' + hurtT * 2 + ')'; cx.lineWidth = 16; cx.strokeRect(0, 0, W, H); }
  drawMap(w, st, k);
  drawScore(w, topX, SAFE_T + 8);
  if (w.ph === 'play') { pill(topX - 80, SAFE_T + 41, 160, 22, st.closing ? 'rgba(150,50,230,.75)' : 'rgba(30,16,66,.4)'); text(st.still ? (w.rt < endOf(w)[0] ? 'Aikaa ' + mmss(Math.ceil(endOf(w)[0] - w.rt)) : w.flags ? 'Seuraava lippu voittaa!' : 'Seuraava pudotus voittaa!') : st.left <= 0 ? 'Myrsky on kaikkialla!' : (st.closing ? 'Myrsky lähestyy ' : 'Myrsky ') + Math.ceil(st.left) + ' s', topX, SAFE_T + 52.5, 13, '#fff'); }
  w.feed.filter(f => w.rt - f.rt < 4).slice(-3).forEach((f, i) => text(f.by ? f.by + ' 🎯 ' + f.who : '🌀 ' + f.who, SAFE_L + 12, SAFE_T + 80 + i * 18, 13, '#fff', 'left'));
  if (w.ph === 'count') { text(String(Math.max(1, Math.ceil(-w.rt))), midX, H * 0.3, 72); text(MODES[w.m].goal, midX, H * 0.3 + 52, 17, '#ffe14a'); }
  else if (me && me.chute) { text('Valitse laskupaikka!', midX, H * 0.3, 24, '#ffe14a'); text('Ohjaa vasemmalla peukalolla', midX, H * 0.3 + 28, 15); }
  // Teammates by name, however far or hidden.
  for (const o of w.ps) {
    if (o === k || o.out || !k || !mates(o, k) || !G3D.eye) continue;
    const p = G3D.project(o.dx, o.dy + 2.1, o.dz);
    if (p) { text('▼', p[0], p[1], 11, COLORS[o.col]); text(o.name, p[0], p[1] - 13, 12); }
  }
  if (w.flags && w.ph === 'play' && k) {
    drawFlagSigns(w, k);
    if (newsT > 0) text(news, midX, Math.max(H * 0.24, SAFE_T + (LAND ? 104 : 142)), 22, '#ffe14a');
    if (me && !me.out) { text(flagGoal(w), midX, SAFE_T + (LAND ? 78 : 112), 14, carries(w, me) ? '#ffe14a' : '#fff'); if (safe(w, me)) text('Suojassa hetken', midX, midY + 34, 13); }
  }
  if (w.crown && w.ph === 'play') {
    const q = crownAt(w), p = q.k !== k && G3D.eye && G3D.project(q.x, q.y + 0.9, q.z);
    if (p) text('👑', p[0], p[1], 20);
    if (me && !me.out && !me.chute && w.crown.by === me.id) text('Kruunu on sinulla, pidä se!', midX, H * 0.2, 17, '#ffe14a');
  }
  if (net) for (const o of w.ps) {
    if (o === k || o.out || mates(o, k) || !G3D.eye || Math.hypot(o.dx - k.dx, o.dz - k.dz) > RANGE || !openSpot(G3D.eye, o)) continue;
    const p = G3D.project(o.dx, o.dy + 2.1, o.dz);
    if (p) text(o.name, p[0], p[1], 12);
  }
  if (net && window.AiPelitRooms && AiPelitRooms.paused) text('Odotetaan kaveria…', midX, midY + 80, 18);
  if (!me) return;
  if (me.out) {
    if (MODES[w.m].back) { text('Takaisin ' + Math.max(1, Math.ceil(BACK_T - w.rt + me.outRt)) + '…', midX, H * 0.3, 26, '#ffe14a'); return; }
    if (me.tm >= 0) text('Putosit! Joukkueesi jatkaa.', midX, H * 0.3, 22, '#ffe14a');
    else if (world.winner !== me.id) text('Pääsit pois! Sijoitus ' + me.place + '.', midX, H * 0.3, 22, '#ffe14a');
    if (k !== me) text('Katsot: ' + k.name, midX, H * 0.3 + 28, 15);
    return;
  }
  // The sight: what it is on decides the shooting, so it changes colour.
  if (!me.chute) {
  cx.strokeStyle = sight ? '#ff4d6d' : 'rgba(255,255,255,.9)'; cx.lineWidth = 2.5; disc(midX, midY, 9);
  disc(midX, midY, 1.8, cx.strokeStyle);
  }
  if (me.reload > 0) { cx.strokeStyle = '#ffe14a'; cx.lineWidth = 4; cx.beginPath(); cx.arc(midX, midY, 17, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - me.reload / RELOAD)); cx.stroke(); text('Ladataan', midX, midY + 32, 12, '#ffe14a'); }
  drawShots(midX, midY);
  if (hitT > 0) { cx.strokeStyle = '#fff'; cx.lineWidth = 3; for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { cx.beginPath(); cx.moveTo(midX + a * 12, midY + b * 12); cx.lineTo(midX + a * 19, midY + b * 19); cx.stroke(); } }
  // Health and balls left, in the middle of the bottom.
  const bw = LAND ? 180 : 150, bx = midX - bw / 2, by = H - SAFE_B - 32, full = clamp(me.hp / HP, 0, 1);
  pill(bx - 4, by - 4, bw + 8, 26, 'rgba(30,16,66,.65)', 10);
  cx.save(); cx.beginPath(); cx.roundRect(bx, by, bw, 18, 7); cx.clip();
  cx.fillStyle = me.hp > 50 ? '#3ecf62' : me.hp > 25 ? '#ffa726' : '#ff4d6d'; cx.fillRect(bx, by, bw * full, 18);
  cx.fillStyle = 'rgba(255,255,255,.28)'; cx.fillRect(bx, by, bw * full, 7); cx.restore();
  text('♥ ' + Math.ceil(me.hp), midX, by + 9.5, 13);
  if (gotT > 0) { text(me.wpn ? WPN[me.wpn].name + '!' : '', midX, H * 0.3, 32, WPN[me.wpn].col); }
  if (me.wpn) {
    const g = WPN[me.wpn];
    pill(bx, by - 18, bw, 9, 'rgba(30,16,66,.55)', 4); pill(bx, by - 18, bw * me.mag / g.mag, 9, g.col, 4);
    text(g.name + ' ' + me.mag, midX, by - 30, 14, g.col);
  } else for (let i = 0; i < MAG; i++) { const s = bw / MAG; pill(bx + i * s + 1.5, by - 18, s - 3, 9, i < me.mag ? me.mag < 4 ? '#ffb02e' : COLORS[me.col % COLORS.length] : 'rgba(30,16,66,.45)', 3); }
  const b = jumpBtn(), on = jumpPtr !== null, g = cx.createLinearGradient(0, b.y - b.r, 0, b.y + b.r);
  g.addColorStop(0, on ? '#ffe98a' : 'rgba(168,112,240,.9)'); g.addColorStop(1, on ? '#ffc21f' : 'rgba(98,48,180,.9)');
  disc(b.x, b.y + 4, b.r, 'rgba(40,16,90,.45)'); disc(b.x, b.y, b.r, g); cx.strokeStyle = 'rgba(255,255,255,.85)'; cx.lineWidth = 3; disc(b.x, b.y, b.r);
  cx.lineWidth = 6; cx.lineCap = cx.lineJoin = 'round'; cx.strokeStyle = '#fff'; cx.beginPath(); cx.moveTo(b.x - 13, b.y - 6); cx.lineTo(b.x, b.y - 19); cx.lineTo(b.x + 13, b.y - 6); cx.stroke(); cx.lineCap = 'butt';
  text(me.chute ? 'Syöksy' : 'Hyppy', b.x, b.y + 13, 14);
  if (stick) { const [ix, iy] = stickInput(); cx.strokeStyle = 'rgba(255,255,255,.45)'; disc(stick.x0, stick.y0, STICK); disc(stick.x0 + ix * STICK, stick.y0 + iy * STICK, 20, me.sprint && !me.tired ? '#ffe14a' : 'rgba(255,255,255,.55)'); if (!me.chute) breathRing(); }
  else if (tutorial && w.rt < landed + HINT_T) { text(me.chute ? 'Ohjaa' : 'Juokse', W * 0.2, H * 0.72, 17); text('vedä täältä', W * 0.2, H * 0.72 + 20, 13); }
  if (tutorial && !me.chute && w.rt < landed + HINT_T) { text('Katso', W * 0.74, H * 0.62, 17); text('vedä täältä', W * 0.74, H * 0.62 + 20, 13); text('Ase ampuu itse, kun tähtäin on vastustajassa', midX, LAND ? H * 0.77 : midY + 56, 13, '#ffe14a'); }
}
// Round the stick: two arrows ahead where to push for a sprint, and the breath left.
function breathRing() {
  const x = stick.x0, y = stick.y0, R = STICK * 1.4, col = me.tired ? '#ff7a6b' : '#ffe14a';
  cx.lineCap = cx.lineJoin = 'round'; cx.lineWidth = 4; cx.strokeStyle = me.tired ? 'rgba(255,255,255,.3)' : col;
  for (const d of [12, 22]) { cx.beginPath(); cx.moveTo(x - 11, y - R - d + 8); cx.lineTo(x, y - R - d); cx.lineTo(x + 11, y - R - d + 8); cx.stroke(); }
  if (me.breath < 1) {
    cx.lineWidth = 6; cx.strokeStyle = 'rgba(30,16,66,.5)'; cx.beginPath(); cx.arc(x, y, R, 0, TAU); cx.stroke();
    cx.strokeStyle = col; cx.beginPath(); cx.arc(x, y, R, -Math.PI / 2, -Math.PI / 2 + TAU * me.breath); cx.stroke();
  }
  cx.lineCap = 'butt';
  if (!sprinted) text('Työnnä pitkälle: pinko!', Math.max(x, 100), y + R + 22 < H - 60 ? y + R + 22 : y - R - 40, 15, '#ffe14a');   // below, or above when the stick is low
}
// Where each player is drawn: its own spot, or for another phone's player the smoothed one.
function placeAll(w) {
  for (const k of w.ps) {
    const s = net ? drawnSpot(k) : null, on = !s && w.ph === 'play' && !k.out ? acc : 0;
    k.dx = s ? s.x : k.x + k.vx * on; k.dy = s ? s.y : k.y; k.dz = s ? s.z : k.z + k.vz * on; k.dyaw = s ? s.f : k.yaw; k.dpitch = k.pitch;
  }
}
const menuW = newWorld(addCpus([]), 7);
function draw(clock) {
  cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx.clearRect(0, 0, W, H);
  const w = closet || world || menuW, star = starOf(w);
  placeAll(w);
  G3D.draw(w, world && !closet ? viewed(w) : null, clock, star, closet ? LAND ? [0.22, 0] : [0, 0.16] : null);
  if (G3D.failed) { cx.fillStyle = '#2b1650'; cx.fillRect(0, 0, W, H); text('Puhelimesi ei osaa piirtää 3D-kuvaa', W / 2, H * 0.2, 17, '#ffe14a'); }
  if (mode === 'netwait') text('Odotetaan muita…', W / 2, H * 0.4, 20);
  if (!world || (mode !== 'play' && mode !== 'netplay')) return;
  if (!star) drawHUD(world); else if (result) { cheer(); text(winText(result), W / 2, SAFE_T + H * 0.14, 34, '#ffe14a'); }
}
let last = 0, clock = 0;
let nextView = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = last ? clamp((now - last) / 1000, 0, 0.1) : 1 / 60; last = now;
  // The hints are for the first landing only, on this phone for good. A guest who is out does not drive.
  if (world && me && landed && (me.out || world.rt > landed + HINT_T)) learned();
  clock += dt; hurtT = Math.max(0, hurtT - dt); hitT = Math.max(0, hitT - dt); gotT = Math.max(0, gotT - dt); newsT = Math.max(0, newsT - dt); shots = shots.filter(q => (q.t -= dt) > 0);
  if (net) {
    netTick(dt);
    if (net.res && mode === 'netplay' && (endT += dt) > DANCE_T) showEnd();
  }
  else if (mode === 'play') {
    acc += dt;
    while (acc >= STEP) { acc -= STEP; soloStep(STEP); }
    if (result && (endT += dt) > (starOf(world) ? DANCE_T : 2.2)) showEnd();
  }
  if (mode === 'play' && !result && RM && RM.streaming && now >= nextView) {
    nextView = now + 1000 / 15;
    RM.send(hostState(RM.streaming));
  }
  if (mode === 'end') {
    $('again').disabled = !!(RM && RM.sharing);
    const friends = RM && RM.joined && RM.soloSession && RM.members.filter(p => p.on && p.id !== RM.me);
    const label = result.net && !aloneInRoom() ? 'Takaisin huoneeseen' : RM && RM.sharing ? 'Yhdistetään…'
      : friends && friends.length ? 'Pelaa yhdessä (' + (friends.length + 1) + ')' : 'Pelaa';
    if ($('again').textContent !== label) $('again').textContent = label;
  }
  const on = mode === 'play' || mode === 'netplay';
  soundsOf(on ? world : null);
  draw(clock);
  document.body.classList.toggle('playing', on || mode === 'netwait');
}
onResize();
if (window.AiPelitRooms && AiPelitRooms.inRoom) hideAll(); else showMenu();
try {
  const key = 'ai-pelit:myrskysaari:solo', replay = +sessionStorage.getItem(key);
  sessionStorage.removeItem(key);
  if (replay && Date.now() - replay < 15000 && RM && !RM.inFrame && !location.search) soloRound();
} catch (_) {}
requestAnimationFrame(frame);
