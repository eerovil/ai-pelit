// Online high-score lists for a game version (#25). A version opts in with
//
//   <script src="../../../scores.js" data-game="<slug>" data-order="high|low" data-corner="bottom-right"></script>
//
// and calls AiPelitScores.submit(score) when a round ends (plus .board(id, label) when it keeps a
// list per course). It draws a "🏆" chip that opens the list. The shelf loads it with
// `data-shelf`: no chip, and AiPelitScores.list()/.top()/.row() draw the lists outside the games.
//
// What a list shows lives in GAMES below, not in the games: how a score reads, and the highest
// level reached, which this script reads from the game's own save on the phone and sends with
// each score. So a change to a list is a change here and in server/api.js, never a new version.
//
// Everything here is an extra: the game never waits for it, and with no network a score waits
// on the phone (ai-pelit:_tulokset:jono) and is sent the next time the game is open online.
// The nickname is one per phone, for every game (ai-pelit:_pelaaja:*), and shows on the lists
// only once the admin has approved it. Later versions load this same file, so it must stay
// compatible with every version that uses it.
(function () {
  'use strict';
  var script = document.currentScript;
  var API = new URL('api/', script.src).href;
  var GAME = script.getAttribute('data-game') || '';
  var ORDER = script.getAttribute('data-order') === 'low' ? 'low' : 'high';
  var SHELF = script.hasAttribute('data-shelf');
  var corner = (script.getAttribute('data-corner') || 'bottom-right').split('-');
  var vertical = corner[0] === 'top' ? 'top' : 'bottom';
  var horizontal = corner[1] === 'left' ? 'left' : 'right';
  var vm = location.pathname.match(/\/v(\d+)\//);
  var VERSION = vm ? +vm[1] : 1;

  var K = 'ai-pelit:_pelaaja:', QUEUE = 'ai-pelit:_tulokset:jono';
  // What the server already has from this phone, per list: {score, level}. A round that beats
  // neither is not sent, which saves the site's daily request quota.
  var SENT = 'ai-pelit:_tulokset:lahetetyt';
  function load(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  // ---- What each game's list shows ----
  function fixed(n, d) { return n.toFixed(d).replace('.', ','); }
  function minutes(t) { var m = Math.floor(t / 60), s = t - 60 * m; return m + '.' + (s < 10 ? '0' : '') + fixed(Math.floor(s * 10) / 10, 1); }
  function clock(t) { t = Math.max(0, Math.floor(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); }
  // A number the game keeps in its own save (ai-pelit:<slug>:<name>); read only, never written.
  function saved(slug, name) { var v = Math.floor(Number(load('ai-pelit:' + slug + ':' + name, 0))); return isFinite(v) ? v : 0; }
  var GAMES = {
    frisbeegolf: { order: 'low', lists: [['v5', 'Frisbeegolf v5+'], ['v3', 'Frisbeegolf v3–v4']], score: function (s) { return s === 0 ? 'E' : s > 0 ? '+' + s : '−' + Math.abs(s); } },
    kiekkoammunta: { order: 'high', score: function (s) { return s + '/25'; }, lists: [['trap', 'Trap'], ['skeet', 'Skeet']] },
    minigolf: { order: 'low', score: function (s) { return s + ' lyöntiä'; } },
    // Highest ollie; level: the level the player is on (saved as 'level').
    sormiskeitti: { order: 'high', score: function (s) { return s + ' cm'; }, level: function () { return saved('sormiskeitti', 'level'); } },
    // Best routine total; level: 'taso'.
    voimistelu: { order: 'high', score: function (s) { return fixed(s, 3); }, level: function () { return saved('voimistelu', 'taso'); } },
    // The score is the level already.
    puhelinkoppi: { order: 'high', score: function (s) { return 'taso ' + s; } },
    // Fastest time, one list per course; level: courses passed ('taso' is the first unpassed one).
    hiihto: {
      order: 'low', score: minutes, boards: true,
      level: function () { return saved('hiihto', 'taso') - 1; },
      levelText: function (n) { return n + (n === 1 ? ' rata' : ' rataa') + ' läpi'; },
    },
    // Most points in one game; level: the highest level reached (saved as 'taso').
    piano: { order: 'high', score: function (s) { return s + ' p'; }, level: function () { return saved('piano', 'taso'); } },
    // Fastest time in seconds, one list per race (100 m hurdles is 'main'); level: 'taso', the level the player is on.
    aitajuoksu: { order: 'low', score: function (s) { return fixed(s, 2) + ' s'; }, level: function () { return saved('aitajuoksu', 'taso'); } },
    // Fastest wife-carrying run in seconds, drops' penalties included; level: 'taso', the level the player is on.
    eukonkanto: { order: 'low', score: function (s) { return fixed(s, 2) + ' s'; }, level: function () { return saved('eukonkanto', 'taso'); } },
    // Fastest run through the obstacle course in seconds; level: 'taso', the level the player is on.
    kaaosrata: { order: 'low', lists: [['main10', 'Puomipuisto'], ['hihna10', 'Hihnatehdas'], ['laatat10', 'Laattalaakso'], ['finaali10', 'Kaaosfinaali'], ['main', 'Puomipuisto v1–9'], ['hihna8', 'Hihnatehdas v8–9'], ['laatat8', 'Laattalaakso v8–9'], ['finaali8', 'Kaaosfinaali v8–9'], ['hihna7', 'Hihnatehdas v7'], ['laatat7', 'Laattalaakso v7'], ['finaali7', 'Kaaosfinaali v7'], ['hihna', 'Hihnatehdas v6'], ['laatat', 'Laattalaakso v6'], ['finaali', 'Kaaosfinaali v6']], score: function (s) { return fixed(s, 2) + ' s'; }, level: function () { return saved('kaaosrata', 'taso'); } },
    // Most points in one go at a level; level: 'taso', the level the player is on.
    trampoliini: { order: 'high', score: function (s) { return s + ' p'; }, level: function () { return saved('trampoliini', 'taso'); } },
    // Most points in one go at a level; level: 'taso', the level the player is on.
    orava: { order: 'high', score: function (s) { return s + ' p'; }, level: function () { return saved('orava', 'taso'); } },
    // Most points in one minute's run; no levels.
    skuutti: { order: 'high', score: function (s) { return s + ' p'; } },
    // Lights answered in one round; no levels.
    'nelja-varia': { order: 'high', score: function (s) { return s + ' p'; } },
    // Longest launch in metres; no levels.
    pomppulento: { order: 'high', score: function (s) { return s + ' m'; } },
    mayrapappa: { order: 'high', score: function (s) { return fixed(s, 1) + ' kg'; } },
    torni: { order: 'high', score: function (s) { return s + ' m'; } },
    // Most points in one flight; no levels.
    yliaani: { order: 'high', score: function (s) { return s + ' p'; } },
    // Fastest Klondike win, separate lists for drawing one or three cards.
    pasianssi: { order: 'low', score: clock, lists: [['veto1', '1 kortti'], ['veto3', '3 korttia']] },
    // Most points in 10 rounds; no level. Named lists, the shelf's first: the harder throw (v7, #400)
    // on 'mokki2' and 'kisa2'; the easy throw's scores (v1-v6) stay on 'mokki' and 'main'.
    tikka: { order: 'high', score: function (s) { return s + ' p'; }, lists: [['mokki2', 'Mökkitikka'], ['kisa2', 'Pistekisa'], ['mokki', 'Vanha Mökkitikka'], ['main', 'Vanha Pistekisa']] },
    // Longest javelin throw in metres; level: 'taso', the level the player is on.
    keihas: { order: 'high', score: function (s) { return fixed(s, 2) + ' m'; }, level: function () { return saved('keihas', 'taso'); } },
    // Longest boot throw in metres; level: 'taso', the level the player is on.
    saappaanheitto: { order: 'high', score: function (s) { return fixed(s, 2) + ' m'; }, level: function () { return saved('saappaanheitto', 'taso'); } },
    // The judges' points of a diving meet's five dives summed; level: 'taso', the level the player is on.
    uimahyppy: { order: 'high', score: function (s) { return fixed(s, 2) + ' p'; }, level: function () { return saved('uimahyppy', 'taso'); } },
    // Longest legal long jump in metres; level: 'taso', the level the player is on.
    pituushyppy: { order: 'high', score: function (s) { return fixed(s, 2) + ' m'; }, level: function () { return saved('pituushyppy', 'taso'); } },
    // Most points in a ski-jumping meet; level: 'taso', the level the player is on. Named lists, the
    // shelf's first: Mäkiviikko (v9, two hills, #387) on 'viikko2', the four-hill week (v2–v8, #283) on
    // 'viikko', one meet of two jumps (v1) on 'main'.
    makihyppy: { order: 'high', score: function (s) { return fixed(s, 1) + ' p'; }, level: function () { return saved('makihyppy', 'taso'); },
      lists: [['viikko2', 'Mäkiviikko'], ['viikko', 'Mäkiviikko, 4 mäkeä'], ['main', 'Yksi kisa']] },
    // Longest hammer throw in metres; level: 'taso', the level the player is on.
    moukari: { order: 'high', score: function (s) { return fixed(s, 2) + ' m'; }, level: function () { return saved('moukari', 'taso'); } },
    // Longest shot put in metres; level: 'taso', the level the player is on.
    kuula: { order: 'high', score: function (s) { return fixed(s, 2) + ' m'; }, level: function () { return saved('kuula', 'taso'); } },
    // Highest bar cleared in metres; level: 'taso', the level the player is on.
    seivashyppy: { order: 'high', score: function (s) { return fixed(s, 2) + ' m'; }, level: function () { return saved('seivashyppy', 'taso'); } },
    // Highest bar cleared in a meet, metres; level: 'taso', the level the player is on.
    korkeushyppy: { order: 'high', score: function (s) { return fixed(s, 2) + ' m'; }, level: function () { return saved('korkeushyppy', 'taso'); } },
    // Most points on one leg of the night drive, one list per leg ('osa-N'); level: legs driven
    // to the end ('ajettu'; 'taso', the furthest leg open, stops at the last one).
    yoajo: {
      order: 'high', score: function (s) { return s + ' p'; }, boards: true, boardPrefix: 'osa-', boardLast: 11,
      level: function () { return saved('yoajo', 'ajettu'); },
      levelText: function (n) { return n + (n === 1 ? ' osuus' : ' osuutta') + ' ajettu'; },
    },
    // v6+: fastest time on 'taso-N', as in v1-v4. v5's 'elamys-N' thrill points stay accepted
    // from a cached v5 page and keep their high-is-better order.
    vuoristorata: {
      order: 'low', score: minutes, boards: true,
      level: function () { return saved('vuoristorata', 'taso') - 1; },
      levelText: function (n) { return n + (n === 1 ? ' rata' : ' rataa') + ' ajettu'; },
    },
    // Biggest catch in a five-minute contest, grams; level: 'taso', the level the player is on.
    pilkki: { order: 'high', score: function (s) { return fixed(s / 1000, 2) + ' kg'; }, level: function () { return saved('pilkki', 'taso'); } },
    // Sum of the best score from each cleared level; level: the first unopened level.
    marjakori: { order: 'high', score: function (s) { return s + ' p'; }, level: function () { return saved('marjakori', 'taso'); } },
    // Most points in one 40-second solo round of whacking moles (#897).
    myyrajahti: { order: 'high', score: function (s) { return s + ' p'; } },
    // Most points in one run down a hill, one list per hill ('maki-N'); level: hills open ('auki').
    // The game saves 'auki' only once a second hill opens, so a new player has 1 open.
    pulkkamaki: {
      order: 'high', score: function (s) { return s + ' p'; }, boards: true, boardPrefix: 'maki-', boardLast: 7,
      level: function () { return Math.max(1, saved('pulkkamaki', 'auki')); },
      levelText: function (n) { return n + (n === 1 ? ' mäki' : ' mäkeä') + ' auki'; },
    },
    // Most euros earned in one shift, one list per shift ('vuoro-N'); level: shifts open ('taso').
    taksikuski: {
      order: 'high', score: function (s) { return fixed(s, 2) + ' €'; }, boards: true, boardPrefix: 'vuoro-', boardLast: 6,
      level: function () { return Math.max(1, saved('taksikuski', 'taso')); },
      levelText: function (n) { return n + (n === 1 ? ' vuoro' : ' vuoroa') + ' auki'; },
    },
    // Matches won alone against the computer, all told (#478); level: floes open ('auki').
    jaalautta: {
      order: 'high', score: function (s) { return s + (s === 1 ? ' voitto' : ' voittoa'); },
      level: function () { return Math.max(1, saved('jaalautta', 'auki')); },
      levelText: function (n) { return n + (n === 1 ? ' lautta' : ' lauttaa') + ' auki'; },
    },
    // Most points in one erä alone, one list per board ('kentta-N', #482); level: boards open ('auki').
    // The game saves 'auki' only once a second board opens, so a new player has 1 open.
    pomppukeppi: {
      order: 'high', score: function (s) { return s + ' p'; }, boards: true, boardPrefix: 'kentta-', boardLast: 3,
      level: function () { return Math.max(1, saved('pomppukeppi', 'auki')); },
      levelText: function (n) { return n + (n === 1 ? ' kenttä' : ' kenttää') + ' auki'; },
    },
    // Points for one dog walk alone, one list per walk ('taso-N', #886); level: walks open ('auki').
    koiralenkki: {
      order: 'high', score: function (s) { return s + ' p'; }, boards: true, boardPrefix: 'taso-', boardLast: 4,
      level: function () { return Math.max(1, saved('koiralenkki', 'auki')); },
      levelText: function (n) { return n + (n === 1 ? ' lenkki' : ' lenkkiä') + ' auki'; },
    },
    // Longest time on one's feet alone, tenths of a second, one list per room ('huone-N', #488);
    // level: rooms open ('auki'), saved only once a second room opens.
    'lattia-on-laavaa': {
      order: 'high', score: function (s) { return fixed(s / 10, 1) + ' s'; }, boards: true, boardPrefix: 'huone-', boardLast: 4,
      level: function () { return Math.max(1, saved('lattia-on-laavaa', 'auki')); },
      levelText: function (n) { return n + (n === 1 ? ' huone' : ' huonetta') + ' auki'; },
    },
    // Points for one landing, one list per route ('reitti-N', #533); level: routes open ('auki').
    lentokone: {
      order: 'high', score: function (s) { return s + ' p'; }, boards: true, boardPrefix: 'reitti-', boardLast: 5,
      level: function () { return Math.max(1, saved('lentokone', 'auki')); },
      levelText: function (n) { return n + (n === 1 ? ' reitti' : ' reittiä') + ' auki'; },
    },
    // Fastest time in seconds, 5 s added for each sausage missed, one list per course ('rata-N', #756);
    // level: courses finished ('taso').
    crossi: {
      order: 'low', score: function (s) { return fixed(s, 2) + ' s'; }, boards: true, boardPrefix: 'rata-', boardLast: 12,
      level: function () { return saved('crossi', 'taso'); },
      levelText: function (n) { return n + (n === 1 ? ' rata' : ' rataa') + ' ajettu'; },
    },
    // Fastest whole rally, and fastest time per special stage ('ek-N', #784), in seconds.
    ralli: { order: 'low', score: minutes, lists: [['ralli', 'Koko ralli'], ['ek-1', 'Hirvilampi'], ['ek-2', 'Korpivaara'], ['ek-3', 'Kaamosjärvi']] },
    // Points for one run (#605): money earned, plus a bonus for the days left if the rock broke up.
    mohkale: { order: 'high', score: function (s) { return s + ' p'; } },
  };
  if (GAMES[GAME]) ORDER = GAMES[GAME].order;
  function orderFor(game, b) {
    if (game === 'vuoristorata') return /^elamys-/.test(b) ? 'high' : 'low';
    return (GAMES[game] && GAMES[game].order) || 'high';
  }
  function scoreText(game, s) { return GAMES[game] ? GAMES[game].score(s) : String(s); }
  function levelText(game, n) { var c = GAMES[game]; return c && c.levelText ? c.levelText(n) : 'taso ' + n; }
  function levelOf(game) { var c = GAMES[game], n = c && c.level ? c.level() : 0; return n >= 1 ? n : null; }

  function playerId() {
    var id = load(K + 'id', '');
    if (!/^[a-f0-9]{32}$/.test(id)) {
      var b = new Uint8Array(16);
      crypto.getRandomValues(b);
      id = Array.prototype.map.call(b, function (n) { return (n < 16 ? '0' : '') + n.toString(16); }).join('');
      save(K + 'id', id);
    }
    return id;
  }

  var board = 'main', boardLabel = '', fmt = function (s) { return scoreText(GAME, s); };
  var better = function (a, b) { return ORDER === 'low' ? a < b : a > b; };

  // ---- Sending: one best score per list waits in the queue until the server has it ----
  var sending = false;
  function post(path, body) {
    return fetch(API + path, {
      keepalive: true, // still sent when the player leaves the game right after the round
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { b.httpStatus = r.status; return b; }); });
  }

  // Make sure the server knows this phone's current name. Resolves true when it does.
  function register() {
    var name = load(K + 'nimi', '');
    if (!name) return Promise.resolve(false);
    if (load(K + 'lahetetty', '') === name) return Promise.resolve(true);
    return post('players', { id: playerId(), name: name }).then(function (b) {
      if (b.httpStatus === 200) { save(K + 'lahetetty', name); save(K + 'tila', b.status); return true; }
      if (b.httpStatus === 409) save(K + 'tila', 'taken');
      if (b.httpStatus === 429) save(K + 'tila', 'busy'); // spam limit: tried again later
      return false;
    });
  }

  // The server's word on this phone's nickname, asked while it was `name`. Another name there means
  // the admin joined this phone to another player (#757): the phone takes that nickname, unless it
  // changed its own while the answer was on its way. True when something changed.
  function takeName(p, name) {
    if (!p || !p.name || load(K + 'nimi', '') !== name || load(K + 'lahetetty', '') !== name) return false;
    if (p.name === name && p.status === load(K + 'tila', '')) return false;
    save(K + 'nimi', p.name); save(K + 'lahetetty', p.name); save(K + 'tila', p.status);
    return true;
  }

  var again = false; // a flush was asked for while one was running: run once more after it
  function flush() {
    if (sending) { again = true; return Promise.resolve(); }
    if (!load(K + 'nimi', '')) return Promise.resolve();
    sending = true; again = false;
    return register().then(function (ok) {
      if (!ok) return;
      var queue = load(QUEUE, {});
      var keys = Object.keys(queue);
      return keys.reduce(function (p, key) {
        return p.then(function (go) {
          if (!go) return false;
          var q = queue[key], lvl = levelOf(q.game) || 0, had = load(SENT, {})[key];
          var qBetter = orderFor(q.game, q.board) === 'low' ? function (a, b) { return a < b; } : function (a, b) { return a > b; };
          if (had && !qBetter(q.score, had.score) && lvl <= (had.level || 0)) {
            // Nothing new for the server: neither a better score nor a higher level than it has.
            var left = load(QUEUE, {});
            if (left[key] && left[key].score === q.score) { delete left[key]; save(QUEUE, left); }
            return true;
          }
          // The level as the game's save has it now (it only ever rises); exactly this one is
          // recorded as the server's once it answers, whatever the game saves meanwhile.
          var sentLevel = lvl || null;
          return post('scores', { player: playerId(), game: q.game, board: q.board, version: q.version, score: q.score, level: sentLevel })
            .then(function (b) {
              if (b.httpStatus === 404) { save(K + 'lahetetty', ''); return false; } // server forgot us: register again
              // Kept for later unless the server took it. Only a 400 (a score it can never take)
              // is dropped, so one bad item cannot block the queue for good.
              if (b.httpStatus !== 400 && (b.httpStatus < 200 || b.httpStatus > 299)) return false;
              // Done with the item, unless a better score or a higher level came in while it was
              // on its way: then it stays, and goes again.
              var now = load(QUEUE, {});
              if (now[key] && now[key].score === q.score && (b.httpStatus === 400 || (levelOf(q.game) || 0) <= (sentLevel || 0))) {
                delete now[key]; save(QUEUE, now);
              }
              if (b.httpStatus !== 400) {
                var sent = load(SENT, {}), was = sent[key];
                var keep = was && !qBetter(q.score, was.score);
                sent[key] = { score: keep ? was.score : q.score, level: Math.max(sentLevel || 0, (was && was.level) || 0) };
                save(SENT, sent);
              }
              return true;
            });
        });
      }, Promise.resolve(true));
    }).catch(function () {}).then(function () {
      sending = false;
      if (again) return flush();
    });
  }

  function submit(score, deferPrompt) {
    // A phone watching a round (rooms.js, #869) has the followed player's result, not its own.
    if (window.AiPelitRooms && window.AiPelitRooms.watching) return;
    if (!GAME || typeof score !== 'number' || !isFinite(score)) return;
    var queue = load(QUEUE, {}), key = GAME + '|' + board, old = queue[key];
    // Whether the round brings anything new (a better score, or a higher level) is decided when it
    // is sent, not here: a game may save its new level only after this call (Sormiskeitti v5 does).
    if (!old || better(score, old.score)) {
      queue[key] = { game: GAME, board: board, version: VERSION, score: score };
      save(QUEUE, queue);
    }
    if (!load(K + 'nimi', '') && !load(K + 'kysytty', false)) {
      // The first score on this phone asks for a nickname, once.
      if (deferPrompt) return true;
      save(K + 'kysytty', true);
      open();
      return true;
    }
    flush();
    return false;
  }

  // ---- The list ----
  var panel = null;
  // One row: place, name, score, the level reached and the version it came from.
  function rowEl(game, r, mine, format) {
    var d = el('div', 'display:flex;gap:8px;padding:5px 8px;border-radius:8px;' + (mine ? 'background:#3a4570;font-weight:700' : ''));
    d.className = 'tulos';
    d.appendChild(el('span', 'width:2.2em;text-align:right;color:#b8c2e0', r.rank ? r.rank + '.' : '–'));
    d.appendChild(el('span', 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap', r.name));
    d.appendChild(el('span', 'font-variant-numeric:tabular-nums', (format || function (s) { return scoreText(game, s); })(r.score)));
    // Always there, empty without a level, so the scores line up.
    d.appendChild(el('span', 'min-width:3.6em;color:#b8c2e0;font-size:12px;align-self:center;white-space:nowrap', r.level ? levelText(game, r.level) : ''));
    d.appendChild(el('span', 'width:2.4em;color:#8f9ac0;font-size:12px;align-self:center', 'v' + r.version));
    return d;
  }
  function el(tag, css, text) {
    var e = document.createElement(tag);
    if (css) e.style.cssText = css;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  // Like back.js: the game never sees a touch or a key meant for the list.
  function shield(e) {
    ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchend', 'touchmove', 'mousedown', 'mouseup', 'click', 'keydown', 'keyup']
      .forEach(function (type) { e.addEventListener(type, function (ev) { ev.stopPropagation(); }, { passive: true }); });
  }
  var BTN = 'border:0;border-radius:10px;padding:10px 14px;font:600 15px system-ui,sans-serif;touch-action:manipulation;';

  function close() { if (panel) { panel.remove(); panel = null; } }

  function open() {
    close();
    panel = el('div', 'position:fixed;inset:0;z-index:2147483646;background:rgba(10,14,30,.82);display:flex;align-items:center;justify-content:center;padding:calc(env(safe-area-inset-top,0px) + 12px) 12px calc(env(safe-area-inset-bottom,0px) + 12px);font:15px/1.35 system-ui,sans-serif;color:#fff;touch-action:manipulation');
    panel.id = 'ai-pelit-tulokset';
    shield(panel);
    var box = el('div', 'background:#1c2340;border-radius:16px;padding:16px;width:100%;max-width:340px;max-height:100%;overflow:auto;box-shadow:0 8px 30px rgba(0,0,0,.5)');
    panel.appendChild(box);
    box.appendChild(el('div', 'font-weight:800;font-size:19px', '🏆 Tulokset' + (boardLabel ? ' · ' + boardLabel : '')));
    var nameRow = el('div', 'margin:10px 0;color:#cfd6ee');
    var listBox = el('div', 'margin:8px 0');
    var note = el('div', 'color:#b8c2e0;font-size:13px;min-height:1em');
    box.appendChild(nameRow); box.appendChild(listBox); box.appendChild(note);
    var closeBtn = el('button', BTN + 'background:#3a4570;color:#fff;width:100%;margin-top:12px', 'Sulje');
    closeBtn.onclick = close;
    box.appendChild(closeBtn);
    document.body.appendChild(panel);

    function showName(editing) {
      nameRow.textContent = '';
      var name = load(K + 'nimi', ''), status = load(K + 'tila', '');
      if (editing || !name) {
        nameRow.appendChild(el('div', 'margin-bottom:6px', name ? 'Uusi nimimerkki:' : 'Mikä on nimimerkkisi? Se näkyy kaikkien pelien tuloslistoilla, kun ylläpitäjä on hyväksynyt sen.'));
        var row = el('div', 'display:flex;gap:8px');
        var input = el('input', 'flex:1;min-width:0;border:0;border-radius:10px;padding:10px;font:16px system-ui,sans-serif');
        input.maxLength = 16; input.value = name; input.placeholder = 'Nimimerkki'; input.id = 'ai-pelit-nimi';
        var ok = el('button', BTN + 'background:#ffd45c;color:#222', 'Tallenna');
        ok.onclick = function () {
          var v = input.value.replace(/\s+/g, ' ').trim();
          if (!v) return;
          save(K + 'nimi', v); save(K + 'tila', 'pending');
          showName(false);
          flush().then(afterSend);
        };
        row.appendChild(input); row.appendChild(ok);
        nameRow.appendChild(row);
        setTimeout(function () { try { input.focus(); } catch (e) {} }, 50);
        return;
      }
      var text = { pending: ' (odottaa hyväksyntää)', rejected: ' — nimeä ei hyväksytty, valitse toinen', taken: ' — nimi on jo käytössä, valitse toinen', busy: ' — ei voitu vielä tallentaa, yritetään myöhemmin' }[status] || '';
      nameRow.appendChild(el('span', '', 'Nimimerkki: '));
      nameRow.appendChild(el('b', 'color:#fff', name));
      nameRow.appendChild(el('span', status === 'pending' || status === 'busy' ? '' : 'color:#ff9a8a', text));
      var change = el('button', BTN + 'background:transparent;color:#ffd45c;padding:4px 8px', 'Vaihda');
      change.onclick = function () { showName(true); };
      nameRow.appendChild(change);
    }

    function row(r, mine) { return rowEl(GAME, r, mine, fmt); }

    function refresh() {
      if (!panel) return;
      var url = API + 'scores?game=' + encodeURIComponent(GAME) + '&board=' + encodeURIComponent(board) + '&player=' + playerId();
      note.textContent = 'Haetaan…';
      fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (b) {
        if (!panel) return;
        listBox.textContent = '';
        b.rows.forEach(function (r) { listBox.appendChild(row(r, r.me)); });
        var inTop = b.rows.some(function (r) { return r.me; });
        if (b.mine && !inTop) {
          if (b.rows.length) listBox.appendChild(el('div', 'text-align:center;color:#8f9ac0', '⋯'));
          listBox.appendChild(row({ rank: b.mine.rank, name: b.mine.name, score: b.mine.score, level: b.mine.level, version: b.mine.version }, true));
        }
        if (!b.rows.length && !b.mine) listBox.appendChild(el('div', 'color:#b8c2e0', 'Listalla ei ole vielä ketään.'));
        var waiting = Object.keys(load(QUEUE, {})).length;
        note.textContent = b.mine && b.mine.status === 'pending' ? 'Tuloksesi näkyy muille, kun nimimerkki on hyväksytty.'
          : waiting && load(K + 'nimi', '') ? 'Tuloksia odottaa lähetystä.' : '';
      }).catch(function () {
        if (!panel) return;
        listBox.textContent = '';
        note.textContent = 'Ei verkkoyhteyttä. Tuloksesi lähtevät, kun peli on taas auki verkossa.';
      });
    }

    // Sending may have changed the name's state (taken, busy): show it, unless it is being edited.
    function afterSend() {
      if (panel && !nameRow.querySelector('input')) showName(false);
      refresh();
    }

    // The admin may have approved or rejected the name since last time.
    function checkName() {
      var name = load(K + 'nimi', '');
      if (!name || load(K + 'lahetetty', '') !== name) return;
      fetch(API + 'players/' + playerId()).then(function (r) { return r.ok ? r.json() : null; }).then(function (p) {
        if (takeName(p, name) && panel && !nameRow.querySelector('input')) showName(false);
      }).catch(function () {});
    }

    showName(false);
    flush().then(function () { afterSend(); checkName(); });
  }

  // ---- The chip ----
  var chip = el('button', [
    'position:fixed', 'z-index:2147483645',
    vertical + ':calc(env(safe-area-inset-' + vertical + ', 0px) + 6px)',
    horizontal + ':calc(env(safe-area-inset-' + horizontal + ', 0px) + 6px)',
    'padding:6px 10px', 'border:0', 'border-radius:999px', 'background:rgba(0,0,0,.45)', 'color:#fff',
    'font:600 13px/1 system-ui,sans-serif', 'touch-action:manipulation',
  ].join(';'), '🏆 Tulokset');
  chip.id = 'ai-pelit-tulokset-nappi';
  chip.setAttribute('aria-label', 'Tuloslista');
  shield(chip);
  chip.onclick = function () { open(); };
  function add() { document.body.appendChild(chip); }
  if (!SHELF) { if (document.body) add(); else document.addEventListener('DOMContentLoaded', add); }

  addEventListener('online', function () { flush(); });
  flush();

  window.AiPelitScores = {
    submit: submit,
    open: function () { open(); },
    // The nickname question a submit(score, true) put off: it counts as asked only now that it shows.
    prompt: function () { save(K + 'kysytty', true); open(); },
    board: function (id, label) { board = id; boardLabel = label || ''; ORDER = orderFor(GAME, board); better = function (a, b) { return ORDER === 'low' ? a < b : a > b; }; },
    format: function (f) { fmt = f; },
    // For the shelf: which games keep lists, and their lists.
    games: GAMES,
    list: function (game, b) {
      return fetch(API + 'scores?game=' + encodeURIComponent(game) + '&board=' + encodeURIComponent(b || 'main') + '&player=' + playerId())
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
    },
    top: function () {
      return fetch(API + 'scores/top').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
    },
    row: function (game, r, mine) { return rowEl(game, r, mine); },
    scoreText: scoreText,
    // For the shelf's feedback box (#184): this phone's id, and its nickname with the admin's
    // word on it ('' when it has none; 'pending', 'approved', 'rejected', 'taken' or 'busy').
    id: playerId,
    me: function () {
      var name = load(K + 'nimi', '');
      if (!name) return Promise.resolve({ name: '', status: '' });
      var mine = function () { return { name: load(K + 'nimi', ''), status: load(K + 'tila', 'pending') }; };
      return flush().then(function () {
        if (load(K + 'lahetetty', '') !== name) return mine();
        return fetch(API + 'players/' + playerId()).then(function (r) { return r.ok ? r.json() : null; }).then(function (p) {
          takeName(p, name);
          return mine();
        });
      }).catch(mine);
    },
    // Choose or change the nickname, as the list's name field does.
    setName: function (name) {
      var v = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 16);
      if (!v) return Promise.resolve();
      save(K + 'nimi', v); save(K + 'tila', 'pending');
      return flush();
    },
  };
})();
