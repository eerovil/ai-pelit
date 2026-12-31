// Game progress shared by joined phones (#758), on SQLite with the migrations.
import test from 'node:test';
import assert from 'node:assert/strict';
import { handle, pidOf, cleanTestPlayers, TEST_KEEP, SAVE_MAX } from '../../server/api.js';
import { makeD1 } from './d1.mjs';

const ADMIN = { 'x-admin-key': 'avain' };
const [A, B, C, D] = ['a', 'b', 'c', 'd'].map((x) => x.repeat(32));
const R = (n) => String(n).padStart(16, 'r');
const DATA = [['jako1', '{"a":"ä"}'], ['voitot', '3']];

async function setup(names = { [A]: 'Aino', [B]: 'Bertta', [C]: 'Cecilia', [D]: 'Daavid' }) {
  const env = { DB: makeD1(), ADMIN_KEY: 'avain' };
  const post = async (path, body, headers = {}) => {
    const res = await handle(new Request('https://pelit.test' + path, { method: 'POST', body: JSON.stringify(body), headers }), env);
    return { status: res.status, body: await res.json() };
  };
  for (const [id, name] of Object.entries(names)) await post('/api/players', { id, name });
  const join = async (id, into) => {
    const r = await post('/api/admin/players/join', { id, name: names[id], into, intoName: names[into] }, ADMIN);
    assert.equal(r.status, 200);
  };
  const send = (player, rev, bases = [], more = {}) =>
    post('/api/saves', { player, game: 'pasianssi', version: 2, rev, bases, data: DATA, played: 1000, ...more });
  const read = async (player, game) => (await post('/api/saves/read', { player, game })).body;
  return { env, post, join, send, read };
}

test('S1: what one phone sends, the other reads', async () => {
  const { join, send, read } = await setup();
  await join(B, A);
  assert.deepEqual(await read(B), { group: await pidOf(A), saves: {} });
  assert.deepEqual(await read(B, 'pasianssi'), { group: await pidOf(A), save: null });
  assert.deepEqual(await send(A, R(1)), { status: 200, body: { rev: R(1) } });
  assert.deepEqual((await read(B)).saves, { pasianssi: { rev: R(1), version: 2, played: 1000 } });
  assert.deepEqual((await read(B, 'pasianssi')).save, { rev: R(1), version: 2, played: 1000, log: [R(1)], data: DATA });
  assert.equal((await send(B, R(2), [R(1)])).status, 200);
  assert.deepEqual((await read(A, 'pasianssi')).save.log, [R(1), R(2)]);
});

test('S4: a phone that is not joined reads nothing, its sends get 403 and leave nothing', async () => {
  const { env, join, send, read } = await setup();
  await join(B, A);
  for (const id of [C, 'e'.repeat(32)]) {
    assert.equal((await send(id, R(1))).status, 403);
    assert.deepEqual(await read(id), { group: null });
    assert.deepEqual(await read(id, 'pasianssi'), { group: null });
  }
  assert.equal(env.DB.raw.prepare('SELECT COUNT(*) AS n FROM saves').get().n, 0);
});

test('S9: of two sends from the same save, one wins', async () => {
  const { join, send, read } = await setup();
  await join(B, A);
  await send(A, R(1));
  const got = await Promise.all([send(A, R(2), [R(1)]), send(B, R(3), [R(1)])]);
  assert.deepEqual(got.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await send(C, R(4), [])).status, 403);
  assert.equal((await send(B, R(5), [])).status, 409); // no base, and there is a save already
  assert.deepEqual((await read(A, 'pasianssi')).save.log.length, 2);
});

test('a lost answer, a repeat and a late send never undo a later save', async () => {
  const { join, send, read } = await setup();
  await join(B, A);
  await send(A, R(1));
  assert.equal((await send(A, R(2), [R(1)])).status, 200); // its answer is lost
  assert.equal((await send(A, R(2), [R(1)])).status, 200); // the same again
  assert.equal((await send(A, R(3), [R(1), R(2)])).status, 200); // and the next
  assert.equal((await send(A, R(2), [R(1)])).status, 409); // a late repeat
  assert.equal((await send(B, R(9), [R(3)])).status, 200); // the other phone's choice
  assert.equal((await send(A, R(4), [R(1), R(2)])).status, 409);
  assert.equal((await read(A, 'pasianssi')).save.rev, R(9));
});

test('S10: an older version does not replace a newer version\'s save', async () => {
  const { join, send } = await setup();
  await join(B, A);
  await send(A, R(1), [], { version: 3 });
  assert.equal((await send(B, R(2), [R(1)])).status, 409);
  assert.equal((await send(B, R(2), [R(1)], { version: 3 })).status, 200);
});

