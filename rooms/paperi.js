// Yhteinen paperi (#1063): the one sheet everybody draws on, kept by one object of the Room class
// (server/api.js names it). Phones reach it at /api/paperi. Its sockets hibernate, so a sheet
// nobody is drawing on costs nothing.
//
// A stroke is one row, found by its level, its home cell's path, a random key its phone made and its
// drawer (geo.js says what the first ones are). The key makes sending again harmless: a stroke that
// is already there is left as it is. The drawer is what this object knows the socket as, never what
// a message says, and phones know a stroke by it too: a copied key touches nobody else's stroke.
//
// From a phone: {t:'see', q, at, c, l, up} asks for the strokes of some cells and levels (with
// `from`, the rest of a full answer), and 'add' and 'del' change the sheet. 'live' shows a stroke that
// is still being drawn and 'eye' where the phone's screen is; neither is ever stored. To the phones:
// 'hi', 'n' (how many are here), 'seen', 'add', 'gone', 'wipe', 'live', 'eye', and when something is
// refused 'no', 'slow' or 'full'.
import '../games/paperi/v3/geo.js';

const { UNIT, SEE, COLOURS, DEEP, valid, isPath, isKey, cellsFor, widest } = globalThis.Geo;
const isOwner = (o) => typeof o === 'string' && /^[a-f0-9]{16}$/.test(o);
const DAY = 86400e3;
// The whole Cloudflare account has 100,000 written and 5,000,000 read rows a day, and Unohdetut
// stops at 80 % of them, whoever used them. The sheet's own share leaves the rest for it.
export const LIMITS = { w: 30000, r: 2000000, bytes: 1.5e9, phones: 100 };
const BLOCK = { w: 20, r: 1000 };
export const ANSWER = 3000; // strokes in one answer; the phone asks for the rest
const PIECE = 300; // strokes in one message of it
const WIPE = 5000; // strokes one removal takes at a time
const RATES = { add: [2, 80], live: [10, 40], see: [5, 40], eye: [10, 40] }; // per second, and at once

