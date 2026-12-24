// The first gesture follows back.js installing the game's master gain.
(function () {
  'use strict';
  const script = document.currentScript;
  const theme = new URL(script.dataset.theme + '.mp3', script.src);
  const effect = new URL('../tehosteet-6/' + script.dataset.effect + '.mp3', script.src);
  const key = 'ai-pelit:_aani:musiikki';
  let enabled = true, ctx, music, previous, localOnly = false;
  const buffers = new Map(), pending = new Set();
  try { enabled = localStorage.getItem(key) !== '0'; } catch {}

  async function load(url) {
    if (pending.has(url) || buffers.has(url)) return;
    pending.add(url);
    try {
      const response = await fetch(url);
      if (response.ok) buffers.set(url, await ctx.decodeAudioData(await response.arrayBuffer()));
    } catch { /* Leave the original sounds available. */ }
    finally { pending.delete(url); }
    update();
  }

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
    const audible = enabled && !document.hidden && ctx.state === 'running';
    if (music) music.gain.gain.value = audible ? 0.22 : 0;
    else if (audible && buffers.has(theme)) {
      try { music = play(buffers.get(theme), 0.22, true); } catch {}
    }
  }

  function unlock() {
    if (document.hidden) return;
    try {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        ctx.onstatechange = update;
        load(effect);
        if (enabled) load(theme);
      }
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
      update();
    } catch { /* The game can always run without audio. */ }
  }
  for (const event of ['pointerdown', 'touchend', 'click']) {
    window.addEventListener(event, unlock, { capture: true, passive: true });
  }
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    update();
    if (document.hidden) {
      previous?.source.stop();
      previous = null;
      ctx.suspend().then(() => { if (!document.hidden) unlock(); }).catch(() => {});
    } else {
      refresh();
      unlock();
    }
  });

  function refresh() {
    if (!localOnly) try { enabled = localStorage.getItem(key) !== '0'; } catch {}
    const button = document.getElementById('ai-pelit-musiikki');
    if (button) {
      button.textContent = enabled ? '♫ Musiikki päällä' : '♫ Musiikki pois';
      button.setAttribute('aria-pressed', String(enabled));
    }
    if (!ctx) return;
    if (!document.hidden) {
      load(effect);
      if (enabled) load(theme);
    }
    update();
  }
  window.addEventListener('storage', e => { if (!e.key || e.key === key) refresh(); });
  window.addEventListener('pageshow', refresh);
  window.addEventListener('online', refresh);

  window.AiPelitTausta = {
    get enabled() { return enabled; },
    set enabled(value) {
      enabled = value;
      try { localStorage.setItem(key, enabled ? '1' : '0'); localOnly = false; } catch { localOnly = true; }
      if (!ctx) return;
      if (enabled && !document.hidden) load(theme);
      update();
    },
    effect() {
      if (document.hidden) return true;
      if (!buffers.has(effect) || ctx.state !== 'running') return false;
      try {
        if (previous) {
          previous.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.004);
          previous.source.stop(ctx.currentTime + 0.02);
        }
        previous = play(buffers.get(effect), 0.55, false);
        return true;
      } catch { return false; }
    }
  };
})();
