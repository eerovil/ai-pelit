// Desktop keys for the games (#752). back.js loads this in every game. A key press becomes a
// finger on the game's own touch controls: WASD or the arrows hold and push its stick, Space
// presses its button, and so does a mouse click on the play area. So a published game needs no new
// version. In a game with no such button the mouse goes on working as one more finger beside the
// keys. A game not in GAMES below gets nothing.
//
// A new version that moves or renames a control must keep its line in GAMES right:
// tests/test_nappaimet.py runs every line against the game's newest version.
(function () {
  'use strict';
  if (window.AiPelitKeys || !window.PointerEvent) return;

  // ---- Where a control is ----
  // A place is a CSS selector, [x, y] as shares of the game's canvas, or a function. A function
  // reads the game's own layout (its top-level names are visible here) and returns a button of it,
  // {x, y, r}, {cx, cy, r}, {x, y, w, h} or {rect}, or a [x, y] in the canvas's pixels. Nothing
  // there now (null, an error, a hidden element): the key does nothing.
  function canvas() { return document.getElementById('c') || document.querySelector('canvas'); }
  function point(place) {
    var el, r, p;
    if (typeof place === 'string') {
      var all = document.querySelectorAll(place);
      for (var i = 0; i < all.length; i++) {
        el = all[i]; r = el.getBoundingClientRect();
        if (r.width && r.height && !el.disabled) return { x: r.left + r.width / 2, y: r.top + r.height / 2, el: el };
      }
      return null;
    }
    r = canvas().getBoundingClientRect();
    if (typeof place !== 'function') return { x: r.left + r.width * place[0], y: r.top + r.height * place[1], el: canvas() };
    try { p = place(); } catch (e) { return null; }
    if (!p) return null;
    if (p.rect) p = { x: p.rect[0], y: p.rect[1], w: p.rect[2], h: p.rect[3] };
    var x = p.length ? p[0] : 'cx' in p ? p.cx : p.w ? p.x + p.w / 2 : p.x;
    var y = p.length ? p[1] : 'cy' in p ? p.cy : p.h ? p.y + p.h / 2 : p.y;
    return isFinite(x) && isFinite(y) ? { x: r.left + x, y: r.top + y, rx: p.r || p.w / 2 || 0, ry: p.r || p.h / 2 || 0 } : null;
  }

  // ---- Fingers ----
  // The browser refuses to capture a pointer that is not really there, so capture is answered here
  // for our own ids only.
  var FIRST = 9000, next = 0, fingers = {};
  var P = Element.prototype, setCapture = P.setPointerCapture, freeCapture = P.releasePointerCapture, hasCapture = P.hasPointerCapture;
  function ours(id) { return id >= FIRST && id < FIRST + 1000; }
  P.setPointerCapture = function (id) {
    if (!ours(id)) return setCapture.call(this, id);
    if (fingers[id]) fingers[id].to = this;
  };
  P.releasePointerCapture = function (id) {
    if (!ours(id)) return freeCapture.call(this, id);
    if (fingers[id] && fingers[id].to === this) fingers[id].to = null;
  };
  P.hasPointerCapture = function (id) {
    return ours(id) ? !!fingers[id] && fingers[id].to === this : hasCapture.call(this, id);
  };
  function send(f, type) {
    var to = f.to || f.on;
    if (!to.isConnected) to = document.body;
    to.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, composed: true, view: window, pointerId: f.id, pointerType: 'touch', isPrimary: false,
      clientX: f.x, clientY: f.y, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerdown' || type === 'pointermove' ? 1 : 0,
    }));
  }
  function down(at) {
    var on = document.elementFromPoint(at.x, at.y);
    // A menu lies over the control: the press is not for the game's button under it.
    if (!on || (at.el && !at.el.contains(on))) return null;
    var f = { id: FIRST + next++ % 1000, x: at.x, y: at.y, on: on, to: null };
    fingers[f.id] = f;
    send(f, 'pointerdown');
    return f;
  }
  function move(f, x, y) { if (f.x !== x || f.y !== y) { f.x = x; f.y = y; send(f, 'pointermove'); } }
  function up(f, cancel) { if (fingers[f.id]) { send(f, cancel ? 'pointercancel' : 'pointerup'); delete fingers[f.id]; } }

  // ---- The keys of each game ----
  // hint: what the player is told. sticks: { at, reach (px a full push is), fast (px with Shift),
  // axis, slide (px a second: the finger goes on moving, for a game steered by dragging) }.
  // keys: a place to hold, or { at, click | swipe: [dx, dy] | slide: [vx, vy] }, or
  // { pick }, a function that returns one of those for the moment.
  // look: { on, mine }: a click gives the game the mouse, and moving it turns the camera as the
  // looking finger does. on: the round runs and wants no pointer; mine: the game's own record of
  // the looking finger; aim: a key whose finger the mouse moves instead while it is held. The key
  // named Mouse is what a click does, then and in a game without look; unless a game names its own
  // it is Space's button. A Space that is a spot on the canvas needs none: a click is a finger there.
  // regrip: the game forgets the stick when another finger lifts, so it is taken again.
  /* global BTN, W, H, buttons, button, home, jumpBtn, useBtn, btns, controls, thumbTop, layout, mode, L,
     G, S, laneX, laneW, hitY, skating, skatePads, vButton, phase, look, eye, lookPtr, painting, playing, racing, G3D, pipePush */
  function id(name) { return function () { return buttons().find(function (b) { return b.id === name || b.k === name; }); }; }
  function named(name) { return function () { return buttons()[name]; }; }
  function first() {
    var places = arguments;
    return function () { for (var i = 0; i < places.length; i++) { var p = places[i](); if (p) return p; } return null; };
  }
  function lane(i) { return function () { return [laneX + laneW * (i + 0.5), hitY]; }; }
  function pesis(k, a) { return function () { return layout(mode()).find(function (b) { return b.k === k && (!a || b.a === a); }); }; }
  function court(k) { return function () { return buttons.find(function (b) { return b.k === k; }); }; }
  function track(dx) {
    return { at: function () { return [W * (dx < 0 ? 0.3 : 0.7), H * 0.55]; }, swipe: [dx, 0] };
  }
  function ski(side) {
    var swipe = track(side * 60);
    return { pick: function () { return skating() ? { at: function () { return skatePads()[side < 0 ? 0 : 1]; } } : swipe; } };
  }
  function air(dx, dy) { return { at: function () { return phase === 'air' ? [W / 2, H / 2] : null; }, swipe: [dx, dy] }; }
  var LEFT = [0.2, 0.7], MIDDLE = [0.5, 0.6];
  var stick = [{ at: LEFT }], mouse = ' · Klikkaa peliä: hiiri katsoo, Esc vapauttaa';
  function inPlay() { return mode === 'play'; }
  function lookFinger() { return look; }
  var jump = { sticks: stick, keys: { Space: function () { return jumpBtn(); } }, hint: 'WASD: liiku · Välilyönti tai klikkaus: hyppää' + mouse, look: { on: inPlay, mine: lookFinger } };
  var GAMES = {
    areena: { sticks: stick, keys: { Space: id('sword'), KeyE: id('bow'), Shift: id('dash') }, hint: 'WASD: liiku · Välilyönti tai klikkaus: miekka · E: jousi · Vaihto: väistö' },
    crossi: {
      keys: { Left: '#taakse', Right: '#eteen', Up: '#kaasu', Down: '#jarru', Space: '#kaasu', KeyP: { at: '#tauko, #jatka', click: true },
        // After a crash the game's own tap on the picture goes back to the last flag at once.
        Mouse: { pick: function () { return S.down > 0.25 ? null : '#kaasu'; } } },
      hint: 'W, välilyönti tai klikkaus: kaasu · S: jarru · A D: nojaa · P: tauko',
    },
    ralli: {
      // The left half steers, the right half is gas and brake. The touch layer lies over the canvas.
      sticks: [
        { at: function () { return mode === 'ajo' ? [innerWidth * 0.25, innerHeight * 0.6] : null; }, reach: 110, axis: 'x' },
        { at: function () { return mode === 'ajo' ? [innerWidth * 0.75, innerHeight * 0.5] : null; }, reach: 110, axis: 'y' },
      ],
      keys: { Space: '#kasijarru', KeyP: { at: '#tauko, #jatka', click: true } },
      hint: 'W: kaasu · S: jarru · A D: ohjaa · Välilyönti: käsijarru · P: tauko',
    },
    hiihto: {
      keys: { Space: [0.5, 0.55], ArrowLeft: ski(-1), ArrowRight: ski(1), KeyA: track(-60), KeyD: track(60), KeyV: function () { return skating() ? null : vButton(); } },
      hint: 'Välilyönti: potku · ← →: latu tai luistelupotku · A D: vaihda latua · V: tyyli',
    },
    jaalautta: { sticks: stick, keys: { Space: function () { return button(); } }, hint: 'WASD: liiku · Välilyönti tai klikkaus: syöksy' },
    jalkapallo: { sticks: stick, keys: { Space: court('shoot'), KeyE: court('pass') }, hint: 'WASD: liiku · Välilyönti tai klikkaus: laukaus · E: syöttö' },
    kaahari: {
      keys: { Left: function () { return BTN.left; }, Right: function () { return BTN.right; }, Space: function () { return BTN.drift; }, KeyE: function () { return BTN.item; }, Up: function () { return BTN.item; } },
      hint: 'A D: käänny · Välilyönti tai klikkaus: drifti · E: esine',
    },
    kameleontti: {
      sticks: stick,
      keys: { Space: first(id('hyppy'), id('ylös')), KeyE: first(id('ammu'), id('maalaa'), id('muutu')), KeyR: first(id('asento'), id('alas')), KeyT: id('asento-'), KeyQ: first(id('lennä'), id('takaisin')), Enter: first(id('sulje'), id('valmis')), Mouse: id('ammu') },
      look: { on: function () { return playing() && !painting; }, mine: lookFinger },
      hint: 'WASD: liiku · Välilyönti: hyppää · E: ammu, maalaa tai muutu · R T: asento · Q: lennä · Enter: valmis' + mouse,
    },
    kirjasto: { sticks: stick, keys: { Space: '#toimi' }, hint: 'WASD: liiku · Välilyönti tai klikkaus: toimi' },
    kirkkis: { sticks: [{ at: LEFT, reach: 60, fast: 110 }], hint: 'WASD: liiku · Vaihto: juokse' + mouse, look: { on: function () { return racing() && phase !== 'end' && G3D.ok; }, mine: function () { return eye; } } },
    koipeliini: { keys: { Left: '#blue', Right: '#red' }, hint: 'A: sininen jalka · D: oranssi jalka' },
    koulupako: { sticks: stick, keys: { Space: jump.keys.Space, KeyE: function () { return useBtn(); } }, hint: 'WASD: liiku · Välilyönti tai klikkaus: hyppää · E: käytä' + mouse, look: jump.look },
    labyrintti: { sticks: stick, hint: 'WASD: liiku' + mouse, look: { on: inPlay, mine: function () { return eye; } } },
    lumikola: { sticks: stick, keys: { KeyE: { at: '#vaihda', click: true }, KeyQ: { pick: function () { return { at: '#suutin', swipe: pipePush(1) }; } }, KeyR: { pick: function () { return { at: '#suutin', swipe: pipePush(-1) }; } } }, hint: 'WASD: liiku · E: vaihda työväline · Q R: käännä lingon putkea' },
    'last-signal': {
      sticks: [{ at: '#stick' }],
      keys: { Space: { at: '#act', click: true }, KeyE: { at: '#act2', click: true }, KeyQ: { at: '#ping', click: true }, KeyF: { at: '#harp', click: true },
        // At the helm a click steers, and inside and on the ice it walks: only a diver's click acts.
        Mouse: { pick: function () { return G.mode === 'dive' ? { at: '#act', click: true } : null; } } },
      hint: 'WASD: liiku · Välilyönti: toimi · E: toinen toiminto · Q: ping · F: harppuuna',
    },
    'lattia-on-laavaa': { sticks: stick, keys: { Space: named('jump'), KeyE: named('shove') }, hint: 'WASD: liiku · Välilyönti tai klikkaus: hyppää · E: tönäise' },
    koiralenkki: { sticks: stick, keys: { Space: function () { return button(); } }, hint: 'WASD: liiku · Välilyönti tai klikkaus: pidä hihnasta tai syöksy' },
    lentokone: {
      sticks: [{ at: function () { return L.stickHome; } }],
      keys: {
        KeyR: { at: function () { return L.thr; }, slide: [0, -200] }, KeyF: { at: function () { return L.thr; }, slide: [0, 200] },
        KeyG: function () { return L.gear; }, KeyV: function () { return L.flaps; }, KeyB: function () { return L.brake; }, KeyP: function () { return L.pause; },
      },
      hint: 'WASD: ohjaa · R F: kaasu · G: telineet · V: laipat · B: jarru · P: tauko · Raahaa hiirellä: katso',
    },
    lentopallo: { keys: { Left: court('left'), Right: court('right'), Up: court('jump'), Space: court('jump') }, hint: 'A D: liiku · Välilyönti tai klikkaus: hyppää' },
    mohkale: { sticks: stick, keys: { Space: '#dig', Enter: { at: '#leave', click: true } }, hint: 'WASD: liiku · Välilyönti tai klikkaus: kaiva · Enter: lähde' },
    myrskysaari: { sticks: stick, keys: jump.keys, hint: jump.hint, look: { on: function () { return playing(); }, mine: lookFinger } },
    'nelja-varia': {
      keys: { KeyA: '.nappi[data-i="0"]', KeyS: '.nappi[data-i="1"]', KeyD: '.nappi[data-i="2"]', KeyF: '.nappi[data-i="3"]' },
      hint: 'A S D F: punainen, keltainen, vihreä, sininen',
    },
    orava: { sticks: [{ at: '#stick' }], keys: { Space: '#jump' }, hint: 'WASD: liiku · Välilyönti tai klikkaus: hyppää' },
    palikkamaa: {
      sticks: [{ at: function () { return home(); } }],
      // A click digs, places and looks where it is, as a finger does, so it is never the jump.
      keys: { Space: '#up', KeyC: '#downB', Mouse: { pick: function () { return null; } } },
      hint: 'WASD: liiku · Välilyönti: hyppää · C: alas · Hiiri: klikkaa, pidä pohjassa tai raahaa',
    },
    pallorata: { sticks: [{ at: MIDDLE, slide: 420, axis: 'x' }], hint: 'A D: ohjaa palloa' },
    pesis: {
      keys: { Space: pesis('bat'), Left: pesis('foot', 1), Right: pesis('foot', 2), Digit1: pesis('throw', 1), Digit2: pesis('throw', 2), Digit3: pesis('throw', 3), Digit4: pesis('throw', 4) },
      hint: 'Välilyönti tai klikkaus: lyö · A D: juoksuaskeleet · 1 2 3: heitä pesälle · 4: heitä kotiin',
    },
    piano: {
      keys: { KeyD: lane(0), KeyF: lane(1), KeyJ: lane(2), KeyK: lane(3), Digit1: lane(0), Digit2: lane(1), Digit3: lane(2), Digit4: lane(3) },
      hint: 'D F J K tai 1 2 3 4: koskettimet',
    },
    pomppukeppi: { sticks: [{ at: MIDDLE }], hint: 'WASD: ohjaa' },
    pomppulento: { keys: { Space: MIDDLE, Up: MIDDLE }, hint: 'Välilyönti: pomppaa' },
    pulkkamaki: {
      sticks: [{ at: MIDDLE, reach: function () { return Math.min(innerWidth, innerHeight) * 0.26; } }], keys: { Space: [0.7, 0.6] }, regrip: true,
      hint: 'A D: ohjaa · Välilyönti: vauhtia · Ilmassa WASD: temppu, Välilyönti pohjassa: ote',
    },
    raketti: { sticks: [{ at: MIDDLE, reach: 80 }], hint: 'WASD: ohjaa rakettia' },
    seittisankari: {
      sticks: stick, keys: { Space: named('web'), KeyE: named('jump'), KeyQ: named('pull'), Mouse: named('web') },
      look: { on: function () { return playing(); }, mine: function () { return lookPtr; }, aim: 'KeyQ' },
      hint: 'WASD: liiku · Välilyönti tai klikkaus: seitti · E: hyppää · Q: veto' + mouse,
    },
    skuutti: { keys: { Space: MIDDLE, Left: air(-60, 0), Right: air(60, 0), Up: air(0, -60), Down: air(0, 60) }, hint: 'Välilyönti pohjassa: kyykkyyn, irti: vauhtia · Ilmassa WASD: temput' },
    trampoliini: {
      keys: { Space: MIDDLE, Left: '#pad [data-act=taakse]', Right: '#pad [data-act=eteen]', Up: '#pad [data-act=kierre]' },
      hint: 'Välilyönti pohjassa: kyykkyyn · A D: voltti taakse tai eteen · W: kierre',
    },
    uimahyppy: { keys: { Space: MIDDLE, Left: '#pad [data-act=kierre]', Right: '#pad [data-act=voltti]' }, hint: 'Välilyönti: ponnista · A: kierre · D: voltti' },
    unohdetut: {
      sticks: stick,
      keys: { Space: { pick: function () { return mode === 'talk' ? '#talk' : mode === 'card' ? '#card' : id('hit'); } }, Shift: id('dodge'), KeyE: id('cast') },
      hint: 'WASD: liiku · Välilyönti tai klikkaus: lyö ja jatka juttua · Vaihto: väistä · E: loitsu',
    },
    'vain-ylos': jump,
    voimistelu: {
      keys: { Space: MIDDLE, Up: { at: MIDDLE, swipe: [0, -80] }, Left: { at: MIDDLE, swipe: [-80, 0] }, Right: { at: MIDDLE, swipe: [80, 0] } },
      hint: 'Välilyönti pohjassa: vedä koukkuun · W: irrota · A D: kierre',
    },
    vuoristorata: { keys: { Space: '#vauhti', Up: '#vauhti', Down: '#jarru' }, hint: 'Välilyönti, W tai klikkaus: vauhtia · S: jarru' },
    yliaani: { sticks: [{ at: MIDDLE, slide: 500 }], hint: 'WASD: ohjaa' },
    yoajo: {
      // One thumb, or two: steering on the left half and the pedals on the right.
      sticks: [
        { at: function () { return controls === 'yksi' ? [W * 0.5, Math.max(thumbTop() + 70, H * 0.7)] : null; } },
        { at: function () { return controls === 'yksi' ? null : [W * 0.25, Math.max(thumbTop() + 70, H * 0.7)]; }, reach: 110, axis: 'x' },
        { at: function () { return controls === 'yksi' ? null : [W * 0.75, Math.max(thumbTop() + 70, H * 0.7)]; }, reach: 110, axis: 'y' },
      ],
      keys: { KeyL: function () { return btns.find(function (b) { return b.id === 'lights'; }); } },
      hint: 'W: kaasu · S: jarru · A D: ohjaa · L: valot',
    },
  };

  var match = location.pathname.match(/\/games\/([^/]+)\/v\d+\//);
  var game = match && Object.prototype.hasOwnProperty.call(GAMES, match[1]) ? GAMES[match[1]] : null;
  window.AiPelitKeys = { games: GAMES };
  if (!game) return;
  var sticks = (game.sticks || []).map(function (s) { return { s: s, f: null, x0: 0, y0: 0 }; });
  var keys = game.keys || {};
  if (!keys.Mouse && keys.Space && !Array.isArray(keys.Space)) keys.Mouse = keys.Space;

  // ---- Keys ----
  var SIDES = { KeyA: 'Left', ArrowLeft: 'Left', KeyD: 'Right', ArrowRight: 'Right', KeyW: 'Up', ArrowUp: 'Up', KeyS: 'Down', ArrowDown: 'Down', ShiftLeft: 'Shift', ShiftRight: 'Shift' };
  var held = {};     // code -> true, or { f, slide } while it holds a finger
  var tabbed = false;  // the player walks the page's own buttons with Tab: Space and Enter are theirs
  function side(name) { for (var k in held) if (SIDES[k] === name) return 1; return 0; }
  function steer() {
    var dx = side('Right') - side('Left'), dy = side('Down') - side('Up');
    sticks.forEach(function (st) {
      var s = st.s, x = s.axis === 'y' ? 0 : dx, y = s.axis === 'x' ? 0 : dy, d = Math.hypot(x, y);
      if (!d) { if (st.f) up(st.f); st.f = null; return; }
      if (!st.f) {
        var at = point(s.at);
        st.f = at && down(at);
        if (!st.f) return;
        st.x0 = at.x; st.y0 = at.y;
      }
      st.vx = x / d; st.vy = y / d;
      if (s.slide) { run(); return; }
      var reach = s.fast && side('Shift') ? s.fast : typeof s.reach === 'function' ? s.reach() : s.reach || 60;
      move(st.f, st.x0 + st.vx * reach, st.y0 + st.vy * reach);
    });
  }
  // Fingers that go on moving while their key is down.
  var frame = 0, last = 0;
  function run() { if (!frame) { last = performance.now(); frame = requestAnimationFrame(slide); } }
  function slide(now) {
    var dt = Math.min(0.05, Math.max(0, now - last) / 1000), more = false, k;
    last = now; frame = 0;
    sticks.forEach(function (st) {
      if (st.f && st.s.slide) { more = true; move(st.f, st.f.x + st.vx * st.s.slide * dt, st.f.y + st.vy * st.s.slide * dt); }
    });
    for (k in held) if (held[k].slide) { more = true; move(held[k].f, held[k].f.x + held[k].slide[0] * dt, held[k].f.y + held[k].slide[1] * dt); }
    if (more) frame = requestAnimationFrame(slide);
  }
  function binding(code) {
    var b = keys[code] || keys[SIDES[code]];
    if (b && b.pick) { try { b = b.pick(); } catch (e) { return null; } }
    return b && (typeof b === 'object' && !Array.isArray(b) ? b : { at: b });
  }
  function press(code) {
    var b = binding(code), at = b && point(b.at);
    held[code] = true;
    if (!at) return;
    if (b.click) { var on = document.elementFromPoint(at.x, at.y); if (at.el.contains(on)) at.el.click(); return; }
    var f = down(at);
    if (!f) return;
    if (b.swipe) { move(f, at.x + b.swipe[0], at.y + b.swipe[1]); up(f); return; }
    held[code] = { f: f, slide: b.slide };
    if (b.slide) run();
  }
  function letGo(code, cancel) {
    var h = held[code];
    delete held[code];
    if (!h || !h.f) return;
    up(h.f, cancel);
    if (game.regrip && !cancel) { sticks.forEach(function (st) { if (st.f) up(st.f, true); st.f = null; }); steer(); }
  }
  function letAllGo() {
    Object.keys(held).forEach(function (code) { letGo(code, true); });
    sticks.forEach(function (st) { if (st.f) up(st.f, true); st.f = null; });
  }
  function typing(el) { return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)); }
  function used(code) { return !!(keys[code] || keys[SIDES[code]] || (sticks.length && SIDES[code])); }
  function onDown(e) {
    if (e.key === 'Tab') tabbed = true;
    if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || !used(e.code) || typing(e.target)) return;
    if (tabbed && (e.code === 'Space' || e.code === 'Enter') && e.target.closest && e.target.closest('button, a')) return;
    e.preventDefault();   // no page scrolling, and no press of the button the mouse last clicked
    if (e.repeat && held[e.code]) steer();   // held down while a menu still lay over the stick
    if (e.repeat || held[e.code]) return;
    press(e.code);
    steer();
  }
  function onUp(e) { if (held[e.code]) { letGo(e.code); steer(); } }
  // In a room the game plays in the room page's frame: after a click on the room bar the keys go to
  // that page, so they are heard there too, as long as this frame is there.
  var pages = [window];
  try { if (window.parent !== window && window.parent.AiPelitRoomShell) pages.push(window.parent); } catch (e) {}
  function listen(how) { pages.forEach(function (w) { w[how]('keydown', onDown); w[how]('keyup', onUp); w[how]('blur', letAllGo); }); }
  listen('addEventListener');
  window.addEventListener('pageshow', function () { listen('addEventListener'); });
  window.addEventListener('pagehide', function () { listen('removeEventListener'); });
  // The browser tells nothing of a key let go elsewhere, and a turned or resized window moves the
  // controls from under the fingers.
  ['pagehide', 'resize'].forEach(function (type) { window.addEventListener(type, letAllGo); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) letAllGo(); });
  window.addEventListener('pointerdown', function (e) { if (e.isTrusted) tabbed = false; }, true);

  // ---- A click does what Space does ----
  // Only on the play area itself: a click on one of the game's drawn buttons is that button's, and
  // when the action is not there now the click is a finger as before.
  function onButton(e) {
    return Object.keys(keys).some(function (code) {
      var b = code !== 'Mouse' && binding(code), at = b && typeof b.at === 'function' && point(b.at);
      return at && Math.abs(e.clientX - at.x) < at.rx + 16 && Math.abs(e.clientY - at.y) < at.ry + 16;
    });
  }
  if (keys.Mouse && !game.look) window.addEventListener('pointerdown', function (e) {
    if (!e.isTrusted || e.pointerType !== 'mouse' || e.button || held.Mouse || e.target !== canvas() || onButton(e)) return;
    var b = binding('Mouse'), at = b && point(b.at);
    if (!at) return;
    e.stopImmediatePropagation();
    press('Mouse');
  }, true);
  window.addEventListener('pointerup', function (e) { if (e.isTrusted && e.pointerType === 'mouse' && !e.button && held.Mouse) letGo('Mouse'); }, true);

  // ---- The mouse turns the camera ----
  // The browser hides the pointer and gives its movements (pointer lock). A menu needs the pointer,
  // so it is given back whenever the round stops or something lies over the game, and taken again
  // when play goes on. After Esc it is the player's until the next click on the game or in a menu.
  if (game.look && P.requestPointerLock) (function () {
    var wanted = false, freed = false, finger = null, timer = 0;
    function locked() { return !!document.pointerLockElement && document.pointerLockElement === canvas(); }
    function clear(x, y) { return document.elementFromPoint(innerWidth * x, innerHeight * y) === canvas(); }
    function free() { try { return !!game.look.on() && clear(0.5, 0.5) && clear(0.6, 0.35); } catch (e) { return false; } }
    function drop() { if (finger) up(finger, true); finger = null; }
    // The game forgets its fingers at a new round or place: then ours is put down afresh.
    function grip() {
      var mine = game.look.mine();
      if (finger && fingers[finger.id] && mine && mine.id === finger.id) return;
      drop();
      if (!mine) finger = down(point([0.6, 0.35]));
    }
    function check() {
      if (locked()) {
        if (free()) grip(); else { freed = true; drop(); letGo('Mouse', true); document.exitPointerLock(); }
      } else if (wanted && !document.hidden && free()) {
        var asked = canvas().requestPointerLock();
        if (asked && asked.catch) asked.catch(function () { wanted = false; });
      }
    }
    document.addEventListener('pointerlockchange', function () {
      if (locked()) return grip();
      drop(); letGo('Mouse', true);
      if (!freed) wanted = false;
      freed = false;
    });
    document.addEventListener('mousemove', function (e) {
      if (!locked() || !free()) return;
      grip();
      var aim = game.look.aim && held[game.look.aim], f = aim && aim.f || finger;
      if (f) move(f, f.x + e.movementX, f.y + e.movementY);
    });
    window.addEventListener('pointerdown', function (e) {
      if (!e.isTrusted || e.pointerType !== 'mouse') return;
      if (locked()) { e.stopImmediatePropagation(); if (e.button === 0 && !held.Mouse) press('Mouse'); return; }
      var on = free();
      if (on && e.target !== canvas()) return;
      if (on) e.stopImmediatePropagation();
      wanted = true;
      if (!timer) timer = setInterval(check, 100);
      if (on) check();
    }, true);
  })();

  // ---- The hint: on a computer only, for a few seconds, never in the way of a click ----
  if (!window.matchMedia || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  function hint() {
    var el = document.createElement('div');
    el.id = 'ai-pelit-keys';
    el.textContent = '⌨ ' + game.hint;
    el.style.cssText = 'position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:2147483000;pointer-events:none;' +
      'max-width:calc(100vw - 32px);box-sizing:border-box;padding:8px 14px;border-radius:14px;background:rgba(10,14,24,.86);color:#fff;' +
      'font:600 14px/1.4 system-ui,sans-serif;text-align:center;transition:opacity .4s';
    document.body.appendChild(el);
    setTimeout(function () { el.style.opacity = '0'; }, 9000);
    setTimeout(function () { el.remove(); }, 9500);
  }
  if (document.body) hint(); else document.addEventListener('DOMContentLoaded', hint);
})();
