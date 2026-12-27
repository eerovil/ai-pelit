// Yhteinen paperi (#1063): places on the endless sheet (geo.js) and the object that keeps it
// (rooms/paperi.js), on Node's SQLite. P1-P10 are the acceptance cases on the issue.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { PaperSession, LIMITS, ANSWER } from '../../rooms/paperi.js';
import { handle } from '../../server/api.js';

const { Geo } = globalThis;
const U = Geo.UNIT;

function storage() {
  const db = new DatabaseSync(':memory:'), kv = new Map();
  return {
    db,
    kv: { get: (k) => structuredClone(kv.get(k)), put: (k, v) => kv.set(k, structuredClone(v)) },
    sql: {
      databaseSize: 0,
      exec(q, ...args) {
        const rows = db.prepare(q).all(...args).map((r) => ({ ...r }));
        const writes = /^(INSERT|DELETE)/.test(q) ? 1 : 0;
        return { toArray: () => rows, rowsRead: rows.length, rowsWritten: writes };
      },
    },
    transactionSync(fn) { db.exec('BEGIN'); try { fn(); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } },
  };
}
function sheet(keep = storage(), clock = { t: Date.UTC(2026, 11, 27, 12) }) {
  const phones = [], ctx = { storage: keep, getWebSockets: () => phones };
  const paper = new PaperSession(ctx, () => clock.t);
  const phone = (o) => {
    const ws = { got: [], send(m) { this.got.push(JSON.parse(m)); }, deserializeAttachment: () => ({ paper: 1, o, e: 'e' + o.slice(0, 7) }),
      say(m) { this.got.length = 0; paper.message(this, JSON.stringify(m)); return this.got; } };
    phones.push(ws);
    return ws;
  };
  return { paper, phone, keep, clock, phones };
}
let serial = 0;
const key = () => String(++serial).padStart(12, 'k');
// A stroke as the game makes it: points in px on a view.
function stroke(v, px, wide = 6, more = {}) {
  const at = px.flatMap(([x, y]) => [x / v.s + v.fx, y / v.s + v.fy]);
  const h = Geo.home({ l: v.l, x: v.x, y: v.y }, at, wide / v.s);
  return { k: key(), p: h.p, z: v.l, y: v.l, c: 0, w: h.w, d: Geo.pack(h.pts), ...more };
}
const deep = (n, x = 40, y = -30) => { const v = Geo.view(512); for (let i = 0; i < n; i++) Geo.zoom(v, 2, x, y, 400); return v; };
const offs = [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((x) => [x, y]));
function look(ws, v) {
  const at = Geo.path(v.l, v.x, v.y), l = [...Array(9)].map((_, i) => v.l + i), up = [...Array(v.l).keys()];
  const got = [];
  for (let from; ;) {
    const m = { t: 'see', q: 1, at, c: offs, l, up, from };
    assert.ok(JSON.stringify(m).length < 20000, 'the question fits');
    const r = ws.say(m).slice();
    assert.ok(r.length && r.every((o) => o.t === 'seen'), JSON.stringify(r[0]).slice(0, 80));
    got.push(...r.flatMap((o) => o.s));
    from = r.at(-1).next;
    if (!from) return got;
  }
}

test('P2 a stroke lands where the finger was, at any depth', () => {
  for (const n of [0, 1, 10, 60, 300, 1500]) {
    const v = deep(n);
    assert.equal(v.l, n);
    for (const pts of [[[0, 0]], [[-150, -200], [100, 90]], [[3, 4], [5, 5]]]) {
      const s = stroke(v, pts);
      assert.ok(Geo.valid(s), `${n} ${JSON.stringify(s).slice(0, 200)}`);
      const p = Geo.place(v, Geo.cell(s.p)), d = Geo.unpack(s.d);
      pts.forEach(([x, y], i) => {
        assert.ok(Math.abs(p.x + d[2 * i] / U * p.w - x) < 0.2 && Math.abs(p.y + d[2 * i + 1] / U * p.w - y) < 0.2, `${n}: ${x},${y}`);
      });
    }
  }
});

test('P2 zooming in and back out returns to the same spot, and the zoom keeps the finger still', () => {
  const v = Geo.view(600), spot = Geo.path(30, ...(() => { const w = structuredClone(v); for (let i = 0; i < 30; i++) Geo.zoom(w, 2, 0, 0, 400); return [w.x, w.y]; })());
  const cell = Geo.cell(spot), before = Geo.place(v, cell);
  Geo.zoom(v, 1.7, before.x, before.y, 400);
  const after = Geo.place(v, cell);
  assert.ok(Math.hypot(after.x - before.x, after.y - before.y) < 1e-6);
  const w = deep(900);
  for (let i = 0; i < 900; i++) Geo.zoom(w, 0.5, 40, -30, 400);
  assert.equal(w.l, 0);
  assert.ok(Math.abs(w.fx - Geo.WIDE / 2) < 1e-6 && Math.abs(w.fy - 0.5) < 1e-6);
  assert.equal(deep(2100).l, Geo.DEEP);
  assert.equal(Geo.path(0, 0n, 0n), '');
  const c = Geo.cell('0123');
  assert.equal(Geo.path(c.l, c.x, c.y), '0123');
});

