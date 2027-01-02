import { tradeSave } from './trade.js';
import { soloSupport } from '../rooms/solo.js';
// The online parts of AI-pelit: high-score lists and the nicknames on them (#25).
//
// Every game still plays fully offline; these routes are an extra that public/scores.js talks
// to when it can. `env.DB` is the D1 database (migrations/), `env.ADMIN_KEY` the admin's secret.
//
//   POST /api/players          {id, name}                    -> {name, status}
//   GET  /api/players/<id>                                   -> {name, status}
//   POST /api/scores           {player, game, board, version, score, level?} -> {best, rank}
//   GET  /api/scores?game=&board=&player=                    -> {rows, mine}
//   GET  /api/scores/top                                     -> {games: {<slug>: {board, name, score, level, version}}}
//   GET  /api/admin/players    (X-Admin-Key)                 -> {players}
//   POST /api/admin/players    (X-Admin-Key) {id, name, status} -> {name, status}
//   POST /api/admin/players/join (X-Admin-Key) {id, name, into, intoName} -> {ok}, two phones, one player (#757)
//   POST /api/saves/read       {player}                      -> {group, saves: {<slug>: {rev, version, played}}}, or {group: null} when not joined (#758)
//   POST /api/saves/read       {player, game}                -> {group, save: {rev, version, played, log, data} | null}
//   POST /api/saves            {player, game, version, rev, bases, data, played?} -> {rev}, or 409 when it builds on an older save
//   POST /api/plays            {game, version, player?}      -> {ok}
//   GET  /api/plays                                          -> {games: {<slug>: total}, recent: {<slug>: the last seven days}}
//   POST /api/playing          {id, game, player?} | {id, gone: true} -> {ok}, a game page still open (#325)
//   GET  /api/playing                                        -> {games: {<slug>: open now}}
//   GET  /api/admin/playing    (X-Admin-Key)                 -> {now, players}, who plays and who played in the last 30 days (#1065)
//   GET  /api/rooms/<CODE>     (WebSocket)                   -> a live game room (#27, rooms/worker.js)
//   GET  /api/rooms/<CODE>                                   -> {game, v}, what that room plays (#1024)
//   GET  /api/rooms?game=                                    -> {rooms: [{code, v, n, max}]}, public rooms (#50)
//   GET  /api/rooms                                          -> {rooms: [{code, game, v, n, max}]}, every game's (#203)
//   GET  /api/voice/ice                                      -> {iceServers}, for voice in rooms (#322)
//   POST /api/admin/turn-usage (X-Admin-Key) {month, bytes}   -> {ok}, the voice relay's use this month
//   POST /api/feedback         {player, game, version?, text} -> {ok}, approved nicknames only (#184)
//   GET  /api/admin/feedback?new=1|issue= (X-Admin-Key)      -> {feedback}
//   POST /api/admin/feedback   (X-Admin-Key) {ids, issue}    -> {ok}, filed in a "Palautteet" issue
//   GET  /api/friends?player=                                -> {friends, requests, asked, invites} (#324)
//   POST /api/presence         {player, game?, version?, room?} -> the same, and "now playing" kept; a friend's `room` (#869)
//   POST /api/friends/watch {player, to, solo, ticket, revision, cancel?, resolve?} -> request, cancel or resolve a solo join
//   POST /api/friends/requests {player, to}                  -> {ok, friends}, a friend request (to: a pid)
//   POST /api/friends/requests/answer {player, from, yes}    -> {ok}
//   DELETE /api/friends        {player, pid}                 -> {ok}
//   POST /api/invites          {player, to, game, version, room} -> {ok}, an invite into a room
//   POST /api/invites/<id>/answer {player} | {endpoint}      -> {ok}
//   POST /api/push             {player, endpoint}            -> {ok}, invites as notifications (#367)
//   DELETE /api/push           {player, endpoint}            -> {ok}
//   GET  /api/push/pending?endpoint=                         -> {invite: {id, name, title, url} | null}
//
// A new or changed nickname is 'pending' and shows on no list (except to its own phone) until
// the admin approves it; from then on that name is locked to that phone. Each name has one owner
// in the `names` table, whose primary key settles two phones asking at once. Scores are taken
// as sent: there is no cheat check (Eero's choice).
// A player is one phone until the admin joins two (#757): the `devices` table then says which
// player a joined phone's id means, and route() reads every id through it.
// Against spam: each game has a fixed set of lists, one network makes at most NEW_PER_DAY names
// a day, and while PENDING_MAX names wait for the admin no new one is taken.
// Test names (#380): the agents' live checks play the real site as "Testi1", "Testi2"... from
// the same home network as Eero's family. A test name (isTestName) counts toward neither limit,
// never shows to the admin, and is deleted with everything it left TEST_KEEP after it was made.

// Which games keep lists, which way is better, and which lists ('boards') each has.
// A game or list not here gets a 400.
export const GAMES = {
  frisbeegolf: { order: 'low', boards: /^v[35]$/, first: 'v5', minVersion: 3, // swipe throw from v5 on 'v5'; v3-v4's harder aiming stays on 'v3'; v1/v2 scores removed at owner's request (#338)
    boardVersions: { v3: [3, 4], v5: [5, Infinity] } }, // each list takes only the versions played by its rules (#429)
  kiekkoammunta: { order: 'high', boards: /^(trap|skeet)$/, first: 'trap' }, // hits out of 25
  minigolf: { order: 'low', boards: /^main$/ }, // fewest strokes over nine holes
  sormiskeitti: { order: 'high', boards: /^main$/ }, // highest ollie, cm
  voimistelu: { order: 'high', boards: /^main$/ }, // best routine total
  // Highest level reached ('main'). 'putki' (the streak list of the withdrawn v3 and v4, #9) is
  // still taken from phones that kept those versions, but no longer shown.
  puhelinkoppi: { order: 'high', boards: /^(main|putki)$/ },
  hiihto: { order: 'low', boards: /^(taso|luistelu)-[1-9][0-9]{0,2}$/, first: 'taso-1' }, // fastest time per course and style (classic 'taso-N', skating 'luistelu-N'), seconds
  piano: { order: 'high', boards: /^main$/ }, // most points in one game
  // Fastest time, seconds: 'main' is 100 m hurdles (v1-v2), the rest are v3's '<200|400>-aidat' and
  // '<100|200|400>-tasainen' (no hurdles).
  aitajuoksu: { order: 'low', boards: /^(main|(200|400)-aidat|(100|200|400)-tasainen)$/ },
  eukonkanto: { order: 'low', boards: /^main$/ }, // fastest wife-carrying run, seconds, drops' +15 s included
  // v10 (#493): the 3D courses with heights have their own lists ('main10'...), the shelf's first.
  kaaosrata: { order: 'low', boards: /^(main|(hihna|laatat|finaali)[78]?|(main|hihna|laatat|finaali)10)$/, first: 'main10',
    boardVersions: { main: [1, 9], hihna: [6, 6], laatat: [6, 6], finaali: [6, 6], hihna7: [7, 7], laatat7: [7, 7], finaali7: [7, 7],
      hihna8: [8, 9], laatat8: [8, 9], finaali8: [8, 9],
      main10: [10, Infinity], hihna10: [10, Infinity], laatat10: [10, Infinity], finaali10: [10, Infinity] } }, // fastest obstacle course, seconds
  trampoliini: { order: 'high', boards: /^main$/ }, // most points in one go at a level
  orava: { order: 'high', boards: /^main$/ }, // most points in one go at a level
  skuutti: { order: 'high', boards: /^main$/ }, // most points in one minute's run
  'nelja-varia': { order: 'high', boards: /^main$/ }, // lights answered in one round
  pomppulento: { order: 'high', boards: /^main$/ }, // longest launch, metres
  mayrapappa: { order: 'high', boards: /^main$/ }, // kilos of fish, rounded up to whole ones
  torni: { order: 'high', boards: /^main$/ }, // the tower's height, metres
  yliaani: { order: 'high', boards: /^main$/ }, // most points in one flight
  pasianssi: { order: 'low', boards: /^(veto1|veto3)$/, first: 'veto1' }, // fastest Klondike win, one- or three-card draw
  // Most points in 10 rounds: Mökkitikka 'mokki' (v2's main mode, the shelf's), Pistekisa 'main' (v1 on).
  tikka: { order: 'high', boards: /^(main|mokki|mokki2|kisa2)$/, first: 'mokki2' }, // the harder throw (v7) on 'mokki2' and 'kisa2'; v1-v6's scores stay on 'mokki' and 'main'
  keihas: { order: 'high', boards: /^main$/ }, // longest javelin throw in metres
  saappaanheitto: { order: 'high', boards: /^main$/ }, // longest boot throw in metres
  uimahyppy: { order: 'high', boards: /^main$/ }, // diving: the judges' points of five dives summed
  pituushyppy: { order: 'high', boards: /^main$/ }, // longest legal long jump in metres
  makihyppy: { order: 'high', boards: /^(main|viikko|viikko2)$/, first: 'viikko2' }, // most points in a ski-jumping week of two hills (v9, 'viikko2'), of four (v2–v8, 'viikko'), or a meet of two jumps (v1, 'main')
  moukari: { order: 'high', boards: /^main$/ }, // longest hammer throw in metres
  kuula: { order: 'high', boards: /^main$/ }, // longest shot put in metres
  seivashyppy: { order: 'high', boards: /^main$/ }, // highest pole vault cleared in metres
  korkeushyppy: { order: 'high', boards: /^main$/ }, // highest bar cleared in a meet, metres
  yoajo: { order: 'high', boards: /^(osa-([1-9]|1[01])|loputon)$/, first: 'osa-1' }, // most points on one leg of the night drive ('osa-N'), or in one endless night (v16, 'loputon')
  vuoristorata: { order: 'high', boards: /^(elamys|taso)-[1-9][0-9]{0,2}$/, first: 'taso-1' }, // fastest times in v1-v4 and v6+; v5 thrill points stay on 'elamys-N'
  pilkki: { order: 'high', boards: /^main$/ }, // biggest catch in a five-minute ice-fishing contest, grams
  marjakori: { order: 'high', boards: /^main$/ }, // sum of each level's best score
  myyrajahti: { order: 'high', boards: /^main$/ }, // most points in one 40-second solo round of whacking moles (#897)
  pulkkamaki: { order: 'high', boards: /^maki-[1-7]$/, first: 'maki-1' }, // most points in one run down a hill (#475)
  jaalautta: { order: 'high', boards: /^main$/ }, // matches won alone against the computer (#478)
  pomppukeppi: { order: 'high', boards: /^kentta-[1-3]$/, first: 'kentta-1' }, // most points in one erä alone, per board (#482)
  koiralenkki: { order: 'high', boards: /^taso-[1-4]$/, first: 'taso-1' }, // points for one dog walk alone, per walk (#886)
  'lattia-on-laavaa': { order: 'high', boards: /^huone-[1-4]$/, first: 'huone-1' }, // longest time alone on one's feet per room, tenths of a second (#488)
  lentokone: { order: 'high', boards: /^reitti-[1-5]$/, first: 'reitti-1' }, // points for one landing, per route (#533)
  crossi: { order: 'low', boards: /^rata-([1-9]|1[0-2])$/, first: 'rata-1' }, // fastest time per course, seconds, 5 s for each sausage missed (#756)
  ralli: { order: 'low', boards: /^(ralli|ek-[1-3])$/, first: 'ralli' }, // fastest whole rally, and fastest time per special stage, seconds (#784)
  taksikuski: { order: 'high', boards: /^vuoro-[1-6]$/, first: 'vuoro-1' }, // most euros earned in one shift, fines taken off (#1166)
  mohkale: { order: 'high', boards: /^main$/ }, // points for one run: money earned, plus a bonus for the days left when the rock broke up (#605)
};

const ID = /^[a-f0-9]{32}$/;
const scoreOrder = (game, board) => game === 'vuoristorata' && board.startsWith('taso-') ? 'low' : GAMES[game].order;
const NAME_MAX = 16;
export const NEW_PER_DAY = 5;
export const PENDING_MAX = 30;
export const TEST_KEEP = 864e5; // a test name lives a day, ms
// Test players deleted per request: one batch of fourteen statements, each binding at most 2 × 40
// values (D1 allows 100 per statement), so a request stays well inside D1's query limits.
const TEST_CLEAN_MAX = 40;
const BODY_MAX = 12000; // room for 5000 characters of feedback (#184, #351), emoji and all
const LIST = 10;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

const fail = (status, error) => json({ error }, status);

async function readBody(request, most = BODY_MAX) {
  const text = await request.text();
  if (text.length > most) return null;
  try {
    const body = JSON.parse(text);
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  } catch (e) {
    return null;
  }
}

// Trim, squeeze inner spaces, drop control characters; 1..16 characters.
export function cleanName(name) {
  if (typeof name !== 'string') return '';
  const s = name.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
  return [...s].length <= NAME_MAX ? s : '';
}

const now = () => new Date().toISOString();

// What makes two names the same: Unicode NFKC, lower case ('ÄITI' is 'äiti').
export const nameKey = (name) => name.normalize('NFKC').toLowerCase();

