'use strict';

function friendBattles(home,presence,t,checkpoint,switchGame,free) {
  const panel = el('match'), exit = el('exitMatch');
  const cancel = t('Peruuta','Cancel'), leave = t('Poistu','Leave');
  const waiting = t('Odotetaan…','Waiting…');
  const warning = t('Pelaa tutun kanssa. Kaveri näkee joukkueesi. Seikkailu ei muutu.',
    'Play with someone you trust. They can see your team. Your adventure stays unchanged.');
  const friend = name => name || t('Kaveri','Friend');
  presence.trade = !!home.saves?.prepare;
  const silence = 'ai-pelit:taival:quiet';
  let attempt, saving = false, request = 0, lastFlush, lastFree = false, usable = false;
  function eligible() {
    if (!free() || document.hidden) return lastFree = false;
    if (!lastFree) {
      try { battleTeam(home); usable = true; }
      catch { usable = false; }
      lastFree = true;
    }
    return usable;
  }

  function show(message,...options) {
    panel.hidden = false;
    panel.classList.toggle('trade',!!attempt?.trading);
    const card = document.createElement('div'), text = document.createElement('p');
    text.textContent = message;
    card.append(text);
    for (const [label,run] of options) {
      const button = document.createElement('button');
      button.textContent = label;
      button.onclick = () => { if (button.isConnected && !document.hidden) run(); };
      card.append(button);
    }
    panel.replaceChildren(card);
  }

  function finish(result=0) {
    if (!attempt || attempt.locked) return;
    const { side, trading } = attempt;
    attempt = null;
    tap = null;
    lastFree = false;
    presence.retire();
    switchGame();
    exit.hidden = true;
    el('status').hidden = false;
    show(trading ? t('Vaihto peruttu','Trade cancelled') : !result ? t('Ottelu peruttu','Battle cancelled') : result===3 ? t('Tasapeli','Draw') :
      result===side+1 ? t('Voitit!','You won!') : t('Hävisit','You lost'),
      [t('Jatka','Continue'),() => { saving = false; panel.hidden = true; }]);
  }

  function stop() {
    if (!attempt || attempt.locked) return;
    const { id,number } = attempt;
    finish();
    if (id) presence.send('cancel',id);
    else if (number) presence.send('withdraw',number);
  }
  exit.textContent = leave;
  exit.onclick = stop;

  function choose(peers) {
    if (!eligible() || !presence.token() || attempt || !panel.hidden) return;
    switchGame();
    attempt = {};
    const battle = t('Haasta otteluun','Challenge to battle');
    const trade = t('Vaihda otuksia','Trade creatures');
    function invite({id,ready,name},mode) {
      if (!eligible() || !presence.token()) return stop();
      attempt.number = ++request;
      attempt.trading = mode==='trade';
      show(friend(name)+' · '+waiting,[cancel,stop]);
      presence.send('invite',request,mode,presence.token(),id,ready);
    }
    function actions(peer) {
      if (!peer.trade) return invite(peer,'battle');
      show(friend(peer.name)+'\n'+t('Pelaa vain tutun kanssa. Ottelussa kaveri näkee joukkueesi.','Play only with someone you trust. Battles show your team.'),[battle,()=>invite(peer,'battle')],
        [trade,()=>invite(peer,'trade')],[cancel,stop]);
    }
    if (peers.length===1 && peers[0].trade) return actions(peers[0]);
    show(peers.some(p=>p.trade) ? t('Valitse kaveri','Pick a friend') : battle+'\n'+warning,
      ...peers.map(p=>[friend(p.name)+(peers.length>1 ? ' · '+p.id : ''),()=>actions(p)]),[cancel,stop]);
  }

  let tap;
  const main = document.querySelector('main');
  function under({clientX:x,clientY:y}) {
    return Array.from(el('names').children).filter(label => {
      if (label.hidden || !label.peer?.ready) return false;
      const r = label.getBoundingClientRect();
      return x>=r.left && x<=r.right && y>=r.top && y<=r.bottom+label.height;
    }).map(label => label.peer);
  }
  main.onpointerdown = event => {
    if (event.target===main) tap = { id:event.pointerId,x:event.clientX,y:event.clientY,peers:under(event).map(({id,ready})=>({id,ready})) };
  };
  main.onpointermove = event => {
    if (tap?.id===event.pointerId && Math.hypot(event.clientX-tap.x,event.clientY-tap.y)>10) tap = null;
  };
  main.onpointercancel = () => { tap = null; };
  window.addEventListener('resize',main.onpointercancel);
  main.onpointerup = event => {
    main.onpointermove(event);
    if (tap?.id!==event.pointerId) return;
    const peers = under(event).filter(p => tap.peers.some(q => q.id===p.id && q.ready===p.ready));
    tap = null;
    if (peers.length) choose(peers);
  };

  async function prepare(current) {
    show(t('Valmistellaan…','Preparing…'),[cancel,stop]);
    try {
      saving = true;
      if (!await checkpoint(home)) throw Error('save');
      if (attempt!==current) return;
      if (current.trading) {
        current.exchange = tradeMenu(home,current,t,show,stop,presence.send,()=>attempt===current);
        return current.exchange('prepare');
      }
      const link = await linkBattle(home,current.side,document.documentElement.lang);
      if (attempt!==current) return;
      current.link = link;
      presence.send('ready',current.id);
    } catch { if (attempt===current) stop(); }
  }

  presence.event = (event,id,value,detail,blocks) => {
    if (attempt?.locked) return;
    if (event==='lost') return finish();
    if (event==='invite') {
      const trading = blocks==='trade';
      if (presence.trade && Number(localStorage.getItem(silence))>Date.now()) {
        presence.retire();
        return presence.send('cancel',id);
      }
      const crossed = attempt?.number && !attempt.id;
      if ((!crossed && (attempt || !panel.hidden)) || !detail || detail!==presence.token() || !eligible()) {
        if (attempt && !attempt.id) finish();
        presence.retire();
        return presence.send('cancel',id);
      }
      switchGame();
      attempt = { id,name:friend(value),trading };
      show(attempt.name+' · '+(trading ?
        t('Vaihdetaanko otuksia? Pelaa vain tutun kanssa.','Trade creatures? Play only with someone you trust.') :
        t('Otellaanko?','Battle?')+'\n'+warning),
        [t('Hyväksy','Accept'),() => {
          if (detail!==presence.token() || !eligible()) return stop();
          show(waiting,[cancel,stop]);
          presence.send('accept',id);
        }],[t('Kieltäydy','Decline'),()=>{
          stop();
          if (presence.trade) localStorage.setItem(silence,String(Date.now()+60000));
        }]);
      return;
    }
    if (!attempt || attempt.locked) return;
    if (event==='busy' && attempt.number===id) return finish();
    if (event==='waiting' && attempt.number===detail) {
      attempt.id = id;
      attempt.name = friend(value);
      return;
    }
    if (id!==attempt.id) return;
    if (event==='end') return finish(attempt.reported ? value : 0);
    if (event==='prepare') {
      if (!eligible() || ![0,1].includes(value)) return stop();
      if (attempt.side!==undefined) return stop();
      attempt.side = value;
      if (attempt.trading) Object.assign(attempt,{trade:detail,ticket:blocks});
      prepare(attempt);
    } else if (attempt.trading) {
      if (!attempt.exchange) return stop();
      attempt.exchange(event,value,detail,blocks);
    } else if (event==='start') {
      if (!attempt.link || attempt.active) return stop();
      attempt.active = true;
      exit.hidden = false;
      panel.hidden = true;
      el('status').hidden = true;
      switchGame(attempt.link,attempt.side);
      lastFlush = performance.now();
    } else if (event==='data') attempt.link.receive(value,detail,blocks);
  };

  function update(scene,point,now) {
    const peers = presence(scene,point,attempt ? undefined : panel.hidden && eligible());
    if (attempt?.active && !attempt.reported && now-lastFlush>=115) {
      lastFlush = now;
      attempt.link.flush((action,...args) => {
        if (action==='result') attempt.reported = true;
        presence.send(action,attempt.id,...args);
      });
    }
    if (attempt?.active && attempt.link.ending && panel.hidden) show(waiting,[leave,stop]);
    return peers;
  }
  return { update,stop,get paused() { return !panel.hidden && !attempt?.active; },
    get saving() { return saving; },
    get name() { return attempt?.name; } };
}
