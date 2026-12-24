// One game, one sound context. The first gesture comes after back.js installs master volume.
(function () {
  'use strict';
  const script = document.currentScript;
  const theme = new URL(script.dataset.theme + '.mp3', script.src);
  const effect = new URL('../tehosteet-3/' + script.dataset.effect + '.mp3', script.src);
  const key = 'ai-pelit:_aani:musiikki';
  let enabled = true, ctx, music, cue, previous, requested = false;
  try { enabled = localStorage.getItem(key) !== '0'; } catch {}

  async function load(url) {
    const response = await fetch(url);
    if (!response.ok) return null;
    return ctx.decodeAudioData(await response.arrayBuffer());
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
    if (!ctx) return;
    if (music) {
      music.gain.gain.value = enabled && !document.hidden ? 0.22 : 0;
    } else if (enabled && !requested) {
      requested = true;
      load(theme).then(buffer => {
        if (buffer) music = play(buffer, enabled && !document.hidden ? 0.22 : 0, true);
      }).catch(() => {});
    }
  }

  function unlock() {
    if (document.hidden) return;
    try {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        load(effect).then(buffer => { cue = buffer; }).catch(() => {});
        update();
      }
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
    } catch { /* The game can always run without audio. */ }
  }
  for (const event of ['pointerdown', 'touchend', 'click']) {
    window.addEventListener(event, unlock, { capture: true, passive: true });
  }
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    update();
    if (document.hidden) ctx.suspend().catch(() => {});
    else unlock();
  });

  window.AiPelitTausta = {
    get enabled() { return enabled; },
    set enabled(value) {
      enabled = value;
      try { localStorage.setItem(key, enabled ? '1' : '0'); } catch {}
      update();
    },
    effect({ vol = 1, rate = 1 } = {}) {
      if (document.hidden || !cue || ctx.state !== 'running') return false;
      try {
        // Fast turns must not pile up a dozen full-volume scrapes.
        if (previous) {
          previous.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.004);
          previous.source.stop(ctx.currentTime + 0.02);
        }
        previous = play(cue, 0.65 * vol, false, rate);
        return true;
      } catch { return false; }
    }
  };
})();
