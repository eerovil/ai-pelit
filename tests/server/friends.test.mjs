// Friends (#324): server/api.js on SQLite with the migrations.
import test from 'node:test';
import assert from 'node:assert/strict';
import { handle, pidOf, FRIENDS_MAX, ASKS_PER_HOUR, INVITES_PER_HOUR, PLAYING_FOR } from '../../server/api.js';
import { makeD1 } from './d1.mjs';
import { readFileSync } from 'node:fs';

// Kameleontti's one version, from the list the server itself reads.
const KAM = +Object.keys(JSON.parse(readFileSync(new URL('../../rooms/solo.json', import.meta.url))))
  .find(k => k.startsWith('kameleontti/')).split('/')[1];

const ADMIN = { 'x-admin-key': 'avain' };
const A = 'a'.repeat(32), B = 'b'.repeat(32), C = 'c'.repeat(32);
const PA = await pidOf(A), PB = await pidOf(B), PC = await pidOf(C);

function setup(origin = 'https://pelit.test') {
  const env = { DB: makeD1(), ADMIN_KEY: 'avain' };
  const call = async (method, path, body, headers = {}) => {
    const init = { method, headers: { 'content-type': 'application/json', ...headers } };
    if (body !== undefined) init.body = JSON.stringify(body);
    const res = await handle(new Request(origin + path, init), env);
    return { status: res.status, body: await res.json() };
  };
  const player = async (id, name, status) => {
    await call('POST', '/api/players', { id, name });
    if (status) await call('POST', '/api/admin/players', { id, name, status }, ADMIN);
  };
  const state = async (id) => (await call('GET', `/api/friends?player=${id}`)).body;
  const ask = (id, to) => call('POST', '/api/friends/requests', { player: id, to });
  const answer = (id, from, yes) => call('POST', '/api/friends/requests/answer', { player: id, from, yes });
  return { env, call, player, state, ask, answer };
}

test('a pid is a hash of the secret id, and no answer carries a secret id', async () => {
  assert.match(PA, /^[a-f0-9]{32}$/);
  assert.notEqual(PA, A);
  const { player, state, ask, answer, call } = setup();
  await player(A, 'Aino'); await player(B, 'Bertta');
  await ask(A, PB); await answer(B, PA, true);
  await call('POST', '/api/presence', { player: B, game: 'pilkki', version: 2 });
  for (const s of [await state(A), await state(B)]) {
    const text = JSON.stringify(s);
    assert.equal(text.includes(A) || text.includes(B), false);
  }
});

test('one asks, the other accepts, and both are friends; or declines and nothing is left', async () => {
  const { player, state, ask, answer, call } = setup();
  await player(A, 'Aino'); await player(B, 'Bertta');
  assert.deepEqual((await ask(A, PB)).body, { ok: true, friends: false });
  assert.deepEqual((await state(A)).asked, [PB]);
  assert.deepEqual((await state(B)).requests, [{ pid: PA, name: 'Aino' }]);
  assert.equal((await answer(B, PA, true)).status, 200);
  const a = await state(A), b = await state(B);
  assert.deepEqual(a.friends.map((f) => [f.pid, f.name, f.now]), [[PB, 'Bertta', false]]);
  assert.deepEqual(b.friends.map((f) => f.name), ['Aino']);
  assert.deepEqual([a.asked, b.requests], [[], []]);
  // Asking a friend again changes nothing.
  assert.deepEqual((await ask(B, PA)).body, { ok: true, friends: true });
  // Removed both ways.
  await call('DELETE', '/api/friends', { player: B, pid: PA });
  assert.deepEqual([(await state(A)).friends, (await state(B)).friends], [[], []]);
  // Declined: Bertta no longer sees it, and Aino still sees only "asked", even when she asks again.
  await ask(A, PB);
  await answer(B, PA, false);
  assert.deepEqual([(await state(A)).asked, (await state(B)).requests, (await state(B)).friends], [[PB], [], []]);
  assert.deepEqual((await ask(A, PB)).body, { ok: true, friends: false });
  assert.deepEqual((await state(B)).requests, []);
  // If Bertta changes her mind and asks Aino herself, they are friends at once.
  assert.deepEqual((await ask(B, PA)).body, { ok: true, friends: true });
  assert.deepEqual([(await state(A)).asked, (await state(A)).friends.map((f) => f.name)], [[], ['Bertta']]);
});

