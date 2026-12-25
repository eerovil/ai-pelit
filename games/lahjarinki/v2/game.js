'use strict';
const R = AiPelitRooms, sound = AiPelitAanet, el = id => document.getElementById(id);
const toys = ['🧸','⚽','🚗','🥁','🦆','🚀'];
const names = ['Nalle','Pallo','Auto','Rumpu','Ankka','Raketti'];
const noises = ['pop','boing','lasku','puu','hyppy','suhahdus'];
sound.load([...noises,'kello','onnistui','virhe','voitto','valinta']);
const cue = (name, vol = .35) => sound.play(name,{vol});
const bestKey = 'ai-pelit:lahjarinki:paras';
let best = 0;
try { best = Number(localStorage.getItem(bestKey)) || 0; } catch {}

let game, view, round, online, over, pending, held;
let last, frozen, heartbeat, received, previousParcel;
const me = () => online ? R.me : 'solo';
const mine = () => game.players.find(p => p.id === me());
const exact = p => p.want.length === p.got.length && p.want.every((n,i) => n === p.got[i]);
const pictures = list => list.map(n => toys[n]).join(' ');

function home() {
  document.body.classList.remove('solo','preview');
  previousParcel = null;
  game = view = round = pending = held = null;
  online = over = false;
  el('menu').hidden = el('multi').hidden = false;
  el('play').hidden = true;
  el('intro').innerHTML = 'Huuda kaverin toiveet ääneen.<br>Pakkaa mitä kuulet!';
  el('solo').textContent = 'Pelaa yksin · Muistipeli';
  el('best').textContent = best ? 'Oma ennätys yksin: ' + best + ' / 10' : '';
}

function begin(s) {
  home();
  online = !!s && !giftFriends.viewing;
  if (!online) document.body.classList.add(s ? 'preview' : 'solo');
  round = s ? s.round : 'solo';
  over = !!s?.over;
  if (s && !s.host) {
    el('menu').hidden = true;
    return;
  }
  game = {players:(s?.players || [{id:'solo'}]).map(({id},i) => ({id,num:i+1})),
          house:0, score:0, total:0, rev:0};
  last = performance.now();
  frozen = false;
  nextHouse();
  publish();
}

function nextHouse() {
  const size = Math.min(3,1 + Math.floor(game.house / 3));
  game.house++;
  const active = game.players.filter(p => !p.away);
  for (const p of game.players) {
    p.out = !!p.away;
    p.assigned = !p.out;
    p.got = [];
    p.want = Array.from({length:size}, () => Math.floor(Math.random()*6));
    p.caller = active[(active.indexOf(p)+active.length-1)%active.length];
  }
  game.count = active.length;
  game.phase = online ? 'pack' : 'look';
  game.ms = online ? 15000 : 2800;
}

function closeHouse() {
  game.hits = game.players.filter(p => p.assigned && exact(p)).length;
  game.score += game.hits;
  game.total += game.count;
  game.phase = 'show';
  game.ms = 2600;
}

function checkFull() {
  if (game.phase === 'pack' && game.players.every(p => p.out || p.got.length === p.want.length))
    closeHouse();
}

function snapshot(p) {
  const target = game.players.find(q => !q.out && q.caller === p);
  const {house,score,total,phase,ms,rev,hits,count} = game;
  return {t:'parcel',round,house,score,total,phase,ms,rev,hits,count,num:p.num,
    out:p.out, got:p.got, size:p.want.length, correct:phase === 'show' && exact(p),
    own:phase === 'show' || phase === 'look' || (online && (p.caller.out || p.caller === p)) ? p.want : null,
    recipient:online && target !== p ? target?.num : null,
    clue:online && target !== p ? target?.want : null};
}

function publish() {
  heartbeat = 0;
  game.rev++;
  if (online) for (const p of game.players)
    if (p !== mine() && !p.away) R.send(snapshot(p),p.id);
  display(snapshot(mine()));
  if (!online && game.rev > 1) giftFriends.flush();
}

function finish() {
  const result = {t:'result',round,score:game.score,total:game.total};
  if (online) {
    R.deliver(result);
    R.endRound();
  }
  resultScreen(result);
}

function resultScreen(m) {
  if (view?.phase === 'done') return;
  pending = held = null;
  view = {phase:'done'};
  const text = '🎁 Perillä ' + m.score + ' / ' + m.total;
  if (over) return R.backToRoom(text);
  cue(m.score === m.total ? 'voitto' : 'kello');
  el('menu').hidden = false;
  el('play').hidden = true;
  el('intro').textContent = text + (m.score === m.total ? ' · Täydellinen joulu!' : '');
  el('multi').hidden = true;
  el('solo').textContent = online ? 'Takaisin huoneeseen' : 'Pelaa uudestaan';
  if (!online && m.score > best) {
    best = m.score;
    try { localStorage.setItem(bestKey,String(best)); } catch {}
    el('best').textContent = 'Uusi ennätys!';
  }
  if (!online) giftFriends.finish(text);
}

