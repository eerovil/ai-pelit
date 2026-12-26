// Playing with friends: a live room for 2-8 phones (#34), shared by every game that has one. A
// version opts in with
//
//   <script src="../../../rooms.js" data-game="<slug>" data-min="2" data-max="5"></script>
//
// placed before the game's own script, and a button that calls AiPelitRooms.open(). This file
// draws "Liity kaverin peliin" (#1024: the friends playing now, or a typed code), and the room
// screen (who is in, the host's "Julkinen" switch, "Aloita kierros"),
// keeps the connection, comes back to the room after a reload, and pauses the round while a phone
// in it is away. The game keeps the game: the phone that made the room (the host) runs the round
// and sends it to the others with send(); the others' messages go to the host. See "Live rooms"
// in AGENTS.md for the whole API.
//
// The room itself is a relay on this site's /api/rooms/<CODE> (rooms/worker.js). This file's own
// messages have a `t` starting with "_"; the room's are you, peers, hello and bye. A game uses any
// other `t`. Later versions load this same file, so it must stay compatible with every version
// that uses it. With no connection the game still plays alone.
//
// A game played in turns (the athletics meets, #297) calls turns(id => …) to say which phones the
// round needs right now. The round then waits only for an away phone whose turn it is, a phone
// that leaves the room keeps its player (the computer never takes it), the host's button skips
// the turn ('skip'), and the phone remembers the round so its room screen offers
// "Palaa kierrokseen".
//
// Voice (#322): in a room, every phone has a 🎤 chip; while it is held, the others in the room hear
// that phone. The sound goes straight between the phones (WebRTC), each phone connected to each
// other one; the room only passes on the calls' setup (`_rtc` messages, to one phone each), and
// Cloudflare's TURN relay (GET /api/voice/ice) passes the sound on when two phones cannot reach
// each other directly. Each phone may switch voice off on the room screen, and mute a player.
// A version may move the chip with data-voice-corner="left|top-left|top-right|bottom-left|
// bottom-right" (default: the right edge, a little above the middle) or leave voice out with
// data-voice="off". Without a microphone, permission or connection the game plays the same.
//
// Nobody makes a room by hand (#1024): a game started alone is the one friends join. During it the
// chip's "Kaverit" (friends()) shows its code and the switch that makes it public. The game's own
// friends button gets the text "Liity kaverin peliin", grey while no friend plays (paintDoors()).
//
// Friends (#324): a phone with a nickname joins with its friend id (`fid`, a hash of its secret
// player id), and the room passes it on in `peers`. With public/kaverit.js on the page (back.js
// loads it), the room screen shows "➕ Kaveriksi" beside each other player who has one, the
// requests sent to this phone ("Hyväksy" / "Ei").
//
// Watching (#869): a phone can always join, up to 8 of them. One that is not in the running round
// watches it until the next: the real game runs on it as one guest of the round sees it. The host
// sends it the round as it would to that guest coming back, and then a copy of what it sends to
// that guest. Such a phone (`watching`) sends the game's host nothing, takes no touches, and saves
// no results; its page loads anew when the watching ends, so nothing is left in the game's memory.
// With more phones than seats (data-max), those who have played the most rounds in a row sit out.
//
// Who runs the round (#875): the host is not the room's maker for good. The room moves the crown
// when the host leaves, stays away too long, or is clearly slower than another phone; it says so
// in `peers`, and this file makes this phone the host or an ordinary player. Between rounds a game
// notices nothing but `isHost`. During a round the round ends and a new one starts by itself,
// unless the game gave carry({take, give}) and goes on with the same round. Each phone tells the
// room what running the round on it would cost (`_fit`). "The crown" in docs/agents/rooms.md.
//
// The room page (#388): a phone in a room plays on /huone/ (public/huone/index.html), which stays
// loaded while the game changes. This same file runs there with data-shell: it keeps the room's
// WebSocket and the voice calls, and the game plays in a frame below the page's bar. Inside that
// frame this file finds the page around it (AiPelitRoomShell) and talks to the room through it, so
// a game switch reloads only the frame and the calls stay up. A game page on its own moves onto the
// room page as it makes or joins a room. The room screen, the round and the game API are the same
// in all three.
(function () {
  'use strict';
  var script = document.currentScript;
  var GAME = script.getAttribute('data-game') || '';
  var MIN = Math.max(2, +script.getAttribute('data-min') || 2);
  var MAX = Math.min(8, Math.max(MIN, +script.getAttribute('data-max') || 5));
  var vm = location.pathname.match(/\/v(\d+)\//);
  var VERSION = vm ? +vm[1] : 1;
  var API = new URL('api/rooms/', script.src);
  // The room page (#388). SHELL_MODE: this is it. SHELL: this game is in its frame. PAGE: this game
  // is a page of its own, and goes to the room page to be in a room. A frame of another page
  // (Ottelu's events) stays as it was. Tests of a game's own room play set __aiPelitHuoneSivu to
  // false and keep the room in the game's page, which plays the room the same way.
  var SHELL_MODE = script.hasAttribute('data-shell');
  var SHELL = null;
  if (!SHELL_MODE) try { if (window.parent !== window && window.parent.AiPelitRoomShell) SHELL = window.parent.AiPelitRoomShell; } catch (e) {}
  var PAGE = !SHELL_MODE && !SHELL && window.top === window.self && window.__aiPelitHuoneSivu !== false && /^https?:$/.test(location.protocol);
  var ROOM_PAGE = new URL('huone/', script.src);
  var PALUU = 'ai-pelit:_huone:paluu'; // sessionStorage: back into a turns() round, carried to the room page
  var VIRHE = 'ai-pelit:_huone:virhe'; // sessionStorage: why the room page let this phone go
  var YLOS = 'ai-pelit:_huone:ylos'; // sessionStorage: the shelf's game page is below the room page

  var LETTERS = 'ABCDEFGHJKLMNPRSTUVY'; // easy to read aloud: no I, O, Q, W, X, Z
  var NICKS = ['Siili', 'Orava', 'Kettu', 'Jänis', 'Pöllö', 'Ilves', 'Hirvi', 'Majava'];
  var COLORS = ['#e2574c', '#3f8ad8', '#3fa65a', '#e0a526', '#9a5cc6', '#e07ab0', '#2bb3b1', '#8a6a4a'];
  var NAME = 'ai-pelit:_pelaaja:nimi'; // the phone's one nickname, shared with scores.js
  var PICKED = 'ai-pelit:_huone:nimi'; // an animal name picked for a phone with no nickname
  var KEY = 'ai-pelit:_huone:avain'; // this phone's secret key, never shown to the others
  var HERE = 'ai-pelit:_huone:nyt'; // sessionStorage: the room this tab is in, to rejoin after a reload
  var ISANTA = 'ai-pelit:_isanta'; // sessionStorage: the host's room for a minute while it switches games (#354)
  var COUNTED = 'ai-pelit:_huone:kierros'; // sessionStorage: rounds whose result this tab saved
  var AWAY = 'ai-pelit:_huone:kesken'; // a turns() game's round this phone is in, to come back to
  var AWAY_MS = 6 * 3600e3; // forgotten after this long

  function load(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function sload(k, d) { try { var v = sessionStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function ssave(k, v) { try { if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function hex(n) { return Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(n)), function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join(''); }
  function cleanName(s) { return String(s || '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16); }

  var myKey = load(KEY, '') || (function () { var k = hex(16); save(KEY, k); return k; })();

  // ---- Friends (#324) ----
  // This phone's friend id: the first 32 hex digits of SHA-256 of its player id (the high-score
  // lists' own, made here as scores.js makes it). Only a phone with a nickname tells it.
  var PLAYER = 'ai-pelit:_pelaaja:id';
  // The hash takes a moment: connect() waits for it (fidWait), so even the first join (a room
  // link, or a name typed on the room screen just now) carries it.
  var myFid = '', fidFor = '', fidWait = null;
  function findFid() {
    if (!cleanName(load(NAME, '')) || !window.crypto || !crypto.subtle) return;
    var id = load(PLAYER, '');
    if (!/^[a-f0-9]{32}$/.test(id)) { id = hex(16); save(PLAYER, id); }
    if (fidFor === id) return;
    fidFor = id;
    // The server's own word (kaverit.js keeps it): a phone the admin joined to another player goes
    // by that player's friend id (#757).
    var told = load('ai-pelit:_pelaaja:pid', null);
    if (told && told.id === id && /^[a-f0-9]{32}$/.test(told.pid)) { myFid = told.pid; return; }
    var wait = fidWait = crypto.subtle.digest('SHA-256', new TextEncoder().encode(id)).then(function (h) {
      myFid = Array.prototype.map.call(new Uint8Array(h).slice(0, 16), function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join('');
    }).catch(function () { fidFor = ''; }).then(function () { if (fidWait === wait) fidWait = null; });
  }
  findFid();
  function friendsLib() { return window.AiPelitKaverit || null; }
  // A name picked here is kept, so it stays the same after a reload or a join by link. It is not the
  // nickname, so the high-score list still asks for a real one.
  function myName() {
    return cleanName(load(NAME, '')) || load(PICKED, '') || (function () {
      var n = NICKS[Math.floor(Math.random() * NICKS.length)]; save(PICKED, n); return n;
    })();
  }

  // ---- What the game sees ----
  var handlers = {};
  function fire(type) {
    var args = Array.prototype.slice.call(arguments, 1), ok = true;
    (handlers[type] || []).slice().forEach(function (fn) { try { fn.apply(null, args); } catch (e) { ok = false; setTimeout(function () { throw e; }); } });
    return ok;
  }

  var net = {
    on: false, host: false, code: '', ws: null, connected: false, joined: false, tries: 0, timer: 0,
    me: '', hostId: '', members: [], online: {}, pub: false, wait: false, listening: false, error: '', result: '', resultClass: '', note: '',
    // The round as this phone knows it: {id, players: [{id, name}], over}. Kept after it ends, so
    // a phone that was away gets it back.
    round: null, released: {}, owed: {}, pz: [], played: false, sent: 0, got: {},
  };
  function put(m) { if (net.ws && net.ws.readyState === 1) net.ws.send(JSON.stringify(m)); }
  function sendRaw(m) {
    if (watchAs && !/^(hello|bye|_rtc|_fit|_quiet)$/.test(m.t)) return;
    put(m);
    if (!net.host || !m.to || m.t.charAt(0) === '_') return;
    if (m.to === askedFor) answered = true;
    if (!m._d) copyToWatchers(m, m.to);
  }
  function hostOn() { return !!net.online[net.hostId]; }
  function hostName() { var h = net.members.filter(function (m) { return m.id === net.hostId; })[0]; return h ? h.name : 'huoneen tekijä'; }
  function inRound(id) { return !!(net.round && net.round.players.some(function (p) { return p.id === id; })); }
  function racing() { return !!(net.round && !net.round.over); }

  // ---- Watching a round (#869) ----
  var MOST = 8; // phones in a room (rooms/worker.js)
  // On the host: who watches, id -> the guest whose view it gets ('' while there is none to follow),
  // and the phones whose page can watch (an older cached one gets the waiting text as before).
  var watchers = {}, canWatch = {}, askedFor = '', answered = false;
  function isMember(id) { return net.members.some(function (m) { return m.id === id; }); }
  function followable(id) { return id !== net.me && inRound(id) && !net.released[id] && isMember(id); }
  function copyToWatchers(m, guest) {
    Object.keys(watchers).forEach(function (w) { if (watchers[w] === guest) put(Object.assign({}, m, { to: w })); });
  }
  function letWatch(id) {
    var guests = net.round.players.map(function (p) { return p.id; }).filter(function (g) { return net.online[g] && followable(g); });
    var as = guests.indexOf(watchers[id]) >= 0 ? watchers[id] : guests[0] || '';
    if (net.owed[id]) as = ''; // an earlier round's result comes first: onGot() goes on from there
    watchers[id] = as;
    if (!as) return sendRaw({ t: '_wait', to: id });
    sendRaw({ t: '_watch', to: id, as: as, round: net.round.id, players: net.round.players });
    // The game sends the round to a phone that says hello. Under the watcher's own id that touches
    // nobody's player, and the game hears whose view it gets; a game that answers only a phone in
    // the round is asked for the followed one.
    askedFor = id; answered = false;
    fire('hello', id, as);
    if (!answered) fire('hello', as);
    askedFor = '';
  }
  // The followed guest left, or the computer has its player: another one. A watcher with nobody to
  // follow starts once a guest is back.
  function rewatch() {
    if (!net.host || !racing()) return;
    Object.keys(watchers).forEach(function (w) {
      if (!isMember(w)) delete watchers[w];
      else if (net.online[w] && !net.owed[w] && (watchers[w] ? !followable(watchers[w]) : net.round.players.some(function (p) { return net.online[p.id] && followable(p.id); }))) letWatch(w);
    });
  }
  function watchingNow() { return net.on && net.host && (racing() || localPlay) ? net.members.filter(function (m) { return m.on && m.id in watchers; }) : []; }
  function endWatch() {
    Object.keys(watchers).forEach(function (w) { if (watchers[w]) sendRaw({ t: '_watchend', to: w }); });
    watchers = {};
  }

  // On the watcher: the followed guest's id, kept until the page has gone.
  var watchAs = '', watchOver = 0, reloading = false;
  var OWN = '#aipr,#aipr-pause,#aipr-mic,#aipr-talk,#aipr-watch,#aipk,#ai-pelit-kulma,#ai-pelit-valikko';
  function startWatch(m) {
    if (watchAs && (watchAs !== m.as || !net.round || net.round.id !== m.round)) return reloadPage();
    if (!watchAs) {
      previewView = !!m.solo;
      watchAs = String(m.as);
      // The game's saves stay as they are: its results here are the followed player's.
      ['setItem', 'removeItem', 'clear'].forEach(function (k) {
        var real = Storage.prototype[k];
        Storage.prototype[k] = function (key) {
          if (watchAs && this === window.localStorage && !/^ai-pelit:_/.test(key)) return;
          return real.apply(this, arguments);
        };
      });
    }
    onStart({ round: m.round, players: m.players, over: false });
  }
  function reloadPage() {
    if (reloading) return;
    reloading = true;
    // The same visit to the game goes on: back.js counts no new play.
    try { sessionStorage.setItem('ai-pelit:_jatkuu', location.pathname); } catch (e) {}
    location.reload();
  }
  // First in line on the window, before the game's own listeners: a watcher's touches do nothing in
  // the game, but the site's own things over it work.
  ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchmove', 'touchend', 'touchcancel',
    'mousedown', 'mousemove', 'mouseup', 'click', 'input', 'change', 'keydown', 'keyup'].forEach(function (type) {
    window.addEventListener(type, function (e) {
      if (!watchAs || (e.target && e.target.closest && e.target.closest(OWN))) return;
      e.stopImmediatePropagation();
      if (type === 'click' || type === 'keydown') e.preventDefault();
    }, { capture: true, passive: type !== 'click' && type !== 'keydown' });
  });

  // ---- Who plays when the room has more phones than the game has seats (#869) ----
  // How many rounds in a row each phone has played (above 0) or sat out (below 0) in this room; kept
  // over a game switch. The longest without a seat gets one first, so nobody is left out for good.
  var STREAK = 'ai-pelit:_huone:putki';
  function streaks() { var kept = sload(STREAK, null); return kept && kept.code === net.code ? kept : { code: net.code, n: {} }; }
  // Every phone counts, so the next host knows them too (#875); a round is counted once.
  function countRound(round, players) {
    var kept = streaks(), next = {};
    if (kept.round === round) return;
    net.members.filter(function (m) { return m.on; }).forEach(function (m) {
      var was = kept.n[m.id] || 0;
      next[m.id] = players.some(function (p) { return p.id === m.id; }) ? Math.max(was, 0) + 1 : Math.min(was, 0) - 1;
    });
    ssave(STREAK, { code: net.code, n: next, round: round });
  }
  function pickPlayers() {
    var on = net.members.filter(function (m) { return m.on; }), n = streaks().n;
    var order = on.filter(function (m) { return m.id !== net.me; })
      .sort(function (a, b) { return (n[a.id] || 0) - (n[b.id] || 0); }).slice(0, MAX - 1).map(function (m) { return m.id; });
    var players = on.filter(function (m) { return m.id === net.me || order.indexOf(m.id) >= 0; });
    if (players.length < MIN) return null;
    return players.map(function (m) { return { id: m.id, name: m.name }; });
  }

  // ---- A game played in turns (#297) ----
  var needs = null; // id => true while the round needs that phone; null: it needs every phone
  function needed(id) { try { return !needs || !!needs(id); } catch (e) { return true; } }
  // The round this phone is in, kept while it lasts, so the phone can come back to it even after
  // closing the game. Only for a guest: the host keeps the round and cannot leave it.
  function keepAway() {
    if (needs && net.on && !net.host && !watchAs && racing()) save(AWAY, { game: GAME, v: VERSION, code: net.code, round: net.round.id, at: Date.now() });
  }
  function forgetAway(code) {
    var a = load(AWAY, null);
    if (a && (!code || a.code === code)) try { localStorage.removeItem(AWAY); } catch (e) {}
  }
  function awayRound() {
    var a = load(AWAY, null);
    if (!needs || !a || a.game !== GAME || a.v !== VERSION || !/^[A-Z]{4}$/.test(a.code) || !(Date.now() - a.at < AWAY_MS)) return null;
    return a;
  }

  // ---- The connection ----
  // A local round owns its world even if a private room comes and goes.
  // The first play identifies the room. A replay changes only the play id.
  var previousPlay = '';
  // Only this live page still has the meet if its first broadcast was lost.
  var firstMeet = null, proposal = null, revision;
  function participants() {
    return net.members.filter(m => m.on).map(m => ({id:m.id, name:m.name}));
  }
  function sameWorld(p) {
    return confirmed && net.host && net.connected && p.solo === localPlay && p.instance === instance &&
      p.revision === revision && JSON.stringify(p.members) === JSON.stringify(participants());
  }
  function submitWorld() {
    var p = proposal.plan;
    sendRaw({t:'_share', solo:p.solo, instance:p.instance, revision:p.revision, round:p.round,
      ids:p.players.map(m => m.id), roster:p.members.map(m => m.id)});
  }
  var localPlay = '', atResults = false, confirmed = false, previewView = false;
  var expected = new URLSearchParams(location.search).get('solo') || '';
  var invitation = new URLSearchParams(location.search).get('instance') || '', instance = '';
  var previewRoom = false, seats = [], roster, admission = 'ai-pelit:_huone:liity';
  // quick: the friends screen over a running game (#1024). fromChip: the join screen opened from the
  // chip, so closing it is not a way back to the game's menu. codeShown: this play's code was shown.
  var quick = false, fromChip = false, codeShown = false, opening = 0, sharing = '';
  function activityChanged() {
    var F = friendsLib();
    if (F && F.activityChanged) F.activityChanged();
  }
  function openSolo(id) {
    if (!localPlay || localPlay !== id || net.on) return;
    opening = setTimeout(function () { if (!confirmed) leave('Ei yhteyttä. Yritä uudelleen.'); }, 15000);
    enter(newCode(), true);
  }
  function detachSolo() {
    if (!localPlay) return;
    if (net.on) leave();
    localPlay = ''; atResults = false;
    activityChanged();
  }
  window.addEventListener('pagehide', function (e) {
    if (!e.persisted) detachSolo();
  });
  function watchSolo(id) {
    if (atResults) return sendRaw({ t:'_wait', to:id });
    watchers[id] = 'me';
    sendRaw({t:'_watch', to:id, solo:true, as:'me', round:localPlay, players:[{id:'me', name:myName()}]});
    fire('hello', id);
    renderWatch();
  }
  function connect() {
    clearTimeout(net.timer);
    findFid();
    if (fidWait) {
      render();
      fidWait.then(function () { if (net.on && !net.ws) connect(); });
      return;
    }
    var u = new URL(net.code, API);
    u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:';
    var q = { key: myKey, name: myName(), watch: 1, lead: 1 };
    if ((/* SOLO_PAIRS */ []).includes(GAME + '/' + VERSION)) {
      q.preview = 1;
      if (expected || invitation) { q.game = GAME; q.v = VERSION; }
    }
    if (localPlay) { q.solo = localPlay; if (net.joined) q.resume = 1; }
    if (proposal) q.round = sharing;
    if (previousPlay) q.previous = previousPlay;
    if (invitation) q.invitation = invitation;
    if (instance) q.rejoin = instance;
    if (net.host && firstMeet && net.round && net.round.id === firstMeet.round) {
      q.handoff = firstMeet.solo;
      q.round = firstMeet.round;
    }
    if (expected) {
      q.expect = expected;
      var attempt = sload(admission);
      if (attempt && attempt.solo === expected) {
        q.pid = attempt.pid; q.to = attempt.to; q.ticket = attempt.ticket; q.revision = attempt.revision;
      }
    }
    if (myFid && cleanName(load(NAME, ''))) q.fid = myFid;
    if (net.host) { q.host = '1'; q.game = GAME; q.v = VERSION; q.max = MAX; }
    u.search = new URLSearchParams(q);
    var ws;
    try { ws = SHELL ? SHELL.open(u.href, window) : new WebSocket(u); } catch (e) { return; }
    net.ws = ws;
    ws.onopen = function () { if (net.ws === ws) { net.connected = true; listed = null; render(); } };
    ws.onmessage = function (e) {
      if (net.ws !== ws) return;
      if (e.data === '_pong') return onPong();
      var m;
      try { m = JSON.parse(e.data); } catch (err) { return; }
      if (m && typeof m === 'object') onMessage(m);
    };
    ws.onclose = function (e) {
      if (net.ws !== ws) return;
      net.ws = null; net.connected = false; confirmed = false;
      fire('disconnect');
      if (localPlay) activityChanged();
      if (!net.on) return;
      // A code someone else is using: a new room gets a new code.
      if (e.code === 4009 && net.host && !net.joined) { net.code = newCode(); return connect(); }
      if (e.code === 4004) forgetAway(net.code); // the room is gone
      if (e.code >= 4000 && e.code < 4100) return leave(e.reason || 'Yhteys katkesi.');
      if (!net.joined && ++net.tries >= 3) return leave('Ei yhteyttä. Kokeile hetken päästä uudelleen.');
      net.timer = setTimeout(connect, Math.min(4000, 700 * (net.tries + 1)));
      update();
    };
    render();
  }
  function newCode() { var c = ''; for (var i = 0; i < 4; i++) c += LETTERS[Math.floor(Math.random() * LETTERS.length)]; return c; }

  function enter(code, host, pub, rejoin) {
    if (PAGE && !localPlay) return toRoomPage(code, host, pub, rejoin);
    clearTimeout(net.timer);
    choosing = false; fromChip = codeShown = false;
    if (!localPlay) quick = false;
    net.on = true; net.host = host; net.code = code; net.joined = false; net.tries = 0; net.pub = !!(host && pub); listed = null;
    net.hostId = host ? net.me : ''; net.members = []; net.online = {}; net.wait = false; net.error = '';
    net.round = null; net.released = {}; net.owed = {}; net.got = {}; net.pz = []; net.played = false;
    net.result = ''; net.resultClass = ''; net.note = ''; lastPz = ''; net.rejoin = false;
    watchers = {}; canWatch = {}; clearTimeout(soon);
    net.lead = false; lostEnd = ''; resetFit();
    voiceReset();
    if (rejoin) net.rejoin = true;
    show(localPlay ? quick : true);
    connect();
  }
  // A game page of its own takes the room page's place, with this game in its frame (#388). The
  // host hands its room on as a game switch does (ISANTA), so the frame makes it as the host.
  function toRoomPage(code, host, pub, rejoin) {
    if (moving) return;
    moving = true;
    if (host) ssave(ISANTA, { code: code, at: Date.now(), pub: !!pub });
    if (rejoin) ssave(PALUU, code);
    // The shelf's page for this game is below (#68): the room page keeps it so, for back and leaving.
    try { if (history.state && history.state.aiPelitUp) sessionStorage.setItem(YLOS, GAME); } catch (e) {}
    var to = new URL(ROOM_PAGE.href);
    to.search = new URLSearchParams({ koodi: code, peli: GAME, v: VERSION });
    if (invitation) to.searchParams.set('instance', invitation);
    if (expected) to.searchParams.set('solo', expected);
    location.replace(to.href);
  }

  // Leaves the room. With a reason (the room closed, a refused join) the room screen stays open on
  // its first page with the reason; without one (the player left) the game gets its screen back.
  function leave(why) {
    if (!net.on) return;
    var ws = net.ws;
    // The room goes on without its host when it can (#875); an older one closes for everybody.
    if (net.host && !net.lead) sendRaw({ t: '_close' });
    // A guest leaving a game played in turns mid-round keeps its seat (no bye): the room stays
    // full for a newcomer, so "Palaa kierrokseen" always gets back in (#297).
    if (net.host || !needs || !racing() || watchAs) sendRaw({ t: 'bye' });
    firstMeet = proposal = null; revision = undefined;
    net.previewPlay = ''; previewRoom = false; confirmed = false; previousPlay = ''; expected = ''; invitation = ''; instance = ''; sharing = ''; cutSolo = 0; clearTimeout(opening);
    net.pub = false; codeShown = false;
    if (!localPlay) quick = false;
    net.on = false; net.ws = null; net.connected = false; clearTimeout(net.timer);
    if (ws) try { ws.close(1000, 'Poistui'); } catch (e) { /* gone */ }
    ssave(HERE, null);
    clearTimeout(soon);
    if (watchAs && !SHELL) { if (why) ssave(VIRHE, why); return reloadPage(); }
    net.round = null; net.pz = [];
    voiceReset();
    update();
    if (localPlay) {
      net.error = why || ''; net.members = []; net.code = ''; watchers = {};
      show(quick && !!why); activityChanged();
      return;
    }
    fire('leave', why || '');
    if (why) { net.error = why; show(true); } else { show(false); fire('menu'); }
    // Out of the room: the room page gives its place back to this game alone.
    if (SHELL) try { SHELL.left(why || ''); } catch (e) {}
  }

  function onMessage(m) {
    // Every new connection: the room says who this phone is, and a guest says hello to the host,
    // which sends the round back if this phone is in it (after a reload or a dropped connection).
    // Until the host answers, a guest does not know whether it is in the round, so it hears none
    // of the game's messages: a phone that is not in the round never sees the round's messages.
    if (reloading) return;
    if (m.t === '_rtc') return onRtc(m);
    if (m.t === 'you') {
      net.me = m.id; voiceAgain();
      fresh = true; resetFit();
      if (net.host) { net.hostId = m.id; if (resumeStream) lastPz = ''; }
      else { net.listening = false; sayHello(); }
      return;
    }
    if (m.t === 'peers') return onPeers(m);
    if (net.host) {
      if (m.t === '_decision' && sharing && m.round === sharing) { sharing = ''; fire('peers', net.members.slice()); if (!cutSolo) fire('shareFailed'); else if (!--cutSolo || !shareNext()) { cutSolo = 0; render(); } return; }
      if (m.t === 'hello') return onHello(m.from, !!m.w);
      if (m.t === '_got') return onGot(m.from, m.n);
      if (m.t && m.t.charAt(0) !== '_') fire('message', m, m.from);
      return;
    }
    fit.heard = Date.now();
    // The watched round is over: its end shows for a moment, and then this phone is back in the room.
    if (m.t === '_watchend') { if (watchAs && !watchOver) watchOver = setTimeout(reloadPage, 6000); return; }
    if (previewView && (m.t === '_start' || m.t === '_wait')) {
      previewView = false; watchAs = '';
      // No seat in the round together: it watches that one, and must not play the watched round meanwhile.
      if (m.t === '_wait' || !m.over && Array.isArray(m.players) && !m.players.some(function (p) { return p.id === net.me; })) { net.round = null; fire('lobby'); showRoom(); }
    }
    if (watchAs && (m.t === '_lobby' || m.t === '_wait' || (m.t === '_start' && m.round !== net.round.id))) return reloadPage();
    if (m.t === '_watch') return startWatch(m);
    if (m.t === '_start') return onStart(m);
    if (m.t === '_lobby') {
      forgetAway(net.code);
      net.wait = false; net.listening = false;
      var stopped = m.stop && net.round && !net.round.over;
      if (net.round) { net.round = null; net.pz = []; net.result = ''; net.resultClass = ''; fire('lobby'); showRoom(); }
      if (m.moved) { net.result = CUT; net.resultClass = ''; }
      else if (stopped) net.result = hostName() + ' lopetti kierroksen.';
      return render();
    }
    if (m.t === '_wait') { forgetAway(net.code); net.wait = true; net.listening = false; tellFit(); return render(); }
    if (m.t === '_pz') { net.pz = Array.isArray(m.names) ? m.names : []; return update(); }
    if (m.t === '_close') { forgetAway(net.code); return leave('Huone suljettiin.'); }
    if (!net.listening || !m.t || m.t.charAt(0) === '_') return;
    // A delivered message (deliver()): confirm it, and pass it on only the first time.
    if (m._d) {
      var key = m._r + ':' + m._d, first = !net.got[key];
      net.got[key] = true;
      sendRaw({ t: '_got', n: m._d });
      if (!first) return;
      m = Object.assign({}, m);
      delete m._d; delete m._r; delete m.to;
      // Back through "Palaa kierrokseen" after the round ended: its end shows in the game, not
      // behind the room screen (the game goes back to the room after it, with backToRoom()).
      if (net.rejoin && net.round && net.round.over && String(key.split(':')[0]) === net.round.id) { net.rejoin = false; show(false); }
    }
    var handled = fire('message', m, net.hostId);
    // Both games with carry need their first live snapshot before take() can succeed.
    if (carry && racing() && m.round === net.round.id && !watchAs && !net.wait && inRound(net.me)) {
      if (m.t === 'end' || (m.t === 's' && m.ph === 'over')) {
        net.round.ready = false;
        tellFit();
      } else if (handled && !net.round.ready && m.t === 's' && Number.isFinite(m.seq)) {
        var roster = m.ps || m.ks;
        if (Array.isArray(roster) && roster.some(function (p) { return p && p.id === net.me; })) {
          net.round.ready = true;
          tellFit();
        }
      }
    }
  }

  // `w`: this phone can watch the round it is not in (#869).
  function sayHello() { sendRaw({ t: 'hello', w: 1 }); }

  var moving = false; // this page is on its way to the room's own game or version
  function moveRoom(game, v) {
    if (moving || !/^[a-z0-9-]{1,40}$/.test(game) || !Number.isInteger(Number(v))) return;
    var to = new URL('../../' + game + '/v' + v + '/?huone=' + net.code, location.href);
    moving = true;
    // No bye: this same player remains a member while changing pages and rejoins
    // with the same secret identity. A bye would delete the room if the host was alone.
    var ws = net.ws;
    net.on = false; net.ws = null; net.connected = false;
    clearTimeout(net.timer);
    if (ws) try { ws.close(1000, 'Vaihdetaan peliä'); } catch (e) {}
    ssave(HERE, null);
    voiceReset();
    // In the room page's frame only the frame moves; the room and the calls stay up (#388).
    if (SHELL) return location.replace(to.href);
    // The existing shelf handoff keeps back going to the new game's own page.
    var up = history.state && history.state.aiPelitUp;
    try {
      if (up && game === GAME) sessionStorage.setItem('ai-pelit:_ylos', to.pathname);
      if (up && game !== GAME) {
        sessionStorage.setItem('ai-pelit:_avaa', JSON.stringify({ from: '#/' + GAME, page: '#/' + game, game: to.href }));
        history.back();
        return;
      }
    } catch (e) {}
    location.replace(to.href);
  }
  function switchGame(game) {
    if (!net.host || !net.on || !net.connected || racing() || !shown || !game ||
        !game.room) return;
    var v = game.versions && game.versions[game.versions.length - 1];
    if (!v || (game.slug === GAME && v.n === VERSION)) return;
    ssave(ISANTA, { code: net.code, at: Date.now(), pub: net.pub });
    tellFit(4);
    moveRoom(game.slug, v.n);
  }
  // Opt in for games that need a live state stream after both phones reconnect.
  // A hello sent while the host was away had no recipient at the relay.
  var resumeStream = script.hasAttribute('data-resume-stream');
  function onPeers(m) {
    var missedHello = resumeStream && !net.host && net.joined && !net.listening && !hostOn();
    var was = net.hostId;
    var reconnecting = !confirmed;
    if (previousPlay && m.solo === previousPlay && m.instance === instance) return;
    previousPlay = '';
    revision = m.revision;
    var committed = proposal && m.receipt && m.receipt.solo === localPlay && m.receipt.round === sharing;
    var first = localPlay && m.first && m.first.solo === localPlay && m.first.round === sharing;
    if (localPlay && (m.host !== net.me || m.game !== GAME || +m.v !== VERSION ||
        (!first && !committed && m.solo !== localPlay))) return leave('Yhteyttä peliin ei saatu.');
    if (expected && m.solo !== expected) return leave('Kierros on vaihtunut.');
    if (invitation && invitation !== m.instance) return leave('Kutsu on vanhentunut.');
    // A phone watching a round of one's own watches until the round together reaches it: in between, its
    // game would play the watched round itself, and the running games' loop stopped there (#1024).
    previewRoom = !!(m.solo || m.first && !net.round || previewView);
    if (expected) ssave(admission, null);
    net.previewPlay = m.solo || net.previewPlay;
    instance = m.instance || m.solo || '';
    expected = ''; invitation = '';
    confirmed = true; clearTimeout(opening);
    // A second peers message before the page has gone must not step back twice (#68).
    if (moving) return;
    net.members = Array.isArray(m.members) ? m.members : [];
    net.hostId = m.host;
    net.online = {};
    net.members.forEach(function (x) { if (x.on) net.online[x.id] = true; });
    net.lead = !!m.lead;
    // The room moved the crown (#875). A phone that gets it on another game's page goes to the
    // room's game first, and is crowned there.
    var mine = m.host === net.me, moved = net.joined && was && was !== m.host;
    if (mine && !net.host) {
      if (m.game && m.v && (m.game !== GAME || Number(m.v) !== VERSION)) return moveRoom(m.game, m.v);
      promote(was, !!m.pub);
      if (reloading) return;
    } else if (!mine && net.host) demote();
    else if (moved && isMember(m.host) && (!net.round || !roundEnded()) && (racing() || net.wait || watchAs)) sayHello();
    if (moved && isMember(m.host)) crownNote();
    fresh = false;
    if (!net.joined) {
      // A room that does not say its game was made by a game from before this file (Kirkkis v2),
      // whose messages this game does not speak: leave it, and say why.
      if (!net.host && (!m.game || !m.v)) return leave('Huone on toisessa pelissä.');
      // A room made in an older version of this game: only the newest is kept (#346), so its
      // address would bring this phone straight back here. The host's phone has an old copy.
      if (!net.host && m.game === GAME && Number(m.v) < Number(VERSION)) {
        return leave('Huone on pelin vanhemmassa versiossa. Pyydä huoneen tekijää avaamaan peli hyllyltä uudelleen.');
      }
      net.joined = true;
      if (!localPlay) keepHere();
      // A host that comes back without its round (a reload) sends everyone back to the room. Only
      // then: after an ordinary round each phone goes back on its own, keeping its result.
      if (net.host && !net.round && !localPlay) sendRaw({ t: '_lobby' });
    }
    // A host can change games after everyone has joined. Move guests already in
    // the room as well as newcomers; all keep their member identity (#354).
    if (!net.host && m.game && m.v && (m.game !== GAME || Number(m.v) !== VERSION)) {
      return moveRoom(m.game, m.v);
    }
    if (net.host) {
      // Someone who left the room for good is the computer's from now on (in a game played in
      // turns, it keeps its player and may come back).
      if (racing() && !needs) {
        var gone = net.round.players.filter(function (p) {
          return p.id !== net.me && !net.released[p.id] && !net.members.some(function (x) { return x.id === p.id; });
        }).map(function (p) { return p.id; });
        if (gone.length) { gone.forEach(function (id) { net.released[id] = true; }); fire('continue', gone); }
      }
      rewatch();
    } else if (!net.members.some(function (x) { return x.id === net.hostId; })) {
      forgetAway(net.code);
      return leave('Huone suljettiin.');
    }
    if (proposal && (first || committed)) {
      var p = proposal.plan, answer = committed ? m.receipt : m.first;
      if (instance !== p.instance || answer.revision !== p.revision ||
          JSON.stringify(answer.players) !== JSON.stringify(p.players) ||
          JSON.stringify(answer.roster) !== JSON.stringify(p.members.map(x => x.id)) ||
          (!committed && !sameWorld(p)) || !proposal.valid(!!committed)) return leave('Jako keskeytyi.');
      if (!committed) {
        sendRaw({t:'_start', round:p.round, players:p.players, over:false});
      } else {
        localPlay = sharing = ''; proposal = null;
        keepHere();
        beginRound(p.players, p.round, true);
        participants().forEach(x => { if (x.id !== net.me) onHello(x.id, true); });
        activityChanged();
      }
    } else if (first) {
      firstMeet = m.first;
      localPlay = ''; sharing = ''; atResults = false;
      keepHere();
      if (cutSolo) { cutSolo = 0; previewRoom = false; fire('lobby'); }
      beginRound(m.first.players, m.first.round);
      activityChanged();
    } else if (firstMeet && net.host && net.round && net.round.id === firstMeet.round) {
      // A lost _start leaves the worker waiting for this exact broadcast.
      // Even if it got through, the following competition state may not have.
      if (reconnecting) {
        if (m.first && m.first.round === firstMeet.round && m.first.solo === firstMeet.solo)
          sendRaw({t:'_start', round:firstMeet.round, players:firstMeet.players, over:false, carry:carry ? 1 : undefined});
        firstMeet.players.forEach(function (p) {
          if (p.id !== net.me && net.online[p.id]) onHello(p.id, canWatch[p.id]);
        });
      }
      if (reconnecting && !m.first) firstMeet = null;
    } else if (localPlay) {
      // A viewer still listening need not greet us again after an offline finish.
      if (atResults && reconnecting) sendRaw({t:'_wait'});
      if (proposal && reconnecting && sameWorld(proposal.plan) && proposal.valid()) submitWorld();
      else if (!proposal && sharing && reconnecting) sendRaw({t:'_share', solo:localPlay, round:sharing, ids:seats, roster:roster});
      activityChanged();
    }
    if (missedHello && hostOn()) sayHello();
    fire('peers', net.members.slice());
    update();
    if (net.lead && !fit.on) startFit();
  }

  // ---- The crown moves (#875) ----
  var CUT = 'Kierros keskeytyi, koska pelin pyörittäjä vaihtui.', NEXT = ' Uusi kierros alkaa…';
  var carry = null; // the game's own way to go on with the same round: {take, give}
  var fresh = false; // a new connection's first `peers` has not come yet
  var lostEnd = ''; // a round that ended on the host before this one: nobody can send its result again
  var ended = ''; // the round whose result this phone has shown; its end screen may still be up
  function roundEnded() { return !!net.round && (net.round.over || net.round.id === ended); }
  function promote(was, pub) {
    net.host = true; net.pub = pub; net.listening = false;
    watchers = {}; canWatch = {}; net.owed = {}; net.released = {}; net.pz = []; lastPz = ''; listed = null;
    net.sent = Date.now(); // above every number the old host gave its deliver()ed messages
    keepHere(); forgetAway(net.code);
    if (watchAs) return reloadPage(); // back as the host, with nothing of the watched round
    if (net.wait) return cutRound(); // the others play a round this phone knows nothing of
    if (!net.round) return;
    if (roundEnded()) { net.round.over = true; lostEnd = net.round.id; return; }
    var ids = false;
    if (carry) try { ids = carry.take(was); } catch (e) { setTimeout(function () { throw e; }); }
    if (!Array.isArray(ids)) return cutRound();
    ids.forEach(function (id) { net.released[id] = true; });
    // The computer has the old host's player until that phone says hello, at once if it is here.
    if (inRound(was) && !net.released[was]) { net.released[was] = true; fire('continue', [was]); }
  }
  function cutRound() {
    var had = !!net.round;
    net.round = null; net.released = {}; net.wait = false;
    sendRaw({ t: '_lobby', stop: true, moved: true });
    if (had) fire('lobby');
    // A match in turns, or a world that is this phone's own save, is not started unasked.
    var auto = !needs && !OWN_WORLD.test(GAME);
    net.result = auto ? CUT + NEXT : CUT; net.resultClass = '';
    showRoom();
    clearTimeout(soon); backSoon = {};
    if (!auto) return;
    soon = setTimeout(startNow, 4000);
  }
  function demote() {
    net.host = false; net.listening = false; choosing = false;
    clearTimeout(soon); backSoon = {};
    watchers = {}; canWatch = {}; net.owed = {}; net.released = {}; net.pz = [];
    keepHere();
    if (net.round) net.round.ready = false;
    fit.told = null; tellFit(); // the room hears this phone again as a player
    if (racing()) {
      if (carry) try { carry.give(); } catch (e) { setTimeout(function () { throw e; }); }
      else { net.round = null; fire('lobby'); net.result = CUT; net.resultClass = ''; showRoom(); }
    }
    // Not with the end screen up, unless this phone was away and may have missed a new round.
    if (fresh || !roundEnded()) sayHello();
  }
  var crownEl = null, crownTimer = 0;
  function crownNote() {
    build();
    if (!crownEl) { crownEl = document.createElement('div'); crownEl.id = 'aipr-crown'; document.body.appendChild(crownEl); }
    crownEl.textContent = net.host ? '👑 Peli pyörii nyt sinun puhelimellasi' : '👑 Peliä pyörittää nyt ' + hostName();
    crownEl.hidden = false;
    clearTimeout(crownTimer);
    crownTimer = setTimeout(function () { crownEl.hidden = true; }, 4000);
  }

  // What running the round on this phone would cost, in ms, smaller is better: the way to the room
  // and back, and three frames. The room answers `_ping` by itself without waking up. Measured only
  // in a room that can move the crown. The weights are guesses, not measured on phones.
  var BEAT = 4000;
  var OWN_WORLD = /^(palikkamaa|last-signal)$/; // the world is the host's own save: it stays there
  var fit = { on: false, sent: [], rtt: [], frame: 0, cpu: 0, told: null, heard: 0, asked: 0, busy: false };
  function resetFit() { fit.sent = []; fit.rtt = []; fit.told = null; fit.heard = Date.now(); }
  function hidden() { return document.visibilityState === 'hidden'; }
  function startFit() {
    fit.on = true;
    // Before the first round nothing heavy is drawn: a short calculation stands in for the frame.
    var t = performance.now(), x = 1;
    for (var i = 0; i < 1.5e6; i++) x = (x * 16807 + i) % 2147483647;
    fit.cpu = Math.min(60, Math.max(16.7, 3 * (performance.now() - t) + (x < 0 ? 1 : 0)));
    beat(); setTimeout(beat, 1000); setTimeout(beat, 2000);
    setInterval(beat, BEAT);
  }
  function onPong() {
    var at = fit.sent.shift();
    if (at === undefined) return;
    fit.rtt = fit.rtt.concat(performance.now() - at).slice(-8);
    if (fit.rtt.length > 2) tellFit();
  }
  function cost() {
    if (fit.rtt.length < 3) return 0;
    var all = fit.rtt.slice();
    if (fit.sent.length) all.push(Math.max(performance.now() - fit.sent[0], all[all.length - 1])); // a late answer counts already
    all.sort(function (a, b) { return a - b; });
    return Math.round(all[Math.round((all.length - 1) * 0.75)] + 3 * (fit.frame || fit.cpu));
  }
  // What a move would do right now (R in rooms/worker.js).
  function moveNow() {
    if (OWN_WORLD.test(GAME)) return 3;
    if (racing()) return needs ? 3 : carry ? 2 : 1;
    return net.round && !shown ? 5 : 0;
  }
  function tellFit(r) {
    if (!net.lead || !net.on || !net.joined || !net.connected) return;
    var m = { t: '_fit', ms: cost(), h: hidden() ? 1 : 0, w: net.wait || watchAs ? 1 : 0 }, old = fit.told;
    if (net.host) m.r = r === undefined ? moveNow() : r;
    if (carry && racing() && !roundEnded() && !m.w && (net.host ? m.r === 2 : net.round.ready)) m.carry = net.round.id;
    var same = old && old.carry === m.carry && old.h === m.h && old.w === m.w && old.r === m.r;
    if (same && Math.abs(m.ms - old.ms) <= Math.max(20, 0.3 * old.ms)) return;
    fit.told = m;
    sendRaw(m);
  }
  function beat() {
    if (!net.lead || !net.on || !net.connected || !net.ws || hidden()) return;
    if (net.ws.readyState === 1) { fit.sent = fit.sent.concat(performance.now()).slice(-20); net.ws.send('_ping'); }
    sampleFrames();
    tellFit();
    // Nothing from the host for a while: the room looks whether its phone is still awake.
    var now = Date.now(), quiet = racing() ? 8000 : 30000;
    if (!net.host && now - fit.heard >= quiet && now - fit.asked >= quiet) { fit.asked = now; sendRaw({ t: '_quiet' }); }
  }
  function sampleFrames() {
    if (fit.busy || !racing() || shown) return;
    var n = 0, from = 0;
    fit.busy = true;
    requestAnimationFrame(function f(t) {
      if (!n) from = t;
      if (n++ < 40 && fit.busy) return requestAnimationFrame(f);
      if (fit.busy && racing()) fit.frame = (t - from) / 40;
      fit.busy = false;
    });
  }
  document.addEventListener('visibilitychange', function () {
    fit.busy = false; fit.sent = [];
    tellFit();
    if (!hidden()) beat();
  });

  // ---- On the host ----
  // A phone connected (again): one in the round gets the round as it is, and anything delivered
  // to it that it has not confirmed; one that is not waits for the next round. A round always
  // reaches it before its messages, so a reloaded page knows the round before it hears how it
  // ended. Earlier rounds first, so the phone ends up in the latest one.
  function onHello(id, w) {
    if (localPlay) return watchSolo(id);
    canWatch[id] = w;
    if (backSoon[id]) { delete backSoon[id]; if (!Object.keys(backSoon).length) startNow(); }
    var owed = net.owed[id] || [], started = {}, cur = net.round && net.round.id;
    sendRaw({ t: '_pz', to: id, names: waitingFor() });
    if (!net.round || (net.round.over && net.round.id === lostEnd)) { sendRaw({ t: '_lobby', to: id }); return; }
    function resend(o) {
      if (!started[o.round]) {
        started[o.round] = true;
        sendRaw({ t: '_start', to: id, round: o.round, players: o.players, over: true });
      }
      sendRaw(Object.assign({}, o.msg, { to: id, _d: o.n, _r: o.round }));
    }
    owed.filter(function (o) { return o.round !== cur; }).forEach(resend);
    var mine = inRound(id);
    if (mine) {
      if (net.released[id]) { delete net.released[id]; fire('back', id); }
      sendRaw({ t: '_start', to: id, round: cur, players: net.round.players, over: net.round.over });
      started[cur] = true;
    }
    owed.filter(function (o) { return o.round === cur; }).forEach(resend);
    if (mine) { fire('hello', id); rewatch(); }
    else if (racing()) { if (w) letWatch(id); else sendRaw({ t: '_wait', to: id }); }
    update();
  }
  // A phone confirmed a delivered message: it is not sent again.
  function onGot(id, n) {
    if (!net.owed[id]) return;
    net.owed[id] = net.owed[id].filter(function (o) { return o.n !== n; });
    if (net.owed[id].length) return;
    delete net.owed[id];
    if (watchers[id] === '') setTimeout(rewatch, 6000); // the result has shown for a moment
  }

  function keepHere() { ssave(HERE, { instance:instance, play:expected || net.previewPlay, game: GAME, v: VERSION, code: net.code, host: net.host, pub: net.pub }); }

  // A public room is on the list as long as the switch is on (the room adds: with space, and the
  // host connected): whoever joins in the middle watches until the next round (#1024). A game whose
  // world is the host's own save is listed only while its room screen is up. The host says so when
  // that changes, and every minute while listed, which keeps it there.
  var listed = null, listedAt = 0;
  function tellList() {
    if (!net.on || !net.host || !net.joined || !net.connected) return;
    var want = net.pub && (!OWN_WORLD.test(GAME) || !racing() && shown && !quick);
    if (want === listed && (!want || Date.now() - listedAt < 60e3)) return;
    listed = want; listedAt = Date.now();
    sendRaw({ t: '_list', on: want, pub: net.pub });
  }

  function shareNext() {
    if (sharing) return true;
    var players = confirmed && localPlay && pickPlayers();
    if (!players) return false;
    sharing = hex(5);
    seats = players.map(function (p) {return p.id;});
    var online = net.members.filter(function (p) { return p.on; });
    roster = online.length > seats.length ? online.map(function (p) { return p.id; }) : undefined;
    sendRaw({t:'_share', solo:localPlay, round:sharing, ids:seats, roster:roster});
    return true;
  }
  function startRound() {
    if (localPlay) return;
    if (!net.host || !net.connected) return;
    var players = pickPlayers();
    if (!players) return;
    beginRound(players, hex(5));
  }
  function beginRound(players, round, committed) {
    clearTimeout(soon); backSoon = {}; watchers = {};
    previewRoom = false;
    choosing = false;
    net.round = { id: round, players: players, over: false };
    countRound(net.round.id, players);
    net.released = {}; net.pz = []; net.played = true; net.result = '';
    if (!committed) sendRaw({ t: '_start', round: net.round.id, players: players, over: false, carry: carry ? 1 : undefined });
    show(false);
    fire('start', { round: net.round.id, players: players.slice(), host: true, over: false });
    update();
  }

  // The host ends the round while it is still going (#392): every phone in the room goes back to
  // the room screen ('lobby'), where a new round can start or the game change. Nothing owed from
  // the round is sent again, so a phone that was away hears only that it is back in the room.
  function stopRound() {
    if (!net.host || !net.on || !net.connected || !racing()) return false;
    var cut = net.round.id;
    Object.keys(net.owed).forEach(function (id) {
      net.owed[id] = net.owed[id].filter(function (o) { return o.round !== cut; });
      if (!net.owed[id].length) delete net.owed[id];
    });
    net.round = null; net.released = {}; net.pz = []; watchers = {};
    sendRaw({ t: '_lobby', stop: true });
    fire('lobby');
    net.result = 'Lopetit kierroksen.'; net.resultClass = '';
    showRoom();
    update();
    return true;
  }

  // "Aloita uusi kierros" while somebody watches (#869): this round ends, and the next one starts
  // as soon as the watchers' pages have loaded again, or after 5 s.
  // From a round of one's own that somebody joined (#1024), the first round together starts at once:
  // the running one ends only when the room has taken it, so a refusal leaves it going.
  var soon = 0, backSoon = {}, cutSolo = 0;
  function canRestart() {
    return !!(net.host && net.on && net.connected && !sharing && !OWN_WORLD.test(GAME) &&
      (racing() || (localPlay && confirmed)) && pickPlayers());
  }
  function restart() {
    if (!canRestart()) return;
    if (localPlay) {
      cutSolo = atResults ? 0 : 2; // tries, as somebody may come or go meanwhile
      shareNext();
      return render();
    }
    var back = watchingNow();
    if (!stopRound()) return;
    back.forEach(function (m) { if (canWatch[m.id]) backSoon[m.id] = true; });
    net.result = 'Uusi kierros alkaa…';
    soon = setTimeout(startNow, Object.keys(backSoon).length ? 5000 : 0);
    render();
  }
  function startNow() {
    clearTimeout(soon); backSoon = {};
    if (net.on && net.host && !net.round && shown) startRound();
    if (!net.round && net.result === CUT + NEXT) { net.result = CUT; render(); } // nobody to play with yet
  }

  // ---- On a guest ----
  function onStart(m) {
    if (!Array.isArray(m.players)) return;
    if (!previewView && previewRoom) { previewRoom = false; activityChanged(); }
    if (!m.over && !previewView) countRound(String(m.round), m.players);
    if (!m.players.some(function (p) { return p.id === (watchAs || net.me); })) {
      // A round without this phone (no seat was left): it asks to watch once the round is going.
      if (!m.over) {
        net.wait = true; net.listening = false; tellFit(); render();
        setTimeout(function () { if (net.on && net.wait && !net.listening && net.connected) sayHello(); }, 1500);
      }
      return;
    }
    net.listening = true;
    var same = net.round && net.round.id === m.round;
    net.round = { id: String(m.round), players: m.players, over: !!m.over, ready: same && net.round.ready };
    net.wait = false;
    if (m.over || previewView) forgetAway(net.code); else { keepAway(); net.rejoin = false; }
    if (same) return update();
    net.played = true;
    if (!m.over) { net.result = ''; show(false); }
    fire('start', { round: net.round.id, players: m.players.slice(), host: false, over: !!m.over });
    update();
  }

  // ---- The pause ----
  // The host waits for the phones in the round that are away (unless it let the computer take
  // them); a guest waits for the host, and for the phones the host says it waits for.
  var lastPz = '';
  function waitingFor() {
    if (!net.on || !racing()) return [];
    if (!net.host) return net.pz.slice();
    return net.round.players.filter(function (p) { return p.id !== net.me && !net.online[p.id] && !net.released[p.id] && needed(p.id); })
      .map(function (p) { return p.name; });
  }
  function isPaused() {
    if (!net.on || !racing()) return false;
    return !net.connected || (!net.host && !hostOn()) || waitingFor().length > 0;
  }
  function update() {
    if (net.host && net.on) { tellPause(); tellList(); }
    tellFit();
    voiceSync();
    render();
  }
  // The host tells the others whom the round waits for, when that changes. In a game played in
  // turns it changes with the turn too, so it is looked at every 250 ms as well.
  function tellPause() {
    var pz = JSON.stringify(waitingFor());
    if (pz !== lastPz) { lastPz = pz; sendRaw({ t: '_pz', names: JSON.parse(pz) }); }
  }
  function goOn() {
    if (!net.host || !racing()) return;
    var ids = net.round.players.filter(function (p) { return p.id !== net.me && !net.online[p.id] && !net.released[p.id] && needed(p.id); })
      .map(function (p) { return p.id; });
    // A game played in turns skips the turn; the player stays theirs.
    if (needs) { if (ids.length) fire('skip', ids); update(); return; }
    ids.forEach(function (id) { net.released[id] = true; });
    if (ids.length) fire('continue', ids);
    rewatch();
    update();
  }


  // ---- Voice (#322) ----
  var VOICE_KEY = 'ai-pelit:_huone:puhe'; // false: this phone has switched voice off
  var VOICE_AT = script.getAttribute('data-voice-corner') || 'right';
  // Where the chip sits and whether it shows. On the room page the game in the frame says so
  // (chip()), and a held chip stays put until the finger lifts (#394).
  var chipAt = VOICE_AT, chipOn = true, chipWant = null;
  var ICE = new URL('api/voice/ice', script.src);
  var STUN = [{ urls: 'stun:stun.cloudflare.com:3478' }];
  var RTC = script.getAttribute('data-voice') !== 'off' && !!(window.RTCPeerConnection && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  var voice = {
    on: RTC && load(VOICE_KEY, true) !== false,
    sid: hex(6), // this page's own: a phone that reloaded is called again
    peers: {}, // id -> {greet, on, sid, pc, early, audio, talking, talkAt, fails, retryAt}
    muted: {}, // id -> true: not heard on this phone, while in this room
    stream: null, track: null, pressed: false, tail: 0, talking: false, ice: null, iceAt: 0, err: '', errAt: 0,
    heals: 0, // calls made again because no sound came while the other phone talked (#386)
  };
  // In the room page's frame the page's calls are this game's: the room screen reads them and asks
  // the page to change them (#388); none are made here.
  var RTC_UI = SHELL ? !!SHELL.rtc && script.getAttribute('data-voice') !== 'off' : RTC;
  if (SHELL) { voice = SHELL.voice; RTC = false; }
  var STUCK = 20e3;
  function vpeer(id) { return voice.peers[id] || (voice.peers[id] = { early: [], fails: 0, retryAt: 0 }); }
  function sendRtc(to, m) { m.t = '_rtc'; m.to = to; sendRaw(m); }
  // Says to a phone whether this one takes calls; r asks it to say the same back.
  // It says whether this phone talks too: a `talk` sent while a connection was being made again
  // (the host's, at a game switch) is lost, and this comes after it (#394).
  function greet(id, r) { sendRtc(id, { k: 'hi', on: voice.on, sid: voice.sid, r: r, talk: voice.talking }); }
  function others() { return net.members.filter(function (m) { return m.on && m.id !== net.me; }); }
  function sender(pc) { var t = pc.getTransceivers()[0]; return t ? t.sender : null; }
  function eachPc(fn) { Object.keys(voice.peers).forEach(function (id) { var p = voice.peers[id]; if (p.pc) try { fn(p.pc, id, p); } catch (e) {} }); }
  function live(p) { return !!(p.pc && p.pc.connectionState === 'connected'); }

  function getIce() {
    if (voice.ice && Date.now() - voice.iceAt < 1800e3) return Promise.resolve(voice.ice); // the site's last 2 h
    return fetch(ICE, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      voice.ice = d && Array.isArray(d.iceServers) ? d.iceServers : STUN;
      voice.iceAt = Date.now();
      return voice.ice;
    }).catch(function () { return STUN; });
  }

  // After this phone's own connection came back: everyone is greeted again.
  function voiceAgain() { if (SHELL) return; Object.keys(voice.peers).forEach(function (id) { voice.peers[id].greet = false; }); }
  function voiceReset() {
    if (SHELL) return;
    stopTalk();
    Object.keys(voice.peers).forEach(function (id) { hang(id); });
    voice.peers = {}; voice.muted = {};
    renderVoice();
  }

  // Greets the phones that came (back), hangs up on those that left the room, and calls those this
  // phone should call: the one with the smaller id calls, when both take calls.
  function voiceSync() {
    if (!RTC || !net.on || !net.me || !net.connected) return renderVoice();
    var here = {};
    net.members.forEach(function (m) { if (m.id !== net.me) here[m.id] = m.on; });
    Object.keys(voice.peers).forEach(function (id) {
      if (!(id in here)) { hang(id); delete voice.peers[id]; }
      else if (!here[id]) voice.peers[id].greet = false; // greeted again once back
    });
    others().forEach(function (m) {
      var p = vpeer(m.id);
      // Greeted when it comes (back), and again while no call is up with it: a lost message or a
      // call made in the middle of a reconnect heals by itself.
      var nocall = voice.on && !live(p) && !p.dialing;
      if (!p.greet || (nocall && Date.now() - (p.greetAt || 0) > 10e3)) { p.greet = true; p.greetAt = Date.now(); greet(m.id, true); }
      var pc = p.pc, broken = !pc || pc.sid !== p.sid || pc.connectionState === 'failed' || pc.connectionState === 'closed';
      // A call not up within 20 s is made again (#333): its offer or answer may have been lost
      // while a phone was away, and then neither phone ever hears of it failing.
      if (pc && live(p)) pc.upAt = Date.now();
      else if (pc && !broken && net.me < m.id && Date.now() - pc.upAt > STUCK) {
        hang(m.id);
        p.retryAt = Date.now() + Math.min(30e3, 1000 * Math.pow(2, p.fails++));
        broken = true;
      }
      if (voice.on && p.on && net.me < m.id && broken && !p.dialing && Date.now() >= p.retryAt) dial(m.id);
    });
    renderVoice();
  }

  function newPc(id, p, c, servers) {
    var pc = new RTCPeerConnection({ iceServers: servers });
    pc.c = c; pc.upAt = Date.now(); pc.at = Date.now();
    p.pc = pc;
    pc.onicecandidate = function (e) { if (e.candidate && p.pc === pc) sendRtc(id, { k: 'ice', c: c, ice: e.candidate.toJSON() }); };
    pc.ontrack = function (e) { if (p.pc === pc) hear(id, p, e.streams && e.streams[0] || new MediaStream([e.track])); };
    pc.onconnectionstatechange = function () {
      if (p.pc !== pc) return;
      if (pc.connectionState === 'connected') {
        p.fails = 0;
        // A call made again while this phone talks (#386): the other phone forgot it (hang()).
        if (voice.talking) sendRtc(id, { k: 'talk', on: true });
      }
      if (pc.connectionState === 'failed') {
        // Try again later, waiting longer each time (a network that lets no call through).
        hang(id);
        p.retryAt = Date.now() + Math.min(30e3, 1000 * Math.pow(2, p.fails++));
        setTimeout(voiceSync, Math.min(30e3, 1000 * Math.pow(2, p.fails - 1)) + 50);
      }
      renderVoice();
    };
    return pc;
  }
  function flushIce(p, pc) {
    var early = p.early; p.early = [];
    early.forEach(function (e) { if (e.c === pc.c) pc.addIceCandidate(e.ice).catch(function () {}); });
  }
  function dial(id) {
    var p = vpeer(id);
    p.dialing = true;
    getIce().then(function (servers) {
      p.dialing = false;
      if (!voice.on || !net.on || !p.on || voice.peers[id] !== p) return; // it left meanwhile
      hang(id);
      var pc = newPc(id, p, hex(4), servers);
      pc.sid = p.sid;
      pc.addTransceiver(voice.talking && voice.track ? voice.track : 'audio', { direction: 'sendrecv' });
      pc.createOffer().then(function (o) { return pc.setLocalDescription(o); }).then(function () {
        if (p.pc === pc) sendRtc(id, { k: 'offer', c: pc.c, sdp: pc.localDescription.sdp });
      }).catch(function () { if (p.pc === pc) hang(id); });
    });
  }
  function pickUp(id, m) {
    var p = vpeer(id);
    if (!voice.on || typeof m.sdp !== 'string' || (p.pc && p.pc.c === m.c)) return;
    getIce().then(function (servers) {
      if (!voice.on || !net.on || voice.peers[id] !== p) return;
      // Candidates for this offer that came while the servers were read wait through the reset,
      // and are added once the offer is in (flushIce()).
      var early = p.early.filter(function (e) { return e.c === m.c; });
      hang(id);
      p.early = early;
      var pc = newPc(id, p, m.c, servers);
      pc.setRemoteDescription({ type: 'offer', sdp: m.sdp }).then(function () {
        var t = pc.getTransceivers()[0];
        if (t) { t.direction = 'sendrecv'; if (voice.talking && voice.track) t.sender.replaceTrack(voice.track); }
        flushIce(p, pc);
        return pc.createAnswer();
      }).then(function (a) { return pc.setLocalDescription(a); }).then(function () {
        if (p.pc === pc) sendRtc(id, { k: 'answer', c: pc.c, sdp: pc.localDescription.sdp });
      }).catch(function () { if (p.pc === pc) hang(id); });
    });
  }
  function hang(id) {
    var p = voice.peers[id];
    if (!p) return;
    if (p.pc) { try { p.pc.close(); } catch (e) {} p.pc = null; }
    if (p.audio) { p.audio.srcObject = null; p.audio.remove(); p.audio = null; }
    p.talking = false; p.early = [];
  }

  function onRtc(m) {
    // A room from before voice passes the host's messages on without `from`: on a guest, a message
    // that names no sender is the host's.
    var id = m.from || (net.host ? '' : net.hostId);
    if (!RTC || !net.on || typeof id !== 'string' || id === net.me) return;
    var p = vpeer(id);
    if (m.k === 'hi') {
      var was = p.on;
      p.on = m.on === true; p.sid = String(m.sid || '');
      if (typeof m.talk === 'boolean' && m.talk !== !!p.talking) { p.talking = m.talk; p.talkAt = Date.now(); p.inAt = Date.now(); }
      if (m.r) greet(id, false);
      if (!p.on && was) hang(id);
      voiceSync();
      return render(); // the mute button beside the name

    }
    if (m.k === 'offer') return pickUp(id, m);
    if (m.k === 'answer') {
      var pc = p.pc;
      if (pc && pc.c === m.c && pc.signalingState === 'have-local-offer' && typeof m.sdp === 'string')
        pc.setRemoteDescription({ type: 'answer', sdp: m.sdp }).then(function () { flushIce(p, pc); }).catch(function () {});
      return;
    }
    if (m.k === 'ice' && m.ice) {
      if (p.pc && p.pc.c === m.c && p.pc.remoteDescription) p.pc.addIceCandidate(m.ice).catch(function () {});
      else if (p.early.length < 60) p.early.push({ c: m.c, ice: m.ice });
      return;
    }
    if (m.k === 'talk') { p.talking = m.on === true; p.talkAt = Date.now(); p.inAt = Date.now(); renderVoice(); }
    // The other phone heard nothing from this one while it talked: this one calls again (heal()).
    if (m.k === 'again' && voice.on && p.on && net.me < id && !p.dialing && Date.now() - (p.healAt || 0) > HEAL_GAP) {
      p.healAt = Date.now();
      hang(id);
      dial(id);
    }
  }

  // ---- A call that brings no sound is made again (#386) ----
  // After a game switch some players could not hear each other until they switched voice off and
  // on, though the calls said they were up. So while another phone says it talks, this one checks
  // every second that its sound arrives; with nothing new for 3 s the call is made again (by the
  // phone with the smaller id, as always; the other asks it to), at most once per 10 s per pair.
  // Sound that arrives into a paused player is started again, as a tap does.
  var HEAL_SILENT = 3000, HEAL_GAP = 10e3;
  function inBytes(pc) {
    return pc.getStats().then(function (st) {
      var n = 0;
      st.forEach(function (r) { if (r.type === 'inbound-rtp' && r.kind === 'audio') n += r.bytesReceived || 0; });
      return n;
    });
  }
  function heal() {
    if (!RTC || !voice.on || !net.on || !net.connected) return;
    Object.keys(voice.peers).forEach(function (id) {
      var p = voice.peers[id];
      if (!p.talking || !p.on || Date.now() - p.talkAt > 60e3 || p.checking) return;
      var pc = p.pc;
      if (!pc || !live(p)) return broken(id, p);
      p.checking = true;
      inBytes(pc).then(function (n) {
        p.checking = false;
        if (p.pc !== pc || !p.talking) return;
        if (pc.inBytes !== n) { pc.inBytes = n; p.inAt = Date.now(); }
        if (Date.now() - p.inAt > HEAL_SILENT) return broken(id, p);
        if (p.audio && p.audio.paused) start(p.audio);
      }, function () { p.checking = false; });
    });
  }
  function broken(id, p) {
    var now = Date.now();
    // Silent since the talk began, or since the last sound; a call just being made gets its 3 s.
    if (now - (p.inAt || 0) <= HEAL_SILENT || p.dialing || (p.pc && now - p.pc.at <= HEAL_SILENT)) return;
    if (now - (p.healAt || 0) <= HEAL_GAP) return;
    p.healAt = now; p.inAt = now;
    voice.heals++;
    if (net.me < id) { hang(id); dial(id); } else sendRtc(id, { k: 'again' });
  }
  setInterval(heal, 1000);

  // Another phone's sound: its own hidden player, silent while muted here.
  function hear(id, p, stream) {
    if (!p.audio) {
      var a = p.audio = document.createElement('audio');
      a.autoplay = true; a.setAttribute('playsinline', '');
      a.style.display = 'none';
      // Chromium sometimes fails a call's player with a decode error as its sound starts, which
      // pauses it until the next check a second later (#512): load the call's sound again and
      // start it, at most once a second (heal() keeps trying after that).
      a.addEventListener('error', function () {
        if (Date.now() - (a.retried || 0) < 1000) return;
        a.retried = Date.now();
        setTimeout(function () {
          if (p.audio === a && a.srcObject && a.paused) { a.srcObject = a.srcObject; start(a); }
        }, 100);
      });
      a.addEventListener('playing', function () { a.held = false; });
      document.body.appendChild(a);
    }
    p.audio.srcObject = stream;
    p.audio.muted = !!voice.muted[id];
    start(p.audio);
  }
  // held: the phone refused to play it with no tap on the page yet, so the room asks for a tap.
  function start(a) {
    a.play().catch(function (e) { if (e && e.name === 'NotAllowedError') a.held = true; });
  }
  // A phone may block sound that starts by itself: the next tap anywhere starts it. Coming back
  // from another app, Android has paused it: it starts again.
  function replay() {
    if (SHELL) return SHELL.replay();
    Object.keys(voice.peers).forEach(function (id) { var a = voice.peers[id].audio; if (a && a.paused) start(a); });
  }
  document.addEventListener('pointerdown', replay, true);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) replay(); });

  // ---- Push to talk ----
  // How long the microphone stays on after the finger lifts, so the end of a sentence is not cut
  // (#398). The chip stays red for it. A press in that time goes on with the same microphone.
  var TAIL = 1000;
  function press() {
    if (SHELL) return SHELL.press();
    if (voice.pressed || !voice.on || !net.on) return;
    if (voice.tail) {
      clearTimeout(voice.tail); voice.tail = 0;
      voice.pressed = true; voice.err = ''; voice.errAt = 0;
      return renderVoice();
    }
    // Nobody to hear it yet: the microphone stays off (and is not even asked for).
    if (!Object.keys(voice.peers).some(function (id) { return live(voice.peers[id]); })) {
      voice.err = 'Kukaan ei kuule vielä.'; voice.errAt = Date.now();
      return renderVoice();
    }
    voice.pressed = true; voice.pressAt = Date.now(); voice.err = ''; voice.errAt = 0;
    renderVoice();
    // On an iPhone, recording needs this audio session type; it also plays through the silent
    // switch, as back.js's 'playback' does (#381).
    try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch (e) {}
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).then(function (s) {
      if (voice.stream) voice.stream.getTracks().forEach(function (t) { t.stop(); });
      voice.stream = s; voice.track = s.getAudioTracks()[0] || null;
      if (!voice.pressed || !voice.track) return dropMic();
      voice.talking = true;
      eachPc(function (pc) { var sn = sender(pc); if (sn) sn.replaceTrack(voice.track); });
      tellTalk(true);
      renderVoice();
    }).catch(function () {
      voice.pressed = false;
      voice.err = 'Mikrofoni ei ole sallittu.'; voice.errAt = Date.now();
      renderVoice();
    });
  }
  function release() {
    if (SHELL) return SHELL.release();
    if (!voice.pressed) return;
    // Any sound already going out gets its second, a short "joo" too.
    if (voice.talking) {
      voice.pressed = false;
      voice.tail = setTimeout(stopTalk, TAIL);
      return renderVoice();
    }
    // The microphone had not opened. A quick tap: say how the chip works.
    if (Date.now() - voice.pressAt < 400 && Date.now() - voice.errAt > 3000) { voice.err = 'Pidä pohjassa ja puhu.'; voice.errAt = Date.now(); }
    stopTalk();
  }
  // The browser took the finger away, so no sentence is ending. Capture is also lost right after a
  // normal lift: by then the press is over, and its second goes on.
  function cancelPress() {
    if (SHELL) return SHELL.release();
    if (voice.pressed) stopTalk();
  }
  // Off now: after the lift's second, and at once when the phone hides the page, voice is switched
  // off or the phone leaves the room.
  function stopTalk() {
    if (!voice.pressed && !voice.tail) return;
    clearTimeout(voice.tail); voice.tail = 0;
    voice.pressed = false;
    if (voice.talking) { voice.talking = false; tellTalk(false); }
    dropMic();
    renderVoice();
  }
  // The microphone is stopped between presses, so the phone's microphone light goes off.
  function dropMic() {
    eachPc(function (pc) { var sn = sender(pc); if (sn) sn.replaceTrack(null); });
    if (voice.stream) voice.stream.getTracks().forEach(function (t) { t.stop(); });
    voice.stream = null; voice.track = null;
  }
  function tellTalk(on) { eachPc(function (pc, id) { sendRtc(id, { k: 'talk', on: on }); }); }
  // Not a frame's own: a game going away for the next one is hidden too, and the finger is still
  // on the room page's chip (#394). The room page hears the phone hiding it all.
  if (!SHELL) document.addEventListener('visibilitychange', function () { if (document.hidden) stopTalk(); });

  function setVoice(on) {
    if (SHELL) return SHELL.setVoice(on);
    if (!RTC || on === voice.on) return;
    voice.on = on;
    save(VOICE_KEY, on);
    if (!on) { stopTalk(); Object.keys(voice.peers).forEach(function (id) { hang(id); }); }
    if (net.on && net.connected) others().forEach(function (m) { greet(m.id, false); });
    voiceSync();
    render();
  }
  function toggleMute(id) {
    if (SHELL) return SHELL.toggleMute(id);
    if (voice.muted[id]) delete voice.muted[id]; else voice.muted[id] = true;
    var p = voice.peers[id];
    if (p && p.audio) p.audio.muted = !!voice.muted[id];
    render();
  }
  function speakers() {
    return net.members.filter(function (m) {
      var p = voice.peers[m.id];
      return p && p.talking && live(p) && !voice.muted[m.id] && Date.now() - p.talkAt < 60e3;
    }).map(function (m) { return m.name; });
  }

  // The chip and, beside it, who is talking.
  var vel = null, vShown = '';
  // On the room page the chip is the page's, over the frame, so that a game switch leaves it under
  // the finger (#394). It sits in #stage, the frame's box, where it sits in the game alone.
  function placeChip() {
    var chip = vel.chip, bubble = vel.bubble, st = SHELL_MODE && document.getElementById('stage');
    var side = /left/.test(chipAt) ? 'left' : 'right';
    var vert = /^top/.test(chipAt) ? 'top' : /^bottom/.test(chipAt) ? 'bottom' : 'mid';
    var top = st ? '0px' : 'env(safe-area-inset-top,0px)'; // the room bar is above the frame's box
    [chip, bubble].forEach(function (e) {
      e.style.left = e.style.right = e.style.top = e.style.bottom = '';
      e.style.position = st ? 'absolute' : '';
    });
    var edge = 'calc(env(safe-area-inset-' + side + ',0px) + 8px)';
    chip.style[side] = edge;
    bubble.style[side] = 'calc(env(safe-area-inset-' + side + ',0px) + 68px)';
    if (vert === 'mid') { chip.style.top = '38%'; bubble.style.top = 'calc(38% + 12px)'; }
    if (vert === 'top') { chip.style.top = 'calc(' + top + ' + 56px)'; bubble.style.top = 'calc(' + top + ' + 68px)'; }
    if (vert === 'bottom') { chip.style.bottom = 'calc(env(safe-area-inset-bottom,0px) + 72px)'; bubble.style.bottom = 'calc(env(safe-area-inset-bottom,0px) + 84px)'; }
  }
  function voiceUI() {
    if (vel) return;
    if (SHELL_MODE) addCss(); else build();
    var chip = document.createElement('button'), bubble = document.createElement('div');
    chip.id = 'aipr-mic'; chip.type = 'button'; chip.textContent = '🎤'; chip.hidden = true;
    chip.setAttribute('aria-label', 'Pidä pohjassa ja puhu');
    bubble.id = 'aipr-talk'; bubble.hidden = true;
    var home = SHELL_MODE && document.getElementById('stage') || document.body;
    home.appendChild(chip);
    home.appendChild(bubble);
    shield(chip);
    chip.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      try { chip.setPointerCapture(e.pointerId); } catch (err) {}
      press();
    });
    chip.addEventListener('pointerup', release);
    ['pointercancel', 'lostpointercapture'].forEach(function (type) { chip.addEventListener(type, cancelPress); });
    chip.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    vel = { chip: chip, bubble: bubble };
    placeChip();
  }
  function renderVoice() {
    if (SHELL_MODE) shellChanged();
    // In the room page's frame the page draws the chip (#394).
    if ((SHELL && SHELL.chip) || !RTC_UI) return;
    var inUse = voice.pressed || !!voice.tail;
    if (chipWant && !inUse) {
      chipAt = chipWant.at; chipOn = chipWant.on; chipWant = null;
      if (vel) placeChip();
    }
    var on = net.on && voice.on && (chipOn && !(shown && overGame()) || inUse); // never over the panel's "Sulje"
    if (!on && !vel) return;
    voiceUI();
    var calls = Object.keys(voice.peers).some(function (id) { return live(voice.peers[id]); });
    var cls = voice.talking ? 'live' : voice.pressed ? 'wait' : calls ? '' : 'none';
    var text = voice.err && Date.now() - voice.errAt < 3000 ? voice.err : '';
    if (!text && on) {
      var who = speakers();
      // The phone held the sound back (no tap on this page yet): a tap anywhere lets it play.
      // Only a refusal counts, not a player that paused on an error and starts again (#512).
      // The hint goes on its own line, so a narrow phone shows it whole (#333).
      var held = Object.keys(voice.peers).some(function (id) { var a = voice.peers[id].audio; return a && a.paused && a.held && voice.peers[id].talking; });
      if (who.length) text = '🔊 ' + who.join(', ') + (held ? '\nNapauta ruutua' : '');
    }
    var k = on + cls + text + chipAt;
    if (k === vShown) return;
    vShown = k;
    vel.chip.hidden = !on;
    var mid = /^(right|left)$/.test(chipAt) ? 'mid' : '';
    vel.chip.className = cls + (mid ? ' ' + mid : '');
    vel.bubble.className = mid;
    vel.bubble.hidden = !text;
    vel.bubble.textContent = text;
  }

  // ---- The screen ----
  var root = null, el = {};
  var catalogGames = null, loadingGames = false, choosing = false;
  function readGames() {
    if (!shown || !net.host || !net.on || catalogGames || loadingGames || !window.fetch) return;
    loadingGames = true;
    fetch(new URL('catalog.json', script.src), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { catalogGames = d && Array.isArray(d.games) ? d.games : []; })
      .catch(function () { catalogGames = []; })
      .then(function () { loadingGames = false; render(); });
  }
  function eligibleGames() {
    return (catalogGames || []).filter(function (g) {
      return g.room && g.versions && g.versions.length;
    });
  }
  function renderGames() {
    el.games.hidden = !choosing || !net.host || racing();
    if (el.games.hidden) return;
    el.gameList.textContent = '';
    eligibleGames().forEach(function (g) {
      var v = g.versions[g.versions.length - 1], current = g.slug === GAME && v.n === VERSION;
      var b = document.createElement('button');
      b.type = 'button';
      b.dataset.game = g.slug;
      b.disabled = current;
      b.textContent = g.title + (current ? ' (nyt)' : '');
      b.addEventListener('click', function () { switchGame(g); });
      el.gameList.appendChild(b);
    });
  }
  var CSS = [
    '#aipr{position:fixed;inset:0;z-index:2147483640;display:flex;flex-direction:column;align-items:center;justify-content:safe center;gap:6px;padding:calc(env(safe-area-inset-top,0px) + 40px) 22px calc(env(safe-area-inset-bottom,0px) + 18px);box-sizing:border-box;background:#f6f1e6;color:#2b2416;font:16px/1.35 system-ui,sans-serif;text-align:center;touch-action:manipulation;overflow-y:auto}',
    '#aipr[hidden],#aipr [hidden],#aipr-pause[hidden]{display:none!important}',
    '#aipr h2{margin:0;font-size:24px;color:#6b3a86}',
    '#aipr .v{display:flex;flex-direction:column;align-items:center;gap:8px}',
    '#aipr label{font-size:14px;font-weight:700;color:#6a5638;display:flex;flex-direction:column;gap:4px;align-items:center}',
    '#aipr input{font:800 20px system-ui,sans-serif;padding:8px 10px;border:2px solid #c9b48a;border-radius:12px;width:200px;text-align:center;background:#fff;color:#2b2416;box-sizing:border-box}',
    '#aipr-codeIn{width:110px!important;letter-spacing:4px;text-transform:uppercase}',
    '#aipr .row{display:flex;gap:10px;align-items:center}',
    '#aipr .row .small{max-width:260px}',
    '#aipr button{font:800 18px system-ui,sans-serif;padding:11px 18px;border:0;border-radius:14px;color:#fff;background:#4f9a3a;box-shadow:0 4px 0 #2f6a22}',
    '#aipr button:active{transform:translateY(3px);box-shadow:none}',
    '#aipr button:disabled{background:#b8ad95;box-shadow:none}',
    '#aipr button.plain{background:none;box-shadow:none;color:#7d6a4c;font-size:15px;text-decoration:underline;padding:6px}',
    '#aipr .small{margin:0;font-size:13px;color:#8a7658}',
    '#aipr-code{margin:0 0 4px;font:900 40px/1.1 system-ui,sans-serif;letter-spacing:6px}',
    '#aipr ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:3px;min-width:220px}',
    '#aipr li{display:flex;align-items:center;gap:8px;font-size:16px;font-weight:700;background:rgba(255,255,255,.75);border-radius:10px;padding:3px 10px}',
    '#aipr li.off{opacity:.5}',
    '#aipr li i{width:14px;height:14px;border-radius:50%;display:inline-block;flex:none}',
    '#aipr-result{margin:0;font-size:20px;font-weight:800}',
    '#aipr-result:empty,#aipr-err:empty{display:none}',
    '#aipr-result.win{color:#3f8a3a}#aipr-result.lose{color:#c4432f}',
    '#aipr-info,#aipr-err{margin:0;font-size:14px;font-weight:600;color:#6a5638;max-width:300px}',
    '#aipr-err{color:#c4432f}',
    '#aipr-wait{border:none;border-radius:16px;background:#f6f1e6;color:#2b2416;padding:10px 24px 24px}',
    '#aipr-wait::backdrop{background:#21183c88}',
    '#aipr label.sw{flex-direction:row;gap:8px;font-size:15px;color:#2b2416}',
    '#aipr .sws{display:flex;flex-wrap:wrap;justify-content:center;gap:4px 16px}',
    // The host's two buttons share a row (#354), so the game picker adds no height on its side.
    '#aipr .acts{display:flex;flex-wrap:wrap;justify-content:center;gap:8px 10px}',
    '#aipr .acts button{font-size:17px;padding:11px 13px}',
    '#aipr-switchGame{background:#3f8ad8!important;box-shadow:0 4px 0 #2a5f99!important}',
    '#aipr input[type=checkbox]{width:22px;height:22px;padding:0;margin:0;accent-color:#3f8ad8}',
    // A phone on its side (#95): the room in two columns, the code left and everything to
    // tap right, so "Aloita kierros" shows without scrolling even with a full room.
    '@media (orientation:landscape) and (max-height:500px){' +
      '#aipr{gap:4px;padding:calc(env(safe-area-inset-top,0px) + 8px) calc(env(safe-area-inset-right,0px) + 16px) calc(env(safe-area-inset-bottom,0px) + 6px) calc(env(safe-area-inset-left,0px) + 16px)}' +
      '#aipr h2{font-size:20px}' +
      '#aipr-room:not([hidden]){display:grid;grid-template-columns:auto auto;column-gap:28px;row-gap:0;align-items:center;justify-items:center}' +
      '#aipr-room>*{grid-column:2;margin-top:6px}' +
      '#aipr-room>.row{grid-column:1;grid-row:1/span 7;flex-direction:column;gap:2px;margin:0}' +
      '#aipr-room>.row .small{max-width:180px}' +
      '#aipr-code{font-size:32px;margin:0}' +
      '#aipr ul{display:grid;grid-template-columns:repeat(2,minmax(150px,1fr));gap:3px 6px}' +
      '#aipr li{font-size:15px;padding:2px 8px}' +
      '#aipr button.plain{padding:2px 6px}' +
    '}',
    // Joining a friend, and the friends screen over a running game (#1024): a dark sheet at the
    // bottom. Everything is set here again, since the room screen's own look is another.
    '#aipr-in{display:contents}',
    '#aipr.sheet{padding:0;gap:0;justify-content:flex-end;background:rgba(8,9,16,.62);overflow:hidden}',
    '#aipr.sheet #aipr-in{display:block;position:relative;box-sizing:border-box;width:min(480px,100%);max-height:92%;overflow-y:auto;margin:0;padding:18px 18px calc(env(safe-area-inset-bottom,0px) + 20px);border-radius:20px 20px 0 0;background:#1b1e2b;color:#aeb4c8;text-align:left;font:16px/1.35 system-ui,sans-serif}',
    '#aipr.sheet h2{margin:0 90px 10px 0;font:800 22px/1.25 system-ui,sans-serif;color:#fff}',
    '#aipr.sheet h3{margin:18px 0 6px;font:700 14px/1.3 system-ui,sans-serif;color:#aeb4c8;letter-spacing:0;text-transform:none}',
    '#aipr.sheet p{margin:8px 0;color:#aeb4c8;max-width:none}',
    '#aipr.sheet .v{display:block}',
    '#aipr.sheet button{box-shadow:none;border-radius:12px;background:#30354a;color:#fff;font:700 16px/1.2 system-ui,sans-serif;padding:12px 18px;margin:0}',
    '#aipr.sheet button.go{background:#ffb703;color:#1b1e2b}',
    '#aipr.sheet button:disabled{opacity:.5}',
    '#aipr.sheet #aipr-back{position:absolute;top:12px;right:12px;padding:9px 14px;font-size:15px;text-decoration:none}',
    '#aipr.sheet ul{display:block;min-width:0;margin:0;padding:0}',
    '#aipr.sheet li{display:flex;align-items:center;gap:12px;min-height:62px;margin:0;padding:6px 0;border-radius:0;border-top:1px solid #30354a;background:none;color:#fff;font:700 17px/1.25 system-ui,sans-serif;overflow-wrap:anywhere}',
    '#aipr.sheet li:first-child{border-top:0}',
    '#aipr.sheet li .face{flex:none;width:42px;height:42px;border-radius:50%;background:#30354a;color:#fff;display:flex;align-items:center;justify-content:center;font-size:19px}',
    '#aipr.sheet li .who{flex:1;min-width:0}',
    '#aipr.sheet li small{display:block;font:500 14px/1.3 system-ui,sans-serif;color:#aeb4c8}',
    '#aipr.sheet li .fr{padding:8px 10px;font-size:14px}',
    '#aipr.sheet li button.mute{background:none;padding:8px 4px}',
    '#aipr.sheet .ask{background:#30354a;color:#fff;max-width:none;margin:8px 0}',
    '#aipr.sheet .ask button{background:#ffb703;color:#1b1e2b;padding:9px 12px}',
    '#aipr.sheet .ask button.no{background:#1b1e2b;color:#fff}',
    '#aipr.sheet .row{display:flex;gap:10px}',
    '#aipr.sheet input{box-sizing:border-box;border:1px solid #30354a;border-radius:12px;background:#12141d;color:#fff;font:700 18px system-ui,sans-serif;padding:11px 12px}',
    '#aipr.sheet label{flex-direction:row;justify-content:space-between;gap:12px;margin-top:20px;color:#aeb4c8;font:600 14px system-ui,sans-serif}',
    '#aipr.sheet #aipr-name{width:180px;font-size:16px;padding:8px 10px}',
    '#aipr.sheet #aipr-codeIn{flex:1;width:auto!important;min-width:0}',
    '#aipr.sheet #aipr-err{color:#ff8f7d}',
    '#aipr.sheet #aipr-again{width:100%;margin-bottom:8px}',
    '#aipr.sheet #aipr-bigCode{margin:0;color:#fff;font:800 34px/1.2 system-ui,sans-serif;letter-spacing:6px}',
    '#aipr.sheet #aipr-bigCode.wait{font-size:18px;letter-spacing:0;color:#aeb4c8}',
    '#aipr.sheet #aipr-hostPub{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;margin-top:18px;text-align:left}',
    '#aipr.sheet #aipr-hostPub small{display:block;font:500 14px/1.3 system-ui,sans-serif;color:#aeb4c8}',
    '#aipr.sheet #aipr-hostPub b{flex:none;padding:6px 12px;border-radius:99px;background:#12141d;font-size:14px}',
    '#aipr.sheet #aipr-hostPub[aria-checked=true] b{background:#ffb703;color:#1b1e2b}',
    '#aipr-mic{position:fixed;z-index:2147483642;width:52px;height:52px;padding:0;border:0;border-radius:50%;background:rgba(40,30,50,.75);color:#fff;font-size:24px;line-height:52px;text-align:center;box-shadow:0 2px 6px rgba(0,0,0,.35);touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}',
    '#aipr-mic[hidden],#aipr-talk[hidden]{display:none}',
    '#aipr-mic.none{opacity:.45}',
    '#aipr-mic.wait{background:#e0a526}',
    '#aipr-mic.live{background:#d33b2c;transform:scale(1.15)}',
    '#aipr-talk{position:fixed;z-index:2147483642;max-width:60vw;white-space:pre-line;overflow-wrap:anywhere;padding:5px 12px;border-radius:14px;background:rgba(40,30,50,.85);color:#fff;font:700 15px/1.3 system-ui,sans-serif;pointer-events:none}',
    // On its side the athletics events' action buttons fill both edges: the chip goes to the top
    // bar instead, right of the middle, where the games' scores are not.
    '@media (orientation:landscape) and (max-height:500px){' +
      '#aipr-mic.mid{top:calc(env(safe-area-inset-top,0px) + 4px)!important;left:calc(50% + 120px)!important;right:auto!important;width:44px;height:44px;line-height:44px;font-size:20px}' +
      '#aipr-talk.mid{top:calc(env(safe-area-inset-top,0px) + 54px)!important;left:auto!important;right:calc(50% - 164px)!important}' +
      '#stage #aipr-mic.mid{top:4px!important}#stage #aipr-talk.mid{top:54px!important}' +
    '}',
    '#aipr li button.mute{margin-left:auto;padding:0 2px;background:none;box-shadow:none;font-size:18px;line-height:1}',
    // Friends (#324): a small button on each player's row, and the requests above the list.
    '#aipr li .fr{margin-left:auto;font:800 13px system-ui,sans-serif;padding:4px 9px;border-radius:9px;background:#3f8ad8;box-shadow:0 2px 0 #2a5f99;white-space:nowrap}',
    '#aipr li .fr.ok{background:#4f9a3a;box-shadow:0 2px 0 #2f6a22}',
    '#aipr li .fr+button.mute,#aipr li .frs+button.mute{margin-left:6px}',
    '#aipr li .frs{margin-left:auto;font-size:13px;font-weight:700;color:#8a7658;white-space:nowrap}',
    '#aipr-friends{display:flex;flex-direction:column;align-items:center;gap:6px}',
    '#aipr-friends:empty{display:none}',
    '#aipr .ask{display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:center;background:#e8def5;border-radius:12px;padding:6px 10px;font-size:15px;font-weight:700;max-width:320px}',
    '#aipr .ask .who{flex:1 1 auto;text-align:left;min-width:0}',
    '#aipr .ask button{font-size:14px;padding:6px 10px;box-shadow:0 3px 0 #2f6a22}',
    '#aipr .ask button.no{background:#b8ad95;box-shadow:0 3px 0 #8a8270}',
    '#aipr-games{position:fixed;inset:0;z-index:2;display:flex;flex-direction:column;align-items:center;gap:8px;padding:calc(env(safe-area-inset-top,0px) + 40px) 18px calc(env(safe-area-inset-bottom,0px) + 14px);box-sizing:border-box;background:#f6f1e6;overflow-y:auto}',
    '#aipr-games button{width:min(320px,100%);font-size:16px;padding:9px 12px}',
    '#aipr-gameList{display:flex;flex-direction:column;gap:8px;width:min(320px,100%)}',
    '#aipr-watch{position:fixed;left:50%;transform:translateX(-50%);z-index:2147483641;box-sizing:border-box;max-width:calc(100vw - 20px);display:flex;align-items:center;gap:10px;padding:6px 14px;border-radius:16px;background:rgba(30,20,40,.85);color:#fff;text-align:center;font:700 14px/1.3 system-ui,sans-serif;touch-action:manipulation}',
    '#aipr-crown{position:fixed;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top,0px) + 50px);z-index:2147483641;box-sizing:border-box;width:max-content;max-width:calc(100vw - 20px);padding:7px 14px;border-radius:16px;background:rgba(30,20,40,.88);color:#fff;text-align:center;font:700 14px/1.3 system-ui,sans-serif;pointer-events:none}',
    '#aipr-crown[hidden]{display:none}',
    '#aipr-watch[hidden],#aipr-watch [hidden]{display:none}',
    '#aipr-watch small{display:block;font-weight:600;font-size:12px;opacity:.85}',
    '#aipr-watch.me{bottom:calc(env(safe-area-inset-bottom,0px) + 10px);width:max-content;pointer-events:none}',
    '#aipr-watch.host{top:calc(env(safe-area-inset-top,0px) + 50px);width:max-content}',
    '#aipr-watch.small{padding:4px 10px;opacity:.75}',
    '#aipr-watch button{flex:none;font:800 14px system-ui,sans-serif;padding:8px 12px;border:0;border-radius:11px;background:#f2c94c;color:#2b2416}',
    '#aipr-pause{position:fixed;left:16px;right:16px;top:40%;z-index:2147483641;display:flex;flex-direction:column;align-items:center;gap:10px;padding:16px;border-radius:16px;background:rgba(30,20,40,.88);color:#fff;text-align:center;font:700 17px/1.35 system-ui,sans-serif;touch-action:manipulation}',
    '#aipr-pause p{margin:0}',
    '#aipr-pause button{font:800 16px system-ui,sans-serif;padding:9px 16px;border:0;border-radius:12px;background:#f2c94c;color:#2b2416}',
  ].join('\n');
  var HTML =
    '<div id="aipr-in">' +
    '<h2 id="aipr-title"></h2>' +
    '<div class="v" id="aipr-join">' +
      '<button id="aipr-again" class="go" hidden></button>' +
      '<p id="aipr-nobody" hidden></p>' +
      '<h3>Eikö kaveri näy? Kirjoita hänen koodinsa</h3>' +
      '<div class="row"><input id="aipr-codeIn" maxlength="4" placeholder="KOOD" aria-label="Kaverin koodi" autocapitalize="characters" autocomplete="off" enterkeyhint="go"><button id="aipr-joinBtn">Liity</button></div>' +
      '<label>Nimesi <input id="aipr-name" maxlength="16" autocomplete="off" enterkeyhint="done"></label>' +
    '</div>' +
    '<div class="v" id="aipr-host" hidden>' +
      '<div id="aipr-with" hidden><h3>Mukana</h3><ul id="aipr-withList"></ul></div>' +
      '<p id="aipr-hostText"></p>' +
      '<h3 id="aipr-codeText"></h3><p id="aipr-bigCode"></p>' +
      '<button id="aipr-retry" class="go" hidden>Yritä uudelleen</button>' +
      '<button id="aipr-hostPub" type="button" role="switch" hidden><span>🌍 Julkinen peli<small></small></span><b></b></button>' +
    '</div>' +
    '<div class="v" id="aipr-room" hidden>' +
      '<p id="aipr-result"></p>' +
      '<div class="row"><div><p class="small"><b>Huoneen koodi</b></p><p id="aipr-code"></p>' +
        '<p class="small">Kaverit liittyvät tällä koodilla.</p></div></div>' +
      '<ul id="aipr-members"></ul>' +
      '<div id="aipr-friends"></div>' +
      '<p id="aipr-info"></p>' +
      '<div id="aipr-extra"></div>' +
      '<div class="sws"><label class="sw" id="aipr-pubRow" hidden><input type="checkbox" id="aipr-pub">🌍 Julkinen: kuka tahansa voi liittyä</label>' +
      '<label class="sw" id="aipr-voiceRow" hidden><input type="checkbox" id="aipr-voice">🎤 Puhe</label></div>' +
      '<div class="acts"><button id="aipr-switchGame" hidden>🎲 Vaihda peliä</button>' +
      '<button id="aipr-start" hidden>Aloita kierros</button></div>' +
    '</div>' +
    '<p id="aipr-err"></p>' +
    '<button id="aipr-back" class="plain">Takaisin</button>' +
    '</div>' +
    '<div id="aipr-games" hidden><h2>🎲 Vaihda peliä</h2><p class="small">Huone ja kaverit pysyvät mukana. Valitse seuraava peli.</p>' +
      '<div id="aipr-gameList"></div><button id="aipr-gamesClose" class="plain">Takaisin</button></div>';

  // Like back.js: the game never sees a touch or a key meant for the room screen.
  function shield(e) {
    ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchend', 'touchmove', 'mousedown', 'mouseup', 'click', 'keydown', 'keyup']
      .forEach(function (type) { e.addEventListener(type, function (ev) { ev.stopPropagation(); }, { passive: true }); });
  }
  var cssIn = false;
  function addCss() {
    if (cssIn) return;
    cssIn = true;
    var style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
  }
  function build() {
    if (root) return;
    addCss();
    root = document.createElement('div');
    root.id = 'aipr'; root.hidden = true; root.innerHTML = HTML;
    var pause = document.createElement('div');
    pause.id = 'aipr-pause'; pause.hidden = true;
    pause.innerHTML = '<p id="aipr-pauseText"></p><button id="aipr-goOn" hidden>Jatka ilman heitä</button>';
    document.body.appendChild(root);
    document.body.appendChild(pause);
    var watch = document.createElement('div');
    watch.id = 'aipr-watch'; watch.hidden = true;
    watch.innerHTML = '<span></span><button type="button">Aloita uusi kierros</button>';
    document.body.appendChild(watch);
    el.watch = watch; el.watchText = watch.firstChild; el.watchNew = watch.lastChild;
    el.watchNew.addEventListener('click', function (e) { e.stopPropagation(); if (Date.now() - watchOpened > 1000) restart(); });
    watch.addEventListener('click', function () { if (watch.className === 'host small') { watchOpened = Date.now(); renderWatch(); } });
    shield(root); shield(pause); shield(watch);
    ['title', 'join', 'name', 'again', 'nobody', 'codeIn', 'joinBtn', 'host', 'with', 'withList', 'hostText', 'codeText', 'bigCode', 'retry', 'hostPub', 'pubRow', 'pub', 'voiceRow', 'voice', 'room', 'result', 'code', 'members', 'friends', 'info', 'extra', 'start', 'switchGame', 'games', 'gameList', 'gamesClose', 'err', 'back', 'pauseText', 'goOn']
      .forEach(function (k) { el[k] = document.getElementById('aipr-' + k); });
    el.pause = pause;
    el.joinBtn.addEventListener('click', joinTyped);
    el.again.addEventListener('click', function () { var a = awayRound(); if (a) { takeName(); detachSolo(); enter(a.code, false, false, true); } });
    el.codeIn.addEventListener('keydown', function (e) { if (e.key === 'Enter') joinTyped(); });
    el.start.addEventListener('click', startRound);
    el.switchGame.addEventListener('click', function () { choosing = true; render(); });
    el.gamesClose.addEventListener('click', function () { choosing = false; render(); });
    el.pub.addEventListener('change', function () { setPub(el.pub.checked); });
    el.hostPub.addEventListener('click', function () { setPub(!net.pub); });
    el.retry.addEventListener('click', function () { openSolo(localPlay); });
    el.name.addEventListener('change', takeName);
    el.back.addEventListener('click', function () {
      if (quick) return show(false);
      if (net.on) return leave();
      var menu = !fromChip;
      show(false);
      if (menu) fire('menu');
    });
    el.goOn.addEventListener('click', goOn);
    el.voice.addEventListener('change', function () { setVoice(el.voice.checked); });
  }
  function takeName() {
    var n = cleanName(el.name.value);
    if (n && n !== myName()) save(NAME, n);
    findFid();
  }
  function setPub(on) {
    net.pub = on;
    if (net.joined && !localPlay) keepHere(); // a game of one's own is not come back to after a reload
    tellList();
    render();
  }
  function joinTyped() {
    takeName();
    var code = el.codeIn.value.trim().toUpperCase();
    if (!/^[A-Z]{4}$/.test(code)) { el.err.textContent = 'Koodissa on neljä kirjainta.'; return; }
    detachSolo();
    enter(code, false);
  }

  var shown = false;
  function show(on) {
    build();
    shown = on;
    if (!on) quick = fromChip = choosing = false;
    root.hidden = !on;
    if (on) el.name.value = myName();
    render();
    tellChip();
    tellList();
    tellFit();
  }
  function tellChip() {
    if (SHELL && SHELL.chip) SHELL.chip(VOICE_AT, script.getAttribute('data-voice') !== 'off' && !(shown && overGame()));
  }
  function showRoom() { quick = false; show(true); }
  // The chip's "Kaverit" (#1024): who may join the game that is running, and how; with no game
  // running, the same join screen as the game's own button opens.
  function showFriends() {
    if (shown) return;
    net.error = '';
    if (localPlay || net.on) {
      quick = true;
      if (!net.on) openSolo(localPlay);
    } else fromChip = true;
    show(true);
  }
  function overGame() { return quick && !!(localPlay || net.on); }

  function render() {
    if (SHELL_MODE) return shellChanged();
    renderVoice();
    if (!root) return;
    el.err.textContent = net.on ? '' : net.error;
    hookFriends();
    renderPause();
    renderWatch();
    if (!shown) return;
    var over = overGame(), lobby = net.on && !over;
    root.className = lobby ? '' : 'sheet';
    el.title.textContent = over ? 'Kaverit voivat liittyä' : lobby ? '👥 Kavereiden kanssa' : 'Liity kaverin peliin';
    el.host.hidden = !over;
    el.back.className = lobby ? 'plain' : '';
    el.back.textContent = lobby ? 'Poistu huoneesta' : 'Sulje';
    if (over) { el.join.hidden = el.room.hidden = el.games.hidden = true; return renderHost(); }
    readGames();
    renderGames();
    el.join.hidden = net.on;
    el.room.hidden = !net.on;
    if (!net.on) { var a = awayRound(); el.again.hidden = !a; if (a) el.again.textContent = '↩ Palaa kierrokseen ' + a.code; return; }
    if (el.code.textContent !== net.code) el.code.textContent = net.code;
    el.result.textContent = net.result;
    el.result.className = net.resultClass || '';
    renderMembers(el.members);
    el.info.before(el.friends);
    renderFriends();
    var online = net.members.filter(function (m) { return m.on; }).length, info;
    if (!net.connected) info = 'Yhdistetään…';
    else if (net.host) {
      info = online < MIN ? 'Odotetaan kavereita…'
        : online < MAX ? online + ' pelaajaa.'
        : online === MOST && MAX === MOST ? MAX + ' pelaajaa – huone on täynnä.'
        : online === MAX ? MAX + ' pelaajaa. Seuraavat pääsevät katsomaan.'
        : online + ' paikalla – ' + MAX + ' pelaa kerrallaan, muut katsovat.';
    } else info = net.wait ? 'Kierros on käynnissä – pääset mukaan seuraavaan.' : hostName() + ' valitsee seuraavan pelin ja aloittaa kierroksen…';
    if (net.note) info += ' ' + net.note;
    el.info.textContent = info;
    el.pubRow.hidden = !net.host;
    el.pub.checked = net.pub;
    el.voiceRow.hidden = !RTC_UI;
    el.voice.checked = voice.on;
    el.switchGame.hidden = !net.host || !net.connected || racing() || eligibleGames().length < 2;
    el.start.hidden = !net.host;
    el.start.disabled = online < MIN || !net.connected;
    el.start.textContent = net.played ? 'Uusi kierros' : 'Aloita kierros';
  }
  function renderMembers(list) {
    list.textContent = '';
    net.members.forEach(function (m, i) {
      var li = document.createElement('li'), dot = document.createElement('i');
      dot.style.background = COLORS[i % COLORS.length];
      li.appendChild(dot);
      li.appendChild(document.createTextNode((m.id === net.hostId ? '👑 ' : '') + m.name + (m.id === net.me ? ' (sinä)' : '') + (m.on ? '' : ' – ei yhteyttä')));
      if (!m.on) li.className = 'off';
      var fb = friendButton(m);
      if (fb) li.appendChild(fb);
      // A player whose voice this phone can hear: a tap mutes them here (#322).
      var vp = voice.peers[m.id];
      if (voice.on && vp && vp.on && m.id !== net.me) {
        var mute = document.createElement('button');
        mute.className = 'mute'; mute.type = 'button';
        mute.textContent = voice.muted[m.id] ? '🔇' : '🔊';
        mute.setAttribute('aria-label', voice.muted[m.id] ? 'Kuuntele' : 'Mykistä');
        mute.addEventListener('click', function () { toggleMute(m.id); });
        li.appendChild(mute);
      }
      list.appendChild(li);
    });
  }
  // Over a running game (#1024): who is in, the code, and the switch that lets anyone in.
  function renderHost() {
    var F = friendsLib(), known = !!(F && F.state && F.state.friends.length), ready = net.on && confirmed;
    el.with.hidden = net.members.length < 2;
    if (!el.with.hidden) renderMembers(el.withList);
    el.with.after(el.friends);
    renderFriends();
    el.hostText.textContent = net.members.length >= MOST ? 'Peli on täynnä.' : 'Kaverisi näkevät, että pelaat, ja voivat liittyä.';
    el.hostText.hidden = !known && net.members.length < MOST;
    el.codeText.textContent = known ? 'Joku muu? Hän kirjoittaa tämän koodin' : 'Kaveri kirjoittaa tämän koodin';
    el.bigCode.textContent = ready ? net.code : net.on ? 'Yhdistetään…' : 'Koodia ei saatu.';
    el.bigCode.className = ready ? '' : 'wait';
    if (ready) codeShown = true;
    el.retry.hidden = net.on;
    // A world that is the player's own save is never public.
    el.hostPub.hidden = !net.host || !net.on || OWN_WORLD.test(GAME);
    el.hostPub.disabled = !ready || !net.connected;
    el.hostPub.setAttribute('aria-checked', String(net.pub));
    el.hostPub.querySelector('small').textContent = net.pub ? 'Kuka tahansa voi liittyä' : 'Vain kaverit ja koodin saaneet';
    el.hostPub.lastChild.textContent = net.pub ? 'Päällä' : 'Pois';
  }
  // ---- Friends on the room screen (#324) ----
  var askName = '', askRow = null, friendNote = '', friendsSig = '';
  function friendButton(m) {
    var F = friendsLib();
    if (!F || !m.fid || m.id === net.me) return null;
    var st = F.status(m.fid);
    if (st === 'me') return null;
    // A request from this player is answered in its own row under the list.
    if (st === 'friend' || st === 'asked' || st === 'asks') {
      var s = document.createElement('span');
      s.className = 'frs';
      s.textContent = st === 'friend' ? '👫 Kaveri' : st === 'asked' ? 'Pyydetty' : 'Pyytää kaveriksi';
      return s;
    }
    var b = document.createElement('button');
    b.className = 'fr';
    b.textContent = '➕ Kaveriksi';
    b.addEventListener('click', function () {
      if (!cleanName(load(NAME, '')) || F.nameNote()) { askName = m.fid; friendNote = ''; return render(); }
      b.disabled = true;
      F.ask(m.fid).then(function (r) { r.pid = m.fid; friendResult(r); });
    });
    return b;
  }
  // A phone that took a nickname in the room joins again on a new connection, so the room
  // learns its friend id (and nickname) and the others get "➕ Kaveriksi" for it. The room keeps
  // only the newest connection of a phone; the old one's close is ignored (net.ws has moved on).
  function rejoinWithFid() {
    findFid();
    (fidWait || Promise.resolve()).then(function () { if (net.on && net.ws && myFid) { net.ws = null; connect(); } });
  }
  function friendResult(r) {
    // The nickname is not usable (rejected meanwhile): open the row for a new one.
    var F = friendsLib();
    // (Or taken by another phone: the same.)
    if ((r.status === 403 || r.name) && F && F.nameNote()) { askName = r.pid || true; askRow = null; friendNote = ''; return render(); }
    friendNote = F ? F.friendError(r) : '';
    render();
  }
  function renderFriends() {
    var box = el.friends, F = friendsLib();
    var st = F && net.on ? F.state : null;
    // Drawn again only when something in it changed, so a half-typed nickname keeps its focus.
    var sig = JSON.stringify([!!F && net.on, F && F.titles, askName, friendNote, st && st.requests,
      net.members.map(function (m) { return m.fid || ''; })]);
    if (sig === friendsSig) return;
    friendsSig = sig;
    box.textContent = '';
    if (!F || !net.on) return;
    if (askName) {
      // Kept between draws, so what is typed stays while the screen redraws.
      if (!askRow) {
        var input = document.createElement('input'), ok = document.createElement('button');
        askRow = document.createElement('div');
        askRow.className = 'ask';
        // A rejected or taken nickname says so; with none, the row only asks for one.
        askRow.appendChild(document.createTextNode(F.nameNote() || 'Nimimerkkisi kavereille:'));
        input.maxLength = 16; input.placeholder = 'Nimimerkki'; input.style.width = '150px';
        ok.textContent = 'Pyydä';
        ok.addEventListener('click', function () {
          if (!cleanName(input.value)) return;
          var pid = askName;
          ok.disabled = true;
          var v = cleanName(input.value);
          // Only once the server took the name: then join again with the friend id, and ask.
          F.setName(v).then(function (r) {
            if (!r.ok) { ok.disabled = false; friendNote = F.nameError(r, v); render(); return; }
            askName = ''; askRow = null; friendNote = '';
            rejoinWithFid();
            return pid === true ? render() : F.ask(pid).then(friendResult);
          });
        });
        askRow.appendChild(input); askRow.appendChild(ok);
      }
      box.appendChild(askRow);
    }
    if (friendNote) {
      var n = document.createElement('p'); n.className = 'small'; n.textContent = friendNote; box.appendChild(n);
    }
    if (!st) return;
    st.requests.forEach(function (q) {
      var row = document.createElement('div'), yes = document.createElement('button'), no = document.createElement('button');
      row.className = 'ask';
      var who = document.createElement('span'); who.className = 'who'; who.textContent = q.name + ' haluaa kaveriksi';
      yes.textContent = 'Hyväksy'; no.textContent = 'Ei'; no.className = 'no';
      yes.addEventListener('click', function () { yes.disabled = no.disabled = true; F.answer(q.pid, true).then(friendResult); });
      no.addEventListener('click', function () { yes.disabled = no.disabled = true; F.answer(q.pid, false).then(friendResult); });
      row.appendChild(who); row.appendChild(yes); row.appendChild(no);
      box.appendChild(row);
    });
  }
  // The friends playing now, on the join screen. `menu` is the game's own friends menu, which knows
  // whether a round would be lost by leaving (public/lib/pelikaverit-1); a game may have none.
  function playingFriends(F, menu) {
    var section = document.createElement('div'), list = document.createElement('ul');
    section.id = 'aipr-playing';
    section.appendChild(list);
    el.join.insertBefore(section, el.nobody);
    var wait = document.createElement('dialog');
    wait.id = 'aipr-wait';
    wait.innerHTML = '<p>Yhdistetään peliin…</p><button>Peruuta</button>';
    root.appendChild(wait);
    var source, lastRows, message = '';
    // A setup-only game has no round to abandon. The modal blocks new banner taps.
    function active() { return shown && !net.on && !overGame() && wait.open && !document.hidden && (!menu || menu.current(source)); }
    function finish(note) {
      if (!source) return;
      if (menu) menu.finish(source);
      else clearTimeout(source.timer);
      source = null;
      wait.close();
      flow.cancel();
      el.err.textContent = message = note || '';
      if (message) el.err.scrollIntoView({block:'nearest'});
    }
    var flow = F.joinFlow(active, function (note) { if (note) finish(note); }, draw);
    wait.querySelector('button').onclick = function () { finish(); };
    wait.oncancel = function () { finish(); };
    window.addEventListener('pagehide', function () { finish(); });
    window.addEventListener('offline', draw);
    document.addEventListener('visibilitychange', function () { if (document.hidden) finish(); });

    function eligible(f) { return F.canJoin(f, F.latest(f.game)); }
    function join(f) {
      if (source || F.answeringBanner) return;
      var attempt = menu ? menu.begin() : {};
      if (!attempt) return;
      source = attempt;
      if (!menu) attempt.timer = setTimeout(function () {
        if (source === attempt) finish('Yhteyttä ei saatu. Kokeile uudelleen.');
      }, 90000);
      takeName();
      wait.showModal();
      F.refresh(true).then(function (state) {
        if (source !== attempt) return;
        var target = state && state.friends.find(function (p) {
          return p.pid === f.pid && p.game === f.game && p.version === f.version &&
            p.solo === f.solo && (p.solo || p.room === f.room);
        });
        if (!active() || !target || !eligible(target)) return finish('Peliin ei pääse. Yritä uudelleen.');
        // The shared watch owns the deadline from here, as in the Pelit menu.
        clearTimeout(attempt.timer);
        flow.start(target);
      });
    }
    function draw() {
      if (source && (!active() || !navigator.onLine)) finish();
      if (!shown || net.on || overGame()) { message = ''; return; }
      flow.check();
      if (message) el.err.textContent = message;
      var rows = navigator.onLine && F.state ? F.state.friends.filter(function (f) { return f.now && f.game; }) : [];
      var key = JSON.stringify(rows.map(function (f) {
        return [f.pid, f.name, F.doing(f), f.game, f.version, f.solo, f.phase, f.ready, f.room, eligible(f)];
      }));
      if (key === lastRows) return;
      lastRows = key;
      section.hidden = !rows.length;
      list.replaceChildren();
      rows.forEach(function (f) {
        var row = document.createElement('li'), label = document.createElement('span'), face = document.createElement('span');
        face.className = 'face'; face.textContent = Array.from(f.name)[0] || '?';
        row.appendChild(face);
        label.className = 'who';
        label.textContent = f.name;
        var game = document.createElement('small');
        game.textContent = F.doing(f) + (f.solo || f.room ? '' : ' – ei vielä aloittanut');
        label.appendChild(game);
        row.appendChild(label);
        if (eligible(f)) {
          var button = document.createElement('button');
          button.className = 'go'; button.textContent = 'Liity';
          button.onclick = function () { join(f); };
          row.appendChild(button);
        }
        list.appendChild(row);
      });
    }
    return draw;
  }

  // Says that nobody plays only when this phone knows it; until then it is still looking.
  var lookedAt = 0;
  function renderNobody() {
    if (!root || !shown || net.on || overGame()) { lookedAt = 0; return; }
    lookedAt = lookedAt || Date.now();
    var F = friendsLib(), playing = F ? F.playing : null, list = document.getElementById('aipr-playing');
    el.nobody.hidden = !!list && !list.hidden;
    el.nobody.textContent = !navigator.onLine ? 'Ei verkkoyhteyttä.'
      : playing !== null && playing !== undefined ? 'Kukaan kaveri ei pelaa juuri nyt. Aloita itse peli, niin kaverit voivat liittyä siihen.'
      : Date.now() - lookedAt < 8000 ? 'Haetaan kavereita…' : 'Kavereita ei saatu haettua. Voit liittyä koodilla.';
  }

  // The game's own friends button (#1024): the same words in every game, without a new version of
  // each. A game may write the text itself: words about friends become these (Vain ylös), and what
  // the button does just now stays as the game wrote it ("▶ Pelaa yhdessä: …", Kirkkis).
  var text = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent');
  function write(node, words) { if (text.get.call(node) !== words) text.set.call(node, words); }
  function paintDoor(b) {
    var F = friendsLib(), grey = !b.aiPelitOwn && !!(F && F.playing === 0);
    write(b, b.aiPelitOwn || '👥 Liity kaverin peliin');
    b.style.filter = grey ? 'grayscale(1)' : '';
    b.style.opacity = grey ? '.5' : '';
  }
  function paintDoors() {
    var any = false;
    ['multi', 'friends', 'kaverit'].forEach(function (id) {
      var b = document.getElementById(id);
      if (!b || !/^(BUTTON|A)$/.test(b.tagName)) return;
      any = true;
      if (!Object.prototype.hasOwnProperty.call(b, 'textContent')) {
        Object.defineProperty(b, 'textContent', { configurable: true, get: function () { return text.get.call(b); }, set: function (words) {
          b.aiPelitOwn = /^[^a-zäö]*(pelaa )?kaver/i.test(words) ? '' : String(words);
          paintDoor(b);
        } });
      }
      paintDoor(b);
    });
    if (any) ['go', 'solo', 'play', 'aloita'].forEach(function (id) {
      var b = document.getElementById(id);
      if (b && /^\s*Pelaa yksin\s*$/.test(b.textContent)) b.textContent = 'Pelaa';
    });
  }

  var watchingFriends = false, hooked = false, drawPlaying;
  function hookFriends() {
    var F = friendsLib();
    if (!F) return renderNobody();
    if (!hooked) { hooked = true; F.on(function () { paintDoors(); render(); }); }
    if (root && !drawPlaying && F.joinFlow) drawPlaying = playingFriends(F, window.AiPelitGameFriends);
    if (drawPlaying) drawPlaying();
    renderNobody();
    var want = !!(shown && (net.on || drawPlaying));
    var mode = want && (net.on || overGame() ? 'lobby' : 'setup');
    if (mode !== watchingFriends) {
      watchingFriends = mode;
      F.watch(want, undefined, false, null, mode === 'setup');
    }
  }
  window.addEventListener('aipelitkaverit', function () { hookFriends(); paintDoors(); render(); });

  // On a watcher: whom it follows. On the host: who watches, with a button for a new round; whole
  // for ten seconds after somebody new came, then a small one that a tap opens again.
  var watchShown = '', watchOpened = 0, watchSeen = '';
  function renderWatch() {
    if (!root) return;
    var text = '', small = '', cls = '';
    if (watchAs && net.on && !shown) {
      var f = net.round && net.round.players.filter(function (p) { return p.id === watchAs; })[0];
      cls = 'me'; text = previewView && (!net.connected || !hostOn()) ? 'Yhteys katkesi…' : '👀 Katsot: ' + (f ? f.name : 'peliä'); small = 'Pääset mukaan seuraavaan kierrokseen.';
    } else if (!shown) {
      var who = watchingNow(), ids = who.map(function (m) { return m.id; });
      if (ids.some(function (id) { return watchSeen.indexOf(id) < 0; })) watchOpened = Date.now();
      watchSeen = ids.join();
      if (who.length) {
        var open = Date.now() - watchOpened < 10e3;
        cls = open ? 'host' : 'host small';
        text = !open ? '👀 ' + who.length : '👀 ' + (who.length === 1 ? who[0].name + ' katsoo' : who.length + ' katsoo');
      }
    }
    var fresh = cls === 'host' && canRestart(), k = cls + text + fresh;
    if (k === watchShown) return offButtons();
    watchShown = k;
    el.watch.style.top = '';
    el.watch.hidden = !text;
    el.watch.className = cls;
    el.watchText.textContent = text;
    if (small) { var s = document.createElement('small'); s.textContent = small; el.watchText.appendChild(s); }
    el.watchNew.hidden = !fresh;
    offButtons();
  }
  // The host's bar moves below a button of the game it would cover (#1024): a tap meant for "Ohita"
  // must not start a new round.
  function offButtons() {
    if (el.watch.hidden || el.watch.className.indexOf('host') !== 0) return;
    var all = document.querySelectorAll('button,[role="button"]');
    for (var again = 0; again < 3; again++) {
      var bar = el.watch.getBoundingClientRect(), low = 0;
      all.forEach(function (b) {
        if (b.closest(OWN)) return;
        var r = b.getBoundingClientRect();
        if (!r.width || r.left >= bar.right || r.right <= bar.left || r.top >= bar.bottom || r.bottom <= bar.top) return;
        if (getComputedStyle(b).visibility !== 'hidden') low = Math.max(low, r.bottom);
      });
      if (!low || low + 6 + bar.height > window.innerHeight * .6) return;
      el.watch.style.top = low + 6 + 'px';
    }
  }

  var pauseShown = '';
  function renderPause() {
    if (!root) return; // nothing drawn yet: the room screen has not been opened on this page
    var text = '', canGoOn = false;
    if (needs && net.host && net.on) tellPause();
    if (net.on && racing() && !shown) {
      var names = waitingFor();
      if (!net.connected) text = 'Yhteys katkesi – yhdistetään…';
      else if (!net.host && !hostOn()) text = '⏸ Odotetaan, että ' + hostName() + ' palaa…';
      else if (names.length) { text = '⏸ Odotetaan: ' + names.join(', '); canGoOn = net.host; }
    }
    var k = text + canGoOn;
    if (k === pauseShown) return;
    pauseShown = k;
    el.pause.hidden = !text;
    el.pauseText.textContent = text;
    el.goOn.hidden = !canGoOn;
    el.goOn.textContent = needs ? 'Ohita vuoro' : 'Jatka ilman heitä';
  }


  // ---- The room page (#388) ----
  // On /huone/ this file keeps the room's one WebSocket and the voice calls; the game in the
  // page's frame talks through it as if through its own socket (open() gives it one). A game that
  // loads in the frame again with the same address gets the same connection, told again who this
  // phone is and who is in the room. Another address (the host's next game, or a new nickname)
  // connects anew; the calls stay up meanwhile, since their sound goes straight between the phones.
  var sh = { ws: null, url: '', v: null, you: '', peers: '', grace: 0, watchers: [] };
  function shellChanged() {
    sh.watchers = sh.watchers.filter(function (w) {
      // A frame that loaded the next game keeps its window but not its document: let go of the
      // old game's watcher, or it would be called, and kept, for as long as the room lasts.
      try { if (w.win.closed || w.win.document !== w.doc) return false; w.fn(); return true; } catch (e) { return false; }
    });
  }
  function vcall(v, k, e) { try { var f = v[k]; if (f) f(e); } catch (err) { setTimeout(function () { throw err; }); } }
  function vopen(v) { if (v.readyState !== 0 || sh.v !== v) return; v.readyState = 1; vcall(v, 'onopen', {}); }
  function vsend(v, data) { if (v.readyState === 1 && sh.v === v) vcall(v, 'onmessage', { data: data }); }
  function vclose(v, code, reason) {
    if (v.readyState === 3) return;
    v.readyState = 3;
    if (sh.v === v) sh.v = null;
    vcall(v, 'onclose', { code: code, reason: reason || '' });
  }
  function shellDrop(reason) {
    var ws = sh.ws;
    sh.ws = null; sh.url = ''; sh.you = ''; sh.peers = '';
    net.ws = null; net.connected = false;
    if (ws) try { ws.close(1000, reason); } catch (e) {}
  }
  function shellConnect(url) {
    var ws;
    try { ws = new WebSocket(url); } catch (e) { if (sh.v) vclose(sh.v, 1006, ''); return; }
    sh.ws = ws; sh.url = url; net.ws = ws;
    ws.onopen = function () {
      if (sh.ws !== ws) return;
      net.connected = true;
      if (sh.v) vopen(sh.v);
      shellChanged();
    };
    ws.onmessage = function (e) {
      if (sh.ws !== ws) return;
      if (e.data === '_pong') { if (sh.v) vsend(sh.v, e.data); return; } // the game measures (#875)
      var m;
      try { m = JSON.parse(e.data); } catch (err) { return; }
      if (!m || typeof m !== 'object') return;
      if (m.t === '_rtc') return onRtc(m); // the calls are this page's
      if (m.t === 'you') { sh.you = e.data; net.me = m.id; voiceAgain(); }
      if (m.t === 'peers') {
        sh.peers = e.data;
        net.members = Array.isArray(m.members) ? m.members : [];
        net.hostId = m.host; net.online = {};
        net.members.forEach(function (x) { if (x.on) net.online[x.id] = true; });
        voiceSync();
      }
      if (sh.v) vsend(sh.v, e.data);
      if (m.t === 'peers') shellChanged();
    };
    ws.onclose = function (e) {
      if (sh.ws !== ws) return;
      sh.ws = null; sh.url = ''; sh.you = ''; sh.peers = '';
      net.ws = null; net.connected = false;
      if (sh.v) vclose(sh.v, e.code, e.reason);
      shellChanged();
    };
  }
  function makeShell() {
    var api = window.AiPelitRoomShell = {
      rtc: RTC, voice: voice,
      // A socket for the game in the frame (win), on the room's WebSocket address.
      open: function (url) {
        var code = (new URL(url).pathname.match(/\/([A-Z]{4})$/) || [])[1] || '';
        clearTimeout(sh.grace);
        if (sh.v) { var old = sh.v; sh.v = null; old.readyState = 3; }
        if (code !== net.code) { shellDrop('Toinen huone'); voiceReset(); net.members = []; net.me = ''; net.code = code; }
        net.on = true;
        var v = {
          readyState: 0, onopen: null, onmessage: null, onclose: null,
          send: function (text) { if (sh.v === v && sh.ws && sh.ws.readyState === 1) sh.ws.send(text); },
          close: function () {
            if (v.readyState === 3) return;
            v.readyState = 3;
            if (sh.v !== v) return;
            // The game moves on (a switch, a reload): the room waits a while for its next page.
            sh.v = null;
            sh.grace = setTimeout(function () { if (!sh.v) { shellDrop('Poistui'); voiceReset(); net.on = false; shellChanged(); } }, 30e3);
          },
        };
        sh.v = v;
        if (sh.ws && sh.url === url) {
          // Same address: this connection again, with who this phone is and who is in the room.
          if (sh.ws.readyState === 1) setTimeout(function () {
            vopen(v);
            if (sh.you) vsend(v, sh.you);
            if (sh.peers) vsend(v, sh.peers);
          });
        } else {
          shellDrop('Vaihdetaan peliä');
          shellConnect(url);
        }
        if (api.onroom) try { api.onroom(code); } catch (e) {}
        shellChanged();
        return v;
      },
      // The game left the room (rooms.js leave()): the room page gives way to it.
      left: function (why) {
        clearTimeout(sh.grace);
        if (sh.v) { sh.v.readyState = 3; sh.v = null; }
        shellDrop('Poistui');
        net.on = false;
        voiceReset();
        shellChanged();
        if (api.onleft) setTimeout(function () { try { api.onleft(why || ''); } catch (e) {} });
      },
      // The room page's frame redraws the room screen when the calls change.
      watch: function (win, fn) { sh.watchers.push({ win: win, doc: win.document, fn: fn }); },
      get watching() { return sh.watchers.length; },
      setVoice: setVoice, toggleMute: toggleMute, press: press, release: release, replay: replay,
      // The game in the frame says where its 🎤 sits and whether it has one (#394).
      chip: function (at, on) { chipWant = { at: at, on: on }; renderVoice(); },
      get state() {
        return {
          on: net.on, code: net.code, me: net.me, host: net.hostId, connected: net.connected,
          members: net.members.map(function (m, i) {
            var p = voice.peers[m.id];
            return { id: m.id, name: m.name, on: !!m.on, color: COLORS[i % COLORS.length],
              talking: !!(p && p.talking && live(p) && !voice.muted[m.id] && Date.now() - p.talkAt < 60e3),
              muted: !!voice.muted[m.id] };
          }),
          voice: { on: RTC && voice.on, pressed: voice.pressed, talking: voice.talking,
            calls: Object.keys(voice.peers).filter(function (id) { return live(voice.peers[id]); }).length,
            err: voice.err && Date.now() - voice.errAt < 3000 ? voice.err : '' },
        };
      },
    };
  }
  if (SHELL_MODE) {
    makeShell();
    setInterval(renderVoice, 250);
    setInterval(voiceSync, 3000);
    return;
  }
  // In the room page's frame: the room screen follows the page's calls, and a page that goes
  // (the next game loads) lets go of its socket at once.
  if (SHELL) {
    // The page calls this four times a second: the chip follows each time, the room screen only
    // when what it shows of the calls changed, so its buttons are not replaced under a finger.
    var shellKey = '';
    try {
      SHELL.watch(window, function () {
        var k = JSON.stringify([voice.on, Object.keys(voice.peers).map(function (id) { return id + (voice.peers[id].on ? 1 : 0); }).sort(),
          Object.keys(voice.muted).sort()]);
        if (k === shellKey) return renderVoice();
        shellKey = k;
        render();
      });
    } catch (e) {}
    window.addEventListener('pagehide', function () { if (net.ws) try { net.ws.close(1000, 'Vaihdetaan peliä'); } catch (e) {} });
    tellChip();
  }

  // ---- The API ----
  window.AiPelitRooms = {
    // on(type, fn): 'start' ({round, players: [{id, name}], host, over}), 'message' (msg, fromId),
    // 'peers' (members), 'hello' (id; host: a phone in the round is back, send it the round; the id
    // may also be a phone's that is not in the round but watches it: send it the round the same),
    // 'continue' (ids; host: the computer takes these players), 'back' (id; host: a player the
    // computer had is back), 'skip' (ids; host, a game played in turns: skip the turn of these
    // away players), 'lobby' (the host lost or ended the round; stop it), 'leave' (reason; out of
    // the room), 'menu' (the room screen is closed; show the game's menu).
    on: function (type, fn) { (handlers[type] = handlers[type] || []).push(fn); return this; },
    open: function () { if (!net.on) net.error = ''; quick = fromChip = false; show(true); },
    // The chip's "Kaverit" (back.js, #1024): the running game's code and who is in, or joining.
    friends: showFriends,
    // The old name, which published games' own menus call (lib/pelikaverit-1).
    invite: showFriends,
    // A room with nothing running yet, this phone its host. No button makes one any more (#1024):
    // for the tests of the games' own room play.
    create: function () { build(); takeName(); enter(newCode(), true); },
    leave: function () { if (net.on) leave(); else if (shown) { show(false); fire('menu'); } },
    // Going up to the shelf is an intentional departure only when this phone is alone.
    leaveIfAlone: function () {
      if (localPlay) return detachSolo();
      if (net.on && net.members.length === 1 && net.members[0].id === net.me) leave();
    },
    // Host: to every other phone, or to one id. A guest: to the host.
    send: function (msg, to) { var m = Object.assign({}, msg); if (to && net.host) m.to = to; sendRaw(m); },
    // Host: to every phone in the round, and only to them. Each phone confirms it; one that has
    // not (away, or a page reloading just now) gets it again when it says hello.
    deliver: function (msg) {
      if (!net.host || !net.round) return;
      var o = { round: net.round.id, players: net.round.players, msg: msg, n: ++net.sent };
      net.round.players.forEach(function (p) {
        if (p.id === net.me) return;
        (net.owed[p.id] = net.owed[p.id] || []).push(o);
        if (net.online[p.id]) sendRaw(Object.assign({}, msg, { to: p.id, _d: o.n, _r: o.round }));
        copyToWatchers(msg, p.id);
      });
    },
    // Host: the round is over. Phones in it that come back later still get it (as over).
    endRound: function () { if (net.host && net.round) { endWatch(); net.round.over = true; update(); } },
    // Host: end the round now and take every phone back to the room screen (#392). The chip's
    // menu in back.js offers it while canStop is true.
    stopRound: function () { return stopRound(); },
    // Host: this round ends and a new one starts with everybody here, also from a round of one's own
    // that somebody joined (#1024). In the chip's menu while canRestart is true.
    restart: function () { restart(); },
    get canRestart() { return canRestart(); },
    get canStop() { return !!(net.host && net.on && net.connected && racing()); },
    // After the game's own end screen: the room screen again, with a result line if given.
    backToRoom: function (text, className) {
      if (!net.on) return;
      if (watchAs) return reloadPage();
      if (net.host) endWatch();
      if (net.round) net.round.over = true;
      forgetAway(net.code);
      net.result = text || ''; net.resultClass = className || '';
      showRoom();
    },
    // A line of the game's own under the player list ("Seuraavaksi etsii Aino.").
    note: function (text) { net.note = text || ''; render(); },
    // The game's own element under the player list, shown while this phone is in a room (Hiihto
    // v3's course and style); null takes it away. The game keeps it up to date.
    extra: function (node) { build(); el.extra.textContent = ''; if (node) el.extra.appendChild(node); },
    // True the first time it is asked for this round on this tab, so a result heard twice (or
    // again after a reload) is saved once.
    once: function (round) {
      if (watchAs) return false;
      ended = String(round);
      var key = net.code + ':' + round, seen = sload(COUNTED, []);
      if (seen.indexOf(key) >= 0) return false;
      seen.push(key); ssave(COUNTED, seen.slice(-20));
      return true;
    },
    get inRoom() { return net.on; },
    get isHost() { return net.on && net.host; },
    get joined() { return confirmed; },
    get inFrame() { return !!SHELL; },
    get watchingSolo() { return previewRoom && !localPlay; },
    get instance() { return instance; },
    get soloSession() { return localPlay; },
    get soloPhase() {
      if (net.on && net.members.length >= MOST) return 'full';
      if (net.on && net.joined && !confirmed) return 'away';
      return atResults ? 'results' : 'play';
    },
    get pictureBusy() { return !net.connected || net.ws.bufferedAmount > 64000; },
    get streaming() { return localPlay && !atResults && confirmed && watchingNow().length ? localPlay : ''; },
    get sharing() { return !!sharing; },
    openSolo: openSolo,
    beginSolo: function () {
      // The same room goes on over "uusi kierros" once somebody may have its code.
      var keep = localPlay && confirmed && (net.pub || codeShown);
      if (!keep) detachSolo();
      previousPlay = localPlay;
      localPlay = hex(16);
      atResults = false;
      watchers = {};
      if (keep) {
        confirmed = false;
        sendRaw({t:'_replay', solo:previousPlay, next:localPlay});
      }
      activityChanged();
    },
    endSolo: function () {
      atResults = true;
      if (confirmed) sendRaw({t:'_wait'});
      watchers = {};
      activityChanged();
    },
    detachSolo: detachSolo,
    prepareWorld: function () {
      var players = !sharing && net.host && confirmed && localPlay && instance && Number.isSafeInteger(revision) && pickPlayers();
      return players && {solo:localPlay, instance, revision, members:participants(), players, round:hex(5)};
    },
    sameWorld: sameWorld,
    shareWorld: function (plan, valid) {
      if (sharing || !sameWorld(plan) || !valid()) return false;
      proposal = {plan, valid};
      sharing = plan.round;
      submitWorld();
      return true;
    },
    shareNext: function () { cutSolo = 0; return shareNext(); },
    get connected() { return net.connected; },
    // While watching (#869): the followed player's, so the game draws the round as that phone does.
    get me() { return watchAs || net.me; },
    get watching() { return !!watchAs; },
    get hostId() { return net.hostId; },
    get code() { return net.code; },
    get members() { return net.members.slice(); },
    get players() { return net.round ? net.round.players.slice() : []; },
    get round() { return net.round ? net.round.id : ''; },
    // The round should stand still: a phone in it, or the host, or this phone's connection is away.
    get paused() { return isPaused(); },
    get waiting() { return waitingFor(); },
    // A game played in turns (#297): fn(id) is true while the round needs that phone (its turn).
    // Then the round waits only for those, a phone that leaves keeps its player, the host's
    // button is "Ohita vuoro" and fires 'skip' (ids), and the phone can come back to the round.
    turns: function (fn) { needs = typeof fn === 'function' ? fn : null; },
    // The crown moves during a round (#875) and the game goes on with it. take(oldHostId), on the
    // phone that is now the host: build what a host keeps from the last state heard, and return the
    // ids the computer plays, or false when it cannot (the round then ends and a new one starts).
    // 'continue' for the old host's player and a 'hello' from every phone follow. give(), on the
    // old host when it hears of it: from now on a guest, waiting for the new host's state.
    carry: function (o) { carry = o && o.take && o.give ? o : null; },
    // Host: the players the computer moves now (let go with "Jatka ilman heitä", or left the room).
    isReleased: function (id) { return !!net.released[id]; },
    // Voice (#322): whether it is on on this phone, this phone talking, who is heard now, and how
    // many phones a call is up with.
    get voice() {
      return { on: RTC_UI && voice.on, talking: voice.talking, speakers: speakers(), heals: voice.heals,
        calls: Object.keys(voice.peers).filter(function (id) { return live(voice.peers[id]); }).length };
    },
    name: myName,
    game: GAME, version: VERSION, min: MIN, max: MAX,
  };

  // A join link (?huone=KOOD) joins at once; a reload goes back to the room this tab was in. After
  // the game's own script has run, so its handlers hear it.
  function autoJoin() {
    if (localPlay) return;
    // The room page let this phone go, with a reason (the room closed): the room screen says it.
    var why = sload(VIRHE, null);
    if (why) { ssave(VIRHE, null); net.error = String(why); show(true); return; }
    var q = new URLSearchParams(location.search).get('huone');
    var paluu = sload(PALUU, null);
    if (paluu) ssave(PALUU, null);
    var back = sload(HERE, null);
    if (back && (back.game !== GAME || back.v !== VERSION)) back = null;
    // The shell clears its URL as soon as the frame loads. Reloading before
    // confirmation must repeat the qualified attempt, never just the code.
    if (back && back.pending && (!q || q.toUpperCase() === back.code) && !expected && !invitation) {
      expected = back.expected; invitation = back.invitation; q = back.code;
    }
    if (q && (expected || invitation) && /^[A-Za-z]{4}$/.test(q)) {
      ssave(HERE, {game:GAME, v:VERSION, code:q.toUpperCase(), pending:true, expected:expected, invitation:invitation});
    }
    if (q) history.replaceState(history.state, '', location.pathname);
    var handoff = sload(ISANTA, null);
    if (back && back.instance && (!q || q.toUpperCase() === back.code) &&
        (!expected || expected === back.play && !sload(admission)) && !invitation) {
      instance = back.instance; expected = ''; net.previewPlay = back.play;
    }
    if ((expected || invitation) && q && /^[A-Za-z]{4}$/.test(q)) return enter(q.toUpperCase(), false);
    if (q && /^[A-Za-z]{4}$/.test(q) && handoff && handoff.code === q.toUpperCase() &&
        handoff.at && Date.now() - handoff.at >= 0 && Date.now() - handoff.at < 60000) {
      ssave(ISANTA, null);
      enter(q.toUpperCase(), true, !!handoff.pub);
    } else if (q && /^[A-Za-z]{4}$/.test(q) && !(back && back.code === q.toUpperCase() && back.host)) {
      enter(q.toUpperCase(), false, false, paluu === q.toUpperCase());
    } else if (back && /^[A-Z]{4}$/.test(back.code)) enter(back.code, !!back.host, !!back.pub);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(autoJoin); });
  else setTimeout(autoJoin);
  setInterval(function () { renderPause(); renderWatch(); renderVoice(); }, 250);
  setInterval(voiceSync, 3000);
  setInterval(tellList, 5000);
  paintDoors();
  document.addEventListener('DOMContentLoaded', paintDoors);
  setInterval(function () { paintDoors(); renderNobody(); }, 1000);
})();