test('two phones asking each other are friends at once', async () => {
  const { player, state, ask } = setup();
  await player(A, 'Aino'); await player(B, 'Bertta');
  await ask(A, PB);
  assert.deepEqual((await ask(B, PA)).body, { ok: true, friends: true });
  assert.deepEqual((await state(A)).friends.map((f) => f.name), ['Bertta']);
});

test('a request may wait for a phone the server does not know yet', async () => {
  const { player, state, ask, answer } = setup();
  await player(A, 'Aino');
  await ask(A, PC);
  assert.deepEqual((await state(C)).requests, [{ pid: PA, name: 'Aino' }]);
  assert.equal((await answer(C, PA, true)).status, 403); // C has no nickname yet
  await player(C, 'Ceci');
  assert.equal((await answer(C, PA, true)).status, 200);
  assert.deepEqual((await state(A)).friends.map((f) => f.name), ['Ceci']);
});

test('friends need a nickname that is not rejected; a pending one is fine', async () => {
  const { player, state, ask, answer } = setup();
  assert.equal((await ask(A, PB)).status, 403);
  await player(A, 'Aino', 'rejected');
  assert.equal((await ask(A, PB)).status, 403);
  await player(B, 'Bertta');
  assert.equal((await ask(B, PB)).status, 400); // not yourself
  await ask(B, PA);
  assert.deepEqual((await state(A)).requests, [{ pid: PB, name: 'Bertta' }]);
  assert.equal((await answer(A, PB, true)).status, 403);
  // A rejected player's requests and friendship do not show.
  await player(C, 'Ceci');
  await ask(C, PB); await answer(B, PC, true);
  await player(C, 'Ceci', 'rejected');
  assert.deepEqual((await state(B)).friends, []);
});

test('limits: asks an hour, friends per phone', async () => {
  const { player, ask, env } = setup();
  await player(A, 'Aino');
  for (let i = 0; i < ASKS_PER_HOUR; i++) assert.equal((await ask(A, await pidOf(String(i).padStart(32, "0")))).status, 200);
  assert.equal((await ask(A, PB)).status, 429);
  env.DB.raw.exec('DELETE FROM friend_requests');
  for (let i = 0; i < FRIENDS_MAX; i++) env.DB.raw.prepare('INSERT INTO friends (a, b, at) VALUES (?, ?, ?)').run(A, String(i + 100).padStart(32, 'f'), 'x');
  assert.equal((await ask(A, PB)).status, 409);
});

test('now playing: what a friend plays, and when it was last seen', async () => {
  const { player, state, ask, answer, call, env } = setup();
  await player(A, 'Aino'); await player(B, 'Bertta');
  assert.equal((await call('POST', '/api/presence', { player: C })).status, 404);
  assert.equal((await call('POST', '/api/presence', { player: B, game: 'Pilkki', version: 2 })).status, 400);
  await ask(A, PB); await answer(B, PA, true);
  const got = (await call('POST', '/api/presence', { player: B, game: 'pilkki', version: 2 })).body;
  assert.deepEqual(got.friends.map((f) => f.name), ['Aino']); // the answer is the phone's own state
  let f = (await state(A)).friends[0];
  assert.deepEqual([f.game, f.version, f.now], ['pilkki', 2, true]);
  await call('POST', '/api/presence', { player: B });
  f = (await state(A)).friends[0];
  assert.deepEqual([f.game, f.version, f.now], [null, null, true]); // on the shelf
  env.DB.raw.prepare('UPDATE presence SET at = ?').run(new Date(Date.now() - PLAYING_FOR - 1000).toISOString());
  f = (await state(A)).friends[0];
  assert.equal(f.now, false);
  assert.ok(f.at);
});

test('invites go only to a friend, one per pair, and go away when answered or old', async () => {
  const { player, state, ask, answer, call, env } = setup();
  await player(A, 'Aino'); await player(B, 'Bertta'); await player(C, 'Ceci');
  const inv = (id, to, room = 'KISA') => call('POST', '/api/invites', { player: id, to, game: 'pilkki', version: 2, room });
  assert.equal((await inv(A, PB)).status, 403);
  await ask(A, PB); await answer(B, PA, true);
  assert.equal((await inv(A, PB, 'kisa')).status, 400);
  assert.equal((await inv(A, PB)).status, 200);
  assert.equal((await inv(A, PB, 'LAMA')).status, 200);
  const got = (await call('POST', '/api/presence', { player: B })).body.invites;
  assert.equal(got.length, 1);
  assert.deepEqual({ ...got[0], id: 0 }, { id: 0, from: PA, name: 'Aino', game: 'pilkki', version: 2, room: 'LAMA' });
  // Someone else cannot answer it.
  await call('POST', `/api/invites/${got[0].id}/answer`, { player: C });
  assert.equal((await state(B)).invites.length, 1);
  await call('POST', `/api/invites/${got[0].id}/answer`, { player: B });
  assert.deepEqual((await state(B)).invites, []);
  await inv(A, PB);
  env.DB.raw.prepare('UPDATE invites SET at = ?').run(new Date(Date.now() - 11 * 60e3).toISOString());
  assert.deepEqual((await state(B)).invites, []);
});

