'use strict';

const R = window.AiPelitRooms;
const mineWatch = (() => {
  function release() {
    stick.on = ctl.dig = false;
    stick.id = aim.id = null;
    ctl.ax = ctl.ay = ctl.sx = ctl.sy = 0;
    digBtn.classList.remove('on');
  }
  window.AiPelitGameFriends = installGameFriends(() => R.soloSession || R.round,
    () => !R.watching && (inRoom() || !!R.soloSession), release);

  // The rock texture contains hidden ore. Only the two finished, visible
  // layers are public. Keep text sharp independently of picture resolution.
  let buffer, previous = '', sent = 0, timer, finished = '';
  function labels() {
    const rock = LEVELS[G.lvl].name;
    const day = 'Päivä ' + G.day + '/' + DAYS;
    if (flight) return [rock + ' · ' + day, flight.kind === 'up' ? 'Paluu alukselle' : 'Laskeutuminen'];
    if (mode === 'ship') {
      const card = $('card');
      const detail = !$('report').hidden ? $('report-lines').innerText :
        card.hidden ? '' : [card.querySelector('b').textContent, card.querySelector('small').textContent,
          $('buy').hidden ? '' : $('buy').textContent + ($('buy').disabled ? ' (ei saatavilla)' : '')].filter(Boolean).join(' · ');
      return [rock + ' · ' + day + '\n' + $('money').textContent + '\n' + $('left').textContent, detail];
    }
    const d = G.dive;
    return [rock + ' · ' + day + '\n' + (d.air < 30 ? '⚠ ' : '') +
      'Happi ' + Math.round(100 * d.air / airSecs()) + ' % · 🎒 ' + Math.floor(cargoCount(d)) +
      '/' + bagCap() + ' · 🪨 ' + Math.ceil(shareLeft() * 100) + ' %', paused ? 'Tauko' : ''];
  }
  function capture() {
    const [meters, detail] = labels();
    buffer ||= document.createElement('canvas');
    const ctx = buffer.getContext('2d', {alpha:false});
    for (const limit of [660, 440, 300]) {
      const scale = Math.min(limit / Math.max(cv.width, cv.height), 340 / Math.min(cv.width, cv.height));
      const w = Math.max(1, Math.round(cv.width * scale)), h = Math.max(1, Math.round(cv.height * scale));
      if (buffer.width !== w || buffer.height !== h) { buffer.width = w; buffer.height = h; }
      for (const layer of [bgCv, cv]) ctx.drawImage(layer, 0, 0, w, h);
      const image = buffer.toDataURL('image/jpeg', 0.52);
      if (image.length < 58000 && image.startsWith('data:image/jpeg;base64,')) return {image, meters, detail};
    }
  }
  function send(to) {
    if (!R.streaming || !G || mode === 'end' || mode === 'menu') return;
    let picture;
    try { picture = capture(); } catch { return; }
    if (!picture) return;
    const key = JSON.stringify(picture);
    if (!to && key === previous) return;
    const msg = {t:'pic', round:R.streaming, n:++sent, picture};
    if (JSON.stringify({...msg, to, from:R.me}).length > 63500) return;
    R.send(msg, to);
    if (!to) previous = key;
  }
  function tick() {
    clearTimeout(timer);
    timer = null;
    if (!R.streaming) { previous = ''; return; }
    send();
    if (!paused) timer = setTimeout(tick, 200);
  }
  function refresh() {
    previous = '';
    tick();
  }
  R.on('hello', id => {
    if (!R.streaming) return;
    send(id);
    if (!timer && !paused) timer = setTimeout(tick, 200);
  });
  new ResizeObserver(() => { if (R.streaming && paused) refresh(); }).observe(cv);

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
      } else if (![0xdb,0xc4,0xdd,0xe0,0xe1,0xe2,0xee,0xfe].includes(type)) return false;
      i += 2 + len;
    }
    return false;
  }
  let play = '', received = 0, decoding, queued;
  function resetView() {
    play = '';
    received = 0;
    decoding = queued = null;
    $('preview').hidden = true;
    $('scene').replaceChildren();
    $('meters').textContent = 'Odotetaan kuvaa…';
    $('detail').textContent = '';
  }
  async function display(m) {
    const img = decoding = new Image();
    const p = m.picture;
    img.src = p.image;
    try {
      await img.decode();
      if (decoding === img && R.joined && R.watching && play === m.round && m.n > received) {
        $('scene').replaceChildren(img);
        $('meters').textContent = p.meters;
        $('detail').textContent = p.detail;
        received = m.n;
      }
    } catch { /* Keep the last complete picture. */ }
    if (decoding !== img) return;
    decoding = null;
    const next = queued;
    queued = null;
    if (next && next.n > received) display(next);
  }
  R.on('message', (m, from) => {
    if (!play || !R.watching || from !== R.hostId || (m.from !== undefined && m.from !== from) ||
        m.t !== 'pic' || m.round !== play ||
        !Number.isSafeInteger(m.n) || m.n <= received) return;
    if (typeof m.result === 'string' && m.result && m.result.length < 150) {
      const result = document.createElement('strong');
      result.textContent = m.result;
      R.extra(result);
      resetView();
      return;
    }
    const p = m.picture;
    if (!p || ![p.meters, p.detail].every(t => typeof t === 'string' && t.length <= 512) || !bounded(p.image)) return;
    if (!decoding) display(m);
    else if (!queued || queued.n < m.n) queued = m;
  });

  // Keep the worker's existing seats and confirmed start. A reconnect
  // retries the same proposal, a changed roster needs a new one.
  let pending = '', deadline, roster;
  function cancel() {
    clearTimeout(deadline);
    pending = '';
    $('again').disabled = $('end-menu').disabled = false;
  }
  function local(detach) {
    if (!pending || R.soloSession !== pending) return cancel();
    const result = G.result;
    clearTimeout(deadline);
    if (detach) R.detachSolo();
    claim(() => {
      if (!pending || mode !== 'end' || G?.result !== result) return;
      cancel();
      if (slot() !== null) return showMenu();
      level = G.lvl;
      newGame();
    });
  }
  const online = () => R.members.filter(p => p.on).map(p => p.id).join(',');
  function decide() {
    if (!pending || R.sharing || R.inRoom && !R.joined) return;
    roster = online();
    if (!R.shareNext()) local(false);
  }
  R.on('shareFailed', () => {
    if (pending && roster === online()) local(true);
    else decide();
  });
  R.on('peers', () => {
    if (R.streaming) refresh();
    else if (!R.joined) decoding = queued = null;
    // A rejection fires peers before shareFailed. Only resume a decision
    // that has not sent its first proposal here.
    if (pending && roster === null) decide();
  });
  R.on('start', st => {
    resetView();
    cancel();
    R.extra(null);
    if (!R.watchingSolo || !R.watching) return;
    stop(); release();
    flight = G = null;
    mode = 'preview';
    show(null);
    play = st.round;
    $('preview').hidden = false;
  });
  R.on('lobby', resetView);
  R.on('leave', () => { resetView(); cancel(); R.extra(null); });
  addEventListener('pagehide', e => { if (!e.persisted) cancel(); });
  return {
    refresh,
    finish() {
      if (!R.soloSession || R.soloSession === finished) return;
      clearTimeout(timer);
      timer = null;
      finished = R.soloSession;
      if (R.streaming) R.send({t:'pic', round:finished, n:++sent,
        result:$('end-title').textContent + ' · ' + $('end-score').textContent});
      R.endSolo();
    },
    replay() {
      if (pending || mode !== 'end' || !R.soloSession || inRoom()) return;
      pending = R.soloSession;
      roster = null;
      $('again').disabled = $('end-menu').disabled = true;
      deadline = setTimeout(() => local(true), 8000);
      decide();
    }
  };
})();
