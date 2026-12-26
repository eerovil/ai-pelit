// The world keeps moving behind both menus. Only the current view may switch games.
window.AiPelitGameFriends = (() => {
  const dialog = $('friendsDialog'), list = $('playingFriends'), status = $('friendStatus');
  let F, joins, attempt, note = '', fresh = false, failed = false;
  const source = () => ({world, room: RM.inRoom ? RM.code : ''});
  function current(a) {
    return a && attempt === a && !document.hidden && world === a.world && source().room === a.room;
  }
  function begin() {
    if (attempt) return;
    letGo();
    if ((RM.inRoom || mode === 'play' || mode === 'netplay') &&
        !confirm('Vaihdatko peliä? Voit menettää nykyisen kierroksen tai huonepaikan, vaikka liittyminen ei onnistu.')) return;
    attempt = source();
    attempt.timer = setTimeout(() => {
      cancel();
      note = 'Yhteyttä ei saatu. Kokeile uudelleen.';
      draw();
    }, 90000);
    return attempt;
  }
  function cancel() {
    clearTimeout(attempt?.timer);
    attempt = null;
    joins?.cancel();
  }
  function available(f) {
    return F.canJoin(f, F.latest(f.game)) && !(RM.inRoom &&
      (RM.code === f.room || RM.members.some(m => m.fid === f.pid)));
  }
  async function join(f) {
    const a = begin();
    if (!a) return;
    draw();
    const state = await F.refresh(true);
    if (attempt !== a) return;
    const target = state?.friends.find(p => p.pid === f.pid && p.game === f.game && p.version === f.version &&
      p.solo === f.solo && (p.solo || p.room === f.room));
    if (!current(a) || !target || !available(target)) {
      cancel();
      note = 'Peliin ei pääse. Yritä uudelleen.';
      draw();
    } else {
      clearTimeout(a.timer);
      joins.start(target);
    }
  }
  let lastRows;
  function draw() {
    if (!dialog.open) return;
    $('invite').hidden = !!attempt || RM.watching || !(RM.soloSession || RM.inRoom);
    $('closeFriends').textContent = attempt ? 'Peruuta' : 'Sulje';
    status.textContent = attempt ? 'Yhdistetään peliin…' :
      note || (!navigator.onLine ? 'Ei verkkoyhteyttä.' : failed ? 'Ei yhteyttä. Avaa Kaverit uudelleen.' : !F ? 'Haetaan kavereita…' :
      !F.name() ? 'Valitse nimimerkki pelihuoneessa.' : !fresh ? 'Haetaan kavereita…' :
      !F.state.friends.length ? 'Ei vielä kavereita.' : '');
    const rows = attempt || !fresh || !navigator.onLine ? [] : F.state.friends;
    const key = JSON.stringify(rows.map(f => [f.pid, f.name, F.doing(f), f.game, f.version, f.solo, f.room, available(f)]));
    if (key === lastRows) return;
    lastRows = key;
    list.replaceChildren();
    for (const f of rows) {
      const row = document.createElement('div'), label = document.createElement('span'), name = document.createElement('b');
      name.textContent = f.name;
      label.append(name, F.doing(f));
      row.append(label);
      if (available(f)) {
        const button = document.createElement('button');
        button.textContent = 'Liity';
        button.onclick = () => join(f);
        row.append(button);
      }
      list.append(row);
    }
  }
  function update() {
    if (!dialog.open) return;
    if (attempt && !current(attempt)) cancel();
    joins?.check();
    draw();
  }
  function load() {
    if (!dialog.open || !window.AiPelitKaverit?.joinFlow) return;
    if (!F) {
      F = window.AiPelitKaverit;
      joins = F.joinFlow(() => dialog.open && current(attempt), msg => {
        note = msg;
        if (msg) cancel();
      }, draw);
      F.on(update);
    }
    F.watchMenu(ok => {
      fresh = ok;
      failed = !ok;
      if (!ok) cancel();
      draw();
    });
  }
  function close() {
    cancel();
    if (dialog.open) F?.watchMenu(null);
    dialog.close();
    letGo();
  }
  $('closeFriends').onclick = close;
  dialog.oncancel = close;
  dialog.onclick = e => {
    const r = dialog.getBoundingClientRect();
    if (e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) close();
  };
  $('invite').onclick = () => { close(); RM.invite(); };
  window.addEventListener('aipelitkaverit', load);
  window.addEventListener('offline', update);
  window.addEventListener('pagehide', close);
  document.addEventListener('visibilitychange', () => { if (document.hidden) close(); });
  RM?.on('peers', update);
  RM?.on('start', update);
  return {
    dialog, release: letGo, begin, current, cancel,
    finish(a) { if (attempt === a) cancel(); },
    open() {
      if (attempt && !current(attempt)) cancel();
      if (attempt) return;
      fresh = failed = false; note = '';
      dialog.showModal();
      draw(); load();
    }
  };
})();
