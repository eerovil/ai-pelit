// rooms/worker.js (the live game room) against stand-ins for Cloudflare's Durable Object state
// and WebSockets: node --test tests/server/
import test from 'node:test';
import pairs from '../../rooms/solo.json' with {type:'json'};
import assert from 'node:assert/strict';

class FakeSocket {
  constructor() { this.sent = []; this.closed = null; this.att = null; }
  send(text) { if (this.closed) throw new Error('closed'); this.sent.push(JSON.parse(text)); }
  close(code, reason) { this.closed = { code, reason }; if (this.peer && !this.peer.closed) this.peer.close(code, reason); }
  accept() {}
  addEventListener(name, listener) { this[name+'Handler'] = listener; }
  serializeAttachment(a) { this.att = a; }
  deserializeAttachment() { return this.att; }
  last(t) { return this.sent.filter((m) => m.t === t).at(-1); }
}
globalThis.WebSocketPair = class {
  constructor() { this[0] = new FakeSocket(); this[1] = new FakeSocket(); this[0].peer = this[1]; this[1].peer = this[0]; }
};
// Node's Response refuses status 101; Cloudflare's takes it with the client end of the socket.
globalThis.Response = class {
  static json(value) { return new Response(JSON.stringify(value)); }
  get ok() { return this.status>=200 && this.status<300; }
  constructor(body, init = {}) { this.body = body; this.status = init.status ?? 200; this.webSocket = init.webSocket; }
  async json() { return JSON.parse(this.body); }
};

const { Room, MAX_PLAYERS, MOST_PLAYERS, IDLE, LISTED_FOR, publicId } = await import('../../rooms/worker.js');
const { handle } = await import('../../server/api.js');

function fakeCtx() {
  const sockets = [], store = new Map();
  const ctx = {
    alarm: null,
    acceptWebSocket(ws) { sockets.push(ws); },
    getWebSockets() { return sockets.filter((ws) => !ws.closed); },
    storage: {
      get: async (k) => structuredClone(store.get(k)),
      put: async (k, v) => { store.set(k, structuredClone(v)); },
      delete: async (k) => store.delete(k),
      deleteAll: async () => store.clear(),
      setAlarm: async (t) => { ctx.alarm = t; },
      deleteAlarm: async () => { ctx.alarm = null; },
    },
    store,
  };
  return ctx;
}

// Each phone's secret key, and the public id the room makes of it.
const key = (c) => c.repeat(32);
const K = { H: key('a'), A: key('b'), B: key('c') };
const H = await publicId(K.H), A = await publicId(K.A), B = await publicId(K.B);
const keyOf = { [H]: K.H, [A]: K.A, [B]: K.B };
const id = async (c) => { const k = key(c), i = await publicId(k); keyOf[i] = k; return i; };

function setup(env = {}) {
  const ctx = fakeCtx(), room = new Room(ctx, env);
  // Joins and returns the server end of the socket (what the room sees); `.client` is the phone's.
  const join = async (who, name, host = false, code = 'KISA', extra = {}) => {
    const q = new URLSearchParams({ key: keyOf[who], name, ...extra });
    if (host) q.set('host', '1');
    const res = await room.fetch(new Request(`https://pelit.test/api/rooms/${code}?${q}`, { headers: { upgrade: 'websocket' } }));
    assert.equal(res.status, 101);
    const client = res.webSocket, server = ctx.getWebSockets().find((s) => s.att?.id === who && !s.closed);
    // A refused join comes back as a socket closed at once with a reason.
    return { client, server, refused: client.closed || (server ? null : { code: 'closed' }) };
  };
  return { ctx, room, join };
}

test('the host makes a room, others join, and everyone hears who is in', async () => {
  const { room, join } = setup();
  const h = await join(H, 'Eero', true);
  assert.equal(h.refused, null);
  const a = await join(A, 'Aino');
  assert.deepEqual(h.server.last('peers'), {
    t: 'peers', host: H,
    members: [{ id: H, name: 'Eero', on: true }, { id: A, name: 'Aino', on: true }],
  });
  assert.deepEqual(a.server.last('peers'), h.server.last('peers'));
  // Without a host nobody can make a room by joining it (each code is its own room object).
  const lost = await setup().join(B, 'Iida', false, 'XXXX');
  assert.equal(lost.client.closed.code, 4004);
  assert.equal(lost.client.closed.reason, 'Huonetta ei löydy');
  void room;
});

test('the host speaks to all or to one; the others speak only to the host', async () => {
  const { room, join } = setup();
  const h = await join(H, 'Eero', true), a = await join(A, 'Aino'), b = await join(B, 'Iida');
  await room.webSocketMessage(h.server, JSON.stringify({ t: 's', n: 1 }));
  assert.deepEqual([a.server.last('s'), b.server.last('s'), h.server.last('s')], [{ t: 's', n: 1 }, { t: 's', n: 1 }, undefined]);
  await room.webSocketMessage(h.server, JSON.stringify({ t: 'start', to: B }));
  assert.equal(a.server.last('start'), undefined);
  assert.deepEqual(b.server.last('start'), { t: 'start', to: B });
  await room.webSocketMessage(a.server, JSON.stringify({ t: 'me', x: 3, from: B }));
  assert.deepEqual(h.server.last('me'), { t: 'me', x: 3, from: A }); // `from` cannot be faked
  assert.equal(b.server.last('me'), undefined);
  // Junk is dropped.
  await room.webSocketMessage(a.server, 'not json');
  await room.webSocketMessage(a.server, 'x'.repeat(20000));
});

test('a voice call\'s setup (_rtc) goes from anyone to the one phone named, guest to guest too (#322)', async () => {
  const { room, join } = setup();
  const h = await join(H, 'Eero', true), a = await join(A, 'Aino'), b = await join(B, 'Iida');
  await room.webSocketMessage(a.server, JSON.stringify({ t: '_rtc', to: B, k: 'offer', from: H }));
  assert.deepEqual(b.server.last('_rtc'), { t: '_rtc', to: B, k: 'offer', from: A }); // `from` cannot be faked
  assert.equal(h.server.last('_rtc'), undefined);
  await room.webSocketMessage(h.server, JSON.stringify({ t: '_rtc', to: A, k: 'hi' }));
  assert.deepEqual(a.server.last('_rtc'), { t: '_rtc', to: A, k: 'hi', from: H });
  assert.equal(b.server.sent.filter((m) => m.t === '_rtc').length, 1);
  // With no one named, or naming itself, it goes nowhere.
  await room.webSocketMessage(b.server, JSON.stringify({ t: '_rtc', k: 'hi' }));
  await room.webSocketMessage(b.server, JSON.stringify({ t: '_rtc', to: B, k: 'hi' }));
  for (const p of [h, a, b]) assert.equal(p.server.sent.filter((m) => m.t === '_rtc' && m.from === B).length, 0);
});

test('a room takes five phones; one that drops off keeps its place and can come back', async () => {
  const { room, join } = setup();
  const h = await join(H, 'Eero', true);
  const ids = [A, B, await id('d'), await id('e')];
  const socks = [];
  for (const [i, who] of ids.entries()) socks.push(await join(who, `P${i}`));
  assert.equal(MAX_PLAYERS, 5);
  const sixth = await join(await id('f'), 'Kuudes');
  assert.equal(sixth.client.closed.code, 4001);
  // Aino's phone drops off: the host sees her as off, and her place is kept.
  socks[0].server.close(1006, '');
  await room.webSocketClose(socks[0].server);
  assert.deepEqual(h.server.last('peers').members.find((m) => m.id === A), { id: A, name: 'P0', on: false });
  const back = await join(A, 'P0');
  assert.equal(back.refused, null);
  assert.equal(h.server.last('peers').members.find((m) => m.id === A).on, true);
});

test('a phone hears its own public id, never a key; a copied id makes a new phone', async () => {
  const { join } = setup();
  const h = await join(H, 'Eero', true);
  assert.deepEqual(h.server.sent[0], { t: 'you', id: H });
  assert.notEqual(H, K.H);
  assert.ok(!JSON.stringify(h.server.sent).includes(K.H));
  // A guest who sends the host's public id as its key gets an id of its own, and is not the host.
  keyOf.fake = H;
  const fake = await join('fake', 'Eero');
  const mine = fake.client.peer.sent.find((m) => m.t === 'you').id;
  assert.notEqual(mine, H);
  assert.equal(h.server.closed, null);
  assert.equal(h.server.last('peers').host, H);
});

test('after hibernation a new Room over the same storage and sockets still tells who left', async () => {
  const { ctx, join } = setup();
  const h = await join(H, 'Eero', true), a = await join(A, 'Aino');
  // Cloudflare wakes a hibernated object as a new instance: storage and sockets stay, memory not.
  const woken = new Room(ctx, {});
  a.server.close(1001, '');
  await woken.webSocketClose(a.server);
  assert.deepEqual(h.server.last('peers').members, [{ id: H, name: 'Eero', on: true }, { id: A, name: 'Aino', on: false }]);
  await woken.webSocketMessage(h.server, JSON.stringify({ t: 's', n: 2 }));
  assert.equal(a.server.last('s'), undefined);
});

