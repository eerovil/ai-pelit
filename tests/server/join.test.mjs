// Two phones, one player (#757): the admin's join, on SQLite with the migrations.
import test from 'node:test';
import assert from 'node:assert/strict';
import { handle, pidOf, cleanTestPlayers, TEST_KEEP } from '../../server/api.js';
import { makeD1 } from './d1.mjs';

const ADMIN = { 'x-admin-key': 'avain' };
const A = 'a'.repeat(32), B = 'b'.repeat(32), C = 'c'.repeat(32), D = 'd'.repeat(32);
const PA = await pidOf(A), PB = await pidOf(B), PC = await pidOf(C), PD = await pidOf(D);
const HIGH = ['tikka', 'mokki2'], LOW = ['minigolf', 'main'];

function setup() {
  const env = { DB: makeD1(), ADMIN_KEY: 'avain' };
  const call = async (method, path, body, headers = {}) => {
    const init = { method, headers: { 'content-type': 'application/json', ...headers } };
    if (body !== undefined) init.body = JSON.stringify(body);
    const res = await handle(new Request('https://pelit.test' + path, init), env);
    return { status: res.status, body: await res.json() };
  };
  const player = async (id, name, status = 'approved') => {
    await call('POST', '/api/players', { id, name });
    if (status !== 'pending') await call('POST', '/api/admin/players', { id, name, status }, ADMIN);
  };
  const score = (id, [game, board], n, level) => call('POST', '/api/scores', { player: id, game, board, version: 9, score: n, level });
  const list = async (id, [game, board]) => (await call('GET', `/api/scores?game=${game}&board=${board}&player=${id}`)).body;
  const join = (id, name, into, intoName, headers = ADMIN) => call('POST', '/api/admin/players/join', { id, name, into, intoName }, headers);
  const befriend = async (x, y) => {
    await call('POST', '/api/friends/requests', { player: x, to: await pidOf(y) });
    await call('POST', '/api/friends/requests', { player: y, to: await pidOf(x) });
  };
  const state = async (id) => (await call('GET', `/api/friends?player=${id}`)).body;
  const rows = (sql, ...args) => env.DB.raw.prepare(sql).all(...args).map((r) => ({ ...r }));
  return { env, call, player, score, list, join, befriend, state, rows };
}

test('A1, A2: each list keeps the better score, and both phones play on as one player', async () => {
  const { player, score, list, join, call, rows } = setup();
  await player(A, 'Aino'); await player(B, 'Bertta');
  await score(A, HIGH, 10, 7); await score(B, HIGH, 20, 3);
  await score(A, LOW, 50); await score(B, LOW, 60);
  await score(B, ['keihas', 'main'], 70); // only the joined phone has this one
  assert.equal((await join(B, 'Bertta', A, 'Aino')).status, 200);
  for (const id of [A, B]) {
    const high = await list(id, HIGH), low = await list(id, LOW);
    assert.deepEqual(high.rows.map((r) => [r.name, r.score, r.level, r.me]), [['Aino', 20, 7, true]]);
    assert.deepEqual(low.rows.map((r) => [r.name, r.score, r.me]), [['Aino', 50, true]]);
    assert.equal((await list(id, ['keihas', 'main'])).mine.score, 70);
    assert.deepEqual((await call('GET', `/api/players/${id}`)).body, { name: 'Aino', status: 'approved' });
  }
  assert.equal((await score(B, HIGH, 15)).body.best, 20);
  assert.equal((await score(B, HIGH, 30)).body.best, 30);
  assert.equal((await score(A, LOW, 40)).body.best, 40);
  assert.equal((await list(B, LOW)).mine.score, 40);
  assert.equal((await list(A, HIGH)).mine.score, 30);
  assert.equal(rows('SELECT * FROM scores WHERE player = ?', B).length, 0);
  assert.deepEqual((await call('GET', '/api/admin/players', undefined, ADMIN)).body.players.map((p) => [p.name, p.phones]), [['Aino', 2]]);
});

