'use strict';
// The host owns the island. Each guest gets a character with references to
// the same terrain and clock, and a private bag and set of controls.
const rooms = window.AiPelitRooms, friends = new Map();
let party = null, costume;
function setupFriends() {
  costume = AiPelitAsut3d.setup({ button: 'wear', change(o) { costume = o; } });
  $('multi').onclick = () => rooms.open();
  const choice = document.createElement('select');
  choice.id = 'islandMode';
  choice.setAttribute('aria-label', 'Yhteinen maailma');
  choice.add(new Option('🌲 Selviydy', 'selviytyminen'));
  choice.add(new Option('🏗️ Rakenna vapaasti', 'vapaa'));
  choice.style.cssText = 'font:inherit;padding:9px;border-radius:8px;max-width:100%';
  const box = document.createElement('div');
  box.append(choice, document.createElement('br'), 'Saari säilyy tällä puhelimella. Kaikki pelaajat voivat muuttaa sitä.');
  const mode = choice.cloneNode(true);
  mode.id = 'sharedMode';
  $('joint').prepend(mode);
  $('pause').addEventListener('click', () => { if (G) mode.value = G.mode; });
  $('goTogether').onclick = () => worldSave.ask(plan => prepareIsland(plan, mode.value),
    message => $('stopNote').textContent = message);
  rooms.on('peers', () => {
    $('joint').hidden = screenNow !== 'stop' || !!party || !rooms.prepareWorld();
    rooms.extra(rooms.isHost ? box : null);
    if (party && party.failed) rooms.stopRound();
    else if (party && rooms.paused) freezeParty();
  });
  rooms.on('start', s => {
    if (rooms.watchingSolo && rooms.watching) return;
    const staged = worldSave.take(s.round);
    finishParty();
    privateWriter?.close(); privateWriter = null;
    rooms.note('');
    G = null;
    show('wait');
    $('toMenu').hidden = true;
    const r = party = { ...s, mode: choice.value, actors: new Map(), time: 0, sendIn: 0, gen: 0,
      seq: 0, moves: 0, actions: [], retry: 3, ready: false, me: rooms.me, code: rooms.code };
    if (staged) {
      Object.assign(r, staged.island);
      G = staged.state;
      V3.reset();
      launchIsland(r);
    } else if (s.host) ownIsland(r);
  });
  rooms.on('message', (m, id) => {
    if (!party || m.round !== party.round) return;
    if (party.host) receiveControls(m, party.actors.get(id));
    else if (m.t === 'island') receiveIsland(m);
  });
  // A phone that only watches (#869) gets the followed player's island as it is now; that player's
  // next revisions reach it as copies. Nothing changes for the player.
  rooms.on('hello', (id, as) => {
    if (!party?.ready) return;
    const a = party.actors.get(id), followed = party.actors.get(as);
    if (a) synchronize(a);
    else if (followed) sendIsland(followed, roster(), null, id);
  });
  rooms.on('continue', ids => {
    for (const id of ids) {
      const a = party?.actors.get(id);
      if (a) { a.away = true; neutral(a); }
    }
  });
  rooms.on('back', id => {
    const a = party?.actors.get(id);
    if (a) { a.away = false; clearSpawn(a); }
  });
  for (const event of ['lobby', 'menu', 'leave']) rooms.on(event, finishParty);
  addEventListener('pagehide', finishParty);
  addEventListener('pageshow', e => { if (e.persisted && rooms.inRoom) location.reload(); });
}
function finishParty() {
  if (!party) return;
  const r = party;
  if (r.host && r.ready && !saveParty()) rooms.note('Tallennus epäonnistui. Edellinen tallennus säilyi.');
  r.writer?.close();
  party = G = null;
  V3.release?.();
  storeFull = false;
  $('saveError').hidden = true;
  clearFriends();
  $('toMenu').hidden = false;
  $('toast').replaceChildren();
  $('wait').firstElementChild.textContent = 'Luodaan maailmaa…';
  show('menu');
}
function failParty(r) {
  if (party !== r) return;
  r.failed = true;
  const msg = 'Yhteistä maailmaa ei voitu avata. Sulje muut peli-ikkunat ja tarkista tallennustila.';
  $('wait').firstElementChild.textContent = msg;
  rooms.note(msg);
  if (r.host) rooms.stopRound();
  else rooms.leave();
}
function destination(r) {
  const prefix = KEY + 'huone:' + r.mode + ':';
  const keys = Object.keys(localStorage).filter(k => k.startsWith(prefix));
  if (keys.length > 1 || !/^[A-Z]{4}$/.test(r.code) ||
      keys.length && !/^[A-Z]{4}$/.test(keys[0].slice(prefix.length))) throw Error('key');
  return keys[0] || prefix + r.code;
}
async function prepareIsland(plan, mode) {
  const source = G;
  if (!privateWriter?.valid() || !saveGame()) throw Error('save');
  const r = {mode, players:plan.players, me:rooms.me, actors:new Map(), code:rooms.code};
  const writer = r.writer = await worldSave.writer(KEY + 'huone:' + mode + ':');
  try {
    if (G !== source || !worldSave.busy) throw Error('cancel');
    buildIsland(r);
    const state = G;
    return {island:r, state, close:writer.close,
      text:'Oma maailma tallennettiin erikseen. Siirrytään ' + (r.fresh ? 'uudelle' : 'tallennetulle') +
        ' yhteiselle saarelle (' + (mode === 'vapaa' ? 'vapaa rakentaminen' : 'selviytyminen') + '). Vain yhteinen saari muuttuu.',
      valid(commit) {
        try {
          if (G !== source || screenNow !== 'stop' || !privateWriter?.valid() ||
              !writer.valid() || destination(r) !== KEY + r.key) return false;
          if (!commit || !r.fresh) return true;
          return asPlayer(state, () => saveGame(r.key, state.graves, writer));
        } catch { return false; }
      }};
  } catch (e) { writer.close(); throw e; }
  finally { G = source; }
}
async function ownIsland(r) {
  try {
    if (!navigator.locks) throw Error('lock');
    const writer = await worldSave.writer(KEY + 'huone:' + r.mode + ':');
    if (party !== r) return writer.close();
    r.writer = writer;
    buildIsland(r);
    launchIsland(r);
  } catch { failParty(r); }
}
function launchIsland(r) {
  r.ready = true;
  for (const a of r.actors.values()) if (a !== G) synchronize(a);
  wake();
}
function buildIsland(r) {
  const key = destination(r);
  r.key = key.slice(KEY.length);
  r.fresh = r.writer.read(key) === null;
  if (r.fresh) newGame(r.mode, Math.floor(Math.random() * 2147483647));
  else {
    const s = saved(r.key);
    validateIsland(s, r.mode);
    loadGame(r.mode, r.key);
    if (packEdits(G.w) !== s.edits) throw Error('blocks');
    G.w.flow = s.flow;
  }
  G.w.changes = new Set();
  for (const player of r.players) {
    const mine = player.id === r.me, a = mine ? G : character(r.mode, G.w);
    if (!mine) {
      const island = G;
      for (const k of ['time','day','graves','mobs','shots','bits']) {
        Object.defineProperty(a, k, { get: () => island[k], set: v => { island[k] = v; } });
      }
      const lane = [0,-1,1,2][[...r.actors.values()].filter(v => v !== G).length];
      for (const [dx,dz] of [[lane,-3],[lane,-2],[lane,-1],[lane,1]]) {
        const x = a.p.x+dx, z = a.p.z+dz, y = a.p.y;
        if (!stands(a.w,Math.floor(x),y-1,Math.floor(z)) || bumps(a.w,x,y,z,a.p.hw,a.p.h)) continue;
        Object.assign(a.p,{x,z,yaw:dz<0 ? Math.PI : 0});
        break;
      }
      clearSpawn(a);
    }
    Object.assign(a, { party: true, id: player.id, controls: mine ? input : {}, events: [], active: mine,
      outfit: mine ? costume.id : '', gen: 0, ack: 0, seq: 0 });
    a.on = mine ? heard : (k, d) => {
      if (k === 'dead') r.checkpoint = true;
      if (!['bag','dead','hurt'].includes(k) && a.events.length < 24) a.events.push([k, d]);
    };
    r.actors.set(a.id, a);
  }
}
function validateIsland(s, mode) {
  const point = p => p && [p.x,p.y,p.z].every(Number.isFinite) && p.x >= 0 && p.x < WX && p.z >= 0 && p.z < WZ && p.y >= 0 && p.y <= (mode === 'vapaa' ? Number.MAX_SAFE_INTEGER : WY + 3);
  const slot = v => v && Number.isInteger(v.id) && ITEM[v.id] && Number.isInteger(v.n) && v.n > 0 && v.n <= room(v.id)
    && (!ITEM[v.id].tool || (Number.isInteger(v.left) && v.left > 0 && v.left <= USES[ITEM[v.id].tier]));
  if (!s || s.v !== 1 || s.mode !== mode || s.gen !== GEN || !Number.isInteger(s.seed) || typeof s.edits !== 'string'
      || s.seed < 0 || s.seed >= 2147483647 || !point(s.p) || ![s.p.hp,s.p.food,s.p.air,s.p.yaw,s.p.pitch,s.time].every(Number.isFinite)
      || !Number.isInteger(s.p.hp) || s.p.hp < 0 || s.p.hp > HP || (s.p.hp === 0) !== s.dead
      || !Number.isInteger(s.p.food) || s.p.food < 0 || s.p.food > FOOD || s.p.air < 0 || s.p.air > AIR
      || (mode !== 'vapaa' && s.fly) || (mode === 'vapaa' && s.dead)
      || s.time < 0 || s.time >= 1 || !Number.isInteger(s.day) || s.day < 1 || !validIndex(s.sel, HOT)
      || !Array.isArray(s.bag) || s.bag.length !== SLOTS || !s.bag.every(v => v === null || slot(v))
      || !Array.isArray(s.graves) || !s.graves.every(g => point(g) && Array.isArray(g.items) && g.items.every(slot))
      || (s.bed !== null && !(Array.isArray(s.bed) && s.bed.length === 3 && s.bed.every(Number.isInteger) && inside(...s.bed)))
      || !Array.isArray(s.flow) || !s.flow.every(f => Array.isArray(f) && f.length === 4 && f.every(Number.isInteger)
        && f[0]>=-1 && f[0]<=WX && f[1]>=0 && f[1]<WY && f[2]>=-1 && f[2]<=WZ && f[3]>=1 && f[3]<=4)
      || typeof s.dead !== 'boolean' || typeof s.fly !== 'boolean' || !s.done || typeof s.done !== 'object') throw Error('save');
}
function saveParty() {
  if (!party.host || !party.ready) return true;
  const host = party.actors.get(party.me);
  if (G !== host) return asPlayer(host, saveParty);
  const graves = [...G.graves];
  if (!free()) for (const a of party.actors.values()) if (a !== G) {
    const items = a.bag.filter(Boolean);
    if (items.length) graves.push({ x: G.p.x, y: G.p.y, z: G.p.z, items });
  }
  return saveGame(party.key, graves, party.writer);
}
function clearSpawn(a) {
  const p = a.p;
  while (p.y < WY && bumps(a.w, p.x, p.y, p.z, p.hw, p.h)) p.y++;
  a.warp = (a.warp || 0) + 1;
}
function asPlayer(a, fn) {
  const old = G, controls = input;
  G = a; input = a.controls;
  try { return fn(); } finally { G = old; input = controls; }
}
const living = () => [...party.actors.values()].filter(a => a.active && !a.away && !a.dead);
function stopHolding(a) {
  Object.assign(a.controls, { mx: 0, my: 0, down: false, jump: false, aim: null });
  a.dig = null;
}
function neutral(a) {
  stopHolding(a);
  a.rest = false;
}
function restTogether() {
  G.rest = !G.rest;
  say('msg', G.rest ? 'Odotetaan muita sänkyyn. Liiku, jos haluat nousta.' : 'Nousit sängystä.');
  checkSleep();
}
function checkSleep() {
  const all = living();
  for (const a of all) if (a.rest) {
    const [x,y,z] = a.bed;
    if (!night() || blockAt(a.w,x,y,z) !== B.BED || Math.hypot(x+.5-a.p.x,y+.5-a.p.y,z+.5-a.p.z) > REACH+1 ||
        a.mobs.some(m => m.bad && dist2(m.x-a.p.x,m.z-a.p.z) < 8 && Math.abs(m.y-a.p.y) < 4)) a.rest = false;
  }
  if (!all.length || !all.every(a => a.rest) || [...party.actors.values()].some(a => !a.active && !a.away)) return;
  party.checkpoint = true;
  G.time = 0.02;
  if (!free()) { G.day++; G.mobs = G.mobs.filter(m => !m.bad); G.shots = []; }
  for (const a of all) asPlayer(a, () => {
    a.rest = false;
    if (!free()) { a.p.hp = Math.min(HP,a.p.hp+8); a.p.food = Math.max(2,a.p.food-3); mark('uni'); }
  });
  for (const a of all) asPlayer(a, () => a.on('morning'));
}
function moveParty(dt) {
  for (const a of living()) asPlayer(a, () => {
    if (a.id !== party.me && party.time - a.last > .5) stopHolding(a);
    if (input.mx || input.my || input.jump || input.down || input.aim) a.rest = false;
    a.p.hurt = Math.max(0, a.p.hurt - dt);
    movePlayer(dt);
    if (!a.dead) { digStep(dt); if (!free()) pickGraves(); }
    else a.rest = false;
  });
  checkSleep();
}
function creaturesTogether(dt) {
  const players = living();
  if (!players.length) return;
  const distance = (m,a) => dist2(m.x-a.p.x,m.z-a.p.z);
  for (const m of [...G.mobs]) {
    const targets = players.filter(a => !a.dead).sort((a,b) => distance(m,a)-distance(m,b));
    const target = m.bad && targets.find(a => Math.abs(a.p.y-m.y) < 12 && distance(m,a)<20 && asPlayer(a,()=>sees(m))) || targets[0];
    if (target) asPlayer(target, () => mobStep(m,dt));
  }
  for (const s of G.shots) shotStep(s,dt);
  G.shots = G.shots.filter(s => s.life > 0);
  G.mobs = G.mobs.filter(m => m.hp > 0 && players.some(a => distance(m,a) < (m.bad ? 44 : 64)));
  const near = () => players[Math.floor(Math.random()*players.length)];
  if ((G.spawnIn -= dt) <= 0) { G.spawnIn = 1.6; asPlayer(near(), lurk); }
  if ((G.herdIn -= dt) <= 0) {
    G.herdIn = 12;
    if (!night() && G.mobs.filter(m => !m.bad).length < 8) asPlayer(near(), () => herd(2));
  }
}