test('the same phone joining again replaces its old socket', async () => {
  const { join } = setup();
  await join(H, 'Eero', true);
  const first = await join(A, 'Aino'), second = await join(A, 'Aino');
  assert.equal(first.server.closed.code, 4000);
  assert.equal(second.server.closed, null);
});

test('leaving with bye frees the place; a code in use is refused to another host', async () => {
  const { room, join, ctx } = setup();
  const h = await join(H, 'Eero', true), a = await join(A, 'Aino');
  await room.webSocketMessage(a.server, JSON.stringify({ t: 'bye' }));
  assert.deepEqual(h.server.last('peers').members.map((m) => m.id), [H]);
  const other = await join(B, 'Iida', true);
  assert.equal(other.client.closed.code, 4009);
  // Once everyone has gone, the code is free for a new host, and the empty room is forgotten later.
  h.server.close(1000, '');
  await room.webSocketClose(h.server);
  assert.ok(ctx.alarm >= Date.now() + IDLE - 1000);
  const fresh = await join(B, 'Iida', true);
  assert.equal(fresh.refused, null);
  assert.equal(ctx.alarm, null);
  assert.deepEqual(fresh.server.last('peers'), { t: 'peers', host: B, members: [{ id: B, name: 'Iida', on: true }] });
  fresh.server.close(1000, '');
  await room.webSocketClose(fresh.server);
  await room.alarm();
  assert.equal(ctx.store.size, 0);
});

test('the host says its game, version and size: kept, and told in peers', async () => {
  const { join } = setup();
  const h = await join(H, 'Eero', true, 'KISA', { game: 'pallo', v: '3', max: '20' });
  // A guest's own game is not the room's: it hears the room's and moves there (public/rooms.js).
  const a = await join(A, 'Aino', false, 'KISA', { game: 'muu', v: '1', max: '2' });
  assert.deepEqual(a.server.last('peers'), {
    t: 'peers', host: H, game: 'pallo', v: 3,
    members: [{ id: H, name: 'Eero', on: true }, { id: A, name: 'Aino', on: true }],
  });
  // `max` is capped at MOST_PLAYERS.
  for (let i = 0; i < MOST_PLAYERS - 2; i++) assert.equal((await join(await id(String(i)), `P${i}`)).refused, null);
  assert.equal((await join(await id('9'), 'Liikaa')).client.closed.code, 4001);
  assert.equal(h.server.last('peers').members.length, MOST_PLAYERS);
});

test('a room whose host says nothing of its game works as before', async () => {
  const { join } = setup();
  const h = await join(H, 'Eero', true, 'KISA', { game: 'Ei Kelpaa!', v: '0', max: '1' });
  assert.deepEqual(h.server.last('peers'), { t: 'peers', host: H, members: [{ id: H, name: 'Eero', on: true }] });
  for (const c of 'bcde') await join(await id(c), c);
  assert.equal((await join(await id('f'), 'f')).client.closed.code, 4001); // the default 5
});

test('bad codes, ids and names are refused before the room', async () => {
  const { room } = setup();
  const res = await room.fetch(new Request('https://pelit.test/api/rooms/KISA?key=nope&name=Eero&host=1', { headers: { upgrade: 'websocket' } }));
  assert.equal(res.status, 400);
});

test('/api/rooms/<code> goes on to the room named by its code', async () => {
  const asked = [];
  const ROOMS = {
    idFromName: (name) => `obj:${name}`,
    get: (obj) => ({ fetch: async (req) => { asked.push([obj, new URL(req.url).search]); return new Response(null, { status: 101 }); } }),
  };
  const ws = { headers: { upgrade: 'websocket' } };
  const r = await handle(new Request('https://pelit.test/api/rooms/kisa?id=x', ws), { ROOMS });
  assert.equal(r.status, 101);
  assert.deepEqual(asked, [['obj:KISA', '?id=x']]);
  assert.equal((await handle(new Request('https://pelit.test/api/rooms/KIS4', ws), { ROOMS })).status, 400);
  assert.equal((await handle(new Request('https://pelit.test/api/rooms/KISA', { method: 'POST', body: '{}' }), { ROOMS })).status, 426);
  assert.equal(asked.length, 1);
  // Asked without a WebSocket (#1024): only the code goes on, nothing else of the address.
  await handle(new Request('https://pelit.test/api/rooms/kisa?key=x&approved=y'), { ROOMS });
  assert.deepEqual(asked[1], ['obj:KISA', '']);
  assert.equal((await handle(new Request('https://pelit.test/api/rooms/KISA', ws), {})).status, 503);
});

// Public rooms (#50): the rooms and the list (the LOBBY object) as Cloudflare would wire them.
function world() {
  const objects = new Map();
  const ROOMS = {
    idFromName: (name) => name,
    get: (name) => {
      if (!objects.has(name)) objects.set(name, setup({ ROOMS }));
      return { fetch: (req) => objects.get(name).room.fetch(req) };
    },
  };
  const make = (code) => { ROOMS.get(code); return objects.get(code); };
  const list = async (game) => {
    const r = await handle(new Request(`https://pelit.test/api/rooms?game=${game}`), { ROOMS });
    return (await r.json()).rooms;
  };
  return { ROOMS, make, list, objects };
}

test('a public room is listed for its game while it waits, has space and its host is here', async () => {
  const { make, list } = world();
  const kisa = make('KISA');
  const h = await kisa.join(H, 'Eero', true, 'KISA', { game: 'pallo', v: '2', max: '3' });
  assert.deepEqual(await list('pallo'), []); // private until the host says
  await kisa.room.webSocketMessage(h.server, JSON.stringify({ t: '_list', on: true }));
  assert.deepEqual(await list('pallo'), [{ code: 'KISA', v: 2, n: 1, max: 3 }]);
  assert.deepEqual(await list('muu'), []);
  assert.equal(h.server.last('_list'), undefined); // the room keeps it; nobody hears it
  // A guest cannot list or unlist the room.
  const a = await kisa.join(A, 'Aino');
  await kisa.room.webSocketMessage(a.server, JSON.stringify({ t: '_list', on: false }));
  assert.deepEqual(await list('pallo'), [{ code: 'KISA', v: 2, n: 2, max: 3 }]);
  // Full: off the list; a place frees up: back on.
  const b = await kisa.join(B, 'Iida');
  assert.deepEqual(await list('pallo'), []);
  await kisa.room.webSocketMessage(b.server, JSON.stringify({ t: 'bye' }));
  assert.deepEqual((await list('pallo')).map((r) => r.n), [2]);
  // A round starts (the host takes it off), and ends (back on).
  await kisa.room.webSocketMessage(h.server, JSON.stringify({ t: '_list', on: false }));
  assert.deepEqual(await list('pallo'), []);
  await kisa.room.webSocketMessage(h.server, JSON.stringify({ t: '_list', on: true }));
  assert.equal((await list('pallo')).length, 1);
  // The host drops off: off the list until it is back.
  h.server.close(1006, '');
  await kisa.room.webSocketClose(h.server);
  assert.deepEqual(await list('pallo'), []);
  await kisa.join(H, 'Eero', true, 'KISA', { game: 'pallo', v: '2', max: '3' });
  assert.equal((await list('pallo')).length, 1);
});

test('the list is newest room first, and forgets a room that stops saying it is there', async () => {
  const { make, list, objects } = world();
  for (const code of ['AAAA', 'BBBB']) {
    const r = make(code), h = await r.join(H, 'Eero', true, code, { game: 'pallo', v: '1' });
    await r.room.webSocketMessage(h.server, JSON.stringify({ t: '_list', on: true }));
  }
  assert.deepEqual((await list('pallo')).map((r) => r.code), ['BBBB', 'AAAA']);
  const h = objects.get('AAAA').ctx.getWebSockets()[0];
  await objects.get('AAAA').room.webSocketMessage(h, JSON.stringify({ t: '_list', on: true })); // a refresh keeps its place
  assert.deepEqual((await list('pallo')).map((r) => r.code), ['BBBB', 'AAAA']);
  // A room that vanished without a word (no refresh) drops off after LISTED_FOR.
  const lobby = objects.get('lobby').ctx.store;
  lobby.set('lobby', lobby.get('lobby').map((r) => (r.code === 'BBBB' ? { ...r, at: Date.now() - LISTED_FOR - 1 } : r)));
  assert.deepEqual((await list('pallo')).map((r) => r.code), ['AAAA']);
});

