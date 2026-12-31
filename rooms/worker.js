import { bindTrade } from './trading.js';
import { Town } from './taival.js';
import { soloSupport } from './solo.js';

const savedWorld = room => ['palikkamaa/5','last-signal/21'].includes(room.game+'/'+room.v);
import { WorldSession } from './unohdetut.js';
import { PaperSession } from './paperi.js';
// Live game rooms (#27): one Durable Object per 4-letter room code, holding the phones of one
// game together over WebSockets. Phones reach it through the site's own address:
// pelit.vilpponen.fi/api/rooms/<CODE>?key=<key>&name=<name>[&host=1] (server/api.js forwards it).
//
// `key` is the phone's own secret. The room never shows it: a phone's public id is a hash of its
// key, sent back to it alone as {t: 'you', id}, and everyone else knows it only by that id. So
// nobody can take another phone's place (or the host's) by copying an id from `peers`.
//
// The room is only a relay with a member list. One phone, the host (at first the one that made
// the room), runs the game; the room passes the host's messages on to the others (all of them, or the one named in
// `to`), and everyone else's messages to the host, with `from` set to the sender's id. Whenever
// someone comes or goes, everyone gets {t: 'peers', host, members: [{id, name, on}]}.
//
// A refused join is a WebSocket closed at once with a code and a Finnish reason the game shows:
// 4004 no such room, 4001 room full, 4009 code in use, 4000 the same phone joined again.
// Sockets use the hibernation API, so a quiet room costs nothing while it waits.
//
// The shared client (public/rooms.js, #34) also says which game and version the host is playing
// (`game`, `v`) and how many phones the game takes (`max`, 2-8). The room keeps them from the
// host's join and sends `game` and `v` in every `peers`, so a guest on another game or version can
// move to the right one. A join without them (Kirkkis v2) works as before: 5 phones.
//
// Public rooms (#50): the host may list its room for anyone playing the same game. It sends
// {t: '_list', on} (not passed on to anyone): on while the room is public. A game started alone can
// be public too (#1024), except the two whose world is the host's own save (savedWorld).
// The room is listed only while that is on, the host is connected and there is space. The list is
// one more object of this same class, named LOBBY (no room code can be that name); each room tells
// it its state, and phones read it with GET /api/rooms?game=<slug> (server/api.js), or every game's
// with GET /api/rooms, which the shelf's front page shows (#203). A listing not
// refreshed for LISTED_FOR is dropped, so a room that vanished without saying so leaves the list.
//
// A typed code (#1024): a plain GET of a room, without a WebSocket, says which game it plays,
// {game, v}, so the shelf can open the right page. It says nothing about who is in.
//
// Voice (#322): a {t: '_rtc', to} message, the setup of a voice call between two phones, goes from
// any phone, a guest too, to the one phone named in `to`, with `from` set to the sender. The sound
// itself goes between the phones, never through the room.
//
// Friends (#324): a phone with a nickname joins with `fid`, its public friend id (a hash of its
// secret player id, server/api.js pidOf), and the room sends it with that member in `peers`, so
// the others can ask it to be their friend. A join without it is as before.
//
// The crown (#875): `room.host`, the phone that runs the round, is not the room's maker for good.
// The room alone decides who it is, and moves it when the host leaves, stays away too long, or is
// clearly slower than another phone. Only for pages that know how (`lead=1` in the join, the host's
// and the new one's). Those answer to three messages of their own, never passed on:
//   {t: '_fit', ms, h, w, r, carry}  ms estimates the cost of running the round (lower is better).
//     h marks a hidden page, w a phone without a seat. The host's r says what a move would do.
//     A broadcast _start with carry: 1 names the live round. The optional _fit field carry holds
//     that round's ID on the host while r is CARRY and on a guest once it has a live snapshot.
//   {t: '_quiet'}             a guest hears nothing: look whether the host is still there
// and `_ping`, which Cloudflare answers with `_pong` without waking the room; its time also tells
// a host whose phone froze with the connection still open.

