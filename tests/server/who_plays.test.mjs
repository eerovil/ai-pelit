// Who plays, for the admin only (#1065): server/api.js on SQLite with the migrations.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handle, phoneKind, pidOf, VISIT_DAYS } from '../../server/api.js';
import { makeD1 } from './d1.mjs';

const ADMIN = { 'x-admin-key': 'avain' };
const A = 'a'.repeat(32), B = 'b'.repeat(32), C = 'c'.repeat(32);
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const IP = '203.0.113.77';

function setup() {
  const env = { DB: makeD1(), ADMIN_KEY: 'avain' };
  const call = async (method, path, body, headers = {}, cf = { city: 'Tampere', region: 'Pirkanmaa', country: 'FI' }) => {
    const init = { method, headers: { 'content-type': 'application/json', 'user-agent': ANDROID, 'cf-connecting-ip': IP, ...headers } };
    if (body !== undefined) init.body = JSON.stringify(body);
    const request = new Request('https://pelit.test' + path, init);
    if (cf) request.cf = cf;
    const res = await handle(request, env);
    return { status: res.status, body: await res.json() };
  };
  let pages = 0;
  // A phone opens a game: the play and the first "still here", as back.js sends them.
  const open = async (player, game, headers, cf) => {
    const id = 'sivu' + String(++pages).padStart(5, '0');
    assert.equal((await call('POST', '/api/plays', { game, version: 1, player }, headers, cf)).status, 200);
    assert.equal((await call('POST', '/api/playing', { id, game, player }, headers, cf)).status, 200);
    return id;
  };
  const name = async (id, n, status) => {
    await call('POST', '/api/players', { id, name: n });
    if (status) assert.equal((await call('POST', '/api/admin/players', { id, name: n, status }, ADMIN)).status, 200);
  };
  const who = async () => (await call('GET', '/api/admin/playing', undefined, ADMIN)).body;
  return { env, call, open, name, who };
}

test('A1, A4: a nicknamed phone shows as playing now and in the history; leaving ends only the first', async () => {
  const { call, open, name, who } = setup();
  await name(A, 'Aino', 'approved');
  const before = Date.now(), page = await open(A, 'hiihto');
  let b = await who();
  assert.deepEqual(b.now, [{ name: 'Aino', status: 'approved', tag: null, game: 'hiihto', kind: 'Android · Chrome', town: 'Tampere' }]);
  assert.equal(b.players.length, 1);
  const { at, games, ...rest } = b.players[0];
  assert.deepEqual(rest, { name: 'Aino', status: 'approved', tag: null, n: 1, phones: [{ kind: 'Android · Chrome', town: 'Tampere' }] });
  assert.deepEqual(games, [{ game: 'hiihto', n: 1, at }]);
  assert.ok(at >= before && at <= Date.now());
  await call('POST', '/api/playing', { id: page, gone: true });
  b = await who();
  assert.deepEqual(b.now, []);
  assert.equal(b.players.length, 1);
});

test('A2: a phone without a nickname keeps one tag, and its history once it takes a name', async () => {
  const { open, name, who } = setup();
  await open(A, 'hiihto'); await open(A, 'kirkkis'); await open(A, 'kirkkis');
  await open(B, 'piano', { 'user-agent': IPHONE }, null);
  let b = await who();
  const tag = (await pidOf(A)).slice(0, 4);
  const mine = b.players.find((p) => p.tag === tag);
  assert.deepEqual([mine.name, mine.n, mine.games.map((g) => [g.game, g.n]).sort()], [null, 3, [['hiihto', 1], ['kirkkis', 2]]]);
  assert.deepEqual(b.players.find((p) => p !== mine).phones, [{ kind: 'iPhone · Safari', town: null }]);
  await name(A, 'Aino');
  b = await who();
  const named = b.players.find((p) => p.name === 'Aino');
  assert.deepEqual([named.status, named.n, b.players.length], ['pending', 3, 2]);
});

test('A3: phones joined into one player are one player', async () => {
  const { call, open, name, who } = setup();
  await name(A, 'Aino', 'approved'); await name(B, 'Aino2', 'approved');
  await open(A, 'hiihto'); await open(B, 'hiihto', { 'user-agent': IPHONE });
  assert.equal((await who()).players.length, 2);
  assert.equal((await call('POST', '/api/admin/players/join', { id: B, name: 'Aino2', into: A, intoName: 'Aino' }, ADMIN)).status, 200);
  await open(B, 'hiihto', { 'user-agent': IPHONE });
  const b = await who();
  assert.deepEqual(b.players.map((p) => [p.name, p.n, p.games.map((g) => g.n), p.phones.map((f) => f.kind).sort()]),
    [['Aino', 3, [3], ['Android · Chrome', 'iPhone · Safari']]]);
  assert.deepEqual(b.now.map((p) => p.name), ['Aino', 'Aino', 'Aino']);
});