export async function ownerOf(key) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('paperi:' + key)));
  return [...hash.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Rows used today. A block is written down before it is used, so a restart never forgets any. What is
// left of a block is lost each time the sheet wakes from a pause, so the blocks are small.
export class Share {
  constructor(kv, now = Date.now) {
    this.kv = kv;
    this.now = now;
    const day = kv.get('paperi-day');
    this.day = day || { date: 0, w: 0, r: 0 };
    this.used = { w: this.day.w, r: this.day.r };
  }
  spend(kind, n) {
    const date = Math.floor(this.now() / DAY);
    if (this.day.date !== date) {
      this.day = { date, w: 0, r: 0 };
      this.used = { w: 0, r: 0 };
    }
    this.used[kind] += n;
    if (this.used[kind] <= this.day[kind]) return;
    while (this.day[kind] < this.used[kind]) this.day[kind] += BLOCK[kind];
    this.used.w++;
    this.day.w = Math.max(this.day.w, this.used.w);
    this.kv.put('paperi-day', this.day);
  }
  left(kind) {
    this.spend(kind, 0);
    return this.used[kind] < LIMITS[kind];
  }
}

export class PaperSession {
  constructor(ctx, now = Date.now) {
    this.ctx = ctx;
    this.sql = ctx.storage.sql;
    this.now = now;
    this.sql.exec('CREATE TABLE IF NOT EXISTS strokes (lvl INTEGER NOT NULL, path TEXT NOT NULL, k TEXT NOT NULL, '
      + 'id INTEGER NOT NULL, owner TEXT NOT NULL, z INTEGER NOT NULL, y INTEGER NOT NULL, c INTEGER NOT NULL, '
      + 'w INTEGER NOT NULL, d TEXT NOT NULL, PRIMARY KEY (lvl, path, k, owner)) WITHOUT ROWID');
    this.share = new Share(ctx.storage.kv, now);
    this.levels = this.readLevels();
    this.last = 0;
    this.rates = new WeakMap();
  }

  // Runs one statement and counts its rows.
  run(q, ...args) {
    const cursor = this.sql.exec(q, ...args), rows = cursor.toArray();
    if (this.share) {
      this.share.spend('r', cursor.rowsRead);
      this.share.spend('w', cursor.rowsWritten);
    }
    return rows;
  }

  readLevels() {
    const out = new Set();
    for (let l = -1; ;) {
      const [row] = this.run('SELECT lvl FROM strokes WHERE lvl > ? ORDER BY lvl LIMIT 1', l);
      if (!row) return out;
      out.add(l = row.lvl);
    }
  }

  sockets() {
    return this.ctx.getWebSockets();
  }

  async accept(url) {
    const [client, ws] = Object.values(new WebSocketPair());
    const key = url.searchParams.get('key') || '';
    const refuse = (code, why) => {
      ws.accept();
      ws.close(code, why);
      return new Response(null, { status: 101, webSocket: client });
    };
    if (!/^[a-f0-9]{32}$/.test(key)) return refuse(4003, 'key');
    if (url.searchParams.get('v') !== '1') return refuse(4002, 'version');
    const o = await ownerOf(key);
    if (this.sockets().length >= LIMITS.phones) return refuse(4001, 'full');
    this.ctx.acceptWebSocket(ws);
    ws.serializeAttachment({ paper: 1, o, e: crypto.randomUUID().slice(0, 8) });
    this.send(ws, { t: 'hi', me: o, lv: [...this.levels] });
    this.count();
    return new Response(null, { status: 101, webSocket: client });
  }

  send(ws, m) {
    try { ws.send(typeof m === 'string' ? m : JSON.stringify(m)); } catch (e) { /* gone */ }
  }

  tell(m, except) {
    const text = JSON.stringify(m);
    for (const ws of this.sockets()) if (ws !== except) this.send(ws, text);
  }

  count(closing) {
    if (closing) this.tell({ t: 'eye', e: closing.deserializeAttachment()?.e, off: 1 }, closing);
    this.tell({ t: 'n', n: this.sockets().filter((ws) => ws !== closing).length }, closing);
  }

  // Whether this phone may do one more of these just now.
  may(ws, kind) {
    const [per, most] = RATES[kind], now = this.now();
    let all = this.rates.get(ws);
    if (!all) this.rates.set(ws, all = {});
    const r = all[kind] ||= { n: most, at: now };
    r.n = Math.min(most, r.n + Math.max(0, now - r.at) / 1000 * per);
    r.at = now;
    if (r.n < 1) return false;
    r.n--;
    return true;
  }

  message(ws, text) {
    if (typeof text !== 'string') return;
    if (text.length > 20000) return this.send(ws, { t: 'no' });
    let m;
    try { m = JSON.parse(text); } catch (e) { return; }
    const { o, e } = ws.deserializeAttachment() || {};
    if (!m || typeof m !== 'object' || !o) return;
    if (m.t === 'add') this.add(ws, o, m.s);
    else if (m.t === 'del') this.del(ws, o, m);
    else if (m.t === 'see') this.see(ws, m);
    else if (m.t === 'live') this.live(ws, o, m);
    else if (m.t === 'eye') this.eye(ws, o, e, m);
  }

  // Where one phone's screen is: a cell, and in its widths the screen's middle and size. It is only
  // passed on; phones tell it again when somebody comes. `off`: the game is not on the screen.
  eye(ws, o, e, m) {
    if (!e || !this.may(ws, 'eye')) return;
    if (m.off) return this.tell({ t: 'eye', e, off: 1 }, ws);
    if (!isPath(m.p) || m.p.length > DEEP || !Array.isArray(m.f) || m.f.length !== 4) return;
    if (!m.f.every((n, i) => Number.isFinite(n) && (i < 2 ? n >= 0 && n <= 1 : n > 0 && n <= 64))) return;
    this.tell({ t: 'eye', e, o, p: m.p, f: m.f }, ws);
  }

  live(ws, o, m) {
    if (!isKey(m.k) || !this.may(ws, 'live')) return;
    if (m.x) return this.tell({ t: 'live', o, k: m.k, x: 1 }, ws);
    const far = 16 * UNIT, whole = (n, a, b) => Number.isInteger(n) && n >= a && n <= b;
    if (!isPath(m.p) || m.p.length > DEEP || !whole(m.c, 0, COLOURS - 1) || !whole(m.w, 1, widest(m.p.length, m.p.length))) return;
    if (!Array.isArray(m.a) || !m.a.length || m.a.length > 400 || m.a.length % 2 || !m.a.every((n) => whole(n, -far, far))) return;
    this.tell({ t: 'live', o, k: m.k, p: m.p, c: m.c, w: m.w, a: m.a }, ws);
  }

  add(ws, o, s) {
    if (!valid(s)) return this.send(ws, { t: 'no', k: s && isKey(s.k) ? s.k : '' });
    if (!this.may(ws, 'add')) return this.send(ws, { t: 'slow', k: s.k });
    if (!this.share.left('w') || !this.share.left('r')) return this.send(ws, { t: 'full', why: 'day' });
    if (this.sql.databaseSize > LIMITS.bytes) return this.send(ws, { t: 'full', why: 'size' });
    // Arrival order: the clock in thousandths of a ms, and always more than the one before.
    this.last = Math.max(this.last + 1, this.now() * 1000);
    const l = s.p.length;
    const [fresh] = this.run('INSERT INTO strokes (lvl, path, k, id, owner, z, y, c, w, d) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) '
      + 'ON CONFLICT DO NOTHING RETURNING id', l, s.p, s.k, this.last, o, s.z, s.y, s.c, s.w, JSON.stringify(s.d));
    if (!fresh) { // sent again: its answer was lost
      const [row] = this.run('SELECT * FROM strokes WHERE lvl = ? AND path = ? AND k = ? AND owner = ?', l, s.p, s.k, o);
      return this.send(ws, { t: 'add', s: strokeOf(row) });
    }
    this.levels.add(l);
    this.tell({ t: 'add', s: { k: s.k, p: s.p, z: s.z, y: s.y, c: s.c, w: s.w, d: s.d, i: fresh.id, o } });
  }

  del(ws, o, m) {
    if (!isKey(m.k) || !isPath(m.p)) return;
    if (!this.may(ws, 'add')) return this.send(ws, { t: 'slow', k: m.k });
    if (!this.share.left('w') || !this.share.left('r')) return this.send(ws, { t: 'full', why: 'day' });
    // Only an own one is ever found; if there is none, it was removed already.
    if (!this.remove(m.p, m.k, o)) this.send(ws, { t: 'gone', p: m.p, k: m.k, o });
  }

  // Takes one stroke away for everyone.
  remove(p, k, o) {
    const [gone] = this.run('DELETE FROM strokes WHERE lvl = ? AND path = ? AND k = ? AND owner = ? RETURNING k', p.length, p, k, o);
    if (gone) this.tell({ t: 'gone', p, k, o });
    return gone ? 1 : 0;
  }

  // The view a message names: its middle cell and the cells around it, or null.
  asked(m, most) {
    const near = (n) => Number.isInteger(n) && Math.abs(n) <= 9;
    if (!isPath(m.at) || m.at.length > DEEP || !Array.isArray(m.c) || !m.c.length || m.c.length > most) return null;
    return m.c.every((c) => Array.isArray(c) && c.length === 2 && c.every(near)) ? m.c : null;
  }

  // Sends the strokes of the cells and levels asked for, up to ANSWER of them. If there are more,
  // `next` says where it stopped, and the phone asks the same again with that as `from`: the level,
  // the cell, and the last stroke's path, key and drawer. Every refused question is answered too.
  see(ws, m) {
    const c = this.asked(m, 120), v = m.at?.length, q = m.q, from = m.from || [-1];
    const whole = (list, most, a, b) => Array.isArray(list) && list.length <= most && list.every((l) => Number.isInteger(l) && l >= a && l <= b);
    if (!c || !Number.isSafeInteger(q) || !whole(m.l, SEE + 1, v, v + SEE) || !whole(m.up, DEEP, 0, v - 1)
      || (m.from && !(Array.isArray(from) && Number.isInteger(from[0]) && isPath(from[1]) && isPath(from[2]) && isKey(from[3]) && isOwner(from[4])))) {
      return this.send(ws, { t: 'no', q });
    }
    if (!this.may(ws, 'see')) return this.send(ws, { t: 'slow', q });
    let out = [], room = ANSWER;
    for (const l of [...new Set([...m.up, ...m.l])].sort((a, b) => a - b)) {
      if (l < from[0] || !this.levels.has(l)) continue;
      const cells = cellsFor(m.at, c, l), start = l === from[0] ? Math.max(0, cells.indexOf(from[1])) : 0;
      for (let n = start; n < cells.length; n++) {
        if (!this.share.left('r')) return this.send(ws, { t: 'full', why: 'day' });
        const p = cells[n], after = l === from[0] && p === from[1] ? from.slice(2, 5) : [p, '', ''];
        const rows = this.run('SELECT * FROM strokes WHERE lvl = ? AND (path, k, owner) > (?, ?, ?) AND path >= ? AND path < ? ORDER BY path, k, owner LIMIT ?',
          l, ...after, p, p + '4', room);
        room -= rows.length;
        for (const row of rows) {
          out.push(strokeOf(row));
          if (out.length === PIECE) { this.send(ws, { t: 'seen', q, s: out }); out = []; }
        }
        const last = rows.at(-1);
        if (!room) return this.send(ws, { t: 'seen', q, s: out, end: 1, next: [l, p, last.path, last.k, last.owner] });
      }
    }
    this.send(ws, { t: 'seen', q, s: out, end: 1 });
  }

  // The owner of the site removes one stroke, or everything one phone has drawn (WIPE strokes at a
  // time; `more` says to ask again). server/api.js has checked the admin key.
  admin(m) {
    if (m?.op === 'one' && isKey(m.k) && isPath(m.p) && isOwner(m.o)) return { ok: true, n: this.remove(m.p, m.k, m.o) };
    if (m?.op !== 'all' || !isOwner(m.o)) return null;
    let rows;
    this.ctx.storage.transactionSync(() => {
      rows = this.run('SELECT path, k FROM strokes WHERE owner = ? LIMIT ?', m.o, WIPE);
      for (const r of rows) this.run('DELETE FROM strokes WHERE lvl = ? AND path = ? AND k = ? AND owner = ?', r.path.length, r.path, r.k, m.o);
    });
    const more = rows.length === WIPE;
    if (!more) this.tell({ t: 'wipe', o: m.o });
    return { ok: true, n: rows.length, more };
  }
}

function strokeOf(r) {
  return { k: r.k, p: r.path, z: r.z, y: r.y, c: r.c, w: r.w, d: JSON.parse(r.d), i: r.id, o: r.owner };
}