test('S6, S11: big saves fit up to the limit; room keys, empty and broken saves are refused', async () => {
  const { join, send } = await setup();
  await join(B, A);
  const bad = (data) => send(A, R(1), [], { data });
  for (const d of [[], undefined, 'x', [['a']], [['a', 1]], [['', 'x']], [['a', 'x'], ['a', 'y']], [['aloittaja:ABCD', 'x']],
    [['a', 'ä'.repeat(SAVE_MAX / 2)]]]) assert.equal((await bad(d)).status, 400, JSON.stringify(d)?.slice(0, 40));
  assert.equal((await send(A, R(1), [], { data: [['kisa3', '"'.repeat(SAVE_MAX / 2 - 20)]] })).status, 200);
  for (const more of [{ rev: 'x' }, { bases: ['x'] }, { bases: null }, { version: 0 }, { game: '../x' }, { played: 'x' }, { player: 'x' }])
    assert.equal((await send(A, R(2), [R(1)], more)).status, 400, JSON.stringify(more));
});

test('the list of revisions stays at 50', async () => {
  const { join, send, read } = await setup();
  await join(B, A);
  for (let i = 1; i <= 60; i++) await send(A, R(i), i > 1 ? [R(i - 1)] : []);
  const { log } = (await read(A, 'pasianssi')).save;
  assert.deepEqual([log.length, log[0], log[49]], [50, R(11), R(60)]);
});

test('joining two groups: a game only one had moves, the kept player\'s own stays', async () => {
  const { env, join, send, read } = await setup();
  await join(B, A); await join(D, C);
  await send(A, R(1));
  await send(C, R(2)); await send(C, R(3), [], { game: 'tikka' });
  await join(C, A);
  for (const id of [A, B, C, D]) {
    const r = await read(id);
    assert.equal(r.group, await pidOf(A));
    assert.deepEqual([r.saves.pasianssi.rev, r.saves.tikka.rev], [R(1), R(3)]);
  }
  assert.equal(env.DB.raw.prepare('SELECT COUNT(*) AS n FROM saves').get().n, 2);
});

test('a test player\'s saves go with it', async () => {
  const { env, join, send } = await setup({ [A]: 'Testi A', [B]: 'Testi B' });
  await join(B, A); await send(B, R(1));
  env.DB.raw.prepare('UPDATE players SET created_at = ?').run(new Date(Date.now() - TEST_KEEP - 1000).toISOString());
  assert.equal(await cleanTestPlayers(env), 1);
  assert.equal(env.DB.raw.prepare('SELECT COUNT(*) AS n FROM saves').get().n, 0);
});

function backups() {
  const env = { DB: makeD1() };
  const origin = 'https://pelit.test';
  async function send(data, token = A+A, site = origin, modern = false) {
    const body = JSON.stringify(data);
    const headers = { origin: site, authorization: 'Bearer ' + token, 'content-length': String(body.length) };
    if (modern) headers['x-taival']='trade';
    const response = await handle(new Request(origin + '/api/taival/save', { method:'POST', headers, body }), env);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return [response.status, await response.json()];
  }
  return {env, send};
}

test('Taival keeps private revisions separate and retries a lost reply once', async () => {
  const {env,send} = backups();
  const read = { profile:A, build:'fi-1' };
  assert.equal((await send(read))[0], 503);
  let quota = false;
  env.ROOMS = {
    idFromName: name => name,
    get(name) {
      assert.equal(name,'unohdetut-v2');
      return {fetch(request) {
        assert.match(request.url,/^https:\/\/pelit\.test\/taival\/reserve\?rows=\d+$/);
        assert.equal(request.headers.get('authorization'),null);
        return new Response(null,{status:quota ? 204 : 503});
      }};
    },
  };
  assert.equal((await send(read))[0], 503);
  quota = true;
  const first = { ...read, base:0, stamp:B, ciphertext:'a'.repeat(64) };
  const next = { ...first, base:1, stamp:C, ciphertext:'b'.repeat(64) };
  assert.equal((await send(read))[0], 404);
  assert.equal((await send(next))[0], 409);
  assert.equal((await send(first, A+A, 'https://other.test'))[0], 403);
  for (const bad of [{ base:-1 }, { stamp:null }, { ciphertext:'?' }, { name:'x' }, { build:'fi' }]) {
    assert.equal((await send({ ...first, ...bad }))[0], 400);
  }
  assert.equal((await send({ ...first, ciphertext:'x'.repeat(710000) }))[0], 413);
  const race = async (data, stamp) => {
    const results = await Promise.all([send(data), send({ ...data, stamp })]);
    assert.deepEqual(results.map(r => r[0]).sort(), [200,409]);
    return results[0][0] === 200 ? data : { ...data, stamp };
  };
  const created = await race(first, A);
  assert.equal((await send(read, B+B))[0], 404);
  assert.equal((await send(next, B+B))[0], 409);
  assert.equal((await send({ ...next, build:'en-1' }))[0], 409);
  const updated = await race(next, D);
  assert.deepEqual(await send(created), [200,{ revision:1, head:2 }]);
  assert.equal((await send({ ...created, ciphertext:next.ciphertext }))[0], 409);
  assert.equal((await send({ ...updated, base:2 }))[0], 409);
  assert.deepEqual(await send(read), [200,{ revision:2, stamp:updated.stamp, ciphertext:next.ciphertext }]);
  assert.equal(env.DB.raw.prepare('SELECT COUNT(*) AS n FROM taival_receipts').get().n, 2);
  assert.notEqual(env.DB.raw.prepare('SELECT verifier FROM taival').get().verifier, A+A);
});

