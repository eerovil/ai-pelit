// Desktop keys for the games (#752). back.js loads this in every game. A key press becomes a
// finger on the game's own touch controls: WASD or the arrows hold and push its stick, Space
// presses its button, and so does a mouse click on the play area. So a published game needs no new
// version. In a game with no such button the mouse goes on working as one more finger beside the
// keys. A game not in GAMES below gets no keys. On a computer each button also shows its key (#1079).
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
  // there now (null, an error, a hidden element): the key does nothing. A spot given as numbers is no
  // drawn control, so it gets no key label.
  function canvas() { return document.getElementById('c') || document.querySelector('canvas'); }
  // twin: this one of the several the place gives, else the first.
  function point(place, twin) {
    if (typeof place === 'string') {
      var all = twin ? [twin] : document.querySelectorAll(place);
      for (var i = 0; i < all.length; i++) {
        var el = all[i], b = el.getBoundingClientRect();
        if (b.width && b.height && !el.disabled) return { x: b.left + b.width / 2, y: b.top + b.height / 2, rx: b.width / 2, ry: b.height / 2, el: el, drawn: true };
      }
      return null;
    }
    var r = canvas().getBoundingClientRect(), p;
    if (typeof place !== 'function') return { x: r.left + r.width * place[0], y: r.top + r.height * place[1], el: canvas() };
    try { p = twin || place(); } catch (e) { return null; }
    if (!p) return null;
    if (p.rect) p = { x: p.rect[0], y: p.rect[1], w: p.rect[2], h: p.rect[3] };
    var x = p.length ? p[0] : 'cx' in p ? p.cx : p.w ? p.x + p.w / 2 : p.x;
    var y = p.length ? p[1] : 'cy' in p ? p.cy : p.h ? p.y + p.h / 2 : p.y;
    return isFinite(x) && isFinite(y) ? { x: r.left + x, y: r.top + y, rx: p.r || p.w / 2 || 0, ry: p.r || p.h / 2 || 0, drawn: !p.length } : null;
  }

  function desktop() { return !!window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches; }

  // ---- Fingers ----
  // The browser refuses to capture a pointer that is not really there, so capture is answered here
  // for our own ids only.
  var FIRST = 9000, next = 0, fingers = {};
  var PROTO = Element.prototype, setCapture = PROTO.setPointerCapture, freeCapture = PROTO.releasePointerCapture, hasCapture = PROTO.hasPointerCapture;
  function ours(id) { return id >= FIRST && id < FIRST + 1000; }
  PROTO.setPointerCapture = function (id) {
    if (!ours(id)) return setCapture.call(this, id);
    if (fingers[id]) fingers[id].to = this;
  };
  PROTO.releasePointerCapture = function (id) {
    if (!ours(id)) return freeCapture.call(this, id);
    if (fingers[id] && fingers[id].to === this) fingers[id].to = null;
  };
  PROTO.hasPointerCapture = function (id) {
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
  // What takes a finger put on the control: null when a menu or the like lies over it, and then the
  // press is not for the game's button under it, and the button gets no label either.
  function under(at, of) {
    var on = document.elementFromPoint(at.x, at.y);
    return on && (at.el ? at.el.contains(on) : on === canvas() || (of.layer && on.matches(of.layer))) ? on : null;
  }
  function down(at) {
    var on = under(at, line);
    if (!on) return null;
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
  // keys: a place to hold, or { at, click | swipe: [dx, dy] | slide: [vx, vy] | range: how much
  // a second a page slider moves }, or { pick }, a function that returns one of those for the moment.
  // look: { on, mine }: a click gives the game the mouse, and moving it turns the camera as the
  // looking finger does. on: the round runs and wants no pointer; mine: the game's own record of
  // the looking finger; aim: a key whose finger the mouse moves instead while it is held; wheel: the
  // page slider the mouse wheel moves. The key named Mouse is what a click does, then and in a game without look;
  // unless a game names its own it is Space's button. A Space that is a spot on the canvas needs none: a click is a finger there.
  // when: the round shows the buttons it draws on its canvas; else they get no key labels (#1079).
  // layer: what the game lays over its canvas to take the fingers.
  // regrip: the game forgets the stick when another finger lifts, so it is taken again.
  /* global BTN, W, H, buttons, button, home, jumpBtn, useBtn, btns, controls, layout, mode, L,
     G, S, laneX, laneW, hitY, skating, skatePads, vButton, phase, look, eye, lookPtr, painting, playing, racing, G3D, pipePush, beatSpot, knob, pads,
     matchFriends, turnFriends, trackFriends, winterFriends, padHome, stickHome, btnTop, safeB, race, world, me, game, onRoad, P, K, R,
     p, net, land, state, Stage, SAFE_L, SAFE_R, SAFE_B, AiPelitRooms, tila */
  function id(name) { return function () { return buttons().find(function (b) { return b.id === name || b.k === name; }); }; }
  function named(name) { return function () { return buttons()[name]; }; }
  function first() {
    var places = arguments;
    return function () { for (var i = 0; i < places.length; i++) { var p = places[i](); if (p) return p; } return null; };
  }
  function lane(i) { return function () { return { x: laneX + laneW * i, y: btnTop, w: laneW, h: H - safeB - btnTop }; }; }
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
  var steering = over('#ohjaus'), pedals = over('#polkimet');
  var LEFT = [0.2, 0.7], MIDDLE = [0.5, 0.6];
  var stick = [{ at: LEFT }], mouse = ' · Klikkaa peliä: hiiri katsoo, Esc vapauttaa';
  // The middle of a control the game only shows, while the finger goes to the layer over it.
  function over(selector) { return function () { var p = point(selector); return p && { cx: p.x, cy: p.y, w: p.rx * 2, h: p.ry * 2 }; }; }
  function standing() { return land ? [W / 2, H * 0.4] : null; }
  function inPlay() { return mode === 'play'; }
  function thumb(x) { return { cx: x, cy: H - SAFE_B - 60, w: 70, h: 44 }; }   // Yöajo's hint for each thumb
  function free() { return playing(); }
  function turn() { return !turnFriends.viewing && state !== 'room'; }
  function inMatch() { return !matchFriends.viewing && state !== 'room'; }
  function lookFinger() { return look; }
  var jump = { when: inPlay, sticks: stick, keys: { Space: function () { return jumpBtn(); } }, hint: 'WASD: liiku · Välilyönti tai klikkaus: hyppää' + mouse, look: { on: inPlay, mine: lookFinger } };
  var GAMES = {
    // In the editor the mouse drags the parts, so the click is the jet's only while swimming.
    alkulima: { when: function () { return tila === 'peli'; }, sticks: stick, keys: { Space: '#suihku', KeyE: { at: '#muokkaa, #valmis', click: true } }, hint: 'WASD: ui · Välilyönti tai klikkaus: suihku · E: muokkaa oliota' },
    areena: { when: inMatch, sticks: [{ at: function () { return padHome(); } }], keys: { Space: id('sword'), KeyE: id('bow'), Shift: id('dash') }, hint: 'WASD: liiku · Välilyönti tai klikkaus: miekka · E: jousi · Vaihto: väistö' },
    crossi: {
      keys: { Left: '#taakse', Right: '#eteen', Up: '#kaasu', Down: '#jarru', Space: '#kaasu', KeyP: { at: '#tauko, #jatka', click: true },
        // After a crash the game's own tap on the picture goes back to the last flag at once.
        Mouse: { pick: function () { return S.down > 0.25 ? null : '#kaasu'; } } },
      hint: 'W, välilyönti tai klikkaus: kaasu · S: jarru · A D: nojaa · P: tauko',
    },
    ralli: {
      layer: '#alue',
      // The left half steers, the right half is gas and brake. The touch layer lies over the canvas.
      sticks: [
        { at: function () { return mode === 'ajo' ? steering() : null; }, reach: 110, axis: 'x' },
        { at: function () { return mode === 'ajo' ? pedals() : null; }, reach: 110, axis: 'y' },
      ],
      keys: { Space: '#kasijarru', KeyP: { at: '#tauko, #jatka', click: true } },
      hint: 'W: kaasu · S: jarru · A D: ohjaa · Välilyönti: käsijarru · P: tauko',
    },
    hiihto: {
      when: function () { return (mode === 'race' || mode === 'count') && !onRoad(P) && !winterFriends.viewing; },
      keys: { Space: [0.5, 0.55], ArrowLeft: ski(-1), ArrowRight: ski(1), KeyA: track(-60), KeyD: track(60), KeyV: function () { return skating() ? null : vButton(); } },
      hint: 'Välilyönti: potku · ← →: latu tai luistelupotku · A D: vaihda latua · V: tyyli',
    },
    jaalautta: { when: function () { return mode !== 'watch' && !!me && (world.ph === 'play' || world.ph === 'count'); }, sticks: stick, keys: { Space: function () { return button(); } }, hint: 'WASD: liiku · Välilyönti tai klikkaus: syöksy' },
    jalkapallo: { when: turn, sticks: [{ at: function () { return stickHome; } }], keys: { Space: court('shoot'), KeyE: court('pass') }, hint: 'WASD: liiku · Välilyönti tai klikkaus: laukaus · E: syöttö' },
    kaahari: {
      when: function () { return !!race && race.phase !== 'over' && !trackFriends.viewing && !R.watching; },
      keys: { Left: function () { return BTN.left; }, Right: function () { return BTN.right; }, Space: function () { return BTN.drift; }, KeyE: function () { return BTN.item; }, Up: function () { return BTN.item; } },
      hint: 'A D: käänny · Välilyönti tai klikkaus: drifti · E: esine',
    },
    kameleontti: {
      when: function () { return !(net && net.camera); },   // a friend's round, only watched
      sticks: stick,
      keys: { Space: first(id('hyppy'), id('ylös')), KeyE: first(id('ammu'), id('maalaa'), id('muutu')), KeyR: first(id('asento'), id('alas')), KeyT: id('asento-'), KeyQ: first(id('lennä'), id('takaisin')), Enter: first(id('sulje'), id('valmis')), Mouse: id('ammu') },
      look: { on: function () { return playing() && !painting; }, mine: lookFinger },
      hint: 'WASD: liiku · Välilyönti: hyppää · E: ammu, maalaa tai muutu · R T: asento · Q: lennä · Enter: valmis' + mouse,
    },
    kanttori: {
      when: inPlay,
      keys: { Space: function () { return (game.kind !== 'kuoro' || game.phase === 'alku') && beatSpot(); }, KeyW: { at: function () { return knob(); }, slide: [0, -220] }, KeyS: { at: function () { return knob(); }, slide: [0, 220] }, KeyE: { at: '#paatos', click: true } },
      hint: 'Välilyönti: tahti · W S: urkujen voima · E: marssin päätös · Hiiri: tartu laulajaan',
    },
    kirjasto: { sticks: stick, keys: { Space: '#toimi' }, hint: 'WASD: liiku · Välilyönti tai klikkaus: toimi' },
    kirkkis: { sticks: [{ at: LEFT, reach: 60, fast: 110 }], hint: 'WASD: liiku · Vaihto: juokse' + mouse, look: { on: function () { return racing() && phase !== 'end' && G3D.ok; }, mine: function () { return eye; } } },
    koipeliini: { keys: { Left: '#blue', Right: '#red' }, hint: 'A: sininen jalka · D: oranssi jalka' },
    koulupako: { when: inPlay, sticks: stick, keys: { Space: jump.keys.Space, KeyE: function () { return game.near && !game.dead && useBtn(); } }, hint: 'WASD: liiku · Välilyönti tai klikkaus: hyppää · E: käytä' + mouse, look: jump.look },
    halkosavotta: { when: inPlay, sticks: stick, keys: { Space: { at: '#toimi', click: true }, KeyE: { at: '#nouse', click: true }, Mouse: { pick: function () { return game.at ? null : { at: '#toimi', click: true }; } } }, hint: 'WASD: liiku ja aja · Välilyönti: tee työ · E: nouse tai lopeta · Hiirellä: sahaa, pilko ja pinoa' },
    kotipuuhat: { when: inPlay, sticks: stick, keys: { KeyE: { at: '#vaihda', click: true }, Space: { at: '#toimi', click: true } }, hint: 'WASD: liiku · E: vaihda työväline · Välilyönti: tee kotityö' },
    labyrintti: { sticks: stick, hint: 'WASD: liiku' + mouse, look: { on: inPlay, mine: function () { return eye; } } },
    // With Shift a slow step, for the floor that breaks under quick feet.
    'mahdoton-talo': { when: inPlay, sticks: [{ at: LEFT, fast: 24 }], hint: 'WASD: liiku · Vaihto: kävele hitaasti' + mouse, look: { on: inPlay, mine: lookFinger } },
    lumikola: { sticks: stick, keys: { KeyE: { at: '#vaihda', click: true }, KeyQ: { pick: function () { return { at: '#suutin', swipe: pipePush(1) }; } }, KeyR: { pick: function () { return { at: '#suutin', swipe: pipePush(-1) }; } } }, hint: 'WASD: liiku · E: vaihda työväline · Q R: käännä lingon putkea tai auraa' },
    'last-signal': {
      sticks: [{ at: '#stick' }],
      keys: { Space: { at: '#act', click: true }, KeyE: { at: '#act2', click: true }, KeyQ: { at: '#ping', click: true }, KeyF: { at: '#harp', click: true },
        // At the helm a click steers, and inside and on the ice it walks: only a diver's click acts.
        Mouse: { pick: function () { return G.mode === 'dive' ? { at: '#act', click: true } : null; } } },
      hint: 'WASD: liiku · Välilyönti: toimi · E: toinen toiminto · Q: ping · F: harppuuna',
    },
    'lattia-on-laavaa': { when: free, sticks: stick, keys: { Space: named('jump'), KeyE: named('shove') }, hint: 'WASD: liiku · Välilyönti tai klikkaus: hyppää · E: tönäise' },
    koiralenkki: { when: function () { return playing() && !!me && !AiPelitRooms.watching; }, sticks: stick, keys: { Space: function () { return button(); } }, hint: 'WASD: liiku · Välilyönti tai klikkaus: pidä hihnasta tai syöksy' },
    lentokone: {
      when: function () { return mode === 'fly'; },
      sticks: [{ at: function () { return L.stickHome; } }],
      keys: {
        KeyR: { at: function () { return L.thr; }, slide: [0, -200] }, KeyF: { at: function () { return L.thr; }, slide: [0, 200] },
        KeyG: function () { return L.gear; }, KeyV: function () { return L.flaps; }, KeyB: function () { return p.ground ? L.brake : null; }, KeyP: function () { return L.pause; },
      },
      hint: 'WASD: ohjaa · R F: kaasu · G: telineet · V: laipat · B: jarru · P: tauko · Raahaa hiirellä: katso',
    },
    lentopallo: { when: turn, keys: { Left: court('left'), Right: court('right'), Up: court('jump'), Space: court('jump') }, hint: 'A D: liiku · Välilyönti tai klikkaus: hyppää' },
    luontokuvaaja: {
      when: inPlay,
      sticks: [{ at: LEFT, fast: 26 }],   // with Shift half a push: the game's sneaking
      keys: {
        // The shutter is there only while the camera is up; before that the same press lifts the camera.
        Space: { pick: function () { return point('#laukaisin') ? '#laukaisin' : '#kamera'; } }, KeyE: '#kamera',
        KeyQ: { at: '#zoomi', range: -90 }, KeyR: { at: '#zoomi', range: 90 }, KeyP: { at: '#tauko, #jatka', click: true },
      },
      look: { on: inPlay, mine: function () { return eye; }, wheel: '#zoomi' },
      hint: 'WASD: kävele · Vaihto: hiivi · Välilyönti tai klikkaus: nosta kamera ja ota kuva · E: laske kamera · Q R tai rulla: zoomi · P: tauko' + mouse,
    },
    mohkale: { sticks: stick, keys: { Space: '#dig', Enter: { at: '#leave', click: true } }, hint: 'WASD: liiku · Välilyönti tai klikkaus: kaiva · Enter: lähde' },
    myrskysaari: { when: function () { return playing() && !me.out; }, sticks: stick, keys: jump.keys, hint: jump.hint, look: { on: function () { return playing(); }, mine: lookFinger } },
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
      when: inMatch,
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
      when: free,
      sticks: stick, keys: { Space: named('web'), KeyE: named('jump'), KeyQ: named('pull'), Mouse: named('web') },
      look: { on: function () { return playing(); }, mine: function () { return lookPtr; }, aim: 'KeyQ' },
      hint: 'WASD: liiku · Välilyönti tai klikkaus: seitti · E: hyppää · Q: veto' + mouse,
    },
    skuutti: { keys: { Space: MIDDLE, Left: air(-60, 0), Right: air(60, 0), Up: air(0, -60), Down: air(0, 60) }, hint: 'Välilyönti pohjassa: kyykkyyn, irti: vauhtia · Ilmassa WASD: temput' },
    taival: {
      sticks: [{ at: '#stick' }],
      keys: { Space: { at: '#talk', click: true }, KeyE: { at: '#menu', click: true } },
      hint: 'WASD: liiku · Välilyönti: tutki · E: valikko · Hiiri: napit',
    },
    trampoliini: {
      keys: { Space: MIDDLE, Left: '#pad [data-act=taakse]', Right: '#pad [data-act=eteen]', Up: '#pad [data-act=kierre]' },
      hint: 'Välilyönti pohjassa: kyykkyyn · A D: voltti taakse tai eteen · W: kierre',
    },
    uimahyppy: { keys: { Space: MIDDLE, Left: '#pad [data-act=kierre]', Right: '#pad [data-act=voltti]' }, hint: 'Välilyönti: ponnista · A: kierre · D: voltti' },
    unohdetut: {
      when: function () { return inPlay() && !Stage.quiet; },   // no buttons in the opening scene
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
    taksikuski: {
      sticks: [{ at: function () { return mode === 'ajo' ? stickHome() : null; } }],
      keys: { KeyP: { at: '#tauko, #jatka', click: true } }, hint: 'W: kaasu · S: jarru · A D: ohjaa · P: tauko' + mouse,
      look: { on: function () { return mode === 'ajo'; }, mine: lookFinger },
    },
    tahtipaja: {   // on the ground of a planet; elsewhere the mouse is enough
      keys: { Up: '#kavele', Space: '#hyppaa', Left: { at: standing, slide: [-300, 0] }, Right: { at: standing, slide: [300, 0] }, Mouse: { pick: function () { return null; } } }, hint: 'Planeetalla W: kävele · A D tai hiirellä vetäen: käänny · Välilyönti: hyppää',
    },
    yliaani: { sticks: [{ at: MIDDLE, slide: 500 }], hint: 'WASD: ohjaa' },
    yoajo: {
      when: function () { return mode === 'drive'; },
      // One thumb, or two: steering on the left half and the pedals on the right.
      sticks: [
        { at: function () { return controls === 'yksi' ? stickHome() : null; } },
        { at: function () { return controls === 'yksi' ? null : thumb(SAFE_L + Math.min(90, W * 0.22)); }, reach: 110, axis: 'x' },
        { at: function () { return controls === 'yksi' ? null : thumb(W - SAFE_R - Math.min(90, W * 0.22)); }, reach: 110, axis: 'y' },
      ],
      keys: { KeyL: function () { return btns.find(function (b) { return b.id === 'lights'; }); } },
      hint: 'W: kaasu · S: jarru · A D: ohjaa · L: valot',
    },
  };

  // Games that read the keyboard themselves: which key presses which of their drawn buttons, for the
  // labels only. tests/test_nappaimet.py presses each one and the button under its label.
  function pad(k) {
    function all() { return pads().filter(function (b) { return b.k === k; }); }
    function one() { return all()[0]; }
    one.all = all;   // sideways the same pad is drawn under both thumbs
    return one;
  }
  function runs() { return !R.watching; }
  function noEnding() { return !K.ending; }   // the medal ceremony fills the screen
  var feet = { ArrowLeft: pad(1), ArrowRight: pad(2), Space: pad(3) };
  var OWN = {
    aitajuoksu: { when: runs, keys: feet },
    eukonkanto: { when: runs, keys: { ArrowLeft: pad(1), ArrowRight: pad(2), Space: pad(3), ArrowDown: pad(4) } },
    'jaan-alla': { sticks: [{ at: '#stick' }], keys: { Space: '#up', KeyQ: '#down', Enter: '#act' } },
    kaaosrata: { when: function () { return !R.watching && !!race && race.phase !== 'done'; }, keys: { Space: function () { return jumpBtn(); } } },
    keihas: { when: noEnding, keys: feet },
    korkeushyppy: { when: noEnding, keys: feet },
    kuula: { when: noEnding, keys: feet },
    makihyppy: { when: noEnding, keys: feet },
    mayrapappa: { keys: { Space: '#kela' } },   // the mouse is the rod, so a click must not reel
    moukari: { when: noEnding, keys: { ArrowLeft: pad(1), Space: pad(2) } },
    pituushyppy: { when: noEnding, keys: feet },
    seivashyppy: { when: noEnding, keys: feet },
    sormiskeitti: {},   // Space does what a click does, and no button is drawn
  };

  var match = location.pathname.match(/\/games\/([^/]+)\/v\d+\//);
  var line = match && Object.prototype.hasOwnProperty.call(GAMES, match[1]) ? GAMES[match[1]] : null;
  window.AiPelitKeys = { games: GAMES, own: OWN };
  if (match) labels(line || (Object.prototype.hasOwnProperty.call(OWN, match[1]) ? OWN[match[1]] : null));
  if (!line) return;
  var sticks = (line.sticks || []).map(function (s) { return { s: s, f: null, x0: 0, y0: 0 }; });
  var keys = line.keys || {};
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
    for (k in held) if (held[k].range) { more = true; held[k].v = setRange(held[k].range, held[k].v + held[k].by * dt); }
    if (more) frame = requestAnimationFrame(slide);
  }
  // No made-up finger moves the page's own slider, so its value is set and the game told of it.
  function setRange(el, v) {
    v = Math.min(+el.max, Math.max(+el.min, v));
    el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return v;
  }
  function binding(code) { return place(keys[code] || keys[SIDES[code]]); }
  function place(b) {
    if (b && b.pick) { try { b = b.pick(); } catch (e) { return null; } }
    return b && (typeof b === 'object' && !Array.isArray(b) ? b : { at: b });
  }
  function press(code) {
    var b = binding(code), at = b && point(b.at);
    held[code] = true;
    if (!at) return;
    if (b.click) { var on = document.elementFromPoint(at.x, at.y); if (at.el.contains(on)) at.el.click(); return; }
    if (b.range) { held[code] = { range: at.el, v: +at.el.value, by: b.range }; run(); return; }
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
    if (line.regrip && !cancel) { sticks.forEach(function (st) { if (st.f) up(st.f, true); st.f = null; }); steer(); }
  }
  function letAllGo() {
    Object.keys(held).forEach(function (code) { letGo(code, true); });
    sticks.forEach(function (st) { if (st.f) up(st.f, true); st.f = null; });
  }
  function typing(el) { return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)); }
  // A slider the mouse last moved keeps the arrows, and the game the other keys.
  function onSlider(e) { return e.target.type === 'range' && !/^Arrow/.test(e.code); }
  function used(code) { return !!(keys[code] || keys[SIDES[code]] || (sticks.length && SIDES[code])); }
  function onDown(e) {
    if (e.key === 'Tab') tabbed = true;
    if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || !used(e.code) || (typing(e.target) && !onSlider(e))) return;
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
  if (keys.Mouse && !line.look) window.addEventListener('pointerdown', function (e) {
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
  if (line.look && PROTO.requestPointerLock) (function () {
    var wanted = false, freed = false, moved = false, finger = null, timer = 0;
    function locked() { return !!document.pointerLockElement && document.pointerLockElement === canvas(); }
    function clear(x, y) { return document.elementFromPoint(innerWidth * x, innerHeight * y) === canvas(); }
    function free() { try { return !!line.look.on() && clear(0.5, 0.5) && clear(0.6, 0.35); } catch (e) { return false; } }
    function drop() { if (finger) up(finger, true); finger = null; }
    // The game forgets its fingers at a new round or place: then ours is put down afresh.
    function grip() {
      var mine = line.look.mine();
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
      drop(); letGo('Mouse', true); moved = false;
      if (!freed) wanted = false;
      freed = false;
    });
    document.addEventListener('mousemove', function (e) {
      if (!locked()) return;
      // The first movement after the pointer is taken can be a false jump as long as the screen.
      if (!moved) { moved = true; return; }
      if (!free()) return;
      grip();
      var aim = line.look.aim && held[line.look.aim], f = aim && aim.f || finger;
      if (f) move(f, f.x + e.movementX, f.y + e.movementY);
    });
    if (line.look.wheel) window.addEventListener('wheel', function (e) {
      var at = locked() && free() && point(line.look.wheel);
      var d = e.deltaY || e.deltaX;   // with Shift down the browser calls it sideways
      // A mouse's notch is one step, a touchpad's many small movements are small ones.
      if (at && d) setRange(at.el, +at.el.value - Math.sign(d) * (e.deltaMode ? 8 : Math.min(8, Math.max(1, Math.abs(d) * 0.08))));
    }, { passive: true });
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

  // ---- Every drawn control shows its key (#1079) ----
  // The labels read the same lines the key presses do, so they cannot tell of another key. On a
  // computer they are there from the start, elsewhere from the first key press; a touch takes them away.
  function labels(line) {
    if (!line) return;
    var NAMES = {
      Space: 'Väli', Shift: 'Vaihto', Left: 'A ←', Right: 'D →', Up: 'W ↑', Down: 'S ↓',
      ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓',
    };
    var shown = desktop(), timer = 0, box = null, tags = [];
    function spots() {
      var out = [];
      var round = true;
      try { round = !line.when || !!line.when(); } catch (e) { round = false; }
      function add(name, place) {
        if (!place) return;
        // The same button may be there twice, one for each thumb: both show the key.
        var twins = [];
        try { twins = typeof place === 'string' ? Array.from(document.querySelectorAll(place)) : place.all ? place.all() : []; } catch (e) { return; }
        if (twins.length > 1) twins.forEach(function (t) { tell(name, point(place, t)); }); else tell(name, point(place));
      }
      function tell(name, at) {
        if (!at || !at.drawn || (!at.el && !round) || !under(at, line)) return;
        var same = out.find(function (o) { return Math.abs(o.at.x - at.x) < 2 && Math.abs(o.at.y - at.y) < 2; });
        if (same) same.name += ' · ' + name; else out.push({ name: name, at: at });
      }
      (line.sticks || []).forEach(function (s) { add(s.axis === 'x' ? 'A D' : s.axis === 'y' ? 'W S' : 'WASD', s.at); });
      Object.keys(line.keys || {}).forEach(function (code) {
        var b = code !== 'Mouse' && place(line.keys[code]);
        if (b) add(NAMES[code] || code.replace(/^(Key|Digit)/, ''), b.at);
      });
      return out;
    }
    function draw() {
      if (document.hidden || !document.body) return;
      var now = shown ? spots() : [];
      if (!box) {
        if (!now.length) return;
        box = document.createElement('div');
        box.id = 'ai-pelit-key-labels';
        box.setAttribute('aria-hidden', 'true');
        box.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:2147482000;pointer-events:none';
      }
      if (!box.isConnected) document.body.appendChild(box);
      while (tags.length > now.length) tags.pop().remove();
      now.forEach(function (o, i) {
        var tag = tags[i];
        if (!tag) {
          tag = tags[i] = document.createElement('kbd');
          tag.style.cssText = 'position:absolute;left:0;top:0;white-space:nowrap;box-sizing:border-box;min-width:22px;padding:2px 6px;border-radius:6px;' +
            'background:#fff;color:#10182a;border:1px solid #10182a;border-bottom-width:3px;font:700 13px/1.2 system-ui,sans-serif;text-align:center';
          box.appendChild(tag);
        }
        if (tag.textContent !== o.name) tag.textContent = o.name;
        // On the upper right edge of the button, clear of its own picture and text, inside a big one,
        // and never off the screen.
        var a = o.at, w = tag.offsetWidth, h = tag.offsetHeight, circle = Math.abs(a.rx - a.ry) < 4, big = !circle && Math.min(a.rx, a.ry) > 40;
        var x = big ? a.x + a.rx - w - 8 : a.x + a.rx * (circle ? 0.75 : 1) - w / 2;
        var y = big ? a.y - a.ry + 8 : a.y - a.ry * (circle ? 0.75 : 1) - h / 2;
        x = Math.min(innerWidth - w - 2, Math.max(2, x)); y = Math.min(innerHeight - h - 2, Math.max(2, y));
        var to = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
        if (tag.style.transform !== to) tag.style.transform = to;
      });
    }
    function show(on) {
      shown = on;
      if (on && !timer) timer = setInterval(draw, 200);
      if (!on) { clearInterval(timer); timer = 0; }
      draw();
    }
    window.addEventListener('keydown', function (e) { if (e.isTrusted && !shown && !typing(e.target)) show(true); }, true);
    window.addEventListener('pointerdown', function (e) { if (e.isTrusted && e.pointerType === 'touch' && shown) show(false); }, true);
    if (shown) show(true);
  }

  // ---- The hint: on a computer only, for a few seconds, never in the way of a click ----
  if (!desktop()) return;
  function hint() {
    var el = document.createElement('div');
    el.id = 'ai-pelit-keys';
    el.textContent = '⌨ ' + line.hint;
    el.style.cssText = 'position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:2147483000;pointer-events:none;' +
      'max-width:calc(100vw - 32px);box-sizing:border-box;padding:8px 14px;border-radius:14px;background:rgba(10,14,24,.86);color:#fff;' +
      'font:600 14px/1.4 system-ui,sans-serif;text-align:center;transition:opacity .4s';
    document.body.appendChild(el);
    setTimeout(function () { el.style.opacity = '0'; }, 9000);
    setTimeout(function () { el.remove(); }, 9500);
  }
  if (document.body) hint(); else document.addEventListener('DOMContentLoaded', hint);
})();
