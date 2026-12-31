'use strict';

const el = id => document.getElementById(id);

async function launch() {
  const store = await TaivalSaves.database();
  let profile = await store('profile'), file = await store('file');
  let language = profile?.build.split('-')[0];
  const t = (fi,en) => language === 'en' ? en : fi;
  const notice = el('notice'), options = el('options');
  let busy = false;
  function option(label,run) {
    const button = document.createElement('button');
    button.textContent = label;
    button.onclick = async () => {
      if (busy) return;
      busy = button.disabled = true;
      try { await run(); }
      catch { notice.textContent = 'Avaaminen epäonnistui. Tarkista tiedosto, verkkoyhteys ja tallennustila.'; }
      finally { busy = button.disabled = false; }
    };
    options.appendChild(button);
  }

  function pick() {
    // One tap can open either full screen (back.js) or the file picker, so full screen waits.
    document.documentElement.requestFullscreen = null;
    options.replaceChildren();
    notice.textContent = 'Valitse alkuperäinen englanninkielinen FireRed USA 1.0 (.gba).';
    option('Valitse pelitiedosto',() => el('file').click());
    el('file').onchange = async event => {
      const selected = event.target.files[0];
      event.target.value = '';
      if (!selected) return;
      try {
        await Cartridge.open(selected,'en');
        file = selected;
      } catch {
        notice.textContent = 'Väärä tiedosto. Tarvitset alkuperäisen FireRed USA 1.0 -version.';
        return;
      }
      if (profile) {
        try {
          await Cartridge.open(file,language);
          await store('file',file);
          await menu();
        } catch { notice.textContent = 'Tiedostoa ei voitu palauttaa. Yritä uudelleen verkossa.'; }
      } else {
        notice.textContent = 'Kieli valitaan kerran. Choose your language once.';
        options.replaceChildren();
        for (const [code,label] of [['fi','Suomi'],['en','English']]) {
          option(label,async () => {
            const rom = await Cartridge.open(file,code);
            profile = await TaivalSaves.create(store,file,code);
            language = code;
            await menu(rom);
          });
        }
      }
    };
  }

  function status(state) {
    el('status').dataset.icon = { pending:'waiting', saving:'waiting', synced:'saved' }[state] || '';
    el('status').textContent = ({
      new:t('Uusi peli','New game'), pending:t('Puhelimessa · odottaa','Local · pending'),
      synced:t('Varmuuskopioitu','Backed up'), conflict:t('Eri tallennukset','Saves differ'),
      failed:t('Tallennus epäonnistui','Save failed'), saving:t('Tallennetaan…','Saving…'),
    })[state];
  }

  async function menu(ready) {
    const saves = await TaivalSaves.open(store,profile,status);
    let rom;
    try { rom = ready || await Cartridge.open(file,language); }
    catch (error) {
      if (error.message !== 'file') throw error;
      pick();
      return;
    }
    delete document.documentElement.requestFullscreen;
    let started = false;
    async function start(snapshot, remote) {
      if (started) return;
      started = true;
      try {
        const engine = await startEngine(rom,snapshot?.battery);
        if (snapshot) engine.restore(snapshot.state);
        const reader = gameReader(engine,language);
        if (remote) await saves.adopt(remote);
        const art = phoneArt(engine,reader.table,el('world'));
        art.dress();
        const checkpoint = current => {
          status('saving');
          saves.save(current).catch(() => status('failed'));
        };
        el('launch').hidden = true;
        document.querySelector('header').hidden = false;
        document.documentElement.lang = language;
        el('stick').setAttribute('aria-label',t('Liiku','Move'));
        el('save').textContent = t('Tallenna','Save');
        el('talk').textContent = t('Tutki','Interact');
        el('menu').textContent = t('Valikko','Menu');
        el('tell').textContent = t('Kerro muille','Tell others');
        status(saves.status());
        playOpening(engine,reader,art,checkpoint,townPresence(),t,startSound(engine,taivalAddresses[language].songs));
        window.addEventListener('online',saves.sync);
        saves.sync();
      } catch (e) {
        started = false;
        throw e;
      }
    }
    options.replaceChildren();
    el('heading').textContent = t('Matka jatkuu','The journey goes on');
    el('info').textContent = t('Koko seikkailu ensimmäisestä kumppanista lopputeksteihin.',
      'The whole adventure, from your first partner to the end credits.');
    notice.textContent = '';
    if (saves.status() === 'new') {
      option(t('Aloita','Begin'),() => start(null));
      return;
    }
    option(t('Jatka','Continue'),async () => start(await saves.local()));
    if (saves.status() !== 'pending') option(t('Palauta verkosta','Restore backup'),async () => {
      const remote = await saves.remote();
      await start(remote.snapshot,remote);
    });
    if (saves.hasPrevious) option(t('Edellinen tallennus','Previous save'),async () => start(await saves.previous()));
    if (saves.status() === 'conflict') notice.textContent = t(
      'Tallennukset eroavat. Jatkat puhelimesta. Verkkokopio säilyy erikseen.',
      'Saves differ. You can play locally. The server copy stays separate.');
  }
  if (!file) pick();
  else if (profile) await menu();
  else throw Error('profile');
}

async function ownGame() {
  try {
    await navigator.locks.request('taival',{ifAvailable:true},async lock => {
      if (!lock) {
        el('notice').textContent = 'Taival on jo auki. Sulje toinen välilehti ja lataa tämä sivu uudelleen.';
        return;
      }
      await launch();
      await new Promise(() => {});
    });
  } catch {
    el('notice').textContent = 'Avaaminen epäonnistui. Tarkista selaimen tallennustila ja avaa peli verkossa uudelleen.';
  }
}
window.addEventListener('pageshow',event => { if (event.persisted) location.reload(); });
ownGame();
