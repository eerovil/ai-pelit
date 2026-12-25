'use strict';
// Saved worlds share only the visible camera. Never serialize the game's model or menus.
window.watchWorld = (canvas, labels, release, redraw) => {
  const R = AiPelitRooms;
  window.AiPelitGameFriends = installGameFriends(() => R.soloSession || R.round,
    () => !R.watching && !!(R.soloSession || R.round), release);
  // Keep the watching badge off both the host's hints and the viewer's meters.
  const layout = document.createElement('style');
  layout.textContent = `
    body:has(#worldPreview:not([hidden])) #aipr-watch.me {
      bottom:auto;top:calc(env(safe-area-inset-top,0px) + 8px);left:auto;right:8px;
      transform:none;max-width:calc(100vw - 90px);overflow-wrap:anywhere;
    }
    body:has(#worldPreview:not([hidden])) #aipr-watch.me small {display:none}
    #shareWorld button {min-height:44px;padding:8px 12px;font:700 16px system-ui;border:0;border-radius:9px;color:white;background:#254662}
    #shareWorld button:last-child {color:#172538;background:#ffd65a}
    body #aipr-watch.host {top:calc(env(safe-area-inset-top,0px) + 110px)}
    body:has(#sonarMsg) #aipr-watch.host {top:calc(env(safe-area-inset-top,0px) + 164px)}
    @media (orientation:landscape) {
      body #aipr-watch.host {left:8px;transform:none;max-width:26vw;overflow-wrap:anywhere}
    }`;
  document.head.append(layout);
  const panel = document.createElement('div');
  panel.id = 'worldPreview';
  panel.style.cssText = 'position:fixed;inset:0;background:#08121b;z-index:100000;color:white;text-align:center;pointer-events:none';
  panel.innerHTML = '<div style="width:100%;height:100%"></div><strong style="position:absolute;inset:auto 0 max(12px,env(safe-area-inset-bottom));white-space:pre-line;background:#061120db;padding:6px;font:600 15px/1.35 system-ui"></strong>';
  const scene = panel.firstChild, status = panel.lastChild;
  panel.hidden = true;
  document.body.append(panel);
  let buffer, previous = '', next = 0, retry = 0, sent = 0;
  function capture() {
    const [meters, detail] = labels();
    buffer ||= document.createElement('canvas');
    const ctx = buffer.getContext('2d', {alpha:false});
    for (const limit of [660, 440, 300]) {
      const scale = Math.min(limit / Math.max(canvas.width, canvas.height), 340 / Math.min(canvas.width, canvas.height));
      const w = Math.max(1, Math.round(canvas.width * scale)), h = Math.max(1, Math.round(canvas.height * scale));
      if (buffer.width !== w || buffer.height !== h) { buffer.width = w; buffer.height = h; }
      ctx.drawImage(canvas, 0, 0, w, h);
      const image = buffer.toDataURL('image/jpeg', 0.52);
      if (image.length < 58000 && image.startsWith('data:image/jpeg;base64,')) return {image, meters, detail};
    }
  }
  function frame() {
    const now = performance.now();
    if (!R.streaming || now < next || R.pictureBusy) return;
    next = now + 250;
    let picture;
    try { picture = capture(); } catch { return; }
    if (!picture) return;
    const key = JSON.stringify(picture);
    if (key === previous && now < retry) return;
    previous = key;
    retry = now + 3000;
    R.send({t:'pic', round:R.streaming, instance:R.instance, n:++sent, picture});
  }
  function refresh() {
    previous = ''; next = 0;
    if (R.streaming) redraw();
  }
  R.on('hello', refresh);
  // A paused WebGL canvas has no animation loop and loses its drawing buffer.
  setInterval(() => { if (R.streaming && performance.now() >= next) redraw(); }, 500);

  // Canvas JPEG uses a single baseline frame. Check dimensions before the
  // browser allocates pixels, and commit sequence and text only on decode.
  function bounded(url) {
    if (typeof url !== 'string' || url.length >= 58000 || !url.startsWith('data:image/jpeg;base64,')) return false;
    let bytes;
    try { bytes = atob(url.slice(23)); } catch { return false; }
    const byte = i => bytes.charCodeAt(i);
    const word = i => byte(i) * 256 + byte(i + 1);
    if (word(0) !== 0xffd8 || word(bytes.length - 2) !== 0xffd9) return false;
    let frame = false;
    for (let i = 2; i < bytes.length;) {
      const type = byte(i + 1), len = word(i + 2);
      if (byte(i) !== 255 || !(len >= 2) || i + 2 + len > bytes.length) return false;
      if (type === 0xda) return frame;
      if (type === 0xc0) {
        const h = word(i + 5), w = word(i + 7);
        if (frame || len < 8 || !w || !h || Math.max(w,h) > 660 || Math.min(w,h) > 340) return false;
        frame = true;
      } else if (![0xdb,0xc4,0xdd,0xe0,0xe1,0xe2,0xed,0xee,0xfe].includes(type)) return false;
      i += 2 + len;
    }
    return false;
  }
  let play = '', received = 0, decoding, queued;
  function reset() {
    decoding = queued = null;
    scene.replaceChildren();
    status.textContent = 'Odotetaan kuvaa…';
  }
  async function display(m) {
    const img = decoding = new Image(), p = m.picture;
    img.style.cssText = 'width:100%;height:100%;object-fit:contain';
    img.src = p.image;
    try {
      await img.decode();
      if (decoding === img && R.joined && R.watchingSolo && R.watching && play === m.round && m.n > received) {
        scene.replaceChildren(img);
        status.textContent = [p.meters, p.detail].filter(Boolean).join('\n');
        received = m.n;
      }
    } catch { /* Wait for another complete picture. */ }
    if (decoding !== img) return;
    decoding = null;
    const latest = queued;
    queued = null;
    if (latest && latest.n > received) display(latest);
  }
  R.on('message', (m, from) => {
    if (!play || !R.watching || !R.watchingSolo || from !== R.hostId || m.from !== undefined ||
        m.t !== 'pic' || m.round !== play || m.instance !== R.instance ||
        !Number.isSafeInteger(m.n) || m.n <= received) return;
    const p = m.picture;
    if (!p || ![p.meters,p.detail].every(t => typeof t === 'string' && t.length <= 256) || !bounded(p.image)) return;
    if (!decoding) display(m);
    else if (!queued || queued.n < m.n) queued = m;
  });
  function close() {
    reset(); play = ''; received = 0; panel.hidden = true;
  }
  R.on('start', st => {
    close();
    release();
    if (!R.watchingSolo || !R.watching) return;
    play = st.round;
    panel.hidden = false;
  });
  R.on('disconnect', reset);
  R.on('lobby', close);
  R.on('leave', close);
  return {frame, refresh};
};