test('a room made again over an old one is not listed; a room with no game never is', async () => {
  const { make, list, objects } = world();
  const kisa = make('KISA');
  const h = await kisa.join(H, 'Eero', true, 'KISA', { game: 'pallo', v: '1' });
  await kisa.room.webSocketMessage(h.server, JSON.stringify({ t: '_list', on: true }));
  // The host's socket is lost without a close event (a restart); another phone makes a new room.
  h.server.closed = { code: 1006 };
  const fresh = await kisa.join(B, 'Iida', true, 'KISA', { game: 'pallo', v: '1' });
  assert.equal(fresh.refused, null);
  assert.deepEqual(await list('pallo'), []);
  const old = make('VANH'), k = await old.join(A, 'Aino', true, 'VANH'); // Kirkkis v2 says no game
  await old.room.webSocketMessage(k.server, JSON.stringify({ t: '_list', on: true }));
  assert.ok(!objects.get('lobby').ctx.store.get('lobby').some((r) => r.code === 'VANH'));
});

test('GET /api/rooms?game= reads the list; anything else about it is refused', async () => {
  const { ROOMS } = world();
  assert.equal((await handle(new Request('https://pelit.test/api/rooms?game=pallo'), { ROOMS })).status, 200);
  assert.equal((await handle(new Request('https://pelit.test/api/rooms/?game=pallo'), { ROOMS })).status, 200);
  assert.equal((await handle(new Request('https://pelit.test/api/rooms?game=Ei!'), { ROOMS })).status, 400);
  assert.equal((await handle(new Request('https://pelit.test/api/rooms?game=pallo', { method: 'POST', body: '{}' }), { ROOMS })).status, 405);
  assert.equal((await handle(new Request('https://pelit.test/api/rooms?game=pallo'), {})).status, 503);
});

test('GET /api/rooms with no game lists every game\'s public rooms, each naming its game (#203)', async () => {
  const { ROOMS, make } = world();
  for (const [code, game] of [['AAAA', 'pallo'], ['BBBB', 'kirkkis'], ['CCCC', 'pallo']]) {
    const r = make(code), h = await r.join(H, 'Eero', true, code, { game, v: '3', max: '4' });
    if (code !== 'CCCC') await r.room.webSocketMessage(h.server, JSON.stringify({ t: '_list', on: true }));
  }
  const res = await handle(new Request('https://pelit.test/api/rooms'), { ROOMS });
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).rooms, [
    { code: 'BBBB', game: 'kirkkis', v: 3, n: 1, max: 4 },
    { code: 'AAAA', game: 'pallo', v: 3, n: 1, max: 4 },
  ]);
  assert.equal((await handle(new Request('https://pelit.test/api/rooms?game='), { ROOMS })).status, 400);
});

test('a phone with a nickname tells its friend id, and the room passes it on (#324)', async () => {
  const { room, join } = setup();
  const fid = '0123456789abcdef'.repeat(2);
  const h = await join(H, 'Eero', true, 'KISA', { fid });
  const a = await join(A, 'Aino', false, 'KISA', { fid: 'not a fid' });
  assert.deepEqual(a.server.last('peers').members, [
    { id: H, name: 'Eero', on: true, fid }, { id: A, name: 'Aino', on: true },
  ]);
  // Joining again without it forgets it; leaving for good forgets it too.
  await join(H, 'Eero', true);
  assert.deepEqual(a.server.last('peers').members[0], { id: H, name: 'Eero', on: true });
  await join(A, 'Aino', false, 'KISA', { fid });
  await room.webSocketMessage(a.server, JSON.stringify({ t: 'bye' }));
  assert.equal((await room.load()).fids[A], undefined);
  void h;
});


test('the same host can switch games without losing the room or members (#354)', async () => {
  const { room, join } = setup();
  const host = await join(H, 'Eero', true, 'KISA', { game: 'vanha', v: '1', max: '4' });
  const a = await join(A, 'Aino');
  await join(B, 'Iida');
  const tooSmall = await join(H, 'Eero', true, 'KISA', { game: 'pieni', v: '1', max: '2' });
  assert.equal(tooSmall.client.closed.code, 4001);
  assert.equal((await room.load()).game, 'vanha');
  const changed = await join(H, 'Eero', true, 'KISA', { game: 'uusi', v: '2', max: '8' });
  assert.equal(changed.refused, null);
  assert.equal(host.server.closed.code, 4000);
  assert.deepEqual(a.server.last('peers').members.map((m) => m.id), [H, A, B]);
  assert.deepEqual([a.server.last('peers').game, a.server.last('peers').v], ['uusi', 2]);
  assert.equal((await room.load()).max, 8);
});

test('the final intentional bye frees the room code; a disconnect does not (#354)', async () => {
  const { room, ctx, join } = setup();
  const h = await join(H, 'Eero', true, 'KISA', { game: 'pallo', v: '1' });
  const a = await join(A, 'Aino');
  a.server.close(1000, 'connection lost');
  await room.webSocketClose(a.server);
  assert.deepEqual(Object.keys((await room.load()).members), [H, A]);
  const returning = await join(A, 'Aino');
  await room.webSocketMessage(returning.server, JSON.stringify({ t: 'bye' }));
  assert.deepEqual(Object.keys((await room.load()).members), [H]);
  await room.webSocketMessage(h.server, JSON.stringify({ t: 'bye' }));
  assert.equal(await room.load(), null);
  assert.equal(ctx.store.size, 0);
  assert.equal(ctx.alarm, null);
  const next = await join(B, 'Iida', true, 'KISA', { game: 'uusi', v: '1' });
  assert.equal(next.refused, null);
  assert.equal(next.server.last('peers').host, B);
});

test('an intentionally empty public room disappears from the listing immediately (#354)', async () => {
  const { make, list } = world();
  const r = make('KISA');
  const h = await r.join(H, 'Eero', true, 'KISA', { game: 'pallo', v: '1' });
  await r.room.webSocketMessage(h.server, JSON.stringify({ t: '_list', on: true }));
  assert.equal((await list('pallo')).length, 1);
  await r.room.webSocketMessage(h.server, JSON.stringify({ t: 'bye' }));
  assert.deepEqual(await list('pallo'), []);
});


test('phones past the game\'s seats may join to watch, up to eight, when host and phone both can (#869)', async () => {
  const { room, join } = setup();
  const seen = { watch: '1' };
  const h = await join(H, 'Eero', true, 'KISA', { game: 'pieni', v: '1', max: '2', ...seen });
  await join(A, 'Aino', false, 'KISA', seen);
  assert.equal((await join(B, 'Vanha')).client.closed.code, 4001); // an older page
  for (let i = 0; i < MOST_PLAYERS - 2; i++) assert.equal((await join(await id(String(i)), `P${i}`, false, 'KISA', seen)).refused, null);
  assert.equal((await join(await id('9'), 'Liikaa', false, 'KISA', seen)).client.closed.code, 4001);
  assert.equal(h.server.last('peers').members.length, MOST_PLAYERS);
  // A game with fewer seats than phones; but not from a host page that cannot let them watch.
  assert.equal((await join(H, 'Eero', true, 'KISA', { game: 'kaksin', v: '1', max: '2', ...seen })).refused, null);
  assert.equal((await join(H, 'Eero', true, 'KISA', { game: 'vanha', v: '1', max: '2' })).client.closed.code, 4001);
  assert.equal((await room.load()).game, 'kaksin');
});

test('an older host page keeps the room at the game\'s seats (#869)', async () => {
  const { join } = setup();
  await join(H, 'Eero', true, 'KISA', { game: 'pieni', v: '1', max: '2' });
  await join(A, 'Aino', false, 'KISA', { watch: '1' });
  assert.equal((await join(B, 'Iida', false, 'KISA', { watch: '1' })).client.closed.code, 4001);
});

// ---- The crown (#875): the room moves the host's role to another phone ----
const { R, AWAY, AWAY_CARRY, SILENT, SETTLED } = await import('../../rooms/worker.js');
const live = '1234567890';
const L = { lead: '1', watch: '1', game: 'myrskysaari', v: '9', max: '8' };
// A room of H (the host), A and B, all with pages that know the crown, on a clock of the test's own.
async function crowned(t, extra = {}) {
  t.mock.timers.enable({ apis: ['Date'], now: 1e12 });
  const s = setup(), say = (p, m) => s.room.webSocketMessage(p.server, JSON.stringify(m));
  const h = await s.join(H, 'Eero', true, 'KISA', L);
  const a = await s.join(A, 'Aino', false, 'KISA', { ...L, ...extra }), b = await s.join(B, 'Iida', false, 'KISA', L);
  // Everyone awake now, as their `_ping`s say.
  const heard = new Map();
  s.ctx.getWebSocketAutoResponseTimestamp = (ws) => heard.get(ws) || null;
  const awake = (...ps) => ps.forEach((p) => heard.set(p.server, new Date()));
  const drop = async (p) => { p.server.close(1006, ''); await s.room.webSocketClose(p.server); };
  return { ...s, say, h, a, b, awake, drop, host: async () => (await s.room.load()).host, wait: (ms) => t.mock.timers.tick(ms) };
}