// A tap names what was under the finger. If somebody else got there
// first, do not place a second block on top or open a different door.
const validIndex = (i,n) => Number.isInteger(i) && i >= 0 && i < n;
const validRay = d => d && [d.x,d.y,d.z].every(Number.isFinite) && Math.abs(Math.hypot(d.x,d.y,d.z)-1) < .001;
function targetOf(d, view = G) {
  const o = eye(view.p), m = mobAt(d,o,view.mobs);
  if (m) return {key:'mob:' + m.serial, point:{x:m.x,y:m.y+m.h/2,z:m.z}};
  const h = castRay(G.w,o,d,REACH);
  if (!h) return {key:''};
  return {key:[h.x,h.y,h.z,h.id,...h.n].join(),
    point:{x:o.x+d.x*h.t,y:o.y+d.y*h.t,z:o.z+d.z*h.t}};
}
// Re-aim at the touched point from the current host eye. Still require the same face or creature.
function tapDirection(d, point) {
  if (!point) return d;
  const o = eye(), x = point.x-o.x, y = point.y-o.y, z = point.z-o.z;
  const len = Math.hypot(x,y,z);
  return len ? {x:x/len,y:y/len,z:z/len} : d;
}
function requestAction(op, x, y) {
  if (!party) return false;
  if (rooms.paused || party.frozen || !party.ready) return true;
  if (party.host) return false;
  let point;
  if (op === 'tap') ({key:y,point} = targetOf(x, party.view || G));
  if (party.actions.length < 24) {
    const item = op === 'discard' || op === 'swap' ? G.bag[x]?.id : undefined;
    party.actions.push({ op,x,y,item,point,n: ++party.moves });
  }
  sendInput();
  return true;
}
function applyAction({ op,x,y,item,point }) {
  if (G.dead) { if (op === 'wake') wakeUp(); return; }
  if ((op === 'discard' || op === 'swap') && (!validIndex(x,SLOTS) || G.bag[x]?.id !== item)) return;
  switch (op) {
    case 'tap': {
      if (!validRay(x) || (point && ![point.x,point.y,point.z].every(Number.isFinite))) break;
      const d = tapDirection(x,point);
      if (validRay(d) && y === targetOf(d).key) tapAt(d);
      break;
    }
    case 'fly': if (free()) G.fly = !G.fly; break;
    case 'craft': if (!free() && validIndex(x,RECIPES.length)) craft(RECIPES[x]); break;
    case 'discard': if (!free() && validIndex(x,SLOTS)) G.bag[x] = null; break;
    case 'swap': if (!free() && validIndex(x,SLOTS) && validIndex(y,SLOTS)) swapSlots(x,y); break;
    case 'palette': if (free() && PALETTE.includes(x)) G.bag[G.sel] = { id:x,n:1 }; break;
    case 'select':
      if (!validIndex(x,HOT)) break;
      if (x === G.sel && held() && ITEM[held().id].food) eat();
      G.sel = x;
      break;
  }
}
function sendInput() {
  const r = party;
  rooms.send({ t:'controls', round:r.round, gen:r.gen, seq:++r.seq, outfit:costume.id,
    yaw:G.p.yaw, pitch:G.p.pitch, input, actions:r.actions });
}
function receiveControls(m,a) {
  if (!a || a.away || a === G || !party.ready) return;
  if (m.t === 'refresh') { a.sync = true; return; }
  if (m.t !== 'controls' || rooms.paused || party.frozen || m.gen !== a.gen || !Number.isSafeInteger(m.seq) || m.seq <= a.lastSeq) return;
  const c = m.input;
  if (!c || ![c.mx,c.my,m.yaw,m.pitch].every(Number.isFinite) || Math.abs(m.yaw) > 1e5 ||
      Math.abs(c.mx)>1 || Math.abs(c.my)>1 || Math.abs(m.pitch)>Math.PI/2 ||
      !Array.isArray(m.actions) || m.actions.length>24) return;
  a.lastSeq = m.seq;
  a.active = true;
  a.last = party.time;
  a.outfit = AiPelitOutfits.get(m.outfit).id;
  a.p.yaw = m.yaw;
  a.p.pitch = clamp(m.pitch,-1.55,1.55);
  a.controls = { mx:clamp(c.mx,-1,1), my:clamp(c.my,-1,1), jump:c.jump === true,
    down:c.down === true, aim:validRay(c.aim) ? c.aim : null };
  for (const action of m.actions.slice(0,24)) {
    if (!action || action.n !== a.ack+1) continue;
    asPlayer(a, () => applyAction(action));
    a.ack++;
  }
}