test('a tie keeps the earlier score', async () => {
  const { player, score, join, rows } = setup();
  await player(A, 'Aino'); await player(B, 'Bertta');
  await score(B, HIGH, 20);
  await new Promise((r) => setTimeout(r, 5));
  await score(A, HIGH, 20);
  const [{ at }] = rows('SELECT at FROM scores WHERE player = ?', B);
  await join(B, 'Bertta', A, 'Aino');
  assert.deepEqual(rows('SELECT at FROM scores'), [{ at }]);
});

test('A4: a new nickname from either phone is the shared one, and waits for the admin', async () => {
  const { player, join, call } = setup();
  await player(A, 'Aino'); await player(B, 'Bertta');
  await join(B, 'Bertta', A, 'Aino');
  assert.deepEqual((await call('POST', '/api/players', { id: B, name: 'Aino' })).body, { name: 'Aino', status: 'approved' });
  assert.deepEqual((await call('POST', '/api/players', { id: B, name: 'Uusi' })).body, { name: 'Uusi', status: 'pending' });
  assert.deepEqual((await call('GET', `/api/players/${A}`)).body, { name: 'Uusi', status: 'pending' });
  // The joined player's approved name is still reserved: theirs to take back, nobody else's.
  assert.equal((await call('POST', '/api/players', { id: C, name: 'bertta' })).status, 409);
  assert.equal((await call('POST', '/api/players', { id: A, name: 'Bertta' })).status, 200);
});

test('A5: what is refused changes nothing', async () => {
  const { player, join, rows } = setup();
  await player(A, 'Aino'); await player(B, 'Bertta'); await player(C, 'Cecilia', 'rejected');
  const before = JSON.stringify([rows('SELECT * FROM players'), rows('SELECT * FROM names')]);
  assert.equal((await join(B, 'Bertta', A, 'Aino', {})).status, 403);
  assert.equal((await join(A, 'Aino', A, 'Aino')).status, 400);
  assert.equal((await join('x', 'Bertta', A, 'Aino')).status, 400);
  assert.equal((await join(D, 'Daavid', A, 'Aino')).status, 404);
  assert.equal((await join(B, 'Bertta', D, 'Daavid')).status, 404);
  assert.equal((await join(B, 'Vanha', A, 'Aino')).body.error, 'name changed');
  assert.equal((await join(B, 'Bertta', A, 'Vanha')).body.error, 'name changed');
  assert.equal((await join(B, 'Bertta', C, 'Cecilia')).body.error, 'rejected player');
  assert.equal(JSON.stringify([rows('SELECT * FROM players'), rows('SELECT * FROM names')]), before);
  assert.equal(rows('SELECT * FROM devices').length, 0);
  // Sent twice (a lost answer): the second finds nobody, and nothing is undone.
  assert.equal((await join(B, 'Bertta', A, 'Aino')).status, 200);
  assert.equal((await join(B, 'Bertta', A, 'Aino')).status, 404);
  assert.equal(rows('SELECT * FROM devices').length, 1);
});

test('two opposite joins at the same moment: one wins whole, no phone is left without a player', async () => {
  const { player, score, join, call, rows } = setup();
  await player(A, 'Aino'); await player(B, 'Bertta');
  await score(A, HIGH, 10); await score(B, HIGH, 20);
  const got = await Promise.all([join(B, 'Bertta', A, 'Aino'), join(A, 'Aino', B, 'Bertta')]);
  assert.equal(got.filter((r) => r.status === 200).length, 1);
  assert.equal(rows('SELECT * FROM players').length, 1);
  assert.deepEqual(rows('SELECT score FROM scores'), [{ score: 20 }]);
  assert.equal((await call('GET', `/api/players/${A}`)).body.name, (await call('GET', `/api/players/${B}`)).body.name);
});