test('a declined request goes away after a week, and can then be asked again', async () => {
  const { player, state, ask, answer, env } = setup();
  await player(A, 'Aino'); await player(B, 'Bertta');
  await ask(A, PB); await answer(B, PA, false);
  env.DB.raw.prepare('UPDATE friend_requests SET at = ?').run(new Date(Date.now() - 8 * 864e5).toISOString());
  assert.deepEqual((await state(A)).asked, []);
  await ask(A, PB);
  assert.deepEqual((await state(B)).requests, [{ pid: PA, name: 'Aino' }]);
});

test('accepting twice at once, or answering a request already answered, is harmless', async () => {
  const { player, state, ask, answer } = setup();
  await player(A, 'Aino'); await player(B, 'Bertta');
  await ask(A, PB);
  const both = await Promise.all([answer(B, PA, true), answer(B, PA, true)]);
  assert.ok(both.some((r) => r.status === 200));
  assert.ok(both.every((r) => r.status === 200 || r.status === 404));
  assert.deepEqual((await state(A)).friends.map((f) => f.name), ['Bertta']);
  assert.equal((await answer(B, PA, false)).status, 404);
  assert.deepEqual((await state(A)).friends.map((f) => f.name), ['Bertta']);
});

test('the hourly limits count what was sent, also after it was accepted, answered or replaced', async () => {
  const { player, ask, answer, call, env } = setup();
  await player(A, 'Aino');
  // Thirty asks, each accepted at once: the requests are gone, but the next ask is still refused.
  for (let i = 0; i < ASKS_PER_HOUR; i++) {
    const id = String(i + 100).padStart(32, 'e');
    env.DB.raw.prepare("INSERT INTO players (id, name, status, created_at, updated_at, pid) VALUES (?, ?, 'approved', 'x', 'x', ?)")
      .run(id, 'P' + i, await pidOf(id)); // past the new-name limits of server/api.js
    assert.equal((await ask(A, await pidOf(id))).status, 200);
    assert.equal((await answer(id, PA, true)).status, 200);
  }
  await player(B, 'Bertta');
  assert.equal((await ask(A, PB)).status, 429);
  // Bertta asks Aino; Aino asking back would make them friends, but it is an ask too.
  assert.equal((await ask(B, PA)).status, 200);
  assert.equal((await ask(A, PB)).status, 429);
  // An hour later Aino may ask again.
  env.DB.raw.prepare('UPDATE friend_sends SET at = ?').run(new Date(Date.now() - 3601e3).toISOString());
  assert.deepEqual((await ask(A, PB)).body, { ok: true, friends: true });
  // Invites: replacing the same friend's invite, or the friend answering it, still counts.
  const inv = () => call('POST', '/api/invites', { player: A, to: PB, game: 'pilkki', version: 2, room: 'KISA' });
  for (let i = 0; i < INVITES_PER_HOUR; i++) {
    assert.equal((await inv()).status, 200);
    const got = (await call('POST', '/api/presence', { player: B })).body.invites;
    if (i % 2) await call('POST', `/api/invites/${got[0].id}/answer`, { player: B });
  }
  assert.equal((await inv()).status, 429);
});