async function trading() {
  const {env,send} = backups(), db = env.DB.raw;
  const seats = [A,B].map((profile,i)=>({profile,build:i?'en-1':'fi-1',base:1,stamp:C,ticket:i?A:B}));
  let busy = false;
  env.ROOMS = {idFromName:n=>n,get:()=>({fetch:async r=>{
    if (busy) return new Response(null,{status:503});
    if (r.url.endsWith('/pair')) return Response.json(seats);
    return new Response(null,{status:204});
  }})};
  const ciphertext = 'q'.repeat(64);
  const post = (i,data={},modern=true) => send({profile:seats[i].profile,build:seats[i].build,...data},
    seats[i].profile.repeat(2),undefined,modern);
  for (const i of [0,1]) assert.equal((await post(i,{stamp:C,ciphertext,base:0}))[0],200);
  const register = {action:'register',trade:D};
  for (const s of seats) assert.equal((await post(seats.indexOf(s),{...register,...s}))[1].outcome,'open');
  const stage = (i,more={})=>post(i,{...seats[i],action:'stage',trade:D,stamp:D,ciphertext,...more});
  const state = (i,action='status')=>post(i,{action,trade:D}).then(r=>r[1].outcome);
  return {db,post,stage,state,ciphertext,quota:value=>busy=value};
}

test('Taival publishes once, retains receipts, refuses legacy access and never replays over later saves',async()=>{
  const {db,post,stage,state,ciphertext,quota} = await trading();
  assert.equal((await stage(0,{ticket:A}))[0],404);
  assert.equal((await stage(0,{stamp:C}))[0],409);
  quota(true);
  assert.equal((await stage(0))[0],503);
  quota(false);
  assert.equal((await stage(0))[1].outcome,'open');
  assert.equal((await stage(0,{ciphertext:'p'.repeat(64)}))[0],409);
  assert.equal((await post(0))[1].revision,1);
  assert.equal((await post(0,{},false))[0],404);
  assert.equal((await post(0,{base:1,ciphertext,stamp:A},false))[0],409);
  await Promise.all([stage(1),stage(1),stage(0)]);
  for (const i of [0,1]) {
    assert.equal(await state(i,'cancel'),'committed');
    assert.equal((await post(i,{action:'history'}))[1].latest.stamp,D);
    assert.equal((await post(i))[1].revision,2);
    assert.equal((await post(i,{base:2,stamp:D,ciphertext}))[0],409);
    assert.equal((await post(i,{base:2,stamp:A,ciphertext}))[0],200);
    assert.equal((await stage(i))[1].outcome,'committed');
    assert.equal((await post(i))[1].revision,3);
  }
  assert.equal(db.prepare('SELECT count(ciphertext) n FROM taival_trades').get().n,0);
  assert.equal(db.prepare('SELECT count(*) n FROM taival_receipts').get().n,6);
});

test('Taival aborts both replacements on a failed write or a skipped row',async()=>{
  const {db,post,stage,state} = await trading();
  await stage(0);
  for (const op of ['UPDATE ON taival','INSERT ON taival_receipts','UPDATE OF outcome ON taival_trades']) {
    for (const id of [A,B]) {
      db.exec(`CREATE TRIGGER stop BEFORE ${op} WHEN NEW.profile='${id}' BEGIN SELECT RAISE(IGNORE); END`);
      assert.ok((await stage(1))[0]>=400);
      for (const i of [0,1]) {
        assert.equal(await state(i),'open');
        assert.equal((await post(i))[1].revision,1);
      }
      assert.equal(db.prepare('SELECT count(*) n FROM taival_receipts').get().n,2);
      db.exec('DROP TRIGGER stop');
    }
  }
  assert.equal((await stage(1))[1].outcome,'committed');
});

test('Taival never commits a cancelled, expired or superseded pair',async()=>{
  for (const reason of ['cancel','expired','advance','race']) {
    const {db,post,stage,state,ciphertext} = await trading();
    await stage(0);
    if (reason==='cancel') await state(0,'cancel');
    if (reason==='expired') db.exec('UPDATE taival_trades SET deadline=0');
    if (reason==='advance') assert.equal((await post(1,{base:1,stamp:A,ciphertext}))[0],200);
    if (reason==='race') await Promise.all([state(0,'cancel'),stage(1)]);
    await stage(1);
    const outcome = await state(0);
    if (reason!=='race') assert.equal(outcome,'cancelled');
    assert.equal(await state(1),outcome);
    for (const i of [0,1]) assert.equal((await post(i))[1].stamp,outcome==='committed'?D:i && reason==='advance'?A:C);
    assert.equal(db.prepare('SELECT count(ciphertext) n FROM taival_trades').get().n,0);
  }
});