test('the host leaves for good: the best phone here is the host at once, and hears it as one', async (t) => {
  const { say, h, a, b, host } = await crowned(t);
  await say(a, { t: '_fit', ms: 300 });
  await say(b, { t: '_fit', ms: 80 });
  await say(h, { t: 'bye' });
  assert.equal(await host(), B);
  const p = a.server.last('peers');
  assert.deepEqual([p.host, p.lead, p.members.map((m) => m.id)], [B, 1, [A, B]]);
  await say(b, { t: 's', n: 1 });
  assert.deepEqual(a.server.last('s'), { t: 's', n: 1 });
});

test('a phone with no seat in the round gets the crown only when no player can', async (t) => {
  const { say, h, a, b, host } = await crowned(t);
  await say(a, { t: '_fit', ms: 500 });
  await say(b, { t: '_fit', ms: 20, w: 1 });
  await say(h, { t: 'bye' });
  assert.equal(await host(), A);
});

for (const [name, r, ms] of [['a round that goes on', R.CARRY, 2000], ['a round that would be lost', R.ROUND, AWAY]]) {
  test(`the host's connection drops in ${name}: the crown moves after ${ms / 1000} s, not before`, async (t) => {
    const { ctx, room, say, h, a, b, awake, drop, host, wait } = await crowned(t);
    await say(h, { t: '_start', round: live, carry: 1 });
    await say(h, { t: '_fit', ms: 50, r, carry: live });
    await say(a, { t: '_fit', ms: 50, carry: live });
    await drop(h);
    assert.equal(ctx.alarm, Date.now() + ms);
    wait(ms - 1); awake(a, b);
    await room.alarm();
    assert.equal(await host(), H);
    wait(1); awake(a, b);
    await room.alarm();
    assert.equal(await host(), A);
    assert.equal(ctx.alarm, null);
    assert.equal(b.server.last('peers').host, A);
  });
}

test('the host is back in time and keeps the crown', async (t) => {
  const { ctx, room, say, h, a, b, awake, drop, join, host, wait } = await crowned(t);
  await say(h, { t: '_start', round: live, carry: 1 });
  await say(h, { t: '_fit', ms: 50, r: R.CARRY, carry: live });
  await say(a, { t: '_fit', ms: 50, w: 0, carry: live });
  await drop(h);
  wait(1999); awake(a, b);
  await join(H, 'Eero', true, 'KISA', L);
  assert.equal(ctx.alarm, null);
  wait(9000); awake(a, b);
  await say(a, { t: '_quiet' });
  assert.equal(await host(), H);
  await room.alarm();
  assert.equal(await host(), H);
});

test('visible again just before handover cancels it, a second absence transfers once', async t => {
  const { ctx, room, say, h, a, b, host, wait } = await crowned(t);
  await say(h, { t: '_start', round: live, carry: 1 });
  const visibility = h1 => say(h, { t: '_fit', ms: 50, r: R.CARRY, carry: live, h: h1 });
  await say(a, { t: '_fit', ms: 50, w: 0, carry: live });
  await visibility(1);
  wait(1999);
  await visibility(0);
  assert.equal(ctx.alarm, null);
  await visibility(1);
  wait(1999);
  await room.alarm();
  assert.equal(await host(), H);
  wait(1);
  await room.alarm();
  await new Room(ctx, {}).alarm();
  assert.equal(await host(), A);
  assert.equal(b.server.sent.filter(m => m.t === 'peers' && m.host === A).length, 1);
});

test('a watcher and an unconfirmed connection keep the old fallback until a player reports', async t => {
  const { ctx, room, say, h, a, b, host, wait, drop } = await crowned(t);
  await say(h, { t: '_start', round: live, carry: 1 });
  await say(h, { t: '_fit', ms: 50, r: R.CARRY, carry: live });
  await say(a, { t: '_fit', ms: 10, w: 1 });
  await say(b, { t: '_fit', ms: 5, w: 0 });
  await drop(h);
  assert.equal(ctx.alarm, Date.now() + 10000);
  wait(3000);
  await room.alarm();
  assert.equal(await host(), H);
  await say(a, { t: '_fit', ms: 50, w: 0, carry: live });
  assert.equal(await host(), A);
  assert.equal(b.server.last('peers').host, A);
});

test('only readiness for this round counts and withdrawal restores the original deadline', async t => {
  const { ctx, room, say, h, a, b, host, wait, drop } = await crowned(t);
  await say(h, { t: '_start', round: live, carry: 1 });
  await say(h, { t: '_fit', r: R.CARRY, carry: live });
  await say(b, { t: '_fit', ms: 5, carry: 'deadbeef01' });
  await say(a, { t: '_fit', ms: 90, carry: live });
  await say(h, { t: '_start', to: B, round: 'deadbeef01', over: true });
  const start = Date.now();
  await drop(h);
  assert.equal(ctx.alarm, start + 2000);
  wait(1999);
  await say(a, { t: '_fit', ms: 90 });
  assert.equal(ctx.alarm, start + 10000);
  wait(8000);
  await room.alarm();
  assert.equal(await host(), H);
  wait(1);
  await room.alarm();
  assert.equal(await host(), B);
});

test('visible report before a delayed alarm counts even with a stale ping', async t => {
  const { ctx, room, say, h, a, awake, host, wait } = await crowned(t);
  await say(h, { t: '_start', round: live, carry: 1 });
  await say(a, { t: '_fit', ms: 50, carry: live });
  await say(h, { t: '_fit', r: R.CARRY, carry: live, h: 1 });
  wait(SILENT + 1); awake(a);
  await say(h, { t: '_fit', r: R.CARRY, carry: live, h: 0 });
  await room.alarm();
  assert.equal(ctx.alarm, null);
  assert.equal(await host(), H);
});

test('a hidden page and a phone asleep behind an open connection count as away', async (t) => {
  const { room, say, h, a, b, awake, host, wait } = await crowned(t);
  await say(h, { t: '_start', round: live, carry: 1 });
  await say(h, { t: '_fit', ms: 50, r: R.CARRY, carry: live, h: 1 });
  await say(a, { t: '_fit', ms: 50, carry: live });
  wait(AWAY_CARRY); awake(h, a, b);
  await room.alarm();
  assert.equal(await host(), A);
  // A is the host now and falls silent: a guest who hears nothing asks.
  await say(a, { t: '_fit', ms: 50, r: R.CARRY, carry: live });
  awake(a);
  await say(h, { t: '_fit', ms: 900 });
  await say(b, { t: '_fit', ms: 60 });
  wait(SILENT); awake(h, b);
  await say(b, { t: '_quiet' });
  assert.equal(await host(), A);
  wait(1); awake(h, b);
  await say(b, { t: '_quiet' });
  assert.equal(await host(), B);
});

test('a game that waits for its host (r = KEEP) never loses the crown to an absence, only to a goodbye', async (t) => {
  const { room, say, h, a, b, awake, drop, join, host, wait } = await crowned(t);
  await say(h, { t: '_fit', ms: 50, r: R.KEEP });
  await drop(h);
  wait(AWAY * 5); awake(a, b);
  await room.alarm();
  await say(a, { t: '_quiet' });
  assert.equal(await host(), H);
  const back = await join(H, 'Eero', true, 'KISA', L);
  await say(back, { t: 'bye' });
  assert.notEqual(await host(), H);
});

test('a clearly better phone takes over in the room and between rounds, not in a round, and not over and over', async (t) => {
  const { say, h, a, b, awake, host, wait } = await crowned(t);
  await say(a, { t: '_fit', ms: 50 });
  await say(b, { t: '_fit', ms: 60 });
  await say(h, { t: '_fit', ms: 400, r: R.ROUND });
  assert.equal(await host(), H);
  await say(h, { t: '_fit', ms: 90, r: R.LOBBY });   // worse, but not by enough to notice
  assert.equal(await host(), H);
  await say(h, { t: '_fit', ms: 400, r: R.LOBBY });
  assert.equal(await host(), A);
  await say(a, { t: '_fit', ms: 700, r: R.LOBBY });
  await say(b, { t: '_fit', ms: 50 });
  assert.equal(await host(), A);
  wait(SETTLED); awake(h, a, b);
  await say(b, { t: '_fit', ms: 50 });
  assert.equal(await host(), B);
});

test('a public room and a room with an older page keep a host that is only slow (#875)', async (t) => {
  const one = await crowned(t);
  await one.say(one.h, { t: '_list', on: true, pub: true });
  await one.say(one.a, { t: '_fit', ms: 50 });
  await one.say(one.h, { t: '_fit', ms: 900, r: R.LOBBY });
  assert.equal(await one.host(), H);
  assert.equal(one.a.server.last('peers').pub ?? 1, 1);
  await one.say(one.h, { t: 'bye' });
  assert.equal(await one.host(), A);
  t.mock.timers.reset();
  const two = await crowned(t, { lead: '0' });
  await two.say(two.b, { t: '_fit', ms: 50 });
  await two.say(two.h, { t: '_fit', ms: 900, r: R.LOBBY });
  assert.equal(await two.host(), H);
  await two.say(two.h, { t: 'bye' });
  assert.equal(await two.host(), B);   // never the older page
});