test('A5: the history keeps 30 days, today included, and deletes the rest', async () => {
  const { env, open, who } = setup();
  const db = env.DB.raw, day = (ago) => new Date(Date.now() - ago * 864e5);
  const old = (phone, ago) => {
    db.prepare('INSERT INTO phones (id, kind, town, seen) VALUES (?, ?, ?, ?)').run(phone, 'iPhone', null, +day(ago));
    db.prepare('INSERT INTO phone_plays (phone, game, day, n, seen) VALUES (?, ?, ?, 1, ?)').run(phone, 'piano', day(ago).toISOString().slice(0, 10), +day(ago));
  };
  old(A, VISIT_DAYS - 1); old(B, VISIT_DAYS);
  assert.deepEqual((await who()).players.map((p) => p.tag), [(await pidOf(A)).slice(0, 4)]);
  const left = (table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
  assert.deepEqual([left('phones'), left('phone_plays')], [1, 1]);
  // A play deletes them too, with nobody reading the page.
  old(B, VISIT_DAYS);
  await open(C, 'hiihto');
  assert.deepEqual([left('phones'), left('phone_plays')], [2, 2]);
});

test('A6, A8: only the admin sees it, no secret id is sent, and the IP address is kept nowhere', async () => {
  const { env, call, open, name, who } = setup();
  await name(A, 'Aino', 'approved');
  await open(A, 'hiihto'); await open(B, 'hiihto');
  for (const headers of [{}, { 'x-admin-key': 'arvaus' }]) {
    assert.deepEqual(await call('GET', '/api/admin/playing', undefined, headers), { status: 403, body: { error: 'admin key needed' } });
  }
  assert.deepEqual((await call('GET', '/api/playing')).body, { games: { hiihto: 2 } });
  assert.deepEqual((await call('GET', '/api/plays')).body, { games: { hiihto: 2 }, recent: { hiihto: 2 } });
  const seen = JSON.stringify(await who());
  assert.ok(!seen.includes(A) && !seen.includes(B) && !seen.includes(IP));
  for (const table of ['phones', 'phone_plays', 'playing', 'plays', 'players']) {
    assert.ok(!JSON.stringify(env.DB.raw.prepare(`SELECT * FROM ${table}`).all()).includes(IP), table);
  }
});

test('A7: a page that sends no id, or a bad one, is counted and shown as unknown', async () => {
  const { call, open, who } = setup();
  await open(undefined, 'hiihto'); await open('x; DROP', 'hiihto'); await open({ a: 1 }, 'hiihto');
  assert.deepEqual((await call('GET', '/api/playing')).body, { games: { hiihto: 3 } });
  const b = await who();
  assert.deepEqual(b.now, Array(3).fill({ name: null, status: null, tag: null, game: 'hiihto', kind: null, town: null }));
  assert.deepEqual(b.players, []);
});

test('A9: test names and headless browsers are not shown, and a deleted test name leaves nothing', async () => {
  const { env, call, open, name, who } = setup();
  await name(A, 'Testi1');
  await open(A, 'hiihto');
  await open(B, 'hiihto', { 'user-agent': ANDROID.replace('Chrome/', 'HeadlessChrome/') });
  assert.deepEqual(await who(), { now: [], players: [] });
  assert.deepEqual((await call('GET', '/api/playing')).body, { games: { hiihto: 2 } });
  env.DB.raw.prepare('UPDATE players SET created_at = ?').run(new Date(Date.now() - 2 * 864e5).toISOString());
  await call('GET', '/api/admin/players', undefined, ADMIN);
  assert.equal(env.DB.raw.prepare('SELECT (SELECT COUNT(*) FROM phones) + (SELECT COUNT(*) FROM phone_plays) AS n').get().n, 0);
});

test('Meta\'s AI crawlers are refused and counted nowhere, in robots.txt too (#1163)', async () => {
  const { call, open, who } = setup();
  const robots = readFileSync(new URL('../../public/robots.txt', import.meta.url), 'utf8');
  for (const name of ['meta-webindexer', 'meta-externalagent', 'meta-externalfetcher']) {
    const ua = { 'user-agent': `${ANDROID} (compatible; ${name}/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler))` };
    assert.equal((await call('POST', '/api/plays', { game: 'hiihto', version: 1, player: A }, ua)).status, 403);
    assert.equal((await call('POST', '/api/playing', { id: 'sivu00000', game: 'hiihto', player: A }, ua)).status, 403);
    assert.match(robots, new RegExp(`^User-agent: ${name}$`, 'm'));
  }
  assert.deepEqual(await who(), { now: [], players: [] });
  assert.deepEqual((await call('GET', '/api/plays')).body, { games: {}, recent: {} });
  await open(B, 'hiihto', { 'user-agent': 'facebookexternalhit/1.1' }); // link previews stay allowed
});

test('the phone type is read from the browser, and an unknown one says so', () => {
  assert.equal(phoneKind(ANDROID), 'Android · Chrome');
  assert.equal(phoneKind(ANDROID.replace('Chrome/', 'SamsungBrowser/29.0 Chrome/')), 'Android · Samsung Internet');
  assert.equal(phoneKind(IPHONE), 'iPhone · Safari');
  assert.equal(phoneKind(''), 'Tuntematon laite');
});
