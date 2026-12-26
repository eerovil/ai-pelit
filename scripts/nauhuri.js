// The recorder serve_prototype.py puts first in every game page (#1036). It films what the game draws, with
// its sound, and sends the film to this host in pieces while the game goes on, so closing the page loses at most 2 s.
(() => {
  'use strict';
  const MAX = 180, WIDE = 720, slug = (location.pathname.match(/\/games\/([^/]+)\/(v\d+)/) || []).slice(1).join('-');
  if (!slug || !window.MediaRecorder) return;

  // The game's frame callbacks run inside ours: a WebGL picture can be copied only right after it is drawn.
  const nativeFrame = window.requestAnimationFrame.bind(window);
  let queue = new Map(), id = 0, asked = false;
  const ask = () => { if (!asked) { asked = true; nativeFrame(turn); } };
  function turn(t) {
    asked = false;
    const now = queue; queue = new Map(); running = now;
    for (const [n, f] of now) if (now.has(n)) try { f(t); } catch (e) { reportError(e); }
    if (film) { try { compose(); } catch (e) { console.warn('nauhuri', e); } ask(); }
  }
  let running = queue;
  window.requestAnimationFrame = f => { queue.set(++id, f); ask(); return id; };
  window.cancelAnimationFrame = n => { queue.delete(n); running.delete(n); };

  // Whatever a game connects to its speaker goes to the film too.
  const taps = new Map(), connect = AudioNode.prototype.connect;
  let mix = null, mixOut = null;
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to instanceof AudioDestinationNode && this.context instanceof AudioContext) {
      let tap = taps.get(this.context);
      if (!tap) { tap = this.context.createMediaStreamDestination(); taps.set(this.context, tap); if (mix) listen(tap); }
      connect.call(this, tap);
    }
    return connect.call(this, to, ...rest);
  };
  const listen = tap => connect.call(mix.createMediaStreamSource(tap.stream), mixOut);

  const out = document.createElement('canvas'), pen = out.getContext('2d', { alpha: false });
  let film = null, things = [], looked = 0;
  const shows = c => c && c !== 'transparent' && !/^rgba.*, 0\)$/.test(c);

  // A CSS gradient as the canvas has it, always from top to bottom.
  function gradient(css, r) {
    const stops = css.includes('gradient(') && [...css.split(/,\s*(?:repeating-)?(?:linear|radial|conic)-gradient/)[0].matchAll(/(rgba?\([^)]*\))\s*([\d.]+%)?/g)];
    if (!stops || !stops.length) return null;
    const g = pen.createLinearGradient(0, r.top, 0, r.bottom);
    let at = 0;
    stops.forEach((m, i) => { at = Math.min(1, Math.max(at, m[2] ? parseFloat(m[2]) / 100 : i / Math.max(1, stops.length - 1))); g.addColorStop(at, m[1]); });
    return g;
  }

  // What is on the page besides canvases, redrawn plainly: boxes, pictures and words, four times a second.
  function look() {
    things = [];
    const all = document.documentElement.getElementsByTagName('*');
    for (const e of [document.documentElement, ...all]) {
      if (e === host || e.closest('head,script,style,svg') || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height || r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) continue;
      if (e.tagName === 'CANVAS' || e.tagName === 'IMG') { things.push({ picture: e }); continue; }
      const s = getComputedStyle(e);
      let alpha = 1;
      for (let p = e; p; p = p.parentElement) alpha *= +getComputedStyle(p).opacity;
      const back = shows(s.backgroundColor) ? s.backgroundColor : gradient(s.backgroundImage, r);
      const edge = parseFloat(s.borderTopWidth) > 0 && shows(s.borderTopColor) ? s.borderTopColor : null;
      if (back || edge) things.push({ box: r, back, edge, wide: parseFloat(s.borderTopWidth), round: Math.min(parseFloat(s.borderTopLeftRadius) * (s.borderTopLeftRadius.endsWith('%') ? r.width / 100 : 1) || 0, r.width / 2, r.height / 2), alpha });
      for (const n of e.childNodes) {
        if (n.nodeType !== 3 || !n.data.trim()) continue;
        const range = document.createRange();
        for (const m of n.data.matchAll(/[^\s-]+-?|-/g)) {
          range.setStart(n, m.index); range.setEnd(n, m.index + m[0].length);
          const w = range.getBoundingClientRect();
          things.push({ word: s.textTransform === 'uppercase' ? m[0].toUpperCase() : m[0], x: w.left, y: w.top + w.height / 2, font: `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`, color: s.color, alpha });
        }
      }
    }
  }
  function compose() {
    if (performance.now() - looked > 250) { looked = performance.now(); look(); label(); }
    // A phone turned mid-film keeps the film's size, with bars.
    const k = Math.min(out.width / innerWidth, out.height / innerHeight);
    pen.setTransform(1, 0, 0, 1, 0, 0); pen.globalAlpha = 1;
    pen.fillStyle = '#000'; pen.fillRect(0, 0, out.width, out.height);
    pen.setTransform(k, 0, 0, k, (out.width - innerWidth * k) / 2, (out.height - innerHeight * k) / 2);
    pen.textBaseline = 'middle';
    for (const t of things) {
      pen.globalAlpha = t.alpha ?? 1;
      if (t.picture) {
        const r = t.picture.getBoundingClientRect();
        if (r.width && (t.picture.width || t.picture.naturalWidth)) try { pen.drawImage(t.picture, r.left, r.top, r.width, r.height); } catch (e) {}
      } else if (t.box) {
        pen.beginPath(); pen.roundRect(t.box.left, t.box.top, t.box.width, t.box.height, t.round);
        if (t.back) { pen.fillStyle = t.back; pen.fill(); }
        if (t.edge) { pen.strokeStyle = t.edge; pen.lineWidth = t.wide; pen.stroke(); }
      } else { pen.font = t.font; pen.fillStyle = t.color; pen.fillText(t.word, t.x, t.y); }
    }
  }

  // The pieces go one after another; one that fails is tried again. After one lost for good none follows:
  // the film ends there, with no jump in it.
  async function send(f, blob, last) {
    f.line = f.line.then(async () => {
      if (f.lost) return;
      for (let n = 0; n < 5; n++) {
        try {
          const r = await fetch(`/nauhoitus?film=${f.name}&n=${f.sent}${last ? '&last=1' : ''}`, { method: 'POST', body: blob });
          if (r.ok) { f.sent++; return; }
        } catch (e) {}
        await new Promise(r => setTimeout(r, 1000 * (n + 1)));
      }
      f.lost = true;
      if (film === f) stop();
    });
    return f.line;
  }
  // An mp4 film forgets how much later than the picture its sound began, and a phone's sound takes a while to
  // wake: everything would be heard too early. So the film begins only once the sound runs, silent or not.
  let waking = false;
  async function start() {
    if (film || waking) return;
    waking = true;
    if (!mix) {
      mix = new AudioContext(); mixOut = mix.createMediaStreamDestination(); taps.forEach(listen);
      const still = mix.createConstantSource(); still.offset.value = 0; still.connect(mixOut); still.start();
    }
    mix.resume();
    const from = mix.currentTime, late = performance.now() + 3000;
    while (mix.currentTime < from + 0.1 && performance.now() < late) await new Promise(r => setTimeout(r, 20));
    waking = false;
    if (document.hidden) return;
    const k = Math.min(1, WIDE / Math.min(innerWidth, innerHeight) / devicePixelRatio) * devicePixelRatio;
    out.width = Math.round(innerWidth * k / 2) * 2; out.height = Math.round(innerHeight * k / 2) * 2;
    const type = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/webm;codecs=h264,opus', 'video/webm;codecs=vp8,opus'].find(t => MediaRecorder.isTypeSupported(t));
    const f = { name: `${slug}-${Date.now()}`, sent: 0, line: Promise.resolve(), from: performance.now() };
    f.rec = new MediaRecorder(new MediaStream([...out.captureStream(30).getVideoTracks(), ...mixOut.stream.getAudioTracks()]), { mimeType: type, videoBitsPerSecond: 5e6 });
    f.rec.ondataavailable = e => { if (e.data.size) send(f, e.data); };
    f.rec.onstop = async () => {
      say('Lähetetään…'); await send(f, new Blob([]), true);
      say(f.lost ? 'Lähetys ei onnistunut' : 'Lähetetty ✓'); setTimeout(label, 4000);
    };
    film = f; looked = 0; compose(); f.rec.start(2000); ask(); label();
  }
  function stop() { if (!film) return; const f = film; film = null; f.rec.stop(); }

  // The chip: record or stop, and beside it who starts, the game itself or the button.
  const MODE = 'ai-pelit:_nauhuri', host = document.createElement('div'), root = host.attachShadow({ mode: 'closed' });
  let self = true; try { self = localStorage.getItem(MODE) !== 'napista'; } catch (e) {}
  host.style.cssText = 'position:fixed;left:calc(4px + env(safe-area-inset-left));top:calc(40px + env(safe-area-inset-top));z-index:2147483647;touch-action:manipulation';
  root.innerHTML = '<style>button{font:600 12px system-ui;color:#fff;background:#000a;border:0;border-radius:14px;padding:0 10px;height:30px;margin-right:4px}</style><button id="a"></button><button id="b"></button>';
  const a = root.getElementById('a'), b = root.getElementById('b');
  const say = t => { a.textContent = t; };
  function label() {
    if (film) {
      const s = Math.floor((performance.now() - film.from) / 1000);
      say(`🔴 ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} Lopeta`);
      if (s >= MAX) stop();
    } else say('⚪ Nauhoita');
    b.textContent = self ? 'Alkaa: itse' : 'Alkaa: napista';
    b.style.display = film ? 'none' : '';
  }
  a.onclick = () => { ended = true; film ? stop() : start(); };
  b.onclick = () => { self = !self; ended = false; try { localStorage.setItem(MODE, self ? 'itse' : 'napista'); } catch (e) {} label(); };
  // The game never sees a touch on the chip.
  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'touchstart', 'touchmove', 'touchend', 'mousedown', 'mouseup', 'click']) host.addEventListener(t, e => e.stopPropagation());
  let ended = false; // once stopped by hand, only the button starts the next one
  addEventListener('pointerup', e => { if (self && !film && !ended && e.target !== host) { ended = true; setTimeout(start, 800); } }, true); // after the game has gone full screen
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  const put = () => { document.body.append(host); label(); };
  document.body ? put() : addEventListener('DOMContentLoaded', put);
})();
