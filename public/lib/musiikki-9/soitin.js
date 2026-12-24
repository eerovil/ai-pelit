// The first gesture follows back.js installing the game's master gain.
(function () {
  'use strict';
  const script = document.currentScript;
  const theme = new URL(script.dataset.theme + '.mp3', script.src);
  const effect = new URL('../tehosteet-9/' + script.dataset.effect + '.mp3', script.src);
  const key = 'ai-pelit:_aani:musiikki';
  let allowed = true, enabled = true, ctx, music, cue, away = false;
  const hidden = () => away || document.hidden;
  const buffers = new Map(), pending = new Map();
  try { enabled = localStorage.getItem(key) !== '0'; } catch {}

  async function load(url) {
    if (pending.has(url) || buffers.has(url)) return;
    const controller = new AbortController();
    pending.set(url, controller);
    const timer = setTimeout(() => {
      pending.delete(url);
      controller.abort();
    }, 15000);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) return;
      const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
      if (pending.get(url) === controller) buffers.set(url, buffer);
    } catch { /* Leave the original sounds available until another gesture. */ }
    finally {
      clearTimeout(timer);
      if (pending.get(url) === controller) pending.delete(url);
    }
    update();
  }

  const activeCues = new Set();

  function play(buffer, volume, loop) {
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = loop;
    gain.gain.value = volume;
    source.connect(gain);
    gain.connect(ctx.destination);
    source.start();
    return { source, gain };
  }

  function update() {
    const audible = allowed && enabled && !hidden() && ctx.state === 'running';
    if (music) music.gain.gain.value = audible ? 0.22 : 0;
    else if (audible && buffers.has(theme)) {
      try { music = play(buffers.get(theme), 0.22, true); } catch {}
    }
  }

  function unlock() {
    if (hidden()) return;
    try {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        ctx.onstatechange = update;
      }
      load(effect);
      if (enabled) load(theme);
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
      update();
    } catch { /* The game can always run without audio. */ }
  }
  for (const event of ['pointerdown', 'touchend', 'click']) {
    window.addEventListener(event, unlock, { capture: true, passive: true });
  }
  function visibility() {
    if (!ctx) return;
    if (!hidden()) return unlock();
    update();
    for (const playing of activeCues) playing.stop();
    activeCues.clear();
    cue = null;
    ctx.suspend().then(() => { if (!hidden()) unlock(); }).catch(() => {});
  }
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('pagehide', () => { away = true; visibility(); });
  window.addEventListener('pageshow', event => {
    away = false;
    if (event.persisted) {
      try { enabled = localStorage.getItem(key) !== '0'; } catch {}
      const button = document.getElementById('ai-pelit-musiikki');
      if (button) {
        button.textContent = enabled ? '♫ Musiikki päällä' : '♫ Musiikki pois';
        button.setAttribute('aria-pressed', String(enabled));
      }
    }
    visibility();
  });

  window.AiPelitTausta = {
    allowMusic(value) {
      allowed = value;
      if (ctx) update();
    },
    get enabled() { return enabled; },
    set enabled(value) {
      enabled = value;
      try { localStorage.setItem(key, enabled ? '1' : '0'); } catch {}
      if (!ctx) return;
      if (enabled && !hidden()) load(theme);
      update();
    },
    effect() {
      if (hidden()) return true;
      if (!buffers.has(effect) || ctx.state !== 'running') return false;
      try {
        if (cue) {
          cue.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.004);
          cue.source.stop(ctx.currentTime + 0.02);
        }
        cue = play(buffers.get(effect), 0.65, false);
        activeCues.add(cue.source);
        cue.source.onended = event => activeCues.delete(event.target);
        return true;
      } catch { return false; }
    }
  };
})();
