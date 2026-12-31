'use strict';

async function tradeScene(home,frozen,slot,record) {
  const battery = frozen.battery.slice();
  // Retire both old in-game save slots, leaving the hall of fame and other sectors untouched.
  for (let sector=0;sector<28;sector++) battery.fill(255,sector*4096+4088,sector*4096+4092);
  const engine = await startEngine(new Uint8Array(home.rom.buffer,home.rom.byteOffset,home.rom.byteLength),battery);
  engine.restore(frozen.state);
  const {work,internal} = engine;
  const bytes = new Uint8Array(work.buffer,work.byteOffset,work.byteLength);
  bytes.set(Uint8Array.from(atob(record),c=>c.charCodeAt(0)),0x2402c);
  work.setUint32(0x370c0,slot<<16,true);
  internal.setUint8(0x3528,0);
  internal.setUint32(0x30f4,0x80505cd,true);
  for (let step=0;step<60;step++) {
    engine.tick();
    if (internal.getUint32(0x30f4,true)===0x8050949) {
      // The local trade normally supplies a preset partner and nickname.
      bytes[0x21cd0] = 255;
      bytes.copyWithin(0x21d04,0x24034,0x2403e);
      bytes[0x21d0e] = 255;
      engine.restore(engine.freeze());
      return engine;
    }
  }
  throw Error('scene');
}

function tradeMenu(home,attempt,t,show,stop,send,alive) {
  const {work,internal} = home;
  const {side,id,trade,ticket} = attempt;
  const language = document.documentElement.lang;
  const reader = gameReader(home,language);
  const block = address=>internal.getUint32(address,true)-0x2000000;
  const national = work.getUint8(block(0x500c)+27)===185 &&
    work.getUint16(block(0x5008)+0x109c,true)===0x6258 && !!(work.getUint8(block(0x5008)+0xfe8)&1);
  const cancel = [t('Peruuta','Cancel'),stop];
  const waiting = t('Odotetaan…','Waiting…');
  const species = n=>reader.text((language==='fi' ? 0x8244388 : 0x8245ee0)+11*n,10);
  const slots = Array.from({length:work.getUint8(0x24029)},(_,i)=>{
    const bytes = new Uint8Array(work.buffer,work.byteOffset+0x24284+i*100,100);
    return {record:btoa(String.fromCharCode(...bytes)),usable:TaivalBlocks.member(bytes.slice(),0).usable};
  });
  let allowed, choice, approved, hashes, previews, prepared, submit;

  function describe(values,compact=false) {
    if (!values) return waiting;
    const target = TaivalTrade.preview(values,allowed);
    const [kind,item,level,hp,max,status] = values;
    const condition = [t('Terve','Healthy'),t('Uni','Sleep'),t('Myrkky','Poison'),t('Palo','Burn'),
      t('Jää','Freeze'),t('Halvaus','Paralysis')][reader.ailment(status)];
    return species(kind)+' · '+t('Taso ','Lv. ')+level+(target && !compact ? ' → '+species(target) : '')+
      '\n'+hp+'/'+max+' · '+(hp ? condition : t('Tajuton','Fainted'))+' · '+
      (item ? reader.text(reader.table.things+44*item,14) : t('Ei esinettä','No item'));
  }

  const change = [t('Vaihda valintaa','Change choice'),()=>{
    choice = approved = null;
    send('change',id);
    select();
  }];

  function select() {
    const buttons = [];
    slots.forEach(({record},slot)=>{
      if (!slots.some((s,i)=>i!==slot && s.usable)) return;
      let values;
      try { values = TaivalTrade.inspect(record,allowed); } catch { return; }
      buttons.push([(slot+1)+'. '+describe(values,true),async()=>{
        show(waiting,cancel);
        try {
          const salt = TaivalTrade.nonce();
          const hash = await TaivalTrade.commit(trade,side,slot,record,salt);
          if (!alive()) return;
          choice = {hash,data:[slot,record,salt]};
          send('offer',id,hash,values);
        } catch { if (alive()) stop(); }
      }]);
    });
    show(buttons.length ? t('Valitse vaihdettava','Pick one to trade') :
      t('Ei sopivaa otusta. Jätä yksi taistelukuntoinen. Munat ja kirjeet eivät käy.',
        'No eligible creature. Keep one fit fighter. No eggs or mail.'),...buttons,cancel);
  }

  async function event(action,value,data,keys) {
    if (action==='prepare') {
      const catalog = await (await fetch('/catalog.json',{signal:AbortSignal.timeout(8000)})).json();
      if (!(catalog.games.find(g=>g.slug==='taival')?.versions.at(-1).n>=19)) throw Error('version');
      prepared = await home.saves.prepare(trade,ticket);
      if (alive()) send('prepared',id,national);
    } else if (action==='select') {
      allowed = national && value;
      select();
    } else if (action==='offers') {
      if (!choice || choice.hash!==keys[side]) return;
      approved = null;
      hashes = keys;
      previews = data;
      const message = t('Sinä','You')+' · '+describe(data[side])+'\n'+attempt.name+' · '+describe(data[1-side]);
      const warning = t('Kun molemmat vahvistavat, kaveri saa alkuperäisen kouluttajan nimen ja tunnuksen sekä lempinimen, vaikka tallennus epäonnistuisi. Vaihtoa edeltäviä tallennuksia ei voi palauttaa. Yhteyskatko voi keskeyttää pelin.',
        'Once both confirm, your partner gets the original trainer name, ID and nickname even if saving fails. Earlier saves cannot be restored after trading. Connection loss may pause play.');
      const buttons = data.every(Boolean) ? [[t('Vahvista vaihto','Confirm trade'),()=>{
        approved = value;
        show(waiting,change,cancel);
        send('confirm',id,value);
      }]] : [];
      show(message+'\n\n'+warning,...buttons,change,cancel);
    } else if (action==='reveal' && approved===value) {
      show(waiting,cancel);
      send('record',id,value,choice.data);
    } else if (action==='incoming' && approved) {
      const [slot,record,salt] = value;
      if (String(TaivalTrade.inspect(record,allowed))!==String(previews[1-side])) throw Error('preview');
      if (await TaivalTrade.commit(trade,1-side,slot,record,salt)!==hashes[1-side]) throw Error('offer');
      const engine = await tradeScene(home,prepared.frozen,choice.data[0],record);
      if (!alive()) return;
      submit = await prepared.register(engine);
      if (alive()) send('registered',id);
    } else if (action==='submit' && submit && !attempt.locked) {
      attempt.locked = true;
      show(t('Tallennetaan vaihtoa…','Saving trade…'));
      try { await submit(); } finally { location.reload(); }
    } else throw Error('trade');
  }
  return (...args)=>event(...args).catch(()=>{ if (alive()) stop(); });
}