test('an older host page: the room is as before, also when it leaves', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1e12 });
  const { ctx, room, join } = setup();
  const h = await join(H, 'Eero', true), a = await join(A, 'Aino', false, 'KISA', L);
  await room.webSocketMessage(a.server, JSON.stringify({ t: '_fit', ms: 5 }));
  assert.equal('lead' in a.server.last('peers'), false);
  await room.webSocketMessage(h.server, JSON.stringify({ t: 'bye' }));
  assert.equal(a.server.last('peers').host, H);
  assert.equal(ctx.alarm, null);
});

test('the old host comes back as a player, and what it still sends as the host is dropped', async (t) => {
  const { room, say, h, a, b, awake, join, host, wait } = await crowned(t);
  await say(h, { t: '_start', round: live, carry: 1 });
  await say(h, { t: '_fit', ms: 50, r: R.CARRY, carry: live, h: 1 });
  await say(a, { t: '_fit', ms: 50, carry: live });
  wait(AWAY_CARRY); awake(h, a, b);
  await room.alarm();
  assert.equal(await host(), A);
  await say(h, { t: 's', n: 7 });   // a snapshot it had on the way
  await say(h, { t: '_start', round: live, carry: 1 });
  await say(h, { t: '_fit', ms: 50, r: R.CARRY, carry: live });
  await say(h, { t: 's', n: 8 });
  assert.equal(a.server.last('s'), undefined);
  await say(h, { t: '_fit', ms: 50 });   // it has heard
  await say(h, { t: 'p', n: 9 });
  assert.deepEqual(a.server.last('p'), { t: 'p', n: 9, from: H });
  // Its page reloads and asks to be the host, as it was: it is let in as a player.
  const again = await join(H, 'Eero', true, 'KISA', L);
  assert.equal(again.refused, null);
  assert.equal(await host(), A);
  assert.equal(again.server.last('peers').host, A);
});

test('everyone gone: the room is kept for whoever comes back, and forgotten after the usual time', async (t) => {
  const { ctx, room, say, h, a, b, drop, join, host, wait } = await crowned(t);
  await say(h, { t: '_start', round: live, carry: 1 });
  await say(h, { t: '_fit', ms: 50, r: R.CARRY, carry: live });
  for (const p of [h, a, b]) await drop(p);
  assert.equal(ctx.alarm, Date.now() + IDLE);
  wait(60e3);
  const back = await join(A, 'Aino', false, 'KISA', L);
  await say(back, { t: '_fit', ms: 50, w: 0, carry: live });
  assert.equal(await host(), H);
  assert.ok(ctx.alarm > Date.now());
  wait(AWAY_CARRY);
  const s = ctx.getWebSockets()[0];
  s.att = { ...s.att, at: Date.now() };
  await room.alarm();
  assert.equal(await host(), A);
});

const preview = {game:'myrskysaari', v:10, max:8, lead:1, watch:1, preview:1, solo:key('e')};
test('a saved world is never listed, a solo game never switched or inherited, even after worker sleep', async t => {
  t.mock.timers.enable({apis:['Date'], now:1e12});
  const {ctx,room,join} = setup();
  const h = await join(H,'A',true,'KISA',{...preview,v:13});
  assert.ok((await join(A,'B')).refused);
  assert.ok((await join(A,'B',false,'KISA',{preview:1, expect:key('f')})).refused);
  const a = await join(A,'B',false,'KISA',{preview:1, expect:preview.solo});
  assert.ok(a.server);
  await room.webSocketMessage(h.server, JSON.stringify({t:'_list',on:true,pub:true}));
  assert.equal((await room.load()).listed, true); // its own round is not a saved world (#1024)
  for (const [game, v] of current.filter(([g]) => g === 'palikkamaa' || g === 'last-signal')) {
    const w = setup(), own = await w.join(H,'A',true,'KISA',{...preview,game,v});
    await w.room.webSocketMessage(own.server, JSON.stringify({t:'_list',on:true,pub:true}));
    assert.ok(!(await w.room.load()).listed, game);
  }
  assert.ok((await join(H,'A',true,'KISA',{game:'other',v:1})).refused);
  h.server.close(1006,'');
  await room.webSocketClose(h.server);
  t.mock.timers.tick(AWAY + 1);
  const awake = new Room(ctx,{});
  await awake.alarm();
  assert.ok(!(await awake.load()));
  assert.ok(a.server.closed);
  assert.ok((await join(H,'A',true,'KISA',{...preview,resume:1})).refused);
});

test('only the current solo host can commit a matching roster once', async () => {
  const {room,join} = setup();
  const old = await join(H,'A',true,'KISA',preview);
  const h = await join(H,'A',true,'KISA',preview);
  const a = await join(A,'B',false,'KISA',{preview:1,lead:1});
  const start = {t:'_share',solo:preview.solo,round:'1234567890',ids:[H,A]};
  await room.webSocketMessage(old.server,'{"t":"bye"}');
  await room.webSocketMessage(a.server, JSON.stringify(start));
  await room.webSocketMessage(h.server, JSON.stringify({...start,ids:[H]}));
  assert.equal((await room.load()).solo, preview.solo);
  await room.webSocketMessage(h.server, JSON.stringify(start));
  await room.webSocketMessage(h.server, JSON.stringify({...start,round:'abcdef0123'}));
  assert.equal((await room.load()).first.round, start.round);
  assert.ok(!(await room.load()).solo);
  assert.ok((await join(A,"B",false,"KISA",{invitation:key("f")})).refused);
  assert.ok((await join(A,"B",false,"KISA",{invitation:preview.solo,lead:1})).server);
  await room.webSocketMessage(h.server,'{"t":"bye"}');
  assert.equal((await room.load()).host,A);
});

test('solo replay retains invitations but invalidates old shelf joins', async () => {
  const {room,join} = setup();
  const h = await join(H,'A',true,'KISA',preview);
  const replay = JSON.stringify({t:'_replay',solo:preview.solo,next:key('f')});
  await room.webSocketMessage(h.server,replay);
  assert.equal((await room.load()).solo,key('f'));
  assert.ok((await join(A,'B',false,'KISA',{preview:1,expect:preview.solo})).refused);
  assert.ok((await join(A,'B',false,'KISA',{preview:1,invitation:preview.solo})).server);
});

test('only the owner can resume a replay lost before acknowledgement', async () => {
  const {room,join} = setup();
  await join(H,'A',true,'KISA',preview);
  const retry = {...preview,resume:1,previous:preview.solo,solo:key('f')};
  assert.ok((await join(A,'B',true,'KISA',retry)).refused);
  assert.equal((await room.load()).solo,preview.solo);
  assert.ok((await join(H,'A',true,'KISA',retry)).server);
  assert.ok((await join(H,'A',true,'KISA',retry)).server);
  assert.equal((await room.load()).solo,retry.solo);
  assert.equal((await room.load()).instance,preview.solo);
});

const current = Object.keys(pairs).filter(pair => pairs[pair] === 'current').map(pair => {
  const [game, v] = pair.split('/');
  return [game, Number(v)];
});
for (const [game, v] of current)
test(game + ' binds an approved join and rejoin to one instance, retires an orphaned decision', async () => {
  const {room,ctx,join} = setup();
  const options = {...preview,game,v};
  assert.ok((await join(H,'A',true,'KISA',{...options,v:v-1})).refused);
  const h = await join(H,'A',true,'KISA',options);
  const guest = {game,v,preview:1,lead:1,expect:options.solo};
  assert.ok((await join(A,'B',false,'KISA',guest)).refused);
  guest.approved = H+':'+options.solo;
  assert.ok((await join(A,'B',false,'KISA',{...guest,v:v-1})).refused);
  const a = await join(A,'B',false,'KISA',guest);
  const picture = {t:'pic',round:options.solo,n:1,picture:{sc:[2,1],b:[0,1]}};
  await room.webSocketMessage(a.server,JSON.stringify(picture));
  assert.equal(h.server.last('pic')?.n,undefined);
  await room.webSocketMessage(h.server,JSON.stringify({...picture,to:A}));
  assert.deepEqual(a.server.last('pic').picture,picture.picture);
  await room.webSocketMessage(h.server,JSON.stringify({...picture,n:2,picture:{sc:[2,1],b:[1,2]}}));
  assert.equal(a.server.last('pic').n,2);
  assert.deepEqual(a.server.last('pic').picture.b,[1,2]);
  const terminal = {...picture,n:3,picture:{phase:'done'},result:'Voitto!'};
  await room.webSocketMessage(h.server,JSON.stringify(terminal));
  assert.equal(a.server.last('pic').result,terminal.result);
  await room.webSocketMessage(h.server,JSON.stringify({t:'_wait'}));
  assert.ok(a.server.last('_wait'));
  const race = {t:'race',round:options.solo,n:1};
  const streamsRace = ['aitajuoksu/17','eukonkanto/5'].includes(game+'/'+v);
  await room.webSocketMessage(a.server,JSON.stringify(race));
  assert.equal(h.server.last('race')?.n,undefined);
  await room.webSocketMessage(h.server,JSON.stringify({...race,round:key('f')}));
  assert.equal(a.server.last('race')?.n,undefined);
  await room.webSocketMessage(h.server,JSON.stringify({...race,to:A}));
  assert.equal(a.server.last('race')?.n,streamsRace ? 1 : undefined);
  await room.webSocketMessage(h.server,JSON.stringify({...race,n:2}));
  assert.equal(a.server.last('race')?.n,streamsRace ? 2 : undefined);
  assert.ok((await join(B,'C',false,'KISA',{preview:1,rejoin:options.solo})).refused);
  await room.webSocketMessage(h.server,JSON.stringify({t:'s',round:options.solo,points:10}));
  assert.equal(a.server.last('s').points,10);
  const start = {t:'_share',solo:options.solo,round:'1234567890',ids:[A,H]};
  if (h.server.last('peers').revision) Object.assign(start,{instance:options.solo,revision:h.server.last('peers').revision,roster:[A,H]});
  await room.webSocketMessage(h.server,JSON.stringify({...start,ids:[A,A]}));
  assert.equal((await room.load()).solo,options.solo);
  await room.webSocketMessage(h.server,JSON.stringify(start));
  const awake = new Room(ctx,{});
  assert.deepEqual((await awake.load()).first.players.map(p=>p.id),[A,H]);
  assert.ok((await join(A,'B',false,'KISA',{rejoin:key('f')})).refused);
  assert.ok((await join(A,'B',false,'KISA',{rejoin:options.solo})).server);
  await awake.webSocketMessage(h.server,'{"t":"bye"}');
  assert.equal(await awake.load(),null);
});