test('the friend list: playing a game first, then browsing the shelf, then the rest', async () => {
  const { player, ask, answer, call, state, env } = setup();
  const D = 'd'.repeat(32), E = 'e'.repeat(32);
  await player(A, 'Aino'); await player(B, 'Bertta'); await player(C, 'Ceci'); await player(D, 'Daniel'); await player(E, 'Eeva');
  for (const id of [B, C, D, E]) { await ask(id, PA); await answer(A, await pidOf(id), true); }
  await call('POST', '/api/presence', { player: B }); // browsing the shelf
  await call('POST', '/api/presence', { player: E, game: 'pilkki', version: 2 });
  await call('POST', '/api/presence', { player: D, game: 'pilkki', version: 2 });
  await call('POST', '/api/presence', { player: C });
  env.DB.raw.prepare('UPDATE presence SET at = ? WHERE player = ?').run(new Date(Date.now() - PLAYING_FOR - 1000).toISOString(), C);
  assert.deepEqual((await state(A)).friends.map((f) => f.name), ['Daniel', 'Eeva', 'Bertta', 'Ceci']);
});

test('each answer tells the phone its own nickname and the admin\'s word on it', async () => {
  const { player, state, call } = setup();
  assert.equal((await state(A)).me, null);
  await player(A, 'Aino');
  assert.deepEqual((await state(A)).me, { name: 'Aino', status: 'pending' });
  await call('POST', '/api/admin/players', { id: A, name: 'Aino', status: 'approved' }, ADMIN);
  assert.deepEqual((await call('POST', '/api/presence', { player: A })).body.me, { name: 'Aino', status: 'approved' });
  await call('POST', '/api/admin/players', { id: A, name: 'Aino', status: 'rejected' }, ADMIN);
  assert.deepEqual((await state(A)).me, { name: 'Aino', status: 'rejected' });
});

test('the room a friend is in: only to a friend, only while it is there (#869)', async () => {
  const { player, state, ask, answer, call, env } = setup();
  await player(A, 'Aino'); await player(B, 'Bertta'); await player(C, 'Ceci');
  await ask(A, PB); await answer(B, PA, true);
  await ask(C, PB); // asked, not accepted
  const say = (more) => call('POST', '/api/presence', { player: B, game: 'pilkki', version: 2, ...more });
  const room = async () => (await state(A)).friends[0].room;
  assert.equal((await say({ room: 'KISA' })).status, 200);
  assert.equal(await room(), 'KISA');
  assert.equal(JSON.stringify(await state(C)).includes('KISA'), false);
  env.DB.raw.prepare('UPDATE presence SET at = ?').run(new Date(Date.now() - PLAYING_FOR - 1000).toISOString());
  assert.equal(await room(), null); // not heard of for a while
  await say({ room: 'kisa1' });
  assert.equal(await room(), null); // not a code
  await say({ room: 'KISA' }); await say({});
  assert.equal(await room(), null); // left the room, or an older page
  await call('POST', '/api/presence', { player: B, room: 'KISA' });
  assert.equal(await room(), null); // on the shelf
  await say({ room: 'KISA' });
  await call('DELETE', '/api/friends', { player: A, pid: PB });
  assert.equal(JSON.stringify(await state(A)).includes('KISA'), false);
});

function soloSetup(origin) {
  const api = setup(origin);
  api.env.ASSETS = {fetch: async () => Response.json({games:[
    {slug:'myrskysaari', room:{max:8}, solo:[10,12], versions:[{n:10},{n:12}]},
    {slug:'kameleontti', room:{max:8}, solo:[KAM], versions:[{n:KAM-1},{n:KAM}]}
  ]})};
  return api;
}

test('only current friends can request the live solo session, cancel it or follow its room', async () => {
  const { player, ask, answer, call, state, env } = soloSetup();
  await player(A, 'Aino'); await player(B, 'Bertta'); await player(C, 'Cilla');
  await ask(A, PB); await answer(B, PA, true);
  const solo = '1'.repeat(32), ticket = '2'.repeat(32);
  const host = (extra = {}) => call('POST', '/api/presence', {player: A, game:'myrskysaari', version:12, solo, ...extra});
  let revision = 0;
  const join = (extra = {}) => call('POST', '/api/friends/watch', {player:B, to:PA, solo, ticket, revision, ...extra});
  for (const extra of [{phase:'full'}, {phase:'away'}, {version:9}, {solo:null}]) {
    await host(extra);
    assert.equal((await join()).status,409);
  }
  await host();
  assert.equal((await state(B)).friends[0].solo, solo);
  assert.equal((await join({player:C})).status, 409);
  assert.equal((await join({solo:ticket})).status, 409);
  assert.equal((await join()).status, 200);
  assert.equal((await join()).status, 200);
  assert.equal((await host()).body.wanted, solo);
  await join({cancel:true, ticket:solo});
  assert.equal((await host()).body.wanted, solo);
  await join({cancel:true});
  assert.ok(!(await host()).body.wanted);
  revision++;
  await join();
  env.DB.raw.prepare("UPDATE presence SET wanted_at = '2000'").run();
  assert.ok(!(await host()).body.wanted);
  revision++;
  await join({ticket:'3'.repeat(32)});
  await host({room:'ABCD'});
  assert.equal((await state(B)).friends[0].room, 'ABCD');
  assert.equal((await state(B)).friends[0].solo, solo);
  await host({solo:null});
  assert.equal((await join()).status, 409);
  await host();
  env.DB.raw.prepare("UPDATE presence SET at = '2000'").run();
  assert.equal((await join()).status, 409);
  await host();
  revision++;
  assert.equal((await join()).status,200);
  await call('DELETE','/api/friends',{player:B,pid:PA});
  assert.ok(!(await host()).body.wanted);
  assert.equal((await join()).status, 409);
});