// One revision includes the whole visible state except terrain, which
// changes at setBlock. The initial revision includes all edits instead.
function synchronize(a) {
  a.sync = false;
  neutral(a);
  a.gen++;
  a.seq = a.ack = a.lastSeq = 0;
  a.active = false;
  a.events.length = 0;
  sendIsland(a, roster(), null);
}
function roster() {
  return living().map(a => ({ id:a.id, outfit:a.outfit, warp:a.warp, x:a.p.x,y:a.p.y,z:a.p.z,yaw:a.p.yaw }));
}
function sendIsland(a, players, delta, watcher) {
  const { p,bag,sel,fly,dead,why,dig,swing,done,bed,rest } = a;
  const data = { stamp:party.time, players, events:watcher ? [] : a.events.splice(0), ack:a.ack,
    self:{ warp:a.warp, p,bag,sel,fly,dead,why,dig,swing,done,bed,rest },
    time:G.time, day:G.day, mobs:G.mobs, shots:G.shots, graves:G.graves.map(({x,y,z}) => ({x,y,z})), delta };
  if (!delta) Object.assign(data,{ mode:G.mode, seed:G.w.seed, gen:GEN, edits:packEdits(G.w) });
  const str = JSON.stringify(data), size = 28000, count = Math.ceil(str.length/size);
  const seq = watcher ? a.seq : ++a.seq;
  for (let i=0; i<count; i++) rooms.send({ t:'island', round:party.round, gen:a.gen, seq, i, count,
    chunk:str.slice(i*size,(i+1)*size) },watcher || a.id);
}
function refresh() {
  // A watching phone asks the host for nothing: once it has had an island, its page starts over.
  if (rooms.watching) {
    if (party.gen) {
      try { sessionStorage.setItem('ai-pelit:_jatkuu', location.pathname); } catch {} // back.js: the same visit, no new play
      location.reload();
    }
    party.retry = 3;
    return;
  }
  party.ready = false; party.waiting = true;
  party.parts = null;
  party.retry = 2;
  show('wait');
  G = null;
  rooms.send({ t:'refresh',round:party.round });
}
function receiveIsland(m) {
  const r = party;
  if (!Number.isSafeInteger(m.gen) || m.gen < r.gen || !Number.isSafeInteger(m.seq) ||
      !validIndex(m.i,m.count) || !Number.isInteger(m.count) || m.count > 512 || typeof m.chunk !== 'string') return;
  if (m.gen > r.gen) {
    r.ready = false; show('wait'); G = null;
    r.waiting = false; r.gen = m.gen; r.received = 0; r.parts = null; r.actions = []; r.moves = 0;
  }
  if (r.waiting || m.seq <= r.received) return;
  if (rooms.watching && !r.received) r.received = m.seq-1;
  if (m.seq !== r.received+1) return refresh();
  if (!r.parts) { r.parts = []; r.count = m.count; }
  if (r.count !== m.count) return refresh();
  if (m.i < r.parts.length) return;
  if (m.i !== r.parts.length) return refresh();
  r.parts.push(m.chunk);
  r.retry = 3;
  if (r.parts.length !== m.count) return;
  try {
    const d = JSON.parse(r.parts.join(''));
    r.parts = null; r.received = m.seq;
    if (!d.delta) {
      if (d.gen !== GEN || !Number.isInteger(d.seed) || !['selviytyminen','vapaa'].includes(d.mode)) throw Error('world');
      const w = makeWorld(d.seed);
      unpackEdits(w,d.edits);
      if (packEdits(w) !== d.edits) throw Error('blocks');
      G = character(d.mode,w);
      G.on = heard;
      clearFriends();
      show('wait');
      r.ready = true;
    } else {
      if (!r.ready) return;
      for (const [i,id] of d.delta) {
        if (!validIndex(i,G.w.b.length) || !BLOCK[id]) throw Error('block');
        setBlock(G.w,i%WX,Math.floor(i/LAYER),Math.floor(i/WX)%WZ,id);
      }
      G.w.flow.length = 0;
      if (!rooms.watching) { d.self.p.yaw = G.p.yaw; d.self.p.pitch = G.p.pitch; }
    }
    const previous = JSON.stringify([G.bag,G.sel,G.fly,G.done]);
    Object.assign(G,d.self,{ time:d.time,day:d.day,mobs:d.mobs,shots:d.shots,graves:d.graves });
    r.actions = r.actions.filter(action => action.n > d.ack);
    if (previous !== JSON.stringify([G.bag,G.sel,G.fly,G.done])) {
      dirtyHud = true;
      if (screenNow === 'bag') drawBag();
    }
    if (screenNow !== 'wait') {
      if (G.dead && screenNow !== 'dead') heard('dead');
      if (!G.dead && screenNow === 'dead') show('play');
      for (const [k,v] of d.events) heard(k,v);
    }
    trackGuest(d.stamp, !d.delta);
    trackFriends(d.players,d.stamp);
  } catch { refresh(); }
}
// Keep the last drawn frame for taps. Rules always see the latest host state.
function trackGuest(stamp, fresh) {
  const r = party, previous = fresh ? null : r.tracks;
  if (fresh) r.view = null;
  r.tracks = new Map();
  for (const obj of [G.p,...G.mobs,...G.shots]) {
    const id = obj === G.p ? 'self' : obj.serial;
    const old = previous?.get(id);
    const track = old?.track || AiPelitSulava.track({keys:['x','z','y'],jump:3,extra:0});
    if (!old || Math.abs(old.y-obj.y)>3 || (obj === G.p && r.warp !== G.warp)) track.snap(stamp,obj);
    else track.push(stamp,obj);
    r.tracks.set(id,{track,y:obj.y});
  }
  r.warp = G.warp;
}
function guestFrame() {
  if (!party?.tracks) return G;
  if (rooms.paused && party.view) return party.view;
  const now = AiPelitSulava.now();
  const sample = obj => ({...obj,...party.tracks.get(obj === G.p ? 'self' : obj.serial).track.at(now)});
  return party.view = {p:sample(G.p), mobs:G.mobs.map(sample), shots:G.shots.map(sample)};
}
function freezeParty() {
  if (party.frozen) return;
  party.frozen = true;
  letGo();
  spare = 0;
  party.actions = [];
  for (const a of party.actors.values()) neutral(a);
}
function partyStep(dt) {
  const r = party;
  if (rooms.paused) { freezeParty(); return; }
  if (r.frozen) {
    r.frozen = false;
    letGo();
    if (r.host) {
      for (const a of r.actors.values()) if (a !== G && !a.away) synchronize(a);
    } else if (!rooms.watching) return refresh();
  }
  r.sendIn -= dt;
  if (!r.host) {
    if ((r.retry -= dt) <= 0) return refresh();
    if (r.sendIn <= 0 && r.ready) { r.sendIn = .05; sendInput(); }
    return;
  }
  for (const a of r.actors.values()) if (a.sync && !a.away) synchronize(a);
  r.time += dt;
  step(dt);
  if (r.checkpoint) { r.checkpoint = false; save(); }
  if (r.sendIn > 0) return;
  r.sendIn = .066;
  G.outfit = costume.id;
  const players = roster(), delta = [...G.w.changes].map(i => [i,G.w.b[i]]);
  G.w.changes.clear();
  trackFriends(players,r.time);
  for (const a of r.actors.values()) if (a !== G && !a.away) sendIsland(a,players,delta);
}