// Only the host advances time. A suspended tab cannot spend an entire house.
function advance(now, input=false) {
  const dt = Math.min(250,Math.max(0,now-last));
  last = now;
  const paused = online && R.paused;
  if (paused || frozen) {
    frozen = paused;
    if (!paused) publish();
    return;
  }
  game.ms -= dt;
  heartbeat += dt;
  if (game.ms < 0 || (!input && game.ms === 0)) {
    const extra = -game.ms;
    if (game.phase === 'look') {
      game.phase = 'pack';
      game.ms = 15000;
    } else if (game.phase === 'pack') closeHouse();
    else if (game.house === 10) return finish();
    else nextHouse();
    game.ms -= extra;
    publish();
  } else if (heartbeat >= 500) publish();
  else bar(game.ms);
}

function accept(m,id) {
  if (!game || view?.phase === 'done' || m.round !== round) return;
  const p = game.players.find(q => q.id === id);
  if (!p || p.away) return;
  advance(performance.now(),true);
  if (view.phase === 'done') return;
  if ((!online || !R.paused) && game.phase === 'pack' && !p.out &&
      m.house === game.house && m.slot === p.got.length && m.slot < p.want.length &&
      Number.isInteger(m.toy) && m.toy >= 0 && m.toy < toys.length) {
    p.got.push(m.toy);
    checkFull();
    publish();
  } else if (online && id !== me()) R.send(snapshot(p),id);
}

function bar(ms) {
  el('bar').style.transform = 'scaleX('+ms/(view.phase==='look'?2800:view.phase==='show'?2600:15000)+')';
}

function display(v, previous = view) {
  const changed = previous?.house !== v.house || previous.phase !== v.phase;
  if (changed) {
    held = null;
    if (v.phase === 'show') cue(v.correct ? 'onnistui' : 'virhe',.29);
    else cue(v.phase === 'look' ? 'valinta' : 'kello');
  }
  if (changed || v.out || v.got.length !== pending?.slot) pending = null;
  view = v;
  el('menu').hidden = true;
  el('play').hidden = false;
  el('house').textContent = '🏠 '+v.house+' / 10　 🎁 '+v.score+' / '+v.total;
  bar(v.ms);
  const show = v.phase === 'show', look = v.phase === 'look';
  el('tell').textContent = v.out ? 'Hetkinen…' : show ? 'Sinun toiveesi' :
    look ? 'Muista järjestys!' : v.recipient ? '📣 Huuda tontulle '+v.recipient : online ? (v.own ? 'Pakkaa nämä' : '👂 Kuuntele omat lelusi') : 'Mitä kuvissa oli?';
  el('order').textContent = v.out ? '⏳' : pictures(show ? v.own : v.clue || v.own || []) || '❓';
  el('who').textContent = online ? 'Olet tonttu '+v.num : 'Oma paketti';
  el('bag').textContent = pictures(v.got)+'○'.repeat(v.size-v.got.length);
  const full = v.got.length === v.size;
  el('status').textContent = v.out ? 'Mukana seuraavassa talossa' : show ?
    (v.correct ? '✅ ' : '❌ ')+(v.hits===v.count ? 'Kaikki perillä!' : 'Perillä '+v.hits+' / '+v.count) :
    look ? 'Katso ensin kuvat' : full ? '🎁 Pakattu!' : online ? 'Pakkaa mitä kuulet!' : 'Pakkaa järjestyksessä';
  if (v.recipient && v.own && !show) el('status').textContent = 'Pakkaa '+pictures(v.own);
  for (const b of el('toys').children) b.disabled = show || look || full || v.out;
}

toys.forEach((toy,i) => {
  const b = document.createElement('button');
  b.innerHTML = '<span>'+toy+'</span>'+names[i];
  b.onpointerdown = () => {
    held = !R.watching && !pending && !R.paused && view?.phase === 'pack' ?
      {t:'pick',round,house:view.house,slot:view.got.length,toy:i} : null;
  };
  b.onclick = () => {
    const m = held;
    held = null;
    if (!m || m.toy !== i || pending || R.paused) return;
    cue(noises[i],.42);
    if (game) accept(m,me());
    else {
      R.send(m);
      pending = {...m,at:performance.now()};
      el('status').textContent = toy+' …';
    }
  };
  el('toys').append(b);
});