test('cancel overtakes creation, and only the matching live request can resolve at results', async () => {
  const {player, ask, answer, call, state} = soloSetup();
  await player(A,'Aino'); await player(B,'Bertta');
  await ask(A,PB); await answer(B,PA,true);
  const solo = '4'.repeat(32), ticket = '5'.repeat(32);
  const host = (seq, extra={}) => call('POST','/api/presence',{player:A,game:'myrskysaari',version:10,solo,seq,publisher:A,...extra});
  const watch = (extra={}) => call('POST','/api/friends/watch',{player:B,to:PA,solo,ticket,revision:0,...extra});
  await host(1);
  await watch({cancel:true});
  assert.equal((await watch()).status,409);
  const next = {ticket:'6'.repeat(32),revision:1};
  assert.equal((await watch(next)).status,200);
  assert.equal((await watch({...next,resolve:true})).status,409);
  await host(3,{room:'KISA',phase:'results'});
  await host(2,{room:'LAMA'});
  assert.equal((await watch({...next,resolve:true})).body.room,'KISA');
  assert.equal((await watch({revision:2})).status,409);
  await call('DELETE','/api/friends',{player:B,pid:PA});
  await ask(A,PB); await answer(B,PA,true);
  assert.equal((await watch({...next,resolve:true})).status,409);
  assert.equal((await state(B)).friends[0].phase,'results');
});

test('a preview invitation opens only the invited room once', async () => {
  const {player, ask, answer, call, state} = soloSetup();
  await player(A,'Aino'); await player(B,'Bertta');
  await ask(A,PB); await answer(B,PA,true);
  const instance = '4'.repeat(32);
  await call('POST','/api/invites',{player:A,to:PB,game:'myrskysaari',version:10,room:'KISA',instance});
  const [inv] = (await state(B)).invites;
  assert.equal(inv.instance,instance);
  const accept = instance => call('POST','/api/invites/'+inv.id+'/answer',{player:B,instance});
  assert.equal((await accept('6'.repeat(32))).status,409);
  assert.equal((await accept(instance)).status,200);
  assert.equal((await accept(instance)).status,409);
});

test('only accepted watches and confirmed rooms wake their own subscribers', async t => {
  const {player, ask, answer, call} = soloSetup('https://pelit.vilpponen.fi');
  const sent = [];
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(url, 'https://pelipalvelin.vilpponen.fi/join');
    assert.equal(opts.redirect,'manual');
    sent.push(opts.body);
    throw Error('relay offline');
  });
  await player(A,'Aino'); await player(B,'Bertta'); await player(C,'Cilla');
  await ask(A,PB); await answer(B,PA,true);
  const solo = '1'.repeat(32), ticket = '2'.repeat(32);
  const host = (extra={}) => call('POST','/api/presence',{player:A,game:'myrskysaari',version:12,solo,...extra});
  const watch = (extra={}) => call('POST','/api/friends/watch',{player:B,to:PA,solo,ticket,revision:0,...extra});
  const discovery = (await call('GET','/api/friends?player='+B)).body.discovery;
  const h = (await host({publisher:A,seq:1})).body.hint;
  assert.equal(await pidOf(sent.shift()), discovery);
  assert.match(h,/^[a-f0-9]{32}$/);
  assert.equal((await watch({player:C})).status,409);
  assert.equal((await watch({solo:ticket})).status,409);
  assert.equal(sent.length,0);
  const g = (await watch()).body.hint;
  assert.equal(await pidOf(sent[0]),h);
  const stale = await host({publisher:A,seq:1,room:'FAKE'});
  assert.equal(stale.body.wanted,undefined);
  assert.equal(stale.body.hint,undefined);
  assert.equal(sent.length,1);
  assert.equal((await host()).body.wanted,solo);
  assert.equal(sent.length,1);
  assert.equal((await host({room:'KISA'})).status,200);
  assert.deepEqual((await Promise.all(sent.slice(1).map(pidOf))).sort(), [g,discovery].sort());
  assert.notEqual(h,g);
  assert.equal((await watch({resolve:true})).body.room,'KISA');
  await watch({cancel:true});
  await host({room:'KISA'});
  assert.equal((await watch({resolve:true})).status,409);
  assert.equal(sent.length,3);

  for (const key of sent) {
    assert.match(key,/^[a-f0-9]{32}$/);
    assert.ok(![A,B,PA,PB,ticket,solo,h,g].includes(key));
  }
});