test('A6: friends, requests, invites, feedback and notifications follow the player', async () => {
  const { player, join, befriend, state, call, rows } = setup();
  await player(A, 'Aino'); await player(B, 'Bertta'); await player(C, 'Cecilia'); await player(D, 'Daavid');
  await befriend(A, C); await befriend(B, C); await befriend(A, B);
  await call('POST', '/api/friends/requests', { player: D, to: PB });
  await call('POST', '/api/feedback', { player: B, game: 'tikka', text: 'Hyvä' });
  const push = (id, n) => call('POST', '/api/push', { player: id, endpoint: `https://fcm.googleapis.com/fcm/send/${n}` });
  await push(A, 1); await push(B, 2);
  await call('POST', '/api/invites', { player: C, to: PB, game: 'tikka', version: 9, room: 'ABCD' });
  await call('POST', '/api/invites', { player: A, to: PB, game: 'tikka', version: 9, room: 'EFGH' });
  await join(B, 'Bertta', A, 'Aino');
  for (const id of [A, B]) {
    const s = await state(id);
    assert.equal(s.pid, PA);
    assert.deepEqual(s.friends.map((f) => f.pid), [PC]);
    assert.deepEqual(s.requests.map((q) => q.pid), [PD]);
    assert.deepEqual(s.invites.map((i) => i.room), ['ABCD']);
  }
  assert.deepEqual((await state(C)).friends.map((f) => [f.pid, f.name]), [[PA, 'Aino']]);
  assert.deepEqual(rows('SELECT DISTINCT player FROM push_subs'), [{ player: A }]);
  assert.deepEqual(rows('SELECT player, name FROM feedback'), [{ player: A, name: 'Bertta' }]);
  // The other phone's old friend id still reaches the player.
  assert.deepEqual((await call('POST', '/api/friends/requests', { player: C, to: PB })).body, { ok: true, friends: true });
  assert.equal((await call('POST', '/api/invites', { player: C, to: PB, game: 'tikka', version: 9, room: 'IJKL' })).status, 200);
  assert.deepEqual((await state(B)).invites.map((i) => i.room), ['IJKL']);
  assert.equal((await call('POST', '/api/friends/requests', { player: B, to: PA })).status, 400); // oneself
  assert.equal((await call('POST', '/api/friends/requests/answer', { player: B, from: PD, yes: true })).status, 200);
  assert.deepEqual((await state(D)).friends.map((f) => f.pid), [PA]);
  assert.equal((await call('DELETE', '/api/friends', { player: C, pid: PB })).status, 200);
  assert.deepEqual((await state(C)).friends, []);
});

test('a request between two who become friends by the join is dropped', async () => {
  const { player, join, befriend, state, call, rows } = setup();
  await player(A, 'Aino'); await player(B, 'Bertta'); await player(C, 'Cecilia'); await player(D, 'Daavid');
  await befriend(A, C); await befriend(A, D);
  await call('POST', '/api/friends/requests', { player: C, to: PB });
  await call('POST', '/api/friends/requests', { player: B, to: PD });
  await join(B, 'Bertta', A, 'Aino');
  assert.deepEqual(rows('SELECT * FROM friend_requests'), []);
  assert.deepEqual((await state(A)).friends.map((f) => f.pid).sort(), [PC, PD].sort());
});

test('A7: a player with a joined phone can be joined on', async () => {
  const { player, score, list, join, call } = setup();
  await player(A, 'Aino'); await player(B, 'Bertta'); await player(C, 'Cecilia');
  await score(C, HIGH, 33);
  await join(C, 'Cecilia', B, 'Bertta');
  await join(B, 'Bertta', A, 'Aino');
  for (const id of [A, B, C]) assert.equal((await call('GET', `/api/players/${id}`)).body.name, 'Aino');
  assert.equal((await list(C, HIGH)).mine.score, 33);
  assert.equal((await call('GET', '/api/admin/players', undefined, ADMIN)).body.players[0].phones, 3);
});

test('A9: a test player with a joined phone is deleted after its day', async () => {
  const { env, player, join, rows } = setup();
  await player(A, 'Testi1', 'pending'); await player(B, 'Testi2', 'pending');
  assert.equal((await join(B, 'Testi2', A, 'Testi1')).status, 200);
  env.DB.raw.prepare('UPDATE players SET created_at = ?').run(new Date(Date.now() - TEST_KEEP - 1000).toISOString());
  assert.equal(await cleanTestPlayers(env), 1);
  assert.deepEqual([rows('SELECT * FROM players'), rows('SELECT * FROM devices')], [[], []]);
});
