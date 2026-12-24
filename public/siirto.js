// Game progress on every device of one player (#758). Only phones the admin has joined into one
// player share it; every other phone keeps its saves to itself, and nothing of them is sent.
//
// Loaded by the shelf (data-shelf) and, through back.js, by every game page:
//  - A game page only sends: when it is hidden or left, the game's save goes up if it changed. A
//    save is never replaced under an open game.
//  - The shelf sends what a game page could not, and brings the other device's newer saves here:
//    when it opens or comes back on screen, and for one game just before it opens (beforePlay).
//  - When both devices have played on from the same save, the player picks which one goes on.
//
// A game's save is all of its localStorage keys, `ai-pelit:<slug>:*`, except those that end in a
// room's code. Each save sent gets a random revision, made here and written down before it is sent,
// so a save whose answer was lost is still known to be ours. The server takes a save only when it
// was built on the one it holds. No answer, or a strange one, never counts as "no save": nothing
// changes then. The game never waits for any of this, and the shelf at most 1.5 s.
(function () {
  'use strict';
  if (window.AiPelitSiirto) return;
  var script = document.currentScript;
  var api = new URL('api/saves', script.src).href;
  var ME = 'ai-pelit:_pelaaja:', K = 'ai-pelit:_siirto:';
  var GROUP = K + 'ryhma'; // {id, g}: this phone's id when it was last seen joined, and to whom
  var ROOM_KEY = /:[A-Z]{4}$/;
  var MAX = 200e3; // bytes, as SAVE_MAX in server/api.js
  var KEEPALIVE = 60e3; // browsers drop a bigger request of a page that is going away
  var SENT = 20; // sends remembered without an answer, per game
  var OPEN_WAIT = 1500, LOCK_WAIT = 700, NET_WAIT = 10e3, ASK_AGAIN = 5 * 60e3;

  function load(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
  }
  function store(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  }

  // The phone's id, once it has a nickname: a phone with none cannot be joined.
  function me() {
    var id = load(ME + 'id');
    return typeof id === 'string' && load(ME + 'nimi') ? id : null;
  }
  function group() {
    var g = load(GROUP), id = me();
    return g && id && g.id === id && typeof g.g === 'string' ? g.g : null;
  }
  function setGroup(id, g) {
    if (g) { if (group() !== g) store(GROUP, { id: id, g: g }); return; }
    try { localStorage.removeItem(GROUP); } catch (e) {}
  }

  // --- one game's save on this phone ---
  // {rev, hash}: the shared save this phone last had, and what it was. g: whose. t: when this phone
  // last played on (ms). sent: [{rev, hash}], sends with no answer yet, oldest first. put: changes
  // each time the shelf puts another device's save here.
  function note(slug) {
    var n = load(K + slug);
    if (!n || typeof n !== 'object') n = {};
    if (!Array.isArray(n.sent)) n.sent = [];
    return n;
  }
  function snapshot(slug) {
    var head = 'ai-pelit:' + slug + ':', out = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k.indexOf(head) === 0 && k.length > head.length && !ROOM_KEY.test(k)) out.push([k.slice(head.length), localStorage.getItem(k)]);
      }
    } catch (e) { return []; }
    return out.sort(function (a, b) { return a[0] < b[0] ? -1 : 1; });
  }
  // cyrb53 and the length: tells two saves of one phone apart. '' is no save at all.
  function hashOf(data) {
    if (!data.length) return '';
    var s = JSON.stringify(data), a = 0xdeadbeef, b = 0x41c6ce57;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      a = Math.imul(a ^ c, 2654435761);
      b = Math.imul(b ^ c, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36) + '.' + s.length;
  }
  function bytes(text) { return new Blob([text]).size; }
  function newRev() {
    var b = new Uint8Array(16), out = '';
    crypto.getRandomValues(b);
    for (var i = 0; i < 16; i++) out += (b[i] % 36).toString(36);
    return out;
  }
  // This phone's save is the shared one with this revision.
  function settle(slug, g, rev, hash) {
    var n = note(slug), at = -1;
    n.sent.forEach(function (s, i) { if (s.rev === rev) at = i; });
    // Older sends can no longer be taken; a newer one still on its way can.
    n.sent = n.sent.slice(at + 1);
    n.g = g; n.rev = rev; n.hash = hash;
    store(K + slug, n);
  }

  // --- the server ---
  function post(path, body, keep) {
    var stop = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = stop && setTimeout(function () { stop.abort(); }, NET_WAIT);
    var opts = { method: 'POST', body: body, headers: { 'content-type': 'application/json' } };
    if (stop) opts.signal = stop.signal;
    if (keep) opts.keepalive = true;
    return fetch(api + path, opts).then(function (r) {
      return r.ok ? r.json().then(function (b) { return { status: 200, body: b }; }) : { status: r.status };
    }).catch(function () { return { status: 0 }; }).then(function (r) { clearTimeout(timer); return r; });
  }
  function goodHead(h) { return !!h && typeof h.rev === 'string' && typeof h.version === 'number'; }
  function goodSave(s) {
    return goodHead(s) && Array.isArray(s.log) && Array.isArray(s.data) && s.data.length > 0 && s.data.every(function (e) {
      return Array.isArray(e) && typeof e[0] === 'string' && e[0] && typeof e[1] === 'string' && !ROOM_KEY.test(e[0]);
    });
  }
  // {g, saves} or, with a game, {g, save}; null when there is no answer to trust or no other device.
  function read(slug) {
    var id = me();
    if (!id) return Promise.resolve(null);
    return post('/read', JSON.stringify(slug ? { player: id, game: slug } : { player: id })).then(function (r) {
      var b = r.body;
      if (r.status !== 200 || !b || id !== me()) return null;
      if (b.group === null) { setGroup(id, null); return null; }
      if (typeof b.group !== 'string') return null;
      if (slug ? b.save !== null && !goodSave(b.save) : !b.saves || typeof b.saves !== 'object') return null;
      setGroup(id, b.group);
      return { g: b.group, saves: b.saves, save: b.save };
    });
  }
  // 'ok', 'other' (the server holds a save this one is not built on), 'big' or 'failed'. Over: the
  // revision the player chose to replace.
  function send(slug, version, data, over) {
    var g = group(), id = me(), n = note(slug), rev = newRev();
    if (!g || !data.length) return Promise.resolve('failed');
    if (bytes(JSON.stringify(data)) > MAX) return Promise.resolve('big');
    var bases = n.sent.map(function (s) { return s.rev; });
    if (n.rev) bases.push(n.rev);
    if (over) bases.push(over);
    var hash = hashOf(data);
    n.sent = n.sent.concat({ rev: rev, hash: hash }).slice(-SENT);
    if (!store(K + slug, n)) return Promise.resolve('failed'); // never sent without being written down
    var body = { player: id, game: slug, version: version, rev: rev, bases: bases, data: data };
    if (n.t) body.played = n.t;
    body = JSON.stringify(body);
    return post('', body, bytes(body) <= KEEPALIVE).then(function (r) {
      if (r.status === 200) {
        if (note(slug).sent.some(function (s) { return s.rev === rev; })) settle(slug, g, rev, hash);
        return 'ok';
      }
      if (r.status === 403) setGroup(id, null);
      if (r.status !== 409) return 'failed';
      n = note(slug);
      n.sent = n.sent.filter(function (s) { return s.rev !== rev; });
      store(K + slug, n);
      return 'other';
    });
  }

  // --- putting another device's save here (the shelf only) ---
  function write(slug, was, data) {
    var head = 'ai-pelit:' + slug + ':';
    was.forEach(function (e) { localStorage.removeItem(head + e[0]); });
    data.forEach(function (e) { localStorage.setItem(head + e[0], e[1]); });
  }
  // 'ok', 'open' (the game is open in another tab), 'changed' (this phone's save is no longer the
  // one the choice was made on) or 'failed'. live() turns false when nobody waits for it any more.
  function install(slug, g, save, hash, live) {
    if (!navigator.locks) return Promise.resolve('failed');
    var stop = new AbortController();
    var timer = setTimeout(function () { stop.abort(); }, LOCK_WAIT);
    return navigator.locks.request('ai-pelit:peli:' + slug, { signal: stop.signal }, function () {
      clearTimeout(timer);
      var was = snapshot(slug);
      if (!live() || hashOf(was) !== hash) return 'changed';
      try {
        write(slug, was, save.data);
      } catch (e) { // the phone is full: its own save goes back
        try { write(slug, snapshot(slug), was); } catch (err) {}
        return 'failed';
      }
      var n = note(slug);
      n.t = save.played || undefined;
      n.put = save.rev;
      n.sent = [];
      store(K + slug, n);
      settle(slug, g, save.rev, hashOf(snapshot(slug)));
      return 'ok';
    }).catch(function () { return 'open'; });
  }

  // Compares this phone's save of a game with the shared one, and sends or brings it when only one
  // of them has moved on. head: {rev, version} from the list of all, or the whole save. Answers
  // {ask: save, hash} when both have, else null.
  function compare(slug, version, g, head, live) {
    var mine = snapshot(slug), hash = hashOf(mine), n = note(slug);
    if (!head) return hash ? send(slug, version, mine).then(none) : Promise.resolve(null);
    if (head.version > version) return Promise.resolve(null); // this phone's games are not updated yet
    var ours = n.sent.filter(function (s) { return s.rev === head.rev; })[0];
    if (ours) {
      settle(slug, g, ours.rev, ours.hash);
      n = note(slug);
    }
    if (n.rev === head.rev) {
      if (n.g !== g) settle(slug, g, n.rev, n.hash);
      // A game that cleared its own save stays so here: an empty save is never sent.
      return hash && hash !== n.hash ? send(slug, version, mine).then(none) : Promise.resolve(null);
    }
    if (!head.data) {
      return read(slug).then(function (r) {
        return r && r.save && live() ? compare(slug, version, r.g, r.save, live) : null;
      });
    }
    if (hash === hashOf(head.data)) { settle(slug, g, head.rev, hash); return Promise.resolve(null); }
    // What this phone's save was built on: the last of its own sends the shared save went on from
    // (its answer was lost), or the last one it had.
    var base = n.sent.filter(function (s) { return head.log.indexOf(s.rev) >= 0; }).pop() ||
      (n.rev && (n.g === g || head.log.indexOf(n.rev) >= 0) ? n : null);
    if (!hash || (base && base.hash === hash)) return install(slug, g, head, hash, live).then(none);
    return Promise.resolve(navigator.locks ? { ask: head, hash: hash } : null);
  }
  function none() { return null; }

  // --- a game page: sends only ---
  function gamePage(slug, version) {
    var last = hashOf(snapshot(slug)), put = note(slug).put;
    function leave() {
      var data = snapshot(slug), hash = hashOf(data), n = note(slug);
      if (hash !== last) {
        last = hash;
        // Kept on every phone, sent by none that is not joined: a phone joined later can then
        // say when each game was last played.
        n.t = Date.now();
        store(K + slug, n);
      }
      if (!group() || !hash || hash === n.hash) return;
      if (n.sent.length && n.sent[n.sent.length - 1].hash === hash) return; // on its way already
      send(slug, version, data);
    }
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') leave(); });
    window.addEventListener('pagehide', leave);
    // Back to a game page the browser kept whole: when the shelf has brought another save since,
    // the page still holds the old one and starts over from the new.
    window.addEventListener('pageshow', function (e) { if (e.persisted && note(slug).put !== put) location.reload(); });
  }

  // --- the shelf ---
  var catalog = function () { return null; }, status = function () {};
  var turn = 0; // the opening going on: a newer one, or cancel(), ends the older
  var syncing = 0, askedAt = 0, box = null, said = false;
  function newest(game) { return game.versions[game.versions.length - 1].n; }

  // Every game once: sends and brings what it can. What needs a choice waits until its game opens.
  function sync() {
    if (!me() || document.visibilityState === 'hidden') return;
    if (!group() && askedAt && Date.now() - askedAt < ASK_AGAIN) return;
    askedAt = Date.now();
    var round = ++syncing;
    function live() { return round === syncing; }
    read().then(function (r) {
      if (!r || !live()) return;
      var games = (catalog() || { games: [] }).games.slice();
      (function next() {
        var game = games.shift();
        if (!game || !live()) return;
        var head = r.saves[game.slug] || null;
        if (head && !goodHead(head)) return next();
        compare(game.slug, newest(game), r.g, head, live).then(next, next);
      })();
    });
  }

  function when(ms) {
    if (!ms) return 'aika ei tiedossa';
    var d = new Date(ms);
    return 'pelattu ' + d.getDate() + '.' + (d.getMonth() + 1) + '. klo ' + d.getHours() + '.' + ('0' + d.getMinutes()).slice(-2);
  }
  function node(tag, text, cls) {
    var n = document.createElement(tag);
    if (text) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  }
  function closeBox() { if (box) box.remove(); box = null; }
  // The question; pick(which, fail) runs a choice, and fail(text) lets the player try again.
  function ask(slug, title, save, pick) {
    closeBox();
    box = node('div', '', 'save-ask');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', 'Kumpi tallennus jatkaa?');
    var card = box.appendChild(node('div'));
    card.appendChild(node('h2', 'Kumpi tallennus jatkaa?'));
    card.appendChild(node('p', title + ': olet pelannut kahdella laitteella eri suuntiin. Valitse, kummasta jatketaan. Toinen häviää lopullisesti molemmilta laitteilta.'));
    var error = node('p', '', 'save-error');
    error.setAttribute('role', 'alert');
    var buttons = [['tama', 'Tämä laite', when(note(slug).t)], ['toinen', 'Toinen laite', when(save.played)], ['peru', 'Peru', '']].map(function (b) {
      var btn = card.appendChild(node('button', b[1], b[0] === 'peru' ? 'secondary' : 'button'));
      btn.type = 'button';
      btn.setAttribute('data-valinta', b[0]);
      if (b[2]) btn.appendChild(node('small', b[2]));
      btn.addEventListener('click', function () {
        if (b[0] === 'peru') return cancel();
        buttons.forEach(function (o) { o.disabled = o !== buttons[2]; });
        error.textContent = '';
        pick(b[0], function (text) {
          error.textContent = text;
          buttons.forEach(function (o) { o.disabled = false; });
        });
      });
      return btn;
    });
    card.appendChild(error);
    document.body.appendChild(box);
    buttons[2].focus();
  }
  function say(text) { if (text || said) status(text); said = !!text; }
  function cancel() { turn++; closeBox(); say(''); }

  // Brings the game's save up to date and calls open(): after OPEN_WAIT at the latest, unless the
  // player has a choice to make. Never calls it once a newer opening or cancel() has come.
  function beforePlay(game, open) {
    cancel();
    syncing++; // the round over every game must not hold this one up
    var my = turn, slug = game.slug, version = newest(game), asked = false, timer = 0;
    function live() { return my === turn; }
    function go() {
      if (!live()) return;
      clearTimeout(timer);
      cancel();
      open();
    }
    function look() {
      read(slug).then(function (r) {
        if (!live()) return null;
        return r && compare(slug, version, r.g, r.save, live).then(function (c) { return c && { g: r.g, ask: c.ask, hash: c.hash }; });
      }).then(function (c) {
        if (!live()) return;
        if (!c) return go();
        clearTimeout(timer);
        asked = true;
        say('');
        ask(slug, game.title, c.ask, function (which, fail) {
          var mine = snapshot(slug);
          (which === 'tama' ? hashOf(mine) === c.hash ? send(slug, version, mine, c.ask.rev) : Promise.resolve('changed')
            : install(slug, c.g, c.ask, c.hash, live)).then(function (done) {
            if (!live()) return;
            if (done === 'ok') go();
            else if (done === 'other' || done === 'changed') look(); // it moved on meanwhile: compare again
            else if (done === 'open') fail('Peli on auki toisessa ikkunassa. Sulje se ja yritä uudelleen.');
            else if (done === 'big') fail('Tämän laitteen tallennus on liian iso siirrettäväksi.');
            else fail('Valinta ei onnistunut. Tarkista verkko ja yritä uudelleen.');
          });
        });
      }).catch(function () { if (!asked) go(); });
    }
    say('Haetaan tallennus…');
    timer = setTimeout(go, OPEN_WAIT);
    look();
  }

  window.AiPelitSiirto = {
    joined: function () { return !!group(); },
    // The shelf's page: games() gives the catalog, show(text) shows a word in its header.
    shelf: function (games, show) {
      catalog = games; status = show;
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') sync(); });
      window.addEventListener('pageshow', function (e) { if (e.persisted) { cancel(); sync(); } });
    },
    sync: sync,
    beforePlay: beforePlay,
    cancel: cancel,
    tooBig: function (slug) { return !!group() && bytes(JSON.stringify(snapshot(slug))) > MAX; },
  };

  var at = location.pathname.match(/\/games\/([^/]+)\/v(\d+)\//);
  if (at && !script.hasAttribute('data-shelf')) gamePage(at[1], Number(at[2]));
})();