test('only the live first meet can recover a lost broadcast after confirmation', async () => {
  const {room,join} = setup();
  const options = {...preview,game:'keihas',v:24};
  const h = await join(H,'A',true,'KISA',options);
  const a = await join(A,'B',false,'KISA',{game:'keihas',v:24,preview:1});
  const round = '1234567890';
  await room.webSocketMessage(h.server,JSON.stringify({t:'_share',solo:options.solo,round,ids:[H,A]}));
  const resume = {game:'keihas',v:24,lead:1,rejoin:options.solo,handoff:options.solo,round};
  for (const bad of [{round:'0000000000'}, {handoff:key('a')}, {rejoin:key('a')}, {v:23}])
    assert.ok((await join(H,'A',true,'KISA',{...resume,...bad})).refused);
  assert.ok((await join(A,'B',true,'KISA',resume)).refused);
  const live = await join(H,'A',true,'KISA',resume);
  const players = (await room.load()).first.players;
  await room.webSocketMessage(live.server,JSON.stringify({t:'_start',round,players}));
  assert.deepEqual(a.server.last('_start').players,players);
  assert.equal((await room.load()).first,undefined);
  assert.ok((await join(H,'A',true,'KISA',resume)).server);
});

test('five Curling phones must agree on membership and the four committed seats', async () => {
  const {room,join} = setup();
  const options = {...preview,game:'curling',v:8,max:4};
  const h = await join(H,'A',true,'KISA',options);
  const roster = [H,A,B,await id('d'),await id('e')];
  for (const player of roster.slice(1))
    assert.ok((await join(player,'Guest',false,'KISA',{watch:1,preview:1,game:'curling',v:8})).server);
  const ids = roster.slice(0,4), round='1234567890';
  const send = m=>room.webSocketMessage(h.server,JSON.stringify(m));
  const share = {t:'_share',solo:options.solo,round,ids,roster};
  for (const wrong of [{roster:undefined},{roster:[...ids,await id('f')]},{ids:ids.slice(1)},
                       {ids:roster.slice(1)},{ids:[H,A,B,A]},{ids:roster}]) {
    await send({...share,...wrong});
    assert.equal((await room.load()).solo,options.solo);
  }
  await send(share);
  const players = (await room.load()).first.players;
  assert.deepEqual(players.map(p=>p.id),ids);
  await send({t:'_start',round,players:[...players].reverse()});
  assert.ok((await room.load()).first);
  await send({t:'_start',round,players});
  assert.equal((await room.load()).first,undefined);
});

for (const [game,v,max] of [['palikkamaa',5,5],['last-signal',21,4]]) {
  for (const change of ['replace','join','drop','commit']) test(game+' saved world consent: '+change, async () => {
    const {room,join} = setup();
    const options = {...preview,game,v,max}, solo = options.solo, round = '1234567890';
    const h = await join(H,'A',true,'KISA',options);
    const roster = [H,A,B,await id('d'),await id('e'),await id('f')];
    const admit = who => join(who,'Guest',false,'KISA',{watch:1,preview:1,game,v});
    let guest;
    for (const who of roster.slice(1)) guest = await admit(who);
    const send = m=>room.webSocketMessage(h.server,JSON.stringify(m));
    const share = {t:'_share',solo,instance:solo,round,ids:roster.slice(0,max),roster};
    await send(share);
    assert.equal((await room.load()).solo,solo);
    const revision = h.server.last('peers').revision;
    await send({...share,revision});
    const {players} = (await room.load()).first;
    for (const t of ['peers','you','_decision']) {
      await room.webSocketMessage(guest.server,JSON.stringify({t, forged:true}));
      assert.ok(!h.server.last(t)?.forged);
    }
    if (change === 'replace') await admit(roster.at(-1));
    if (change === 'join') await admit(await id('1'));
    if (change === 'drop') await room.webSocketMessage(guest.server,'{"t":"bye"}');
    await send({t:'_start',round,players});
    if (change !== 'commit') {
      assert.ok(!guest.server.last('_start'));
      assert.ok(!(await room.load())?.receipt);
      return;
    }
    assert.deepEqual(guest.server.last('_start').players,players);
    const retry = await join(H,'A',true,'KISA',{...options,round,rejoin:solo,resume:1});
    assert.equal(retry.server.last('peers').receipt.round,round);
    await room.webSocketMessage(retry.server,'{"t":"_lobby"}');
    assert.ok(!(await room.load()).receipt);
  });
}

// "Liity kaverin peliin" (#1024): a typed code is asked for its game, and a game started alone can
// be made public.
test('a code tells which game its room plays, and nothing about who is in', async () => {
  const { ROOMS, make } = world(), KISA = make('KISA');
  const ask = async (code) => { const r = await handle(new Request('https://pelit.test/api/rooms/' + code), { ROOMS }); return [r.status, await r.json()]; };
  assert.deepEqual(await ask('KISA'), [404, { error: 'no such room' }]);
  const h = await KISA.join(H, 'Eero', true, 'KISA', { ...preview, game: 'kirkkis', v: 17 });
  assert.deepEqual(await ask('kisa'), [200, { game: 'kirkkis', v: 17 }]);
  await KISA.room.webSocketMessage(h.server, '{"t":"bye"}');
  assert.deepEqual(await ask('KISA'), [404, { error: 'no such room' }]);
});

test('a game started alone is listed while its host keeps it public, a code guest gets in, and closing it clears the list', async () => {
  const { make, list } = world(), KISA = make('KISA');
  const h = await KISA.join(H, 'Eero', true, 'KISA', { ...preview, game: 'kirkkis', v: 17 });
  const say = (s, m) => KISA.room.webSocketMessage(s, JSON.stringify(m));
  assert.deepEqual(await list('kirkkis'), []);
  await say(h.server, { t: '_list', on: true, pub: true });
  assert.deepEqual(await list('kirkkis'), [{ code: 'KISA', v: 17, n: 1, max: 8 }]);
  const a = await KISA.join(A, 'Aino', false, 'KISA', { preview: 1, lead: 1, watch: 1 });
  assert.equal(a.refused, null);
  await say(a.server, { t: '_list', on: false }); // only the host's word counts
  assert.equal((await list('kirkkis'))[0].n, 2);
  await say(h.server, { t: '_list', on: false, pub: false });
  assert.deepEqual(await list('kirkkis'), []);
  await say(h.server, { t: '_list', on: true, pub: true });
  await say(h.server, { t: 'bye' });
  assert.deepEqual(await list('kirkkis'), []);
});

test('a slowly arriving message to the list does not undo another room\'s', async () => {
  const { ROOMS, list } = world();
  const told = (code) => ({ code, entry: { game: 'pallo', v: 1, n: 1, max: 5 } });
  const tell = (body) => ROOMS.get('lobby').fetch({ method: 'POST', url: 'https://rooms/lobby', headers: new Headers(), json: () => body });
  let arrive;
  const slow = tell(new Promise((done) => { arrive = () => done(told('KISA')); }));
  await new Promise(setImmediate);
  await tell(told('PELI'));
  arrive();
  await slow;
  assert.deepEqual((await list('pallo')).map((r) => r.code).sort(), ['KISA', 'PELI']);
});