test('join stream forwards only a validated address and stops on outage', async t => {
  const origin = 'https://pelit.vilpponen.fi', env = {DB:makeD1()};
  const read = key => handle(new Request(origin+'/api/join/'+key,{headers:{cookie:'private'}}),env);
  const spy = t.mock.method(globalThis,'fetch',async (url, opts) => {
    assert.equal(url, 'https://pelipalvelin.vilpponen.fi/join/'+A);
    assert.deepEqual(opts.headers,{Origin:origin});
    assert.equal(opts.redirect,'manual');
    return new Response('data: check\n\n',{headers:{'content-type':'text/event-stream'}});
  });
  assert.equal((await read('bad')).status,404);
  assert.equal(spy.mock.callCount(),0);
  const stream = await read(A);
  assert.equal(stream.headers.get('content-type'),'text/event-stream');
  assert.equal(await stream.text(),'data: check\n\n');
  spy.mock.mockImplementation(async () => Response.redirect('https://example.org'));
  assert.equal((await read(A)).status,204);
  spy.mock.mockImplementation(async () => { throw Error('offline'); });
  assert.equal((await read(A)).status,204);
});

test('a current solo request stays bound to its phone, friendship, pair and confirmed room until upgrade', async () => {
  const {player, ask, answer, call, state, env} = soloSetup();
  await player(A,'Aino'); await player(B,'Bertta'); await ask(A,PB); await answer(B,PA,true);
  const solo = '1'.repeat(32), ticket = '2'.repeat(32), key = '3'.repeat(32), host = '4'.repeat(32);
  const game = 'kameleontti', version = KAM;
  const publish = (seq,more) => call('POST','/api/presence',{player:A,game,version,solo,phase:'play',
    publisher:host,seq,claim:'',...more});
  const watch = more => call('POST','/api/friends/watch',{player:B,to:PA,game,version,solo,ticket,revision:0,key,...more});
  await publish(1,{phase:'invalid',room:'KISA'});
  assert.equal((await state(B)).friends[0].room,null);
  await publish(2);
  assert.equal((await watch({version:5})).status,409);
  assert.equal((await watch({game:'myrskysaari',version:12})).status,409);
  assert.equal((await watch()).status,200);
  await publish(3,{room:'KISA',host,instance:solo,phase:'results'});
  const [offer] = (await state(B)).friends;
  assert.equal(offer.ready,true);
  assert.equal(offer.room,null);
  assert.deepEqual((await watch({resolve:true})).body,{room:'KISA',pid:PB});
  const forwarded = [];
  env.ROOMS = {idFromName:c=>c,get:()=>({fetch:r=>{
    forwarded.push(new URL(r.url).searchParams);
    return Response.json({});
  }})};
  const socket = more => call('GET','/api/rooms/KISA?'+new URLSearchParams({
    game,v:version,key,expect:solo,pid:PB,to:PA,ticket,revision:0,approved:'forged',...more
  }),undefined,{upgrade:'websocket'});
  assert.equal((await socket({key:host})).status,409);
  assert.equal((await socket()).status,200);
  assert.equal(forwarded[0].get('approved'),host+':'+solo);
  assert.ok(!forwarded[0].has('ticket'));
  await watch({cancel:true});
  assert.equal((await socket()).status,409);
  await publish(4);
  assert.equal((await watch({revision:1})).status,200);
  await publish(5,{room:'KISA',host,instance:solo});
  await call('DELETE','/api/friends',{player:B,pid:PA});
  assert.equal((await socket({revision:1})).status,409);
  assert.equal(forwarded.length,1);
});