const CODE = /^[A-Z]{4}$/;
const KEY = /^[a-f0-9]{32}$/;
const GAME = /^[a-z0-9-]{1,40}$/;
export const MAX_PLAYERS = 5; // when the host does not say
export const MOST_PLAYERS = 8; // the most a host may ask for
export const IDLE = 6 * 3600e3; // an empty room is forgotten after this long
const MSG_MAX = 64000; // a game message; Last Signal sends its whole save, over 20 000 once its chart is explored (#375)
export const LOBBY = 'lobby'; // the name of the object that keeps the list of public rooms
export const LISTED_FOR = 3 * 60e3; // the host refreshes its listing every minute (public/rooms.js)
const LISTED_MOST = 10;
const LISTED_ALL = 30; // the shelf's list of every game's public rooms (#203)
// What moving the crown would do right now, as the host says it (#875).
export const R = {
  LOBBY: 0, // the room screen: nothing is lost
  ROUND: 1, // the round would end
  CARRY: 2, // the round goes on from another phone
  KEEP: 3, // never while the host is away: a game in turns waits, or the world is the host's own save
  MOVING: 4, // the host is changing the game
  OVER: 5, // the end screen is up
};
// How long the host may be away: short when the round goes on, long when it would be lost or the
// host may only be sending the invitation. The limits below are guesses, not measured (#875).
export const AWAY = 30e3;
export const AWAY_CARRY = 2e3;
const CARRY_FALLBACK = 10e3;
export const SILENT = 12e3; // three missed `_ping`s: the phone is asleep behind an open connection
export const SETTLED = 60e3; // a better phone takes over at most this often
// The host must cost this many times the best phone, and this many ms more.
const WORSE = { [R.LOBBY]: [1.5, 60], [R.CARRY]: [2, 150] };

