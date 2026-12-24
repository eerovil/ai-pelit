// The first gesture follows back.js installing the game's master gain.
(function () {
  'use strict';
  // Based on musiikki-6. Keep this game's adaptive mix local to its version.
  const root = new URL('../../../lib/', document.currentScript.src);
  const files = {
    trail:'musiikki-6/seikkailu', sword:'tehosteet-6/unohdetut',
    village:'musiikki-10/village', fight:'musiikki-10/fight', boss:'musiikki-10/boss',
    forest:'tehosteet-10/forest', fire:'tehosteet-10/fire', water:'tehosteet-10/water',
    wind:'aanet-5/tuuli', cave:'aanet-5/syvyys', bow:'tehosteet-10/bow', bag:'tehosteet-10/bag',
    page:'tehosteet-9/pasianssi', rune:'tehosteet-6/jaan-alla', slide:'tehosteet-2/suksi',
    drum:'tehosteet-6/areena', crack:'tehosteet-2/railo', arrow:'tehosteet-3/keihas'
  };
  const marks = ['region','level','quest'];
  const effects = ['claws','rattle','snarl','roar','birds','snow','skid','blade','string','staff','crow','surf'];
  for (const name of marks.concat(effects)) files[name]=new URL('sounds/'+name,document.currentScript.src).href;
  const voices = new Set();
  let mark;
  function silence(node) {
    node.gain.gain.value=0;
    node.source.stop();
    voices.delete(node);
  }
  const volumes = {trail:.76, village:.3, fight:.3, boss:.3,
    fire:.35, forest:.14, water:.17, wind:.055, cave:.065};
  let theme='trail', ambience;
  const loops = new Map(), fading = new Set();
  const positions = new Map();
  const key = 'ai-pelit:_aani:musiikki';
  let enabled = true, ctx, previous, localOnly = false;
  const buffers = new Map(), pending = new Set();
  try { enabled = localStorage.getItem(key) !== '0'; } catch {}

  async function load(url) {
    if (pending.has(url) || buffers.has(url)) return;
    pending.add(url);
    try {
      const response = await fetch(new URL(files[url]+'.mp3',root));
      if (response.ok) buffers.set(url, await ctx.decodeAudioData(await response.arrayBuffer()));
    } catch { /* Leave the original sounds available. */ }
    finally { pending.delete(url); }
    update();
  }

  function play(buffer, volume, loop, from=0) {
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = loop;
    gain.gain.value = volume;
    source.connect(gain);
    gain.connect(ctx.destination);
    const at = ctx.currentTime - from;
    source.start(0, from);
    return { source, gain, at };
  }

  function update() {
    const visible = !document.hidden && ctx.state === 'running';
    if (!visible) for (const voice of voices) silence(voice);
    if (mark && (!visible || !enabled)) { silence(mark); mark=null; }
    for (const node of fading) {
      if (!visible || (!enabled && !node.ambient)) {
        node.gain.gain.cancelScheduledValues(0);
        node.gain.gain.value = 0;
        node.source.stop();
        fading.delete(node);
      }
    }
    for (const [name, node] of loops) {
      const current = name === theme || name === ambience;
      const muted = !visible || (!enabled && !node.ambient);
      if (muted || !current) {
        if (!node.ambient) positions.set(name, (ctx.currentTime - node.at) % node.source.buffer.duration);
        const gain = node.gain.gain;
        gain.cancelScheduledValues(0);
        if (muted) gain.value = 0;
        else {
          fading.add(node);
          node.source.onended = () => fading.delete(node);
          gain.setTargetAtTime(0, ctx.currentTime, .18);
        }
        node.source.stop(ctx.currentTime + (muted ? 0 : .9));
        loops.delete(name);
      }
    }
    if (!visible) return;
    for (const name of [enabled && theme, ambience]) {
      if (!buffers.has(name) || loops.has(name)) continue;
      try {
        const node = play(buffers.get(name), 0, true, positions.get(name));
        node.ambient = name === ambience;
        node.gain.gain.setTargetAtTime(volumes[name], ctx.currentTime, .18);
        loops.set(name, node);
      } catch {}
    }
  }

  function preload() {
    for (const name in files) {
      if (enabled || !['trail','village','fight','boss',...marks].includes(name)) load(name);
    }
  }

  function unlock() {
    if (document.hidden) return;
    try {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        ctx.onstatechange = update;
        preload();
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
      preload();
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
      if (enabled && !document.hidden) preload();
      update();
    },
    scene(next, bed) {
      if (theme === next && ambience === bed) return;
      theme = next;
      ambience = bed;
      if (ctx) update();
    },
    mark(name) {
      if (!enabled || document.hidden || !buffers.has(name) || ctx.state!=='running') return;
      try {
        if (mark) {
          if (marks.indexOf(mark.name)>marks.indexOf(name)) return;
          silence(mark);
        }
        const node=play(buffers.get(name),.24,false);
        node.name=name;
        mark=node;
        node.source.onended=()=>{ if (mark===node) mark=null; };
      } catch {}
    },
    cue(name, volume, rate=1, priority=1) {
      if (document.hidden || !buffers.has(name) || ctx.state !== 'running') return false;
      try {
        if (voices.size>=4) {
          const first=[...voices].sort((a,b)=>a.priority-b.priority)[0];
          if (first.priority>priority) return true;
          silence(first);
        }
        const node=play(buffers.get(name),volume,false);
        node.priority=priority;
        voices.add(node);
        node.source.onended=()=>voices.delete(node);
        node.source.playbackRate.value=rate;
        return true;
      } catch { return false; }
    },
    effect() {
      const effect = 'sword';
      if (document.hidden) return true;
      if (!buffers.has(effect) || ctx.state !== 'running') return false;
      try {
        if (previous) {
          previous.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.004);
          previous.source.stop(ctx.currentTime + 0.02);
        }
        previous = play(buffers.get(effect), 0.55, false);
        previous.source.playbackRate.value = .92 + Math.random()*.16;
        return true;
      } catch { return false; }
    }
  };
})();
