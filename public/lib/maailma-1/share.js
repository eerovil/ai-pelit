'use strict';
// The transfer lock in back.js is shared by game tabs. Writers additionally
// own their save slot and check the raw bytes in case an older page wrote.
window.worldSave = (() => {
  const R = AiPelitRooms, game = document.querySelector('script[data-game][src$="rooms.js"]').dataset.game;
  async function writer(name) {
    let release, active = true;
    if (navigator.locks) await new Promise((resolve, reject) => {
      navigator.locks.request(name, {ifAvailable:true}, lock => {
        if (!lock) return reject(Error('busy'));
        return new Promise(done => { release = done; resolve(); });
      }).catch(reject);
    });
    const raw = new Map();
    function read(key) {
      if (!raw.has(key)) raw.set(key, localStorage.getItem(key));
      return raw.get(key);
    }
    function valid() {
      try { return active && [...raw].every(([k,v]) => localStorage.getItem(k) === v); }
      catch { return false; }
    }
    function changed(e) { if (!e.key || raw.has(e.key)) active = false; }
    addEventListener('storage', changed);
    return {read, valid, write(key, bytes) {
      if (!raw.has(key) || !valid()) return false;
      localStorage.setItem(key, bytes);
      if (localStorage.getItem(key) !== bytes) return false;
      raw.set(key, bytes);
      return true;
    }, close() {
      active = false;
      removeEventListener('storage', changed);
      release?.();
    }};
  }
  async function alone() {
    const {held} = await navigator.locks.query();
    return held.filter(x => x.name === 'ai-pelit:peli:' + game).length === 1;
  }
  let pending;
  function finish(ok, error) {
    const a = pending;
    if (!a) return;
    pending = null;
    clearTimeout(a.timeout);
    clearInterval(a.check);
    a.dialog.close();
    a.dialog.remove();
    if (ok) return a.target;
    a.target?.close?.();
    if (a.sent && R.soloSession) { R.detachSolo(); R.beginSolo(); }
    if (error) a.warn('Jako keskeytyi. Tarkista kaverit ja tallennustila ja sulje muut peli-ikkunat.');
  }
  async function ask(prepare, warn) {
    if (pending) return;
    const plan = R.prepareWorld();
    if (!plan) return warn('Odota, että kaveri on mukana ja yhteys toimii.');
    const dialog = document.createElement('dialog'), a = pending = {plan, dialog, warn};
    dialog.id = 'shareWorld';
    dialog.style.cssText = 'background:#123044;color:white;border:1px solid #78cdda;border-radius:16px;margin:auto;padding:16px;width:min(86vw,410px);max-height:85vh;overflow:auto;touch-action:pan-y;font:16px/1.35 system-ui;overflow-wrap:anywhere';
    dialog.innerHTML = '<strong>Yhteinen peli</strong><p style="white-space:pre-line;margin:10px 0">Tarkistetaan tallennusta…</p><button>Peruuta</button> <button hidden>Aloita yhdessä</button>';
    const [cancel, start] = dialog.querySelectorAll('button');
    const fail = () => { if (pending === a) finish(false, true); };
    cancel.onclick = dialog.oncancel = () => { if (pending === a) finish(false); };
    document.body.append(dialog);
    dialog.showModal();
    try {
      if (!await alone() || pending !== a) return fail();
      const target = await prepare(plan);
      if (pending !== a) return target?.close?.();
      a.target = target;
      const valid = commit => pending === a && target.valid(commit);
      if (!target || !valid() || !R.sameWorld(plan)) return fail();
      const names = list => list.map(p => p.name).join(', ') || 'ei muita';
      const watching = plan.members.filter(m => !plan.players.some(p => p.id === m.id));
      dialog.querySelector('p').textContent = target.text + '\nPelaavat: ' + names(plan.players) +
        '\nKatsovat: ' + names(watching) + '\nPelaajat voivat muuttaa edistymistäsi. Myös huoneen nykyiset ja myöhemmät katsojat saavat tallennuksen tiedot.';
      a.check = setInterval(async () => {
        try { if (!valid() || !await alone()) fail(); } catch { fail(); }
      }, 400);
      start.hidden = false;
      start.onclick = async () => {
        if (start.disabled) return;
        start.disabled = true;
        try {
          if (!await alone() || !valid() || !R.shareWorld(plan, valid)) return fail();
          a.sent = true;
          a.timeout = setTimeout(fail, 10000);
        } catch { fail(); }
      };
    } catch { fail(); }
  }
  R.on('peers', () => { if (pending && !R.sameWorld(pending.plan)) finish(false, true); });
  R.on('shareFailed', () => finish(false, true));
  addEventListener('pagehide', () => finish(false));
  return {writer, ask, get busy() { return !!pending; },
    take(round) { if (pending?.sent && pending.plan.round === round) return finish(true); }};
})();
