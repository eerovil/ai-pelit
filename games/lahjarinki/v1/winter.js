// Reuse the shelf's winter recording and music switch at a level close to the toys.
(() => {
  const key = 'ai-pelit:_aani:musiikki';
  let ctx, gain, loading = false, enabled = true;
  try { enabled = localStorage.getItem(key) !== '0'; } catch {}
  async function unlock() {
    if (!enabled || document.hidden) return;
    try {
      ctx ??= new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state !== 'running') await ctx.resume();
      if (loading || gain) return;
      loading = true;
      const response = await fetch('../../../lib/musiikki-1/talvi.mp3');
      const source = ctx.createBufferSource();
      source.buffer = await ctx.decodeAudioData(await response.arrayBuffer());
      source.loop = true;
      gain = ctx.createGain();
      source.connect(gain).connect(ctx.destination);
      gain.gain.value = enabled ? .8 : 0;
      source.start();
    } catch { loading = false; }
  }
  window.AiPelitTausta = {
    get enabled() { return enabled; },
    set enabled(value) {
      enabled = value;
      try { localStorage.setItem(key, enabled ? '1' : '0'); } catch {}
      if (gain) gain.gain.value = enabled ? .8 : 0;
      if (enabled) unlock();
    }
  };
  for (const event of ['pointerdown','touchend','click']) addEventListener(event, unlock, true);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) ctx?.suspend().catch(() => {});
    else unlock();
  });
})();
