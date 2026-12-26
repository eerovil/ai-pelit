// Friends (#324), shared by the shelf and every game version. back.js loads this file in every
// game; the shelf loads it itself. Two phones become friends in a game room (rooms.js draws
// "➕ Kaveriksi" beside each player, the other phone accepts). A phone with friends tells the
// server what it plays periodically while a page is on screen, and the answer brings back what its
// friends play, friend requests and invites into rooms (sent only by pages from before #1024); an invite shows as a banner here, in any
// game, with "Liity" opening that game's room.
//
// Phones know each other only by a friend id (pid), a hash of the secret player id
// (server/api.js pidOf). The player id and nickname are the high-score lists' own
// (ai-pelit:_pelaaja:*), so a phone has one name everywhere. Everything here is an extra: with no
// network nothing shows, and no game waits for it.
//
//   AiPelitKaverit.state       {pid, friends, requests, asked, invites} or null before the first answer
//   .playing                   how many friends play a game that can be joined (#1024), or null when
//                              this phone does not know
//   .refresh()                 reads it now; .watch(on) reads it every 10 s while on (a room screen);
//                              .watch(on, ms, lonely) every ms, and with lonely only while this
//                              phone has no friends (with friends, the periodic "now playing" brings it)
//   .refresh(true)             returns null on failure unless a newer read already succeeded
//   .watchMenu(fn)             shares the room timer and reports read success until watchMenu(null)
//   .joinFlow(active, notify, render) manages joins for a view using .canJoin(friend, .latest(game))
//   .on(fn)                    fn() after every change
//   .status(pid)               'me', 'friend', 'asked', 'asks' (they asked this phone) or ''
//   .ask(pid) .answer(pid, yes) .remove(pid) -> Promise of {ok, status}
//   .join(friend)              into the room the friend is in (friend.room, #869), uninvited
//   .name()                    the phone's nickname ('' when none)
//   .setName(name)             -> Promise of {ok, status}: kept only once the server took it (or
//                              there was no network, when it is sent later); a name taken by
//                              another phone (409) or refused for now (429) leaves the old one
//   .nameError(r, name)        what went wrong, in Finnish, for a setName answer
//   .friendError(r)            the same for ask(), answer() and remove()
//   .nameNote()                what is wrong with the kept nickname ('' when nothing): taken,
//                              rejected by the admin, or not yet sent
//   .doing(friend)             "Pelaa: Pilkkiminen", "Selaa pelejä", "Nähty 5 min sitten"…
//   .push.state()              -> Promise of invites as phone notifications (#367): 'on', 'off',
//                              'blocked' (denied in the phone's settings), 'install' (an iPhone
//                              outside the installed app) or 'none' (the browser cannot)
//   .push.set(on)              -> Promise of {ok, state, error}: asks permission and subscribes, or
//                              unsubscribes; error is in Finnish ('' when none)
//   .push.note(state)          what a state means, in Finnish ('' for 'on' and 'off')
(function () {
  'use strict';
  if (window.AiPelitKaverit) return;
  var script = document.currentScript;
  var ROOT = new URL('./', script ? script.src : location.href);
  var API = new URL('api/', ROOT);
  var K = 'ai-pelit:_pelaaja:';
  var ON = 'ai-pelit:_kaverit:on'; // this phone has friends: tell what it plays
  var PING_MS = 30e3, SOLO_PING_MS = 5e3, WATCH_MS = 10e3;

  function load(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  // The same id scores.js makes, made here when this phone has none yet.
  function randomId() {
    var b = crypto.getRandomValues(new Uint8Array(16));
    return Array.prototype.map.call(b, function (n) { return ('0' + n.toString(16)).slice(-2); }).join('');
  }
  function playerId() {
    var id = load(K + 'id', '');
    if (!/^[a-f0-9]{32}$/.test(id)) {
      id = randomId();
      save(K + 'id', id);
    }
    return id;
  }
  function name() { return String(load(K + 'nimi', '') || ''); }

  function call(method, path, body) {
    var init = { method: method, cache: 'no-store' };
    if (method === 'GET' && window.AbortSignal && AbortSignal.timeout) init.signal = AbortSignal.timeout(9000);
    if (body && (body.cancel || body.phase === 'away')) init.keepalive = true;
    if (body) { init.headers = { 'content-type': 'application/json' }; init.body = JSON.stringify(body); }
    return fetch(new URL(path, API), init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (b) { return { ok: r.ok, status: r.status, body: b }; });
    }).catch(function () { return { ok: false, status: 0, body: {} }; });
  }

  // Tells the server this phone's nickname, as scores.js does (same keys, so it is told once).
  function registerName() {
    var n = name();
    if (!n) return Promise.resolve({ ok: false, status: 400 });
    if (load(K + 'lahetetty', '') === n) return Promise.resolve({ ok: true, status: 200 });
    return call('POST', 'players', { id: playerId(), name: n }).then(function (r) {
      if (r.status === 200) { save(K + 'lahetetty', n); save(K + 'tila', r.body.status); return { ok: true, status: 200 }; }
      if (r.status === 409) save(K + 'tila', 'taken');
      if (r.status === 429) save(K + 'tila', 'busy');
      return { ok: false, status: r.status };
    });
  }
  function register() { return registerName().then(function (r) { return r.ok; }); }
  function setName(n) {
    n = String(n || '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
    if (!n) return Promise.resolve({ ok: false, status: 400 });
    var before = { nimi: load(K + 'nimi', null), tila: load(K + 'tila', null) };
    save(K + 'nimi', n); save(K + 'tila', 'pending');
    return registerName().then(function (r) {
      // Taken by another phone, or too many new names for now: the old name stays.
      if (r.status === 409 || r.status === 429) {
        ['nimi', 'tila'].forEach(function (k) {
          if (before[k] === null) { try { localStorage.removeItem(K + k); } catch (e) {} } else save(K + k, before[k]);
        });
      }
      return r;
    });
  }
  function nameError(r, n) {
    if (r.ok) return '';
    if (r.status === 409) return 'Nimimerkki ' + n + ' on jo käytössä. Valitse toinen.';
    if (r.status === 429) return 'Uusia nimimerkkejä tulee juuri nyt liikaa. Yritä myöhemmin.';
    if (r.status === 0) return 'Ei yhteyttä. Nimimerkki lähetetään, kun verkko toimii.';
    return 'Nimimerkkiä ei saatu tallennettua. Yritä uudelleen.';
  }
  function nameNote() {
    var n = name(), t = load(K + 'tila', '');
    if (!n) return '';
    if (t === 'taken') return 'Nimimerkkiä ' + n + ' käyttää jo joku muu. Valitse toinen.';
    if (t === 'rejected') return 'Ylläpitäjä ei hyväksynyt nimimerkkiä ' + n + '. Valitse toinen.';
    return '';
  }

  // ---- The state, and who hears about it ----
  var state = null, listeners = [], issued = 0, received = 0, revision = 0;
  var identity = load(K + 'id', ''), generation = 0, fresh = false, pageAway = false;
  function notifyListeners() {
    listeners.slice().forEach(function (fn) { try { fn(); } catch (e) { setTimeout(function () { throw e; }); } });
  }
  function invalidate() {
    received = ++issued;
    fresh = false;
    listHints(null);
    reading = again = false;
  }
  function resetIdentity(id) {
    invalidate();
    identity = id;
    generation++;
    publisher = '';
    claiming = null;
    hostHints(null);
    revision = 0;
    state = {friends:[], requests:[], asked:[], invites:[]};
    notifyListeners();
    drawBanner();
  }
  function currentPlayer() {
    var id = playerId();
    if (identity && identity !== id) resetIdentity(id);
    return identity = id;
  }
  window.addEventListener('storage', function (e) {
    if (e.key !== null && e.key !== K + 'id') return;
    if (identity === load(K + 'id', '')) return;
    resetIdentity(load(K + 'id', ''));
    if (watching && !document.hidden) readList();
  });
  // `sent`: the nickname the server had from this phone when the question left.
  function take(r, sent, order) {
    if (order < received) return state;
    received = order;
    if (!r.ok || !r.body || !Array.isArray(r.body.friends) ||
        !Array.isArray(r.body.invites) || !Array.isArray(r.body.requests) ||
        r.body.friends.some(function (f) { return !f || typeof f !== 'object'; })) {
      fresh = false;
      if (discovering()) notifyListeners();
      return null;
    }
    if (state && state.pid && r.body.pid && state.pid !== r.body.pid) {
      resetIdentity(identity);
      if (discovering()) readList();
    }
    state = r.body;
    fresh = !!(state.me && state.me.status !== 'rejected' && state.pid && !document.hidden && !pageAway);
    listHints(discovering() && fresh && state.friends.length && state.discovery);
    revision = Math.max(revision, state.revision || 0);
    // Expire the offer even if the friends page loses its connection.
    state.friends.forEach(function (f) {
      if ((!f.solo && !f.room) || !f.at) return;
      setTimeout(function () {
        if (state.friends.indexOf(f) === -1) return;
        f.now = false; f.room = null; f.solo = null;
        listeners.slice().forEach(function (fn) { fn(); });
      }, Math.max(0, Date.parse(f.at) + 90000 - Date.now()));
    });
    // The server's word on this phone's nickname, the one place it is read for friends: rejected
    // later by the admin, or forgotten (sent again on the next request).
    var n = name();
    // The admin joined this phone to another player (#757): it takes that player's nickname, unless
    // it changed its own while the answer was on its way.
    if (n && state.me && state.me.name !== n && sent === n && load(K + 'lahetetty', '') === n) {
      n = state.me.name;
      save(K + 'nimi', n); save(K + 'lahetetty', n);
    }
    // The friend id of the player this phone is, for rooms.js: a joined phone's is not its own hash.
    save(K + 'pid', { id: playerId(), pid: state.pid });
    if (n && state.me && state.me.name === n) save(K + 'tila', state.me.status);
    else if (n && !state.me && load(K + 'lahetetty', '') === n) save(K + 'lahetetty', '');
    var had = load(ON, false);
    save(ON, state.friends.length > 0);
    if (state.friends.length || state.invites.length) readTitles();
    if (!had && state.friends.length) ping();
    notifyListeners();
    drawBanner();
    return state;
  }
  function refresh(strict) {
    if (!window.fetch) {
      fresh = false;
      if (discovering()) notifyListeners();
      return Promise.resolve(strict === true ? null : state);
    }
    var id = currentPlayer(), epoch = generation, order = ++issued;
    var sent = load(K + 'lahetetty', '');
    return call('GET', 'friends?player=' + id).then(function (r) {
      if (id !== currentPlayer() || epoch !== generation) return null;
      var result = take(r, sent, order);
      if (strict === true && (epoch !== generation || (order < received && !fresh))) return null;
      return strict === true ? result : result || state;
    });
  }
  function status(pid) {
    if (!state || !pid) return '';
    if (pid === state.pid) return 'me';
    if (state.friends.some(function (f) { return f.pid === pid; })) return 'friend';
    if (state.requests.some(function (f) { return f.pid === pid; })) return 'asks';
    if (state.asked.indexOf(pid) >= 0) return 'asked';
    return '';
  }

  // Hints carry no state. Recheck on open too, in case the change happened
  // between the previous API read and registration on the relay.
  function hints(recheck) {
    var stream, address, timer;
    function close() {
      clearTimeout(timer);
      timer = 0;
      if (stream) stream.close();
      stream = address = null;
    }
    function listen(key) {
      if (document.hidden || !window.EventSource || !/^[a-f0-9]{32}$/.test(key)) return close();
      if (address === key && stream.readyState !== 2) return;
      close();
      try {
        var source = new EventSource(new URL('join/' + key, API).href);
        stream = source;
        address = key;
        source.onopen = source.onmessage = function () {
          if (source !== stream || document.hidden || timer) return;
          timer = setTimeout(function () {
            timer = 0;
            if (source === stream && !document.hidden) recheck();
          }, 75);
        };
      } catch (_) { close(); }
    }
    window.addEventListener('pagehide', close);
    document.addEventListener('visibilitychange', function () { if (document.hidden) close(); });
    return listen;
  }

  var hostHints = hints(function () { ping(true); });
  // ---- What this page plays, while it is on screen ----
  var here = location.pathname.match(/\/games\/([a-z0-9-]+)\/v(\d+)\//);
  var pingTimer = 0, toldRoom = '';
  var soloPairs = /* SOLO_PAIRS */ [];
  var pilot = here && soloPairs.includes(here[1] + '/' + here[2]);
  var publisher = '', claiming = null, claim = null, seq = 0;
  // The room this phone is in, so its friends can join it (#869); '' when none, or it is full.
  function roomNow() {
    var R = window.AiPelitRooms;
    return R && !R.watchingSolo && R.inRoom && R.connected && R.joined !== false && R.members.length < 8 && R.code || '';
  }
  // Coming to a room or leaving it is told at once, not up to 30 s later.
  setInterval(function () { if (here && toldRoom !== roomNow()) ping(); }, 1000);
  function schedulePing() {
    // A friend needs the host to open a room only until a code is available.
    var R = window.AiPelitRooms;
    var needsRoom = pilot && R && R.soloSession && R.soloPhase === 'play' && !roomNow();
    pingTimer = setTimeout(ping, needsRoom ? SOLO_PING_MS : PING_MS);
  }
  function ping(hinted) {
    if (hinted !== true) clearTimeout(pingTimer);
    if (!load(ON, false) || !load(K + 'id', '') || document.visibilityState === 'hidden' || !window.fetch) return;
    var id = currentPlayer(), epoch = generation;
    if (pilot && !publisher) {
      // Observe the previous foreground page before claiming its place.
      if (!claiming) claiming = refresh(true).then(function (s) {
        if (epoch !== generation) return;
        claiming = null;
        if (s && !document.hidden) { publisher = randomId(); claim = s.publisher || ''; seq = 0; ping(); }
        else if (!document.hidden) schedulePing();
      });
      return;
    }
    var order = ++issued;
    var body = { player: id }, sent = load(K + 'lahetetty', '');
    toldRoom = roomNow();
    if (here) { body.game = here[1]; body.version = +here[2]; if (toldRoom) body.room = toldRoom; }
    var R = window.AiPelitRooms;
    if (pilot) {
      body.publisher = publisher; body.seq = ++seq;
      if (claim !== null) body.claim = claim;
      if (R && R.soloSession) { body.solo = R.soloSession; body.phase = R.soloPhase; if (body.room) { body.host = R.me; body.instance = R.instance; } }
    }
    if (!body.solo || body.room || !['play','results'].includes(body.phase)) hostHints(null);
    call('POST', 'presence', body).then(function (r) {
      if (id !== currentPlayer() || epoch !== generation) return;
      if (pilot && body.publisher === publisher && r.ok) claim = null;
      if (body.solo && body.publisher === publisher && body.seq === seq && r.ok &&
          R.soloSession === body.solo && !document.hidden) {
        var current = (!r.body.publisher || r.body.publisher === publisher) &&
          (R.soloPhase === 'play' || R.soloPhase === 'results') && !roomNow();
        hostHints(current && r.body.hint);
        if (current && r.body.wanted === body.solo) R.openSolo(body.solo);
      }
      if (r.status === 404) save(K + 'lahetetty', ''); // the server does not know this phone
      take(r, sent, order);
    });
    if (hinted !== true) schedulePing();
  }
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) return ping();
    clearTimeout(pingTimer);
    var R = window.AiPelitRooms;
    if (publisher && R && R.soloSession) {
      call('POST', 'presence', {player:playerId(), game:here[1], version:+here[2], publisher:publisher,
        seq:++seq, solo:R.soloSession, phase:'away'});
    }
    publisher = '';
  });

  var watchTimer = 0, watching = false;
  var menuRead, roomWatch, setup, reading, again;
  function discovering() { return !!(setup || menuRead) && !document.hidden && !pageAway; }
  var listHints = hints(function () {
    if (!discovering()) return;
    if (reading) again = true;
    else readList();
  });
  // Only list reads share work. A tap and a host claim need their own fresh answer.
  function readList() {
    var read = menuRead, token = {};
    reading = token;
    refresh(true).then(function (s) {
      if (reading !== token) return;
      reading = null;
      if (read && menuRead === read) read(!!s);
      if (again && discovering()) { again = false; readList(); }
    });
  }
  function watch(on, ms, lonely, menu, showGames) {
    var was = discovering();
    if (menu) menuRead = on ? menu : null;
    else {
      roomWatch = on;
      setup = on && !lonely && showGames !== false;
    }
    clearTimeout(watchTimer);
    watching = !!(roomWatch || menuRead);
    if (was !== discovering()) invalidate();
    if (!watching) return;
    (function tick() {
      if (!watching) return;
      if (!document.hidden && !pageAway && !(lonely && load(ON, false))) readList();
      watchTimer = setTimeout(tick, ms || WATCH_MS);
    })();
  }

  function resumeList() {
    if (watching && !document.hidden && !pageAway && !reading) readList();
  }
  window.addEventListener('online', function () { resumeList(); ping(); });
  window.addEventListener('offline', function () { invalidate(); notifyListeners(); });
  window.addEventListener('pagehide', function () { pageAway = true; invalidate(); });
  window.addEventListener('pageshow', function () {
    if (pageAway) { pageAway = false; notifyListeners(); resumeList(); }
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) invalidate();
    else { if (discovering()) notifyListeners(); resumeList(); }
  });

  // ---- Asking, answering, inviting ----
  // A 403 means the nickname is not (or no longer) usable: the refresh brings the server's word.
  function after(r) { return refresh().then(function () { return { ok: r.ok, status: r.status }; }); }
  // The nickname is sent first; when the server does not take it, the answer says why
  // (`name: true` with its status: 409 taken, 429 too many new names for now, 0 no network).
  function nameFirst(go) {
    return registerName().then(function (r) {
      return r.ok ? go() : { ok: false, status: r.status, name: true };
    });
  }
  function ask(pid) {
    return nameFirst(function () { return call('POST', 'friends/requests', { player: playerId(), to: pid }).then(after); });
  }
  function answer(pid, yes) {
    var go = function () { return call('POST', 'friends/requests/answer', { player: playerId(), from: pid, yes: !!yes }).then(after); };
    return yes ? nameFirst(go) : go();
  }
  // What went wrong with ask(), answer() or remove(), in Finnish ('' when nothing).
  function friendError(r) {
    if (r.ok) return '';
    if (r.name) return nameError(r, name());
    if (r.status === 403) return 'Nimimerkkiäsi ei hyväksytty: valitse toinen.';
    if (r.status === 409) return 'Kavereita on jo niin monta kuin mahtuu.';
    if (r.status === 429) return 'Liian monta pyyntöä. Yritä myöhemmin.';
    return 'Ei yhteyttä. Yritä uudelleen.';
  }
  function remove(pid) { return call('DELETE', 'friends', { player: playerId(), pid: pid }).then(after); }

  // ---- Invites as phone notifications (#367) ----
  // A phone that switches them on gives the server its web push subscription; an invite to it
  // then wakes the site's service worker (sw.js), which asks the server what it was about and
  // shows it. The server's public signing key (server/api.js VAPID_PUBLIC):
  var VAPID = 'BBJL6kHsqkvq19Du_1GPSNscDuQIokodz5TgsdHR60ClQa4-mMJ3jgn2sGKjMfQdvTTyUVr_MVCNF2tFBynQ1ko';
  // The day the subscription was last told to the server; 'kesken' while the first telling has not
  // gone through (no network, a server error), so the next page tries again.
  var PUSH = 'ai-pelit:_kaverit:ilmoitukset';
  function iPhone() { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function installed() { return navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches); }
  function pushReg() {
    if (!('serviceWorker' in navigator) || !window.PushManager || !window.Notification) return Promise.resolve(null);
    // The site's own worker, which app.js registers; a game page is in its scope too.
    return Promise.race([
      navigator.serviceWorker.ready,
      new Promise(function (ok) { setTimeout(ok, 5000, null); }),
    ]).then(function (reg) { return reg && reg.pushManager ? reg : null; }, function () { return null; });
  }
  function pushState() {
    if (iPhone() && !installed() && !window.PushManager) return Promise.resolve('install');
    return pushReg().then(function (reg) {
      if (!reg) return iPhone() && !installed() ? 'install' : 'none';
      if (Notification.permission === 'denied') return 'blocked';
      return reg.pushManager.getSubscription().then(function (sub) {
        return sub && Notification.permission === 'granted' ? 'on' : 'off';
      });
    }).catch(function () { return 'none'; });
  }
  function pushNote(st) {
    if (st === 'blocked') return 'Ilmoitukset on estetty puhelimen asetuksista.';
    if (st === 'install') return 'iPhonessa ilmoitukset toimivat, kun pelit on lisätty kotivalikkoon.';
    if (st === 'none') return 'Tämä selain ei osaa näyttää ilmoituksia.';
    return '';
  }
  function keyBytes() {
    var s = atob(VAPID.replace(/-/g, '+').replace(/_/g, '/'));
    var b = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
  }
  function tellPush(sub) {
    return call('POST', 'push', { player: playerId(), endpoint: sub.endpoint }).then(function (r) {
      if (r.status === 404) save(K + 'lahetetty', ''); // the server does not know this phone
      if (r.ok) save(PUSH, new Date().toISOString().slice(0, 10));
      return r;
    });
  }
  function pushSet(on) {
    var done = function (ok, error) { return pushState().then(function (st) { return { ok: ok, state: st, error: error || pushNote(st) }; }); };
    return pushReg().then(function (reg) {
      if (!reg) return done(false);
      if (!on) {
        try { localStorage.removeItem(PUSH); } catch (e) {}
        return reg.pushManager.getSubscription().then(function (sub) {
          if (!sub) return done(true);
          var endpoint = sub.endpoint;
          return sub.unsubscribe().catch(function () {}).then(function () {
            return call('DELETE', 'push', { player: playerId(), endpoint: endpoint });
          }).then(function () { return done(true); });
        });
      }
      return nameFirst(function () {
        return Promise.resolve(Notification.permission === 'granted' ? 'granted' : Notification.requestPermission()).then(function (perm) {
          if (perm !== 'granted') return done(false);
          return reg.pushManager.getSubscription().then(function (sub) {
            return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes() });
          }).then(function (sub) { save(PUSH, 'kesken'); return tellPush(sub); }).then(function (r) {
            return done(r.ok, r.ok ? '' : 'Ilmoituksia ei saatu päälle. Yritä uudelleen.');
          });
        });
      }).then(function (r) {
        // nameFirst answers {ok:false, name:true} when the nickname could not be sent.
        return r && r.name ? done(false, name() ? nameError(r, name()) : 'Valitse ensin nimimerkki.') : r;
      }, function () { return done(false, 'Ilmoituksia ei saatu päälle. Yritä uudelleen.'); });
    });
  }
  // Once a day the subscription is told again, in case the browser renewed it or the server lost it.
  function pushSync() {
    var day = load(PUSH, '');
    if (!day || day === new Date().toISOString().slice(0, 10) || !window.Notification || Notification.permission !== 'granted') return;
    pushReg().then(function (reg) { return reg && reg.pushManager.getSubscription(); }).then(function (sub) {
      if (sub) tellPush(sub);
    }).catch(function () {});
  }

  // ---- Game names, from the shelf's catalog ----
  var titles = null, versions = Object.create(null);
  function readTitles() {
    if (titles || !window.fetch) return;
    titles = {};
    fetch(new URL('catalog.json', ROOT)).then(function (r) { return r.ok ? r.json() : null; }).then(function (c) {
      if (!c || !Array.isArray(c.games)) { titles = null; return; }
      c.games.forEach(function (g) {
        titles[g.slug] = g.title;
        if (g.room && g.versions && g.versions.length) versions[g.slug] = g.versions[g.versions.length - 1].n;
      });
      listeners.slice().forEach(function (fn) { try { fn(); } catch (e) {} });
      drawBanner();
    }).catch(function () { titles = null; });
  }
  function title(slug) { readTitles(); return (titles && titles[slug]) || slug; }

  function ago(iso) {
    var min = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60e3));
    if (min < 60) return min + ' min sitten';
    var h = Math.round(min / 60);
    if (h < 24) return h + ' t sitten';
    var d = Math.round(h / 24);
    return d + (d === 1 ? ' päivä' : ' päivää') + ' sitten';
  }
  function doing(f) {
    if (f.now) return f.game ? 'Pelaa: ' + title(f.game) : 'Selaa pelejä';
    return f.at ? 'Nähty ' + ago(f.at) : 'Ei vielä nähty';
  }

  // ---- The banner: an invite, or a friend request on a page with no room screen showing ----
  var BANNER_CSS =
    '#aipk{position:fixed;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top,0px) + 44px);z-index:2147483646;' +
    'width:min(340px,calc(100vw - 20px));box-sizing:border-box;display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 12px;' +
    'border-radius:14px;background:#2b2140;color:#fff;box-shadow:0 6px 24px rgba(0,0,0,.35);font:600 15px/1.3 system-ui,sans-serif;touch-action:manipulation}' +
    '#aipk p{margin:0;flex:1 1 100%}#aipk b{color:#ffd166}' +
    '#aipk button{font:800 15px system-ui,sans-serif;padding:8px 14px;border:0;border-radius:10px;background:#4f9a3a;color:#fff}' +
    '#aipk button.no{background:rgba(255,255,255,.16)}#aipk .sp{flex:1}' +
    // On the shelf the top holds its links ("‹ Kaikki pelit"), so the banner sits at the bottom.
    '#aipk.low{top:auto;bottom:calc(env(safe-area-inset-bottom,0px) + 14px)}';
  var banner = null, dismissed = {}, busy = false;
  // Opens the invited game's room so that back still goes up (#68): game → its page → the shelf,
  // never back into the game this phone was playing. The same handoff as rooms.js uses when a
  // room code belongs to another game.
  function openInvite(slug, path) {
    var to = new URL(path, ROOT);
    // In the room page's frame (#388) the room page goes to the invited room; told first, so the
    // leave below does not send it back to this game alone.
    var shell = null;
    try { shell = here && window.parent !== window && window.parent.AiPelitRoomShell; } catch (e) {}
    if (shell && shell.go) {
      shell.go(to.href);
      try { if (window.AiPelitRooms && AiPelitRooms.inRoom) AiPelitRooms.leave(); } catch (e) {}
      return;
    }
    // Leave the room this phone is in first, as "Poistu huoneesta" does: the others see it go
    // (a host's room closes), and the tab no longer rejoins it (rooms.js leave()).
    try { if (window.AiPelitRooms && AiPelitRooms.inRoom) AiPelitRooms.leave(); } catch (e) {}
    if (!here) {
      // On the shelf: as a tap on a game link there (app.js puts the game's page below it).
      var a = document.createElement('a');
      a.setAttribute('href', path);
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }
    var up = history.state && history.state.aiPelitUp;
    try {
      // Another version of this game: the same page stays below, and back.js marks it.
      if (up && slug === here[1]) sessionStorage.setItem('ai-pelit:_ylos', to.pathname);
      // Another game: back to this game's page, which app.js turns into that game's page before
      // it opens the game over it.
      if (up && slug !== here[1]) {
        sessionStorage.setItem('ai-pelit:_avaa', JSON.stringify({ from: '#/' + here[1], page: '#/' + slug, game: to.href }));
        history.back();
        return;
      }
    } catch (e) {}
    // Nothing of ours below: the invited game takes this page's place.
    location.replace(to.href);
  }
  function acceptInvite(inv, valid) {
    if (!inv || !inv.id || !inv.game || !/^[A-Z]{4}$/.test(inv.room)) return Promise.resolve({ ok: false });
    return call('POST', 'invites/' + inv.id + '/answer', { player: playerId(), instance:inv.instance }).then(function (r) {
      if (r.ok && (!valid || valid())) openInvite(inv.game, 'games/' + inv.game + '/v' + inv.version + '/?huone=' + inv.room +
        (inv.instance ? '&instance=' + inv.instance : ''));
      return r;
    });
  }
  function declineInvite(inv) {
    if (!inv || !inv.id) return Promise.resolve({ ok: false });
    return call('POST', 'invites/' + inv.id + '/answer', { player: playerId() })
      .then(function (r) { return refresh().then(function () { return r; }); });
  }
  function roomScreenShowing() { var r = document.getElementById('aipr'); return !!(r && !r.hidden); }
  function drawBanner() {
    if (!document.body) return;
    var inv = !window.AiPelitKaverit.quietInvites && state &&
      state.invites.filter(function (i) { return !dismissed['i' + i.id]; })[0];
    // The shelf shows requests on its own page (app.js sets quietRequests), a room screen in its list.
    var req = !inv && state && !roomScreenShowing() && !window.AiPelitKaverit.quietRequests &&
      state.requests.filter(function (q) { return !dismissed['r' + q.pid]; })[0];
    var key = inv ? 'i' + inv.id + title(inv.game) : req ? 'r' + req.pid : '';
    if (banner && banner.getAttribute('data-k') === key) return;
    if (banner) { banner.remove(); banner = null; }
    if (!key) return;
    if (!document.getElementById('aipk-css')) {
      var st = document.createElement('style'); st.id = 'aipk-css'; st.textContent = BANNER_CSS; document.head.appendChild(st);
    }
    banner = document.createElement('div');
    banner.id = 'aipk'; banner.setAttribute('data-k', key); banner.setAttribute('role', 'alert');
    if (!here) banner.className = 'low';
    var p = document.createElement('p'), who = document.createElement('b');
    who.textContent = (inv || req).name;
    p.appendChild(who);
    p.appendChild(document.createTextNode(inv ? ' kutsuu sinut pelaamaan: ' + title(inv.game) : ' haluaa kaveriksi'));
    var spacer = document.createElement('span'); spacer.className = 'sp';
    var yes = document.createElement('button'), no = document.createElement('button');
    yes.textContent = inv ? 'Liity' : 'Hyväksy';
    no.className = 'no'; no.textContent = inv ? 'Ei nyt' : 'Ei';
    banner.appendChild(p); banner.appendChild(spacer); banner.appendChild(no); banner.appendChild(yes);
    ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup', 'click', 'keydown', 'keyup'].forEach(function (type) {
      banner.addEventListener(type, function (e) { e.stopPropagation(); }, { passive: true });
    });
    yes.addEventListener('click', function () {
      if (busy) return;
      busy = true;
      if (inv) {
        var menu = window.AiPelitGameFriends, source = menu && menu.begin();
        if (menu && !source) { busy = false; return; }
        if (inv.instance || menu) return acceptInvite(inv, function () { return !menu || menu.current(source); }).then(function (r) {
          if (menu) menu.finish(source);
          busy = false;
          if (!r.ok) {
            p.textContent = 'Kutsuun liittyminen ei onnistunut.';
            yes.textContent = 'Yritä uudelleen';
          }
        });
        dismissed['i' + inv.id] = true;
        var url = 'games/' + inv.game + '/v' + inv.version + '/?huone=' + inv.room;
        call('POST', 'invites/' + inv.id + '/answer', { player: playerId() }).then(function () { busy = false; openInvite(inv.game, url); });
      } else {
        dismissed['r' + req.pid] = true;
        answer(req.pid, true).then(function () { busy = false; drawBanner(); });
      }
    });
    no.addEventListener('click', function () {
      if (inv && busy && window.AiPelitGameFriends) return;
      if (inv) { dismissed['i' + inv.id] = true; call('POST', 'invites/' + inv.id + '/answer', { player: playerId() }); }
      else { dismissed['r' + req.pid] = true; answer(req.pid, false); }
      drawBanner();
    });
    document.body.appendChild(banner);
  }
  window.addEventListener('hashchange', drawBanner);

  function joinFlow(active, notify, render) {
    var friends = window.AiPelitKaverit;
    var pendingWatch = null;
    function waiting() {
      return pendingWatch && pendingWatch.ready && active() && !document.hidden && Date.now() < pendingWatch.until;
    }
    var guestHints = hints(function () { if (waiting()) friends.refresh(); });
    document.addEventListener('visibilitychange', function () {
      if (waiting()) guestHints(pendingWatch.hint);
    });
    function cancelWatch(note, keep) {
      var w = pendingWatch;
      if (!w) return;
      pendingWatch = null;
      guestHints(null);
      clearTimeout(w.timer);
      if (!keep) w.request.cancel();
      notify(note || '');
    }
    function checkWatch() {
      var w = pendingWatch;
      if (w && w.epoch !== generation) return cancelWatch('Kierros ei ole enää saatavilla.');
      if (!w || !w.ready || !active() || document.hidden || !fresh) return;
      var f = friends.state.friends.find(function (p) { return p.pid === w.friend.pid; });
      if (Date.now() >= w.until || !f || !f.now || f.solo !== w.friend.solo ||
          f.game !== w.friend.game || f.version !== w.friend.version) {
        cancelWatch('Kierros ei ole enää saatavilla.');
      } else if (f.phase !== 'play' && f.phase !== 'results') {
        cancelWatch(f.phase === 'full' ? 'Huone on täynnä.' : 'Yhteys katkesi. Yritä uudelleen.');
      } else if ((f.ready || f.room) && !w.resolving) {
        w.resolving = true;
        w.request.resolve().then(function (r) {
          if (pendingWatch !== w || w.epoch !== generation) return;
          w.resolving = false;
          if (!active() || document.hidden) return;
          var latest = friends.state.friends.find(function (p) { return p.pid === f.pid; });
          if (!fresh || identity !== load(K + 'id', '') || !r.ok || !r.body || !(f.ready ? /^[A-Z]{4}$/.test(r.body.room) && r.body.pid : r.body.room === f.room) || Date.now() >= w.until ||
              !latest || !latest.now || latest.solo !== w.friend.solo || latest.room !== f.room || latest.ready !== f.ready ||
              latest.game !== f.game || latest.version !== f.version || !['play','results'].includes(latest.phase)) {
            cancelWatch('Kierrokseen ei pääse. Yritä uudelleen.');
            render();
            return;
          }
          if (f.ready && !w.request.transfer(r.body.pid)) return cancelWatch('Yhteyttä ei saatu.');
          cancelWatch('', f.ready);
          friends.join(Object.assign({}, f, {room:r.body.room}));
        });
      }
    }
    function requestWatch(f) {
      cancelWatch();
      notify('');
      var w = pendingWatch = {epoch:generation, friend:f, request:friends.requestWatch(f), until:Date.now()+90000};
      w.timer = setTimeout(function () {
        if (pendingWatch !== w || w.epoch !== generation) return;
        var visible = active();
        cancelWatch('Yhteyttä ei saatu. Kokeile uudelleen.');
        if (visible) render();
      }, 90000);
      render();
      w.request.response.then(function (r) {
        if (pendingWatch !== w || w.epoch !== generation) { if (r.ok) w.request.cancel(); return; }
        if (!r.ok) {
          cancelWatch(r.status === 409 ? 'Kierros ei ole enää saatavilla.' : 'Ei yhteyttä. Kokeile uudelleen.');
          render();
        } else {
          w.ready = true;
          w.hint = r.body && r.body.hint;
          if (waiting()) guestHints(w.hint);
          friends.refresh();
        }
      });
    }
    return {
      get pending() { return !!pendingWatch; },
      check: checkWatch,
      cancel: cancelWatch,
      start: function (f) {
        var target = state && state.friends.find(function (p) {
          return p.pid === f.pid && p.game === f.game && p.version === f.version &&
            p.solo === f.solo && (p.solo || p.room === f.room);
        });
        if (!target || !canJoin(target, f.version)) return notify('Kierros ei ole enää saatavilla.');
        if (target.solo) requestWatch(target); else friends.join(target);
      }
    };
  }

  function canJoin(f, version) {
    return !!(discovering() && fresh && identity === load(K + 'id', '') && navigator.onLine && f.pid &&
      Date.parse(f.at) + 90000 > Date.now() && version && version === f.version && f.now && (f.solo ?
      /^[a-f0-9]{32}$/.test(f.solo) &&
      soloPairs.includes(f.game + '/' + version) && f.phase === 'play' : /^[A-Z]{4}$/.test(f.room)));
  }

  window.AiPelitKaverit = {
    get answeringBanner() { return busy; },
    joinFlow: joinFlow,
    canJoin: canJoin,
    latest: function (slug) { return versions[slug]; },
    get state() { return state; },
    get playing() {
      if (!navigator.onLine) return null;
      if (!state) return load(ON, false) ? null : 0;
      return state.friends.filter(function (f) { return f.now && f.game && (f.solo || f.room); }).length;
    },
    id: playerId,
    name: name,
    setName: setName,
    nameError: nameError,
    friendError: friendError,
    nameNote: nameNote,
    refresh: refresh,
    watch: watch,
    watchMenu: function (read) { watch(!!read, WATCH_MS, false, read || true); },
    activityChanged: ping,
    requestWatch: function (f) {
      var body = {player: playerId(), to: f.pid, game:f.game, version:f.version, solo: f.solo, ticket: randomId(), revision:revision++};
      var key = 'ai-pelit:_huone:avain';
      body.key = load(key, '') || randomId();
      save(key, body.key);
      return {
        transfer: function (pid) {
          try {
            sessionStorage.setItem('ai-pelit:_huone:liity', JSON.stringify({
              pid:pid, to:body.to, ticket:body.ticket, revision:body.revision, solo:body.solo
            }));
            return true;
          } catch (e) { return false; }
        },
        response: call('POST', 'friends/watch', body),
        resolve: function () { return call('POST', 'friends/watch', Object.assign({resolve:true}, body)); },
        cancel: function () {
          call('POST', 'friends/watch', Object.assign({cancel:true}, body)).then(function () {
            if (revision !== body.revision + 1) return;
            // A failed attempt may never have reached the server. Reconcile
            // after cancellation, without rolling back a subsequent tap.
            refresh(true).then(function (s) {
              if (s && revision === body.revision + 1) revision = s.revision || 0;
            });
          });
        }
      };
    },
    on: function (fn) { listeners.push(fn); },
    status: status,
    ask: ask,
    answer: answer,
    remove: remove,
    join: function (f) { openInvite(f.game, 'games/' + f.game + '/v' + f.version + '/?huone=' + f.room + (f.solo ? '&solo=' + f.solo : '')); },
    acceptInvite: acceptInvite,
    declineInvite: declineInvite,
    quietInvites: false,
    doing: doing,
    title: title,
    get titles() { return titles ? Object.keys(titles).length : 0; }, // game names read so far
    drawBanner: drawBanner,
    push: { state: pushState, set: pushSet, note: pushNote },
  };
  // rooms.js may be waiting for this file: tell it it is here.
  try { window.dispatchEvent(new Event('aipelitkaverit')); } catch (e) {}
  ping();
  pushSync();
})();