test('missing catalogue cannot authorize a preview or downgrade an invitation', async () => {
  const {player,ask,answer,call,state} = setup();
  await player(A,'Aino'); await player(B,'Bertta'); await ask(A,PB); await answer(B,PA,true);
  const data = {player:A,game:'kameleontti',version:KAM,room:'KISA',instance:A};
  await call('POST','/api/presence',{...data,phase:'play',solo:A});
  assert.equal((await state(B)).friends[0].room,null);
  assert.equal((await call('POST','/api/invites',{...data,to:PB})).status,409);
  assert.deepEqual((await state(B)).invites,[]);
});

test('discovery only wakes current friends for committed offer changes', async t => {
  const {player, ask, answer, call, state, env} = soloSetup('https://pelit.vilpponen.fi');
  const sent = [];
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    sent.push([url, opts.body]);
    return new Response(null, {status:204});
  });
  await player(A,'Aino'); await player(B,'Bertta'); await player(C,'Cilla');
  await ask(A,PB); await answer(B,PA,true); await ask(C,PA);
  const channel = (await state(B)).discovery;
  const device = '9'.repeat(32);
  env.DB.raw.prepare("INSERT INTO devices VALUES(?,?,?,datetime('now'))").run(device,await pidOf(device),B);
  assert.equal((await state(device)).discovery,channel);
  assert.notEqual(channel,(await state(A)).discovery);
  assert.equal((await state(C)).discovery,undefined);
  const base = {player:A,game:'kameleontti',version:KAM,solo:'1'.repeat(32),publisher:A,phase:'play'};
  let seq = 0;
  async function publish(fields, expected = [channel]) {
    const result = await call('POST','/api/presence',{...base,seq:++seq,...fields});
    assert.equal(result.status,200);
    assert.ok(!JSON.stringify(result.body).includes(B));
    const addresses = [];
    for (const [url, key] of sent.splice(0)) {
      assert.equal(url,'https://pelipalvelin.vilpponen.fi/join');
      assert.match(key,/^[a-f0-9]{32}$/);
      addresses.push(await pidOf(key));
    }
    assert.deepEqual(addresses.sort(),expected.sort());
  }
  await publish({});
  await publish({},[]);
  await publish({phase:'away',seq:1},[]);
  env.DB.raw.prepare("UPDATE presence SET at='2020-01-01' WHERE player=?").run(A);
  await publish({});
  await publish({room:'KISA',host:A,instance:B});
  await publish({room:'KISA',host:A,instance:C});
  for (const phase of ['full','away','play','results']) await publish({phase});
  await publish({solo:'2'.repeat(32)});
  await answer(A,PC,true);
  await publish({game:'myrskysaari',version:12},[channel,(await state(C)).discovery]);
  await call('DELETE','/api/friends',{player:B,pid:PA});
  await publish({solo:null,phase:null},[(await state(C)).discovery]);
  env.DB.raw.prepare("UPDATE players SET status='rejected' WHERE id=?").run(C);
  await publish({},[]);
  await publish({solo:null,phase:null},[]);
  assert.equal((await state(B)).discovery,undefined);
});

for (const [game,version] of [['kameleontti',KAM],['myrskysaari',12]]) {
  test(game+' refuses both new and pending watches after removal', async () => {
    const {player, ask, answer, call, state} = soloSetup();
    await player(A,'Aino'); await player(B,'Bertta');
    await ask(A,PB); await answer(B,PA,true);
    const solo = '1'.repeat(32);
    const host = {player:A,game,version,solo,phase:'play',publisher:A,seq:1};
    const request = {player:B,to:PA,game,version,solo,ticket:C,key:B,revision:0};
    const watch = more => call('POST','/api/friends/watch',{...request,...more});
    await call('POST','/api/presence',host);
    assert.equal((await state(B)).discovery,undefined);
    assert.equal((await watch()).status,200);
    // Publishing the guest's own round over a ticket-only row preserves the request.
    await call('POST','/api/presence',{...host,player:B,publisher:B,solo:C});
    await call('POST','/api/presence',{...host,seq:2,room:'KISA',host:A,instance:solo});
    assert.equal((await watch({resolve:true})).status,200);
    await call('DELETE','/api/friends',{player:A,pid:PB});
    assert.equal((await watch({resolve:true})).status,409);
    assert.equal((await watch({revision:1})).status,409);
  });
}