test('P1 P2 every stroke on the screen is found, from any depth and after a restart', () => {
  const one = sheet(), a = one.phone('a'.repeat(16)), b = one.phone('b'.repeat(16));
  const views = [0, 3, 8, 40, 300].map((n) => deep(n)), made = views.map((v) => stroke(v, [[-90, -90], [80, 60]]));
  // Across a cell's edge, where the home is a neighbour of the view's own cell.
  const v = deep(12, 0, 0), edge = stroke(v, [[-v.fx * v.s - 200, 0], [-v.fx * v.s + 20, 5]]);
  for (const s of [...made, edge]) {
    assert.equal(a.say({ t: 'add', s })[0].t, 'add');
    assert.equal(b.got.at(-1).s.k, s.k);
  }
  const again = sheet(one.keep).phone('c'.repeat(16));
  views.forEach((w, i) => {
    const got = new Set(look(again, w).map((s) => s.k));
    for (let j = 0; j <= i; j++) assert.ok(got.has(made[j].k), `stroke ${j} from view ${i}`);
    assert.equal(got.has(made[i + 1]?.k), i === 0 || i === 1, `next one from view ${i}`); // 3 and 5 levels deeper: still visible
  });
  assert.ok(look(again, v).some((s) => s.k === edge.k));
});

test('P1 a crowded place comes in pages, with nothing missing or twice', () => {
  const { phone, clock } = sheet(), a = phone('a'.repeat(16)), v = Geo.view(512), n = ANSWER + 700;
  for (let i = 0; i < n; i++) { clock.t += 600; a.say({ t: 'add', s: stroke(v, [[0, 0], [50, 50]]) }); }
  const got = look(a, v).map((s) => s.k);
  assert.equal(got.length, n);
  assert.equal(new Set(got).size, n);
});

test('P2 a crowded sheet is read whole from any depth', () => {
  const { phone, clock } = sheet(), a = phone('a'.repeat(16)), n = ANSWER + 100, keys = new Set();
  const add = (s) => { clock.t += 600; keys.add(s.k); assert.equal(a.say({ t: 'add', s })[0].t, 'add'); };
  for (let i = 0; i < n; i++) add(stroke(Geo.view(512), [[0, 0], [50, 50]]));
  const v = Geo.view(512);
  for (let l = 1; l <= Geo.DEEP; l++) {
    Geo.zoom(v, 2, 40, -30, 400);
    add(stroke(v, [[-90, -90], [80, 60]]));
    if (![60, 300, Geo.DEEP].includes(l)) continue;
    clock.t += 60e3;
    const got = look(a, v).map((s) => s.k);
    assert.equal(got.length, n + l, `${l} doublings`);
    assert.deepEqual(new Set(got), keys);
  }
});

test('P3 a claimed deep zoom does not carry a wide brush', () => {
  const { phone } = sheet(), a = phone('a'.repeat(16)), b = phone('b'.repeat(16)), k = key();
  assert.deepEqual(a.say({ t: 'add', s: { k, p: '', z: 3, y: 6, c: 1, w: 2 * U, d: [U / 2, U / 2] } }), [{ t: 'no', k }]);
  b.got.length = 0;
  a.say({ t: 'live', k, p: '000', c: 1, w: 2 * U, a: [1, 2] });
  assert.deepEqual(b.got, []);
  // The widest brush of the game itself passes, on the smallest screen and at every size of a stroke.
  for (const v of [Geo.view(Geo.LEAST), Geo.view(700), deep(1), deep(5), deep(300)]) {
    for (const far of [0, 5, 60, 350].map((n) => Math.min(n, v.s * 0.4))) {
      const s = stroke(v, [[-far, 0], [far, 9]], Geo.THICK);
      assert.ok(Geo.valid(s), `${v.l} ${v.s} ${far}`);
      if (v.l) assert.ok(!Geo.valid({ ...s, w: 2 * s.w + 2 }));
    }
  }
});