// The room carries only the host's filtered view, never the player graph.
function validParcel(v) {
  const {house, phase, score, total, ms, got, own, size} = v;
  if (!Number.isInteger(score) || score < 0 || score > total) return false;
  if (phase === 'done') return total === 10;
  const phases = ['look','pack','show'];
  const index = phases.indexOf(phase);
  const list = a => Array.isArray(a) && a.every(i => Number.isInteger(i) && i >= 0 && i < toys.length);
  if (!Number.isInteger(house) || house < 1 || house > 10 || index < 0 ||
      total !== house - (phase === 'show' ? 0 : 1) ||
      !Number.isFinite(ms) || ms < 0 || ms > [2800,15000,2600][index] ||
      size !== Math.min(3, Math.ceil(house/3)) || !list(got) || got.length > size ||
      v.clue !== null || v.recipient !== null || v.out !== false || v.count !== 1 ||
      (phase === 'pack' ? own !== null || got.length === size : !list(own) || own.length !== size) ||
      (phase === 'look' && got.length) ||
      (phase === 'show' && (v.correct !== exact({want:own,got}) || v.hits !== Number(v.correct)))) return false;
  const old = previousParcel;
  if (!old) return true;
  if (house !== old.house) return house > old.house;
  return index >= phases.indexOf(old.phase) && old.got.every((toy,i) => got[i] === toy) &&
    (phase !== old.phase || ms <= old.ms);
}

const giftFriends = installTurnFriends({
  buttons:['solo','multi'],
  playing:() => !!view && view.phase !== 'done',
  release:() => { held = null; },
  capture:() => view.phase === 'done' ? {phase:'done',score:game.score,total:game.total} : snapshot(mine()),
  valid:validParcel,
  draw(v) {
    if (view?.house === v.house) {
      for (const toy of v.got.slice(view.got.length)) cue(noises[toy],.42);
    }
    received = performance.now();
    // A gap hides the view but does not restart the phase or its cue.
    display(v, previousParcel);
    previousParcel = v;
  }
});

function clearPreview() {
  if (!giftFriends.viewing) return;
  el('play').hidden = true;
  el('order').textContent = '';
  view = null;
}
document.addEventListener('visibilitychange', clearPreview);

// Never advance a house on the viewer. Coast briefly across delivery gaps.
function watchClock(now) {
  const age = now - received;
  if (R.paused || age > 1000) return clearPreview();
  bar(Math.max(0, view.ms - Math.min(200, age)));
  if (view.phase === 'look' && age >= view.ms) el('order').textContent = '❓';
}

R.on('start',begin);
R.on('message',(m,id) => {
  // Only the helper's accepted final picture puts a result in the room.
  if (giftFriends.viewing && !over && id === R.hostId && m.round === round &&
      m.t === 'pic' && m.result && el('aipr-extra')?.textContent === m.result) {
    over = true;
    cue(m.picture.score === 10 ? 'voitto' : 'kello');
  }
  if (!online || m.round !== round) return;
  if (game) {
    if (m.t === 'pick') accept(m,id);
  } else if (m.t === 'result') resultScreen(m);
  else if (m.t === 'parcel' && !over && view?.phase !== 'done' && m.rev > (view?.rev ?? -1)) display(m);
});
R.on('hello',id => {
  if (!online) return;
  const p = game?.players.find(q => q.id === id);
  if (!p) return;
  if (view.phase === 'done') R.send({t:'result',round,score:game.score,total:game.total},id);
  else R.send(snapshot(p),id);
});
R.on('continue',ids => {
  if (!game || view.phase === 'done') return;
  for (const p of game.players) if (ids.includes(p.id)) {
    p.away = true;
    if (game.phase === 'pack') p.out = true;
  }
  checkFull();
  publish();
});
R.on('back',id => {
  const p = game?.players.find(q => q.id === id);
  if (p) p.away = false;
});
for (const event of ['menu','leave','lobby']) R.on(event, () => {
  if (!R.soloSession) home();
});
el('multi').onclick = () => giftFriends.room();
el('solo').onclick = () => online ? R.backToRoom(el('intro').textContent) : giftFriends.start(begin);
function frame() {
  if (view && view.phase !== 'done') {
    if (R.paused) pending = held = null;
    if (giftFriends.viewing) watchClock(performance.now());
    else if (game) advance(performance.now());
    else if (pending && performance.now()-pending.at > 1200) pending = null;
  }
  requestAnimationFrame(frame);
}
home();
frame();