test('Taival sends only current town poses and retires old socket identities', async () => {
  const { Town } = await import('../../rooms/taival.js');
  let open = true;
  const town = new Town(() => open);
  const connect = () => {
    const socket = new FakeSocket();
    town.join(socket);
    socket.pose = (...args) => socket.messageHandler({data:JSON.stringify(args)});
    return socket;
  };
  const a = connect(), b = connect();
  try {
    a.pose(1,1,0,6,8,2);
    b.pose(1,1,0,7,9,3);
    town.broadcast();
    assert.deepEqual(a.sent,[[[2,7,9,3]]]);
    assert.deepEqual(b.sent,[[[1,6,8,2]]]);
    b.pose(1,1,0,8,9,1);
    assert.ok(b.closed);
    b.pose(1,2,0,9,9,1);
    town.broadcast();
    assert.deepEqual(a.sent.at(-1),[]);
    for (const data of ['bad','x'.repeat(97),'[1,2,0,5,5,1,123]','[2,1,0,1,0,1]','null','[]','[4,1,3,0,1,1,1]',
                        '[2,1,43,0,1,1,1]','[2,1,3,256,1,1,1]','[2,1,3,0,-257,1,1]','[2,1,3,0,1,16384,1]','[2,1,3,0,1,1,0]',
                        '[2,1,3,0,1,1.5,1]','[2,1,3,0,1,1,1,1]','[3,1,3,0,1,1,1]',
                        '[1,1,1,1,1,1]','[1,1,0,24,1,1]','[1,1,0,1,-1,1]','[1,1,0,1,1,5]']) {
      const bad = connect();
      bad.messageHandler({data});
      assert.ok(bad.closed);
    }
    const fast = connect();
    for (let i=1;i<=15;i++) fast.pose(1,i,0,5,5,1);
    assert.ok(fast.closed);
    const stale = connect(), slow = connect();
    town.players.get(stale).seen -= 7000;
    slow.bufferedAmount = 10000;
    town.broadcast();
    assert.ok(stale.closed && slow.closed);
    open = false;
    town.broadcast();
    assert.ok(a.closed);
    assert.equal(town.timer,null);
    assert.equal(town.accept().status,503);
  } finally {
    for (const socket of town.players.keys()) town.drop(socket);
  }
});

test('Taival friends meet on every map, and older versions in the home town', async () => {
  const { Town } = await import('../../rooms/taival.js');
  const town = new Town(() => true);
  const connect = name => {
    const socket = new FakeSocket();
    town.join(socket,name);
    let seq = 0;
    socket.say = (...args) => socket.messageHandler({data:JSON.stringify(args)});
    socket.at = (...pose) => socket.say(2,++seq,...pose);
    return socket;
  };
  const last = socket => { town.broadcast(); return socket.sent.at(-1); };
  try {
    const old = connect(), a = connect('Äijä'), b = connect();
    old.say(1,1,0,6,8,2);
    a.at(3,0,100,-9,4);
    b.at(3,19,100,40,4);
    // The home town is one place for both versions, outside the old version's area only for the new one.
    assert.deepEqual(last(a),['3,0',[[1,96,128,2,'']]]);
    assert.deepEqual(old.sent.at(-1),[]);
    a.at(3,0,100,129,4);
    assert.deepEqual(last(old),[[2,6,8,4]]);
    assert.deepEqual(b.sent.at(-1),['3,19',[]]);
    a.at(3,19,8,40,1);
    assert.deepEqual(last(b),['3,19',[[2,8,40,1,'Äijä']]]);
    assert.deepEqual(old.sent.at(-1),[]);
    a.at(4,19,8,40,1); // the same number in another group is another place
    assert.deepEqual(last(b),['3,19',[]]);
  } finally {
    for (const socket of town.players.keys()) town.drop(socket);
  }
});

test('A Taival nickname comes through the site to the shared world, cleaned', async () => {
  const { room } = setup();
  room.world = { budget:{ reserve:() => true, check:() => 'ok' } };
  const env = { ROOMS:{ idFromName:name => name, get:() => room } };
  for (const query of ['?name=%C3%84ij%C3%A4%20%26%0A%20Co','?name='+'x'.repeat(17),'']) {
    const request = new Request('https://pelit.test/api/taival/town'+query,{headers:{upgrade:'websocket',origin:'https://pelit.test'}});
    assert.equal((await handle(request,env)).status,101);
  }
  const { players } = room.liveTown;
  assert.deepEqual(Array.from(players.values(),player => player.name),['Äijä & Co','','']);
  for (const socket of players.keys()) room.liveTown.drop(socket);
});

async function battleTown(t) {
  const { Town } = await import('../../rooms/taival.js');
  const town = new Town(() => true);
  t.after(() => { for (const socket of town.players.keys()) town.drop(socket); });
  const players = [1,2,3].map(id => {
    const s = new FakeSocket();
    town.join(s,'Kai');
    s.say = (...args) => s.messageHandler({data:JSON.stringify(args)});
    s.pose = (token=1,map=4) => s.say(18,town.players.get(s).sequence+1,5,map,0,0,2,token);
    s.invite = (request=1,target=2,token=1) => s.say('invite',request,'battle',token,target,token);
    s.pose();
    return s;
  });
  const [a,b] = players;
  function start() {
    a.invite();
    const id = a.sent.at(-1)[2];
    b.say('accept',id);
    a.say('ready',id);
    assert.deepEqual(b.sent.at(-1),['pair','prepare',id,1]);
    b.say('ready',id);
    for (const s of [a,b]) assert.deepEqual(s.sent.at(-1),['pair','start',id]);
    return id;
  }
  return {town,players,start};
}

test('Taival reserves two available walkers once, even with crossed requests and identical names', async t => {
  const {town,players:[a,b,c]} = await battleTown(t);
  a.invite();
  const id = a.sent.at(-1)[2];
  assert.deepEqual(b.sent.at(-1),['pair','invite',id,'Kai',1]);
  b.invite(2,1);
  c.invite(3);
  assert.deepEqual(b.sent.at(-1),['pair','busy',2]);
  assert.deepEqual(c.sent,[['pair','busy',3]]);
  a.say('withdraw',1);
  assert.deepEqual(b.sent.at(-1),['pair','end',id,0]);
  a.pose(2);
  b.pose(2);
  a.invite(4);
  assert.deepEqual(a.sent.at(-1),['pair','busy',4]);
  a.invite(5,2,2);
  const next = a.sent.at(-1)[2];
  b.say('accept',id);
  a.say('cancel',id);
  a.say('withdraw',1);
  b.say('accept',next);
  assert.deepEqual(a.sent.at(-1),['pair','prepare',next,0]);
  b.pose(2,5);
  assert.deepEqual(a.sent.at(-1),['pair','end',next,0]);
  assert.equal(town.players.get(b).pair,null);
});

test('Taival rejects unavailable players, expires requests and cancels on preparation failure', async t => {
  const {town,players:[a,b,c]} = await battleTown(t);
  b.pose(0);
  a.invite();
  assert.deepEqual(a.sent.at(-1),['pair','busy',1]);
  c.invite(2,1);
  town.players.get(a).pair.deadline = 0;
  a.say('accept',c.sent.at(-1)[2]);
  assert.equal(a.sent.at(-1)[1],'end');
  a.pose(2);
  b.pose(2);
  a.invite(3,2,2);
  b.say('accept',b.sent.at(-1)[2]);
  town.players.get(a).pair.deadline = 0;
  town.broadcast();
  assert.equal(town.players.get(b).pair,null);
});

function trialTeam(side) {
  const team = new Uint8Array(200);
  team[32] = team[44] = 1;
  team[52] = 10;
  team[28] = 12;
  team[84] = 50;
  for (let p=86;p<100;p+=2) team[p] = 30;
  team.fill(77,8,18);
  const header = new Uint8Array(32);
  header.set([1,2,1]);
  return [header,team,new Uint8Array(200),new Uint8Array(200)].map((b,i) => TaivalBlocks.clean(side,i+1,b));
}

for (const end of ['confirm','disconnect','disagree','lag']) {
  test('Taival confirms only two live matching reports, '+end, async t => {
    const {town,players:[a,b,c],start} = await battleTown(t);
    const id = start(), teams = [trialTeam(0),trialTeam(1)];
    for (let i=0;i<4;i++) for (const [side,s] of [a,b].entries()) {
      s.say('data',id,i+1,[teams[side][i]]);
      assert.deepEqual(a.sent.at(-1),b.sent.at(-1));
    }
    const result = end==='confirm' ? 3 : 1;
    a.say('data',id,5,[btoa(String.fromCharCode(0,0,0,0,4,0,0,0,55,result,0,0))]);
    a.say('result',id,result);
    a.say('result',id,result);
    assert.equal(a.sent.at(-1)[1],'data');
    assert.equal(c.sent.length,0);
    if (end==='disconnect') b.closeHandler();
    else {
      if (end==='lag') town.players.get(a).seen -= 6600;
      b.say('result',id,end==='disagree' ? 2 : result);
    }
    assert.deepEqual(a.sent.at(-1),['pair','end',id,end==='confirm' ? 3 : 0]);
    b.closeHandler();
    assert.equal(a.sent.filter(m => m[1]==='end').length,1);
  });
}