test('P3 P4 the layer keeps much deeper strokes on top', () => {
  const { phone } = sheet(), a = phone('a'.repeat(16)), v = deep(5);
  const s = stroke(v, [[0, 0], [30, 30]]);
  assert.equal(a.say({ t: 'add', s: { ...s, y: s.z + Geo.RAISE } })[0].t, 'add');
  for (const bad of [{ y: s.z + Geo.RAISE + 1 }, { y: s.z - 1 }, { z: s.z + 30, y: s.z + 30 }]) {
    assert.equal(a.say({ t: 'add', s: { ...s, k: key(), ...bad } })[0].t, 'no');
  }
});

test('P6 only its drawer removes a stroke', () => {
  const { phone } = sheet(), a = phone('a'.repeat(16)), b = phone('b'.repeat(16)), v = Geo.view(512), s = stroke(v, [[0, 0]]);
  a.say({ t: 'add', s });
  b.say({ t: 'del', p: s.p, k: s.k, o: 'a'.repeat(16) });
  assert.equal(look(b, v).length, 1);
  a.say({ t: 'del', p: s.p, k: s.k });
  const gone = { t: 'gone', p: s.p, k: s.k, o: 'a'.repeat(16) };
  assert.deepEqual(b.got.at(-1), gone);
  assert.deepEqual(a.say({ t: 'del', p: s.p, k: s.k }), [gone]); // again: harmless
  assert.equal(look(b, v).length, 0);
});

test('P6 a copied key touches nobody else, whichever came first', () => {
  const { phone } = sheet(), A = 'a'.repeat(16), B = 'b'.repeat(16), a = phone(A), b = phone(B), v = Geo.view(512), s = stroke(v, [[0, 0]]);
  const other = { ...stroke(deep(2), [[90, 90]]), k: s.k };
  for (const copy of [s, other]) assert.equal(b.say({ t: 'add', s: copy })[0].s.o, B);
  assert.equal(a.say({ t: 'add', s })[0].s.o, A);
  assert.equal(look(a, v).length, 3);
  for (const copy of [s, other]) assert.deepEqual(b.say({ t: 'del', p: copy.p, k: s.k }), [{ t: 'gone', p: copy.p, k: s.k, o: B }]);
  assert.deepEqual(look(a, v).map((r) => [r.k, r.o]), [[s.k, A]]);
});

test('P7 the admin removes one stroke or all of one phone', async () => {
  const { paper, phone } = sheet(), a = phone('a'.repeat(16)), b = phone('b'.repeat(16)), v = deep(6), all = [];
  for (const ws of [a, a, a, b]) { const s = stroke(v, [[0, 0]]); all.push(s); ws.say({ t: 'add', s }); }
  assert.deepEqual(paper.admin({ op: 'one', p: all[0].p, k: all[0].k, o: 'a'.repeat(16) }), { ok: true, n: 1 });
  assert.deepEqual(paper.admin({ op: 'all', o: 'a'.repeat(16) }), { ok: true, n: 2, more: false });
  assert.deepEqual(b.got.at(-1), { t: 'wipe', o: 'a'.repeat(16) });
  assert.deepEqual(look(b, v).map((s) => s.k), [all[3].k]);
  assert.equal(paper.admin({ op: 'all', o: 'x' }), null);

  const seen = [];
  const env = { ADMIN_KEY: 'oikea', ROOMS: { idFromName: (n) => n, get: (n) => ({ fetch: async (r) => { seen.push([n, new URL(r.url).pathname]); return new Response('{}'); } }) } };
  const ask = (host, path, init) => handle(new Request(`https://${host}/api/${path}`, init), env);
  const post = (k) => ({ method: 'POST', body: '{"op":"one"}', headers: { 'x-admin-key': k } });
  assert.equal((await ask('pelit.vilpponen.fi', 'admin/paperi', post('väärä'.replace(/ä/g, 'a')))).status, 403);
  assert.equal((await ask('pelit.vilpponen.fi', 'paperi')).status, 426);
  assert.equal((await ask('pelit.vilpponen.fi', 'paperi', { headers: { upgrade: 'websocket', origin: 'https://muu.fi' } })).status, 403);
  assert.deepEqual(seen, []);
  await ask('pelit.vilpponen.fi', 'admin/paperi', post('oikea'));
  await ask('x.ai-pelit.pages.dev', 'admin/paperi', post('oikea'));
  assert.deepEqual(seen, [['paperi', '/api/admin/paperi'], ['paperi-preview', '/api/admin/paperi']]);
});

test('P8 a stroke sent again is kept once, as it was', () => {
  const { phone } = sheet(), a = phone('a'.repeat(16)), v = Geo.view(512), s = stroke(v, [[0, 0], [9, 9]]);
  const [first] = structuredClone(a.say({ t: 'add', s }));
  assert.deepEqual(a.say({ t: 'add', s }), [first]);
  assert.equal(look(a, v).length, 1);
});