// A phone's public id: the first 32 hex digits of SHA-256 of its secret key.
export async function publicId(key) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)));
  return [...hash.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function cleanName(name) {
  if (typeof name !== 'string') return '';
  const s = name.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
  return [...s].length <= 16 ? s : '';
}

// What the host says about its game: {game, v, max}, each only when it is valid.
export function gameOf(params) {
  const out = {}, game = params.get('game') || '', v = +params.get('v'), max = +params.get('max');
  if (GAME.test(game)) out.game = game;
  if (Number.isInteger(v) && v >= 1 && v <= 999) out.v = v;
  if (Number.isInteger(max) && max >= 2) out.max = Math.min(MOST_PLAYERS, max);
  return out;
}

export class Room {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    // {host, members: {id: name}, fids?: {id: fid}, code, game?, v?, max?, listed?, told?, watch?,
    //  lead?, r?, pub?, awayAt?, movedAt?}, read from storage on first use
    this.room = undefined;
    if (ctx.setWebSocketAutoResponse) ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('_ping', '_pong'));
  }

  async load() {
    if (this.room === undefined) this.room = (await this.ctx.storage.get('room')) || null;
    return this.room;
  }

  async store(room) {
    this.room = room;
    try {
      if (room) await this.ctx.storage.put('room', room);
      else await this.ctx.storage.delete('room');
    } catch (e) { this.room = undefined; throw e; }
  }

  // The open sockets, with who is on each; `except` is one closing just now.
  open(except) {
    return this.ctx.getWebSockets()
      .filter((ws) => ws !== except)
      .map((ws) => ({ ws, ...(ws.deserializeAttachment() || {}) }));
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === 'GET' && /^\/api\/rooms\/[A-Za-z]{4}$/.test(url.pathname) && request.headers.get('upgrade') !== 'websocket') {
      const room = await this.load();
      const found = room && room.game && room.v;
      return new Response(JSON.stringify(found ? { game: room.game, v: room.v } : { error: 'no such room' }), {
        status: found ? 200 : 404,
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
      });
    }
    if (url.pathname === '/api/taival/town' || ['/taival/reserve','/taival/budget','/taival/pair'].includes(url.pathname)) {
      // Share the account budget with the world that receives the usage report.
      this.world ??= new WorldSession(this.ctx, cleanName);
      const budget = this.world.budget;
      if (url.pathname === '/taival/reserve') {
        const rows = Number(url.searchParams.get('rows'));
        const ok = request.method === 'POST' && Number.isInteger(rows) && rows >= 0 && rows <= 46 &&
          budget.reserve(Date.now(),20,6,rows);
        return new Response(null,{status:ok ? 204 : 503});
      }
      const key = url.hostname.endsWith('.ai-pelit.pages.dev') ? 'previewTown' : 'liveTown';
      this[key] ??= new Town(units => {
        try {
          if (units === 20) return budget.reserve(Date.now(),20,0,0);
          return budget.check(Date.now(),units) === 'ok';
        } catch { return false; }
      });
      if (url.pathname==='/taival/budget') {
        const {action} = await request.json();
        const rows = {bind:0,register:44,stage:150,status:2,cancel:6,history:0}[action];
        const now = Date.now();
        const ok = Number.isInteger(rows) && budget.reserve(now,20,40,rows) &&
          (action!=='bind' || budget.reserve(now,400,800,400,true));
        return new Response(null,{status:ok ? 204 : 503});
      }
      if (url.pathname==='/taival/pair') return bindTrade(this[key],await request.json());
      return this[key].accept(cleanName(url.searchParams.get('name')));
    }
    if (url.pathname === '/api/admin/world-chapters') {
      if(request.method!=='POST') return new Response(null,{status:405});
      this.world ??= new WorldSession(this.ctx, cleanName);
      const counts=this.world.chapters(url.searchParams.get('steps')==='1');
      return Response.json(counts,{status:counts?200:503,headers:{'Cache-Control':'no-store'}});
    }
    if (url.pathname === '/api/unohdetut' || url.pathname === '/api/admin/world-usage') {
      if (request.method === 'POST' && url.pathname === '/api/admin/world-usage') {
        const sample = await request.json();
        this.world ??= new WorldSession(this.ctx, cleanName);
        return Response.json({ok:this.world.update(sample)});
      }
      this.world ??= new WorldSession(this.ctx, cleanName);
      return this.world.accept();
    }
    if (url.pathname === '/api/paperi') return this.paper().accept(url);
    if (url.pathname === '/api/admin/paperi') {
      const done = this.paper().admin(await request.json());
      return Response.json(done || { error: 'bad request' }, { status: done ? 200 : 400 });
    }
    if (url.pathname === '/lobby') return this.lobby(request, url);
    if (request.headers.get('upgrade') !== 'websocket') return new Response('websocket only', { status: 426 });
    const code = (url.pathname.split('/').pop() || '').toUpperCase();
    const key = url.searchParams.get('key') || '', name = cleanName(url.searchParams.get('name'));
    let wantsHost = url.searchParams.get('host') === '1';
    const fid = url.searchParams.get('fid') || '';
    const watch = url.searchParams.get('watch') === '1', lead = url.searchParams.get('lead') === '1';
    if (!CODE.test(code) || !KEY.test(key) || !name) return new Response('bad code, key or name', { status: 400 });
    const id = await publicId(key);

    let room = await this.load();
    const open = this.open();
    const q = url.searchParams, expected = q.get('expect');
    // After confirmation the host has a live competition, possibly before
    // its broadcast arrived. Resume only this instance's pending first round.
    const pending = wantsHost && room?.first && q.has('rejoin') &&
      room.first.round === q.get('round') && room.first.solo === q.get('handoff');
    const solo = q.get('solo') || (pending ? room.first.solo : null);
    if (q.has('rejoin') && (room?.instance !== q.get('rejoin') || !Object.hasOwn(room.members,id)))
      return refuse(4004, 'Huone suljettiin');
    if (expected && room && soloSupport(room.game,room.v) !== 'legacy' &&
        (q.get('approved') !== room.host + ':' + room.instance || !open.some(o => o.id === room.host && !this.gone(o,Date.now()))))
      return refuse(4004, 'Kierros ei ole saatavilla');
    if (q.has('invitation') && (room?.instance !== q.get('invitation') ||
        !soloSupport(room.game, room.v))) return refuse(4004, 'Kutsu on vanhentunut');
    if (room && (solo || expected || q.has('invitation')) &&
        (q.has('game') || q.has('v') || soloSupport(room.game, room.v) !== 'legacy') &&
        (q.get('game') !== room.game || q.get('v') !== String(room.v)))
      return refuse(4004, 'Peli on vaihtunut');
    if (expected && room?.solo !== expected) return refuse(4004, 'Kierros on vaihtunut');
    if (room?.solo && (q.get('preview') !== '1' || (id === room.host && !wantsHost)))
      return refuse(4004, 'Avaa peli uudelleen hyllyltä');
    if (solo) {
      if (!room && soloSupport(q.get('game'),q.get('v')) === 'disabled') return refuse(4004, 'Peli ei ole saatavilla');
      if (!wantsHost || !KEY.test(solo) || !soloSupport(q.get('game'), q.get('v')) || !lead)
        return refuse(4004, 'Peli ei ole saatavilla');
      if (!room && q.has('resume')) return refuse(4004, 'Huone suljettiin');
      // Resume even if the replay message itself was lost before disconnect.
      if (room?.solo && room.host === id && q.has('resume') && q.get('previous') === room.solo)
        room = {...room, solo};
      if (room && (room.host !== id || (room.solo !== solo && room.first?.solo !== solo &&
          !(room.receipt?.solo === solo && room.receipt.round === q.get('round') && q.get('rejoin') === room.instance))))
        return refuse(4009, 'Koodi on jo käytössä');
      if (room?.awayAt && Date.now() >= room.awayAt + AWAY) return refuse(4004, 'Huone suljettiin');
    } else if (wantsHost && (room?.solo || room?.first && soloSupport(room.game,room.v) !== 'legacy')) return refuse(4009, 'Koodi on jo käytössä');
    // The crown moved while this phone was away: its page still asks to be the host, and it comes
    // back as a player (#875).
    if (wantsHost && lead && room && room.host !== id && Object.hasOwn(room.members, id)) wantsHost = false;
    if (wantsHost && (!room || (room.host !== id && !open.length))) {
      // A new room, or one everyone has left. `told` makes it clear any old listing of this code.
      room = { ...(solo ? {solo, instance:solo} : {}), host: id, members: {}, code, told: true, ...gameOf(url.searchParams) };
    } else if (wantsHost && room.host !== id) {
      return refuse(4009, 'Koodi on jo käytössä');
    } else if (wantsHost && room.host === id) {
      // The original host may rejoin on another game without changing the room code.
      // Never shrink the capacity below the members already in the room.
      const next = gameOf(url.searchParams);
      // A host whose page lets the extra ones watch (#869) may.
      if (!watch && (next.max || room.max || MAX_PLAYERS) < Object.keys(room.members).length) {
        return refuse(4001, 'Huone on täynnä');
      }
      if (next.game !== room.game || next.v !== room.v) delete room.receipt;
      Object.assign(room, next);
    } else if (!room) {
      return refuse(4004, 'Huonetta ei löydy');
    }
    if (wantsHost) { room.watch = watch; room.lead = lead; }
    // More phones than the game has seats: those without one watch the round (#869), when both the
    // host's page and this one know how. An older page is refused as before.
    const seats = room.watch && watch ? MOST_PLAYERS : room.max || MAX_PLAYERS;
    if (!Object.hasOwn(room.members, id) && Object.keys(room.members).length >= seats) {
      return refuse(4001, 'Huone on täynnä');
    }
    if (savedWorld(room) && (room.solo || room.first) && (id !== room.host || room.members[id] !== name))
      room.revision = (room.revision || 0) + 1;
    room.members[id] = name;
    room.fids = room.fids || {};
    if (KEY.test(fid)) room.fids[id] = fid; else delete room.fids[id];
    await this.store(room);

    // The same phone again (a reload, a new connection): only the newest socket stays.
    for (const o of open) if (o.id === id) try { o.ws.close(4000, 'Avattu toisaalla'); } catch (e) { /* gone */ }

    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    pair[1].serializeAttachment({ id, lead, at: Date.now() });
    send(pair[1], JSON.stringify({ t: 'you', id }));
    await this.ctx.storage.deleteAlarm(); // an empty room's; settle() sets its own again
    await this.settle();
    await this.peers();
    await this.tell();
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  // The shared sheet of Yhteinen paperi, in the one object that keeps it (#1063).
  paper() {
    return (this.sheet ??= new PaperSession(this.ctx));
  }

  async webSocketMessage(ws, data) {
    if (ws.deserializeAttachment()?.paper) return this.paper().message(ws, data);
    if (typeof data !== 'string' || data.length > MSG_MAX) return;
    let msg;
    try { msg = JSON.parse(data); } catch (e) { return; }
    if (!msg || typeof msg !== 'object') return;
    const me = ws.deserializeAttachment() || {};
    const room = await this.load();
    if (!room) return;
    if (room.solo || room.first || msg.t === '_share' || msg.t === '_fit' || msg.t === '_start') {
      if (!this.ctx.getWebSockets().includes(ws) || !Object.hasOwn(room.members, me.id)) return;
    }
    const guarded = savedWorld(room);
    if (guarded && ['peers','you','_decision'].includes(msg.t)) return;
    if (msg.t === '_replay') {
      if (!room.solo || me.id !== room.host || room.solo !== msg.solo || !KEY.test(msg.next)) return;
      room.solo = msg.next;
      await this.store(room);
      await this.peers();
      return;
    }
    // Commit the first shared roster before acknowledging it. If the reply is
    // lost the same host sees it again on reconnect, until it sends _start.
    if (msg.t === '_share') {
      if (me.id !== room.host) return;
      const ids = [...new Set(this.open().map(o => o.id))];
      // A watch-capable host selects the seats, but must have seen everyone
      // connected, including those sitting out. Older clients seat everyone.
      const roster = msg.roster === undefined ? msg.ids : msg.roster;
      const capacity = room.max || MAX_PLAYERS;
      if (room.solo && msg.solo === room.solo && /^[a-f0-9]{10}$/.test(msg.round) &&
          (!guarded || (msg.instance === room.instance && Number.isSafeInteger(room.revision) &&
            msg.revision === room.revision && !room.pub && !room.listed)) &&
          ids.length >= 2 && (room.watch || ids.length <= capacity) &&
          Array.isArray(roster) && ids.length === roster.length && ids.every(id => roster.includes(id)) &&
          Array.isArray(msg.ids) && msg.ids.length === Math.min(capacity, ids.length) &&
          new Set(msg.ids).size === msg.ids.length && msg.ids.includes(room.host) && msg.ids.every(id => ids.includes(id))) {
        room.first = {solo: room.solo, round: msg.round, players: msg.ids.map(id => ({id, name:room.members[id]}))};
        if (guarded) Object.assign(room.first, {revision:room.revision, roster});
        delete room.solo;
        room.r = R.ROUND;
        await this.store(room);
      }
      await this.peers();
      if (!guarded || !room.first && !room.receipt) send(ws, JSON.stringify({t:'_decision', round:msg.round}));
      return;
    }
    if ((room.solo || room.first && soloSupport(room.game,room.v) !== 'legacy') && me.id === room.host && msg.t === 'bye') return this.retirePreview();
    if (msg.t === 'bye') { // leaving for good, not dropping off
      delete room.members[me.id];
      if (room.fids) delete room.fids[me.id];
      await this.store(room);
      try { ws.close(1000, 'Poistuit'); } catch (e) { /* gone */ }
      if (!Object.keys(room.members).length) {
        // An intentional last departure frees the code right away. A dropped socket
        // still keeps its seat and continues to use the old six-hour timeout.
        await this.tell(ws, true);
        this.room = null;
        await this.ctx.storage.deleteAlarm();
        await this.ctx.storage.deleteAll();
      } else {
        await this.settle(ws); // the host left: the next one before anyone hears of it
        await this.peers(ws);
        await this.tell(ws);
      }
      return;
    }
    if (msg.t === '_fit' || msg.t === '_quiet') { // #875
      if (msg.t === '_fit') {
        const ms = Number.isFinite(msg.ms) && msg.ms > 0 ? Math.min(1e5, Math.round(msg.ms)) : 0;
        // A former host's page says `r` until it has heard that it is a player.
        const carry = msg.carry && msg.carry === room.live ? msg.carry : undefined;
        ws.serializeAttachment({ ...me, ms, at: Date.now(), carry, h: msg.h === 1, w: msg.w === 1,
          was: !!me.was && msg.r !== undefined });
        if (me.id === room.host && Object.values(R).includes(msg.r) && (room.r !== msg.r || room.carry !== carry)) {
          room.r = msg.r;
          room.carry = carry;
          await this.store(room);
        }
      }
      if (await this.settle()) { await this.peers(); await this.tell(); }
      return;
    }
    if (msg.t === '_list') { // the host lists its room, or takes it off the list
      if (me.id !== room.host || guarded && (room.solo || room.first)) return;
      room.listed = msg.on === true;
      room.pub = msg.pub === true; // the switch itself, for the next host (#875)
      await this.store(room);
      await this.tell();
      return;
    }
    const open = this.open();
    if (msg.t === '_rtc') { // a voice call's setup: to the one phone named, from anyone (#322)
      if (typeof msg.to !== 'string' || msg.to === me.id) return;
      msg.from = me.id;
      const text = JSON.stringify(msg);
      for (const o of open) if (o.id === msg.to) send(o.ws, text);
      return;
    }
    if (guarded && room.first && me.id !== room.host && msg.t !== 'hello') return;
    if (room.first && soloSupport(room.game,room.v) !== 'legacy' && me.id === room.host &&
        (msg.t !== '_start' || msg.round !== room.first.round || msg.to || msg.over ||
         !Array.isArray(msg.players) || msg.players.length !== room.first.players.length ||
         room.first.players.some((p,i) => msg.players[i]?.id !== p.id || msg.players[i]?.name !== p.name))) return;
    if (room.solo) {
      if (me.id !== room.host) {
        if (msg.t !== 'hello') return;
      } else if (msg.t === 'race') {
        if (msg.round !== room.solo || !['aitajuoksu/17','eukonkanto/5'].includes(room.game+'/'+room.v)) return;
      } else if (!['_watch','_wait','s','pic'].includes(msg.t)) return;
    }
    // Only the broadcast starts a new round. A targeted replay can be an older result.
    if (me.id === room.host && !msg.to && (msg.t === '_start' || msg.t === '_lobby')) {
      const live = msg.t === '_start' && msg.carry === 1 && !msg.over && typeof msg.round === 'string' &&
        /^[a-f0-9]{10}$/.test(msg.round) ? msg.round : undefined;
      const first = room.first && msg.t === '_start' && msg.round === room.first.round;
      // A proposal authorizes exactly the phones shown, including watchers.
      if (first && guarded) {
        const {roster, revision} = room.first;
        if (revision !== room.revision || !roster || roster.length !== open.length ||
            !roster.every(id => open.some(o => o.id === id))) return this.retirePreview();
        room.receipt = room.first;
      }
      const retire = room.receipt && (msg.t === '_lobby' || msg.round !== room.receipt.round);
      if (retire) delete room.receipt;
      if (first || retire || live !== room.live) {
        if (first) delete room.first;
        room.live = live;
        delete room.carry;
        await this.store(room);
      }
    }
    if (me.was) return; // still the round of a host that is one no more (#875)
    if (me.id === room.host) {
      for (const o of open) if (o.id !== me.id && (!msg.to || o.id === msg.to)) send(o.ws, data);
      if (room.receipt && msg.t === '_start' && !msg.to) await this.peers();
    } else {
      msg.from = me.id;
      const text = JSON.stringify(msg);
      for (const o of open) if (o.id === room.host) send(o.ws, text);
    }
  }

  async retirePreview() {
    await this.tell(null, true);
    await this.store(null);
    await this.ctx.storage.deleteAlarm();
    for (const o of this.open()) try { o.ws.close(4004, 'Huone suljettiin'); } catch {}
  }

  async webSocketClose(ws) {
    if (ws.deserializeAttachment()?.paper) return this.paper().count(ws);
    await this.settle(ws);
    await this.peers(ws);
    await this.tell(ws);
  }

  async webSocketError(ws) {
    await this.webSocketClose(ws);
  }

  // One alarm for two things: an empty room is forgotten, and a host away too long is replaced.
  async alarm() {
    const room = await this.load();
    if (this.open().length) {
      if (await this.settle()) { await this.peers(); await this.tell(); }
      return;
    }
    if (room && room.awayAt) { await this.settle(); return; } // emptied while waiting for the host
    if (room) await this.tell(null, true);
    this.room = null;
    await this.ctx.storage.deleteAll();
  }

  // When this phone was last heard from.
  heard(o) {
    const t = this.ctx.getWebSocketAutoResponseTimestamp && this.ctx.getWebSocketAutoResponseTimestamp(o.ws);
    return Math.max(o.at || 0, t ? +t : 0);
  }

  gone(o, now) {
    return !o || !!o.h || now - this.heard(o) > SILENT;
  }

  // Who runs the round (#875): looks at the phones here now and moves the crown if it is time.
  // Called whenever something it looks at may have changed; `closing` is a socket closing just now.
  // Answers whether the crown moved; the caller then tells everyone.
  async settle(closing) {
    const room = await this.load();
    if (!room) return false;
    const now = Date.now(), open = this.open(closing);
    const here = async () => { if (room.awayAt) { delete room.awayAt; await this.store(room); await this.ctx.storage.deleteAlarm(); } };
    if (room.solo || room.first && soloSupport(room.game,room.v) !== 'legacy') {
      const owner = open.find(o => o.id === room.host);
      if (!this.gone(owner, now)) await here();
      else {
        const since = room.awayAt || (owner && !owner.h ? this.heard(owner) : now);
        if (now >= since + AWAY) await this.retirePreview();
        else if (!room.awayAt || !closing) {
          if (!room.awayAt) { room.awayAt = since; await this.store(room); }
          await this.ctx.storage.setAlarm(since + AWAY);
        }
      }
      return false;
    }
    if (!open.length) {
      await here();
      await this.ctx.storage.setAlarm(now + IDLE);
      return false;
    }
    if (!room.lead) return false;
    const left = !Object.hasOwn(room.members, room.host), host = open.find((o) => o.id === room.host);
    // The best first: one with a seat in the round, then the cheapest; a missing number is last.
    const able = open.filter((o) => o.lead && o.id !== room.host && Object.hasOwn(room.members, o.id))
      .sort((a, b) => !!a.w - !!b.w || (a.ms || 1e9) - (b.ms || 1e9));
    const best = able.find((o) => !this.gone(o, now)) || (left && able[0]);
    if (left) return best ? this.crown(room, best.id, now) : false;
    if (this.gone(host, now)) {
      if (room.r === R.KEEP) return false;
      const since = room.awayAt || (host && !host.h ? this.heard(host) : now);
      // A seat alone does not mean the phone has received a snapshot yet.
      const player = room.r === R.CARRY && room.carry && able.find(o =>
        !o.was && !o.w && o.carry === room.carry && !this.gone(o, now));
      const due = since + (room.r !== R.CARRY ? AWAY : player ? AWAY_CARRY : CARRY_FALLBACK);
      // Nobody awake to take it: looked at again when one of them wakes up.
      if (now >= due && best) return this.crown(room, (player || best).id, now);
      if (room.awayAt !== since) { room.awayAt = since; await this.store(room); }
      if (now < due) await this.ctx.storage.setAlarm(due);
      return false;
    }
    if (room.awayAt) { await here(); return false; }
    const limit = WORSE[room.r];
    if (!limit || !best || !best.ms || !host.ms || now - (room.movedAt || 0) < SETTLED) return false;
    if (room.r === R.CARRY && best.w) return false;
    if (host.ms < best.ms * limit[0] || host.ms - best.ms < limit[1]) return false;
    // An older page would not follow a move it did not need. In a public room the faster phone may
    // be a stranger's, and the crown is also the room's controls.
    if (room.pub || !open.every((o) => o.lead)) return false;
    return this.crown(room, best.id, now);
  }

  async crown(room, id, now) {
    for (const o of this.open()) {
      if (o.id !== room.host && !o.was) continue;
      const { ws, ...att } = o;
      ws.serializeAttachment({ ...att, was: o.id !== id });
    }
    delete room.receipt;
    room.host = id;
    room.movedAt = now;
    room.listed = false; // the new host lists it again
    delete room.awayAt;
    await this.store(room);
    await this.ctx.storage.deleteAlarm();
    return true;
  }

  // Tells everyone who is in the room and who is connected right now. After hibernation the
  // object wakes up new, so the room is read from storage first.
  async peers(closing) {
    const room = await this.load();
    if (!room) return;
    const open = this.open(closing), on = new Set(open.map((o) => o.id));
    const text = JSON.stringify({
      t: 'peers',
      host: room.host,
      ...(room.instance ? {instance:room.instance} : {}),
      ...(room.solo ? {solo:room.solo} : {}),
      ...(room.receipt ? {receipt:room.receipt} : {}),
      ...(room.revision ? {revision:room.revision} : {}),
      ...(room.first ? {first:room.first} : {}),
      ...(room.game ? { game: room.game } : {}),
      ...(room.v ? { v: room.v } : {}),
      ...(room.lead ? { lead: 1 } : {}),
      ...(room.lead && room.pub ? { pub: 1 } : {}),
      members: Object.entries(room.members).map(([id, name]) => ({
        id, name, on: on.has(id), ...(room.fids && room.fids[id] ? { fid: room.fids[id] } : {}),
      })),
    });
    for (const o of open) send(o.ws, text);
  }

  // Tells the list whether this room is on it: public, waiting between rounds, its host here, and
  // space left. A listed room says so every time (that keeps it on the list); one that is not says
  // so once.
  async tell(closing, gone = false) {
    const room = await this.load();
    if (!room || !room.code || !this.env.ROOMS) return;
    const n = Object.keys(room.members).length, max = room.max || MAX_PLAYERS;
    const hostOn = this.open(closing).some((o) => o.id === room.host);
    const listed = !gone && !!room.listed && !!room.game && hostOn && n < max;
    if (!listed && !room.told) return;
    const entry = listed ? { game: room.game, v: room.v || 1, n, max } : null;
    try {
      const lobby = this.env.ROOMS.get(this.env.ROOMS.idFromName(LOBBY));
      await lobby.fetch(new Request('https://rooms/lobby', { method: 'POST', body: JSON.stringify({ code: room.code, entry }) }));
    } catch (e) { return; /* the list is an extra; it catches up on the next refresh */ }
    if (room.told !== listed && !gone && this.room === room) { room.told = listed; await this.store(room); }
  }

  // The list of public rooms (only in the LOBBY object): POST {code, entry} from a room puts it on
  // the list or (entry null) takes it off; GET ?game= reads one game's rooms, newest first, and
  // GET with no game every game's, each naming its game.
  async lobby(request, url) {
    let body;
    // Read the message before the list: two rooms telling at once must not undo each other.
    if (request.method === 'POST') try { body = await request.json(); } catch (e) { return new Response('bad body', { status: 400 }); }
    const now = Date.now();
    const list = ((await this.ctx.storage.get('lobby')) || []).filter((r) => now - r.at < LISTED_FOR);
    if (request.method === 'POST') {
      if (!body || !CODE.test(body.code)) return new Response('bad code', { status: 400 });
      // A room new on the list goes first; one already there keeps its place.
      const e = body.entry, at = list.findIndex((r) => r.code === body.code);
      const entry = e && GAME.test(e.game) && { code: body.code, game: e.game, v: e.v, n: e.n, max: e.max, at: now };
      if (at >= 0) list.splice(at, 1, ...(entry ? [entry] : []));
      else if (entry) list.unshift(entry);
      await this.ctx.storage.put('lobby', list.slice(0, 200));
      return new Response(null, { status: 204 });
    }
    const game = url.searchParams.get('game');
    const rooms = game === null
      ? list.slice(0, LISTED_ALL).map((r) => ({ code: r.code, game: r.game, v: r.v, n: r.n, max: r.max }))
      : list.filter((r) => r.game === game).slice(0, LISTED_MOST)
        .map((r) => ({ code: r.code, v: r.v, n: r.n, max: r.max }));
    return new Response(JSON.stringify({ rooms }), {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
}

function send(ws, text) {
  try { ws.send(text); } catch (e) { /* closing */ }
}

function refuse(code, reason) {
  const pair = new WebSocketPair();
  pair[1].accept();
  pair[1].close(code, reason);
  return new Response(null, { status: 101, webSocket: pair[0] });
}

// The Worker has no address of its own (workers_dev = false); this answers anything that asks.
export default {
  fetch() {
    return new Response('ai-pelit rooms: use /api/rooms/<code> on pelit.vilpponen.fi', { status: 404 });
  },
};