function clearFriends(keep = []) {
  for (const [id,f] of friends) if (!keep.includes(id)) {
    if (f.body) {
      f.body.removeFromParent();
      f.label.material.map.dispose();
      f.label.material.dispose();
    }
    friends.delete(id);
  }
}
function trackFriends(players, stamp) {
  clearFriends(players.map(p => p.id));
  for (const p of players) {
    if (p.id === party.me) continue;
    const player = party.players.find(a => a.id === p.id);
    if (!player) continue;
    let f = friends.get(p.id);
    if (!f || f.outfit !== p.outfit) {
      if (f) clearFriends([...friends.keys()].filter(k => k !== p.id));
      f = { name:player.name, outfit:p.outfit, track:AiPelitSulava.track({keys:['x','z','y','yaw'],angles:['yaw'],jump:3}) };
      friends.set(p.id,f);
    }
    if (f.warp !== p.warp) f.track.snap(stamp,p);
    else f.track.push(stamp,p);
    f.warp = p.warp;
  }
}
function drawFriends(T, scene) {
  for (const f of friends.values()) {
    if (!f.body) {
      f.body = AiPelitAsut3d.figure(T,AiPelitOutfits.get(f.outfit));
      const tag = document.createElement('canvas'), ctx = tag.getContext('2d');
      tag.width = 384; tag.height = 72;
      ctx.fillStyle = '#132533da'; ctx.fillRect(0,0,384,72);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 42px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(f.name,192,50,360);
      f.label = new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(tag),transparent:true}));
      f.label.scale.set(1.15,.216,1); f.label.position.y = 2.2;
      f.body.add(f.label); scene.add(f.body);
    }
    if (rooms.paused) continue;
    const p = f.track.at(), b = f.body, j = b.userData.joints;
    const speed = Math.min(.25,dist2(p.x-b.position.x,p.z-b.position.z));
    f.walk = (f.walk || 0)+speed*3;
    j.armL.rotation.x = j.legR.rotation.x = Math.sin(f.walk)*.55;
    j.armR.rotation.x = j.legL.rotation.x = -j.armL.rotation.x;
    b.position.set(p.x,p.y,p.z); b.rotation.y = Math.PI+p.yaw;
    b.visible = Math.hypot(p.x-G.p.x,p.y-G.p.y,p.z-G.p.z) > .52;
  }
}