test('P9 at the daily limit nothing is written, over a restart too, and the next day goes on', () => {
  const one = sheet(), v = Geo.view(512);
  one.paper.share.spend('w', LIMITS.w);
  const add = (ws) => ws.say({ t: 'add', s: stroke(v, [[0, 0]]) })[0];
  assert.deepEqual(add(one.phone('a'.repeat(16))), { t: 'full', why: 'day' });
  const two = sheet(one.keep, one.clock), b = two.phone('b'.repeat(16));
  assert.deepEqual(add(b), { t: 'full', why: 'day' });
  assert.equal(look(b, v).length, 0);
  one.clock.t += 86400e3;
  assert.equal(add(b).t, 'add');
  one.keep.sql.databaseSize = LIMITS.bytes + 1;
  assert.deepEqual(add(b), { t: 'full', why: 'size' });
});

test('P10 bad and too many messages change nothing', () => {
  const { paper, phone } = sheet(), a = phone('a'.repeat(16)), b = phone('b'.repeat(16)), v = Geo.view(512), s = stroke(v, [[0, 0], [9, 9]]);
  for (const bad of [{ k: 'x' }, { p: '4' }, { p: null }, { c: 12 }, { c: 1.5 }, { w: 0 }, { w: 1e9 }, { d: [] }, { d: [1] }, { d: [1, 'a'] },
    { d: [0, 0, 1e6, 0] }, { d: Array(802).fill(0) }, { z: -1 }, { z: 1e9 }]) {
    assert.equal(a.say({ t: 'add', s: { ...s, ...bad } })[0].t, 'no', JSON.stringify(bad).slice(0, 60));
  }
  for (const text of ['', 'x', 'null', '[]', '{"t":"del"}', '{"t":"live","k":"x"}']) { a.got.length = 0; paper.message(a, text); assert.deepEqual(a.got, [], text.slice(0, 60)); }
  // A question is always answered, so no phone waits for ever.
  const ask = { t: 'see', q: 1, at: '', c: [[0, 0]], l: [0], up: [] };
  assert.equal(a.say(ask)[0].t, 'seen');
  for (const bad of [{ l: [99] }, { at: 'x' }, { up: [0] }, { from: [0] }, { from: 7 }, { c: [] }]) assert.deepEqual(a.say({ ...ask, ...bad }), [{ t: 'no', q: 1 }]);
  assert.deepEqual(a.say({ ...ask, up: 'x'.repeat(30000) }), [{ t: 'no' }]);
  b.got.length = 0;
  a.say({ t: 'live', k: s.k, p: '', c: 1, w: 9, a: [1, 2] });
  assert.deepEqual(b.got, [{ t: 'live', o: 'a'.repeat(16), k: s.k, p: '', c: 1, w: 9, a: [1, 2] }]);
  let ok = 0;
  for (let i = 0; i < 200; i++) ok += a.say({ t: 'add', s: stroke(v, [[0, 0]]) })[0].t === 'add';
  assert.equal(ok, 80);
  assert.equal(look(b, v).length, 80);
});

test('S1 S4 S5 a screen is shown to the others, never stored, and goes when its phone goes', () => {
  const { paper, phone, phones, keep } = sheet(), a = phone('a'.repeat(16)), b = phone('b'.repeat(16)), e = 'eaaaaaaa';
  const eye = { t: 'eye', p: '0'.repeat(Geo.DEEP), f: [0.5, 0.25, 0.7, 1.4] };
  assert.deepEqual(a.say(eye), []); // not to the phone itself
  assert.deepEqual(b.got, [{ ...eye, e, o: 'a'.repeat(16) }]);
  assert.equal(keep.db.prepare('SELECT count(*) n FROM strokes').get().n, 0);
  b.got.length = 0;
  for (const bad of [{ p: 'x' }, { p: null }, { p: '0'.repeat(Geo.DEEP + 1) }, { f: null }, { f: [0, 0, 1] }, { f: [0, 0, 0, 1] }, { f: [0, 2, 1, 1] }, { f: [0, 0, 1, 1e9] }, { f: [0, 0, 1, '1'] }]) {
    a.say({ ...eye, ...bad });
  }
  assert.deepEqual(b.got, []);
  for (let i = 0; i < 100; i++) a.say(eye);
  assert.ok(b.got.length > 20 && b.got.length <= 40);
  b.got.length = 0;
  phones.shift();
  paper.count(a);
  assert.deepEqual(b.got, [{ t: 'eye', e, off: 1 }, { t: 'n', n: 1 }]);
});