test('Taival ignores an in-flight team block after the other player leaves', async t => {
  const {town,players:[a,b],start} = await battleTown(t);
  const id = start();
  a.say('data',id,1,[trialTeam(0)[0]]);
  b.say('data',id,1,[trialTeam(1)[0]]);
  b.say('cancel',id);
  a.say('data',id,2,[trialTeam(0)[1]]);
  assert.ok(town.players.has(a));
  assert.deepEqual(a.sent.at(-1),['pair','end',id,0]);
  a.pose(2);
  assert.equal(town.players.get(a).ready,2);
  a.messageHandler({data:JSON.stringify([18,3,5,4,0,0,2,3]).padEnd(97)});
  assert.ok(a.closed);
});

test('Taival sends anonymous team records and rejects unsafe link fields before delivery', async () => {
  await import('../../rooms/taival.js');
  const {clean,stream,party} = TaivalBlocks;
  const team = trialTeam(0);
  const bytes = Uint8Array.from(atob(team[1]),c=>c.charCodeAt(0));
  assert.deepEqual([...bytes.slice(4,8)],[1,0,0,0]);
  assert.ok(bytes.slice(8,18).every(n=>n===255));
  assert.equal(bytes[84],50);
  bytes[86] = 0;
  assert.throws(()=>party(bytes,0,1));
  bytes[86] = 10;
  bytes[32] ^= 1;
  assert.throws(()=>clean(0,2,bytes));
  assert.throws(()=>stream()(0,2,team[1]));
  const read = stream();
  read(0,1,team[0]);
  assert.throws(()=>read(0,2,team[1]));
  const command = (...data)=>Uint8Array.of(0,1,0,1,data.length,0,0,0,...data);
  assert.throws(()=>clean(1,5,command(6,0,0,0)));
  assert.throws(()=>clean(0,5,command(3,0,0,0,0,0,0,0)));
  assert.throws(()=>clean(0,5,command(52,28,0,0,0,0,0,0)));
  assert.throws(()=>clean(0,5,command(2,42,0,255,255,0,0,0)));
  const message = command(16,...Array(71).fill(0));
  message.set([253,2,1,0,255,100],28);
  clean(0,5,message);
  assert.deepEqual([...message.subarray(28,34)],[253,2,1,0,255,0]);
  for (const text of [[253,0,209,0,0,210,0,255],[69,8,255,255,255,255,255,255]]) {
    message.set([...text,99],28);
    const encoded = clean(0,5,message);
    assert.deepEqual([...message.subarray(28,29+text.length)],[...text,0]);
    assert.equal(clean(0,5,message),encoded);
  }
  message.set([69,9,255,255,255,255,255],28);
  clean(0,5,message);
  assert.deepEqual([...message.subarray(28,31)],[255,0,0]);
  const turn = stream(), other = trialTeam(1);
  for (let i=0;i<4;i++) {
    turn(0,i+1,team[i]);
    turn(1,i+1,other[i]);
  }
  turn(0,5,clean(0,5,command(6,0,0,0)));
  assert.throws(()=>turn(0,6,clean(0,6,command(6,0,0,0))));
});

for (const fault of ['gap','payload','role','overflow','budget']) {
  test('Taival closes a bad sender and releases the peer on '+fault, async t => {
    const {town,players:[a,b],start} = await battleTown(t);
    const id = start();
    if (fault==='budget') town.reserve = ()=>false;
    if (fault==='role') a.say('accept',id);
    else a.say('data',id,fault==='gap' ? 2 : 1,
      fault==='overflow' ? Array(17).fill('') : [fault==='payload' ? 'AA==' : trialTeam(0)[0]]);
    assert.ok(a.closed);
    assert.deepEqual(b.sent.at(-1),['pair','end',id,0]);
    assert.equal(town.players.get(b).pair,null);
  });
}

test('Taival refuses an acceptance with extra fields before starting preparation', async t => {
  const {players:[a,b]} = await battleTown(t);
  a.invite();
  const id = a.sent.at(-1)[2];
  b.say('accept',id,0);
  assert.ok(b.closed);
  assert.deepEqual(a.sent.at(-1),['pair','end',id,0]);
  assert.ok(!a.sent.some(m => m[1]==='prepare'));
});

function tradeRecord(kind=64,item=0,edit=()=>{}) {
  const b = Buffer.alloc(100);
  b.fill(187,8,18);
  b[18] = b[19] = 2;
  b.fill(188,20,27);
  b.writeUInt16LE(kind,32);
  b.writeUInt16LE(item,34);
  b[44] = b[52] = 1;
  b[84] = 20;
  b[85] = 255;
  for (let i=86;i<100;i+=2) b[i] = 45;
  edit(b);
  let sum = 0;
  for (let i=32;i<80;i+=2) sum += b.readUInt16LE(i);
  b.writeUInt16LE(sum&65535,28);
  return b.toString('base64');
}

test('Taival checks the whole record, held items and unlocks before trading',async()=>{
  await import('../../rooms/taival.js');
  const {inspect,preview} = TaivalTrade;
  const evolve = (n,item,national=false)=>preview(inspect(tradeRecord(n,item),national),national);
  assert.equal(evolve(64,0),65);
  assert.equal(evolve(93,195),0);
  assert.equal(evolve(95,199,true),208);
  assert.equal(evolve(61,187,true),186);
  assert.equal(evolve(117,201,true),230);
  assert.equal(evolve(137,218,true),233);
  for (const [kind,item] of [[95,199],[208,0],[252,0],[0,0],[412,0],[1,121],[1,132],[1,339]]) {
    assert.throws(()=>evolve(kind,item));
  }
  for (const [p,v] of [[8,252],[26,253],[18,1],[19,6],[75,64],[44,0],[45,3],[85,0],[84,101],[86,46],[90,0]]) {
    assert.throws(()=>inspect(tradeRecord(1,0,b=>b[p]=v),true));
  }
  const bad = Buffer.from(tradeRecord(),'base64');
  bad[28]++;
  assert.throws(()=>inspect(bad.toString('base64'),true));
  assert.throws(()=>inspect(tradeRecord().slice(1),true));
});

for (const fault of ['none','preview','salt']) {
  test('Taival resets approval on changes and verifies both reveals privately, fault '+fault,async t=>{
    const {town,players:[a,b,c]} = await battleTown(t);
    clearInterval(town.timer);   // positions go out every 0.1 s, and a busy machine takes longer than that here
    const {bindTrade,exchange} = await import('../../rooms/trading.js');
    a.say('invite',1,'trade',1,2,1);
    assert.equal(a.sent.at(-1)[1],'busy');
    for (const s of [a,b]) s.say(19,2,5,4,0,0,2,2);
    a.say('invite',2,'trade',2,2,2);
    const pair = town.players.get(a).pair, {id,trade,seats} = pair;
    b.say('accept',id);
    const records = [];
    for (const i of [0,1]) {
      const ticket = seats[i].ticket;
      assert.deepEqual([a,b][i].sent.at(-1),['pair','prepare',id,i,trade,ticket]);
      const binding = {action:'bind',trade,ticket,profile:'p'+i,base:1,stamp:'s'};
      assert.equal(bindTrade(town,{...binding,ticket:'bad'}).status,409);
      if (i) assert.equal(bindTrade(town,{...binding,profile:'p0'}).status,409);
      assert.ok(bindTrade(town,binding).ok);
      await exchange(town,pair,i,['prepared',id,true]);
      records.push([i,tradeRecord(64+i),TaivalTrade.nonce()]);
    }
    const offer = async i=>{
      const hash = await TaivalTrade.commit(trade,i,...records[i]);
      const values = TaivalTrade.inspect(records[i][1],true);
      if (i && fault==='preview') values[2]++;
      await exchange(town,pair,i,['offer',id,hash,values]);
    };
    await offer(0);
    await offer(1);
    const old = pair.round;
    a.say('confirm',id,old);
    b.say('change',id);
    await offer(1);
    a.say('confirm',id,old);
    b.say('confirm',id,pair.round);
    assert.equal(a.sent.at(-1)[1],'offers');
    assert.ok(!JSON.stringify(a.sent).includes(records[1][1]));
    a.say('confirm',id,pair.round);
    assert.equal(b.sent.at(-1)[1],'reveal');
    await exchange(town,pair,0,['record',id,pair.round,records[0]]);
    assert.equal(b.sent.at(-1)[1],'reveal');
    if (fault==='salt') records[1][2] = TaivalTrade.nonce();
    await exchange(town,pair,1,['record',id,pair.round,records[1]]);
    for (const [i,s] of [a,b].entries()) {
      if (fault==='none') assert.deepEqual(s.sent.at(-1),['pair','incoming',id,records[1-i]]);
      else assert.equal(s.sent.at(-1)[1],'end');
    }
    assert.deepEqual(c.sent,[]);
  });
}