// Takes `key` for `player` unless another player owns it. True when the player owns it now.
async function claim(env, key, player, locked) {
  await env.DB.prepare('INSERT INTO names (name_key, player, locked, at) VALUES (?, ?, ?, ?) ON CONFLICT (name_key) DO NOTHING')
    .bind(key, player, locked, now()).run();
  const owner = await env.DB.prepare('SELECT player FROM names WHERE name_key = ?').bind(key).first();
  return owner.player === player;
}

// The caller's network as a hash salted with the admin key: enough to count, nothing to read.
async function sourceOf(request, env) {
  const ip = request.headers.get('cf-connecting-ip') || '';
  const data = new TextEncoder().encode(`${env.ADMIN_KEY || ''}|${ip}`);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return [...hash.slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// "Testi" and up to 8 more letters, digits or spaces, any case: Testi, Testi1, Testi A, Testi184b.
export const isTestName = (name) => /^testi[\p{L}\p{N} ]{0,8}$/iu.test(String(name || '').trim());

// The players among `rows` that are real players who took a test name: each owns a name the
// admin approved that is not a test name (`names.locked`). They are never hidden or deleted
// (Eero's choice on #380: an accidental rename must not lose a family member's scores).
async function realOnes(env, rows) {
  const ids = rows.filter((p) => isTestName(p.name)).map((p) => p.id);
  const real = new Set();
  for (let i = 0; i < ids.length; i += 50) {
    const part = ids.slice(i, i + 50);
    const { results } = await env.DB.prepare(
      `SELECT player, name_key FROM names WHERE locked = 1 AND player IN (${part.map(() => '?').join(',')})`
    ).bind(...part).all();
    for (const r of results) if (!isTestName(r.name_key)) real.add(r.player);
  }
  return real;
}

// Deletes the test players made over TEST_KEEP ago, and every row that names them (#380).
// friend_requests.receiver is a pid; every other column holds the secret player id.
export async function cleanTestPlayers(env) {
  const { results } = await env.DB.prepare(
    // The oldest 200 at most, so one request reads a fixed number of rows however many wait.
    "SELECT id, name, pid FROM players WHERE lower(name) LIKE 'testi%' AND created_at < ? ORDER BY created_at LIMIT 200"
  ).bind(new Date(Date.now() - TEST_KEEP).toISOString()).all();
  const real = await realOnes(env, results);
  const gone = results.filter((p) => isTestName(p.name) && !real.has(p.id)).slice(0, TEST_CLEAN_MAX);
  if (!gone.length) return 0;
  const ids = gone.map((p) => p.id);
  const pids = await Promise.all(gone.map((p) => p.pid || pidOf(p.id)));
  const list = (n) => Array(n).fill('?').join(',');
  const of = list(ids.length);
  // One batch: D1 runs it as one transaction, so no player is left half deleted.
  await env.DB.batch([
    [`DELETE FROM names WHERE player IN (${of})`, ids],
    [`DELETE FROM scores WHERE player IN (${of})`, ids],
    [`DELETE FROM presence WHERE player IN (${of})`, ids],
    [`DELETE FROM push_subs WHERE player IN (${of})`, ids],
    [`DELETE FROM friend_sends WHERE player IN (${of})`, ids],
    [`DELETE FROM feedback WHERE player IN (${of})`, ids],
    [`DELETE FROM friends WHERE a IN (${of}) OR b IN (${of})`, [...ids, ...ids]],
    [`DELETE FROM friend_requests WHERE sender IN (${of}) OR receiver IN (${of})`, [...ids, ...pids]],
    [`DELETE FROM invites WHERE sender IN (${of}) OR receiver IN (${of})`, [...ids, ...ids]],
    [`DELETE FROM saves WHERE player IN (${of})`, ids],
    [`DELETE FROM phone_plays WHERE phone IN (${of})`, ids],
    [`DELETE FROM phones WHERE id IN (${of})`, ids],
    [`DELETE FROM devices WHERE player IN (${of})`, ids],
    [`DELETE FROM players WHERE id IN (${of})`, ids],
  ].map(([sql, args]) => env.DB.prepare(sql).bind(...args)));
  return gone.length;
}

// The player a phone's id means: itself, or the player the admin joined it to (#757).
async function mainPlayer(env, id) {
  if (!ID.test(id)) return id;
  const d = await env.DB.prepare('SELECT player FROM devices WHERE id = ?').bind(id).first();
  return d ? d.player : id;
}

// The same for a public friend id: a room-mate may still know a joined phone by its old one.
async function mainPid(env, pid) {
  if (!ID.test(pid)) return pid;
  const d = await env.DB.prepare('SELECT player FROM devices WHERE pid = ?').bind(pid).first();
  return d ? pidOf(d.player) : pid;
}

// A phone's request body, with every id in it read through `devices`.
async function readPlayerBody(request, env) {
  const body = await readBody(request);
  if (!body) return null;
  if (body.player !== undefined) body.player = await mainPlayer(env, String(body.player));
  for (const k of ['to', 'from', 'pid']) if (body[k] !== undefined) body[k] = await mainPid(env, String(body[k]));
  return body;
}

async function setName(request, env, body) {
  const id = await mainPlayer(env, String(body.id || '')), name = cleanName(body.name);
  if (!ID.test(id)) return fail(400, 'bad id');
  if (!name) return fail(400, `a name is 1–${NAME_MAX} characters`);
  await cleanTestPlayers(env);
  const test = isTestName(name);
  const key = nameKey(name);
  const owner = await env.DB.prepare('SELECT player FROM names WHERE name_key = ?').bind(key).first();
  if (owner && owner.player !== id) return fail(409, 'name taken');
  const old = await env.DB.prepare('SELECT name, status FROM players WHERE id = ?').bind(id).first();
  if (old && old.name === name) return json({ name, status: old.status });
  // Test names count toward neither limit, and take no place in them (#380).
  const real = (rows) => rows.results.filter((p) => !isTestName(p.name)).length;
  if (!test) {
    const waiting = await env.DB.prepare("SELECT name FROM players WHERE status = 'pending'").all();
    if (real(waiting) >= PENDING_MAX) return fail(429, 'too many names waiting');
  }
  const source = await sourceOf(request, env), t = now();
  if (!old && !test) {
    const day = new Date(Date.now() - 864e5).toISOString();
    const made = await env.DB.prepare('SELECT name FROM players WHERE source = ? AND created_at > ?')
      .bind(source, day).all();
    if (real(made) >= NEW_PER_DAY) return fail(429, 'too many new names from here today');
  }
  if (!(await claim(env, key, id, 0))) return fail(409, 'name taken');
  // The name it had before is free again, unless the admin approved it (locked).
  await env.DB.prepare('DELETE FROM names WHERE player = ? AND locked = 0 AND name_key != ?').bind(id, key).run();
  // Every new nickname, and every change of one, waits for the admin again.
  await env.DB.prepare(
    `INSERT INTO players (id, name, status, created_at, updated_at, source, pid) VALUES (?, ?, 'pending', ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET name = excluded.name, status = 'pending', updated_at = excluded.updated_at, pid = excluded.pid`
  ).bind(id, name, t, t, source, await pidOf(id)).run();
  return json({ name, status: 'pending' });
}

async function getPlayer(env, id) {
  if (!ID.test(id)) return fail(400, 'bad id');
  const p = await env.DB.prepare('SELECT name, status FROM players WHERE id = ?').bind(await mainPlayer(env, id)).first();
  return p ? json({ name: p.name, status: p.status }) : fail(404, 'unknown player');
}

// The place of a score made at `at` on the list: 1 + how many approved players are ahead of it,
// in the list's own order (better score first, then the earlier one on a tie).
async function rankOf(env, game, board, score, at) {
  const better = scoreOrder(game, board) === 'low' ? '<' : '>';
  const r = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM scores s JOIN players p ON p.id = s.player
     WHERE s.game = ? AND s.board = ? AND p.status = 'approved'
       AND (s.score ${better} ? OR (s.score = ? AND s.at < ?))`
  ).bind(game, board, score, score, at).first();
  return r.n + 1;
}

async function addScore(env, body) {
  const { player, game } = body;
  const board = typeof body.board === 'string' ? body.board : '';
  const version = Number(body.version), score = Number(body.score);
  if (!ID.test(String(player || ''))) return fail(400, 'bad player');
  if (!Object.hasOwn(GAMES, game)) return fail(400, 'no list for this game');
  if (!GAMES[game].boards.test(board)) return fail(400, 'bad board');
  if (!Number.isInteger(version) || version < 1) return fail(400, 'bad version');
  if (version < (GAMES[game].minVersion || 1)) return fail(400, 'old version');
  const range = GAMES[game].boardVersions?.[board];
  if (range && (version < range[0] || version > range[1])) return fail(400, 'wrong version for this board');
  if (game === 'vuoristorata' && ((board.startsWith('taso-') && version === 5) || (board.startsWith('elamys-') && version !== 5))) return fail(400, 'wrong version for this board');
  if (!Number.isFinite(score)) return fail(400, 'bad score');
  // The level reached, shown beside the score; optional, as older versions do not send it.
  let level = body.level === undefined || body.level === null ? null : Number(body.level);
  if (level !== null && !(Number.isInteger(level) && level >= 1 && level <= 100000)) return fail(400, 'bad level');
  // Piano v10 (#356, Eero's choice) cut every saved level above 5 to 5, as v8's no-fail songs had
  // opened levels; a page of an older version still open could send its old level back.
  if (game === 'piano' && version < 10 && level > 5) level = 5;
  const known = await env.DB.prepare('SELECT 1 FROM players WHERE id = ?').bind(player).first();
  if (!known) return fail(404, 'unknown player');
  const better = scoreOrder(game, board) === 'low' ? '<' : '>';
  // Keep the player's best score on each list, and the highest level they have reached, which
  // may rise in a round that does not beat the best score.
  const beats = `excluded.score ${better} scores.score`;
  await env.DB.prepare(
    `INSERT INTO scores (game, board, player, score, version, at, level) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (game, board, player) DO UPDATE SET
       score = CASE WHEN ${beats} THEN excluded.score ELSE scores.score END,
       version = CASE WHEN ${beats} THEN excluded.version ELSE scores.version END,
       at = CASE WHEN ${beats} THEN excluded.at ELSE scores.at END,
       level = NULLIF(MAX(COALESCE(scores.level, 0), COALESCE(excluded.level, 0)), 0)`
  ).bind(game, board, player, score, version, now(), level).run();
  const best = await env.DB.prepare('SELECT score, at FROM scores WHERE game = ? AND board = ? AND player = ?')
    .bind(game, board, player).first();
  return json({ best: best.score, rank: await rankOf(env, game, board, best.score, best.at) });
}

// A row's level is the player's highest in the whole game, from any of its lists: in Hiihto,
// passing course 2 shows on the course 1 list too, with no replay.
const GAME_LEVEL = '(SELECT MAX(l.level) FROM scores l WHERE l.game = s.game AND l.player = s.player)';

// Each game's no. 1 for the shelf cards, in one request: its 'main' list, or its `first` one.
async function tops(env) {
  const games = {};
  for (const [game, g] of Object.entries(GAMES)) {
    const board = g.first || 'main';
    const r = await env.DB.prepare(
      `SELECT p.name, s.score, ${GAME_LEVEL} AS level, s.version FROM scores s JOIN players p ON p.id = s.player
       WHERE s.game = ? AND s.board = ? AND p.status = 'approved'
       ORDER BY s.score ${scoreOrder(game, board) === 'low' ? 'ASC' : 'DESC'}, s.at ASC LIMIT 1`
    ).bind(game, board).first();
    if (r) games[game] = { board, name: r.name, score: r.score, level: r.level, version: r.version };
  }
  return json({ games });
}

async function list(env, url) {
  const game = url.searchParams.get('game') || '', board = url.searchParams.get('board') || 'main';
  const player = await mainPlayer(env, url.searchParams.get('player') || '');
  if (!Object.hasOwn(GAMES, game)) return fail(400, 'no list for this game');
  if (!GAMES[game].boards.test(board)) return fail(400, 'bad board');
  const order = scoreOrder(game, board) === 'low' ? 'ASC' : 'DESC';
  // Player ids are each phone's secret: never sent back, only "is this row mine".
  const { results } = await env.DB.prepare(
    `SELECT p.name, s.score, s.version, s.at, ${GAME_LEVEL} AS level, s.player = ? AS me
     FROM scores s JOIN players p ON p.id = s.player
     WHERE s.game = ? AND s.board = ? AND p.status = 'approved'
     ORDER BY s.score ${order}, s.at ASC LIMIT ${LIST}`
  ).bind(player, game, board).all();
  const rows = results.map((r, i) => ({ rank: i + 1, name: r.name, score: r.score, level: r.level, version: r.version, at: r.at, me: !!r.me }));
  let mine = null;
  if (ID.test(player)) {
    const m = await env.DB.prepare(
      `SELECT p.name, p.status, s.score, ${GAME_LEVEL} AS level, s.version, s.at FROM scores s JOIN players p ON p.id = s.player
       WHERE s.game = ? AND s.board = ? AND s.player = ?`
    ).bind(game, board, player).first();
    if (m) {
      mine = { name: m.name, status: m.status, score: m.score, level: m.level, version: m.version, at: m.at };
      if (m.status === 'approved') mine.rank = await rankOf(env, game, board, m.score, m.at);
    }
  }
  return json({ rows, mine });
}

// Play counts (#26): back.js sends one count each time a game version opens. Anonymous by
// Eero's choice: a row is game, version, UTC day and a number, nothing about the phone.
const SLUG = /^[a-z0-9][a-z0-9-]{0,39}$/;
const CATALOG_TTL = 60e3;
let catalog = null, catalogAt = 0, soloPairs = [];

// The games and versions the site has, from its own catalog.json, so a made-up game gets no
// row. Without env.ASSETS (the tests) any well-formed slug and version is taken. When the
// catalog cannot be read, the last one read is used; with none yet, null and no count is taken.
async function knownVersions(env, url) {
  if (!env.ASSETS) return 'any';
  if (!catalog || Date.now() - catalogAt > CATALOG_TTL) {
    try {
      const res = await env.ASSETS.fetch(new URL('/catalog.json', url));
      if (!res.ok) return catalog;
      const data = await res.json();
      catalog = new Map(data.games.map((g) => [g.slug, new Set(g.versions.map((v) => v.n))]));
      soloPairs = data.games.flatMap(g => Number.isInteger(g.room?.max) && g.room.max >= 2 && Array.isArray(g.solo) ?
        g.versions.filter(v => Number.isInteger(v.n) && g.solo.includes(v.n) && ['current','legacy'].includes(soloSupport(g.slug, v.n))).map(v => [g.slug, v.n]) : []);
      catalogAt = Date.now();
    } catch (e) {
      return catalog;
    }
  }
  return catalog;
}

// Who plays (#1065), for the admin only: the phone of each opened game, its kind and rough town,
// kept VISIT_DAYS UTC days, today included. The IP address is never stored.
export const VISIT_DAYS = 30;
const visitsFrom = () => Date.parse(now().slice(0, 10)) - (VISIT_DAYS - 1) * 864e5; // ms, the first day kept
const ROBOT = 'robotti'; // stands for a phone id: an agent's headless browser, never shown

// The phone a page's message came from: its player id, ROBOT, or null when the page did not say.
function phoneOf(request, body) {
  if (/HeadlessChrome/.test(request.headers.get('user-agent') || '')) return ROBOT;
  return typeof body.player === 'string' && ID.test(body.player) ? body.player : null;
}

// "Android · Chrome" from the browser's own description of itself. An iPad calls itself a Mac.
export function phoneKind(ua) {
  const first = (list) => (list.find(([re]) => re.test(ua)) || [])[1];
  const os = first([[/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'], [/Windows/, 'Windows'],
    [/CrOS/, 'Chromebook'], [/Macintosh/, 'Mac tai iPad'], [/Linux/, 'Linux']]);
  const browser = first([[/SamsungBrowser/, 'Samsung Internet'], [/Firefox|FxiOS/, 'Firefox'], [/Edg(A|iOS)?\//, 'Edge'],
    [/OPR\//, 'Opera'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari']]);
  return [os, browser].filter(Boolean).join(' · ') || 'Tuntematon laite';
}

function forgetVisits(env) {
  const from = visitsFrom();
  return [
    env.DB.prepare('DELETE FROM phone_plays WHERE day < ?').bind(new Date(from).toISOString().slice(0, 10)),
    env.DB.prepare('DELETE FROM phones WHERE seen < ?').bind(from),
  ];
}

async function addPlay(request, env, url, body) {
  const game = String(body.game || ''), version = Number(body.version);
  if (!SLUG.test(game)) return fail(400, 'bad game');
  if (!Number.isInteger(version) || version < 1 || version > 999) return fail(400, 'bad version');
  const known = await knownVersions(env, url);
  if (!known) return fail(503, 'no catalog');
  if (known !== 'any' && !(known.get(game) && known.get(game).has(version))) return fail(404, 'no such version');
  const at = Date.now(), day = new Date(at).toISOString().slice(0, 10);
  const writes = [env.DB.prepare(
    `INSERT INTO plays (game, version, day, n) VALUES (?, ?, ?, 1)
     ON CONFLICT (game, version, day) DO UPDATE SET n = n + 1`
  ).bind(game, version, day)];
  const phone = phoneOf(request, body);
  if (phone && phone !== ROBOT) {
    const { city, region, country } = request.cf || {};
    const town = String(city || region || country || '').slice(0, 60) || null;
    writes.push(
      env.DB.prepare(
        `INSERT INTO phones (id, kind, town, seen) VALUES (?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET kind = excluded.kind, town = excluded.town, seen = excluded.seen`
      ).bind(phone, phoneKind(request.headers.get('user-agent') || ''), town, at),
      env.DB.prepare(
        `INSERT INTO phone_plays (phone, game, day, n, seen) VALUES (?, ?, ?, 1, ?)
         ON CONFLICT (phone, game, day) DO UPDATE SET n = n + 1, seen = excluded.seen`
      ).bind(phone, game, day, at),
      ...forgetVisits(env),
    );
  }
  await env.DB.batch(writes);
  return json({ ok: true });
}

// What the admin's page shows (#1065). No secret id leaves here: a phone without a nickname is
// told apart by `tag`, the start of its public id. Test names stay hidden, as on the names' list.
async function adminPlaying(env) {
  await env.DB.batch(forgetVisits(env));
  const from = visitsFrom();
  const phonesNow = await env.DB.prepare(
    `SELECT o.game, o.phone, COALESCE(d.player, o.phone) AS id, p.name, p.status, f.kind, f.town
     FROM playing o LEFT JOIN phones f ON f.id = o.phone LEFT JOIN devices d ON d.id = o.phone
       LEFT JOIN players p ON p.id = COALESCE(d.player, o.phone)
     WHERE o.seen >= ? AND (o.phone IS NULL OR o.phone <> ?) ORDER BY o.game, o.id LIMIT 200`
  ).bind(Date.now() - PLAYING_NOW, ROBOT).all();
  const phones = await env.DB.prepare(
    `SELECT f.id AS phone, COALESCE(d.player, f.id) AS id, p.name, p.status, f.kind, f.town
     FROM phones f LEFT JOIN devices d ON d.id = f.id LEFT JOIN players p ON p.id = COALESCE(d.player, f.id)
     ORDER BY f.seen DESC LIMIT 200`
  ).all();
  const plays = await env.DB.prepare(
    `SELECT phone, game, SUM(n) AS n, MAX(seen) AS at FROM phone_plays
     WHERE day >= ? AND phone IN (SELECT id FROM phones ORDER BY seen DESC LIMIT 200) GROUP BY phone, game`
  ).bind(new Date(from).toISOString().slice(0, 10)).all();

  const all = [...phonesNow.results, ...phones.results];
  const real = await realOnes(env, all);
  const shown = (r) => !r.name || !isTestName(r.name) || real.has(r.id);
  const who = async (r) => ({ name: r.name || null, status: r.status || null, tag: r.id && !r.name ? (await pidOf(r.id)).slice(0, 4) : null });

  const people = new Map(), owner = new Map();
  for (const r of phones.results.filter(shown)) {
    if (!people.has(r.id)) people.set(r.id, { ...(await who(r)), n: 0, at: 0, phones: [], games: new Map() });
    people.get(r.id).phones.push({ kind: r.kind, town: r.town });
    owner.set(r.phone, people.get(r.id));
  }
  for (const r of plays.results) {
    const p = owner.get(r.phone);
    if (!p) continue;
    const g = p.games.get(r.game) || { game: r.game, n: 0, at: 0 };
    g.n += r.n; g.at = Math.max(g.at, r.at);
    p.games.set(r.game, g);
    p.n += r.n; p.at = Math.max(p.at, r.at);
  }
  const latest = (a, b) => b.at - a.at;
  return json({
    now: await Promise.all(phonesNow.results.filter(shown).map(async (r) => ({ ...(await who(r)), game: r.game, kind: r.kind, town: r.town }))),
    players: [...people.values()].map((p) => ({ ...p, games: [...p.games.values()].sort(latest) })).sort(latest),
  });
}

async function playTotals(env) {
  // The last seven UTC days, today included, are for the shelf's default order (#1058).
  const since = new Date(Date.now() - 6 * 864e5).toISOString().slice(0, 10);
  const { results } = await env.DB.prepare(
    'SELECT game, SUM(n) AS n, SUM(CASE WHEN day >= ? THEN n ELSE 0 END) AS recent FROM plays GROUP BY game'
  ).bind(since).all();
  const games = {}, recent = {};
  for (const r of results) {
    games[r.game] = r.n;
    if (r.recent) recent[r.game] = r.recent;
  }
  return json({ games, recent });
}

// Who is playing right now (#325): an open game page (back.js) says it is still there every
// PLAYING_BEAT and when it comes back on screen, and says it is gone when it is hidden. A page
// counts while it was heard from in the last PLAYING_NOW, so one that closed without a word
// (no network, the phone died) drops off within it. The id is random per page open; `phone` says
// whose page it is, for the admin only (#1065).
export const PLAYING_NOW = 100e3;
const PLAYING_KEEP = 10 * 60e3;
const PAGE_ID = /^[a-z0-9]{8,40}$/;

async function stillPlaying(request, env, url, body) {
  const id = String(body.id || '');
  if (!PAGE_ID.test(id)) return fail(400, 'bad id');
  const t = Date.now();
  if (body.gone) {
    await env.DB.prepare('DELETE FROM playing WHERE id = ?').bind(id).run();
    return json({ ok: true });
  }
  const game = String(body.game || '');
  if (!SLUG.test(game)) return fail(400, 'bad game');
  const known = await knownVersions(env, url);
  if (!known) return fail(503, 'no catalog');
  if (known !== 'any' && !known.has(game)) return fail(404, 'no such game');
  await env.DB.prepare(
    `INSERT INTO playing (id, game, seen, phone) VALUES (?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET game = excluded.game, seen = excluded.seen, phone = excluded.phone`
  ).bind(id, game, t, phoneOf(request, body)).run();
  await env.DB.prepare('DELETE FROM playing WHERE seen < ?').bind(t - PLAYING_KEEP).run();
  return json({ ok: true });
}

async function playingNow(env) {
  const { results } = await env.DB.prepare('SELECT game, COUNT(*) AS n FROM playing WHERE seen >= ? GROUP BY game')
    .bind(Date.now() - PLAYING_NOW).all();
  const games = {};
  for (const r of results) games[r.game] = r.n;
  return json({ games });
}

function isAdmin(request, env) {
  const key = request.headers.get('x-admin-key') || '';
  return !!env.ADMIN_KEY && key === env.ADMIN_KEY;
}

// Feedback on a game (#184). Only a player whose current nickname the admin approved may write,
// so it needs no moderation of its own; at most FEEDBACK_PER_DAY a day per player. Private: no
// route shows it to players.
export const FEEDBACK_MAX = 5000; // was 1000; players asked to write longer (#351)
export const FEEDBACK_PER_DAY = 10;

// Like cleanName(), but keeps line breaks (at most two in a row).
export function cleanText(text) {
  if (typeof text !== 'string') return '';
  const s = text.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '')
    .replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return [...s].length <= FEEDBACK_MAX ? s : '';
}

async function addFeedback(env, url, body) {
  const player = String(body.player || ''), game = String(body.game || ''), text = cleanText(body.text);
  const version = body.version === undefined || body.version === null ? null : Number(body.version);
  if (!ID.test(player)) return fail(400, 'bad player');
  if (!SLUG.test(game)) return fail(400, 'bad game');
  if (version !== null && (!Number.isInteger(version) || version < 1 || version > 999)) return fail(400, 'bad version');
  if (!text) return fail(400, `feedback is 1–${FEEDBACK_MAX} characters`);
  const known = await knownVersions(env, url);
  if (!known) return fail(503, 'no catalog');
  if (known !== 'any' && !(known.get(game) && (version === null || known.get(game).has(version)))) return fail(404, 'no such game');
  const p = await env.DB.prepare('SELECT name, status FROM players WHERE id = ?').bind(player).first();
  if (!p || p.status !== 'approved') return fail(403, 'approved nickname needed');
  // The count and the insert are one statement, so posts at once cannot pass the limit together.
  const day = new Date(Date.now() - 864e5).toISOString();
  const res = await env.DB.prepare(
    `INSERT INTO feedback (player, name, game, version, text, at)
     SELECT ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM feedback WHERE player = ? AND at > ?) < ?`
  ).bind(player, p.name, game, version, text, now(), player, day, FEEDBACK_PER_DAY).run();
  if (!res.meta.changes) return fail(429, 'too much feedback today');
  return json({ ok: true });
}

// The newest first; with ?new=1 only those not yet filed in an issue, and with ?issue=<n> those
// filed in issue n (what its agent reads), both oldest first.
async function adminFeedback(env, url) {
  const fresh = url.searchParams.get('new') === '1', issue = Number(url.searchParams.get('issue'));
  const where = fresh ? 'WHERE issue IS NULL ORDER BY id ASC' : issue > 0 ? 'WHERE issue = ? ORDER BY id ASC' : 'ORDER BY id DESC';
  let q = env.DB.prepare(`SELECT id, name, game, version, text, at, issue FROM feedback ${where} LIMIT 200`);
  if (!fresh && issue > 0) q = q.bind(issue);
  const { results } = await q.all();
  return json({ feedback: results });
}

async function adminFiled(env, body) {
  const ids = body.ids, issue = Number(body.issue);
  if (!Array.isArray(ids) || !ids.length || ids.length > 200 || !ids.every((i) => Number.isInteger(i) && i > 0)) return fail(400, 'bad ids');
  if (!Number.isInteger(issue) || issue < 1) return fail(400, 'bad issue');
  for (const id of ids) {
    await env.DB.prepare('UPDATE feedback SET issue = ? WHERE id = ? AND issue IS NULL').bind(issue, id).run();
  }
  return json({ ok: true });
}

// Friends (#324). Two phones become friends in a game room: one asks, the other accepts. Each
// phone is known to the others only by its pid (pidOf), never by its secret player id. A phone
// with friends tells what it plays every 30 s (public/kaverit.js), and may invite a friend into
// the room it is in. Friends need a nickname that is not rejected; a pending one shows to them,
// as it already does to room-mates.
export const FRIENDS_MAX = 50;
export const ASKS_PER_HOUR = 30;
export const INVITES_PER_HOUR = 30;
export const PLAYING_FOR = 90e3; // a "now playing" message older than this: not playing now
const REQUEST_FOR = 7 * 864e5;
const INVITE_FOR = 10 * 60e3;
const ROOM = /^[A-Z]{4}$/;

// A player's public friend id: the first 32 hex digits of SHA-256 of its secret id.
export async function pidOf(id) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id)));
  return [...hash.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const ago = (ms) => new Date(Date.now() - ms).toISOString();

// The player as friends see it, its pid filled on first use (players from before #324 have none).
async function friendSelf(env, id) {
  const p = await env.DB.prepare('SELECT name, status, pid FROM players WHERE id = ?').bind(id).first();
  if (p && !p.pid) {
    p.pid = await pidOf(id);
    await env.DB.prepare('UPDATE players SET pid = ? WHERE id = ?').bind(p.pid, id).run();
  }
  return p;
}

const pair = (x, y) => (x < y ? [x, y] : [y, x]);

async function areFriends(env, x, y) {
  const [a, b] = pair(x, y);
  return !!(await env.DB.prepare('SELECT 1 FROM friends WHERE a = ? AND b = ?').bind(a, b).first());
}

async function friendCount(env, id) {
  return (await env.DB.prepare('SELECT COUNT(*) AS n FROM friends WHERE a = ? OR b = ?').bind(id, id).first()).n;
}

// Everything a phone shows about its friends: the friends with what each plays, the requests
// waiting for it, the pids it has asked, and its open invites. Old requests and invites go first.
async function friendState(env, url, id, publication = null, recipients = null) {
  await env.DB.prepare('DELETE FROM friend_requests WHERE at < ?').bind(ago(REQUEST_FOR)).run();
  await env.DB.prepare('DELETE FROM invites WHERE at < ?').bind(ago(INVITE_FOR)).run();
  const pid = await pidOf(id), since = ago(PLAYING_FOR);
  const { results: rows } = await env.DB.prepare(
    `SELECT p.id, p.pid, p.name, x.game, x.version, x.room, x.solo, x.phase, x.wanted, x.wanted_at, x.at FROM friends f
     JOIN players p ON p.id = CASE WHEN f.a = ? THEN f.b ELSE f.a END
     LEFT JOIN presence x ON x.player = p.id
     WHERE (f.a = ? OR f.b = ?) AND p.status != 'rejected' AND p.pid IS NOT NULL
     ORDER BY p.name COLLATE NOCASE`
  ).bind(id, id, id).all();
  // The room's code only while the friend is in it: an old code may be somebody else's room by now.
  const pairs = rows.some(r => r.solo) ? await availablePairs(env, url) : [];
  const friends = rows.map((r) => {
    const playing = !!r.at && r.at > since;
    const offer = playing && r.solo && pairs.some(([g,v]) => g === r.game && v === r.version);
    const privateRoom = r.solo && soloSupport(r.game,r.version) !== 'legacy';
    return { ...(offer ? {solo: r.solo, phase:r.phase, ...(privateRoom ? {ready:!!r.room} : {})} : {}), pid: r.pid, name: r.name, game: r.game, version: r.version, room: playing && r.game && !privateRoom && (!r.solo || offer) ? r.room : null, at: r.at, now: playing };
  });
  // Playing a game first, then browsing the shelf, then the rest; by name within each.
  const rank = (f) => (f.now ? (f.game ? 0 : 1) : 2);
  friends.sort((x, y) => rank(x) - rank(y));
  const { results: asking } = await env.DB.prepare(
    `SELECT p.pid, p.name FROM friend_requests r JOIN players p ON p.id = r.sender
     WHERE r.receiver = ? AND r.declined = 0 AND p.status != 'rejected' AND p.pid IS NOT NULL ORDER BY r.at DESC`
  ).bind(pid).all();
  const { results: asked } = await env.DB.prepare('SELECT receiver FROM friend_requests WHERE sender = ?').bind(id).all();
  const { results: invites } = await env.DB.prepare(
    `SELECT i.id, p.pid AS sender, p.name, i.game, i.version, i.room, i.instance FROM invites i JOIN players p ON p.id = i.sender
     WHERE i.receiver = ? AND p.status != 'rejected' ORDER BY i.at DESC`
  ).bind(id).all();
  // The phone's own nickname and the admin's word on it, so the phone can offer a new name when
  // it was rejected or the server no longer knows it (null).
  const self = await env.DB.prepare('SELECT name, status FROM players WHERE id = ?').bind(id).first();
  const activity = await env.DB.prepare('SELECT revision, publisher, seq, game, version, solo, room, phase FROM presence WHERE player = ?').bind(id).first();
  // A conditional write may have lost, or another page may already have taken over.
  const current = publication && usable(self) && activity &&
    Object.keys(publication).every(k => activity[k] === publication[k]);
  const solo = current && publication.solo;
  const extra = {};
  // The address belongs to the viewer, not to any host or friendship.
  // Never serialize the canonical ids from the accepted-friends query.
  if (url.origin === 'https://pelit.vilpponen.fi' && usable(self) && rows.length) {
    extra.discovery = await listenKey('friends', id, '');
    if (recipients) recipients.push(...rows.map(row => row.id));
  }
  if (solo && ['play','results'].includes(activity.phase)) {
    if (rows.some(r => r.wanted === pid + ':' + solo && r.wanted_at > since)) extra.wanted = solo;
    if (!activity.room && friends.length) extra.hint = await listenKey('request', id, solo);
  }
  return {
    pid, revision:activity?.revision || 0, publisher:activity?.publisher || '',
    ...extra,
    me: self ? { name: self.name, status: self.status } : null,
    friends,
    requests: asking.map((r) => ({ pid: r.pid, name: r.name })),
    asked: asked.map((r) => r.receiver),
    invites: invites.map((r) => ({ ...(r.instance ? {instance:r.instance} : {}), id: r.id, from: r.sender, name: r.name, game: r.game, version: r.version, room: r.room })),
  };
}

async function getFriends(env, url) {
  const player = await mainPlayer(env, url.searchParams.get('player') || '');
  if (!ID.test(player)) return fail(400, 'bad player');
  await friendSelf(env, player);
  return json(await friendState(env, url, player));
}

// A read address is the digest of a separate, server-only publish key. The
// canonical host id is private. Neither it nor a solo id goes to the relay.
const publishKey = (kind, host, solo) => pidOf('join:' + kind + ':' + host + ':' + solo);
async function listenKey(kind, host, solo) {
  try { return await pidOf(await publishKey(kind, host, solo)); }
  catch { return undefined; }
}

async function signal(kind, host, solo) {
  try {
    const response = await fetch('https://pelipalvelin.vilpponen.fi/join', {
      method:'POST', body:await publishKey(kind, host, solo),
      redirect:'manual', signal:AbortSignal.timeout(2000)
    });
    await response.body?.cancel();
  } catch { /* Polling continues independently of delivery. */ }
}

// "Now playing": a game and version the site has, or none (the shelf).
async function presence(env, url, body, jobs) {
  const player = String(body.player || '');
  if (!ID.test(player)) return fail(400, 'bad player');
  let game = null, version = null;
  if (body.game !== undefined && body.game !== null) {
    game = String(body.game);
    version = Number(body.version);
    if (!SLUG.test(game)) return fail(400, 'bad game');
    if (!Number.isInteger(version) || version < 1 || version > 999) return fail(400, 'bad version');
    const known = await knownVersions(env, url);
    if (known && known !== 'any' && !(known.get(game) && known.get(game).has(version))) game = version = null;
  }
  let room = game && /^[A-Z]{4}$/.test(body.room) ? body.room : null;
  if (!(await friendSelf(env, player))) return fail(404, 'unknown player');
  const pilot = soloSupport(game, version);
  const publisher = pilot && ID.test(body.publisher || '') ? body.publisher : null;
  const seq = publisher && Number.isSafeInteger(body.seq) ? body.seq : 0;
  const solo = pilot && (pilot === 'legacy' || publisher && seq > 0) && ID.test(body.solo || '') && (await availablePairs(env, url))
    .some(([slug, v]) => slug === game && v === version) &&
    (['play','results','full','away'].includes(body.phase) || (pilot === 'legacy' && body.phase == null)) ? body.solo : null;
  // A failed catalogue read must not turn a private offer into an ordinary room link.
  if ((body.solo != null || body.phase != null) && !solo) room = null;
  if (solo && room && pilot !== 'legacy') {
    room = ID.test(body.host) && ID.test(body.instance) ? [room,body.host,body.instance].join(':') : null;
  }
  const phase = solo ? (['results','full','away'].includes(body.phase) ? body.phase : 'play') : null;
  // Read the exact predecessor in the write transaction. Comparing against
  // a separate read can miss a short round between two identical heartbeats.
  const at = now();
  const [before, written] = await env.DB.batch([
    env.DB.prepare('SELECT game, version, room, at, solo, phase FROM presence WHERE player = ?').bind(player),
    env.DB.prepare(`INSERT INTO presence (player, game, version, room, at, solo, phase, publisher, seq) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (player) DO UPDATE SET game = excluded.game, version = excluded.version,
     room = excluded.room, at = excluded.at, solo = excluded.solo, phase = excluded.phase,
     publisher = excluded.publisher, seq = excluded.seq
     WHERE excluded.publisher IS NULL OR
       (presence.publisher = excluded.publisher AND presence.seq < excluded.seq) OR
       (coalesce(presence.publisher, '') = ? AND coalesce(presence.publisher, '') != excluded.publisher)`
    ).bind(player, game, version, room, at, solo, phase, publisher, seq, body.claim ?? null)
  ]);
  const publication = solo && written.meta.changes ? {game, version, solo, phase, room, publisher, seq} : null;
  const old = before.results[0];
  const changed = written.meta.changes && (solo || old?.solo) &&
    (!old || old.solo !== solo || old.game !== game || old.version !== version ||
      old.room !== room || old.phase !== phase || Date.parse(at) - Date.parse(old.at) >= PLAYING_FOR);
  const recipients = [];
  const state = await friendState(env, url, player, publication, changed ? recipients : null);
  if (url.origin !== 'https://pelit.vilpponen.fi') delete state.hint;
  else if (room && state.wanted) jobs.push(signal('ready', player, solo));
  // Leave connections for ticket traffic even when the relay is slow.
  async function deliver() {
    while (recipients.length) await signal('friends', recipients.pop(), '');
  }
  for (let i = 0, n = Math.min(4, recipients.length); i < n; i++) jobs.push(deliver());
  return json(state);
}

async function availablePairs(env, url) {
  const versions = await knownVersions(env, url);
  return versions instanceof Map && Date.now() - catalogAt <= CATALOG_TTL ? soloPairs : [];
}

// One indexed row per requester. A cancellation for an old tap cannot cancel a later one.
// The host rechecks friendship in friendState when it receives the request.
async function watchSolo(env, url, {player, to, solo, ticket, cancel, resolve, revision, game, version, key}, jobs, socket = false) {
  if (![player, to, solo, ticket].every(v => typeof v === 'string' && ID.test(v))) return fail(400, 'bad request');
  const current = soloSupport(game,version) === 'current';
  if (current) {
    if (!ID.test(key)) return fail(400,'bad phone');
    ticket = await pidOf([ticket,game,version,key].join(':'));
  }
  if (cancel) {
    // Even if cancellation arrived first, consume the observed revision.
    if (!Number.isSafeInteger(revision)) return fail(400, 'bad revision');
    await env.DB.prepare(
      `INSERT INTO presence (player, at, revision) SELECT ?, '', ? WHERE EXISTS (SELECT 1 FROM players WHERE id = ?)
       ON CONFLICT(player) DO UPDATE SET wanted = NULL, wanted_at = NULL, ticket = NULL,
         revision = excluded.revision WHERE coalesce(presence.revision,0) = ? OR
         (presence.ticket = ? AND presence.revision = excluded.revision)`
    ).bind(player,revision+1,player,revision,ticket).run();
    return json({ok:true});
  }
  const allowed = (await availablePairs(env, url)).filter(([slug, v]) =>
    game === undefined && version === undefined ? soloSupport(slug, v) === 'legacy' :
      slug === game && v === version);
  if (!Number.isSafeInteger(revision) || revision < 0 || !allowed.length) return fail(409,'round unavailable');
  const time = now(), since = ago(PLAYING_FOR), wanted = to + ':' + solo;
  const eligible = `FROM players h JOIN presence x ON x.player = h.id
     JOIN players g ON g.id = ?
     JOIN friends f ON f.a = min(g.id,h.id) AND f.b = max(g.id,h.id)
     WHERE h.pid = ? AND h.status != 'rejected' AND g.status != 'rejected'
       AND x.solo = ? AND x.at > ? AND (${allowed.map(() => '(x.game = ? AND x.version = ?)').join(' OR ')})`;
  if (resolve) {
    const row = await env.DB.prepare(
      `SELECT x.room ${eligible} AND x.phase IN ('play','results') AND x.room IS NOT NULL
       AND EXISTS (SELECT 1 FROM presence WHERE player = g.id AND wanted = ? AND ticket = ?
        AND revision = ? AND wanted_at > ?)`
    ).bind(player,to,solo,since,...allowed.flat(),wanted,ticket,revision+1,since).first();
    if (!row) return fail(409,'round unavailable');
    if (!current) return json({room:row.room});
    const [room,host,instance] = row.room.split(':');
    if (!ID.test(host) || !ID.test(instance)) return fail(409,'round unavailable');
    return json(socket ? {room,host,instance} : {room,pid:await pidOf(player)});
  }
  const result = await env.DB.prepare(
    `INSERT INTO presence (player, at, wanted, wanted_at, ticket, revision)
     SELECT ?, '', ?, ?, ?, ? ${eligible} AND x.phase = 'play'
     ON CONFLICT(player) DO UPDATE SET wanted = excluded.wanted,
       wanted_at = CASE WHEN presence.ticket = excluded.ticket THEN presence.wanted_at ELSE excluded.wanted_at END,
       ticket = excluded.ticket, revision = excluded.revision
     WHERE coalesce(presence.revision,0) = ? OR (presence.revision = excluded.revision AND
       presence.ticket = excluded.ticket AND presence.wanted = excluded.wanted AND presence.wanted_at > ?)`
  ).bind(player,wanted,time,ticket,revision+1,player,to,solo,since,...allowed.flat(),revision,since).run();
  if (!result.meta.changes) return fail(409, 'round unavailable');
  if (url.origin === 'https://pelit.vilpponen.fi') {
    try {
      const host = await env.DB.prepare('SELECT id FROM players WHERE pid = ?').bind(to).first();
      if (host) {
        jobs.push(signal('request', host.id, solo));
        return json({ok:true, hint:await listenKey('ready', host.id, solo)});
      }
    } catch { /* The ticket is committed even if the optional lookup fails. */ }
  }
  return json({ok:true});
}

const usable = (p) => p && p.status !== 'rejected';

// Counts one send of `kind` ('ask' or 'invite') against the player's hourly limit. False when the
// limit is reached. The count and the insert are one statement, so sends at once cannot pass the
// limit together; what was sent stays counted after it is accepted, answered or replaced.
async function countSend(env, player, kind, most) {
  const hour = ago(3600e3);
  await env.DB.prepare('DELETE FROM friend_sends WHERE at < ?').bind(hour).run();
  const res = await env.DB.prepare(
    `INSERT INTO friend_sends (player, kind, at)
     SELECT ?, ?, ? WHERE (SELECT COUNT(*) FROM friend_sends WHERE player = ? AND kind = ? AND at > ?) < ?`
  ).bind(player, kind, now(), player, kind, hour, most).run();
  return res.meta.changes > 0;
}

async function befriend(env, x, y) {
  const [a, b] = pair(x, y);
  await env.DB.prepare('INSERT INTO friends (a, b, at) VALUES (?, ?, ?) ON CONFLICT (a, b) DO NOTHING').bind(a, b, now()).run();
  await env.DB.prepare('DELETE FROM friend_requests WHERE (sender = ? AND receiver = ?) OR (sender = ? AND receiver = ?)')
    .bind(x, await pidOf(y), y, await pidOf(x)).run();
}

async function askFriend(env, body) {
  const player = String(body.player || ''), to = String(body.to || '');
  if (!ID.test(player)) return fail(400, 'bad player');
  if (!ID.test(to)) return fail(400, 'bad friend');
  const me = await friendSelf(env, player);
  if (!usable(me)) return fail(403, 'nickname needed');
  if (to === me.pid) return fail(400, 'not yourself');
  const other = await env.DB.prepare('SELECT id, status FROM players WHERE pid = ?').bind(to).first();
  if (other && (await areFriends(env, player, other.id))) return json({ ok: true, friends: true });
  if ((await friendCount(env, player)) >= FRIENDS_MAX) return fail(409, 'too many friends');
  // Asked already (and maybe declined, which the asker is never told): nothing new is sent.
  if (await env.DB.prepare('SELECT 1 FROM friend_requests WHERE sender = ? AND receiver = ?').bind(player, to).first()) {
    return json({ ok: true, friends: false });
  }
  if (!(await countSend(env, player, 'ask', ASKS_PER_HOUR))) return fail(429, 'too many requests');
  // Both asked: they are friends at once.
  if (usable(other) && (await env.DB.prepare('SELECT 1 FROM friend_requests WHERE sender = ? AND receiver = ?').bind(other.id, me.pid).first())) {
    if ((await friendCount(env, other.id)) >= FRIENDS_MAX) return fail(409, 'too many friends');
    await befriend(env, player, other.id);
    return json({ ok: true, friends: true });
  }
  await env.DB.prepare('INSERT INTO friend_requests (sender, receiver, at) VALUES (?, ?, ?) ON CONFLICT (sender, receiver) DO NOTHING')
    .bind(player, to, now()).run();
  return json({ ok: true, friends: false });
}

async function answerFriend(env, body) {
  const player = String(body.player || ''), from = String(body.from || '');
  if (!ID.test(player)) return fail(400, 'bad player');
  if (!ID.test(from)) return fail(400, 'bad friend');
  const me = await friendSelf(env, player), pid = me ? me.pid : await pidOf(player);
  const other = await env.DB.prepare('SELECT id, status FROM players WHERE pid = ?').bind(from).first();
  const asked = other && (await env.DB.prepare('SELECT 1 FROM friend_requests WHERE sender = ? AND receiver = ?').bind(other.id, pid).first());
  if (!asked) return fail(404, 'no such request');
  if (body.yes === true) {
    if (!usable(me)) return fail(403, 'nickname needed');
    if (!usable(other)) return fail(404, 'no such request');
    if ((await friendCount(env, player)) >= FRIENDS_MAX || (await friendCount(env, other.id)) >= FRIENDS_MAX) return fail(409, 'too many friends');
    await befriend(env, player, other.id);
  } else {
    // Kept until it is old, so the asking phone still sees "Pyydetty" and never a "no".
    await env.DB.prepare('UPDATE friend_requests SET declined = 1 WHERE sender = ? AND receiver = ?').bind(other.id, pid).run();
  }
  return json({ ok: true });
}

async function removeFriend(env, body) {
  const player = String(body.player || ''), pid = String(body.pid || '');
  if (!ID.test(player)) return fail(400, 'bad player');
  if (!ID.test(pid)) return fail(400, 'bad friend');
  const other = await env.DB.prepare('SELECT id FROM players WHERE pid = ?').bind(pid).first();
  if (other) {
    const [a, b] = pair(player, other.id);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM friends WHERE a = ? AND b = ?').bind(a,b),
      env.DB.prepare(`UPDATE presence SET wanted=NULL, ticket=NULL, wanted_at=NULL, revision=coalesce(revision,0)+1
        WHERE (player=? AND wanted LIKE ?) OR (player=? AND wanted LIKE ?)`)
        .bind(player, pid + ':%', other.id, (await pidOf(player)) + ':%'),
    ]);
    await env.DB.prepare('DELETE FROM invites WHERE (sender = ? AND receiver = ?) OR (sender = ? AND receiver = ?)')
      .bind(player, other.id, other.id, player).run();
  }
  return json({ ok: true });
}

async function invite(env, url, body, jobs) {
  const player = String(body.player || ''), to = String(body.to || ''), game = String(body.game || '');
  const version = Number(body.version), room = String(body.room || '');
  if (!ID.test(player)) return fail(400, 'bad player');
  if (!ID.test(to)) return fail(400, 'bad friend');
  if (!SLUG.test(game) || !Number.isInteger(version) || version < 1 || version > 999) return fail(400, 'bad game');
  if (!ROOM.test(room)) return fail(400, 'bad room');
  const known = await knownVersions(env, url);
  if (known && known !== 'any' && !(known.get(game) && known.get(game).has(version))) return fail(404, 'no such version');
  const me = await friendSelf(env, player);
  const other = await env.DB.prepare('SELECT id FROM players WHERE pid = ?').bind(to).first();
  if (!usable(me) || !other || !(await areFriends(env, player, other.id))) return fail(403, 'friends only');
  const instance = body.instance ?? null;
  if (instance !== null && (!ID.test(instance) || !(await availablePairs(env,url)).some(
    ([g,v]) => g === game && v === version))) return fail(409,'invite unavailable');
  if (!(await countSend(env, player, 'invite', INVITES_PER_HOUR))) return fail(429, 'too many invites');
  // One open invite per pair: a new one replaces the old.
  await env.DB.prepare('DELETE FROM invites WHERE sender = ? AND receiver = ?').bind(player, other.id).run();
  await env.DB.prepare('INSERT INTO invites (sender, receiver, game, version, room, at, instance) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(player, other.id, game, version, room, now(), instance).run();
  // The friend's phones hear of it as a notification (#367), after this answer has gone.
  jobs.push(pushTo(env, other.id));
  return json({ ok: true });
}

// The invite is answered by its friend: the player id from a page, or the push endpoint from the
// service worker when the notification is tapped (#367).
async function answerInvite(env, url, id, body) {
  let player = String(body.player || '');
  if (body.endpoint !== undefined) {
    const sub = await env.DB.prepare('SELECT player FROM push_subs WHERE endpoint = ?').bind(String(body.endpoint)).first();
    player = sub ? sub.player : '';
    if (!sub) return body.instance ? fail(409,'invite unavailable') : json({ ok: true });
  }
  if (!ID.test(player)) return fail(400, 'bad player');
  if (body.instance) {
    const pairs = await availablePairs(env,url);
    if (!pairs.length) return fail(409,'invite unavailable');
    const result = await env.DB.prepare(
      `DELETE FROM invites WHERE id=? AND receiver=? AND instance=? AND at>? AND (${pairs.map(() => '(game=? AND version=?)').join(' OR ')})
       AND EXISTS (SELECT 1 FROM friends JOIN players s ON s.id=invites.sender JOIN players g ON g.id=invites.receiver
        WHERE a=min(s.id,g.id) AND b=max(s.id,g.id) AND s.status!='rejected' AND g.status!='rejected')`
    ).bind(id,player,body.instance,ago(INVITE_FOR),...pairs.flat()).run();
    return result.meta.changes ? json({ok:true}) : fail(409,'invite unavailable');
  }
  await env.DB.prepare('DELETE FROM invites WHERE id = ? AND receiver = ?').bind(id, player).run();
  return json({ ok: true });
}

// Invites as phone notifications (#367). A phone that switched on "🔔 Ilmoitukset kutsuista"
// (public/kaverit.js) gives its web push subscription; an invite to it then sends an empty push
// to each of its phones, and the phone's service worker (public/sw.js) asks GET /api/push/pending
// what it was about. Empty, so nothing needs encrypting: only VAPID, the site's signature, which
// the push service checks (RFC 8292). The public key is VAPID_PUBLIC below and in kaverit.js; the
// private one is the VAPID_PRIVATE_KEY secret (scripts/cloudflare_setup.py; VAPID_PUBLIC_KEY only
// in the tests, which make their own pair). Without it no push is sent, and invites still show as
// banners.
export const VAPID_PUBLIC = 'BBJL6kHsqkvq19Du_1GPSNscDuQIokodz5TgsdHR60ClQa4-mMJ3jgn2sGKjMfQdvTTyUVr_MVCNF2tFBynQ1ko';
const VAPID_SUB = 'https://pelit.vilpponen.fi/';
export const PUSH_TTL = 600; // the invite's own ten minutes: a phone off for longer hears nothing
export const PUSH_PER_PLAYER = 5; // phones (or browsers) per player; the oldest goes
// Only the browsers' own push services: the server posts to these addresses, so not to any.
const PUSH_HOST = /^(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)$/;

export function pushEndpoint(endpoint) {
  if (typeof endpoint !== 'string' || endpoint.length > 1000) return '';
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && !u.port && PUSH_HOST.test(u.hostname) ? endpoint : '';
  } catch (e) {
    return '';
  }
}

async function addPush(env, body) {
  const player = String(body.player || ''), endpoint = pushEndpoint(body.endpoint);
  if (!ID.test(player)) return fail(400, 'bad player');
  if (!endpoint) return fail(400, 'bad endpoint');
  if (!(await env.DB.prepare('SELECT 1 FROM players WHERE id = ?').bind(player).first())) return fail(404, 'unknown player');
  await env.DB.prepare(
    `INSERT INTO push_subs (player, endpoint, at) VALUES (?, ?, ?)
     ON CONFLICT (endpoint) DO UPDATE SET player = excluded.player, at = excluded.at`
  ).bind(player, endpoint, now()).run();
  await env.DB.prepare(
    `DELETE FROM push_subs WHERE player = ? AND endpoint NOT IN
     (SELECT endpoint FROM push_subs WHERE player = ? ORDER BY at DESC LIMIT ?)`
  ).bind(player, player, PUSH_PER_PLAYER).run();
  return json({ ok: true });
}

async function removePush(env, body) {
  const player = String(body.player || ''), endpoint = String(body.endpoint || '');
  if (!ID.test(player)) return fail(400, 'bad player');
  await env.DB.prepare('DELETE FROM push_subs WHERE player = ? AND endpoint = ?').bind(player, endpoint).run();
  return json({ ok: true });
}

// What a push was about: the newest open invite to the phone that owns this endpoint.
async function pendingPush(env, url) {
  const endpoint = url.searchParams.get('endpoint') || '';
  const sub = endpoint && await env.DB.prepare('SELECT player FROM push_subs WHERE endpoint = ?').bind(endpoint).first();
  if (!sub) return json({ invite: null });
  const r = await env.DB.prepare(
    `SELECT i.id, p.name, i.game, i.version, i.room, i.instance FROM invites i JOIN players p ON p.id = i.sender
     WHERE i.receiver = ? AND i.at > ? ORDER BY i.at DESC, i.id DESC LIMIT 1`
  ).bind(sub.player, ago(INVITE_FOR)).first();
  if (!r) return json({ invite: null });
  return json({ invite: { id: r.id, name: r.name, title: await gameTitle(env, url, r.game), url: `games/${r.game}/v${r.version}/?huone=${r.room}${r.instance ? '&instance=' + r.instance : ''}` } });
}

let titleCache = null, titleAt = 0;
async function gameTitle(env, url, slug) {
  if (env.ASSETS && (!titleCache || Date.now() - titleAt > CATALOG_TTL)) {
    try {
      const res = await env.ASSETS.fetch(new URL('/catalog.json', url));
      if (res.ok) {
        titleCache = new Map((await res.json()).games.map((g) => [g.slug, g.title]));
        titleAt = Date.now();
      }
    } catch (e) { /* the slug will do */ }
  }
  return (titleCache && titleCache.get(slug)) || slug;
}

const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

const publicKey = (env) => env.VAPID_PUBLIC_KEY || VAPID_PUBLIC;
let vapidKey = null; // {secret, key}: the imported private key, kept per isolate
async function signingKey(env) {
  if (vapidKey && vapidKey.secret === env.VAPID_PRIVATE_KEY) return vapidKey.key;
  const pub = unb64url(publicKey(env));
  const jwk = { kty: 'EC', crv: 'P-256', d: env.VAPID_PRIVATE_KEY, x: b64url(pub.slice(1, 33)), y: b64url(pub.slice(33, 65)), ext: true };
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  vapidKey = { secret: env.VAPID_PRIVATE_KEY, key };
  return key;
}

// The VAPID header for one push service: a JWT signed with ES256, valid for twelve hours.
export async function vapidAuth(env, endpoint) {
  const enc = (o) => b64url(new TextEncoder().encode(JSON.stringify(o)));
  const claims = { aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: VAPID_SUB };
  const unsigned = `${enc({ typ: 'JWT', alg: 'ES256' })}.${enc(claims)}`;
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await signingKey(env), new TextEncoder().encode(unsigned));
  return `vapid t=${unsigned}.${b64url(sig)}, k=${publicKey(env)}`;
}

// An empty push to each of the player's phones. A phone that has gone (404 or 410: the app
// uninstalled, notifications switched off) is forgotten. Nothing here may fail the invite.
async function pushTo(env, player) {
  try {
    if (!env.VAPID_PRIVATE_KEY) return;
    const { results } = await env.DB.prepare('SELECT endpoint FROM push_subs WHERE player = ?').bind(player).all();
    await Promise.all(results.map(async ({ endpoint }) => {
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { authorization: await vapidAuth(env, endpoint), ttl: String(PUSH_TTL), urgency: 'high', 'content-length': '0' },
        });
        if (res.status === 404 || res.status === 410) {
          await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(endpoint).run();
        }
      } catch (e) {
        console.error(e);
      }
    }));
  } catch (e) {
    console.error(e);
  }
}

async function adminPlayers(env) {
  await cleanTestPlayers(env);
  // Waiting names first, then the newest; test names never (#380).
  // Test names are dropped before the limit, so any number of them cannot push a real one off.
  // SQL cannot run isTestName's pattern, so it keeps every name that might not be one: not
  // starting "testi", too long, or with a character other than A–Z, digits or space after it
  // (a Finnish letter), or owning an approved name (a real player who took a test name, kept by
  // Eero's choice on #380); isTestName and realOnes then settle those few.
  const { results } = await env.DB.prepare(
    `SELECT id, name, status, updated_at, (SELECT COUNT(*) + 1 FROM devices d WHERE d.player = players.id) AS phones FROM players
     WHERE lower(name) NOT LIKE 'testi%' OR length(name) > 13 OR substr(name, 6) GLOB '*[^A-Za-z0-9 ]*'
        OR id IN (SELECT player FROM names WHERE locked = 1)
     ORDER BY status = 'pending' DESC, updated_at DESC LIMIT 200`
  ).all();
  const real = await realOnes(env, results);
  return json({ players: results.filter((p) => !isTestName(p.name) || real.has(p.id)).slice(0, 200) });
}

async function adminDecide(env, body) {
  const id = String(body.id || ''), status = body.status, expected = body.name;
  if (!ID.test(id)) return fail(400, 'bad id');
  if (status !== 'approved' && status !== 'rejected') return fail(400, 'status is approved or rejected');
  // The name the admin saw: a decision on a name the phone has since changed is refused, so no
  // name is ever approved unseen.
  if (typeof expected !== 'string') return fail(400, 'name needed');
  const p = await env.DB.prepare('SELECT name FROM players WHERE id = ?').bind(id).first();
  if (!p) return fail(404, 'unknown player');
  if (p.name !== expected) return fail(409, 'name changed');
  const t = now();
  if (status === 'rejected') {
    const res = await env.DB.prepare("UPDATE players SET status = 'rejected', updated_at = ? WHERE id = ? AND name = ?")
      .bind(t, id, expected).run();
    if (!res.meta.changes) return fail(409, 'name changed');
    // Rejecting the player frees every name it held.
    await env.DB.prepare('DELETE FROM names WHERE player = ?').bind(id).run();
    return json({ name: expected, status });
  }
  // An approved name is locked to this phone for good. A rejected player's name was freed, and
  // another phone may hold it now: then it cannot be approved. The lock is taken before the
  // status changes, and undone if the phone changed name in between.
  const key = nameKey(expected);
  const before = await env.DB.prepare('SELECT player, locked FROM names WHERE name_key = ?').bind(key).first();
  if (!(await claim(env, key, id, 1))) return fail(409, 'name taken by another player');
  await env.DB.prepare('UPDATE names SET locked = 1 WHERE name_key = ? AND player = ?').bind(key, id).run();
  const res = await env.DB.prepare("UPDATE players SET status = 'approved', updated_at = ? WHERE id = ? AND name = ?")
    .bind(t, id, expected).run();
  if (!res.meta.changes) {
    if (!before) await env.DB.prepare('DELETE FROM names WHERE name_key = ? AND player = ?').bind(key, id).run();
    else if (!before.locked) await env.DB.prepare('UPDATE names SET locked = 0 WHERE name_key = ? AND player = ?').bind(key, id).run();
    return fail(409, 'name changed');
  }
  return json({ name: expected, status });
}

// Joins player `id` into player `into` (#757): from then on both phones are `into`, with its
// nickname, and on each list the better of their two scores. One batch, so all of it or nothing.
// It cannot be undone: the removed player's own worse scores are gone.
async function adminJoin(env, body) {
  const id = String(body.id || ''), into = String(body.into || '');
  if (!ID.test(id) || !ID.test(into)) return fail(400, 'bad id');
  if (id === into) return fail(400, 'the same player');
  const find = (x) => env.DB.prepare('SELECT name, status FROM players WHERE id = ?').bind(x).first();
  const gone = await find(id), stays = await find(into);
  if (!gone || !stays) return fail(404, 'unknown player');
  // As in adminDecide: only the two names the admin saw.
  if (gone.name !== body.name || stays.name !== body.intoName) return fail(409, 'name changed');
  if (stays.status === 'rejected') return fail(409, 'rejected player');
  const pid = await pidOf(id), intoPid = await pidOf(into);
  const { results } = await env.DB.prepare('SELECT game, board FROM scores WHERE player = ?').bind(id).all();
  const low = JSON.stringify(results.filter((r) => Object.hasOwn(GAMES, r.game) && scoreOrder(r.game, r.board) === 'low')
    .map((r) => `${r.game}|${r.board}`));
  const scores = (which, better) => {
    const beats = `(excluded.score ${better} scores.score OR (excluded.score = scores.score AND excluded.at < scores.at))`;
    return [`INSERT INTO scores (game, board, player, score, version, at, level)
       SELECT game, board, ?, score, version, at, level FROM scores
       WHERE player = ? AND game || '|' || board ${which} (SELECT value FROM json_each(?))
       ON CONFLICT (game, board, player) DO UPDATE SET
         score = CASE WHEN ${beats} THEN excluded.score ELSE scores.score END,
         version = CASE WHEN ${beats} THEN excluded.version ELSE scores.version END,
         at = CASE WHEN ${beats} THEN excluded.at ELSE scores.at END,
         level = NULLIF(MAX(COALESCE(scores.level, 0), COALESCE(excluded.level, 0)), 0)`, [into, id, low]];
  };
  const friendsOf = 'SELECT CASE WHEN a = ? THEN b ELSE a END AS x, at FROM friends WHERE a = ? OR b = ?';
  await env.DB.batch([
    // First the link: with a second join at the same moment, its keys fail one of the two whole.
    ['UPDATE devices SET player = ? WHERE player = ?', [into, id]],
    ['INSERT INTO devices (id, pid, player, at) VALUES (?, ?, ?, ?)', [id, pid, into, now()]],
    scores('IN', '<'),
    scores('NOT IN', '>'),
    ['DELETE FROM scores WHERE player = ?', [id]],
    // Names the admin approved stay reserved, now for the joined player.
    ['DELETE FROM names WHERE player = ? AND locked = 0', [id]],
    ['UPDATE names SET player = ? WHERE player = ?', [into, id]],
    ['UPDATE feedback SET player = ? WHERE player = ?', [into, id]],
    ['UPDATE push_subs SET player = ? WHERE player = ?', [into, id]],
    ['UPDATE friend_sends SET player = ? WHERE player = ?', [into, id]],
    ['DELETE FROM presence WHERE player = ?', [id]],
    // Game progress (#758): the one that stays keeps its own, and gets the games it had none of.
    ['UPDATE OR IGNORE saves SET player = ? WHERE player = ?', [into, id]],
    ['DELETE FROM saves WHERE player = ?', [id]],
    [`INSERT INTO friends (a, b, at) SELECT MIN(?, x), MAX(?, x), at FROM (${friendsOf}) WHERE x != ?
      ON CONFLICT (a, b) DO NOTHING`, [into, into, id, id, id, into]],
    ['DELETE FROM friends WHERE a = ? OR b = ?', [id, id]],
    ['UPDATE OR IGNORE friend_requests SET sender = ? WHERE sender = ?', [into, id]],
    ['UPDATE OR IGNORE friend_requests SET receiver = ? WHERE receiver = ?', [intoPid, pid]],
    // What is left: doubles, a request to oneself, and requests between two who are friends now.
    [`DELETE FROM friend_requests WHERE sender = ? OR receiver = ? OR (sender = ? AND receiver = ?)
      OR (receiver = ? AND sender IN (SELECT x FROM (${friendsOf})))
      OR (sender = ? AND receiver IN (SELECT pid FROM players WHERE id IN (SELECT x FROM (${friendsOf}))))`,
    [id, pid, into, intoPid, intoPid, into, into, into, into, into, into, into]],
    ['UPDATE invites SET sender = ? WHERE sender = ?', [into, id]],
    ['UPDATE invites SET receiver = ? WHERE receiver = ?', [into, id]],
    ['DELETE FROM invites WHERE sender = receiver', []],
    ['DELETE FROM players WHERE id = ?', [id]],
  ].map(([sql, args]) => env.DB.prepare(sql).bind(...args)));
  return json({ ok: true });
}

// Game progress on every phone of one player (#758), public/siirto.js. Only for phones the admin
// has joined: any other reads {group: null}, its sends get 403, and nothing of it is kept. The phone's own id is looked up in
// `devices` by the statement that reads or writes, so a join at the same moment is wholly before or
// wholly after it.
export const SAVE_MAX = 200e3; // bytes of one game's save
const SAVE_BODY_MAX = 1e6; // the same as JSON inside JSON, with its quotes escaped
const SAVE_LOG = 50; // revisions remembered per game
const REV = /^[a-z0-9]{16}$/;
// The player a joined phone (?1) belongs to: no row for a phone that is not joined.
const JOINED = 'SELECT DISTINCT player FROM devices WHERE id = ?1 OR player = ?1';

// A save's keys as the phone sends them, or null. Keys that end in a room's code stay on the phone.
function saveData(data) {
  if (!Array.isArray(data) || !data.length || data.length > 500) return null;
  const seen = new Set();
  for (const e of data) {
    if (!Array.isArray(e) || e.length !== 2 || typeof e[0] !== 'string' || typeof e[1] !== 'string') return null;
    if (!e[0] || e[0].length > 100 || /:[A-Z]{4}$/.test(e[0]) || seen.has(e[0])) return null;
    seen.add(e[0]);
  }
  const text = JSON.stringify(data);
  return new TextEncoder().encode(text).length <= SAVE_MAX ? text : null;
}

async function taivalSave(request, env, url) {
  if (request.headers.get('origin') !== url.origin) return fail(403, 'origin');
  const auth = request.headers.get('authorization')?.match(/^Bearer ([0-9a-f]{64})$/);
  if (!auth) return fail(403, 'credentials');
  const length = Number(request.headers.get('content-length'));
  if (!length || length > 710000) return fail(413, 'length');
  const body = await readBody(request, 710000);
  const { profile, build, base, stamp, ciphertext } = body || {};
  const id = value => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
  if (!id(profile) || !['en-1', 'fi-1'].includes(build)) return fail(400, 'profile');
  async function digest(text) {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return btoa(String.fromCharCode(...new Uint8Array(bytes)));
  }
  const verifier = await digest(auth[1]);
  const db = env.DB;
  async function allowed(rows) {
    if (!env.ROOMS) return false;
    const obj = env.ROOMS.get(env.ROOMS.idFromName('unohdetut-v2'));
    const res = await obj.fetch(new Request(url.origin+'/taival/reserve?rows='+rows,{method:'POST'}));
    return res.status === 204;
  }
  function validSnapshot() {
    return id(stamp) && Number.isSafeInteger(base) && base>=0 && base<Number.MAX_SAFE_INTEGER &&
      typeof ciphertext==='string' && ciphertext.length>=40 && ciphertext.length%4===0 &&
      /^[a-zA-Z0-9+/]+={0,2}$/.test(ciphertext);
  }
  if (body.action && env.ROOMS) {
    const town = env.ROOMS.get(env.ROOMS.idFromName('unohdetut-v2'));
    return tradeSave(body,verifier,db,town,url.origin,digest,validSnapshot,json,fail);
  }
  const legacy = request.headers.get('x-taival')!=='trade';
  const accessible = legacy ? ' AND NOT EXISTS (SELECT 1 FROM taival_trades s WHERE s.profile=taival.profile AND s.stamp IS NOT NULL)' : '';
  if (Object.keys(body).length === 2) {
    if (!await allowed(0)) return fail(503,'busy');
    const row = await db.prepare(
      'SELECT revision, stamp, ciphertext FROM taival WHERE profile=? AND verifier=? AND build=?'+accessible
    ).bind(profile, verifier, build).first();
    return row ? json(row) : fail(404, 'unavailable');
  }
  if (Object.keys(body).length !== 5 || !validSnapshot()) {
    return fail(400, 'snapshot');
  }
  if (!await allowed(2+Math.ceil(ciphertext.length/16384))) return fail(503,'busy');
  const hash = await digest(JSON.stringify([build, base, ciphertext]));
  const write = base === 0
    ? db.prepare('INSERT INTO taival VALUES (?, ?, ?, 1, ?, ?) ON CONFLICT(profile) DO NOTHING')
      .bind(profile, verifier, build, stamp, ciphertext)
    : db.prepare(`UPDATE taival SET revision=revision+1, stamp=?1, ciphertext=?2
        WHERE profile=?3 AND verifier=?4 AND build=?5 AND revision=?6
        AND NOT EXISTS (SELECT 1 FROM taival_receipts WHERE profile=?3 AND stamp=?1)${accessible}`)
      .bind(stamp, ciphertext, profile, verifier, build, base);
  // A replay can refer to an older head. Return its receipt without advancing again.
  const [, , result] = await db.batch([
    write,
    db.prepare(`INSERT INTO taival_receipts SELECT profile, stamp, ?, revision FROM taival
      WHERE profile=? AND verifier=? AND build=? AND stamp=? AND revision=?
      ON CONFLICT(profile,stamp) DO NOTHING`).bind(hash, profile, verifier, build, stamp, base + 1),
    db.prepare(`SELECT r.revision, t.revision AS head FROM taival_receipts r JOIN taival t USING(profile)
      WHERE r.profile=? AND t.verifier=? AND t.build=? AND r.stamp=? AND r.digest=?`)
      .bind(profile, verifier, build, stamp, hash),
  ]);
  return result.results.length ? json(result.results[0]) : fail(409, 'conflict');
}

async function readSaves(env, body) {
  const id = String(body.player || '');
  if (!ID.test(id)) return fail(400, 'bad player');
  const one = body.game !== undefined;
  const game = one ? String(body.game) : null;
  if (one && !SLUG.test(game)) return fail(400, 'bad game');
  const { results } = await env.DB.prepare(
    `SELECT m.player AS main, s.game, s.rev, s.version, s.played${one ? ', s.log, s.data' : ''}
     FROM (${JOINED}) m LEFT JOIN saves s ON s.player = m.player AND (?2 IS NULL OR s.game = ?2)`
  ).bind(id, game).all();
  if (!results.length) return json({ group: null }); // not joined: nothing is shared
  // The shared player's public id: a phone sees from it that it was joined to another player.
  const group = await pidOf(results[0].main);
  const rows = results.filter((r) => r.game);
  const head = (r) => ({ rev: r.rev, version: r.version, played: r.played });
  if (one) {
    const r = rows[0];
    return json({ group, save: r ? { ...head(r), log: JSON.parse(r.log), data: JSON.parse(r.data) } : null });
  }
  return json({ group, saves: Object.fromEntries(rows.map((r) => [r.game, head(r)])) });
}

// Keeps a save only when it was made from the one here now: `bases` are the revisions the phone
// built on, the last it knows to be shared and its own sends it has had no answer to.
// The same send again is the same row again.
async function writeSave(env, url, body) {
  const id = String(body.player || ''), game = String(body.game || ''), version = Number(body.version);
  const rev = String(body.rev || ''), bases = body.bases, played = body.played ?? null;
  if (!ID.test(id)) return fail(400, 'bad player');
  if (!SLUG.test(game)) return fail(400, 'bad game');
  if (!Number.isInteger(version) || version < 1 || version > 999) return fail(400, 'bad version');
  if (!REV.test(rev) || !Array.isArray(bases) || bases.length > SAVE_LOG || !bases.every((b) => typeof b === 'string' && REV.test(b))) return fail(400, 'bad rev');
  if (played !== null && !(Number.isSafeInteger(played) && played > 0)) return fail(400, 'bad time');
  const data = saveData(body.data);
  if (!data) return fail(400, 'bad save');
  const known = await knownVersions(env, url);
  if (!known) return fail(503, 'no catalog');
  if (known !== 'any' && !(known.get(game) && known.get(game).has(version))) return fail(404, 'no such version');
  const { meta } = await env.DB.prepare(
    `INSERT INTO saves (player, game, rev, log, data, version, played, at)
     SELECT m.player, ?2, ?3, json_array(?3), ?4, ?5, ?6, ?7 FROM (${JOINED}) m WHERE true
     ON CONFLICT (player, game) DO UPDATE SET rev = excluded.rev, data = excluded.data, version = excluded.version,
       played = excluded.played, at = excluded.at,
       log = CASE WHEN json_array_length(saves.log) >= ${SAVE_LOG} THEN json_insert(json_remove(saves.log, '$[0]'), '$[#]', excluded.rev)
         ELSE json_insert(saves.log, '$[#]', excluded.rev) END
     WHERE saves.version <= excluded.version AND saves.rev IN (SELECT value FROM json_each(?8))`
  ).bind(id, game, rev, data, version, played, now(), JSON.stringify([...bases, rev])).run();
  if (meta.changes) return json({ rev });
  const joined = await env.DB.prepare(JOINED).bind(id).first();
  return joined ? fail(409, 'another save') : fail(403, 'not joined');
}

async function route(request, env, jobs) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');
  const method = request.method;
  // Keep the game on its own /api/. Stream without buffering, forwarding
  // neither player cookies nor arbitrary headers to the VPS.
  const join = path.match(/^\/api\/join\/([a-f0-9]{32})$/);
  if (join && method === 'GET' && url.origin === 'https://pelit.vilpponen.fi') {
    try {
      const relay = await fetch('https://pelipalvelin.vilpponen.fi/join/' + join[1], {
        headers:{Origin:url.origin}, redirect:'manual', signal:request.signal
      });
      if (relay.ok && relay.headers.get('content-type') === 'text/event-stream') {
        return new Response(relay.body, {headers:{
          'Content-Type':'text/event-stream', 'Cache-Control':'no-store, no-transform'
        }});
      }
      await relay.body?.cancel();
    } catch { /* No stream. The ordinary timers are still running. */ }
    return new Response(null, {status:204});
  }
  if (path === '/api/players' && method === 'POST') {
    const body = await readBody(request);
    return body ? setName(request, env, body) : fail(400, 'bad body');
  }
  const m = path.match(/^\/api\/players\/([^/]+)$/);
  if (m && method === 'GET') return getPlayer(env, m[1]);
  if (path === '/api/scores' && method === 'GET') return list(env, url);
  if (path === '/api/scores/top' && method === 'GET') return tops(env);
  if (path === '/api/scores' && method === 'POST') {
    const body = await readPlayerBody(request, env);
    return body ? addScore(env, body) : fail(400, 'bad body');
  }
  // Read with the phone's own id: these two look up its player themselves.
  if (path === '/api/taival/save' && method === 'POST') {
    try { return await taivalSave(request, env, url); }
    catch { return fail(503, 'storage unavailable'); }
  }
  if (path === '/api/saves/read' && method === 'POST') {
    const body = await readBody(request);
    return body ? readSaves(env, body) : fail(400, 'bad body');
  }
  if (path === '/api/saves' && method === 'POST') {
    const body = await readBody(request, SAVE_BODY_MAX);
    return body ? writeSave(env, url, body) : fail(400, 'bad body');
  }
  if (path === '/api/plays' && method === 'GET') return playTotals(env);
  if (path === '/api/plays' && method === 'POST') {
    const body = await readBody(request);
    return body ? addPlay(request, env, url, body) : fail(400, 'bad body');
  }
  if (path === '/api/playing' && method === 'GET') return playingNow(env);
  if (path === '/api/playing' && method === 'POST') {
    const body = await readBody(request);
    return body ? stillPlaying(request, env, url, body) : fail(400, 'bad body');
  }
  if (path === '/api/feedback' && method === 'POST') {
    const body = await readPlayerBody(request, env);
    return body ? addFeedback(env, url, body) : fail(400, 'bad body');
  }
  if (path === '/api/friends' && method === 'GET') return getFriends(env, url);
  if (path === '/api/presence' && method === 'POST') {
    const body = await readPlayerBody(request, env);
    return body ? presence(env, url, body, jobs) : fail(400, 'bad body');
  }
  if (path === '/api/friends/watch' && method === 'POST') {
    const body = await readPlayerBody(request, env);
    return body ? watchSolo(env, url, body, jobs) : fail(400, 'bad body');
  }
  if (path === '/api/friends/requests' && method === 'POST') {
    const body = await readPlayerBody(request, env);
    return body ? askFriend(env, body) : fail(400, 'bad body');
  }
  if (path === '/api/friends/requests/answer' && method === 'POST') {
    const body = await readPlayerBody(request, env);
    return body ? answerFriend(env, body) : fail(400, 'bad body');
  }
  if (path === '/api/friends' && method === 'DELETE') {
    const body = await readPlayerBody(request, env);
    return body ? removeFriend(env, body) : fail(400, 'bad body');
  }
  if (path === '/api/invites' && method === 'POST') {
    const body = await readPlayerBody(request, env);
    return body ? invite(env, url, body, jobs) : fail(400, 'bad body');
  }
  if (path === '/api/push' && (method === 'POST' || method === 'DELETE')) {
    const body = await readPlayerBody(request, env);
    if (!body) return fail(400, 'bad body');
    return method === 'POST' ? addPush(env, body) : removePush(env, body);
  }
  if (path === '/api/push/pending' && method === 'GET') return pendingPush(env, url);
  const inv = path.match(/^\/api\/invites\/([1-9][0-9]{0,15})\/answer$/);
  if (inv && method === 'POST') {
    const body = await readPlayerBody(request, env);
    return body ? answerInvite(env, url, Number(inv[1]), body) : fail(400, 'bad body');
  }
  if (path === '/api/admin/feedback') {
    if (!isAdmin(request, env)) return fail(403, 'admin key needed');
    if (method === 'GET') return adminFeedback(env, url);
    if (method === 'POST') {
      const body = await readBody(request);
      return body ? adminFiled(env, body) : fail(400, 'bad body');
    }
  }
  if (path === '/api/admin/turn-usage' && method === 'POST') {
    if (!isAdmin(request, env)) return fail(403, 'admin key needed');
    const body = await readBody(request);
    return body ? turnUsage(env, body) : fail(400, 'bad body');
  }
  if (path === '/api/admin/playing' && method === 'GET') {
    if (!isAdmin(request, env)) return fail(403, 'admin key needed');
    return adminPlaying(env);
  }
  if (path === '/api/admin/players/join' && method === 'POST') {
    if (!isAdmin(request, env)) return fail(403, 'admin key needed');
    const body = await readBody(request);
    return body ? adminJoin(env, body) : fail(400, 'bad body');
  }
  if (path === '/api/admin/players') {
    if (!isAdmin(request, env)) return fail(403, 'admin key needed');
    if (method === 'GET') return adminPlayers(env);
    if (method === 'POST') {
      const body = await readBody(request);
      return body ? adminDecide(env, body) : fail(400, 'bad body');
    }
  }
  return fail(404, 'no such route');
}

// A live game room: the WebSocket goes on to the room's Durable Object in the ai-pelit-rooms
// Worker, bound to the Pages project as ROOMS. One object per code, so a room's phones meet.
async function room(request, env, code) {
  if (!env.ROOMS) return fail(503, 'no rooms');
  if (!/^[A-Z]{4}$/.test(code)) return fail(400, 'bad room code');
  if (request.headers.get('upgrade') !== 'websocket') {
    if (request.method !== 'GET') return fail(426, 'websocket only');
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(new Request(new URL('/api/rooms/' + code, request.url)));
  }
  const url = new URL(request.url), q = url.searchParams;
  q.delete('approved');
  // The ticket stays in the tab until the first peers response. Only Pages
  // can vouch for a live friendship and bind it to this phone and room.
  if (q.has('expect') && soloSupport(q.get('game'),q.get('v')) === 'current') {
    const guest = await env.DB.prepare('SELECT id FROM players WHERE pid = ?').bind(q.get('pid') || '').first();
    if (!guest || !q.has('revision')) return fail(403,'round unavailable');
    const check = await watchSolo(env,url,{player:guest.id, to:q.get('to'), ticket:q.get('ticket'),
      solo:q.get('expect'), revision:Number(q.get('revision')), game:q.get('game'), version:Number(q.get('v')),
      key:q.get('key'), resolve:true}, [], true);
    if (!check.ok) return check;
    const binding = await check.json();
    if (binding.room !== code) return fail(403,'round unavailable');
    q.set('approved',binding.host + ':' + binding.instance);
    for (const k of ['pid','to','ticket','revision']) q.delete(k);
  }
  return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(new Request(url,request));
}

// The public rooms of one game (#50), or with no game every game's (the shelf, #203), from the one
// object that keeps the list (rooms/worker.js). Only this GET reaches it from outside; the rooms
// themselves tell it what is listed.
function publicRooms(request, env) {
  if (!env.ROOMS) return fail(503, 'no rooms');
  if (request.method !== 'GET') return fail(405, 'GET only');
  const game = new URL(request.url).searchParams.get('game');
  if (game !== null && !/^[a-z0-9-]{1,40}$/.test(game)) return fail(400, 'bad game');
  const q = game === null ? '' : `?${new URLSearchParams({ game })}`;
  return env.ROOMS.get(env.ROOMS.idFromName('lobby')).fetch(new Request(`https://rooms/lobby${q}`));
}

// Voice in rooms (#322): the servers a phone's voice call may use to reach another phone. Always
// Cloudflare's public STUN server (it tells a phone its own address); with the TURN key bound
// (TURN_KEY_ID, TURN_KEY_TOKEN, scripts/cloudflare_setup.py) also short-lived credentials for
// Cloudflare's TURN relay, which passes the sound on when two phones cannot reach each other
// directly. One set is kept for half an hour per isolate, valid for two. Only for this site's own
// pages: the relay credentials go only to a request the browser marks same-origin (Fetch
// Metadata); any other, or one with no such mark, gets STUN alone.
//
// The relay is free up to 1000 GB a month and billed after, with no cap at Cloudflare, so the
// credentials are handed out only while this month's use (turn_usage, written every hour by the
// host's scripts/turn_usage.py) is under TURN_CAP and was checked within TURN_STALE (Eero's
// choice). Past that, calls go only directly, which works on most networks; credentials already
// out end within two hours.
export const STUN = { urls: 'stun:stun.cloudflare.com:3478' };
export const TURN_CAP = 800e9;
export const TURN_STALE = 3 * 86400e3;
const TURN_TTL = 2 * 3600;
let turnCache = null; // {at, servers}
let capCache = null; // {at, ok}
export function forgetTurn() { turnCache = null; capCache = null; }

async function underCap(env) {
  if (capCache && Date.now() - capCache.at < 600e3) return capCache.ok;
  let ok = false;
  try {
    const month = new Date().toISOString().slice(0, 7);
    const row = env.DB && await env.DB.prepare('SELECT bytes, checked_at FROM turn_usage WHERE month = ?').bind(month).first();
    ok = !!row && row.bytes < TURN_CAP && Date.now() - Date.parse(row.checked_at) < TURN_STALE;
  } catch (e) {
    console.error(e);
  }
  capCache = { at: Date.now(), ok };
  return ok;
}

async function iceServers(request, env) {
  if (request.method !== 'GET') return fail(405, 'GET only');
  const site = request.headers.get('sec-fetch-site');
  if (site === 'cross-site') return fail(403, 'this site only');
  if (site !== 'same-origin' || !env.TURN_KEY_ID || !env.TURN_KEY_TOKEN || !(await underCap(env))) return json({ iceServers: [STUN] });
  if (!turnCache || Date.now() - turnCache.at > 1800e3) {
    try {
      const res = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
        method: 'POST',
        headers: { authorization: `Bearer ${env.TURN_KEY_TOKEN}`, 'content-type': 'application/json' },
        body: JSON.stringify({ ttl: TURN_TTL }),
      });
      const got = res.ok ? await res.json() : null;
      const list = got && [].concat(got.iceServers || []).filter((s) => s && s.urls);
      if (list && list.length) turnCache = { at: Date.now(), servers: list };
    } catch (e) {
      console.error(e);
    }
  }
  return json({ iceServers: turnCache ? turnCache.servers : [STUN] });
}

// The host's hourly check says how much the voice relay was used this month (#322).
async function turnUsage(env, body) {
  const { month, bytes } = body;
  if (!/^\d{4}-\d{2}$/.test(month || '') || !Number.isSafeInteger(bytes) || bytes < 0) return fail(400, 'bad usage');
  await env.DB.prepare('INSERT INTO turn_usage (month, bytes, checked_at) VALUES (?, ?, ?) '
    + 'ON CONFLICT (month) DO UPDATE SET bytes = excluded.bytes, checked_at = excluded.checked_at')
    .bind(month, bytes, new Date().toISOString()).run();
  return json({ ok: true });
}

// The same binding as rooms, but no four-letter room code can name this object.
async function world(request, env, ctx) {
  const url = new URL(request.url);
  const chapters = url.pathname === '/api/admin/world-chapters';
  const admin = chapters || url.pathname === '/api/admin/world-usage';
  if (admin) {
    if (request.method !== 'POST' || !isAdmin(request,env)) return fail(403,'admin key needed');
  } else {
    if (request.method !== 'GET' || request.headers.get('upgrade') !== 'websocket') return fail(426,'websocket only');
    if (request.headers.get('origin') !== url.origin) return fail(403,'same origin only');
  }
  if (!env.ROOMS) return fail(503,'no world');
  if (url.pathname === '/api/taival/town') {
    const obj = env.ROOMS.get(env.ROOMS.idFromName('unohdetut-v2'));
    return obj.fetch(new Request(url.href,{headers:{Upgrade:'websocket'}}));
  }
  // Branch previews share the namespace but must never join the live world.
  const preview = url.hostname.endsWith('.ai-pelit.pages.dev');
  const obj = env.ROOMS.get(env.ROOMS.idFromName(preview ? 'unohdetut-preview' : 'unohdetut-v2'));
  if (chapters) {
    const query=url.searchParams.get('steps')==='1'?'?steps=1':'';
    try { return await obj.fetch(new Request(url.origin+url.pathname+query,{method:'POST'})); }
    catch { return fail(503,'report unavailable'); }
  }
  if (admin) {
    const sample = await readBody(request);
    if (!sample) return fail(400,'bad sample');
    return obj.fetch(new Request(url.origin+url.pathname,{method:'POST',body:JSON.stringify(sample)}));
  }
  const day = Math.floor(Date.now()/86400000);
  const cache = globalThis.caches?.default;
  const key = new Request(url.origin+'/api/unohdetut/closed/'+day);
  let reason = (await cache?.match(key)) ? 'closed' : '';
  if (!reason) {
    const result = await obj.fetch(request);
    if (result.status !== 503) return result;
    reason = await result.text();
    if (reason==='closed' && cache) ctx.waitUntil(cache.put(key,new Response('closed',{headers:{'Cache-Control':'public, max-age=86400'}})));
  }
  const pair = new WebSocketPair();
  pair[1].accept();
  pair[1].close(reason==='closed'?4008:4005,reason);
  return new Response(null,{status:101,webSocket:pair[0]});
}

// The one sheet of Yhteinen paperi (#1063, rooms/paperi.js): phones come by WebSocket, the admin
// removes strokes with a POST. There is one sheet for good (Eero's choice): every version of the game
// opens this same one, and nothing ever clears it. Only previews have a sheet of their own.
async function paper(request, env, admin) {
  const url = new URL(request.url);
  if (admin) {
    if (request.method !== 'POST' || !isAdmin(request, env)) return fail(403, 'admin key needed');
  } else {
    if (request.method !== 'GET' || request.headers.get('upgrade') !== 'websocket') return fail(426, 'websocket only');
    if (request.headers.get('origin') !== url.origin) return fail(403, 'same origin only');
  }
  if (!env.ROOMS) return fail(503, 'no paper');
  const sheet = env.ROOMS.get(env.ROOMS.idFromName(url.hostname.endsWith('.ai-pelit.pages.dev') ? 'paperi-preview' : 'paperi'));
  if (!admin) return sheet.fetch(request);
  const body = await readBody(request);
  return body ? sheet.fetch(new Request(url.origin + url.pathname, { method: 'POST', body: JSON.stringify(body) })) : fail(400, 'bad body');
}

// Meta's AI crawlers, refused in public/robots.txt too: they run the games and would count as players (#1163).
const CRAWLER = /meta-(webindexer|externalagent|externalfetcher)/i;

export async function handle(request, env, ctx) {
  if (CRAWLER.test(request.headers.get('user-agent') || '')) return fail(403, 'no crawlers');
  const sheet = new URL(request.url).pathname.match(/^\/api\/(admin\/)?paperi$/);
  if (sheet) return paper(request, env, !!sheet[1]);
  if (['/api/taival/town','/api/unohdetut','/api/admin/world-usage','/api/admin/world-chapters'].includes(new URL(request.url).pathname)) return world(request,env,ctx);
  if (/^\/api\/voice\/ice\/?$/.test(new URL(request.url).pathname)) return iceServers(request, env);
  if (/^\/api\/rooms\/?$/.test(new URL(request.url).pathname)) return publicRooms(request, env);
  const rooms = new URL(request.url).pathname.match(/^\/api\/rooms\/([^/]*)$/);
  if (rooms) return room(request, env, rooms[1].toUpperCase());
  if (!env.DB) return fail(503, 'no database');
  // Work that may finish after the answer has gone (a push, #367): Cloudflare's waitUntil keeps it
  // running. Without it (the tests) the request waits for it.
  const jobs = [];
  try {
    return await route(request, env, jobs);
  } catch (e) {
    console.error(e);
    return fail(500, 'server error');
  } finally {
    if (jobs.length) {
      if (ctx && ctx.waitUntil) ctx.waitUntil(Promise.all(jobs));
      else await Promise.all(jobs);
    }
  }
}
