// Music menu and gesture lifecycle from musiikki-9. Load before back.js.
(function () {
  'use strict';
  const base = document.currentScript.src;
  const key = 'ai-pelit:_aani:musiikki';
  const buffers = new Map(), pending = new Map(), loops = new Map();
  const cues = new Map(), active = new Map();
  let ctx, theme, enabled = true, unsaved = false, allowed = true, away = false;
  const hidden = () => away || document.hidden;
  const running = () => !hidden() && ctx?.state === 'running';

  function preference() {
    if (!unsaved) {
      try { enabled = localStorage.getItem(key) !== '0'; } catch {}
    }
    const button = document.getElementById('ai-pelit-musiikki');
    if (button) {
      button.textContent = enabled ? '♫ Musiikki päällä' : '♫ Musiikki pois';
      button.setAttribute('aria-pressed', String(enabled));
    }
  }
  preference();

  async function load({url}) {
    if (!ctx || pending.has(url) || buffers.has(url)) return;
    const controller = new AbortController();
    const deadline = performance.now() + 15000;
    pending.set(url, controller);
    const current = () => pending.get(url) === controller;
    const timer = setTimeout(() => {
      if (!current()) return;
      pending.delete(url);
      controller.abort();
    }, 15000);
    try {
      const response = await fetch(url, {signal: controller.signal});
      if (!response.ok) return;
      const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
      if (current() && performance.now() < deadline) {
        buffers.set(url, buffer);
        update();
      }
    } catch { /* Retry only on interaction. */ }
    finally {
      clearTimeout(timer);
      if (current()) pending.delete(url);
    }
  }

  function adjust(voice, clip, options) {
    voice.gain.gain.value = clip.level * (options.vol ?? 1);
    voice.source.playbackRate.value = options.rate ?? 1;
  }
  function play(clip, options, loop) {
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = buffers.get(clip.url);
    source.loop = loop;
    const voice = {source, gain};
    adjust(voice, clip, options);
    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(ctx.currentTime + (options.delay || 0));
    return voice;
  }
  function stop(voice) {
    voice.gain.gain.value = 0;
    try { voice.source.stop(); } catch {}
  }
  function update() {
    const live = running();
    if (!live) {
      for (const voices of active.values()) for (const v of voices) stop(v);
      active.clear();
    }
    for (const item of loops.values()) {
      if (!live || (item === theme && !(allowed && enabled))) {
        if (item.voice) stop(item.voice);
        item.voice = null;
      } else if (!item.voice && buffers.has(item.clip.url)) {
        try { item.voice = play(item.clip, item.options, true); } catch {}
      }
    }
  }
  function unlock() {
    if (hidden()) return;
    try {
      if (!ctx || ctx.state === 'closed') {
        update();
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        ctx.onstatechange = update;
      }
      if (ctx.state !== 'running') ctx.resume().then(update, update);
      if (enabled && theme) load(theme.clip);
      for (const list of cues.values()) list.forEach(load);
      update();
    } catch { /* Play continues without audio. */ }
  }
  for (const event of ['pointerdown', 'touchend', 'click']) {
    window.addEventListener(event, unlock, {capture: true, passive: true});
  }
  function visibility() {
    if (!ctx) return;
    if (!hidden()) return unlock();
    update();
    ctx.suspend().then(() => { if (!hidden()) unlock(); }).catch(() => {});
  }
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('pagehide', () => { away = true; visibility(); });
  window.addEventListener('pageshow', event => {
    if (event.persisted) preference();
    away = false;
    visibility();
  });
  window.addEventListener('storage', event => {
    if (event.key !== key && event.key !== null) return;
    preference();
    if (enabled && theme && !hidden()) load(theme.clip);
    update();
  });

  function clip([path, level]) {
    return {url: new URL(path + '.mp3', base).href, level};
  }
  window.AiPelitTausta = {
    select(track, families) {
      if (track) {
        theme = {clip: clip(track), options: {}};
        loops.set(theme, theme);
      }
      for (const [name, files] of Object.entries(families)) cues.set(name, files.map(clip));
    },
    allowMusic(value) { allowed = value; update(); },
    get enabled() { return enabled; },
    set enabled(value) {
      enabled = value;
      try { localStorage.setItem(key, enabled ? '1' : '0'); unsaved = false; }
      catch { unsaved = true; }
      if (enabled && theme && !hidden()) load(theme.clip);
      update();
    },
    effect(name = 'default', options = {}) {
      if (hidden()) return true;
      if (!running()) return false;
      const list = cues.get(name);
      const index = list?.findIndex(c => buffers.has(c.url)) ?? -1;
      if (index < 0) return false;
      const family = options.family ?? name;
      const voices = active.get(family) || new Set();
      if (voices.size >= 3) return true;
      const [next] = list.splice(index, 1);
      list.push(next);
      try {
        const voice = play(next, options, false);
        active.set(family, voices);
        voices.add(voice);
        voice.source.onended = () => voices.delete(voice);
        return true;
      } catch { return false; }
    },
    loop(name, options = {}) {
      if (loops.has(name)) return loops.get(name).handle;
      const recording = cues.get(name)?.[0];
      if (!recording) return null;
      const item = {clip: recording, options: {...options}};
      item.handle = {
        set(values) {
          Object.assign(item.options, values);
          if (item.voice) adjust(item.voice, recording, item.options);
        },
        stop() {
          if (loops.get(name) !== item) return;
          loops.delete(name);
          if (item.voice) stop(item.voice);
          item.voice = null;
        }
      };
      loops.set(name, item);
      update();
      return item.handle;
    }
  };
})();
