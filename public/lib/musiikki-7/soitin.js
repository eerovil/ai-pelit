// The first gesture follows back.js installing the game's master gain.
(function () {
  'use strict';
  const script = document.currentScript;
  const theme = new URL(script.dataset.theme + '.mp3', script.src);
  const effect = new URL('../tehosteet-7/' + script.dataset.effect + '.mp3', script.src);
  const key = 'ai-pelit:_aani:musiikki';
  let enabled = true, ctx, music;
  const buffers = new Map(), pending = new Set(), active = new Map();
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

  function play(buffer, volume, loop, rate = 1) {
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = loop;
    source.playbackRate.value = rate;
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
      for (const { source } of active.values()) source.stop();
      active.clear();
      ctx.suspend().then(() => { if (!document.hidden) unlock(); }).catch(() => {});
    } else {
      unlock();
      load(effect);
      if (enabled) load(theme);
    }
  });

  window.AiPelitTausta = {
    get enabled() { return enabled; },
    set enabled(value) {
      enabled = value;
      try { localStorage.setItem(key, enabled ? '1' : '0'); } catch {}
      if (!ctx) return;
      if (enabled && !document.hidden) load(theme);
      update();
    },
    effect(strength = 1, rate = 1, remote = false) {
      if (document.hidden) return true;
      if (!buffers.has(effect) || ctx.state !== 'running') return false;
      try {
        // Simultaneous lava eliminations must leave the local player's sound intact.
        const previous = active.get(remote);
        if (previous) {
          previous.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.004);
          previous.source.stop(ctx.currentTime + 0.02);
        }
        active.set(remote, play(buffers.get(effect), 0.65 * strength, false, rate));
        return true;
      } catch { return false; }
    }
  };
})();
